import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bluetooth, Copy, ExternalLink, Printer } from 'lucide-react';
import { isMedicalPharmacyIndustry, resolveIndustryPreset, TICKET_STATUSES } from '../services/industryPresets';
import { buildVietQrUrl, expandOrderItemsToLabels, resolvePaperSizeForDocType } from '../services/quota';
import { buildQrSvgDataUrl } from '../services/qrSvg';
import { loadShopBrand } from '../services/shopTheme';
import { numberToVietnameseWords } from '../services/vnNumberWords';
import { findBankByBin } from './BankPicker';
import SaasSelect from './SaaSSelect';
import SideDrawer from './SideDrawer';

const PAPER_WIDTHS = {
  K58: 'max-w-[230px]',
  K80: 'max-w-[310px]',
  A6: 'max-w-[400px]',
  A5: 'max-w-[540px]',
  A4: 'max-w-[720px]',
  '50x30': 'max-w-[280px]',
  '40x30': 'max-w-[240px]',
  '35x25': 'max-w-[220px]',
};

const LABEL_PAPER_OPTIONS = ['50x30', '40x30', '35x25'];

function isLabelPaperSize(size) {
  const clean = String(size || '').trim().toLowerCase();
  return clean === '50x30' || clean === '40x30' || clean === '35x25';
}

const LABEL_DOC_TYPES = new Set([
  'label',
  'cup_sticker',
  'laundry_tag',
  'dosage_label',
  'waybill_label',
]);

const VALID_DOC_TYPES = new Set([
  'sales_receipt',
  'provisional',
  'delivery',
  'label',
  'cup_sticker',
  'exchange_receipt',
  'laundry_tag',
  'dosage_label',
  'gold_guarantee',
  'waybill_label',
  'kitchen_ticket',
  'return',
  'stock_in',
  'cash_in',
  'cash_out',
  'warranty',
]);

const DOC_TITLES = {
  sales_receipt: 'HÓA ĐƠN THANH TOÁN',
  provisional: 'PHIẾU TẠM TÍNH',
  delivery: 'PHIẾU GIAO HÀNG',
  label: 'TEM NHÃN / TEM LY',
  cup_sticker: 'TEM DÁN LY 35×25',
  exchange_receipt: 'PHIẾU ĐỔI HÀNG',
  laundry_tag: 'TAG TÚI ĐỒ GIẶT',
  dosage_label: 'TEM HƯỚNG DẪN LIỀU DÙNG',
  gold_guarantee: 'GIẤY ĐẢM BẢO VÀNG / TRANG SỨC',
  waybill_label: 'TEM KIỆN HÀNG KÝ GỬI',
  kitchen_ticket: 'PHIẾU BẾP / PHA CHẾ',
  return: 'PHIẾU TRẢ / HOÀN HÀNG',
  stock_in: 'PHIẾU NHẬP HÀNG',
  cash_in: 'PHIẾU THU',
  cash_out: 'PHIẾU CHI',
  warranty: 'PHIẾU BẢO HÀNH',
};

const DRAWER_TITLES = {
  sales_receipt: 'Hóa đơn thanh toán',
  provisional: 'Phiếu tạm tính',
  delivery: 'Phiếu giao hàng',
  label: 'In tem từng ly / sản phẩm',
  cup_sticker: 'In tem ly F&B (35×25mm)',
  exchange_receipt: 'Phiếu đổi hàng (EXG-)',
  laundry_tag: 'In Tag túi đồ giặt (LND-)',
  dosage_label: 'In tem hướng dẫn liều dùng',
  gold_guarantee: 'Giấy đảm bảo vàng / trang sức',
  waybill_label: 'In tem kiện hàng ký gửi (WB-)',
  kitchen_ticket: 'In phiếu bếp / Bar',
  return: 'Phiếu trả / hoàn hàng',
  stock_in: 'Phiếu nhập hàng',
  cash_in: 'Phiếu thu tiền',
  cash_out: 'Phiếu chi tiền',
  warranty: 'Phiếu bảo hành',
};

export function buildCupStickerForReceipt(
  item = {},
  index = 1,
  totalCount = 1,
  orderTime = '',
  docPagerNumber = ''
) {
  const hasFnbModifiers = Boolean(
    item?.fnbModifiers &&
      typeof item.fnbModifiers === 'object' &&
      (item.fnbModifiers.size ||
        item.fnbModifiers.sugar ||
        item.fnbModifiers.ice ||
        (Array.isArray(item.fnbModifiers.toppings) && item.fnbModifiers.toppings.length > 0))
  );
  const mods = item?.fnbModifiers || {};

  let parsedSize = '';
  let parsedSugar = '';
  let parsedIce = '';
  const parsedToppings = [];

  if (!hasFnbModifiers && item?.optionSummary) {
    const tokens = String(item.optionSummary)
      .split(/[•|]/)
      .map((s) => s.trim())
      .filter(Boolean);
    tokens.forEach((tok) => {
      const sizeMatch = /^size\s*([a-z0-9]+)$/i.exec(tok);
      if (sizeMatch && !parsedSize) {
        parsedSize = sizeMatch[1].toUpperCase();
        return;
      }
      const sugarMatch = /^(?:đường|duong)\s*(.+)$/i.exec(tok);
      if (sugarMatch && !parsedSugar) {
        parsedSugar = sugarMatch[1].trim();
        return;
      }
      if (/^(?:đá|da\b|ít đá|it da|nóng|nong|không đá|khong da|nhiều đá)/i.test(tok) && !parsedIce) {
        parsedIce = tok;
        return;
      }
      parsedToppings.push(tok);
    });
  }

  const rawSize = String(
    mods.size || item?.size || parsedSize || item?.variantName || 'M'
  )
    .replace(/^size\s+/i, '')
    .trim();
  const size = rawSize || 'M';
  const rawSugar = String(mods.sugar || item?.sugar || parsedSugar || '100%')
    .replace(/^(?:đường|duong)\s+/i, '')
    .trim();
  const sugar = rawSugar || '100%';
  const ice = String(mods.ice || item?.ice || parsedIce || 'Đá chung').trim();

  const rawToppings = Array.isArray(mods.toppings)
    ? mods.toppings
    : Array.isArray(item?.toppings)
    ? item.toppings
    : [];
  const toppingsFromList = rawToppings
    .filter((t) => (typeof t === 'string' ? Boolean(t.trim()) : Number(t?.qty ?? 1) > 0))
    .map((t) => {
      if (typeof t === 'string') return t.trim();
      const qty = Number(t?.qty) || 1;
      return qty > 1 ? `${t.name || t.label} x${qty}` : String(t?.name || t?.label || '').trim();
    })
    .filter(Boolean);
  const toppingsText =
    toppingsFromList.length > 0
      ? toppingsFromList.join(', ')
      : String(item?.toppingsText || item?.toppings || '').trim() || parsedToppings.join(', ');

  const now = new Date();
  const timeStr =
    String(item?.addedAtStr || orderTime || '').trim() ||
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const pagerNumber = String(item?.pagerNumber || docPagerNumber || '')
    .trim()
    .replace(/^#/, '');

  return {
    title: String(item?.baseName || item?.displayName || item?.name || 'Món đồ uống').trim(),
    size,
    sugar,
    ice,
    sugarIceLine: `Đường ${sugar} • ${ice}`,
    toppingsText,
    cupIndexLabel: `Ly ${index}/${Math.max(1, totalCount)}`,
    timeStr,
    pagerNumber,
    tableName: String(item?.tableName || 'Mang về').trim(),
    note: String(item?.note || mods.note || '').trim(),
  };
}

export function expandCupStickers(doc = {}) {
  const items = Array.isArray(doc?.items) ? doc.items : [];
  const tablePagerMatch = /#(\d+)/.exec(String(doc?.tableName || ''));
  const docPager = String(doc?.pagerNumber || (tablePagerMatch ? tablePagerMatch[1] : '') || '')
    .trim()
    .replace(/^#/, '');
  const fallbackCreatedTime =
    doc?.createdAt || doc?.createdAtMs
      ? getDateParts(doc.createdAt || doc.createdAtMs).timeOnly
      : '';
  const timeLabel = String(doc?.timeStr || fallbackCreatedTime || '').trim();
  const channelOrTable = String(doc?.tableName || doc?.channel || 'Mang về').trim();
  if (items.length === 0) {
    if (!doc?.name && !doc?.baseName && !doc?.title) return [];
    return [
      buildCupStickerForReceipt(
        { ...doc, tableName: doc.tableName || channelOrTable },
        Number(doc.index) || 1,
        Number(doc.totalLabels) || 1,
        timeLabel,
        docPager
      ),
    ];
  }
  const expanded = [];
  items.forEach((it) => {
    if (!it || it.isSessionRedeem) return;
    const count = Math.max(1, Math.min(50, Math.floor(Number(it?.qty) || 1)));
    for (let i = 0; i < count; i += 1) {
      expanded.push({ ...it, tableName: it?.tableName || channelOrTable });
    }
  });
  return expanded.map((it, idx) =>
    buildCupStickerForReceipt(it, idx + 1, expanded.length, it?.addedAtStr || timeLabel, docPager)
  );
}

function parseDateValue(val) {
  if (!val) return new Date();
  if (typeof val === 'number' && Number.isFinite(val)) return new Date(val);
  if (typeof val.toDate === 'function') return val.toDate();
  if (typeof val.seconds === 'number') return new Date(val.seconds * 1000);
  const raw = String(val).trim();
  if (/^\d{10,13}$/.test(raw)) return new Date(Number(raw));
  const vnMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (vnMatch) {
    return new Date(
      Number(vnMatch[3]),
      Number(vnMatch[2]) - 1,
      Number(vnMatch[1]),
      Number(vnMatch[4] || 0),
      Number(vnMatch[5] || 0)
    );
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return parsed;
  return new Date();
}

function formatOrderTimestamp(createdAt) {
  const d = parseDateValue(createdAt);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function getDateParts(val) {
  const d = parseDateValue(val);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = String(d.getFullYear());
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return {
    dd,
    mm,
    yyyy,
    dateOnly: `${dd}/${mm}/${yyyy}`,
    timeOnly: `${hh}:${min}`,
  };
}

function resolveServiceModeLabel(doc, resolvedType) {
  if (
    resolvedType === 'delivery' ||
    doc?.serviceMode === 'delivery' ||
    doc?.orderMode === 'delivery' ||
    doc?.shippingAddress ||
    doc?.deliveryAddress
  ) {
    return 'Giao hàng';
  }
  const tableOrChannel = String(doc?.tableName || doc?.channel || '').trim();
  if (
    doc?.serviceMode === 'takeaway' ||
    /mang\s*về|mang\s*đi|takeaway/i.test(tableOrChannel) ||
    (doc?.orderMode === 'quick' && !doc?.tableName)
  ) {
    return 'Mang về';
  }
  return 'Tại chỗ';
}

function resolveTerminalId(doc, workspace) {
  const fromDoc = String(doc?.terminalId || '').trim();
  if (fromDoc) return fromDoc;
  try {
    if (typeof localStorage !== 'undefined') {
      const fromLs = String(localStorage.getItem('fdl_pos_terminal_id') || '').trim();
      if (fromLs) return fromLs;
    }
  } catch {}
  return String(workspace?.defaultTerminalId || '').trim() || 'POS01';
}

function resolveBranchCode(doc, workspace) {
  const fromDoc = String(doc?.branchCode || '').trim();
  if (fromDoc) return fromDoc;
  if (doc?.branchId && doc.branchId !== 'main') return String(doc.branchId).trim();
  return (
    String(workspace?.shopCode || workspace?.activeBranchId || '').trim() ||
    'CN-01'
  );
}

function isRawLocationCode(val) {
  const s = String(val || '').trim();
  return /^(KHO|CN|LOC|WH|BR)-[A-Z0-9_-]+$/i.test(s);
}

function resolveBranchDisplayName(doc, workspace, catalogs, fallbackShopName = '') {
  const explicitName = String(doc?.branchName || doc?.locationName || '').trim();
  if (explicitName && !isRawLocationCode(explicitName)) return explicitName;

  const targetId = String(
    doc?.branchId || doc?.locationId || doc?.warehouseId || workspace?.activeBranchId || ''
  ).trim();

  const candidates = [
    ...(Array.isArray(workspace?.branches) ? workspace.branches : []),
    ...(Array.isArray(workspace?.locations) ? workspace.locations : []),
    ...(Array.isArray(catalogs?.warehouses) ? catalogs.warehouses : []),
    ...(Array.isArray(workspace?.masterCatalogs?.warehouses)
      ? workspace.masterCatalogs.warehouses
      : []),
    ...(Array.isArray(workspace?.warehouses) ? workspace.warehouses : []),
  ].filter((item) => item && typeof item === 'object');

  if (targetId) {
    const matched = candidates.find(
      (c) => String(c.id || c.code || '').trim() === targetId
    );
    const matchedName = String(matched?.name || matched?.label || matched?.title || '').trim();
    if (matchedName && !isRawLocationCode(matchedName)) return matchedName;
  }

  if (candidates.length > 0) {
    const primary =
      candidates.find((c) => c.isDefault || c.id === 'main' || c.kind === 'branch') ||
      candidates[0];
    const primaryName = String(primary?.name || primary?.label || primary?.title || '').trim();
    if (primaryName && !isRawLocationCode(primaryName)) return primaryName;
  }

  const fromBranchCode = String(doc?.branchCode || '').trim();
  if (fromBranchCode && !isRawLocationCode(fromBranchCode)) return fromBranchCode;

  const cleanShop = String(fallbackShopName || workspace?.shopName || '').trim();
  if (cleanShop) return cleanShop;
  return 'Chi nhánh chính';
}

function resolveShowFeedbackQr(doc, workspace) {
  if (typeof doc?.showFeedbackQr === 'boolean') return doc.showFeedbackQr;
  if (typeof workspace?.invoiceToggles?.showFeedbackQr === 'boolean') {
    return workspace.invoiceToggles.showFeedbackQr;
  }
  if (typeof workspace?.printConfig?.invoiceToggles?.showFeedbackQr === 'boolean') {
    return workspace.printConfig.invoiceToggles.showFeedbackQr;
  }
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('fdl_pos_show_feedback_qr') === '1';
    }
  } catch {}
  return false;
}

function buildFeedbackUrl(doc, workspace) {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://filedilam.web.app';
  const sCode = String(
    doc?.shopCode || workspace?.shopCode || resolveBranchCode(doc, workspace) || ''
  ).trim();
  const oId = String(doc?.id || '').trim();
  return `${origin}/?feedback=1&s=${encodeURIComponent(sCode)}&o=${encodeURIComponent(oId)}`;
}

function formatVnd(n) {
  return `${new Intl.NumberFormat('vi-VN').format(Number(n) || 0)}đ`;
}

function formatVndAscii(n) {
  return `${new Intl.NumberFormat('vi-VN').format(Number(n) || 0)}d`;
}

function formatDateOnlyVn(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return s;
}

function resolveTicketStatusLabel(statusId) {
  if (!statusId) return '';
  const found = TICKET_STATUSES.find((s) => s.id === statusId);
  return found ? found.label : String(statusId);
}

function formatPayLabel(doc) {
  if (doc?.accountLabel) return doc.accountLabel;
  const pm = String(doc?.paymentMethod || doc?.accountId || '').toLowerCase();
  if (pm === 'vietqr' || pm === 'qr' || pm === 'transfer' || pm === 'bank') {
    return 'Chuyển khoản / VietQR';
  }
  if (pm === 'split') return 'Kết hợp (Tiền mặt + VietQR)';
  if (pm === 'debt') return 'Khách ghi nợ';
  if (pm === 'cod') return 'Thu hộ (COD)';
  if (pm === 'cash') return 'Tiền mặt';
  return 'Tiền mặt';
}

export function resolvePrintDocType(docType, order, docData) {
  if (docType && VALID_DOC_TYPES.has(docType)) return docType;
  const rawId = String(docData?.id || order?.id || '').trim();
  if (rawId.startsWith('KTK-')) return 'kitchen_ticket';
  if (rawId.startsWith('EXG-')) return 'exchange_receipt';
  if (rawId.startsWith('LND-')) return 'laundry_tag';
  if (rawId.startsWith('WB-')) return 'waybill_label';
  if (order?.isProvisional) return 'provisional';
  if (
    order?.status === 'returned' ||
    order?.status === 'refunded' ||
    order?.shippingStatus === 'returned' ||
    order?.shippingStatus === 'cancelled' ||
    order?.isReturn
  ) {
    return 'return';
  }
  if (
    order &&
    (order.orderMode === 'delivery' ||
      order.shippingAddress ||
      order.deliveryAddress ||
      order.carrier ||
      order.courierName ||
      order.trackingCode ||
      (order.shippingStatus && !['none', 'completed'].includes(order.shippingStatus)))
  ) {
    return 'delivery';
  }
  if (docData?.slipType || String(docData?.id || '').startsWith('STK-')) return 'stock_in';
  if (docData?.type === 'in') return 'cash_in';
  if (docData?.type === 'out') return 'cash_out';
  return 'sales_receipt';
}

function composeShopAddress(brand, workspace) {
  const hasExplicitEmptyAddress =
    brand && Object.prototype.hasOwnProperty.call(brand, 'address') && brand.address === '';
  if (hasExplicitEmptyAddress && !brand.ward && !brand.province) {
    return '';
  }
  const rawAddr =
    brand?.address !== undefined
      ? brand.address
      : workspace?.addressMeta?.address || workspace?.address || '';
  const rawWard =
    brand?.ward !== undefined
      ? brand.ward
      : workspace?.addressMeta?.ward || workspace?.ward || '';
  const rawProv =
    brand?.province !== undefined
      ? brand.province
      : workspace?.addressMeta?.province || workspace?.province || '';

  const parts = [];
  const pushPart = (val) => {
    const clean = String(val || '').trim();
    if (!clean) return;
    const already = parts.some((p) => p.toLowerCase().includes(clean.toLowerCase()));
    if (!already) parts.push(clean);
  };
  pushPart(rawAddr);
  pushPart(rawWard);
  pushPart(rawProv);
  return parts.join(', ');
}

function resolveShopMeta(shopBrand, workspace, preset) {
  const brand = shopBrand || loadShopBrand();
  const rawShopName = brand?.shopName || workspace?.shopName || workspace?.name || '';
  const shopName =
    rawShopName && rawShopName.trim() !== 'Cửa hàng của tôi'
      ? rawShopName.trim()
      : preset?.defaultShopName || rawShopName || 'CỬA HÀNG';
  const shopLogo = brand?.logoUrl !== undefined ? brand.logoUrl : workspace?.logoUrl || '';
  const shopPhone = brand?.phone !== undefined ? brand.phone : workspace?.phone || '';
  const shopAddress = composeShopAddress(brand, workspace);
  const receiptFooter =
    brand?.receiptFooter !== undefined
      ? brand.receiptFooter || 'Cảm ơn quý khách & Hẹn gặp lại!'
      : workspace?.printConfig?.receiptFooter ||
        workspace?.receiptFooter ||
        'Cảm ơn quý khách & Hẹn gặp lại!';
  const receiptWifi =
    brand?.receiptWifi !== undefined
      ? brand.receiptWifi
      : workspace?.printConfig?.receiptWifi || workspace?.receiptWifi || '';

  return {
    brand,
    shopName,
    shopLogo,
    shopPhone,
    shopAddress,
    receiptFooter,
    receiptWifi,
    ownerTitle: preset?.ownerTitle || 'Chủ cửa hàng',
    itemUnit: preset?.itemUnit || 'sản phẩm',
  };
}

function computeOrderNumbers(src) {
  const items = Array.isArray(src?.items) ? src.items : [];
  const totalQty = items.reduce((s, it) => s + (Number(it.qty) || 0), 0);
  const computedSubtotal = items.reduce(
    (s, it) =>
      s +
      Math.max(0, (Number(it.qty) || 0) * (Number(it.price) || 0) - (Number(it.itemDiscount) || 0)),
    0
  );
  const subtotal = src?.subtotal !== undefined ? Number(src.subtotal) || 0 : computedSubtotal;
  const discount = Math.max(0, Number(src?.discount) || 0);
  const surcharge = Math.max(0, Number(src?.surcharge) || 0);
  const total =
    src?.total !== undefined ? Number(src.total) || 0 : Math.max(0, subtotal - discount + surcharge);
  return { items, totalQty, subtotal, discount, surcharge, total };
}

function normalizeStockItems(doc, defaultUnit = 'sp') {
  if (Array.isArray(doc?.items) && doc.items.length > 0) {
    return doc.items.map((it) => {
      const qty = Number(it.qty) || 0;
      const unitCost = Number(it.unitCost ?? it.cost ?? it.importPrice ?? it.price ?? 0);
      const lineTotal =
        it.total !== undefined ? Number(it.total) || 0 : Math.round(qty * unitCost);
      return {
        name: it.name || it.productName || 'Mặt hàng',
        unit: it.unit || defaultUnit,
        qty,
        unitCost,
        total: lineTotal,
      };
    });
  }
  if (doc?.productName || doc?.name) {
    const qty = Number(doc.qty) || 0;
    const unitCost = Number(doc.unitCost ?? doc.cost ?? doc.price ?? 0);
    const lineTotal =
      doc.totalAmount !== undefined
        ? Number(doc.totalAmount) || 0
        : doc.total !== undefined
        ? Number(doc.total) || 0
        : Math.round(qty * unitCost);
    return [
      {
        name: doc.productName || doc.name,
        unit: doc.unit || defaultUnit,
        qty,
        unitCost,
        total: lineTotal,
      },
    ];
  }
  return [];
}

function formatItemVariantLabel(item) {
  if (!item || typeof item !== 'object') return '';
  const sizeColor = [item.size, item.color]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(' / ');
  return sizeColor || String(item.variantName || '').trim();
}

function enrichOrderLabels(doc, labels) {
  const srcItems = Array.isArray(doc?.items) ? doc.items : [];
  if (!Array.isArray(labels) || labels.length === 0 || srcItems.length === 0) return labels || [];
  let cursor = 0;
  const itemByStickerIdx = [];
  srcItems.forEach((it) => {
    const count = Math.max(1, Math.min(50, Math.floor(Number(it?.qty) || 1)));
    for (let i = 0; i < count; i += 1) {
      itemByStickerIdx[cursor] = it;
      cursor += 1;
    }
  });
  return labels.map((lbl, idx) => {
    const src =
      itemByStickerIdx[idx] ||
      srcItems.find(
        (it) =>
          (lbl.sku && it.sku === lbl.sku) ||
          (it.name && lbl.name && (it.name === lbl.name || String(it.name).startsWith(String(lbl.name))))
      ) ||
      null;
    const varLabel = src ? formatItemVariantLabel(src) : '';
    const extraLotExp =
      !lbl.expiryDate && Array.isArray(src?.lotAllocations) && src.lotAllocations[0]?.expiryDate
        ? src.lotAllocations[0].expiryDate
        : lbl.expiryDate;
    return {
      ...lbl,
      variantLabel: varLabel,
      color: src?.color ? String(src.color).trim() : '',
      expiryDate: extraLotExp || '',
    };
  });
}

export function buildEscPosText(order, workspace, shopName, widthChars = 32, options = {}) {
  const line = '-'.repeat(widthChars);
  const resolvedType = resolvePrintDocType(options.docType, order, options.docData);
  const doc = options.docData || order || {};
  const meta = resolveShopMeta(options.shopBrand, workspace, null);
  const displayShop = shopName || meta.shopName || 'FILE DI LAM POS';
  const timeStr = formatOrderTimestamp(doc.createdAt || doc.dateStr || doc.date);

  if (resolvedType === 'kitchen_ticket') {
    const kItems = Array.isArray(doc.items) ? doc.items : [];
    const totalItemsQty = kItems.reduce((s, it) => s + (Number(it?.qty) || 0), 0);
    const tableLabel = doc.tableName || doc.channel || 'Tai quay';
    const cashierLabel = doc.cashierName || doc.staffName || meta.ownerTitle;
    return [
      displayShop.toUpperCase(),
      'PHIEU BEP / PHA CHE',
      `Ban / Kenh: ${tableLabel}`,
      `Ma phieu: ${doc.id || 'KTK-000001'} | ${timeStr}`,
      ...(doc.orderRef ? [`Ma don: ${doc.orderRef}`] : []),
      ...(cashierLabel ? [`Thu ngan: ${cashierLabel}`] : []),
      line,
      ...kItems.flatMap((it) => {
        const modLine = [it.variantName, it.optionSummary].filter(Boolean).join(' • ');
        return [
          `${it.qty || 1} x ${it.name || 'Mon'}`,
          ...(modLine ? [`  + ${modLine}`] : []),
          ...(it.note ? [`  * ${it.note}`] : []),
        ];
      }),
      line,
      `Tong so mon: ${totalItemsQty}`,
      ...(doc.note ? [`Ghi chu: ${doc.note}`] : []),
    ].join('\n');
  }

  if (resolvedType === 'label') {
    const labels = enrichOrderLabels(doc, expandOrderItemsToLabels(doc));
    if (labels.length === 0) {
      return [
        displayShop.toUpperCase(),
        'TEM NHAN / TEM LY',
        `Ma: ${doc.id || '-'} | ${timeStr}`,
        line,
        '(Khong co san pham de in tem)',
      ].join('\n');
    }
    const labelBlocks = labels.map((lbl) => {
      const headLeft = lbl.sttLabel || lbl.orderId || '#1';
      const headRight = `${lbl.index}/${lbl.totalLabels}`;
      const varParts = lbl.variantLabel ? [lbl.variantLabel] : [lbl.size, lbl.color].filter(Boolean);
      const modParts = Array.from(new Set([...varParts, lbl.sugar, lbl.ice].filter(Boolean)));
      const hasFnbMods = Boolean(lbl.sugar || lbl.ice || lbl.toppings);
      const retailParts = [
        !hasFnbMods && lbl.price > 0 ? formatVndAscii(lbl.price) : '',
        !hasFnbMods && lbl.sku ? `SKU: ${lbl.sku}` : '',
        lbl.expiryDate ? `HSD: ${formatDateOnlyVn(lbl.expiryDate)}` : '',
      ].filter(Boolean);
      return [
        `${headLeft} | ${headRight}${lbl.timeLabel ? ` | ${lbl.timeLabel}` : ''}`,
        `${displayShop.toUpperCase()}${lbl.channelOrTable ? ` - ${lbl.channelOrTable}` : ''}`,
        line,
        lbl.name,
        ...(modParts.length > 0 ? [modParts.join(' - ')] : []),
        ...(lbl.toppings ? [`+ ${lbl.toppings}`] : []),
        ...(lbl.note ? [`* ${lbl.note}`] : []),
        ...(retailParts.length > 0 ? [retailParts.join(' | ')] : []),
        line,
      ].join('\n');
    });
    return labelBlocks.join('\n\x0c\n');
  }

  if (resolvedType === 'cup_sticker') {
    const stickers = expandCupStickers(doc);
    if (stickers.length === 0) {
      return [displayShop.toUpperCase(), 'TEM DAN LY 35x25', line, '(Khong co mon)'].join('\n');
    }
    return stickers
      .map((st) =>
        [
          `${st.cupIndexLabel}${st.pagerNumber ? ` | #${st.pagerNumber}` : ''} | ${st.timeStr}${
            st.tableName ? ` | ${st.tableName}` : ''
          }`,
          `${st.title} (${st.size})`,
          `Duong ${st.sugar} - ${st.ice}`,
          ...(st.toppingsText ? [`+ ${st.toppingsText}`] : []),
          ...(st.note ? [`* ${st.note}`] : []),
          line,
        ].join('\n')
      )
      .join('\n\x0c\n');
  }

  if (resolvedType === 'exchange_receipt') {
    const exDoc = options.docData || doc || {};
    const retItems = Array.isArray(exDoc.returnedItems) ? exDoc.returnedItems : [];
    const newItems = Array.isArray(exDoc.newItems) ? exDoc.newItems : [];
    const retTotal = Number(exDoc.returnedTotal) || retItems.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
    const newTotal = Number(exDoc.newTotal) || newItems.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
    const diff = Number(exDoc.priceDifference ?? (newTotal - retTotal));
    return [
      displayShop.toUpperCase(),
      'PHIEU DOI HANG (EXG-)',
      `Ma phieu: ${exDoc.id || 'EXG-000001'} | ${timeStr}`,
      `Don goc: ${exDoc.orderId || order?.id || '-'}`,
      `Khach: ${exDoc.customerName || order?.customerName || 'Khach le'}`,
      ...(exDoc.reason ? [`Ly do: ${exDoc.reason}`] : []),
      line,
      'HANG TRA LAI:',
      ...(retItems.length > 0
        ? retItems.map((it) => `  - ${it.name}${it.variantName ? ` (${it.variantName})` : ''}: ${it.qty} x ${formatVndAscii(it.price)}`)
        : ['  (Khong co)']),
      `Tong hang tra: ${formatVndAscii(retTotal)}`,
      line,
      'HANG DOI MOI:',
      ...(newItems.length > 0
        ? newItems.map((it) => `  + ${it.name}${it.variantName ? ` (${it.variantName})` : ''}: ${it.qty} x ${formatVndAscii(it.price)}`)
        : ['  (Khong co)']),
      `Tong hang moi: ${formatVndAscii(newTotal)}`,
      line,
      diff > 0
        ? `KHACH BU THEM: +${formatVndAscii(diff)}`
        : diff < 0
        ? `HOAN LAI KHACH: -${formatVndAscii(Math.abs(diff))}`
        : 'CHENH LECH: 0d (Doi ngang gia)',
      line,
      ...(meta.receiptFooter ? [meta.receiptFooter] : []),
    ].join('\n');
  }

  if (resolvedType === 'laundry_tag') {
    const tagId = doc.id || doc.tagCode || 'LND-000001';
    const kg = Number(doc.weightKg ?? doc.laundryWeightKg) || 0;
    const pcs = Number(doc.pieceCount ?? doc.qty) || 0;
    const retDue = [doc.returnTime, formatDateOnlyVn(doc.returnDate)].filter(Boolean).join(' ');
    return [
      displayShop.toUpperCase(),
      'TAG TUI DO GIAT (LND-)',
      `Ma tag: ${tagId}`,
      `Khach: ${doc.customerName || 'Khach le'}${doc.customerPhone ? ` (${doc.customerPhone})` : ''}`,
      `So luong: ${[kg > 0 ? `${kg} kg` : '', pcs > 0 ? `${pcs} cai` : ''].filter(Boolean).join(' / ') || '1 tui'}`,
      ...(retDue ? [`Hen tra: ${retDue}`] : []),
      ...(doc.conditionNotes || doc.note ? [`Ghi chu: ${doc.conditionNotes || doc.note}`] : []),
      line,
    ].join('\n');
  }

  if (resolvedType === 'dosage_label') {
    const dosageRows = Array.isArray(doc.dosageItems) && doc.dosageItems.length > 0
      ? doc.dosageItems
      : Array.isArray(doc.items) && doc.items.length > 0
      ? doc.items
      : [doc];
    return dosageRows
      .map((dItem) => {
        const medName = dItem?.name || dItem?.medicineName || 'Thuoc dieu tri';
        const sang = dItem?.morning ?? dItem?.sang ?? '-';
        const trua = dItem?.noon ?? dItem?.trua ?? '-';
        const chieu = dItem?.afternoon ?? dItem?.chieu ?? '-';
        const toi = dItem?.evening ?? dItem?.toi ?? '-';
        const mealNote = dItem?.dosageNote || dItem?.mealTiming || dItem?.note || doc.dosageNote || 'Uong sau an';
        return [
          displayShop.toUpperCase(),
          'TEM HUONG DAN LIEU DUNG',
          ...(doc.customerName ? [`BN: ${doc.customerName}`] : []),
          medName,
          `Sang: ${sang} | Trua: ${trua} | Chieu: ${chieu} | Toi: ${toi}`,
          `Cach dung: ${mealNote}`,
          line,
        ].join('\n');
      })
      .join('\n\x0c\n');
  }

  if (resolvedType === 'gold_guarantee') {
    const gItems = Array.isArray(doc.items) && doc.items.length > 0 ? doc.items : [doc];
    return [
      displayShop.toUpperCase(),
      ...(meta.shopAddress ? [meta.shopAddress] : []),
      ...(meta.shopPhone ? [`DT: ${meta.shopPhone}`] : []),
      'GIAY DAM BAO VANG / TRANG SUC',
      `Ma phieu: ${doc.id || '-'} | ${timeStr}`,
      `Khach: ${doc.customerName || 'Khach hang'}${doc.customerPhone ? ` (${doc.customerPhone})` : ''}`,
      line,
      ...gItems.map((it) => {
        const chi = Number(it?.goldWeightChi) || 0;
        const gram = Number(it?.goldWeightGram) || (chi > 0 ? Math.round(chi * 3.75 * 100) / 100 : 0);
        const buyback = it?.buybackPct ?? doc.buybackPct ?? 70;
        return [
          it?.name || it?.productName || 'Trang suc vang',
          `  Tuoi vang: ${it?.goldPurity || doc.goldPurity || '9999'} | TL: ${chi} chi (${gram}g)`,
          `  Tien cong: ${formatVndAscii(it?.craftFee ?? doc.craftFee ?? 0)} | Thu mua lai: ${buyback}%`,
        ].join('\n');
      }),
      line,
      ...(meta.receiptFooter ? [meta.receiptFooter] : []),
    ].join('\n');
  }

  if (resolvedType === 'waybill_label') {
    const totalPkg = Math.max(1, Math.min(50, Math.floor(Number(doc.packageCount) || 1)));
    const route = doc.destination || doc.routeName || '-';
    const cod = Number(doc.codAmount) || 0;
    return Array.from({ length: totalPkg })
      .map((_, idx) =>
        [
          displayShop.toUpperCase(),
          'TEM KIEN HANG KY GUI (WB-)',
          `Ma WB: ${doc.id || 'WB-000001'} | Kien ${idx + 1}/${totalPkg}`,
          `Tuyen: ${route}`,
          `Nguoi nhan: ${doc.receiverName || '-'}${doc.receiverPhone ? ` (${doc.receiverPhone})` : ''}`,
          `Thu ho COD: ${cod > 0 ? formatVndAscii(cod) : '0d'}`,
          line,
        ].join('\n')
      )
      .join('\n\x0c\n');
  }

  if (resolvedType === 'cash_in' || resolvedType === 'cash_out') {
    const isOut = resolvedType === 'cash_out';
    const amount = Math.max(0, Number(doc.amount ?? doc.total ?? 0));
    const person =
      doc.receiverName ||
      doc.payerName ||
      doc.partnerName ||
      doc.partner ||
      doc.customerName ||
      doc.supplierName ||
      'Khach hang / Doi tac';
    const cashPhone = doc.customerPhone || doc.phone || doc.partnerPhone || '';
    const reason = doc.reason || doc.title || doc.description || doc.note || doc.category || '-';
    return [
      displayShop.toUpperCase(),
      ...(meta.shopPhone ? [`DT: ${meta.shopPhone}`] : []),
      isOut ? 'PHIEU CHI' : 'PHIEU THU',
      `Ma: ${doc.id || '-'} | ${timeStr}`,
      `${isOut ? 'Nguoi nhan' : 'Nguoi nop'}: ${person}${cashPhone ? ` (${cashPhone})` : ''}`,
      `Ly do: ${reason}`,
      line,
      `SO TIEN: ${formatVndAscii(amount)}`,
      `Bang chu: ${numberToVietnameseWords(amount)}`,
      `Hinh thuc: ${formatPayLabel(doc)}`,
      line,
      ...(meta.receiptFooter ? [meta.receiptFooter] : []),
    ].join('\n');
  }

  if (resolvedType === 'stock_in') {
    const items = normalizeStockItems(doc, meta.itemUnit);
    const totalAmt =
      doc.totalAmount !== undefined
        ? Number(doc.totalAmount) || 0
        : doc.total !== undefined
        ? Number(doc.total) || 0
        : items.reduce((s, it) => s + it.total, 0);
    return [
      displayShop.toUpperCase(),
      ...(meta.shopPhone ? [`DT: ${meta.shopPhone}`] : []),
      'PHIEU NHAP HANG',
      `Ma: ${doc.id || doc.code || '-'} | ${timeStr}`,
      `NCC: ${doc.supplierName || doc.supplier || 'Nha cung cap'}`,
      `Kho: ${doc.warehouseName || 'Kho chinh'}`,
      line,
      ...items.map(
        (it) => `${it.name}\n  ${it.qty} ${it.unit} x ${formatVndAscii(it.unitCost)} = ${formatVndAscii(it.total)}`
      ),
      line,
      `TONG TIEN HANG: ${formatVndAscii(totalAmt)}`,
      `Bang chu: ${numberToVietnameseWords(totalAmt)}`,
      line,
      ...(meta.receiptFooter ? [meta.receiptFooter] : []),
    ].join('\n');
  }

  const { items, totalQty, subtotal, discount, surcharge, total } = computeOrderNumbers(doc);
  const titleAscii =
    resolvedType === 'provisional'
      ? 'PHIEU TAM TINH (CHUA THU TIEN)'
      : resolvedType === 'delivery'
      ? 'PHIEU GIAO HANG'
      : resolvedType === 'return'
      ? 'PHIEU TRA / HOAN HANG'
      : resolvedType === 'warranty'
      ? 'PHIEU BAO HANH'
      : 'HOA DON THANH TOAN';

  const bankInfo = findBankByBin(workspace?.bankBin);
  const bankLabel = bankInfo ? bankInfo.shortName || bankInfo.name : workspace?.bankName || '';

  if (resolvedType === 'warranty') {
    const productSummary =
      doc.productName ||
      items.map((it) => `${it.name}${it.qty > 1 ? ` (x${it.qty})` : ''}`).join(', ') ||
      'San pham / Thiet bi';
    const itemSerials = items
      .flatMap((it) => (Array.isArray(it.selectedSerials) ? it.selectedSerials : []))
      .filter(Boolean);
    const warrantySerial = doc.serialNumber || doc.serialNo || doc.imei || itemSerials.join(', ');
    const maxItemWarrantyMonths = items.reduce(
      (maxM, it) => Math.max(maxM, Number(it.warrantyMonths) || 0),
      0
    );
    const resolvedWarrantyMonths = Number(doc.warrantyMonths) || maxItemWarrantyMonths;
    const warrantyPeriod = resolvedWarrantyMonths
      ? `${resolvedWarrantyMonths} thang`
      : doc.warrantyPeriod || '12 thang';
    const itemExpiryRaw = items.find((it) => it.warrantyExpiresAt)?.warrantyExpiresAt || '';
    const warrantyExpiry =
      doc.expiryDateStr || doc.warrantyExpiry || (itemExpiryRaw ? formatDateOnlyVn(itemExpiryRaw) : '');
    const warrantyTerms = doc.condition || doc.warrantyTerms || doc.note || '';
    const warrantyPhone = doc.customerPhone || doc.phone || '';
    return [
      displayShop.toUpperCase(),
      ...(meta.shopAddress ? [meta.shopAddress] : []),
      ...(meta.shopPhone ? [`DT: ${meta.shopPhone}`] : []),
      titleAscii,
      `Ma: ${doc.id || 'WRT-000001'} | ${timeStr}`,
      `Khach: ${doc.customerName || 'Khach hang'}${warrantyPhone ? ` (${warrantyPhone})` : ''}`,
      line,
      `San pham: ${productSummary}`,
      ...(warrantySerial ? [`Serial/IMEI: ${warrantySerial}`] : []),
      `Bao hanh: ${warrantyPeriod}`,
      ...(warrantyExpiry ? [`Het han: ${warrantyExpiry}`] : []),
      ...(warrantyTerms ? [`Dieu kien: ${warrantyTerms}`] : []),
      line,
      ...(meta.receiptFooter ? [meta.receiptFooter] : []),
      ...(meta.receiptWifi ? [`Wi-Fi: ${meta.receiptWifi}`] : []),
    ].join('\n');
  }

  const hasTicketInfo = Boolean(
    doc.ticketStatus || doc.returnDate || doc.returnTime || doc.conditionNotes
  );
  const ticketLines = hasTicketInfo
    ? [
        line,
        'PHIEU NHAN & HEN TRA',
        ...(doc.ticketStatus
          ? [`Trang thai: ${resolveTicketStatusLabel(doc.ticketStatus)}`]
          : []),
        ...(doc.returnTime || doc.returnDate
          ? [`Hen tra: ${[doc.returnTime, formatDateOnlyVn(doc.returnDate)].filter(Boolean).join(' ')}`]
          : []),
        ...(Number(doc.laundryWeightKg) > 0 ? [`Tong khoi luong giat: ${doc.laundryWeightKg} kg`] : []),
        ...(doc.conditionNotes ? [`Tinh trang nhan: ${doc.conditionNotes}`] : []),
      ]
    : [];

  const utilM = doc.utilityMeterReading && typeof doc.utilityMeterReading === 'object' ? doc.utilityMeterReading : null;
  const utilityLines = utilM
    ? [
        line,
        `CHOT CHI SO DIEN - NUOC (${utilM.monthKey || ''})`,
        `Dien: ${utilM.electricStart ?? 0} -> ${utilM.electricEnd ?? 0} (${utilM.electricUsage ?? 0} kWh x ${formatVndAscii(utilM.electricRate)}) = ${formatVndAscii(utilM.electricAmount)}`.replace('->', '-'),
        `Nuoc: ${utilM.waterStart ?? 0} -> ${utilM.waterEnd ?? 0} (${utilM.waterUsage ?? 0} m3 x ${formatVndAscii(utilM.waterRate)}) = ${formatVndAscii(utilM.waterAmount)}`.replace('->', '-'),
        `Tong Dien - Nuoc: ${formatVndAscii(utilM.totalAmount)}`,
      ]
    : [];

  const sessionLines =
    Array.isArray(doc.sessionPackageSummary) && doc.sessionPackageSummary.length > 0
      ? [
          line,
          'THE LIEU TRINH / GOI BUOI',
          ...doc.sessionPackageSummary.flatMap((pkg) => {
            if (!pkg || typeof pkg !== 'object') return [];
            const total = Math.max(0, Math.floor(Number(pkg.totalSessions) || 0));
            const used = Math.max(0, Math.min(total, Math.floor(Number(pkg.usedSessions) || 0)));
            const rem =
              pkg.remainingSessions !== undefined
                ? Math.max(0, Math.floor(Number(pkg.remainingSessions) || 0))
                : Math.max(0, total - used);
            const hsd = formatDateOnlyVn(pkg.expiryDate || '');
            return [
              `${pkg.packageName || 'Goi lieu trinh'}`,
              `  Da dung ${used}/${total} buoi - Con ${rem} buoi`,
              ...(hsd ? [`  HSD: ${hsd}`] : []),
            ];
          }),
        ]
      : [];

  const earnedPts = Math.max(0, Number(doc.pointsEarned) || 0);
  const redeemedPts = Math.max(0, Number(doc.pointsRedeemed) || 0);
  const redeemedVnd = Math.max(0, Number(doc.pointsDiscountAmount) || 0);
  const hasLoyalty =
    ['sales_receipt', 'provisional', 'delivery'].includes(resolvedType) &&
    (earnedPts > 0 || redeemedPts > 0 || Boolean(String(doc.customerPhone || '').trim()));
  const loyaltyPolicyAsc =
    doc.loyaltyPolicySummary ||
    (workspace?.loyaltyConfig?.enabled
      ? `1 diem / ${formatVndAscii(workspace.loyaltyConfig.earnAmountPerPoint || 10000)}; doi 1 diem = ${formatVndAscii(workspace.loyaltyConfig.pointValueVnd || 1000)}`
      : 'Tich diem thanh vien theo SDT khach hang');
  const loyaltyLines = hasLoyalty
    ? [
        line,
        'DIEM TICH LUY THANH VIEN',
        `Diem cong: +${earnedPts}`,
        ...(redeemedPts > 0
          ? [`Diem da dung: -${redeemedPts} (-${formatVndAscii(redeemedVnd)})`]
          : ['Diem da dung: 0']),
        ...(doc.loyaltyBalanceAfter !== undefined
          ? [`Diem tich luy hien co: ${Math.max(0, Number(doc.loyaltyBalanceAfter) || 0)}`]
          : []),
        loyaltyPolicyAsc,
      ]
    : [];

  const serviceModeLabel = resolveServiceModeLabel(doc, resolvedType);
  const terminalId = resolveTerminalId(doc, workspace);
  const branchNameDisplay = resolveBranchDisplayName(
    doc,
    workspace,
    options.catalogs,
    meta.shopName
  );
  const cashierDisplay =
    doc.cashierName !== undefined
      ? doc.cashierName
      : doc.staffName !== undefined
      ? doc.staffName
      : meta.ownerTitle;
  const rawTable = String(doc.tableName || '').trim();
  const tableDisplay =
    rawTable && !/^(tại quầy|mang về|mang đi|giao hàng)$/i.test(rawTable) ? rawTable : '';
  const pagerDisplay = String(doc.pagerNumber || '').trim();
  const showFeedbackQr =
    resolveShowFeedbackQr(doc, workspace) &&
    (resolvedType === 'sales_receipt' || resolvedType === 'delivery');
  const feedbackUrl = showFeedbackQr ? buildFeedbackUrl(doc, workspace) : '';

  const rows = [
    displayShop.toUpperCase(),
    ...(meta.shopAddress ? [meta.shopAddress] : []),
    ...(meta.shopPhone ? [`DT: ${meta.shopPhone}`] : []),
    titleAscii,
    `[ ${serviceModeLabel.toUpperCase()}${tableDisplay ? ` • ${tableDisplay}` : ''}${pagerDisplay ? ` • The #${pagerDisplay}` : ''} ]`,
    `CN/Shop: ${branchNameDisplay} • May: ${terminalId}`,
    `Ma: ${doc.id || '-'} | Ngay: ${timeStr}`,
    ...(cashierDisplay ? [`Thu ngan: ${cashierDisplay}`] : []),
    ...(doc.customerName
      ? [`Khach: ${doc.customerName}${doc.customerPhone ? ` (${doc.customerPhone})` : ''}`]
      : []),
    ...(doc.note ? [`Ghi chu: ${doc.note}`] : []),
    line,
    ...items.map((it) => {
      const lineTotal = Math.max(
        0,
        Math.round((Number(it.qty) || 0) * (Number(it.price) || 0)) - (Number(it.itemDiscount) || 0)
      );
      const varLabel = formatItemVariantLabel(it);
      const varLine =
        varLabel && !String(it.name || '').includes(varLabel) ? `\n  Size/Mau: ${varLabel}` : '';
      const goldParts = [
        it.goldPurity ? `Tuoi vang: ${it.goldPurity}` : '',
        Number(it.goldWeightChi) > 0 ? `TL: ${it.goldWeightChi} chi` : '',
        Number(it.craftFee) > 0 ? `Tien cong: ${formatVndAscii(it.craftFee)}` : '',
      ].filter(Boolean);
      const goldLine = goldParts.length > 0 ? `\n  ${goldParts.join(' | ')}` : '';
      const laundryLine = Number(it.laundryWeightKg) > 0 ? `\n  Khoi luong: ${it.laundryWeightKg} kg` : '';
      const serialLine =
        Array.isArray(it.selectedSerials) && it.selectedSerials.length > 0
          ? `\n  Serial/IMEI: ${it.selectedSerials.join(', ')}`
          : '';
      const warrantyLine =
        Number(it.warrantyMonths) > 0 || it.warrantyExpiresAt
          ? `\n  Bao hanh: ${Number(it.warrantyMonths) || 0} thang${it.warrantyExpiresAt ? ` (den ${formatDateOnlyVn(it.warrantyExpiresAt)})` : ''}`
          : '';
      const noteLine = it.note ? `\n  * ${it.note}` : '';
      const itemGiftLine = it.giftCardNote ? `\n  Thiep: ${it.giftCardNote}` : '';
      return `${it.name}${varLine}${goldLine}${laundryLine}${serialLine}${warrantyLine}\n  ${it.qty} x ${formatVndAscii(it.price)} = ${formatVndAscii(lineTotal)}${noteLine}${itemGiftLine}`;
    }),
    line,
    `Tong so luong: ${totalQty} ${meta.itemUnit}`,
    `Tong tam tinh: ${formatVndAscii(subtotal)}`,
    `Giam gia: ${discount > 0 ? `-${formatVndAscii(discount)}` : '0d'}`,
    ...(surcharge > 0 ? [`Phu thu/Ship: +${formatVndAscii(surcharge)}`] : []),
    `TONG THANH TOAN: ${formatVndAscii(total)}`,
    ...(resolvedType === 'provisional'
      ? ['Trang thai: Chua thu tien']
      : [`Thanh toan: ${formatPayLabel(doc)}`]),
    ...(Number(doc.cashGiven) > 0
      ? [
          `Khach dua: ${formatVndAscii(doc.cashGiven)}`,
          `Tien thua: ${formatVndAscii(
            doc.cashChange || Math.max(0, Number(doc.cashGiven) - Number(total || 0))
          )}`,
        ]
      : []),
    ...(workspace?.accountNo
      ? [
          line,
          ...(bankLabel ? [`Ngan hang: ${bankLabel}`] : []),
          `STK: ${workspace.accountNo}${workspace.accountName ? ` - ${workspace.accountName}` : ''}`,
        ]
      : []),
    ...ticketLines,
    ...utilityLines,
    ...sessionLines,
    ...loyaltyLines,
    ...(doc.giftCardNote
      ? [line, 'THIEP CHUC / LOI NHAN', String(doc.giftCardNote).trim()]
      : []),
    line,
    ...(meta.receiptFooter ? [meta.receiptFooter] : []),
    ...(meta.receiptWifi ? [`Wi-Fi: ${meta.receiptWifi}`] : []),
    ...(showFeedbackQr && feedbackUrl
      ? ['Phan hoi khach hang — Quet ma QR hoac mo:', feedbackUrl]
      : []),
  ];
  return rows.join('\n');
}

export function DocumentPrintPreview({
  docType,
  order,
  docData,
  paperSize = 'K80',
  orientation = 'portrait',
  thermalBold = true,
  shopBrand,
  workspace,
  catalogs,
  preset,
}) {
  const resolvedType = resolvePrintDocType(docType, order, docData);
  const srcDoc =
    resolvedType === 'stock_in' ||
    resolvedType === 'cash_in' ||
    resolvedType === 'cash_out' ||
    resolvedType === 'warranty' ||
    resolvedType === 'kitchen_ticket' ||
    resolvedType === 'exchange_receipt' ||
    resolvedType === 'laundry_tag' ||
    resolvedType === 'dosage_label' ||
    resolvedType === 'gold_guarantee' ||
    resolvedType === 'waybill_label'
      ? docData || order || {}
      : order || docData || {};

  const meta = useMemo(
    () => resolveShopMeta(shopBrand, workspace, preset),
    [shopBrand, workspace, preset]
  );

  const normalizedPaper = isLabelPaperSize(paperSize)
    ? String(paperSize || '').trim().toLowerCase()
    : String(paperSize || '').trim().toUpperCase();
  const safePaper = PAPER_WIDTHS[normalizedPaper]
    ? normalizedPaper
    : resolvedType === 'cup_sticker'
    ? '35x25'
    : LABEL_DOC_TYPES.has(resolvedType)
    ? '50x30'
    : resolvedType === 'gold_guarantee'
    ? 'A5'
    : 'K80';
  const isLargePaper = safePaper === 'A4' || safePaper === 'A5';
  const formattedTime = formatOrderTimestamp(
    srcDoc.createdAt || srcDoc.dateStr || srcDoc.date
  );
  const dateParts = getDateParts(srcDoc.createdAt || srcDoc.dateStr || srcDoc.date);

  const bankInfo = findBankByBin(workspace?.bankBin);
  const bankLabel = bankInfo
    ? bankInfo.shortName || bankInfo.name
    : workspace?.bankName || workspace?.bankCode || '';

  const renderSoftHeader = (titleText, subtitleNote = '', docIdLabel = srcDoc.id) => {
    if (isLargePaper) {
      return (
        <div className="flex items-start justify-between gap-4 border-b border-dashed border-slate-300 pb-3.5 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            {meta.shopLogo && (
              <img
                src={meta.shopLogo}
                alt={meta.shopName}
                className="w-11 h-11 rounded-lg object-contain opacity-90 shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 tracking-tight">
                {meta.shopName}
              </div>
              {meta.shopAddress && (
                <div className="text-[11px] font-light text-slate-700 mt-0.5 leading-snug">
                  {meta.shopAddress}
                </div>
              )}
              {meta.shopPhone && (
                <div className="text-[11px] font-light text-slate-700">
                  Hotline: {meta.shopPhone}
                </div>
              )}
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-base font-bold tracking-wide text-slate-900">
              {titleText}
            </div>
            {subtitleNote && (
              <div className="text-[11px] font-semibold text-amber-700 mt-0.5">
                {subtitleNote}
              </div>
            )}
            {docIdLabel && (
              <div className="text-[11px] font-mono text-slate-600 mt-1">
                Mã: {docIdLabel}
              </div>
            )}
            <div className="text-[11px] font-light text-slate-600 tabular-nums">
              {formattedTime}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="text-center border-b border-dashed border-slate-300 pb-2.5 mb-2.5">
        {meta.shopLogo && (
          <img
            src={meta.shopLogo}
            alt={meta.shopName}
            className="w-10 h-10 rounded-lg object-contain opacity-90 mx-auto mb-1.5"
          />
        )}
        <div className="text-sm font-bold text-slate-900 tracking-tight">
          {meta.shopName}
        </div>
        {(meta.shopAddress || meta.shopPhone) && (
          <div className="text-[11px] font-light text-slate-700 mt-0.5 space-y-0.5">
            {meta.shopAddress && <div className="leading-snug">{meta.shopAddress}</div>}
            {meta.shopPhone && <div>Hotline: {meta.shopPhone}</div>}
          </div>
        )}
        <div className="text-sm font-bold tracking-wide text-slate-900 mt-2">
          {titleText}
        </div>
        {subtitleNote && (
          <div className="text-[11px] font-semibold text-amber-700 mt-0.5">
            {subtitleNote}
          </div>
        )}
      </div>
    );
  };

  const showFeedbackQr =
    resolveShowFeedbackQr(srcDoc, workspace) &&
    (resolvedType === 'sales_receipt' || resolvedType === 'delivery');
  const feedbackQr = useMemo(() => {
    if (!showFeedbackQr) return null;
    const url = buildFeedbackUrl(srcDoc, workspace);
    return {
      url,
      dataUrl: buildQrSvgDataUrl(url, { size: 120, margin: 2 }),
    };
  }, [showFeedbackQr, srcDoc?.id, srcDoc?.shopCode, srcDoc?.branchCode, srcDoc?.branchId, workspace?.shopCode, workspace?.activeBranchId]);

  const serviceModeLabel = resolveServiceModeLabel(srcDoc, resolvedType);
  const terminalId = resolveTerminalId(srcDoc, workspace);
  const branchNameDisplay = resolveBranchDisplayName(
    srcDoc,
    workspace,
    catalogs,
    meta.shopName
  );
  const rawTableName = String(srcDoc.tableName || '').trim();
  const tableDisplay =
    rawTableName && !/^(tại quầy|mang về|mang đi|giao hàng)$/i.test(rawTableName)
      ? rawTableName
      : '';
  const pagerDisplay = String(srcDoc.pagerNumber || '').trim();

  const renderFooter = () => (
    <div className="text-center text-[11px] text-slate-700 border-t border-dashed border-slate-300 pt-2.5 mt-3 space-y-1">
      <div className="font-semibold text-slate-900">{meta.receiptFooter}</div>
      {meta.receiptWifi && (
        <div className="font-light text-slate-700">Wi-Fi: {meta.receiptWifi}</div>
      )}
      {feedbackQr && (
        <div className="pt-2.5 mt-2 border-t border-dashed border-slate-300 flex flex-col items-center space-y-1">
          <div className="text-[11px] font-semibold text-slate-900">
            Phản hồi khách hàng — Quét mã QR bên dưới
          </div>
          <img
            src={feedbackQr.dataUrl}
            alt="QR Phản hồi khách hàng"
            className="w-24 h-24 bg-white p-1 border border-slate-200 rounded"
          />
          <div className="text-[11px] font-mono text-slate-600 break-all">
            {feedbackQr.url}
          </div>
        </div>
      )}
    </div>
  );

  const hasTicketBlock = Boolean(
    srcDoc.ticketStatus || srcDoc.returnDate || srcDoc.returnTime || srcDoc.conditionNotes
  );
  const sessionSummaryList = Array.isArray(srcDoc.sessionPackageSummary)
    ? srcDoc.sessionPackageSummary.filter((item) => item && typeof item === 'object')
    : [];

  const renderGiftCardBlock = () => {
    const orderNote = String(srcDoc.giftCardNote || '').trim();
    const orderImg = String(srcDoc.sampleImageUrl || '').trim();
    const itemNotes = (Array.isArray(srcDoc.items) ? srcDoc.items : [])
      .filter((it) => it && (it.giftCardNote || it.sampleImageUrl))
      .map((it, idx) => ({
        key: it.id || idx,
        name: it.name,
        note: String(it.giftCardNote || '').trim(),
        img: String(it.sampleImageUrl || '').trim(),
      }));
    if (!orderNote && !orderImg && itemNotes.length === 0) return null;
    return (
      <div className="py-2 my-2 border-y border-dashed border-slate-300 text-[11px] space-y-1.5 text-left">
        <div className="font-bold text-slate-900 uppercase tracking-wide">
          Thiệp chúc &amp; Ảnh mẫu thành phẩm
        </div>
        {orderImg && (
          <div className="pt-0.5">
            <img
              src={orderImg}
              alt="Ảnh mẫu thành phẩm"
              className="w-24 h-24 rounded-lg object-cover border border-slate-200"
            />
          </div>
        )}
        {orderNote && (
          <div className="text-slate-800 italic whitespace-pre-line">
            &ldquo;{orderNote}&rdquo;
          </div>
        )}
        {itemNotes.map((inote) => (
          <div key={inote.key} className="flex items-start gap-2 pt-1">
            {inote.img && (
              <img
                src={inote.img}
                alt=""
                className="w-10 h-10 rounded object-cover border border-slate-200 shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="font-semibold text-slate-900">{inote.name}</div>
              {inote.note && <div className="text-slate-700 italic">{inote.note}</div>}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderTicketBlock = () => {
    if (!hasTicketBlock) return null;
    const ticketLabel = resolveTicketStatusLabel(srcDoc.ticketStatus);
    const returnSchedule = [srcDoc.returnTime, formatDateOnlyVn(srcDoc.returnDate)]
      .filter(Boolean)
      .join(' ');
    return (
      <div className="py-2 my-2 border-y border-dashed border-slate-300 text-[11px] space-y-1 text-left">
        <div className="font-bold text-slate-900 uppercase tracking-wide">
          Phiếu nhận &amp; Hẹn trả
        </div>
        {ticketLabel && (
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Trạng thái:</span>
            <span className="font-semibold text-slate-900">{ticketLabel}</span>
          </div>
        )}
        {returnSchedule && (
          <div className="flex justify-between gap-2 tabular-nums">
            <span className="text-slate-600">Hẹn trả:</span>
            <span className="font-semibold text-slate-900">{returnSchedule}</span>
          </div>
        )}
        {srcDoc.conditionNotes && (
          <div className="text-slate-800">
            <span className="text-slate-600">Tình trạng nhận: </span>
            <span>{srcDoc.conditionNotes}</span>
          </div>
        )}
        {Number(srcDoc.laundryWeightKg) > 0 && (
          <div className="flex justify-between gap-2 tabular-nums">
            <span className="text-slate-600">Tổng khối lượng cân:</span>
            <span className="font-semibold text-slate-900">{srcDoc.laundryWeightKg} kg</span>
          </div>
        )}
      </div>
    );
  };

  const renderUtilityMeterBlock = () => {
    const um = srcDoc.utilityMeterReading;
    if (!um || typeof um !== 'object') return null;
    return (
      <div className="py-2 my-2 border-y border-dashed border-slate-300 text-[11px] space-y-1 text-left">
        <div className="font-bold text-slate-900 uppercase tracking-wide">
          Chốt chỉ số Điện – Nước {um.monthKey ? `(${um.monthKey})` : ''}
        </div>
        <div className="flex justify-between gap-2 tabular-nums">
          <span className="text-slate-600">
            Điện ({um.electricStart ?? 0} - {um.electricEnd ?? 0} • {um.electricUsage ?? 0} kWh × {formatVnd(um.electricRate)}):
          </span>
          <span className="font-semibold text-slate-900">{formatVnd(um.electricAmount)}</span>
        </div>
        <div className="flex justify-between gap-2 tabular-nums">
          <span className="text-slate-600">
            Nước ({um.waterStart ?? 0} - {um.waterEnd ?? 0} • {um.waterUsage ?? 0} m³ × {formatVnd(um.waterRate)}):
          </span>
          <span className="font-semibold text-slate-900">{formatVnd(um.waterAmount)}</span>
        </div>
        <div className="flex justify-between gap-2 font-bold text-slate-900 tabular-nums pt-0.5 border-t border-slate-200">
          <span>Tổng Điện – Nước:</span>
          <span>{formatVnd(um.totalAmount)}</span>
        </div>
      </div>
    );
  };

  const renderSessionPackageBlock = () => {
    if (sessionSummaryList.length === 0) return null;
    return (
      <div className="py-2 my-2 border-y border-dashed border-slate-300 text-[11px] space-y-1.5 text-left">
        <div className="font-bold text-slate-900 uppercase tracking-wide">
          Thẻ liệu trình / Gói buổi
        </div>
        <div className="space-y-1">
          {sessionSummaryList.map((pkg, idx) => {
            const total = Math.max(0, Math.floor(Number(pkg.totalSessions) || 0));
            const used = Math.max(0, Math.min(total, Math.floor(Number(pkg.usedSessions) || 0)));
            const remaining =
              pkg.remainingSessions !== undefined
                ? Math.max(0, Math.floor(Number(pkg.remainingSessions) || 0))
                : Math.max(0, total - used);
            const hsd = formatDateOnlyVn(pkg.expiryDate || '');
            return (
              <div key={pkg.packageId || idx} className="space-y-0.5">
                <div className="font-semibold text-slate-900">
                  {pkg.packageName || 'Gói liệu trình'}
                </div>
                <div className="text-slate-700 tabular-nums">
                  Đã dùng {used}/{total} buổi • Còn {remaining} buổi
                </div>
                {hsd && <div className="text-slate-600 tabular-nums">HSD: {hsd}</div>}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const loyaltyEarned = Math.max(0, Number(srcDoc.pointsEarned) || 0);
  const loyaltyRedeemed = Math.max(0, Number(srcDoc.pointsRedeemed) || 0);
  const loyaltyDiscountVnd = Math.max(0, Number(srcDoc.pointsDiscountAmount) || 0);
  const hasLoyaltyBlock =
    ['sales_receipt', 'provisional', 'delivery'].includes(resolvedType) &&
    (loyaltyEarned > 0 ||
      loyaltyRedeemed > 0 ||
      Boolean(String(srcDoc.customerPhone || '').trim()));
  const loyaltyPolicyLine =
    srcDoc.loyaltyPolicySummary ||
    (workspace?.loyaltyConfig?.enabled
      ? `Chính sách: 1 điểm / ${formatVnd(workspace.loyaltyConfig.earnAmountPerPoint || 10000)}; đổi 1 điểm = ${formatVnd(workspace.loyaltyConfig.pointValueVnd || 1000)}`
      : 'Chính sách: Tích điểm thành viên theo SĐT khách hàng');

  const renderLoyaltyBlock = () => {
    if (!hasLoyaltyBlock) return null;
    return (
      <div className="py-2 my-2 border-y border-dashed border-slate-300 text-[11px] space-y-1 text-left">
        <div className="font-bold text-slate-900 uppercase tracking-wide">
          Điểm tích lũy thành viên
        </div>
        <div className="flex justify-between gap-2 tabular-nums">
          <span className="text-slate-600">Điểm cộng:</span>
          <span className="font-semibold text-slate-900">+{loyaltyEarned}</span>
        </div>
        <div className="flex justify-between gap-2 tabular-nums">
          <span className="text-slate-600">Điểm đã dùng:</span>
          <span className="font-semibold text-slate-900">
            {loyaltyRedeemed > 0
              ? `-${loyaltyRedeemed} (-${formatVnd(loyaltyDiscountVnd)})`
              : '0'}
          </span>
        </div>
        {srcDoc.loyaltyBalanceAfter !== undefined && (
          <div className="flex justify-between gap-2 tabular-nums">
            <span className="text-slate-600">Điểm tích lũy hiện có:</span>
            <span className="font-bold text-slate-900">
              {Math.max(0, Number(srcDoc.loyaltyBalanceAfter) || 0)}
            </span>
          </div>
        )}
        <div className="text-[11px] font-light text-slate-700 pt-0.5 leading-snug">
          {loyaltyPolicyLine}
        </div>
      </div>
    );
  };

  // 0A. PHIẾU BẾP / PHA CHẾ (Tuyệt đối không hiển thị giá bán / thành tiền / tổng tiền)
  if (resolvedType === 'kitchen_ticket') {
    const kItems = Array.isArray(srcDoc.items) ? srcDoc.items : [];
    const totalItemsQty = kItems.reduce((s, it) => s + (Number(it?.qty) || 0), 0);
    const tableLabel = srcDoc.tableName || srcDoc.channel || 'Tại quầy';
    const cashierDisplay = srcDoc.cashierName || srcDoc.staffName || meta.ownerTitle;
    const stationLabel =
      srcDoc.station === 'bar'
        ? 'Quầy Bar / Pha chế'
        : srcDoc.station === 'kitchen'
        ? 'Quầy Bếp'
        : 'Bếp & Bar';
    return (
      <div className="text-xs space-y-2.5 text-slate-900">
        <div className="text-center border-b border-dashed border-slate-400 pb-2">
          <div className="text-xs font-semibold text-slate-700 tracking-tight">{meta.shopName}</div>
          <div className="text-base font-extrabold tracking-wide text-slate-900 mt-0.5">
            {DOC_TITLES.kitchen_ticket}
          </div>
          <div className="mt-1.5 inline-block px-2.5 py-0.5 border-2 border-slate-900 font-bold text-sm text-slate-900">
            {tableLabel}
          </div>
          <div className="text-[11px] font-light text-slate-700 mt-1">
            {stationLabel}
            {srcDoc.channel && srcDoc.channel !== tableLabel ? ` • ${srcDoc.channel}` : ''}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] pb-2 border-b border-dashed border-slate-400">
          <div className="truncate">
            <span className="text-slate-600">Phiếu:</span>{' '}
            <span className="font-mono font-bold text-slate-900">{srcDoc.id || 'KTK-000001'}</span>
          </div>
          <div className="truncate text-right tabular-nums">
            <span className="text-slate-900">{formattedTime}</span>
          </div>
          {cashierDisplay && (
            <div className="truncate">
              <span className="text-slate-600">TN:</span>{' '}
              <span className="font-medium text-slate-900">{cashierDisplay}</span>
            </div>
          )}
          {srcDoc.orderRef && (
            <div className="truncate text-right font-mono text-slate-700">
              Đơn: {srcDoc.orderRef}
            </div>
          )}
        </div>

        <div className="divide-y divide-dashed divide-slate-300">
          {kItems.map((it, idx) => {
            const modParts = [it.variantName, it.optionSummary].filter(Boolean);
            return (
              <div key={it.cartKey || it.id || idx} className="py-2 space-y-0.5">
                <div className="flex items-start gap-2">
                  <span className="font-mono text-sm font-extrabold text-slate-900 shrink-0 tabular-nums">
                    {it.qty || 1} ×
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-slate-900 leading-snug">{it.name}</div>
                    {modParts.length > 0 && (
                      <div className="text-xs font-medium text-slate-800 mt-0.5">
                        + {modParts.join(' • ')}
                      </div>
                    )}
                    {it.note && (
                      <div className="text-xs italic font-semibold text-slate-900 mt-0.5">
                        * {it.note}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {kItems.length === 0 && (
            <div className="py-4 text-center text-xs text-slate-600">
              Chưa có món trong phiếu bếp.
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-dashed border-slate-400 space-y-1 text-xs">
          <div className="flex justify-between font-bold text-slate-900 tabular-nums">
            <span>Tổng số lượng món:</span>
            <span>{totalItemsQty}</span>
          </div>
          {srcDoc.note && (
            <div className="pt-1 border-t border-slate-200 text-xs font-medium text-slate-900">
              Ghi chú chung: {srcDoc.note}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 0B. TEM DÁN LY 35×25mm F&B
  if (resolvedType === 'cup_sticker') {
    const stickers = expandCupStickers(srcDoc);
    if (stickers.length === 0) {
      return (
        <div className="py-8 text-center text-xs text-slate-600">
          Chưa có món đồ uống để in tem dán ly 35×25mm.
        </div>
      );
    }
    const stickerCls =
      safePaper === '35x25'
        ? 'w-[205px] min-h-[146px]'
        : safePaper === '40x30'
        ? 'w-[220px] min-h-[165px]'
        : 'w-[265px] min-h-[159px]';

    return (
      <div className="fdl-label-list flex flex-col items-center gap-3">
        {stickers.map((st, idx) => (
          <div
            key={`cup-${idx}-${st.title}`}
            className={`fdl-label-sticker ${stickerCls} bg-white border border-slate-300 rounded-md p-2 text-slate-900 flex flex-col justify-between gap-1`}
          >
            <div className="fdl-label-meta flex items-center justify-between gap-1 text-[11px] border-b border-dashed border-slate-300 pb-0.5 leading-tight">
              <span className="font-mono font-bold text-slate-900">
                {st.cupIndexLabel}
                {st.pagerNumber ? ` • #${st.pagerNumber}` : ''}
              </span>
              <span className="font-medium text-slate-700 truncate">{st.tableName}</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                {st.timeStr}
              </span>
            </div>
            <div className="flex-1 flex flex-col justify-center min-w-0">
              <div className="fdl-label-title text-xs font-bold text-slate-900 leading-snug line-clamp-2">
                {st.title} ({st.size})
              </div>
              <div className="fdl-label-meta text-[11px] font-semibold text-slate-800 leading-snug mt-0.5">
                {st.sugarIceLine}
              </div>
              {st.toppingsText && (
                <div className="fdl-label-meta text-[11px] text-slate-800 leading-snug">
                  + {st.toppingsText}
                </div>
              )}
              {st.note && (
                <div className="fdl-label-meta text-[11px] italic text-slate-700 leading-snug">
                  * {st.note}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // 0C. PHIẾU ĐỔI HÀNG (EXG-)
  if (resolvedType === 'exchange_receipt') {
    const exDoc = docData || srcDoc || {};
    const retItems = Array.isArray(exDoc.returnedItems) ? exDoc.returnedItems : [];
    const newItems = Array.isArray(exDoc.newItems) ? exDoc.newItems : [];
    const retTotal =
      exDoc.returnedTotal !== undefined
        ? Number(exDoc.returnedTotal) || 0
        : retItems.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
    const newTotal =
      exDoc.newTotal !== undefined
        ? Number(exDoc.newTotal) || 0
        : newItems.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
    const diff = Number(exDoc.priceDifference ?? (newTotal - retTotal));
    const custName = exDoc.customerName || order?.customerName || 'Khách lẻ';
    const custPhone = exDoc.customerPhone || order?.customerPhone || '';
    const refOrderId = exDoc.orderId || order?.id || '';

    return (
      <div className="text-xs space-y-3">
        {renderSoftHeader(DOC_TITLES.exchange_receipt, '', exDoc.id || 'EXG-000001')}

        <div className="space-y-1 text-[11px] pb-2 border-b border-dashed border-slate-300">
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Mã phiếu đổi:</span>
            <span className="font-mono font-bold text-slate-900">{exDoc.id || 'EXG-000001'}</span>
          </div>
          {refOrderId && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Đơn hàng gốc:</span>
              <span className="font-mono font-semibold text-slate-900">{refOrderId}</span>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Thời gian:</span>
            <span className="tabular-nums text-slate-900">{formattedTime}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Khách hàng:</span>
            <span className="font-semibold text-slate-900">
              {custName}
              {custPhone ? ` (${custPhone})` : ''}
            </span>
          </div>
          {exDoc.reason && (
            <div>
              <span className="text-slate-600">Lý do đổi hàng: </span>
              <span className="text-slate-900">{exDoc.reason}</span>
            </div>
          )}
        </div>

        <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-2 text-[11px]">
          <div className="font-bold text-slate-900">1. Hàng khách trả lại ({formatVnd(retTotal)})</div>
          {retItems.length === 0 ? (
            <div className="text-slate-600">(Không có sản phẩm trả lại)</div>
          ) : (
            retItems.map((it, idx) => (
              <div key={`ret-${idx}`} className="flex justify-between gap-2">
                <span className="text-slate-900">
                  - {it.name}
                  {it.variantName ? ` (${it.variantName})` : ''} ({it.qty} × {formatVnd(it.price)})
                </span>
                <span className="font-semibold tabular-nums shrink-0">
                  {formatVnd((Number(it.qty) || 0) * (Number(it.price) || 0))}
                </span>
              </div>
            ))
          )}
        </div>

        <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-2 text-[11px]">
          <div className="font-bold text-slate-900">2. Hàng đổi mới ({formatVnd(newTotal)})</div>
          {newItems.length === 0 ? (
            <div className="text-slate-600">(Không có sản phẩm đổi mới)</div>
          ) : (
            newItems.map((it, idx) => (
              <div key={`new-${idx}`} className="flex justify-between gap-2">
                <span className="text-slate-900">
                  + {it.name}
                  {it.variantName ? ` (${it.variantName})` : ''} ({it.qty} × {formatVnd(it.price)})
                </span>
                <span className="font-semibold tabular-nums shrink-0">
                  {formatVnd((Number(it.qty) || 0) * (Number(it.price) || 0))}
                </span>
              </div>
            ))
          )}
        </div>

        <div className="space-y-1 text-xs">
          <div className="flex justify-between items-center font-bold py-1.5 border-y border-slate-800 tabular-nums">
            <span>
              {diff > 0 ? 'KHÁCH BÙ THÊM' : diff < 0 ? 'HOÀN LẠI KHÁCH' : 'CHÊNH LỆCH (ĐỔI NGANG)'}
            </span>
            <span className="text-sm">
              {diff > 0 ? `+${formatVnd(diff)}` : diff < 0 ? `-${formatVnd(Math.abs(diff))}` : '0đ'}
            </span>
          </div>
          {diff !== 0 && (
            <div className="flex justify-between text-[11px] text-slate-700">
              <span>Hình thức thanh toán:</span>
              <span className="font-semibold text-slate-900">{formatPayLabel(exDoc)}</span>
            </div>
          )}
        </div>

        {renderFooter()}
      </div>
    );
  }

  // 0D. TAG TÚI ĐỒ GIẶT (LND-)
  if (resolvedType === 'laundry_tag') {
    const tagId = srcDoc.id || srcDoc.tagCode || 'LND-000001';
    const kg = Number(srcDoc.weightKg ?? srcDoc.laundryWeightKg) || 0;
    const pcs = Number(srcDoc.pieceCount ?? srcDoc.qty) || 0;
    const qtyParts = [kg > 0 ? `${kg} kg` : '', pcs > 0 ? `${pcs} cái` : ''].filter(Boolean);
    const returnDue = [srcDoc.returnTime, formatDateOnlyVn(srcDoc.returnDate)].filter(Boolean).join(' ');
    const tagQr = buildQrSvgDataUrl(`${tagId}|${srcDoc.customerName || ''}|${returnDue}`, { size: 72, margin: 1 });
    const stickerCls =
      safePaper === '35x25'
        ? 'w-[205px] min-h-[146px]'
        : safePaper === '40x30'
        ? 'w-[220px] min-h-[165px]'
        : 'w-[265px] min-h-[159px]';

    return (
      <div className="fdl-label-list flex flex-col items-center gap-3">
        <div
          className={`fdl-label-sticker ${stickerCls} bg-white border border-slate-300 rounded-md p-2.5 text-slate-900 flex flex-col justify-between gap-1`}
        >
          <div className="fdl-label-meta flex items-center justify-between gap-1.5 border-b border-dashed border-slate-300 pb-1 text-[11px]">
            <span className="font-mono font-bold text-slate-900">{tagId}</span>
            <span className="font-semibold text-slate-700 truncate">{meta.shopName}</span>
          </div>
          <div className="flex items-center justify-between gap-2 py-0.5">
            <div className="min-w-0 space-y-0.5">
              <div className="fdl-label-title text-xs font-bold text-slate-900 truncate">
                {srcDoc.customerName || 'Khách giặt ủi'}
              </div>
              {srcDoc.customerPhone && (
                <div className="fdl-label-meta text-[11px] font-mono text-slate-700">{srcDoc.customerPhone}</div>
              )}
              <div className="fdl-label-meta text-[11px] font-semibold text-slate-900 tabular-nums">
                {qtyParts.length > 0 ? qtyParts.join(' • ') : '1 túi đồ'}
              </div>
              {returnDue && (
                <div className="fdl-label-meta text-[11px] font-bold text-slate-900 tabular-nums">
                  Hẹn trả: {returnDue}
                </div>
              )}
            </div>
            <img src={tagQr} alt={`QR ${tagId}`} className="w-12 h-12 shrink-0" />
          </div>
          {(srcDoc.conditionNotes || srcDoc.note) && (
            <div className="fdl-label-meta text-[11px] italic text-slate-700 border-t border-dashed border-slate-200 pt-0.5 truncate">
              * {srcDoc.conditionNotes || srcDoc.note}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 0E. TEM HƯỚNG DẪN LIỀU DÙNG
  if (resolvedType === 'dosage_label') {
    const dosageRows =
      Array.isArray(srcDoc.dosageItems) && srcDoc.dosageItems.length > 0
        ? srcDoc.dosageItems
        : Array.isArray(srcDoc.items) && srcDoc.items.length > 0
        ? srcDoc.items
        : srcDoc.name || srcDoc.medicineName
        ? [srcDoc]
        : [];
    if (dosageRows.length === 0) {
      return (
        <div className="py-8 text-center text-xs text-slate-600">
          Chưa có thuốc để in tem hướng dẫn liều dùng.
        </div>
      );
    }
    const stickerCls =
      safePaper === '35x25'
        ? 'w-[205px] min-h-[146px]'
        : safePaper === '40x30'
        ? 'w-[220px] min-h-[165px]'
        : 'w-[265px] min-h-[159px]';

    return (
      <div className="fdl-label-list flex flex-col items-center gap-3">
        {dosageRows.map((dItem, idx) => {
          const medName = dItem?.name || dItem?.medicineName || 'Thuốc điều trị';
          const sang = dItem?.morning ?? dItem?.sang ?? '—';
          const trua = dItem?.noon ?? dItem?.trua ?? '—';
          const chieu = dItem?.afternoon ?? dItem?.chieu ?? '—';
          const toi = dItem?.evening ?? dItem?.toi ?? '—';
          const mealNote =
            dItem?.dosageNote || dItem?.mealTiming || dItem?.note || srcDoc.dosageNote || 'Uống sau ăn';
          return (
            <div
              key={`dosage-${idx}`}
              className={`fdl-label-sticker ${stickerCls} bg-white border border-slate-300 rounded-md p-2.5 text-slate-900 flex flex-col justify-between gap-1`}
            >
              <div className="fdl-label-meta flex items-center justify-between gap-1 border-b border-dashed border-slate-300 pb-0.5 text-[11px]">
                <span className="font-bold text-slate-900 truncate">{meta.shopName}</span>
                {srcDoc.customerName && (
                  <span className="font-medium text-slate-700 truncate">{srcDoc.customerName}</span>
                )}
              </div>
              <div className="fdl-label-title text-xs font-bold text-slate-900 leading-snug line-clamp-2">
                {medName}
              </div>
              <div className="grid grid-cols-4 gap-1 border border-slate-300 rounded text-center text-[11px] py-1">
                <div>
                  <div className="text-slate-600">Sáng</div>
                  <div className="font-bold tabular-nums">{sang}</div>
                </div>
                <div>
                  <div className="text-slate-600">Trưa</div>
                  <div className="font-bold tabular-nums">{trua}</div>
                </div>
                <div>
                  <div className="text-slate-600">Chiều</div>
                  <div className="font-bold tabular-nums">{chieu}</div>
                </div>
                <div>
                  <div className="text-slate-600">Tối</div>
                  <div className="font-bold tabular-nums">{toi}</div>
                </div>
              </div>
              <div className="fdl-label-meta text-[11px] font-semibold text-slate-900 truncate">
                Ghi chú: {mealNote}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // 0F. GIẤY ĐẢM BẢO VÀNG / TRANG SỨC
  if (resolvedType === 'gold_guarantee') {
    const gItems = Array.isArray(srcDoc.items) && srcDoc.items.length > 0 ? srcDoc.items : [srcDoc];
    const defaultBuyback = srcDoc.buybackPct ?? 70;
    const totalGoldAmount =
      srcDoc.total !== undefined
        ? Number(srcDoc.total) || 0
        : gItems.reduce((s, it) => s + (Number(it?.price) || 0) * (Number(it?.qty) || 1), 0);

    return (
      <div className="text-xs space-y-3">
        {renderSoftHeader(DOC_TITLES.gold_guarantee, 'Phiếu cam kết chất lượng & thu đổi', srcDoc.id)}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] pb-2.5 border-b border-dashed border-slate-300">
          <div>
            <span className="text-slate-600">Khách hàng: </span>
            <span className="font-semibold text-slate-900">{srcDoc.customerName || 'Quý khách'}</span>
          </div>
          {srcDoc.customerPhone && (
            <div>
              <span className="text-slate-600">Số điện thoại: </span>
              <span className="font-mono font-semibold text-slate-900">{srcDoc.customerPhone}</span>
            </div>
          )}
          <div>
            <span className="text-slate-600">Ngày bán: </span>
            <span className="tabular-nums text-slate-900">{formattedTime}</span>
          </div>
          <div>
            <span className="text-slate-600">Mã chứng từ: </span>
            <span className="font-mono font-semibold text-slate-900">{srcDoc.id || '-'}</span>
          </div>
        </div>

        <table className="w-full text-[11px] border-collapse border border-slate-300">
          <thead>
            <tr className="border-b border-slate-300 bg-slate-50 text-slate-700">
              <th className="py-1.5 px-2 text-left font-semibold">Sản phẩm</th>
              <th className="py-1.5 px-1.5 text-center font-semibold">Tuổi vàng</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">Trọng lượng</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">Tiền công</th>
              <th className="py-1.5 px-2 text-right font-semibold">% Thu mua</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {gItems.map((it, idx) => {
              const chi = Number(it?.goldWeightChi) || 0;
              const gram =
                Number(it?.goldWeightGram) ||
                (chi > 0 ? Math.round(chi * 3.75 * 100) / 100 : 0);
              const craftAmt = Math.max(0, Number(it?.craftFee ?? srcDoc.craftFee) || 0);
              const purity = it?.goldPurity || srcDoc.goldPurity || '9999';
              const buyback = it?.buybackPct ?? defaultBuyback;
              return (
                <tr key={`gold-${idx}`}>
                  <td className="py-1.5 px-2 font-semibold text-slate-900">
                    {it?.name || it?.productName || 'Trang sức vàng'}
                  </td>
                  <td className="py-1.5 px-1.5 text-center font-semibold text-slate-900">{purity}</td>
                  <td className="py-1.5 px-1.5 text-right tabular-nums">
                    {chi > 0 ? `${chi} chỉ` : ''}
                    {chi > 0 && gram > 0 ? ' / ' : ''}
                    {gram > 0 ? `${gram}g` : chi <= 0 ? '—' : ''}
                  </td>
                  <td className="py-1.5 px-1.5 text-right tabular-nums">{formatVnd(craftAmt)}</td>
                  <td className="py-1.5 px-2 text-right font-bold tabular-nums">{buyback}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {totalGoldAmount > 0 && (
          <div className="flex justify-between items-center text-xs font-bold py-1.5 border-y border-slate-800 tabular-nums">
            <span>TỔNG GIÁ TRỊ GIAO DỊCH</span>
            <span>{formatVnd(totalGoldAmount)}</span>
          </div>
        )}

        <div className="text-[11px] text-slate-700 leading-relaxed space-y-0.5">
          <div>
            <span className="font-semibold text-slate-900">Quy định thu mua lại: </span>
            {srcDoc.buybackRule ||
              `Cửa hàng cam kết đúng tuổi vàng ghi trên phiếu. Thu mua lại theo tỷ lệ ${defaultBuyback}% tiền công/giá trị quy định hoặc đổi mẫu mới khi mang kèm Giấy đảm bảo.`}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 pt-3 text-center text-[11px] text-slate-700">
          <div>
            <div className="font-semibold text-slate-900">Đại diện tiệm vàng</div>
            <div className="h-10" />
          </div>
          <div>
            <div className="font-semibold text-slate-900">Khách hàng</div>
            <div className="h-10" />
          </div>
        </div>
        {renderFooter()}
      </div>
    );
  }

  // 0G. TEM KIỆN HÀNG KÝ GỬI (WB-)
  if (resolvedType === 'waybill_label') {
    const wbId = srcDoc.id || 'WB-000001';
    const totalPkg = Math.max(1, Math.min(50, Math.floor(Number(srcDoc.packageCount) || 1)));
    const routeText = srcDoc.destination || srcDoc.routeName || 'Chưa rõ tuyến';
    const codAmt = Number(srcDoc.codAmount) || 0;
    const stickerCls =
      safePaper === '35x25'
        ? 'w-[205px] min-h-[146px]'
        : safePaper === '40x30'
        ? 'w-[220px] min-h-[165px]'
        : 'w-[265px] min-h-[159px]';

    return (
      <div className="fdl-label-list flex flex-col items-center gap-3">
        {Array.from({ length: totalPkg }).map((_, idx) => {
          const qrData = buildQrSvgDataUrl(`${wbId}|${idx + 1}/${totalPkg}|${routeText}`, {
            size: 72,
            margin: 1,
          });
          return (
            <div
              key={`wb-${idx}`}
              className={`fdl-label-sticker ${stickerCls} bg-white border border-slate-300 rounded-md p-2.5 text-slate-900 flex flex-col justify-between gap-1`}
            >
              <div className="fdl-label-meta flex items-center justify-between gap-1.5 border-b border-dashed border-slate-300 pb-0.5 text-[11px]">
                <span className="font-mono font-bold text-slate-900">{wbId}</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  Kiện {idx + 1}/{totalPkg}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-0.5">
                <div className="min-w-0 space-y-0.5">
                  <div className="fdl-label-title text-xs font-bold text-slate-900 truncate">
                    Tuyến: {routeText}
                  </div>
                  <div className="fdl-label-meta text-[11px] font-semibold text-slate-900 truncate">
                    Nhận: {srcDoc.receiverName || srcDoc.receiverPhone || 'Khách nhận'}
                  </div>
                  {srcDoc.receiverPhone && (
                    <div className="fdl-label-meta text-[11px] font-mono text-slate-700">
                      {srcDoc.receiverPhone}
                    </div>
                  )}
                  <div className="fdl-label-meta text-[11px] font-bold text-slate-900 tabular-nums">
                    Thu hộ: {codAmt > 0 ? formatVnd(codAmt) : '0đ'}
                  </div>
                </div>
                <img src={qrData} alt={`QR ${wbId}`} className="w-12 h-12 shrink-0" />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // 0. TEM NHÃN / TEM LY (50x30 / 40x30)
  if (resolvedType === 'label') {
    const labels = enrichOrderLabels(srcDoc, expandOrderItemsToLabels(srcDoc));
    const is40x30 = safePaper === '40x30';
    const stickerSizeCls = is40x30 ? 'w-[220px] min-h-[165px]' : 'w-[265px] min-h-[159px]';

    if (labels.length === 0) {
      return (
        <div className="py-8 text-center text-xs text-slate-600">
          Chưa có sản phẩm trong đơn hàng để tạo tem nhãn.
        </div>
      );
    }

    return (
      <div className="fdl-label-list flex flex-col items-center gap-3">
        {labels.map((lbl) => {
          const varParts = lbl.variantLabel ? [lbl.variantLabel] : [lbl.size, lbl.color].filter(Boolean);
          const modifierParts = Array.from(new Set([...varParts, lbl.sugar, lbl.ice].filter(Boolean)));
          const hasFnbModifiers = Boolean(lbl.sugar || lbl.ice || lbl.toppings);
          const orderHead =
            lbl.sttLabel && lbl.orderId && lbl.sttLabel !== lbl.orderId
              ? `${lbl.sttLabel} • ${lbl.orderId}`
              : lbl.sttLabel || lbl.orderId || '#1';
          const hsdFormatted = lbl.expiryDate ? formatDateOnlyVn(lbl.expiryDate) : '';
          const showRetailFooter = !hasFnbModifiers || Boolean(hsdFormatted);

          return (
            <div
              key={`${lbl.index}-${lbl.sku || lbl.name}`}
              className={`fdl-label-sticker ${stickerSizeCls} bg-white border border-slate-300 rounded-md p-2.5 shadow-2xs text-slate-900 flex flex-col justify-between gap-1`}
            >
              <div>
                <div className="fdl-label-meta flex items-center justify-between gap-1.5 text-[11px] leading-tight">
                  <span className="font-mono font-bold text-slate-900 truncate">{orderHead}</span>
                  <span className="font-mono font-bold text-slate-900 shrink-0 tabular-nums">
                    {lbl.index}/{lbl.totalLabels}
                  </span>
                </div>
                <div className="fdl-label-meta flex items-center justify-between gap-1.5 text-[11px] text-slate-700 border-b border-dashed border-slate-300 pb-1 mt-0.5 leading-tight">
                  <span className="truncate font-medium">
                    {meta.shopName}
                    {lbl.channelOrTable ? ` • ${lbl.channelOrTable}` : ''}
                  </span>
                  {lbl.timeLabel && (
                    <span className="shrink-0 tabular-nums font-medium">{lbl.timeLabel}</span>
                  )}
                </div>
              </div>

              <div className="flex-1 flex flex-col justify-center py-0.5 min-w-0">
                <div className="fdl-label-title text-xs font-bold text-slate-900 leading-snug line-clamp-2">
                  {lbl.name}
                </div>
                {modifierParts.length > 0 && (
                  <div className="fdl-label-meta text-[11px] font-semibold text-slate-900 leading-snug mt-0.5">
                    {modifierParts.join(' • ')}
                  </div>
                )}
                {lbl.toppings && (
                  <div className="fdl-label-meta text-[11px] text-slate-800 leading-snug">
                    + {lbl.toppings}
                  </div>
                )}
                {lbl.note && (
                  <div className="fdl-label-meta text-[11px] italic text-slate-700 leading-snug">
                    * {lbl.note}
                  </div>
                )}
              </div>

              {showRetailFooter && (
                <div className="fdl-label-meta flex items-center justify-between gap-1.5 border-t border-dashed border-slate-200 pt-1 text-[11px] leading-tight">
                  {!hasFnbModifiers ? (
                    <>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {lbl.price > 0 ? formatVnd(lbl.price) : ''}
                      </span>
                      <span className="font-mono text-slate-700 truncate">
                        {[
                          lbl.sku ? `Mã: ${lbl.sku}` : '',
                          hsdFormatted ? `HSD: ${hsdFormatted}` : '',
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </span>
                    </>
                  ) : (
                    <span className="text-slate-700 tabular-nums">
                      HSD: {hsdFormatted}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // 1. PHIẾU GIAO HÀNG
  if (resolvedType === 'delivery') {
    const items = Array.isArray(srcDoc.items) ? srcDoc.items : [];
    const totalQty = items.reduce((s, it) => s + (Number(it.qty) || 0), 0);
    const deliveryCashier =
      srcDoc.cashierName !== undefined
        ? srcDoc.cashierName
        : srcDoc.staffName !== undefined
        ? srcDoc.staffName
        : meta.ownerTitle;
    return (
      <div className="space-y-3 text-xs">
        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-dashed border-slate-300">
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900">
              {srcDoc.courierName || srcDoc.carrier || 'PHIẾU GIAO HÀNG'}
            </div>
            <div className="text-[11px] font-light text-slate-700 mt-0.5">
              CN/Shop: {branchNameDisplay} &bull; Máy: {terminalId}
            </div>
            <div className="text-[11px] font-light text-slate-700 tabular-nums">
              Ngày: {formattedTime}
              {deliveryCashier ? ` • Thu ngân: ${deliveryCashier}` : ''}
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-xs font-bold text-slate-900">
              {srcDoc.trackingCode || srcDoc.id || 'GH-000001'}
            </div>
            {srcDoc.platformOrderId && (
              <div className="font-mono text-[11px] text-slate-600">
                Sàn: {srcDoc.platformOrderId}
              </div>
            )}
          </div>
        </div>

        <div className="py-1.5 px-2.5 border-2 border-slate-900 text-center bg-white">
          <div className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
            {serviceModeLabel}
            {tableDisplay ? ` • ${tableDisplay}` : ''}
            {pagerDisplay ? ` • Thẻ #${pagerDisplay}` : ''}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 pb-2.5 border-b border-dashed border-slate-300">
          <div>
            <div className="text-[11px] font-semibold text-slate-600">Từ (Người gửi):</div>
            <div className="font-semibold text-slate-900">
              {meta.shopName} {meta.shopPhone ? `• ${meta.shopPhone}` : ''}
            </div>
            {meta.shopAddress && (
              <div className="text-[11px] font-light text-slate-700">{meta.shopAddress}</div>
            )}
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-600">Đến (Người nhận):</div>
            <div className="font-semibold text-slate-900 text-sm">
              {srcDoc.customerName || 'Khách nhận hàng'}{' '}
              {srcDoc.customerPhone ? `• ${srcDoc.customerPhone}` : ''}
            </div>
            <div className="text-[11px] text-slate-800 mt-0.5">
              {srcDoc.shippingAddress || srcDoc.deliveryAddress || 'Chưa cập nhật địa chỉ giao hàng'}
            </div>
          </div>
        </div>

        <div className="pb-2.5 border-b border-dashed border-slate-300">
          <div className="text-[11px] font-semibold text-slate-600 mb-1">
            Danh sách đóng gói ({totalQty} {meta.itemUnit}):
          </div>
          <div className="space-y-1">
            {items.map((it, idx) => (
              <div key={idx} className="flex items-start justify-between gap-2 text-[11px]">
                <span className="font-medium text-slate-900">
                  {idx + 1}. {it.name}
                  {it.note ? ` (${it.note})` : ''}
                </span>
                <span className="font-bold shrink-0">x{it.qty}</span>
              </div>
            ))}
          </div>
          {srcDoc.note && (
            <div className="mt-1.5 text-[11px] italic text-slate-700 border-l-2 border-slate-300 pl-2">
              Lưu ý đóng gói: {srcDoc.note}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-1">
          <div>
            <div className="text-[11px] font-semibold text-slate-600">Tiền thu hộ (COD)</div>
            <div className="text-base font-bold text-slate-900 tabular-nums">
              {srcDoc.paymentMethod === 'cod'
                ? formatVnd(srcDoc.total)
                : '0đ (Không thu hộ)'}
            </div>
          </div>
          <div className="text-right text-[11px] text-slate-600">
            <div>
              Mã đơn: <span className="font-mono font-semibold text-slate-900">{srcDoc.id || '-'}</span>
            </div>
            <div className="mt-2">Chữ ký người nhận</div>
          </div>
        </div>
        {renderTicketBlock()}
        {renderGiftCardBlock()}
        {renderSessionPackageBlock()}
        {renderLoyaltyBlock()}
        {renderFooter()}
      </div>
    );
  }

  // 2. PHIẾU NHẬP HÀNG
  if (resolvedType === 'stock_in') {
    const stockItems = normalizeStockItems(srcDoc, meta.itemUnit);
    const totalQty = stockItems.reduce((s, it) => s + (Number(it.qty) || 0), 0);
    const totalAmount =
      srcDoc.totalAmount !== undefined
        ? Number(srcDoc.totalAmount) || 0
        : srcDoc.total !== undefined
        ? Number(srcDoc.total) || 0
        : stockItems.reduce((s, it) => s + (Number(it.total) || 0), 0);
    const paidAmount = srcDoc.paidAmount !== undefined ? Number(srcDoc.paidAmount) || 0 : totalAmount;
    const debtAmount =
      srcDoc.debtAmount !== undefined
        ? Number(srcDoc.debtAmount) || 0
        : Math.max(0, totalAmount - paidAmount);
    const stockTitle =
      srcDoc.slipType === 'SAN_XUAT'
        ? 'PHIẾU SẢN XUẤT / ĐÓNG GÓI'
        : srcDoc.slipType === 'XUAT'
        ? 'PHIẾU XUẤT KHO'
        : srcDoc.slipType === 'KIEM_KE'
        ? 'PHIẾU KIỂM KÊ KHO'
        : DOC_TITLES.stock_in;

    return (
      <div className="text-xs space-y-3">
        {renderSoftHeader(stockTitle, '', srcDoc.id || srcDoc.code || 'STK-000001')}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] pb-2.5 border-b border-dashed border-slate-300">
          <div>
            <span className="text-slate-600">Nhà cung cấp: </span>
            <span className="font-semibold text-slate-900">
              {srcDoc.supplierName || srcDoc.supplier || 'Nhà cung cấp lẻ'}
            </span>
          </div>
          <div>
            <span className="text-slate-600">Kho hàng: </span>
            <span className="font-semibold text-slate-900">
              {srcDoc.warehouseName || 'Kho chính'}
            </span>
          </div>
          {srcDoc.supplierPhone && (
            <div>
              <span className="text-slate-600">SĐT NCC: </span>
              <span className="font-medium text-slate-900">{srcDoc.supplierPhone}</span>
            </div>
          )}
          {(() => {
            const stockStaffDisplay =
              srcDoc.staffName !== undefined
                ? srcDoc.staffName
                : srcDoc.cashierName !== undefined
                ? srcDoc.cashierName
                : meta.ownerTitle;
            return stockStaffDisplay ? (
              <div>
                <span className="text-slate-600">Người lập: </span>
                <span className="font-medium text-slate-900">{stockStaffDisplay}</span>
              </div>
            ) : null;
          })()}
          {srcDoc.note && (
            <div className="sm:col-span-2">
              <span className="text-slate-600">Ghi chú: </span>
              <span className="text-slate-800">{srcDoc.note}</span>
            </div>
          )}
        </div>

        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="border-b border-slate-300 text-slate-700">
              <th className="py-1.5 px-1 text-left font-semibold">Mặt hàng</th>
              <th className="py-1.5 px-1 text-right font-semibold">SL</th>
              <th className="py-1.5 px-1 text-right font-semibold">Đơn giá</th>
              <th className="py-1.5 px-1 text-right font-semibold">Thành tiền</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {stockItems.map((it, idx) => (
              <tr key={idx}>
                <td className="py-1.5 px-1 font-medium text-slate-900">{it.name}</td>
                <td className="py-1.5 px-1 text-right tabular-nums">
                  {it.qty} {it.unit}
                </td>
                <td className="py-1.5 px-1 text-right tabular-nums">{formatVnd(it.unitCost)}</td>
                <td className="py-1.5 px-1 text-right font-semibold tabular-nums">
                  {formatVnd(it.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="space-y-1 pt-2 border-t border-dashed border-slate-300 text-[11px]">
          <div className="flex justify-between tabular-nums">
            <span className="text-slate-600">Tổng số lượng:</span>
            <span className="font-semibold text-slate-900">{totalQty}</span>
          </div>
          <div className="flex justify-between text-xs font-bold text-slate-900 pt-1 border-t border-slate-200 tabular-nums">
            <span>TỔNG TIỀN HÀNG</span>
            <span>{formatVnd(totalAmount)}</span>
          </div>
          <div className="text-[11px] italic text-slate-700">
            Bằng chữ: <span className="font-medium text-slate-900">{numberToVietnameseWords(totalAmount)}</span>
          </div>
          {srcDoc.paidAmount !== undefined && (
            <div className="flex justify-between text-slate-700 tabular-nums">
              <span>Đã thanh toán:</span>
              <span>{formatVnd(paidAmount)}</span>
            </div>
          )}
          {debtAmount > 0 && (
            <div className="flex justify-between text-rose-700 font-semibold tabular-nums">
              <span>Còn nợ NCC:</span>
              <span>{formatVnd(debtAmount)}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4 pt-4 text-center text-[11px] text-slate-700">
          <div>
            <div className="font-semibold text-slate-900">Người lập phiếu</div>
            <div className="font-light text-slate-600">(Ký, họ tên)</div>
            <div className="h-12" />
          </div>
          <div>
            <div className="font-semibold text-slate-900">Nhà cung cấp</div>
            <div className="font-light text-slate-600">(Ký, họ tên)</div>
            <div className="h-12" />
          </div>
        </div>
        {renderFooter()}
      </div>
    );
  }

  // 3. PHIẾU THU / PHIẾU CHI
  if (resolvedType === 'cash_in' || resolvedType === 'cash_out') {
    const isCashOut = resolvedType === 'cash_out';
    const amount = Math.max(0, Number(srcDoc.amount ?? srcDoc.total ?? 0));
    const personLabel = isCashOut ? 'Người nhận tiền' : 'Người nộp tiền';
    const personVal =
      srcDoc.receiverName ||
      srcDoc.payerName ||
      srcDoc.partnerName ||
      srcDoc.partner ||
      srcDoc.customerName ||
      srcDoc.supplierName ||
      'Khách hàng / Đối tác';
    const cashPhone = srcDoc.customerPhone || srcDoc.phone || srcDoc.partnerPhone || '';
    const reasonLabel = isCashOut ? 'Lý do chi' : 'Lý do thu';
    const reasonVal =
      srcDoc.reason ||
      srcDoc.title ||
      srcDoc.description ||
      srcDoc.note ||
      srcDoc.category ||
      (isCashOut ? 'Chi hoạt động cửa hàng' : 'Thu tiền bán hàng / công nợ');

    return (
      <div className="text-xs space-y-3">
        {renderSoftHeader(
          isCashOut ? DOC_TITLES.cash_out : DOC_TITLES.cash_in,
          '',
          srcDoc.id || 'TXN-000001'
        )}

        <div className="text-center text-[11px] italic text-slate-700">
          Ngày {dateParts.dd} Tháng {dateParts.mm} Năm {dateParts.yyyy}
        </div>

        <div className="space-y-2 text-xs py-2 border-y border-dashed border-slate-300">
          <div className="flex justify-between gap-2">
            <span className="text-slate-600 shrink-0">Mã phiếu:</span>
            <span className="font-mono font-semibold text-slate-900">
              {srcDoc.id || 'TXN-000001'}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-600 shrink-0">{personLabel}:</span>
            <span className="font-semibold text-slate-900 text-right">{personVal}</span>
          </div>
          {cashPhone && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-600 shrink-0">Điện thoại:</span>
              <span className="text-slate-900">{cashPhone}</span>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span className="text-slate-600 shrink-0">{reasonLabel}:</span>
            <span className="text-slate-900 text-right">{reasonVal}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-600 shrink-0">Hình thức:</span>
            <span className="text-slate-900">{formatPayLabel(srcDoc)}</span>
          </div>
          <div className="flex justify-between items-center gap-2 pt-1.5 border-t border-slate-200">
            <span className="font-bold text-slate-900">Số tiền:</span>
            <span className="text-base font-bold text-slate-900 tabular-nums">
              {formatVnd(amount)}
            </span>
          </div>
          <div className="text-[11px] leading-relaxed text-slate-800">
            <span className="text-slate-600">Viết bằng chữ: </span>
            <span className="font-semibold italic text-slate-900">
              {numberToVietnameseWords(amount)}
            </span>
          </div>
        </div>

        <div className={`grid ${safePaper === 'K58' ? 'grid-cols-1 gap-4' : 'grid-cols-3 gap-2'} pt-3 text-center text-[11px] text-slate-700`}>
          <div>
            <div className="font-semibold text-slate-900">Người lập phiếu</div>
            <div className="font-light text-slate-600">(Ký, họ tên)</div>
            <div className="h-12" />
          </div>
          <div>
            <div className="font-semibold text-slate-900">{personLabel}</div>
            <div className="font-light text-slate-600">(Ký, họ tên)</div>
            <div className="h-12" />
          </div>
          <div>
            <div className="font-semibold text-slate-900">Thủ quỹ</div>
            <div className="font-light text-slate-600">(Ký, họ tên)</div>
            <div className="h-12" />
          </div>
        </div>
        {renderFooter()}
      </div>
    );
  }

  // 4. PHIẾU BẢO HÀNH
  if (resolvedType === 'warranty') {
    const items = Array.isArray(srcDoc.items) ? srcDoc.items : [];
    const productSummary =
      srcDoc.productName ||
      items.map((it) => `${it.name}${it.qty > 1 ? ` (x${it.qty})` : ''}`).join(', ') ||
      'Sản phẩm / Thiết bị';
    const itemSerials = items
      .flatMap((it) => (Array.isArray(it.selectedSerials) ? it.selectedSerials : []))
      .filter(Boolean);
    const warrantySerial = srcDoc.serialNumber || srcDoc.serialNo || srcDoc.imei || itemSerials.join(', ');
    const maxItemWarrantyMonths = items.reduce(
      (maxM, it) => Math.max(maxM, Number(it.warrantyMonths) || 0),
      0
    );
    const resolvedWarrantyMonths = Number(srcDoc.warrantyMonths) || maxItemWarrantyMonths;
    const warrantyPeriod = resolvedWarrantyMonths
      ? `${resolvedWarrantyMonths} tháng`
      : srcDoc.warrantyPeriod || '12 tháng';
    const itemExpiryRaw = items.find((it) => it.warrantyExpiresAt)?.warrantyExpiresAt || '';
    const warrantyExpiry =
      srcDoc.expiryDateStr ||
      srcDoc.warrantyExpiry ||
      (itemExpiryRaw ? formatDateOnlyVn(itemExpiryRaw) : '');
    const warrantyTerms =
      srcDoc.condition ||
      srcDoc.warrantyTerms ||
      srcDoc.note ||
      'Bảo hành lỗi kỹ thuật từ nhà sản xuất / cửa hàng trong thời gian quy định. Vui lòng đọc SĐT hoặc mang theo phiếu khi đến bảo hành.';
    const warrantyPhone = srcDoc.customerPhone || srcDoc.phone || '';
    return (
      <div className="text-xs space-y-3">
        {renderSoftHeader(DOC_TITLES.warranty, '', srcDoc.id || 'WRT-000001')}

        <div className="space-y-1.5 text-[11px] pb-2.5 border-b border-dashed border-slate-300">
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Mã phiếu:</span>
            <span className="font-mono font-semibold text-slate-900">
              {srcDoc.id || 'WRT-000001'}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Ngày cấp:</span>
            <span className="tabular-nums text-slate-900">{formattedTime}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Khách hàng:</span>
            <span className="font-semibold text-slate-900">
              {srcDoc.customerName || 'Khách hàng'}
            </span>
          </div>
          {warrantyPhone && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">SĐT khách hàng:</span>
              <span className="font-mono font-semibold text-slate-900">
                {warrantyPhone}
              </span>
            </div>
          )}
        </div>

        <div className="space-y-1.5 text-[11px] pb-2.5 border-b border-dashed border-slate-300">
          <div>
            <span className="text-slate-600">Sản phẩm bảo hành: </span>
            <span className="font-semibold text-slate-900">{productSummary}</span>
          </div>
          {warrantySerial && (
            <div>
              <span className="text-slate-600">Serial / IMEI: </span>
              <span className="font-mono font-semibold text-slate-900">
                {warrantySerial}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Thời hạn bảo hành:</span>
            <span className="font-semibold text-slate-900">{warrantyPeriod}</span>
          </div>
          {warrantyExpiry && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Hết hạn ngày:</span>
              <span className="font-semibold text-slate-900">{warrantyExpiry}</span>
            </div>
          )}
        </div>

        <div className="text-[11px] text-slate-700 leading-relaxed">
          <span className="font-semibold text-slate-900">Điều kiện bảo hành: </span>
          {warrantyTerms}
        </div>

        <div className="grid grid-cols-2 gap-4 pt-3 text-center text-[11px] text-slate-700">
          <div>
            <div className="font-semibold text-slate-900">Đại diện cửa hàng</div>
            <div className="h-10" />
          </div>
          <div>
            <div className="font-semibold text-slate-900">Khách hàng</div>
            <div className="h-10" />
          </div>
        </div>
        {renderFooter()}
      </div>
    );
  }

  // 5. PHIẾU TRẢ / HOÀN HÀNG
  if (resolvedType === 'return') {
    const { items, totalQty, total } = computeOrderNumbers(srcDoc);
    return (
      <div className="text-xs space-y-3">
        {renderSoftHeader(DOC_TITLES.return, '', srcDoc.id || 'RET-000001')}

        <div className="space-y-1 text-[11px] pb-2 border-b border-dashed border-slate-300">
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Mã phiếu trả:</span>
            <span className="font-mono font-semibold text-slate-900">
              {srcDoc.id || 'RET-000001'}
            </span>
          </div>
          {srcDoc.originalOrderId && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Đơn hàng gốc:</span>
              <span className="font-mono text-slate-900">{srcDoc.originalOrderId}</span>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Thời gian:</span>
            <span className="tabular-nums text-slate-900">{formattedTime}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Khách hàng:</span>
            <span className="font-semibold text-slate-900">
              {srcDoc.customerName || 'Khách lẻ'}
              {srcDoc.customerPhone ? ` (${srcDoc.customerPhone})` : ''}
            </span>
          </div>
          {(srcDoc.returnReason || srcDoc.note) && (
            <div>
              <span className="text-slate-600">Lý do hoàn trả: </span>
              <span className="text-slate-900">{srcDoc.returnReason || srcDoc.note}</span>
            </div>
          )}
        </div>

        <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-2 text-[11px]">
          {items.map((it, idx) => {
            const lineTotal = Math.max(
              0,
              (Number(it.qty) || 0) * (Number(it.price) || 0) - (Number(it.itemDiscount) || 0)
            );
            return (
              <div key={it.id || idx} className="flex justify-between gap-2">
                <span className="text-slate-900">
                  {idx + 1}. {it.name} ({it.qty} × {formatVnd(it.price)})
                </span>
                <span className="font-semibold tabular-nums shrink-0">{formatVnd(lineTotal)}</span>
              </div>
            );
          })}
        </div>

        <div className="space-y-1 text-[11px]">
          <div className="flex justify-between tabular-nums">
            <span className="text-slate-600">Tổng số lượng trả:</span>
            <span className="font-semibold text-slate-900">
              {totalQty} {meta.itemUnit}
            </span>
          </div>
          <div className="flex justify-between text-xs font-bold text-slate-900 pt-1 border-t border-slate-200 tabular-nums">
            <span>TỔNG TIỀN HOÀN TRẢ</span>
            <span>{formatVnd(total)}</span>
          </div>
          <div className="text-[11px] italic text-slate-700">
            Bằng chữ: <span className="font-medium text-slate-900">{numberToVietnameseWords(total)}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 pt-3 text-center text-[11px] text-slate-700">
          <div>
            <div className="font-semibold text-slate-900">Người lập phiếu</div>
            <div className="h-10" />
          </div>
          <div>
            <div className="font-semibold text-slate-900">Khách hàng</div>
            <div className="h-10" />
          </div>
        </div>
        {renderFooter()}
      </div>
    );
  }

  // 6 & 7. HÓA ĐƠN THANH TOÁN & PHIẾU TẠM TÍNH
  const isProvisional = resolvedType === 'provisional';
  const receiptLayout = (() => {
    const raw =
      workspace?.printConfig?.receiptLayout ||
      workspace?.receiptLayout ||
      (typeof localStorage !== 'undefined' ? localStorage.getItem('fdl_pos_receipt_layout') : '') ||
      'tabular';
    return ['tabular', 'compact', 'ticket'].includes(raw) ? raw : 'tabular';
  })();
  const { items, totalQty, subtotal, discount, surcharge, total } = computeOrderNumbers(srcDoc);
  const cashGiven = Number(srcDoc.cashGiven) || 0;
  const cashChange =
    srcDoc.cashChange !== undefined
      ? Number(srcDoc.cashChange) || 0
      : cashGiven > 0
      ? Math.max(0, cashGiven - total)
      : 0;

  const depositApplied = Math.max(0, Number(srcDoc.depositApplied) || 0);
  const qrAmount =
    srcDoc.paymentMethod === 'split'
      ? Math.max(0, Number(srcDoc.splitQrAmount) || 0)
      : Math.max(0, total - depositApplied);
  const shouldShowQr =
    srcDoc.showQr !== false &&
    (srcDoc.paymentMethod === 'vietqr' ||
      srcDoc.paymentMethod === 'qr' ||
      srcDoc.paymentMethod === 'split' ||
      isProvisional) &&
    qrAmount > 0 &&
    workspace?.bankBin &&
    workspace?.accountNo;

  const cashierDisplay =
    srcDoc.cashierName !== undefined
      ? srcDoc.cashierName
      : srcDoc.staffName !== undefined
      ? srcDoc.staffName
      : meta.ownerTitle;

  const qrUrl = shouldShowQr
    ? buildVietQrUrl({
        bankBin: workspace.bankBin,
        accountNo: workspace.accountNo,
        accountName: workspace.accountName,
        amount: qrAmount,
        addInfo: srcDoc.id,
      }).replace('-compact2.png', '-qr_only.png')
    : '';

  return (
    <>
      {renderSoftHeader(
        isProvisional ? DOC_TITLES.provisional : DOC_TITLES.sales_receipt,
        isProvisional ? 'Chưa thu tiền • Đưa khách kiểm tra' : '',
        srcDoc.id
      )}

      <div className="mb-2 py-1.5 px-2.5 border-2 border-slate-900 text-center bg-white">
        <div className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
          {serviceModeLabel}
          {tableDisplay ? ` • ${tableDisplay}` : ''}
          {pagerDisplay ? ` • Thẻ #${pagerDisplay}` : ''}
        </div>
      </div>

      {isLargePaper && (
        <div className="mb-3 pb-2 border-b border-dashed border-slate-300 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800">
          <div>
            CN/Shop: <span className="font-semibold text-slate-900">{branchNameDisplay}</span> &bull; Máy:{' '}
            <span className="font-mono font-semibold text-slate-900">{terminalId}</span>
          </div>
          <div className="tabular-nums">
            Ngày: <span className="font-semibold text-slate-900">{formattedTime}</span>
            {cashierDisplay ? (
              <>
                {' '}&bull; Thu ngân: <span className="font-semibold text-slate-900">{cashierDisplay}</span>
              </>
            ) : null}
          </div>
        </div>
      )}

      {!isLargePaper && receiptLayout === 'ticket' && (
        <div className="mb-2 py-1.5 px-2 border border-slate-400 text-center space-y-0.5">
          <div className="text-base font-extrabold font-mono text-slate-900 leading-tight">
            #{String(srcDoc.id || '').replace(/^POS-/, '') || srcDoc.id}
          </div>
          <div className="text-[11px] text-slate-700">
            CN/Shop: {branchNameDisplay} &bull; Máy: <span className="font-mono">{terminalId}</span>
          </div>
          <div className="text-[11px] text-slate-700 tabular-nums">
            Ngày: {formattedTime} {cashierDisplay ? `• Thu ngân: ${cashierDisplay}` : ''}
          </div>
        </div>
      )}

      {!isLargePaper && receiptLayout !== 'ticket' && (
        <div className="pb-2 mb-2 border-b border-dashed border-slate-400 text-[11px] text-slate-800 space-y-0.5 text-left">
          <div>
            <span className="text-slate-600">Mã HĐ:</span>{' '}
            <span className="font-mono font-semibold text-slate-900 break-all">{srcDoc.id}</span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="min-w-0">
              <span className="text-slate-600">CN/Shop:</span>{' '}
              <span className="font-semibold text-slate-900">{branchNameDisplay}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="text-slate-600">Máy:</span>{' '}
              <span className="font-mono font-semibold text-slate-900">{terminalId}</span>
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span>
              <span className="text-slate-600">Ngày:</span>{' '}
              <span className="text-slate-900">{formattedTime}</span>
            </span>
            <span className="text-right">
              <span className="text-slate-600">Thu ngân:</span>{' '}
              <span className="font-semibold text-slate-900">{cashierDisplay || 'Thu ngân'}</span>
            </span>
          </div>
          <div>
            <span className="text-slate-600">KH:</span>{' '}
            <span className="font-medium text-slate-900">{srcDoc.customerName || 'Khách lẻ'}</span>
          </div>
        </div>
      )}

      {(srcDoc.customerName || srcDoc.customerPhone || srcDoc.note) && (
        <div
          className={
            isLargePaper
              ? 'text-xs border-y border-slate-200 py-2 mb-4 space-y-0.5'
              : 'text-[11px] text-slate-700 pb-2 mb-2 border-b border-dashed border-slate-300 space-y-0.5'
          }
        >
          {(srcDoc.customerName || srcDoc.customerPhone) && (
            <div>
              <span className="font-semibold text-slate-900">Khách hàng:</span>{' '}
              {srcDoc.customerName || 'Khách lẻ'}
              {srcDoc.customerPhone ? ` (${srcDoc.customerPhone})` : ''}
            </div>
          )}
          {srcDoc.vehiclePlate && (
            <div className="font-mono">
              <span className="font-sans font-semibold text-slate-900">Biển số xe:</span>{' '}
              {srcDoc.vehiclePlate}
              {srcDoc.vehicleModel ? ` (${srcDoc.vehicleModel})` : ''}
              {Number(srcDoc.vehicleOdoKm) > 0 ? ` • ODO: ${Number(srcDoc.vehicleOdoKm).toLocaleString('vi-VN')} km` : ''}
            </div>
          )}
          {srcDoc.note && (
            <div>
              <span className="font-semibold text-slate-900">Ghi chú:</span> {srcDoc.note}
            </div>
          )}
        </div>
      )}

      {isLargePaper ? (
        <table className="w-full text-xs border-collapse mb-4">
          <thead>
            <tr className="border-y border-slate-300 bg-slate-50 text-slate-700">
              <th className="py-2 px-2 text-left font-semibold w-10">STT</th>
              <th className="py-2 px-2 text-left font-semibold">Tên hàng / Dịch vụ</th>
              <th className="py-2 px-2 text-right font-semibold w-14">SL</th>
              <th className="py-2 px-2 text-right font-semibold w-24">Đơn giá</th>
              <th className="py-2 px-2 text-right font-semibold w-28">Thành tiền</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.map((it, idx) => {
              const lineTotal = Math.max(
                0,
                Math.round((Number(it.qty) || 0) * (Number(it.price) || 0)) - (Number(it.itemDiscount) || 0)
              );
              const craftAmt = Math.max(0, Number(it.craftFee) || 0);
              const goldOnlyUnit = craftAmt > 0 && Number(it.price) >= craftAmt ? Number(it.price) - craftAmt : 0;
              return (
                <tr key={it.id || idx}>
                  <td className="py-2 px-2 text-slate-600 tabular-nums">{idx + 1}</td>
                  <td className="py-2 px-2">
                    <div className="font-semibold text-slate-900">{it.name}</div>
                    {formatItemVariantLabel(it) && !String(it.name || '').includes(formatItemVariantLabel(it)) && (
                      <div className="text-[11px] font-medium text-slate-700">
                        Size / Màu: {formatItemVariantLabel(it)}
                      </div>
                    )}
                    {(it.goldPurity || Number(it.goldWeightChi) > 0 || craftAmt > 0) && (
                      <div className="text-[11px] font-medium text-slate-700 tabular-nums">
                        {[
                          it.goldPurity ? `Tuổi vàng: ${it.goldPurity}` : '',
                          Number(it.goldWeightChi) > 0 ? `Trọng lượng: ${it.goldWeightChi} chỉ` : '',
                          goldOnlyUnit > 0 ? `Tiền vàng: ${formatVnd(goldOnlyUnit)}` : '',
                          craftAmt > 0 ? `Tiền công: ${formatVnd(craftAmt)}` : '',
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </div>
                    )}
                    {Number(it.laundryWeightKg) > 0 && (
                      <div className="text-[11px] text-slate-700 tabular-nums">
                        Cân nặng: {it.laundryWeightKg} kg
                      </div>
                    )}
                    {Array.isArray(it.selectedSerials) && it.selectedSerials.length > 0 && (
                      <div className="text-[11px] font-mono text-slate-700">
                        Serial / IMEI: {it.selectedSerials.join(', ')}
                      </div>
                    )}
                    {(Number(it.warrantyMonths) > 0 || it.warrantyExpiresAt) && (
                      <div className="text-[11px] text-slate-600">
                        Bảo hành {Number(it.warrantyMonths) || 0} tháng
                        {it.warrantyExpiresAt ? ` (hết hạn ${formatDateOnlyVn(it.warrantyExpiresAt)})` : ''}
                      </div>
                    )}
                    {it.note && <div className="text-[11px] text-slate-600 italic">* {it.note}</div>}
                    {Number(it.itemDiscount) > 0 && (
                      <div className="text-[11px] text-rose-600">
                        Giảm giá: -{formatVnd(it.itemDiscount)}
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums">{it.qty}</td>
                  <td className="py-2 px-2 text-right tabular-nums">{formatVnd(it.price)}</td>
                  <td className="py-2 px-2 text-right font-semibold tabular-nums">
                    {lineTotal === 0 ? 'Tặng / 0đ' : formatVnd(lineTotal)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : receiptLayout === 'compact' ? (
        <div className="border-b border-dashed border-slate-300 pb-2 mb-2 text-xs">
          <div className="flex justify-between text-[11px] font-semibold text-slate-600 border-b border-dotted border-slate-300 pb-1 mb-1.5">
            <span>Mặt hàng (SL × Đ.giá)</span>
            <span>Thành tiền</span>
          </div>
          <div className="space-y-1.5">
            {items.map((it, idx) => {
              const lineTotal = Math.max(
                0,
                Math.round((Number(it.qty) || 0) * (Number(it.price) || 0)) - (Number(it.itemDiscount) || 0)
              );
              const craftAmt = Math.max(0, Number(it.craftFee) || 0);
              return (
                <div key={it.id || idx} className="flex justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-slate-900">
                      {idx + 1}. {it.name}
                    </div>
                    {formatItemVariantLabel(it) && !String(it.name || '').includes(formatItemVariantLabel(it)) && (
                      <div className="text-[11px] font-medium text-slate-700 pl-2">
                        Size / Màu: {formatItemVariantLabel(it)}
                      </div>
                    )}
                    {(it.goldPurity || Number(it.goldWeightChi) > 0 || craftAmt > 0) && (
                      <div className="text-[11px] text-slate-700 pl-2 tabular-nums">
                        {[
                          it.goldPurity ? `Vàng ${it.goldPurity}` : '',
                          Number(it.goldWeightChi) > 0 ? `${it.goldWeightChi} chỉ` : '',
                          craftAmt > 0 ? `Công: ${formatVnd(craftAmt)}` : '',
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </div>
                    )}
                    {Number(it.laundryWeightKg) > 0 && (
                      <div className="text-[11px] text-slate-700 pl-2 tabular-nums">
                        Cân: {it.laundryWeightKg} kg
                      </div>
                    )}
                    {Array.isArray(it.selectedSerials) && it.selectedSerials.length > 0 && (
                      <div className="text-[11px] font-mono text-slate-700 pl-2">
                        SN: {it.selectedSerials.join(', ')}
                      </div>
                    )}
                    {(Number(it.warrantyMonths) > 0 || it.warrantyExpiresAt) && (
                      <div className="text-[11px] text-slate-600 pl-2">
                        BH {Number(it.warrantyMonths) || 0}T{it.warrantyExpiresAt ? ` (đến ${formatDateOnlyVn(it.warrantyExpiresAt)})` : ''}
                      </div>
                    )}
                    {it.note && <div className="text-[11px] text-slate-600 pl-2">- {it.note}</div>}
                    <div className="text-[11px] text-slate-600 tabular-nums pl-3">
                      {it.qty} × {formatVnd(it.price)}
                      {Number(it.itemDiscount) > 0 ? ` (-${formatVnd(it.itemDiscount)})` : ''}
                    </div>
                  </div>
                  <div className="font-semibold whitespace-nowrap tabular-nums">
                    {formatVnd(lineTotal)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mb-2">
          <table className="w-full text-[11px] border-collapse border border-slate-700 text-slate-900">
            <thead>
              <tr className="border-b border-slate-700 font-bold">
                <th className="py-1 px-1 text-center border-r border-slate-700 w-7">STT</th>
                <th className="py-1 px-1.5 text-left border-r border-slate-700">Tên món</th>
                <th className="py-1 px-1 text-center border-r border-slate-700 w-7">SL</th>
                <th className="py-1 px-1 text-right border-r border-slate-700 w-14">Đ.giá</th>
                <th className="py-1 px-1 text-right w-16">T.tiền</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, idx) => {
                const lineTotal = Math.max(
                  0,
                  Math.round((Number(it.qty) || 0) * (Number(it.price) || 0)) - (Number(it.itemDiscount) || 0)
                );
                const craftAmt = Math.max(0, Number(it.craftFee) || 0);
                return (
                  <tr key={it.id || idx} className="border-b border-slate-300 align-top">
                    <td className="py-1 px-1 text-center border-r border-slate-700 tabular-nums">{idx + 1}</td>
                    <td className="py-1 px-1.5 border-r border-slate-700">
                      <div className="font-semibold leading-snug">{it.name}</div>
                      {formatItemVariantLabel(it) && !String(it.name || '').includes(formatItemVariantLabel(it)) && (
                        <div className="text-[11px] text-slate-800 pl-1.5 leading-snug">
                          Size / Màu: {formatItemVariantLabel(it)}
                        </div>
                      )}
                      {(it.goldPurity || Number(it.goldWeightChi) > 0 || craftAmt > 0) && (
                        <div className="text-[11px] text-slate-800 pl-1.5 leading-snug tabular-nums">
                          {[
                            it.goldPurity ? `Vàng ${it.goldPurity}` : '',
                            Number(it.goldWeightChi) > 0 ? `${it.goldWeightChi} chỉ` : '',
                            craftAmt > 0 ? `Công ${formatVnd(craftAmt)}` : '',
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </div>
                      )}
                      {Number(it.laundryWeightKg) > 0 && (
                        <div className="text-[11px] text-slate-800 pl-1.5 leading-snug tabular-nums">
                          Cân: {it.laundryWeightKg} kg
                        </div>
                      )}
                      {Array.isArray(it.selectedSerials) && it.selectedSerials.length > 0 && (
                        <div className="text-[11px] font-mono text-slate-800 pl-1.5 leading-snug">
                          SN: {it.selectedSerials.join(', ')}
                        </div>
                      )}
                      {(Number(it.warrantyMonths) > 0 || it.warrantyExpiresAt) && (
                        <div className="text-[11px] text-slate-700 pl-1.5 leading-snug">
                          BH {Number(it.warrantyMonths) || 0}T{it.warrantyExpiresAt ? ` (${formatDateOnlyVn(it.warrantyExpiresAt)})` : ''}
                        </div>
                      )}
                      {it.note && (
                        <div className="text-[11px] text-slate-700 pl-1.5 leading-snug">- {it.note}</div>
                      )}
                      {Number(it.itemDiscount) > 0 && (
                        <div className="text-[11px] text-slate-700 pl-1.5 tabular-nums">
                          - Giảm: {formatVnd(it.itemDiscount)}
                        </div>
                      )}
                    </td>
                    <td className="py-1 px-1 text-center border-r border-slate-700 tabular-nums">{it.qty}</td>
                    <td className="py-1 px-1 text-right border-r border-slate-700 tabular-nums">
                      {Number(it.price || 0).toLocaleString('vi-VN')}
                    </td>
                    <td className="py-1 px-1 text-right font-semibold tabular-nums whitespace-nowrap">
                      {lineTotal.toLocaleString('vi-VN')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex justify-between text-[11px] font-medium text-slate-800 pt-1.5 pb-1 border-b border-dashed border-slate-400 tabular-nums">
            <span>Tổng số món:</span>
            <span className="font-semibold">{totalQty} {meta.itemUnit}</span>
          </div>
        </div>
      )}

      {/* Khối tổng kết luôn đủ 4 dòng chuẩn: Tổng SL, Tổng tạm tính, Giảm giá, TỔNG THANH TOÁN */}
      <div
        className={`space-y-1 text-xs mb-3 ${
          isLargePaper ? 'ml-auto max-w-sm border-t border-slate-300 pt-2.5' : ''
        }`}
      >
        <div className="flex justify-between text-[11px] text-slate-700 tabular-nums">
          <span>Tổng số lượng:</span>
          <span className="font-semibold text-slate-900">
            {totalQty} {meta.itemUnit}
          </span>
        </div>
        <div className="flex justify-between text-[11px] text-slate-700 tabular-nums">
          <span>Tổng tạm tính:</span>
          <span className="font-medium text-slate-900">{formatVnd(subtotal)}</span>
        </div>
        <div className="flex justify-between text-[11px] text-slate-700 tabular-nums">
          <span>Giảm giá:</span>
          <span className="text-slate-900">
            {discount > 0 ? `-${formatVnd(discount)}` : '0đ'}
          </span>
        </div>
        {surcharge > 0 && (
          <div className="flex justify-between text-[11px] text-slate-700 tabular-nums">
            <span>Phụ thu / Phí ship:</span>
            <span>+{formatVnd(surcharge)}</span>
          </div>
        )}
        <div className="flex justify-between items-center text-sm font-bold py-2 my-1.5 border-y border-slate-800 tabular-nums">
          <span>TỔNG THANH TOÁN</span>
          <span className="text-base">{formatVnd(total)}</span>
        </div>
        {isLargePaper && (
          <div className="text-[11px] italic text-slate-700 pb-1">
            Bằng chữ:{' '}
            <span className="font-semibold text-slate-900">
              {numberToVietnameseWords(total)}
            </span>
          </div>
        )}
        <div className="flex justify-between text-[11px] text-slate-700 pt-0.5">
          <span>{isProvisional ? 'Trạng thái:' : 'Thanh toán:'}</span>
          <span className="font-semibold text-right text-slate-900">
            {isProvisional ? 'Chưa thu tiền' : formatPayLabel(srcDoc)}
          </span>
        </div>
        {srcDoc.paymentMethod === 'split' && (
          <div className="text-[11px] text-slate-600 text-right tabular-nums">
            TM: {formatVnd(srcDoc.splitCashAmount)} • QR: {formatVnd(srcDoc.splitQrAmount)}
          </div>
        )}
        {cashGiven > 0 && (
          <>
            <div className="flex justify-between text-[11px] text-slate-700 tabular-nums">
              <span>Khách đưa:</span>
              <span>{formatVnd(cashGiven)}</span>
            </div>
            <div className="flex justify-between text-[11px] font-semibold text-slate-900 tabular-nums">
              <span>Tiền thừa trả khách:</span>
              <span>{formatVnd(cashChange)}</span>
            </div>
          </>
        )}
      </div>

      {renderTicketBlock()}
      {renderUtilityMeterBlock()}
      {renderGiftCardBlock()}
      {renderSessionPackageBlock()}
      {renderLoyaltyBlock()}

      {qrUrl && (
        <div className="flex flex-col items-center my-2 pt-3 border-t border-dashed border-slate-300">
          <div className="p-1.5 rounded-xl border border-slate-200 bg-white">
            <img
              src={qrUrl}
              alt="VietQR"
              className={safePaper === 'K80' ? 'w-44 h-44 object-contain' : 'w-36 h-36 object-contain'}
            />
          </div>
          <div className="text-[11px] text-slate-700 text-center mt-2 space-y-0.5">
            {bankLabel && (
              <div>
                Ngân hàng: <span className="font-semibold text-slate-900">{bankLabel}</span>
              </div>
            )}
            <div>
              STK: <span className="font-mono font-bold text-slate-900">{workspace.accountNo}</span>
            </div>
            {workspace.accountName && (
              <div>
                Chủ TK: <span className="font-semibold text-slate-900">{workspace.accountName}</span>
              </div>
            )}
            <div>
              Nội dung CK: <span className="font-mono font-bold text-slate-900">{srcDoc.id}</span> &bull;{' '}
              <span className="font-bold text-slate-900 tabular-nums">{formatVnd(qrAmount)}</span>
            </div>
          </div>
        </div>
      )}

      {renderFooter()}
    </>
  );
}

export const ESC_POS_CASH_DRAWER_KICK_BYTES = [0x1b, 0x70, 0x00, 0x19, 0xfa];
export const ESC_POS_CASH_DRAWER_KICK = '\x1b\x70\x00\x19\xfa';

export function shouldKickCashDrawer(order, workspace, docType = 'sales_receipt') {
  if (docType !== 'sales_receipt') return false;
  if (!order) return false;
  let enabled = false;
  if (workspace?.printConfig?.openCashDrawerOnCash !== undefined) {
    enabled = Boolean(workspace.printConfig.openCashDrawerOnCash);
  } else if (workspace?.openCashDrawerOnCash !== undefined) {
    enabled = Boolean(workspace.openCashDrawerOnCash);
  } else {
    try {
      enabled =
        typeof localStorage !== 'undefined' &&
        localStorage.getItem('fdl_pos_open_cash_drawer') === '1';
    } catch {
      enabled = false;
    }
  }
  if (!enabled) return false;
  const pm = String(order.paymentMethod || '').trim().toLowerCase();
  return pm === 'cash' || (pm === 'split' && Number(order.splitCashAmount) > 0);
}

export function buildRawBtBase64(escPosText, kickDrawerOrOpts = false) {
  const kickDrawer =
    typeof kickDrawerOrOpts === 'object' && kickDrawerOrOpts !== null
      ? Boolean(kickDrawerOrOpts.kickDrawer)
      : Boolean(kickDrawerOrOpts);
  const textBytes = new TextEncoder().encode(String(escPosText || ''));
  const totalLen = textBytes.length + (kickDrawer ? ESC_POS_CASH_DRAWER_KICK_BYTES.length : 0);
  const allBytes = new Uint8Array(totalLen);
  allBytes.set(textBytes, 0);
  if (kickDrawer) {
    allBytes.set(ESC_POS_CASH_DRAWER_KICK_BYTES, textBytes.length);
  }
  let bin = '';
  for (let i = 0; i < allBytes.length; i += 1) {
    bin += String.fromCharCode(allBytes[i]);
  }
  return btoa(bin);
}

export function buildRawBtPayload(txt, kickDrawerOrOpts = false) {
  return `rawbt:base64,${buildRawBtBase64(txt, kickDrawerOrOpts)}`;
}

export default function ReceiptModal({
  open = true,
  order,
  docType,
  docData,
  paperSize: initialPaperSize,
  autoPrintOnOpen = false,
  workspace,
  catalogs,
  shopBrand,
  preset,
  onSavePaperSize,
  onClose,
}) {
  const effectivePreset = useMemo(() => {
    const indRaw = preset?.l2Id || preset?.id || workspace?.industryId || workspace?.industry;
    const resolved = indRaw ? resolveIndustryPreset(indRaw) : null;
    if (preset && typeof preset === 'object') {
      return { ...(resolved || {}), ...preset };
    }
    return resolved;
  }, [preset, workspace?.industryId, workspace?.industry]);

  const isCupStickerIndustry =
    effectivePreset?.l1Id === 'retail_fnb' ||
    effectivePreset?.indCode === 'IND-482910' ||
    effectivePreset?.id === 'retail_fnb' ||
    workspace?.industryId === 'retail_fnb';

  const hasShippingInfo = Boolean(
    order &&
      (order.orderMode === 'delivery' ||
        order.shippingAddress ||
        order.deliveryAddress ||
        order.carrier ||
        order.courierName ||
        order.trackingCode ||
        (order.shippingStatus && !['none', 'completed'].includes(order.shippingStatus)))
  );
  const rawResolvedType = resolvePrintDocType(docType, order, docData);
  const isMedicalIndustry = isMedicalPharmacyIndustry(effectivePreset || workspace);
  const defaultResolvedType =
    rawResolvedType === 'dosage_label' && !isMedicalIndustry
      ? isCupStickerIndustry
        ? 'cup_sticker'
        : 'sales_receipt'
      : rawResolvedType;
  const [activeDocType, setActiveDocType] = useState(defaultResolvedType);

  useEffect(() => {
    setActiveDocType(defaultResolvedType);
  }, [defaultResolvedType]);

  const configuredPaperSize = useMemo(() => {
    if (LABEL_DOC_TYPES.has(activeDocType)) {
      const labelOverride = isLabelPaperSize(initialPaperSize) ? initialPaperSize : '';
      if (labelOverride) return labelOverride;
      const fromWs =
        workspace?.printPaperSizesByType?.[activeDocType] ||
        workspace?.printConfig?.printPaperSizesByType?.[activeDocType] ||
        '';
      if (isLabelPaperSize(fromWs)) return String(fromWs).trim().toLowerCase();
      if (activeDocType === 'cup_sticker') return '35x25';
      const resolved = resolvePaperSizeForDocType('label', workspace, labelOverride);
      return isLabelPaperSize(resolved) ? resolved : '50x30';
    }
    const nonLabelOverride = isLabelPaperSize(initialPaperSize) ? '' : initialPaperSize;
    if (nonLabelOverride) return nonLabelOverride;
    if (activeDocType === 'gold_guarantee') {
      return (
        workspace?.printPaperSizesByType?.gold_guarantee ||
        workspace?.printConfig?.printPaperSizesByType?.gold_guarantee ||
        'A5'
      );
    }
    const resolved = resolvePaperSizeForDocType(activeDocType, workspace, nonLabelOverride);
    return isLabelPaperSize(resolved)
      ? resolvePaperSizeForDocType(activeDocType, workspace, '')
      : resolved;
  }, [
    activeDocType,
    initialPaperSize,
    workspace?.printPaperSizesByType?.[activeDocType],
    workspace?.printConfig?.printPaperSizesByType?.[activeDocType],
    workspace?.printPaperSize,
    workspace?.printConfig?.paperSize,
  ]);

  const [paperSize, setPaperSize] = useState(configuredPaperSize);

  useEffect(() => {
    setPaperSize(configuredPaperSize);
  }, [configuredPaperSize]);

  const thermalBold = useMemo(() => {
    if (shopBrand?.thermalBold !== undefined) return Boolean(shopBrand.thermalBold);
    if (workspace?.printConfig?.thermalBold !== undefined) {
      return Boolean(workspace.printConfig.thermalBold);
    }
    try {
      const v = localStorage.getItem('fdl_pos_thermal_bw');
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  }, [shopBrand?.thermalBold, workspace?.printConfig?.thermalBold]);

  const [copied, setCopied] = useState(false);
  const autoPrintedRef = useRef('');
  const autoPrintDocKey = String(
    order?.id || docData?.id || (order || docData ? '__auto__' : '')
  );

  useEffect(() => {
    if (open === false || (!order && !docData)) {
      autoPrintedRef.current = '';
      return undefined;
    }
    if (!autoPrintOnOpen || !autoPrintDocKey) return undefined;
    if (autoPrintedRef.current === autoPrintDocKey) return undefined;
    autoPrintedRef.current = autoPrintDocKey;
    const timer = setTimeout(() => {
      try {
        window.print();
      } catch {}
    }, 180);
    return () => clearTimeout(timer);
  }, [open, autoPrintOnOpen, autoPrintDocKey, order, docData]);

  const meta = useMemo(
    () => resolveShopMeta(shopBrand, workspace, effectivePreset),
    [shopBrand, workspace, effectivePreset]
  );

  if (open === false || (!order && !docData)) return null;

  const isLabelMode = LABEL_DOC_TYPES.has(activeDocType);
  const isLargePaper = paperSize === 'A4' || paperSize === 'A5';
  const paperOptions = isLabelMode
    ? LABEL_PAPER_OPTIONS
    : activeDocType === 'delivery' || activeDocType === 'gold_guarantee'
    ? ['K80', 'A6', 'A5', 'A4']
    : ['K58', 'K80', 'A5', 'A4'];

  const showQuickDocToggle =
    Boolean(order) &&
    ['sales_receipt', 'provisional', 'delivery', 'cup_sticker'].includes(activeDocType) &&
    (hasShippingInfo || isCupStickerIndustry || activeDocType === 'cup_sticker');
  const receiptDocType =
    order?.isProvisional || docType === 'provisional' ? 'provisional' : 'sales_receipt';
  const receiptToggleLabel = receiptDocType === 'provisional' ? 'Phiếu tạm tính' : 'Hóa đơn';

  const handleCopyEscPos = () => {
    const chars =
      paperSize === '35x25'
        ? 22
        : paperSize === '40x30'
        ? 24
        : paperSize === '50x30' || paperSize === 'K58'
        ? 32
        : 42;
    const txt = buildEscPosText(order, workspace, meta.shopName, chars, {
      docType: activeDocType,
      docData,
      shopBrand,
      catalogs,
    });
    navigator.clipboard.writeText(txt).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const handleRawBt = () => {
    const chars =
      paperSize === '35x25'
        ? 22
        : paperSize === '40x30'
        ? 24
        : paperSize === '50x30' || paperSize === 'K58'
        ? 32
        : 42;
    const txt =
      buildEscPosText(order, workspace, meta.shopName, chars, {
        docType: activeDocType,
        docData,
        shopBrand,
        catalogs,
      }) + '\n\n\n';
    const kickDrawer = shouldKickCashDrawer(order, workspace, activeDocType);
    window.location.href = buildRawBtPayload(txt, kickDrawer);
  };

  const normalizedLblPaper = String(paperSize || '').trim().toLowerCase();
  const is35x25Label = normalizedLblPaper === '35x25';
  const is40x30Label = normalizedLblPaper === '40x30';
  const labelPageSize = is35x25Label ? '35mm 25mm' : is40x30Label ? '40mm 30mm' : '50mm 30mm';
  const labelWidth = is35x25Label ? '32mm' : is40x30Label ? '37mm' : '47mm';
  const labelHeight = is35x25Label ? '22mm' : '27mm';
  const labelPrintCss = `@page{size:${labelPageSize};margin:1.5mm;}body{background:#fff !important;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact;}#receipt-print-area{width:auto !important;max-width:none !important;border:none !important;box-shadow:none !important;border-radius:0 !important;padding:0 !important;margin:0 !important;background:transparent !important;}.fdl-label-list{display:block !important;gap:0 !important;}.fdl-label-sticker{width:${labelWidth};height:${labelHeight};max-width:none !important;min-height:0 !important;margin:0 !important;padding:1.5mm 2mm !important;border:none !important;border-radius:0 !important;box-shadow:none !important;page-break-after:always;break-after:page;overflow:hidden;box-sizing:border-box;font-size:8.5pt !important;line-height:1.2 !important;}.fdl-label-sticker:last-child{page-break-after:auto;break-after:auto;}.fdl-label-sticker .fdl-label-title{font-size:10pt !important;line-height:1.15 !important;}.fdl-label-sticker .fdl-label-meta{font-size:7.5pt !important;line-height:1.15 !important;}`;

  const handlePrintNewWindow = () => {
    const area = document.getElementById('receipt-print-area');
    if (!area) return window.print();
    const popupWidth = isLargePaper ? 820 : 440;
    const w = window.open('', '_blank', `width=${popupWidth},height=680`);
    if (!w) return window.print();
    const stylesHtml = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map((el) => el.outerHTML)
      .join('\n');
    const docId = order?.id || docData?.id || 'phieu-in';
    const printOrient = workspace?.printOrientationsByType?.[activeDocType] || 'portrait';
    const safePrintPaper = PAPER_WIDTHS[paperSize] ? paperSize : 'K80';
    const pageSizeCss = isLargePaper ? `size:${safePrintPaper} ${printOrient};` : '';
    const printStyleBlock = isLabelMode
      ? labelPrintCss
      : `@page{${pageSizeCss}margin:8mm;}body{background:#fff !important;margin:0;padding:12px;display:flex;justify-content:center;-webkit-print-color-adjust:exact;print-color-adjust:exact;}#receipt-print-area{box-shadow:none !important;border-radius:0 !important;}`;
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8" /><title>${docId}</title>${stylesHtml}<style>${printStyleBlock}</style></head><body>${area.outerHTML}</body></html>`
    );
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 350);
  };

  const drawerTitle = DRAWER_TITLES[activeDocType] || 'Phiếu in';

  return (
    <SideDrawer
      open={Boolean(order || docData)}
      onClose={onClose}
      title={drawerTitle}
      subtitle={`Khổ ${paperSize}${thermalBold ? ' • Nét đậm' : ''}`}
      widthClass={isLargePaper ? 'max-w-3xl' : 'max-w-lg'}
      footer={
        <div className="w-full flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyEscPos}
              className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5 text-slate-400" />
              <span>{copied ? 'Đã chép' : 'Chép mẫu in'}</span>
            </button>
            <button
              type="button"
              onClick={handleRawBt}
              title="In nhanh qua máy in nhiệt Bluetooth (RawBT)"
              className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Bluetooth className="w-3.5 h-3.5 text-blue-600" />
              <span>In Bluetooth</span>
            </button>
            <button
              type="button"
              onClick={handlePrintNewWindow}
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center"
              title="Mở cửa sổ in riêng"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{isLabelMode ? 'In tem' : 'In phiếu'}</span>
          </button>
        </div>
      }
    >
      {(showQuickDocToggle || !autoPrintOnOpen) && (
        <div className="-mx-5 -mt-5 px-5 py-2.5 border-b border-slate-100 bg-white flex items-center justify-between gap-2 flex-wrap">
          {showQuickDocToggle ? (
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 gap-0.5">
              {hasShippingInfo && (
                <button
                  type="button"
                  onClick={() => setActiveDocType('delivery')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                    activeDocType === 'delivery'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Phiếu gửi hàng
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveDocType(receiptDocType)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                  activeDocType === 'sales_receipt' || activeDocType === 'provisional'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {receiptToggleLabel}
              </button>
              {isCupStickerIndustry && (
                <button
                  type="button"
                  onClick={() => setActiveDocType('cup_sticker')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                    activeDocType === 'cup_sticker'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tem ly 35×25
                </button>
              )}
            </div>
          ) : (
            <div />
          )}

          {!autoPrintOnOpen && (
            <div className="w-24 shrink-0">
              <SaasSelect
                size="sm"
                value={paperSize}
                onChange={setPaperSize}
                options={paperOptions.map((sz) => ({ value: sz, label: `Khổ ${sz}` }))}
              />
            </div>
          )}
        </div>
      )}

      {isLabelMode && <style media="print">{labelPrintCss}</style>}

      {(!String(order?.trackingCode || '').trim() && order?.carrierPushStatus !== 'pushed') &&
        (order?.carrierPushStatus === 'failed' || Boolean(String(order?.carrierPushError || '').trim())) && (
        <div className="border-l-2 border-rose-600 pl-3 py-1.5 text-xs text-rose-700 my-2">
          Chưa đẩy được vận đơn: {order.carrierPushError || 'Đơn vị vận chuyển từ chối tạo vận đơn'}. Vào Đơn hàng &gt; Chi tiết đơn để sửa và đẩy lại.
        </div>
      )}

      <div className="-mx-5 -mb-5 bg-slate-50/80 p-5 flex justify-center min-h-full">
        <div
          id="receipt-print-area"
          className={
            isLabelMode
              ? `w-full ${PAPER_WIDTHS[paperSize] || PAPER_WIDTHS['50x30']} text-slate-900 ${
                  thermalBold ? 'font-medium contrast-125' : ''
                }`
              : `w-full ${PAPER_WIDTHS[paperSize] || PAPER_WIDTHS.K80} bg-white border border-slate-200/90 ${
                  isLargePaper || paperSize === 'A6' ? 'p-5 sm:p-6' : 'p-4 sm:p-5'
                } rounded-xl shadow-sm text-slate-900 ${
                  thermalBold ? 'font-medium contrast-125' : ''
                }`
          }
        >
          <DocumentPrintPreview
            docType={activeDocType}
            order={order}
            docData={docData}
            paperSize={paperSize}
            thermalBold={thermalBold}
            shopBrand={shopBrand}
            workspace={workspace}
            catalogs={catalogs}
            preset={effectivePreset}
          />
        </div>
      </div>
    </SideDrawer>
  );
}
