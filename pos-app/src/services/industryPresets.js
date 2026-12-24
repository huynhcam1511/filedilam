export const INDUSTRY_PRESETS = {
  core: {
    id: 'core',
    name: 'Trục Lõi Chung (Core)',
    version: 'v1.0.0',
    unitDefault: 'Cái / Phần',
    posLabel: 'Quầy Thu tiền (POS)',
    ordersLabel: 'Xem lại Hóa đơn cũ',
    shiftsLabel: 'Mở / Đóng Ca & Checklist',
    inventoryLabel: 'Kho hàng & Thêm món',
    stockInLabel: 'Phiếu Nhập / Xuất kho',
    cashbookLabel: 'Sổ Thu – Chi',
    customersLabel: 'Công nợ KH & NCC',
    itemNoun: 'sản phẩm',
    enableRecipe: true,
    enableShifts: true,
    recipeLabel: 'Định lượng & Giá vốn',
  },
  retail_fnb: {
    id: 'retail_fnb',
    name: 'Bán lẻ & F&B',
    version: 'v1.2.0',
    unitDefault: 'Ly / Phần',
    posLabel: 'Bán hàng & Tính tiền',
    ordersLabel: 'Xem lại Hóa đơn cũ',
    shiftsLabel: 'Mở / Đóng Ca & Checklist',
    inventoryLabel: 'Kho hàng & Thêm món',
    stockInLabel: 'Phiếu Nhập / Xuất kho',
    cashbookLabel: 'Sổ Thu – Chi',
    customersLabel: 'Công nợ KH & NCC',
    itemNoun: 'món / sản phẩm',
    enableRecipe: true,
    recipeLabel: 'Định lượng & Giá vốn',
  },
  fashion: {
    id: 'fashion',
    name: 'Thời trang & Mỹ phẩm',
    version: 'v1.1.0',
    unitDefault: 'Cái / Bộ',
    posLabel: 'Quầy thu ngân (POS)',
    ordersLabel: 'Hóa đơn bán hàng',
    shiftsLabel: 'Mở / Đóng Ca & Checklist',
    inventoryLabel: 'Kho hàng (Size / Màu)',
    stockInLabel: 'Phiếu Nhập / Xuất kho',
    cashbookLabel: 'Sổ Thu – Chi',
    customersLabel: 'Công nợ KH & NCC',
    itemNoun: 'mẫu sản phẩm',
    enableRecipe: true,
    recipeLabel: 'Thành phần Combo / Set',
  },
  construction: {
    id: 'construction',
    name: 'Xây dựng & Vật tư',
    version: 'v1.0.0',
    unitDefault: 'Bao / Cây / m³',
    posLabel: 'Xuất bán vật tư',
    ordersLabel: 'Phiếu xuất công trình',
    shiftsLabel: 'Mở / Chốt Ca xuất kho',
    inventoryLabel: 'Kho Vật tư & Giá bán',
    stockInLabel: 'Nhập vật tư & Đại lý',
    cashbookLabel: 'Sổ Thu – Chi',
    customersLabel: 'Công nợ KH & NCC',
    itemNoun: 'vật tư',
    enableRecipe: true,
    recipeLabel: 'Định mức Vật tư (BOM)',
  },
  transport: {
    id: 'transport',
    name: 'Vận tải & Chành xe',
    version: 'v1.0.0',
    unitDefault: 'Chuyến / Kiện',
    posLabel: 'Lập phiếu vận đơn',
    ordersLabel: 'Danh sách Vận đơn',
    shiftsLabel: 'Chốt Ca điều phối',
    inventoryLabel: 'Bảng giá Tuyến & Xe',
    stockInLabel: 'Chi phí Xe & Nhiên liệu',
    cashbookLabel: 'Sổ Thu – Chi',
    customersLabel: 'Công nợ KH & NCC',
    itemNoun: 'tuyến / gói cước',
    enableRecipe: false,
    recipeLabel: '',
  },
  rental: {
    id: 'rental',
    name: 'Nhà trọ & Phòng cho thuê',
    version: 'v1.0.0',
    unitDefault: 'Phòng / Tháng',
    posLabel: 'Thu tiền phòng & Điện nước',
    ordersLabel: 'Phiếu thu tiền phòng',
    shiftsLabel: 'Chốt sổ thu theo đợt',
    inventoryLabel: 'Danh sách Phòng & Giá',
    stockInLabel: 'Chi bảo trì & Điện nước',
    cashbookLabel: 'Sổ Thu – Chi & Tiền cọc',
    customersLabel: 'Công nợ KH & NCC',
    itemNoun: 'phòng / dịch vụ',
    enableRecipe: false,
    recipeLabel: '',
  },
  grocery: {
    id: 'grocery',
    name: 'Tạp hóa & Siêu thị mini',
    version: 'v1.1.0',
    unitDefault: 'Cái / Thùng / Gói',
    posLabel: 'Quét mã & Tính tiền',
    ordersLabel: 'Hóa đơn bán lẻ',
    shiftsLabel: 'Mở / Đóng Ca & Checklist',
    inventoryLabel: 'Kho hàng & Hạn dùng',
    stockInLabel: 'Phiếu Nhập / Xuất kho',
    cashbookLabel: 'Sổ Thu – Chi',
    customersLabel: 'Công nợ KH & NCC',
    itemNoun: 'mặt hàng',
    enableRecipe: false,
    recipeLabel: '',
  },
  spa_salon: {
    id: 'spa_salon',
    name: 'Spa / Tiệm tóc / Nail',
    version: 'v0.9.0',
    unitDefault: 'Lượt / Gói / Liệu trình',
    posLabel: 'Tính tiền Dịch vụ & Mỹ phẩm',
    ordersLabel: 'Phiếu dịch vụ đã thu',
    shiftsLabel: 'Chốt Ca & Hoa hồng thợ',
    inventoryLabel: 'Bảng giá Dịch vụ & Mỹ phẩm',
    stockInLabel: 'Nhập mỹ phẩm & Vật tư',
    cashbookLabel: 'Sổ Thu – Chi',
    customersLabel: 'Công nợ KH & NCC',
    itemNoun: 'dịch vụ / sản phẩm',
    enableRecipe: true,
    recipeLabel: 'Định lượng Vật tư tiêu hao',
  },
  garage: {
    id: 'garage',
    name: 'Gara & Sửa xe',
    version: 'v0.9.0',
    unitDefault: 'Lần / Cái / Bộ',
    posLabel: 'Lập phiếu sửa chữa & Thay thế',
    ordersLabel: 'Lịch sử Phiếu sửa xe',
    shiftsLabel: 'Mở / Chốt Ca xưởng',
    inventoryLabel: 'Kho Phụ tùng & Công thợ',
    stockInLabel: 'Nhập phụ tùng & NCC',
    cashbookLabel: 'Sổ Thu – Chi',
    customersLabel: 'Công nợ KH & NCC',
    itemNoun: 'phụ tùng / hạng mục',
    enableRecipe: true,
    recipeLabel: 'Combo Bảo dưỡng định kỳ',
  },
  wedding: {
    id: 'wedding',
    name: 'Cưới hỏi & Studio',
    version: 'v0.9.0',
    unitDefault: 'Gói / Bộ / Hợp đồng',
    posLabel: 'Lập hợp đồng & Thu cọc',
    ordersLabel: 'Phiếu thu & Hợp đồng cưới',
    shiftsLabel: 'Chốt sổ thu theo ngày',
    inventoryLabel: 'Gói chụp, Váy cưới & Trang trí',
    stockInLabel: 'Chi phí Ekip, Hoa & Giặt ủi',
    cashbookLabel: 'Sổ Thu – Chi & Tiền cọc',
    customersLabel: 'Công nợ KH & NCC',
    itemNoun: 'gói dịch vụ / trang phục',
    enableRecipe: true,
    recipeLabel: 'Thành phần Gói cưới trọn gói',
  },
  interior: {
    id: 'interior',
    name: 'Nội thất & Thi công',
    version: 'v0.9.0',
    unitDefault: 'Bộ / m² / Hạng mục',
    posLabel: 'Báo giá & Thu tiền công trình',
    ordersLabel: 'Đơn hàng & Phiếu bàn giao',
    shiftsLabel: 'Chốt thu theo đợt',
    inventoryLabel: 'Danh mục Sản phẩm & Vật liệu',
    stockInLabel: 'Nhập gỗ, Phụ kiện & Xưởng',
    cashbookLabel: 'Sổ Thu – Chi & Tạm ứng',
    customersLabel: 'Công nợ KH & NCC',
    itemNoun: 'hạng mục / sản phẩm',
    enableRecipe: true,
    recipeLabel: 'Định mức Vật tư thi công',
  },
  ecom: {
    id: 'ecom',
    name: 'Bán hàng Online & Sàn TMĐT',
    version: 'v1.4.0',
    unitDefault: 'Cái / Bó / Kiện',
    posLabel: 'Lên đơn Online & Sỉ',
    ordersLabel: 'Đơn hàng & Đối soát COD',
    shiftsLabel: 'Mở / Đóng Ca & Checklist',
    inventoryLabel: 'Kho hàng & Combo sỉ/lẻ',
    stockInLabel: 'Phiếu Nhập / Xuất kho',
    cashbookLabel: 'Thu – Chi & Tiền COD',
    customersLabel: 'Công nợ KH & NCC',
    itemNoun: 'sản phẩm / combo',
    enableRecipe: true,
    recipeLabel: 'Combo / Set đóng gói',
    enableShifts: false,
    enableChannel: true,
    enableShipping: true,
  },
};

export const ECOM_CHANNELS = [
  'Shopee',
  'TikTok Shop',
  'Zalo / FB',
  'Khách sỉ / Đại lý',
  'Tại quầy',
  'Lazada',
  'Website',
  'Khác',
];

export const CHANNEL_BRAND_STYLES = {
  Shopee: { badge: 'bg-orange-50 text-[#EE4D2D] border border-orange-200', hex: '#EE4D2D' },
  'TikTok Shop': { badge: 'bg-slate-900 text-white border border-slate-900', hex: '#111827' },
  'Zalo / FB': { badge: 'bg-blue-50 text-[#0068FF] border border-blue-200', hex: '#0068FF' },
  Lazada: { badge: 'bg-indigo-50 text-indigo-700 border border-indigo-200', hex: '#4F46E5' },
  'Khách sỉ / Đại lý': { badge: 'bg-emerald-50 text-emerald-700 border border-emerald-200', hex: '#059669' },
  Website: { badge: 'bg-violet-50 text-violet-700 border border-violet-200', hex: '#7C3AED' },
  'Tại quầy': { badge: 'bg-slate-100 text-slate-700 border border-slate-200', hex: '#64748b' },
};

export function getChannelBrandStyle(channel) {
  return CHANNEL_BRAND_STYLES[channel] || { badge: 'bg-slate-100 text-slate-700 border border-slate-200', hex: '#64748b' };
}

export const CHANNEL_DEFAULTS = {
  Shopee: { carrier: 'Shopee Express (SPX)', feeRate: 0.08 },
  'TikTok Shop': { carrier: 'J&T Express', feeRate: 0.07 },
  Lazada: { carrier: 'GHN', feeRate: 0.075 },
  'Zalo / FB': { carrier: 'GHTK', feeRate: 0 },
  'Khách sỉ / Đại lý': { carrier: 'GHN', feeRate: 0 },
  Website: { carrier: 'Viettel Post', feeRate: 0 },
  'Tại quầy': { carrier: 'Nội bộ', feeRate: 0 },
};

export function getChannelDefaults(channel) {
  return CHANNEL_DEFAULTS[channel] || { carrier: '', feeRate: 0 };
}

export const SHIPPING_CARRIERS = [
  'Shopee Express (SPX)',
  'GHN',
  'GHTK',
  'J&T Express',
  'Viettel Post',
  'Nội bộ',
  'Khác',
];

export const SHIPPING_STATUSES = [
  { id: 'new', label: 'Mới', tone: 'slate' },
  { id: 'shipping', label: 'Đang giao', tone: 'sky' },
  { id: 'completed', label: 'Hoàn thành', tone: 'emerald' },
  { id: 'returned', label: 'Hoàn', tone: 'amber' },
  { id: 'cancelled', label: 'Hủy', tone: 'rose' },
];

export function getCodStatusInfo(order, todayKey = new Date().toISOString().slice(0, 10)) {
  if (!order || order.paymentMethod !== 'cod') {
    return { code: 'none', label: 'Không áp dụng', tone: 'slate' };
  }
  if (order.shippingStatus === 'returned' || order.shippingStatus === 'cancelled' || order.codStatus === 'failed') {
    return { code: 'failed', label: 'Giao thất bại', tone: 'rose' };
  }
  if (order.codStatus === 'received') {
    return { code: 'received', label: 'Đã nhận COD', tone: 'emerald' };
  }
  const expected = String(order.expectedCodDate || '').trim();
  if (expected && expected < todayKey) {
    return { code: 'overdue', label: 'COD quá hạn', tone: 'amber' };
  }
  return { code: 'pending', label: 'COD chờ về', tone: 'sky' };
}

export function getIndustryPreset(industryId) {
  const base = INDUSTRY_PRESETS[industryId] || INDUSTRY_PRESETS.core;
  return {
    enableShifts: true,
    enableChannel: industryId === 'fashion' || industryId === 'ecom',
    enableShipping: industryId === 'fashion' || industryId === 'ecom',
    ...base,
  };
}
