import * as XLSX from 'xlsx';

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
