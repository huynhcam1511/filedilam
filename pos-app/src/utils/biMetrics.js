import { computeStockDeductions, filterByPeriod, parseItemDate } from '../services/quota';
import { isSoftDeletedRecord } from '../services/setupProgress';

export const BI_TABS = [
  { id: 'overview', label: 'Tổng quan kinh doanh', shortLabel: 'Tổng quan', freeUnlocked: true },
  { id: 'trends', label: 'Xu hướng & Mùa vụ', shortLabel: 'Xu hướng', freeUnlocked: false },
  { id: 'products_inventory', label: 'Sản phẩm & Kho hàng', shortLabel: 'SP & Kho', freeUnlocked: true },
  { id: 'cashflow_pnl', label: 'Dòng tiền, Chi phí & Hòa vốn', shortLabel: 'Dòng tiền & Hòa vốn', freeUnlocked: false },
  { id: 'customers_channels', label: 'Khách hàng & Kênh bán', shortLabel: 'Khách & Kênh', freeUnlocked: true },
  { id: 'forecast_whatif', label: 'Dự báo & Kịch bản', shortLabel: 'Dự báo', freeUnlocked: false },
  { id: 'data_tables', label: 'Bảng số liệu & Ma trận', shortLabel: 'Bảng số liệu', freeUnlocked: false },
];

export const LEGACY_TAB_TO_BI_TAB = {
  report: 'report_revenue',
  report_list: 'report_revenue',
  reports: 'report_revenue',
  report_revenue: 'report_revenue',
  report_products: 'report_products',
  report_inventory: 'report_inventory',
  report_finance: 'report_finance',
  report_promotions: 'report_promotions',
  report_staff: 'report_staff',
};

export const BI_TIME_OPTIONS = [
  { value: 'today', label: 'Hôm nay' },
  { value: 'yesterday', label: 'Hôm qua' },
  { value: '7d', label: '7 ngày' },
  { value: 'month', label: 'Tháng này' },
  { value: 'last_month', label: 'Tháng trước' },
  { value: 'quarter', label: 'Quý này' },
  { value: 'year', label: 'Năm nay' },
  { value: 'all', label: 'Tất cả' },
  { value: 'custom', label: 'Khoảng tùy chọn' },
];

export function fmtBiVnd(n) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;
}

export function fmtBiShort(n) {
  const val = Number(n) || 0;
  const abs = Math.abs(val);
  if (abs >= 1000000000) return `${(val / 1000000000).toFixed(2).replace(/\.00$/, '')}tỷ`;
  if (abs >= 1000000) return `${(val / 1000000).toFixed(2).replace(/\.00$/, '')}tr`;
  if (abs >= 1000) return `${Math.round(val / 1000)}k`;
  return `${Math.round(val)}đ`;
}

export function fmtBiNum(n, digits = 1) {
  const factor = 10 ** digits;
  return new Intl.NumberFormat('vi-VN').format(Math.round((Number(n) || 0) * factor) / factor);
}

export function fmtBiPct(n, digits = 1) {
  return `${(Number(n) || 0).toFixed(digits)}%`;
}

export function toIsoDate(d) {
  const dt = d instanceof Date && !Number.isNaN(d.getTime()) ? d : new Date();
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function resolveBiAnchorDate(orders = [], cashbook = []) {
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

export function resolveBiPeriodKey(periodSelection, customStart, customEnd, anchor) {
  const base = anchor instanceof Date ? anchor : new Date();
  if (periodSelection === 'yesterday') {
    const y = new Date(base.getFullYear(), base.getMonth(), base.getDate() - 1);
    const iso = toIsoDate(y);
    return `custom:${iso}..${iso}`;
  }
  if (periodSelection === 'last_month') {
    const lm = new Date(base.getFullYear(), base.getMonth() - 1, 1);
    return `${lm.getFullYear()}-${String(lm.getMonth() + 1).padStart(2, '0')}`;
  }
  if (periodSelection === 'quarter') {
    const qStartMonth = Math.floor(base.getMonth() / 3) * 3;
    const s = new Date(base.getFullYear(), qStartMonth, 1);
    const e = new Date(base.getFullYear(), qStartMonth + 3, 0);
    return `custom:${toIsoDate(s)}..${toIsoDate(e)}`;
  }
  if (periodSelection === 'year') {
    const s = new Date(base.getFullYear(), 0, 1);
    const e = new Date(base.getFullYear(), 11, 31);
    return `custom:${toIsoDate(s)}..${toIsoDate(e)}`;
  }
  if (periodSelection === 'custom') {
    const s = customStart || toIsoDate(new Date(base.getFullYear(), base.getMonth(), 1));
    const e = customEnd || toIsoDate(base);
    return s <= e ? `custom:${s}..${e}` : `custom:${e}..${s}`;
  }
  return periodSelection || 'month';
}

export function resolveBiComparisonKeys(periodSelection, customStart, customEnd, anchor) {
  const base = anchor instanceof Date ? anchor : new Date();
  let prevKey = null;
  let yoyKey = null;

  if (periodSelection === 'today') {
    const y = new Date(base.getFullYear(), base.getMonth(), base.getDate() - 1);
    prevKey = `custom:${toIsoDate(y)}..${toIsoDate(y)}`;
    const ly = new Date(base.getFullYear() - 1, base.getMonth(), base.getDate());
    yoyKey = `custom:${toIsoDate(ly)}..${toIsoDate(ly)}`;
  } else if (periodSelection === 'yesterday') {
    const d2 = new Date(base.getFullYear(), base.getMonth(), base.getDate() - 2);
    prevKey = `custom:${toIsoDate(d2)}..${toIsoDate(d2)}`;
    const ly = new Date(base.getFullYear() - 1, base.getMonth(), base.getDate() - 1);
    yoyKey = `custom:${toIsoDate(ly)}..${toIsoDate(ly)}`;
  } else if (periodSelection === '7d') {
    const end = new Date(base.getFullYear(), base.getMonth(), base.getDate() - 7);
    const start = new Date(base.getFullYear(), base.getMonth(), base.getDate() - 13);
    prevKey = `custom:${toIsoDate(start)}..${toIsoDate(end)}`;
    const lyEnd = new Date(base.getFullYear() - 1, base.getMonth(), base.getDate());
    const lyStart = new Date(base.getFullYear() - 1, base.getMonth(), base.getDate() - 6);
    yoyKey = `custom:${toIsoDate(lyStart)}..${toIsoDate(lyEnd)}`;
  } else if (periodSelection === 'month') {
    const lm = new Date(base.getFullYear(), base.getMonth() - 1, 1);
    prevKey = `${lm.getFullYear()}-${String(lm.getMonth() + 1).padStart(2, '0')}`;
    yoyKey = `${base.getFullYear() - 1}-${String(base.getMonth() + 1).padStart(2, '0')}`;
  } else if (periodSelection === 'last_month') {
    const lm2 = new Date(base.getFullYear(), base.getMonth() - 2, 1);
    prevKey = `${lm2.getFullYear()}-${String(lm2.getMonth() + 1).padStart(2, '0')}`;
    const ly = new Date(base.getFullYear() - 1, base.getMonth() - 1, 1);
    yoyKey = `${ly.getFullYear()}-${String(ly.getMonth() + 1).padStart(2, '0')}`;
  } else if (periodSelection === 'quarter') {
    const qStartMonth = Math.floor(base.getMonth() / 3) * 3;
    const ps = new Date(base.getFullYear(), qStartMonth - 3, 1);
    const pe = new Date(base.getFullYear(), qStartMonth, 0);
    prevKey = `custom:${toIsoDate(ps)}..${toIsoDate(pe)}`;
    const ys = new Date(base.getFullYear() - 1, qStartMonth, 1);
    const ye = new Date(base.getFullYear() - 1, qStartMonth + 3, 0);
    yoyKey = `custom:${toIsoDate(ys)}..${toIsoDate(ye)}`;
  } else if (periodSelection === 'year') {
    prevKey = `custom:${base.getFullYear() - 1}-01-01..${base.getFullYear() - 1}-12-31`;
    yoyKey = prevKey;
  } else if (periodSelection === 'custom' && customStart && customEnd) {
    const s = new Date(customStart);
    const e = new Date(customEnd);
    const days = Math.max(1, Math.round((e - s) / 86400000) + 1);
    const pEnd = new Date(s.getTime() - 86400000);
    const pStart = new Date(pEnd.getTime() - (days - 1) * 86400000);
    prevKey = `custom:${toIsoDate(pStart)}..${toIsoDate(pEnd)}`;
    const ys = new Date(s.getFullYear() - 1, s.getMonth(), s.getDate());
    const ye = new Date(e.getFullYear() - 1, e.getMonth(), e.getDate());
    yoyKey = `custom:${toIsoDate(ys)}..${toIsoDate(ye)}`;
  }
  return { prevKey, yoyKey };
}

export function isOrderCancelledOrReturned(o) {
  return Boolean(
    !o ||
      o.status === 'refunded' ||
      o.status === 'cancelled' ||
      o.shippingStatus === 'returned' ||
      o.shippingStatus === 'cancelled' ||
      isSoftDeletedRecord(o)
  );
}

export function normalizeChannelLabel(o) {
  const raw = String(o?.channel || o?.orderSource || '').trim();
  const low = raw.toLowerCase();
  if (!raw || low.includes('quầy') || low.includes('pos') || low.includes('trực tiếp')) {
    if (o?.orderMode === 'takeaway' || low.includes('mang về')) return 'Mang về';
    return 'Tại quán / Quầy';
  }
  if (low.includes('mang về') || low.includes('takeaway')) return 'Mang về';
  if (low.includes('sỉ') || low.includes('đại lý') || low.includes('wholesale')) return 'Khách sỉ / Đại lý';
  if (low.includes('shopee') || low.includes('tiktok') || low.includes('lazada') || low.includes('grab') || low.includes('food') || low.includes('online') || low.includes('zalo') || low.includes('fb')) {
    return raw;
  }
  return raw;
}

export function getPaymentMethodBucket(o) {
  const pm = String(o?.paymentMethod || 'cash').toLowerCase();
  if (pm === 'vietqr' || pm === 'qr' || pm === 'transfer') return 'Chuyển khoản VietQR';
  if (pm === 'card') return 'Quẹt thẻ';
  if (pm === 'debt') return 'Công nợ';
  if (pm === 'cod') return 'Thu hộ giao hàng';
  if (pm === 'split') return 'Kết hợp (Tiền mặt + QR)';
  return 'Tiền mặt';
}

export function buildProductLookups(products = [], preset = null) {
  const byId = new Map();
  const byName = new Map();
  const costMap = {};
  const catMap = {};
  const defaultUnit = preset?.unitDefault?.split('/')[0]?.trim() || 'Cái';

  (products || []).forEach((p) => {
    if (!p || isSoftDeletedRecord(p)) return;
    const cost = Math.max(0, Number(p.cost) || 0);
    const cat = String(p.category || 'Chưa phân nhóm').trim() || 'Chưa phân nhóm';
    const item = {
      ...p,
      displayName: p.displayName || p.name || 'Sản phẩm',
      category: cat,
      unit: p.unit || defaultUnit,
      cost,
      price: Math.max(0, Number(p.price) || 0),
      stock: Number(p.stock) || 0,
      minStock: Math.max(0, Number(p.minStock) || 0),
    };
    if (p.id) {
      byId.set(p.id, item);
      costMap[p.id] = cost;
      catMap[p.id] = cat;
    }
    if (p.name) {
      byName.set(p.name, item);
      costMap[p.name] = cost;
      catMap[p.name] = cat;
    }
  });

  return { byId, byName, costMap, catMap };
}

export function filterBiRecords({
  orders = [],
  cashbook = [],
  shifts = [],
  stockIns = [],
  products = [],
  branchId = 'all',
  channel = 'all',
  category = 'all',
  crossFilter = null,
  preset = null,
}) {
  const lookups = buildProductLookups(products, preset);

  const matchBranch = (rec) => {
    if (!branchId || branchId === 'all') return true;
    const b = String(rec?.branchId || rec?.branchCode || rec?.warehouseId || '').trim();
    if (!b) return true;
    return b === branchId;
  };

  const matchChannel = (o) => {
    if (!channel || channel === 'all') return true;
    return normalizeChannelLabel(o) === channel;
  };

  const orderHasCategory = (o, targetCat) => {
    if (!targetCat || targetCat === 'all') return true;
    const items = Array.isArray(o?.items) ? o.items : [];
    if (items.length === 0) return targetCat === 'Chưa phân nhóm';
    return items.some((it) => {
      const cat = lookups.catMap[it.id] || lookups.catMap[it.name] || it.category || 'Chưa phân nhóm';
      return cat === targetCat;
    });
  };

  const matchCrossFilterOrder = (o) => {
    if (!crossFilter || !crossFilter.type || !crossFilter.value) return true;
    const { type, value } = crossFilter;
    if (type === 'month') {
      const d = parseItemDate(o);
      if (!d) return false;
      const mKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const mLabel = `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(-2)}`;
      return mKey === value || mLabel === value || `T${d.getMonth() + 1}` === value;
    }
    if (type === 'channel') return normalizeChannelLabel(o) === value;
    if (type === 'category') return orderHasCategory(o, value);
    if (type === 'paymentMethod') return getPaymentMethodBucket(o) === value;
    if (type === 'product') {
      return (o.items || []).some((it) => (it.name || it.id) === value || it.id === value);
    }
    if (type === 'weekday') {
      const d = parseItemDate(o);
      if (!d) return false;
      const wd = d.getDay();
      const labels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
      return labels[wd] === value;
    }
    if (type === 'staff') {
      return (o.staffName || o.cashierName || 'Chủ cửa hàng') === value;
    }
    return true;
  };

  const filteredOrders = (orders || []).filter(
    (o) =>
      o &&
      !isSoftDeletedRecord(o) &&
      matchBranch(o) &&
      matchChannel(o) &&
      orderHasCategory(o, category) &&
      matchCrossFilterOrder(o)
  );

  const filteredCashbook = (cashbook || []).filter((c) => {
    if (!c || isSoftDeletedRecord(c) || !matchBranch(c)) return false;
    if (crossFilter?.type === 'month' && crossFilter?.value) {
      const d = parseItemDate(c);
      if (!d) return false;
      const mKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const mLabel = `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(-2)}`;
      return mKey === crossFilter.value || mLabel === crossFilter.value || `T${d.getMonth() + 1}` === crossFilter.value;
    }
    return true;
  });

  const filteredShifts = (shifts || []).filter((s) => s && !isSoftDeletedRecord(s) && matchBranch(s));
  const filteredStockIns = (stockIns || []).filter((s) => s && !isSoftDeletedRecord(s) && matchBranch(s));
  const activeProducts = (products || []).filter((p) => {
    if (!p || isSoftDeletedRecord(p)) return false;
    if (category && category !== 'all' && (p.category || 'Chưa phân nhóm') !== category) return false;
    if (crossFilter?.type === 'category' && (p.category || 'Chưa phân nhóm') !== crossFilter.value) return false;
    return true;
  });

  return {
    lookups,
    orders: filteredOrders,
    cashbook: filteredCashbook,
    shifts: filteredShifts,
    stockIns: filteredStockIns,
    products: activeProducts,
  };
}

export function computeOrderCost(order, costMap = {}) {
  return (order?.items || []).reduce((acc, it) => {
    const unitCost =
      costMap[it.id] ??
      costMap[it.name] ??
      Math.round((Number(it.price) || 0) * 0.45);
    return acc + unitCost * (Number(it.qty) || 0);
  }, 0);
}

export function computePeriodCoreMetrics({
  orders = [],
  cashbook = [],
  shifts = [],
  products = [],
  costMap = {},
  periodKey = 'all',
  anchorDate = new Date(),
  daysInPeriod = 30,
}) {
  const periodOrders = filterByPeriod(orders, periodKey, anchorDate);
  const periodCashbook = filterByPeriod(cashbook, periodKey, anchorDate);
  const periodShifts = filterByPeriod(shifts, periodKey, anchorDate);

  let grossOrderAmount = 0;
  let cancelAmount = 0;
  let discountAmount = 0;
  let netRevenue = 0;
  let cogs = 0;
  let paidAmount = 0;
  let debtAmount = 0;
  let totalItemQty = 0;
  let validOrderCount = 0;
  let totalOrderCount = periodOrders.length;

  periodOrders.forEach((o) => {
    const subtotal = Math.max(0, Number(o.subtotal) || Number(o.total) || 0);
    const total = Math.max(0, Number(o.total) || 0);
    const disc = Math.max(0, Number(o.discount) || 0);
    const fee = Math.max(0, Number(o.platformFee) || 0);
    grossOrderAmount += subtotal + (Number(o.surcharge) || 0) + (Number(o.shippingFee) || 0);

    if (o.status === 'refunded' || o.status === 'cancelled' || o.shippingStatus === 'returned' || o.shippingStatus === 'cancelled') {
      cancelAmount += total;
      return;
    }

    validOrderCount += 1;
    discountAmount += disc;
    const netOrd = Math.max(0, total - fee);
    netRevenue += netOrd;
    cogs += computeOrderCost(o, costMap);
    totalItemQty += (o.items || []).reduce((s, it) => s + Math.max(0, Number(it.qty) || 0), 0);

    const ordDebt =
      o.paymentMethod === 'debt'
        ? Math.max(0, Number(o.debtAmount) || total)
        : Math.max(0, Number(o.debtAmount) || 0);
    const ordPaid =
      o.paidAmount !== undefined
        ? Math.max(0, Number(o.paidAmount) || 0)
        : Math.max(0, total - ordDebt - (o.paymentMethod === 'cod' && o.codStatus !== 'received' ? Number(o.codAmount || total) : 0));
    paidAmount += ordPaid;
    debtAmount += ordDebt;
  });

  let fixedCosts = 0;
  let payrollCosts = 0;
  let otherOperatingCosts = 0;
  let otherIncome = 0;

  periodCashbook.forEach((c) => {
    if (!c || c.includeInPnl === false || c.source === 'pos_order') return;
    const amt = Math.max(0, Number(c.amount) || 0);
    if (!amt) return;
    const raw = `${c.expenseGroup || ''} ${c.category || ''} ${c.title || ''} ${c.categoryId || ''}`.toLowerCase();
    if (c.type === 'out') {
      if (raw.includes('lương') || raw.includes('hoa hồng') || raw.includes('nhân viên') || c.categoryId === 'CBC-200002') {
        payrollCosts += amt;
      } else if (raw.includes('mặt bằng') || raw.includes('điện') || raw.includes('internet') || raw.includes('thuê') || raw.includes('cố định') || c.isRecurring) {
        fixedCosts += amt;
      } else if (!raw.includes('nhập hàng') && c.categoryId !== 'CBC-200003') {
        otherOperatingCosts += amt;
      }
    } else if (c.type === 'in') {
      otherIncome += amt;
    }
  });

  const operatingCosts = fixedCosts + payrollCosts + otherOperatingCosts;
  const grossProfit = netRevenue - cogs;
  const netProfit = grossProfit - operatingCosts + otherIncome;
  const grossMarginPct = netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0;
  const netMarginPct = netRevenue > 0 ? (netProfit / netRevenue) * 100 : 0;
  const aov = validOrderCount > 0 ? netRevenue / validOrderCount : 0;
  const upt = validOrderCount > 0 ? totalItemQty / validOrderCount : 0;
  const cancelDiscountRatePct = grossOrderAmount > 0 ? ((cancelAmount + discountAmount) / grossOrderAmount) * 100 : 0;

  const avgInventoryValue = (products || []).reduce((sum, p) => {
    if (!p || p.isMaterial) return sum;
    return sum + Math.max(0, Number(p.stock) || 0) * Math.max(0, Number(p.cost) || 0);
  }, 0);

  const gmroi = avgInventoryValue > 0 ? grossProfit / avgInventoryValue : 0;
  const annualizedFactor = Math.max(1, 365 / Math.max(1, daysInPeriod));
  const inventoryTurnover = avgInventoryValue > 0 ? (cogs * annualizedFactor) / avgInventoryValue : 0;
  const dio = inventoryTurnover > 0 ? Math.min(365, Math.round(365 / inventoryTurnover)) : 0;
  const breakEvenRevenue =
    grossMarginPct > 1 ? (fixedCosts + payrollCosts) / (grossMarginPct / 100) : fixedCosts + payrollCosts;

  let expectedCash = 0;
  let negDiff = 0;
  let netShiftDiff = 0;
  periodShifts.forEach((sh) => {
    const exp = (Number(sh.openingCash) || 0) + (Number(sh.cashSales) || 0);
    expectedCash += Math.max(0, exp);
    const diff = Number(sh.diff) || 0;
    netShiftDiff += diff;
    if (diff < 0) negDiff += Math.abs(diff);
  });
  const shrinkagePct = expectedCash > 0 ? (negDiff / expectedCash) * 100 : 0;

  return {
    totalOrderCount,
    validOrderCount,
    grossOrderAmount,
    cancelAmount,
    discountAmount,
    netRevenue,
    cogs,
    grossProfit,
    fixedCosts,
    payrollCosts,
    otherOperatingCosts,
    operatingCosts,
    otherIncome,
    netProfit,
    paidAmount,
    debtAmount,
    totalItemQty,
    grossMarginPct,
    netMarginPct,
    aov,
    upt,
    cancelDiscountRatePct,
    avgInventoryValue,
    gmroi,
    inventoryTurnover,
    dio,
    breakEvenRevenue,
    shrinkagePct,
    netShiftDiff,
  };
}

export function formatDeltaBadge(current, prev, { suffix = '', isInverse = false } = {}) {
  const c = Number(current) || 0;
  const p = Number(prev) || 0;
  if (p === 0) {
    if (c === 0) return { text: 'Không đổi', tone: 'neutral', pct: 0 };
    return { text: `+100%${suffix}`, tone: isInverse ? 'negative' : 'positive', pct: 100 };
  }
  const pct = ((c - p) / Math.abs(p)) * 100;
  const absStr = `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%${suffix}`;
  const positive = pct >= 0;
  const tone = isInverse ? (positive ? 'negative' : 'positive') : positive ? 'positive' : 'negative';
  return { text: absStr, tone, pct };
}

export function computeCohortAndRetention(orders = [], anchorDate = new Date()) {
  const validOrders = (orders || []).filter((o) => !isOrderCancelledOrReturned(o));
  const custOrders = new Map();
  validOrders.forEach((o) => {
    const dt = parseItemDate(o);
    if (!dt) return;
    const key = String(o.customerId || o.customerPhone || o.customerName || '').trim();
    if (!key || key.toLowerCase() === 'khách lẻ') return;
    if (!custOrders.has(key)) custOrders.set(key, []);
    custOrders.get(key).push({ dt, total: Math.max(0, Number(o.total) || 0), channel: normalizeChannelLabel(o) });
  });

  const cohortMap = new Map();
  let newCustomers = 0;
  let returningCustomers = 0;
  let newRevenue = 0;
  let returningRevenue = 0;

  custOrders.forEach((list) => {
    list.sort((a, b) => a.dt - b.dt);
    const first = list[0];
    const mKey = `${first.dt.getFullYear()}-${String(first.dt.getMonth() + 1).padStart(2, '0')}`;
    const mLabel = `T${first.dt.getMonth() + 1}/${String(first.dt.getFullYear()).slice(-2)}`;
    const row = cohortMap.get(mKey) || { key: mKey, label: mLabel, size: 0, d30: 0, d60: 0, d90: 0 };
    row.size += 1;

    let hit30 = false;
    let hit60 = false;
    let hit90 = false;
    list.slice(1).forEach((ord) => {
      const diffDays = Math.round((ord.dt - first.dt) / 86400000);
      if (diffDays >= 1 && diffDays <= 30) hit30 = true;
      if (diffDays > 30 && diffDays <= 60) hit60 = true;
      if (diffDays > 60 && diffDays <= 90) hit90 = true;
    });
    if (hit30) row.d30 += 1;
    if (hit60) row.d60 += 1;
    if (hit90) row.d90 += 1;
    cohortMap.set(mKey, row);

    if (list.length > 1) {
      returningCustomers += 1;
      returningRevenue += list.reduce((s, x) => s + x.total, 0);
    } else {
      newCustomers += 1;
      newRevenue += first.total;
    }
  });

  const cohorts = Array.from(cohortMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-6)
    .map((c) => ({
      ...c,
      r30: c.size > 0 ? Math.round((c.d30 / c.size) * 100) : 0,
      r60: c.size > 0 ? Math.round((c.d60 / c.size) * 100) : 0,
      r90: c.size > 0 ? Math.round((c.d90 / c.size) * 100) : 0,
    }));

  const totalCohortSize = cohorts.reduce((s, c) => s + c.size, 0);
  const retention30Avg =
    totalCohortSize > 0
      ? Math.round((cohorts.reduce((s, c) => s + c.d30, 0) / totalCohortSize) * 100)
      : 0;

  // RFM simplified segments
  const segCounts = {
    vip: { label: 'Khách thân thiết nhất', count: 0, revenue: 0 },
    loyal: { label: 'Khách quen ổn định', count: 0, revenue: 0 },
    newCust: { label: 'Khách mới', count: 0, revenue: 0 },
    atRisk: { label: 'Nguy cơ ngừng mua', count: 0, revenue: 0 },
  };
  const revPerCust = Array.from(custOrders.values()).map((l) => l.reduce((s, x) => s + x.total, 0));
  const avgCustRev = revPerCust.length > 0 ? revPerCust.reduce((s, x) => s + x, 0) / revPerCust.length : 0;

  custOrders.forEach((list) => {
    list.sort((a, b) => a.dt - b.dt);
    const lastDt = list[list.length - 1].dt;
    const recencyDays = Math.max(0, Math.round((anchorDate - lastDt) / 86400000));
    const freq = list.length;
    const totalSpend = list.reduce((s, x) => s + x.total, 0);

    if (freq >= 3 && totalSpend >= avgCustRev && recencyDays <= 45) {
      segCounts.vip.count += 1;
      segCounts.vip.revenue += totalSpend;
    } else if (freq >= 2 && recencyDays <= 60) {
      segCounts.loyal.count += 1;
      segCounts.loyal.revenue += totalSpend;
    } else if (recencyDays > 60) {
      segCounts.atRisk.count += 1;
      segCounts.atRisk.revenue += totalSpend;
    } else {
      segCounts.newCust.count += 1;
      segCounts.newCust.revenue += totalSpend;
    }
  });

  const totalCustomers = newCustomers + returningCustomers;
  const returningSharePct = totalCustomers > 0 ? (returningCustomers / totalCustomers) * 100 : 0;

  return {
    cohorts,
    retention30Avg,
    newCustomers,
    returningCustomers,
    newRevenue,
    returningRevenue,
    returningSharePct,
    segments: Object.values(segCounts),
    totalCustomers,
  };
}

export function build12MonthSeries(orders = [], cashbook = [], costMap = {}, anchorDate = new Date()) {
  const months = [];
  for (let i = 11; i >= 0; i -= 1) {
    const d = new Date(anchorDate.getFullYear(), anchorDate.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(-2)}`;
    const mOrders = filterByPeriod(orders, key, anchorDate);
    const mCash = filterByPeriod(cashbook, key, anchorDate);
    const valid = mOrders.filter((o) => !isOrderCancelledOrReturned(o));
    const revenue = valid.reduce((s, o) => s + Math.max(0, (Number(o.total) || 0) - (Number(o.platformFee) || 0)), 0);
    const cogs = valid.reduce((s, o) => s + computeOrderCost(o, costMap), 0);
    const opCost = mCash
      .filter((c) => c && c.type === 'out' && c.includeInPnl !== false && c.source !== 'pos_order')
      .reduce((s, c) => s + Math.max(0, Number(c.amount) || 0), 0);
    const netProfit = revenue - cogs - opCost;
    months.push({
      key,
      label,
      monthIndex: d.getMonth(),
      year: d.getFullYear(),
      ordersCount: valid.length,
      revenue,
      cogs,
      opCost,
      netProfit,
      aov: valid.length > 0 ? Math.round(revenue / valid.length) : 0,
    });
  }

  const nonZeroRevs = months.filter((m) => m.revenue > 0).map((m) => m.revenue);
  const avgRev = nonZeroRevs.length > 0 ? nonZeroRevs.reduce((s, x) => s + x, 0) / nonZeroRevs.length : 1000000;
  return months.map((m, idx) => {
    const prevBase = idx > 0 && months[idx - 1].revenue > 0 ? months[idx - 1].revenue : avgRev;
    const target = Math.round(prevBase * 1.08);
    return { ...m, target };
  });
}

export function computeForecastAndRisk({
  monthlySeries = [],
  currentMetrics = {},
  goalNetProfit = 30000000,
  orders = [],
}) {
  const actuals = monthlySeries.map((m) => m.revenue);
  const nonZero = actuals.filter((v) => v > 0);
  const lastActual = nonZero.length ? nonZero[nonZero.length - 1] : 0;

  // Weighted moving average + gentle linear slope
  const recent = actuals.slice(-6);
  const activePts = recent.map((v, i) => ({ x: i, y: v })).filter((pt) => pt.y > 0);
  let slope = 0;
  if (activePts.length >= 2) {
    const n = activePts.length;
    const sumX = activePts.reduce((s, p) => s + p.x, 0);
    const sumY = activePts.reduce((s, p) => s + p.y, 0);
    const sumXY = activePts.reduce((s, p) => s + p.x * p.y, 0);
    const sumXX = activePts.reduce((s, p) => s + p.x * p.x, 0);
    const denom = n * sumXX - sumX * sumX;
    slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  }
  const baseLevel =
    activePts.length > 0
      ? activePts.reduce((s, p) => s + p.y, 0) / activePts.length
      : lastActual;
  const mean = nonZero.length > 0 ? nonZero.reduce((s, v) => s + v, 0) / nonZero.length : 0;
  const stdDev =
    nonZero.length > 1
      ? Math.sqrt(nonZero.reduce((s, v) => s + (v - mean) ** 2, 0) / (nonZero.length - 1))
      : baseLevel * 0.15;

  // Backtest error on last 6 months (1-step moving average forecast)
  const backtestErrors = [];
  for (let i = Math.max(3, monthlySeries.length - 6); i < monthlySeries.length; i += 1) {
    const prev3 = actuals.slice(Math.max(0, i - 3), i);
    const pred = prev3.length > 0 ? prev3.reduce((s, x) => s + x, 0) / prev3.length : 0;
    const act = actuals[i] || 0;
    const errPct = act > 0 ? (Math.abs(act - pred) / act) * 100 : 0;
    backtestErrors.push({
      label: monthlySeries[i]?.label || '',
      actual: Math.round(act),
      predicted: Math.round(pred),
      errorPct: Math.round(errPct * 10) / 10,
    });
  }
  const validErrs = backtestErrors.filter((b) => b.actual > 0);
  const avgErrorPct =
    validErrs.length > 0
      ? Math.round((validErrs.reduce((s, b) => s + b.errorPct, 0) / validErrs.length) * 10) / 10
      : 0;

  // 3 months forecast
  const forecastNext3 = [1, 2, 3].map((step) => {
    const predicted = Math.max(0, Math.round((lastActual || baseLevel) + slope * step * 0.6));
    const band = Math.round(Math.max(predicted * 0.1, 1.28 * stdDev * Math.sqrt(step * 0.5)));
    return {
      label: `Dự báo +${step}T`,
      predicted,
      low80: Math.max(0, predicted - band),
      high80: predicted + band,
    };
  });

  const nextMonthBase = forecastNext3[0]?.predicted || 0;
  const scenarios = [
    { name: 'Kịch bản Thấp', revenue: Math.round(nextMonthBase * 0.85), profit: Math.round((currentMetrics.netProfit || 0) * 0.72) },
    { name: 'Kịch bản Cơ sở', revenue: nextMonthBase, profit: Math.round(currentMetrics.netProfit || 0) },
    { name: 'Kịch bản Cao', revenue: Math.round(nextMonthBase * 1.18), profit: Math.round((currentMetrics.netProfit || 0) * 1.32) },
  ];

  // Sensitivity ±10% on Profit
  const rev = currentMetrics.netRevenue || 0;
  const cogs = currentMetrics.cogs || 0;
  const op = currentMetrics.operatingCosts || 0;
  const baseProfit = currentMetrics.netProfit || 0;
  const sensitivity = [
    {
      factor: 'Giá bán (±10%)',
      down10: Math.round(rev * -0.1),
      up10: Math.round(rev * 0.1),
    },
    {
      factor: 'Số lượng đơn (±10%)',
      down10: Math.round((rev - cogs) * -0.1),
      up10: Math.round((rev - cogs) * 0.1),
    },
    {
      factor: 'Giá vốn (±10%)',
      down10: Math.round(cogs * -0.1),
      up10: Math.round(cogs * 0.1),
    },
    {
      factor: 'Chi phí vận hành (±10%)',
      down10: Math.round(op * -0.1),
      up10: Math.round(op * 0.1),
    },
  ];

  // Goal Seek: target monthly net profit
  const targetProfit = Math.max(0, Number(goalNetProfit) || 0);
  const gmRatio = Math.max(0.1, (currentMetrics.grossMarginPct || 35) / 100);
  const fixedMonthly = Math.max(0, (currentMetrics.fixedCosts || 0) + (currentMetrics.payrollCosts || 0) + (currentMetrics.otherOperatingCosts || 0));
  const requiredMonthlyRevenue = Math.round((targetProfit + fixedMonthly) / gmRatio);
  const safeAov = Math.max(20000, currentMetrics.aov || 100000);
  const requiredDailyRevenue = Math.round(requiredMonthlyRevenue / 30);
  const requiredDailyOrders = Math.max(1, Math.ceil(requiredDailyRevenue / safeAov));

  // Anomaly Detection (daily orders series)
  const dayRevMap = new Map();
  (orders || [])
    .filter((o) => !isOrderCancelledOrReturned(o))
    .forEach((o) => {
      const dt = parseItemDate(o);
      if (!dt) return;
      const iso = toIsoDate(dt);
      dayRevMap.set(iso, (dayRevMap.get(iso) || 0) + Math.max(0, Number(o.total) || 0));
    });
  const dailySeries = Array.from(dayRevMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-30)
    .map(([iso, val]) => ({
      label: `${iso.slice(8, 10)}/${iso.slice(5, 7)}`,
      value: val,
    }));
  const dVals = dailySeries.map((d) => d.value);
  const dMean = dVals.length > 0 ? dVals.reduce((s, v) => s + v, 0) / dVals.length : 0;
  const dStd =
    dVals.length > 1
      ? Math.sqrt(dVals.reduce((s, v) => s + (v - dMean) ** 2, 0) / (dVals.length - 1))
      : 0;
  const lower95 = Math.max(0, Math.round(dMean - 1.96 * dStd));
  const upper95 = Math.round(dMean + 1.96 * dStd);
  const anomalies = dailySeries.map((pt) => ({
    ...pt,
    isAnomaly: dVals.length >= 4 && (pt.value < lower95 || pt.value > upper95),
    isDrop: dVals.length >= 4 && pt.value < lower95,
  }));

  return {
    forecastNext3,
    backtestErrors,
    avgErrorPct,
    scenarios,
    sensitivity,
    baseProfit,
    goalSeek: {
      targetProfit,
      requiredMonthlyRevenue,
      requiredDailyRevenue,
      requiredDailyOrders,
      currentAov: safeAov,
      grossMarginPct: Math.round(gmRatio * 1000) / 10,
    },
    anomalies,
    lower95,
    upper95,
    dMean: Math.round(dMean),
  };
}

export function buildAllBiData({
  orders = [],
  cashbook = [],
  shifts = [],
  stockIns = [],
  products = [],
  partners = [],
  staffList = [],
  attendance = [],
  promotions = [],
  bookings = [],
  auditLogs = [],
  preset = null,
  periodSelection = 'month',
  customStart = '',
  customEnd = '',
  branchId = 'all',
  channel = 'all',
  category = 'all',
  crossFilter = null,
  goalNetProfit = 30000000,
}) {
  const anchorDate = resolveBiAnchorDate(orders, cashbook);
  const activePeriodKey = resolveBiPeriodKey(periodSelection, customStart, customEnd, anchorDate);
  const { prevKey, yoyKey } = resolveBiComparisonKeys(periodSelection, customStart, customEnd, anchorDate);

  const scoped = filterBiRecords({
    orders,
    cashbook,
    shifts,
    stockIns,
    products,
    branchId,
    channel,
    category,
    crossFilter,
    preset,
  });

  const daysMap = { today: 1, yesterday: 1, '7d': 7, month: 30, last_month: 30, quarter: 90, year: 365, all: 90 };
  const daysInPeriod = daysMap[periodSelection] || 30;

  const current = computePeriodCoreMetrics({
    ...scoped,
    costMap: scoped.lookups.costMap,
    periodKey: activePeriodKey,
    anchorDate,
    daysInPeriod,
  });
  const prev = prevKey
    ? computePeriodCoreMetrics({
        ...scoped,
        costMap: scoped.lookups.costMap,
        periodKey: prevKey,
        anchorDate,
        daysInPeriod,
      })
    : current;
  const yoy = yoyKey
    ? computePeriodCoreMetrics({
        ...scoped,
        costMap: scoped.lookups.costMap,
        periodKey: yoyKey,
        anchorDate,
        daysInPeriod,
      })
    : current;

  const periodOrders = filterByPeriod(scoped.orders, activePeriodKey, anchorDate);
  const validOrders = periodOrders.filter((o) => !isOrderCancelledOrReturned(o));
  const periodCashbook = filterByPeriod(scoped.cashbook, activePeriodKey, anchorDate);
  const periodShifts = filterByPeriod(scoped.shifts, activePeriodKey, anchorDate);
  const periodStockIns = filterByPeriod(scoped.stockIns, activePeriodKey, anchorDate);

  const monthlySeries = build12MonthSeries(scoped.orders, scoped.cashbook, scoped.lookups.costMap, anchorDate);
  const cohortData = computeCohortAndRetention(scoped.orders, anchorDate);
  const forecastData = computeForecastAndRisk({
    monthlySeries,
    currentMetrics: current,
    goalNetProfit,
    orders: scoped.orders,
  });

  // Channel breakdown
  const channelMap = new Map();
  validOrders.forEach((o) => {
    const ch = normalizeChannelLabel(o);
    const cur = channelMap.get(ch) || { channel: ch, ordersCount: 0, revenue: 0, paid: 0, debt: 0, values: [] };
    const rev = Math.max(0, (Number(o.total) || 0) - (Number(o.platformFee) || 0));
    cur.ordersCount += 1;
    cur.revenue += rev;
    cur.values.push(rev);
    const d = o.paymentMethod === 'debt' ? Math.max(0, Number(o.debtAmount) || rev) : Math.max(0, Number(o.debtAmount) || 0);
    cur.debt += d;
    cur.paid += Math.max(0, rev - d);
    channelMap.set(ch, cur);
  });
  const channelsBreakdown = Array.from(channelMap.values()).sort((a, b) => b.revenue - a.revenue);

  // Category breakdown
  const catMap = new Map();
  validOrders.forEach((o) => {
    (o.items || []).forEach((it) => {
      const cat = scoped.lookups.catMap[it.id] || scoped.lookups.catMap[it.name] || it.category || 'Chưa phân nhóm';
      const qty = Math.max(0, Number(it.qty) || 0);
      const rev = (Number(it.price) || 0) * qty;
      const cost = (scoped.lookups.costMap[it.id] ?? scoped.lookups.costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45)) * qty;
      const cur = catMap.get(cat) || { category: cat, qty: 0, revenue: 0, cogs: 0, grossProfit: 0, invValue: 0 };
      cur.qty += qty;
      cur.revenue += rev;
      cur.cogs += cost;
      cur.grossProfit = cur.revenue - cur.cogs;
      catMap.set(cat, cur);
    });
  });
  scoped.products.forEach((p) => {
    if (p.isMaterial) return;
    const cat = p.category || 'Chưa phân nhóm';
    const cur = catMap.get(cat) || { category: cat, qty: 0, revenue: 0, cogs: 0, grossProfit: 0, invValue: 0 };
    cur.invValue += Math.max(0, Number(p.stock) || 0) * Math.max(0, Number(p.cost) || 0);
    catMap.set(cat, cur);
  });
  const categoriesBreakdown = Array.from(catMap.values()).sort((a, b) => b.revenue - a.revenue);

  // Product breakdown + Pareto + 4-quadrant + DIO buckets + alerts
  const prodStatsMap = new Map();
  scoped.products.forEach((p) => {
    if (p.isMaterial) return;
    const stock = Math.max(0, Number(p.stock) || 0);
    const cost = Math.max(0, Number(p.cost) || 0);
    const minStock = Math.max(0, Number(p.minStock) || 0);
    const expDate = p.expiryDate ? new Date(p.expiryDate) : null;
    const daysToExp = expDate && !Number.isNaN(expDate.getTime()) ? Math.round((expDate - anchorDate) / 86400000) : null;
    prodStatsMap.set(p.id || p.name, {
      id: p.id || p.name,
      name: p.displayName || p.name,
      category: p.category || 'Chưa phân nhóm',
      qty: 0,
      revenue: 0,
      cogs: 0,
      grossProfit: 0,
      stock,
      minStock,
      invValue: stock * cost,
      daysToExp,
    });
  });
  validOrders.forEach((o) => {
    (o.items || []).forEach((it) => {
      const key = it.id || it.name;
      const qty = Math.max(0, Number(it.qty) || 0);
      const rev = (Number(it.price) || 0) * qty;
      const cost = (scoped.lookups.costMap[it.id] ?? scoped.lookups.costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45)) * qty;
      const cur = prodStatsMap.get(key) || {
        id: key,
        name: it.name || key,
        category: scoped.lookups.catMap[key] || 'Chưa phân nhóm',
        qty: 0,
        revenue: 0,
        cogs: 0,
        grossProfit: 0,
        stock: 0,
        minStock: 0,
        invValue: 0,
        daysToExp: null,
      };
      cur.qty += qty;
      cur.revenue += rev;
      cur.cogs += cost;
      cur.grossProfit = cur.revenue - cur.cogs;
      prodStatsMap.set(key, cur);
    });
  });

  const productMetrics = Array.from(prodStatsMap.values()).map((p) => {
    const marginPct = p.revenue > 0 ? (p.grossProfit / p.revenue) * 100 : 0;
    const gmroi = p.invValue > 0 ? p.grossProfit / p.invValue : 0;
    const dailySold = p.qty / Math.max(1, daysInPeriod);
    const dio = p.stock > 0 ? (dailySold > 0 ? Math.min(180, Math.round(p.stock / dailySold)) : 90) : 0;
    return {
      ...p,
      marginPct: Math.round(marginPct * 10) / 10,
      gmroi: Math.round(gmroi * 100) / 100,
      dio,
    };
  });

  const productPareto = [...productMetrics]
    .filter((p) => p.revenue > 0)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 12);
  const totalProdRev = productPareto.reduce((s, p) => s + p.revenue, 0);
  let cumRev = 0;
  productPareto.forEach((p) => {
    cumRev += p.revenue;
    p.cumPct = totalProdRev > 0 ? Math.round((cumRev / totalProdRev) * 100) : 0;
  });

  const dioBuckets = [
    { label: '0–15 ngày', count: 0, value: 0 },
    { label: '15–30 ngày', count: 0, value: 0 },
    { label: '30–60 ngày', count: 0, value: 0 },
    { label: 'Trên 60 ngày', count: 0, value: 0 },
  ];
  productMetrics.forEach((p) => {
    if (p.stock <= 0) return;
    if (p.dio <= 15) {
      dioBuckets[0].count += 1;
      dioBuckets[0].value += p.invValue;
    } else if (p.dio <= 30) {
      dioBuckets[1].count += 1;
      dioBuckets[1].value += p.invValue;
    } else if (p.dio <= 60) {
      dioBuckets[2].count += 1;
      dioBuckets[2].value += p.invValue;
    } else {
      dioBuckets[3].count += 1;
      dioBuckets[3].value += p.invValue;
    }
  });

  const stockAlerts = {
    outOfStock: productMetrics.filter((p) => p.stock <= 0).length,
    lowStock: productMetrics.filter((p) => p.stock > 0 && p.stock <= Math.max(1, p.minStock || 5)).length,
    nearExpiry: productMetrics.filter((p) => p.daysToExp !== null && p.daysToExp <= 30).length,
  };

  // Weekday x Time slot Heatmap
  const weekdayLabels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const slotLabels = ['Sáng (6–11h)', 'Trưa (11–14h)', 'Chiều (14–18h)', 'Tối (18–23h)'];
  const heatGrid = new Map();
  validOrders.forEach((o) => {
    const dt = parseItemDate(o);
    if (!dt) return;
    const jsDay = dt.getDay();
    const wdIdx = jsDay === 0 ? 6 : jsDay - 1;
    const rawTime = String(o.timeStr || o.time || '').match(/(\d{1,2}):(\d{2})/);
    const hr = rawTime ? Number(rawTime[1]) : dt.getHours();
    const sIdx = hr < 11 ? 0 : hr < 14 ? 1 : hr < 18 ? 2 : 3;
    const key = `${wdIdx}_${sIdx}`;
    heatGrid.set(key, (heatGrid.get(key) || 0) + Math.max(0, Number(o.total) || 0));
  });
  const weekdaySlotHeatmap = [];
  for (let s = 0; s < slotLabels.length; s += 1) {
    for (let w = 0; w < weekdayLabels.length; w += 1) {
      weekdaySlotHeatmap.push([w, s, Math.round(heatGrid.get(`${w}_${s}`) || 0)]);
    }
  }

  // Debt aging buckets (partners + debt cashbook + debt orders)
  const debtAging = [
    { label: 'Trong hạn', receivable: 0, payable: 0 },
    { label: 'Quá 1–15 ngày', receivable: 0, payable: 0 },
    { label: 'Quá 15–30 ngày', receivable: 0, payable: 0 },
    { label: 'Trên 30 ngày', receivable: 0, payable: 0 },
  ];
  (partners || []).forEach((pt) => {
    if (!pt || isSoftDeletedRecord(pt)) return;
    const bal = Math.max(0, Number(pt.debtBalance ?? pt.balance ?? pt.debt) || 0);
    if (!bal) return;
    const dt = parseItemDate(pt) || anchorDate;
    const age = Math.max(0, Math.round((anchorDate - dt) / 86400000));
    const idx = age <= 7 ? 0 : age <= 15 ? 1 : age <= 30 ? 2 : 3;
    if (pt.kind === 'supplier') debtAging[idx].payable += bal;
    else debtAging[idx].receivable += bal;
  });

  // Payment method cashflow mix
  const payMixMap = new Map();
  validOrders.forEach((o) => {
    const label = getPaymentMethodBucket(o);
    payMixMap.set(label, (payMixMap.get(label) || 0) + Math.max(0, Number(o.total) || 0));
  });
  const paymentMix = Array.from(payMixMap.entries())
    .map(([method, amount]) => ({ method, amount }))
    .sort((a, b) => b.amount - a.amount);

  // Staff / shift matrix for Page 7
  const staffMap = new Map();
  (staffList || []).forEach((e) => {
    if (!e || isSoftDeletedRecord(e)) return;
    staffMap.set(e.name, {
      name: e.name,
      role: e.role || 'Nhân viên',
      ordersCount: 0,
      revenue: 0,
      shiftsCount: 0,
      shiftDiff: 0,
    });
  });
  validOrders.forEach((o) => {
    const sName = o.staffName || o.cashierName || 'Chủ cửa hàng';
    const cur = staffMap.get(sName) || {
      name: sName,
      role: 'Thu ngân',
      ordersCount: 0,
      revenue: 0,
      shiftsCount: 0,
      shiftDiff: 0,
    };
    cur.ordersCount += 1;
    cur.revenue += Math.max(0, Number(o.total) || 0);
    staffMap.set(sName, cur);
  });
  periodShifts.forEach((sh) => {
    const sName = sh.staffName || 'Thu ngân';
    const cur = staffMap.get(sName) || {
      name: sName,
      role: 'Thu ngân',
      ordersCount: 0,
      revenue: 0,
      shiftsCount: 0,
      shiftDiff: 0,
    };
    cur.shiftsCount += 1;
    cur.shiftDiff += Number(sh.diff) || 0;
    staffMap.set(sName, cur);
  });
  const attendanceByStaff = new Map();
  (attendance || []).forEach((a) => {
    if (!a || isSoftDeletedRecord(a)) return;
    const sKey = a.staffName || a.staffId || '';
    if (!sKey) return;
    const cur = attendanceByStaff.get(sKey) || { shifts: 0, hours: 0, otHours: 0 };
    cur.shifts += 1;
    cur.hours += Number(a.hours) || 8;
    cur.otHours += Number(a.otHours) || 0;
    attendanceByStaff.set(sKey, cur);
  });

  const staffProfileMap = new Map();
  (staffList || []).forEach((e) => {
    if (!e || isSoftDeletedRecord(e)) return;
    staffProfileMap.set(e.name, e);
  });

  const staffMatrix = Array.from(staffMap.values()).sort((a, b) => b.revenue - a.revenue);
  const revTrendSpark6 = monthlySeries.slice(-6).map((m) => m.revenue);
  const staffLeaderboard = staffMatrix.map((st) => {
    const prof = staffProfileMap.get(st.name);
    const att = attendanceByStaff.get(st.name) || attendanceByStaff.get(prof?.id) || { shifts: 0, hours: 0, otHours: 0 };
    const commissionRate = Math.max(0, Number(prof?.commissionRate) || 0);
    const commission = Math.round(st.revenue * (commissionRate / 100));
    const aov = st.ordersCount > 0 ? Math.round(st.revenue / st.ordersCount) : 0;
    return {
      ...st,
      aov,
      hours: Math.round((att.hours || st.shiftsCount * 8) * 10) / 10,
      otHours: Math.round((att.otHours || 0) * 10) / 10,
      commissionRate,
      commission,
      spark: revTrendSpark6,
    };
  });

  // 6-month stock-in series
  const sixMonthSeries = monthlySeries.slice(-6);
  const stockInSeries6m = sixMonthSeries.map((m) => {
    const mStockIns = filterByPeriod(scoped.stockIns, m.key, anchorDate);
    const totalCost = mStockIns.reduce((s, si) => s + Math.max(0, Number(si.totalCost ?? si.netPayable ?? si.total) || 0), 0);
    return {
      key: m.key,
      label: m.label,
      count: mStockIns.length,
      totalCost,
    };
  });

  // Promotions ROI & Discount breakdown
  const promoMetaMap = new Map();
  (promotions || []).forEach((pr) => {
    if (!pr || isSoftDeletedRecord(pr)) return;
    if (pr.id) promoMetaMap.set(pr.id, pr);
    if (pr.code) promoMetaMap.set(String(pr.code).toUpperCase(), pr);
    if (pr.name) promoMetaMap.set(pr.name, pr);
  });
  const promoAggMap = new Map();
  let promoOrdersCount = 0;
  let promoRevenue = 0;
  let totalDiscountGiven = 0;
  validOrders.forEach((o) => {
    const disc = Math.max(0, Number(o.discount) || 0);
    const hasPromo = Boolean(o.promotionId || o.promoCode || o.promotionName) || disc > 0;
    if (!hasPromo) return;
    const rev = Math.max(0, Number(o.total) || 0);
    promoOrdersCount += 1;
    promoRevenue += rev;
    totalDiscountGiven += disc;
    const matched =
      promoMetaMap.get(o.promotionId) ||
      promoMetaMap.get(String(o.promoCode || '').toUpperCase()) ||
      promoMetaMap.get(o.promotionName);
    const label = matched?.name || o.promotionName || o.promoCode || 'Chiết khấu trực tiếp';
    const cur = promoAggMap.get(label) || { name: label, ordersCount: 0, discount: 0, revenue: 0 };
    cur.ordersCount += 1;
    cur.discount += disc;
    cur.revenue += rev;
    promoAggMap.set(label, cur);
  });
  const campaigns = Array.from(promoAggMap.values())
    .map((c) => ({
      ...c,
      roiRatio: c.discount > 0 ? Math.round((c.revenue / c.discount) * 10) / 10 : c.revenue > 0 ? 10 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);
  const monthlyPromoTrend = sixMonthSeries.map((m) => {
    const mOrds = filterByPeriod(scoped.orders, m.key, anchorDate).filter((o) => !isOrderCancelledOrReturned(o));
    let rev = 0;
    let disc = 0;
    mOrds.forEach((o) => {
      const d = Math.max(0, Number(o.discount) || 0);
      if (d > 0 || o.promotionId || o.promoCode || o.promotionName) {
        rev += Math.max(0, Number(o.total) || 0);
        disc += d;
      }
    });
    return { label: m.label, revenue: rev, discount: disc };
  });
  const promoStats = {
    promoOrdersCount,
    promoRevenue,
    totalDiscountGiven,
    roiRatio: totalDiscountGiven > 0 ? Math.round((promoRevenue / totalDiscountGiven) * 10) / 10 : 0,
    campaigns,
    monthlyPromoTrend,
  };

  // VIP / LTV customer ranking + partner debt lookup
  const partnerDebtByKey = new Map();
  (partners || []).forEach((pt) => {
    if (!pt || isSoftDeletedRecord(pt) || pt.kind === 'supplier') return;
    const bal = Math.max(0, Number(pt.debtBalance ?? pt.balance ?? pt.debt) || 0);
    if (pt.id) partnerDebtByKey.set(pt.id, bal);
    if (pt.phone) partnerDebtByKey.set(String(pt.phone).trim(), bal);
    if (pt.name) partnerDebtByKey.set(String(pt.name).trim(), bal);
  });
  const vipMap = new Map();
  validOrders.forEach((o) => {
    const rawName = String(o.customerName || '').trim();
    const rawPhone = String(o.customerPhone || '').trim();
    const key = o.customerId || rawPhone || rawName;
    if (!key || rawName.toLowerCase() === 'khách lẻ') return;
    const cur = vipMap.get(key) || {
      name: rawName || rawPhone,
      phone: rawPhone || '—',
      ordersCount: 0,
      totalSpend: 0,
      debt: partnerDebtByKey.get(o.customerId) ?? partnerDebtByKey.get(rawPhone) ?? partnerDebtByKey.get(rawName) ?? 0,
    };
    cur.ordersCount += 1;
    cur.totalSpend += Math.max(0, Number(o.total) || 0);
    if (!cur.debt && Number(o.debtAmount) > 0) cur.debt += Number(o.debtAmount) || 0;
    vipMap.set(key, cur);
  });
  const vipCustomers = Array.from(vipMap.values())
    .map((c) => ({
      ...c,
      avgOrder: c.ordersCount > 0 ? Math.round(c.totalSpend / c.ordersCount) : 0,
      segment: c.ordersCount >= 3 ? 'Thân thiết' : c.ordersCount >= 2 ? 'Khách quen' : 'Khách mới',
    }))
    .sort((a, b) => b.totalSpend - a.totalSpend)
    .slice(0, 15);

  // Inventory alerts & dead-stock list
  const inventoryAlertsList = productMetrics
    .map((p) => {
      const alertType =
        p.stock <= 0
          ? 'Hết hàng'
          : p.stock <= Math.max(1, p.minStock || 5)
          ? 'Sắp hết hàng'
          : p.daysToExp !== null && p.daysToExp <= 30
          ? `Cận hạn (${p.daysToExp} ngày)`
          : p.dio > 60 && p.stock > 0
          ? 'Tồn chậm (>60 ngày)'
          : '';
      return { ...p, alertType };
    })
    .filter((p) => Boolean(p.alertType))
    .sort((a, b) => {
      const rank = (x) => (x.alertType === 'Hết hàng' ? 0 : x.alertType === 'Sắp hết hàng' ? 1 : x.alertType.startsWith('Cận hạn') ? 2 : 3);
      return rank(a) - rank(b) || b.invValue - a.invValue;
    });

  const deadStockTop = [...productMetrics]
    .filter((p) => p.stock > 0 && (p.dio > 60 || p.qty === 0))
    .sort((a, b) => b.invValue - a.invValue)
    .slice(0, 10);

  // Audit alerts (LOG- + operational exceptions from shifts & cancelled orders)
  const auditAlertRows = [];
  const auditAlertCounts = {
    'Hủy / Hoàn đơn': 0,
    'Lệch két ca': 0,
    'Xuất / Sửa giá': 0,
    'Phiếu chi tiền': 0,
  };
  (auditLogs || []).slice(0, 40).forEach((lg) => {
    if (!lg) return;
    const txt = `${lg.module || ''} ${lg.action || ''} ${lg.summary || ''}`.toLowerCase();
    let cat = 'Xuất / Sửa giá';
    if (txt.includes('hủy') || txt.includes('hoàn')) {
      cat = 'Hủy / Hoàn đơn';
    } else if (txt.includes('két') || txt.includes('ca')) {
      cat = 'Lệch két ca';
    } else if (txt.includes('chi') || txt.includes('sổ quỹ')) {
      cat = 'Phiếu chi tiền';
    }
    auditAlertCounts[cat] += 1;
    auditAlertRows.push({
      id: lg.id || 'LOG-000001',
      time: lg.timeStr || '—',
      actor: lg.actorName || 'Nhân sự',
      eventType: cat,
      detail: lg.summary || lg.module || 'Thao tác hệ thống',
      amount: 0,
    });
  });
  periodOrders
    .filter((o) => isOrderCancelledOrReturned(o))
    .slice(0, 15)
    .forEach((o) => {
      auditAlertCounts['Hủy / Hoàn đơn'] += 1;
      auditAlertRows.push({
        id: o.id || 'POS-000000',
        time: `${o.dateStr || o.date || ''} ${o.timeStr || ''}`.trim() || '—',
        actor: o.staffName || o.cashierName || 'Thu ngân',
        eventType: 'Hủy / Hoàn đơn',
        detail: `Đơn ${o.id || ''} (${o.status === 'refunded' ? 'Hoàn tiền' : 'Đã hủy'})`,
        amount: -(Number(o.total) || 0),
      });
    });
  periodShifts
    .filter((sh) => Math.abs(Number(sh.diff) || 0) > 0)
    .slice(0, 15)
    .forEach((sh) => {
      auditAlertCounts['Lệch két ca'] += 1;
      auditAlertRows.push({
        id: sh.id || 'SHF-000000',
        time: sh.dateStr || sh.date || '—',
        actor: sh.staffName || 'Thu ngân',
        eventType: 'Lệch két ca',
        detail: `Chênh lệch kết ca ${sh.id || ''}`,
        amount: Number(sh.diff) || 0,
      });
    });

  const recentOrders = [...periodOrders]
    .sort((a, b) => {
      const da = parseItemDate(a)?.getTime() || 0;
      const db = parseItemDate(b)?.getTime() || 0;
      return db - da;
    })
    .slice(0, 50)
    .map((o) => ({
      id: o.id || '—',
      date: `${o.dateStr || o.date || ''} ${o.timeStr || ''}`.trim() || '—',
      customer: o.customerName || 'Khách lẻ',
      channel: normalizeChannelLabel(o),
      payment: getPaymentMethodBucket(o),
      total: Math.max(0, Number(o.total) || 0),
      status: isOrderCancelledOrReturned(o)
        ? 'Đã hủy / Hoàn'
        : Number(o.debtAmount) > 0 || o.paymentMethod === 'debt'
        ? 'Còn công nợ'
        : 'Hoàn tất',
    }));

  const recentStockIns = [...periodStockIns]
    .slice(0, 30)
    .map((si) => ({
      id: si.id || '—',
      date: si.dateStr || si.date || '—',
      supplier: si.supplierName || si.supplier || 'Nhà cung cấp',
      itemsCount: Array.isArray(si.items) ? si.items.length : Number(si.qty) || 1,
      totalCost: Math.max(0, Number(si.totalCost ?? si.netPayable ?? si.total) || 0),
      status: si.status === 'debt' || Number(si.debtAmount) > 0 ? 'Nợ NCC' : 'Đã thanh toán',
    }));

  const financeLedger = [...periodCashbook]
    .slice(0, 50)
    .map((c) => ({
      id: c.id || '—',
      date: c.dateStr || c.date || '—',
      kind: c.type === 'in' ? 'Phiếu thu' : 'Phiếu chi',
      category: c.category || c.expenseGroup || 'Khác',
      title: c.title || c.note || 'Giao dịch sổ quỹ',
      amount: c.type === 'in' ? Math.max(0, Number(c.amount) || 0) : -Math.max(0, Number(c.amount) || 0),
    }));

  // Descriptive stats for Page 7 Table 4
  const orderTotals = validOrders.map((o) => Math.max(0, Number(o.total) || 0)).sort((a, b) => a - b);
  const revVals = monthlySeries.map((m) => m.revenue);
  const calcDesc = (arr) => {
    if (!arr.length) return { avg: 0, median: 0, std: 0, min: 0, max: 0 };
    const s = [...arr].sort((a, b) => a - b);
    const avg = s.reduce((a, b) => a + b, 0) / s.length;
    const mid = Math.floor(s.length / 2);
    const median = s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
    const std = s.length > 1 ? Math.sqrt(s.reduce((a, b) => a + (b - avg) ** 2, 0) / (s.length - 1)) : 0;
    return {
      avg: Math.round(avg),
      median: Math.round(median),
      std: Math.round(std),
      min: Math.round(s[0]),
      max: Math.round(s[s.length - 1]),
    };
  };

  return {
    anchorDate,
    activePeriodKey,
    current,
    prev,
    yoy,
    periodOrders,
    validOrders,
    periodCashbook,
    periodShifts,
    periodStockIns,
    monthlySeries,
    sixMonthSeries,
    stockInSeries6m,
    channelsBreakdown,
    categoriesBreakdown,
    productMetrics,
    productPareto,
    dioBuckets,
    stockAlerts,
    inventoryAlertsList,
    deadStockTop,
    weekdayLabels,
    slotLabels,
    weekdaySlotHeatmap,
    debtAging,
    paymentMix,
    promoStats,
    vipCustomers,
    cohortData,
    forecastData,
    staffMatrix,
    staffLeaderboard,
    auditAlerts: {
      counts: auditAlertCounts,
      rows: auditAlertRows.slice(0, 30),
      total: Object.values(auditAlertCounts).reduce((s, n) => s + n, 0),
    },
    recentOrders,
    recentStockIns,
    financeLedger,
    bookingsCount: (bookings || []).length,
    descriptiveStats: [
      { metric: 'Giá trị đơn hàng', ...calcDesc(orderTotals), spark: orderTotals.slice(-12) },
      { metric: 'Doanh thu theo tháng', ...calcDesc(revVals), spark: revVals },
      { metric: 'Lãi ròng theo tháng', ...calcDesc(monthlySeries.map((m) => m.netProfit)), spark: monthlySeries.map((m) => m.netProfit) },
      { metric: 'Số đơn theo tháng', ...calcDesc(monthlySeries.map((m) => m.ordersCount)), isCount: true, spark: monthlySeries.map((m) => m.ordersCount) },
    ],
    attendanceCount: (attendance || []).length,
    stockDeductionsCount: Object.keys(computeStockDeductions(validOrders.flatMap((o) => o.items || []), Object.fromEntries(scoped.lookups.byId))).length,
  };
}
