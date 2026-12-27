import React, { useMemo, useState } from 'react';
import * as echarts from 'echarts';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  MessageCircle,
  PhoneCall,
  Receipt,
  ShoppingCart,
  Sparkles,
  Truck,
  Users,
} from 'lucide-react';
import { darkenHex, getShopTheme } from '../services/shopTheme';
import { evaluateStoreSetup } from '../services/setupProgress';
import {
  buildTimeSeries,
  filterByPeriod,
  formatUserIdentity,
  parseItemDate,
  summarizePeriodFinancials,
} from '../services/quota';
import PeriodFilterBar, { formatPeriodLabel } from '../components/PeriodFilterBar';
import { EXPENSE_GROUPS, classifyExpenseGroup } from './CoreOperationsPages';
import EChartBox from '../components/EChartBox';

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';
const formatShort = (n) => {
  const val = Number(n) || 0;
  if (Math.abs(val) >= 1000000) return `${(val / 1000000).toFixed(2).replace(/\.00$/, '')}tr`;
  if (Math.abs(val) >= 1000) return `${Math.round(val / 1000)}k`;
  return `${val}đ`;
};

function formatDateDmy(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatDateTimeDmyHm(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${formatDateDmy(d)} ${hh}:${mi}`;
}

function formatTimelineHmDm(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mi} • ${dd}/${mm}`;
}

function parseTimestampMs(item, fallbackTimeStr = '') {
  if (!item) return 0;
  if (typeof item.ts === 'number' && item.ts > 0) return item.ts;
  if (item.createdAt && typeof item.createdAt.toMillis === 'function') return item.createdAt.toMillis();
  if (item.createdAt && typeof item.createdAt.seconds === 'number') return item.createdAt.seconds * 1000;
  const rawTime = String(item.timeStr || item.time || fallbackTimeStr || '').trim();
  // Try full dd/mm/yyyy HH:mm(:ss)? first
  const fullMatch = rawTime.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/);
  if (fullMatch) {
    const dt = new Date(
      Number(fullMatch[3]),
      Number(fullMatch[2]) - 1,
      Number(fullMatch[1]),
      Number(fullMatch[4]),
      Number(fullMatch[5])
    );
    if (!Number.isNaN(dt.getTime())) return dt.getTime();
  }
  const baseDate = parseItemDate(item);
  if (!baseDate) return 0;
  const hm = rawTime.match(/(\d{1,2}):(\d{2})/);
  if (hm) {
    baseDate.setHours(Number(hm[1]), Number(hm[2]), 0, 0);
  }
  return baseDate.getTime();
}

export default function DashboardPage({
  brandScopeKey,
  tier = 'free',
  products = [],
  orders = [],
  cashbook = [],
  stockIns = [],
  shifts = [],
  staffList = [],
  auditLogs = [],
  workspace = null,
  wsId = '',
  shopBrand,
  securityConfig = null,
  preset,
  period: controlledPeriod,
  isLoading = false,
  onChangePeriod,
  onOpenPricing,
  onGoOrders,
  onGoPos,
  onGoInventory,
  onGoCashbook,
  onGoExpenses,
  onGoSettings,
  onGoHrStaff,
  onGoLowStock,
}) {
  const [localPeriod, setLocalPeriod] = useState('7d');
  const period = controlledPeriod || localPeriod;
  const setPeriod = onChangePeriod || setLocalPeriod;
  const [chartTab, setChartTab] = useState('revenue'); // 'revenue' | 'trend' | 'cashflow' | 'expenses'
  const [topProdSort, setTopProdSort] = useState('revenue'); // 'revenue' | 'qty'

  const activeTheme = useMemo(() => getShopTheme(shopBrand?.themeId), [shopBrand?.themeId]);
  const secondaryTheme = useMemo(
    () => getShopTheme(shopBrand?.secondaryThemeId || 'amber'),
    [shopBrand?.secondaryThemeId]
  );

  // Anchor "Kết quả hôm nay" cleanly to today if data exists today, else latest dataset date
  const todayStats = useMemo(() => {
    const now = new Date();
    const validOrders = (orders || []).filter((o) => o.status !== 'refunded');
    const hasTodayData =
      filterByPeriod(validOrders, 'today', now).length > 0 ||
      filterByPeriod(cashbook, 'today', now).length > 0;

    let anchorDate = now;
    let isAnchoredToLatest = false;
    if (!hasTodayData) {
      let latest = null;
      [...validOrders, ...(cashbook || [])].forEach((it) => {
        const d = parseItemDate(it);
        if (d && (!latest || d > latest)) latest = d;
      });
      if (latest) {
        anchorDate = latest;
        isAnchoredToLatest = true;
      }
    }

    const todayOrders = filterByPeriod(validOrders, 'today', anchorDate);
    const todayCashbook = filterByPeriod(cashbook, 'today', anchorDate);

    const yesterday = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate() - 1);
    const priorOrders = filterByPeriod(validOrders, 'today', yesterday);

    const costMap = {};
    (products || []).forEach((p) => {
      const c = Number(p.cost) || 0;
      if (p.id) costMap[p.id] = c;
      if (p.name) costMap[p.name] = c;
      if (p.displayName) costMap[p.displayName] = c;
    });

    let todayRevenue = 0;
    let todayCogs = 0;
    let todayQr = 0;
    let todayCash = 0;

    todayOrders.forEach((o) => {
      const amt = Number(o.total) || 0;
      todayRevenue += amt;
      const pm = o.paymentMethod || 'cash';
      if (pm === 'vietqr' || pm === 'qr') todayQr += amt;
      else if (pm === 'split') {
        todayCash += Number(o.splitCashAmount) || 0;
        todayQr += Number(o.splitQrAmount) || 0;
      } else if (pm !== 'debt') {
        todayCash += amt;
      }
      const itemCost = (o.items || []).reduce((acc, it) => {
        const unitCost = costMap[it.id] ?? costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45);
        return acc + unitCost * (Number(it.qty) || 0);
      }, 0);
      todayCogs += itemCost;
    });

    const todayExtraIn = todayCashbook
      .filter((c) => c.type === 'in' && c.includeInPnl !== false)
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const todayExpenses = todayCashbook
      .filter((c) => c.type === 'out' && c.includeInPnl !== false)
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);

    const todayNetProfit = todayRevenue + todayExtraIn - todayCogs - todayExpenses;
    const todayMarginPct = todayRevenue > 0 ? Math.round((todayNetProfit / todayRevenue) * 100) : 0;
    const todayAvgOrder = todayOrders.length > 0 ? Math.round(todayRevenue / todayOrders.length) : 0;

    const priorRevenue = priorOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    let vsPriorState = 'none'; // 'up' | 'down' | 'flat' | 'new' | 'none'
    let vsPriorText = '—';
    if (priorRevenue === 0) {
      if (todayRevenue > 0) {
        vsPriorState = 'new';
        vsPriorText = 'Mới';
      } else {
        vsPriorState = 'none';
        vsPriorText = '—';
      }
    } else {
      const pct = Math.round(((todayRevenue - priorRevenue) / priorRevenue) * 100);
      if (pct > 0) {
        vsPriorState = 'up';
        vsPriorText = `+${pct}%`;
      } else if (pct < 0) {
        vsPriorState = 'down';
        vsPriorText = `${pct}%`;
      } else {
        vsPriorState = 'flat';
        vsPriorText = '0%';
      }
    }

    return {
      anchorLabel: isAnchoredToLatest ? `Ngày ${formatDateDmy(anchorDate)}` : 'Hôm nay',
      isAnchoredToLatest,
      todayRevenue,
      todayOrderCount: todayOrders.length,
      todayAvgOrder,
      todayNetProfit,
      todayMarginPct,
      todayQr,
      todayCash,
      priorRevenue,
      vsPriorState,
      vsPriorText,
    };
  }, [orders, cashbook, products]);

  // Period-filtered summary & leaderboards
  const periodSummary = useMemo(
    () => summarizePeriodFinancials({ orders, cashbook, products, period }),
    [orders, cashbook, products, period]
  );
  const { filteredOrders, filteredCashbook } = periodSummary;

  const pnlCashbookForChart = useMemo(
    () => (filteredCashbook || []).filter((c) => c.includeInPnl !== false && c.source !== 'pos_order'),
    [filteredCashbook]
  );

  const chartSeries = useMemo(
    () => buildTimeSeries({ filteredOrders, filteredCashbook: pnlCashbookForChart, period }),
    [filteredOrders, pnlCashbookForChart, period]
  );

  const actionQueue = useMemo(() => {
    const valid = (orders || []).filter((o) => o && o.status !== 'refunded');
    const debtOrders = valid.filter(
      (o) =>
        o.status !== 'paid' &&
        (Number(o.debtAmount) > 0 || o.status === 'unpaid' || o.paymentMethod === 'debt')
    );
    const debtTotal = debtOrders.reduce(
      (sum, o) => sum + (Number(o.debtAmount) > 0 ? Number(o.debtAmount) : Number(o.total) || 0),
      0
    );
    const pendingOrders = valid.filter(
      (o) => o.shippingStatus === 'new' || o.shippingStatus === 'shipping' || o.codStatus === 'pending'
    );
    const pendingTotal = pendingOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    return {
      debtCount: debtOrders.length,
      debtTotal,
      pendingCount: pendingOrders.length,
      pendingTotal,
    };
  }, [orders]);

  const expenseBreakdown = useMemo(() => {
    const map = {};
    EXPENSE_GROUPS.forEach((g) => {
      map[g] = 0;
    });
    (filteredCashbook || [])
      .filter((c) => c.type === 'out' && c.includeInPnl !== false)
      .forEach((c) => {
        const grp = classifyExpenseGroup(c);
        map[grp] = (map[grp] || 0) + (Number(c.amount) || 0);
      });
    return Object.entries(map)
      .filter(([, value]) => value > 0)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredCashbook]);

  // Top 10 Best-selling Products
  const topProducts = useMemo(() => {
    const soldMap = new Map();
    (filteredOrders || []).forEach((o) => {
      (o.items || []).forEach((it) => {
        const name = String(it.name || it.displayName || it.id || '').trim();
        if (!name) return;
        const key = it.id || name;
        const cur = soldMap.get(key) || { id: it.id || '', name, qty: 0, revenue: 0 };
        const q = Number(it.qty) || 0;
        const p = Number(it.price) || 0;
        cur.qty += q;
        cur.revenue += p * q;
        soldMap.set(key, cur);
      });
    });
    const list = Array.from(soldMap.values());
    list.sort((a, b) => (topProdSort === 'qty' ? b.qty - a.qty : b.revenue - a.revenue));
    return list.slice(0, 10);
  }, [filteredOrders, topProdSort]);

  // Top 10 Customers (grouped by customerPhone || customerName, excluding anonymous walk-ins)
  const { topCustomers, anonymousOrdersCount } = useMemo(() => {
    const custMap = new Map();
    let walkInCount = 0;
    (filteredOrders || []).forEach((o) => {
      const name = String(o.customerName || '').trim();
      const phone = String(o.customerPhone || '').trim();
      const isAnon =
        (!name && !phone) ||
        (!phone && /^(khách lẻ|khách vãng lai|vãng lai|lẻ)$/i.test(name));
      if (isAnon) {
        walkInCount += 1;
        return;
      }
      const key = phone || name.toLowerCase();
      const cur = custMap.get(key) || {
        key,
        name: name || phone,
        phone,
        orders: 0,
        spent: 0,
      };
      cur.orders += 1;
      cur.spent += Number(o.total) || 0;
      if (name && (!cur.name || cur.name === cur.phone)) cur.name = name;
      custMap.set(key, cur);
    });
    const list = Array.from(custMap.values())
      .sort((a, b) => b.spent - a.spent)
      .slice(0, 10);
    return { topCustomers: list, anonymousOrdersCount: walkInCount };
  }, [filteredOrders]);

  // Low stock items
  const lowStockItems = useMemo(
    () =>
      (products || []).filter(
        (p) => !p.isMaterial && !p.isSemiFinished && Number(p.stock ?? 0) <= Number(p.minStock ?? 5)
      ),
    [products]
  );

  // Quick setup progress
  const setupProgress = useMemo(
    () => evaluateStoreSetup({ workspace, shopBrand, products, staffList, orders, securityConfig }),
    [workspace, shopBrand, products, staffList, orders, securityConfig]
  );
  const nextSetupStep = useMemo(
    () => setupProgress.steps.find((s) => !s.done) || null,
    [setupProgress]
  );

  // Live Feed (top 12 merging auditLogs, orders, stockIns, shifts, cashbook)
  const liveFeed = useMemo(() => {
    const events = [];

    (auditLogs || []).forEach((l) => {
      const ts = parseTimestampMs(l, l.timeStr);
      if (!ts) return;
      const actor = formatUserIdentity(l.actorName || l.actorEmail) || 'Hệ thống';
      events.push({
        id: `log:${l.id || ts}`,
        kind: 'audit',
        dotColor: 'bg-[var(--fdl-primary)]',
        title: l.summary || l.module || 'Thao tác hệ thống',
        meta: `${actor} • ${l.module || 'Nhật ký'}`,
        timeLabel: formatTimelineHmDm(new Date(ts)),
        ts,
      });
    });

    (orders || []).slice(0, 40).forEach((o) => {
      const ts = parseTimestampMs(o, o.timeStr);
      if (!ts) return;
      const cust = o.customerName ? ` • ${o.customerName}` : '';
      const pmLabel =
        o.paymentMethod === 'vietqr' || o.paymentMethod === 'qr'
          ? 'VietQR'
          : o.paymentMethod === 'card'
          ? 'Thẻ'
          : o.paymentMethod === 'cod'
          ? 'COD'
          : o.paymentMethod === 'debt'
          ? 'Ghi nợ'
          : 'Tiền mặt';
      const actor = formatUserIdentity(o.cashierName) || 'Thu ngân';
      events.push({
        id: `ord:${o.id}`,
        kind: 'order',
        dotColor: 'bg-[var(--fdl-primary)]',
        title: `Đơn ${o.id}${cust}`,
        meta: `${actor} • ${pmLabel}`,
        amountText: `+${formatVnd(o.total)}`,
        amountTone: 'text-emerald-700',
        timeLabel: formatTimelineHmDm(new Date(ts)),
        ts,
      });
    });

    (stockIns || []).slice(0, 30).forEach((s) => {
      const ts = parseTimestampMs(s, s.timeStr);
      if (!ts) return;
      const isStocktake = s.slipType === 'KIEM_KE';
      events.push({
        id: `stk:${s.id}`,
        kind: 'stockin',
        dotColor: 'bg-[var(--fdl-primary)]',
        title: `${isStocktake ? 'Kiểm kho' : 'Nhập kho'} ${s.productName || s.productId || s.id}`,
        meta: `${s.id}${s.supplier ? ` • ${s.supplier}` : ''}`,
        amountText: s.totalAmount ? formatVnd(s.totalAmount) : `${s.qty ?? 0} SP`,
        amountTone: 'text-slate-700',
        timeLabel: formatTimelineHmDm(new Date(ts)),
        ts,
      });
    });

    (shifts || []).slice(0, 20).forEach((sh) => {
      const ts = parseTimestampMs(sh, sh.closedAtStr || sh.openedAtStr);
      if (!ts) return;
      const actor = formatUserIdentity(sh.staffName) || 'Thu ngân';
      events.push({
        id: `shf:${sh.id}`,
        kind: 'shift',
        dotColor: 'bg-[var(--fdl-primary)]',
        title: `${sh.status === 'closed' ? 'Chốt ca' : 'Mở ca'} ${sh.id}`,
        meta: `${actor} • ${sh.shiftSlot || 'Ca làm việc'}`,
        amountText: sh.status === 'closed' ? formatVnd(sh.closingCash) : formatVnd(sh.openingCash),
        amountTone: 'text-slate-700',
        timeLabel: formatTimelineHmDm(new Date(ts)),
        ts,
      });
    });

    (cashbook || [])
      .filter((c) => c.source !== 'pos_order')
      .slice(0, 30)
      .forEach((c) => {
        const ts = parseTimestampMs(c, c.time);
        if (!ts) return;
        const isOut = c.type === 'out';
        const isDebt = c.type === 'debt';
        const actor = formatUserIdentity(c.collectorName || c.partner) || 'Sổ quỹ';
        events.push({
          id: `cb:${c.id}`,
          kind: 'cashbook',
          dotColor: 'bg-[var(--fdl-primary)]',
          title: c.title || c.id,
          meta: `${actor} • ${c.id}`,
          amountText: `${isOut ? '-' : '+'}${formatVnd(c.amount)}`,
          amountTone: isOut ? 'text-rose-600' : isDebt ? 'text-amber-600' : 'text-emerald-700',
          timeLabel: formatTimelineHmDm(new Date(ts)),
          ts,
        });
      });

    return events.sort((a, b) => b.ts - a.ts).slice(0, 12);
  }, [auditLogs, orders, stockIns, shifts, cashbook]);

  // Primary Chart: ECharts Dynamic Brand Doanh thu thuần Bar Chart
  const primaryColor = activeTheme?.primary || '#059669';
  const primaryHoverColor = darkenHex(primaryColor, 0.15);

  const revenueBarOption = useMemo(() => ({
    animationDuration: 550,
    animationEasing: 'cubicOut',
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: '#0f172a',
      borderWidth: 0,
      textStyle: { color: '#fff', fontSize: 11 },
      formatter: (params) => {
        const idx = params?.[0]?.dataIndex ?? 0;
        const row = chartSeries[idx];
        if (!row) return '';
        return [
          `<div style="font-weight:700;margin-bottom:3px">${row.label}</div>`,
          `<div>Doanh thu thuần: <b>${formatVnd(row.inc)}</b></div>`,
          `<div>Chi phí: <b>${formatVnd(row.exp)}</b></div>`,
          `<div>Lãi ròng: <b>${formatVnd(row.net)}</b></div>`,
        ].join('');
      },
    },
    grid: { top: 20, right: 16, bottom: 26, left: 52 },
    xAxis: {
      type: 'category',
      data: chartSeries.map((d) => d.label),
      axisLine: { lineStyle: { color: '#e2e8f0' } },
      axisTick: { show: false },
      axisLabel: { color: '#64748b', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
      axisLabel: { color: '#94a3b8', fontSize: 11, formatter: (v) => formatShort(v) },
    },
    series: [
      {
        name: 'Doanh thu thuần',
        type: 'bar',
        barMaxWidth: 36,
        itemStyle: {
          color: primaryColor,
          borderRadius: [4, 4, 0, 0],
        },
        emphasis: {
          itemStyle: { color: primaryHoverColor },
        },
        data: chartSeries.map((d) => d.inc),
      },
    ],
  }), [chartSeries, primaryColor, primaryHoverColor]);

  // Secondary Chart 1: Smooth Area Thu & Lời
  const trendAreaOption = useMemo(() => ({
    animationDuration: 550,
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#0f172a',
      borderWidth: 0,
      textStyle: { color: '#fff', fontSize: 11 },
      valueFormatter: (v) => formatVnd(v),
    },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: '#64748b' } },
    grid: { top: 28, right: 16, bottom: 26, left: 52 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: chartSeries.map((d) => d.label),
      axisLine: { lineStyle: { color: '#e2e8f0' } },
      axisTick: { show: false },
      axisLabel: { color: '#64748b', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
      axisLabel: { color: '#94a3b8', fontSize: 11, formatter: (v) => formatShort(v) },
    },
    series: [
      {
        name: 'Tổng Thu',
        type: 'line',
        smooth: true,
        symbolSize: 5,
        lineStyle: { width: 2, type: 'dashed', color: secondaryTheme.primary },
        itemStyle: { color: secondaryTheme.primary },
        data: chartSeries.map((d) => d.inc),
      },
      {
        name: 'Tiền Lời',
        type: 'line',
        smooth: true,
        symbolSize: 6,
        lineStyle: { width: 2.5, color: primaryColor },
        itemStyle: { color: primaryColor },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: `${primaryColor}38` },
            { offset: 1, color: `${primaryColor}05` },
          ]),
        },
        data: chartSeries.map((d) => d.net),
      },
    ],
  }), [chartSeries, secondaryTheme, primaryColor]);

  // Secondary Chart 2: Waterfall Cashflow
  const waterfallOption = useMemo(() => {
    const net = Math.max(0, periodSummary.netCashflow);
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
      },
      grid: { top: 24, right: 16, bottom: 26, left: 52 },
      xAxis: {
        type: 'category',
        data: ['Tổng Thu', 'Chi & Nhập', 'Tiền Lời'],
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
        axisLabel: { color: '#334155', fontSize: 11, fontWeight: 600 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
        axisLabel: { color: '#94a3b8', fontSize: 11, formatter: (v) => formatShort(v) },
      },
      series: [
        {
          type: 'bar',
          stack: 'wf',
          silent: true,
          itemStyle: { borderColor: 'transparent', color: 'transparent' },
          data: [0, net, 0],
        },
        {
          name: 'Dòng tiền',
          type: 'bar',
          stack: 'wf',
          barWidth: '42%',
          label: {
            show: true,
            position: 'top',
            fontSize: 11,
            fontWeight: 700,
            color: '#0f172a',
            formatter: (p) => (p.dataIndex === 1 ? `-${formatShort(p.value)}` : formatShort(p.value)),
          },
          data: [
            { value: periodSummary.totalIn, itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] } },
            { value: periodSummary.totalOut, itemStyle: { color: '#94a3b8', borderRadius: [4, 4, 0, 0] } },
            { value: net, itemStyle: { color: primaryHoverColor, borderRadius: [4, 4, 0, 0] } },
          ],
        },
      ],
    };
  }, [periodSummary, primaryColor, primaryHoverColor]);

  // Secondary Chart 3: Expense Breakdown
  const expenseChartOption = useMemo(() => ({
    tooltip: {
      trigger: 'item',
      backgroundColor: '#0f172a',
      borderWidth: 0,
      textStyle: { color: '#fff', fontSize: 11 },
      formatter: (p) => `${p.name}: <b>${formatVnd(p.value)}</b> (${p.percent}%)`,
    },
    grid: { top: 16, right: 24, bottom: 24, left: 110 },
    xAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
      axisLabel: { color: '#94a3b8', fontSize: 11, formatter: (v) => formatShort(v) },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: expenseBreakdown.length ? expenseBreakdown.map((e) => e.name) : ['Chưa có chi phí'],
      axisLine: { lineStyle: { color: '#e2e8f0' } },
      axisTick: { show: false },
      axisLabel: { color: '#334155', fontSize: 11 },
    },
    series: [
      {
        type: 'bar',
        barMaxWidth: 22,
        itemStyle: { color: '#475569', borderRadius: [0, 4, 4, 0] },
        data: expenseBreakdown.length ? expenseBreakdown.map((e) => e.value) : [0],
      },
    ],
  }), [expenseBreakdown]);

  const activeChartOption =
    chartTab === 'trend'
      ? trendAreaOption
      : chartTab === 'cashflow'
      ? waterfallOption
      : chartTab === 'expenses'
      ? expenseChartOption
      : revenueBarOption;

  const handleSetupAction = (step) => {
    if (!step) return;
    if (step.targetTab === 'settings') {
      onGoSettings?.(step.settingsSubTab || 'setup');
    } else if (step.targetTab === 'inventory') {
      onGoInventory?.();
    } else if (step.targetTab === 'hr_staff') {
      onGoHrStaff?.();
    } else if (step.targetTab === 'pos') {
      onGoPos?.();
    } else {
      onGoSettings?.('setup');
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-slate-50/40 overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
        {isLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2.85fr)_minmax(260px,1fr)] gap-4 animate-pulse">
            <div className="space-y-4">
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-24 rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                    <div className="h-3 w-24 rounded bg-slate-100" />
                    <div className="h-6 w-28 rounded bg-slate-200/70" />
                    <div className="h-3 w-20 rounded bg-slate-100" />
                  </div>
                ))}
              </div>
              <div className="h-80 rounded-xl border border-slate-200 bg-white p-4" />
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="h-64 rounded-xl border border-slate-200 bg-white p-4" />
                <div className="h-64 rounded-xl border border-slate-200 bg-white p-4" />
              </div>
            </div>
            <div className="space-y-4">
              <div className="h-44 rounded-xl border border-slate-200 bg-white p-4" />
              <div className="h-40 rounded-xl border border-slate-200 bg-white p-4" />
              <div className="h-72 rounded-xl border border-slate-200 bg-white p-4" />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2.85fr)_minmax(260px,1fr)] gap-4 items-start">
            {/* LEFT COLUMN (~74%) */}
            <div className="min-w-0 space-y-4">
              {/* 1. Kết quả hôm nay */}
              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                      Kết quả hôm nay
                    </h2>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-900">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                      <span>{todayStats.anchorLabel}</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {onGoCashbook && (
                      <button
                        type="button"
                        onClick={onGoCashbook}
                        className="text-xs font-medium text-slate-900 hover:text-[var(--fdl-primary-text)] inline-flex items-center gap-1 transition"
                      >
                        <span>Sổ Thu – Chi</span>
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    )}
                    {onGoPos && (
                      <button
                        type="button"
                        onClick={onGoPos}
                        className="h-8 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                      >
                        <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                        <span>Bán hàng</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                  {/* Card 1: Doanh thu hôm nay */}
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/40 px-3.5 py-3 space-y-1">
                    <div className="text-xs font-normal text-slate-900">Doanh thu hôm nay</div>
                    <div className="font-heading text-lg font-bold text-slate-900 tabular-nums truncate">
                      {formatVnd(todayStats.todayRevenue)}
                    </div>
                    <div className="text-[11px] font-light text-slate-900 tabular-nums truncate">
                      QR {formatShort(todayStats.todayQr)} • Mặt {formatShort(todayStats.todayCash)}
                    </div>
                  </div>

                  {/* Card 2: Số đơn */}
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/40 px-3.5 py-3 space-y-1">
                    <div className="text-xs font-normal text-slate-900">Số đơn</div>
                    <div className="font-heading text-lg font-bold text-slate-900 tabular-nums">
                      {todayStats.todayOrderCount} đơn
                    </div>
                    <div className="text-[11px] font-light text-slate-900 tabular-nums truncate">
                      TB/đơn: {formatVnd(todayStats.todayAvgOrder)}
                    </div>
                  </div>

                  {/* Card 3: Lãi ròng ước tính */}
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/40 px-3.5 py-3 space-y-1">
                    <div className="text-xs font-normal text-slate-900">Lãi ròng ước tính</div>
                    <div
                      className={`font-heading text-lg font-bold tabular-nums truncate ${
                        todayStats.todayNetProfit < 0 ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {formatVnd(todayStats.todayNetProfit)}
                    </div>
                    <div className="text-[11px] font-light text-slate-900 tabular-nums">
                      Biên ước tính: {todayStats.todayMarginPct}%
                    </div>
                  </div>

                  {/* Card 4: So sánh kỳ trước */}
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/40 px-3.5 py-3 space-y-1">
                    <div className="text-xs font-normal text-slate-900">So sánh kỳ trước</div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-heading text-lg font-bold tabular-nums ${
                          todayStats.vsPriorState === 'up' || todayStats.vsPriorState === 'new'
                            ? 'text-emerald-700'
                            : todayStats.vsPriorState === 'down'
                            ? 'text-rose-600'
                            : 'text-slate-700'
                        }`}
                      >
                        {todayStats.vsPriorText}
                      </span>
                      {todayStats.vsPriorState === 'new' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--fdl-primary-text)]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                          <span>Phát sinh mới</span>
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-light text-slate-900 tabular-nums truncate">
                      Hôm qua: {formatVnd(todayStats.priorRevenue)}
                    </div>
                  </div>
                </div>
              </section>

              {/* 1.5. Cần xử lý (Clickable Action Blocks) */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                    Cần xử lý
                  </h2>
                  <span className="text-[11px] font-light text-slate-900">Bấm vào từng mục để mở danh sách lọc sẵn</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => onGoOrders?.('debt')}
                    className="rounded-lg border border-slate-200 bg-slate-50/40 hover:bg-amber-50/40 hover:border-amber-300 px-3.5 py-3 text-left flex items-center justify-between gap-3 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                        <Receipt className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          Hóa đơn / Công nợ cần xử lý
                        </div>
                        <div className="text-[11px] font-light text-slate-900 tabular-nums mt-0.5">
                          {actionQueue.debtCount} hóa đơn •{' '}
                          <strong className="text-amber-700">{formatVnd(actionQueue.debtTotal)}</strong>
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onGoOrders?.('pending')}
                    className="rounded-lg border border-slate-200 bg-slate-50/40 hover:bg-[var(--fdl-primary-soft)] hover:border-[var(--fdl-primary-border)] px-3.5 py-3 text-left flex items-center justify-between gap-3 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[var(--fdl-primary-soft)] border border-[var(--fdl-primary-border)] text-[var(--fdl-primary-text)] flex items-center justify-center shrink-0">
                        <Truck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          Đơn hàng cần xử lý
                        </div>
                        <div className="text-[11px] font-light text-slate-900 tabular-nums mt-0.5">
                          {actionQueue.pendingCount} đơn chờ giao / COD •{' '}
                          <strong className="text-[var(--fdl-primary-text)]">{formatVnd(actionQueue.pendingTotal)}</strong>
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                </div>
              </section>

              {/* 2. Biểu đồ Doanh thu thuần */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3 flex-wrap">
                    <div>
                      <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                        Biểu đồ Doanh thu thuần
                      </h2>
                      <div className="text-[11px] font-light text-slate-900 tabular-nums">
                        {formatPeriodLabel(period)} • Tổng thu {formatVnd(periodSummary.totalIn)} • Lãi ròng{' '}
                        <strong className={periodSummary.netCashflow < 0 ? 'text-rose-600' : 'text-emerald-700'}>
                          {formatVnd(periodSummary.netCashflow)}
                        </strong>
                      </div>
                    </div>

                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50/70 p-0.5">
                      {[
                        { id: 'revenue', label: 'Doanh thu' },
                        { id: 'trend', label: 'Thu & Lời' },
                        { id: 'cashflow', label: 'Dòng tiền' },
                        { id: 'expenses', label: 'Chi phí' },
                      ].map((ct) => (
                        <button
                          key={ct.id}
                          type="button"
                          onClick={() => setChartTab(ct.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition whitespace-nowrap ${
                            chartTab === ct.id
                              ? 'bg-white text-[var(--fdl-primary-text)] shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {ct.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <PeriodFilterBar
                    period={period}
                    onChange={setPeriod}
                    orders={orders}
                    cashbook={cashbook}
                    activeTheme={activeTheme}
                  />
                </div>

                <EChartBox option={activeChartOption} className="w-full h-72" />
              </section>

              {/* 3. Top 10 hàng bán chạy & Top 10 khách mua nhiều nhất */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {/* Top 10 hàng bán chạy */}
                <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                        Top 10 hàng bán chạy
                      </h2>
                      <div className="text-[11px] font-light text-slate-900">{formatPeriodLabel(period)}</div>
                    </div>
                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        type="button"
                        onClick={() => setTopProdSort('revenue')}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition ${
                          topProdSort === 'revenue' ? 'bg-white text-[var(--fdl-primary-text)] shadow-sm' : 'text-slate-600'
                        }`}
                      >
                        Doanh thu
                      </button>
                      <button
                        type="button"
                        onClick={() => setTopProdSort('qty')}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition ${
                          topProdSort === 'qty' ? 'bg-white text-[var(--fdl-primary-text)] shadow-sm' : 'text-slate-600'
                        }`}
                      >
                        Số lượng
                      </button>
                    </div>
                  </div>

                  {topProducts.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs font-light text-slate-900">
                      Chưa có dữ liệu bán hàng trong kỳ này.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {topProducts.map((item, idx) => (
                        <div
                          key={item.id || item.name}
                          className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-md text-[11px] font-semibold flex items-center justify-center shrink-0 tabular-nums ${
                                idx < 3
                                  ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] border border-[var(--fdl-primary-border)]'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-900 truncate">{item.name}</div>
                              {item.id && (
                                <div className="text-[11px] font-mono font-light text-slate-900">{item.id}</div>
                              )}
                            </div>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <div className="text-xs font-semibold text-slate-900">{formatVnd(item.revenue)}</div>
                            <div className="text-[11px] font-light text-slate-900">SL: {item.qty}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Top 10 khách mua nhiều nhất */}
                <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                        Top 10 khách mua nhiều nhất
                      </h2>
                      <div className="text-[11px] font-light text-slate-900">{formatPeriodLabel(period)}</div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-normal text-slate-900">
                      <Users className="w-3.5 h-3.5 text-slate-500" />
                      <span>{topCustomers.length} khách</span>
                    </span>
                  </div>

                  {topCustomers.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs font-light text-slate-900">
                      Chưa có đơn hàng gắn tên hoặc số điện thoại khách trong kỳ này.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {topCustomers.map((c, idx) => (
                        <div
                          key={c.key}
                          className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-md text-[11px] font-semibold flex items-center justify-center shrink-0 tabular-nums ${
                                idx < 3
                                  ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] border border-[var(--fdl-primary-border)]'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-900 truncate">{c.name}</div>
                              <div className="text-[11px] font-light text-slate-900 tabular-nums truncate">
                                {c.phone ? `${c.phone} • ` : ''}
                                {c.orders} đơn
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <div className="text-xs font-semibold text-slate-900">{formatVnd(c.spent)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {anonymousOrdersCount > 0 && (
                    <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/60 text-[11px] font-light text-slate-900">
                      Không tính {anonymousOrdersCount} đơn khách lẻ không lưu tên/SĐT.
                    </div>
                  )}
                </section>
              </div>
            </div>

            {/* RIGHT COLUMN (~26%) */}
            <aside className="min-w-0 space-y-4">
              {/* 0. Banner "Có người thật hỗ trợ" */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                    <span>Có người thật hỗ trợ</span>
                  </span>
                  <span className="text-[11px] font-medium text-[var(--fdl-primary-text)]">Hỗ trợ 1-1</span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[var(--fdl-primary-soft)] border border-[var(--fdl-primary-border)] text-[var(--fdl-primary-text)] font-semibold text-xs flex items-center justify-center shrink-0">
                    HC
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      Chuyên viên hỗ trợ: Huỳnh Cẩm
                    </div>
                    <div className="text-[11px] font-light text-slate-900 truncate">
                      Cài đặt menu, máy in &amp; sổ sách cửa hàng
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href="https://zalo.me/0938134576"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-[var(--fdl-primary-soft)] hover:border-[var(--fdl-primary-border)] text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                    <span>Chat Zalo</span>
                  </a>
                  <a
                    href="tel:0938134576"
                    className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 tabular-nums transition"
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>0938.134.576</span>
                  </a>
                </div>

                {String(tier || 'free').toLowerCase() === 'free' && typeof onOpenPricing === 'function' && (
                  <button
                    type="button"
                    onClick={onOpenPricing}
                    className="w-full h-9 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Kích hoạt gói dịch vụ</span>
                  </button>
                )}
              </section>

              {/* 1. Thẻ nhắc Khởi tạo nhanh */}
              {setupProgress.completed < setupProgress.total && (
                <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                      Khởi tạo nhanh
                    </h2>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--fdl-primary-text)] tabular-nums">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                      <span>
                        {setupProgress.completed}/{setupProgress.total}
                      </span>
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-sm bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-sm bg-[var(--fdl-primary)] transition-all duration-300"
                      style={{
                        width: `${Math.round((setupProgress.completed / setupProgress.total) * 100)}%`,
                      }}
                    />
                  </div>

                  <div className="space-y-1.5">
                    {setupProgress.steps.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSetupAction(s)}
                        className="w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50 transition"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {s.done ? (
                            <CheckCircle2 className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
                          ) : (
                            <span className="w-4 h-4 rounded-full border border-slate-300 text-[11px] font-semibold text-slate-600 flex items-center justify-center shrink-0">
                              {s.number}
                            </span>
                          )}
                          <span
                            className={`text-xs truncate ${
                              s.done ? 'text-slate-500 line-through' : 'font-medium text-slate-900'
                            }`}
                          >
                            {s.title}
                          </span>
                        </span>
                        {!s.done && <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                      </button>
                    ))}
                  </div>

                  {nextSetupStep && (
                    <button
                      type="button"
                      onClick={() => handleSetupAction(nextSetupStep)}
                      className="w-full h-9 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center justify-center transition"
                    >
                      <span>{nextSetupStep.actionLabel}</span>
                    </button>
                  )}
                </section>
              )}

              {/* 2. Tác vụ nhanh */}
              <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200">
                  <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                    Tác vụ nhanh
                  </h2>
                </div>
                <div className="divide-y divide-slate-100">
                  <button
                    type="button"
                    onClick={() => onGoSettings?.('payment')}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 text-left transition"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <CreditCard className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
                      <span className="text-xs font-medium text-slate-900 truncate">Cài đặt VietQR</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => (onGoLowStock ? onGoLowStock() : onGoInventory?.())}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 text-left transition"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 ${
                          lowStockItems.length > 0 ? 'text-amber-500' : 'text-slate-400'
                        }`}
                      />
                      <span className="text-xs font-medium text-slate-900 truncate">Hàng sắp hết</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            lowStockItems.length > 0 ? 'bg-amber-500' : 'bg-[var(--fdl-primary)]'
                          }`}
                        />
                        <span>{lowStockItems.length}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onGoExpenses?.()}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 text-left transition"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <CalendarClock className="w-4 h-4 text-slate-500 shrink-0" />
                      <span className="text-xs font-medium text-slate-900 truncate">Chi phí định kỳ</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                </div>
              </section>

              {/* 3. Hoạt động gần đây (Live Feed) */}
              <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                  <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                    Hoạt động gần đây
                  </h2>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--fdl-primary-text)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                    <span>Trực tiếp</span>
                  </span>
                </div>

                {liveFeed.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs font-light text-slate-900">
                    Chưa có hoạt động nào được ghi nhận.
                  </div>
                ) : (
                  <div className="p-4">
                    <div className="relative pl-4 space-y-3.5 before:content-[''] before:absolute before:left-[3px] before:top-1.5 before:bottom-1.5 before:w-px before:bg-slate-200">
                      {liveFeed.map((ev) => (
                        <div key={ev.id} className="relative">
                          <span
                            className={`w-1.5 h-1.5 rounded-full absolute -left-4 top-1.5 ${
                              ev.dotColor || 'bg-[var(--fdl-primary)]'
                            }`}
                          />
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-medium text-slate-900 line-clamp-2">
                              {ev.title}
                            </span>
                            {ev.amountText && (
                              <span
                                className={`text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                                  ev.amountTone || 'text-slate-700'
                                }`}
                              >
                                {ev.amountText}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-light text-slate-900 mt-0.5 truncate">
                            {ev.timeLabel} • {ev.meta}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
