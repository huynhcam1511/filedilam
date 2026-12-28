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
    defaultShopName: 'Cửa hàng của tôi',
    orderTargetLabel: 'Ghi chú đơn hàng',
    orderTargetPlaceholder: 'VD: Giao buổi chiều, gói kỹ...',
    itemNoun: 'sản phẩm',
    itemUnit: 'sản phẩm',
    ownerTitle: 'Chủ cửa hàng',
    itemPlaceholder: 'VD: Sản phẩm mẫu',
    variantPlaceholder: 'VD: Phân loại 1 / Size M',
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
    defaultShopName: 'Tiệm Cà Phê & Bánh',
    orderTargetLabel: 'Số bàn / Ghi chú',
    orderTargetPlaceholder: 'VD: Bàn 02 / Mang về',
    itemNoun: 'món',
    itemUnit: 'món',
    ownerTitle: 'Chủ tiệm',
    itemPlaceholder: 'VD: Cà phê sữa đá',
    variantPlaceholder: 'VD: Size L / Ít đá',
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
    defaultShopName: 'Shop Thời Trang & Mỹ Phẩm',
    orderTargetLabel: 'Ghi chú đơn hàng',
    orderTargetPlaceholder: 'VD: Đổi size trong 3 ngày, gói quà...',
    itemNoun: 'mẫu sản phẩm',
    itemUnit: 'sản phẩm',
    ownerTitle: 'Chủ shop',
    itemPlaceholder: 'VD: Áo sơ mi Linen trắng',
    variantPlaceholder: 'VD: Size M / Màu trắng',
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
    defaultShopName: 'Kho Vật Tư Xây Dựng',
    orderTargetLabel: 'Công trình / Chủ thầu',
    orderTargetPlaceholder: 'VD: Công trình Q.7 - Anh Hùng',
    itemNoun: 'vật tư',
    itemUnit: 'vật tư',
    ownerTitle: 'Chủ cửa hàng',
    itemPlaceholder: 'VD: Xi măng Hà Tiên PCB40',
    variantPlaceholder: 'VD: Bao 50kg / Giao tận nơi',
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
    defaultShopName: 'Chành Xe & Vận Tải',
    orderTargetLabel: 'Biển số / Người gửi',
    orderTargetPlaceholder: 'VD: 51C-123.45 • Anh Tuấn',
    itemNoun: 'tuyến / gói cước',
    itemUnit: 'kiện',
    ownerTitle: 'Quản lý',
    itemPlaceholder: 'VD: Tuyến TP.HCM – Cần Thơ',
    variantPlaceholder: 'VD: Kiện nhỏ / Hàng dễ vỡ',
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
    defaultShopName: 'Nhà Trọ & Căn Hộ Dịch Vụ',
    orderTargetLabel: 'Số phòng / Khách thuê',
    orderTargetPlaceholder: 'VD: Phòng 201 - Anh Minh',
    itemNoun: 'phòng / dịch vụ',
    itemUnit: 'phòng',
    ownerTitle: 'Chủ nhà trọ',
    itemPlaceholder: 'VD: Phòng 201 (Có máy lạnh)',
    variantPlaceholder: 'VD: 2 người / Kèm gửi xe',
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
    defaultShopName: 'Tạp Hóa & Siêu Thị Mini',
    orderTargetLabel: 'Ghi chú đơn hàng',
    orderTargetPlaceholder: 'VD: Giao tận nhà, lấy thùng nguyên...',
    itemNoun: 'mặt hàng',
    itemUnit: 'sản phẩm',
    ownerTitle: 'Chủ cửa hàng',
    itemPlaceholder: 'VD: Sữa tươi Vinamilk 1L',
    variantPlaceholder: 'VD: Lốc 4 hộp / Thùng 48 hộp',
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
    defaultShopName: 'Spa & Salon Làm Đẹp',
    orderTargetLabel: 'Giường / KTV thực hiện',
    orderTargetPlaceholder: 'VD: Giường 2 - KTV Vy',
    itemNoun: 'dịch vụ / sản phẩm',
    itemUnit: 'dịch vụ',
    ownerTitle: 'Chủ spa',
    itemPlaceholder: 'VD: Chăm sóc da chuyên sâu',
    variantPlaceholder: 'VD: Gói 60 phút / Liệu trình 5 buổi',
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
    defaultShopName: 'Gara Ô Tô & Sửa Xe',
    orderTargetLabel: 'Biển số xe / Dòng xe',
    orderTargetPlaceholder: 'VD: 51A-888.99 (Vios)',
    itemNoun: 'phụ tùng / hạng mục',
    itemUnit: 'hạng mục',
    ownerTitle: 'Chủ xưởng',
    itemPlaceholder: 'VD: Thay nhớt tổng hợp 5W-30',
    variantPlaceholder: 'VD: Xe 4 chỗ / Chính hãng',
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
    defaultShopName: 'Studio Áo Cưới & Sự Kiện',
    orderTargetLabel: 'Cô dâu & Chú rể / Ngày tiệc',
    orderTargetPlaceholder: 'VD: Anh Minh & Chị Hoa (20/12)',
    itemNoun: 'gói dịch vụ / trang phục',
    itemUnit: 'dịch vụ',
    ownerTitle: 'Quản lý',
    itemPlaceholder: 'VD: Gói chụp Pre-wedding ngoại cảnh',
    variantPlaceholder: 'VD: Kèm 2 váy cưới / Quay phóng sự',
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
    defaultShopName: 'Nội Thất & Thi Công',
    orderTargetLabel: 'Công trình / Chủ nhà',
    orderTargetPlaceholder: 'VD: Căn hộ Vinhomes A12',
    itemNoun: 'hạng mục / sản phẩm',
    itemUnit: 'hạng mục',
    ownerTitle: 'Chủ xưởng',
    itemPlaceholder: 'VD: Tủ bếp gỗ MDF chống ẩm An Cường',
    variantPlaceholder: 'VD: Phủ Melamine / Đo theo m dài',
    enableRecipe: true,
    recipeLabel: 'Định mức Vật tư thi công',
  },
  ecom: {
    id: 'ecom',
    name: 'Bán hàng Online & Sàn TMĐT',
    version: 'v1.6.0',
    unitDefault: 'Cái / Bó / Kiện',
    posLabel: 'Lên đơn Online & Sỉ',
    ordersLabel: 'Đơn hàng & Đối soát COD',
    shiftsLabel: 'Mở / Đóng Ca & Checklist',
    inventoryLabel: 'Kho hàng & Combo sỉ/lẻ',
    stockInLabel: 'Phiếu Nhập / Xuất kho',
    cashbookLabel: 'Thu – Chi & Tiền COD',
    customersLabel: 'Công nợ KH & NCC',
    defaultShopName: 'Shop Bán Hàng Online',
    orderTargetLabel: 'Ghi chú đóng gói / giao hàng',
    orderTargetPlaceholder: 'VD: Hàng dễ vỡ, kiểm hàng trước khi nhận...',
    itemNoun: 'sản phẩm / combo',
    itemUnit: 'sản phẩm',
    ownerTitle: 'Chủ shop',
    itemPlaceholder: 'VD: Bó hoa kẽm nhung tone pastel',
    variantPlaceholder: 'VD: Hộp quà / Kèm thiệp chúc mừng',
    enableRecipe: true,
    recipeLabel: 'Combo / Set đóng gói',
    enableShifts: true,
    enableChannel: true,
    enableShipping: true,
  },
};

const SUB_INDUSTRY_SPECS = [
  { id: 'coffee_tea', demoBaseId: 'retail_fnb', name: 'Cà phê & Trà sữa', defaultShopName: 'Tiệm Cà Phê & Trà Sữa', shortDesc: 'Quán cà phê, trà sữa, đồ uống mang đi', itemPlaceholder: 'VD: Trà sữa Oolong kem cheese', variantPlaceholder: 'VD: Size L / 50% đường / Ít đá' },
  { id: 'cosmetics', demoBaseId: 'fashion', name: 'Mỹ phẩm & Nước hoa', defaultShopName: 'Shop Mỹ Phẩm & Nước Hoa', shortDesc: 'Mỹ phẩm, skincare, nước hoa chính hãng', itemPlaceholder: 'VD: Serum Vitamin C 30ml', variantPlaceholder: 'VD: Chai 30ml / Lô HSD 12/2027' },
  { id: 'pharmacy', demoBaseId: 'grocery', name: 'Nhà thuốc & Quầy thuốc', defaultShopName: 'Nhà Thuốc & Quầy Thuốc', itemPlaceholder: 'VD: Vitamin C 500mg Hộp 100v', variantPlaceholder: 'VD: Vỉ 10 viên / Cảnh báo cận date' },
  { id: 'electronics', demoBaseId: 'grocery', name: 'Điện tử & Điện máy', defaultShopName: 'Cửa Hàng Điện Tử & Điện Máy', itemPlaceholder: 'VD: Tai nghe Bluetooth TWS', variantPlaceholder: 'VD: IMEI / Bảo hành 12 tháng' },
  { id: 'mom_baby', demoBaseId: 'fashion', name: 'Mẹ & Bé', defaultShopName: 'Shop Mẹ & Bé', itemPlaceholder: 'VD: Sữa bột công thức 800g', variantPlaceholder: 'VD: Số 1 (0–6 tháng) / Lon 800g' },
  { id: 'restaurant', demoBaseId: 'retail_fnb', name: 'Quán ăn & Nhà hàng', defaultShopName: 'Quán Ăn & Nhà Hàng', itemPlaceholder: 'VD: Lẩu thái hải sản (Nồi lớn)', variantPlaceholder: 'VD: Kèm bún + rau tươi' },
  { id: 'hotel_homestay', demoBaseId: 'rental', name: 'Khách sạn & Homestay', defaultShopName: 'Khách Sạn & Homestay', orderTargetLabel: 'Số phòng / Khách lưu trú', orderTargetPlaceholder: 'VD: Phòng 302 - Anh Tuấn', itemPlaceholder: 'VD: Phòng Deluxe Ban Công (1 đêm)', variantPlaceholder: 'VD: 2 người lớn / Bao ăn sáng' },
  { id: 'clinic', demoBaseId: 'spa_salon', name: 'Phòng khám & Nha khoa', defaultShopName: 'Phòng Khám & Nha Khoa', orderTargetLabel: 'Bệnh nhân / Phòng khám', orderTargetPlaceholder: 'VD: Anh Minh - Phòng 01', itemPlaceholder: 'VD: Khám tổng quát & Cạo vôi răng', variantPlaceholder: 'VD: Gói chăm sóc định kỳ' },
  { id: 'workshop', demoBaseId: 'construction', name: 'Xưởng sản xuất & Gia công', defaultShopName: 'Xưởng Sản Xuất & Gia Công', orderTargetLabel: 'Lệnh SX / Khách đặt', orderTargetPlaceholder: 'VD: Lệnh SX-018 • Đại lý Bình Dương', itemPlaceholder: 'VD: Gia công lô sản phẩm theo đơn', variantPlaceholder: 'VD: Định mức BOM tự trừ nguyên liệu' },
  { id: 'central_kitchen', demoBaseId: 'retail_fnb', name: 'Xưởng bánh & Bếp trung tâm', defaultShopName: 'Xưởng Bánh & Bếp Trung Tâm', itemPlaceholder: 'VD: Bánh kem Bắp size 20cm', variantPlaceholder: 'VD: Mẻ 10 ổ / Giao chi nhánh' },
];

SUB_INDUSTRY_SPECS.forEach((spec) => {
  const parent = INDUSTRY_PRESETS[spec.demoBaseId] || INDUSTRY_PRESETS.retail_fnb;
  INDUSTRY_PRESETS[spec.id] = {
    ...parent,
    ...spec,
  };
});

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
  'Khách sỉ / Đại lý': { badge: 'bg-slate-100 text-slate-800 border border-slate-200', hex: '#334155' },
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

export const BUSINESS_TYPES = {
  commerce: {
    id: 'commerce',
    shortTag: 'TM',
    label: 'Thương mại',
    description: 'Bật POS bán hàng, Kho thành phẩm, Nhập NCC, Đối soát giao hàng / COD.',
    features: ['pos', 'inventory', 'stock_in', 'orders'],
  },
  production: {
    id: 'production',
    shortTag: 'SX',
    label: 'Sản xuất',
    description: 'Bật Nguyên vật liệu & Công thức Định lượng (BOM) tự trừ kho.',
    features: ['materials', 'bom', 'production'],
  },
  service: {
    id: 'service',
    shortTag: 'DV',
    label: 'Dịch vụ',
    description: 'Bật tính Hoa hồng nhân viên/KTV, dịch vụ/gói liệu trình, Đặt lịch / Lịch hẹn & Tiền cọc.',
    features: ['bookings', 'commission', 'service_packages'],
  },
};

export const BUSINESS_TYPE_LIST = Object.values(BUSINESS_TYPES);

export const VALID_BUSINESS_TYPE_IDS = ['commerce', 'production', 'service'];

export const LEGACY_INDUSTRY_ALIAS = {
  fnb: 'retail_fnb',
  food_beverage: 'retail_fnb',
  cafe: 'coffee_tea',
  coffee: 'coffee_tea',
  tea: 'coffee_tea',
  milk_tea: 'coffee_tea',
  bakery: 'retail_fnb',
  snacks: 'retail_fnb',
  fastfood: 'retail_fnb',
  flower: 'retail_fnb',
  camera_rental: 'rental',
  suit_rental: 'rental',
  apartment_rental: 'rental',
  room_rental: 'rental',
  wedding_rental: 'wedding',
  bridal: 'wedding',
  cleaning: 'spa_salon',
  laundry: 'spa_salon',
  salon: 'spa_salon',
  nail: 'spa_salon',
  real_estate: 'construction',
  bds: 'construction',
  auto: 'garage',
  moto: 'garage',
  online: 'ecom',
  retail: 'grocery',
  mini_mart: 'grocery',
  hotel: 'hotel_homestay',
  homestay: 'hotel_homestay',
  dental: 'clinic',
  manufacturing: 'workshop',
};

const INDUSTRY_SHORT_DESCS = {
  core: 'Quản lý bán hàng, kho và sổ quỹ',
  retail_fnb: 'Quán ăn, đồ uống, tiệm bánh & bán lẻ',
  coffee_tea: 'Quán cà phê, trà sữa, đồ uống mang đi',
  fashion: 'Cửa hàng quần áo, giày dép, phụ kiện',
  construction: 'Vật liệu xây dựng, điện nước, công trình',
  transport: 'Chành xe, vận chuyển & điều phối tuyến',
  rental: 'Nhà trọ, phòng cho thuê & thiết bị',
  grocery: 'Tạp hóa, siêu thị mini & hàng tiêu dùng',
  spa_salon: 'Spa, tiệm tóc, nail & chăm sóc sắc đẹp',
  garage: 'Gara ô tô, sửa xe máy & phụ tùng',
  wedding: 'Studio áo cưới, chụp ảnh & sự kiện',
  interior: 'Xưởng nội thất, gỗ & thi công trọn gói',
  ecom: 'Bán hàng Online, đơn giao & đối soát COD',
  restaurant: 'Nhà hàng, quán ăn & đặt bàn',
  hotel_homestay: 'Khách sạn, homestay & lưu trú',
  clinic: 'Phòng khám, nha khoa & chăm sóc sức khỏe',
  workshop: 'Xưởng sản xuất, gia công & định mức BOM',
  central_kitchen: 'Xưởng bánh, bếp trung tâm & chi nhánh',
};

export function normalizeIndustryId(industryId) {
  const clean = String(industryId || '').trim().toLowerCase();
  if (!clean) return 'retail_fnb';
  return LEGACY_INDUSTRY_ALIAS[clean] || clean;
}

export function getIndustryPreset(industryId) {
  const raw = String(industryId || '').trim().toLowerCase();
  const mapped = LEGACY_INDUSTRY_ALIAS[raw] || raw;
  const base = INDUSTRY_PRESETS[raw] || INDUSTRY_PRESETS[mapped] || INDUSTRY_PRESETS.core;
  const resolvedBase = base.demoBaseId || base.id || mapped || 'core';
  const hasBom = base.hasBom ?? base.enableRecipe !== false;
  const shortDesc = base.shortDesc || INDUSTRY_SHORT_DESCS[base.id] || INDUSTRY_SHORT_DESCS[resolvedBase] || 'Quản lý bán hàng, kho và tài chính';
  return {
    enableShifts: true,
    enableChannel: resolvedBase === 'fashion' || resolvedBase === 'ecom',
    enableShipping: resolvedBase === 'fashion' || resolvedBase === 'ecom',
    hasBom,
    shortDesc,
    ...base,
  };
}

export function resolveIndustryPreset(industryId) {
  const normalized = normalizeIndustryId(industryId);
  if (INDUSTRY_PRESETS[normalized]) {
    return getIndustryPreset(normalized);
  }
  return getIndustryPreset('retail_fnb');
}

export function getDefaultBusinessTypesForIndustry(industryId) {
  const norm = normalizeIndustryId(industryId);
  if (['retail_fnb', 'coffee_tea', 'restaurant', 'central_kitchen'].includes(norm)) {
    return ['commerce', 'production'];
  }
  if (['grocery', 'fashion', 'ecom', 'cosmetics', 'pharmacy', 'electronics', 'mom_baby'].includes(norm)) {
    return ['commerce'];
  }
  if (['spa_salon', 'garage', 'rental', 'wedding', 'hotel_homestay', 'clinic', 'transport'].includes(norm)) {
    return ['service', 'commerce'];
  }
  if (['construction', 'interior', 'workshop'].includes(norm)) {
    const preset = resolveIndustryPreset(norm);
    return preset.hasBom ? ['commerce', 'production'] : ['commerce', 'service'];
  }
  return ['commerce'];
}

export function resolveWorkspaceBusinessTypes(workspace) {
  const raw = workspace?.businessTypes;
  if (Array.isArray(raw)) {
    const cleaned = Array.from(
      new Set(raw.map((t) => String(t || '').trim().toLowerCase()).filter((t) => VALID_BUSINESS_TYPE_IDS.includes(t)))
    );
    if (cleaned.length > 0) return cleaned;
  }
  return getDefaultBusinessTypesForIndustry(workspace?.industryId || workspace?.industry);
}
