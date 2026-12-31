import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Headphones,
  MessageCircle,
  PhoneCall,
  Receipt,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { darkenHex, getShopTheme } from '../services/shopTheme';
import { evaluatePosPasscodeSetup, evaluateStoreSetup, isSoftDeletedRecord } from '../services/setupProgress';
import {
  buildFollowUpReminderMessage,
  getBookingDeadlineAlert,
  getCustomerFollowUpAlert,
  getOrderDeadlineAlert,
  getVehicleMaintenanceAlerts,
} from '../services/posStore';
import { formatZaloPhone } from '../services/shippingExcel';
import {
  buildTimeSeries,
  buildUsageMeters,
  filterByPeriod,
  formatUserIdentity,
  getTierDisplayName,
  parseItemDate,
  summarizePeriodFinancials,
} from '../services/quota';
import PeriodFilterBar, { formatPeriodLabel } from '../components/PeriodFilterBar';
import { EXPENSE_GROUPS, classifyExpenseGroup } from './CoreOperationsPages';
import EChartBox from '../components/EChartBox';

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function AnimatedNumber({ value, formatter = (v) => String(v), duration = 500, enabled = true }) {
  const numericValue = Number(value);
  const target = Number.isFinite(numericValue) ? Math.round(numericValue) : 0;
  const reduced = prefersReducedMotion();
  const shouldAnimate = enabled && !reduced && duration > 0;

  const [displayValue, setDisplayValue] = useState(() => (shouldAnimate ? 0 : target));
  const currentValueRef = useRef(shouldAnimate ? 0 : target);

  useEffect(() => {
    if (!shouldAnimate) {
      currentValueRef.current = target;
      setDisplayValue(target);
      return undefined;
    }

    const from = Number.isFinite(currentValueRef.current) ? currentValueRef.current : 0;
    if (from === target) {
      currentValueRef.current = target;
      setDisplayValue(target);
      return undefined;
    }

    let rafId = 0;
    let startTime = null;

    const tick = (now) => {
      if (startTime === null) startTime = now;
      const elapsed = now - startTime;
      const progress = Math.min(1, Math.max(0, elapsed / duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = progress >= 1 ? target : Math.round(from + (target - from) * eased);

      currentValueRef.current = next;
      setDisplayValue(next);

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [target, duration, shouldAnimate]);

  return <>{formatter(shouldAnimate ? displayValue : target)}</>;
}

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
  const tertiaryTheme = useMemo(
    () => getShopTheme(shopBrand?.tertiaryThemeId || 'teal'),
    [shopBrand?.tertiaryThemeId]
  );

  // Anchor "Kết quả hôm nay" cleanly to today if data exists today, else latest dataset date
  const todayStats = useMemo(() => {
    const now = new Date();
    const validOrders = (orders || []).filter(
      (o) => o && o.status !== 'refunded' && o.shippingStatus !== 'cancelled' && !isSoftDeletedRecord(o)
    );
    const validCashbook = (cashbook || []).filter((c) => c && !isSoftDeletedRecord(c));
    const hasTodayData =
      filterByPeriod(validOrders, 'today', now).length > 0 ||
      filterByPeriod(validCashbook, 'today', now).length > 0;

    let anchorDate = now;
    let isAnchoredToLatest = false;
    if (!hasTodayData) {
      let latest = null;
      [...validOrders, ...validCashbook].forEach((it) => {
        const d = parseItemDate(it);
        if (d && (!latest || d > latest)) latest = d;
      });
      if (latest) {
        anchorDate = latest;
        isAnchoredToLatest = true;
      }
    }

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
    let vsPriorPct = null;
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
      anchorLabel: isAnchoredToLatest ? `Ngày ${formatDateDmy(anchorDate)}` : 'Hôm nay',
      isAnchoredToLatest,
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
  }, [orders, cashbook, products, shifts]);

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

  const expenseBreakdown = useMemo(() => {
    const BUCKETS = ['Nhập hàng', 'Lương', 'Mặt bằng', 'Phí sàn', 'Khác'];
    const map = Object.fromEntries(BUCKETS.map((k) => [k, 0]));
    (filteredCashbook || [])
      .filter((c) => c.type === 'out' && c.includeInPnl !== false)
      .forEach((c) => {
        const raw = `${c.expenseGroup || ''} ${c.category || ''} ${c.title || ''}`.toLowerCase();
        const grp = classifyExpenseGroup(c);
        const amt = Math.max(0, Number(c.amount) || 0);
        if (!amt) return;
        if (grp === 'Nhập hàng' || raw.includes('nhập hàng') || raw.includes('ncc')) {
          map['Nhập hàng'] += amt;
        } else if (grp === 'Nhân viên' || raw.includes('lương') || raw.includes('hoa hồng') || raw.includes('thưởng')) {
          map['Lương'] += amt;
        } else if (grp === 'Mặt bằng' || raw.includes('mặt bằng') || raw.includes('thuê nhà')) {
          map['Mặt bằng'] += amt;
        } else if (raw.includes('phí sàn') || raw.includes('chiết khấu kênh') || raw.includes('shopee') || raw.includes('tiktok')) {
          map['Phí sàn'] += amt;
        } else {
          map['Khác'] += amt;
        }
      });
    (filteredOrders || []).forEach((o) => {
      const fee = Math.max(0, Number(o.platformFee) || 0);
      if (fee > 0) map['Phí sàn'] += fee;
    });
    return BUCKETS
      .map((name) => ({ name, value: map[name] }))
      .filter((e) => e.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [filteredCashbook, filteredOrders]);

  const expenseDetailBreakdown = useMemo(() => {
    const detailMap = new Map();
    (filteredCashbook || [])
      .filter((c) => c.type === 'out' && c.includeInPnl !== false)
      .forEach((c) => {
        const amt = Math.max(0, Number(c.amount) || 0);
        if (!amt) return;
        const label =
          String(c.category || c.title || classifyExpenseGroup(c) || 'Chi khác').trim() || 'Chi khác';
        detailMap.set(label, (detailMap.get(label) || 0) + amt);
      });
    (filteredOrders || []).forEach((o) => {
      const fee = Math.max(0, Number(o.platformFee) || 0);
      if (fee > 0) {
        detailMap.set('Phí sàn TMĐT', (detailMap.get('Phí sàn TMĐT') || 0) + fee);
      }
    });
    const sorted = Array.from(detailMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    if (sorted.length <= 5) return sorted;
    const top4 = sorted.slice(0, 4);
    const otherSum = sorted.slice(4).reduce((s, item) => s + item.value, 0);
    return otherSum > 0 ? [...top4, { name: 'Khoản khác', value: otherSum }] : top4;
  }, [filteredCashbook, filteredOrders]);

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

  // Quick setup progress
  const resolvedSecConfig = useMemo(
    () => workspace?.securityConfig || securityConfig || null,
    [workspace?.securityConfig, securityConfig]
  );
  const setupProgress = useMemo(
    () => evaluateStoreSetup({ workspace, shopBrand, products, staffList, orders, securityConfig: resolvedSecConfig }),
    [workspace, shopBrand, products, staffList, orders, resolvedSecConfig]
  );
  const posPasscodeMeta = useMemo(
    () => evaluatePosPasscodeSetup(resolvedSecConfig),
    [resolvedSecConfig]
  );
  const isPasscodeConfigured = Boolean(
    setupProgress?.passcodeConfigured || posPasscodeMeta?.configured
  );

  // Usage meters (shown in place of Khởi tạo nhanh when setupProgress reaches 5/5)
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
        amountTone: 'text-emerald-700', // semantic-status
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
          amountTone: isOut ? 'text-rose-600' : isDebt ? 'text-amber-600' : 'text-emerald-700', // semantic-status
          timeLabel: formatTimelineHmDm(new Date(ts)),
          ts,
        });
      });

    return events.sort((a, b) => b.ts - a.ts).slice(0, 12);
  }, [auditLogs, orders, stockIns, shifts, cashbook]);

  // Primary Chart: ECharts Dynamic Brand Doanh thu (Rounded-top bars + smooth average line)
  const domPrimary =
    typeof document !== 'undefined'
      ? getComputedStyle(document.documentElement).getPropertyValue('--fdl-primary').trim()
      : '';
  const domSecondary =
    typeof document !== 'undefined'
      ? getComputedStyle(document.documentElement).getPropertyValue('--fdl-secondary').trim()
      : '';
  const domAccent =
    typeof document !== 'undefined'
      ? getComputedStyle(document.documentElement).getPropertyValue('--fdl-accent').trim()
      : '';
  const primaryColor = domPrimary || activeTheme?.primary || '#334155';
  const secondaryColor = domSecondary || secondaryTheme?.primary || '#d97706';
  const accentColor = domAccent || tertiaryTheme?.primary || '#334155';
  const primaryHoverColor = darkenHex(primaryColor, 0.15);

  const revenueBarOption = useMemo(() => {
    const avgVal = chartSeries.length
      ? Math.round(chartSeries.reduce((s, d) => s + (Number(d.inc) || 0), 0) / chartSeries.length)
      : 0;
    return {
      animation: true,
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
            `<div>Trung bình kỳ: <b>${formatVnd(avgVal)}</b></div>`,
            `<div>Lãi ròng: <b>${formatVnd(row.net)}</b></div>`,
          ].join('');
        },
      },
      legend: {
        top: 0,
        right: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { fontSize: 11, color: '#64748b' },
      },
      grid: { top: 30, right: 16, bottom: 26, left: 52 },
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
          name: 'Doanh thu',
          type: 'bar',
          barMaxWidth: 32,
          itemStyle: {
            color: primaryColor,
            borderRadius: [5, 5, 0, 0],
          },
          emphasis: {
            itemStyle: { color: primaryHoverColor },
          },
          data: chartSeries.map((d) => d.inc),
        },
        {
          name: 'Trung bình',
          type: 'line',
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 2, type: 'dashed', color: secondaryColor },
          itemStyle: { color: secondaryColor },
          data: chartSeries.map(() => avgVal),
        },
      ],
    };
  }, [chartSeries, primaryColor, primaryHoverColor, secondaryColor]);

  // Secondary Chart 1: Grouped Bars Doanh thu vs Lãi ròng / Chi phí
  const trendAreaOption = useMemo(() => ({
    animation: true,
    animationEasing: 'cubicOut',
    animationDuration: 550,
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: '#0f172a',
      borderWidth: 0,
      textStyle: { color: '#fff', fontSize: 11 },
      valueFormatter: (v) => formatVnd(v),
    },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: '#64748b' } },
    grid: { top: 30, right: 16, bottom: 26, left: 52 },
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
        name: 'Doanh thu',
        type: 'bar',
        barMaxWidth: 20,
        itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] },
        data: chartSeries.map((d) => d.inc),
      },
      {
        name: 'Lãi ròng',
        type: 'bar',
        barMaxWidth: 20,
        itemStyle: { color: secondaryColor, borderRadius: [4, 4, 0, 0] },
        data: chartSeries.map((d) => d.net),
      },
      {
        name: 'Chi phí',
        type: 'bar',
        barMaxWidth: 20,
        itemStyle: { color: accentColor, borderRadius: [4, 4, 0, 0] },
        data: chartSeries.map((d) => d.exp),
      },
    ],
  }), [chartSeries, secondaryColor, primaryColor, accentColor]);

  // Secondary Chart 2: Smooth Area Line Dòng tiền (Tiền vào vs Tiền ra)
  const waterfallOption = useMemo(() => ({
    animation: true,
    animationEasing: 'cubicOut',
    animationDuration: 550,
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#0f172a',
      borderWidth: 0,
      textStyle: { color: '#fff', fontSize: 11 },
      valueFormatter: (v) => formatVnd(v),
    },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: '#64748b' } },
    grid: { top: 30, right: 16, bottom: 26, left: 52 },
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
        name: 'Tiền vào',
        type: 'line',
        smooth: true,
        symbolSize: 5,
        lineStyle: { width: 2.5, color: primaryColor },
        itemStyle: { color: primaryColor },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: `${primaryColor}38` },
            { offset: 1, color: `${primaryColor}05` },
          ]),
        },
        data: chartSeries.map((d) => Math.max(0, Number(d.inc) || 0)),
      },
      {
        name: 'Tiền ra',
        type: 'line',
        smooth: true,
        symbolSize: 5,
        lineStyle: { width: 2, color: secondaryColor },
        itemStyle: { color: secondaryColor },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: `${secondaryColor}28` },
            { offset: 1, color: `${secondaryColor}04` },
          ]),
        },
        data: chartSeries.map((d) => Math.max(0, Number(d.exp) || 0)),
      },
    ],
  }), [chartSeries, primaryColor, secondaryColor]);

  const buildExpensePieOption = (items, emptyText, palette) => {
    const pieData = items.length
      ? items.map((e, idx) => ({
          name: e.name,
          value: Math.max(0, Number(e.value) || 0),
          itemStyle: { color: palette[idx % palette.length] },
        }))
      : [{ name: 'Chưa có chi phí', value: 1, itemStyle: { color: '#e2e8f0' } }];

    return {
      animation: true,
      animationEasing: 'cubicOut',
      animationDuration: 550,
      tooltip: {
        trigger: 'item',
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
        formatter: (p) =>
          items.length
            ? `${p.name}: <b>${formatVnd(p.value)}</b> (${p.percent}%)`
            : emptyText,
      },
      legend: {
        orient: 'horizontal',
        bottom: 0,
        left: 'center',
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 10,
        textStyle: { fontSize: 11, color: '#334155' },
        formatter: (name) => {
          const str = String(name || '');
          return str.length > 24 ? `${str.slice(0, 21)}...` : str;
        },
      },
      series: [
        {
          name: 'Chi phí',
          type: 'pie',
          radius: ['40%', '62%'],
          center: ['50%', '40%'],
          avoidLabelOverlap: true,
          itemStyle: { borderColor: '#ffffff', borderWidth: 2 },
          label: {
            show: items.length > 0,
            position: 'inside',
            formatter: (p) => (p.percent >= 5 ? `${Math.round(p.percent)}%` : ''),
            fontSize: 11,
            fontWeight: 600,
            color: '#ffffff',
          },
          labelLine: { show: false },
          data: pieData,
        },
      ],
    };
  };

  // Secondary Chart 3: Clean Expense Breakdown Donuts (Group + Specific Items)
  const expenseChartOption = useMemo(
    () =>
      buildExpensePieOption(
        expenseBreakdown,
        'Chưa có phát sinh chi phí trong kỳ',
        [primaryColor, secondaryColor, accentColor, '#64748b', '#cbd5e1']
      ),
    [expenseBreakdown, primaryColor, secondaryColor, accentColor]
  );

  const expenseDetailChartOption = useMemo(
    () =>
      buildExpensePieOption(
        expenseDetailBreakdown,
        'Chưa có chi tiết khoản chi trong kỳ',
        [primaryColor, secondaryColor, accentColor, '#64748b', '#cbd5e1']
      ),
    [expenseDetailBreakdown, primaryColor, secondaryColor, accentColor]
  );

  const activeChartOption =
    chartTab === 'trend'
      ? trendAreaOption
      : chartTab === 'cashflow'
      ? waterfallOption
      : chartTab === 'expenses'
      ? expenseChartOption
      : revenueBarOption;

  const handleOpenPosPasscodeSettings = () => {
    onGoSettings?.('security');
    if (typeof window !== 'undefined') {
      setTimeout(() => {
        const el = document.getElementById('sec-sec-pos-lock');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 180);
    }
  };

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
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
        {isLoading ? (
          <div className="space-y-4 animate-pulse">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2.85fr)_minmax(260px,1fr)] gap-4 items-stretch">
              <div className="space-y-4">
                <div className="grid grid-cols-2 xl:grid-cols-5 gap-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-24 rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                      <div className="h-3 w-24 rounded bg-slate-100" />
                      <div className="h-6 w-28 rounded bg-slate-200/70" />
                      <div className="h-3 w-20 rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 xl:grid-cols-5 gap-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-24 rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                      <div className="h-3 w-24 rounded bg-slate-100" />
                      <div className="h-6 w-28 rounded bg-slate-200/70" />
                      <div className="h-3 w-20 rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-4">
                <div className="flex-1 min-h-[140px] rounded-xl border border-slate-200 bg-white p-4" />
                <div className="h-32 rounded-xl border border-slate-200 bg-white p-4" />
              </div>
            </div>
            <div className="h-80 rounded-xl border border-slate-200 bg-white p-4" />
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2.85fr)_minmax(260px,1fr)] gap-4 items-stretch">
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                  <div className="h-4 w-36 rounded bg-slate-200/70" />
                  <div className="space-y-2.5 pt-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="flex items-center justify-between gap-3">
                        <div className="h-3.5 w-40 rounded bg-slate-100" />
                        <div className="h-3.5 w-16 rounded bg-slate-100" />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                  <div className="h-4 w-40 rounded bg-slate-200/70" />
                  <div className="space-y-2.5 pt-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="flex items-center justify-between gap-3">
                        <div className="h-3.5 w-36 rounded bg-slate-100" />
                        <div className="h-3.5 w-20 rounded bg-slate-100" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="h-72 rounded-xl border border-slate-200 bg-white p-4" />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2.85fr)_minmax(260px,1fr)] gap-4 items-stretch">
            {/* ROW 1 LEFT COLUMN: Kết quả hôm nay + Cần xử lý */}
            <div className="min-w-0 flex flex-col gap-4">
              {/* 1. Kết quả hôm nay (Flat Grid — Zero Nested Cards) */}
              <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                      Kết quả hôm nay
                    </h2>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-900">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                      <span>{todayStats.anchorLabel}</span>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 xl:grid-cols-5 divide-y xl:divide-y-0 xl:divide-x divide-slate-100">
                  <div className="px-4 py-3.5 space-y-1 min-w-0">
                    <div className="text-xs font-normal text-slate-900 truncate">Doanh thu hôm nay</div>
                    <div className="font-heading text-lg font-bold text-slate-900 tabular-nums truncate">
                      <AnimatedNumber value={todayStats.todayRevenue} formatter={formatVnd} enabled={!isLoading} />
                    </div>
                    <div className="text-[11px] font-light text-slate-700 tabular-nums truncate">
                      QR {formatShort(todayStats.todayQr)} • Mặt {formatShort(todayStats.todayCash)}
                    </div>
                  </div>

                  <div className="px-4 py-3.5 space-y-1 min-w-0">
                    <div className="text-xs font-normal text-slate-900 truncate">Số đơn</div>
                    <div className="font-heading text-lg font-bold text-slate-900 tabular-nums truncate">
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

                  <div className="px-4 py-3.5 space-y-1 min-w-0">
                    <div className="text-xs font-normal text-slate-900 truncate">Chi phí &amp; Giá vốn</div>
                    <div className="font-heading text-lg font-bold text-slate-900 tabular-nums truncate">
                      <AnimatedNumber value={todayStats.todayCashOutTotal} formatter={formatVnd} enabled={!isLoading} />
                    </div>
                    <div className="text-[11px] font-light text-slate-700 tabular-nums truncate">
                      Chi {formatShort(todayStats.todayExpenses)} • Vốn {formatShort(todayStats.todayCogs)}
                    </div>
                  </div>

                  <div className="px-4 py-3.5 space-y-1 min-w-0">
                    <div className="text-xs font-normal text-slate-900 truncate">Lãi ròng ước tính</div>
                    <div
                      className={`font-heading text-lg font-bold tabular-nums truncate ${
                        todayStats.todayNetProfit < 0 ? 'text-rose-600' : 'text-emerald-700' // semantic-status
                      }`}
                    >
                      <AnimatedNumber value={todayStats.todayNetProfit} formatter={formatVnd} enabled={!isLoading} />
                    </div>
                    <div className="text-[11px] font-light text-slate-700 tabular-nums truncate">
                      Biên ước tính: {todayStats.todayMarginPct}%
                    </div>
                  </div>

                  <div className="px-4 py-3.5 space-y-1 min-w-0">
                    <div className="text-xs font-normal text-slate-900 truncate">So sánh kỳ trước</div>
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-heading text-lg font-bold tabular-nums truncate ${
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

              {/* 1.5. Cần xử lý (5 chỉ số cân đối với Kết quả hôm nay — Không lậm pill) */}
              <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                  <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                    Cần xử lý
                  </h2>
                </div>
                {!showCodDebtDueAlert && !showLowStockAlert ? (
                  <div className="px-4 py-4 flex items-center justify-between gap-3 flex-wrap text-xs">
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
                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                    <button
                      type="button"
                      onClick={() => onGoOrders?.('debt')}
                      className="px-4 py-3.5 hover:bg-slate-50/70 text-left space-y-1 transition min-w-0"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-normal text-slate-900 truncate">
                        <Receipt className="w-3.5 h-3.5 text-amber-600 shrink-0" strokeWidth={1.6} />
                        <span className="truncate">Công nợ hóa đơn</span>
                      </div>
                      <div className="font-heading text-lg font-bold text-amber-700 tabular-nums truncate">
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
                      className="px-4 py-3.5 hover:bg-slate-50/70 text-left space-y-1 transition min-w-0"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-normal text-slate-900 truncate">
                        <Truck className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" strokeWidth={1.6} />
                        <span className="truncate">Đơn chờ giao / COD</span>
                      </div>
                      <div className="font-heading text-lg font-bold text-[var(--fdl-primary-text)] tabular-nums truncate">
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
                      className="px-4 py-3.5 hover:bg-slate-50/70 text-left space-y-1 transition min-w-0"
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
                        className={`font-heading text-lg font-bold tabular-nums truncate ${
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

                    <button
                      type="button"
                      onClick={() => onGoCashbook?.()}
                      className="px-4 py-3.5 hover:bg-slate-50/70 text-left space-y-1 transition min-w-0"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-normal text-slate-900 truncate">
                        <Wallet className="w-3.5 h-3.5 text-slate-600 shrink-0" strokeWidth={1.6} />
                        <span className="truncate">Thu – Chi hôm nay</span>
                      </div>
                      <div className="font-heading text-lg font-bold text-slate-900 tabular-nums truncate">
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

                    <button
                      type="button"
                      onClick={() => onGoPos?.()}
                      className="px-4 py-3.5 hover:bg-slate-50/70 text-left space-y-1 transition min-w-0"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-normal text-slate-900 truncate">
                        <Clock className="w-3.5 h-3.5 text-slate-600 shrink-0" strokeWidth={1.6} />
                        <span className="truncate">Ca làm việc</span>
                      </div>
                      <div className="font-heading text-lg font-bold text-slate-900 tabular-nums truncate">
                        {todayStats.openShiftsCount > 0 ? `${todayStats.openShiftsCount} ca đang mở` : 'Chưa mở ca'}
                      </div>
                      <div className="text-[11px] font-light text-slate-700 tabular-nums truncate">
                        Đầu két: {formatVnd(todayStats.openShiftCash)}
                      </div>
                    </button>

                    {actionQueue.deadlineOrderCount > 0 && actionQueue.deadlineBookingCount > 0 ? (
                      <div className="px-4 py-3.5 text-left space-y-1 min-w-0">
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
                          className={`font-heading text-lg font-bold tabular-nums truncate ${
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
                        className="px-4 py-3.5 hover:bg-slate-50/70 text-left space-y-1 transition min-w-0"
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
                          className={`font-heading text-lg font-bold tabular-nums truncate ${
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

            </div>

            {/* ROW 1 RIGHT COLUMN (~26%): Khởi tạo nhanh / Hạn mức sử dụng (trên) + Hỗ trợ triển khai 1-1 (dưới) */}
            <aside className="min-w-0 flex flex-col gap-4 h-full">
              {setupProgress.completed < setupProgress.total ? (
                <section
                  data-tour="quick-setup"
                  className="flex-1 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                >
                  <div className="space-y-3">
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
                      {roleMode === 'owner' && !isPasscodeConfigured && (
                        <button
                          type="button"
                          onClick={handleOpenPosPasscodeSettings}
                          className="w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50 transition border-t border-slate-100 mt-1 pt-2"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                            <span className="text-xs font-medium text-slate-900 truncate">
                              Bảo mật Quầy POS: Thiết lập Mật khẩu 6 số
                            </span>
                          </span>
                          <span className="text-[11px] font-medium text-[var(--fdl-primary-text)] shrink-0">
                            Thiết lập
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              ) : (
                <section
                  data-tour="usage-quota"
                  className="flex-1 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                        Hạn mức sử dụng
                      </h2>
                      <span className="text-[11px] font-semibold text-[var(--fdl-primary-text)] truncate">
                        {resolvedTierLabel}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {usageMeters.map((m) => {
                        const isUnlimited = m.max === -1;
                        const barColor =
                          !isUnlimited && m.isExhausted
                            ? 'bg-rose-500'
                            : !isUnlimited && m.isWarning
                            ? 'bg-amber-500'
                            : 'bg-[var(--fdl-primary)]';
                        const valTone =
                          !isUnlimited && m.isExhausted
                            ? 'text-rose-600'
                            : !isUnlimited && m.isWarning
                            ? 'text-amber-700'
                            : 'text-slate-900';
                        return (
                          <div key={m.key} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="text-xs text-slate-900 truncate">{m.label}</span>
                              <span className={`text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${valTone}`}>
                                {m.used.toLocaleString('vi-VN')} /{' '}
                                {isUnlimited ? '∞' : `${m.max.toLocaleString('vi-VN')} (${m.pct}%)`}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-sm transition-all ${barColor}`}
                                style={{ width: `${m.pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {roleMode === 'owner' && !isPasscodeConfigured && (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 min-w-0 text-[11px] font-medium text-slate-900">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                        <span className="truncate">Bảo mật Quầy POS: Thiết lập Mật khẩu 6 số</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleOpenPosPasscodeSettings}
                        className="text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline whitespace-nowrap shrink-0"
                      >
                        Thiết lập
                      </button>
                    </div>
                  )}

                  <div className="pt-1 border-t border-slate-100 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => (onGoSettings ? onGoSettings('subscription') : onOpenPricing?.())}
                      className="text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline"
                    >
                      Xem chi tiết &amp; Nâng cấp gói
                    </button>
                  </div>
                </section>
              )}

              {/* Banner hỗ trợ trực tiếp */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="text-xs font-semibold text-slate-900 leading-snug">
                  Chuyên viên hỗ trợ trực tiếp: Huỳnh Kiến Cẩm
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <a
                    href="https://zalo.me/0938134576"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] sm:min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-[var(--fdl-primary-soft)] hover:border-[var(--fdl-primary-border)] text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                    <span>Chat Zalo</span>
                  </a>
                  <a
                    href="tel:0938134576"
                    className="min-h-[44px] sm:min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 tabular-nums transition"
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>0938.134.576</span>
                  </a>
                </div>
              </section>
            </aside>
            </div>

            {/* ROW 2 (full-width): Biểu đồ Doanh thu thuần */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                  <div>
                    <h2 className="font-heading text-[13px] font-semibold text-slate-900">
                      Biểu đồ Doanh thu thuần
                    </h2>
                    <div className="text-[11px] font-light text-slate-900 tabular-nums">
                      {formatPeriodLabel(period)} • Tổng thu {formatVnd(periodSummary.totalIn)} • Lãi ròng{' '}
                      <strong
                        className={
                          periodSummary.netCashflow < 0
                            ? 'text-rose-600'
                            : 'text-emerald-700' // semantic-status
                        }
                      >
                        {formatVnd(periodSummary.netCashflow)}
                      </strong>
                    </div>
                  </div>

                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50/70 p-0.5 max-w-full overflow-x-auto no-scrollbar">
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

              {chartTab === 'expenses' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <div className="text-[11px] font-medium text-slate-600 mb-1">Theo nhóm chi phí</div>
                    <EChartBox key="expenses-group" option={expenseChartOption} className="w-full h-72" />
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-600 mb-1">Chi tiết khoản chi</div>
                    <EChartBox key="expenses-detail" option={expenseDetailChartOption} className="w-full h-72" />
                  </div>
                </div>
              ) : (
                <EChartBox key={chartTab} option={activeChartOption} className="w-full h-72" />
              )}
            </section>

            {/* ROW 3: Top 10 hàng bán chạy, Top 10 khách mua nhiều nhất & Hoạt động gần đây */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2.85fr)_minmax(260px,1fr)] gap-4 items-stretch">
              <div className="min-w-0 grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch h-full">
                {/* Top 10 hàng bán chạy */}
                <section className="rounded-xl border border-slate-200 bg-white overflow-hidden h-full flex flex-col">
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

                {/* Top 10 khách mua nhiều nhất */}
                <section className="rounded-xl border border-slate-200 bg-white overflow-hidden h-full flex flex-col">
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

              {/* 3. Hoạt động gần đây (Live Feed) */}
              <section className="h-full flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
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
                  <div className="flex-1 flex items-center justify-center px-4 py-8 text-center text-xs font-light text-slate-900">
                    Chưa có hoạt động nào được ghi nhận.
                  </div>
                ) : (
                  <div className="flex-1 p-4 max-h-[340px] overflow-y-auto fdl-thin-scroll">
                    <div className="relative pl-4 space-y-3.5 before:content-[''] before:absolute before:left-[3px] before:top-1.5 before:bottom-1.5 before:w-px before:bg-slate-200">
                      {liveFeed.slice(0, 10).map((ev) => (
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
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
