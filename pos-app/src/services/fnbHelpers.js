export const DEFAULT_SIZE_BOM_MULTIPLIERS = {
  M: 1,
  L: 1.3,
  XL: 1.5,
};

export const DEFAULT_FNB_TOPPING_BOM = {
  top_boba: { id: 'top_boba', name: 'Trân châu đen', bomQty: 0.04, bomUnit: 'kg', conversionFactor: 1 },
  top_white_boba: { id: 'top_white_boba', name: 'Trân châu trắng', bomQty: 0.04, bomUnit: 'kg', conversionFactor: 1 },
  top_cheese: { id: 'top_cheese', name: 'Kem cheese', bomQty: 0.05, bomUnit: 'Hộp', conversionFactor: 1 },
  top_jelly: { id: 'top_jelly', name: 'Thạch dừa', bomQty: 0.04, bomUnit: 'kg', conversionFactor: 1 },
  top_pudding: { id: 'top_pudding', name: 'Pudding trứng', bomQty: 1, bomUnit: 'Cái', conversionFactor: 1 },
};

export const FNB_CHANNELS = [
  'Tại bàn',
  'Mang về',
  'QR Tự gọi',
  'GrabFood',
  'ShopeeFood',
  'Xanh SM',
];

export const FNB_DELIVERY_APP_COMMISSIONS = {
  GrabFood: 25,
  ShopeeFood: 25,
  'Xanh SM': 20,
  BeFood: 22,
};

export const FNB_AVAILABILITY_STATUSES = ['available', 'out_of_stock', 'off_online'];

function resolveLocalTodayIso(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput || Date.now());
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const y = safe.getFullYear();
  const m = String(safe.getMonth() + 1).padStart(2, '0');
  const day = String(safe.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function resolveSafeTodayIso(todayIso = '') {
  const clean = String(todayIso || '').trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  return resolveLocalTodayIso(new Date());
}

function isoToVnDateStr(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return '';
  return iso.split('-').reverse().join('/');
}

/**
 * Chuẩn hóa badge nguồn đơn 4 chiều trên màn hình Barista (KDS):
 * - qr_menu: QR Tự gọi
 * - delivery_app: GrabFood / ShopeeFood / Xanh SM / BeFood
 * - takeaway: Mang về (#XX)
 * - dine_in: Tại bàn (Tên bàn)
 */
export function resolveFnbServiceBadge(ticket = {}) {
  const channel = String(ticket?.channel || '').trim();
  const tableName = String(ticket?.tableName || '').trim();
  const items = Array.isArray(ticket?.items) ? ticket.items : [];
  const itemPager = items.find((it) => it && String(it.pagerNumber || '').trim())?.pagerNumber;
  const rawPager = String(ticket?.pagerNumber || itemPager || '').trim();
  const tablePagerMatch = /#(\d+)/.exec(tableName);
  const pager = rawPager.replace(/^#/, '') || (tablePagerMatch ? tablePagerMatch[1] : '');

  if (channel === 'QR Tự gọi' || ticket?.source === 'qr_menu' || /qr\s*tự\s*gọi/i.test(channel)) {
    return {
      type: 'qr_menu',
      label: tableName && !/qr/i.test(tableName) ? `QR Tự gọi (${tableName})` : 'QR Tự gọi',
      tone: 'indigo',
    };
  }

  if (/grabfood|shopeefood|xanh\s*sm|befood|baemin|app\s*giao/i.test(channel)) {
    return {
      type: 'delivery_app',
      label: channel || 'App Giao hàng',
      tone: 'amber',
    };
  }

  const isTakeaway =
    Boolean(pager) ||
    /mang\s*về|mang\s*đi|take\s*away|takeaway/i.test(tableName) ||
    /mang\s*về|mang\s*đi|take\s*away|takeaway/i.test(channel);

  if (isTakeaway) {
    const cleanPager = pager ? pager.padStart(2, '0') : '';
    return {
      type: 'takeaway',
      label: cleanPager ? `Mang về (#${cleanPager})` : 'Mang về',
      tone: 'sky',
    };
  }

  return {
    type: 'dine_in',
    label: `Tại bàn (${tableName || 'Tại quán'})`,
    tone: 'slate',
  };
}

function extractPagerNum(val) {
  if (val === null || val === undefined) return 0;
  const m = /(\d+)/.exec(String(val).trim());
  if (!m) return 0;
  const num = Number.parseInt(m[1], 10);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function recordMatchesToday(rec, safeTodayIso, todayVn) {
  if (!rec || typeof rec !== 'object') return false;
  const recDate = String(rec.date || '').trim().slice(0, 10);
  const recDateStr = String(rec.dateStr || '').trim().slice(0, 10);
  if (recDate) return recDate === safeTodayIso;
  if (recDateStr) return recDateStr === todayVn;
  const ms = Number(rec.createdAtMs || 0);
  if (Number.isFinite(ms) && ms > 0) {
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) {
      return resolveLocalTodayIso(d) === safeTodayIso || d.toISOString().slice(0, 10) === safeTodayIso;
    }
  }
  return true;
}

/**
 * Tìm số thẻ rung kế tiếp trong ngày ('01', '02', ...).
 */
export function getNextDailyPagerNumber(orders = [], tickets = [], todayIso = '') {
  const safeTodayIso = resolveSafeTodayIso(todayIso);
  const todayVn = isoToVnDateStr(safeTodayIso);
  let maxNum = 0;

  for (const ord of Array.isArray(orders) ? orders : []) {
    if (!ord || ord.active === false || ord.status === 'cancelled') continue;
    if (!recordMatchesToday(ord, safeTodayIso, todayVn)) continue;
    const direct = extractPagerNum(ord.pagerNumber);
    if (direct > maxNum) maxNum = direct;
    const tableMatch = /#(\d+)/.exec(String(ord.tableName || ''));
    if (tableMatch) {
      const n = Number.parseInt(tableMatch[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }

  for (const tkt of Array.isArray(tickets) ? tickets : []) {
    if (!tkt || tkt.active === false || tkt.status === 'cancelled') continue;
    if (!recordMatchesToday(tkt, safeTodayIso, todayVn)) continue;
    const direct = extractPagerNum(tkt.pagerNumber);
    if (direct > maxNum) maxNum = direct;
    const tableMatch = /#(\d+)/.exec(String(tkt.tableName || ''));
    if (tableMatch) {
      const n = Number.parseInt(tableMatch[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
    for (const it of Array.isArray(tkt.items) ? tkt.items : []) {
      const itemNum = extractPagerNum(it?.pagerNumber);
      if (itemNum > maxNum) maxNum = itemNum;
    }
  }

  return String(maxNum + 1).padStart(2, '0');
}

/**
 * Tính trạng thái bán hiệu lực của món (tự reset dailySoldCount khi qua ngày mới).
 */
export function computeEffectiveProductAvailability(product = {}, todayIso = '') {
  const safeTodayIso = resolveSafeTodayIso(todayIso);
  const dailyCap = Math.max(0, Math.floor(Number(product?.dailyCap) || 0));
  const soldDate = String(product?.dailySoldDate || '').trim().slice(0, 10);
  const rawSold = Math.max(0, Number(product?.dailySoldCount) || 0);
  const isNewDay = Boolean(soldDate) && soldDate !== safeTodayIso;
  const dailySoldCount = isNewDay ? 0 : rawSold;
  const isCapReached = dailyCap > 0 && dailySoldCount >= dailyCap;
  const remainingCap = dailyCap > 0 ? Math.max(0, dailyCap - dailySoldCount) : null;

  const rawStatus = String(product?.availabilityStatus || '').trim();
  const lockedDate = String(product?.dailyCapLockedDate || '').trim().slice(0, 10);
  const wasCapLockedYesterday =
    isNewDay &&
    (lockedDate ? lockedDate === soldDate : dailyCap > 0 && rawSold >= dailyCap);

  let availabilityStatus = 'available';
  if (isCapReached) {
    availabilityStatus = 'out_of_stock';
  } else if (rawStatus === 'off_online') {
    availabilityStatus = 'off_online';
  } else if (wasCapLockedYesterday) {
    availabilityStatus = 'available';
  } else if (rawStatus === 'out_of_stock' || product?.isOutOfStock === true) {
    availabilityStatus = 'out_of_stock';
  }

  return {
    availabilityStatus,
    isOutOfStock: availabilityStatus === 'out_of_stock',
    isOffOnline: availabilityStatus === 'off_online',
    dailyCap,
    dailySoldCount,
    remainingCap,
    isCapReached,
  };
}

/**
 * Tính giá bán theo Bảng giá kênh (GrabFood / ShopeeFood / Xanh SM / Giá sỉ).
 */
export function computeChannelAdjustedPrice(basePrice = 0, priceBook = null, productId = '') {
  const cleanBase = Math.max(0, Math.round(Number(basePrice) || 0));
  if (!priceBook || typeof priceBook !== 'object') return cleanBase;

  const pid = String(productId || '').trim();
  if (pid && priceBook.prices && typeof priceBook.prices === 'object') {
    const mapVal = priceBook.prices[pid];
    if (mapVal !== undefined && mapVal !== null && mapVal !== '' && Number.isFinite(Number(mapVal))) {
      return Math.max(0, Math.round(Number(mapVal)));
    }
  }

  if (pid && Array.isArray(priceBook.items)) {
    const matched = priceBook.items.find((it) => it && (it.productId === pid || it.id === pid));
    if (matched && matched.price !== undefined && matched.price !== null && matched.price !== '' && Number.isFinite(Number(matched.price))) {
      return Math.max(0, Math.round(Number(matched.price)));
    }
  }

  const rawAdjustPct =
    priceBook.adjustPercent !== undefined && priceBook.adjustPercent !== null && priceBook.adjustPercent !== ''
      ? Number(priceBook.adjustPercent)
      : priceBook.adjustmentType === 'percent' && priceBook.adjustmentVal !== undefined
      ? Number(priceBook.adjustmentVal)
      : priceBook.markupPercent !== undefined
      ? Number(priceBook.markupPercent)
      : NaN;

  if (Number.isFinite(rawAdjustPct) && rawAdjustPct !== 0) {
    return Math.max(0, Math.round(cleanBase * (1 + rawAdjustPct / 100)));
  }

  if (priceBook.adjustmentType === 'amount' && Number.isFinite(Number(priceBook.adjustmentVal))) {
    return Math.max(0, Math.round(cleanBase + Number(priceBook.adjustmentVal)));
  }

  return cleanBase;
}

/**
 * Tính hoa hồng sàn & tiền thực nhận từ App Giao đồ ăn.
 */
export function computeFoodAppCommission(total = 0, commissionPct = 0) {
  const gross = Math.max(0, Math.round(Number(total) || 0));
  const pct = Math.max(0, Math.min(100, Number(commissionPct) || 0));
  const platformFee = Math.round((gross * pct) / 100);
  const netRevenue = Math.max(0, gross - platformFee);
  return {
    gross,
    commissionPct: pct,
    platformFee,
    netRevenue,
  };
}

/**
 * Làm sạch cấu trúc fnbModifiers trước khi lưu vào order item hoặc ticket.
 */
export function sanitizeFnbModifiersForStorage(rawModifiers) {
  if (!rawModifiers || typeof rawModifiers !== 'object') return null;
  const size = String(rawModifiers.size || '').trim().toUpperCase().slice(0, 16);
  const sizeDelta = Math.max(0, Math.round(Number(rawModifiers.sizeDelta) || 0));
  const sugar = String(rawModifiers.sugar || '').trim().slice(0, 32);
  const ice = String(rawModifiers.ice || '').trim().slice(0, 32);
  const note = String(rawModifiers.note || '').trim().slice(0, 500);
  const toppings = Array.isArray(rawModifiers.toppings)
    ? rawModifiers.toppings
        .filter((t) => t && Number(t.qty ?? 1) > 0)
        .slice(0, 20)
        .map((t) => ({
          id: String(t.id || t.name || '').trim().slice(0, 64),
          name: String(t.name || t.id || '').trim().slice(0, 120),
          qty: Math.max(1, Math.round(Number(t.qty ?? 1) || 1)),
          ...(Number(t.price) > 0 ? { price: Math.round(Number(t.price)) } : {}),
          ...(t.materialId ? { materialId: String(t.materialId).trim().slice(0, 64) } : {}),
          ...(Number(t.bomQty) > 0 ? { bomQty: Number(t.bomQty) } : {}),
          ...(Number(t.conversionFactor) > 0 ? { conversionFactor: Number(t.conversionFactor) } : {}),
        }))
    : [];

  if (!size && !sugar && !ice && toppings.length === 0 && !note) return null;
  return {
    ...(size ? { size } : {}),
    ...(sizeDelta > 0 ? { sizeDelta } : {}),
    ...(sugar ? { sugar } : {}),
    ...(ice ? { ice } : {}),
    ...(toppings.length > 0 ? { toppings } : {}),
    ...(note ? { note } : {}),
  };
}

function parseDateTimeMs(dateInput, timeStr = '') {
  if (!dateInput && !timeStr) return null;
  if (typeof dateInput?.toMillis === 'function') return dateInput.toMillis();
  if (typeof dateInput?.seconds === 'number') return dateInput.seconds * 1000;
  if (typeof dateInput === 'number' && Number.isFinite(dateInput) && dateInput > 0) return dateInput;

  const raw = String(dateInput || '').trim();
  if (!raw && !timeStr) return null;
  if (/^\d{4}-\d{1,2}-\d{1,2}[T\s]\d{1,2}:\d{2}/.test(raw)) {
    const isoParsed = Date.parse(raw);
    if (Number.isFinite(isoParsed)) return isoParsed;
  }

  const timeMatch = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(String(timeStr || raw));
  const hh = timeMatch ? Number(timeMatch[1]) : 0;
  const mm = timeMatch ? Number(timeMatch[2]) : 0;
  const ss = timeMatch && timeMatch[3] ? Number(timeMatch[3]) : 0;

  const vn = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (vn) {
    return new Date(Number(vn[3]), Number(vn[2]) - 1, Number(vn[1]), hh, mm, ss, 0).getTime();
  }
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), hh, mm, ss, 0).getTime();
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
}

function normalizeRecordDateIso(rec = {}) {
  const rawIso = String(rec.date || '').trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawIso)) return rawIso;

  for (const candidate of [rec.dateStr, rec.timeStr, rec.date]) {
    const str = String(candidate || '').trim();
    if (!str) continue;
    const vn = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (vn) {
      return `${vn[3]}-${vn[2].padStart(2, '0')}-${vn[1].padStart(2, '0')}`;
    }
    const isoPrefix = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoPrefix) {
      return `${isoPrefix[1]}-${isoPrefix[2].padStart(2, '0')}-${isoPrefix[3].padStart(2, '0')}`;
    }
  }

  const ms = parseDateTimeMs(rec.createdAtMs ?? rec.ts ?? rec.createdAt);
  if (ms) return resolveLocalTodayIso(new Date(ms));
  return '';
}

function resolveShiftWindow(shift = {}) {
  const shiftDateIso = normalizeRecordDateIso(shift);
  const startMs =
    parseDateTimeMs(shift.openedAtStr || shift.openedAt || shift.createdAt || shift.date) ??
    (shiftDateIso ? parseDateTimeMs(shiftDateIso, '00:00') : null);
  const isClosed = shift.status === 'closed' && Boolean(shift.closedAtStr || shift.closedAt);
  const endMs = isClosed
    ? parseDateTimeMs(shift.closedAtStr || shift.closedAt)
    : Number.POSITIVE_INFINITY;
  return {
    shiftId: String(shift.id || '').trim(),
    shiftDateIso,
    startMs,
    endMs: endMs ?? Number.POSITIVE_INFINITY,
  };
}

function recordBelongsToShift(rec, windowInfo) {
  if (!rec || typeof rec !== 'object') return false;
  const recShiftId = String(rec.shiftId || rec.meta?.shiftId || '').trim();
  if (windowInfo.shiftId && recShiftId) {
    return recShiftId === windowInfo.shiftId;
  }
  const recIso = normalizeRecordDateIso(rec);
  const recTimeStr = String(rec.timeStr || rec.time || rec.openedAtStr || '').trim();
  const recMs =
    parseDateTimeMs(rec.createdAtMs ?? rec.ts ?? rec.createdAt) ??
    (/\d{1,2}\/\d{1,2}\/\d{4}/.test(recTimeStr) ? parseDateTimeMs(recTimeStr) : null) ??
    (recIso && recTimeStr ? parseDateTimeMs(recIso, recTimeStr) : null);

  if (recMs !== null && windowInfo.startMs !== null) {
    if (recTimeStr || rec.createdAtMs !== undefined || rec.ts !== undefined || rec.createdAt !== undefined) {
      return recMs >= windowInfo.startMs && recMs <= windowInfo.endMs;
    }
  }
  if (windowInfo.shiftDateIso && recIso) {
    return recIso === windowInfo.shiftDateIso;
  }
  return false;
}

const PAYMENT_METHOD_LABELS = {
  cash: 'Tiền mặt',
  vietqr: 'VietQR / Chuyển khoản',
  qr: 'VietQR / Chuyển khoản',
  card: 'Thẻ / POS ngân hàng',
  split: 'Thanh toán kết hợp',
  debt: 'Ghi nợ khách',
  cod: 'Thu hộ COD',
};

/**
 * Tổng hợp dữ liệu Chi tiết Ca (SHF-) chuẩn Editorial & chống thất thoát.
 */
export function buildShiftEditorialBreakdown(
  shift = null,
  { orders = [], cashbook = [], products = [], auditLogs = [] } = {}
) {
  const safeShift = shift && typeof shift === 'object' ? shift : {};
  const windowInfo = resolveShiftWindow(safeShift);

  const productById = new Map();
  const productByName = new Map();
  for (const p of Array.isArray(products) ? products : []) {
    if (!p) continue;
    if (p.id) productById.set(p.id, p);
    if (p.name) productByName.set(String(p.name).trim().toLowerCase(), p);
  }

  const scopedRawOrders = (Array.isArray(orders) ? orders : []).filter((o) => {
    if (!o || o.deletedAt || o.deletedAtMs) return false;
    return recordBelongsToShift(o, windowInfo);
  });

  const ordersInShift = scopedRawOrders.filter(
    (o) =>
      o.active !== false &&
      o.status !== 'cancelled' &&
      o.status !== 'refunded' &&
      o.shippingStatus !== 'cancelled'
  );

  const cancelledOrRefundedOrders = scopedRawOrders.filter(
    (o) =>
      o.status === 'cancelled' ||
      o.status === 'refunded' ||
      o.shippingStatus === 'cancelled'
  );

  const cashbookInShift = (Array.isArray(cashbook) ? cashbook : []).filter((c) => {
    if (!c || c.active === false || c.status === 'cancelled' || c.deletedAt || c.deletedAtMs) {
      return false;
    }
    return recordBelongsToShift(c, windowInfo);
  });

  const cashbookDebts = cashbookInShift.filter((c) => c.type === 'debt');
  const unpaidOrders = ordersInShift.filter(
    (o) => o.status === 'unpaid' || o.paymentMethod === 'debt' || Number(o.debtAmount) > 0
  );
  const debtsInShift = [
    ...cashbookDebts.map((d) => ({ ...d, sourceKind: 'cashbook_debt' })),
    ...unpaidOrders
      .filter((o) => !cashbookDebts.some((d) => d.refOrderId === o.id || d.orderId === o.id))
      .map((o) => ({
        id: o.id,
        refOrderId: o.id,
        partner: o.customerName || o.customerPhone || 'Khách lẻ ghi nợ',
        phone: o.customerPhone || '',
        amount: Math.max(0, Number(o.debtAmount) || Number(o.total) || 0),
        date: o.date || o.dateStr || '',
        time: o.timeStr || '',
        title: `Công nợ đơn ${o.id}`,
        sourceKind: 'order_unpaid',
      })),
  ];

  const auditAlertsInShift = [];
  for (const log of Array.isArray(auditLogs) ? auditLogs : []) {
    if (!log || !recordBelongsToShift(log, windowInfo)) continue;
    const action = String(log.action || '').trim().toUpperCase();
    if (action === 'DELETE_AFTER_BAR') {
      auditAlertsInShift.push({
        id: log.id || `ALT-${auditAlertsInShift.length + 1}`,
        type: 'DELETE_AFTER_BAR',
        severity: 'high',
        title: 'Xóa món sau khi đã báo Bar',
        detail: log.summary || log.detail || 'Nhân viên xóa/giảm món sau khi đã gửi phiếu Bar',
        actorName: log.actorName || log.staffName || '',
        timeStr: log.timeStr || '',
        refId: log.refId || log.orderId || log.meta?.orderId || log.meta?.refId || '',
      });
    } else if (action === 'OPEN_CASH_DRAWER') {
      auditAlertsInShift.push({
        id: log.id || `ALT-${auditAlertsInShift.length + 1}`,
        type: 'OPEN_CASH_DRAWER',
        severity: 'medium',
        title: 'Mở két ngoài giao dịch',
        detail: log.summary || log.reason || log.meta?.reason || 'Mở két thu tiền không gắn đơn thanh toán',
        actorName: log.actorName || log.staffName || '',
        timeStr: log.timeStr || '',
        refId: log.refId || log.meta?.refId || '',
      });
    } else if (log.severity === 'high' || ['DELETE_ORDER', 'CANCEL_ORDER', 'VOID_ITEM'].includes(action)) {
      auditAlertsInShift.push({
        id: log.id || `ALT-${auditAlertsInShift.length + 1}`,
        type: action || 'AUDIT_ALERT',
        severity: log.severity || 'medium',
        title: log.module || 'Cảnh báo thao tác',
        detail: log.summary || log.detail || action,
        actorName: log.actorName || log.staffName || '',
        timeStr: log.timeStr || '',
        refId: log.refId || '',
      });
    }
  }

  for (const o of cancelledOrRefundedOrders) {
    auditAlertsInShift.push({
      id: `ALT-ORD-${o.id}`,
      type: o.status === 'refunded' ? 'ORDER_REFUNDED' : 'ORDER_CANCELLED',
      severity: 'medium',
      title: o.status === 'refunded' ? 'Đơn hoàn tiền trong ca' : 'Hóa đơn đã hủy trong ca',
      detail: `${o.id} • ${Math.round(Number(o.total) || 0).toLocaleString('vi-VN')} đ${o.note ? ` (${o.note})` : ''}`,
      actorName: o.cashierName || '',
      timeStr: o.timeStr || '',
      refId: o.id,
    });
  }

  for (const o of ordersInShift) {
    const subtotal = Math.max(0, Number(o.subtotal) || 0);
    const discount = Math.max(0, Number(o.discount) || 0);
    const isHighDiscount = discount >= 50000 || (subtotal > 0 && discount / subtotal >= 0.2);
    if (isHighDiscount) {
      auditAlertsInShift.push({
        id: `ALT-DISC-${o.id}`,
        type: 'HIGH_DISCOUNT',
        severity: 'medium',
        title: 'Đơn giảm giá cao',
        detail: `${o.id} giảm ${Math.round(discount).toLocaleString('vi-VN')} đ / ${Math.round(subtotal).toLocaleString('vi-VN')} đ`,
        actorName: o.cashierName || '',
        timeStr: o.timeStr || '',
        refId: o.id,
      });
    }
    if (o.status === 'unpaid' || Number(o.debtAmount) > 0) {
      auditAlertsInShift.push({
        id: `ALT-DEBT-${o.id}`,
        type: 'UNPAID_ORDER',
        severity: 'low',
        title: 'Đơn ghi nợ / Chưa thu đủ',
        detail: `${o.id} • Còn nợ ${Math.round(Number(o.debtAmount) || Number(o.total) || 0).toLocaleString('vi-VN')} đ`,
        actorName: o.cashierName || '',
        timeStr: o.timeStr || '',
        refId: o.id,
      });
    }
  }

  let cashOrderCollected = 0;
  let bankAndAppCollected = 0;
  let totalOrderRevenue = 0;
  let debtTotal = 0;

  const categoryMap = new Map();
  const paymentMap = new Map();
  const productAggMap = new Map();

  for (const o of ordersInShift) {
    const total = Math.max(0, Number(o.total) || 0);
    totalOrderRevenue += total;
    const pm = String(o.paymentMethod || 'cash').toLowerCase();
    const isDeliveryApp = /grabfood|shopeefood|xanh\s*sm|befood/i.test(String(o.channel || ''));

    if (pm === 'split') {
      const cashPart = Math.max(0, Number(o.splitCashAmount) || 0);
      const qrPart = Math.max(0, Number(o.splitQrAmount) || Math.max(0, total - cashPart));
      cashOrderCollected += cashPart;
      bankAndAppCollected += qrPart;
    } else if (pm === 'vietqr' || pm === 'qr' || pm === 'card' || isDeliveryApp) {
      bankAndAppCollected += o.netRevenue !== undefined && o.netRevenue !== null ? Math.max(0, Number(o.netRevenue) || 0) : total;
    } else if (pm === 'debt') {
      const paid = Math.max(0, Number(o.paidAmount) || 0);
      cashOrderCollected += paid;
      debtTotal += Math.max(0, Number(o.debtAmount) || total - paid);
    } else if (pm === 'cod') {
      const paid = Math.max(0, Number(o.paidAmount) || 0);
      bankAndAppCollected += paid;
    } else {
      const paid = o.paidAmount !== undefined && o.paidAmount !== null ? Math.max(0, Number(o.paidAmount) || 0) : total;
      cashOrderCollected += paid;
    }

    const pmKey = isDeliveryApp ? String(o.channel).trim() : pm;
    const pmLabel = isDeliveryApp ? String(o.channel).trim() : PAYMENT_METHOD_LABELS[pm] || pm.toUpperCase();
    if (!paymentMap.has(pmKey)) {
      paymentMap.set(pmKey, { method: pmKey, label: pmLabel, count: 0, amount: 0 });
    }
    const pmEntry = paymentMap.get(pmKey);
    pmEntry.count += 1;
    pmEntry.amount += total;

    for (const it of Array.isArray(o.items) ? o.items : []) {
      if (!it) continue;
      const qty = Math.max(0, Number(it.qty) || 0);
      const lineRevenue = Math.max(0, (Number(it.price) || 0) * qty - (Number(it.itemDiscount) || 0));
      const matchedProd =
        (it.id && productById.get(it.id)) ||
        (it.name && productByName.get(String(it.name).trim().toLowerCase())) ||
        null;
      const category = String(it.category || matchedProd?.category || 'Khác').trim() || 'Khác';

      if (!categoryMap.has(category)) {
        categoryMap.set(category, { category, qty: 0, revenue: 0 });
      }
      const catEntry = categoryMap.get(category);
      catEntry.qty += qty;
      catEntry.revenue += lineRevenue;

      const prodKey = String(it.id || it.name || 'unknown');
      if (!productAggMap.has(prodKey)) {
        productAggMap.set(prodKey, {
          id: String(it.id || ''),
          name: String(it.name || matchedProd?.name || 'Món'),
          category,
          qty: 0,
          revenue: 0,
        });
      }
      const prodEntry = productAggMap.get(prodKey);
      prodEntry.qty += qty;
      prodEntry.revenue += lineRevenue;
    }
  }

  const extraCashIn = cashbookInShift
    .filter((c) => c.type === 'in' && c.source !== 'pos_order' && c.accountId !== 'bank' && c.paymentMethod !== 'vietqr')
    .reduce((s, c) => s + Math.max(0, Number(c.amount) || 0), 0);

  const extraBankIn = cashbookInShift
    .filter((c) => c.type === 'in' && c.source !== 'pos_order' && (c.accountId === 'bank' || c.paymentMethod === 'vietqr'))
    .reduce((s, c) => s + Math.max(0, Number(c.amount) || 0), 0);

  const cashOutFromBook = cashbookInShift
    .filter((c) => c.type === 'out')
    .reduce((s, c) => s + Math.max(0, Number(c.amount) || 0), 0);

  const openingCash = Math.max(0, Number(safeShift.openingCash) || 0);
  const useFallbackShiftTotals = ordersInShift.length === 0 && (Number(safeShift.cashSales) > 0 || Number(safeShift.qrSales) > 0);
  const finalTotalRevenue = useFallbackShiftTotals
    ? Math.max(0, (Number(safeShift.cashSales) || 0) + (Number(safeShift.qrSales) || 0))
    : totalOrderRevenue;
  const finalCashCollected = useFallbackShiftTotals
    ? Math.max(0, Number(safeShift.cashSales) || 0) + extraCashIn
    : cashOrderCollected + extraCashIn;
  const finalBankAndApp = useFallbackShiftTotals
    ? Math.max(0, Number(safeShift.qrSales) || 0) + extraBankIn
    : bankAndAppCollected + extraBankIn;
  const finalCashOut = cashbookInShift.length > 0 ? cashOutFromBook : Math.max(0, Number(safeShift.cashOut) || 0);
  const expectedCash =
    safeShift.status === 'closed' && safeShift.expectedCash !== undefined && ordersInShift.length === 0
      ? Number(safeShift.expectedCash) || 0
      : openingCash + finalCashCollected - finalCashOut;
  const closingCash =
    safeShift.closingCash !== undefined && safeShift.closingCash !== null
      ? Number(safeShift.closingCash) || 0
      : expectedCash;
  const cashDiff =
    safeShift.status === 'closed' && safeShift.diff !== undefined && ordersInShift.length === 0
      ? Number(safeShift.diff) || 0
      : closingCash - expectedCash;

  const byCategory = Array.from(categoryMap.values()).sort((a, b) => b.revenue - a.revenue);
  const byPaymentMethod = Array.from(paymentMap.values()).sort((a, b) => b.amount - a.amount);
  const topProducts = Array.from(productAggMap.values())
    .sort((a, b) => b.revenue - a.revenue || b.qty - a.qty)
    .slice(0, 10);

  return {
    kpis: {
      totalRevenue: Math.round(finalTotalRevenue),
      cashCollected: Math.round(finalCashCollected),
      bankAndAppCollected: Math.round(finalBankAndApp),
      cashOut: Math.round(finalCashOut),
      openingCash: Math.round(openingCash),
      expectedCash: Math.round(expectedCash),
      closingCash: Math.round(closingCash),
      cashDiff: Math.round(cashDiff),
      debtTotal: Math.round(debtTotal),
      orderCount: ordersInShift.length,
      alertCount: auditAlertsInShift.length,
    },
    ordersInShift,
    cashbookInShift,
    debtsInShift,
    auditAlertsInShift,
    byCategory,
    byPaymentMethod,
    topProducts,
  };
}
