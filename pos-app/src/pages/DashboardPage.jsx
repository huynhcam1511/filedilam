import React, { useMemo, useState } from 'react';
import * as echarts from 'echarts';
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  MessageCircle,
  PhoneCall,
  Receipt,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { darkenHex, getShopTheme, resolveBrandChartColors } from '../services/shopTheme';
import { evaluateStoreSetup, isSoftDeletedRecord } from '../services/setupProgress';
import {
  buildFollowUpReminderMessage,
  getBookingDeadlineAlert,
  getCustomerFollowUpAlert,
  getOrderDeadlineAlert,
  getVehicleMaintenanceAlerts,
} from '../services/posStore';
import { formatZaloPhone } from '../services/shippingExcel';
import {
  PLAN_LIMITS,
  TRIAL_FAIR_USE_LIMITS,
  buildUsageMeters,
  filterByPeriod,
  formatUserIdentity,
  getTierDisplayName,
  parseItemDate,
  resolveTrialWindowState,
  summarizePeriodFinancials,
} from '../services/quota';
import AnimatedNumber from '../components/AnimatedNumber';
import FilterDropdown from '../components/FilterDropdown';
import { classifyExpenseGroup } from './CoreOperationsPages';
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

function toIsoDate(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatTimelineHmDm(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mi} • ${dd}/${mm}`;
}

function formatTimelineHm(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mi}`;
}

function formatDashboardPeriodLabel(period) {
  if (!period || period === '7d') return '7 ngày gần nhất';
  if (period === '30d') return '30 ngày gần nhất';
  if (period === 'today') return 'Hôm nay';
  if (period === 'month') return 'Tháng này';
  if (period === 'all') return 'Tất cả';
  const mm = String(period).match(/^(\d{4})-(\d{2})$/);
  if (mm) return `Tháng ${mm[2]}/${mm[1]}`;
  const cm = String(period).match(/^custom:(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/);
  if (cm) {
    const fmt = (iso) => iso.split('-').reverse().join('/');
    return `${fmt(cm[1])} – ${fmt(cm[2])}`;
  }
  return '7 ngày gần nhất';
}

function parseTimestampMs(item, fallbackTimeStr = '') {
  if (!item) return 0;
  if (typeof item.ts === 'number' && item.ts > 0) return item.ts;
  if (item.createdAt && typeof item.createdAt.toMillis === 'function') return item.createdAt.toMillis();
  if (item.createdAt && typeof item.createdAt.seconds === 'number') return item.createdAt.seconds * 1000;
  const rawTime = String(item.timeStr || item.time || fallbackTimeStr || '').trim();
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

function isCapexCashbookEntry(c) {
  if (!c) return false;
  if (c.includeInPnl === false) return true;
  const catId = String(c.categoryId || '').toLowerCase();
  if (catId === 'capex' || catId === 'asset' || catId === 'investment') return true;
  const raw = `${c.expenseGroup || ''} ${c.category || ''} ${c.title || ''}`.toLowerCase();
  return /(đầu tư|tài sản|capex|mua máy|thiết bị lớn|sửa chữa lớn|cải tạo)/i.test(raw);
}

function isFixedOperatingExpense(c) {
  if (!c || c.type !== 'out' || isCapexCashbookEntry(c)) return false;
  if (c.isRecurring || c.isFixed) return true;
  const grp = classifyExpenseGroup(c);
  if (grp === 'Mặt bằng' || grp === 'Nhân viên' || grp === 'Điện nước' || grp === 'Internet & POS') {
    return true;
  }
  const raw = `${c.expenseGroup || ''} ${c.category || ''} ${c.title || ''}`.toLowerCase();
  return /(mặt bằng|thuê nhà|lương|điện|nước|internet|wifi|cố định|định kỳ|bảo hiểm)/i.test(raw);
}

const DASHBOARD_PERIOD_OPTIONS = [
  { value: '7d', label: '7 ngày' },
  { value: '30d', label: '30 ngày' },
  { value: 'month', label: 'Tháng này' },
  { value: 'custom', label: 'Tùy chọn ngày' },
];

export default function DashboardPage({
  brandScopeKey,
  user = null,
  tier = 'free',
  limits = null,
  activeEntitlement = null,
  productsCount,
  monthlyOrdersCount,
  staffCount,
  devicesCount,
  branchesCount,
  warehousesCount,
  proActionsCount,
  products = [],
  orders = [],
  bookings = [],
  partners = [],
  cashbook = [],
  stockIns = [],
  shifts = [],
  staffList = [],
  auditLogs = [],
  workspace = null,
  wsId = '',
  roleMode = 'owner',
  shopBrand,
  securityConfig = null,
  preset,
  period: controlledPeriod,
  isLoading = false,
  onChangePeriod,
  onOpenPricing,
  onGoOrders,
  onGoBookings,
  onGoCustomers,
  onQuickBookingForCustomer,
  onToast,
  onGoPos,
  onGoInventory,
  onGoCashbook,
  onGoExpenses,
  onGoSettings,
  onGoHrStaff,
  onGoLowStock,
}) {
  const isManager = roleMode === 'manager';
  const [localPeriod, setLocalPeriod] = useState('7d');
  const period = controlledPeriod || localPeriod;
  const setPeriod = onChangePeriod || setLocalPeriod;

  const [customPopoverOpen, setCustomPopoverOpen] = useState(false);
  const customMatch = String(period || '').match(/^custom:(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/);
  const [customFrom, setCustomFrom] = useState(() => {
    if (customMatch?.[1]) return customMatch[1];
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return toIsoDate(d);
  });
  const [customTo, setCustomTo] = useState(() => customMatch?.[2] || toIsoDate(new Date()));

  const [allocateFixedDaily, setAllocateFixedDaily] = useState(false);
  const [excludeCapex, setExcludeCapex] = useState(true);
  const [ownerRightChartMode, setOwnerRightChartMode] = useState('treemap'); // 'treemap' | 'pareto'
  const [topProdSort, setTopProdSort] = useState('revenue'); // 'revenue' | 'qty'
  const [liveFeedFilter, setLiveFeedFilter] = useState('all'); // 'all' | 'sale' | 'expense' | 'stock'

  const activeTheme = useMemo(() => getShopTheme(shopBrand?.themeId), [shopBrand?.themeId]);
  const brandColors = useMemo(() => resolveBrandChartColors(shopBrand), [shopBrand]);
  const primaryColor = brandColors.primary || activeTheme?.primary || '#334155';
  const secondaryColor = brandColors.secondary || '#d97706';
  const accentColor = brandColors.accent || '#0d9488';

  const anchorDate = useMemo(() => {
    const now = new Date();
    const validOrders = (orders || []).filter(
      (o) => o && o.status !== 'refunded' && o.shippingStatus !== 'cancelled' && !isSoftDeletedRecord(o)
    );
    const validCashbook = (cashbook || []).filter((c) => c && !isSoftDeletedRecord(c));
    const hasTodayData =
      filterByPeriod(validOrders, 'today', now).length > 0 ||
      filterByPeriod(validCashbook, 'today', now).length > 0;
    if (hasTodayData) return now;
    let latest = null;
    [...validOrders, ...validCashbook].forEach((it) => {
      const d = parseItemDate(it);
      if (d && (!latest || d > latest)) latest = d;
    });
    return latest || now;
  }, [orders, cashbook]);

  const { effectivePeriodKey, rangeStart, rangeEnd } = useMemo(() => {
    const endDay = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate());
    if (customMatch) {
      const [sy, sm, sd] = customMatch[1].split('-').map(Number);
      const [ey, em, ed] = customMatch[2].split('-').map(Number);
      const s = new Date(sy, sm - 1, sd);
      const e = new Date(ey, em - 1, ed);
      const start = s <= e ? s : e;
      const end = s <= e ? e : s;
      return {
        effectivePeriodKey: `custom:${toIsoDate(start)}..${toIsoDate(end)}`,
        rangeStart: start,
        rangeEnd: end,
      };
    }
    if (period === '30d') {
      const start = new Date(endDay.getFullYear(), endDay.getMonth(), endDay.getDate() - 29);
      return {
        effectivePeriodKey: `custom:${toIsoDate(start)}..${toIsoDate(endDay)}`,
        rangeStart: start,
        rangeEnd: endDay,
      };
    }
    if (period === 'month') {
      const start = new Date(endDay.getFullYear(), endDay.getMonth(), 1);
      return {
        effectivePeriodKey: `custom:${toIsoDate(start)}..${toIsoDate(endDay)}`,
        rangeStart: start,
        rangeEnd: endDay,
      };
    }
    if (period === 'today') {
      return {
        effectivePeriodKey: `custom:${toIsoDate(endDay)}..${toIsoDate(endDay)}`,
        rangeStart: endDay,
        rangeEnd: endDay,
      };
    }
    const start = new Date(endDay.getFullYear(), endDay.getMonth(), endDay.getDate() - 6);
    return {
      effectivePeriodKey: '7d',
      rangeStart: start,
      rangeEnd: endDay,
    };
  }, [period, customMatch, anchorDate]);

  const dropdownPeriodValue = useMemo(() => {
    if (customMatch) return 'custom';
    if (period === '30d' || period === 'month' || period === '7d') return period;
    return '7d';
  }, [period, customMatch]);

  const handlePeriodDropdownChange = (val) => {
    if (val === 'custom') {
      setCustomPopoverOpen(true);
      return;
    }
    setCustomPopoverOpen(false);
    setPeriod(val);
  };

  const handleApplyCustomRange = (e) => {
    e.preventDefault();
    if (!customFrom || !customTo) return;
    const start = customFrom <= customTo ? customFrom : customTo;
    const end = customFrom <= customTo ? customTo : customFrom;
    setPeriod(`custom:${start}..${end}`);
    setCustomPopoverOpen(false);
  };

  const todayStats = useMemo(() => {
    const validOrders = (orders || []).filter(
      (o) => o && o.status !== 'refunded' && o.shippingStatus !== 'cancelled' && !isSoftDeletedRecord(o)
    );
    const validCashbook = (cashbook || []).filter((c) => c && !isSoftDeletedRecord(c));

    const todayOrders = filterByPeriod(validOrders, 'today', anchorDate);
    const todayCashbook = filterByPeriod(validCashbook, 'today', anchorDate);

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
      .filter((c) => c.type === 'in' && !isCapexCashbookEntry(c))
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const todayExpenses = todayCashbook
      .filter((c) => c.type === 'out' && !isCapexCashbookEntry(c))
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);

    const todayNetProfit = todayRevenue + todayExtraIn - todayCogs - todayExpenses;
    const todayMarginPct = todayRevenue > 0 ? Math.round((todayNetProfit / todayRevenue) * 100) : 0;
    const todayAvgOrder = todayOrders.length > 0 ? Math.round(todayRevenue / todayOrders.length) : 0;

    const priorRevenue = priorOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    let vsPriorState = 'none';
    let vsPriorText = '—';
    let vsPriorPct = null;
    if (priorRevenue === 0) {
      if (todayRevenue > 0) {
        vsPriorState = 'new';
        vsPriorText = 'Mới';
      }
    } else {
      const pct = Math.round(((todayRevenue - priorRevenue) / priorRevenue) * 100);
      vsPriorPct = pct;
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

    const openShifts = (shifts || []).filter((s) => s && !isSoftDeletedRecord(s) && s.status === 'open');
    const openShiftCash = openShifts.reduce((sum, s) => sum + (Number(s.openingCash) || 0), 0);

    return {
      anchorLabel: formatDateDmy(anchorDate),
      todayRevenue,
      todayOrderCount: todayOrders.length,
      todayAvgOrder,
      todayExpenses,
      todayCogs,
      todayCashOutTotal: todayExpenses + todayCogs,
      todayCashbookCount: todayCashbook.length,
      openShiftsCount: openShifts.length,
      openShiftCash,
      todayNetProfit,
      todayMarginPct,
      todayQr,
      todayCash,
      priorRevenue,
      vsPriorState,
      vsPriorText,
      vsPriorPct,
    };
  }, [orders, cashbook, products, shifts, anchorDate]);

  const periodSummary = useMemo(
    () => summarizePeriodFinancials({ orders, cashbook, products, period: effectivePeriodKey }),
    [orders, cashbook, products, effectivePeriodKey]
  );
  const { filteredOrders, filteredCashbook } = periodSummary;

  const costMap = useMemo(() => {
    const map = {};
    (products || []).forEach((p) => {
      const c = Number(p.cost) || 0;
      if (p.id) map[p.id] = c;
      if (p.name) map[p.name] = c;
      if (p.displayName) map[p.displayName] = c;
    });
    return map;
  }, [products]);

  // Complete day-by-day series across the entire active period + Fixed Cost Daily Allocation + CAPEX separation
  const {
    dailySeries,
    periodOperatingExpenses,
    periodNetProfit,
    capexTotal,
    fixedAllocatedTotal,
    waterfallMetrics,
    treemapNodes,
    paretoProducts,
  } = useMemo(() => {
    const dayKeys = [];
    const dayMap = new Map();
    const cursor = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), rangeStart.getDate());
    const limitEnd = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), rangeEnd.getDate());
    let guard = 0;
    while (cursor <= limitEnd && guard < 366) {
      const iso = toIsoDate(cursor);
      const label = `${String(cursor.getDate()).padStart(2, '0')}/${String(cursor.getMonth() + 1).padStart(2, '0')}`;
      const row = { key: iso, label, rev: 0, exp: 0, cogs: 0, net: 0 };
      dayKeys.push(iso);
      dayMap.set(iso, row);
      cursor.setDate(cursor.getDate() + 1);
      guard += 1;
    }
    if (dayKeys.length === 0) {
      const iso = toIsoDate(anchorDate);
      const label = `${String(anchorDate.getDate()).padStart(2, '0')}/${String(anchorDate.getMonth() + 1).padStart(2, '0')}`;
      dayKeys.push(iso);
      dayMap.set(iso, { key: iso, label, rev: 0, exp: 0, cogs: 0, net: 0 });
    }

    let totalRev = 0;
    let totalCogs = 0;
    let totalPlatformAndShip = 0;
    (filteredOrders || []).forEach((o) => {
      const d = parseItemDate(o);
      const amt = Number(o.total) || 0;
      const oCogs = (o.items || []).reduce((acc, it) => {
        const unitCost = costMap[it.id] ?? costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45);
        return acc + unitCost * (Number(it.qty) || 0);
      }, 0);
      totalRev += amt;
      totalCogs += oCogs;
      totalPlatformAndShip += Math.max(0, Number(o.platformFee) || 0);
      if (d) {
        const bucket = dayMap.get(toIsoDate(d));
        if (bucket) {
          bucket.rev += amt;
          bucket.cogs += oCogs;
        }
      }
    });

    let capexSum = 0;
    let fixedPool = 0;
    let payrollAndRent = 0;
    let shipAndOther = totalPlatformAndShip;
    let operatingExpSum = 0;
    const expenseBucketMap = new Map();

    (filteredCashbook || [])
      .filter((c) => c && c.source !== 'pos_order')
      .forEach((c) => {
        const d = parseItemDate(c);
        const amt = Math.max(0, Number(c.amount) || 0);
        if (!amt) return;
        const bucket = d ? dayMap.get(toIsoDate(d)) : null;

        if (isCapexCashbookEntry(c)) {
          if (c.type === 'out') {
            capexSum += amt;
            if (!excludeCapex) {
              operatingExpSum += amt;
              if (bucket) bucket.exp += amt;
              expenseBucketMap.set('Đầu tư & Tài sản (CAPEX)', (expenseBucketMap.get('Đầu tư & Tài sản (CAPEX)') || 0) + amt);
            }
          }
          return;
        }

        if (c.type === 'in') {
          totalRev += amt;
          if (bucket) bucket.rev += amt;
          return;
        }

        if (c.type === 'out') {
          const grp = classifyExpenseGroup(c);
          const raw = `${c.expenseGroup || ''} ${c.category || ''} ${c.title || ''}`.toLowerCase();
          if (grp === 'Nhân viên' || grp === 'Mặt bằng' || raw.includes('lương') || raw.includes('mặt bằng') || raw.includes('thuê')) {
            payrollAndRent += amt;
            expenseBucketMap.set(grp === 'Nhân viên' ? 'Lương & Nhân sự' : 'Mặt bằng', (expenseBucketMap.get(grp === 'Nhân viên' ? 'Lương & Nhân sự' : 'Mặt bằng') || 0) + amt);
          } else if (grp !== 'Nhập hàng' && !raw.includes('nhập hàng')) {
            shipAndOther += amt;
            const bName = raw.includes('ship') || raw.includes('vận chuyển') || raw.includes('phí sàn') ? 'Ship & Phí sàn' : (grp || 'Chi khác');
            expenseBucketMap.set(bName, (expenseBucketMap.get(bName) || 0) + amt);
          } else {
            expenseBucketMap.set('Nhập hàng', (expenseBucketMap.get('Nhập hàng') || 0) + amt);
          }

          operatingExpSum += amt;
          if (allocateFixedDaily && isFixedOperatingExpense(c)) {
            fixedPool += amt;
          } else if (bucket) {
            bucket.exp += amt;
          }
        }
      });

    if (allocateFixedDaily && fixedPool > 0 && dayKeys.length > 0) {
      const perDay = Math.round(fixedPool / dayKeys.length);
      let rem = fixedPool - perDay * dayKeys.length;
      dayKeys.forEach((k, idx) => {
        const b = dayMap.get(k);
        if (!b) return;
        const extra = idx === dayKeys.length - 1 ? rem : 0;
        b.exp += perDay + extra;
      });
    }

    const dailyList = dayKeys.map((k) => {
      const row = dayMap.get(k);
      const net = row.rev - row.cogs - row.exp;
      return { ...row, net };
    });

    const wfNet = totalRev - totalCogs - payrollAndRent - shipAndOther;

    // Treemap data: Cost & expense structure (break down COGS by product category when <= 1 cost group)
    const tmEntries = [];
    if (totalCogs > 0) tmEntries.push({ name: 'Giá vốn hàng bán', value: totalCogs });
    expenseBucketMap.forEach((val, key) => {
      if (val > 0) tmEntries.push({ name: key, value: val });
    });
    if (totalPlatformAndShip > 0) {
      tmEntries.push({ name: 'Phí sàn TMĐT', value: totalPlatformAndShip });
    }
    if (tmEntries.length <= 1 && totalCogs > 0) {
      const prodCatMap = new Map();
      (products || []).forEach((p) => {
        if (!p) return;
        const catName = String(p.category || p.group || 'Khác').trim() || 'Khác';
        if (p.id) prodCatMap.set(p.id, catName);
        if (p.name) prodCatMap.set(p.name, catName);
        if (p.displayName) prodCatMap.set(p.displayName, catName);
      });
      const cogsByCat = new Map();
      (filteredOrders || []).forEach((o) => {
        (o.items || []).forEach((it) => {
          const unitCost = costMap[it.id] ?? costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45);
          const itemCogs = Math.max(0, unitCost * (Number(it.qty) || 0));
          if (!itemCogs) return;
          const catName = String(it.category || prodCatMap.get(it.id) || prodCatMap.get(it.name) || 'Khác').trim() || 'Khác';
          cogsByCat.set(catName, (cogsByCat.get(catName) || 0) + itemCogs);
        });
      });
      if (cogsByCat.size > 1) {
        tmEntries.length = 0;
        cogsByCat.forEach((val, catName) => {
          if (val > 0) tmEntries.push({ name: catName, value: val });
        });
      }
    }
    const palette = [primaryColor, secondaryColor, accentColor, darkenHex(primaryColor, 0.2), darkenHex(secondaryColor, 0.18), '#64748b'];
    const tmNodes = tmEntries
      .sort((a, b) => b.value - a.value)
      .slice(0, 8)
      .map((item, idx) => ({
        name: item.name,
        value: item.value,
        itemStyle: { color: palette[idx % palette.length] },
      }));

    // Pareto 80/20 product revenue distribution
    const prodRevMap = new Map();
    (filteredOrders || []).forEach((o) => {
      (o.items || []).forEach((it) => {
        const name = String(it.name || it.displayName || it.id || '').trim();
        if (!name) return;
        const rev = Math.max(0, (Number(it.price) || 0) * (Number(it.qty) || 0) - (Number(it.itemDiscount) || 0));
        if (!rev) return;
        prodRevMap.set(name, (prodRevMap.get(name) || 0) + rev);
      });
    });
    const sortedProds = Array.from(prodRevMap.entries())
      .map(([name, revenue]) => ({ name, revenue }))
      .sort((a, b) => b.revenue - a.revenue);
    const totalProdRev = sortedProds.reduce((s, x) => s + x.revenue, 0);
    let runningRev = 0;
    const paretoList = sortedProds.slice(0, 10).map((item) => {
      runningRev += item.revenue;
      const cumPct = totalProdRev > 0 ? Math.min(100, Math.round((runningRev / totalProdRev) * 1000) / 10) : 0;
      return { ...item, cumPct };
    });

    return {
      dailySeries: dailyList,
      periodOperatingExpenses: operatingExpSum,
      periodNetProfit: totalRev - totalCogs - operatingExpSum,
      capexTotal: capexSum,
      fixedAllocatedTotal: fixedPool,
      waterfallMetrics: {
        revenue: totalRev,
        cogs: totalCogs,
        payrollAndRent,
        shipAndOther,
        netProfit: wfNet,
      },
      treemapNodes: tmNodes,
      paretoProducts: paretoList,
    };
  }, [
    rangeStart,
    rangeEnd,
    anchorDate,
    filteredOrders,
    filteredCashbook,
    products,
    costMap,
    allocateFixedDaily,
    excludeCapex,
    primaryColor,
    secondaryColor,
    accentColor,
  ]);

  const actionQueue = useMemo(() => {
    const nowMs = Date.now();
    const valid = (orders || []).filter(
      (o) => o && o.status !== 'refunded' && o.shippingStatus !== 'cancelled' && !isSoftDeletedRecord(o)
    );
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

    let orderOverdueCount = 0;
    let orderDueSoonCount = 0;
    valid.forEach((o) => {
      const dl = getOrderDeadlineAlert(o, nowMs);
      if (dl.level === 'overdue') orderOverdueCount += 1;
      else if (dl.level === 'due_soon') orderDueSoonCount += 1;
    });

    let bookingOverdueCount = 0;
    let bookingDueSoonCount = 0;
    (bookings || []).forEach((b) => {
      const dl = getBookingDeadlineAlert(b, nowMs);
      if (dl.level === 'overdue') bookingOverdueCount += 1;
      else if (dl.level === 'due_soon') bookingDueSoonCount += 1;
    });

    const deadlineOrderCount = orderOverdueCount + orderDueSoonCount;
    const deadlineBookingCount = bookingOverdueCount + bookingDueSoonCount;
    const deadlineOverdueCount = orderOverdueCount + bookingOverdueCount;
    const deadlineDueSoonCount = orderDueSoonCount + bookingDueSoonCount;
    const deadlineTotalCount = deadlineOrderCount + deadlineBookingCount;

    return {
      debtCount: debtOrders.length,
      debtTotal,
      pendingCount: pendingOrders.length,
      pendingTotal,
      deadlineOrderCount,
      deadlineBookingCount,
      deadlineOverdueCount,
      deadlineDueSoonCount,
      deadlineTotalCount,
    };
  }, [orders, bookings]);

  const dueFollowUpCustomers = useMemo(() => {
    const nowMs = Date.now();
    const list = [];
    (partners || []).forEach((p) => {
      const alert = getCustomerFollowUpAlert(p, nowMs, 3);
      if (alert.level === 'overdue' || alert.level === 'today' || alert.level === 'upcoming') {
        list.push({ partner: p, alert });
      }
    });
    list.sort((a, b) => (a.alert.diffDays ?? 99) - (b.alert.diffDays ?? 99));
    return list;
  }, [partners]);

  const dueVehicleMaintenance = useMemo(
    () => getVehicleMaintenanceAlerts(partners, Date.now(), 7),
    [partners]
  );

  const duePickupOrders = useMemo(() => {
    const nowMs = Date.now();
    return (orders || [])
      .filter((o) => o && o.status !== 'cancelled' && o.shippingStatus !== 'cancelled' && o.status !== 'refunded')
      .map((o) => ({ order: o, alert: getOrderDeadlineAlert(o, nowMs) }))
      .filter((item) => item.alert.level === 'overdue' || item.alert.level === 'due_soon')
      .sort((a, b) => (a.alert.level === 'overdue' ? -1 : 1) - (b.alert.level === 'overdue' ? -1 : 1));
  }, [orders]);

  const handleZaloPickupReminder = async (order) => {
    if (!order) return;
    const shopLabel = shopBrand?.shopName || workspace?.shopName || 'Cửa hàng';
    const sched = [order.returnTime, order.returnDate].filter(Boolean).join(' ');
    const text = `Chào ${order.customerName || 'Anh/Chị'}, ${shopLabel} xin nhắc đơn ${order.id}${sched ? ` (hẹn trả ${sched})` : ''} đã đến lịch lấy đồ. Anh/Chị sắp xếp ghé nhận giúp tiệm nhé!`;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {}
    const zaloPhone = formatZaloPhone(order.customerPhone);
    if (zaloPhone && typeof window !== 'undefined') {
      window.open(`https://zalo.me/${zaloPhone}`, '_blank', 'noopener,noreferrer');
      onToast?.(`Đã sao chép lời nhắc lấy đồ & mở Zalo ${zaloPhone}.`, 'success');
    } else {
      onToast?.('Đã sao chép nội dung nhắc lấy đồ.', 'info');
    }
  };

  const handleZaloFollowUpReminder = async (partner) => {
    if (!partner) return;
    const text = buildFollowUpReminderMessage(partner, shopBrand?.shopName || workspace?.shopName || '');
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {}
    const zaloPhone = formatZaloPhone(partner.phone);
    if (zaloPhone && typeof window !== 'undefined') {
      window.open(`https://zalo.me/${zaloPhone}`, '_blank', 'noopener,noreferrer');
      onToast?.(`Đã sao chép lời nhắc & mở Zalo ${zaloPhone}.`, 'success');
    } else {
      onToast?.('Đã sao chép nội dung nhắc lịch hẹn (khách chưa có SĐT Zalo hợp lệ).', 'info');
    }
  };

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

  const lowStockItems = useMemo(
    () =>
      (products || []).filter(
        (p) =>
          p &&
          !isSoftDeletedRecord(p) &&
          !p.isMaterial &&
          !p.isSemiFinished &&
          Number(p.stock ?? 0) <= Number(p.minStock ?? 5)
      ),
    [products]
  );

  const showLowStockAlert = workspace?.notificationSettings?.lowStockAlert !== false;
  const showCodDebtDueAlert = workspace?.notificationSettings?.codDebtDueAlert !== false;

  const resolvedSecConfig = useMemo(
    () => workspace?.securityConfig || securityConfig || null,
    [workspace?.securityConfig, securityConfig]
  );
  const setupProgress = useMemo(
    () => evaluateStoreSetup({ workspace, shopBrand, products, staffList, orders, securityConfig: resolvedSecConfig }),
    [workspace, shopBrand, products, staffList, orders, resolvedSecConfig]
  );

  const resolvedProductsCount = useMemo(
    () =>
      productsCount !== undefined && productsCount !== null
        ? Math.max(0, Number(productsCount) || 0)
        : (products || []).filter((p) => p && !isSoftDeletedRecord(p)).length,
    [productsCount, products]
  );
  const resolvedMonthlyOrdersCount = useMemo(
    () =>
      monthlyOrdersCount !== undefined && monthlyOrdersCount !== null
        ? Math.max(0, Number(monthlyOrdersCount) || 0)
        : filterByPeriod(
            (orders || []).filter((o) => o && !isSoftDeletedRecord(o) && o.shippingStatus !== 'cancelled'),
            'month'
          ).length,
    [monthlyOrdersCount, orders]
  );
  const resolvedStaffCount = useMemo(
    () =>
      staffCount !== undefined && staffCount !== null
        ? Math.max(0, Number(staffCount) || 0)
        : (staffList || []).filter((e) => e && e.loginEnabled && e.status !== 'inactive' && !isSoftDeletedRecord(e)).length,
    [staffCount, staffList]
  );
  const resolvedDevicesCount = useMemo(
    () => (devicesCount !== undefined && devicesCount !== null ? Math.max(1, Number(devicesCount) || 1) : 1),
    [devicesCount]
  );
  const resolvedBranchesCount = useMemo(
    () => (branchesCount !== undefined && branchesCount !== null ? Math.max(1, Number(branchesCount) || 1) : 1),
    [branchesCount]
  );
  const resolvedWarehousesCount = useMemo(
    () => (warehousesCount !== undefined && warehousesCount !== null ? Math.max(1, Number(warehousesCount) || 1) : 1),
    [warehousesCount]
  );
  const resolvedProActionsCount = useMemo(
    () => (proActionsCount !== undefined && proActionsCount !== null ? Math.max(0, Number(proActionsCount) || 0) : 0),
    [proActionsCount]
  );
  const usageMeters = useMemo(
    () =>
      buildUsageMeters({
        limits: limits || undefined,
        productsCount: resolvedProductsCount,
        monthlyOrdersCount: resolvedMonthlyOrdersCount,
        staffCount: resolvedStaffCount,
        devicesCount: resolvedDevicesCount,
        branchesCount: resolvedBranchesCount,
        warehousesCount: resolvedWarehousesCount,
        proActionsCount: resolvedProActionsCount,
        entitlement: activeEntitlement,
      }),
    [
      limits,
      resolvedProductsCount,
      resolvedMonthlyOrdersCount,
      resolvedStaffCount,
      resolvedDevicesCount,
      resolvedBranchesCount,
      resolvedWarehousesCount,
      resolvedProActionsCount,
      activeEntitlement,
    ]
  );
  const resolvedTierLabel = getTierDisplayName(activeEntitlement?.tier || tier || 'free');
  const trialState = useMemo(
    () => resolveTrialWindowState({ tier, entitlement: activeEntitlement, workspace, user }),
    [tier, activeEntitlement, workspace, user]
  );
  const fairUseMeters = useMemo(
    () =>
      buildUsageMeters({
        limits: TRIAL_FAIR_USE_LIMITS,
        productsCount: resolvedProductsCount,
        monthlyOrdersCount: resolvedMonthlyOrdersCount,
        staffCount: resolvedStaffCount,
        devicesCount: resolvedDevicesCount,
        branchesCount: resolvedBranchesCount,
        warehousesCount: resolvedWarehousesCount,
        proActionsCount: resolvedProActionsCount,
        entitlement: activeEntitlement,
      }),
    [
      resolvedProductsCount,
      resolvedMonthlyOrdersCount,
      resolvedStaffCount,
      resolvedDevicesCount,
      resolvedBranchesCount,
      resolvedWarehousesCount,
      resolvedProActionsCount,
      activeEntitlement,
    ]
  );
  const postTrialFreeMeters = useMemo(
    () =>
      buildUsageMeters({
        limits: PLAN_LIMITS.free,
        productsCount: resolvedProductsCount,
        monthlyOrdersCount: resolvedMonthlyOrdersCount,
        staffCount: resolvedStaffCount,
        devicesCount: resolvedDevicesCount,
        branchesCount: resolvedBranchesCount,
        warehousesCount: resolvedWarehousesCount,
        proActionsCount: resolvedProActionsCount,
        entitlement: null,
      }),
    [
      resolvedProductsCount,
      resolvedMonthlyOrdersCount,
      resolvedStaffCount,
      resolvedDevicesCount,
      resolvedBranchesCount,
      resolvedWarehousesCount,
      resolvedProActionsCount,
    ]
  );
  const coreMeterKeys = useMemo(() => new Set(['products', 'orders', 'staff', 'exports']), []);
  const hasHighFairUse = useMemo(
    () => fairUseMeters.some((m) => coreMeterKeys.has(m.key) && (m.isWarning || m.isExhausted || m.pct >= 80)),
    [fairUseMeters, coreMeterKeys]
  );
  const hasFreeOverOrNear = useMemo(
    () => postTrialFreeMeters.some((m) => coreMeterKeys.has(m.key) && (m.isWarning || m.isExhausted || m.pct >= 80)),
    [postTrialFreeMeters, coreMeterKeys]
  );
  const hasPaidOverOrNear = useMemo(
    () => usageMeters.some((m) => coreMeterKeys.has(m.key) && (m.isWarning || m.isExhausted || m.pct >= 80)),
    [usageMeters, coreMeterKeys]
  );

  const liveFeed = useMemo(() => {
    const events = [];

    (auditLogs || []).forEach((l) => {
      const ts = parseTimestampMs(l, l.timeStr);
      if (!ts) return;
      const dt = new Date(ts);
      events.push({
        id: `log:${l.id || ts}`,
        kind: 'audit',
        filterGroup: 'other',
        dotColor: 'bg-slate-400',
        title: l.summary || l.module || 'Thao tác hệ thống',
        code: l.id || l.module || 'LOG',
        timeHm: formatTimelineHm(dt),
        timeLabel: formatTimelineHmDm(dt),
        ts,
      });
    });

    (orders || []).slice(0, 40).forEach((o) => {
      const ts = parseTimestampMs(o, o.timeStr);
      if (!ts) return;
      const dt = new Date(ts);
      const cust = o.customerName ? ` • ${o.customerName}` : '';
      events.push({
        id: `ord:${o.id}`,
        kind: 'order',
        filterGroup: 'sale',
        dotColor: 'bg-emerald-500', // semantic-status
        title: `Bán đơn${cust ? cust : ` ${o.id}`}`,
        code: o.id,
        amountText: `+${formatVnd(o.total)}`,
        amountTone: 'text-emerald-700', // semantic-status
        timeHm: formatTimelineHm(dt),
        timeLabel: formatTimelineHmDm(dt),
        ts,
      });
    });

    (stockIns || []).slice(0, 30).forEach((s) => {
      const ts = parseTimestampMs(s, s.timeStr);
      if (!ts) return;
      const dt = new Date(ts);
      const isStocktake = s.slipType === 'KIEM_KE';
      events.push({
        id: `stk:${s.id}`,
        kind: 'stockin',
        filterGroup: 'stock',
        dotColor: 'bg-amber-500',
        title: `${isStocktake ? 'Kiểm kho' : 'Nhập kho'} ${s.productName || s.productId || ''}`.trim(),
        code: s.id,
        amountText: s.totalAmount ? formatVnd(s.totalAmount) : `${s.qty ?? 0} SP`,
        amountTone: 'text-slate-700',
        timeHm: formatTimelineHm(dt),
        timeLabel: formatTimelineHmDm(dt),
        ts,
      });
    });

    (shifts || []).slice(0, 20).forEach((sh) => {
      const ts = parseTimestampMs(sh, sh.closedAtStr || sh.openedAtStr);
      if (!ts) return;
      const dt = new Date(ts);
      events.push({
        id: `shf:${sh.id}`,
        kind: 'shift',
        filterGroup: 'other',
        dotColor: 'bg-slate-400',
        title: `${sh.status === 'closed' ? 'Chốt ca' : 'Mở ca'} ${sh.shiftSlot || ''}`.trim(),
        code: sh.id,
        amountText: sh.status === 'closed' ? formatVnd(sh.closingCash) : formatVnd(sh.openingCash),
        amountTone: 'text-slate-700',
        timeHm: formatTimelineHm(dt),
        timeLabel: formatTimelineHmDm(dt),
        ts,
      });
    });

    (cashbook || [])
      .filter((c) => c.source !== 'pos_order')
      .slice(0, 30)
      .forEach((c) => {
        if (isManager && c.type === 'out') return;
        const ts = parseTimestampMs(c, c.time);
        if (!ts) return;
        const dt = new Date(ts);
        const isOut = c.type === 'out';
        const isDebt = c.type === 'debt';
        events.push({
          id: `cb:${c.id}`,
          kind: 'cashbook',
          filterGroup: isOut || isDebt ? 'expense' : 'sale',
          dotColor: isOut ? 'bg-rose-500' : isDebt ? 'bg-amber-500' : 'bg-emerald-500', // semantic-status
          title: c.title || c.id,
          code: c.id,
          amountText: `${isOut ? '-' : '+'}${formatVnd(c.amount)}`,
          amountTone: isOut ? 'text-rose-600' : isDebt ? 'text-amber-600' : 'text-emerald-700', // semantic-status
          timeHm: formatTimelineHm(dt),
          timeLabel: formatTimelineHmDm(dt),
          ts,
        });
      });

    return events.sort((a, b) => b.ts - a.ts).slice(0, 40);
  }, [auditLogs, orders, stockIns, shifts, cashbook, isManager]);

  const filteredLiveFeed = useMemo(() => {
    const list =
      liveFeedFilter === 'all'
        ? liveFeed
        : liveFeed.filter((ev) => ev.filterGroup === liveFeedFilter);
    return list.slice(0, 14);
  }, [liveFeed, liveFeedFilter]);

  // Main Chart: Smooth Area + Bar with 3 brand colors & complete date labels
  const mainChartOption = useMemo(() => {
    const labels = dailySeries.map((d) => d.label);
    const showAllDates = dailySeries.length <= 32;
    const series = [
      {
        name: 'Doanh thu',
        type: 'line',
        smooth: true,
        symbolSize: dailySeries.length > 15 ? 3 : 5,
        lineStyle: { width: 2.5, color: primaryColor },
        itemStyle: { color: primaryColor },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: `${primaryColor}38` },
            { offset: 1, color: `${primaryColor}05` },
          ]),
        },
        data: dailySeries.map((d) => Math.max(0, Number(d.rev) || 0)),
      },
    ];

    if (!isManager) {
      series.push(
        {
          name: 'Lãi ròng',
          type: 'line',
          smooth: true,
          symbolSize: dailySeries.length > 15 ? 3 : 5,
          lineStyle: { width: 2, color: accentColor },
          itemStyle: { color: accentColor },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: `${accentColor}26` },
              { offset: 1, color: `${accentColor}04` },
            ]),
          },
          data: dailySeries.map((d) => Number(d.net) || 0),
        },
        {
          name: 'Chi phí',
          type: 'bar',
          barMaxWidth: 10,
          itemStyle: { color: secondaryColor, borderRadius: [3, 3, 0, 0] },
          data: dailySeries.map((d) => Math.max(0, Number(d.exp) || 0)),
        }
      );
    }

    return {
      animation: true,
      animationDuration: 550,
      animationEasing: 'cubicOut',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
        formatter: (params) => {
          const idx = params?.[0]?.dataIndex ?? 0;
          const row = dailySeries[idx];
          if (!row) return '';
          const lines = [
            `<div style="font-weight:700;margin-bottom:3px">${row.label}</div>`,
            `<div>Doanh thu: <b>${formatVnd(row.rev)}</b></div>`,
          ];
          if (!isManager) {
            lines.push(`<div>Chi phí: <b>${formatVnd(row.exp)}</b></div>`);
            lines.push(`<div>Lãi ròng: <b>${formatVnd(row.net)}</b></div>`);
          }
          return lines.join('');
        },
      },
      legend: {
        top: 0,
        right: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { fontSize: 11, color: '#64748b' },
      },
      grid: { top: 30, right: 16, bottom: dailySeries.length > 14 ? 42 : 26, left: 52 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#64748b',
          fontSize: 10.5,
          interval: showAllDates ? 0 : 'auto',
          rotate: dailySeries.length > 14 ? 40 : 0,
        },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
        axisLabel: { color: '#94a3b8', fontSize: 11, formatter: (v) => formatShort(v) },
      },
      series,
    };
  }, [dailySeries, isManager, primaryColor, secondaryColor, accentColor]);

  // Owner Chart Left: Waterfall Lãi/Lỗ
  const waterfallOption = useMemo(() => {
    const { revenue, cogs, payrollAndRent, shipAndOther, netProfit } = waterfallMetrics;
    let curr = revenue;
    const baseData = [0];
    const barData = [
      {
        value: Math.max(0, revenue),
        signed: revenue,
        itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] },
      },
    ];
    const connectorLines = [];

    [
      { val: cogs, color: secondaryColor },
      { val: payrollAndRent, color: accentColor },
      { val: shipAndOther, color: secondaryColor },
    ].forEach((step, idx) => {
      const colIdx = idx + 1;
      const amt = Math.max(0, Number(step.val) || 0);
      if (amt === 0) {
        baseData.push('-');
        barData.push({ value: '-', signed: 0 });
        connectorLines.push([
          { coord: [colIdx - 1, curr] },
          { coord: [colIdx, curr] },
        ]);
      } else {
        const next = curr - amt;
        baseData.push(Math.min(curr, next));
        barData.push({
          value: amt,
          signed: -amt,
          itemStyle: { color: step.color, borderRadius: [4, 4, 0, 0] },
        });
        curr = next;
      }
    });

    baseData.push(netProfit >= 0 ? 0 : netProfit);
    barData.push({
      value: Math.abs(netProfit),
      signed: netProfit,
      itemStyle: {
        color: netProfit >= 0 ? primaryColor : '#e11d48',
        borderRadius: netProfit >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4],
      },
      label: {
        show: true,
        position: netProfit >= 0 ? 'top' : 'bottom',
        fontSize: 10.5,
        fontWeight: 600,
        color: netProfit >= 0 ? primaryColor : '#e11d48',
        formatter: () => formatShort(netProfit),
      },
    });

    return {
      animation: true,
      animationDuration: 500,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
        formatter: (params) => {
          const idx = params?.[0]?.dataIndex ?? 0;
          const labels = ['Doanh thu', 'Giá vốn', 'Lương & Mặt bằng', 'Ship & Khác', 'Lãi ròng'];
          const signed = barData[idx]?.signed ?? 0;
          const prefix = signed > 0 && idx === 4 ? '+' : '';
          return `<div><b>${labels[idx]}</b></div><div>${prefix}${formatVnd(signed)}</div>`;
        },
      },
      grid: { top: 26, right: 12, bottom: 28, left: 52 },
      xAxis: {
        type: 'category',
        data: ['Doanh thu', '-Giá vốn', '-Lương & MB', '-Ship & Khác', 'Lãi ròng'],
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
          name: 'Nền',
          type: 'bar',
          stack: 'waterfall',
          silent: true,
          itemStyle: { borderColor: 'transparent', color: 'transparent' },
          emphasis: { itemStyle: { borderColor: 'transparent', color: 'transparent' } },
          data: baseData,
        },
        {
          name: 'Dòng tiền Lãi/Lỗ',
          type: 'bar',
          stack: 'waterfall',
          barMaxWidth: 32,
          data: barData,
          markLine: connectorLines.length
            ? {
                symbol: 'none',
                silent: true,
                lineStyle: { color: '#cbd5e1', type: 'solid', width: 1.5 },
                label: { show: false },
                data: connectorLines,
              }
            : undefined,
        },
      ],
    };
  }, [waterfallMetrics, primaryColor, secondaryColor, accentColor]);

  // Owner Chart Right: Treemap or Pareto 80/20
  const treemapOption = useMemo(() => {
    const totalTm = treemapNodes.reduce((s, x) => s + (Number(x.value) || 0), 0);
    return {
      animation: true,
      animationDuration: 450,
      tooltip: {
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
        formatter: (p) => {
          const val = Number(p.value) || 0;
          const pct = totalTm > 0 ? Math.round((val / totalTm) * 100) : 0;
          return `${p.name}: <b>${formatVnd(val)}</b> (${pct}%)`;
        },
      },
      series: [
        {
          name: 'Cơ cấu chi phí',
          type: 'treemap',
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          top: 6,
          right: 4,
          bottom: 6,
          left: 4,
          label: {
            show: true,
            color: '#ffffff',
            fontSize: 11,
            fontWeight: 600,
            formatter: (p) => {
              const val = Number(p.value) || 0;
              const pct = totalTm > 0 ? Math.round((val / totalTm) * 100) : 0;
              return `${p.name} • ${formatShort(val)} (${pct}%)`;
            },
          },
          itemStyle: { borderColor: '#ffffff', borderWidth: 2, gapWidth: 2 },
          data: treemapNodes.length
            ? treemapNodes
            : [{ name: 'Chưa phát sinh chi phí', value: 1, itemStyle: { color: '#cbd5e1' } }],
        },
      ],
    };
  }, [treemapNodes]);

  const paretoOption = useMemo(() => {
    const hasItems = paretoProducts.length > 0;
    const names = hasItems
      ? paretoProducts.map((p) => (p.name.length > 12 ? `${p.name.slice(0, 11)}…` : p.name))
      : ['Chưa có'];
    return {
      animation: true,
      animationDuration: 450,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
        formatter: (params) => {
          const idx = params?.[0]?.dataIndex ?? 0;
          const item = paretoProducts[idx];
          if (!item) return 'Chưa có dữ liệu';
          return [
            `<div style="font-weight:700;margin-bottom:2px">${item.name}</div>`,
            `<div>Doanh thu: <b>${formatVnd(item.revenue)}</b></div>`,
            `<div>Tích lũy: <b>${item.cumPct}%</b></div>`,
          ].join('');
        },
      },
      legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: '#64748b' } },
      grid: { top: 28, right: 42, bottom: 34, left: 50 },
      xAxis: {
        type: 'category',
        data: names,
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
        axisLabel: { color: '#64748b', fontSize: 10.5, interval: 0, rotate: paretoProducts.length > 5 ? 25 : 0 },
      },
      yAxis: [
        {
          type: 'value',
          splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
          axisLabel: { color: '#94a3b8', fontSize: 11, formatter: (v) => formatShort(v) },
        },
        {
          type: 'value',
          min: 0,
          max: 100,
          splitLine: { show: false },
          axisLabel: { color: '#94a3b8', fontSize: 11, formatter: '{value}%' },
        },
      ],
      series: [
        {
          name: 'Doanh thu SP',
          type: 'bar',
          barMaxWidth: 24,
          itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] },
          data: hasItems ? paretoProducts.map((p) => p.revenue) : [0],
        },
        {
          name: '% Tích lũy',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 5,
          lineStyle: { width: 2, color: secondaryColor },
          itemStyle: { color: secondaryColor },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { type: 'dashed', color: accentColor, width: 1.5 },
            label: { formatter: '80%', fontSize: 10, color: accentColor },
            data: [{ yAxis: 80 }],
          },
          data: hasItems ? paretoProducts.map((p) => p.cumPct) : [0],
        },
      ],
    };
  }, [paretoProducts, primaryColor, secondaryColor, accentColor]);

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
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto fdl-thin-scroll">
        {isLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_250px] xl:grid-cols-[minmax(0,1fr)_265px] gap-3 items-stretch animate-pulse">
            <div className="min-w-0 flex flex-col gap-3">
              <div className="grid grid-cols-2 xl:grid-cols-5 gap-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-20 rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                    <div className="h-3 w-20 rounded bg-slate-100" />
                    <div className="h-5 w-24 rounded bg-slate-200/70" />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 xl:grid-cols-6 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-20 rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                    <div className="h-3 w-20 rounded bg-slate-100" />
                    <div className="h-5 w-20 rounded bg-slate-200/70" />
                  </div>
                ))}
              </div>
              <div className="h-80 rounded-xl border border-slate-200 bg-white p-4" />
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                <div className="h-72 rounded-xl border border-slate-200 bg-white p-4" />
                <div className="h-72 rounded-xl border border-slate-200 bg-white p-4" />
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <div className="h-28 rounded-xl border border-slate-200 bg-white p-4" />
              <div className="h-48 rounded-xl border border-slate-200 bg-white p-4" />
              <div className="flex-1 min-h-[260px] rounded-xl border border-slate-200 bg-white p-4" />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_250px] xl:grid-cols-[minmax(0,1fr)_265px] gap-3 items-stretch pb-4 lg:pb-0">
            {/* LEFT COLUMN: 2 KPI rows + Main Chart + Owner 2-chart row + Top 10 pair */}
            <div className="min-w-0 flex flex-col gap-3">
              {/* KPI Row 1 (no header bar, text-base numbers, role-gated) */}
              <section data-tour="dash-kpis" className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div
                  className={`grid grid-cols-2 ${
                    isManager ? 'md:grid-cols-3' : 'md:grid-cols-3 xl:grid-cols-5'
                  } divide-y xl:divide-y-0 md:divide-x divide-slate-100`}
                >
                  <div className="px-3.5 py-3 space-y-0.5 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-normal text-slate-900 truncate">Doanh thu hôm nay</span>
                      <span className="text-[11px] font-light text-slate-600 shrink-0 tabular-nums">
                        {todayStats.anchorLabel}
                      </span>
                    </div>
                    <div className="font-heading text-base font-bold text-slate-900 tabular-nums truncate">
                      <AnimatedNumber value={todayStats.todayRevenue} formatter={formatVnd} enabled={!isLoading} />
                    </div>
                    <div className="text-[11px] font-light text-slate-700 tabular-nums truncate">
                      QR {formatShort(todayStats.todayQr)} • Mặt {formatShort(todayStats.todayCash)}
                    </div>
                  </div>

                  <div className="px-3.5 py-3 space-y-0.5 min-w-0">
                    <div className="text-xs font-normal text-slate-900 truncate">Số đơn</div>
                    <div className="font-heading text-base font-bold text-slate-900 tabular-nums truncate">
                      <AnimatedNumber
                        value={todayStats.todayOrderCount}
                        formatter={(v) => `${Math.round(v)} đơn`}
                        enabled={!isLoading}
                      />
                    </div>
                    <div className="text-[11px] font-light text-slate-700 tabular-nums truncate">
                      TB/đơn: {formatVnd(todayStats.todayAvgOrder)}
                    </div>
                  </div>

                  {!isManager && (
                    <div className="px-3.5 py-3 space-y-0.5 min-w-0">
                      <div className="text-xs font-normal text-slate-900 truncate">Chi phí &amp; Giá vốn</div>
                      <div className="font-heading text-base font-bold text-slate-900 tabular-nums truncate">
                        <AnimatedNumber value={todayStats.todayCashOutTotal} formatter={formatVnd} enabled={!isLoading} />
                      </div>
                      <div className="text-[11px] font-light text-slate-700 tabular-nums truncate">
                        Chi {formatShort(todayStats.todayExpenses)} • Vốn {formatShort(todayStats.todayCogs)}
                      </div>
                    </div>
                  )}

                  {!isManager && (
                    <div className="px-3.5 py-3 space-y-0.5 min-w-0">
                      <div className="text-xs font-normal text-slate-900 truncate">Lãi ròng ước tính</div>
                      <div
                        className={`font-heading text-base font-bold tabular-nums truncate ${
                          todayStats.todayNetProfit < 0 ? 'text-rose-600' : 'text-emerald-700' // semantic-status
                        }`}
                      >
                        <AnimatedNumber value={todayStats.todayNetProfit} formatter={formatVnd} enabled={!isLoading} />
                      </div>
                      <div className="text-[11px] font-light text-slate-700 tabular-nums truncate">
                        Biên ước tính: {todayStats.todayMarginPct}%
                      </div>
                    </div>
                  )}

                  <div
                    className={`px-3.5 py-3 space-y-0.5 min-w-0 ${
                      isManager ? 'col-span-2 md:col-span-1' : 'col-span-2 md:col-span-2 xl:col-span-1'
                    }`}
                  >
                    <div className="text-xs font-normal text-slate-900 truncate">So sánh kỳ trước</div>
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-heading text-base font-bold tabular-nums truncate ${
                          todayStats.vsPriorState === 'up' || todayStats.vsPriorState === 'new'
                            ? 'text-emerald-700' // semantic-status
                            : todayStats.vsPriorState === 'down'
                            ? 'text-rose-600'
                            : 'text-slate-700'
                        }`}
                      >
                        {todayStats.vsPriorState === 'up' ||
                        todayStats.vsPriorState === 'down' ||
                        todayStats.vsPriorState === 'flat' ? (
                          <AnimatedNumber
                            value={todayStats.vsPriorPct}
                            formatter={(v) => {
                              const rounded = Math.round(v);
                              return rounded > 0 ? `+${rounded}%` : `${rounded}%`;
                            }}
                            enabled={!isLoading}
                          />
                        ) : (
                          todayStats.vsPriorText
                        )}
                      </span>
                      {todayStats.vsPriorState === 'new' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--fdl-primary-text)] shrink-0">
                          <span>Phát sinh mới</span>
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-light text-slate-700 tabular-nums truncate">
                      Hôm qua: {formatVnd(todayStats.priorRevenue)}
                    </div>
                  </div>
                </div>
              </section>

              {/* KPI Row 2 (no header bar, text-base numbers, role-gated) */}
              <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                {!showCodDebtDueAlert && !showLowStockAlert ? (
                  <div className="px-4 py-3.5 flex items-center justify-between gap-3 flex-wrap text-xs">
                    <span className="font-light text-slate-900">
                      Các cảnh báo tồn kho và COD/công nợ đang được tắt trong Cài đặt thông báo.
                    </span>
                    {typeof onGoSettings === 'function' && (
                      <button
                        type="button"
                        onClick={() => onGoSettings('notifications')}
                        className="font-semibold text-[var(--fdl-primary-text)] hover:underline whitespace-nowrap"
                      >
                        Mở Cài đặt thông báo
                      </button>
                    )}
                  </div>
                ) : (
                  <div
                    className={`grid grid-cols-2 sm:grid-cols-3 ${
                      isManager ? 'xl:grid-cols-5' : 'xl:grid-cols-6'
                    } divide-y sm:divide-y-0 sm:divide-x divide-slate-100`}
                  >
                    <button
                      type="button"
                      onClick={() => onGoOrders?.('debt')}
                      className="px-3.5 py-3 hover:bg-slate-50/70 text-left space-y-0.5 transition min-w-0"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-normal text-slate-900 truncate">
                        <Receipt className="w-3.5 h-3.5 text-amber-600 shrink-0" strokeWidth={1.6} />
                        <span className="truncate">Công nợ hóa đơn</span>
                      </div>
                      <div className="font-heading text-base font-bold text-amber-700 tabular-nums truncate">
                        <AnimatedNumber value={actionQueue.debtTotal} formatter={formatVnd} enabled={!isLoading} />
                      </div>
                      <div className="text-[11px] font-light text-slate-700 tabular-nums truncate">
                        <AnimatedNumber
                          value={actionQueue.debtCount}
                          formatter={(v) => `${Math.round(v)} hóa đơn`}
                          enabled={!isLoading}
                        />{' '}
                        chờ thu
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onGoOrders?.('pending')}
                      className="px-3.5 py-3 hover:bg-slate-50/70 text-left space-y-0.5 transition min-w-0"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-normal text-slate-900 truncate">
                        <Truck className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" strokeWidth={1.6} />
                        <span className="truncate">Đơn chờ giao / COD</span>
                      </div>
                      <div className="font-heading text-base font-bold text-[var(--fdl-primary-text)] tabular-nums truncate">
                        <AnimatedNumber value={actionQueue.pendingTotal} formatter={formatVnd} enabled={!isLoading} />
                      </div>
                      <div className="text-[11px] font-light text-slate-700 tabular-nums truncate">
                        <AnimatedNumber
                          value={actionQueue.pendingCount}
                          formatter={(v) => `${Math.round(v)} đơn`}
                          enabled={!isLoading}
                        />{' '}
                        cần đối soát
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => (onGoLowStock ? onGoLowStock() : onGoInventory?.())}
                      className="px-3.5 py-3 hover:bg-slate-50/70 text-left space-y-0.5 transition min-w-0"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-normal text-slate-900 truncate">
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            lowStockItems.length > 0 ? 'text-amber-600' : 'text-slate-500'
                          }`}
                          strokeWidth={1.6}
                        />
                        <span className="truncate">Hàng sắp hết tồn</span>
                      </div>
                      <div
                        className={`font-heading text-base font-bold tabular-nums truncate ${
                          lowStockItems.length > 0 ? 'text-amber-700' : 'text-slate-900'
                        }`}
                      >
                        <AnimatedNumber
                          value={lowStockItems.length}
                          formatter={(v) => `${Math.round(v)} mặt hàng`}
                          enabled={!isLoading}
                        />
                      </div>
                      <div className="text-[11px] font-light text-slate-700 truncate">
                        {lowStockItems.length > 0 ? 'Cần nhập bổ sung' : 'Tồn kho an toàn'}
                      </div>
                    </button>

                    {!isManager && (
                      <button
                        type="button"
                        onClick={() => onGoCashbook?.()}
                        className="px-3.5 py-3 hover:bg-slate-50/70 text-left space-y-0.5 transition min-w-0"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-normal text-slate-900 truncate">
                          <Wallet className="w-3.5 h-3.5 text-slate-600 shrink-0" strokeWidth={1.6} />
                          <span className="truncate">Thu – Chi hôm nay</span>
                        </div>
                        <div className="font-heading text-base font-bold text-slate-900 tabular-nums truncate">
                          <AnimatedNumber
                            value={todayStats.todayCashbookCount}
                            formatter={(v) => `${Math.round(v)} phiếu`}
                            enabled={!isLoading}
                          />
                        </div>
                        <div className="text-[11px] font-light text-slate-700 tabular-nums truncate">
                          Chi ngoài: {formatVnd(todayStats.todayExpenses)}
                        </div>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onGoPos?.()}
                      className="px-3.5 py-3 hover:bg-slate-50/70 text-left space-y-0.5 transition min-w-0"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-normal text-slate-900 truncate">
                        <Clock className="w-3.5 h-3.5 text-slate-600 shrink-0" strokeWidth={1.6} />
                        <span className="truncate">Ca làm việc</span>
                      </div>
                      <div className="font-heading text-base font-bold text-slate-900 tabular-nums truncate">
                        {todayStats.openShiftsCount > 0 ? `${todayStats.openShiftsCount} ca đang mở` : 'Chưa mở ca'}
                      </div>
                      <div className="text-[11px] font-light text-slate-700 tabular-nums truncate">
                        Đầu két: {formatVnd(todayStats.openShiftCash)}
                      </div>
                    </button>

                    {actionQueue.deadlineOrderCount > 0 && actionQueue.deadlineBookingCount > 0 ? (
                      <div className="px-3.5 py-3 text-left space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-normal text-slate-900 truncate">
                          <CalendarClock
                            className={`w-3.5 h-3.5 shrink-0 ${
                              actionQueue.deadlineOverdueCount > 0 ? 'text-rose-600' : 'text-amber-600'
                            }`}
                            strokeWidth={1.6}
                          />
                          <span className="truncate">Hạn trả &amp; Lịch hẹn</span>
                        </div>
                        <div
                          className={`font-heading text-base font-bold tabular-nums truncate ${
                            actionQueue.deadlineOverdueCount > 0 ? 'text-rose-600' : 'text-amber-700'
                          }`}
                        >
                          <AnimatedNumber
                            value={actionQueue.deadlineTotalCount}
                            formatter={(v) => `${Math.round(v)} mục`}
                            enabled={!isLoading}
                          />
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-semibold">
                          <button
                            type="button"
                            onClick={() => onGoOrders?.('deadline')}
                            className="text-[var(--fdl-primary-text)] hover:underline whitespace-nowrap"
                          >
                            {actionQueue.deadlineOrderCount} phiếu
                          </button>
                          <span className="text-slate-300">•</span>
                          <button
                            type="button"
                            onClick={() => (onGoBookings ? onGoBookings('deadline') : onGoOrders?.('deadline'))}
                            className="text-[var(--fdl-primary-text)] hover:underline whitespace-nowrap"
                          >
                            {actionQueue.deadlineBookingCount} lịch
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (actionQueue.deadlineBookingCount > 0 && onGoBookings) {
                            onGoBookings('deadline');
                          } else if (actionQueue.deadlineOrderCount > 0) {
                            onGoOrders?.('deadline');
                          } else if (preset?.enableTicketFlow) {
                            onGoOrders?.('deadline');
                          } else if (onGoBookings) {
                            onGoBookings();
                          } else {
                            onGoOrders?.('deadline');
                          }
                        }}
                        className="px-3.5 py-3 hover:bg-slate-50/70 text-left space-y-0.5 transition min-w-0"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-normal text-slate-900 truncate">
                          <CalendarClock
                            className={`w-3.5 h-3.5 shrink-0 ${
                              actionQueue.deadlineOverdueCount > 0
                                ? 'text-rose-600'
                                : actionQueue.deadlineDueSoonCount > 0
                                ? 'text-amber-600'
                                : 'text-slate-500'
                            }`}
                            strokeWidth={1.6}
                          />
                          <span className="truncate">Hạn trả &amp; Lịch hẹn</span>
                        </div>
                        <div
                          className={`font-heading text-base font-bold tabular-nums truncate ${
                            actionQueue.deadlineOverdueCount > 0
                              ? 'text-rose-600'
                              : actionQueue.deadlineDueSoonCount > 0
                              ? 'text-amber-700'
                              : 'text-slate-900'
                          }`}
                        >
                          <AnimatedNumber
                            value={actionQueue.deadlineTotalCount}
                            formatter={(v) => `${Math.round(v)} mục`}
                            enabled={!isLoading}
                          />
                        </div>
                        <div className="text-[11px] font-light text-slate-700 truncate">
                          {actionQueue.deadlineTotalCount > 0
                            ? `${actionQueue.deadlineOverdueCount} trễ hạn • ${actionQueue.deadlineDueSoonCount} sắp hạn`
                            : 'Chưa có hạn trễ'}
                        </div>
                      </button>
                    )}
                  </div>
                )}

                {dueFollowUpCustomers.length > 0 && (
                  <div className="border-t border-slate-100 px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onGoCustomers?.()}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 hover:text-[var(--fdl-primary-text)]"
                      >
                        <CalendarClock className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                        <span>Nhắc lịch hẹn / Tái khám ({dueFollowUpCustomers.length} khách)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onGoCustomers?.()}
                        className="text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline"
                      >
                        Xem tất cả
                      </button>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {dueFollowUpCustomers.slice(0, 5).map(({ partner: cust, alert }) => (
                        <div
                          key={cust.id}
                          className="py-2 flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap"
                        >
                          <button
                            type="button"
                            onClick={() => onGoCustomers?.(cust.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-slate-900 truncate">
                                {cust.name || cust.id}
                              </span>
                              {cust.phone && (
                                <span className="font-mono text-[11px] font-light text-slate-900 tabular-nums">
                                  {cust.phone}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    alert.level === 'overdue'
                                      ? 'bg-rose-500'
                                      : alert.level === 'today'
                                      ? 'bg-amber-500'
                                      : 'bg-[var(--fdl-primary)]'
                                  }`}
                                />
                                <span
                                  className={
                                    alert.level === 'overdue'
                                      ? 'text-rose-600'
                                      : alert.level === 'today'
                                      ? 'text-amber-700'
                                      : 'text-[var(--fdl-primary-text)]'
                                  }
                                >
                                  {alert.label} ({alert.dateDisplay})
                                </span>
                              </span>
                            </div>
                            {cust.nextFollowUpNote && (
                              <div className="text-[11px] font-light text-slate-900 truncate mt-0.5">
                                {cust.nextFollowUpNote}
                              </div>
                            )}
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onQuickBookingForCustomer?.(cust)}
                              className="h-7 px-2.5 rounded-md border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold text-[var(--fdl-primary-text)] whitespace-nowrap transition"
                            >
                              Tạo lịch hẹn
                            </button>
                            <button
                              type="button"
                              onClick={() => handleZaloFollowUpReminder(cust)}
                              className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 whitespace-nowrap transition"
                            >
                              Nhắn Zalo nhắc lịch
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {dueVehicleMaintenance.length > 0 && (
                  <div className="border-t border-slate-100 px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onGoCustomers?.()}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 hover:text-[var(--fdl-primary-text)]"
                      >
                        <Truck className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                        <span>Nhắc bảo dưỡng xe ({dueVehicleMaintenance.length} xe)</span>
                      </button>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {dueVehicleMaintenance.slice(0, 5).map(({ partner: cust, vehicle, alert }) => (
                        <div
                          key={`${cust.id}-${vehicle.id}`}
                          className="py-2 flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap"
                        >
                          <button
                            type="button"
                            onClick={() => onGoCustomers?.(cust.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-bold text-slate-900">{vehicle.plate}</span>
                              {vehicle.model && <span className="text-xs text-slate-700">{vehicle.model}</span>}
                              <span className="text-xs font-medium text-slate-900">• {cust.name || cust.id}</span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    alert.level === 'overdue'
                                      ? 'bg-rose-500'
                                      : alert.level === 'today'
                                      ? 'bg-amber-500'
                                      : 'bg-[var(--fdl-primary)]'
                                  }`}
                                />
                                <span
                                  className={
                                    alert.level === 'overdue'
                                      ? 'text-rose-600'
                                      : alert.level === 'today'
                                      ? 'text-amber-700'
                                      : 'text-[var(--fdl-primary-text)]'
                                  }
                                >
                                  {alert.label} ({alert.dateDisplay})
                                </span>
                              </span>
                            </div>
                            {vehicle.nextServiceOdoKm > 0 && (
                              <div className="text-[11px] font-light text-slate-900 tabular-nums mt-0.5">
                                ODO nhắc: {vehicle.nextServiceOdoKm.toLocaleString('vi-VN')} km
                                {vehicle.note ? ` • ${vehicle.note}` : ''}
                              </div>
                            )}
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onQuickBookingForCustomer?.({
                                  ...cust,
                                  nextFollowUpDate: vehicle.nextServiceDate,
                                  nextFollowUpNote: `Bảo dưỡng xe ${vehicle.plate}${vehicle.model ? ` (${vehicle.model})` : ''}`,
                                })
                              }
                              className="h-7 px-2.5 rounded-md border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold text-[var(--fdl-primary-text)] whitespace-nowrap transition"
                            >
                              Đặt lịch BD
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleZaloFollowUpReminder({
                                  ...cust,
                                  nextFollowUpDate: vehicle.nextServiceDate,
                                  nextFollowUpNote: `Bảo dưỡng xe ${vehicle.plate}${vehicle.model ? ` (${vehicle.model})` : ''}`,
                                })
                              }
                              className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 whitespace-nowrap transition"
                            >
                              Nhắn Zalo
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {duePickupOrders.length > 0 && (
                  <div className="border-t border-slate-100 px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onGoOrders?.('deadline')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 hover:text-[var(--fdl-primary-text)]"
                      >
                        <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>Phiếu hẹn trả / Nhắc lấy đồ ({duePickupOrders.length} phiếu)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onGoOrders?.('deadline')}
                        className="text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline"
                      >
                        Mở danh sách
                      </button>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {duePickupOrders.slice(0, 5).map(({ order: ord, alert }) => (
                        <div
                          key={ord.id}
                          className="py-2 flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap"
                        >
                          <button
                            type="button"
                            onClick={() => onGoOrders?.('deadline')}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-semibold text-slate-900">{ord.id}</span>
                              <span className="text-xs font-medium text-slate-900">{ord.customerName || 'Khách lẻ'}</span>
                              {Number(ord.laundryWeightKg) > 0 && (
                                <span className="text-[11px] font-medium text-[var(--fdl-primary-text)] tabular-nums">
                                  {ord.laundryWeightKg} kg
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    alert.level === 'overdue' ? 'bg-rose-500' : 'bg-amber-500'
                                  }`}
                                />
                                <span className={alert.level === 'overdue' ? 'text-rose-600' : 'text-amber-700'}>
                                  {alert.label}
                                  {ord.returnDate ? ` (${[ord.returnTime, ord.returnDate].filter(Boolean).join(' ')})` : ''}
                                </span>
                              </span>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleZaloPickupReminder(ord)}
                            className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 whitespace-nowrap transition shrink-0"
                          >
                            Nhắn Zalo lấy đồ
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Main Chart: Smooth Area + Bar with 1 FilterDropdown + CAPEX & Fixed Cost Allocation */}
              <section data-tour="dash-charts" className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="min-w-0 space-y-0.5">
                    <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                      {isManager ? 'Biểu đồ Doanh thu' : 'Biểu đồ Doanh thu & Lãi ròng'}
                    </h2>
                    <div className="text-[11px] font-light text-slate-900 tabular-nums flex items-center gap-1.5 flex-wrap">
                      <span>{formatDashboardPeriodLabel(period)}</span>
                      <span>•</span>
                      <span>
                        Tổng thu <strong className="font-semibold text-slate-900">{formatVnd(periodSummary.totalIn)}</strong>
                      </span>
                      {!isManager && (
                        <>
                          <span>•</span>
                          <span>
                            Chi phí <strong className="font-semibold text-slate-900">{formatVnd(periodOperatingExpenses)}</strong>
                          </span>
                          <span>•</span>
                          <span>
                            Lãi ròng{' '}
                            <strong
                              className={
                                periodNetProfit < 0
                                  ? 'text-rose-600'
                                  : 'text-emerald-700' // semantic-status
                              }
                            >
                              {formatVnd(periodNetProfit)}
                            </strong>
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap relative">
                    <FilterDropdown
                      label="Thời gian"
                      value={dropdownPeriodValue}
                      onChange={handlePeriodDropdownChange}
                      options={DASHBOARD_PERIOD_OPTIONS}
                      widthClass="w-40 min-w-[145px] max-w-[190px]"
                    />
                    {dropdownPeriodValue === 'custom' && (
                      <button
                        type="button"
                        onClick={() => setCustomPopoverOpen((v) => !v)}
                        className="h-9 px-2.5 rounded-lg border border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap"
                      >
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>{formatDashboardPeriodLabel(period)}</span>
                      </button>
                    )}

                    {customPopoverOpen && (
                      <form
                        onSubmit={handleApplyCustomRange}
                        className="absolute right-0 top-11 z-50 w-80 rounded-xl border border-slate-200 bg-white shadow-xl p-3.5 space-y-3 animate-popover-in"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900">Tùy chọn ngày</span>
                          <button
                            type="button"
                            onClick={() => setCustomPopoverOpen(false)}
                            aria-label="Đóng"
                            className="text-slate-500 hover:text-slate-900"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-900 mb-1">Từ ngày</label>
                            <div className="relative w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between text-xs tabular-nums">
                              <span className={customFrom ? 'text-slate-900 font-medium' : 'text-slate-400'}>
                                {customFrom ? customFrom.split('-').reverse().join('/') : 'dd/mm/yyyy'}
                              </span>
                              <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <input
                                type="date"
                                value={customFrom}
                                onChange={(e) => setCustomFrom(e.target.value)}
                                onClick={(e) => e.currentTarget.showPicker?.()}
                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-900 mb-1">Đến ngày</label>
                            <div className="relative w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between text-xs tabular-nums">
                              <span className={customTo ? 'text-slate-900 font-medium' : 'text-slate-400'}>
                                {customTo ? customTo.split('-').reverse().join('/') : 'dd/mm/yyyy'}
                              </span>
                              <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <input
                                type="date"
                                value={customTo}
                                onChange={(e) => setCustomTo(e.target.value)}
                                onClick={(e) => e.currentTarget.showPicker?.()}
                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                              />
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setCustomPopoverOpen(false);
                              setPeriod('7d');
                            }}
                            className="flex-1 h-8 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            7 ngày
                          </button>
                          <button
                            type="submit"
                            className="flex-1 h-8 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
                          >
                            Áp dụng
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>

                {!isManager && (
                  <div className="flex items-center justify-between gap-3 flex-wrap pt-1 border-t border-slate-100 text-[11px]">
                    <div className="flex items-center gap-4 flex-wrap">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 font-medium">
                        <input
                          type="checkbox"
                          checked={allocateFixedDaily}
                          onChange={(e) => setAllocateFixedDaily(e.target.checked)}
                          className="w-3.5 h-3.5 rounded accent-[var(--fdl-primary)]"
                        />
                        <span>Phân bổ chi phí cố định/ngày</span>
                        {allocateFixedDaily && fixedAllocatedTotal > 0 && (
                          <span className="text-slate-500 tabular-nums">
                            ({formatVnd(Math.round(fixedAllocatedTotal / Math.max(1, dailySeries.length)))}/ngày)
                          </span>
                        )}
                      </label>

                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 font-medium">
                        <input
                          type="checkbox"
                          checked={excludeCapex}
                          onChange={(e) => setExcludeCapex(e.target.checked)}
                          className="w-3.5 h-3.5 rounded accent-[var(--fdl-primary)]"
                        />
                        <span>Tách Đầu tư &amp; Tài sản (CAPEX)</span>
                      </label>
                    </div>

                    {capexTotal > 0 && (
                      <div className="text-[11px] font-light text-slate-900 tabular-nums">
                        CAPEX tách riêng: <strong className="font-semibold">{formatVnd(capexTotal)}</strong>
                      </div>
                    )}
                  </div>
                )}

                <EChartBox
                  key={`main_${dropdownPeriodValue}_${isManager ? 'mgr' : 'own'}`}
                  option={mainChartOption}
                  className="w-full h-72"
                />
              </section>

              {/* Owner 2-Chart Row (hidden for manager — NO Bubble/Scatter) */}
              {!isManager && (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 min-w-0">
                  {/* Left: Waterfall Lãi/Lỗ */}
                  <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-heading text-[13px] font-semibold text-slate-900">
                          Thác nước Lãi/Lỗ (Waterfall)
                        </h3>
                        <div className="text-[11px] font-light text-slate-900">
                          Doanh thu trừ Giá vốn, Lương &amp; Mặt bằng, Ship &amp; Khác
                        </div>
                      </div>
                    </div>
                    <EChartBox key="owner-waterfall" option={waterfallOption} className="w-full h-64" />
                  </section>

                  {/* Right: Treemap / Pareto 80/20 toggle */}
                  <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <h3 className="font-heading text-[13px] font-semibold text-slate-900">
                          {ownerRightChartMode === 'pareto' ? 'Phân tích Pareto 80/20' : 'Cơ cấu Chi phí (Treemap)'}
                        </h3>
                        <div className="text-[11px] font-light text-slate-900">
                          {ownerRightChartMode === 'pareto'
                            ? 'Tìm 20% sản phẩm tạo 80% doanh thu'
                            : 'Tỷ trọng giá vốn & nhóm chi vận hành'}
                        </div>
                      </div>
                      <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                        <button
                          type="button"
                          onClick={() => setOwnerRightChartMode('treemap')}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition ${
                            ownerRightChartMode === 'treemap'
                              ? 'bg-white text-[var(--fdl-primary-text)] shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Treemap
                        </button>
                        <button
                          type="button"
                          onClick={() => setOwnerRightChartMode('pareto')}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition ${
                            ownerRightChartMode === 'pareto'
                              ? 'bg-white text-[var(--fdl-primary-text)] shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Pareto 80/20
                        </button>
                      </div>
                    </div>
                    <EChartBox
                      key={`owner-${ownerRightChartMode}`}
                      option={ownerRightChartMode === 'pareto' ? paretoOption : treemapOption}
                      className="w-full h-64"
                    />
                  </section>
                </div>
              )}

              {/* Bottom Left: Top 10 hàng bán chạy | Top 10 khách mua nhiều nhất */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-stretch">
                <section className="rounded-xl border border-slate-200 bg-white overflow-hidden h-full flex flex-col">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                        Top 10 hàng bán chạy
                      </h2>
                      <div className="text-[11px] font-light text-slate-900">{formatDashboardPeriodLabel(period)}</div>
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
                    <div className="flex-1 flex items-center justify-center px-4 py-8 text-center text-xs font-light text-slate-900">
                      Chưa có dữ liệu bán hàng trong kỳ này.
                    </div>
                  ) : (
                    <div className="flex-1 divide-y divide-slate-100">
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

                <section className="rounded-xl border border-slate-200 bg-white overflow-hidden h-full flex flex-col">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                        Top 10 khách mua nhiều nhất
                      </h2>
                      <div className="text-[11px] font-light text-slate-900">{formatDashboardPeriodLabel(period)}</div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-normal text-slate-900">
                      <Users className="w-3.5 h-3.5 text-slate-500" />
                      <span>{topCustomers.length} khách</span>
                    </span>
                  </div>

                  {topCustomers.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center px-4 py-8 text-center text-xs font-light text-slate-900">
                      Chưa có đơn hàng gắn tên hoặc số điện thoại khách trong kỳ này.
                    </div>
                  ) : (
                    <div className="flex-1 divide-y divide-slate-100">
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
                    <div className="mt-auto px-4 py-2 border-t border-slate-100 bg-slate-50/60 text-[11px] font-light text-slate-900">
                      Không tính {anonymousOrdersCount} đơn khách lẻ không lưu tên/SĐT.
                    </div>
                  )}
                </section>
              </div>
            </div>

            {/* RIGHT COLUMN (Full height aligned flush with Top 10 bottom):
                (1) Hỗ trợ 1-1 -> (2) Khởi tạo nhanh / Hạn mức sử dụng -> (3) Hoạt động gần đây */}
            <aside className="min-w-0 flex flex-col gap-3 h-full">
              {/* 1. Hỗ trợ 1-1 at top */}
              <section className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 shrink-0">
                <div
                  title="Chuyên viên hỗ trợ trực tiếp: Huỳnh Kiến Cẩm"
                  className="text-[11px] font-semibold text-slate-900 whitespace-nowrap truncate"
                >
                  Chuyên viên hỗ trợ trực tiếp: Huỳnh Kiến Cẩm
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-1.5">
                  <a
                    href="https://zalo.me/0938134576"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-[var(--fdl-primary-soft)] hover:border-[var(--fdl-primary-border)] text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                    <span>Chat Zalo</span>
                  </a>
                  <a
                    href="tel:0938134576"
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 tabular-nums transition whitespace-nowrap"
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>0938.134.576</span>
                  </a>
                </div>
              </section>

              {/* 2. Khởi tạo nhanh & Hạn mức sử dụng (XIX.1 3-phase trial visibility) */}
              {setupProgress.completed < setupProgress.total && (
                <section
                  data-tour="quick-setup"
                  className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 shrink-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                      Khởi tạo nhanh
                    </h2>
                    <span className="tabular-nums text-xs">
                      <span className="text-[var(--fdl-primary-text)] font-semibold">
                        {setupProgress.completed}
                      </span>
                      <span className="text-slate-400 font-normal">/{setupProgress.total}</span>
                    </span>
                  </div>

                  <div className="space-y-1">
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
                        {!s.done && (
                          <span className="text-[11px] font-medium text-[var(--fdl-primary-text)] shrink-0">
                            {s.actionLabel}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {(() => {
                const showEarlyFairUse = trialState.phase === 'trial_early' && hasHighFairUse;
                const showWarningTrial = trialState.phase === 'trial_warning';
                const showFreeQuota = trialState.phase === 'free' && hasFreeOverOrNear;
                const showPaidQuota = trialState.phase === 'paid' && hasPaidOverOrNear;
                const shouldShowQuotaCard =
                  showEarlyFairUse || showWarningTrial || showFreeQuota || showPaidQuota;

                if (!shouldShowQuotaCard) return null;

                const cardMeters = showWarningTrial || showFreeQuota
                  ? postTrialFreeMeters.filter((m) => coreMeterKeys.has(m.key))
                  : showEarlyFairUse
                  ? fairUseMeters.filter((m) => coreMeterKeys.has(m.key))
                  : usageMeters.filter((m) => m.key !== 'devices' && m.max !== -1);

                const overFreeWarningItems = showWarningTrial
                  ? cardMeters
                      .filter((m) => m.max > 0 && m.used > m.max)
                      .map((m) => {
                        const shortLabel = m.label
                          .replace(/\s*\/\s*tháng$/i, '')
                          .replace(/\s*đăng nhập$/i, '')
                          .replace(/^Nhân sự.*/i, 'Nhân sự');
                        return `${shortLabel} ${m.used}/${m.max}`;
                      })
                  : [];

                const showUpgradeCta =
                  typeof onOpenPricing === 'function' &&
                  (showWarningTrial ||
                    (trialState.phase === 'free' && hasFreeOverOrNear) ||
                    (trialState.phase === 'trial_early' && hasHighFairUse) ||
                    (trialState.phase === 'paid' && hasPaidOverOrNear));

                return (
                  <section
                    data-tour="dash-quota"
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 shrink-0"
                  >
                    <div className="flex items-center justify-between gap-2 flex-nowrap">
                      <h2 className="font-heading text-[13px] font-semibold text-slate-900 truncate min-w-0">
                        {showWarningTrial ? 'Thời hạn dùng thử & Hạn mức' : 'Hạn mức sử dụng'}
                      </h2>
                      {showWarningTrial ? (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800 tabular-nums whitespace-nowrap shrink-0">
                          Còn {trialState.daysLeft} ngày
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-[var(--fdl-primary-text)] truncate shrink-0">
                          Gói: {showEarlyFairUse ? 'Dùng thử 14 ngày' : resolvedTierLabel}
                        </span>
                      )}
                    </div>

                    {showWarningTrial && (
                      <p className="text-[11px] font-light text-slate-900 leading-snug">
                        Sau ngày 14, dữ liệu áp dụng theo gói <strong className="font-semibold">Miễn phí 0đ</strong>:
                        {overFreeWarningItems.length > 0 && (
                          <span className="text-amber-700 font-medium">
                            {' '}({overFreeWarningItems.join(', ')} vượt gói 0đ)
                          </span>
                        )}
                      </p>
                    )}

                    {trialState.phase === 'free' && hasFreeOverOrNear && (
                      <p className="text-[11px] font-light text-slate-900 leading-snug">
                        Một số chỉ số đã chạm hoặc vượt hạn mức gói <strong className="font-semibold">Miễn phí 0đ</strong>. Dữ liệu cũ vẫn giữ nguyên, nâng cấp để tiếp tục tạo mới.
                      </p>
                    )}

                    <div className="space-y-2">
                      {cardMeters.map((m) => {
                        const isOver = m.used >= m.max && m.max > 0;
                        const isNear = !isOver && m.max > 0 && (m.used / m.max) * 100 >= 80;
                        const barColor = isOver || m.isExhausted
                          ? 'bg-rose-500'
                          : isNear || m.isWarning
                          ? 'bg-amber-500'
                          : 'bg-[var(--fdl-primary)]';
                        const valTone = isOver || m.isExhausted
                          ? 'text-rose-600'
                          : isNear || m.isWarning
                          ? 'text-amber-700'
                          : 'text-slate-900';
                        return (
                          <div key={m.key} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="text-xs text-slate-900 truncate">{m.label}</span>
                              <span className="text-[11px] tabular-nums whitespace-nowrap shrink-0">
                                <span className={`font-bold ${valTone}`}>
                                  {m.used.toLocaleString('vi-VN')}
                                </span>
                                <span className="text-slate-500 font-normal">
                                  {' '}/ {m.max.toLocaleString('vi-VN')}
                                </span>
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-sm transition-all ${barColor}`}
                                style={{ width: `${Math.min(100, m.pct)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {showUpgradeCta && (
                      <button
                        type="button"
                        onClick={() => onOpenPricing?.()}
                        className="w-full h-8 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition"
                      >
                        {showWarningTrial ? 'Nâng cấp gói (từ 29k/tháng)' : 'Nâng cấp gói'}
                      </button>
                    )}
                  </section>
                );
              })()}

              {/* 3. Hoạt động gần đây (flex-1 full height flush with Top 10 bottom — no max-h-[340px]) */}
              <section data-tour="dash-activity" className="flex-1 min-h-0 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-200 space-y-2 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                      Hoạt động gần đây
                    </h2>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--fdl-primary-text)]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                      <span>Trực tiếp</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    {[
                      { id: 'all', label: 'Tất cả' },
                      { id: 'sale', label: 'Bán' },
                      { id: 'expense', label: 'Chi' },
                      { id: 'stock', label: 'Kho' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLiveFeedFilter(opt.id)}
                        className={`h-6 rounded-md text-[11px] font-semibold transition ${
                          liveFeedFilter === opt.id
                            ? 'bg-white text-[var(--fdl-primary-text)] shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredLiveFeed.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center px-4 py-8 text-center text-xs font-light text-slate-900">
                    Chưa có hoạt động nào được ghi nhận.
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 p-3.5 overflow-y-auto fdl-thin-scroll">
                    <div className="relative pl-4 space-y-3 before:content-[''] before:absolute before:left-[3px] before:top-1.5 before:bottom-1.5 before:w-px before:bg-slate-200">
                      {filteredLiveFeed.map((ev) => (
                        <div key={ev.id} className="relative">
                          <span
                            className={`w-1.5 h-1.5 rounded-full absolute -left-4 top-1.5 ${
                              ev.dotColor || 'bg-slate-400'
                            }`}
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-900 truncate min-w-0">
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
                          <div className="text-[11px] font-light text-slate-900 mt-0.5 truncate tabular-nums">
                            {ev.timeHm || ev.timeLabel} • {ev.code}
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
