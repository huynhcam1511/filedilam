import * as XLSX from 'xlsx';
import { computeOrderDeliveryProgress, getBatchItemKey } from './inventoryLots.js';

const xlsxLib = XLSX?.utils ? XLSX : XLSX?.default;

export const VTP_SHEET_NAMES = [
  'Danh sách',
  'Thời gian hẹn lấy',
  'Tinh chat hang hoa',
  'Loai hang hoa',
  'Dịch vụ',
];

export const VTP_HEADERS = [
  'STT',
  'Mã đơn hàng ',
  'Tên người nhận (*)',
  'Số ĐT người nhận (*)',
  'Địa chỉ nhận (*)',
  'Tên hàng hóa (*)',
  'Số lượng',
  'Trọng lượng (gram)  (*)',
  'Giá trị hàng (VND) (*)',
  'Tiền thu hộ COD (VND)',
  'Loại hàng hóa (*)',
  'Tính chất hàng hóa đặc biệt',
  'Dịch vụ  (*)',
  'Dịch vụ cộng thêm ',
  'Thu tiền xem hàng',
  'Dài (cm)',
  'Rộng (cm)',
  'Cao (cm)',
  'Người trả cước',
  'Yêu cầu khác',
  'Thời gian hẹn lấy',
  'Thời gian giao',
];

export const VTP_SERVICE_LABELS = {
  SCN: 'SCN - Chuyển phát nhanh',
  STK: 'STK - Chuyển phát tiết kiệm',
  SCOD: 'SCOD - COD Liên tỉnh nhanh',
  ECOD: 'ECOD - COD Liên tỉnh tiết kiệm',
  SHT: 'SHT - Chuyển phát hỏa tốc',
  LCOD: 'LCOD - TMĐT tiết kiệm thỏa thuận',
  NCOD: 'NCOD - TMĐT nhanh thỏa thuận',
  PHS: 'PHS - Nội tỉnh tiết kiệm thỏa thuận',
  PTN: 'PTN - Nội tỉnh nhanh thỏa thuận',
  VCBO: 'VCBO - Chuyển phát đường bộ',
  VCBA: 'VCBA - Chuyển phát đường bay',
  VSL1: 'VSL1 - Cam kết sản lượng 01',
  VSL2: 'VSL2 - Cam kết sản lượng 02',
  VSL3: 'VSL3 - Cam kết sản lượng 03',
  VSL4: 'VSL4 - Flashsale Tết',
  VSL5: 'VSL5 - Cam kết sản lượng 05',
  VSL6: 'VSL6 - Cam kết sản lượng 06',
  VSL7: 'VSL7 - Cam kết sản lượng 07',
  VSL8: 'VSL8 - Cam kết sản lượng 08',
  VSL9: 'VSL9 - Flashsale thỏa thuận',
  VCN: 'VCN - CP nhanh thỏa thuận',
  VTK: 'VTK - CP tiết kiệm thỏa thuận',
  VHT: 'VHT - Hỏa tốc thỏa thuận',
  VHL: 'VHL - Chuyển phát hàng lạnh',
  BCN: 'BCN - Hàng nặng nhanh',
  BTK: 'BTK - Hàng nặng tiết kiệm',
  VDL: 'VDL - Vận chuyển đại lý',
};

export const VTP_SERVICE_OPTIONS = Object.entries(VTP_SERVICE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

const VTP_PICKUP_TIME_ROWS = [
  ['Thời gian hẹn lấy'],
  ['Hôm nay - Sáng (7h30 - 12h00)'],
  ['Hôm nay - Chiều (13h30 - 18h00)'],
  ['Hôm nay - Tối (18h30 - 21h00)'],
  ['Ngày mai - Cả ngày'],
  ['Ngày mai - Sáng (7h30 - 12h00)'],
  ['Ngày mai - Chiều (13h30 - 18h00)'],
  ['Ngày mai - Tối (18h30 - 21h00)'],
  ['Ngày kia - Cả ngày'],
  ['Ngày kia - Sáng (7h30 - 12h00)'],
  ['Ngày kia - Chiều (13h30 - 18h00)'],
  ['Ngày kia - Tối (18h30 - 21h00)'],
];

const VTP_CARGO_PROPERTY_ROWS = [
  ['Bưu kiện', 'Tài liệu'],
  ['Giá trị cao', 'Hóa đơn, Giấy chứng nhận'],
  ['Quá khổ', 'Giá trị cao'],
  ['Hàng lạnh', 'Hồ sơ thầu'],
  ['Dễ vỡ'],
  ['Chất lỏng'],
  ['Nguyên khối'],
  ['Từ tính, pin'],
];

const VTP_CARGO_TYPE_ROWS = [
  ['Loại hàng hóa'],
  ['Bưu kiện'],
  ['Tài liệu'],
];

const VTP_SERVICE_SHEET_ROWS = [
  [],
  ['PHS - Nội tỉnh tiết kiệm thỏa thuận', 'GBH-Bảo hiểm', 'GBH'],
  ['PTN - Nội tỉnh nhanh thỏa thuận', 'GDK-Đồng kiểm', 'GDK'],
  ['LCOD - TMĐT tiết kiệm thỏa thuận', '', 'GBH,GDK'],
  ['NCOD - TMĐT nhanh thỏa thuận', 'Nhận tại sân bay - Giao địa chỉ', 'GDC'],
  ['VCBO - Chuyển phát đường bộ', 'Nhận tại địa chỉ - Giao tại sân bay', 'NDC'],
  ['VCBA - Chuyển phát đường bay'],
  ['VSL1 - Cam kết sản lượng 01'],
  ['VSL2 - Cam kết sản lượng 02'],
  ['VSL3 - Cam kết sản lượng 03'],
  ['VSL4 - Flashsale Tết'],
  ['VSL5 - Cam kết sản lượng 05'],
  ['VSL6 - Cam kết sản lượng 06'],
  ['VSL7 - Cam kết sản lượng 07'],
  ['VSL8 - Cam kết sản lượng 08'],
  ['VSL9 - Flashsale thỏa thuận'],
  ['VCN - CP nhanh thỏa thuận'],
  ['VTK - CP tiết kiệm thỏa thuận'],
  ['VHT - Hỏa tốc thỏa thuận'],
  ['VHL - Chuyển phát hàng lạnh'],
  ['SCOD - COD Liên tỉnh nhanh'],
  ['ECOD - COD Liên tỉnh tiết kiệm'],
  ['SHT - Chuyển phát hỏa tốc'],
  ['SCN - Chuyển phát nhanh'],
  ['STK - Chuyển phát tiết kiệm'],
  ['BCN - Hàng nặng nhanh'],
  ['BTK - Hàng nặng tiết kiệm'],
  ['VDL - Vận chuyển đại lý'],
];

const VTP_MAIN_COLS = [
  { wch: 8.7 },
  { wch: 16.1 },
  { wch: 15.9 },
  { wch: 11.9 },
  { wch: 34.7 },
  { wch: 11.9 },
  { wch: 6.4 },
  { wch: 8.9 },
  { wch: 9.7 },
  { wch: 10 },
  { wch: 14.4 },
  { wch: 16.7 },
  { wch: 15 },
  { wch: 11.3 },
  { wch: 7.4 },
  { wch: 6.9 },
  { wch: 6.7 },
  { wch: 7.3 },
  { wch: 10.9 },
  { wch: 10.7 },
  { wch: 23.4 },
  { wch: 14.1 },
];

export const DEFAULT_CARRIER_OPTIONS = [
  { id: 'vtp', label: 'Viettel Post', posCarrierName: 'Viettel Post', exportFormat: 'vtp_22' },
  { id: 'ghn_light', label: 'Giao Hàng Nhanh (GHN - Hàng nhẹ)', posCarrierName: 'GHN', exportFormat: 'ghn_light' },
  { id: 'ghn_heavy', label: 'Giao Hàng Nhanh (GHN - Hàng nặng)', posCarrierName: 'GHN', exportFormat: 'ghn_heavy' },
  { id: 'ghtk', label: 'Giao Hàng Tiết Kiệm (GHTK)', posCarrierName: 'GHTK', exportFormat: 'ghtk' },
  { id: 'jnt', label: 'J&T Express', posCarrierName: 'J&T Express', exportFormat: 'jnt' },
  { id: 'self', label: 'Tự giao / Không dùng ĐVVC', posCarrierName: 'Tự giao', exportFormat: 'general' },
];

export const CARRIER_EXPORT_FORMATS = ['vtp_22', 'ghn_light', 'ghn_heavy', 'ghtk', 'jnt', 'general'];

function findCarrierOption(defaultCarrier) {
  const raw = String(defaultCarrier || '').trim().toLowerCase();
  if (!raw) return null;
  const byId = DEFAULT_CARRIER_OPTIONS.find((opt) => opt.id === raw);
  if (byId) return byId;
  const byFormat = DEFAULT_CARRIER_OPTIONS.find((opt) => opt.exportFormat === raw);
  if (byFormat) return byFormat;
  if (raw.includes('viettel') || raw === 'vtp') return DEFAULT_CARRIER_OPTIONS[0];
  if (raw.includes('nặng') || raw.includes('heavy')) return DEFAULT_CARRIER_OPTIONS[2];
  if (raw.includes('ghn') || raw.includes('giao hàng nhanh')) return DEFAULT_CARRIER_OPTIONS[1];
  if (raw.includes('ghtk') || raw.includes('tiết kiệm')) return DEFAULT_CARRIER_OPTIONS[3];
  if (raw.includes('j&t') || raw.includes('jnt')) return DEFAULT_CARRIER_OPTIONS[4];
  if (raw.includes('tự giao') || raw.includes('nội bộ') || raw === 'self') return DEFAULT_CARRIER_OPTIONS[5];
  return null;
}

export function resolveCarrierExportFormat(defaultCarrier) {
  const opt = findCarrierOption(defaultCarrier);
  return opt ? opt.exportFormat : 'vtp_22';
}

export function resolvePosDefaultCarrierLabel(defaultCarrier, fallback = 'Tự giao') {
  const opt = findCarrierOption(defaultCarrier);
  return opt ? opt.posCarrierName : fallback;
}

export function resolveOrdersDefaultCarrierLabel(defaultCarrier) {
  const opt = findCarrierOption(defaultCarrier);
  if (!opt || opt.id === 'self') return 'Nội bộ (Tự giao)';
  return opt.posCarrierName;
}

export function filterUnpushedCarrierOrders(orders = []) {
  if (!Array.isArray(orders)) return [];
  return orders.filter((order) => {
    if (!order || typeof order !== 'object') return false;
    const tracking = String(order.trackingCode || '').trim();
    if (tracking) return false;
    if (order.carrierPushStatus === 'pushed') return false;
    if (order.shippingStatus === 'cancelled' || order.shippingStatus === 'returned') return false;
    return true;
  });
}

function buildProductsIndex(products = [], productsMap = {}) {
  const index = { ...(productsMap && typeof productsMap === 'object' ? productsMap : {}) };
  if (Array.isArray(products)) {
    for (const p of products) {
      if (p && p.id && !index[p.id]) {
        index[p.id] = p;
      }
    }
  }
  return index;
}

export function resolveOrderWeightGram(order, productsMap = {}) {
  const direct = Number(order?.weightGram);
  if (Number.isFinite(direct) && direct > 0) {
    return Math.round(direct);
  }
  const items = Array.isArray(order?.items) ? order.items : [];
  if (items.length > 0) {
    let total = 0;
    for (const it of items) {
      if (!it || typeof it !== 'object') continue;
      const qty = Math.max(1, Number(it.qty) || 1);
      const itemW = Number(it.weightGram);
      const prodW = Number(productsMap?.[it.id || it.productId]?.weightGram);
      const unitWeight =
        Number.isFinite(itemW) && itemW > 0
          ? itemW
          : Number.isFinite(prodW) && prodW > 0
          ? prodW
          : 250;
      total += unitWeight * qty;
    }
    if (total > 0) return Math.round(total);
  }
  return 250;
}

export function resolveVtpServiceLabel(serviceInput = 'LCOD') {
  const raw = String(serviceInput || '').trim();
  if (!raw) return VTP_SERVICE_LABELS.LCOD;
  const upper = raw.toUpperCase();
  if (VTP_SERVICE_LABELS[upper]) {
    return VTP_SERVICE_LABELS[upper];
  }
  const match = Object.values(VTP_SERVICE_LABELS).find((lbl) => lbl.toLowerCase() === raw.toLowerCase());
  if (match) return match;
  const prefixCode = upper.split(/\s*-\s*/)[0].trim();
  if (VTP_SERVICE_LABELS[prefixCode]) {
    return VTP_SERVICE_LABELS[prefixCode];
  }
  return VTP_SERVICE_LABELS.LCOD;
}

export function resolveOrderCodAmount(order) {
  if (!order || order.paymentMethod !== 'cod') return 0;
  const explicit = Number(order.codAmount);
  if (Number.isFinite(explicit) && explicit > 0) {
    return Math.round(explicit);
  }
  const total = Number(order.total);
  return Number.isFinite(total) && total > 0 ? Math.round(total) : 0;
}

export function buildVietPostWorkbook(orders = [], options = {}) {
  const productsIndex = buildProductsIndex(options?.products, options?.productsMap);
  const defaultService = options?.defaultService || 'LCOD';
  const rawPayer = String(options?.feePayer || options?.payerLabel || 'sender').trim();
  const payerLabel =
    rawPayer === 'receiver' || rawPayer === 'Người nhận trả'
      ? 'Người nhận trả'
      : 'Người gửi trả';
  const deliveryWindow = String(options?.deliveryWindow || 'Cả ngày');
  const pickupWindow = String(options?.pickupWindow || '');

  const rows = [
    [],
    ['', '', '', 'TẬP ĐOÀN CÔNG NGHIỆP - VIỄN THÔNG QUÂN ĐỘI'],
    ['', '', '', 'TỔNG CÔNG TY CỔ PHẦN BƯU CHÍNH VIETTEL'],
    [],
    ['', '', '', '', '', 'DANH SÁCH ĐƠN HÀNG'],
    ['(*) là các trường bắt buộc nhập'],
    [...VTP_HEADERS],
  ];

  const list = Array.isArray(orders) ? orders : [];
  list.forEach((order, idx) => {
    const items = Array.isArray(order?.items) ? order.items : [];
    const itemsSummary =
      items
        .map((it) => {
          const name = String(it?.name || '').trim();
          if (!name) return '';
          const q = Number(it?.qty) || 1;
          return q > 1 ? `${name} x${q}` : name;
        })
        .filter(Boolean)
        .join(', ') || String(order?.productSummary || 'Hàng hóa');
    const totalQty =
      items.length > 0
        ? items.reduce((s, it) => s + Math.max(1, Number(it?.qty) || 1), 0)
        : 1;
    const weightGram = resolveOrderWeightGram(order, productsIndex);
    const orderTotal = Math.max(0, Math.round(Number(order?.total) || 0));
    const codAmount = resolveOrderCodAmount(order);
    const serviceLabel = resolveVtpServiceLabel(
      order?.carrierServiceCode || order?.serviceCode || defaultService
    );

    rows.push([
      idx + 1,
      String(order?.id || ''),
      String(order?.customerName || '').trim(),
      String(order?.customerPhone || '').trim(),
      String(order?.shippingAddress || '').replace(/[\r\n]+/g, ', ').trim(),
      itemsSummary,
      totalQty,
      weightGram,
      orderTotal,
      codAmount,
      'Bưu kiện',
      '',
      serviceLabel,
      '',
      '',
      '',
      '',
      '',
      payerLabel,
      String(order?.note || ''),
      pickupWindow,
      deliveryWindow,
    ]);
  });

  const wb = xlsxLib.utils.book_new();

  const wsMain = xlsxLib.utils.aoa_to_sheet(rows);
  wsMain['!cols'] = VTP_MAIN_COLS.map((c) => ({ ...c }));
  xlsxLib.utils.book_append_sheet(wb, wsMain, VTP_SHEET_NAMES[0]);

  const wsPickup = xlsxLib.utils.aoa_to_sheet(VTP_PICKUP_TIME_ROWS);
  wsPickup['!cols'] = [{ wch: 32.9 }];
  xlsxLib.utils.book_append_sheet(wb, wsPickup, VTP_SHEET_NAMES[1]);

  const wsProp = xlsxLib.utils.aoa_to_sheet(VTP_CARGO_PROPERTY_ROWS);
  wsProp['!cols'] = [{ wch: 21.7 }, { wch: 29 }];
  xlsxLib.utils.book_append_sheet(wb, wsProp, VTP_SHEET_NAMES[2]);

  const wsType = xlsxLib.utils.aoa_to_sheet(VTP_CARGO_TYPE_ROWS);
  wsType['!cols'] = [{ wch: 16.9 }];
  xlsxLib.utils.book_append_sheet(wb, wsType, VTP_SHEET_NAMES[3]);

  const wsServices = xlsxLib.utils.aoa_to_sheet(VTP_SERVICE_SHEET_ROWS);
  wsServices['!cols'] = [{ wch: 34.4 }, { wch: 37 }, { wch: 45.4 }];
  xlsxLib.utils.book_append_sheet(wb, wsServices, VTP_SHEET_NAMES[4]);

  return wb;
}

export function buildGeneralCarrierWorkbook(orders = [], options = {}) {
  const productsIndex = buildProductsIndex(options?.products, options?.productsMap);
  const headers = [
    'STT',
    'Mã đơn',
    'Ngày tạo',
    'Khách hàng',
    'Số điện thoại',
    'Địa chỉ nhận',
    'Tên hàng hóa',
    'Số lượng',
    'Trọng lượng (g)',
    'Thanh toán',
    'Giá trị đơn (VND)',
    'Tiền thu hộ COD (VND)',
    'Kênh bán',
    'Đơn vị vận chuyển',
    'Mã vận đơn',
    'Trạng thái giao',
    'Trạng thái COD',
    'Ghi chú',
  ];

  const rows = [headers];
  const list = Array.isArray(orders) ? orders : [];
  list.forEach((order, idx) => {
    const items = Array.isArray(order?.items) ? order.items : [];
    const itemsSummary =
      items
        .map((it) => {
          const name = String(it?.name || '').trim();
          if (!name) return '';
          const q = Number(it?.qty) || 1;
          return q > 1 ? `${name} x${q}` : name;
        })
        .filter(Boolean)
        .join(', ') || 'Hàng hóa';
    const totalQty =
      items.length > 0
        ? items.reduce((s, it) => s + Math.max(1, Number(it?.qty) || 1), 0)
        : 1;
    rows.push([
      idx + 1,
      String(order?.id || ''),
      String(order?.dateStr || order?.date || ''),
      String(order?.customerName || '').trim(),
      String(order?.customerPhone || '').trim(),
      String(order?.shippingAddress || '').replace(/[\r\n]+/g, ', ').trim(),
      itemsSummary,
      totalQty,
      resolveOrderWeightGram(order, productsIndex),
      String(order?.paymentMethod || ''),
      Math.max(0, Math.round(Number(order?.total) || 0)),
      resolveOrderCodAmount(order),
      String(order?.channel || ''),
      String(order?.carrier || ''),
      String(order?.trackingCode || ''),
      String(order?.shippingStatus || ''),
      String(order?.codStatus || ''),
      String(order?.note || ''),
    ]);
  });

  const wb = xlsxLib.utils.book_new();
  const ws = xlsxLib.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 12 },
    { wch: 20 },
    { wch: 14 },
    { wch: 36 },
    { wch: 26 },
    { wch: 10 },
    { wch: 14 },
    { wch: 12 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 15 },
    { wch: 15 },
    { wch: 24 },
  ];
  xlsxLib.utils.book_append_sheet(wb, ws, 'Đối soát vận đơn');
  return wb;
}

function buildItemsSummary(order) {
  const items = Array.isArray(order?.items) ? order.items : [];
  return (
    items
      .map((it) => {
        const name = String(it?.name || '').trim();
        if (!name) return '';
        const q = Math.max(1, Number(it?.qty) || 1);
        return q > 1 ? `${name} x${q}` : name;
      })
      .filter(Boolean)
      .join(', ') ||
    String(order?.productSummary || '').trim() ||
    'Hàng hóa'
  );
}

function buildGhnProductSyntax(order) {
  const items = Array.isArray(order?.items) ? order.items : [];
  if (items.length > 0) {
    const formatted = items
      .map((it) => {
        const rawName = String(it?.name || '').trim();
        if (!rawName) return '';
        const safeName = rawName.replace(/:/g, ' -');
        const qty = Math.max(1, Number(it?.qty) || 1);
        return `${safeName} : ${qty}`;
      })
      .filter(Boolean)
      .join(' / ');
    if (formatted) return formatted;
  }
  const summary = String(order?.productSummary || '').trim().replace(/:/g, ' -');
  return summary ? `${summary} : 1` : 'Hàng hóa : 1';
}

function decodeMergeRanges(refs = []) {
  return refs.map((ref) => xlsxLib.utils.decode_range(ref));
}

export function buildGhnLightWorkbook(orders = [], options = {}) {
  const productsIndex = buildProductsIndex(options?.products, options?.productsMap);
  const servicePackage = Number(options?.servicePackage ?? 2) || 2;
  const requiredNoteCode = Number(options?.requiredNoteCode ?? 1) || 1;
  const pickupShift = Number(options?.pickupShift ?? 2) || 2;
  const feePayer = String(options?.feePayer || 'sender').trim();
  const dropoffAtPostOffice = Boolean(options?.dropoffAtPostOffice);

  const row1 = ['Danh sách đơn hàng \n(*) Thông tin bắt buộc phải điền'];
  const row2 = ['Thông tin người nhận', '', '', 'Thông tin đơn hàng'];
  const row3 = [
    'Tên người nhận *',
    'Số điện thoại *',
    'Số nhà/ngõ/ngách/hẻm, Đường/Phố, Phường/Xã, Quận/Huyện, Tỉnh/Thành *',
    'Gói cước *\n2 = Chuyển phát thương mại đện tử',
    'Tiền \nthu hộ *\nNếu không có thu hộ thì nhập 0',
    'Yêu cầu \nđơn hàng *\n1 = Cho xem, không thử\n2 = Cho thử\n3 = Không cho xem',
    'Khối lượng \n(Gram) *\nTối đa 100,000 gram',
    'Kích thước\nTối đa 200x200x200',
    '',
    '',
    'Khai giá',
    '',
    'Shop \ntrả ship',
    'Gửi hàng tại bưu cục',
    'Mã đơn hàng riêng',
    'Sản phẩm *',
    'Ghi chú thêm',
    'Ca lấy *\n1 = Sáng\n2 = Chiều\n(Đơn lên SAU khoản t/g từ 10:30 đến 16:00, nếu điền 1 sẽ được hiểu là ca lấy Sáng ngày tiếp theo)',
    'Giao hàng thất bại thu tiền\nNếu không có để trống',
  ];
  const row4 = [
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'Dài (cm)',
    'Rộng (cm)',
    'Cao (cm)',
    'Có/Không',
    'Giá trị hàng hoá',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ];

  const rows = [row1, row2, row3, row4];
  const list = Array.isArray(orders) ? orders : [];
  list.forEach((order) => {
    const orderTotal = Math.max(0, Math.round(Number(order?.total) || 0));
    const weightGram = Math.min(100000, resolveOrderWeightGram(order, productsIndex));
    const codAmount = resolveOrderCodAmount(order);
    const lengthCm = Math.max(1, Math.min(200, Math.round(Number(order?.lengthCm) || 10)));
    const widthCm = Math.max(1, Math.min(200, Math.round(Number(order?.widthCm) || 10)));
    const heightCm = Math.max(1, Math.min(200, Math.round(Number(order?.heightCm) || 10)));

    rows.push([
      String(order?.customerName || '').trim(),
      String(order?.customerPhone || '').trim(),
      String(order?.shippingAddress || '').replace(/[\r\n]+/g, ', ').trim(),
      servicePackage,
      codAmount,
      requiredNoteCode,
      weightGram,
      lengthCm,
      widthCm,
      heightCm,
      orderTotal > 0 ? 'x' : '',
      orderTotal > 0 ? orderTotal : '',
      feePayer === 'sender' ? 'x' : '',
      dropoffAtPostOffice ? 'x' : '',
      String(order?.id || ''),
      buildGhnProductSyntax(order),
      String(order?.note || ''),
      pickupShift,
      '',
    ]);
  });

  const wb = xlsxLib.utils.book_new();
  const ws = xlsxLib.utils.aoa_to_sheet(rows);
  ws['!merges'] = decodeMergeRanges([
    'A1:R1',
    'A2:C2',
    'D2:S2',
    'A3:A4',
    'B3:B4',
    'C3:C4',
    'D3:D4',
    'E3:E4',
    'F3:F4',
    'G3:G4',
    'H3:J3',
    'K3:L3',
    'M3:M4',
    'N3:N4',
    'O3:O4',
    'P3:P4',
    'Q3:Q4',
    'R3:R4',
    'S3:S4',
  ]);
  ws['!cols'] = [
    { wch: 20 },
    { wch: 15 },
    { wch: 36 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 11 },
    { wch: 16 },
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
    { wch: 32 },
    { wch: 22 },
    { wch: 22 },
    { wch: 18 },
  ];
  xlsxLib.utils.book_append_sheet(wb, ws, 'Sheet1');
  return wb;
}

export function buildGhnHeavyWorkbook(orders = [], options = {}) {
  const productsIndex = buildProductsIndex(options?.products, options?.productsMap);
  const requiredNoteCode = Number(options?.requiredNoteCode ?? 1) || 1;
  const pickupShift = Number(options?.pickupShift ?? 2) || 2;
  const feePayer = String(options?.feePayer || 'sender').trim();
  const dropoffAtPostOffice = Boolean(options?.dropoffAtPostOffice);

  const row1 = ['DANH SÁCH ĐƠN HÀNG\n(*) Thông tin bắt buộc phải điền'];
  const row2 = ['Thông tin người nhận', '', '', 'Thông tin đơn hàng'];
  const row3 = [
    'Tên người nhận *',
    'Số điện thoại *',
    'Số nhà/ngõ/ngách/hẻm, Đường/Phố, Phường/Xã, Quận/Huyện, Tỉnh/Thành *',
    'Ca lấy *\n1 = Sáng\n2 = Chiều\n(Đơn lên từ 10:30 đến 16:00, nếu điền 1 sẽ được hiểu là ca lấy Sáng ngày tiếp theo)',
    'Tiền \nthu hộ *\nNếu không có thu hộ thì nhập 0',
    'Yêu cầu \nđơn hàng *\n1 = Cho xem, không thử\n2 = Cho thử\n3 = Không cho xem',
    'Tên kiện',
    'Khối lượng \n(Gram) *\nTối đa 100,000 gram',
    'Kích thước\nTối đa 200x200x200',
    '',
    '',
    'Khai giá',
    '',
    'Shop \ntrả ship',
    'Gửi hàng tại bưu cục',
    'Mã đơn hàng riêng',
    'Ghi chú thêm',
    'Thu hồi chứng từ',
    '',
    '',
    '',
    'Giao hàng thất bại thu tiền\nNếu không có để trống',
  ];
  const row4 = [
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'Dài (cm)',
    'Rộng (cm)',
    'Cao (cm)',
    'Có/Không',
    'Giá trị hàng hoá',
    '',
    '',
    '',
    '',
    'Có/Không',
    'Thông tin chứng từ thu hồi',
    'Số điện thoại *\nTrong trường hợp không nhập, hệ thống sẽ lấy địa chỉ trả hàng là địa chỉ thu hồi chứng từ',
    'Địa chỉ trả chứng từ\nSố nhà/ngõ/ngách/hẻm, Đường/Phố, Phường/Xã, Quận/Huyện, Tỉnh/Thành *\nTrong trường hợp không nhập, hệ thống sẽ lấy địa chỉ trả hàng là địa chỉ thu hồi chứng từ',
    '',
  ];

  const rows = [row1, row2, row3, row4];
  const list = Array.isArray(orders) ? orders : [];
  list.forEach((order) => {
    const orderTotal = Math.max(0, Math.round(Number(order?.total) || 0));
    const weightGram = resolveOrderWeightGram(order, productsIndex);
    const codAmount = resolveOrderCodAmount(order);
    const lengthCm = Math.max(1, Math.min(200, Math.round(Number(order?.lengthCm) || 10)));
    const widthCm = Math.max(1, Math.min(200, Math.round(Number(order?.widthCm) || 10)));
    const heightCm = Math.max(1, Math.min(200, Math.round(Number(order?.heightCm) || 10)));

    rows.push([
      String(order?.customerName || '').trim(),
      String(order?.customerPhone || '').trim(),
      String(order?.shippingAddress || '').replace(/[\r\n]+/g, ', ').trim(),
      pickupShift,
      codAmount,
      requiredNoteCode,
      buildItemsSummary(order),
      weightGram,
      lengthCm,
      widthCm,
      heightCm,
      orderTotal > 0 ? 'x' : '',
      orderTotal > 0 ? orderTotal : '',
      feePayer === 'sender' ? 'x' : '',
      dropoffAtPostOffice ? 'x' : '',
      String(order?.id || ''),
      String(order?.note || ''),
      '',
      '',
      '',
      '',
      '',
    ]);
  });

  const wb = xlsxLib.utils.book_new();
  const ws = xlsxLib.utils.aoa_to_sheet(rows);
  ws['!merges'] = decodeMergeRanges([
    'A1:V1',
    'A2:C2',
    'D2:V2',
    'A3:A4',
    'B3:B4',
    'C3:C4',
    'D3:D4',
    'E3:E4',
    'F3:F4',
    'G3:G4',
    'H3:H4',
    'I3:K3',
    'L3:M3',
    'N3:N4',
    'O3:O4',
    'P3:P4',
    'Q3:Q4',
    'R3:U3',
    'V3:V4',
  ]);
  ws['!cols'] = [
    { wch: 20 },
    { wch: 15 },
    { wch: 36 },
    { wch: 20 },
    { wch: 16 },
    { wch: 18 },
    { wch: 28 },
    { wch: 16 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 11 },
    { wch: 16 },
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
    { wch: 22 },
    { wch: 12 },
    { wch: 20 },
    { wch: 18 },
    { wch: 28 },
    { wch: 18 },
  ];
  xlsxLib.utils.book_append_sheet(wb, ws, 'Sheet1');
  return wb;
}

export function buildGhtkWorkbook(orders = [], options = {}) {
  const productsIndex = buildProductsIndex(options?.products, options?.productsMap);
  const feePayer = String(options?.feePayer || 'sender').trim();
  const pickupAddress = String(options?.pickupAddress || '');
  const pickupSession = String(options?.pickupSession || '');
  const transportLabel = String(options?.transportLabel || '');

  const headers = [
    'Mã ĐH riêng',
    'Tên khách hàng',
    'SĐT',
    'Địa chỉ chi tiết',
    'Tên sản phẩm',
    'Số lượng',
    'KL (kg)\nKT (cm)',
    'Giá trị hàng',
    'Tiền CoD',
    'Dịch vụ gia tăng',
    'Hình thức lấy hàng',
    'Phiên lấy hàng',
    'Dịch vụ & Hình thức VC',
    'Trả ship',
  ];

  const rows = [headers];
  const list = Array.isArray(orders) ? orders : [];
  list.forEach((order) => {
    const items = Array.isArray(order?.items) ? order.items : [];
    const totalQty =
      items.length > 0
        ? items.reduce((s, it) => s + Math.max(1, Number(it?.qty) || 1), 0)
        : 1;
    const weightGram = resolveOrderWeightGram(order, productsIndex);
    const weightKg = Math.max(0.01, Math.round((weightGram / 1000) * 1000) / 1000);
    const orderTotal = Math.max(0, Math.round(Number(order?.total) || 0));

    rows.push([
      String(order?.id || ''),
      String(order?.customerName || '').trim(),
      String(order?.customerPhone || '').trim(),
      String(order?.shippingAddress || '').replace(/[\r\n]+/g, ', ').trim(),
      buildItemsSummary(order),
      totalQty,
      weightKg,
      orderTotal,
      resolveOrderCodAmount(order),
      String(order?.note || ''),
      pickupAddress,
      pickupSession,
      transportLabel,
      feePayer === 'sender' ? 'Shop trả' : 'Khách trả',
    ]);
  });

  const wb = xlsxLib.utils.book_new();
  const ws = xlsxLib.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 15 },
    { wch: 20 },
    { wch: 14 },
    { wch: 36 },
    { wch: 28 },
    { wch: 10 },
    { wch: 14 },
    { wch: 15 },
    { wch: 15 },
    { wch: 22 },
    { wch: 22 },
    { wch: 16 },
    { wch: 20 },
    { wch: 14 },
  ];
  xlsxLib.utils.book_append_sheet(wb, ws, 'Sheet1');
  return wb;
}

const JNT_HEADERS = [
  'STT',
  'Tên người nhận (*)',
  'Số điện thoại (*)',
  'Địa chỉ chi tiết (*)',
  'Mã đơn hàng riêng',
  'Loại dịch vụ (*)',
  'Gửi tại bưu cục\u200a',
  'Phương thức thanh toán (*)',
  'Tên sản phẩm (*)',
  'Loại hàng (*)',
  'Trọng lượng (kg) (*)',
  'Chiều dài\n(cm)',
  'Chiều rộng\n(cm)',
  'Chiều cao\n(cm)',
  'Số kiện (*)',
  'Tiền thu hộ COD (VND)',
  'Giá trị hàng hóa ( Phí khai giá)',
  'Giao 1 phần',
  'Ghi chú',
];

const JNT_GUIDE_ROWS = [
  [],
  ['Nhóm', 'No.', 'Trường thông tin', 'Mô tả', 'Ví dụ'],
  ['Thông tin người nhận', 1, 'STT', 'Số thứ tự', '1'],
  ['', 2, 'Tên người nhận (*)', 'Tên người nhận hàng', 'Nguyễn Văn A'],
  ['', 3, 'Số điện thoại (*)', 'Số điện thoại của người nhận hàng', '0912345678'],
  ['', 4, 'Địa chỉ chi tiết (*)', 'Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố', '199 Điện Biên Phủ, Phường 15, Bình Thạnh, TP. Hồ Chí Minh'],
  ['', 5, 'Mã đơn hàng riêng', 'Mã đơn hàng riêng của Shop (nếu có)', 'POS-100001'],
  ['Dịch vụ vận chuyển', 6, 'Loại dịch vụ (*)', 'EXPRESS, SAME DAY', 'EXPRESS'],
  ['Hình thức lấy hàng', 7, 'Gửi tại bưu cục\u200a', 'Có: Gửi tại bưu cục | Không: Lấy hàng tại nhà', 'Không'],
  ['Phương thức thanh toán Ship', 8, 'Phương thức thanh toán (*)', 'PP_CASH (Shop trả), CC_CASH (Khách trả), PP_PM (Shop trả cuối tháng)', 'PP_CASH'],
  ['Sản phẩm', 9, 'Tên sản phẩm (*)', 'Tên sản phẩm vận chuyển', 'Quần Jean'],
  ['', 10, 'Loại hàng (*)', 'HÀNG HÓA', 'HÀNG HÓA'],
  ['', 11, 'Trọng lượng (kg) (*)', 'Trọng lượng hàng hóa tính theo kg', '1'],
  ['', 12, 'Chiều dài (cm)', 'Không bắt buộc', '15'],
  ['', 13, 'Chiều rộng (cm)', 'Không bắt buộc', '15'],
  ['', 14, 'Chiều cao (cm)', 'Không bắt buộc', '15'],
  ['', 15, 'Số kiện (*)', 'Số kiện hàng', '1'],
  ['', 16, 'Tiền thu hộ COD (VND)', 'Tiền thu hộ COD', '500000'],
  ['', 17, 'Giá trị hàng hóa ( Phí khai giá)', 'Giá trị khai giá đơn hàng', '500000'],
  ['', 18, 'Giao 1 phần', 'Có / Không', 'Không'],
  ['', 19, 'Ghi chú', 'Ghi chú giao hàng', 'Gọi trước khi giao'],
];

export function buildJtExpressWorkbook(orders = [], options = {}) {
  const productsIndex = buildProductsIndex(options?.products, options?.productsMap);
  const jtService = String(options?.jtService || 'EXPRESS').trim() || 'EXPRESS';
  const dropoffAtPostOffice = Boolean(options?.dropoffAtPostOffice);
  const feePayer = String(options?.feePayer || 'sender').trim();
  const paymentMethodCode =
    feePayer === 'receiver' ? 'CC_CASH' : feePayer === 'monthly' ? 'PP_PM' : 'PP_CASH';
  const shopName = String(options?.shopName || '').trim() || '[TÊN SHOP]';

  const rows = [
    [],
    ['', '', '', '', '', '', '', 'Phương thức thanh toán', '', '', '', 'Loại hàng\u200a\u200a', 'HÀNG HÓA'],
    ['', '', '', '', '', '', '', 'PP_CASH', 'Người gửi trả phí'],
    ['', '', '', '', '', '', '', 'CC_CASH', 'Người nhận trả phí'],
    ['CÔNG TY CHUYỂN PHÁT NHANH J&T EXPRESS', '', '', '', '', '', '', 'PP_PM', 'Người gửi cuối tháng trả phí'],
    [],
    ['NHẬP ĐƠN HÀNG LOẠT', '', '', '', '', '', '', 'Dịch vụ vận chuyển'],
    [shopName, '', '', '', '', '', '', 'EXPRESS', 'Dịch vụ tiêu chuẩn'],
    ['', '', '', '', '', '', '', 'SAME DAY', 'Giao trong ngày'],
    [],
    ['Thông tin người nhận', '', '', '', '', 'Dịch vụ vận chuyển', 'Hình thức lấy hàng', 'Phương thức thanh toán Ship', 'Hàng hóa'],
    [...JNT_HEADERS],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
  ];

  const list = Array.isArray(orders) ? orders : [];
  list.forEach((order, idx) => {
    const weightGram = resolveOrderWeightGram(order, productsIndex);
    const weightKg = Math.max(0.01, Math.round((weightGram / 1000) * 1000) / 1000);
    const orderTotal = Math.max(0, Math.round(Number(order?.total) || 0));

    rows.push([
      idx + 1,
      String(order?.customerName || '').trim(),
      String(order?.customerPhone || '').trim(),
      String(order?.shippingAddress || '').replace(/[\r\n]+/g, ', ').trim(),
      String(order?.id || ''),
      jtService,
      dropoffAtPostOffice ? 'Có' : 'Không',
      paymentMethodCode,
      buildItemsSummary(order),
      'HÀNG HÓA',
      weightKg,
      '',
      '',
      '',
      1,
      resolveOrderCodAmount(order),
      orderTotal,
      'Không',
      String(order?.note || ''),
    ]);
  });

  const wb = xlsxLib.utils.book_new();
  const wsMain = xlsxLib.utils.aoa_to_sheet(rows);
  wsMain['!merges'] = decodeMergeRanges([
    'A5:D5',
    'A7:G7',
    'A8:G8',
    'H7:I7',
    'H2:J2',
    'A11:E11',
    'I11:S11',
  ]);
  wsMain['!cols'] = [
    { wch: 6 },
    { wch: 20 },
    { wch: 15 },
    { wch: 36 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 20 },
    { wch: 28 },
    { wch: 14 },
    { wch: 16 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 18 },
    { wch: 20 },
    { wch: 12 },
    { wch: 24 },
  ];
  xlsxLib.utils.book_append_sheet(wb, wsMain, 'Danh sách Lên đơn');

  const wsGuide = xlsxLib.utils.aoa_to_sheet(JNT_GUIDE_ROWS);
  wsGuide['!cols'] = [
    { wch: 24 },
    { wch: 6 },
    { wch: 28 },
    { wch: 46 },
    { wch: 36 },
  ];
  xlsxLib.utils.book_append_sheet(wb, wsGuide, 'Hướng dẫn nhập liệu');
  return wb;
}

// ===============================================================
// X.2 — E-Commerce Excel Import & Reconciliation (Shopee / TikTok)
// ===============================================================

export function normalizeExcelHeaderKey(raw) {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\(\s*\*\s*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const ECOM_COLUMN_ALIASES = {
  platformOrderId: [
    'ma don hang', 'ma don', 'ma shopee', 'order id', 'ma dh', 'ma don san', 'id don hang',
  ],
  trackingCode: [
    'ma van don', 'tracking number', 'tracking id', 'tracking code', 'ma van chuyen',
  ],
  carrier: [
    'don vi van chuyen', 'shipping option', 'shipping provider', 'carrier', 'dvvc',
  ],
  date: [
    'ngay dat hang', 'ngay tao don', 'ngay dat', 'ngay tao', 'created time', 'order date', 'ngay',
  ],
  channel: [
    'kenh ban', 'san tmdt', 'channel', 'platform', 'nguon don',
  ],
  sku: [
    'ma san pham', 'sku', 'seller sku', 'sku phan loai hang', 'ma hang', 'sku san pham', 'ma sku',
  ],
  barcode: [
    'ma vach', 'barcode',
  ],
  productName: [
    'ten san pham', 'san pham', 'product name', 'item name', 'ten hang',
  ],
  variation: [
    'ten phan loai hang', 'phan loai', 'variation', 'variation name',
  ],
  qty: [
    'so luong', 'quantity', 'qty', 'sl',
  ],
  orderItemCount: [
    'so san pham',
  ],
  unitPrice: [
    'don gia', 'gia ban', 'sku subtotal after discount', 'unit price', 'gia san pham', 'gia goc',
  ],
  lineSubtotal: [
    'tong gia ban', 'thanh tien', 'sku subtotal', 'line total',
  ],
  orderTotal: [
    'tong gia tri don hang',
    'tong so tien nguoi mua thanh toan',
    'tong tien',
    'gia tri don',
    'order total',
    'order amount',
    'total amount',
    'tong cong',
  ],
  platformFeeTotal: [
    'phi san shopee', 'phi san', 'platform fee', 'tong phi san',
  ],
  feeFixed: ['phi co dinh', 'commission fee'],
  feeService: ['phi dich vu', 'service fee'],
  feePayment: ['phi thanh toan', 'phi giao dich', 'payment fee', 'transaction fee'],
  netRevenue: [
    'doanh thu thuc nhan', 'so tien ve vi', 'settlement amount', 'thuc nhan', 'tien ve vi', 'net revenue',
  ],
  status: [
    'trang thai don hang', 'trang thai don', 'order status', 'trang thai',
  ],
  customerName: [
    'nguoi nhan', 'ten nguoi nhan', 'ten khach hang', 'khach hang', 'recipient', 'recipient name', 'buyer username',
  ],
  customerPhone: [
    'so dien thoai', 'sdt', 'dien thoai', 'phone', 'phone number', 'sdt nguoi nhan',
  ],
  shippingAddress: [
    'dia chi nhan hang', 'dia chi giao hang', 'dia chi', 'delivery address', 'shipping address', 'detail address',
  ],
  paymentMethod: [
    'phuong thuc thanh toan', 'payment method', 'hinh thuc thanh toan',
  ],
  note: [
    'ghi chu', 'luu y', 'note', 'buyer message', 'ghi chu cua khach',
  ],
};

function buildHeaderColumnMap(headers = []) {
  const colMap = {};
  const usedIndices = new Set();
  const normalizedHeaders = headers.map((h) => normalizeExcelHeaderKey(h));

  // Pass 1: Exact header matches first so specific columns (e.g. "Platform Fee") are never stolen by substring fallbacks (e.g. "platform")
  for (const [field, aliases] of Object.entries(ECOM_COLUMN_ALIASES)) {
    for (const alias of aliases) {
      const idx = normalizedHeaders.findIndex((h, i) => !usedIndices.has(i) && h === alias);
      if (idx !== -1) {
        colMap[field] = idx;
        usedIndices.add(idx);
        break;
      }
    }
  }

  // Pass 2: Substring fallback only against unclaimed columns
  for (const [field, aliases] of Object.entries(ECOM_COLUMN_ALIASES)) {
    if (colMap[field] !== undefined) continue;
    for (const alias of aliases) {
      if (alias.length < 4) continue;
      const idx = normalizedHeaders.findIndex((h, i) => !usedIndices.has(i) && h.includes(alias));
      if (idx !== -1) {
        colMap[field] = idx;
        usedIndices.add(idx);
        break;
      }
    }
  }

  return { colMap, normalizedHeaders };
}

function parseExcelDateValue(rawVal) {
  const pad2 = (n) => String(n).padStart(2, '0');
  const formatParts = (y, m, d) => {
    const yy = Number(y);
    const mm = Number(m);
    const dd = Number(d);
    if (!yy || mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
    return {
      date: `${yy}-${pad2(mm)}-${pad2(dd)}`,
      dateStr: `${pad2(dd)}/${pad2(mm)}/${yy}`,
    };
  };

  if (rawVal instanceof Date && !Number.isNaN(rawVal.getTime())) {
    return formatParts(rawVal.getFullYear(), rawVal.getMonth() + 1, rawVal.getDate());
  }

  const num = typeof rawVal === 'number'
    ? rawVal
    : (/^\d{4,6}(\.\d+)?$/.test(String(rawVal ?? '').trim()) ? Number(String(rawVal).trim()) : NaN);
  if (Number.isFinite(num) && num > 20000 && num < 100000) {
    if (xlsxLib?.SSF?.parse_date_code) {
      const parsed = xlsxLib.SSF.parse_date_code(num);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        return formatParts(parsed.y, parsed.m, parsed.d);
      }
    }
    const utcMs = Math.round((num - 25569) * 86400 * 1000);
    const dt = new Date(utcMs);
    if (!Number.isNaN(dt.getTime())) {
      return formatParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    }
  }

  const str = String(rawVal ?? '').trim();
  if (!str) return null;

  const vnMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(str);
  if (vnMatch) {
    return formatParts(vnMatch[3], vnMatch[2], vnMatch[1]);
  }
  const isoMatch = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec(str);
  if (isoMatch) {
    return formatParts(isoMatch[1], isoMatch[2], isoMatch[3]);
  }
  const parsedDt = new Date(str);
  if (!Number.isNaN(parsedDt.getTime())) {
    return formatParts(parsedDt.getFullYear(), parsedDt.getMonth() + 1, parsedDt.getDate());
  }
  return null;
}

function parseExcelMoney(rawVal) {
  if (typeof rawVal === 'number') {
    return Number.isFinite(rawVal) ? Math.round(rawVal) : 0;
  }
  const str = String(rawVal ?? '').trim();
  if (!str) return 0;
  let cleaned = str.replace(/[₫đVNDS\s]/gi, '');
  if (!cleaned) return 0;
  // Handle Vietnamese thousand dots (e.g. 1.250.000) vs decimal dot (e.g. 125000.00)
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, '');
  } else {
    cleaned = cleaned.replace(/,/g, '');
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num) : 0;
}

function mapEcommerceShippingStatus(rawStatus) {
  const norm = normalizeExcelHeaderKey(rawStatus);
  if (!norm) return 'completed';
  if (
    norm.includes('huy') ||
    norm.includes('cancel')
  ) {
    return 'cancelled';
  }
  if (
    norm.includes('tra hang') ||
    norm.includes('hoan tien') ||
    norm.includes('hoan hang') ||
    norm.includes('return') ||
    norm.includes('refund') ||
    norm.includes('bom hang')
  ) {
    return 'returned';
  }
  if (
    norm.includes('hoan thanh') ||
    norm.includes('da giao') ||
    norm.includes('thanh cong') ||
    norm.includes('da nhan') ||
    norm.includes('completed') ||
    norm.includes('delivered')
  ) {
    return 'completed';
  }
  if (
    norm.includes('dang giao') ||
    norm.includes('dang van chuyen') ||
    norm.includes('da van chuyen') ||
    norm.includes('cho giao') ||
    norm.includes('shipped') ||
    norm.includes('shipping') ||
    norm.includes('in transit') ||
    norm.includes('awaiting collection')
  ) {
    return 'shipping';
  }
  if (
    norm.includes('cho xac nhan') ||
    norm.includes('cho lay hang') ||
    norm.includes('moi') ||
    norm.includes('new') ||
    norm.includes('unpaid') ||
    norm.includes('awaiting shipment') ||
    norm.includes('to ship') ||
    norm.includes('pending')
  ) {
    return 'new';
  }
  return 'completed';
}

function parseCombinedProductCell(rawText, defaultQty = 1, defaultPrice = 0, explicitSku = '') {
  const text = String(rawText ?? '').trim();
  if (!text) return [];
  const lines = text
    .split(/\r?\n|;\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  const parts = lines.length > 1 ? lines : [text];

  return parts.map((part, idx) => {
    let working = part;
    let sku = idx === 0 ? String(explicitSku || '').trim() : '';
    let qty = parts.length === 1 ? Math.max(1, Number(defaultQty) || 1) : 1;

    const bracketSkuMatch = /^\[([^\]]+)\]\s*(.+)$/.exec(working);
    if (bracketSkuMatch) {
      sku = sku || bracketSkuMatch[1].trim();
      working = bracketSkuMatch[2].trim();
    }

    const slParenMatch = /^(.*?)\s*\(\s*(?:sl|qty|so luong)\s*[:=]?\s*(\d+)\s*\)$/i.exec(working);
    if (slParenMatch) {
      working = slParenMatch[1].trim();
      qty = Math.max(1, Number(slParenMatch[2]) || 1);
    } else {
      const xQtyMatch = /^(.*?)\s*[x×*]\s*(\d+)$/i.exec(working);
      if (xQtyMatch && xQtyMatch[1].trim()) {
        working = xQtyMatch[1].trim();
        qty = Math.max(1, Number(xQtyMatch[2]) || 1);
      }
    }

    return {
      sku,
      name: working || 'Sản phẩm sàn TMĐT',
      qty,
      price: parts.length === 1 ? Math.max(0, Number(defaultPrice) || 0) : 0,
    };
  });
}

function buildProductLookupIndexes(products = []) {
  const list = Array.isArray(products) ? products.filter((p) => p && p.id) : [];
  const sellable = list.filter((p) => !p.isMaterial && !p.isSemiFinished);
  const orderedPools = sellable.length > 0 ? [sellable, list] : [list];

  const bySku = new Map();
  const byBarcode = new Map();
  const byId = new Map();
  const byName = new Map();

  for (const pool of orderedPools) {
    for (const p of pool) {
      const skuKey = String(p.sku || '').trim().toLowerCase();
      if (skuKey && !bySku.has(skuKey)) bySku.set(skuKey, p);
      const barKey = String(p.barcode || '').trim().toLowerCase();
      if (barKey && !byBarcode.has(barKey)) byBarcode.set(barKey, p);
      const idKey = String(p.id || '').trim().toUpperCase();
      if (idKey && !byId.has(idKey)) byId.set(idKey, p);
      const n1 = normalizeExcelHeaderKey(p.name || '');
      if (n1 && !byName.has(n1)) byName.set(n1, p);
      const n2 = normalizeExcelHeaderKey(p.displayName || '');
      if (n2 && !byName.has(n2)) byName.set(n2, p);
    }
  }
  return { bySku, byBarcode, byId, byName };
}

function matchProductForItem(item, indexes) {
  const skuKey = String(item?.sku || '').trim().toLowerCase();
  const barKey = String(item?.barcode || '').trim().toLowerCase();
  const idKey = String(item?.id || item?.productId || '').trim().toUpperCase();
  const nameKey = normalizeExcelHeaderKey(item?.name || '');

  const prod =
    (skuKey && indexes.bySku.get(skuKey)) ||
    (barKey && indexes.byBarcode.get(barKey)) ||
    (idKey && indexes.byId.get(idKey)) ||
    (nameKey && indexes.byName.get(nameKey)) ||
    null;

  if (!prod) {
    return {
      id: '',
      productId: '',
      sku: String(item?.sku || '').trim(),
      name: String(item?.name || 'Sản phẩm sàn TMĐT').trim(),
      price: Math.max(0, Number(item?.price) || 0),
      qty: Math.max(1, Number(item?.qty) || 1),
      weightGram: 250,
      matched: false,
    };
  }
  const prodPrice = Math.max(0, Number(prod.price) || 0);
  const prodWeight = Number(prod.weightGram);
  return {
    id: prod.id,
    productId: prod.id,
    sku: String(prod.sku || item?.sku || '').trim(),
    name: String(prod.name || item?.name || 'Sản phẩm').trim(),
    price: Math.max(0, Number(item?.price) || 0) || prodPrice,
    qty: Math.max(1, Number(item?.qty) || 1),
    weightGram: Number.isFinite(prodWeight) && prodWeight > 0 ? Math.round(prodWeight) : 250,
    matched: true,
  };
}

function aggregateGroupMoney(values = [], { isOrderLevelColumn = false, itemsSum = 0 } = {}) {
  const present = values.filter((v) => v.hasValue);
  if (present.length === 0) return { hasValue: false, amount: 0 };
  const nums = present.map((v) => Math.max(0, Number(v.num) || 0));
  const nonZero = nums.filter((n) => n > 0);
  if (nonZero.length === 0) return { hasValue: true, amount: 0 };
  const uniqueNonZero = Array.from(new Set(nonZero));
  if (uniqueNonZero.length === 1) {
    const val = uniqueNonZero[0];
    if (!isOrderLevelColumn && nums.length > 1 && itemsSum > 0 && Math.abs(val * nums.length - itemsSum) <= 1) {
      return { hasValue: true, amount: val * nums.length };
    }
    return { hasValue: true, amount: val };
  }
  return { hasValue: true, amount: nums.reduce((s, n) => s + n, 0) };
}

export function parseEcommerceOrdersExcel(
  rowsOrSheetRows,
  { products = [], existingOrders = [], defaultChannel = '' } = {}
) {
  const emptyResult = {
    orders: [],
    newOrders: [],
    duplicateOrders: [],
    unmatchedItemsCount: 0,
    totalGross: 0,
    totalPlatformFee: 0,
    totalNetRevenue: 0,
    detectedTemplate: 'ecommerce_generic',
  };
  if (!Array.isArray(rowsOrSheetRows) || rowsOrSheetRows.length === 0) {
    return emptyResult;
  }

  const isAoa = Array.isArray(rowsOrSheetRows[0]);
  let headers = [];
  let dataRows = [];

  if (isAoa) {
    let bestRowIdx = 0;
    let bestScore = -1;
    const scanLimit = Math.min(10, rowsOrSheetRows.length);
    for (let i = 0; i < scanLimit; i += 1) {
      const row = rowsOrSheetRows[i];
      if (!Array.isArray(row)) continue;
      const { colMap } = buildHeaderColumnMap(row);
      const score = Object.keys(colMap).length;
      if (score > bestScore) {
        bestScore = score;
        bestRowIdx = i;
      }
    }
    if (bestScore < 2) return emptyResult;
    headers = (rowsOrSheetRows[bestRowIdx] || []).map((h) => String(h ?? ''));
    dataRows = rowsOrSheetRows.slice(bestRowIdx + 1);
  } else {
    const keySet = new Set();
    rowsOrSheetRows.forEach((row) => {
      if (row && typeof row === 'object') {
        Object.keys(row).forEach((k) => keySet.add(k));
      }
    });
    headers = Array.from(keySet);
    if (headers.length === 0) return emptyResult;
    dataRows = rowsOrSheetRows.map((row) => headers.map((h) => (row && typeof row === 'object' ? row[h] : '')));
  }

  const { colMap, normalizedHeaders } = buildHeaderColumnMap(headers);
  const headerSet = new Set(normalizedHeaders);

  const hasTiktokMarkers =
    headerSet.has('seller sku') ||
    headerSet.has('created time') ||
    headerSet.has('sku subtotal after discount') ||
    headerSet.has('settlement amount') ||
    normalizedHeaders.some((h) => h.includes('tiktok'));
  const hasShopeeSalesMarkers =
    colMap.feeFixed !== undefined ||
    colMap.feeService !== undefined ||
    colMap.feePayment !== undefined ||
    headerSet.has('phi san shopee') ||
    headerSet.has('doanh thu thuc nhan') ||
    headerSet.has('so tien ve vi');
  const hasShopeeSellerMarkers =
    colMap.trackingCode !== undefined ||
    colMap.carrier !== undefined ||
    headerSet.has('tong so tien nguoi mua thanh toan') ||
    headerSet.has('ten nguoi nhan');

  const detectedTemplate = hasTiktokMarkers
    ? 'tiktok_shop'
    : hasShopeeSalesMarkers
    ? 'shopee_sales'
    : hasShopeeSellerMarkers
    ? 'shopee_seller'
    : 'ecommerce_generic';

  const getCell = (row, field) => {
    const idx = colMap[field];
    return idx !== undefined ? row[idx] : '';
  };
  const hasCellValue = (row, field) => {
    const idx = colMap[field];
    if (idx === undefined) return false;
    const v = row[idx];
    return v !== undefined && v !== null && String(v).trim() !== '';
  };

  const todayParsed = parseExcelDateValue(new Date()) || { date: '2026-12-30', dateStr: '30/12/2026' };
  const groups = new Map();

  dataRows.forEach((row, rIdx) => {
    if (!Array.isArray(row)) return;
    const hasAnyContent = row.some((cell) => String(cell ?? '').trim() !== '');
    if (!hasAnyContent) return;

    const rawPlatformOrderId = String(getCell(row, 'platformOrderId') ?? '').trim();
    const rawTrackingCode = String(getCell(row, 'trackingCode') ?? '').trim();
    const rawProductName = String(getCell(row, 'productName') ?? '').trim();
    const rawSku = String(getCell(row, 'sku') ?? '').trim();
    const rawBarcode = String(getCell(row, 'barcode') ?? '').trim();
    if (!rawPlatformOrderId && !rawTrackingCode && !rawProductName && !rawSku) {
      return;
    }

    const groupKey = rawPlatformOrderId ? rawPlatformOrderId.toUpperCase() : `__ROW_${rIdx}`;
    const rawVariation = String(getCell(row, 'variation') ?? '').trim();
    const explicitQty = hasCellValue(row, 'qty')
      ? Math.max(1, parseExcelMoney(getCell(row, 'qty')) || 1)
      : hasCellValue(row, 'orderItemCount')
      ? Math.max(1, parseExcelMoney(getCell(row, 'orderItemCount')) || 1)
      : 1;
    const rawUnitPrice = hasCellValue(row, 'unitPrice') ? Math.max(0, parseExcelMoney(getCell(row, 'unitPrice'))) : 0;
    const rawLineSub = hasCellValue(row, 'lineSubtotal') ? Math.max(0, parseExcelMoney(getCell(row, 'lineSubtotal'))) : 0;
    const resolvedUnitPrice =
      rawUnitPrice > 0 ? rawUnitPrice : (rawLineSub > 0 && explicitQty > 0 ? Math.round(rawLineSub / explicitQty) : 0);

    let rowItems = [];
    if (
      rawProductName &&
      colMap.sku === undefined &&
      colMap.unitPrice === undefined &&
      (/[\n;]/.test(rawProductName) || /\[[^\]]+\]/.test(rawProductName) || /\(\s*(?:sl|qty|so luong)\s*[:=]/i.test(rawProductName) || /\s[x×*]\s*\d+$/i.test(rawProductName))
    ) {
      rowItems = parseCombinedProductCell(rawProductName, explicitQty, resolvedUnitPrice, rawSku);
    } else if (rawProductName || rawSku) {
      const displayItemName = rawVariation && rawProductName && !rawProductName.includes(rawVariation)
        ? `${rawProductName} (${rawVariation})`
        : (rawProductName || rawSku);
      rowItems = [
        {
          sku: rawSku,
          barcode: rawBarcode,
          name: displayItemName,
          qty: explicitQty,
          price: resolvedUnitPrice,
        },
      ];
    }

    const rowTotalVal = hasCellValue(row, 'orderTotal')
      ? { hasValue: true, num: parseExcelMoney(getCell(row, 'orderTotal')) }
      : hasCellValue(row, 'lineSubtotal')
      ? { hasValue: true, num: parseExcelMoney(getCell(row, 'lineSubtotal')) }
      : { hasValue: false, num: 0 };

    const hasTotalFeeCol = hasCellValue(row, 'platformFeeTotal');
    const splitFeeSum =
      (hasCellValue(row, 'feeFixed') ? Math.max(0, parseExcelMoney(getCell(row, 'feeFixed'))) : 0) +
      (hasCellValue(row, 'feeService') ? Math.max(0, parseExcelMoney(getCell(row, 'feeService'))) : 0) +
      (hasCellValue(row, 'feePayment') ? Math.max(0, parseExcelMoney(getCell(row, 'feePayment'))) : 0);
    const hasSplitFeeCol =
      hasCellValue(row, 'feeFixed') || hasCellValue(row, 'feeService') || hasCellValue(row, 'feePayment');
    const rowFeeVal = hasTotalFeeCol
      ? { hasValue: true, num: Math.max(0, parseExcelMoney(getCell(row, 'platformFeeTotal'))) }
      : hasSplitFeeCol
      ? { hasValue: true, num: splitFeeSum }
      : { hasValue: false, num: 0 };

    const rowNetVal = hasCellValue(row, 'netRevenue')
      ? { hasValue: true, num: Math.max(0, parseExcelMoney(getCell(row, 'netRevenue'))) }
      : { hasValue: false, num: 0 };

    const parsedDate = parseExcelDateValue(getCell(row, 'date'));
    const rawChannelCell = String(getCell(row, 'channel') ?? '').trim();
    const resolvedChannel =
      String(defaultChannel || '').trim() ||
      rawChannelCell ||
      (detectedTemplate === 'tiktok_shop' ? 'TikTok Shop' : 'Shopee');
    const rawPhone = String(getCell(row, 'customerPhone') ?? '').trim();
    const cleanZaloPhone = formatZaloPhone(rawPhone);
    const rawPayMethod = normalizeExcelHeaderKey(getCell(row, 'paymentMethod'));
    const paymentMethod =
      rawPayMethod.includes('cod') || rawPayMethod.includes('nhan hang') || rawPayMethod.includes('tien mat')
        ? 'cod'
        : rawPayMethod
        ? 'vietqr'
        : 'cod';

    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        platformOrderId: rawPlatformOrderId,
        trackingCode: rawTrackingCode,
        carrier: String(getCell(row, 'carrier') ?? '').trim(),
        date: parsedDate?.date || todayParsed.date,
        dateStr: parsedDate?.dateStr || todayParsed.dateStr,
        channel: resolvedChannel,
        customerName: String(getCell(row, 'customerName') ?? '').trim(),
        customerPhone: cleanZaloPhone || rawPhone,
        shippingAddress: String(getCell(row, 'shippingAddress') ?? '').replace(/[\r\n]+/g, ', ').trim(),
        shippingStatus: mapEcommerceShippingStatus(getCell(row, 'status')),
        paymentMethod,
        note: String(getCell(row, 'note') ?? '').trim(),
        items: [],
        rowTotals: [],
        rowFees: [],
        rowNets: [],
      });
    }

    const grp = groups.get(groupKey);
    if (!grp.trackingCode && rawTrackingCode) grp.trackingCode = rawTrackingCode;
    if (!grp.carrier && getCell(row, 'carrier')) grp.carrier = String(getCell(row, 'carrier')).trim();
    if (!grp.customerName && getCell(row, 'customerName')) grp.customerName = String(getCell(row, 'customerName')).trim();
    if (!grp.customerPhone && (cleanZaloPhone || rawPhone)) grp.customerPhone = cleanZaloPhone || rawPhone;
    if (!grp.shippingAddress && getCell(row, 'shippingAddress')) {
      grp.shippingAddress = String(getCell(row, 'shippingAddress')).replace(/[\r\n]+/g, ', ').trim();
    }
    grp.items.push(...rowItems);
    grp.rowTotals.push(rowTotalVal);
    grp.rowFees.push(rowFeeVal);
    grp.rowNets.push(rowNetVal);
  });

  const productIndexes = buildProductLookupIndexes(products);
  const existingPlatformIds = new Set();
  const existingTrackingCodes = new Set();
  if (Array.isArray(existingOrders)) {
    for (const ord of existingOrders) {
      if (!ord || typeof ord !== 'object') continue;
      const pid = String(ord.platformOrderId || '').trim().toUpperCase();
      const oid = String(ord.id || '').trim().toUpperCase();
      const trk = String(ord.trackingCode || '').trim().toUpperCase();
      if (pid) existingPlatformIds.add(pid);
      if (oid) existingPlatformIds.add(oid);
      if (trk) existingTrackingCodes.add(trk);
    }
  }
  const seenPlatformIdsInFile = new Set();
  const seenTrackingInFile = new Set();

  const parsedOrders = [];
  let unmatchedItemsCount = 0;

  for (const grp of groups.values()) {
    const matchedItems = grp.items.map((it) => {
      const m = matchProductForItem(it, productIndexes);
      if (!m.matched) unmatchedItemsCount += 1;
      return m;
    });

    const itemsSum = matchedItems.reduce((s, it) => s + Math.max(0, (Number(it.price) || 0) * (Number(it.qty) || 1)), 0);
    const totalAgg = aggregateGroupMoney(grp.rowTotals, {
      isOrderLevelColumn: colMap.orderTotal !== undefined,
      itemsSum,
    });
    const feeAgg = aggregateGroupMoney(grp.rowFees, { isOrderLevelColumn: true, itemsSum });
    const netAgg = aggregateGroupMoney(grp.rowNets, { isOrderLevelColumn: true, itemsSum });

    const total = totalAgg.hasValue && totalAgg.amount > 0 ? totalAgg.amount : itemsSum;
    const platformFee = feeAgg.hasValue ? Math.max(0, feeAgg.amount) : 0;
    const netRevenue = netAgg.hasValue ? Math.max(0, netAgg.amount) : Math.max(0, total - platformFee);

    if (matchedItems.length === 1 && matchedItems[0].price === 0 && total > 0) {
      matchedItems[0].price = Math.round(total / Math.max(1, matchedItems[0].qty));
    }

    const pidUpper = String(grp.platformOrderId || '').trim().toUpperCase();
    const trkUpper = String(grp.trackingCode || '').trim().toUpperCase();
    const isDuplicate =
      (pidUpper && (existingPlatformIds.has(pidUpper) || seenPlatformIdsInFile.has(pidUpper))) ||
      (trkUpper && (existingTrackingCodes.has(trkUpper) || seenTrackingInFile.has(trkUpper)));

    if (pidUpper) seenPlatformIdsInFile.add(pidUpper);
    if (trkUpper) seenTrackingInFile.add(trkUpper);

    const status =
      grp.shippingStatus === 'cancelled'
        ? 'cancelled'
        : grp.shippingStatus === 'returned'
        ? 'refunded'
        : 'paid';
    const stockRestored = grp.shippingStatus === 'cancelled' || grp.shippingStatus === 'returned';

    parsedOrders.push({
      orderMode: 'delivery',
      channel: grp.channel,
      platformOrderId: grp.platformOrderId,
      trackingCode: grp.trackingCode,
      carrier: grp.carrier || grp.channel,
      date: grp.date,
      dateStr: grp.dateStr,
      customerName: grp.customerName || 'Khách sàn TMĐT',
      customerPhone: grp.customerPhone,
      shippingAddress: grp.shippingAddress,
      items: matchedItems,
      subtotal: itemsSum > 0 ? itemsSum : total,
      discount: 0,
      surcharge: 0,
      platformFee,
      netRevenue,
      total,
      paymentMethod: grp.paymentMethod,
      codAmount: grp.paymentMethod === 'cod' ? total : 0,
      codStatus:
        grp.paymentMethod !== 'cod'
          ? 'none'
          : grp.shippingStatus === 'completed'
          ? 'received'
          : stockRestored
          ? 'failed'
          : 'pending',
      shippingStatus: grp.shippingStatus,
      status,
      stockRestored,
      note: grp.note,
      source: 'excel_import',
      isDuplicate: Boolean(isDuplicate),
    });
  }

  const newOrders = parsedOrders.filter((o) => !o.isDuplicate);
  const duplicateOrders = parsedOrders.filter((o) => o.isDuplicate);

  return {
    orders: parsedOrders,
    newOrders,
    duplicateOrders,
    unmatchedItemsCount,
    totalGross: newOrders.reduce((s, o) => s + (Number(o.total) || 0), 0),
    totalPlatformFee: newOrders.reduce((s, o) => s + (Number(o.platformFee) || 0), 0),
    totalNetRevenue: newOrders.reduce((s, o) => s + (Number(o.netRevenue) || 0), 0),
    detectedTemplate,
  };
}

// ===============================================================
// X.4 — One-Tap Zalo Customer Messaging Helpers
// ===============================================================

export function formatZaloPhone(rawPhone) {
  let digits = String(rawPhone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0084')) {
    digits = `0${digits.slice(4)}`;
  } else if (digits.startsWith('84') && digits.length >= 10 && digits.length <= 12) {
    digits = `0${digits.slice(2)}`;
  } else if (!digits.startsWith('0') && digits.length === 9) {
    digits = `0${digits}`;
  }
  if (!/^0\d{8,10}$/.test(digits)) return '';
  return digits;
}

export function buildCarrierTrackingUrl(carrier, trackingCode) {
  const code = String(trackingCode ?? '').trim();
  if (!code) return '';
  const norm = String(carrier ?? '').trim().toLowerCase();
  if (!norm) return '';
  if (norm.includes('ghn') || norm.includes('giao hàng nhanh')) {
    return `https://donhang.ghn.vn/?order_code=${encodeURIComponent(code)}`;
  }
  if (norm.includes('ghtk') || norm.includes('tiết kiệm')) {
    return `https://i.ghtk.vn/${encodeURIComponent(code)}`;
  }
  if (norm.includes('viettel') || norm === 'vtp') {
    return `https://viettelpost.com.vn/tra-cuu-hanh-trinh-don/?id=${encodeURIComponent(code)}`;
  }
  if (norm.includes('j&t') || norm.includes('jnt')) {
    return `https://jtexpress.vn/vi/tracking?type=track&billcode=${encodeURIComponent(code)}`;
  }
  return '';
}

function formatZaloVnd(amount) {
  const num = Math.max(0, Math.round(Number(amount) || 0));
  return `${num.toLocaleString('vi-VN')}đ`;
}

export function buildZaloOrderMessage(order = {}, shopName = '') {
  const cleanShop = String(shopName || '').trim();
  const orderId = String(order?.id || order?.platformOrderId || '').trim();
  const customerName = String(order?.customerName || '').trim() || 'Quý khách';
  const trackingCode = String(order?.trackingCode || '').trim();
  const carrier = String(order?.carrier || '').trim() || 'Giao hàng';
  const codAmount = resolveOrderCodAmount(order);
  const totalAmount = Math.max(0, Math.round(Number(order?.total) || 0));
  const trackingUrl = buildCarrierTrackingUrl(carrier, trackingCode);

  const lines = [
    cleanShop
      ? `Shop ${cleanShop} thông báo đơn hàng ${orderId}:`
      : `Thông báo đơn hàng ${orderId}:`,
    `Người nhận: ${customerName}`,
  ];
  if (trackingCode) {
    lines.push(`ĐVVC: ${carrier} • Mã vận đơn: ${trackingCode}`);
  }
  if (codAmount > 0) {
    lines.push(`Thu hộ COD: ${formatZaloVnd(codAmount)}`);
  } else {
    const paidLabel =
      order?.status === 'paid' && order?.paymentMethod !== 'cod' ? ' (Đã thanh toán)' : '';
    lines.push(`Tổng đơn: ${formatZaloVnd(totalAmount)}${paidLabel}`);
  }
  if (trackingUrl) {
    lines.push(`Tra cứu hành trình: ${trackingUrl}`);
  }
  lines.push('Cảm ơn anh/chị đã ủng hộ!');
  return lines.join('\n');
}

// ===============================================================
// VI.7 — Multi-Batch Delivery Progress & Manifest Excel Export
// ===============================================================

export { computeOrderDeliveryProgress };

export function buildDeliveryBatchManifestWorkbook(order = {}, batchOrMode = 'all', options = {}) {
  const progress = computeOrderDeliveryProgress(order);
  const targetBatch =
    batchOrMode && typeof batchOrMode === 'object' ? batchOrMode : null;
  const mode = targetBatch ? 'batch' : batchOrMode === 'remaining' ? 'remaining' : 'all';

  const shopName = String(options?.shopName || options?.shopBrand?.shopName || '').trim();
  const orderId = String(order?.id || '').trim();
  const customerName = String(order?.customerName || 'Khách hàng').trim();
  const customerPhone = String(order?.customerPhone || '').trim();
  const shippingAddress = String(order?.shippingAddress || '').replace(/[\r\n]+/g, ', ').trim();

  const batchTitle = targetBatch
    ? `BẢNG KÊ GIAO HÀNG — ĐỢT ${targetBatch.batchNo || 1}`
    : mode === 'remaining'
    ? 'BẢNG KÊ HÀNG TỒN CHƯA GIAO'
    : 'BẢNG KÊ TỔNG HỢP GIAO HÀNG NHIỀU ĐỢT';

  const batchMap = new Map();
  if (targetBatch && Array.isArray(targetBatch.items)) {
    targetBatch.items.forEach((bit) => {
      const k = getBatchItemKey(bit);
      if (k) batchMap.set(k, (batchMap.get(k) || 0) + Math.max(0, Number(bit.qty) || 0));
    });
  }

  const rows = [
    [shopName ? `${shopName.toUpperCase()} — ${batchTitle}` : batchTitle],
    ['Mã đơn hàng:', orderId, 'Ngày đơn:', String(order?.dateStr || order?.date || '')],
    ['Khách hàng:', customerName, 'SĐT:', customerPhone],
    ['Địa chỉ giao:', shippingAddress || 'Tại cửa hàng'],
  ];

  if (targetBatch) {
    rows.push([
      `Đợt giao số ${targetBatch.batchNo || 1}:`,
      String(targetBatch.date || ''),
      'Tài xế / Người giao:',
      String(targetBatch.driverName || ''),
    ]);
    if (targetBatch.note) {
      rows.push(['Ghi chú chuyến:', String(targetBatch.note)]);
    }
  } else {
    rows.push([
      'Tổng SL đặt:',
      progress.totalOrdered,
      'Đã giao / Còn lại:',
      `${progress.totalDelivered} / ${progress.totalRemaining}`,
    ]);
  }

  rows.push([]);
  rows.push([
    'STT',
    'Mã hàng',
    'Tên hàng hóa',
    'SL đặt',
    targetBatch ? 'SL giao đợt này' : 'Đã giao lũy kế',
    'Còn lại chưa giao',
    'Ghi chú',
  ]);

  const rowsData =
    mode === 'remaining'
      ? progress.itemProgress.filter((it) => it.remainingQty > 0)
      : progress.itemProgress;

  rowsData.forEach((it, idx) => {
    const thisQty = targetBatch
      ? batchMap.get(it.key) ?? batchMap.get(it.productId) ?? 0
      : it.deliveredQty;
    if (targetBatch && thisQty <= 0) return;
    rows.push([
      idx + 1,
      it.productId,
      it.variantName ? `${it.name} (${it.variantName})` : it.name,
      it.orderedQty,
      thisQty,
      it.remainingQty,
      it.remainingQty <= 0 ? 'Đã giao đủ' : `Còn ${it.remainingQty}`,
    ]);
  });

  if (!targetBatch && progress.batches.length > 0) {
    rows.push([]);
    rows.push(['LỊCH SỬ CÁC ĐỢT GIAO HÀNG']);
    rows.push(['Đợt', 'Mã chuyến', 'Ngày giao', 'Người giao', 'Chi tiết hàng hóa', 'Ghi chú']);
    progress.batches.forEach((b) => {
      const summary = (Array.isArray(b.items) ? b.items : [])
        .filter((x) => Number(x.qty) > 0)
        .map((x) => `${x.name || x.productId} x${x.qty}`)
        .join(', ');
      rows.push([
        `Đợt ${b.batchNo || ''}`,
        String(b.id || ''),
        String(b.date || ''),
        String(b.driverName || ''),
        summary,
        String(b.note || ''),
      ]);
    });
  }

  const wb = xlsxLib.utils.book_new();
  const ws = xlsxLib.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 16 },
    { wch: 14 },
    { wch: 32 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 24 },
  ];
  xlsxLib.utils.book_append_sheet(wb, ws, 'Bảng kê giao hàng');

  const safeOrder = orderId.replace(/[^A-Za-z0-9_-]/g, '') || 'DonHang';
  const suffix = targetBatch
    ? `Dot${targetBatch.batchNo || 1}`
    : mode === 'remaining'
    ? 'TonChuaGiao'
    : 'TongHop';
  const fileName = `BangKe_GiaoHang_${safeOrder}_${suffix}.xlsx`;

  return { workbook: wb, fileName };
}

export function exportDeliveryBatchManifest(order = {}, batchOrMode = 'all', options = {}) {
  const { workbook, fileName } = buildDeliveryBatchManifestWorkbook(order, batchOrMode, options);
  if (typeof xlsxLib?.writeFile === 'function' && options?.skipWrite !== true) {
    xlsxLib.writeFile(workbook, fileName);
  }
  return { workbook, fileName };
}
