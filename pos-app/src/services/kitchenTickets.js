import { generateRecordId } from './posStore.js';

export const KITCHEN_TICKET_STATUSES = [
  { id: 'pending', label: 'Chờ làm', nextId: 'preparing', nextLabel: 'Bắt đầu làm' },
  { id: 'preparing', label: 'Đang làm', nextId: 'ready', nextLabel: 'Xong món' },
  { id: 'ready', label: 'Xong món', nextId: 'served', nextLabel: 'Đã ra bàn' },
  { id: 'served', label: 'Đã ra bàn', nextId: '', nextLabel: '' },
  { id: 'cancelled', label: 'Đã hủy', nextId: '', nextLabel: '' },
];

export const KITCHEN_STATIONS = [
  { id: 'all', label: 'Tất cả quầy' },
  { id: 'kitchen', label: 'Quầy Bếp' },
  { id: 'bar', label: 'Quầy Bar / Pha chế' },
];

const BAR_KEYWORDS = [
  'trà',
  'tra ',
  'cà phê',
  'ca phe',
  'coffee',
  'espresso',
  'latte',
  'matcha',
  'sinh tố',
  'sinh to',
  'nước ép',
  'nuoc ep',
  'sữa',
  'sua ',
  'soda',
  'mojito',
  'bia',
  'beer',
  'rượu',
  'ruou',
  'nước ngọt',
  'nuoc ngot',
  'nước suối',
  'nước khoáng',
  'đồ uống',
  'do uong',
  'thức uống',
  'pha chế',
  'pha che',
  'bar',
  'smoothie',
  'macchiato',
  'cacao',
  'chanh',
  'cam vắt',
  'yến mạch',
];

export function resolveItemStation(item = {}) {
  const explicit = String(item?.station || '').trim().toLowerCase();
  if (explicit === 'bar' || explicit === 'kitchen') return explicit;
  const haystack = `${item?.category || ''} ${item?.name || ''}`.toLowerCase();
  if (BAR_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return 'bar';
  }
  return 'kitchen';
}

export function getNextKitchenTicketStatus(currentStatus) {
  const clean = String(currentStatus || 'pending').trim().toLowerCase();
  const found = KITCHEN_TICKET_STATUSES.find((s) => s.id === clean);
  return found?.nextId || '';
}

function getLineIdentityKey(item = {}) {
  const baseKey = String(item?.cartKey || item?.id || item?.name || '').trim();
  const note = String(item?.note || '').trim();
  const disc = Number(item?.itemDiscount) || 0;
  return `${baseKey}::${note}::${disc}`;
}

/**
 * Tách một phần hoặc toàn bộ các món từ hóa đơn nguồn sang hóa đơn bàn mới.
 * @param {object} sourceInvoice
 * @param {Record<string, number>} splitMap - map theo cartKey (hoặc item.id) -> số lượng tách sang bàn mới
 * @param {number} newSeq - số thứ tự cho hóa đơn mới
 */
export function splitOrderTableItems(sourceInvoice, splitMap = {}, newSeq = 2) {
  if (!sourceInvoice || typeof sourceInvoice !== 'object') {
    return { canSplit: false, reason: 'INVALID_SOURCE', updatedSource: sourceInvoice, newTargetInvoice: null, movedQty: 0 };
  }
  const sourceCart = Array.isArray(sourceInvoice.cart) ? sourceInvoice.cart : [];
  if (sourceCart.length === 0) {
    return { canSplit: false, reason: 'EMPTY_CART', updatedSource: sourceInvoice, newTargetInvoice: null, movedQty: 0 };
  }

  const remainingCart = [];
  const targetCart = [];
  let movedQty = 0;
  let remainingTotalQty = 0;

  sourceCart.forEach((item) => {
    const key = String(item?.cartKey || item?.id || '');
    const origQty = Math.max(0, Number(item?.qty) || 0);
    const rawSplit = Number(splitMap?.[key] ?? splitMap?.[item?.id] ?? 0);
    const splitQty = Number.isFinite(rawSplit)
      ? Math.max(0, Math.min(origQty, Math.round(rawSplit * 1000) / 1000))
      : 0;
    const leftQty = Math.max(0, Math.round((origQty - splitQty) * 1000) / 1000);

    if (splitQty > 0) {
      movedQty += splitQty;
      const ratio = origQty > 0 ? splitQty / origQty : 1;
      const origItemDiscount = Number(item?.itemDiscount) || 0;
      const splitDiscount = Math.round(origItemDiscount * ratio);
      targetCart.push({
        ...item,
        qty: splitQty,
        ...(origItemDiscount > 0 ? { itemDiscount: splitDiscount } : {}),
      });
    }

    if (leftQty > 0) {
      remainingTotalQty += leftQty;
      const ratioLeft = origQty > 0 ? leftQty / origQty : 1;
      const origItemDiscount = Number(item?.itemDiscount) || 0;
      const leftDiscount = Math.max(0, origItemDiscount - Math.round(origItemDiscount * (1 - ratioLeft)));
      remainingCart.push({
        ...item,
        qty: leftQty,
        ...(origItemDiscount > 0 ? { itemDiscount: leftDiscount } : {}),
      });
    }
  });

  if (movedQty <= 0 || remainingTotalQty <= 0) {
    return {
      canSplit: false,
      reason: movedQty <= 0 ? 'NO_ITEMS_SELECTED' : 'CANNOT_EMPTY_SOURCE',
      updatedSource: sourceInvoice,
      newTargetInvoice: null,
      movedQty: 0,
    };
  }

  const seqNum = Math.max(2, Number(newSeq) || 2);
  const nowTs = Date.now();
  const baseTable = String(sourceInvoice.tableName || '').trim();
  const splitTableLabel = baseTable ? `${baseTable} (Tách)` : `Bàn tách ${seqNum}`;

  const updatedSource = {
    ...sourceInvoice,
    cart: remainingCart,
  };

  const newTargetInvoice = {
    ...sourceInvoice,
    id: `INV-${nowTs.toString(36)}-${seqNum}`,
    label: `Hóa đơn ${seqNum}`,
    draftOrderCode: `POS-${String(nowTs + seqNum).slice(-6)}`,
    tableName: splitTableLabel,
    cart: targetCart,
    discount: 0,
    promoId: '',
    discountReason: '',
    surcharge: 0,
    cashGiven: '',
    splitCash: '',
    depositApplied: 0,
    bookingId: '',
    qrBankRef: '',
    kitchenTicketId: '',
    sentToKitchen: false,
  };

  return {
    canSplit: true,
    reason: 'OK',
    updatedSource,
    newTargetInvoice,
    movedQty,
  };
}

/**
 * Gộp nhiều bàn / hóa đơn đang mở vào một bàn đích.
 * @param {Array<object>} invoicesList
 * @param {Array<string>} sourceIds
 * @param {string} targetId
 */
export function mergeOrderTables(invoicesList = [], sourceIds = [], targetId = '') {
  const list = Array.isArray(invoicesList) ? invoicesList : [];
  const target = list.find((inv) => inv && inv.id === targetId) || null;
  const uniqueSources = Array.from(new Set((sourceIds || []).filter((id) => id && id !== targetId)));
  const sourceInvoices = uniqueSources
    .map((id) => list.find((inv) => inv && inv.id === id))
    .filter(Boolean);

  if (!target || sourceInvoices.length === 0) {
    return { canMerge: false, reason: 'NEED_TWO_TABLES', mergedInvoice: target, closedIds: [] };
  }

  const allTables = [target, ...sourceInvoices];
  const mergedCartMap = new Map();
  const mergedCart = [];

  allTables.forEach((inv) => {
    (inv.cart || []).forEach((item) => {
      if (!item || Number(item.qty) <= 0) return;
      const key = getLineIdentityKey(item);
      if (mergedCartMap.has(key)) {
        const idx = mergedCartMap.get(key);
        const existing = mergedCart[idx];
        mergedCart[idx] = {
          ...existing,
          qty: Math.round(((Number(existing.qty) || 0) + (Number(item.qty) || 0)) * 1000) / 1000,
          itemDiscount: (Number(existing.itemDiscount) || 0) + (Number(item.itemDiscount) || 0),
        };
      } else {
        mergedCartMap.set(key, mergedCart.length);
        mergedCart.push({ ...item });
      }
    });
  });

  const distinctTableNames = Array.from(
    new Set(
      allTables
        .map((inv) => String(inv.tableName || '').trim())
        .filter(Boolean)
    )
  );
  const mergedTableName =
    String(target.tableName || '').trim() ||
    distinctTableNames.join(' + ') ||
    '';

  const mergedNotes = Array.from(
    new Set(
      allTables
        .map((inv) => String(inv.orderNote || '').trim())
        .filter(Boolean)
    )
  ).join(' • ');

  const totalDeposit = allTables.reduce(
    (sum, inv) => sum + Math.max(0, Number(inv.depositApplied) || 0),
    0
  );
  const totalSurcharge = allTables.reduce(
    (sum, inv) => sum + Math.max(0, Number(inv.surcharge) || 0),
    0
  );

  const mergedKitchenTicketId =
    String(target.kitchenTicketId || '').trim() ||
    String(sourceInvoices.find((s) => String(s?.kitchenTicketId || '').trim())?.kitchenTicketId || '').trim();

  const mergedInvoice = {
    ...target,
    tableName: mergedTableName,
    cart: mergedCart,
    orderNote: mergedNotes,
    depositApplied: totalDeposit,
    surcharge: totalSurcharge,
    customerId: target.customerId || sourceInvoices.find((s) => s.customerId)?.customerId || '',
    customerName: target.customerName || sourceInvoices.find((s) => s.customerName)?.customerName || '',
    customerPhone: target.customerPhone || sourceInvoices.find((s) => s.customerPhone)?.customerPhone || '',
    ...(mergedKitchenTicketId ? { kitchenTicketId: mergedKitchenTicketId } : {}),
    sentToKitchen: allTables.some((inv) => Boolean(inv.sentToKitchen || inv.kitchenTicketId)),
  };

  return {
    canMerge: true,
    reason: 'OK',
    mergedInvoice,
    closedIds: sourceInvoices.map((s) => s.id),
  };
}

function parseItemModifiersForTicket(item = {}) {
  const rawName = String(item?.name || 'Món').trim();
  const explicitVariant = String(item?.variantName || item?.size || '').trim();
  const explicitOption = String(item?.optionSummary || '').trim();
  if (explicitVariant || explicitOption) {
    return {
      cleanName: rawName,
      variantName: explicitVariant,
      optionSummary: explicitOption,
    };
  }
  const parenMatch = /^(.+?)\s*\(([^)]+)\)\s*$/.exec(rawName);
  if (!parenMatch) {
    return {
      cleanName: rawName,
      variantName: '',
      optionSummary: '',
    };
  }
  const modParts = parenMatch[2]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    cleanName: parenMatch[1].trim(),
    variantName: modParts[0] || '',
    optionSummary: modParts.slice(1).join(' • '),
  };
}

/**
 * Tạo payload Phiếu bếp / Bar chuẩn KTK-XXXXXX (tuyệt đối KHÔNG chứa đơn giá/thành tiền).
 */
export function buildKitchenTicketPayload({
  invoice = null,
  orderId = '',
  tableName = '',
  cashierName = '',
  station = 'all',
  ticketId = '',
  existingItems = [],
  existingStatus = 'pending',
  createdAt = undefined,
  nowMs = Date.now(),
} = {}) {
  const srcItems = Array.isArray(invoice?.cart)
    ? invoice.cart
    : Array.isArray(invoice?.items)
    ? invoice.items
    : [];

  const prevStatusByKey = new Map();
  (Array.isArray(existingItems) ? existingItems : []).forEach((it) => {
    if (!it) return;
    const k = String(it.cartKey || it.id || it.name || '');
    if (k && it.itemStatus) {
      prevStatusByKey.set(k, it.itemStatus);
    }
  });

  const ticketItems = srcItems
    .filter((it) => it && Number(it.qty) > 0 && !it.isSessionRedeem)
    .slice(0, 100)
    .map((it) => {
      const cartKey = String(it.cartKey || it.id || it.name || '');
      const mods = parseItemModifiersForTicket(it);
      const itemStation = resolveItemStation(it);
      const prevItemStatus = prevStatusByKey.get(cartKey);
      return {
        cartKey,
        id: String(it.id || ''),
        name: mods.cleanName,
        qty: Number(it.qty) || 1,
        ...(mods.variantName ? { variantName: mods.variantName } : {}),
        ...(mods.optionSummary ? { optionSummary: mods.optionSummary } : {}),
        ...(it.note ? { note: String(it.note).trim() } : {}),
        itemStatus: prevItemStatus || 'pending',
        station: itemStation,
      };
    });

  const resolvedStation =
    station === 'kitchen' || station === 'bar'
      ? station
      : ticketItems.length > 0 && ticketItems.every((it) => it.station === 'bar')
      ? 'bar'
      : ticketItems.length > 0 && ticketItems.every((it) => it.station === 'kitchen')
      ? 'kitchen'
      : 'all';

  const resolvedTable = (
    String(tableName || invoice?.tableName || '').trim() ||
    (invoice?.channel && invoice.channel !== 'Tại quầy' ? invoice.channel : '') ||
    'Tại quầy'
  ).slice(0, 120);

  const cleanId =
    String(ticketId || invoice?.kitchenTicketId || '').trim() ||
    generateRecordId('KTK');

  return {
    id: /^KTK-\d{6}$/.test(cleanId) ? cleanId : generateRecordId('KTK'),
    tableName: resolvedTable,
    orderRef: String(orderId || invoice?.orderRef || '').trim().slice(0, 64),
    invoiceId: String(invoice?.id || '').trim().slice(0, 64),
    station: resolvedStation,
    channel: (String(invoice?.channel || 'Tại quầy').trim() || 'Tại quầy').slice(0, 64),
    cashierName: String(cashierName || invoice?.cashierName || 'Thu ngân').trim().slice(0, 150),
    status: ['pending', 'preparing', 'ready', 'served', 'cancelled'].includes(existingStatus)
      ? existingStatus
      : 'pending',
    active: true,
    isDemo: false,
    note: String(invoice?.orderNote || invoice?.note || '').trim().slice(0, 2000),
    items: ticketItems,
    ...(createdAt !== undefined && createdAt !== null ? { createdAt } : {}),
    createdAtMs: Number(invoice?.createdAtMs) || nowMs,
    updatedAtMs: nowMs,
  };
}
