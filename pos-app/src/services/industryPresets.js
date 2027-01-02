export const CORE_12_MODULES = [
  {
    id: 'production_orders',
    order: 1,
    label: 'Lệnh sản xuất',
    groupId: 'warehouse',
    groupLabel: 'Kho hàng',
    tabId: 'production_orders',
    tabIds: ['production_orders'],
    recordPrefix: 'MFG',
    recordPrefixes: ['MFG-XXXXXX'],
    description: 'Lập lệnh sản xuất theo mẻ, dự trù định lượng BOM tự động và tính giá vốn thành phẩm.',
  },
  {
    id: 'branch_transfer',
    order: 2,
    label: 'Chuyển kho & Chia CN',
    groupId: 'warehouse',
    groupLabel: 'Kho hàng',
    tabId: 'branch_transfer',
    tabIds: ['branch_transfer'],
    recordPrefix: 'TRF',
    recordPrefixes: ['TRF-XXXXXX', 'CHK-XXXXXX'],
    description: 'Điều chuyển hàng liên chi nhánh 2 bước, theo dõi hàng đi đường và chia hàng loạt.',
  },
  {
    id: 'variants_matrix',
    order: 3,
    label: 'Biến thể & Quy đổi',
    groupId: 'goods',
    groupLabel: 'Hàng hóa',
    tabId: 'variants_matrix',
    tabIds: ['variants_matrix', 'product_options'],
    recordPrefix: 'VAR',
    recordPrefixes: ['VAR-XXXXXX'],
    description: 'Lưới ma trận Size × Màu, quy đổi 3 cấp đơn vị và in tem nhãn mã vạch.',
  },
  {
    id: 'lot_expiry',
    order: 4,
    label: 'Lô hàng & Hạn sử dụng',
    groupId: 'warehouse',
    groupLabel: 'Kho hàng',
    tabId: 'lot_expiry',
    tabIds: ['lot_expiry'],
    recordPrefix: 'LOT',
    recordPrefixes: ['LOT-XXXXXX'],
    description: 'Theo dõi số lô, hạn sử dụng FEFO, cảnh báo cận date, thu hồi lô và nhật ký GPP.',
  },
  {
    id: 'serial_warranty',
    order: 5,
    label: 'Bảo hành & Sửa chữa',
    groupId: 'sales',
    groupLabel: 'Bán hàng & Vận đơn',
    tabId: 'serial_warranty',
    tabIds: ['serial_warranty'],
    recordPrefix: 'SER',
    recordPrefixes: ['SER-XXXXXX', 'WRT-XXXXXX', 'RO-XXXXXX', 'LND-XXXXXX', 'LAB-XXXXXX'],
    description: 'Quản lý IMEI/Serial, tra cứu bảo hành 1s, phiếu sửa chữa, gara, giặt sấy và Labo.',
  },
  {
    id: 'bookings_timeline',
    order: 6,
    label: 'Đặt lịch & Lịch hẹn',
    groupId: 'sales',
    groupLabel: 'Bán hàng & Vận đơn',
    tabId: 'bookings',
    tabIds: ['bookings'],
    recordPrefix: 'BOK',
    recordPrefixes: ['BOK-XXXXXX', 'BKG-XXXXXX'],
    description: 'Lịch hẹn Day Timeline theo KTV/Bác sĩ/Giường/Sân và đơn đặt giao theo giờ.',
  },
  {
    id: 'service_packages',
    order: 7,
    label: 'Thẻ liệu trình & Gói buổi',
    groupId: 'customers',
    groupLabel: 'Khách hàng',
    tabId: 'service_packages',
    tabIds: ['service_packages'],
    recordPrefix: 'PKG',
    recordPrefixes: ['PKG-XXXXXX'],
    description: 'Quản lý thẻ liệu trình, gói hội viên, check-in trừ buổi, ảnh Trước–Sau và hoa hồng KTV.',
  },
  {
    id: 'table_kds_qr',
    order: 8,
    label: 'Sơ đồ bàn & QR Menu',
    groupId: 'sales',
    groupLabel: 'Bán hàng & Vận đơn',
    tabId: 'table_map',
    tabIds: ['table_map', 'kitchen'],
    recordPrefix: 'KTK',
    recordPrefixes: ['KTK-XXXXXX'],
    description: 'Sơ đồ bàn/giường, tách gộp bàn, QR Menu tại bàn, báo hết món và bếp/bar đa trạm.',
  },
  {
    id: 'weight_pricing',
    order: 9,
    label: 'Cân ký, Định lượng & Hao hụt',
    groupId: 'warehouse',
    groupLabel: 'Kho hàng',
    tabId: 'loss_adjustments',
    tabIds: ['loss_adjustments'],
    recordPrefix: 'ADJ',
    recordPrefixes: ['ADJ-XXXXXX'],
    description: 'Cân ký trừ bì, tính mét/m²/tuổi vàng trên POS và ghi nhận sơ chế/hao hụt kho.',
  },
  {
    id: 'fleet_consignment',
    order: 10,
    label: 'Chuyến xe & Đối soát',
    groupId: 'sales',
    groupLabel: 'Bán hàng & Vận đơn',
    tabId: 'fleet_consignment',
    tabIds: ['fleet_consignment'],
    recordPrefix: 'TRP',
    recordPrefixes: ['TRP-XXXXXX', 'WB-XXXXXX', 'DLV-XXXXXX'],
    description: 'Điều phối chuyến xe, vận đơn ký gửi, giao nhiều đợt và đối soát COD sàn/ĐVVC.',
  },
  {
    id: 'rental_deposit',
    order: 11,
    label: 'Hợp đồng & Cho thuê',
    groupId: 'sales',
    groupLabel: 'Bán hàng & Vận đơn',
    tabId: 'rental_contracts',
    tabIds: ['rental_contracts', 'rental_schedule', 'post_production'],
    recordPrefix: 'CONT',
    recordPrefixes: ['CONT-XXXXXX', 'RNT-XXXXXX', 'PST-XXXXXX'],
    description: 'Hợp đồng dịch vụ/thi công nhiều đợt, cọc giữ chân riêng, ma trận lịch thuê và hậu kỳ.',
  },
  {
    id: 'utility_billing',
    order: 12,
    label: 'Phòng & Chốt Điện – Nước',
    groupId: 'sales',
    groupLabel: 'Bán hàng & Vận đơn',
    tabId: 'utility_billing',
    tabIds: ['utility_billing'],
    recordPrefix: 'UTL',
    recordPrefixes: ['UTL-XXXXXX', 'ROM-XXXXXX'],
    description: 'Sơ đồ phòng/ki-ốt/pallet, chốt chỉ số điện nước 1 màn và xuất bill VietQR hàng loạt.',
  },
];

export const CORE_12_MODULES_MAP = Object.fromEntries(
  CORE_12_MODULES.map((m) => [m.id, m])
);

const CORE_12_MODULE_ID_SET = new Set(CORE_12_MODULES.map((m) => m.id));

export const DEFAULT_POS_FEATURES = Object.freeze({
  weightScale: false,
  fnbModifiers: false,
  tableServiceMode: false,
  sampleImage: false,
  lineDetailCollapsed: true,
});

const L1_POS_FEATURES_CONFIG = {
  retail_fnb: {
    posFeatures: { weightScale: false, fnbModifiers: true, tableServiceMode: true, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  restaurant: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: true, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  central_kitchen: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: true, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  grocery: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  seafood_fresh: {
    posFeatures: { weightScale: true, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  retail_general: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  fashion: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  beauty_cosmetics: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  mom_baby: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  pharmacy: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  medical_clinic: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: true, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo phòng',
  },
  spa_salon: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: true, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo giường',
  },
  wedding: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: true, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  flower_gift: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: true, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  electronics: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  garage: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: true, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  transport: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  construction: {
    posFeatures: { weightScale: true, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  interior: {
    posFeatures: { weightScale: true, fnbModifiers: false, tableServiceMode: false, sampleImage: true, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  rental: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: true, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo phòng',
  },
  equipment_rental: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  sports_fitness: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  books_stationery: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: true, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  jewelry_watch: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  pet_agri: {
    posFeatures: { weightScale: true, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  textile_garment: {
    posFeatures: { weightScale: true, fnbModifiers: false, tableServiceMode: false, sampleImage: true, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  manufacturing_craft: {
    posFeatures: { weightScale: true, fnbModifiers: false, tableServiceMode: false, sampleImage: true, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  laundry_cleaning: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
  education_tutoring: {
    posFeatures: { weightScale: false, fnbModifiers: false, tableServiceMode: false, sampleImage: false, lineDetailCollapsed: true },
    tableModeLabel: 'Theo bàn',
  },
};

const L2_POS_FEATURES_OVERRIDES = {
  seafood_restaurant: { posFeatures: { weightScale: true } },
  rice_grain_store: { posFeatures: { weightScale: true } },
  tailor_ao_dai: { posFeatures: { sampleImage: true } },
  phone_repair_shop: { posFeatures: { sampleImage: true } },
  ac_fridge_repair: { posFeatures: { sampleImage: true } },
  advertising_signage: { posFeatures: { weightScale: true } },
  martial_arts_swim: { posFeatures: { tableServiceMode: true }, tableModeLabel: 'Theo bàn' },
};

const BASE_L1_LABELS = {
  shiftsLabel: 'Mở / Đóng Ca & Checklist',
  stockInLabel: 'Phiếu Nhập / Xuất kho',
  cashbookLabel: 'Sổ Thu – Chi',
  customersLabel: 'Công nợ KH & NCC',
  readyForOnboarding: false,
  enableRecipe: true,
  enableShifts: true,
  hasBom: true,
  enableSessionPackages: false,
  enableKitchenFlow: false,
  enableTicketFlow: false,
  enableGiftCard: false,
  enableContractMilestones: false,
  enableUtilityMeter: false,
  enableVehicleTracking: false,
};

const RAW_INDUSTRY_CATEGORIES_L1 = [
  {
    ...BASE_L1_LABELS,
    id: 'retail_fnb',
    indCode: 'IND-482910',
    order: 1,
    name: 'Cà phê, Trà sữa & Đồ uống',
    shortDesc: 'Quán cà phê, trà sữa, nước ép, kem & đồ uống mang đi',
    version: 'v1.2.0',
    unitDefault: 'Ly / Phần',
    demoBaseId: 'retail_fnb',
    defaultShopName: 'Tiệm Cà Phê & Bánh',
    posLabel: 'Bán hàng & Tính tiền',
    ordersLabel: 'Xem lại Hóa đơn cũ',
    inventoryLabel: 'Kho hàng & Thêm món',
    orderTargetLabel: 'Số bàn / Ghi chú',
    orderTargetPlaceholder: 'VD: Bàn 02 / Mang về',
    itemNoun: 'món',
    itemUnit: 'món',
    ownerTitle: 'Chủ tiệm',
    itemPlaceholder: 'VD: Cà phê sữa đá',
    variantPlaceholder: 'VD: Size L / Ít đá',
    recipeLabel: 'Định lượng & Giá vốn',
    enableChannel: false,
    enableShipping: false,
    enableKitchenFlow: true,
    modules: ['table_kds_qr', 'variants_matrix', 'fleet_consignment'],
    moduleLabels: {
      table_kds_qr: 'Sơ đồ bàn, QR Menu & Barista KDS',
      variants_matrix: 'Size, Đá, Đường & Topping',
      fleet_consignment: 'Đối soát App Giao đồ ăn',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'restaurant',
    indCode: 'IND-594820',
    order: 2,
    name: 'Quán ăn & Nhà hàng',
    shortDesc: 'Nhà hàng, quán ăn, lẩu nướng, bún phở & đặt bàn',
    version: 'v1.1.0',
    unitDefault: 'Phần / Nồi',
    demoBaseId: 'restaurant',
    defaultShopName: 'Quán Ăn & Nhà Hàng',
    posLabel: 'Gọi món & Tính tiền bàn',
    ordersLabel: 'Xem lại Hóa đơn cũ',
    inventoryLabel: 'Thực đơn & Nguyên liệu',
    orderTargetLabel: 'Số bàn / Khu vực',
    orderTargetPlaceholder: 'VD: Bàn 05 - Sân vườn / Mang về',
    itemNoun: 'món ăn',
    itemUnit: 'món',
    ownerTitle: 'Chủ quán',
    itemPlaceholder: 'VD: Lẩu thái hải sản (Nồi lớn)',
    variantPlaceholder: 'VD: Kèm bún + rau tươi',
    recipeLabel: 'Định lượng Món ăn (BOM)',
    enableChannel: false,
    enableShipping: false,
    enableKitchenFlow: true,
    modules: ['table_kds_qr', 'variants_matrix', 'fleet_consignment', 'weight_pricing', 'bookings_timeline'],
    moduleLabels: {
      table_kds_qr: 'Sơ đồ bàn, QR Menu & Bếp Đa trạm',
      variants_matrix: 'Size, Topping & Set Buffet',
      fleet_consignment: 'Đối soát App Giao đồ ăn',
      weight_pricing: 'Cân hải sản & Món thời giá',
      bookings_timeline: 'Đặt bàn & Đặt tiệc nhiều bàn',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'central_kitchen',
    indCode: 'IND-681504',
    order: 3,
    name: 'Tiệm bánh & Bếp trung tâm',
    shortDesc: 'Tiệm bánh kem, bánh mì, bếp trung tâm & suất ăn',
    version: 'v1.1.0',
    unitDefault: 'Ổ / Hộp / Mẻ',
    demoBaseId: 'central_kitchen',
    defaultShopName: 'Tiệm Bánh & Bếp Trung Tâm',
    posLabel: 'Bán hàng & Xuất mẻ bánh',
    ordersLabel: 'Đơn đặt bánh & Phân phối',
    inventoryLabel: 'Kho Bánh & Nguyên liệu',
    orderTargetLabel: 'Khách đặt / Chi nhánh nhận',
    orderTargetPlaceholder: 'VD: Giao chi nhánh Q.3 • 14h00',
    itemNoun: 'bánh / mẻ sản phẩm',
    itemUnit: 'chiếc',
    ownerTitle: 'Chủ tiệm',
    itemPlaceholder: 'VD: Bánh kem Bắp size 20cm',
    variantPlaceholder: 'VD: Mẻ 10 ổ / Giao chi nhánh',
    recipeLabel: 'Công thức Làm bánh (BOM)',
    enableChannel: false,
    enableShipping: false,
    enableKitchenFlow: true,
    enableGiftCard: true,
    modules: ['production_orders', 'branch_transfer', 'lot_expiry', 'bookings_timeline', 'fleet_consignment', 'variants_matrix'],
    moduleLabels: {
      production_orders: 'Lệnh sản xuất mẻ bánh & Sốt',
      branch_transfer: 'Chia hàng Bếp trung tâm ra CN',
      lot_expiry: 'Lô bánh & HSD ngắn ngày FEFO',
      bookings_timeline: 'Đặt bánh kem & Giao theo giờ',
      fleet_consignment: 'Suất ăn công nghiệp & Tuyến giao',
      variants_matrix: 'Tem nhãn & Quy cách hộp',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'grocery',
    indCode: 'IND-195482',
    order: 4,
    name: 'Tạp hóa, Siêu thị mini & Thực phẩm',
    shortDesc: 'Tạp hóa, siêu thị mini, đồ khô, sữa bỉm & thực phẩm',
    version: 'v1.1.0',
    unitDefault: 'Cái / Thùng / Gói',
    demoBaseId: 'grocery',
    defaultShopName: 'Tạp Hóa & Siêu Thị Mini',
    posLabel: 'Quét mã & Tính tiền',
    ordersLabel: 'Hóa đơn bán lẻ',
    inventoryLabel: 'Kho hàng & Hạn dùng',
    orderTargetLabel: 'Ghi chú đơn hàng',
    orderTargetPlaceholder: 'VD: Giao tận nhà, lấy thùng nguyên...',
    itemNoun: 'mặt hàng',
    itemUnit: 'sản phẩm',
    ownerTitle: 'Chủ cửa hàng',
    itemPlaceholder: 'VD: Sữa tươi Vinamilk 1L',
    variantPlaceholder: 'VD: Lốc 4 hộp / Thùng 48 hộp',
    recipeLabel: 'Đóng gói Combo / Thùng',
    enableChannel: false,
    enableShipping: false,
    modules: ['lot_expiry', 'variants_matrix', 'branch_transfer'],
    moduleLabels: {
      lot_expiry: 'Lô hàng FEFO & Xả cận date',
      variants_matrix: 'Quy đổi Thùng / Lốc / Hộp & Tem kệ',
      branch_transfer: 'Chuyển kho & Chia chi nhánh',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'seafood_fresh',
    indCode: 'IND-314820',
    order: 5,
    name: 'Thực phẩm tươi sống, Vựa cá – Hải sản & Nông sản',
    shortDesc: 'Vựa cá, hải sản tươi sống, thịt tươi, trái cây & nông sản',
    version: 'v1.0.0',
    unitDefault: 'Kg / Khay / Thùng',
    demoBaseId: 'seafood_fresh',
    defaultShopName: 'Vựa Hải Sản & Thực Phẩm Tươi',
    posLabel: 'Cân ký & Tính tiền',
    ordersLabel: 'Đơn giao sỉ & Lẻ tươi sống',
    inventoryLabel: 'Kho Tươi sống & Sơ chế',
    orderTargetLabel: 'Khách / Bến giao hàng',
    orderTargetPlaceholder: 'VD: Nhà hàng Biển Đông - 3kg tôm sú',
    itemNoun: 'mặt hàng tươi sống',
    itemUnit: 'kg',
    ownerTitle: 'Chủ vựa',
    itemPlaceholder: 'VD: Tôm sú sống size 20 con/kg',
    variantPlaceholder: 'VD: Cân ký / Đóng thùng đá',
    recipeLabel: 'Định mức Sơ chế & Đóng hộp',
    enableChannel: true,
    enableShipping: true,
    modules: ['weight_pricing', 'lot_expiry', 'fleet_consignment', 'production_orders'],
    moduleLabels: {
      weight_pricing: 'Cân ký, Trừ bì & Hao hụt sơ chế',
      lot_expiry: 'Lô hàng tươi sống & HSD',
      fleet_consignment: 'Giao sỉ nhà hàng & Thùng xốp',
      production_orders: 'Đóng giỏ trái cây & Set quà',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'retail_general',
    indCode: 'IND-427190',
    order: 6,
    name: 'Shop bán lẻ tổng hợp, Hàng theo trend & Gia dụng',
    shortDesc: 'Hàng theo trend, kẽm nhung, gia dụng, bao bì & bán online',
    version: 'v1.2.0',
    unitDefault: 'Cái / Bó / Kiện',
    demoBaseId: 'retail_general',
    defaultShopName: 'Shop Bán Lẻ & Hàng Theo Trend',
    posLabel: 'Lên đơn Tại quầy & Online',
    ordersLabel: 'Đơn hàng & Đối soát COD',
    inventoryLabel: 'Kho hàng & Combo sỉ/lẻ',
    cashbookLabel: 'Thu – Chi & Tiền COD',
    orderTargetLabel: 'Ghi chú đóng gói / giao hàng',
    orderTargetPlaceholder: 'VD: Hàng dễ vỡ, kiểm hàng trước khi nhận...',
    itemNoun: 'sản phẩm / combo',
    itemUnit: 'sản phẩm',
    ownerTitle: 'Chủ shop',
    itemPlaceholder: 'VD: Bó hoa kẽm nhung tone pastel',
    variantPlaceholder: 'VD: Hộp quà / Kèm thiệp chúc mừng',
    recipeLabel: 'Combo / Set đóng gói',
    enableChannel: true,
    enableShipping: true,
    enableGiftCard: true,
    modules: ['fleet_consignment', 'variants_matrix', 'branch_transfer'],
    moduleLabels: {
      fleet_consignment: 'Shipper / ĐVVC & Đối soát COD',
      variants_matrix: 'Combo, Đồng giá & Phân loại',
      branch_transfer: 'Chuyển kho & Chia chi nhánh',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'fashion',
    indCode: 'IND-739204',
    order: 7,
    name: 'Thời trang, Giày dép & Phụ kiện',
    shortDesc: 'Cửa hàng quần áo, giày dép, túi xách & phụ kiện',
    version: 'v1.1.0',
    unitDefault: 'Cái / Bộ / Đôi',
    demoBaseId: 'fashion',
    defaultShopName: 'Shop Thời Trang & Phụ Kiện',
    posLabel: 'Quầy thu ngân (POS)',
    ordersLabel: 'Hóa đơn bán hàng',
    inventoryLabel: 'Kho hàng (Size / Màu)',
    orderTargetLabel: 'Ghi chú đơn hàng',
    orderTargetPlaceholder: 'VD: Đổi size trong 3 ngày, gói quà...',
    itemNoun: 'mẫu sản phẩm',
    itemUnit: 'sản phẩm',
    ownerTitle: 'Chủ shop',
    itemPlaceholder: 'VD: Áo sơ mi Linen trắng',
    variantPlaceholder: 'VD: Size M / Màu trắng',
    recipeLabel: 'Thành phần Combo / Set',
    enableChannel: true,
    enableShipping: true,
    modules: ['variants_matrix', 'branch_transfer', 'fleet_consignment', 'bookings_timeline'],
    moduleLabels: {
      variants_matrix: 'Ma trận Size × Màu & Tem 35×22',
      branch_transfer: 'Chia size liên chi nhánh',
      fleet_consignment: 'Đẩy ĐVVC, COD & Hàng hoàn',
      bookings_timeline: 'Hẹn thử đồ (Fitting)',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'beauty_cosmetics',
    indCode: 'IND-752310',
    order: 8,
    name: 'Mỹ phẩm, Nước hoa & Chăm sóc cá nhân',
    shortDesc: 'Mỹ phẩm, skincare, nước hoa, phụ liệu tóc & nail',
    version: 'v1.0.0',
    unitDefault: 'Chai / Hộp / Tuýp',
    demoBaseId: 'beauty_cosmetics',
    defaultShopName: 'Shop Mỹ Phẩm & Nước Hoa',
    posLabel: 'Bán hàng & Tư vấn da',
    ordersLabel: 'Đơn hàng & Đối soát COD',
    inventoryLabel: 'Kho Mỹ phẩm & Lô HSD',
    orderTargetLabel: 'Ghi chú khách / Loại da',
    orderTargetPlaceholder: 'VD: Da dầu mụn, tặng kèm sample...',
    itemNoun: 'sản phẩm làm đẹp',
    itemUnit: 'sản phẩm',
    ownerTitle: 'Chủ shop',
    itemPlaceholder: 'VD: Serum Vitamin C 30ml',
    variantPlaceholder: 'VD: Chai 30ml / Lô HSD 12/2027',
    recipeLabel: 'Combo Skincare / Quà tặng',
    enableChannel: true,
    enableShipping: true,
    modules: ['lot_expiry', 'variants_matrix', 'production_orders', 'fleet_consignment', 'branch_transfer'],
    moduleLabels: {
      lot_expiry: 'Lô mỹ phẩm FEFO (≤90 ngày)',
      variants_matrix: 'Dung tích, Tông màu & Tester',
      production_orders: 'Chiết nước hoa & Chia tách',
      fleet_consignment: 'Đẩy đơn Sàn TMĐT & COD',
      branch_transfer: 'Chuyển kho chi nhánh',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'mom_baby',
    indCode: 'IND-250647',
    order: 9,
    name: 'Mẹ & Bé',
    shortDesc: 'Sữa bỉm, đồ sơ sinh, thời trang trẻ em & xe đẩy',
    version: 'v1.0.0',
    unitDefault: 'Lon / Bịch / Bộ',
    demoBaseId: 'mom_baby',
    defaultShopName: 'Shop Mẹ & Bé',
    posLabel: 'Bán hàng & Tích điểm Mẹ Bé',
    ordersLabel: 'Hóa đơn & Đơn giao tận nhà',
    inventoryLabel: 'Kho Sữa, Bỉm & Đồ sơ sinh',
    orderTargetLabel: 'Ghi chú độ tuổi / giao hàng',
    orderTargetPlaceholder: 'VD: Bé 6 tháng, giao chiều nay...',
    itemNoun: 'sản phẩm mẹ & bé',
    itemUnit: 'sản phẩm',
    ownerTitle: 'Chủ shop',
    itemPlaceholder: 'VD: Sữa bột công thức 800g',
    variantPlaceholder: 'VD: Số 1 (0–6 tháng) / Lon 800g',
    recipeLabel: 'Combo Đi sinh / Quà đầy tháng',
    enableChannel: true,
    enableShipping: true,
    modules: ['lot_expiry', 'variants_matrix', 'serial_warranty', 'bookings_timeline', 'branch_transfer', 'fleet_consignment'],
    moduleLabels: {
      lot_expiry: 'Lô HSD Sữa & Đồ ăn dặm',
      variants_matrix: 'Size tã, Số sữa & Combo đi sinh',
      serial_warranty: 'Bảo hành Máy hút sữa & Xe đẩy',
      bookings_timeline: 'Lịch tắm bé & Chăm sóc sau sinh',
      branch_transfer: 'Chia hàng chi nhánh',
      fleet_consignment: 'Giao nhanh & Đơn Sàn TMĐT',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'pharmacy',
    indCode: 'IND-417935',
    order: 10,
    name: 'Nhà thuốc & Chăm sóc sức khỏe',
    shortDesc: 'Nhà thuốc tây, thực phẩm chức năng, thiết bị y tế',
    version: 'v1.0.0',
    unitDefault: 'Hộp / Vỉ / Chai',
    demoBaseId: 'pharmacy',
    defaultShopName: 'Nhà Thuốc & Quầy Thuốc',
    posLabel: 'Bán thuốc & Kê đơn nhanh',
    ordersLabel: 'Hóa đơn & Lịch sử mua thuốc',
    inventoryLabel: 'Kho Thuốc & Cảnh báo cận date',
    orderTargetLabel: 'Khách hàng / Triệu chứng',
    orderTargetPlaceholder: 'VD: Chị Lan - Uống sau ăn sáng/tối',
    itemNoun: 'thuốc / sản phẩm y tế',
    itemUnit: 'sản phẩm',
    ownerTitle: 'Dược sĩ chủ nhà thuốc',
    itemPlaceholder: 'VD: Vitamin C 500mg Hộp 100v',
    variantPlaceholder: 'VD: Vỉ 10 viên / Cảnh báo cận date',
    recipeLabel: 'Liều dùng / Combo chăm sóc',
    enableChannel: false,
    enableShipping: false,
    modules: ['lot_expiry', 'variants_matrix', 'serial_warranty', 'production_orders'],
    moduleLabels: {
      lot_expiry: 'Số lô, HSD FEFO, Thu hồi & GPP',
      variants_matrix: 'Quy đổi Hộp / Vỉ / Viên',
      serial_warranty: 'Bảo hành Thiết bị Y tế',
      production_orders: 'Bốc thang thuốc Đông y',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'medical_clinic',
    indCode: 'IND-863420',
    order: 11,
    name: 'Phòng khám, Nha khoa & Thú y',
    shortDesc: 'Phòng khám đa khoa, nha khoa, thú y & vật lý trị liệu',
    version: 'v1.0.0',
    unitDefault: 'Lượt / Gói / Ca',
    demoBaseId: 'medical_clinic',
    defaultShopName: 'Phòng Khám & Nha Khoa',
    posLabel: 'Thu phí Khám & Thủ thuật',
    ordersLabel: 'Phiếu thu & Hồ sơ điều trị',
    shiftsLabel: 'Chốt Ca & Doanh số bác sĩ',
    inventoryLabel: 'Bảng giá Dịch vụ & Vật tư y tế',
    stockInLabel: 'Nhập vật tư y tế & Thuốc',
    orderTargetLabel: 'Bệnh nhân / Phòng khám',
    orderTargetPlaceholder: 'VD: Anh Minh - Phòng 01',
    itemNoun: 'dịch vụ / vật tư',
    itemUnit: 'dịch vụ',
    ownerTitle: 'Quản lý phòng khám',
    itemPlaceholder: 'VD: Khám tổng quát & Cạo vôi răng',
    variantPlaceholder: 'VD: Gói chăm sóc định kỳ',
    recipeLabel: 'Định mức Vật tư tiêu hao',
    enableChannel: false,
    enableShipping: false,
    enableSessionPackages: true,
    modules: ['bookings_timeline', 'service_packages', 'lot_expiry', 'serial_warranty'],
    moduleLabels: {
      bookings_timeline: 'Lịch hẹn Bác sĩ / Ghế nha',
      service_packages: 'Liệu trình & Bệnh án EMR',
      lot_expiry: 'Lô thuốc & Vật tư y tế',
      serial_warranty: 'Phiếu Labo răng giả & Thiết bị',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'spa_salon',
    indCode: 'IND-519037',
    order: 12,
    name: 'Spa, Tiệm tóc, Nail & Thẩm mỹ',
    shortDesc: 'Spa, tiệm tóc, nail, gội đầu dưỡng sinh & giặt ủi',
    version: 'v1.0.0',
    unitDefault: 'Lượt / Gói / Liệu trình',
    demoBaseId: 'spa_salon',
    defaultShopName: 'Spa & Salon Làm Đẹp',
    posLabel: 'Tính tiền Dịch vụ & Mỹ phẩm',
    ordersLabel: 'Phiếu dịch vụ đã thu',
    shiftsLabel: 'Chốt Ca & Hoa hồng thợ',
    inventoryLabel: 'Bảng giá Dịch vụ & Mỹ phẩm',
    stockInLabel: 'Nhập mỹ phẩm & Vật tư',
    orderTargetLabel: 'Ghi chú đơn hàng',
    orderTargetPlaceholder: 'VD: Giường 2 - KTV Vy',
    itemNoun: 'dịch vụ / sản phẩm',
    itemUnit: 'dịch vụ',
    ownerTitle: 'Chủ spa',
    itemPlaceholder: 'VD: Chăm sóc da chuyên sâu',
    variantPlaceholder: 'VD: Gói 60 phút / Liệu trình 5 buổi',
    recipeLabel: 'Định lượng Vật tư tiêu hao',
    enableChannel: false,
    enableShipping: false,
    enableKitchenFlow: false,
    enableSpotMap: true,
    spotType: 'bed',
    enableSessionPackages: true,
    modules: ['bookings_timeline', 'service_packages', 'lot_expiry', 'table_kds_qr'],
    moduleLabels: {
      bookings_timeline: 'Lịch hẹn KTV / Giường Salon',
      service_packages: 'Thẻ liệu trình & Ảnh Trước–Sau',
      lot_expiry: 'Lô mỹ phẩm & Tinh chất',
      table_kds_qr: 'Sơ đồ Giường & Phòng VIP',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'wedding',
    indCode: 'IND-368145',
    order: 13,
    name: 'Cưới hỏi, Studio & Sự kiện',
    shortDesc: 'Studio áo cưới, chụp ảnh, photobooth & tổ chức sự kiện',
    version: 'v1.0.0',
    unitDefault: 'Gói / Bộ / Hợp đồng',
    demoBaseId: 'wedding',
    defaultShopName: 'Studio Áo Cưới & Sự Kiện',
    posLabel: 'Lập hợp đồng & Thu cọc',
    ordersLabel: 'Phiếu thu & Hợp đồng cưới',
    shiftsLabel: 'Chốt sổ thu theo ngày',
    inventoryLabel: 'Gói chụp, Váy cưới & Trang trí',
    stockInLabel: 'Chi phí Ekip, Hoa & Giặt ủi',
    cashbookLabel: 'Sổ Thu – Chi & Tiền cọc',
    orderTargetLabel: 'Cô dâu & Chú rể / Ngày tiệc',
    orderTargetPlaceholder: 'VD: Anh Minh & Chị Hoa (20/12)',
    itemNoun: 'gói dịch vụ / trang phục',
    itemUnit: 'dịch vụ',
    ownerTitle: 'Quản lý',
    itemPlaceholder: 'VD: Gói chụp Pre-wedding ngoại cảnh',
    variantPlaceholder: 'VD: Kèm 2 váy cưới / Quay phóng sự',
    recipeLabel: 'Thành phần Gói cưới trọn gói',
    enableChannel: false,
    enableShipping: false,
    enableTicketFlow: true,
    enableGiftCard: true,
    enableContractMilestones: true,
    modules: ['rental_deposit', 'bookings_timeline', 'fleet_consignment'],
    moduleLabels: {
      rental_deposit: 'Hợp đồng, Lịch váy & Hậu kỳ Album',
      bookings_timeline: 'Lịch Ekip, Fitting & Chụp ảnh',
      fleet_consignment: 'Xe chở rạp / LED & Chi phí Show',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'flower_gift',
    indCode: 'IND-649270',
    order: 14,
    name: 'Hoa tươi, Cây cảnh & Quà tặng',
    shortDesc: 'Shop hoa tươi, cây cảnh bonsai, sen đá, giỏ quà & gói quà',
    version: 'v1.0.0',
    unitDefault: 'Bó / Chậu / Giỏ',
    demoBaseId: 'flower_gift',
    defaultShopName: 'Tiệm Hoa Tươi & Cây Cảnh',
    posLabel: 'Bán hoa & Đặt giao tận nơi',
    ordersLabel: 'Đơn hoa & Lịch giao theo giờ',
    inventoryLabel: 'Kho Hoa, Cây & Phụ liệu bó',
    orderTargetLabel: 'Người nhận / Nội dung thiệp',
    orderTargetPlaceholder: 'VD: Giao 9h sáng - Chúc mừng khai trương',
    itemNoun: 'bó hoa / chậu cây',
    itemUnit: 'sản phẩm',
    ownerTitle: 'Chủ shop hoa',
    itemPlaceholder: 'VD: Kệ hoa Khai trương Hồng Phát',
    variantPlaceholder: 'VD: Tone đỏ vàng / Kèm banner chúc mừng',
    recipeLabel: 'Định lượng Cắm hoa & Phụ liệu',
    enableChannel: true,
    enableShipping: true,
    enableGiftCard: true,
    modules: ['production_orders', 'bookings_timeline', 'weight_pricing', 'fleet_consignment', 'rental_deposit', 'variants_matrix'],
    moduleLabels: {
      production_orders: 'Lệnh cắm hoa & Đóng giỏ quà',
      bookings_timeline: 'Đặt hoa theo giờ & Rằm/Mùng 1',
      weight_pricing: 'Hao hụt hoa héo cuối ngày',
      fleet_consignment: 'Ghép tuyến giao kệ hoa nội thành',
      rental_deposit: 'Cho thuê & Chăm sóc cây VP',
      variants_matrix: 'Mẫu hoa sáp, Chậu & Kit Terrarium',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'electronics',
    indCode: 'IND-883512',
    order: 15,
    name: 'Điện tử, Điện thoại & Điện máy',
    shortDesc: 'Điện thoại, laptop, phụ kiện, điện máy, camera & sửa chữa',
    version: 'v1.0.0',
    unitDefault: 'Chiếc / Bộ / Lần',
    demoBaseId: 'electronics',
    defaultShopName: 'Cửa Hàng Điện Tử & Điện Máy',
    posLabel: 'Bán máy, Phụ kiện & Bảo hành',
    ordersLabel: 'Hóa đơn & Phiếu sửa chữa',
    inventoryLabel: 'Kho Máy, Linh kiện & Serial/IMEI',
    orderTargetLabel: 'IMEI / Thời hạn bảo hành',
    orderTargetPlaceholder: 'VD: IMEI ...9821 • BH 12 tháng',
    itemNoun: 'thiết bị / linh kiện',
    itemUnit: 'chiếc',
    ownerTitle: 'Chủ cửa hàng',
    itemPlaceholder: 'VD: Tai nghe Bluetooth TWS',
    variantPlaceholder: 'VD: IMEI / Bảo hành 12 tháng',
    recipeLabel: 'Combo Lắp đặt / Bộ phụ kiện',
    enableChannel: true,
    enableShipping: true,
    enableTicketFlow: true,
    modules: ['serial_warranty', 'variants_matrix', 'branch_transfer', 'bookings_timeline'],
    moduleLabels: {
      serial_warranty: 'IMEI / Serial, Bảo hành & Sửa chữa',
      variants_matrix: 'Cấu hình RAM / Dung lượng / Màu',
      branch_transfer: 'Điều chuyển máy chi nhánh',
      bookings_timeline: 'Lịch KTV lắp đặt & Vệ sinh 6T',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'garage',
    indCode: 'IND-936284',
    order: 16,
    name: 'Gara Ô tô & Sửa chữa xe máy',
    shortDesc: 'Gara ô tô, sửa xe máy, rửa xe detailing, phụ tùng & xe điện',
    version: 'v1.0.0',
    unitDefault: 'Lần / Cái / Bộ',
    demoBaseId: 'garage',
    defaultShopName: 'Gara Ô Tô & Sửa Xe',
    posLabel: 'Lập phiếu sửa chữa & Thay thế',
    ordersLabel: 'Lịch sử Phiếu sửa xe',
    shiftsLabel: 'Mở / Chốt Ca xưởng',
    inventoryLabel: 'Kho Phụ tùng & Công thợ',
    stockInLabel: 'Nhập phụ tùng & NCC',
    orderTargetLabel: 'Biển số xe / Dòng xe',
    orderTargetPlaceholder: 'VD: 51A-888.99 (Vios)',
    itemNoun: 'phụ tùng / hạng mục',
    itemUnit: 'hạng mục',
    ownerTitle: 'Chủ xưởng',
    itemPlaceholder: 'VD: Thay nhớt tổng hợp 5W-30',
    variantPlaceholder: 'VD: Xe 4 chỗ / Chính hãng',
    recipeLabel: 'Combo Bảo dưỡng định kỳ',
    enableChannel: false,
    enableShipping: false,
    enableTicketFlow: true,
    enableVehicleTracking: true,
    modules: ['serial_warranty', 'bookings_timeline', 'branch_transfer', 'service_packages'],
    moduleLabels: {
      serial_warranty: 'Phiếu Sửa xe (RO-) & Bảo hành phụ tùng',
      bookings_timeline: 'Lịch cầu nâng & Nhắc bảo dưỡng',
      branch_transfer: 'Điều chuyển phụ tùng chi nhánh',
      service_packages: 'Thẻ rửa xe & Detailing theo lượt',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'transport',
    indCode: 'IND-851390',
    order: 17,
    name: 'Vận tải, Chành xe & Logistics',
    shortDesc: 'Chành xe liên tỉnh, xe tải chở hàng, chuyển nhà & kho vận',
    version: 'v1.0.0',
    unitDefault: 'Chuyến / Kiện',
    demoBaseId: 'transport',
    defaultShopName: 'Chành Xe & Vận Tải',
    posLabel: 'Lập phiếu vận đơn',
    ordersLabel: 'Danh sách Vận đơn',
    shiftsLabel: 'Chốt Ca điều phối',
    inventoryLabel: 'Bảng giá Tuyến & Xe',
    stockInLabel: 'Chi phí Xe & Nhiên liệu',
    orderTargetLabel: 'Biển số / Người gửi',
    orderTargetPlaceholder: 'VD: 51C-123.45 • Anh Tuấn',
    itemNoun: 'tuyến / gói cước',
    itemUnit: 'kiện',
    ownerTitle: 'Quản lý',
    itemPlaceholder: 'VD: Tuyến TP.HCM – Cần Thơ',
    variantPlaceholder: 'VD: Kiện nhỏ / Hàng dễ vỡ',
    recipeLabel: 'Định mức Nhiên liệu / Đóng kiện',
    enableChannel: false,
    enableShipping: false,
    modules: ['fleet_consignment', 'utility_billing', 'branch_transfer', 'rental_deposit'],
    moduleLabels: {
      fleet_consignment: 'Chuyến xe (TRP-), Ký gửi (WB-) & COD',
      utility_billing: 'Kho bãi & Thuê Pallet Fulfillment',
      branch_transfer: 'Luân chuyển hàng giữa các bến',
      rental_deposit: 'Hợp đồng Chuyển nhà & Xe du lịch',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'construction',
    indCode: 'IND-604173',
    order: 18,
    name: 'Vật liệu xây dựng & Điện nước',
    shortDesc: 'Vật liệu xây dựng, điện nước, sơn, kim khí & nhôm kính',
    version: 'v1.0.0',
    unitDefault: 'Bao / Cây / m³',
    demoBaseId: 'construction',
    defaultShopName: 'Kho Vật Tư Xây Dựng',
    posLabel: 'Xuất bán vật tư',
    ordersLabel: 'Phiếu xuất công trình',
    shiftsLabel: 'Mở / Chốt Ca xuất kho',
    inventoryLabel: 'Kho Vật tư & Giá bán',
    stockInLabel: 'Nhập vật tư & Đại lý',
    orderTargetLabel: 'Công trình / Chủ thầu',
    orderTargetPlaceholder: 'VD: Công trình Q.7 - Anh Hùng',
    itemNoun: 'vật tư',
    itemUnit: 'vật tư',
    ownerTitle: 'Chủ cửa hàng',
    itemPlaceholder: 'VD: Xi măng Hà Tiên PCB40',
    variantPlaceholder: 'VD: Bao 50kg / Giao tận nơi',
    recipeLabel: 'Định mức Vật tư (BOM)',
    enableChannel: false,
    enableShipping: false,
    enableContractMilestones: true,
    modules: ['weight_pricing', 'fleet_consignment', 'branch_transfer', 'production_orders', 'variants_matrix', 'rental_deposit'],
    moduleLabels: {
      weight_pricing: 'Quy đổi m² / Mét dài / Pha sơn',
      fleet_consignment: 'Giao nhiều đợt (DLV-) & Xe tải',
      branch_transfer: 'Điều chuyển kho bãi & Chi nhánh',
      production_orders: 'Cắt nhôm kính & Cửa cuốn',
      variants_matrix: 'Quy đổi Hộp ↔ m² & Thùng',
      rental_deposit: 'Hợp đồng thầu & Cho mượn giàn giáo',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'interior',
    indCode: 'IND-742859',
    order: 19,
    name: 'Nội thất, Gỗ & Thi công',
    shortDesc: 'Xưởng nội thất, showroom bàn ghế, rèm cửa, nệm & thi công',
    version: 'v1.0.0',
    unitDefault: 'Bộ / m² / Hạng mục',
    demoBaseId: 'interior',
    defaultShopName: 'Nội Thất & Thi Công',
    posLabel: 'Báo giá & Thu tiền công trình',
    ordersLabel: 'Đơn hàng & Phiếu bàn giao',
    shiftsLabel: 'Chốt thu theo đợt',
    inventoryLabel: 'Danh mục Sản phẩm & Vật liệu',
    stockInLabel: 'Nhập gỗ, Phụ kiện & Xưởng',
    cashbookLabel: 'Sổ Thu – Chi & Tạm ứng',
    orderTargetLabel: 'Công trình / Chủ nhà',
    orderTargetPlaceholder: 'VD: Căn hộ Vinhomes A12',
    itemNoun: 'hạng mục / sản phẩm',
    itemUnit: 'hạng mục',
    ownerTitle: 'Chủ xưởng',
    itemPlaceholder: 'VD: Tủ bếp gỗ MDF chống ẩm An Cường',
    variantPlaceholder: 'VD: Phủ Melamine / Đo theo m dài',
    recipeLabel: 'Định mức Vật tư thi công',
    enableChannel: false,
    enableShipping: false,
    enableGiftCard: true,
    enableContractMilestones: true,
    modules: ['production_orders', 'rental_deposit', 'weight_pricing', 'serial_warranty', 'bookings_timeline', 'variants_matrix'],
    moduleLabels: {
      production_orders: 'Lệnh gia công xưởng Gỗ / Tủ / Rèm',
      rental_deposit: 'Hợp đồng Thi công & Nghiệm thu 4 đợt',
      weight_pricing: 'Đo m² ván MDF, Rèm & Mặt đá',
      serial_warranty: 'Hàng Pre-order & Bảo hành công trình',
      bookings_timeline: 'Lịch khảo sát đo đạc & Thợ lắp đặt',
      variants_matrix: 'Biến thể Kích thước × Vải/Da/Gỗ',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'rental',
    indCode: 'IND-274618',
    order: 20,
    name: 'Lưu trú, Nhà trọ & Cho thuê mặt bằng',
    shortDesc: 'Nhà trọ, phòng cho thuê, homestay, khách sạn & ki-ốt',
    version: 'v1.0.0',
    unitDefault: 'Phòng / Tháng / Đêm',
    demoBaseId: 'rental',
    defaultShopName: 'Nhà Trọ & Căn Hộ Dịch Vụ',
    posLabel: 'Thu tiền phòng & Điện nước',
    ordersLabel: 'Phiếu thu tiền phòng',
    shiftsLabel: 'Chốt sổ thu theo đợt',
    inventoryLabel: 'Danh sách Phòng & Giá',
    stockInLabel: 'Chi bảo trì & Điện nước',
    cashbookLabel: 'Sổ Thu – Chi & Tiền cọc',
    orderTargetLabel: 'Số phòng / Khách thuê',
    orderTargetPlaceholder: 'VD: Phòng 201 - Anh Minh',
    itemNoun: 'phòng / dịch vụ',
    itemUnit: 'phòng',
    ownerTitle: 'Chủ nhà trọ',
    itemPlaceholder: 'VD: Phòng 201 (Có máy lạnh)',
    variantPlaceholder: 'VD: 2 người / Kèm gửi xe',
    recipeLabel: 'Combo Tiền phòng & Tiện ích',
    enableChannel: false,
    enableShipping: false,
    enableUtilityMeter: true,
    modules: ['utility_billing', 'rental_deposit', 'bookings_timeline'],
    moduleLabels: {
      utility_billing: 'Sơ đồ Phòng & Chốt Điện – Nước',
      rental_deposit: 'Hợp đồng Thuê phòng, CCCD & Cọc',
      bookings_timeline: 'Lịch đặt phòng / Villa / Phòng họp',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'equipment_rental',
    indCode: 'IND-579240',
    order: 21,
    name: 'Cho thuê Thiết bị, Máy ảnh, Trang phục & Xe',
    shortDesc: 'Cho thuê máy ảnh, đồ cắm trại, xe tự lái, trang phục & máy móc',
    version: 'v1.0.0',
    unitDefault: 'Ngày / Bộ / Chiếc',
    demoBaseId: 'equipment_rental',
    defaultShopName: 'Dịch Vụ Cho Thuê Thiết Bị',
    posLabel: 'Tạo phiếu thuê & Thu tiền cọc',
    ordersLabel: 'Lịch thuê & Trả đồ',
    inventoryLabel: 'Kho Thiết bị & Tình trạng sẵn sàng',
    cashbookLabel: 'Sổ Thu – Chi & Tiền cọc',
    orderTargetLabel: 'Khách thuê / Ngày trả dự kiến',
    orderTargetPlaceholder: 'VD: Anh Khoa - Trả 18h ngày 30/12 (Cọc CCCD)',
    itemNoun: 'thiết bị / đồ cho thuê',
    itemUnit: 'bộ',
    ownerTitle: 'Chủ tiệm',
    itemPlaceholder: 'VD: Body Sony A7 IV + Lens 24-70 GM',
    variantPlaceholder: 'VD: Thuê 2 ngày / Kèm 2 pin & thẻ nhớ',
    recipeLabel: 'Bộ Kit phụ kiện đi kèm',
    enableChannel: false,
    enableShipping: false,
    enableTicketFlow: true,
    modules: ['rental_deposit', 'serial_warranty', 'variants_matrix'],
    moduleLabels: {
      rental_deposit: 'Hợp đồng & Lịch Thiết bị / Xe',
      serial_warranty: 'Bảo dưỡng thiết bị & Kiểm định',
      variants_matrix: 'Combo bộ Kit thuê trọn gói',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'sports_fitness',
    indCode: 'IND-917530',
    order: 22,
    name: 'Thể thao, Gym, Yoga & Dã ngoại',
    shortDesc: 'Phòng tập Gym, Yoga, sân cầu lông/pickleball, đồ thể thao',
    version: 'v1.0.0',
    unitDefault: 'Gói / Giờ / Chiếc',
    demoBaseId: 'sports_fitness',
    defaultShopName: 'CLB Thể Thao & Fitness',
    posLabel: 'Thu phí Hội viên & Đặt sân',
    ordersLabel: 'Phiếu tập & Hóa đơn đồ thể thao',
    inventoryLabel: 'Gói tập, Sân bãi & Đồ thể thao',
    orderTargetLabel: 'Hội viên / Khung giờ sân',
    orderTargetPlaceholder: 'VD: Sân số 2 (19:00–21:00) - Nhóm Anh Huy',
    itemNoun: 'gói tập / sản phẩm',
    itemUnit: 'gói',
    ownerTitle: 'Quản lý CLB',
    itemPlaceholder: 'VD: Gói Tập Gym & PT 12 buổi',
    variantPlaceholder: 'VD: Khung giờ full-day / Kèm tủ đồ',
    recipeLabel: 'Combo Hội viên & Phụ kiện',
    enableChannel: false,
    enableShipping: false,
    enableSessionPackages: true,
    modules: ['bookings_timeline', 'service_packages', 'variants_matrix', 'lot_expiry', 'serial_warranty'],
    moduleLabels: {
      bookings_timeline: 'Đặt sân, Bàn Bida & Lớp nhóm',
      service_packages: 'Thẻ Hội viên, Bảo lưu & Gói PT',
      variants_matrix: 'Size đồ tập & Phân loại vợt',
      lot_expiry: 'Lô HSD Whey & Thực phẩm BS',
      serial_warranty: 'Phiếu Căng vợt & Bảo dưỡng xe đạp',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'books_stationery',
    indCode: 'IND-246810',
    order: 23,
    name: 'Sách, Văn phòng phẩm & In ấn – Photocopy',
    shortDesc: 'Nhà sách, văn phòng phẩm, photocopy, in ấn quảng cáo & nhạc cụ',
    version: 'v1.0.0',
    unitDefault: 'Cuốn / Tờ / Bộ',
    demoBaseId: 'books_stationery',
    defaultShopName: 'Nhà Sách & In Ấn VPP',
    posLabel: 'Tính tiền VPP & Phiếu in ấn',
    ordersLabel: 'Đơn VPP & Hợp đồng in ấn',
    inventoryLabel: 'Kho Sách, Giấy & Vật tư in',
    orderTargetLabel: 'Quy cách in / Đơn vị đặt',
    orderTargetPlaceholder: 'VD: Công ty Minh Phát - In 500 tờ rơi A5',
    itemNoun: 'sản phẩm / bài in',
    itemUnit: 'cái',
    ownerTitle: 'Chủ tiệm',
    itemPlaceholder: 'VD: Giấy Double A A4 80gsm (Ram 500 tờ)',
    variantPlaceholder: 'VD: In màu 2 mặt / Đóng gáy xoắn',
    recipeLabel: 'Định mức Giấy, Mực & Gia công',
    enableChannel: true,
    enableShipping: true,
    modules: ['weight_pricing', 'variants_matrix', 'serial_warranty', 'production_orders', 'bookings_timeline'],
    moduleLabels: {
      weight_pricing: 'Tính giá In ấn / Photocopy / Bạt m²',
      variants_matrix: 'Quy đổi Thùng / Ram / Tờ & Tem',
      serial_warranty: 'Bảo hành Nhạc cụ & Máy in',
      production_orders: 'Sản xuất Bao bì & Tem nhãn sỉ',
      bookings_timeline: 'Lịch lớp dạy đàn & Nhạc cụ',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'jewelry_watch',
    indCode: 'IND-357920',
    order: 24,
    name: 'Vàng bạc, Trang sức, Đồng hồ & Mắt kính',
    shortDesc: 'Tiệm vàng bạc, trang sức, đồng hồ, mắt kính & phong thủy',
    version: 'v1.0.0',
    unitDefault: 'Chiếc / Chỉ / Cặp',
    demoBaseId: 'jewelry_watch',
    defaultShopName: 'Trang Sức, Đồng Hồ & Mắt Kính',
    posLabel: 'Bán hàng, Thu đổi & Bảo hành',
    ordersLabel: 'Hóa đơn & Phiếu bảo hành',
    inventoryLabel: 'Kho Trang sức, Tròng kính & Đồng hồ',
    orderTargetLabel: 'Thông số độ / Size nhẫn / Bảo hành',
    orderTargetPlaceholder: 'VD: Nhẫn size 12 • Bảo hành làm sáng trọn đời',
    itemNoun: 'mẫu / sản phẩm',
    itemUnit: 'chiếc',
    ownerTitle: 'Chủ cửa hàng',
    itemPlaceholder: 'VD: Dây chuyền Bạc 925 đính đá CZ',
    variantPlaceholder: 'VD: Dài 45cm / Kèm hộp nhung',
    recipeLabel: 'Gia công & Gắn đá / Cắt tròng',
    enableChannel: true,
    enableShipping: true,
    modules: ['weight_pricing', 'serial_warranty', 'variants_matrix', 'production_orders', 'rental_deposit'],
    moduleLabels: {
      weight_pricing: 'Trọng lượng vàng, Tuổi vàng & Tiền công',
      serial_warranty: 'Serial Đồng hồ, Sửa chữa & Ký gửi',
      variants_matrix: 'Ni tay, Dây da & Thông số gọng',
      production_orders: 'Chế tác & Khắc tên kim hoàn',
      rental_deposit: 'Giấy đảm bảo & Cầm giữ ngắn hạn',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'pet_agri',
    indCode: 'IND-468130',
    order: 25,
    name: 'Thú cưng (Pet Shop) & Vật tư Nông nghiệp',
    shortDesc: 'Pet shop, spa thú cưng, cá cảnh, phân bón & thức ăn chăn nuôi',
    version: 'v1.0.0',
    unitDefault: 'Bao / Gói / Lần',
    demoBaseId: 'pet_agri',
    defaultShopName: 'Pet Shop & Vật Tư Nông Nghiệp',
    posLabel: 'Bán hàng & Phiếu dịch vụ',
    ordersLabel: 'Hóa đơn & Sổ khách hàng',
    inventoryLabel: 'Kho Thức ăn, Vật tư & Phụ kiện',
    orderTargetLabel: 'Tên bé thú cưng / Chủ hộ',
    orderTargetPlaceholder: 'VD: Bé Corgi Milo (Tắm cắt tỉa 15h)',
    itemNoun: 'sản phẩm / dịch vụ',
    itemUnit: 'sản phẩm',
    ownerTitle: 'Chủ cửa hàng',
    itemPlaceholder: 'VD: Hạt Royal Canin Poodle Adult 1.5kg',
    variantPlaceholder: 'VD: Túi 1.5kg / Giao sỉ theo bao',
    recipeLabel: 'Combo Chăm sóc / Định lượng phối trộn',
    enableChannel: true,
    enableShipping: true,
    modules: ['lot_expiry', 'bookings_timeline', 'weight_pricing', 'variants_matrix', 'branch_transfer', 'production_orders'],
    moduleLabels: {
      lot_expiry: 'Lô HSD Thuốc BVTV & Thú y FEFO',
      bookings_timeline: 'Lịch Pet Spa & Chuồng Khách sạn Pet',
      weight_pricing: 'Xé bao 50kg bán lẻ & Phối trộn',
      variants_matrix: 'Quy đổi Bao / Túi / Kg',
      branch_transfer: 'Chia hàng đại lý vùng',
      production_orders: 'Dự toán & Setup Hồ thủy sinh',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'textile_garment',
    indCode: 'IND-538640',
    order: 26,
    name: 'Xưởng dệt may, Vải vóc & Gia công hàng mặc',
    shortDesc: 'Kho sỉ vải cây, xưởng may đồng phục, phụ liệu may & in áo',
    version: 'v1.0.0',
    unitDefault: 'Mét / Kg / Cái',
    demoBaseId: 'textile_garment',
    defaultShopName: 'Xưởng Dệt May & Vải Vóc',
    posLabel: 'Xuất bán Vải & Đơn gia công',
    ordersLabel: 'Đơn đặt may & Giao sỉ vải',
    inventoryLabel: 'Kho Vải cây, Phụ liệu & Thành phẩm',
    orderTargetLabel: 'Mã hàng / Đơn vị đặt may',
    orderTargetPlaceholder: 'VD: Đơn 200 áo đồng phục • Giao 15/01',
    itemNoun: 'mã vải / đơn may',
    itemUnit: 'cái',
    ownerTitle: 'Chủ xưởng',
    itemPlaceholder: 'VD: Vải Cotton 100% 2 chiều (Khổ 1m6)',
    variantPlaceholder: 'VD: Cây 22kg / Màu Xanh Navy',
    recipeLabel: 'Định mức Vải & Phụ liệu (BOM)',
    enableChannel: true,
    enableShipping: true,
    modules: ['production_orders', 'branch_transfer', 'variants_matrix', 'weight_pricing', 'rental_deposit', 'fleet_consignment'],
    moduleLabels: {
      production_orders: 'Lệnh Cắt–May–In–QC 4 công đoạn',
      branch_transfer: 'Chia hàng thành phẩm ra CN',
      variants_matrix: 'Ma trận Size × Màu & Tem rập',
      weight_pricing: 'Quản lý Vải cây (Mét / Kg)',
      rental_deposit: 'Hợp đồng Đồng phục & FOB/CMT',
      fleet_consignment: 'Giao từng đợt FOB & KCS',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'manufacturing_craft',
    indCode: 'IND-680350',
    order: 27,
    name: 'Xưởng sản xuất, Cơ khí & Gia công tổng hợp',
    shortDesc: 'Xưởng cơ khí CNC, gia công inox, bao bì, nến thơm & sản xuất',
    version: 'v1.0.0',
    unitDefault: 'Lô / Cái / Kg',
    demoBaseId: 'manufacturing_craft',
    defaultShopName: 'Xưởng Sản Xuất & Gia Công',
    posLabel: 'Lên đơn sản xuất & Xuất bán',
    ordersLabel: 'Đơn hàng & Lệnh sản xuất',
    inventoryLabel: 'Kho Thành phẩm & Nguyên liệu (BOM)',
    stockInLabel: 'Nhập nguyên liệu & Xuất kho',
    orderTargetLabel: 'Lệnh SX / Khách đặt',
    orderTargetPlaceholder: 'VD: Lệnh SX-018 • Đại lý Bình Dương',
    itemNoun: 'mã sản phẩm / lệnh SX',
    itemUnit: 'sản phẩm',
    ownerTitle: 'Chủ xưởng',
    itemPlaceholder: 'VD: Gia công lô sản phẩm theo đơn',
    variantPlaceholder: 'VD: Định mức BOM tự trừ nguyên liệu',
    recipeLabel: 'Định mức Nguyên liệu (BOM)',
    enableChannel: true,
    enableShipping: true,
    enableContractMilestones: true,
    modules: ['production_orders', 'branch_transfer', 'weight_pricing', 'serial_warranty', 'fleet_consignment', 'lot_expiry', 'rental_deposit'],
    moduleLabels: {
      production_orders: 'Lệnh SX Bản vẽ CNC & Công thức %',
      branch_transfer: 'Chia thành phẩm ra Đại lý / CN',
      weight_pricing: 'Phế liệu thu hồi & Cân kg/lít',
      serial_warranty: 'Serial Bảo hành thiết bị / Inox',
      fleet_consignment: 'Giao tuyến & Thu hồi vỏ bình 20L',
      lot_expiry: 'Lô SX & HSD Hóa phẩm / Nến',
      rental_deposit: 'Báo giá & Hợp đồng gia công',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'laundry_cleaning',
    indCode: 'IND-791420',
    order: 28,
    name: 'Giặt sấy, Giặt ủi & Vệ sinh',
    shortDesc: 'Tiệm giặt sấy theo kg, giặt hấp vest/váy cưới, spa giày & vệ sinh',
    version: 'v1.0.0',
    unitDefault: 'Kg / Món / Đôi',
    demoBaseId: 'laundry_cleaning',
    defaultShopName: 'Tiệm Giặt Sấy & Spa Giày',
    posLabel: 'Nhận đồ & Thu tiền',
    ordersLabel: 'Phiếu giặt & Hẹn trả đồ',
    inventoryLabel: 'Bảng giá Giặt & Vật tư',
    stockInLabel: 'Nhập Nước giặt & Hóa chất',
    orderTargetLabel: 'Mã giỏ đồ / Giờ hẹn trả',
    orderTargetPlaceholder: 'VD: Giỏ #12 • Hẹn trả 17h00',
    itemNoun: 'dịch vụ giặt',
    itemUnit: 'kg',
    ownerTitle: 'Chủ tiệm',
    itemPlaceholder: 'VD: Giặt sấy lấy liền (Tính theo Kg)',
    variantPlaceholder: 'VD: Giỏ 5kg / Tách đồ trắng & màu',
    recipeLabel: 'Định mức Nước giặt / Xả',
    enableChannel: false,
    enableShipping: true,
    enableTicketFlow: true,
    modules: ['weight_pricing', 'bookings_timeline', 'service_packages', 'serial_warranty', 'fleet_consignment'],
    moduleLabels: {
      weight_pricing: 'Cân kg vs Cái & Tiêu hao hóa chất',
      bookings_timeline: 'Lịch Vệ sinh Sofa / Máy lạnh tại nhà',
      service_packages: 'Thẻ Giặt tháng & Khách sạn B2B',
      serial_warranty: 'Phiếu Giặt (LND-) & Kanban 4 bước',
      fleet_consignment: 'Điều phối Shipper giao nhận đồ',
    },
  },
  {
    ...BASE_L1_LABELS,
    id: 'education_tutoring',
    indCode: 'IND-824650',
    order: 29,
    name: 'Giáo dục, Trung tâm Ngoại ngữ & Gia sư',
    shortDesc: 'Trung tâm tiếng Anh, dạy thêm, luyện thi, gia sư 1-1 & lớp năng khiếu',
    version: 'v1.0.0',
    unitDefault: 'Khóa / Buổi / Tháng',
    demoBaseId: 'education_tutoring',
    defaultShopName: 'Trung Tâm Ngoại Ngữ & Gia Sư',
    posLabel: 'Đăng ký khóa & Thu học phí',
    ordersLabel: 'Phiếu thu học phí & Bảo lưu',
    inventoryLabel: 'Khóa học, Lớp & Giáo trình',
    stockInLabel: 'Nhập Sách, Giáo trình & Học cụ',
    orderTargetLabel: 'Học viên / Lớp học',
    orderTargetPlaceholder: 'VD: Bé Minh Anh • Lớp IELTS 5.5 (Tối 3-5)',
    itemNoun: 'khóa học',
    itemUnit: 'khóa',
    ownerTitle: 'Giám đốc trung tâm',
    itemPlaceholder: 'VD: Khóa Tiếng Anh Giao tiếp 24 buổi',
    variantPlaceholder: 'VD: Tặng kèm bộ giáo trình / Học phí 3 tháng',
    recipeLabel: 'Bộ giáo trình & Học cụ kèm khóa',
    enableChannel: false,
    enableShipping: false,
    enableSessionPackages: true,
    enableContractMilestones: true,
    modules: ['bookings_timeline', 'service_packages', 'rental_deposit'],
    moduleLabels: {
      bookings_timeline: 'Lớp học, Lịch GV & Điểm danh',
      service_packages: 'Gói khóa học & Nhắc học phí VietQR',
      rental_deposit: 'Hồ sơ Du học & Hợp đồng đào tạo',
    },
  },
];

export const INDUSTRY_CATEGORIES_L1 = RAW_INDUSTRY_CATEGORIES_L1.map((l1) => {
  const cfg = L1_POS_FEATURES_CONFIG[l1.id] || {
    posFeatures: { ...DEFAULT_POS_FEATURES },
    tableModeLabel: 'Theo bàn',
  };
  return {
    ...l1,
    readyForOnboarding: false,
    posFeatures: { ...DEFAULT_POS_FEATURES, ...cfg.posFeatures },
    tableModeLabel: cfg.tableModeLabel || 'Theo bàn',
  };
});

export const INDUSTRY_CATEGORIES_L1_MAP = Object.fromEntries(
  INDUSTRY_CATEGORIES_L1.map((cat) => [cat.id, cat])
);

export const IND_CODE_TO_L1_ID = Object.fromEntries(
  INDUSTRY_CATEGORIES_L1.filter((cat) => cat.indCode).map((cat) => [cat.indCode.toLowerCase(), cat.id])
);

const L2_SEED_BY_L1 = {
  retail_fnb: [
    ['coffee_tea', 'Cà phê & Trà sữa', 'ca phe tra sua coffee milk tea quan nuoc', 'Ly', 'Tiệm Cà Phê & Trà Sữa', 'Quán cà phê, trà sữa, đồ uống mang đi', 'VD: Trà sữa Oolong kem cheese', 'VD: Size L / 50% đường / Ít đá'],
    ['specialty_coffee', 'Cà phê rang xay & Take-away', 'ca phe rang xay take away espresso phin', 'Ly / Gói', 'Tiệm Cà Phê Rang Xay', 'Quán cà phê máy, cà phê phin & bán hạt rang xay', 'VD: Cà phê Arabica Cầu Đất 250g', 'VD: Xay pha phin / Nguyên hạt'],
    ['bubble_tea_topping', 'Quán Trà sữa & Topping nhà làm', 'tra sua tran chau topping nha lam', 'Ly', 'Tiệm Trà Sữa Nhà Làm', 'Bán trà sữa, nấu trân châu, thạch & topping', 'VD: Trà sữa Trân châu đường đen', 'VD: Thêm kem cheese / Size XL'],
    ['juice_smoothie', 'Nước ép, Sinh tố & Trà trái cây', 'nuoc ep sinh to tra trai cay detox', 'Ly / Chai', 'Tiệm Nước Ép & Sinh Tố', 'Nước ép lạnh, sinh tố, trà trái cây tươi', 'VD: Nước ép Cam Cà rốt 350ml', 'VD: Không đường / Chai thủy tinh'],
    ['matcha_tea_house', 'Tiệm Trà chiều, Matcha, Cacao & Trà đạo', 'tra chieu matcha cacao socola tra dao oolong', 'Ly / Ấm', 'Tiệm Trà & Matcha', 'Matcha latte, cacao nguyên chất, trà lá đặc sản & bánh ngọt kèm', 'VD: Matcha Latte Uji', 'VD: Sữa yến mạch / Ít ngọt'],
    ['beverage_kiosk', 'Kiosk đồ uống & Xe đẩy cà phê', 'kiosk xe day ca phe mang di take away', 'Ly', 'Xe Cà Phê Mang Đi', 'Mô hình xe đẩy, ki-ốt đồ uống nhanh buổi sáng', 'VD: Bạc xỉu đá mang đi', 'VD: Ly giấy / Kèm ống hút'],
    ['craft_beer_pub', 'Quán Bia thủ công, Pub & Lounge nhẹ', 'bia thu cong craft beer pub cocktail', 'Ly / Tháp', 'Quán Craft Beer & Chill', 'Bia thủ công, cocktail & đồ nhắm nhẹ', 'VD: Bia IPA thủ công 330ml', 'VD: Tháp 3L / Kèm khoai tây chiên'],
    ['ice_cream_dessert', 'Tiệm Kem, Chè & Tráng miệng', 'kem che tau hu trang mieng bingsoo', 'Phần / Ly', 'Tiệm Kem & Chè Ngon', 'Kem tươi, chè khúc bạch, tàu hũ & đồ ngọt', 'VD: Chè Khúc bạch hạnh nhân', 'VD: Thêm nhãn / Ít ngọt'],
  ],
  restaurant: [
    ['pho_noodle_shop', 'Quán Phở, Bún, Hủ tiếu & Mì', 'pho bun bo hu tieu mi quang banh canh', 'Tô', 'Quán Phở & Bún Ngon', 'Phục vụ điểm tâm, bún phở tại bàn & mang về', 'VD: Phở bò tái nạm đặc biệt', 'VD: Thêm thịt / Không hành'],
    ['rice_lunch_box', 'Quán Cơm văn phòng & Cơm tấm', 'com van phong com tam com ga suat an', 'Phần', 'Quán Cơm Tấm & Cơm Trưa', 'Cơm trưa văn phòng, cơm tấm & giao hàng', 'VD: Cơm tấm Sườn Bì Chả', 'VD: Thêm ốp la / Canh chua'],
    ['hotpot_bbq', 'Quán Lẩu & Nướng BBQ', 'lau nuong bbq buffet thit nuong', 'Nồi / Phần', 'Quán Lẩu & Nướng BBQ', 'Lẩu thái, lẩu bò, đồ nướng than hoa tại bàn', 'VD: Combo Lẩu Nướng 4 người', 'VD: Bàn số 08 / Nướng tại bàn'],
    ['seafood_restaurant', 'Nhà hàng Hải sản & Quán nhậu', 'nha hang hai san quan nhau oc bia', 'Phần / Kg', 'Nhà Hàng Hải Sản & Quán Nhậu', 'Món hải sản cân ký, lẩu, món nhậu đồng giá', 'VD: Ghẹ hấp bia (Cân ký)', 'VD: Bàn VIP 2 / Sốt me'],
    ['vegetarian_eatery', 'Quán ăn Chay & Thực dưỡng', 'quan chay com chay thuc duong', 'Phần / Tô', 'Quán Ăn Chay An Lành', 'Cơm chay, lẩu nấm, đồ chay đóng hộp', 'VD: Cơm chay thập cẩm 6 món', 'VD: Không ngũ vị tân'],
    ['snack_streetfood', 'Quán Ăn vặt, Xiên que & Đồ chiên', 'an vat xien que banh trang tron tra chanh', 'Phần / Xiên', 'Quán Ăn Vặt & Trà Chanh', 'Cá viên chiên, bánh tráng trộn, tokbokki', 'VD: Mẹt đồ chiên tổng hợp', 'VD: Sốt me cay / Kèm trà tắc'],
    ['family_restaurant', 'Nhà hàng Gia đình & Tiệc liên hoan', 'nha hang gia dinh dat tiec hoi nghi', 'Món / Bàn', 'Nhà Hàng Gia Đình', 'Đặt bàn gia đình, sinh nhật & liên hoan công ty', 'VD: Gà nướng cơm lam nguyên con', 'VD: Đặt bàn 10 khách / Phòng riêng'],
    ['cloud_kitchen', 'Bếp giao đồ ăn Online (Cloud Kitchen)', 'bep online cloud kitchen giao com van phong', 'Phần', 'Bếp Giao Đồ Ăn Online', 'Chế biến đóng hộp bán giao tận nơi không mặt bằng lớn', 'VD: Cơm gà xối mỡ sốt mắm tỏi', 'VD: Hộp bã mía / Giao nhanh 30p'],
  ],
  central_kitchen: [
    ['bakery_pastry', 'Tiệm Bánh kem, Bánh sinh nhật & Pastry', 'banh kem sinh nhat pastry croissant tiramisu', 'Ổ / Chiếc', 'Tiệm Bánh Kem & Ngọt', 'Làm bánh sinh nhật theo yêu cầu & bánh ngọt Pháp', 'VD: Bánh kem Bắp 20cm', 'VD: Viết chữ chúc mừng / Giao 17h'],
    ['banh_mi_shop', 'Tiệm Bánh mì & Xôi sáng', 'banh mi thit nguoi xoi man xoi xeo', 'Ổ / Hộp', 'Tiệm Bánh Mì & Xôi Sáng', 'Bánh mì thịt, chả lụa, pate & xôi ăn sáng', 'VD: Bánh mì Thịt nướng đặc biệt', 'VD: Ít ớt / Thêm pate'],
    ['healthy_salad_kitchen', 'Bếp Eat Clean, Salad & Granola', 'eat clean salad granola healthy diet', 'Hộp / Gói', 'Bếp Eat Clean & Healthy', 'Suất ăn kiêng theo tuần, salad & hạt dinh dưỡng', 'VD: Combo Eat Clean 5 ngày', 'VD: Ức gà sốt mè rang / Giao sáng'],
    ['central_commissary', 'Bếp trung tâm chuỗi F&B', 'bep trung tam xuong che bien chuoi chi nhanh', 'Kg / Mẻ', 'Bếp Trung Tâm F&B', 'Sản xuất nước sốt, cốt trà, bán thành phẩm giao chi nhánh', 'VD: Mẻ Trân châu đường đen 10kg', 'VD: Xuất kho cho Chi nhánh Q.1'],
    ['handmade_food_jar', 'Bếp đồ ăn vặt đóng hũ (Khô gà, Bánh tráng)', 'kho ga la chanh banh trang rong bien dong hu', 'Hũ / Túi', 'Bếp Đồ Ăn Vặt Đóng Hũ', 'Chế biến khô gà, khô bò, bánh tráng bán sỉ & lẻ', 'VD: Khô gà lá chanh hũ 500g', 'VD: Hũ PET nắp nhôm / Thùng 20 hũ'],
    ['catering_meal_prep', 'Bếp Suất ăn công nghiệp & Tiệc tận nơi', 'suat an cong nghiep catering dat tiec', 'Suất / Mâm', 'Bếp Suất Ăn & Tiệc Tận Nơi', 'Nấu suất ăn nhà xưởng, trường học & tiệc tại gia', 'VD: Suất cơm công nhân 30.000đ', 'VD: Giao 120 suất lúc 11h15'],
    ['traditional_cake', 'Lò Bánh truyền thống (Bánh chưng, Bánh trung thu)', 'banh trung thu banh chung banh tet banh pia', 'Hộp / Cái', 'Lò Bánh Truyền Thống', 'Sản xuất bánh trung thu, bánh chưng, bánh in mùa vụ', 'VD: Hộp 4 bánh Trung thu thập cẩm', 'VD: Hộp quà biếu / Túi giấy'],
    ['sauce_marinate_kitchen', 'Xưởng Nước sốt & Thực phẩm sơ chế sẵn', 'nuoc sot uop thit do so che san', 'Chai / Túi', 'Xưởng Nước Sốt & Sơ Chế', 'Đóng chai nước chấm, sốt ướp lẩu nướng bán sỉ', 'VD: Sốt chấm hải sản chai 500ml', 'VD: Thùng 24 chai / Nhãn riêng'],
  ],
  grocery: [
    ['mini_mart', 'Siêu thị mini & Cửa hàng tiện lợi', 'sieu thi mini cua hang tien loi bach hoa', 'Cái / Gói', 'Siêu Thị Mini 24h', 'Bán lẻ đa dạng hàng tiêu dùng, quét mã vạch nhanh', 'VD: Mì gói Hảo Hảo Tôm Chua Cay', 'VD: Gói lẻ / Thùng 30 gói'],
    ['neighborhood_grocery', 'Tạp hóa gia đình & Hàng tiêu dùng', 'tap hoa gia dinh gia vi dau an bot giat', 'Cái / Thùng', 'Tạp Hóa Gia Đình', 'Tạp hóa khu dân cư bán lẻ, bán thiếu khách quen', 'VD: Dầu ăn Tường An 1L', 'VD: Chai 1L / Thùng 12 chai'],
    ['milk_diaper_grocery', 'Cửa hàng Sữa, Nước giải khát & Bánh kẹo', 'cua hang sua nuoc ngot bia banh keo', 'Thùng / Lốc', 'Đại Lý Sữa & Nước Giải Khát', 'Chuyên bán sỉ & lẻ sữa tươi, nước ngọt, bia thùng', 'VD: Bia Tiger Bạc Thùng 24 lon', 'VD: Giao tận nhà / Đổi vỏ'],
    ['imported_food_mart', 'Cửa hàng Thực phẩm nhập khẩu & Đồ Nhật/Hàn', 'thuc pham nhap khau hang nhat han quoc', 'Hộp / Gói', 'Mart Đồ Nhập Khẩu', 'Bánh kẹo, gia vị, đồ uống nhập khẩu Hàn, Nhật, Âu', 'VD: Rong biển ăn liền Hàn Quốc', 'VD: Lốc 3 gói / Hàng air'],
    ['rice_grain_store', 'Đại lý Gạo, Gia vị & Đồ khô', 'dai ly gao st25 dau do do kho gia vi', 'Kg / Bao', 'Đại Lý Gạo Ngon & Đồ Khô', 'Bán gạo cân ký, gạo đóng túi, đậu hạt & miến mộc nhĩ', 'VD: Gạo ST25 Ông Cua (Túi 5kg)', 'VD: Bao 25kg / Giao tận bếp'],
    ['clean_food_mart', 'Cửa hàng Thực phẩm sạch & Hữu cơ', 'thuc pham sach huu co organic', 'Gói / Kg', 'Cửa Hàng Thực Phẩm Sạch', 'Thực phẩm VietGAP, hữu cơ, dầu ép lạnh & hạt sạch', 'VD: Hạt chia hữu cơ túi 500g', 'VD: HSD 10/2027 / Đóng túi zip'],
    ['frozen_food_store', 'Cửa hàng Thực phẩm đông lạnh & Viên thả lẩu', 'thuc pham dong lanh vien tha lau xuc xich', 'Gói / Kg', 'Kho Thực Phẩm Đông Lạnh', 'Xúc xích, cá viên, bò Mỹ cắt lát & khoai tây đông lạnh', 'VD: Ba chỉ bò Mỹ cuộn khay 500g', 'VD: Bảo quản -18°C / Giao thùng xốp'],
    ['fmcg_wholesale', 'Đại lý Phân phối hàng tiêu dùng (FMCG)', 'dai ly phan phoi ban si hang tieu dung', 'Thùng / Kiện', 'Tổng Kho Phân Phối Hàng Tiêu Dùng', 'Phân phối sỉ cho tiệm tạp hóa nhỏ & quản lý công nợ', 'VD: Nước giặt OMO Matic Túi 3.6kg', 'VD: Thùng 4 túi / Chiết khấu sỉ'],
  ],
  seafood_fresh: [
    ['seafood_depot', 'Vựa cá – Hải sản tươi sống & Giao sỉ', 'vua ca hai san tuoi song tom cua ghe muc', 'Kg / Thùng', 'Vựa Cá & Hải Sản Tươi Sống', 'Thu mua & bán sỉ lẻ cá biển, tôm, mực cho nhà hàng & chợ', 'VD: Cá thu phấn tươi cắt khúc', 'VD: Cân ký / Đóng thùng đá gửi xe'],
    ['dried_seafood_specialty', 'Đặc sản Khô hải sản & Nước mắm truyền thống', 'kho muc kho ca nuoc mam dac san bien', 'Kg / Chai', 'Đặc Sản Hải Sản Khô', 'Mực khô, cá chỉ vàng, tôm khô & nước mắm nhĩ', 'VD: Mực khô câu loại 1 (10-12 con/kg)', 'VD: Túi hút chân không 500g'],
    ['butcher_pork_beef', 'Sạp Thịt heo, Thịt bò & Gia cầm tươi', 'thit heo thit bo thit ga tuoi song', 'Kg / Khay', 'Cửa Hàng Thịt Tươi Sạch', 'Bán lẻ thịt tươi theo lạng/kg, giao sỉ bếp ăn', 'VD: Thịt ba rọi heo sạch (Kg)', 'VD: Thái sẵn / Hút chân không'],
    ['fresh_fruit_shop', 'Cửa hàng Trái cây tươi & Giỏ trái cây nhập khẩu', 'trai cay tuoi gio qua trai cay nhap khau', 'Kg / Giỏ', 'Shop Trái Cây Tươi & Giỏ Quà', 'Trái cây cắt sẵn, nho Mỹ, cherry & kết giỏ quà biếu', 'VD: Giỏ trái cây thăm hỏi Cao Cấp', 'VD: Nho mẫu đơn + Táo Envy / Kèm nơ'],
    ['veggie_farm_mart', 'Vựa Rau củ quả & Nông sản Đà Lạt', 'rau cu qua nong san da lat giao si', 'Kg / Sọt', 'Vựa Rau Củ & Nông Sản', 'Cung ứng rau củ tươi hàng ngày cho nhà hàng, siêu thị', 'VD: Cà chua Beef Đà Lạt (Sọt 10kg)', 'VD: Giao sáng sớm 5h00'],
    ['aquatic_live_tank', 'Bể Hải sản sống (Tôm hùm, Cua, Ghẹ, Ốc)', 'be hai san song tom hum cua ca mau oc huong', 'Kg / Con', 'Hải Sản Sống Đánh Bắt', 'Bán hải sản bơi hồ sống theo cân nặng thực tế', 'VD: Cua gạch Cà Mau dây nhẹ', 'VD: Bắt sống tại hồ / Hấp mang về'],
    ['egg_tofu_supplier', 'Đại lý Trứng gia cầm, Đậu hũ & Bún tươi', 'trung ga trung vit dau hu bun tuoi giao si', 'Vỉ / Kg', 'Đại Lý Trứng & Thực Phẩm Sáng', 'Phân phối trứng gà vịt theo vỉ, đậu hũ & bún bánh phở', 'VD: Trứng gà ta vỉ 30 quả', 'VD: Giao 10 vỉ / Công nợ tuần'],
    ['regional_specialty', 'Cửa hàng Đặc sản vùng miền & Nông sản OCOP', 'dac san vung mien ocop mat ong ca phe hat dieu', 'Hộp / Kg', 'Cửa Hàng Đặc Sản Vùng Miền', 'Mật ong rừng, hạt điều, mắm ruốc & đặc sản địa phương', 'VD: Hạt điều rang muối Bình Phước 500g', 'VD: Hộp quà biếu / Giao COD'],
  ],
  retail_general: [
    ['trend_gift_shop', 'Shop Hàng theo trend, Blindbox & Kẽm nhung', 'hang theo trend blindbox kem nhung do choi hot', 'Cái / Bó', 'Shop Hàng Trend & Quà Tặng', 'Bán đồ hot trend, hộp mù, hoa kẽm nhung & phụ kiện cute', 'VD: Set Làm Hoa Tulip Kẽm Nhung', 'VD: Tone Pastel / Kèm đèn LED'],
    ['household_appliance', 'Cửa hàng Đồ gia dụng & Tiện ích nhà bếp', 'do gia dung tien ich nha bep noi chao binh giu nhiet', 'Cái / Bộ', 'Shop Đồ Gia Dụng Thông Minh', 'Bình giữ nhiệt, nồi chiên, hộp đựng thực phẩm & đồ bếp', 'VD: Bình giữ nhiệt Inox 304 900ml', 'VD: Màu Kem / Tặng cọ rửa'],
    ['livestream_ecom_shop', 'Shop Bán hàng Livestream & Sàn TMĐT', 'ban hang livestream san tmdt shopee tiktok lazada', 'Đơn / Kiện', 'Shop Livestream & TMĐT', 'Chốt đơn livestream, in vận đơn & đối soát COD sàn', 'VD: Combo Chảo chống dính + Sạn gỗ', 'VD: Đóng gói chống sốc / Đẩy ĐVVC'],
    ['convenience_variety', 'Cửa hàng Đồng giá & Phụ kiện đời sống', 'cua hang dong gia miniso phu kien doi song', 'Cái / Món', 'Shop Tiện Ích Đồng Giá', 'Cửa hàng bán lẻ phụ kiện, móc khóa, đồ dùng nhỏ gọn', 'VD: Ô dù gấp gọn chống tia UV', 'VD: Giá đồng giá / Quà tặng'],
    ['packaging_supply', 'Kho Bao bì, Hộp carton, Băng keo & Túi nilon', 'bao bi hop carton bang keo tui nilon xop no', 'Cuộn / Xấp', 'Kho Bao Bì & Vật Tư Đóng Gói', 'Cung cấp hộp ship COD, băng keo, túi niêm phong cho shop', 'VD: Thùng carton 20x15x10cm (50 cái)', 'VD: Sỉ từ 500 cái / Giao chành'],
    ['plastic_stainless', 'Cửa hàng Đồ nhựa, Inox & Vật dụng gia đình', 'do nhua inox gia dung thau ro ghe nhua', 'Cái / Tá', 'Cửa Hàng Đồ Nhựa & Gia Dụng', 'Bàn ghế nhựa, thau rổ, tủ nhựa & đồ gia dụng bền', 'VD: Tủ nhựa lắp ghép 5 tầng', 'VD: Màu trắng vân gỗ / Giao ráp'],
    ['kids_toy_shop', 'Cửa hàng Đồ chơi trẻ em & Mô hình sưu tầm', 'do choi tre em lego mo hinh robot bup be', 'Hộp / Bộ', 'Thế Giới Đồ Chơi & Mô Hình', 'Đồ chơi lắp ráp, mô hình sưu tầm & quà sinh nhật bé', 'VD: Bộ lắp ráp Thành phố 520 chi tiết', 'VD: Kèm túi quà / Bé trên 6 tuổi'],
    ['wholesale_drop_hub', 'Tổng kho Hàng sỉ & Cộng tác viên Online', 'tong kho hang si ctv dropship gia xuong', 'Kiện / Lô', 'Tổng Kho Hàng Sỉ Toàn Quốc', 'Bán sỉ theo lô, chiết khấu CTV & quản lý công nợ đại lý', 'VD: Kiện 50 đèn ngủ cảm biến', 'VD: Giá sỉ Cấp 1 / Chuyển khoản'],
    ['imported_retail_hub', 'Shop Hàng xách tay & Nội địa Trung – Nhật – Hàn', 'hang xach tay noi dia trung nhat han my pham banh keo gia dung', 'Cái / Hộp', 'Shop Hàng Nội Địa Trung Nhật Hàn', 'Chuyên mỹ phẩm, gia dụng, thực phẩm nội địa Trung, Nhật, Hàn & hàng xách tay', 'VD: Set Mặt nạ Nội địa Hàn Quốc (Hộp 10 miếng)', 'VD: Hàng air chuẩn bill / Giao COD'],
  ],
  fashion: [
    ['women_fashion', 'Shop Thời trang Nữ & Đầm thiết kế', 'thoi trang nu dam vay thiet ke cong so', 'Cái / Bộ', 'Shop Thời Trang Nữ', 'Quần áo nữ, đầm dự tiệc, công sở theo size & màu', 'VD: Đầm Linen midi cổ vuông', 'VD: Size S/M/L - Màu Be'],
    ['men_fashion', 'Shop Thời trang Nam & Công sở', 'thoi trang nam ao so mi quan tay polo', 'Cái / Bộ', 'Shop Thời Trang Nam', 'Áo sơ mi, polo, quần tây, kaki & phụ kiện nam', 'VD: Áo Polo Pique Cotton Nam', 'VD: Size L / Màu Xanh Than'],
    ['streetwear_unisex', 'Shop Thời trang Unisex, Streetwear & Áo thun', 'streetwear unisex ao thun hoodie local brand', 'Cái', 'Local Brand & Streetwear', 'Áo thun form rộng, hoodie, quần cargo cho giới trẻ', 'VD: Áo thun Boxy Wash 280gsm', 'VD: Size M / Đen Wash'],
    ['footwear_sneaker', 'Cửa hàng Giày dép, Sneaker & Túi xách', 'giay dep sneaker tui xach sandal cao got', 'Đôi / Chiếc', 'Shop Giày Dép & Túi Xách', 'Quản lý size giày 35–44, túi xách & đổi trả size', 'VD: Giày Sneaker Da Trắng Cổ Thấp', 'VD: Size 40 / Kèm hộp + dây dự phòng'],
    ['lingerie_sleepwear', 'Shop Đồ ngủ, Đồ lót & Đồ mặc nhà', 'do ngu pijama do lot do mac nha', 'Bộ / Cái', 'Shop Đồ Ngủ & Nội Y', 'Pijama lụa, đồ mặc nhà & nội y nữ đóng hộp kín đáo', 'VD: Bộ Pijama Lụa Latin tay ngắn', 'VD: Size M / Màu Hồng Pastel'],
    ['secondhand_vintage', 'Tiệm Đồ Si (2hand) & Thời trang Vintage', 'do si 2hand secondhand vintage quan ao cu', 'Cái', 'Tiệm Đồ Vintage & 2Hand', 'Quần áo tuyển chọn từng chiếc độc bản & phụ kiện retro', 'VD: Áo Khoác Denim Jacket 90s', 'VD: Duy nhất 1 chiếc / Size L'],
    ['tailor_ao_dai', 'Nhà may Đo, Áo dài & Veston', 'nha may do ao dai veston so do khach hang', 'Bộ', 'Nhà May Đo & Áo Dài', 'Nhận số đo khách, đặt cọc may đo & hẹn ngày thử đồ', 'VD: May đo Áo dài lụa Tơ tằm', 'VD: Số đo riêng / Hẹn thử đồ 25/12'],
    ['fashion_accessories', 'Shop Phụ kiện thời trang (Mũ, Thắt lưng, Tất)', 'phu kien thoi trang mu non that lung vi da tat vo', 'Cái / Đôi', 'Shop Phụ Kiện Thời Trang', 'Nón kết, ví da, thắt lưng, khăn choàng & tất vớ', 'VD: Thắt lưng da bò khóa tự động', 'VD: Bản 3.5cm / Hộp quà tặng'],
  ],
  beauty_cosmetics: [
    ['skincare_cosmetics', 'Shop Mỹ phẩm, Skincare & Trang điểm', 'my pham skincare trang diem son phan kem chong nang', 'Chai / Hộp', 'Shop Mỹ Phẩm Chính Hãng', 'Chăm sóc da, son môi, kem chống nắng theo lô & hạn dùng', 'VD: Kem chống nắng Phổ rộng 50ml', 'VD: Da dầu mụn / HSD 08/2027'],
    ['perfume_fragrance', 'Shop Nước hoa chính hãng & Chiết nước hoa', 'nuoc hoa chinh hang chiet nuoc hoa 10ml', 'Chai / Ống', 'Boutique Nước Hoa', 'Bán chai fullbox & tự chiết ống 10ml từ chai gốc', 'VD: Nước hoa Chiết 10ml Unisex', 'VD: Ống thủy tinh / Kèm túi nhung'],
    ['personal_care_store', 'Cửa hàng Dầu gội, Sữa tắm & Chăm sóc cơ thể', 'dau goi sua tam duong the cham soc ca nhan', 'Chai / Bộ', 'Shop Chăm Sóc Cơ Thể', 'Dầu gội bưởi, sữa tắm, khử mùi & chăm sóc tóc', 'VD: Cặp Dầu gội Xả Phục hồi 500ml', 'VD: Tặng lược gội đầu'],
    ['salon_supply_shop', 'Đại lý Phụ liệu Tóc, Nail & Mi', 'phu lieu toc nail mi son gel thuoc uon nhuom', 'Chai / Bộ', 'Tổng Kho Phụ Liệu Tóc & Nail', 'Cung cấp sơn gel, máy hơ, thuốc uốn nhuộm cho salon', 'VD: Set 12 màu Sơn gel thạch', 'VD: Giá sỉ chủ tiệm Nail'],
    ['aesthetic_cosmeceutical', 'Dược mỹ phẩm & Thực phẩm làm đẹp', 'duoc my pham collagen vien uong trang da', 'Hộp / Chai', 'Shop Dược Mỹ Phẩm', 'Dược mỹ phẩm trị liệu, collagen, viên uống chống nắng', 'VD: Serum B5 Phục hồi chuyên sâu', 'VD: Lọ 30ml / Tư vấn theo liệu trình'],
    ['organic_beauty', 'Mỹ phẩm Thiên nhiên & Tinh dầu', 'my pham thien nhien tinh dau thom son duong', 'Chai / Hũ', 'Shop Mỹ Phẩm Thiên Nhiên', 'Tinh dầu thiên nhiên, tẩy tế bào chết cà phê & son dưỡng', 'VD: Tinh dầu Sả Chanh nguyên chất 50ml', 'VD: Lọ nhỏ giọt / Hộp quà'],
    ['beauty_online_ctv', 'Kho Mỹ phẩm Sỉ & Cộng tác viên Online', 'kho my pham si ctv livestream skincare', 'Hộp / Kiện', 'Kho Mỹ Phẩm Sỉ & Online', 'Phân phối mỹ phẩm theo bảng giá CTV, khách sỉ & TMĐT', 'VD: Mặt nạ giấy cấp ẩm (Hộp 10 miếng)', 'VD: Sỉ từ 10 hộp / Đẩy vận đơn'],
    ['mens_grooming', 'Shop Chăm sóc cá nhân & Tạo kiểu Nam', 'sap vuot toc pomade sua rua mat nam grooming', 'Hũ / Chai', 'Shop Grooming Cho Nam', 'Sáp vuốt tóc, gôm xịt, sữa tắm & dao cạo râu nam', 'VD: Sáp vuốt tóc Clay Matte 100g', 'VD: Giữ nếp cao / Mùi gỗ'],
  ],
  mom_baby: [
    ['mom_baby_mart', 'Siêu thị Mẹ & Bé (Sữa, Bỉm, Bình sữa)', 'me va be sua bim ta binh sua may ham sua', 'Lon / Bịch', 'Siêu Thị Mẹ & Bé', 'Bán đầy đủ sữa công thức, tã bỉm, bình sữa & đồ dùng bé', 'VD: Bỉm dán sơ sinh NB (76 miếng)', 'VD: Size NB (< 5kg) / Tích điểm'],
    ['baby_fashion_shop', 'Shop Quần áo sơ sinh & Thời trang trẻ em', 'quan ao so sinh thoi trang tre em body chip', 'Bộ / Set', 'Shop Đồ Sơ Sinh & Trẻ Em', 'Quần áo cotton, vải sợi tre cho bé từ sơ sinh đến 12 tuổi', 'VD: Set 5 bộ Body sợi tre sơ sinh', 'VD: Size 3-6M / Gói quà đầy tháng'],
    ['maternity_shop', 'Cửa hàng Đồ bầu & Sau sinh', 'do bau vay bau do lot cho con bu tui tru sua', 'Cái / Hộp', 'Shop Mẹ Bầu & Sau Sinh', 'Váy bầu công sở, máy hút sữa, túi trữ sữa & gen nịt bụng', 'VD: Máy hút sữa điện đôi không dây', 'VD: Bảo hành 12 tháng / Kèm túi trữ'],
    ['baby_gear_stroller', 'Cửa hàng Xe đẩy, Nôi cũi & Ghế ăn dặm', 'xe day noi cui ghe an dam ghe ngoi o to', 'Chiếc', 'Thế Giới Xe Đẩy & Nôi Bé', 'Xe đẩy gấp gọn, cũi gỗ, ghế ngồi ô tô chuẩn an toàn', 'VD: Xe đẩy gấp gọn du lịch 2 chiều', 'VD: Màu Xám / Tặng màn chống muỗi'],
    ['baby_weaning_food', 'Cửa hàng Thực phẩm ăn dặm & Dinh dưỡng bé', 'an dam bot an dam chao tuoi banh an dam gia vi be', 'Hộp / Gói', 'Shop Đồ Ăn Dặm Cho Bé', 'Cháo tươi, mì ăn dặm, phô mai, dầu óc chó cho bé', 'VD: Bột ăn dặm hữu cơ Vị rau củ', 'VD: Bé từ 6 tháng / HSD 06/2027'],
    ['postpartum_care', 'Dịch vụ & Sản phẩm Chăm sóc Mẹ bé sau sinh', 'cham soc sau sinh tam be massage bau thong tia sua', 'Buổi / Gói', 'Spa Mẹ & Bé Sau Sinh', 'Đặt lịch tắm bé tại nhà, massage bầu & thông tắc tia sữa', 'VD: Gói Tắm bé & Massage 10 buổi tại nhà', 'VD: Đặt lịch 9h sáng - KTV Thảo'],
    ['kids_shoes_backpack', 'Shop Giày dép, Balo & Phụ kiện học sinh', 'giay tap di giay tre em balo chong gu', 'Đôi / Chiếc', 'Shop Giày & Balo Trẻ Em', 'Giày tập đi, dép sục, balo chống gù tiểu học', 'VD: Balo chống gù siêu nhẹ lớp 1-5', 'VD: Màu Xanh Khủng Long / Tặng hộp bút'],
    ['milk_formula_agent', 'Đại lý Sữa bột & Tã giấy chính hãng', 'dai ly sua bot ta giay gia si giao tan nha', 'Thùng / Lon', 'Đại Lý Sữa Bỉm Chính Hãng', 'Chuyên phân phối sữa lon, tã thùng giao tận nhà', 'VD: Sữa bột công thức 800g (Thùng 6 lon)', 'VD: Giao hỏa tốc 2h / Tặng xe chòi chân'],
  ],
  pharmacy: [
    ['retail_pharmacy', 'Nhà thuốc Tây & Quầy thuốc bán lẻ', 'nha thuoc tay quay thuoc gpp ban thuoc theo don', 'Hộp / Vỉ', 'Nhà Thuốc Chuẩn GPP', 'Bán thuốc kê đơn/không kê đơn, cắt liều & cảnh báo cận date', 'VD: Panadol Extra Hộp 180 viên', 'VD: Bán lẻ theo vỉ 12 viên / Lô 2027'],
    ['supplement_health', 'Cửa hàng Thực phẩm chức năng & Vitamin', 'thuc pham chuc nang vitamin omega 3 bo xuong khop', 'Lọ / Hộp', 'Cửa Hàng Vitamin & Sức Khỏe', 'Vitamin tổng hợp, dầu cá Omega-3, viên uống bổ khớp', 'VD: Dầu cá Omega-3 Alaska (Lọ 100v)', 'VD: Nhập khẩu / Tư vấn liều dùng'],
    ['medical_device_shop', 'Cửa hàng Thiết bị y tế gia đình (Máy đo huyết áp...)', 'thiet bi y te may do huyet ap duong huyet may xong khi dung', 'Chiếc / Hộp', 'Cửa Hàng Thiết Bị Y Tế', 'Máy đo huyết áp, que thử đường huyết, nhiệt kế hồng ngoại', 'VD: Máy đo huyết áp bắp tay tự động', 'VD: Bảo hành 5 năm / Kèm adapter'],
    ['herbal_oriental_med', 'Nhà thuốc Đông y, Thuốc nam & Thảo dược cổ truyền', 'nha thuoc dong y thuoc bac thuoc nam thao duoc tra thanh nhiet', 'Thang / Hộp', 'Nhà Thuốc Đông Y & Thuốc Nam', 'Bốc thuốc thang theo đơn, thuốc nam, cao thảo dược & trà giải độc', 'VD: Thang thuốc Bổ khí huyết gia truyền', 'VD: Sắc sẵn đóng túi / 10 thang'],
    ['nutrition_elderly', 'Cửa hàng Sữa dinh dưỡng & Chăm sóc người cao tuổi', 'sua nguoi gia sua tieu duong ta nguoi lon dinh duong', 'Lon / Bịch', 'Cửa Hàng Dinh Dưỡng Sức Khỏe', 'Sữa tiểu đường, sữa phục hồi sức khỏe & tã người lớn', 'VD: Sữa dinh dưỡng cho người tiểu đường 850g', 'VD: Mua 2 lon tặng ly chia vạch'],
    ['mom_health_pharma', 'Quầy Thuốc & Dinh dưỡng Mẹ bé', 'sat axit folic canxi bau men vi sinh be', 'Hộp / Ống', 'Quầy Sức Khỏe Mẹ & Bé', 'Sắt, DHA cho mẹ bầu, men vi sinh, siro ho cho trẻ', 'VD: Men vi sinh 10 chủng cho bé 10ml', 'VD: Nhỏ giọt / Bảo quản mát'],
    ['rehab_orthopedic', 'Cửa hàng Dụng cụ phục hồi chức năng & Nẹp y tế', 'dung cu phuc hoi chuc nang xe lan khung tap di nep goi', 'Chiếc / Cái', 'Cửa Hàng Dụng Cụ Y Tế Chỉnh Hình', 'Xe lăn, nạng tập đi, đai lưng cột sống & nẹp cố định', 'VD: Đai lưng cố định cột sống thoáng khí', 'VD: Size L / Hướng dẫn đeo'],
    ['pharma_wholesale', 'Đại lý Phân phối Dược phẩm & Vật tư tiêu hao', 'phan phoi duoc pham vat tu y te khau trang gang tay', 'Thùng / Hộp', 'Tổng Kho Vật Tư Y Tế', 'Cung cấp khẩu trang, găng tay, bông băng cồn sỉ cho phòng khám', 'VD: Găng tay y tế không bột (Thùng 10 hộp)', 'VD: Size M / Công nợ 30 ngày'],
    ['bird_nest_tonic', 'Cửa hàng Yến sào, Yến chưng & Đông trùng hạ thảo', 'yen sao yen chung dinh duong dong trung ha thao sam han quoc', 'Hũ / Hộp', 'Cửa Hàng Yến Sào Cao Cấp', 'Bán tổ yến tinh chế, yến chưng tươi theo hũ, đông trùng hạ thảo & quà biếu', 'VD: Combo 6 Hũ Yến Chưng Tươi Đường Phèn Hạt Chia', 'VD: Hộp quà biếu sang trọng / Giao lạnh'],
  ],
  medical_clinic: [
    ['dental_clinic', 'Phòng khám Nha khoa & Chỉnh nha', 'nha khoa rang ham mat nieng rang trong implant cao voi rang', 'Răng / Liệu trình', 'Phòng Khám Nha Khoa', 'Cạo vôi, nhổ răng, bọc sứ, niềng răng & quản lý lịch tái khám', 'VD: Cạo vôi răng & Đánh bóng 2 hàm', 'VD: BS. Hùng - Ghế 02 / Tái khám 6 tháng'],
    ['general_clinic', 'Phòng khám Đa khoa & Chuyên khoa tư nhân', 'phong kham da khoa noi khoa tai mui hong sieu am', 'Lượt / Gói', 'Phòng Khám Đa Khoa', 'Thu phí khám bệnh, siêu âm, kê đơn thuốc & lưu hồ sơ', 'VD: Gói Khám sức khỏe tổng quát cơ bản', 'VD: Kèm xét nghiệm máu + Siêu âm'],
    ['pediatric_obgyn', 'Phòng khám Nhi khoa & Sản phụ khoa', 'phong kham nhi san phu khoa sieu am thai tiem chung', 'Lượt / Mũi', 'Phòng Khám Nhi & Sản', 'Đặt lịch khám bé, siêu âm thai kỳ & nhắc lịch tái khám', 'VD: Khám Nhi & Nội soi Tai Mũi Họng', 'VD: Bé Gia Bảo - 10h00 sáng'],
    ['vet_clinic', 'Phòng khám Thú y & Tiêm phòng thú cưng', 'phong kham thu y tiem phong cho meo triet san', 'Ca / Mũi', 'Bệnh Xá Thú Y', 'Tiêm vắc-xin 7 bệnh, điều trị bệnh thú cưng & bán thuốc thú y', 'VD: Tiêm phòng Vắc-xin 7 bệnh Chó', 'VD: Bé Poodle - Nhắc mũi tiếp theo'],
    ['optometry_clinic', 'Phòng khám Mắt & Đo khúc xạ', 'phong kham mat do khuc xa can thi kinh ap trong', 'Lượt / Cặp', 'Phòng Khám Chuyên Khoa Mắt', 'Đo thị lực chuyên sâu, kiểm soát cận thị & cắt tròng thuốc', 'VD: Đo khúc xạ & Tư vấn tròng kiểm soát cận', 'VD: Đặt lịch đo chiều thứ 7'],
    ['physio_acupuncture', 'Phòng khám Vật lý trị liệu & Y học cổ truyền', 'vat ly tri lieu cham cuu bam huyet phuc hoi chuc nang', 'Buổi / Liệu trình', 'Phòng Khám YHCT & Phục Hồi', 'Châm cứu, bấm huyệt, kéo giãn cột sống theo liệu trình', 'VD: Liệu trình Điều trị đau vai gáy 10 buổi', 'VD: Buổi 3/10 - KTV Minh'],
    ['dermatology_clinic', 'Phòng khám Da liễu & Điều trị chuyên sâu', 'phong kham da lieu tri mun nam seo laser', 'Buổi / Gói', 'Phòng Khám Da Liễu', 'Điều trị mụn, sẹo rỗ, laser & kết hợp bán dược mỹ phẩm', 'VD: Điều trị mụn chuẩn y khoa (Buổi lẻ)', 'VD: Kèm bộ sản phẩm chăm sóc tại nhà'],
    ['lab_diagnostic', 'Trung tâm Xét nghiệm & Chẩn đoán hình ảnh', 'xet nghiem mau tam soat ung thu lay mau tai nha', 'Gói / Chỉ số', 'Trung Tâm Xét Nghiệm Y Khoa', 'Lấy mẫu xét nghiệm tại nhà, tầm soát tổng quát', 'VD: Gói Xét nghiệm Máu & Mỡ máu 18 chỉ số', 'VD: Lấy mẫu tại nhà 7h00'],
  ],
  spa_salon: [
    ['beauty_spa_skincare', 'Spa Chăm sóc da, Trị mụn & Thư giãn', 'spa cham soc da tri mun lay nhan mun tam trang', 'Buổi / Gói', 'Spa Chăm Sóc Da', 'Liệu trình facial, nặn mụn, cấy tảo & quản lý số buổi thẻ', 'VD: Chăm sóc da & Lấy nhân mụn chuẩn spa', 'VD: Thẻ 5 buổi / KTV Vy'],
    ['hair_salon_barber', 'Hair Salon nữ & Cắt tóc Nam (Barber)', 'hair salon nu cat toc nam barber shop uon nhuom phuc hoi', 'Lần / Combo', 'Hair Salon & Barber', 'Cắt tóc nam barber, uốn nhuộm salon nữ, phục hồi keratin & tính hoa hồng thợ', 'VD: Combo Cắt + Uốn phồng Hàn Quốc', 'VD: Thuốc uốn Goldwell / Thợ chính Tuấn'],
    ['nail_eyelash_studio', 'Tiệm Nail, Nối mi & Gội đầu dưỡng sinh', 'tiem nail lam mong noi mi ve mong goi dau', 'Bộ / Lượt', 'Nail & Mi Studio', 'Sơn gel, đắp bột, vẽ nail art, nối mi thiết kế & đặt lịch', 'VD: Sơn gel + Cắt da + Đính đá 2 ngón', 'VD: Đặt lịch 15h00 / KTV Linh'],
    ['aesthetic_tattoo', 'Thẩm mỹ viện, Phun xăm & Chăm sóc vóc dáng', 'tham my vien phun xam moi may giam beo', 'Dịch vụ / Gói', 'Viện Thẩm Mỹ & Phun Xăm', 'Phun môi, điêu khắc chân mày, giảm béo & theo dõi dặm lại', 'VD: Điêu khắc chân mày Hairstroke', 'VD: Bao dặm lại sau 1 tháng / Cọc 500k'],
    ['head_spa_massage', 'Tiệm Gội đầu dưỡng sinh, Xông hơi & Massage trị liệu', 'goi dau duong sinh xong hoi sauna massage co vai gay bam huyet', 'Suất / Gói', 'Tiệm Gội Đầu & Xông Hơi', 'Gội đầu thảo dược, xông hơi đá muối/thảo mộc, massage cổ vai gáy', 'VD: Gội đầu dưỡng sinh + Xông hơi 75 phút', 'VD: Phòng đôi / KTV Lan & Hương'],
    ['makeup_academy', 'Makeup Artist, Trang điểm cá nhân & Dạy nghề', 'makeup trang diem du tiec ca nhan co dau day nghe', 'Lần / Khóa', 'Makeup Studio & Academy', 'Trang điểm dự tiệc, cá nhân tại tiệm/tận nơi & khóa học viên makeup', 'VD: Makeup & Làm tóc Dự tiệc', 'VD: Tận nơi / Cọc giữ lịch 30%'],
    ['waxing_laser_clinic', 'Cơ sở Triệt lông & Chăm sóc body', 'triet long laser waxing cham soc body', 'Vùng / Gói', 'Studio Triệt Lông & Waxing', 'Triệt lông công nghệ lạnh theo gói bảo hành & waxing sáp nóng', 'VD: Gói Triệt lông nách bảo hành 2 năm', 'VD: Máy Diode Laser / Đã đi 2 buổi'],
    ['foot_care_pedicure', 'Tiệm Chăm sóc chân & Tẩy da chết', 'cham soc chan pedicure tay da chet ngam chan', 'Lượt / Gói', 'Tiệm Chăm Sóc Chân', 'Ngâm chân thảo dược, chà gót, cắt da & massage bàn chân', 'VD: Combo Chà gót chân + Ngâm thảo dược', 'VD: 45 phút / KTV Mai'],
  ],
  wedding: [
    ['bridal_studio', 'Bridal Studio, Áo cưới, Vest & Chụp ảnh Pre-wedding', 'bridal studio ao cuoi ao vest chu re chup anh cuoi prewedding', 'Gói / Bộ', 'Bridal Studio & Ảnh Viện', 'Chụp album cưới, may đo & cho thuê váy cưới, áo vest chú rể & quản lý cọc', 'VD: Gói Bridal Chụp ảnh cưới + Thuê Váy & Vest', 'VD: Kèm 3 váy bridal + 2 vest / Cọc 3 triệu'],
    ['wedding_planner', 'Dịch vụ Tráp cưới, Rạp cưới & Gia tiên', 'trap cuoi mam qua rap cuoi trang tri gia tien', 'Gói / Tráp', 'Dịch Vụ Cưới Hỏi Trọn Gói', 'Kết tráp rồng phụng, trang trí bàn gia tiên & cho thuê rạp', 'VD: Bộ 7 Tráp Rồng Phụng Hiện Đại', 'VD: Tone Đỏ Đô / Giao 6h sáng 20/12'],
    ['event_photobooth', 'Dịch vụ Photobooth tự động (Self-photo) & Chụp ảnh sự kiện', 'photobooth tu dong self photo chup anh lay lien su kien cuoi gala', 'Lượt / Giờ', 'Photobooth & Event Studio', 'Tiệm chụp ảnh tự động lấy liền tại quầy & thuê máy Photobooth sự kiện', 'VD: Lượt chụp Photobooth 2 khung ảnh (In ngay)', 'VD: Kèm phụ kiện cài đầu / Chọn khung Hàn Quốc'],
    ['baby_family_studio', 'Studio Chụp ảnh Bé, Gia đình & Kỷ yếu', 'chup anh be gia dinh thoi noi ky yeu', 'Gói', 'Studio Ảnh Bé & Gia Đình', 'Chụp ảnh newborn, thôi nôi, gia đình & ảnh kỷ yếu học sinh', 'VD: Gói Chụp ảnh Thôi nôi Bé tại Studio', 'VD: 2 concept + 1 ảnh gỗ ép lụa'],
    ['backdrop_decor', 'Dịch vụ Trang trí Sinh nhật, Tiệc & Backdrop', 'trang tri sinh nhat thoi noi khai truong backdrop bong bay', 'Gói', 'Tiệm Decor Tiệc & Sự Kiện', 'Trang trí tiệc thôi nôi, sinh nhật, cầu hôn & khai trương', 'VD: Gói Decor Backdrop Sinh nhật Bé Gái', 'VD: Bóng pastel + Bảng tên + Trụ bánh'],
    ['sound_light_event', 'Cho thuê Âm thanh, Ánh sáng & Màn hình LED', 'am thanh anh sang man hinh led san khau su kien', 'Gói / Ngày', 'Đơn Vị Âm Thanh Ánh Sáng Sự Kiện', 'Thi công sân khấu, loa line-array, đèn parled & màn hình LED', 'VD: Gói Âm thanh Ánh sáng Tiệc 300 khách', 'VD: Kèm 2 kỹ thuật viên trực sự kiện'],
    ['ao_dai_bridal_rent', 'Tiệm Cho thuê Áo dài bê tráp & Dạ hội', 'cho thue ao dai be trap da hoi suit du tiec', 'Bộ', 'Tiệm Áo Dài & Trang Phục Tiệc', 'Thuê áo dài cặp đôi, dàn bê tráp 5-7 người & đầm dạ hội', 'VD: Combo 6 bộ Áo dài Bê tráp Nam/Nữ', 'VD: Thuê 3 ngày / Kèm mấn & cà vạt'],
    ['media_production', 'Ekip Quay phim Phóng sự & Livestream sự kiện', 'quay phim phong su cuoi livestream su kien flycam', 'Gói / Ca', 'Ekip Quay Dựng & Livestream', 'Quay phóng sự cưới, highlight sự kiện & livestream đa máy', 'VD: Gói Quay Phóng sự cưới 2 máy + Flycam', 'VD: Trả video Full HD + Highlight 4 phút'],
  ],
  flower_gift: [
    ['fresh_flower_shop', 'Shop Hoa tươi, Hoa khai trương & Hoa cưới', 'hoa tuoi hoa khai truong hoa sinh nhat hoa cuoi', 'Bó / Kệ', 'Shop Hoa Tươi Nghệ Thuật', 'Cắm hoa bó, giỏ hoa, kệ chúc mừng & giao hoa hỏa tốc', 'VD: Bó Hoa Hồng Đỏ Ecuador 30 bông', 'VD: Giấy gói Hàn Quốc / Kèm thiệp'],
    ['bonsai_ornamental', 'Vườn Cây cảnh, Bonsai & Cây để bàn', 'cay canh bonsai cay phong thuy cay noi that de ban', 'Chậu / Cây', 'Vườn Cây Cảnh & Bonsai', 'Bán cây phong thủy nội thất, bonsai, cây công trình & chậu sứ', 'VD: Cây Kim Tiền chậu sứ trắng cao 70cm', 'VD: Kèm đĩa lót / Tặng phân tan chậm'],
    ['succulent_terrarium', 'Shop Sen đá, Xương rồng & Terrarium', 'sen da xuong rong terrarium tieu canh mini', 'Chậu / Bình', 'Tiệm Sen Đá & Tiểu Cảnh', 'Sen đá mix chậu gỗ, bình thủy tinh terrarium & workshop', 'VD: Bình Terrarium Rừng nhiệt đới (Size M)', 'VD: Kèm đèn LED nắp gỗ'],
    ['flower_wax_silk', 'Shop Hoa sáp, Hoa lụa & Hoa kẽm nhung', 'hoa sap hoa lua hoa kem nhung de ban lau', 'Bó / Hộp', 'Shop Hoa Sáp & Hoa Lụa', 'Hoa sáp thơm, bình hoa lụa trang trí phòng khách & quà tặng', 'VD: Bó Hoa Hồng Sáp 19 bông tone Đen Vàng', 'VD: Tặng túi mica trong suốt'],
    ['gift_hamper_shop', 'Cửa hàng Quà tặng doanh nghiệp & Giỏ quà Tết', 'qua tang doanh nghiep gio qua tet qua 20/10 8/3', 'Giỏ / Hộp', 'Shop Quà Tặng & Giỏ Quà', 'Đóng giỏ quà rượu bánh, set quà tặng nhân viên & in logo', 'VD: Hộp Quà Tết Thịnh Vượng (Rượu vang + Hạt)', 'VD: Xuất VAT / In thiệp logo công ty'],
    ['garden_soil_pot', 'Cửa hàng Chậu cây, Đất trồng & Dụng cụ làm vườn', 'chau cay dat trong phan bon dung cu lam vuon', 'Chậu / Bao', 'Cửa Hàng Vật Tư Cây Cảnh', 'Chậu xi măng đá mài, đất sạch, xơ dừa & kéo tỉa cành', 'VD: Chậu đá mài tròn 40x40cm', 'VD: Màu Xám / Kèm bao đất Tribat 20dm3'],
    ['balloon_gift_wrap', 'Dịch vụ Gói quà, Bóng bay nghệ thuật & Thiệp', 'goi qua bong bay helium giay goi qua thiep', 'Bó / Lần', 'Tiệm Gói Quà & Bóng Bay', 'Bơm bóng khí bay an toàn, gói quà nghệ thuật & giỏ hoa quả', 'VD: Bó Bóng Bay Jumbo in chữ theo yêu cầu', 'VD: Tone Vàng Gold / Giao tận nơi'],
    ['flower_wholesale', 'Vựa Hoa tươi cắt cành & Phụ liệu ngành hoa', 'vua hoa tuoi cat canh giay goi hoa ruy bang xop cam', 'Bó / Thùng', 'Vựa Hoa Tươi Giá Sỉ', 'Cung ứng hoa cắt cành Đà Lạt, nhập khẩu & giấy gói sỉ cho shop', 'VD: Bó Hoa Hồng Đà Lạt 50 cành', 'VD: Giao sáng sớm / Thanh toán công nợ'],
    ['altar_worship_goods', 'Cửa hàng Đồ thờ cúng, Hương nến & Vật phẩm tâm linh', 'do tho cung huong nen nhang tram vang ma ban tho tuong phat', 'Bộ / Hộp', 'Cửa Hàng Đồ Thờ Cúng', 'Bán đồ thờ gốm sứ, bát hương, nhang trầm, nến & phụ kiện bàn thờ', 'VD: Bộ Đỉnh Đồng & Bát Hương Men Rạn Bát Tràng', 'VD: Đủ bộ ngũ sự / Giao tận nhà'],
  ],
  electronics: [
    ['mobile_phone_shop', 'Cửa hàng Điện thoại, Máy tính bảng & SIM số', 'dien thoai iphone samsung ipad sim the', 'Chiếc', 'Cửa Hàng Điện Thoại Di Động', 'Mua bán máy mới/lướt theo IMEI, thu cũ đổi mới & trả góp', 'VD: iPhone 15 Pro Max 256GB (Titan Tự Nhiên)', 'VD: IMEI ...8821 • Bảo hành 12 tháng'],
    ['phone_repair_shop', 'Tiệm Sửa chữa Điện thoại & Ép kính lấy liền', 'sua dien thoai ep kinh thay pin thay man hinh', 'Lần / Chiếc', 'Trung Tâm Sửa Chữa Điện Thoại', 'Nhận máy sửa, ghi nhận tình trạng lỗi, thay pin/màn & bảo hành', 'VD: Thay Pin dung lượng cao iPhone 13', 'VD: Nhận máy 10h - Hẹn trả 11h / BH 6T'],
    ['laptop_pc_gear', 'Cửa hàng Laptop, PC Gaming & Linh kiện máy tính', 'laptop pc gaming card man hinh ram ssd ban phim', 'Chiếc / Bộ', 'Cửa Hàng Laptop & PC', 'Bán laptop văn phòng, build PC theo cấu hình BOM & linh kiện', 'VD: Bộ PC Gaming i5-13400F / RTX 4060', 'VD: Lắp ráp theo cấu hình / BH 36 tháng'],
    ['home_appliances', 'Siêu thị Điện máy (Tivi, Tủ lạnh, Máy giặt)', 'dien may tivi tu lanh may giat dieu hoa', 'Chiếc', 'Siêu Thị Điện Máy Gia Đình', 'Bán tivi, tủ lạnh, máy lạnh kèm giao lắp đặt tại nhà', 'VD: Máy lạnh Inverter 1.5 HP', 'VD: Bao công lắp đặt + 3m ống đồng'],
    ['phone_accessories', 'Shop Phụ kiện Điện thoại (Ốp lưng, Cáp sạc, Loa)', 'phu kien dien thoai op lung cuong luc sac du phong', 'Cái / Chiếc', 'Shop Phụ Kiện Công Nghệ', 'Ốp lưng, dán cường lực, pin dự phòng & đồ chơi công nghệ', 'VD: Sạc dự phòng 10.000mAh Sạc nhanh 22.5W', 'VD: Màu Đen / Bảo hành 1 đổi 1'],
    ['cctv_smarthome', 'Lắp đặt Camera an ninh, Khóa thông minh & Smart Home', 'camera an ninh wifi khoa van tay smart home mang wifi', 'Bộ / Mắt', 'Giải Pháp Camera & Nhà Thông Minh', 'Khảo sát lắp đặt camera quan sát, khóa vân tay & đi dây', 'VD: Bộ 4 Camera IP 4MP + Đầu ghi 1TB', 'VD: Công trình nhà phố / BH tận nơi 24T'],
    ['ac_fridge_repair', 'Dịch vụ Sửa chữa, Vệ sinh Máy lạnh & Điện lạnh', 've sinh may lanh bom ga sua tu lanh may giat', 'Máy / Lần', 'Dịch Vụ Điện Lạnh Tại Nhà', 'Vệ sinh máy lạnh, bơm gas, sửa tủ lạnh, máy giặt tận nhà', 'VD: Vệ sinh + Kiểm tra gas Máy lạnh treo tường', 'VD: Combo 3 máy / Thợ Minh thực hiện'],
    ['audio_karaoke', 'Cửa hàng Dàn Âm thanh, Loa kéo & Micro Karaoke', 'loa keo dan karaoke vang so micro am thanh', 'Bộ / Chiếc', 'Showroom Âm Thanh & Loa Kéo', 'Loa kéo di động, dàn karaoke gia đình & phụ kiện âm thanh', 'VD: Loa kéo Bass 40 công suất lớn + 2 Micro', 'VD: Test trực tiếp / Bảo hành 12 tháng'],
  ],
  garage: [
    ['auto_garage', 'Gara Bảo dưỡng, Sửa chữa & Đồng sơn Ô tô', 'gara o to bao duong sua chua dong son thay nhot', 'Lượt / Xe', 'Gara Ô Tô Chuyên Nghiệp', 'Lập phiếu sửa chữa theo biển số, quản lý phụ tùng & công thợ', 'VD: Bảo dưỡng cấp 40.000km (Thay nhớt + Lọc)', 'VD: 51A-888.99 (Vios) / KTV Trưởng Hùng'],
    ['moto_repair_shop', 'Tiệm Sửa xe máy & Thay nhớt nhanh', 'sua xe may thay nhot va vo lam may tay ga', 'Lần / Chai', 'Tiệm Sửa Xe Máy Uy Tín', 'Thay nhớt, bố thắng, nhông sên dĩa & sửa chữa xe ga/số', 'VD: Thay nhớt tổng hợp + Vệ sinh nồi tay ga', 'VD: 59X2-123.45 (SH) / Nhớt Motul'],
    ['car_wash_detailing', 'Trung tâm Rửa xe, Detailing & Dán phim cách nhiệt', 'rua xe detailing phu ceramic dan phim cach nhiet ppf', 'Lần / Gói', 'Auto Spa & Detailing', 'Rửa xe bọt tuyết, phủ ceramic, dọn nội thất & dán phim 3M', 'VD: Gói Dọn nội thất + Vệ sinh khoang máy', 'VD: Xe 7 chỗ / Hẹn lấy xe 16h30'],
    ['auto_parts_tires', 'Cửa hàng Phụ tùng, Lốp xe & Ắc quy', 'lop xe o to ac quy phu tung dau nhot', 'Cái / Bình', 'Trung Tâm Lốp & Ắc Quy', 'Thay lốp Michelin/Bridgestone, ắc quy GS & cân chỉnh thước lái', 'VD: Lốp Michelin Primacy 4 (215/55R17)', 'VD: Miễn phí công thay & cân mâm'],
    ['ebike_ev_shop', 'Cửa hàng & Sửa chữa Xe đạp điện, Xe máy điện', 'xe dap dien xe may dien thay binh ac quy pin', 'Chiếc / Bộ', 'Cửa Hàng Xe Điện & Sửa Chữa', 'Bán xe đạp điện, thay bộ 4-5 bình ắc quy & sửa bộ điều tốc', 'VD: Thay bộ 4 bình Ắc quy 12V-20Ah', 'VD: Thu bình cũ đổi mới / BH 12 tháng'],
    ['car_accessories', 'Cửa hàng Đồ chơi Ô tô, Màn hình Android & Camera hành trình', 'do choi o to man hinh android camera hanh trinh boc ghe', 'Bộ / Chiếc', 'Nội Thất & Đồ Chơi Ô Tô', 'Lắp màn hình Android, camera 360, bọc ghế da & thảm lót sàn', 'VD: Camera hành trình trước sau 2K Wi-Fi', 'VD: Tặng thẻ nhớ 64GB + Công lắp'],
    ['moto_parts_store', 'Shop Phụ tùng độ kiểng & Đồ bảo hộ phượt', 'phu tung xe may mu bao hiem fullface do phuot', 'Cái / Bộ', 'Shop Đồ Chơi Xe & Bảo Hộ', 'Mũ bảo hiểm fullface, găng tay, phuộc độ & đồ bảo hộ moto', 'VD: Mũ bảo hiểm Fullface 2 kính chuẩn ECE', 'VD: Size L / Màu Đen nhám'],
    ['rescue_towing', 'Dịch vụ Cứu hộ giao thông & Vá vỏ lưu động', 'cuu ho giao thong keo xe va vo luu dong kich binh', 'Chuyến / Lần', 'Đội Cứu Hộ Giao Thông 24/7', 'Kích bình ắc quy, vá lốp tận nơi & xe cẩu kéo cứu hộ', 'VD: Cứu hộ Kích bình & Vá lốp nội thành', 'VD: Biển số 51G-... / Giao ca đêm'],
  ],
  transport: [
    ['freight_station', 'Chành xe Liên tỉnh & Ký gửi hàng hóa', 'chanh xe lien tinh ky gui hang hoa van don', 'Kiện / Chuyến', 'Chành Xe Vận Tải Liên Tỉnh', 'Ghi nhận vận đơn gửi/nhận hàng, thu cước đầu gửi hoặc đầu nhận', 'VD: Kiện hàng 25kg Tuyến TP.HCM – Cần Thơ', 'VD: Người nhận trả cước / Giao tại bến'],
    ['truck_moving', 'Dịch vụ Xe tải chở hàng & Chuyển nhà trọn gói', 'xe tai cho hang chuyen nha tron goi thue xe tai', 'Chuyến', 'Vận Tải & Chuyển Nhà Trọn Gói', 'Cho thuê xe tải theo chuyến/km & đội bốc xếp chuyển văn phòng', 'VD: Chuyển nhà trọn gói (Xe 2 tấn + 3 thợ)', 'VD: Quận 7 -> Thủ Đức / Sáng thứ 7'],
    ['local_delivery_hub', 'Đội Giao hàng nội thành & Bưu cục nhượng quyền', 'buu cuc giao hang noi thanh shipper thu ho cod', 'Đơn', 'Bưu Cục & Giao Hàng Nhanh', 'Quản lý đơn giao nội thành, phân công shipper & đối soát COD', 'VD: Giao hàng nội thành ứng COD dưới 2 triệu', 'VD: Shipper Minh / Đã thu COD'],
    ['passenger_shuttle', 'Nhà xe Tuyến cố định & Hợp đồng du lịch', 'nha xe khach limousine cho thue xe du lich hop dong', 'Vé / Chuyến', 'Nhà Xe Limousine & Du Lịch', 'Bán vé ghế/giường nằm & hợp đồng xe 16-45 chỗ theo đoàn', 'VD: Vé Limousine 9 chỗ Sài Gòn – Vũng Tàu', 'VD: Ghế 03 VIP / Chuyến 08h30'],
    ['cold_chain_logistics', 'Vận tải Hàng đông lạnh & Nông sản', 'van tai dong lanh xe lanh cho nong san hai san', 'Chuyến / Kg', 'Vận Tải Lạnh Chuyên Nghiệp', 'Vận chuyển hàng thủy hải sản, thực phẩm cần giữ nhiệt độ', 'VD: Ghép hàng lạnh -18°C TP.HCM – Hà Nội', 'VD: Kiện 100kg / Theo dõi nhiệt độ'],
    ['container_forwarding', 'Dịch vụ Giao nhận Container & Kho bãi', 'container xe dau keo hai quan cang cat lai', 'Cont / Chuyến', 'Logistics & Vận Tải Container', 'Vận chuyển container cảng-kho, lưu bãi & phụ phí nâng hạ', 'VD: Kéo Container 40ft Cảng Cát Lái – KCN VSIP', 'VD: Đã bao gồm phí nâng hạ & cầu đường'],
    ['motorbike_ship', 'Dịch vụ Giao hàng xe máy & Shipper tự do', 'shipper xe may giao hang hoa toc noi thanh', 'Đơn', 'Đội Shipper Hỏa Tốc', 'Chạy đơn hỏa tốc cho shop online, thu hộ COD trả ngay trong ngày', 'VD: Giao hỏa tốc nội thành dưới 5km', 'VD: Thu hộ 450.000đ / Giao trước 17h'],
    ['warehouse_fulfillment', 'Kho lưu trữ & Đóng gói Fulfillment TMĐT', 'kho luu tru fulfillment dong goi hang ban online', 'Pallet / Đơn', 'Kho Vận & Fulfillment TMĐT', 'Cho thuê diện tích lưu kho, đóng gói đơn sàn & bàn giao ĐVVC', 'VD: Phí lưu kho theo m³ + Đóng gói 100 đơn', 'VD: Khách hàng Shop ABC / Tháng 12'],
  ],
  construction: [
    ['building_materials', 'Cửa hàng Vật liệu xây dựng (Xi măng, Cát đá, Sắt thép)', 'vat lieu xay dung xi mang cat da sat thep gach ong', 'Bao / m³', 'Cửa Hàng VLXD Tổng Hợp', 'Xuất vật tư cho công trình, bán chịu chủ thầu & tính công nợ', 'VD: Xi măng Hà Tiên PCB40 (Bao 50kg)', 'VD: Giao công trình Q.7 - 50 bao'],
    ['plumbing_electrical', 'Cửa hàng Điện nước dân dụng & Đèn chiếu sáng', 'dien nuoc ong nhua binh minh day dien cadivi den led', 'Cây / Cuộn', 'Cửa Hàng Điện Nước Tổng Hợp', 'Bán ống nhựa PVC, dây điện, CB, bóng đèn & thiết bị vệ sinh', 'VD: Dây điện đôi Cadivi 2x2.5 (Cuộn 100m)', 'VD: Thợ điện anh Tùng lấy / Chiết khấu'],
    ['paint_waterproofing', 'Đại lý Sơn nước, Bột trét & Chống thấm', 'son nuoc dulux jotun kova bot tret chong tham', 'Thùng / Lon', 'Đại Lý Sơn Pha Màu Tự Động', 'Pha màu sơn vi tính theo mã, bán sỉ thợ sơn & quản lý công nợ', 'VD: Sơn nội thất Dulux Lau Chùi Hiệu Quả 15L', 'VD: Pha mã màu 90YY 83/036'],
    ['ceramic_sanitary', 'Showroom Gạch ốp lát & Thiết bị vệ sinh', 'gach op lat bon cau lavabo voi sen da hoa cuong', 'm² / Bộ', 'Showroom Gạch & Thiết Bị Vệ Sinh', 'Tính bán gạch theo m²/thùng, bồn cầu, chậu rửa cho nhà mới', 'VD: Gạch lát nền Granite 80x80 vân đá (Thùng 3 viên)', 'VD: 1.92 m²/thùng • Giao công trình'],
    ['hardware_tools', 'Cửa hàng Kim khí, Bu lông & Máy cầm tay', 'kim khi bu long oc vit may khoan may cat makita bosch', 'Cái / Kg', 'Cửa Hàng Kim Khí & Máy Cầm Tay', 'Bán bu lông, ốc vít, mũi khoan, máy mài & dụng cụ thợ', 'VD: Máy khoan pin không chổi than 20V', 'VD: Kèm 2 pin + Sạc / BH 6 tháng'],
    ['roofing_steel', 'Xưởng Tôn lợp, Xà gồ & Sắt hộp', 'ton lop hoa sen dong a sat hop xa go c', 'Mét / Cây', 'Nhà Máy Cán Tôn & Thép Hộp', 'Cắt tôn lạnh theo kích thước yêu cầu, bán thép hộp mạ kẽm', 'VD: Tôn lạnh màu 4.5 dem cắt theo mét', 'VD: 12 tấm x 6.5m / Giao xe cẩu'],
    ['aluminum_glass', 'Xưởng Nhôm kính, Cửa cuốn & Kính cường lực', 'nhom kinh xingfa cua cuon kinh cuong luc vach kinh', 'm² / Bộ', 'Xưởng Nhôm Kính & Cửa Cuốn', 'Gia công cửa nhôm Xingfa, kính cường lực theo m² & phụ kiện', 'VD: Cửa đi nhôm Xingfa hệ 55 + Kính 8mm', 'VD: Đo thực tế 4.8m² / Cọc 50%'],
    ['construction_contractor', 'Đội Thầu xây dựng & Sửa chữa nhà dân dụng', 'thau xay dung sua nha chong tham op lat', 'Hạng mục / Gói', 'Đội Thầu Xây Dựng & Sửa Nhà', 'Theo dõi tạm ứng chủ nhà, chi nhân công thợ & vật tư công trình', 'VD: Hạng mục Cải tạo chống thấm sân thượng', 'VD: Nhà anh Hải / Nghiệm thu đợt 2'],
  ],
  interior: [
    ['interior_workshop', 'Xưởng Nội thất Gỗ công nghiệp & Thi công trọn gói', 'xuong noi that go mdf an cuong tu ao tu bep thi cong', 'md / Bộ', 'Xưởng Nội Thất & Thi Công', 'Báo giá hạng mục nội thất, trừ ván MDF & phụ kiện theo BOM', 'VD: Tủ áo MDF chống ẩm cánh mở (m²)', 'VD: Mã ván 388 EV / Cọc 40%'],
    ['furniture_showroom', 'Showroom Bàn ghế, Sofa, Giường tủ thành phẩm', 'showroom sofa ban an giuong ngu ke tivi', 'Bộ / Cái', 'Showroom Nội Thất Gia Đình', 'Bán đồ nội thất trưng bày có sẵn & đặt màu da/vải theo mẫu', 'VD: Bộ Sofa băng da Microfiber 2m4 + Bàn trà', 'VD: Màu Nâu Bò / Giao lắp miễn phí'],
    ['curtain_blinds', 'Cửa hàng Rèm cửa, Giàn phơi & Giấy dán tường', 'rem cua man cua gian phoi thong minh giay dan tuong', 'm² / Bộ', 'Showroom Rèm Cửa & Giàn Phơi', 'Đo may rèm vải 2 lớp, rèm cầu vồng & lắp đặt giàn phơi', 'VD: Rèm vải 2 lớp chống nắng (Tính theo m ngang)', 'VD: Căn hộ 8.5m / Hẹn lắp thứ 6'],
    ['mattress_bedding', 'Cửa hàng Chăn ga gối nệm chính hãng', 'chan ga goi nem cao su lo xo lien a van thanh', 'Tấm / Bộ', 'Showroom Nệm & Chăn Ga', 'Bán nệm cao su, nệm lò xo theo kích thước & bộ ga Tencel', 'VD: Nệm Cao su thiên nhiên 1m6 x 2m x 10cm', 'VD: Tặng bộ ga gối + Bảo hành 10 năm'],
    ['kitchen_cabinet', 'Xưởng Tủ bếp, Đá bếp & Phụ kiện thông minh', 'tu bep inox canh kinh da vicostone phu kien bep', 'md / Bộ', 'Xưởng Tủ Bếp Chuyên Nghiệp', 'Thiết kế thi công tủ bếp trên/dưới, mặt đá & giá bát nâng hạ', 'VD: Tủ bếp dưới Khung Inox 304 cánh kính', 'VD: Dài 4.2m / Kèm mặt đá trắng vân mây'],
    ['wood_carving_craft', 'Xưởng Đồ gỗ mỹ nghệ & Gỗ tự nhiên', 'do go my nghe go go do huong da ban tho tuong go', 'Bộ / Tác phẩm', 'Xưởng Đồ Gỗ Tự Nhiên', 'Chế tác bàn ghế gỗ tự nhiên, bàn thờ gia tiên & tượng gỗ', 'VD: Bộ Bàn ghế Minh Quốc Đào Gỗ Gõ Đỏ 6 món', 'VD: Giao nguyên bộ / Bảo hành mối mọt'],
    ['office_furniture', 'Cửa hàng Bàn ghế Văn phòng & Setup không gian làm việc', 'ban ghe van phong ghe cong thai hoc tu ho so', 'Cái / Bộ', 'Nội Thất Văn Phòng Hiện Đại', 'Bàn làm việc chân sắt, ghế công thái học & tủ hồ sơ công ty', 'VD: Ghế Công thái học Lưng lưới tựa đầu', 'VD: Giao 15 chiếc cho Công ty XYZ'],
    ['decor_lighting', 'Shop Đèn trang trí & Đồ Decor nhà cửa', 'den trang tri den chum tranh treo tuong do decor', 'Chiếc / Bộ', 'Shop Đèn Trang Trí & Decor', 'Đèn chùm phòng khách, đèn thả bàn ăn, tranh canvas & gương LED', 'VD: Đèn thả bàn ăn Pha lê 3 vòng LED', 'VD: 3 chế độ ánh sáng / Kèm lắp đặt'],
  ],
  rental: [
    ['boarding_house', 'Nhà trọ, Phòng trọ & Căn hộ dịch vụ (Chốt điện nước)', 'nha tro phong tro can ho dich vu chot dien nuoc tien coc', 'Phòng / Tháng', 'Nhà Trọ & Căn Hộ Dịch Vụ', 'Thu tiền phòng định kỳ, chốt số điện nước hàng tháng & giữ tiền cọc', 'VD: Phòng 201 + 120 số điện + 4 khối nước', 'VD: Thu tháng 12 / Cọc 1 tháng'],
    ['homestay_villa', 'Homestay, Villa nghỉ dưỡng & Farmstay', 'homestay villa nghi duong farmstay da lat vung tau', 'Đêm / Căn', 'Homestay & Villa Nghỉ Dưỡng', 'Đặt lịch check-in/out theo ngày, thu tiền cọc & dịch vụ BBQ thêm', 'VD: Thuê nguyên căn Villa 4 phòng ngủ (Cuối tuần)', 'VD: Check-in 14h 24/12 / Cọc 50%'],
    ['mini_hotel', 'Khách sạn mini, Nhà nghỉ & Motel', 'khach san mini nha nghi motel thue phong theo gio ngay', 'Giờ / Đêm', 'Khách Sạn Mini & Lưu Trú', 'Tính tiền phòng theo giờ/qua đêm, bán thêm nước suối trong phòng', 'VD: Phòng Đôi Deluxe (Qua đêm)', 'VD: Phòng 305 + 2 nước suối'],
    ['kiosk_stall_rental', 'Cho thuê Ki-ốt, Mặt bằng & Gian hàng chợ', 'cho thue ki ot mat bang gian hang cho hop cho dem', 'Ki-ốt / Tháng', 'Quản Lý Cho Thuê Ki-ốt', 'Thu tiền thuê mặt bằng theo tháng/quý, phí vệ sinh & an ninh', 'VD: Ki-ốt số A12 khu ẩm thực (Tháng 12)', 'VD: Thanh toán đầu tháng / Kèm phí điện'],
    ['coworking_office', 'Cho thuê Văn phòng chia sẻ & Phòng họp theo giờ', 'van phong chia se coworking phong hop cho thue cho ngoi', 'Giờ / Tháng', 'Coworking Space & Văn Phòng Ảo', 'Thuê chỗ ngồi cố định, phòng họp máy chiếu theo giờ & in ấn', 'VD: Thuê Phòng họp 12 người (2 giờ)', 'VD: Kèm máy chiếu + Trà nước'],
    ['sleepbox_dorm', 'Mô hình Sleepbox & Ký túc xá tư nhân', 'sleepbox ky tuc xa tu nhan giuong tang sinh vien', 'Giường / Tháng', 'Hệ Thống Ký Túc Xá & Sleepbox', 'Quản lý từng giường/box cho sinh viên, người đi làm thuê tháng', 'VD: Box Tầng 2 - Giường B08 (Trọn gói)', 'VD: Đã bao gồm điện nước + Wifi'],
    ['parking_yard_rental', 'Bãi giữ xe tháng & Cho thuê kho tự quản', 'bai giu xe thang gui o to xe may kho tu quan', 'Xe / Tháng', 'Bãi Giữ Xe & Kho Tự Quản', 'Thu phí giữ xe ô tô/xe máy theo tháng, giữ xe vãng lai', 'VD: Gửi xe Ô tô 4-7 chỗ có mái che (Tháng 12)', 'VD: Biển số 51H-456.78'],
    ['event_hall_rental', 'Cho thuê Mặt bằng tổ chức Workshop & Hội thảo', 'cho thue phong workshop hoi thao studio quay chup', 'Buổi / Giờ', 'Không Gian Workshop & Studio', 'Cho thuê sảnh tổ chức lớp học, chụp lookbook & quay TVC theo giờ', 'VD: Thuê Studio phông vô cực (Buổi sáng 4h)', 'VD: Kèm 2 đèn Godox / Cọc 500k'],
  ],
  equipment_rental: [
    ['camera_lens_rental', 'Cho thuê Máy ảnh, Ống kính & Gimbal', 'cho thue may anh ong kinh lens gimbal den quay phim', 'Ngày / Bộ', 'Tiệm Cho Thuê Máy Ảnh & Lens', 'Quản lý lịch thuê theo ngày, tiền cọc thiết bị & kiểm tra khi trả', 'VD: Body Sony A7 IV + Lens 24-70 GM II', 'VD: Thuê 2 ngày (24-26/12) / Cọc CCCD + 5tr'],
    ['costume_cosplay_rent', 'Cho thuê Trang phục biểu diễn, Cosplay & Dạ hội', 'cho thue trang phuc bieu dien cosplay dam da hoi co phuc', 'Bộ / Ngày', 'Tiệm Cho Thuê Trang Phục', 'Cho thuê cổ phục, đồ cosplay, trang phục văn nghệ & giữ tiền thế chân', 'VD: Bộ Cổ phục Nhật Bình + Phụ kiện trâm cài', 'VD: Thuê 3 ngày / Thế chân 500k'],
    ['motorbike_car_rental', 'Cho thuê Xe máy, Xe tự lái & Xe du lịch', 'cho thue xe may xe tu lai o to 4 cho 7 cho', 'Ngày / Xe', 'Dịch Vụ Cho Thuê Xe Tự Lái', 'Ghi nhận số km, ngày nhận/trả xe, tiền cọc & phụ phí quá giờ', 'VD: Thuê xe Honda Vision (2 ngày)', 'VD: Biển số 59P1-998.11 / Cọc 2 triệu'],
    ['camping_gear_rental', 'Cho thuê Lều trại, Bàn ghế dã ngoại & Bếp nướng', 'cho thue leu cam trai ban ghe camping bep nuong', 'Combo / Ngày', 'Tiệm Cho Thuê Đồ Cắm Trại', 'Thuê lều 4 người, đèn bão, bàn xếp & bán kèm than nướng, gas mini', 'VD: Combo Lều Glamping 4 người + 4 ghế + Bàn', 'VD: Thuê cuối tuần T7-CN / Kèm 2 bình gas'],
    ['construction_machinery_rent', 'Cho thuê Giàn giáo, Máy đục, Máy phát điện', 'cho thue gian giao may duc be tong may phat dien', 'Ngày / Tháng', 'Kho Cho Thuê Thiết Bị Xây Dựng', 'Cho nhà thầu thuê giàn giáo, máy cắt sắt theo ngày & chốt cuối tháng', 'VD: Thuê 20 bộ Giàn giáo chữ H + Mâm đứng', 'VD: Công trình Bình Chánh / Tính theo tháng'],
    ['office_printer_rental', 'Cho thuê Máy photocopy, Máy chiếu & Laptop sự kiện', 'cho thue may photocopy may chieu laptop hoi nghi', 'Tháng / Ngày', 'Dịch Vụ Cho Thuê Thiết Bị Văn Phòng', 'Cho thuê máy photocopy theo tháng/số bản in & máy chiếu hội thảo', 'VD: Thuê Máy Photocopy Ricoh (Định mức 5.000 bản/tháng)', 'VD: Công ty Tân Phát / Đã bao gồm mực'],
    ['baby_gear_rental', 'Cho thuê Đồ chơi trẻ em, Xe đẩy & Nôi du lịch', 'cho thue do choi tre em xe day du lich noi cui', 'Tuần / Tháng', 'Tiệm Cho Thuê Đồ Chơi & Xe Đẩy', 'Cho thuê cầu trượt, xe đẩy du lịch gấp gọn & vệ sinh khử khuẩn', 'VD: Thuê Xe đẩy du lịch gấp gọn (Chuyến đi 5 ngày)', 'VD: Giao trước 1 ngày / Cọc 1 triệu'],
    ['party_tableware_rent', 'Cho thuê Bàn ghế đám tiệc, Chén dĩa & Phông bạt', 'cho thue ban ghe dam tiec chen dia bat dua rap bat', 'Bộ / Cái', 'Dịch Vụ Cho Thuê Bàn Ghế Đám Tiệc', 'Thuê bộ bàn tròn 10 ghế, chén dĩa tiệc tại nhà & đếm lại khi thu hồi', 'VD: Thuê 10 Bộ Bàn tròn Inox + 100 Ghế + Khăn phủ', 'VD: Đám giỗ Nhà Chị Tư / Giao sáng T6'],
  ],
  sports_fitness: [
    ['gym_fitness_club', 'Phòng Gym, Fitness & Huấn luyện viên (PT)', 'phong gym fitness tap ta pt the hinh hoi vien', 'Tháng / Buổi', 'Phòng Tập Gym & Fitness', 'Bán thẻ hội viên tháng/năm, gói PT 1-1 & bán nước whey tại quầy', 'VD: Thẻ Hội viên Gym 6 Tháng + Tặng 2 buổi PT', 'VD: Kích hoạt từ ngày 01/01'],
    ['yoga_pilates_studio', 'Studio Yoga, Pilates & Dance', 'studio yoga pilates nhay zumba aerobic', 'Gói / Thẻ', 'Studio Yoga & Pilates', 'Quản lý thẻ 10-30 buổi, đặt lịch lớp theo khung giờ & bán thảm tập', 'VD: Thẻ 20 buổi Pilates Máy Reformer', 'VD: HSD 4 tháng / Đã đi 3 buổi'],
    ['badminton_pickleball', 'Sân Cầu lông, Pickleball & Bóng đá mini', 'san cau long pickleball san bong da mini tennis', 'Giờ / Sân', 'Cụm Sân Pickleball & Cầu Lông', 'Đặt lịch sân cố định/vãng lai theo giờ, bán cầu/bóng & nước giải khát', 'VD: Thuê Sân Pickleball số 03 (18:00–20:00)', 'VD: Nhóm Anh Duy + 2 chai nước điện giải'],
    ['sportswear_shoes_shop', 'Shop Quần áo thể thao, Giày đá bóng & Vợt cầu lông', 'quan ao the thao giay da bong vot cau long cang cuoc', 'Cái / Đôi', 'Shop Thể Thao & Đan Vợt', 'Bán giày, quần áo, nhận đan cước vợt cầu lông & in số áo đấu', 'VD: Vợt Cầu lông Yonex + Đan cước BG65', 'VD: Mức căng 10.5kg / Hẹn lấy 17h'],
    ['whey_nutrition_shop', 'Shop Whey Protein, Thực phẩm bổ sung Gym', 'whey protein creatin pre workout vitamin gym', 'Hũ / Lần', 'Shop Dinh Dưỡng Thể Hình', 'Bán hũ whey, creatine theo trọng lượng/mùi vị & chia liều dùng thử', 'VD: Whey Protein Isolate 5Lbs (Vị Socola)', 'VD: Tặng bình lắc + 1 gói Pre-workout'],
    ['bicycle_shop', 'Cửa hàng Xe đạp thể thao & Phụ kiện đạp xe', 'xe dap the thao xe dap dua sua xe dap phu kien', 'Chiếc / Lần', 'Showroom Xe Đạp Thể Thao', 'Bán xe đạp road/MTB, mũ nón, bình nước & bảo dưỡng canh chỉnh đề', 'VD: Xe đạp Touring Khung Nhôm Shimano', 'VD: Size M / Miễn phí bảo dưỡng 1 năm'],
    ['camping_outdoor_gear', 'Shop Đồ Phượt, Cắm trại & Leo núi', 'do phuot cam trai leu bep da ngoai ghe xep trekking', 'Cái / Bộ', 'Cửa Hàng Đồ Dã Ngoại & Trekking', 'Bán lều, ghế xếp, gậy trekking, bình giữ nhiệt & bếp ga dã ngoại', 'VD: Ghế xếp dã ngoại Khung Hợp kim Nhôm', 'VD: Màu Xanh Rêu / Tặng túi đựng'],
    ['martial_arts_swim', 'Câu lạc bộ Võ thuật, Bơi lội & Billiards', 'clb vo thuat boxing muay thai ho boi billiards bi a', 'Giờ / Tháng', 'CLB Thể Thao & Giải Trí', 'Thu phí giờ bàn Bida, vé bơi lượt/tháng & học phí lớp võ thuật', 'VD: Bàn Bida Lỗ số 04 (2 giờ 15 phút)', 'VD: Kèm 2 nước ngọt + Khăn lạnh'],
  ],
  books_stationery: [
    ['stationery_bookstore', 'Nhà sách & Cửa hàng Văn phòng phẩm', 'nha sach van phong pham giay in but viet tap vo', 'Cuốn / Ram', 'Nhà Sách & Văn Phòng Phẩm', 'Bán sách giáo khoa, văn phòng phẩm lẻ & cung cấp sỉ cho công ty', 'VD: Giấy in Double A A4 80gsm (Thùng 5 ram)', 'VD: Giao Công ty Kế toán Sao Việt'],
    ['photocopy_print_shop', 'Tiệm Photocopy, In màu & Đóng sách', 'photocopy in an in mau dong sach luan van scan', 'Trang / Cuốn', 'Tiệm Photocopy & In Nhanh', 'Tính tiền theo số trang A4/A3 trắng đen/màu, ép plastic & đóng gáy', 'VD: In màu 100 trang + Đóng bìa kiếng gáy xoắn', 'VD: Giấy C150 / Khách đợi lấy'],
    ['advertising_signage', 'Xưởng In bạt Hiflex, Decal & Bảng hiệu quảng cáo', 'in bat hiflex decal pp standee bang hieu alu hop den', 'm² / Cái', 'Xưởng In Ấn & Quảng Cáo', 'Tính giá theo m² bạt/decal, làm standee, bảng hiệu hộp đèn LED', 'VD: In bạt Hiflex căng khung sắt (3m x 1.2m)', 'VD: File đã duyệt / Giao lắp sáng mai'],
    ['stamp_engraving', 'Dịch vụ Khắc dấu, Thiệp cưới & In danh thiếp', 'khac dau ten dau tron thiep cuoi in name card danh thiep', 'Con / Hộp', 'Tiệm Khắc Dấu & In Thiệp', 'Khắc dấu tên, dấu công ty, in thiệp cưới & namecard theo hộp', 'VD: In 5 hộp Namecard C300 cán mờ 2 mặt', 'VD: Thiết kế mẫu / Hẹn lấy sau 2 ngày'],
    ['art_craft_supply', 'Shop Họa cụ, Màu vẽ & Đồ thủ công (Handmade)', 'hoa cu mau ve acrylic giay ve but long dat set', 'Hộp / Bộ', 'Shop Họa Cụ & Thủ Công', 'Bán màu nước, màu acrylic, toan vẽ, cọ & đất sét tự khô', 'VD: Bộ Màu Acrylic 24 màu + 6 Cọ vẽ', 'VD: Tặng khay pha màu'],
    ['school_supply_shop', 'Cửa hàng Đồ dùng học sinh & Cặp sách', 'do dung hoc sinh tap vo cap sach hop but thuoc ke', 'Quyển / Bộ', 'Cửa Hàng Dụng Cụ Học Tập', 'Bán tập vở 96/200 trang, cặp học sinh, bao tập & dụng cụ mỹ thuật', 'VD: Lốc 10 Quyển Vở 200 trang 4 ô ly', 'VD: Giấy dày 100gsm chống lem'],
    ['packaging_label_print', 'Xưởng In tem nhãn, Hộp giấy & Túi giấy', 'in tem nhan sticker decal hop giay tui giay bao bi', 'Tem / Cái', 'Xưởng In Tem Nhãn & Bao Bì', 'In decal dán ly, tem bảo hành, hộp giấy mỹ phẩm & túi giấy kraft', 'VD: In 2.000 Tem Decal tròn đường kính 4cm', 'VD: Cắt bế demi / Giao cuộn'],
    ['music_instrument_shop', 'Cửa hàng Nhạc cụ & Lớp dạy đàn, Thanh nhạc', 'nhac cu dan guitar piano organ ukelele day nhac', 'Cây / Khóa', 'Cửa Hàng Nhạc Cụ & Lớp Nhạc', 'Bán đàn guitar, piano điện, phụ kiện dây đàn & thu học phí khóa học', 'VD: Đàn Guitar Acoustic Gỗ Điệp Nguyên Tấm', 'VD: Tặng bao da 3 lớp + Capo + Phím gảy'],
  ],
  jewelry_watch: [
    ['gold_silver_jewelry', 'Tiệm Vàng bạc, Đá quý & Trang sức cưới', 'tiem vang bac da quy nhan cuoi day chuyen vang 9999', 'Chỉ / Chiếc', 'Tiệm Vàng Bạc & Đá Quý', 'Bán trang sức vàng 18K/24K, nhẫn cưới, tính tiền công & thu đổi', 'VD: Cặp Nhẫn Cưới Vàng Tây 18K Đính Kim Cương', 'VD: Size Nam 16 - Nữ 11 / Khắc tên'],
    ['silver_fashion_jewelry', 'Shop Trang sức Bạc 925 & Phụ kiện cao cấp', 'trang suc bac 925 nhan lac tay bong tai phu kien', 'Chiếc / Đôi', 'Shop Trang Sức Bạc 925', 'Bán dây chuyền, lắc tay bạc 925, nhận xi mạ làm sáng & gói quà', 'VD: Lắc tay Bạc 925 Cỏ 4 lá may mắn', 'VD: Kèm hộp quà + Khăn lau bạc'],
    ['watch_boutique', 'Cửa hàng Đồng hồ đeo tay & Sửa thay pin đồng hồ', 'dong ho deo tay casio seiko thay pin thay day da', 'Chiếc / Lần', 'Cửa Hàng Đồng Hồ Chính Hãng', 'Bán đồng hồ cơ/pin theo mã SKU, thay pin Nhật & lau dầu đồng hồ', 'VD: Đồng hồ Casio Edifice Dây Thép Nam', 'VD: Bảo hành máy 2 năm / Thay pin miễn phí'],
    ['eyewear_optical', 'Cửa hàng Mắt kính thời trang & Cắt kính cận', 'mat kinh kinh can kinh ram do mat cat trong chong anh sang xanh', 'Chiếc / Cặp', 'Cửa Hàng Mắt Kính Thuốc', 'Lưu độ cận/loạn khách hàng, lắp gọng + tròng chống ánh sáng xanh', 'VD: Gọng Kính Titan + Tròng Chống Ánh Sáng Xanh 1.61', 'VD: Mắt Trái -2.5 / Phải -2.75'],
    ['fengshui_gemstone', 'Shop Vòng tay phong thủy, Trầm hương & Đá tự nhiên', 'vong tay phong thuy tram huong da thach anh ty huu', 'Vòng / Hộp', 'Tiệm Đá Phong Thủy & Trầm Hương', 'Vòng đá thạch anh, trầm hương tự nhiên mix charm bạc theo mệnh', 'VD: Vòng Trầm Hương Tốc Kiến 108 hạt mix Tỳ Hưu', 'VD: Mệnh Kim / Tặng nụ trầm dùng thử'],
    ['custom_engraving_gift', 'Tiệm Chế tác & Khắc tên trang sức theo yêu cầu', 'che tac khac ten khac laser trang suc theo yeu cau', 'Chiếc', 'Xưởng Chế Tác Trang Sức Riêng', 'Nhận đặt mẫu nhẫn/mặt dây chuyền khắc chữ riêng & theo dõi tiến độ', 'VD: Mặt dây chuyền Bạc khắc ảnh theo yêu cầu', 'VD: Đã duyệt bản vẽ / Trả hàng sau 3 ngày'],
    ['luxury_consignment', 'Shop Ký gửi Đồng hồ & Phụ kiện hàng hiệu', 'ky gui hang hieu dong ho tui xach kinh mat cao cap', 'Chiếc', 'Boutique Ký Gửi Luxury', 'Nhận ký gửi hàng hiệu, theo dõi hoa hồng người gửi & khách mua', 'VD: Kính mát Ray-Ban Aviator Classic (Like New)', 'VD: Ký gửi Chị Thảo - Chiết khấu 15%'],
    ['watch_strap_accessory', 'Shop Dây da đồng hồ, Hộp xoay & Kính râm', 'day da dong ho hop xoay dong ho co kinh ram', 'Bộ / Chiếc', 'Phụ Kiện Đồng Hồ & Kính Mát', 'Bán dây da cá sấu, dây cao su, hộp đựng đồng hồ & vệ sinh dây', 'VD: Dây da Bò Epsom Thủ công Size 20mm', 'VD: Màu Nâu Tan / Tặng tool thay dây'],
  ],
  pet_agri: [
    ['pet_shop_grooming', 'Pet Shop, Thức ăn & Spa Tắm tỉa Chó Mèo', 'pet shop thu cung hat cho meo cat tia long tam spa', 'Túi / Lần', 'Pet Shop & Grooming Spa', 'Bán thức ăn hạt, pate, phụ kiện & đặt lịch tắm cắt tỉa cho thú cưng', 'VD: Combo Tắm + Cắt tỉa lông tạo kiểu (< 5kg)', 'VD: Bé Poodle Bông / KTV An'],
    ['pet_hotel_boarding', 'Khách sạn Thú cưng & Trông giữ ngày lễ', 'khach san thu cung trong giu cho meo pet hotel', 'Ngày / Chuồng', 'Khách Sạn Thú Cưng Pet Home', 'Tính tiền lưu trú theo ngày/size bé, cập nhật ăn uống & tắm trước khi đón', 'VD: Phòng VIP Kính cho Mèo (3 ngày 2 đêm)', 'VD: Đã bao gồm 2 bữa hạt + pate/ngày'],
    ['aquarium_ornamental_fish', 'Cửa hàng Cá cảnh, Thủy sinh & Hồ kính', 'ca canh ca koi thuy sinh ho kinh may loc oxy', 'Con / Bộ', 'Cửa Hàng Cá Cảnh & Thủy Sinh', 'Bán cá cảnh, cây thủy sinh, phân nền, máy lọc & setup hồ cá tận nhà', 'VD: Setup Hồ Thủy sinh 60x40x40cm trọn bộ', 'VD: Đã bao gồm đèn WRGB + Lọc thác'],
    ['bird_reptile_shop', 'Cửa hàng Chim cảnh, Hamster & Phụ kiện', 'chim canh chao mao hamster soc bay bo sat long chim', 'Con / Lồng', 'Tiệm Chim Cảnh & Thú Nhỏ', 'Bán chim cảnh, hamster, lồng nuôi, mùn cưa & thức ăn cám chuyên dụng', 'VD: Lồng Nuôi Hamster 2 tầng Full phụ kiện', 'VD: Kèm bình nước + Bát ăn + Bánh xe'],
    ['agri_fertilizer_seed', 'Đại lý Phân bón, Thuốc BVTV & Hạt giống', 'phan bon npk thuoc bao ve thuc vat hat giong nong nghiep', 'Bao / Chai', 'Đại Lý Vật Tư Nông Nghiệp', 'Bán phân bón NPK, thuốc trừ sâu sinh học, hạt giống & công nợ nhà vườn', 'VD: Phân bón NPK 20-20-15+TE (Bao 50kg)', 'VD: Chú Năm trồng sầu riêng / Ghi sổ vụ mùa'],
    ['animal_feed_depot', 'Đại lý Thức ăn gia súc, Gia cầm & Thủy sản', 'thuc an chan nuoi cam heo cam ga cam ca dai ly', 'Bao / Tấn', 'Đại Lý Thức Ăn Chăn Nuôi', 'Phân phối cám bao 25kg/40kg theo trại, chiết khấu sản lượng & công nợ', 'VD: Cám Hỗn hợp cho Heo thịt (Bao 25kg)', 'VD: Xuất 30 bao cho Trại Anh Bảy'],
    ['drip_irrigation_supply', 'Cửa hàng Béc tưới tiêu, Màng phủ & Dụng cụ nông nghiệp', 'bec tuoi nho giot ong ldpe mang phu nong nghiep', 'Cuộn / Cái', 'Vật Tư Tưới Tiêu Tự Động', 'Bán ống LDPE, béc bù áp, bộ hẹn giờ tưới & màng phủ nông nghiệp', 'VD: Cuộn Ống nhỏ giọt 16mm (Dài 1.000m)', 'VD: Kèm 50 khởi thủy + Ron cao su'],
    ['hydroponic_urban_farm', 'Cửa hàng Vật tư Trồng rau thủy canh tại nhà', 'thuy canh trong rau ban cong dung dich thuy canh', 'Giàn / Chai', 'Nông Nghiệp Đô Thị & Thủy Canh', 'Bán giàn trồng rau sân thượng, dung dịch dinh dưỡng AB & viên nén xơ dừa', 'VD: Bộ Giàn Thủy canh chữ A 64 rọ lắp sẵn', 'VD: Kèm máy bơm + Dinh dưỡng + Hạt giống'],
  ],
  textile_garment: [
    ['fabric_wholesale', 'Cửa hàng & Kho Sỉ Vải cây, Vải khúc', 'vai cay vai khuc cotton kaki linen lua ban si vai', 'Kg / Mét', 'Kho Vải Cây & Vải Thời Trang', 'Bán vải theo cây (kg) hoặc cắt lẻ theo mét cho xưởng may & thợ thiết kế', 'VD: Vải Cotton 100% 4 chiều (Cây 20kg)', 'VD: Màu Trắng Kem / Định lượng 230gsm'],
    ['garment_oem_factory', 'Xưởng May gia công theo đơn (CMT / FOB)', 'xuong may gia cong cmt fob thoi trang local brand', 'Cái / Đơn', 'Xưởng May Gia Công Thời Trang', 'Nhận đơn may theo rập/mẫu, theo dõi định mức vải phụ liệu & tiến độ giao', 'VD: Gia công 500 Áo Thun Cổ Tròn (FOB)', 'VD: Size S-XL / Giao lô 1 vào 20/01'],
    ['uniform_embroidery', 'Xưởng May Đồng phục, Áo lớp & Thêu logo', 'may dong phuc ao lop ao cong ty theu vi tinh tap de', 'Cái / Bộ', 'Xưởng May & Thêu Đồng Phục', 'May áo thun đồng phục, tạp dề, bảo hộ lao động & thêu/in logo công ty', 'VD: May + Thêu 100 Áo Polo Đồng phục Cá sấu Poly', 'VD: Phối cổ + Thêu logo ngực trái'],
    ['garment_accessories', 'Kho Phụ liệu may mặc (Chỉ, Khuy, Dây kéo, Ren)', 'phu lieu may mac chi may day keo khuy nut bo co ren', 'Cuộn / Gói', 'Tổng Kho Phụ Liệu May Mặc', 'Bán chỉ may công nghiệp, dây kéo YKK, nút áo, thun luồn & mác dệt', 'VD: Cuộn Chỉ may Polyester 40/2 (5.000m)', 'VD: Thùng 100 cuộn / Bảng màu 240 mã'],
    ['tshirt_dtf_print', 'Xưởng In chuyển nhiệt, In DTF & Áo thun sự kiện', 'in chuyen nhiet in dtf ao su kien in ao theo yeu cau', 'Cái / Mét', 'Xưởng In Áo & Chuyển Nhiệt DTF', 'In pet chuyển nhiệt DTF theo mét, ép áo sự kiện & bán phôi áo thun trơn', 'VD: Áo thun trơn Cotton + In DTF khổ A3 mặt lưng', 'VD: Đơn 50 áo team building / Lấy gấp'],
    ['curtain_linen_sewing', 'Xưởng May Chăn ga, Rèm cửa & Khăn khách sạn', 'xuong may chan ga goi khach san khan tam rem vai', 'Bộ / Chiếc', 'Xưởng May Đồ Vải Khách Sạn', 'Sản xuất ga giường T300 trắng sọc, vỏ gối, khăn bông & rèm cho khách sạn', 'VD: Bộ Ga + 2 Vỏ gối Cotton Satin T300 (1m8x2m)', 'VD: Giao 40 bộ cho Resort Phú Quốc'],
    ['knitting_yarn_shop', 'Shop Len sợi, Vải canvas & Phụ kiện đan móc', 'len soi milk cotton dan moc thu bong vai canvas', 'Cuộn / Mét', 'Tiệm Len Sợi & Handmade Vải', 'Bán len sợi milk cotton, kim móc, mắt thú & phụ liệu túi vải', 'VD: Len Milk Cotton 125g (Bảng 60 màu)', 'VD: Combo 10 cuộn + Tặng kim móc'],
    ['leather_bag_workshop', 'Xưởng May Balo, Túi vải bố & Ví da quà tặng', 'xuong may balo tui tote vai bo canvas vi da qua tang', 'Chiếc / Đơn', 'Xưởng Sản Xuất Balo & Túi Vải', 'Gia công túi tote canvas in logo doanh nghiệp, balo laptop & đồ da nhỏ', 'VD: Gia công 300 Túi Tote Vải Canvas 12oz in 1 màu', 'VD: Kích thước 35x40cm / Đáy 8cm'],
  ],
  manufacturing_craft: [
    ['mechanical_cnc', 'Xưởng Cơ khí chính xác, Tiện CNC & Hàn cắt sắt', 'co khi chinh xac tien cnc han sat cua cong mai che', 'Chiếc / Hạng mục', 'Xưởng Cơ Khí & Gia Công CNC', 'Gia công chi tiết máy, làm cổng sắt, khung kệ sắt theo bản vẽ & định mức', 'VD: Gia công Khung Kệ Sắt V lỗ 5 tầng sơn tĩnh điện', 'VD: Lô 20 bộ / Giao Kho Bình Tân'],
    ['stainless_steel_inox', 'Xưởng Gia công Inox, Bàn bếp công nghiệp & Lan can', 'gia cong inox 304 ban bep cong nghiep chup hut mui', 'Cái / Mét', 'Xưởng Gia Công Inox 304', 'Sản xuất bàn sơ chế, chậu rửa inox công nghiệp, xe đẩy cho nhà hàng', 'VD: Bàn Sơ chế Inox 304 có kệ dưới (1m5 x 0.7m)', 'VD: Độ dày 1.0mm / Hàn Argon đánh bóng'],
    ['plastic_packaging_mfg', 'Xưởng Sản xuất Bao bì, Chai lọ & Túi zipper', 'san xuat bao bi tui zipper chai nhua pet thoi tui', 'Kg / Cái', 'Xưởng Sản Xuất Bao Bì Nhựa', 'Sản xuất & in ấn túi zipper đáy đứng, màng ép ly & chai nhựa PET', 'VD: Túi Zipper Bạc 1 mặt trong 15x22cm (Thùng 25kg)', 'VD: Chạy đơn hàng 100kg / In 2 màu'],
    ['candle_soap_craft', 'Xưởng Nến thơm, Xà phòng handmade & Tinh dầu', 'nen thom xa phong handmade sap ong tinh dau qua tang', 'Hũ / Bánh', 'Xưởng Nến Thơm & Craft Handmade', 'Pha chế sáp nến theo định mức BOM (sáp đậu nành, bấc, tinh dầu, hũ thủy tinh)', 'VD: Nến thơm Sáp Đậu Nành Hương Gỗ Tuyết Tùng 200g', 'VD: Mẻ sản xuất 50 hũ / Đóng hộp quà'],
    ['wood_pallet_crate', 'Xưởng Đóng Pallet gỗ, Thùng hàng & Đồ gỗ nhỏ', 'dong pallet go thung go xuat khau khay go', 'Cái / Lô', 'Xưởng Đóng Pallet & Thùng Gỗ', 'Sản xuất pallet gỗ kê hàng, thùng gỗ đóng máy & khay gỗ decor', 'VD: Pallet Gỗ Thông 1100 x 1100mm (Tải 1.5 tấn)', 'VD: Hun trùng chuẩn ISPM 15 / Lô 100 cái'],
    ['ice_water_bottling', 'Cơ sở Sản xuất Nước đá viên & Nước uống đóng bình', 'nuoc da vien da bi nuoc tinh khiet binh 20l', 'Bao / Bình', 'Xưởng Nước Đá & Nước Đóng Bình', 'Sản xuất đá tinh khiết, bình nước 20L giao quán ăn & quản lý vỏ bình', 'VD: Bình Nước Tinh khiết 20L có vòi', 'VD: Giao 30 bình / Thu hồi 28 vỏ bình'],
    ['chemical_detergent_mfg', 'Xưởng Pha chế Nước rửa chén, Nước giặt & Tẩy rửa', 'nuoc rua chen nuoc giat xa vai nuoc lau san cong nghiep', 'Can / Lít', 'Xưởng Sản Xuất Chất Tẩy Rửa', 'Pha chế theo công thức hóa chất, đóng can 5L/20L bán sỉ cho nhà hàng, giặt ủi', 'VD: Nước Giặt Đậm Đặc Hương Comfort (Can 10L)', 'VD: Giá sỉ tiệm giặt / Đóng thùng 2 can'],
    ['cnc_laser_acrylic', 'Xưởng Cắt Laser, Mica, Kệ trưng bày & Quà tặng gỗ', 'cat laser mica ke trung bay menu de ban moc khoa go', 'Cái / Bộ', 'Xưởng Cắt Laser & Gia Công Mica', 'Sản xuất menu mica để bàn, kệ trưng bày mỹ phẩm, kỷ niệm chương & bảng QR', 'VD: Bảng Mica QR Chuyển Khoản In UV (Đế gỗ)', 'VD: Đơn 30 bảng / Khắc logo shop'],
  ],
  laundry_cleaning: [
    ['laundry_dryclean', 'Tiệm Giặt sấy lấy liền & Giặt theo Kg', 'giat say giat ui lay lien giat theo kg giat chan men', 'Kg / Giỏ', 'Tiệm Giặt Sấy Lấy Liền', 'Giặt sấy quần áo theo kg, giặt chăn mền, ghi chú tách đồ trắng/màu', 'VD: Giặt sấy lấy liền (Tính theo Kg)', 'VD: Giỏ 5kg / Giao tận phòng'],
    ['dry_clean_vest_bridal', 'Tiệm Giặt hấp, Giặt khô cao cấp (Vest, Váy cưới)', 'giat hap giat kho ao vest vay cuoi ao dai do hieu', 'Chiếc / Bộ', 'Tiệm Giặt Hấp Cao Cấp', 'Giặt khô & là hơi áo vest, váy cưới bridal, áo dài lụa, túi hiệu', 'VD: Giặt hấp Bộ Vest Nam 2 món', 'VD: Treo móc chống nhăn / Hẹn trả 24h'],
    ['sneaker_bag_spa', 'Tiệm Spa Giày, Vệ sinh Túi xách & Nón bảo hiểm', 'spa giay ve sinh giay sneaker tui xach non bao hiem', 'Đôi / Chiếc', 'Spa Giày & Túi Xách', 'Làm sạch sâu sneaker, tẩy ố đế, phục hồi da & vệ sinh mũ bảo hiểm', 'VD: Vệ sinh chuyên sâu Giày Sneaker + Khử mùi', 'VD: Hẹn trả sau 48h / Bảo hành keo'],
    ['industrial_laundry', 'Xưởng Giặt ủi Công nghiệp (Khách sạn, Spa, Nhà hàng)', 'giat ui cong nghiep khach san spa nha hang khan ga giuong', 'Kg / Chuyến', 'Xưởng Giặt Ủi Công Nghiệp', 'Giặt ủi ga giường, khăn tắm, đồng phục định kỳ cho khách sạn & spa', 'VD: Giặt là Ga + Khăn Khách sạn (Đơn giá Kg)', 'VD: Giao nhận mỗi sáng / Công nợ cuối tháng'],
    ['sofa_curtain_cleaning', 'Dịch vụ Vệ sinh Sofa, Nệm, Thảm & Rèm cửa tại nhà', 've sinh sofa nem tham rem cua tai nha', 'Bộ / Chiếc', 'Dịch Vụ Vệ Sinh Sofa & Nệm', 'Giặt hơi nước nóng sofa, nệm cao su, thảm phòng khách & rèm cửa', 'VD: Giặt Sofa chữ L tại nhà + Khử khuẩn', 'VD: KTV Hùng / Địa chỉ Q.7'],
    ['home_maid_hourly', 'Dịch vụ Giúp việc & Dọn dẹp nhà theo giờ', 'giup viec theo gio don dep nha cua tong ve sinh van phong', 'Giờ / Ca', 'Dịch Vụ Dọn Nhà Theo Giờ', 'Dọn dẹp căn hộ, tổng vệ sinh sau xây dựng & vệ sinh văn phòng định kỳ', 'VD: Gói Dọn dẹp Căn hộ 3 tiếng', 'VD: Đã mang đầy đủ dụng cụ / Ca sáng'],
    ['self_service_laundromat', 'Hệ thống Giặt sấy Tự động 24/7 (Xu / QR)', 'giat say tu dong laundromat 24h may giat xu', 'Lượt / Máy', 'Laundromat Giặt Tự Động 24/7', 'Quản lý máy giặt/sấy tự động thanh toán QR & bán gói nước giặt lẻ', 'VD: Lượt Giặt + Sấy Máy Lớn 14kg', 'VD: Máy số 03 / Thanh toán VietQR'],
    ['ac_home_appliance_clean', 'Dịch vụ Vệ sinh Máy lạnh, Máy giặt & Tủ lạnh', 've sinh may lanh may giat bom ga tai nha', 'Máy / Lần', 'Dịch Vụ Điện Lạnh Tại Nhà', 'Vệ sinh bảo dưỡng máy lạnh, lồng máy giặt & nạp gas định kỳ', 'VD: Vệ sinh Máy lạnh Treo tường 1-2HP', 'VD: Combo 2 máy / Bảo hành chảy nước 30 ngày'],
  ],
  education_tutoring: [
    ['english_language_center', 'Trung tâm Tiếng Anh & Ngoại ngữ (IELTS, Giao tiếp)', 'trung tam tieng anh ngoai ngu ielts toeic tieng trung nhat han', 'Khóa / Tháng', 'Trung Tâm Anh Ngữ', 'Quản lý lớp học, thu học phí theo khóa/tháng, giáo trình & điểm danh', 'VD: Khóa Tiếng Anh Giao tiếp & IELTS Foundation', 'VD: 24 buổi / Tặng kèm giáo trình'],
    ['tutoring_exam_prep', 'Trung tâm Dạy thêm, Bồi dưỡng văn hóa & Luyện thi', 'trung tam day them luyen thi toan ly hoa van cap 2 cap 3', 'Tháng / Khóa', 'Trung Tâm Luyện Thi & Dạy Thêm', 'Lớp ôn thi chuyển cấp, đại học, thu học phí định kỳ & theo dõi chuyên cần', 'VD: Lớp Toán – Lý Ôn thi Tuyển sinh 10', 'VD: Học phí tháng 12 / 8 buổi'],
    ['private_tutor_1on1', 'Gia sư 1-1 & Nhóm học kèm tại nhà / Online', 'gia su day kem 1-1 tai nha online kem bai', 'Buổi / Gói', 'Dịch Vụ Gia Sư Kèm Riêng', 'Gia sư dạy kèm 1-1 theo buổi hoặc gói 10–20 buổi, chấm số buổi đã học', 'VD: Gói Gia sư Tiếng Anh & Toán 1-1 (12 buổi)', 'VD: Đã học 4/12 buổi / Thứ 2-4-6'],
    ['kids_preschool_club', 'Trường Mầm non tư thục, Nhóm trẻ & Bán trú', 'mam non tu thuc nhom tre nha tre ban tru', 'Tháng / Bé', 'Mầm Non & Nhóm Trẻ Tư Thục', 'Thu học phí, tiền ăn bán trú hàng tháng, đồng phục & ngoại khóa cho bé', 'VD: Học phí + Tiền ăn Bán trú Tháng 12', 'VD: Lớp Chồi 2 / Miễn giảm 10% bé thứ 2'],
    ['it_coding_skills', 'Trung tâm Tin học, Lập trình & Kỹ năng mềm', 'trung tam tin hoc van phong lap trinh thiet ke do hoa ky nang mem', 'Khóa / Học viên', 'Trung Tâm Tin Học & Kỹ Năng', 'Đào tạo tin học văn phòng, lập trình thiếu nhi/người lớn, đồ họa', 'VD: Khóa Tin học Văn phòng Excel Thực chiến', 'VD: Kèm tài liệu + Hỗ trợ sau khóa'],
    ['music_art_talent', 'Lớp Năng khiếu (Âm nhạc, Đàn, Vẽ, Múa, Võ thuật)', 'lop nang khieu dan piano guitar ve my thuat mua ballet vo thuat', 'Khóa / Buổi', 'Trung Tâm Năng Khiếu Nghệ Thuật', 'Dạy đàn piano/guitar, hội họa thiếu nhi, múa & lớp võ theo gói buổi', 'VD: Khóa Học Piano Cơ bản (16 buổi)', 'VD: Tặng sách nhạc lý / Ca 17h30'],
    ['vocational_training', 'Trung tâm Đào tạo nghề (Pha chế, Làm bánh, Spa, Makeup)', 'dao tao nghe pha che lam banh spa makeup cat toc', 'Khóa', 'Học Viện Đào Tạo Nghề', 'Đào tạo nghề thực hành, cấp chứng chỉ & bán bộ dụng cụ học viên', 'VD: Khóa Học Pha chế Mở quán Chuyên nghiệp', 'VD: Bao gồm nguyên liệu thực hành'],
    ['study_abroad_consulting', 'Trung tâm Tư vấn Du học & Luyện phỏng vấn Visa', 'tu van du hoc hoc bong visa han nhat uc my', 'Hồ sơ / Gói', 'Trung Tâm Tư Vấn Du Học', 'Quản lý hồ sơ du học, dịch thuật, luyện phỏng vấn & thu phí theo giai đoạn', 'VD: Gói Tư vấn & Xử lý Hồ sơ Du học', 'VD: Đợt 1 cọc làm hồ sơ 5 triệu'],
  ],
};

export const INDUSTRY_CATALOG_L2 = INDUSTRY_CATEGORIES_L1.flatMap((l1) => {
  const rows = L2_SEED_BY_L1[l1.id] || [];
  return rows.map(([id, name, keywords, unitDefault, defaultShopName, shortDesc, itemPlaceholder, variantPlaceholder]) => ({
    id,
    l1Id: l1.id,
    name,
    keywords,
    unitDefault: unitDefault || l1.unitDefault,
    demoBaseId: l1.demoBaseId || l1.id,
    defaultShopName: defaultShopName || l1.defaultShopName,
    shortDesc: shortDesc || l1.shortDesc,
    itemPlaceholder: itemPlaceholder || l1.itemPlaceholder,
    variantPlaceholder: variantPlaceholder || l1.variantPlaceholder,
    orderTargetLabel: l1.orderTargetLabel,
    orderTargetPlaceholder: l1.orderTargetPlaceholder,
    enableRecipe: true,
    enableShifts: true,
    hasBom: true,
  }));
});

export const INDUSTRY_CATALOG_L2_MAP = Object.fromEntries(
  INDUSTRY_CATALOG_L2.map((item) => [item.id, item])
);

export function getL2IndustriesByL1(l1Id) {
  const clean = String(l1Id || '').trim().toLowerCase();
  return INDUSTRY_CATALOG_L2.filter((item) => item.l1Id === clean);
}

const L1_PRESET_MAP = Object.fromEntries(
  INDUSTRY_CATEGORIES_L1.map((l1) => [l1.id, l1])
);

const LEGACY_PRESET_ALIASES_MAP = {
  core: {
    id: 'core',
    name: 'Trục Lõi Chung (Core)',
    shortDesc: 'Quản lý bán hàng, kho và sổ quỹ',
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
    hasBom: true,
    enableSessionPackages: false,
    enableTicketFlow: false,
    recipeLabel: 'Định lượng & Giá vốn',
    posFeatures: { ...DEFAULT_POS_FEATURES },
    tableModeLabel: 'Theo bàn',
  },
  ecom: {
    ...L1_PRESET_MAP.retail_general,
    id: 'ecom',
    name: 'Bán hàng Online & Sàn TMĐT',
    shortDesc: 'Bán hàng Online, đơn giao & đối soát COD',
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
    hasBom: true,
    enableChannel: true,
    enableShipping: true,
  },
  coffee_tea: {
    ...L1_PRESET_MAP.retail_fnb,
    ...INDUSTRY_CATALOG_L2_MAP.coffee_tea,
    id: 'coffee_tea',
    demoBaseId: 'retail_fnb',
  },
  cosmetics: {
    ...L1_PRESET_MAP.beauty_cosmetics,
    id: 'cosmetics',
    demoBaseId: 'fashion',
    name: 'Mỹ phẩm & Nước hoa',
    defaultShopName: 'Shop Mỹ Phẩm & Nước Hoa',
    shortDesc: 'Mỹ phẩm, skincare, nước hoa chính hãng',
    itemPlaceholder: 'VD: Serum Vitamin C 30ml',
    variantPlaceholder: 'VD: Chai 30ml / Lô HSD 12/2027',
  },
  hotel_homestay: {
    ...L1_PRESET_MAP.rental,
    id: 'hotel_homestay',
    demoBaseId: 'rental',
    name: 'Khách sạn & Homestay',
    defaultShopName: 'Khách Sạn & Homestay',
    shortDesc: 'Khách sạn, homestay & lưu trú',
    orderTargetLabel: 'Số phòng / Khách lưu trú',
    orderTargetPlaceholder: 'VD: Phòng 302 - Anh Tuấn',
    itemPlaceholder: 'VD: Phòng Deluxe Ban Công (1 đêm)',
    variantPlaceholder: 'VD: 2 người lớn / Bao ăn sáng',
  },
  clinic: {
    ...L1_PRESET_MAP.medical_clinic,
    id: 'clinic',
    demoBaseId: 'spa_salon',
    name: 'Phòng khám & Nha khoa',
    defaultShopName: 'Phòng Khám & Nha Khoa',
    shortDesc: 'Phòng khám, nha khoa & chăm sóc sức khỏe',
    orderTargetLabel: 'Bệnh nhân / Phòng khám',
    orderTargetPlaceholder: 'VD: Anh Minh - Phòng 01',
    itemPlaceholder: 'VD: Khám tổng quát & Cạo vôi răng',
    variantPlaceholder: 'VD: Gói chăm sóc định kỳ',
  },
  workshop: {
    ...L1_PRESET_MAP.manufacturing_craft,
    id: 'workshop',
    demoBaseId: 'construction',
    name: 'Xưởng sản xuất & Gia công',
    defaultShopName: 'Xưởng Sản Xuất & Gia Công',
    shortDesc: 'Xưởng sản xuất, gia công & định mức BOM',
    orderTargetLabel: 'Lệnh SX / Khách đặt',
    orderTargetPlaceholder: 'VD: Lệnh SX-018 • Đại lý Bình Dương',
    itemPlaceholder: 'VD: Gia công lô sản phẩm theo đơn',
    variantPlaceholder: 'VD: Định mức BOM tự trừ nguyên liệu',
  },
};

export const INDUSTRY_PRESETS = {
  ...L1_PRESET_MAP,
  ...LEGACY_PRESET_ALIASES_MAP,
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

export const TICKET_STATUSES = [
  { id: 'received', label: 'Tiếp nhận', tone: 'slate' },
  { id: 'processing', label: 'Đang xử lý', tone: 'sky' },
  { id: 'ready', label: 'Chờ khách lấy', tone: 'amber' },
  { id: 'returned', label: 'Đã trả', tone: 'primary' },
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
  bakery: 'central_kitchen',
  snacks: 'retail_fnb',
  fastfood: 'restaurant',
  flower: 'flower_gift',
  bonsai: 'flower_gift',
  seafood: 'seafood_fresh',
  camera_rental: 'rental',
  suit_rental: 'equipment_rental',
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
  garment: 'textile_garment',
  textile: 'textile_garment',
  pet: 'pet_agri',
  agri: 'pet_agri',
  jewelry: 'jewelry_watch',
  gym: 'sports_fitness',
  stationery: 'books_stationery',
  beauty_hair: 'hair_salon_barber',
  billiards: 'martial_arts_swim',
  billiards_karaoke: 'martial_arts_swim',
};

export const UI_MERGED_INDUSTRY_ALIAS = {
  ecom: 'retail_general',
  cosmetics: 'beauty_cosmetics',
  clinic: 'medical_clinic',
  hotel_homestay: 'rental',
  workshop: 'manufacturing_craft',
};

function buildL2Preset(l2Item) {
  const parent = L1_PRESET_MAP[l2Item.l1Id] || L1_PRESET_MAP.retail_fnb;
  const l2Override = L2_POS_FEATURES_OVERRIDES[l2Item.id] || null;
  const mergedPosFeatures = {
    ...DEFAULT_POS_FEATURES,
    ...(parent.posFeatures || {}),
    ...(l2Override?.posFeatures || {}),
  };
  return {
    ...parent,
    ...l2Item,
    l1Id: parent.id,
    l2Id: l2Item.id,
    enableRecipe: true,
    enableShifts: true,
    hasBom: true,
    posFeatures: mergedPosFeatures,
    tableModeLabel: l2Override?.tableModeLabel || parent.tableModeLabel || 'Theo bàn',
  };
}

export function normalizeIndustryId(industryId) {
  const clean = String(industryId || '').trim().toLowerCase();
  if (!clean) return 'retail_fnb';
  if (IND_CODE_TO_L1_ID[clean]) return IND_CODE_TO_L1_ID[clean];
  return LEGACY_INDUSTRY_ALIAS[clean] || clean;
}

export function getIndustryPreset(industryId) {
  const raw = String(industryId || '').trim().toLowerCase();
  const byIndCode = IND_CODE_TO_L1_ID[raw];
  const mapped = byIndCode || LEGACY_INDUSTRY_ALIAS[raw] || raw;
  const l2Match = INDUSTRY_CATALOG_L2_MAP[raw] || INDUSTRY_CATALOG_L2_MAP[mapped];
  const base =
    INDUSTRY_PRESETS[raw] ||
    INDUSTRY_PRESETS[mapped] ||
    (l2Match ? buildL2Preset(l2Match) : null) ||
    INDUSTRY_PRESETS.core;
  const resolvedBase = base.demoBaseId || base.id || mapped || 'core';
  const hasBom = base.hasBom ?? base.enableRecipe !== false;
  const shortDesc = base.shortDesc || 'Quản lý bán hàng, kho và tài chính';
  return {
    enableShifts: true,
    enableChannel: resolvedBase === 'fashion' || resolvedBase === 'ecom' || resolvedBase === 'retail_general',
    enableShipping: resolvedBase === 'fashion' || resolvedBase === 'ecom' || resolvedBase === 'retail_general',
    enableSessionPackages: false,
    enableKitchenFlow: false,
    enableTicketFlow: false,
    enableGiftCard: false,
    enableContractMilestones: false,
    enableUtilityMeter: false,
    enableVehicleTracking: false,
    hasBom,
    shortDesc,
    posFeatures: {
      ...DEFAULT_POS_FEATURES,
      ...(base.posFeatures || {}),
    },
    tableModeLabel: base.tableModeLabel || 'Theo bàn',
    ...base,
  };
}

export function resolveIndustryPreset(industryId, customIndustryName = '') {
  const clean = String(industryId || '').trim().toLowerCase();
  const cleanCustom = String(customIndustryName || '').trim();

  const applyCustom = (preset) => {
    const spaNormalized = isSpaBeautyIndustry(preset)
      ? {
          ...preset,
          enableKitchenFlow: false,
          enableSpotMap: true,
          spotType: 'bed',
          orderTargetLabel: 'Ghi chú đơn hàng',
        }
      : preset;
    const isCustom = clean === 'custom' || Boolean(cleanCustom);
    if (!cleanCustom) {
      return {
        ...spaNormalized,
        isCustom,
        customIndustryName: '',
      };
    }
    return {
      ...spaNormalized,
      name: cleanCustom,
      defaultShopName: clean === 'custom' ? cleanCustom : spaNormalized.defaultShopName,
      customIndustryName: cleanCustom,
      isCustom: true,
    };
  };

  const resolveChain = (id) => {
    const target = String(id || '').trim().toLowerCase();
    if (!target) return null;
    if (IND_CODE_TO_L1_ID[target] && L1_PRESET_MAP[IND_CODE_TO_L1_ID[target]]) {
      const l1Id = IND_CODE_TO_L1_ID[target];
      return { ...L1_PRESET_MAP[l1Id], l1Id };
    }
    if (INDUSTRY_CATALOG_L2_MAP[target]) {
      return buildL2Preset(INDUSTRY_CATALOG_L2_MAP[target]);
    }
    if (L1_PRESET_MAP[target]) {
      return { ...L1_PRESET_MAP[target], l1Id: target };
    }
    if (UI_MERGED_INDUSTRY_ALIAS[target] && L1_PRESET_MAP[UI_MERGED_INDUSTRY_ALIAS[target]]) {
      const mergedId = UI_MERGED_INDUSTRY_ALIAS[target];
      return { ...L1_PRESET_MAP[mergedId], l1Id: mergedId };
    }
    if (INDUSTRY_PRESETS[target]) {
      return getIndustryPreset(target);
    }
    return null;
  };

  if (clean && clean !== 'custom') {
    const direct = resolveChain(clean);
    if (direct) return applyCustom(direct);

    const aliased = LEGACY_INDUSTRY_ALIAS[clean];
    if (aliased) {
      const fromAlias = resolveChain(aliased);
      if (fromAlias) return applyCustom(fromAlias);
    }
  }

  return applyCustom({ ...L1_PRESET_MAP.retail_fnb, l1Id: 'retail_fnb' });
}

export function getDefaultBusinessTypesForIndustry(_industryId) {
  return ['commerce', 'production', 'service'];
}

export const INDUSTRY_POS_FEATURE_KEYS = [
  'enableKitchenFlow',
  'enableTicketFlow',
  'enableGiftCard',
  'enableContractMilestones',
  'enableUtilityMeter',
  'enableVehicleTracking',
];

const L1_POS_FEATURE_DEFAULTS = Object.fromEntries(
  INDUSTRY_CATEGORIES_L1.map((l1) => [
    l1.id,
    {
      enableKitchenFlow: Boolean(l1.enableKitchenFlow),
      enableTicketFlow: Boolean(l1.enableTicketFlow),
      enableGiftCard: Boolean(l1.enableGiftCard),
      enableContractMilestones: Boolean(l1.enableContractMilestones),
      enableUtilityMeter: Boolean(l1.enableUtilityMeter),
      enableVehicleTracking: Boolean(l1.enableVehicleTracking),
      enableSpotMap: Boolean(l1.enableSpotMap),
    },
  ])
);

export function resolveIndustryPosFeatures(preset, workspace = null) {
  const rawId = preset?.l2Id || preset?.l1Id || preset?.id || workspace?.industryId || workspace?.industry || '';
  const cleanRaw = String(rawId || '').trim().toLowerCase();
  const aliasedRaw = LEGACY_INDUSTRY_ALIAS[cleanRaw] || cleanRaw;
  const l2Match = INDUSTRY_CATALOG_L2_MAP[cleanRaw] || INDUSTRY_CATALOG_L2_MAP[aliasedRaw];
  const explicitL1 = String(preset?.l1Id || '').trim().toLowerCase();
  const normalized =
    (explicitL1 && L1_POS_FEATURE_DEFAULTS[explicitL1] ? explicitL1 : '') ||
    l2Match?.l1Id ||
    UI_MERGED_INDUSTRY_ALIAS[cleanRaw] ||
    normalizeIndustryId(cleanRaw);
  const resolvedL1Id = L1_POS_FEATURE_DEFAULTS[normalized]
    ? normalized
    : L1_POS_FEATURE_DEFAULTS[UI_MERGED_INDUSTRY_ALIAS[normalized]]
    ? UI_MERGED_INDUSTRY_ALIAS[normalized]
    : L1_PRESET_MAP[normalized]?.id || '';
  const defaults = L1_POS_FEATURE_DEFAULTS[resolvedL1Id] || {
    enableKitchenFlow: Boolean(preset?.enableKitchenFlow),
    enableTicketFlow: Boolean(preset?.enableTicketFlow),
    enableGiftCard: Boolean(preset?.enableGiftCard),
    enableContractMilestones: Boolean(preset?.enableContractMilestones),
    enableUtilityMeter: Boolean(preset?.enableUtilityMeter),
    enableVehicleTracking: Boolean(preset?.enableVehicleTracking),
    enableSpotMap: Boolean(preset?.enableSpotMap),
  };

  const l1MatrixCfg = L1_POS_FEATURES_CONFIG[resolvedL1Id] || {
    posFeatures: { ...DEFAULT_POS_FEATURES },
    tableModeLabel: 'Theo bàn',
  };
  const l2Override = l2Match ? L2_POS_FEATURES_OVERRIDES[l2Match.id] || null : null;
  const isKaraokeAlias =
    cleanRaw === 'billiards_karaoke' || (cleanRaw.includes('karaoke') && cleanRaw !== 'audio_karaoke');
  const isBilliardAlias = !isKaraokeAlias && cleanRaw.includes('billiard');

  const matrixDefaults = {
    ...DEFAULT_POS_FEATURES,
    ...(l1MatrixCfg.posFeatures || {}),
    ...(l2Override?.posFeatures || {}),
    ...(isKaraokeAlias || isBilliardAlias ? { tableServiceMode: true } : {}),
  };

  const toggles =
    workspace?.posFeatureToggles && typeof workspace.posFeatureToggles === 'object'
      ? workspace.posFeatureToggles
      : {};

  const pickFlag = (key) => {
    if (typeof toggles[key] === 'boolean') return toggles[key];
    if (key === 'enableKitchenFlow' && typeof workspace?.enableKitchenFlow === 'boolean') {
      return workspace.enableKitchenFlow;
    }
    if (typeof preset?.[key] === 'boolean') return preset[key];
    return Boolean(defaults[key]);
  };

  const pickMatrixFlag = (key) => {
    if (typeof toggles[key] === 'boolean') return toggles[key];
    if (typeof preset?.posFeatures?.[key] === 'boolean') return preset.posFeatures[key];
    return Boolean(matrixDefaults[key]);
  };

  const tableModeLabel =
    (typeof toggles.tableModeLabel === 'string' && toggles.tableModeLabel.trim()) ||
    (isKaraokeAlias ? 'Theo phòng' : '') ||
    (isBilliardAlias ? 'Theo bàn' : '') ||
    (typeof preset?.tableModeLabel === 'string' && preset.tableModeLabel.trim()) ||
    l2Override?.tableModeLabel ||
    l1MatrixCfg.tableModeLabel ||
    'Theo bàn';

  const normalizedPosFeatures = {
    weightScale: pickMatrixFlag('weightScale'),
    fnbModifiers: pickMatrixFlag('fnbModifiers'),
    tableServiceMode: pickMatrixFlag('tableServiceMode'),
    sampleImage: pickMatrixFlag('sampleImage'),
    lineDetailCollapsed: pickMatrixFlag('lineDetailCollapsed'),
  };

  return {
    enableKitchenFlow: pickFlag('enableKitchenFlow'),
    enableTicketFlow: pickFlag('enableTicketFlow'),
    enableGiftCard: pickFlag('enableGiftCard'),
    enableContractMilestones: pickFlag('enableContractMilestones'),
    enableUtilityMeter: pickFlag('enableUtilityMeter'),
    enableVehicleTracking: pickFlag('enableVehicleTracking'),
    enableSpotMap: pickFlag('enableSpotMap'),
    ...normalizedPosFeatures,
    tableModeLabel,
    posFeatures: normalizedPosFeatures,
  };
}

const MEDICAL_PHARMACY_INDUSTRY_IDS = new Set([
  'pharmacy',
  'retail_pharmacy',
  'herbal_oriental_med',
  'mom_health_pharma',
  'pharma_wholesale',
  'medical_clinic',
  'clinic',
  'general_clinic',
  'pediatric_obgyn',
  'vet_clinic',
  'dental_clinic',
  'dermatology_clinic',
  'optometry_clinic',
]);

export function isMedicalPharmacyIndustry(industryOrPreset) {
  if (!industryOrPreset) return false;
  if (typeof industryOrPreset === 'object') {
    const candidateId = String(industryOrPreset.l2Id || industryOrPreset.id || '').trim().toLowerCase();
    if (candidateId) {
      const normCandidate = normalizeIndustryId(candidateId);
      if (MEDICAL_PHARMACY_INDUSTRY_IDS.has(candidateId) || MEDICAL_PHARMACY_INDUSTRY_IDS.has(normCandidate)) {
        return true;
      }
      if (INDUSTRY_CATALOG_L2_MAP[candidateId] || INDUSTRY_CATALOG_L2_MAP[normCandidate]) {
        return false;
      }
    }
    const l1 = String(industryOrPreset.l1Id || '').trim().toLowerCase();
    if (l1 && MEDICAL_PHARMACY_INDUSTRY_IDS.has(normalizeIndustryId(l1))) return true;
    return false;
  }
  const raw = String(industryOrPreset).trim().toLowerCase();
  if (!raw) return false;
  const norm = normalizeIndustryId(raw);
  if (MEDICAL_PHARMACY_INDUSTRY_IDS.has(raw) || MEDICAL_PHARMACY_INDUSTRY_IDS.has(norm)) {
    return true;
  }
  if (INDUSTRY_CATALOG_L2_MAP[raw] || INDUSTRY_CATALOG_L2_MAP[norm]) {
    return false;
  }
  const preset = getIndustryPreset(raw);
  const presetId = String(preset?.id || '').trim().toLowerCase();
  return MEDICAL_PHARMACY_INDUSTRY_IDS.has(presetId);
}

export function isSpaBeautyIndustry(industryIdOrPreset) {
  if (!industryIdOrPreset) return false;
  if (typeof industryIdOrPreset === 'object') {
    const l1 = String(industryIdOrPreset.l1Id || '').trim().toLowerCase();
    if (l1 === 'spa_salon') return true;
    const demoBase = String(industryIdOrPreset.demoBaseId || '').trim().toLowerCase();
    if (demoBase === 'spa_salon') return true;
    const id = String(industryIdOrPreset.id || '').trim().toLowerCase();
    return isSpaBeautyIndustry(id);
  }
  const clean = String(industryIdOrPreset || '').trim().toLowerCase();
  if (!clean) return false;
  if (clean === 'spa_salon') return true;
  const normalized = normalizeIndustryId(clean);
  if (normalized === 'spa_salon') return true;
  const l2 = INDUSTRY_CATALOG_L2_MAP[clean] || INDUSTRY_CATALOG_L2_MAP[normalized];
  return Boolean(l2 && l2.l1Id === 'spa_salon');
}

export function getServiceSpotLabels(preset) {
  const { tableModeLabel } = resolveIndustryPosFeatures(preset, null);
  const isSpa = isSpaBeautyIndustry(preset) || tableModeLabel === 'Theo giường';
  if (isSpa) {
    return {
      spotNoun: 'Giường',
      mapLabel: 'Sơ đồ giường',
      emptyLabel: 'Chọn giường / Tại tiệm',
      customPlaceholder: 'VD: Giường 02...',
      customOptionLabel: 'Nhập tên giường...',
      takeawayLabel: 'Tại tiệm',
      areaHeadingFallback: 'Khu vực phòng / giường',
      tableModeLabel: 'Theo giường',
    };
  }
  if (tableModeLabel === 'Theo phòng') {
    return {
      spotNoun: 'Phòng',
      mapLabel: 'Sơ đồ phòng',
      emptyLabel: 'Chọn phòng / Tại quầy',
      customPlaceholder: 'VD: Phòng 201...',
      customOptionLabel: 'Nhập tên phòng...',
      takeawayLabel: 'Tại quầy',
      areaHeadingFallback: 'Khu vực / Tầng',
      tableModeLabel: 'Theo phòng',
    };
  }
  return {
    spotNoun: 'Bàn',
    mapLabel: 'Sơ đồ bàn',
    emptyLabel: 'Chọn bàn / Mang về',
    customPlaceholder: 'VD: Phòng VIP 2...',
    customOptionLabel: 'Nhập tên bàn...',
    takeawayLabel: 'Mang về',
    areaHeadingFallback: 'Khu vực chính',
    tableModeLabel: 'Theo bàn',
  };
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

export function getModuleDisplayLabel(moduleId, preset = null) {
  const cleanId = String(moduleId || '').trim();
  if (!cleanId) return '';
  const fromPreset = preset?.moduleLabels?.[cleanId];
  if (typeof fromPreset === 'string' && fromPreset.trim()) {
    return fromPreset.trim();
  }
  const parentId = String(preset?.l1Id || '').trim().toLowerCase();
  if (parentId && L1_PRESET_MAP[parentId]?.moduleLabels?.[cleanId]) {
    return L1_PRESET_MAP[parentId].moduleLabels[cleanId];
  }
  return CORE_12_MODULES_MAP[cleanId]?.label || cleanId;
}

function normalizeEnabledModulesList(list = []) {
  const seen = new Set();
  for (const item of Array.isArray(list) ? list : []) {
    const clean = String(item || '').trim();
    if (CORE_12_MODULE_ID_SET.has(clean)) seen.add(clean);
  }
  return CORE_12_MODULES.map((m) => m.id).filter((id) => seen.has(id));
}

export function resolveWorkspaceEnabledModules(preset = null, workspace = null) {
  if (Array.isArray(workspace?.enabledModules)) {
    return normalizeEnabledModulesList(workspace.enabledModules);
  }
  const rawId = preset?.l1Id || preset?.id || workspace?.industryId || workspace?.industry || '';
  const cleanRaw = String(rawId || '').trim().toLowerCase();
  const l2Match = INDUSTRY_CATALOG_L2_MAP[cleanRaw];
  const resolvedL1Id = l2Match?.l1Id || UI_MERGED_INDUSTRY_ALIAS[cleanRaw] || normalizeIndustryId(cleanRaw);
  const baseModules = Array.isArray(preset?.modules)
    ? preset.modules
    : Array.isArray(L1_PRESET_MAP[resolvedL1Id]?.modules)
    ? L1_PRESET_MAP[resolvedL1Id].modules
    : [];

  if (workspace?.posFeatureToggles && typeof workspace.posFeatureToggles === 'object') {
    return syncModulesAndPosToggles(baseModules, workspace.posFeatureToggles, preset).enabledModules;
  }
  return normalizeEnabledModulesList(baseModules);
}

export function syncModulesAndPosToggles(
  enabledModules = null,
  posFeatureToggles = null,
  preset = null,
  options = {}
) {
  const rawId = preset?.l1Id || preset?.id || '';
  const cleanRaw = String(rawId || '').trim().toLowerCase();
  const l2Match = INDUSTRY_CATALOG_L2_MAP[cleanRaw];
  const resolvedL1Id = l2Match?.l1Id || UI_MERGED_INDUSTRY_ALIAS[cleanRaw] || normalizeIndustryId(cleanRaw);
  const l1Preset = L1_PRESET_MAP[resolvedL1Id] || preset || L1_PRESET_MAP.retail_fnb;

  const baseModules = Array.isArray(enabledModules)
    ? normalizeEnabledModulesList(enabledModules)
    : normalizeEnabledModulesList(l1Preset?.modules || []);
  const moduleSet = new Set(baseModules);

  const defaultFlags = resolveIndustryPosFeatures(l1Preset, null);
  const nextToggles = {
    enableKitchenFlow: Boolean(defaultFlags.enableKitchenFlow),
    enableTicketFlow: Boolean(defaultFlags.enableTicketFlow),
    enableGiftCard: Boolean(defaultFlags.enableGiftCard),
    enableContractMilestones: Boolean(defaultFlags.enableContractMilestones),
    enableUtilityMeter: Boolean(defaultFlags.enableUtilityMeter),
    enableVehicleTracking: Boolean(defaultFlags.enableVehicleTracking),
    enableSpotMap: Boolean(defaultFlags.enableSpotMap),
    ...(posFeatureToggles && typeof posFeatureToggles === 'object' ? posFeatureToggles : {}),
  };

  const isSpa = isSpaBeautyIndustry(l1Preset);
  const isRentalFlowInd = resolvedL1Id === 'wedding' || resolvedL1Id === 'equipment_rental';
  const isSerialFlowInd = ['electronics', 'garage', 'laundry_cleaning'].includes(resolvedL1Id);

  const applyModulesToToggles = () => {
    const hasTableKds = moduleSet.has('table_kds_qr');
    if (isSpa) {
      nextToggles.enableSpotMap = hasTableKds;
    } else {
      nextToggles.enableKitchenFlow = hasTableKds;
      if (hasTableKds) nextToggles.enableSpotMap = true;
      else if (posFeatureToggles?.enableSpotMap === undefined) nextToggles.enableSpotMap = false;
    }

    const hasRental = moduleSet.has('rental_deposit');
    nextToggles.enableContractMilestones = hasRental;
    if (isRentalFlowInd) {
      nextToggles.enableTicketFlow = hasRental;
    }

    nextToggles.enableUtilityMeter = moduleSet.has('utility_billing');

    const hasSerial = moduleSet.has('serial_warranty');
    if (isSerialFlowInd || (!isRentalFlowInd && hasSerial)) {
      nextToggles.enableTicketFlow = hasSerial;
    }
    if (resolvedL1Id === 'garage') {
      nextToggles.enableVehicleTracking = hasSerial;
    }
  };

  const applyTogglesToModules = () => {
    if (nextToggles.enableKitchenFlow || nextToggles.enableSpotMap) {
      moduleSet.add('table_kds_qr');
    } else {
      moduleSet.delete('table_kds_qr');
    }

    if (nextToggles.enableContractMilestones || (isRentalFlowInd && nextToggles.enableTicketFlow)) {
      moduleSet.add('rental_deposit');
    } else {
      moduleSet.delete('rental_deposit');
    }

    if (nextToggles.enableUtilityMeter) {
      moduleSet.add('utility_billing');
    } else {
      moduleSet.delete('utility_billing');
    }

    if (nextToggles.enableVehicleTracking || (isSerialFlowInd && nextToggles.enableTicketFlow)) {
      moduleSet.add('serial_warranty');
    } else if (isSerialFlowInd || resolvedL1Id === 'garage') {
      moduleSet.delete('serial_warranty');
    }
  };

  const changedModuleId = String(options?.changedModuleId || '').trim();
  const changedToggleKey = String(options?.changedToggleKey || '').trim();
  if (changedModuleId) {
    applyModulesToToggles();
  } else if (changedToggleKey) {
    applyTogglesToModules();
    applyModulesToToggles();
  } else {
    if (posFeatureToggles && typeof posFeatureToggles === 'object' && Object.keys(posFeatureToggles).length > 0) {
      applyTogglesToModules();
    }
    applyModulesToToggles();
  }

  return {
    enabledModules: normalizeEnabledModulesList(Array.from(moduleSet)),
    posFeatureToggles: nextToggles,
  };
}
