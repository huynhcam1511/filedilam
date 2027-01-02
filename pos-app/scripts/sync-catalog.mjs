import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CORE_12_MODULES,
  INDUSTRY_CATEGORIES_L1,
  getL2IndustriesByL1,
  resolveIndustryPosFeatures,
} from '../src/services/industryPresets.js';
import { PLAN_PRICING, PLAN_LIMITS } from '../src/services/quota.js';
import { SEEDED_INDUSTRY_KEYS } from '../src/services/demoData.js';
import { VN_PROVINCES } from '../src/services/vnProvinces.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootOut = path.resolve(__dirname, '../../shared-catalog.js');
const pkgPath = path.resolve(__dirname, '../package.json');
const pkgJson = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const rawPkgVersion = String(pkgJson?.version || '2.1.1').trim();
const coreSemver = rawPkgVersion.startsWith('v') || rawPkgVersion.startsWith('V')
  ? `v${rawPkgVersion.slice(1)}`
  : `v${rawPkgVersion}`;
const appVersionOut = path.resolve(__dirname, '../src/services/appVersion.js');
fs.writeFileSync(
  appVersionOut,
  `/* AUTO-GENERATED FROM pos-app/package.json — DO NOT EDIT MANUALLY */\nexport const CORE_VERSION = ${JSON.stringify(coreSemver)};\n`,
  'utf8'
);

const seededSet = new Set(SEEDED_INDUSTRY_KEYS);

const srcRoot = path.resolve(__dirname, '../src');
const readSrcSafe = (relPath) => {
  try {
    return fs.readFileSync(path.join(srcRoot, relPath), 'utf8');
  } catch {
    return '';
  }
};
const quotaSrc = readSrcSafe('services/quota.js');
const posStoreSrc = readSrcSafe('services/posStore.js');
const sessionPkgSrc = readSrcSafe('services/sessionPackages.js');
const posPageSrc = readSrcSafe('pages/PosPage.jsx');
const kitchenTicketsSrc = readSrcSafe('services/kitchenTickets.js');
const kitchenPageSrc = readSrcSafe('pages/KitchenPage.jsx');
const receiptModalSrc = readSrcSafe('components/ReceiptModal.jsx');
const inventoryLotsSrc = readSrcSafe('services/inventoryLots.js');
const inventoryPageSrc = readSrcSafe('pages/InventoryPage.jsx');
const coreOpsSrc = readSrcSafe('pages/CoreOperationsPages.jsx');
const shippingExcelSrc = readSrcSafe('services/shippingExcel.js');
const ordersPageSrc = readSrcSafe('pages/OrdersPage.jsx');
const extraPagesSrc = readSrcSafe('pages/ExtraPages.jsx');
const cashbookPageSrc = readSrcSafe('pages/CashbookPage.jsx');
const dashboardPageSrc = readSrcSafe('pages/DashboardPage.jsx');
const bookingsPageSrc = readSrcSafe('pages/BookingsPage.jsx');
const modulesSrc = (() => {
  const modulesDir = path.join(srcRoot, 'modules');
  try {
    if (!fs.existsSync(modulesDir)) return '';
    return fs
      .readdirSync(modulesDir)
      .filter((f) => f.endsWith('.jsx') || f.endsWith('.js'))
      .sort()
      .map((f) => fs.readFileSync(path.join(modulesDir, f), 'utf8'))
      .join('\n');
  } catch {
    return '';
  }
})();
const pagesAndModulesSrc = `${posPageSrc}\n${ordersPageSrc}\n${inventoryPageSrc}\n${coreOpsSrc}\n${extraPagesSrc}\n${cashbookPageSrc}\n${bookingsPageSrc}\n${kitchenPageSrc}\n${modulesSrc}`;

const VERIFIED_CAPABILITY_BY_SLUG = {
  in_tach_tem_tung_ly_combo_50x30:
    quotaSrc.includes('expandOrderItemsToLabels') && quotaSrc.includes('50x30'),
  in_tem_ma_vach_tem_gia_50x30:
    quotaSrc.includes('expandOrderItemsToLabels') && quotaSrc.includes('50x30'),
  dong_bo_don_food_app_grab_shopee:
    posStoreSrc.includes('getFoodApp') || posStoreSrc.includes('foodApp'),
  dong_bo_don_san_tmdt_shopee_tiktok:
    shippingExcelSrc.includes('parseEcommerceOrdersExcel') &&
    ordersPageSrc.includes('parseEcommerceOrdersExcel'),
  the_lieu_trinh_hoi_vien:
    sessionPkgSrc.includes('applySessionCheckoutToPackages'),
  phieu_nhan_hen_tra:
    posPageSrc.includes('enableTicketFlow') || posPageSrc.includes('ticketStatus'),
  phieu_thue_dat_coc:
    posPageSrc.includes('enableTicketFlow') && posPageSrc.includes('depositAmount'),
  tach_gop_ban_phieu_bep:
    kitchenTicketsSrc.includes('splitOrderTableItems') &&
    kitchenTicketsSrc.includes('mergeOrderTables') &&
    kitchenTicketsSrc.includes('buildKitchenTicketPayload') &&
    posPageSrc.includes('splitOrderTableItems') &&
    receiptModalSrc.includes('kitchen_ticket'),
  man_hinh_bep_bar:
    kitchenPageSrc.includes('kitchenTickets') &&
    kitchenPageSrc.includes('kitchen_ticket') &&
    posPageSrc.includes('enableKitchenFlow'),
  quan_ly_so_lo_hsd:
    inventoryLotsSrc.includes('deductLotsFefo') &&
    inventoryLotsSrc.includes('addOrMergeLot') &&
    (inventoryPageSrc.includes('trackExpiry') || modulesSrc.includes('trackExpiry')) &&
    (coreOpsSrc.includes('expiryDate') || modulesSrc.includes('expiryDate')) &&
    posStoreSrc.includes('deductLotsFefo'),
  quan_ly_size_mau_bien_the:
    inventoryLotsSrc.includes('generateVariantMatrix') &&
    inventoryLotsSrc.includes('sumVariantStocks') &&
    (inventoryPageSrc.includes('generateVariantMatrix') || modulesSrc.includes('generateVariantMatrix')) &&
    posStoreSrc.includes('deductVariantStock') &&
    posPageSrc.includes('selectedVariantSize') &&
    posPageSrc.includes('selectedVariantColor'),
  ho_so_tai_kham_nhac_lich_hen:
    (extraPagesSrc.includes('nextFollowUpDate') || modulesSrc.includes('nextFollowUpDate')) &&
    posStoreSrc.includes('saveCustomerFollowUp') &&
    dashboardPageSrc.includes('dueFollowUpCustomers') &&
    (bookingsPageSrc.includes('prefillCustomer') || modulesSrc.includes('prefillCustomer')),
  imei_serial_bao_hanh:
    inventoryLotsSrc.includes('allocateSerials') &&
    inventoryLotsSrc.includes('restoreSerials') &&
    (inventoryPageSrc.includes('SerialWarrantyEditor') || modulesSrc.includes('SerialWarrantyEditor')) &&
    posPageSrc.includes('selectedSerialIds') &&
    (ordersPageSrc.includes('lookupWarrantyRecords') || modulesSrc.includes('lookupWarrantyRecords')) &&
    receiptModalSrc.includes('selectedSerials'),
  quan_ly_hop_dong_tien_do:
    (ordersPageSrc.includes('contractMilestones') || modulesSrc.includes('contractMilestones')) &&
    posPageSrc.includes('contractMilestones') &&
    posStoreSrc.includes('recordContractMilestonePayment') &&
    cashbookPageSrc.includes('contract_milestone'),
  lenh_san_xuat_theo_me_chia_cn:
    (coreOpsSrc.includes('MFG-') || modulesSrc.includes('MFG-')) &&
    (coreOpsSrc.includes('TRF-') || modulesSrc.includes('TRF-')) &&
    (inventoryPageSrc.includes('branchStocks') || modulesSrc.includes('branchStocks')) &&
    posStoreSrc.includes('createBranchTransferTransaction'),
  anh_mau_thanh_pham_thiep_chuc:
    posPageSrc.includes('sampleImageUrl') &&
    (ordersPageSrc.includes('sampleImageUrl') || modulesSrc.includes('sampleImageUrl')) &&
    receiptModalSrc.includes('giftCardNote'),
  diem_danh_check_in_the_hoi_vien:
    sessionPkgSrc.includes('recordSessionCheckIn') &&
    posStoreSrc.includes('checkInCustomerPackageTransaction') &&
    (extraPagesSrc.includes('handleOneTapCheckIn') || modulesSrc.includes('handleOneTapCheckIn')) &&
    posPageSrc.includes('handleInstantCheckInPackage'),
  giao_hang_nhieu_dot_bang_ke:
    (ordersPageSrc.includes('deliveryBatches') || modulesSrc.includes('deliveryBatches')) &&
    posStoreSrc.includes('recordOrderDeliveryBatch') &&
    shippingExcelSrc.includes('exportDeliveryBatchManifest'),
  chot_chi_so_dien_nuoc:
    posPageSrc.includes('utilityMeterReading') &&
    (ordersPageSrc.includes('electricStart') || modulesSrc.includes('electricStart')),
  bien_so_xe_nhac_bao_duong:
    (extraPagesSrc.includes('vehiclePlate') || modulesSrc.includes('vehiclePlate')) &&
    posPageSrc.includes('vehiclePlate'),
  nhac_lich_lay_do_giat_theo_can:
    posPageSrc.includes('laundryWeightKg') &&
    (ordersPageSrc.includes('laundryWeightKg') || modulesSrc.includes('laundryWeightKg')),
  bang_ke_chuyen_xe:
    (ordersPageSrc.includes('TRP-') || modulesSrc.includes('TRP-')) &&
    cashbookPageSrc.includes('tripManifestId'),
  quan_ly_trong_luong_tuoi_vang:
    (inventoryPageSrc.includes('goldPurity') || modulesSrc.includes('goldPurity')) &&
    receiptModalSrc.includes('goldWeightChi'),
  can_dien_tu_ma_vach_can_ky:
    pagesAndModulesSrc.includes('weight_pricing') && modulesSrc.includes('weightNetQty'),
};

const REQUIRED_ONBOARDING_CAPS = {
  retail_fnb: ['in_tach_tem_tung_ly_combo_50x30', 'dong_bo_don_food_app_grab_shopee', 'man_hinh_bep_bar'],
  restaurant: ['tach_gop_ban_phieu_bep', 'dong_bo_don_food_app_grab_shopee', 'man_hinh_bep_bar'],
  central_kitchen: ['quan_ly_so_lo_hsd', 'in_tach_tem_tung_ly_combo_50x30'],
  retail_general: ['dong_bo_don_san_tmdt_shopee_tiktok', 'in_tem_ma_vach_tem_gia_50x30'],
  spa_salon: ['the_lieu_trinh_hoi_vien'],
  medical_clinic: ['the_lieu_trinh_hoi_vien'],
  wedding: ['phieu_nhan_hen_tra', 'phieu_thue_dat_coc'],
  equipment_rental: ['phieu_nhan_hen_tra', 'phieu_thue_dat_coc'],
  sports_fitness: ['the_lieu_trinh_hoi_vien'],
  education_tutoring: ['the_lieu_trinh_hoi_vien'],
  books_stationery: ['in_tem_ma_vach_tem_gia_50x30', 'dong_bo_don_san_tmdt_shopee_tiktok'],
  laundry_cleaning: ['phieu_nhan_hen_tra'],
  pharmacy: ['quan_ly_so_lo_hsd', 'in_tem_ma_vach_tem_gia_50x30', 'ho_so_tai_kham_nhac_lich_hen'],
  fashion: ['quan_ly_size_mau_bien_the', 'dong_bo_don_san_tmdt_shopee_tiktok', 'in_tem_ma_vach_tem_gia_50x30', 'lenh_san_xuat_theo_me_chia_cn'],
  electronics: ['imei_serial_bao_hanh'],
  jewelry_watch: ['imei_serial_bao_hanh', 'quan_ly_trong_luong_tuoi_vang'],
  rental: ['phieu_thue_dat_coc', 'chot_chi_so_dien_nuoc'],
  transport: ['bang_ke_chuyen_xe', 'giao_hang_nhieu_dot_bang_ke'],
  garage: ['bien_so_xe_nhac_bao_duong', 'ho_so_tai_kham_nhac_lich_hen'],
  construction: ['quan_ly_hop_dong_tien_do', 'giao_hang_nhieu_dot_bang_ke'],
  interior: ['quan_ly_hop_dong_tien_do', 'anh_mau_thanh_pham_thiep_chuc'],
  flower_gift: ['anh_mau_thanh_pham_thiep_chuc', 'lenh_san_xuat_theo_me_chia_cn'],
  textile_garment: ['quan_ly_size_mau_bien_the', 'lenh_san_xuat_theo_me_chia_cn'],
  manufacturing_craft: ['lenh_san_xuat_theo_me_chia_cn', 'quan_ly_hop_dong_tien_do'],
  grocery: ['quan_ly_so_lo_hsd', 'lenh_san_xuat_theo_me_chia_cn'],
  seafood_fresh: ['quan_ly_so_lo_hsd', 'giao_hang_nhieu_dot_bang_ke'],
  beauty_cosmetics: ['quan_ly_so_lo_hsd', 'dong_bo_don_san_tmdt_shopee_tiktok', 'ho_so_tai_kham_nhac_lich_hen'],
  mom_baby: ['quan_ly_so_lo_hsd', 'dong_bo_don_san_tmdt_shopee_tiktok', 'ho_so_tai_kham_nhac_lich_hen'],
  pet_agri: ['quan_ly_so_lo_hsd', 'ho_so_tai_kham_nhac_lich_hen'],
};

const CORE_BASE_MODULES = [
  { id: 'dashboard', group: 'Core 1 • Tổng quan & Báo cáo', name: 'Trang chủ & Việc hôm nay', subfeatures: ['4 biểu đồ ECharts', 'Lọc 4 kỳ', 'Khởi tạo nhanh'], active: true },
  { id: 'report', group: 'Core 1 • Tổng quan & Báo cáo', name: '6 Báo cáo chuyên sâu', subfeatures: ['Doanh thu & Mặt hàng', 'Kho XNT & P&L', 'Khuyến mãi & NV'], active: true },
  { id: 'pos', group: 'Core 2 • Bán hàng & Ca', name: 'Quầy Thu tiền (POS) & VietQR', subfeatures: ['Chạm 0s', 'Tìm viết tắt', 'Giữ đơn', 'Thanh toán 2 bước'], active: true },
  { id: 'orders', group: 'Core 2 • Bán hàng & Ca', name: 'Hóa đơn, In K58/K80/A4 & ĐVVC', subfeatures: ['3 mẫu bill nhiệt', 'Đẩy ĐVVC', 'Hoàn kho khi hủy'], active: true },
  { id: 'shifts', group: 'Core 2 • Bán hàng & Ca', name: 'Mở / Đóng Ca & Bàn giao két', subfeatures: ['Kiểm két SHF-', 'Chênh lệch ca'], active: true },
  { id: 'bookings', group: 'Core 2 • Bán hàng & Ca', name: 'Đặt lịch hẹn & Tiền cọc', subfeatures: ['Lịch hẹn BOK-', 'Cọc trước & Nhắc lịch'], active: true },
  { id: 'promotions', group: 'Core 2 • Bán hàng & Ca', name: 'Khuyến mãi & Mã giảm giá', subfeatures: ['Giảm % / Tiền mặt', 'Tự áp dụng POS'], active: true },
  { id: 'inventory', group: 'Core 3 • Kho, Sản xuất & BOM', name: 'Sản phẩm & Combo', subfeatures: ['Tồn kho & Danh mục', 'Nhóm lựa chọn / Combo'], active: true },
  { id: 'stock_in', group: 'Core 3 • Kho, Sản xuất & BOM', name: 'Nhập – Xuất – Kiểm kho & NCC', subfeatures: ['Phiếu nhập STK-', 'Giá vốn bình quân', 'Công nợ NCC'], active: true },
  { id: 'materials', group: 'Core 3 • Kho, Sản xuất & BOM', name: 'Nguyên vật liệu & Nhập NVL', subfeatures: ['Kho MAT-', 'Cảnh báo sắp hết'], active: true },
  { id: 'production', group: 'Core 3 • Kho, Sản xuất & BOM', name: 'Công thức (BOM) & Lệnh sản xuất', subfeatures: ['Trừ NVL tự động', 'Bán thành phẩm SEM-'], active: true },
  { id: 'cashbook', group: 'Core 4 • Tài chính & Khách hàng', name: 'Sổ Thu – Chi & Loại phiếu', subfeatures: ['Thu/Chi TXN-', 'Loại phiếu P&L'], active: true },
  { id: 'expenses', group: 'Core 4 • Tài chính & Khách hàng', name: 'Chi phí định kỳ & Cố định', subfeatures: ['Mặt bằng / Điện nước', 'Theo dõi định kỳ'], active: true },
  { id: 'customers', group: 'Core 4 • Tài chính & Khách hàng', name: 'Khách hàng, Công nợ & Tích điểm', subfeatures: ['Công nợ DEB-', 'Nhóm KH chiết khấu', 'Tích/Đổi điểm POS'], active: true },
  { id: 'hr_staff', group: 'Core 5 • Nhân sự & Hệ thống', name: 'Nhân viên & Lịch ca', subfeatures: ['Hồ sơ EMP-', 'Xếp lịch ca'], active: true },
  { id: 'hr_payroll', group: 'Core 5 • Nhân sự & Hệ thống', name: 'Chấm công & Bảng lương', subfeatures: ['Chấm công GPS', 'OT & Chốt lương'], active: true },
  { id: 'chat', group: 'Core 5 • Nhân sự & Hệ thống', name: 'Chat & Trợ lý AI', subfeatures: ['Tra cứu số liệu shop', 'Hỏi đáp nghiệp vụ'], active: true },
  { id: 'support_tickets', group: 'Core 5 • Nhân sự & Hệ thống', name: 'Hỗ trợ Ticket 2 chiều (CSKH)', subfeatures: ['Gửi kèm ngữ cảnh shop', 'Nhắn real-time với /admin'], active: true },
  { id: 'settings', group: 'Core 5 • Nhân sự & Hệ thống', name: 'Thiết lập cửa hàng (Logo, Màu thương hiệu, Máy in, ĐVVC, Chi nhánh, GPS)', subfeatures: ['Logo & Chủ đề 3 màu', 'Máy in & ĐVVC 2 chiều', 'Đa Chi nhánh & Khoá GPS'], active: true },
  { id: 'subscription_billing', group: 'Core 5 • Nhân sự & Hệ thống', name: 'Quản lý Gói dịch vụ & Thanh toán VietQR', subfeatures: ['4 gói 0đ–99k', 'Tặng tháng 2 tầng', 'Gia hạn 1 chạm VietQR'], active: true },
  { id: 'account_rbac', group: 'Core 5 • Nhân sự & Hệ thống', name: 'Tài khoản & Ma trận Phân quyền', subfeatures: ['Hybrid Auth SĐT+Gmail', 'Single Active Session', 'Phân quyền & Nhật ký LOG-'], active: true },
];

const INDUSTRY_SPECIAL_FEATURES = {
  retail_fnb: [
    { name: 'In tách tem từng ly (Combo 50x30)', status: 'done' },
    { name: 'Đồng bộ đơn Food App (Grab/Shopee)', status: 'done' },
    { name: 'Màn hình bếp / Bar', status: 'done' },
  ],
  restaurant: [
    { name: 'Tách / Gộp bàn & Phiếu bếp', status: 'done' },
    { name: 'Đồng bộ đơn Food App (Grab/Shopee)', status: 'done' },
    { name: 'Màn hình bếp / Bar', status: 'done' },
  ],
  central_kitchen: [
    { name: 'Lệnh sản xuất theo mẻ & Chia CN', status: 'done' },
    { name: 'Quản lý Số lô & HSD', status: 'done' },
    { name: 'In tách tem từng ly (Combo 50x30)', status: 'done' },
  ],
  grocery: [
    { name: 'Quản lý Số lô & HSD', status: 'done' },
    { name: 'Cân điện tử & Mã vạch cân ký', status: 'plan' },
  ],
  seafood_fresh: [
    { name: 'Cân điện tử & Mã vạch cân ký', status: 'plan' },
    { name: 'Quản lý Số lô & HSD', status: 'done' },
  ],
  retail_general: [
    { name: 'Đồng bộ đơn Sàn TMĐT (Shopee/TikTok)', status: 'done' },
    { name: 'In tem mã vạch & Tem giá (50x30)', status: 'done' },
  ],
  fashion: [
    { name: 'Quản lý Size / Màu & Biến thể', status: 'done' },
    { name: 'Đồng bộ đơn Sàn TMĐT (Shopee/TikTok)', status: 'done' },
    { name: 'In tem mã vạch & Tem giá (50x30)', status: 'done' },
  ],
  beauty_cosmetics: [
    { name: 'Quản lý Số lô & HSD', status: 'done' },
    { name: 'Đồng bộ đơn Sàn TMĐT (Shopee/TikTok)', status: 'done' },
  ],
  mom_baby: [
    { name: 'Quản lý Số lô & HSD', status: 'done' },
    { name: 'Đồng bộ đơn Sàn TMĐT (Shopee/TikTok)', status: 'done' },
  ],
  pharmacy: [
    { name: 'Quản lý Số lô & HSD', status: 'done' },
    { name: 'In tem mã vạch & Tem giá (50x30)', status: 'done' },
  ],
  medical_clinic: [
    { name: 'Hồ sơ tái khám / Nhắc lịch hẹn', status: 'done' },
  ],
  spa_salon: [
    { name: 'Hồ sơ tái khám / Nhắc lịch hẹn', status: 'done' },
  ],
  wedding: [
    { name: 'Phiếu thuê & Đặt cọc', status: 'done' },
    { name: 'Quản lý Hợp đồng & Tiến độ', status: 'done' },
    { name: 'Ảnh mẫu thành phẩm & Thiệp chúc', status: 'done' },
  ],
  flower_gift: [
    { name: 'Ảnh mẫu thành phẩm & Thiệp chúc', status: 'done' },
    { name: 'Lệnh sản xuất theo mẻ & Chia CN', status: 'done' },
  ],
  electronics: [
    { name: 'IMEI / Serial & Bảo hành', status: 'done' },
  ],
  garage: [
    { name: 'Biển số xe & Nhắc bảo dưỡng', status: 'done' },
    { name: 'Hồ sơ tái khám / Nhắc lịch hẹn', status: 'done' },
  ],
  transport: [
    { name: 'Bảng kê chuyến xe', status: 'done' },
    { name: 'Giao hàng nhiều đợt & Bảng kê', status: 'done' },
  ],
  construction: [
    { name: 'Quản lý Hợp đồng & Tiến độ', status: 'done' },
    { name: 'Giao hàng nhiều đợt & Bảng kê', status: 'done' },
  ],
  interior: [
    { name: 'Quản lý Hợp đồng & Tiến độ', status: 'done' },
    { name: 'Ảnh mẫu thành phẩm & Thiệp chúc', status: 'done' },
  ],
  rental: [
    { name: 'Phiếu thuê & Đặt cọc', status: 'done' },
    { name: 'Chốt chỉ số Điện – Nước', status: 'done' },
  ],
  equipment_rental: [
    { name: 'Phiếu thuê & Đặt cọc', status: 'done' },
    { name: 'IMEI / Serial & Bảo hành', status: 'done' },
  ],
  sports_fitness: [
    { name: 'Điểm danh & Check-in Thẻ hội viên', status: 'done' },
  ],
  books_stationery: [
    { name: 'In tem mã vạch & Tem giá (50x30)', status: 'done' },
    { name: 'Đồng bộ đơn Sàn TMĐT (Shopee/TikTok)', status: 'done' },
  ],
  jewelry_watch: [
    { name: 'IMEI / Serial & Bảo hành', status: 'done' },
    { name: 'Quản lý Trọng lượng & Tuổi vàng', status: 'done' },
  ],
  pet_agri: [
    { name: 'Hồ sơ tái khám / Nhắc lịch hẹn', status: 'done' },
    { name: 'Quản lý Số lô & HSD', status: 'done' },
  ],
  textile_garment: [
    { name: 'Quản lý Size / Màu & Biến thể', status: 'done' },
    { name: 'Lệnh sản xuất theo mẻ & Chia CN', status: 'done' },
  ],
  manufacturing_craft: [
    { name: 'Lệnh sản xuất theo mẻ & Chia CN', status: 'done' },
    { name: 'Quản lý Hợp đồng & Tiến độ', status: 'done' },
  ],
  laundry_cleaning: [
    { name: 'Nhắc lịch lấy đồ & Giặt theo cân', status: 'done' },
  ],
  education_tutoring: [
    { name: 'Điểm danh & Check-in Thẻ hội viên', status: 'done' },
    { name: 'Quản lý Hợp đồng & Tiến độ', status: 'done' },
  ],
};

function slugifyToggle(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const CORE_BASE_BY_ID = new Map(CORE_BASE_MODULES.map((m) => [m.id, m]));

const INDUSTRIES = INDUSTRY_CATEGORIES_L1.map((l1) => {
  const l2Items = getL2IndustriesByL1(l1.id);
  const hasDemoSeed = seededSet.has(l1.id);

  // Auto-collect industry-specific Core toggles from L1 flags + INDUSTRY_SPECIAL_FEATURES
  const toggleMap = new Map();
  const registerToggle = (name, status = 'plan', customId = '') => {
    const cleanName = String(name || '').trim();
    if (!cleanName) return;
    const id = String(customId || '').trim() || slugifyToggle(cleanName);
    const isCodeVerified = Boolean(VERIFIED_CAPABILITY_BY_SLUG[id]);
    const normalizedStatus = status === 'done' && isCodeVerified ? 'done' : 'plan';
    const existing = toggleMap.get(id);
    if (!existing) {
      toggleMap.set(id, { id, moduleId: `toggle_${id}`, name: cleanName, status: normalizedStatus });
    } else if (normalizedStatus === 'done') {
      existing.status = 'done';
    }
  };

  if (l1.enableSessionPackages) {
    registerToggle('Thẻ liệu trình & Hội viên', 'done');
  }
  if (l1.enableTicketFlow) {
    registerToggle('Phiếu nhận – Hẹn trả', 'done');
  }
  if (Array.isArray(l1.featureToggles)) {
    l1.featureToggles.forEach((item) => {
      if (typeof item === 'string') {
        registerToggle(item, 'plan');
      } else if (item && item.name) {
        registerToggle(item.name, item.status || 'plan', item.id || '');
      }
    });
  }
  const mappedSpecials = INDUSTRY_SPECIAL_FEATURES[l1.id] || [];
  mappedSpecials.forEach((item) => {
    if (typeof item === 'string') {
      registerToggle(item, 'plan');
    } else if (item && item.name) {
      registerToggle(item.name, item.status || 'plan', item.id || '');
    }
  });

  const featureToggles = Array.from(toggleMap.values());
  const coreRecords = [
    { moduleId: 'pos', name: l1.posLabel || CORE_BASE_BY_ID.get('pos')?.name || 'Quầy Thu tiền (POS) & VietQR', status: 'done', kind: 'core' },
    { moduleId: 'orders', name: l1.ordersLabel || CORE_BASE_BY_ID.get('orders')?.name || 'Hóa đơn, In K58/K80/A4 & ĐVVC', status: 'done', kind: 'core' },
    { moduleId: 'inventory', name: l1.inventoryLabel || CORE_BASE_BY_ID.get('inventory')?.name || 'Sản phẩm & Combo', status: 'done', kind: 'core' },
    { moduleId: 'production', name: l1.recipeLabel || CORE_BASE_BY_ID.get('production')?.name || 'Công thức (BOM) & Lệnh sản xuất', status: 'done', kind: 'core' },
    { moduleId: 'stock_in', name: l1.stockInLabel || CORE_BASE_BY_ID.get('stock_in')?.name || 'Nhập – Xuất – Kiểm kho & NCC', status: 'done', kind: 'core' },
    { moduleId: 'cashbook', name: l1.cashbookLabel || CORE_BASE_BY_ID.get('cashbook')?.name || 'Sổ Thu – Chi & Loại phiếu', status: 'done', kind: 'core' },
    { moduleId: 'customers', name: l1.customersLabel || CORE_BASE_BY_ID.get('customers')?.name || 'Khách hàng, Công nợ & Tích điểm', status: 'done', kind: 'core' },
    { moduleId: 'shifts', name: l1.shiftsLabel || CORE_BASE_BY_ID.get('shifts')?.name || 'Mở / Đóng Ca & Bàn giao két', status: 'done', kind: 'core' },
  ];
  if (l1.enableSessionPackages || l1.enableTicketFlow) {
    coreRecords.push({
      moduleId: 'bookings',
      name: CORE_BASE_BY_ID.get('bookings')?.name || 'Đặt lịch hẹn & Tiền cọc',
      status: 'done',
      kind: 'core',
    });
  }
  coreRecords.push({
    moduleId: 'hr_staff',
    name: CORE_BASE_BY_ID.get('hr_staff')?.name || 'Nhân viên & Lịch ca',
    status: 'done',
    kind: 'core',
  });

  const toggleRecords = featureToggles.map((t) => ({
    moduleId: t.moduleId,
    name: t.name,
    status: t.status,
    kind: 'toggle',
  }));
  const seedRecord = {
    moduleId: `seed_${l1.id}`,
    name: hasDemoSeed ? 'Bộ dữ liệu mẫu 8 Core theo ngành' : 'Dữ liệu mẫu riêng theo ngành',
    status: hasDemoSeed ? 'done' : 'plan',
    kind: 'seed',
  };

  const featureRecords = [...coreRecords, ...toggleRecords, seedRecord];
  const doneFeatures = featureRecords.filter((r) => r.status === 'done').map((r) => r.name);
  const planFeatures = featureRecords.filter((r) => r.status === 'plan').map((r) => r.name);

  const resolveTogglePortalLocation = (rec) => {
    const label = String(rec?.name || '').toLowerCase();
    if (/in tách tem|in tem mã vạch/.test(label)) {
      return { portal: 'pos', location: 'In tem' };
    }
    if (/food app/.test(label)) {
      return { portal: 'pos', location: 'Bán hàng' };
    }
    if (/bếp|bar|tách \/ gộp bàn/.test(label)) {
      return { portal: 'pos', location: 'Bàn / Bếp' };
    }
    if (/phiếu nhận|phiếu thuê|cân điện tử/.test(label)) {
      return { portal: 'pos', location: 'Quầy POS' };
    }
    if (/sàn tmđt|shopee\/tiktok|chuyến xe|giao hàng nhiều đợt/.test(label)) {
      return { portal: 'pos', location: 'Đơn giao' };
    }
    if (/size|màu|biến thể|ảnh mẫu|thiệp chúc/.test(label)) {
      return { portal: 'manager', location: 'Hàng hóa' };
    }
    if (/số lô|hsd|lệnh sản xuất|imei|serial/.test(label)) {
      return { portal: 'manager', location: 'Kho hàng' };
    }
    if (/hợp đồng|tiến độ|điện – nước|điện - nước/.test(label)) {
      return { portal: 'manager', location: 'Tài chính' };
    }
    return { portal: 'manager', location: 'Khách hàng' };
  };

  const managerItems = [];
  const posItems = [];
  toggleRecords.forEach((rec) => {
    const loc = resolveTogglePortalLocation(rec);
    const entry = {
      moduleId: rec.moduleId,
      name: rec.name,
      status: rec.status,
      kind: 'toggle',
      portal: loc.portal,
      location: loc.location,
    };
    if (loc.portal === 'pos') posItems.push(entry);
    else managerItems.push(entry);
  });

  const sidebarGroups = [];
  if (managerItems.length) {
    sidebarGroups.push({ groupId: 'manager', groupName: '', portal: 'manager', items: managerItems });
  }
  if (posItems.length) {
    sidebarGroups.push({ groupId: 'pos', groupName: '', portal: 'pos', items: posItems });
  }

  const doneTogglesCount = featureToggles.filter((t) => t.status === 'done').length;
  const planTogglesCount = featureToggles.filter((t) => t.status === 'plan').length;

  // Computed version from actual capabilities (never hardcoded uniformly)
  const computedVersion = !hasDemoSeed
    ? 'v1.0.0'
    : (planTogglesCount === 0 ? 'v2.2.0' : (doneTogglesCount >= 2 ? 'v2.1.0' : 'v2.0.0'));

  // VII.4: Default readyForOnboarding to false across all 29 L1 industries (explicitly opened via /admin matrix)
  const readyForOnboarding = false;
  const resolvedPosFeatures = resolveIndustryPosFeatures(l1, null);

  return {
    id: l1.id,
    indCode: l1.indCode,
    order: l1.order,
    name: l1.name,
    shortDesc: l1.shortDesc,
    version: computedVersion,
    unit: l1.unitDefault || 'Cái / Phần',
    hasDemoSeed,
    readyForOnboarding,
    posFeatures: { ...resolvedPosFeatures.posFeatures },
    tableModeLabel: resolvedPosFeatures.tableModeLabel || 'Theo bàn',
    plusPrice: PLAN_PRICING.plus,
    proPrice: PLAN_PRICING.pro,
    fullPrice: PLAN_PRICING.pro * 12,
    stage: 'Sẵn sàng',
    active: true,
    businessTypes: ['commerce', 'production', 'service'],
    disabledModules: [],
    modules: Array.isArray(l1.modules) ? [...l1.modules] : [],
    moduleLabels: l1.moduleLabels && typeof l1.moduleLabels === 'object' ? { ...l1.moduleLabels } : {},
    l2Names: l2Items.map((x) => x.name),
    l2Items: l2Items.map((x) => ({
      id: x.id,
      name: x.name,
      keywords: x.keywords || '',
      unitDefault: x.unitDefault || l1.unitDefault || '',
    })),
    doneFeatures,
    planFeatures,
    featureToggles,
    featureRecords,
    sidebarGroups,
  };
});

function buildAutoAbsorbedCoreModules(industries) {
  const absorbedMap = new Map();
  (Array.isArray(industries) ? industries : []).forEach((ind) => {
    const toggles = Array.isArray(ind.featureToggles) ? ind.featureToggles : [];
    toggles.forEach((t) => {
      const slug = t.id || slugifyToggle(t.name);
      if (!slug) return;
      let entry = absorbedMap.get(slug);
      if (!entry) {
        entry = {
          slug,
          name: t.name,
          statuses: [],
          indRefs: new Map(),
        };
        absorbedMap.set(slug, entry);
      }
      entry.statuses.push(t.status === 'done' ? 'done' : 'plan');
      if (ind.indCode && !entry.indRefs.has(ind.indCode)) {
        entry.indRefs.set(ind.indCode, { indCode: ind.indCode, name: ind.name });
      }
    });
  });

  const modules = Array.from(absorbedMap.values()).map((entry) => {
    const isDone = entry.statuses.length > 0 && entry.statuses.every((s) => s === 'done');
    const sharedIndNames = Array.from(entry.indRefs.values());
    const sharedIndCodes = sharedIndNames.map((x) => x.indCode);
    return {
      id: `toggle_${entry.slug}`,
      group: 'Core 6 • Module Công tắc (Hút từ IND)',
      name: entry.name,
      subfeatures: sharedIndCodes,
      active: isDone,
      isAutoAbsorbed: true,
      statusLabel: isDone ? 'Đã có trong Core' : 'Đang chuẩn hóa Core',
      sharedIndCodes,
      sharedIndNames,
    };
  });

  return modules.sort((a, b) => Number(b.active) - Number(a.active));
}

const AUTO_ABSORBED_MODULES = buildAutoAbsorbedCoreModules(INDUSTRIES);
const CORE_MODULES = [...CORE_BASE_MODULES, ...AUTO_ABSORBED_MODULES];

const payload = {
  generatedAt: new Date().toISOString(),
  source: 'pos-app',
  coreVersion: coreSemver,
  pricing: {
    free: { label: 'Miễn phí', price: PLAN_PRICING.free, maxProducts: PLAN_LIMITS.free.maxProducts, monthlyOrders: PLAN_LIMITS.free.monthlyOrders },
    go: { label: 'Cơ bản', price: PLAN_PRICING.go, maxProducts: PLAN_LIMITS.go.maxProducts, monthlyOrders: PLAN_LIMITS.go.monthlyOrders },
    plus: { label: 'Nâng cao', price: PLAN_PRICING.plus, maxProducts: PLAN_LIMITS.plus.maxProducts, monthlyOrders: PLAN_LIMITS.plus.monthlyOrders },
    pro: { label: 'Chuyên nghiệp', price: PLAN_PRICING.pro, maxProducts: PLAN_LIMITS.pro.maxProducts, monthlyOrders: PLAN_LIMITS.pro.monthlyOrders },
  },
  coreModules: CORE_MODULES,
  core12Modules: CORE_12_MODULES.map((m) => ({ ...m })),
  autoAbsorbedSummary: {
    totalToggles: AUTO_ABSORBED_MODULES.length,
    doneCount: AUTO_ABSORBED_MODULES.filter((m) => m.active).length,
    planCount: AUTO_ABSORBED_MODULES.filter((m) => !m.active).length,
    toggleIds: AUTO_ABSORBED_MODULES.map((m) => m.id),
  },
  industries: INDUSTRIES,
  seededIndustryKeys: SEEDED_INDUSTRY_KEYS,
  provinces: VN_PROVINCES,
};

const banner = `/* AUTO-GENERATED FROM pos-app (SOURCE OF TRUTH) — DO NOT EDIT MANUALLY */\n`;
fs.writeFileSync(rootOut, `${banner}window.FILEDILAM_SHARED_CATALOG = ${JSON.stringify(payload, null, 2)};\n`, 'utf8');
console.log(`Synced ${INDUSTRIES.length} L1 (${INDUSTRIES.reduce((s, x) => s + x.l2Names.length, 0)} L2), ${CORE_BASE_MODULES.length} Base + ${AUTO_ABSORBED_MODULES.length} Auto-Absorbed = ${CORE_MODULES.length} Core modules -> ${rootOut}`);
