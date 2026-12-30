import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ChevronDown,
  ChevronRight,
  Download,
  HelpCircle,
  Lock,
  RefreshCw,
} from 'lucide-react';
import FilterDropdown from '../components/FilterDropdown';
import PasswordConfirmDialog from '../components/PasswordConfirmDialog';
import EChartBox from '../components/EChartBox';
import SpotlightTour from '../components/SpotlightTour';
import { loadSecurityConfig } from '../services/auditLog';
import { isSoftDeletedRecord } from '../services/setupProgress';
import { getShopTheme } from '../services/shopTheme';
import {
  canUseProAction,
  computeStockDeductions,
  filterByPeriod,
  hasPermission,
  loadPromotions,
  parseItemDate,
} from '../services/quota';

const fmtVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;
const fmtNum = (n) => new Intl.NumberFormat('vi-VN').format(Math.round((Number(n) || 0) * 100) / 100);
const fmtPct = (n) => `${(Number(n) || 0).toFixed(1)}%`;
const fmtShort = (n) => {
  const val = Number(n) || 0;
  if (Math.abs(val) >= 1000000) return `${(val / 1000000).toFixed(2).replace(/\.00$/, '')}tr`;
  if (Math.abs(val) >= 1000) return `${Math.round(val / 1000)}k`;
  return `${Math.round(val)}đ`;
};

const VALID_REPORT_TABS = new Set([
  'report_revenue',
  'report_products',
  'report_inventory',
  'report_finance',
  'report_promotions',
  'report_staff',
]);

const TAB_TITLES = {
  report_revenue: 'Báo cáo doanh thu',
  report_products: 'Báo cáo mặt hàng',
  report_inventory: 'Báo cáo kho hàng',
  report_finance: 'Báo cáo tài chính',
  report_promotions: 'Báo cáo khuyến mãi',
  report_staff: 'Báo cáo nhân viên',
};

const TIME_OPTIONS = [
  { value: 'today', label: 'Hôm nay' },
  { value: 'yesterday', label: 'Hôm qua' },
  { value: '7d', label: '7 ngày' },
  { value: 'month', label: 'Tháng này' },
  { value: 'last_month', label: 'Tháng trước' },
  { value: 'all', label: 'Tất cả' },
  { value: 'custom', label: 'Khoảng tùy chọn' },
];

const TIME_SLOT_OPTIONS = [
  { value: 'all', label: 'Tất cả' },
  { value: 'morning', label: 'Sáng (06h–11h)' },
  { value: 'noon', label: 'Trưa (11h–14h)' },
  { value: 'afternoon', label: 'Chiều (14h–18h)' },
  { value: 'evening', label: 'Tối (18h–23h)' },
];

const COMPARE_OPTIONS = [
  { value: 'prev', label: 'Kỳ trước' },
  { value: 'none', label: 'Không so sánh' },
];

const SUB_REPORTS_BY_TAB = {
  report_revenue: [
    { value: 'overview', label: 'Doanh thu tổng quan' },
    { value: 'payment_methods', label: 'Phương thức thanh toán' },
    { value: 'staff_sales', label: 'Theo NV bán' },
    { value: 'cashier', label: 'Thu ngân' },
    { value: 'tax_fees', label: 'Thuế & phí' },
    { value: 'channels', label: 'Kênh bán' },
    { value: 'refunds', label: 'Hoàn tiền' },
    { value: 'cancel_unpaid', label: 'Hủy đơn chưa TT' },
    { value: 'cancel_paid', label: 'Hủy đơn đã TT' },
    { value: 'bookings_deposit', label: 'Đặt lịch / cọc' },
    { value: 'cod', label: 'Giao hàng COD' },
  ],
  report_products: [
    { value: 'categories', label: 'Danh mục mặt hàng' },
    { value: 'top_products', label: 'Mặt hàng bán chạy' },
    { value: 'option_groups', label: 'Nhóm lựa chọn' },
    { value: 'top_combos', label: 'Combo bán chạy' },
    { value: 'cancelled_products', label: 'Mặt hàng đã hủy' },
    { value: 'cancelled_combos', label: 'Combo đã hủy' },
  ],
  report_inventory: [
    { value: 'valuation', label: 'Tồn kho & Giá trị tồn' },
    { value: 'xnt', label: 'Xuất – Nhập – Tồn trong kỳ' },
    { value: 'low_stock', label: 'Sắp hết hàng cần nhập' },
    { value: 'bom_consumed', label: 'NVL & BOM đã tiêu hao' },
  ],
  report_finance_owner: [
    { value: 'pnl', label: 'Kết quả kinh doanh (P&L A–H)' },
    { value: 'profit_product', label: 'Lợi nhuận theo mặt hàng' },
    { value: 'profit_combo', label: 'Lợi nhuận theo combo' },
    { value: 'cashbook', label: 'Sổ quỹ' },
    { value: 'debt_customer', label: 'Công nợ khách hàng' },
    { value: 'debt_supplier', label: 'Công nợ nhà cung cấp' },
  ],
  report_finance_manager: [
    { value: 'cashbook', label: 'Sổ quỹ' },
    { value: 'debt_customer', label: 'Công nợ khách hàng' },
    { value: 'debt_supplier', label: 'Công nợ nhà cung cấp' },
  ],
  report_promotions: [
    { value: 'promo_campaigns', label: 'Báo cáo Khuyến mãi (CTKM)' },
    { value: 'discounts', label: 'Báo cáo Chiết khấu' },
  ],
  report_staff: [
    { value: 'staff_revenue', label: 'Doanh thu theo nhân viên' },
    { value: 'attendance', label: 'Chấm công & Giờ làm / OT' },
    { value: 'commission', label: 'Hoa hồng dịch vụ / bán hàng' },
    { value: 'shifts', label: 'Tổng hợp Chốt ca & Lệch két' },
  ],
};

function toIsoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function resolveAnchorDate(orders = [], cashbook = []) {
  const now = new Date();
  const hasToday =
    filterByPeriod(orders, 'today', now).length > 0 ||
    filterByPeriod(cashbook, 'today', now).length > 0;
  if (hasToday) return now;
  let latest = null;
  [...(orders || []), ...(cashbook || [])].forEach((it) => {
    const d = parseItemDate(it);
    if (d && (!latest || d > latest)) latest = d;
  });
  return latest || now;
}

function resolvePeriodKey(periodSelection, customStart, customEnd, anchor) {
  if (periodSelection === 'yesterday') {
    const y = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 1);
    const iso = toIsoDate(y);
    return `custom:${iso}..${iso}`;
  }
  if (periodSelection === 'last_month') {
    const lm = new Date(anchor.getFullYear(), anchor.getMonth() - 1, 1);
    return `${lm.getFullYear()}-${String(lm.getMonth() + 1).padStart(2, '0')}`;
  }
  if (periodSelection === 'custom') {
    const s = customStart || toIsoDate(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
    const e = customEnd || toIsoDate(anchor);
    return s <= e ? `custom:${s}..${e}` : `custom:${e}..${s}`;
  }
  return periodSelection || '7d';
}

function resolvePrevPeriodKey(periodSelection, customStart, customEnd, anchor) {
  if (periodSelection === 'today') {
    const y = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 1);
    const iso = toIsoDate(y);
    return `custom:${iso}..${iso}`;
  }
  if (periodSelection === 'yesterday') {
    const d2 = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 2);
    const iso = toIsoDate(d2);
    return `custom:${iso}..${iso}`;
  }
  if (periodSelection === '7d') {
    const end = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 7);
    const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 13);
    return `custom:${toIsoDate(start)}..${toIsoDate(end)}`;
  }
  if (periodSelection === 'month') {
    const lm = new Date(anchor.getFullYear(), anchor.getMonth() - 1, 1);
    return `${lm.getFullYear()}-${String(lm.getMonth() + 1).padStart(2, '0')}`;
  }
  if (periodSelection === 'last_month') {
    const lm2 = new Date(anchor.getFullYear(), anchor.getMonth() - 2, 1);
    return `${lm2.getFullYear()}-${String(lm2.getMonth() + 1).padStart(2, '0')}`;
  }
  if (periodSelection === 'custom' && customStart && customEnd) {
    const s = new Date(customStart);
    const e = new Date(customEnd);
    const days = Math.max(1, Math.round((e - s) / 86400000) + 1);
    const pEnd = new Date(s.getTime() - 86400000);
    const pStart = new Date(pEnd.getTime() - (days - 1) * 86400000);
    return `custom:${toIsoDate(pStart)}..${toIsoDate(pEnd)}`;
  }
  return null;
}

function matchesTimeSlot(item, slot) {
  if (!slot || slot === 'all') return true;
  const raw = String(item?.timeStr || item?.time || '').trim();
  const m = raw.match(/(\d{1,2}):(\d{2})/);
  if (!m) return true;
  const h = Number(m[1]);
  if (slot === 'morning') return h >= 6 && h < 11;
  if (slot === 'noon') return h >= 11 && h < 14;
  if (slot === 'afternoon') return h >= 14 && h < 18;
  if (slot === 'evening') return h >= 18 && h <= 23;
  return true;
}

function isOrderCancelledOrReturned(o) {
  return (
    o?.status === 'refunded' ||
    o?.status === 'cancelled' ||
    o?.shippingStatus === 'returned' ||
    o?.shippingStatus === 'cancelled' ||
    isSoftDeletedRecord(o)
  );
}

function getPaymentLabel(o) {
  const pm = String(o?.paymentMethod || 'cash').toLowerCase();
  if (pm === 'vietqr' || pm === 'qr' || pm === 'transfer') return 'Chuyển khoản (VietQR)';
  if (pm === 'card') return 'Quẹt thẻ';
  if (pm === 'debt') return 'Ghi nợ';
  if (pm === 'cod') return 'Thu hộ COD';
  if (pm === 'split') return 'Kết hợp (Tiền mặt + QR)';
  return 'Tiền mặt';
}

function computeRevenueMetrics(orderList = []) {
  let goodsAmount = 0;
  let cancelAmount = 0;
  let refundAmount = 0;
  let discountAmount = 0;
  let taxAmount = 0;
  let serviceAndShipFee = 0;
  let actualCollected = 0;
  let debtAmount = 0;
  let netRevenue = 0;

  orderList.forEach((o) => {
    const subtotal = Number(o.subtotal) || 0;
    const disc = Number(o.discount) || 0;
    const tax = Number(o.taxAmount || o.tax) || 0;
    const svc = (Number(o.surcharge) || 0) + (Number(o.shippingFee) || 0);
    const total = Number(o.total) || 0;
    if (o.status === 'refunded' || o.shippingStatus === 'returned') {
      refundAmount += total;
      return;
    }
    if (o.status === 'cancelled' || o.shippingStatus === 'cancelled') {
      cancelAmount += total;
      return;
    }
    goodsAmount += subtotal;
    discountAmount += disc;
    taxAmount += tax;
    serviceAndShipFee += svc;
    const debt =
      o.paymentMethod === 'debt'
        ? Math.max(0, Number(o.debtAmount) || total)
        : Math.max(0, Number(o.debtAmount) || 0);
    const paid =
      o.paidAmount !== undefined
        ? Math.max(0, Number(o.paidAmount) || 0)
        : Math.max(0, total - debt - (o.paymentMethod === 'cod' && o.codStatus !== 'received' ? Number(o.codAmount || total) : 0));
    debtAmount += debt;
    actualCollected += paid;
    netRevenue += Math.max(0, total - (Number(o.platformFee) || 0));
  });

  return {
    goodsAmount,
    cancelAmount,
    refundAmount,
    discountAmount,
    taxAmount,
    serviceAndShipFee,
    actualCollected,
    debtAmount,
    netRevenue,
  };
}

function buildRevenueColumns(firstLabel) {
  return [
    { key: 'group', label: firstLabel },
    { key: 'goodsAmount', label: 'Tiền hàng', align: 'right', money: true },
    { key: 'cancelAmount', label: 'Tiền hủy', align: 'right', money: true },
    { key: 'refundAmount', label: 'Tiền hoàn', align: 'right', money: true },
    { key: 'discountAmount', label: 'Giảm giá', align: 'right', money: true },
    { key: 'taxAmount', label: 'Thuế', align: 'right', money: true },
    { key: 'serviceAndShipFee', label: 'Phí DV/Giao hàng', align: 'right', money: true },
    { key: 'actualCollected', label: 'Thực thu', align: 'right', money: true },
    { key: 'debtAmount', label: 'Công nợ KH', align: 'right', money: true },
    { key: 'netRevenue', label: 'Doanh thu thuần', align: 'right', money: true, bold: true },
  ];
}

function computePnlStructure({ orders = [], cashbook = [], products = [], periodKey, anchor }) {
  const periodOrders = filterByPeriod(orders, periodKey, anchor);
  const periodCashbook = filterByPeriod(cashbook, periodKey, anchor).filter(
    (c) => c && !isSoftDeletedRecord(c)
  );
  const costMap = {};
  (products || []).forEach((p) => {
    const c = Number(p.cost) || 0;
    if (p.id) costMap[p.id] = c;
    if (p.name) costMap[p.name] = c;
    if (p.displayName) costMap[p.displayName] = c;
  });

  let a1Goods = 0;
  let a2Service = 0;
  let a3Tax = 0;
  let a4Shipping = 0;
  let b1Discount = 0;
  let b2Points = 0;
  let b3CancelRefund = 0;
  let b4CarrierFee = 0;
  let dCogs = 0;

  periodOrders.forEach((o) => {
    const subtotal = Number(o.subtotal) || 0;
    const surcharge = Number(o.surcharge) || 0;
    const tax = Number(o.taxAmount || o.tax) || 0;
    const ship = Number(o.shippingFee) || 0;
    const total = Number(o.total) || 0;

    a1Goods += subtotal;
    a2Service += surcharge;
    a3Tax += tax;
    a4Shipping += ship;

    if (isOrderCancelledOrReturned(o)) {
      b3CancelRefund += subtotal + surcharge + tax + ship || total;
      return;
    }

    const ptsDisc = Math.max(0, Number(o.pointsDiscountAmount) || 0);
    const totalDisc = Math.max(0, Number(o.discount) || 0);
    b2Points += ptsDisc;
    b1Discount += Math.max(0, totalDisc - ptsDisc);
    b4CarrierFee += Math.max(0, Number(o.platformFee) || 0);

    const orderCost = (o.items || []).reduce((acc, it) => {
      const unitCost = costMap[it.id] ?? costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45);
      return acc + unitCost * (Number(it.qty) || 0);
    }, 0);
    dCogs += orderCost;
  });

  const aTotal = a1Goods + a2Service + a3Tax + a4Shipping;
  const bTotal = b1Discount + b2Points + b3CancelRefund + b4CarrierFee;
  const cNetRev = aTotal - bTotal;
  const eGrossProfit = cNetRev - dCogs;

  let f1Fixed = 0;
  let f2Payroll = 0;
  let f3OtherOp = 0;
  let g1Deposits = 0;
  let g2OtherIn = 0;

  periodCashbook.forEach((c) => {
    if (!c || isSoftDeletedRecord(c) || c.includeInPnl === false || c.source === 'pos_order') return;
    const amt = Math.max(0, Number(c.amount) || 0);
    if (!amt) return;
    const raw = `${c.expenseGroup || ''} ${c.category || ''} ${c.title || ''} ${c.categoryId || ''}`.toLowerCase();
    if (c.type === 'out') {
      if (raw.includes('lương') || raw.includes('hoa hồng') || raw.includes('nhân viên') || c.categoryId === 'CBC-200002') {
        f2Payroll += amt;
      } else if (raw.includes('mặt bằng') || raw.includes('điện') || raw.includes('internet') || raw.includes('cố định')) {
        f1Fixed += amt;
      } else if (!raw.includes('nhập hàng') && c.categoryId !== 'CBC-200003') {
        f3OtherOp += amt;
      }
    } else if (c.type === 'in') {
      if (c.categoryId === 'booking_deposit' || c.categoryId === 'CBC-100001' || c.pnlGroup === 'G1' || c.source === 'booking_deposit' || raw.includes('đặt cọc')) {
        g1Deposits += amt;
      } else {
        g2OtherIn += amt;
      }
    }
  });

  const fTotal = f1Fixed + f2Payroll + f3OtherOp;
  const gTotal = g1Deposits + g2OtherIn;
  const hNetProfit = eGrossProfit - fTotal + gTotal;

  return {
    aTotal, a1Goods, a2Service, a3Tax, a4Shipping,
    bTotal, b1Discount, b2Points, b3CancelRefund, b4CarrierFee,
    cNetRev,
    dCogs,
    eGrossProfit,
    fTotal, f1Fixed, f2Payroll, f3OtherOp,
    gTotal, g1Deposits, g2OtherIn,
    hNetProfit,
  };
}

export default function ReportsCatalogPage({
  activeReportTab = 'report_revenue',
  user = null,
  wsId = '',
  staffSession = null,
  isDemoMode = false,
  roleMode = 'owner',
  rolePermissions = null,
  securityConfig = null,
  orders = [],
  products = [],
  cashbook = [],
  shifts = [],
  stockIns = [],
  staffList = [],
  attendance = [],
  bookings = [],
  promotions = [],
  partners = [],
  catalogs = null,
  preset = null,
  shopBrand = null,
  lastSyncedAt = null,
  period: controlledPeriod,
  usage = null,
  limits = null,
  onChangePeriod,
  onOpenTour,
  onOpenPricing,
  onIncrementProAction,
  onToast,
}) {
  const normalizedTab = VALID_REPORT_TABS.has(activeReportTab) ? activeReportTab : 'report_revenue';
  const isStaff = roleMode === 'staff';
  const isManager = roleMode === 'manager';

  const subReportOptions = useMemo(() => {
    if (normalizedTab === 'report_finance') {
      return isManager ? SUB_REPORTS_BY_TAB.report_finance_manager : SUB_REPORTS_BY_TAB.report_finance_owner;
    }
    return SUB_REPORTS_BY_TAB[normalizedTab] || SUB_REPORTS_BY_TAB.report_revenue;
  }, [normalizedTab, isManager]);

  const [subReportId, setSubReportId] = useState(() => subReportOptions[0]?.value || 'overview');
  const [localPeriod, setLocalPeriod] = useState(controlledPeriod || '7d');
  const periodSelection = localPeriod;
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [customEnd, setCustomEnd] = useState(() => toIsoDate(new Date()));
  const [timeSlot, setTimeSlot] = useState('all');
  const [compareMode, setCompareMode] = useState('prev');
  const [expandedPnl, setExpandedPnl] = useState(() => new Set(['A', 'B', 'F', 'G']));
  const [pwdExportOpen, setPwdExportOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [manualRefreshAt, setManualRefreshAt] = useState(() => {
    const incoming = Number(lastSyncedAt) || 0;
    return incoming > 0 ? incoming : Date.now();
  });

  useEffect(() => {
    const incoming =
      typeof lastSyncedAt === 'number'
        ? lastSyncedAt
        : lastSyncedAt instanceof Date
        ? lastSyncedAt.getTime()
        : Number(lastSyncedAt) || 0;
    setManualRefreshAt(incoming > 0 ? incoming : Date.now());
  }, [lastSyncedAt, orders, products, cashbook, stockIns, shifts]);

  const liveTimeHm = useMemo(() => {
    const d = new Date(manualRefreshAt || Date.now());
    const safe = Number.isNaN(d.getTime()) ? new Date() : d;
    return `${String(safe.getHours()).padStart(2, '0')}:${String(safe.getMinutes()).padStart(2, '0')}`;
  }, [manualRefreshAt]);

  useEffect(() => {
    const first = subReportOptions[0]?.value || '';
    if (!subReportOptions.some((o) => o.value === subReportId)) {
      setSubReportId(first);
    }
  }, [normalizedTab, subReportOptions, subReportId]);

  const resolvedSecurityConfig = useMemo(
    () => securityConfig || loadSecurityConfig(wsId, user?.email || ''),
    [securityConfig, wsId, user?.email]
  );

  const activeTheme = useMemo(() => getShopTheme(shopBrand?.themeId), [shopBrand?.themeId]);
  const secondaryTheme = useMemo(() => getShopTheme(shopBrand?.secondaryThemeId || 'amber'), [shopBrand?.secondaryThemeId]);
  const tertiaryTheme = useMemo(() => getShopTheme(shopBrand?.tertiaryThemeId || 'teal'), [shopBrand?.tertiaryThemeId]);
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

  const anchorDate = useMemo(() => resolveAnchorDate(orders, cashbook), [orders, cashbook]);
  const activePeriodKey = useMemo(
    () => resolvePeriodKey(periodSelection, customStart, customEnd, anchorDate),
    [periodSelection, customStart, customEnd, anchorDate]
  );
  const prevPeriodKey = useMemo(
    () => (compareMode === 'prev' ? resolvePrevPeriodKey(periodSelection, customStart, customEnd, anchorDate) : null),
    [compareMode, periodSelection, customStart, customEnd, anchorDate]
  );

  const handlePeriodChange = (val) => {
    setLocalPeriod(val);
    if (val !== 'custom' && val !== 'yesterday' && val !== 'last_month') {
      onChangePeriod?.(val);
    }
  };

  // Compute view payload: { kpis, chartOption, columns, rows, totalsRow, isPnl }
  const reportView = useMemo(() => {
    const periodOrdersRaw = filterByPeriod(orders || [], activePeriodKey, anchorDate).filter((o) =>
      matchesTimeSlot(o, timeSlot)
    );
    const validOrders = periodOrdersRaw.filter((o) => !isOrderCancelledOrReturned(o));
    const periodCashbook = filterByPeriod(cashbook || [], activePeriodKey, anchorDate).filter(
      (c) => c && !isSoftDeletedRecord(c)
    );
    const periodStockIns = filterByPeriod(stockIns || [], activePeriodKey, anchorDate).filter(
      (s) => s && !isSoftDeletedRecord(s)
    );
    const activeProducts = (products || []).filter((p) => p && !isSoftDeletedRecord(p));
    const periodBookings = filterByPeriod(bookings || [], activePeriodKey, anchorDate).filter(
      (b) => b && !isSoftDeletedRecord(b)
    );
    const periodAttendance = filterByPeriod(attendance || [], activePeriodKey, anchorDate).filter(
      (a) => a && !isSoftDeletedRecord(a)
    );
    const periodShifts = filterByPeriod(shifts || [], activePeriodKey, anchorDate).filter(
      (s) => s && !isSoftDeletedRecord(s)
    );

    const costMap = {};
    const unitMap = {};
    const catMap = {};
    (products || []).forEach((p) => {
      const c = Number(p.cost) || 0;
      const u = p.unit || preset?.unitDefault?.split('/')[0]?.trim() || 'Cái';
      const cat = p.category || 'Khác';
      if (p.id) {
        costMap[p.id] = c;
        unitMap[p.id] = u;
        catMap[p.id] = cat;
      }
      if (p.name) {
        costMap[p.name] = c;
        unitMap[p.name] = u;
        catMap[p.name] = cat;
      }
    });

    // ------------------------------------------------------------------
    // 1. BÁO CÁO DOANH THU (`report_revenue`)
    // ------------------------------------------------------------------
    if (normalizedTab === 'report_revenue') {
      const buildGroupedRevenue = (groupFn, firstColLabel, filterOrdersFn = null) => {
        const scopedOrders = filterOrdersFn ? periodOrdersRaw.filter(filterOrdersFn) : periodOrdersRaw;
        const map = new Map();
        scopedOrders.forEach((o) => {
          const k = groupFn(o) || 'Khác';
          if (!map.has(k)) map.set(k, []);
          map.get(k).push(o);
        });
        const rows = Array.from(map.entries()).map(([group, list]) => ({
          group,
          ...computeRevenueMetrics(list),
        }));
        const tot = computeRevenueMetrics(scopedOrders);
        return { scopedOrders, rows, totalsRow: { group: 'Tổng cộng', ...tot } };
      };

      let built;
      let firstCol = 'Ngày / Nhóm';
      if (subReportId === 'payment_methods') {
        firstCol = 'Phương thức thanh toán';
        built = buildGroupedRevenue((o) => getPaymentLabel(o), firstCol);
      } else if (subReportId === 'staff_sales') {
        firstCol = 'Nhân viên bán';
        built = buildGroupedRevenue((o) => o.staffName || o.cashierName || 'Chủ cửa hàng', firstCol);
      } else if (subReportId === 'cashier') {
        firstCol = 'Thu ngân';
        built = buildGroupedRevenue((o) => o.cashierName || 'Thu ngân quầy', firstCol);
      } else if (subReportId === 'tax_fees') {
        firstCol = 'Ngày';
        built = buildGroupedRevenue((o) => o.dateStr || o.date || 'Không rõ', firstCol);
      } else if (subReportId === 'channels') {
        firstCol = 'Kênh bán';
        built = buildGroupedRevenue((o) => o.channel || 'Tại quầy (POS)', firstCol);
      } else if (subReportId === 'refunds') {
        firstCol = 'Ngày';
        built = buildGroupedRevenue(
          (o) => o.dateStr || o.date || 'Không rõ',
          firstCol,
          (o) => o.status === 'refunded' || o.shippingStatus === 'returned'
        );
      } else if (subReportId === 'cancel_unpaid') {
        firstCol = 'Ngày';
        built = buildGroupedRevenue(
          (o) => o.dateStr || o.date || 'Không rõ',
          firstCol,
          (o) => (o.status === 'cancelled' || o.shippingStatus === 'cancelled') && (Number(o.paidAmount) || 0) === 0
        );
      } else if (subReportId === 'cancel_paid') {
        firstCol = 'Ngày';
        built = buildGroupedRevenue(
          (o) => o.dateStr || o.date || 'Không rõ',
          firstCol,
          (o) => (o.status === 'cancelled' || o.shippingStatus === 'cancelled') && (Number(o.paidAmount) || 0) > 0
        );
      } else if (subReportId === 'bookings_deposit') {
        firstCol = 'Mã lịch / Khách hàng';
        const rows = periodBookings.map((b) => {
          const est = Number(b.estimatedAmount) || 0;
          const dep = Number(b.depositAmount) || 0;
          const rem = Math.max(0, est - dep);
          return {
            group: `${b.id || ''} • ${b.customerName || 'Khách đặt lịch'}`,
            goodsAmount: est,
            cancelAmount: b.status === 'cancelled' ? est : 0,
            refundAmount: 0,
            discountAmount: 0,
            taxAmount: 0,
            serviceAndShipFee: 0,
            actualCollected: dep,
            debtAmount: rem,
            netRevenue: b.status === 'cancelled' ? 0 : est,
          };
        });
        const totalsRow = rows.reduce(
          (acc, r) => ({
            group: 'Tổng cộng',
            goodsAmount: acc.goodsAmount + r.goodsAmount,
            cancelAmount: acc.cancelAmount + r.cancelAmount,
            refundAmount: 0,
            discountAmount: 0,
            taxAmount: 0,
            serviceAndShipFee: 0,
            actualCollected: acc.actualCollected + r.actualCollected,
            debtAmount: acc.debtAmount + r.debtAmount,
            netRevenue: acc.netRevenue + r.netRevenue,
          }),
          {
            group: 'Tổng cộng',
            goodsAmount: 0,
            cancelAmount: 0,
            refundAmount: 0,
            discountAmount: 0,
            taxAmount: 0,
            serviceAndShipFee: 0,
            actualCollected: 0,
            debtAmount: 0,
            netRevenue: 0,
          }
        );
        built = { scopedOrders: periodBookings, rows, totalsRow };
      } else if (subReportId === 'cod') {
        firstCol = 'Đơn vị vận chuyển';
        built = buildGroupedRevenue(
          (o) => o.carrier || 'Tự giao',
          firstCol,
          (o) => o.paymentMethod === 'cod' || Boolean(o.carrier) || Boolean(o.trackingCode)
        );
      } else {
        firstCol = 'Ngày';
        built = buildGroupedRevenue((o) => o.dateStr || o.date || 'Không rõ', firstCol);
      }

      const tot = built.totalsRow;
      const chartRows = built.rows.slice(0, 12);
      const isCategoryChart = ['payment_methods', 'channels', 'staff_sales', 'cashier', 'cod'].includes(subReportId);

      const chartOption = isCategoryChart
        ? {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 28, right: 20, bottom: 24, left: 130 },
            xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            yAxis: { type: 'category', inverse: true, data: chartRows.length ? chartRows.map((r) => r.group) : ['Chưa có dữ liệu'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            series: [
              { name: 'Doanh thu thuần', type: 'bar', barMaxWidth: 20, itemStyle: { color: primaryColor, borderRadius: [0, 4, 4, 0] }, data: chartRows.length ? chartRows.map((r) => r.netRevenue) : [0] },
              { name: 'Thực thu', type: 'bar', barMaxWidth: 20, itemStyle: { color: secondaryColor, borderRadius: [0, 4, 4, 0] }, data: chartRows.length ? chartRows.map((r) => r.actualCollected) : [0] },
            ],
          }
        : {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 28, right: 16, bottom: 26, left: 56 },
            xAxis: { type: 'category', data: chartRows.length ? chartRows.map((r) => r.group) : ['Chưa có dữ liệu'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 11 } },
            yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            series: [
              { name: 'Doanh thu thuần', type: 'bar', barMaxWidth: 28, itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] }, data: chartRows.length ? chartRows.map((r) => r.netRevenue) : [0] },
              { name: 'Thực thu', type: 'line', smooth: true, itemStyle: { color: secondaryColor }, lineStyle: { width: 2, color: secondaryColor }, data: chartRows.length ? chartRows.map((r) => r.actualCollected) : [0] },
            ],
          };

      return {
        kpis: [
          { label: 'Tiền hàng gộp', value: fmtVnd(tot.goodsAmount) },
          { label: 'Giảm giá & Hủy/Hoàn', value: fmtVnd(tot.discountAmount + tot.cancelAmount + tot.refundAmount) },
          { label: 'Thực thu trong kỳ', value: fmtVnd(tot.actualCollected) },
          { label: 'Doanh thu thuần', value: fmtVnd(tot.netRevenue), accent: true },
        ],
        chartTitle: subReportOptions.find((o) => o.value === subReportId)?.label || 'Doanh thu',
        chartOption,
        columns: buildRevenueColumns(firstCol),
        rows: built.rows,
        totalsRow: built.totalsRow,
      };
    }

    // ------------------------------------------------------------------
    // 2. BÁO CÁO MẶT HÀNG (`report_products`)
    // ------------------------------------------------------------------
    if (normalizedTab === 'report_products') {
      const isCancelledMode = subReportId === 'cancelled_products' || subReportId === 'cancelled_combos';
      const targetOrders = isCancelledMode
        ? periodOrdersRaw.filter(isOrderCancelledOrReturned)
        : validOrders;

      const rowMap = new Map();
      targetOrders.forEach((o) => {
        const orderSub = Number(o.subtotal) || 0;
        const orderDisc = Number(o.discount) || 0;
        const orderTax = Number(o.taxAmount || o.tax) || 0;
        (o.items || []).forEach((it) => {
          const isCombo = Boolean(it.isCombo) || String(it.id || '').startsWith('CMB-') || String(it.name || '').toLowerCase().includes('combo');
          if (subReportId === 'top_combos' && !isCombo) return;
          if (subReportId === 'cancelled_combos' && !isCombo) return;

          let key = it.name || it.id || 'Mặt hàng';
          let unit = unitMap[it.id] || unitMap[it.name] || 'Cái';

          if (subReportId === 'categories') {
            key = catMap[it.id] || catMap[it.name] || 'Khác';
            unit = 'Nhóm';
          } else if (subReportId === 'option_groups') {
            const m = String(it.name || '').match(/\(([^)]+)\)/);
            key = m ? m[1] : 'Tiêu chuẩn (Không tùy chọn)';
            unit = 'Lựa chọn';
          }

          const qty = Number(it.qty) || 0;
          const gross = (Number(it.price) || 0) * qty;
          const itemDisc = Number(it.itemDiscount) || 0;
          const allocOrderDisc = orderSub > 0 ? Math.round((gross / orderSub) * orderDisc) : 0;
          const disc = itemDisc + allocOrderDisc;
          const afterDisc = Math.max(0, gross - disc);
          const tax = orderSub > 0 ? Math.round((gross / orderSub) * orderTax) : 0;
          const total = afterDisc + tax;

          const cur = rowMap.get(key) || {
            name: key,
            unit,
            qty: 0,
            gross: 0,
            disc: 0,
            afterDisc: 0,
            tax: 0,
            total: 0,
          };
          cur.qty += qty;
          cur.gross += gross;
          cur.disc += disc;
          cur.afterDisc += afterDisc;
          cur.tax += tax;
          cur.total += total;
          rowMap.set(key, cur);
        });
      });

      const rawRows = Array.from(rowMap.values()).sort((a, b) => b.gross - a.gross);
      const sumQty = rawRows.reduce((s, r) => s + r.qty, 0);
      const sumGross = rawRows.reduce((s, r) => s + r.gross, 0);
      const sumDisc = rawRows.reduce((s, r) => s + r.disc, 0);
      const sumAfterDisc = rawRows.reduce((s, r) => s + r.afterDisc, 0);
      const sumTax = rawRows.reduce((s, r) => s + r.tax, 0);
      const sumTotal = rawRows.reduce((s, r) => s + r.total, 0);

      const rows = rawRows.map((r) => ({
        ...r,
        qtyPct: sumQty > 0 ? fmtPct((r.qty / sumQty) * 100) : '0.0%',
        grossPct: sumGross > 0 ? fmtPct((r.gross / sumGross) * 100) : '0.0%',
      }));

      const topChart = rows.slice(0, 10);
      const chartOption = {
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
        grid: { top: 16, right: 24, bottom: 24, left: 150 },
        xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
        yAxis: { type: 'category', inverse: true, data: topChart.length ? topChart.map((r) => r.name) : ['Chưa có dữ liệu'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
        series: [
          {
            name: 'Tiền hàng',
            type: 'bar',
            barMaxWidth: 20,
            itemStyle: { color: primaryColor, borderRadius: [0, 4, 4, 0] },
            data: topChart.length ? topChart.map((r) => r.total) : [0],
          },
        ],
      };

      return {
        kpis: [
          { label: 'Số mặt hàng / nhóm', value: `${rows.length}` },
          { label: 'Tổng SL bán', value: fmtNum(sumQty) },
          { label: 'Tổng tiền hàng', value: fmtVnd(sumGross) },
          { label: 'Tổng sau giảm & thuế', value: fmtVnd(sumTotal), accent: true },
        ],
        chartTitle: subReportOptions.find((o) => o.value === subReportId)?.label || 'Mặt hàng',
        chartOption,
        columns: [
          { key: 'name', label: 'Tên / Danh mục' },
          { key: 'unit', label: 'ĐVT' },
          { key: 'qty', label: 'SL bán', align: 'right' },
          { key: 'qtyPct', label: 'Tỷ lệ SL %', align: 'right' },
          { key: 'gross', label: 'Tiền hàng', align: 'right', money: true },
          { key: 'grossPct', label: 'Tỷ lệ tiền hàng %', align: 'right' },
          { key: 'disc', label: 'Giảm giá', align: 'right', money: true },
          { key: 'afterDisc', label: 'Tiền sau giảm', align: 'right', money: true },
          { key: 'tax', label: 'Thuế', align: 'right', money: true },
          { key: 'total', label: 'Tổng tiền', align: 'right', money: true, bold: true },
        ],
        rows,
        totalsRow: {
          name: 'Tổng cộng',
          unit: '',
          qty: sumQty,
          qtyPct: sumQty > 0 ? '100.0%' : '0.0%',
          gross: sumGross,
          grossPct: sumGross > 0 ? '100.0%' : '0.0%',
          disc: sumDisc,
          afterDisc: sumAfterDisc,
          tax: sumTax,
          total: sumTotal,
        },
      };
    }

    // ------------------------------------------------------------------
    // 3. BÁO CÁO KHO HÀNG (`report_inventory`)
    // ------------------------------------------------------------------
    if (normalizedTab === 'report_inventory') {
      if (subReportId === 'bom_consumed') {
        const bomMap = new Map();
        const prodById = new Map((products || []).map((p) => [p.id, p]));
        validOrders.forEach((o) => {
          (o.items || []).forEach((it) => {
            const p = prodById.get(it.id);
            const soldQty = Number(it.qty) || 0;
            if (!p || !Array.isArray(p.recipe)) return;
            p.recipe.forEach((r) => {
              const mat = prodById.get(r.materialId);
              const used = (Number(r.qty) || 0) * soldQty;
              if (!used) return;
              const cur = bomMap.get(r.materialId) || {
                id: r.materialId,
                name: mat?.name || r.materialName || r.materialId,
                unit: mat?.unit || r.unit || 'đơn vị',
                usedQty: 0,
                stock: Number(mat?.stock) || 0,
                costVal: 0,
              };
              cur.usedQty += used;
              cur.costVal += Math.round(used * (Number(mat?.cost) || 0));
              bomMap.set(r.materialId, cur);
            });
          });
        });
        const rows = Array.from(bomMap.values()).sort((a, b) => b.costVal - a.costVal);
        const totCost = rows.reduce((s, r) => s + r.costVal, 0);
        const topChart = rows.slice(0, 10);
        return {
          kpis: [
            { label: 'Số loại NVL tiêu hao', value: `${rows.length} mã` },
            { label: 'Tổng giá trị tiêu hao', value: fmtVnd(totCost), accent: true },
          ],
          chartTitle: 'Nguyên vật liệu & Định lượng (BOM) đã tiêu hao',
          chartOption: {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            grid: { top: 16, right: 24, bottom: 24, left: 150 },
            xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            yAxis: { type: 'category', inverse: true, data: topChart.length ? topChart.map((r) => r.name) : ['Chưa có BOM'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            series: [{ name: 'Giá trị tiêu hao', type: 'bar', barMaxWidth: 20, itemStyle: { color: primaryColor, borderRadius: [0, 4, 4, 0] }, data: topChart.length ? topChart.map((r) => r.costVal) : [0] }],
          },
          columns: [
            { key: 'id', label: 'Mã NVL', mono: true },
            { key: 'name', label: 'Tên nguyên vật liệu' },
            { key: 'unit', label: 'ĐVT' },
            { key: 'usedQty', label: 'SL tiêu hao', align: 'right' },
            { key: 'stock', label: 'Tồn hiện tại', align: 'right' },
            { key: 'costVal', label: 'Giá trị tiêu hao', align: 'right', money: true, bold: true },
          ],
          rows: rows.map((r) => ({ ...r, usedQty: Math.round(r.usedQty * 100) / 100 })),
          totalsRow: { id: '', name: 'Tổng cộng', unit: '', usedQty: '', stock: '', costVal: totCost },
        };
      }

      if (subReportId === 'xnt') {
        const inMap = new Map();
        const outMap = new Map();
        const prodByIdObj = Object.fromEntries((products || []).filter((p) => p?.id).map((p) => [p.id, p]));
        const addIn = (pid, qty) => {
          if (pid && qty > 0) inMap.set(pid, (inMap.get(pid) || 0) + qty);
        };
        const addOut = (pid, qty) => {
          if (pid && qty > 0) outMap.set(pid, (outMap.get(pid) || 0) + qty);
        };
        periodStockIns.forEach((s) => {
          const slipType = String(s?.slipType || 'NHAP').toUpperCase();
          const lines = Array.isArray(s?.items) && s.items.length > 0 ? s.items : [s];
          lines.forEach((ln) => {
            const pid = ln?.productId || ln?.id;
            if (!pid) return;
            if (slipType === 'KIEM_KE') {
              const diff = Number(ln?.diff ?? ln?.delta ?? 0);
              if (diff > 0) addIn(pid, diff);
              else if (diff < 0) addOut(pid, Math.abs(diff));
            } else if (slipType === 'XUAT') {
              addOut(pid, Math.abs(Number(ln?.qty) || 0));
            } else {
              addIn(pid, Math.abs(Number(ln?.qty) || 0));
            }
          });
        });
        validOrders.forEach((o) => {
          const deltas = computeStockDeductions(o.items || [], prodByIdObj);
          Object.entries(deltas).forEach(([targetId, qty]) => {
            if (!targetId || !qty) return;
            outMap.set(targetId, (outMap.get(targetId) || 0) + qty);
          });
        });

        const rows = activeProducts.map((p) => {
          const closing = Number(p.stock) || 0;
          const inQty = inMap.get(p.id) || 0;
          const outQty = outMap.get(p.id) || 0;
          const opening = Math.max(0, closing - inQty + outQty);
          const val = Math.round(closing * (Number(p.cost) || 0));
          return {
            id: p.id,
            name: p.displayName || p.name,
            unit: p.unit || 'Cái',
            opening,
            inQty,
            outQty,
            closing,
            val,
          };
        });
        const totIn = rows.reduce((s, r) => s + r.inQty, 0);
        const totOut = rows.reduce((s, r) => s + r.outQty, 0);
        const totClosing = rows.reduce((s, r) => s + r.closing, 0);
        const totVal = rows.reduce((s, r) => s + r.val, 0);
        const chartRows = rows.slice(0, 10);
        return {
          kpis: [
            { label: 'Tổng SL nhập kỳ', value: fmtNum(totIn) },
            { label: 'Tổng SL xuất/bán kỳ', value: fmtNum(totOut) },
            { label: 'Tổng SL tồn cuối', value: fmtNum(totClosing) },
            { label: 'Giá trị tồn cuối', value: fmtVnd(totVal), accent: true },
          ],
          chartTitle: 'Xuất – Nhập – Tồn theo mặt hàng',
          chartOption: {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 28, right: 16, bottom: 24, left: 140 },
            xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11 } },
            yAxis: { type: 'category', inverse: true, data: chartRows.length ? chartRows.map((r) => r.name) : ['Chưa có dữ liệu'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            series: [
              { name: 'Nhập', type: 'bar', barMaxWidth: 14, itemStyle: { color: primaryColor }, data: chartRows.length ? chartRows.map((r) => r.inQty) : [0] },
              { name: 'Xuất/Bán', type: 'bar', barMaxWidth: 14, itemStyle: { color: secondaryColor }, data: chartRows.length ? chartRows.map((r) => r.outQty) : [0] },
            ],
          },
          columns: [
            { key: 'id', label: 'Mã hàng', mono: true },
            { key: 'name', label: 'Tên mặt hàng' },
            { key: 'unit', label: 'ĐVT' },
            { key: 'opening', label: 'Tồn đầu', align: 'right' },
            { key: 'inQty', label: 'Nhập kỳ', align: 'right' },
            { key: 'outQty', label: 'Xuất/Bán', align: 'right' },
            { key: 'closing', label: 'Tồn cuối', align: 'right', bold: true },
            { key: 'val', label: 'Giá trị tồn', align: 'right', money: true },
          ],
          rows,
          totalsRow: { id: '', name: 'Tổng cộng', unit: '', opening: '', inQty: totIn, outQty: totOut, closing: totClosing, val: totVal },
        };
      }

      const isLow = subReportId === 'low_stock';
      const rows = activeProducts
        .filter((p) => (isLow ? Number(p.stock || 0) <= Number(p.minStock ?? 5) : true))
        .map((p) => {
          const stock = Number(p.stock || 0);
          const minStock = Number(p.minStock ?? 5);
          const cost = Number(p.cost || 0);
          const idStr = String(p.id || '').toUpperCase();
          const isMat = Boolean(p.isMaterial) || idStr.startsWith('MAT-');
          const isSem = Boolean(p.isSemiFinished) || idStr.startsWith('SEM-');
          const itemKindLabel = isMat ? 'Nguyên liệu' : isSem ? 'Bán thành phẩm' : 'Hàng bán';
          return {
            id: p.id,
            name: p.displayName || p.name,
            itemKindLabel,
            isMatOrSem: isMat || isSem,
            category: p.category || 'Khác',
            unit: p.unit || 'Cái',
            stock,
            minStock,
            cost,
            value: Math.round(stock * cost),
          };
        })
        .sort((a, b) => (isLow ? a.stock - b.stock : b.value - a.value));
      const sellCount = rows.filter((r) => !r.isMatOrSem).length;
      const matCount = rows.filter((r) => r.isMatOrSem).length;
      const sellVal = rows.filter((r) => !r.isMatOrSem).reduce((s, r) => s + r.value, 0);
      const totStock = rows.reduce((s, r) => s + r.stock, 0);
      const totVal = rows.reduce((s, r) => s + r.value, 0);
      const topChart = rows.slice(0, 10);
      return {
        kpis: [
          {
            label: isLow ? 'Số mã sắp hết' : 'Tổng mã trong kho',
            value: `${rows.length} mã`,
            sub: matCount > 0 ? `${sellCount} hàng bán • ${matCount} NVL` : undefined,
          },
          { label: 'Tổng SL tồn', value: fmtNum(totStock) },
          {
            label: 'Giá trị tồn (theo giá vốn)',
            value: fmtVnd(totVal),
            sub: matCount > 0 ? `Hàng bán: ${fmtVnd(sellVal)}` : undefined,
            accent: true,
          },
        ],
        chartTitle: isLow ? 'Top mặt hàng tồn thấp cần nhập' : 'Top giá trị tồn kho theo mặt hàng',
        chartOption: {
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => (isLow ? `${v} đv` : fmtVnd(v)) },
          grid: { top: 16, right: 24, bottom: 24, left: 150 },
          xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: isLow ? (v) => v : fmtShort } },
          yAxis: { type: 'category', inverse: true, data: topChart.length ? topChart.map((r) => r.name) : ['Chưa có dữ liệu'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
          series: [{ name: isLow ? 'Tồn hiện tại' : 'Giá trị tồn', type: 'bar', barMaxWidth: 20, itemStyle: { color: isLow ? secondaryColor : primaryColor, borderRadius: [0, 4, 4, 0] }, data: topChart.length ? topChart.map((r) => (isLow ? r.stock : r.value)) : [0] }],
        },
        columns: [
          { key: 'id', label: 'Mã hàng', mono: true },
          { key: 'name', label: 'Tên mặt hàng' },
          { key: 'itemKindLabel', label: 'Loại' },
          { key: 'category', label: 'Danh mục' },
          { key: 'unit', label: 'ĐVT' },
          { key: 'stock', label: 'Tồn kho', align: 'right', bold: true },
          { key: 'minStock', label: 'Định mức tối thiểu', align: 'right' },
          { key: 'cost', label: 'Giá vốn', align: 'right', money: true },
          { key: 'value', label: 'Giá trị tồn', align: 'right', money: true, bold: true },
        ],
        rows,
        totalsRow: { id: '', name: 'Tổng cộng', itemKindLabel: '', category: '', unit: '', stock: totStock, minStock: '', cost: '', value: totVal },
      };
    }

    // ------------------------------------------------------------------
    // 4. BÁO CÁO TÀI CHÍNH (`report_finance`)
    // ------------------------------------------------------------------
    if (normalizedTab === 'report_finance') {
      const effectiveSub = isManager && !['cashbook', 'debt_customer', 'debt_supplier'].includes(subReportId)
        ? 'cashbook'
        : subReportId;

      if (effectiveSub === 'pnl' && !isManager) {
        const cur = computePnlStructure({ orders, cashbook, products, periodKey: activePeriodKey, anchor: anchorDate });
        const prev = prevPeriodKey
          ? computePnlStructure({ orders, cashbook, products, periodKey: prevPeriodKey, anchor: anchorDate })
          : { aTotal: 0, a1Goods: 0, a2Service: 0, a3Tax: 0, a4Shipping: 0, bTotal: 0, b1Discount: 0, b2Points: 0, b3CancelRefund: 0, b4CarrierFee: 0, cNetRev: 0, dCogs: 0, eGrossProfit: 0, fTotal: 0, f1Fixed: 0, f2Payroll: 0, f3OtherOp: 0, gTotal: 0, g1Deposits: 0, g2OtherIn: 0, hNetProfit: 0 };

        const pctChange = (cVal, pVal) => {
          if (!prevPeriodKey || pVal === 0) return cVal === 0 ? '0.0%' : '—';
          const p = ((cVal - pVal) / Math.abs(pVal)) * 100;
          return `${p > 0 ? '+' : ''}${p.toFixed(1)}%`;
        };

        const pnlRows = [
          { id: 'A', label: 'A. Doanh thu bán hàng', current: cur.aTotal, previous: prev.aTotal, isGroup: true },
          { id: 'A1', parent: 'A', label: 'A1. Tiền hàng', current: cur.a1Goods, previous: prev.a1Goods },
          { id: 'A2', parent: 'A', label: 'A2. Phí dịch vụ & Phụ thu', current: cur.a2Service, previous: prev.a2Service },
          { id: 'A3', parent: 'A', label: 'A3. Thuế', current: cur.a3Tax, previous: prev.a3Tax },
          { id: 'A4', parent: 'A', label: 'A4. Phí giao hàng thu khách', current: cur.a4Shipping, previous: prev.a4Shipping },
          { id: 'B', label: 'B. Giảm trừ doanh thu', current: cur.bTotal, previous: prev.bTotal, isGroup: true },
          { id: 'B1', parent: 'B', label: 'B1. Giảm giá & CTKM', current: cur.b1Discount, previous: prev.b1Discount },
          { id: 'B2', parent: 'B', label: 'B2. Quy đổi từ điểm', current: cur.b2Points, previous: prev.b2Points },
          { id: 'B3', parent: 'B', label: 'B3. Hủy / hoàn đơn', current: cur.b3CancelRefund, previous: prev.b3CancelRefund },
          { id: 'B4', parent: 'B', label: 'B4. Phí sàn / Trả ĐTGH', current: cur.b4CarrierFee, previous: prev.b4CarrierFee },
          { id: 'C', label: 'C. Doanh thu thuần (A − B)', current: cur.cNetRev, previous: prev.cNetRev, isSummary: true },
          { id: 'D', label: 'D. Giá vốn hàng bán', current: cur.dCogs, previous: prev.dCogs, isSummary: true },
          { id: 'E', label: 'E. Lãi gộp (C − D)', current: cur.eGrossProfit, previous: prev.eGrossProfit, isSummary: true },
          { id: 'F', label: 'F. Chi phí vận hành', current: cur.fTotal, previous: prev.fTotal, isGroup: true },
          { id: 'F1', parent: 'F', label: 'F1. Mặt bằng & Chi phí cố định', current: cur.f1Fixed, previous: prev.f1Fixed },
          { id: 'F2', parent: 'F', label: 'F2. Lương & Hoa hồng nhân viên', current: cur.f2Payroll, previous: prev.f2Payroll },
          { id: 'F3', parent: 'F', label: 'F3. Chi phí vận hành khác', current: cur.f3OtherOp, previous: prev.f3OtherOp },
          { id: 'G', label: 'G. Thu nhập khác', current: cur.gTotal, previous: prev.gTotal, isGroup: true },
          { id: 'G1', parent: 'G', label: 'G1. Đặt cọc', current: cur.g1Deposits, previous: prev.g1Deposits },
          { id: 'G2', parent: 'G', label: 'G2. Thu khác ngoài quầy', current: cur.g2OtherIn, previous: prev.g2OtherIn },
          { id: 'H', label: 'H. Lợi nhuận (E − F + G)', current: cur.hNetProfit, previous: prev.hNetProfit, isFinal: true },
        ].map((r) => ({ ...r, change: pctChange(r.current, r.previous) }));

        // Biểu đồ phụ 1: Xu hướng Doanh thu & Lợi nhuận theo ngày
        const dayTrendMap = new Map();
        validOrders.forEach((o) => {
          const dt = parseItemDate(o);
          if (!dt) return;
          const k = toIsoDate(dt);
          const lbl = `${k.slice(8, 10)}/${k.slice(5, 7)}`;
          const item = dayTrendMap.get(k) || { date: k, label: lbl, rev: 0, cogs: 0 };
          const oRev = Number(o.total) || 0;
          let oCogs = 0;
          (o.items || []).forEach((it) => {
            const qty = Number(it.qty) || 0;
            const uc = costMap[it.id] ?? costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45);
            oCogs += uc * qty;
          });
          item.rev += oRev;
          item.cogs += oCogs;
          dayTrendMap.set(k, item);
        });
        const trendRows = Array.from(dayTrendMap.values()).sort((a, b) => a.date.localeCompare(b.date));

        const extraCharts = [
          {
            key: 'pnl_trend',
            title: 'Xu hướng Doanh thu – Giá vốn – Lãi gộp theo ngày',
            badge: 'Diễn biến kỳ',
            option: {
              tooltip: { trigger: 'axis', backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
              legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
              grid: { top: 30, right: 16, bottom: 26, left: 56 },
              xAxis: { type: 'category', data: trendRows.length ? trendRows.map((r) => r.label) : ['Chưa có'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 11 } },
              yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
              series: [
                { name: 'Doanh thu', type: 'bar', barMaxWidth: 20, itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] }, data: trendRows.length ? trendRows.map((r) => r.rev) : [0] },
                { name: 'Giá vốn', type: 'bar', barMaxWidth: 20, itemStyle: { color: secondaryColor, borderRadius: [4, 4, 0, 0] }, data: trendRows.length ? trendRows.map((r) => r.cogs) : [0] },
                { name: 'Lãi gộp', type: 'line', smooth: true, symbol: 'circle', symbolSize: 6, lineStyle: { width: 2.5, color: accentColor }, itemStyle: { color: accentColor }, data: trendRows.length ? trendRows.map((r) => r.rev - r.cogs) : [0] },
              ],
            },
          },
          {
            key: 'pnl_cost_donut',
            title: 'Cơ cấu Giá vốn & Chi phí vận hành',
            badge: 'Tỷ trọng chi',
            option: {
              tooltip: { trigger: 'item', backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, formatter: (p) => `${p.name}: <b>${fmtVnd(p.value)}</b> (${p.percent}%)` },
              legend: { bottom: 0, textStyle: { fontSize: 11, color: '#64748b' } },
              series: [
                {
                  name: 'Cơ cấu chi',
                  type: 'pie',
                  radius: ['46%', '72%'],
                  center: ['50%', '44%'],
                  label: { show: false },
                  data: [
                    { name: 'Giá vốn hàng bán', value: Math.max(0, cur.dCogs), itemStyle: { color: primaryColor } },
                    { name: 'Chi phí cố định', value: Math.max(0, cur.f1Fixed), itemStyle: { color: secondaryColor } },
                    { name: 'Lương & Hoa hồng', value: Math.max(0, cur.f2Payroll), itemStyle: { color: accentColor } },
                    { name: 'Chi phí khác', value: Math.max(0, cur.f3OtherOp), itemStyle: { color: '#cbd5e1' } },
                  ].filter((d) => d.value > 0),
                },
              ],
            },
          },
        ];

        return {
          isPnl: true,
          extraCharts,
          kpis: [
            { label: 'C. Doanh thu thuần', value: fmtVnd(cur.cNetRev) },
            { label: 'D. Giá vốn', value: fmtVnd(cur.dCogs) },
            { label: 'E. Lãi gộp', value: fmtVnd(cur.eGrossProfit) },
            { label: 'F. Chi phí vận hành', value: fmtVnd(cur.fTotal) },
            { label: 'H. Lợi nhuận ròng', value: fmtVnd(cur.hNetProfit), accent: true, profitTone: cur.hNetProfit >= 0 },
          ],
          chartTitle: 'Cấu trúc Kết quả kinh doanh (A - H)',
          chartOption: {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            grid: { top: 20, right: 16, bottom: 26, left: 56 },
            xAxis: { type: 'category', data: ['Doanh thu (A)', 'Giảm trừ (B)', 'Thuần (C)', 'COGS (D)', 'Lãi gộp (E)', 'Chi phí (F)', 'Lợi nhuận (H)'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 11 } },
            yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            series: [
              {
                name: 'Giá trị',
                type: 'bar',
                barMaxWidth: 34,
                data: [
                  { value: cur.aTotal, itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] } },
                  { value: cur.bTotal, itemStyle: { color: '#94a3b8', borderRadius: [4, 4, 0, 0] } },
                  { value: cur.cNetRev, itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] } },
                  { value: cur.dCogs, itemStyle: { color: secondaryColor, borderRadius: [4, 4, 0, 0] } },
                  { value: cur.eGrossProfit, itemStyle: { color: accentColor, borderRadius: [4, 4, 0, 0] } },
                  { value: cur.fTotal, itemStyle: { color: secondaryColor, borderRadius: [4, 4, 0, 0] } },
                  { value: cur.hNetProfit, itemStyle: { color: cur.hNetProfit >= 0 ? primaryColor : '#e11d48', borderRadius: [4, 4, 0, 0] } },
                ],
              },
            ],
          },
          columns: [
            { key: 'label', label: 'Hạng mục kết quả kinh doanh' },
            { key: 'current', label: 'Kỳ hiện tại', align: 'right', money: true },
            { key: 'previous', label: 'Kỳ so sánh', align: 'right', money: true },
            { key: 'change', label: 'Thay đổi (%)', align: 'right' },
          ],
          rows: pnlRows,
          totalsRow: null,
        };
      }

      if ((effectiveSub === 'profit_product' || effectiveSub === 'profit_combo') && !isManager) {
        const isComboOnly = effectiveSub === 'profit_combo';
        const pMap = new Map();
        validOrders.forEach((o) => {
          (o.items || []).forEach((it) => {
            const isCombo = Boolean(it.isCombo) || String(it.id || '').startsWith('CMB-') || String(it.name || '').toLowerCase().includes('combo');
            if (isComboOnly && !isCombo) return;
            const key = it.name || it.id || 'Mặt hàng';
            const qty = Number(it.qty) || 0;
            const rev = Math.max(0, (Number(it.price) || 0) * qty - (Number(it.itemDiscount) || 0));
            const unitCost = costMap[it.id] ?? costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45);
            const cogs = unitCost * qty;
            const cur = pMap.get(key) || { name: key, qty: 0, rev: 0, cogs: 0, profit: 0 };
            cur.qty += qty;
            cur.rev += rev;
            cur.cogs += cogs;
            cur.profit += rev - cogs;
            pMap.set(key, cur);
          });
        });
        const rows = Array.from(pMap.values())
          .map((r) => ({ ...r, margin: r.rev > 0 ? fmtPct((r.profit / r.rev) * 100) : '0.0%' }))
          .sort((a, b) => b.profit - a.profit);
        const totRev = rows.reduce((s, r) => s + r.rev, 0);
        const totCogs = rows.reduce((s, r) => s + r.cogs, 0);
        const totProfit = rows.reduce((s, r) => s + r.profit, 0);
        const topChart = rows.slice(0, 10);
        return {
          kpis: [
            { label: 'Số mục phát sinh', value: `${rows.length}` },
            { label: 'Doanh thu', value: fmtVnd(totRev) },
            { label: 'Giá vốn', value: fmtVnd(totCogs) },
            { label: 'Lãi gộp', value: fmtVnd(totProfit), accent: true },
          ],
          chartTitle: isComboOnly ? 'Lợi nhuận theo Combo' : 'Lợi nhuận theo Mặt hàng',
          chartOption: {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 28, right: 20, bottom: 24, left: 140 },
            xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            yAxis: { type: 'category', inverse: true, data: topChart.length ? topChart.map((r) => r.name) : ['Chưa có dữ liệu'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            series: [
              { name: 'Lãi gộp', type: 'bar', barMaxWidth: 16, itemStyle: { color: primaryColor }, data: topChart.length ? topChart.map((r) => r.profit) : [0] },
              { name: 'Giá vốn', type: 'bar', barMaxWidth: 16, itemStyle: { color: secondaryColor }, data: topChart.length ? topChart.map((r) => r.cogs) : [0] },
            ],
          },
          columns: [
            { key: 'name', label: isComboOnly ? 'Tên Combo' : 'Mặt hàng' },
            { key: 'qty', label: 'SL bán', align: 'right' },
            { key: 'rev', label: 'Doanh thu', align: 'right', money: true },
            { key: 'cogs', label: 'Giá vốn', align: 'right', money: true },
            { key: 'profit', label: 'Lãi gộp', align: 'right', money: true, bold: true },
            { key: 'margin', label: 'Biên lãi', align: 'right' },
          ],
          rows,
          totalsRow: { name: 'Tổng cộng', qty: rows.reduce((s, r) => s + r.qty, 0), rev: totRev, cogs: totCogs, profit: totProfit, margin: totRev > 0 ? fmtPct((totProfit / totRev) * 100) : '0.0%' },
        };
      }

      if (effectiveSub === 'debt_customer' || effectiveSub === 'debt_supplier') {
        const isSup = effectiveSub === 'debt_supplier';
        const partnerRows = (partners || [])
          .filter((p) => p && !isSoftDeletedRecord(p))
          .filter((p) => (isSup ? p.kind === 'supplier' : p.kind !== 'supplier'))
          .filter((p) => Number(p.debtBalance ?? p.debt ?? 0) > 0)
          .map((p) => ({
            id: p.id,
            name: p.name || 'Đối tác',
            phone: p.phone || '—',
            date: p.updatedAtStr || '—',
            amount: Number(p.debtBalance ?? p.debt ?? 0),
          }));
        const cbDebts = (cashbook || [])
          .filter((c) => c && !isSoftDeletedRecord(c))
          .filter((c) => c.type === 'debt' && (isSup ? c.debtType === 'supplier' || String(c.id || '').startsWith('SUP-') : c.debtType !== 'supplier' && !String(c.id || '').startsWith('SUP-')))
          .map((d) => ({
            id: d.id,
            name: d.partner || d.title || 'Công nợ',
            phone: d.phone || '—',
            date: d.dateStr || d.date || '—',
            amount: Number(d.amount) || 0,
          }));
        const rows = [...partnerRows, ...cbDebts].sort((a, b) => b.amount - a.amount);
        const totDebt = rows.reduce((s, r) => s + r.amount, 0);
        const topChart = rows.slice(0, 10);
        return {
          kpis: [
            { label: isSup ? 'Số NCC còn nợ' : 'Số khoản khách nợ', value: `${rows.length}` },
            { label: isSup ? 'Tổng phải trả NCC' : 'Tổng phải thu KH', value: fmtVnd(totDebt), accent: true },
          ],
          chartTitle: isSup ? 'Công nợ nhà cung cấp' : 'Công nợ khách hàng',
          chartOption: {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            grid: { top: 16, right: 24, bottom: 24, left: 150 },
            xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            yAxis: { type: 'category', inverse: true, data: topChart.length ? topChart.map((r) => r.name) : ['Không có nợ'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            series: [{ name: 'Số tiền nợ', type: 'bar', barMaxWidth: 20, itemStyle: { color: isSup ? secondaryColor : primaryColor, borderRadius: [0, 4, 4, 0] }, data: topChart.length ? topChart.map((r) => r.amount) : [0] }],
          },
          columns: [
            { key: 'id', label: 'Mã tham chiếu', mono: true },
            { key: 'name', label: isSup ? 'Nhà cung cấp' : 'Khách hàng' },
            { key: 'phone', label: 'SĐT' },
            { key: 'date', label: 'Ngày ghi nhận' },
            { key: 'amount', label: 'Dư nợ', align: 'right', money: true, bold: true },
          ],
          rows,
          totalsRow: { id: '', name: 'Tổng cộng', phone: '', date: '', amount: totDebt },
        };
      }

      // Cashbook (Sổ quỹ — Tiền mặt vs Khác)
      let cashIn = 0;
      let cashOut = 0;
      let bankIn = 0;
      let bankOut = 0;
      periodCashbook.forEach((c) => {
        if (!c || c.type === 'debt') return;
        const amt = Math.max(0, Number(c.amount) || 0);
        const isBank = c.accountId === 'bank' || ['vietqr', 'qr', 'card', 'transfer'].includes(String(c.paymentMethod || '').toLowerCase());
        if (c.type === 'in') {
          if (isBank) bankIn += amt;
          else cashIn += amt;
        } else if (c.type === 'out') {
          if (isBank) bankOut += amt;
          else cashOut += amt;
        }
      });
      const openingCash = Number(periodShifts[0]?.openingCash) || 0;
      const summaryRows = [
        { fund: 'Tiền mặt tại két', opening: openingCash, inflow: cashIn, outflow: cashOut, closing: openingCash + cashIn - cashOut },
        { fund: 'Chuyển khoản / Thẻ / Khác', opening: 0, inflow: bankIn, outflow: bankOut, closing: bankIn - bankOut },
      ];
      return {
        kpis: [
          { label: 'Đầu kỳ', value: fmtVnd(openingCash) },
          { label: 'Thu trong kỳ', value: fmtVnd(cashIn + bankIn) },
          { label: 'Chi trong kỳ', value: fmtVnd(cashOut + bankOut) },
          { label: 'Tồn quỹ cuối kỳ', value: fmtVnd(openingCash + cashIn - cashOut + bankIn - bankOut), accent: true },
        ],
        chartTitle: 'Sổ quỹ theo tài khoản (Tiền mặt vs Chuyển khoản / Khác)',
        chartOption: {
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
          legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
          grid: { top: 28, right: 16, bottom: 26, left: 56 },
          xAxis: { type: 'category', data: summaryRows.map((r) => r.fund), axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
          yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
          series: [
            { name: 'Thu', type: 'bar', barMaxWidth: 34, itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] }, data: summaryRows.map((r) => r.inflow) },
            { name: 'Chi', type: 'bar', barMaxWidth: 34, itemStyle: { color: secondaryColor, borderRadius: [4, 4, 0, 0] }, data: summaryRows.map((r) => r.outflow) },
            { name: 'Cuối kỳ', type: 'bar', barMaxWidth: 34, itemStyle: { color: accentColor, borderRadius: [4, 4, 0, 0] }, data: summaryRows.map((r) => r.closing) },
          ],
        },
        columns: [
          { key: 'fund', label: 'Quỹ / Tài khoản' },
          { key: 'opening', label: 'Đầu kỳ', align: 'right', money: true },
          { key: 'inflow', label: 'Thu trong kỳ', align: 'right', money: true },
          { key: 'outflow', label: 'Chi trong kỳ', align: 'right', money: true },
          { key: 'closing', label: 'Cuối kỳ', align: 'right', money: true, bold: true },
        ],
        rows: summaryRows,
        totalsRow: {
          fund: 'Tổng cộng',
          opening: openingCash,
          inflow: cashIn + bankIn,
          outflow: cashOut + bankOut,
          closing: openingCash + cashIn - cashOut + bankIn - bankOut,
        },
      };
    }

    // ------------------------------------------------------------------
    // 5. BÁO CÁO KHUYẾN MÃI (`report_promotions`)
    // ------------------------------------------------------------------
    if (normalizedTab === 'report_promotions') {
      const configuredPromos = (
        (Array.isArray(promotions) && promotions.length ? promotions : loadPromotions(wsId, null)) || []
      ).filter((p) => p && !isSoftDeletedRecord(p));
      const isDirectDiscount = subReportId === 'discounts';
      const map = new Map();

      if (!isDirectDiscount) {
        configuredPromos.forEach((p) => {
          map.set(p.reason || p.label, {
            name: p.label || p.id,
            kind: p.type === 'percent' ? `Giảm ${p.val}%` : `Giảm ${fmtVnd(p.val)}`,
            ordersCount: 0,
            relatedRevenue: 0,
            discountTotal: 0,
          });
        });
      }

      validOrders.forEach((o) => {
        const disc = Math.max(0, Number(o.discount) || 0);
        if (!disc) return;
        const rev = Number(o.total) || 0;
        const noteStr = String(o.note || '');
        const matchedPromo = configuredPromos.find(
          (p) => (p.reason && noteStr.includes(p.reason)) || (p.label && noteStr.includes(p.label))
        );
        if (isDirectDiscount && matchedPromo) return;
        if (!isDirectDiscount && !matchedPromo) return;

        const key = isDirectDiscount
          ? (o.discountReason || 'Chiết khấu trực tiếp trên đơn / món')
          : (matchedPromo.reason || matchedPromo.label);
        const cur = map.get(key) || {
          name: matchedPromo ? matchedPromo.label : key,
          kind: matchedPromo ? (matchedPromo.type === 'percent' ? `Giảm ${matchedPromo.val}%` : `Giảm ${fmtVnd(matchedPromo.val)}`) : 'Chiết khấu tay',
          ordersCount: 0,
          relatedRevenue: 0,
          discountTotal: 0,
        };
        cur.ordersCount += 1;
        cur.relatedRevenue += rev;
        cur.discountTotal += disc;
        map.set(key, cur);
      });

      const rows = Array.from(map.values())
        .map((r) => ({
          ...r,
          ratePct: r.relatedRevenue + r.discountTotal > 0 ? fmtPct((r.discountTotal / (r.relatedRevenue + r.discountTotal)) * 100) : '0.0%',
        }))
        .sort((a, b) => b.discountTotal - a.discountTotal);

      const totOrders = rows.reduce((s, r) => s + r.ordersCount, 0);
      const totRev = rows.reduce((s, r) => s + r.relatedRevenue, 0);
      const totDisc = rows.reduce((s, r) => s + r.discountTotal, 0);

      return {
        kpis: [
          { label: isDirectDiscount ? 'Nhóm chiết khấu' : 'Chương trình KM', value: `${rows.length}` },
          { label: 'Số đơn áp dụng', value: `${totOrders} đơn` },
          { label: 'Doanh thu liên quan', value: fmtVnd(totRev) },
          { label: 'Tổng tiền giảm giá', value: fmtVnd(totDisc), accent: true },
        ],
        chartTitle: isDirectDiscount ? 'Chiết khấu trực tiếp' : 'Hiệu quả Chương trình khuyến mãi',
        chartOption: {
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
          legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
          grid: { top: 28, right: 16, bottom: 24, left: 150 },
          xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
          yAxis: { type: 'category', inverse: true, data: rows.length ? rows.map((r) => r.name) : ['Chưa phát sinh'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
          series: [
            { name: 'Doanh thu liên quan', type: 'bar', barMaxWidth: 16, itemStyle: { color: primaryColor }, data: rows.length ? rows.map((r) => r.relatedRevenue) : [0] },
            { name: 'Tổng giảm giá', type: 'bar', barMaxWidth: 16, itemStyle: { color: secondaryColor }, data: rows.length ? rows.map((r) => r.discountTotal) : [0] },
          ],
        },
        columns: [
          { key: 'name', label: isDirectDiscount ? 'Loại chiết khấu' : 'Tên chương trình KM' },
          { key: 'kind', label: 'Mức áp dụng' },
          { key: 'ordersCount', label: 'Số đơn', align: 'right' },
          { key: 'relatedRevenue', label: 'Doanh thu liên quan', align: 'right', money: true },
          { key: 'discountTotal', label: 'Tổng giảm giá', align: 'right', money: true, bold: true },
          { key: 'ratePct', label: 'Tỷ lệ giảm', align: 'right' },
        ],
        rows,
        totalsRow: {
          name: 'Tổng cộng',
          kind: '',
          ordersCount: totOrders,
          relatedRevenue: totRev,
          discountTotal: totDisc,
          ratePct: totRev + totDisc > 0 ? fmtPct((totDisc / (totRev + totDisc)) * 100) : '0.0%',
        },
      };
    }

    // ------------------------------------------------------------------
    // 6. BÁO CÁO NHÂN VIÊN (`report_staff`)
    // ------------------------------------------------------------------
    if (subReportId === 'attendance') {
      const attMap = new Map();
      (staffList || []).forEach((e) => {
        attMap.set(e.name, { name: e.name, role: e.role || 'Nhân viên', shiftsCount: 0, hours: 0, otHours: 0 });
      });
      periodAttendance.forEach((a) => {
        const key = a.staffName || 'Nhân viên';
        const cur = attMap.get(key) || { name: key, role: 'Nhân viên', shiftsCount: 0, hours: 0, otHours: 0 };
        cur.shiftsCount += 1;
        cur.hours += Number(a.hours) || 0;
        cur.otHours += Number(a.otHours) || 0;
        attMap.set(key, cur);
      });
      const rows = Array.from(attMap.values()).map((r) => ({
        ...r,
        hours: Math.round(r.hours * 10) / 10,
        otHours: Math.round(r.otHours * 10) / 10,
      }));
      const totHours = rows.reduce((s, r) => s + r.hours, 0);
      const totOt = rows.reduce((s, r) => s + r.otHours, 0);
      return {
        kpis: [
          { label: 'Số nhân sự', value: `${rows.length} người` },
          { label: 'Tổng công ca', value: `${rows.reduce((s, r) => s + r.shiftsCount, 0)} ca` },
          { label: 'Tổng giờ làm', value: `${Math.round(totHours * 10) / 10} giờ`, accent: true },
          { label: 'Tổng giờ tăng ca (OT)', value: `${Math.round(totOt * 10) / 10} giờ` },
        ],
        chartTitle: 'Chấm công & Giờ làm theo nhân viên',
        chartOption: {
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
          legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
          grid: { top: 28, right: 16, bottom: 24, left: 130 },
          xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11 } },
          yAxis: { type: 'category', inverse: true, data: rows.length ? rows.map((r) => r.name) : ['Chưa có'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
          series: [
            { name: 'Giờ chuẩn', type: 'bar', barMaxWidth: 18, itemStyle: { color: primaryColor }, data: rows.map((r) => r.hours) },
            { name: 'Tăng ca (OT)', type: 'bar', barMaxWidth: 18, itemStyle: { color: secondaryColor }, data: rows.map((r) => r.otHours) },
          ],
        },
        columns: [
          { key: 'name', label: 'Nhân viên' },
          { key: 'role', label: 'Chức vụ' },
          { key: 'shiftsCount', label: 'Số ca chấm công', align: 'right' },
          { key: 'hours', label: 'Tổng giờ làm', align: 'right', bold: true },
          { key: 'otHours', label: 'Giờ OT', align: 'right' },
        ],
        rows,
        totalsRow: { name: 'Tổng cộng', role: '', shiftsCount: rows.reduce((s, r) => s + r.shiftsCount, 0), hours: Math.round(totHours * 10) / 10, otHours: Math.round(totOt * 10) / 10 },
      };
    }

    if (subReportId === 'shifts') {
      const rows = periodShifts.map((sh) => ({
        id: sh.id,
        staffName: sh.staffName || 'Thu ngân',
        time: sh.closedAtStr || sh.openedAtStr || sh.date || '—',
        status: sh.status === 'closed' ? 'Đã chốt' : 'Đang mở',
        openingCash: Number(sh.openingCash) || 0,
        cashSales: Number(sh.cashSales) || 0,
        qrSales: Number(sh.qrSales) || 0,
        closingCash: Number(sh.closingCash) || 0,
        diff: Number(sh.diff) || 0,
      }));
      const totDiff = rows.reduce((s, r) => s + r.diff, 0);
      return {
        kpis: [
          { label: 'Tổng số ca', value: `${rows.length} ca` },
          { label: 'Doanh thu tiền mặt ca', value: fmtVnd(rows.reduce((s, r) => s + r.cashSales, 0)) },
          { label: 'Doanh thu QR ca', value: fmtVnd(rows.reduce((s, r) => s + r.qrSales, 0)) },
          { label: 'Tổng chênh lệch két', value: fmtVnd(totDiff), accent: true },
        ],
        chartTitle: 'Tổng hợp Chốt ca & Lệch két',
        chartOption: {
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
          grid: { top: 20, right: 16, bottom: 26, left: 56 },
          xAxis: { type: 'category', data: rows.slice(0, 12).map((r) => r.id), axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 11 } },
          yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
          series: [
            { name: 'Tiền mặt ca', type: 'bar', barMaxWidth: 24, itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] }, data: rows.slice(0, 12).map((r) => r.cashSales) },
            { name: 'QR ca', type: 'bar', barMaxWidth: 24, itemStyle: { color: secondaryColor, borderRadius: [4, 4, 0, 0] }, data: rows.slice(0, 12).map((r) => r.qrSales) },
          ],
        },
        columns: [
          { key: 'id', label: 'Mã ca', mono: true },
          { key: 'staffName', label: 'Nhân viên' },
          { key: 'time', label: 'Thời gian' },
          { key: 'status', label: 'Trạng thái' },
          { key: 'openingCash', label: 'Đầu két', align: 'right', money: true },
          { key: 'cashSales', label: 'Thu tiền mặt', align: 'right', money: true },
          { key: 'qrSales', label: 'Thu QR', align: 'right', money: true },
          { key: 'closingCash', label: 'Thực đếm', align: 'right', money: true },
          { key: 'diff', label: 'Lệch két', align: 'right', money: true, bold: true },
        ],
        rows,
        totalsRow: {
          id: '',
          staffName: 'Tổng cộng',
          time: '',
          status: '',
          openingCash: rows.reduce((s, r) => s + r.openingCash, 0),
          cashSales: rows.reduce((s, r) => s + r.cashSales, 0),
          qrSales: rows.reduce((s, r) => s + r.qrSales, 0),
          closingCash: rows.reduce((s, r) => s + r.closingCash, 0),
          diff: totDiff,
        },
      };
    }

    // staff_revenue | commission
    const isComm = subReportId === 'commission';
    const empByName = new Map((staffList || []).map((e) => [e.name, e]));
    const stMap = new Map();
    (staffList || []).forEach((e) => {
      stMap.set(e.name, {
        name: e.name,
        role: e.role || 'Nhân viên',
        ordersCount: 0,
        revenue: 0,
        commRate: Number(e.commissionRate) || 0,
        commission: 0,
      });
    });
    validOrders.forEach((o) => {
      const sName = o.staffName || o.cashierName || 'Chủ cửa hàng';
      const emp = empByName.get(sName);
      const rate = Number(emp?.commissionRate) || 0;
      const rev = Number(o.total) || 0;
      const cur = stMap.get(sName) || { name: sName, role: emp?.role || 'Thu ngân', ordersCount: 0, revenue: 0, commRate: rate, commission: 0 };
      cur.ordersCount += 1;
      cur.revenue += rev;
      cur.commission = Math.round(cur.revenue * (cur.commRate / 100));
      stMap.set(sName, cur);
    });
    const rows = Array.from(stMap.values()).sort((a, b) => (isComm ? b.commission - a.commission : b.revenue - a.revenue));
    const totRev = rows.reduce((s, r) => s + r.revenue, 0);
    const totComm = rows.reduce((s, r) => s + r.commission, 0);
    return {
      kpis: [
        { label: 'Số nhân viên', value: `${rows.length}` },
        { label: 'Tổng số đơn', value: `${rows.reduce((s, r) => s + r.ordersCount, 0)} đơn` },
        { label: 'Tổng doanh thu NV', value: fmtVnd(totRev), accent: !isComm },
        { label: 'Tổng hoa hồng', value: fmtVnd(totComm), accent: isComm },
      ],
      chartTitle: isComm ? 'Hoa hồng dịch vụ / bán hàng theo NV' : 'Doanh thu theo nhân viên',
      chartOption: {
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
        grid: { top: 16, right: 24, bottom: 24, left: 130 },
        xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
        yAxis: { type: 'category', inverse: true, data: rows.length ? rows.map((r) => r.name) : ['Chưa có'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
        series: [{ name: isComm ? 'Hoa hồng' : 'Doanh thu', type: 'bar', barMaxWidth: 22, itemStyle: { color: primaryColor, borderRadius: [0, 4, 4, 0] }, data: rows.map((r) => (isComm ? r.commission : r.revenue)) }],
      },
      columns: [
        { key: 'name', label: 'Nhân viên' },
        { key: 'role', label: 'Chức vụ' },
        { key: 'ordersCount', label: 'Số đơn', align: 'right' },
        { key: 'revenue', label: 'Doanh thu', align: 'right', money: true, bold: !isComm },
        { key: 'commRate', label: 'Tỷ lệ HH (%)', align: 'right' },
        { key: 'commission', label: 'Tiền hoa hồng', align: 'right', money: true, bold: isComm },
      ],
      rows: rows.map((r) => ({ ...r, commRate: `${r.commRate}%` })),
      totalsRow: { name: 'Tổng cộng', role: '', ordersCount: rows.reduce((s, r) => s + r.ordersCount, 0), revenue: totRev, commRate: '', commission: totComm },
    };
  }, [
    normalizedTab,
    subReportId,
    isManager,
    orders,
    products,
    cashbook,
    shifts,
    stockIns,
    staffList,
    attendance,
    bookings,
    promotions,
    partners,
    activePeriodKey,
    prevPeriodKey,
    anchorDate,
    timeSlot,
    primaryColor,
    secondaryColor,
    accentColor,
    preset,
    wsId,
    subReportOptions,
  ]);

  const visibleRows = useMemo(() => {
    if (!reportView.isPnl) return reportView.rows;
    return reportView.rows.filter((r) => !r.parent || expandedPnl.has(r.parent));
  }, [reportView, expandedPnl]);

  const runExportExcel = () => {
    const usedExports = Number(usage?.proActionsCount || 0);
    if (!canUseProAction(usedExports, limits)) {
      onToast?.(
        `Đã hết ${limits?.monthlyProActions || 30} lượt xuất Excel / tháng của gói hiện tại. Vui lòng nâng cấp để xuất tiếp.`,
        'error'
      );
      return;
    }
    const exportRows = visibleRows.map((r) => {
      const obj = {};
      reportView.columns.forEach((col) => {
        obj[col.label] = r[col.key];
      });
      return obj;
    });
    if (reportView.totalsRow) {
      const totObj = {};
      reportView.columns.forEach((col) => {
        totObj[col.label] = reportView.totalsRow[col.key];
      });
      exportRows.push(totObj);
    }
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BaoCao');
    XLSX.writeFile(wb, `FileDiLam_${normalizedTab}_${subReportId}_${activePeriodKey.replace(/[^a-zA-Z0-9_-]/g, '_')}.xlsx`);
    Promise.resolve(onIncrementProAction?.()).catch(() => {});
    onToast?.('Đã xuất báo cáo Excel thành công.', 'success');
  };

  const handleExportExcel = () => {
    if (visibleRows.length === 0) return;
    const usedExports = Number(usage?.proActionsCount || 0);
    if (!canUseProAction(usedExports, limits)) {
      onToast?.(
        `Đã hết ${limits?.monthlyProActions || 30} lượt xuất Excel / tháng của gói hiện tại. Vui lòng nâng cấp để xuất tiếp.`,
        'error'
      );
      return;
    }
    if (resolvedSecurityConfig?.requirePwdOnExcelExport && user) {
      setPwdExportOpen(true);
      return;
    }
    runExportExcel();
  };

  if (isStaff || (!hasPermission(roleMode, 'view_reports', rolePermissions) && roleMode !== 'owner')) {
    return (
      <div className="flex h-full min-h-0 w-full flex-col items-center justify-center bg-white p-8 text-center space-y-3">
        <div className="w-11 h-11 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-500">
          <Lock className="w-5 h-5" />
        </div>
        <div className="text-sm font-semibold text-slate-900">Không có quyền truy cập Báo cáo</div>
        <p className="text-xs font-light text-slate-900 max-w-sm">
          Tài khoản hiện tại không được phân quyền xem nhóm Báo cáo phân tích. Liên hệ Chủ cửa hàng để điều chỉnh quyền.
        </p>
      </div>
    );
  }

  const showCompareFilter = normalizedTab === 'report_finance' || normalizedTab === 'report_inventory';

  const reportTourSteps = [
    {
      selector: '[data-tour="report-filters"]',
      placement: 'bottom',
      title: '1. Chọn Loại báo cáo & Thời gian',
      desc: `Chuyển nhanh giữa các chỉ số chuyên sâu trong ${TAB_TITLES[normalizedTab] || 'Báo cáo'} và lọc theo kỳ, khung giờ hoặc so sánh kỳ trước.`,
    },
    {
      selector: '[data-tour="report-export"]',
      placement: 'bottom',
      title: '2. Xuất nguyên bảng ra Excel',
      desc: 'Bấm Xuất báo cáo để tải toàn bộ bảng số liệu đang lọc (gồm cả dòng tổng cộng) về máy tính.',
    },
    {
      selector: '[data-tour="report-chart"]',
      placement: 'top',
      title: '3. Biểu đồ trực quan & Bảng chi tiết',
      desc: 'Biểu đồ tự động đồng bộ 100% theo loại báo cáo và kỳ đang chọn, kèm bảng số liệu đầy đủ ngay bên dưới.',
    },
  ];

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* TIER 1: Sticky Top Filter Bar (1-row standard; compact horizontal scroll on mobile) */}
      <header
        data-tour="report-filters"
        className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2"
      >
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto lg:overflow-visible no-scrollbar pb-0.5 lg:pb-0">
          <FilterDropdown
            label="Loại báo cáo"
            value={subReportId}
            onChange={setSubReportId}
            options={subReportOptions}
            widthClass="w-48 xl:w-56 min-w-[170px] max-w-[260px]"
          />
          <FilterDropdown
            label="Thời gian"
            value={periodSelection}
            onChange={handlePeriodChange}
            options={TIME_OPTIONS}
            widthClass="w-36 xl:w-40 min-w-[130px] max-w-[190px]"
          />
          {periodSelection === 'custom' && (
            <div className="inline-flex items-center gap-1.5 shrink-0">
              <div className="relative h-9 px-2.5 rounded-lg border border-slate-200 bg-white flex items-center text-xs tabular-nums">
                <span className="text-slate-900">{customStart.split('-').reverse().join('/')}</span>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </div>
              <span className="text-xs font-light text-slate-900">–</span>
              <div className="relative h-9 px-2.5 rounded-lg border border-slate-200 bg-white flex items-center text-xs tabular-nums">
                <span className="text-slate-900">{customEnd.split('-').reverse().join('/')}</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </div>
            </div>
          )}
          <FilterDropdown
            label={showCompareFilter ? 'So sánh' : 'Khung giờ'}
            value={showCompareFilter ? compareMode : timeSlot}
            onChange={showCompareFilter ? setCompareMode : setTimeSlot}
            options={showCompareFilter ? COMPARE_OPTIONS : TIME_SLOT_OPTIONS}
            widthClass="w-36 xl:w-40 min-w-[130px] max-w-[180px]"
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (typeof onOpenTour === 'function') onOpenTour(normalizedTab);
              else setTourOpen(true);
            }}
            title="Hướng dẫn nhanh màn hình này"
            aria-label="Hướng dẫn nhanh"
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-[var(--fdl-primary-text)] inline-flex items-center justify-center transition shrink-0"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-tour="report-export"
            onClick={handleExportExcel}
            disabled={visibleRows.length === 0}
            className="h-9 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Xuất Excel</span>
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {/* TIER 2: KPI Strip (4–5 metrics, 1 flat border layer, zero nested cards) */}
        <div
          className={`grid grid-cols-2 ${
            reportView.kpis.length >= 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
          } border-b border-slate-200 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 bg-white flex-shrink-0`}
        >
          {reportView.kpis.map((k) => (
            <div key={k.label} className="px-5 py-3">
              <div className="text-[11px] font-light text-slate-900 truncate">{k.label}</div>
              <div
                className={`text-base font-bold font-heading mt-0.5 tabular-nums truncate ${
                  k.profitTone === false
                    ? 'text-rose-600'
                    : k.profitTone === true
                    ? 'text-emerald-700' // semantic-status
                    : k.accent
                    ? 'text-[var(--fdl-primary-text)]'
                    : 'text-slate-900'
                }`}
              >
                {k.value}
              </div>
            </div>
          ))}
        </div>

        {/* TIER 3: Dynamic EChartBox */}
        <div data-tour="report-chart" className="px-5 py-4 border-b border-slate-100 bg-white space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              <h2 className="text-[13px] font-semibold font-heading text-slate-900">
                {reportView.chartTitle}
              </h2>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                <span>Live (Cập nhật {liveTimeHm})</span>
              </span>
              <button
                type="button"
                onClick={() => setManualRefreshAt(Date.now())}
                title="Làm mới mốc đồng bộ"
                aria-label="Làm mới mốc đồng bộ"
                className="w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center transition"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>
            <span className="text-[11px] font-light text-slate-900">
              {TAB_TITLES[normalizedTab]}
            </span>
          </div>
          <EChartBox
            key={`${normalizedTab}_${subReportId}`}
            option={reportView.chartOption}
            className="w-full h-64"
          />
        </div>

        {Array.isArray(reportView.extraCharts) && reportView.extraCharts.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 border-b border-slate-100 bg-white">
            {reportView.extraCharts.map((ec) => (
              <div key={ec.key} className="px-5 py-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[13px] font-semibold font-heading text-slate-900">{ec.title}</h3>
                  <span className="text-[11px] font-light text-slate-900">{ec.badge}</span>
                </div>
                <EChartBox option={ec.option} className="w-full h-56" />
              </div>
            ))}
          </div>
        )}

        {/* TIER 4: Detail Table + Totals Row */}
        <div className="overflow-x-auto bg-white">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200">
                {reportView.columns.map((col) => (
                  <th
                    key={col.key}
                    className={`sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={reportView.columns.length} className="px-5 py-12 text-center text-xs font-light text-slate-900">
                    Chưa có dữ liệu phát sinh trong kỳ đã chọn.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row, idx) => {
                  const isGroup = Boolean(row.isGroup);
                  const isChild = Boolean(row.parent);
                  const isSummary = Boolean(row.isSummary || row.isFinal);
                  const isOpen = isGroup && expandedPnl.has(row.id);

                  return (
                    <tr
                      key={row.id || idx}
                      onClick={
                        isGroup
                          ? () => {
                              setExpandedPnl((prev) => {
                                const next = new Set(prev);
                                if (next.has(row.id)) next.delete(row.id);
                                else next.add(row.id);
                                return next;
                              });
                            }
                          : undefined
                      }
                      className={`group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${
                        isGroup ? 'cursor-pointer bg-slate-50/40' : ''
                      } ${isSummary ? 'bg-slate-50/60 font-semibold' : ''}`}
                    >
                      {reportView.columns.map((col, cIdx) => {
                        const val = row[col.key];
                        const displayVal =
                          col.money && typeof val === 'number'
                            ? fmtVnd(val)
                            : col.money && val === ''
                            ? ''
                            : val;
                        return (
                          <td
                            key={col.key}
                            className={`px-3.5 py-2.5 text-[13px] ${
                              col.align === 'right' ? 'text-right tabular-nums whitespace-nowrap' : 'text-left'
                            } ${col.mono ? 'font-mono text-xs font-semibold text-slate-900' : 'text-slate-900'} ${
                              col.bold || isGroup || isSummary ? 'font-semibold' : isChild && cIdx === 0 ? 'font-light pl-8' : ''
                            } ${row.isFinal && col.key === 'current' ? (row.current >= 0 ? 'text-emerald-700' : 'text-rose-600') : ''}`} // semantic-status
                          >
                            {cIdx === 0 && isGroup ? (
                              <span className="inline-flex items-center gap-1.5">
                                {isOpen ? (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                )}
                                <span>{displayVal}</span>
                              </span>
                            ) : (
                              displayVal
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
            {reportView.totalsRow && visibleRows.length > 0 && (
              <tfoot>
                <tr className="bg-slate-50/80 border-t border-slate-200 font-bold text-slate-900">
                  {reportView.columns.map((col) => {
                    const val = reportView.totalsRow[col.key];
                    const displayVal =
                      col.money && typeof val === 'number'
                        ? fmtVnd(val)
                        : val;
                    return (
                      <td
                        key={col.key}
                        className={`px-3.5 py-2.5 text-[13px] ${
                          col.align === 'right' ? 'text-right tabular-nums whitespace-nowrap' : 'text-left'
                        }`}
                      >
                        {displayVal}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      <PasswordConfirmDialog
        open={pwdExportOpen}
        title="Xác nhận xuất Excel"
        description="Nhập mật khẩu tài khoản để tải xuống báo cáo Excel."
        user={user}
        staffSession={staffSession}
        isDemoMode={isDemoMode}
        onVerified={() => {
          setPwdExportOpen(false);
          runExportExcel();
        }}
        onCancel={() => setPwdExportOpen(false)}
      />

      <SpotlightTour
        open={tourOpen}
        steps={reportTourSteps}
        onFinish={() => setTourOpen(false)}
        onSkip={() => setTourOpen(false)}
      />
    </div>
  );
}
