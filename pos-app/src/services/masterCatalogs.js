const BASE_EXPENSE_CATEGORIES = [
  { id: 'EXP-100001', name: 'Mặt bằng', kind: 'fixed', color: 'bg-indigo-500' },
  { id: 'EXP-100002', name: 'Nhân viên', kind: 'fixed', color: 'bg-emerald-500' },
  { id: 'EXP-100003', name: 'Điện nước', kind: 'fixed', color: 'bg-sky-500' },
  { id: 'EXP-100004', name: 'Internet & POS', kind: 'fixed', color: 'bg-violet-500' },
  { id: 'EXP-100005', name: 'Bảo trì & Vệ sinh', kind: 'fixed', color: 'bg-teal-500' },
  { id: 'EXP-200001', name: 'Nhập hàng', kind: 'variable', color: 'bg-amber-500' },
  { id: 'EXP-200002', name: 'Bao bì & Tiêu hao', kind: 'variable', color: 'bg-orange-500' },
  { id: 'EXP-200003', name: 'Vận chuyển / Ship', kind: 'variable', color: 'bg-cyan-500' },
  { id: 'EXP-200004', name: 'Marketing & KM', kind: 'variable', color: 'bg-pink-500' },
  { id: 'EXP-200005', name: 'Chi khác', kind: 'variable', color: 'bg-slate-400' },
];

const INDUSTRY_CATALOG_OVERRIDES = {
  retail_fnb: {
    productCategories: ['Đồ uống', 'Đồ ăn', 'Đóng chai', 'Topping', 'Combo', 'Nguyên liệu'],
    units: ['Ly', 'Phần', 'Cái', 'Chai', 'Lon', 'kg', 'g', 'ml', 'Hộp'],
    salesChannels: ['Tại quán (POS)', 'Mang đi', 'Giao tận nơi', 'Đặt lịch / Đặt bàn', 'Online (Facebook / Zalo)', 'Khách sỉ / Đặt tiệc'],
    incomeSources: ['Thu nợ khách', 'Thu đặt cọc / đặt tiệc', 'Hoàn tiền NCC', 'Thu khác'],
  },
  fashion: {
    productCategories: ['Áo', 'Quần / Váy', 'Phụ kiện', 'Mỹ phẩm', 'Set / Combo'],
    units: ['Cái', 'Bộ', 'Đôi', 'Hộp', 'Chai', 'Túi'],
    salesChannels: ['Tại cửa hàng (POS)', 'Online', 'Facebook / Zalo', 'Giao tận nơi', 'Khách sỉ'],
    incomeSources: ['Thu nợ khách', 'Thu cọc giữ hàng', 'Hoàn tiền xưởng / NCC', 'Thu khác'],
  },
  grocery: {
    productCategories: ['Đồ khô & Gia vị', 'Nước giải khát', 'Bánh kẹo', 'Hóa mỹ phẩm', 'Tươi sống'],
    units: ['Cái', 'Gói', 'Thùng', 'Chai', 'Lon', 'Hộp', 'kg'],
    salesChannels: ['Tại quầy (POS)', 'Giao tận nhà (Zalo)', 'Khách sỉ / Tạp hóa con'],
    incomeSources: ['Thu nợ khách', 'Chiết khấu / Thưởng NCC', 'Thu khác'],
  },
  construction: {
    productCategories: ['Xi măng & Cát đá', 'Sắt thép', 'Gạch ốp lát', 'Sơn & Chống thấm', 'Điện nước'],
    units: ['Bao', 'Cây', 'm³', 'm²', 'Thùng', 'Cuộn', 'Kg'],
    salesChannels: ['Tại kho / Cửa hàng', 'Chủ thầu / Công trình', 'Zalo đặt hàng', 'Đại lý'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Thuê xe & Bốc xếp', kind: 'variable', color: 'bg-amber-600' },
    ],
    incomeSources: ['Thu công nợ chủ thầu', 'Thu tạm ứng công trình', 'Hoàn tiền đại lý', 'Thu khác'],
  },
  transport: {
    productCategories: ['Tuyến cố định', 'Giao hàng chành', 'Thu hộ COD', 'Phụ phí tuyến'],
    units: ['Chuyến', 'Kiện', 'Tấn', 'Km'],
    salesChannels: ['Tại bến / Chành', 'Hotline / Zalo', 'Đối tác / Hợp đồng', 'Shop TMĐT'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Dầu & Nhiên liệu', kind: 'variable', color: 'bg-amber-600' },
      { id: 'EXP-200007', name: 'Phí cầu đường / Bến bãi', kind: 'variable', color: 'bg-orange-500' },
    ],
    incomeSources: ['Thu cước vận chuyển', 'Thu nợ đối tác', 'Đối soát COD', 'Thu khác'],
  },
  rental: {
    productCategories: ['Tiền phòng', 'Điện / Nước', 'Dịch vụ chung', 'Cọc & Phí khác'],
    units: ['Phòng', 'Tháng', 'kWh', 'm³', 'Lần'],
    salesChannels: ['Thu trực tiếp', 'Chuyển khoản hàng tháng', 'Môi giới / Ký gửi'],
    incomeSources: ['Thu tiền phòng', 'Thu tiền cọc', 'Thu điện nước dịch vụ', 'Thu khác'],
  },
  spa_salon: {
    productCategories: ['Chăm sóc da', 'Tóc & Tạo kiểu', 'Nail & Mi', 'Liệu trình', 'Mỹ phẩm bán lẻ'],
    units: ['Lần', 'Buổi', 'Gói', 'Chai', 'Hộp'],
    salesChannels: ['Tại tiệm (POS)', 'Đặt lịch Zalo', 'Facebook / Fanpage', 'TikTok', 'Giới thiệu'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Hoa hồng KTV', kind: 'variable', color: 'bg-emerald-600' },
    ],
    incomeSources: ['Thu thẻ liệu trình', 'Thu đặt lịch / Cọc', 'Thu nợ khách', 'Thu khác'],
  },
  garage: {
    productCategories: ['Bảo dưỡng', 'Phụ tùng', 'Dầu nhớt', 'Lốp & Ắc quy', 'Công thợ'],
    units: ['Lần', 'Cái', 'Bộ', 'Bình', 'Lít'],
    salesChannels: ['Tại xưởng', 'Đặt lịch Zalo / Hotline', 'Bảo hiểm', 'Xe doanh nghiệp'],
    incomeSources: ['Thu sửa chữa bảo dưỡng', 'Thu nợ gara / bảo hiểm', 'Thu khác'],
  },
  wedding: {
    productCategories: ['Váy cưới & Vest', 'Chụp ảnh Studio / Ngoại cảnh', 'Phóng sự cưới', 'Trang điểm & Hoa', 'Gói cưới trọn gói'],
    units: ['Gói', 'Bộ', 'Lần', 'Album', 'Hợp đồng'],
    salesChannels: ['Tại Studio', 'Facebook / Fanpage', 'TikTok', 'Zalo tư vấn', 'Giới thiệu'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Thù lao Ekip / Makeup', kind: 'variable', color: 'bg-rose-500' },
      { id: 'EXP-200007', name: 'Giặt ủi & Bảo quản váy', kind: 'variable', color: 'bg-amber-500' },
    ],
    incomeSources: ['Thu cọc hợp đồng cưới', 'Thu tất toán ngày cưới', 'Thu thuê váy / vest lẻ', 'Thu khác'],
  },
  interior: {
    productCategories: ['Nội thất phòng khách', 'Nội thất phòng ngủ', 'Tủ bếp & Phụ kiện', 'Thi công trọn gói', 'Vật liệu gỗ & Đá'],
    units: ['Bộ', 'm²', 'md', 'Cái', 'Hạng mục'],
    salesChannels: ['Showroom', 'Zalo / Hotline', 'Kiến trúc sư giới thiệu', 'Công trình dự án'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Nhân công lắp đặt / Xưởng', kind: 'variable', color: 'bg-amber-600' },
      { id: 'EXP-200007', name: 'Vận chuyển công trình', kind: 'variable', color: 'bg-cyan-500' },
    ],
    incomeSources: ['Thu tạm ứng đợt 1', 'Thu nghiệm thu bàn giao', 'Thu công nợ công trình', 'Thu khác'],
  },
  ecom: {
    productCategories: ['Kẽm nhung', 'Combo Set', 'Phụ kiện', 'Giá sỉ', 'Nguyên liệu', 'Bán thành phẩm', 'Quà tặng'],
    units: ['Cái', 'Bó', 'Bộ', 'Hộp', 'Cuộn', 'Xấp', 'Thùng', 'Túi', 'Kiện'],
    salesChannels: ['Tại kho (POS)', 'Online', 'Facebook / Zalo', 'Giao tận nơi', 'Khách sỉ / Đại lý'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Phí giao hàng / Chiết khấu kênh', kind: 'variable', color: 'bg-rose-500' },
      { id: 'EXP-200007', name: 'Quảng cáo', kind: 'variable', color: 'bg-pink-500' },
      { id: 'EXP-200008', name: 'Đóng gói', kind: 'variable', color: 'bg-orange-500' },
    ],
    incomeSources: ['Thu tiền giao hàng / COD', 'Hoàn phí vận chuyển', 'Hoàn tiền NCC', 'Thu khác'],
  },
};

const DEFAULT_PAYMENT_METHODS = [
  'Tiền mặt',
  'Chuyển khoản / VietQR',
  'Ví điện tử (MoMo / ZaloPay)',
  'Quẹt thẻ POS',
  'Ghi nợ / Công nợ',
  'Thu hộ khi giao (COD)',
];

const DEFAULT_SALES_CHANNELS = [
  'Tại quán (POS)',
  'Mang đi',
  'Giao tận nơi',
  'Đặt lịch',
  'Online',
  'Khách sỉ',
];

export const DEFAULT_CASHBOOK_CATEGORIES = [
  { id: 'CBC-100001', key: 'booking_deposit', name: 'Đặt cọc / Giữ lịch', type: 'in', pnlGroup: 'G1', pnlLabel: 'G1. Đặt cọc', includeInPnl: true, system: true },
  { id: 'CBC-100002', key: 'customer_debt_collect', name: 'Thu nợ khách hàng', type: 'in', pnlGroup: 'cashflow', pnlLabel: 'Thu công nợ', includeInPnl: false, system: true },
  { id: 'CBC-100003', key: 'other_income', name: 'Thu nhập khác (Thưởng / Hoàn tiền)', type: 'in', pnlGroup: 'G2', pnlLabel: 'G2. Thu khác', includeInPnl: true, system: false },
  { id: 'CBC-100004', key: 'owner_capital_in', name: 'Chủ tiệm góp thêm vốn quỹ', type: 'in', pnlGroup: 'non_pnl', pnlLabel: 'Ngoài P&L', includeInPnl: false, system: false },
  { id: 'CBC-200001', key: 'operating_expense', name: 'Chi phí vận hành (Mặt bằng, Điện nước...)', type: 'out', pnlGroup: 'F', pnlLabel: 'F. Chi phí vận hành', includeInPnl: true, system: true },
  { id: 'CBC-200002', key: 'payroll_expense', name: 'Chi lương & Hoa hồng nhân viên', type: 'out', pnlGroup: 'F', pnlLabel: 'F. Chi phí nhân sự', includeInPnl: true, system: true },
  { id: 'CBC-200003', key: 'supplier_import', name: 'Chi nhập hàng / Trả nợ NCC', type: 'out', pnlGroup: 'cashflow', pnlLabel: 'Nhập kho / Trả NCC', includeInPnl: false, system: true },
  { id: 'CBC-200004', key: 'owner_withdraw', name: 'Rút vốn / Chuyển quỹ nội bộ', type: 'out', pnlGroup: 'non_pnl', pnlLabel: 'Ngoài P&L', includeInPnl: false, system: false },
];

export const DEFAULT_CUSTOMER_GROUPS = [
  { id: 'CGR-100001', name: 'Khách lẻ', discountPercent: 0, minSpend: 0, note: 'Nhóm mặc định' },
  { id: 'CGR-100002', name: 'Khách thân thiết', discountPercent: 5, minSpend: 2000000, note: 'Giảm 5% tự động tại POS' },
  { id: 'CGR-100003', name: 'Khách VIP', discountPercent: 10, minSpend: 5000000, note: 'Giảm 10% tự động tại POS' },
  { id: 'CGR-100004', name: 'Khách sỉ / Đại lý', discountPercent: 15, minSpend: 10000000, note: 'Áp dụng giá/chiết khấu sỉ' },
];

export const DEFAULT_LOYALTY_CONFIG = {
  id: 'default',
  enabled: false,
  earnAmountPerPoint: 10000,
  pointValueVnd: 1000,
  minRedeemPoints: 10,
  maxRedeemPercent: 50,
  applyOnDiscountedOrder: false,
};

const DEFAULT_WAREHOUSES = [
  { id: 'KHO-100001', code: 'KHO-CHINH', name: 'Kho chính cửa hàng', address: '', manager: 'Chủ tiệm' },
];

const DEFAULT_ZALO_TEMPLATES = [
  {
    id: 'ZAL-100001',
    name: 'Nhắc công nợ khách hàng',
    content: 'Dạ chào anh/chị {TenKhach}, tiệm xin gửi thông báo đơn hàng {MaDon} còn công nợ {SoTien}. Anh/chị hỗ trợ thanh toán giúp tiệm nhé. Cảm ơn anh/chị!',
  },
  {
    id: 'ZAL-100002',
    name: 'Xác nhận đơn & gửi VietQR',
    content: 'Dạ cảm ơn {TenKhach} đã đặt đơn {MaDon} trị giá {SoTien}. Tiệm gửi mã QR thanh toán để anh/chị kiểm tra và xác nhận đơn ạ.',
  },
];

export const DEFAULT_SHIFT_CHECKLISTS = [
  { id: 'CHKL-100001', stage: 'Đầu ca', role: 'Thu ngân', title: 'Đếm tiền lẻ đầu két & kiểm tra kết nối máy in / mã VietQR', order: 1 },
  { id: 'CHKL-100002', stage: 'Đầu ca', role: 'Thu ngân', title: 'Lau dọn quầy thu ngân, dụng cụ và kiểm tra hàng trưng bày', order: 2 },
  { id: 'CHKL-100003', stage: 'Trong ca', role: 'Quản lý', title: 'Kiểm tra nguyên liệu / hàng tồn sắp hết để lập phiếu nhập kịp thời', order: 3 },
  { id: 'CHKL-100004', stage: 'Đóng ca', role: 'Thu ngân', title: 'Đối soát đủ các đơn chuyển khoản VietQR / tạm thu đã nhận tiền trong ca', order: 4 },
  { id: 'CHKL-100005', stage: 'Đóng ca', role: 'Quản lý', title: 'Kiểm đếm tiền mặt trong két, nhập số thực tế & chốt ca bàn giao', order: 5 },
];

export function getDefaultCatalogs(industryId = 'retail_fnb', workspace = {}) {
  const ov = INDUSTRY_CATALOG_OVERRIDES[industryId] || INDUSTRY_CATALOG_OVERRIDES.retail_fnb;
  const expenseCategories = [
    ...BASE_EXPENSE_CATEGORIES,
    ...(ov.extraExpenses || []),
  ];
  const paymentAccounts = [
    {
      id: 'ACC-100001',
      label: 'Tiền mặt tại két',
      type: 'cash',
      bankBin: '',
      accountNo: '',
      accountName: '',
      active: true,
      isDefault: false,
    },
    {
      id: 'ACC-100002',
      label: workspace?.accountNo
        ? `${workspace.bankShort || 'Ngân hàng'} • ${workspace.accountNo}`
        : 'Tài khoản VietQR chính',
      type: 'bank',
      bankBin: workspace?.bankBin || '970422',
      accountNo: workspace?.accountNo || '',
      accountName: workspace?.accountName || '',
      active: true,
      isDefault: true,
    },
  ];
  return {
    productCategories: [...(ov.productCategories || INDUSTRY_CATALOG_OVERRIDES.retail_fnb.productCategories)],
    units: [...(ov.units || INDUSTRY_CATALOG_OVERRIDES.retail_fnb.units)],
    expenseCategories,
    paymentAccounts,
    incomeSources: [...(ov.incomeSources || INDUSTRY_CATALOG_OVERRIDES.retail_fnb.incomeSources)],
    paymentMethods: [...DEFAULT_PAYMENT_METHODS],
    salesChannels: [...(ov.salesChannels || DEFAULT_SALES_CHANNELS)],
    warehouses: DEFAULT_WAREHOUSES.map((w) => ({ ...w })),
    zaloTemplates: DEFAULT_ZALO_TEMPLATES.map((z) => ({ ...z })),
    cashbookCategories: DEFAULT_CASHBOOK_CATEGORIES.map((c) => ({ ...c })),
    customerGroups: DEFAULT_CUSTOMER_GROUPS.map((g) => ({ ...g })),
    loyaltyConfig: { ...DEFAULT_LOYALTY_CONFIG },
  };
}

export function getCatalogStorageKey(wsId, industryId) {
  return `fdl_master_catalogs_${wsId || 'demo'}_${industryId || 'core'}`;
}

export function loadWorkspaceCatalogs(wsId, industryId, workspace = {}) {
  const defaults = getDefaultCatalogs(industryId, workspace);
  try {
    const raw = localStorage.getItem(getCatalogStorageKey(wsId, industryId));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      productCategories: Array.isArray(parsed.productCategories) && parsed.productCategories.length ? parsed.productCategories : defaults.productCategories,
      units: Array.isArray(parsed.units) && parsed.units.length ? parsed.units : defaults.units,
      expenseCategories: Array.isArray(parsed.expenseCategories) && parsed.expenseCategories.length ? parsed.expenseCategories : defaults.expenseCategories,
      paymentAccounts: Array.isArray(parsed.paymentAccounts) && parsed.paymentAccounts.length ? parsed.paymentAccounts : defaults.paymentAccounts,
      incomeSources: Array.isArray(parsed.incomeSources) && parsed.incomeSources.length ? parsed.incomeSources : defaults.incomeSources,
      paymentMethods: Array.isArray(parsed.paymentMethods) && parsed.paymentMethods.length ? parsed.paymentMethods : defaults.paymentMethods,
      salesChannels: Array.isArray(parsed.salesChannels) && parsed.salesChannels.length ? parsed.salesChannels : defaults.salesChannels,
      warehouses: Array.isArray(parsed.warehouses) && parsed.warehouses.length ? parsed.warehouses : defaults.warehouses,
      zaloTemplates: Array.isArray(parsed.zaloTemplates) && parsed.zaloTemplates.length ? parsed.zaloTemplates : defaults.zaloTemplates,
      cashbookCategories: Array.isArray(parsed.cashbookCategories) && parsed.cashbookCategories.length ? parsed.cashbookCategories : defaults.cashbookCategories,
      customerGroups: Array.isArray(parsed.customerGroups) && parsed.customerGroups.length ? parsed.customerGroups : defaults.customerGroups,
      loyaltyConfig: parsed.loyaltyConfig && typeof parsed.loyaltyConfig === 'object' ? { ...defaults.loyaltyConfig, ...parsed.loyaltyConfig } : defaults.loyaltyConfig,
    };
  } catch {
    return defaults;
  }
}

export function saveWorkspaceCatalogs(wsId, industryId, catalogs) {
  try {
    localStorage.setItem(getCatalogStorageKey(wsId, industryId), JSON.stringify(catalogs));
  } catch {}
}
