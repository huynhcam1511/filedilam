import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDUSTRY_CATEGORIES_L1, getL2IndustriesByL1 } from '../src/services/industryPresets.js';
import { PLAN_PRICING, PLAN_LIMITS } from '../src/services/quota.js';
import { SEEDED_INDUSTRY_KEYS } from '../src/services/demoData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootOut = path.resolve(__dirname, '../../shared-catalog.js');

const seededSet = new Set(SEEDED_INDUSTRY_KEYS);

const CORE_MODULES = [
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
  { id: 'chat', group: 'Core 5 • Nhân sự & Hệ thống', name: 'Chat nội bộ & Trợ lý AI', subfeatures: ['Trợ lý tra cứu', 'Hỗ trợ 1-1'], active: true },
  { id: 'settings', group: 'Core 5 • Nhân sự & Hệ thống', name: 'Thiết lập Hub, SĐT+Gmail & Phân quyền', subfeatures: ['Logo & Chủ đề', 'Hybrid Auth', 'Khóa GPS & Nhật ký'], active: true },
];

const INDUSTRY_SPECIAL_FEATURES = {
  retail_fnb: { done: ['Định lượng BOM', 'Bàn/Khu vực'], plan: ['In tem dán ly', 'Màn hình bếp/bar'] },
  restaurant: { done: ['Định lượng BOM', 'Gọi món theo bàn'], plan: ['In phiếu chế biến bếp', 'Tách/Gộp bàn'] },
  central_kitchen: { done: ['BOM mẻ bánh', 'Chia chi nhánh'], plan: ['Lệnh sản xuất theo mẻ'] },
  grocery: { done: ['Quét mã vạch POS', 'Bán sỉ/lẻ'], plan: ['Cảnh báo cận HSD'] },
  fashion: { done: ['Đổi trả / Chiết khấu', 'Bán đa kênh'], plan: ['Quản lý Size & Màu'] },
  mom_baby: { done: ['Tích điểm & Công nợ', 'Combo set'], plan: ['Cảnh báo HSD sữa/bỉm'] },
  pharmacy: { done: ['Định lượng & Đơn vị', 'Bán theo toa'], plan: ['Quản lý Số lô & HSD'] },
  spa_salon: { done: ['Đặt lịch & Tiền cọc', 'Hoa hồng thợ'], plan: ['Thẻ liệu trình / Số buổi'] },
  wedding: { done: ['Đặt lịch & Tiền cọc', 'Hợp đồng gói'], plan: ['Phiếu thuê & Hẹn trả đồ'] },
  electronics: { done: ['Bảo hành & Công nợ', 'Đẩy ĐVVC'], plan: ['Quản lý IMEI / Serial', 'Phiếu sửa chữa'] },
  garage: { done: ['BOM phụ tùng', 'Đặt lịch bảo dưỡng'], plan: ['Phiếu nhận xe & Biển số'] },
  transport: { done: ['Quản lý Tuyến & Kiện', 'Đối soát COD'], plan: ['Bảng kê chuyến xe'] },
  construction: { done: ['Bán theo Bao/Cây/m³', 'Công nợ thầu'], plan: ['Giao hàng nhiều đợt'] },
  interior: { done: ['BOM vật tư gỗ', 'Đặt cọc thi công'], plan: ['Tiến độ hạng mục'] },
  rental: { done: ['Hóa đơn Phòng/Tháng', 'Tiền cọc'], plan: ['Chốt chỉ số Điện – Nước'] },
  seafood_fresh: { done: ['Bán cân ký linh hoạt', 'Công nợ sỉ'], plan: ['Cân điện tử trực tiếp'] },
  retail_general: { done: ['Đẩy ĐVVC & COD', 'Combo/Set'], plan: ['Đồng bộ đơn sàn TMĐT'] },
  textile_garment: { done: ['BOM vải & Phụ liệu', 'Đơn gia công'], plan: ['Theo dõi lô cắt & Size'] },
  flower_gift: { done: ['Đặt lịch giao hoa', 'BOM phụ liệu bó'], plan: ['Ảnh mẫu thành phẩm'] },
  beauty_cosmetics: { done: ['Tích điểm & Nhóm KH', 'Đẩy ĐVVC'], plan: ['Quản lý Số lô & HSD'] },
  medical_clinic: { done: ['Đặt lịch khám & Cọc', 'Kê đơn/Dịch vụ'], plan: ['Thẻ liệu trình', 'Hồ sơ tái khám'] },
  sports_fitness: { done: ['Đặt lịch sân/lớp', 'Thuê đồ'], plan: ['Thẻ hội viên & Số buổi'] },
  books_stationery: { done: ['Quét mã & Bán sỉ/lẻ', 'In ấn'], plan: ['Giá sỉ bậc thang'] },
  jewelry_watch: { done: ['Lưu độ/Ghi chú riêng', 'Tiền công'], plan: ['Quản lý Trọng lượng & Serial'] },
  pet_agri: { done: ['Đặt lịch Grooming', 'Bán bao/lẻ'], plan: ['Nhắc lịch tiêm phòng'] },
  equipment_rental: { done: ['Đặt lịch & Tiền cọc', 'Giá theo ngày/ca'], plan: ['Cảnh báo quá hạn trả'] },
  manufacturing_craft: { done: ['BOM nguyên liệu', 'Bán thành phẩm'], plan: ['Lệnh SX nhiều công đoạn'] },
  laundry_cleaning: { done: ['Tính giá theo Kg/Món'], plan: ['Dữ liệu mẫu riêng', 'Phiếu nhận – Hẹn trả'] },
  education_tutoring: { done: ['Đặt lịch lớp/học'], plan: ['Dữ liệu mẫu riêng', 'Thẻ số buổi / Khóa học'] },
};

const INDUSTRIES = INDUSTRY_CATEGORIES_L1.map((l1) => {
  const l2Items = getL2IndustriesByL1(l1.id);
  const hasDemoSeed = seededSet.has(l1.id);
  const spec = INDUSTRY_SPECIAL_FEATURES[l1.id] || { done: ['Bán hàng & Định lượng BOM'], plan: [] };

  // Computed version from actual capabilities (never hardcoded uniformly)
  const computedVersion = hasDemoSeed
    ? (spec.plan.length <= 1 ? 'v2.2.0' : 'v2.0.0')
    : 'v1.0.0';

  return {
    id: l1.id,
    indCode: l1.indCode,
    order: l1.order,
    name: l1.name,
    shortDesc: l1.shortDesc,
    version: computedVersion,
    unit: l1.unitDefault || 'Cái / Phần',
    hasDemoSeed,
    plusPrice: PLAN_PRICING.plus,
    proPrice: PLAN_PRICING.pro,
    fullPrice: PLAN_PRICING.pro * 12,
    stage: 'Sẵn sàng',
    active: true,
    businessTypes: ['commerce', 'production', 'service'],
    disabledModules: [],
    l2Names: l2Items.map((x) => x.name),
    doneFeatures: spec.done,
    planFeatures: spec.plan,
  };
});

const payload = {
  generatedAt: new Date().toISOString(),
  source: 'pos-app',
  coreVersion: 'v2.1.0',
  pricing: {
    free: { label: 'Miễn phí', price: PLAN_PRICING.free, maxProducts: PLAN_LIMITS.free.maxProducts, monthlyOrders: PLAN_LIMITS.free.monthlyOrders },
    go: { label: 'Cơ bản', price: PLAN_PRICING.go, maxProducts: PLAN_LIMITS.go.maxProducts, monthlyOrders: PLAN_LIMITS.go.monthlyOrders },
    plus: { label: 'Nâng cao', price: PLAN_PRICING.plus, maxProducts: PLAN_LIMITS.plus.maxProducts, monthlyOrders: PLAN_LIMITS.plus.monthlyOrders },
    pro: { label: 'Chuyên nghiệp', price: PLAN_PRICING.pro, maxProducts: PLAN_LIMITS.pro.maxProducts, monthlyOrders: PLAN_LIMITS.pro.monthlyOrders },
  },
  coreModules: CORE_MODULES,
  industries: INDUSTRIES,
  seededIndustryKeys: SEEDED_INDUSTRY_KEYS,
};

const banner = `/* AUTO-GENERATED FROM pos-app (SOURCE OF TRUTH) — DO NOT EDIT MANUALLY */\n`;
fs.writeFileSync(rootOut, `${banner}window.FILEDILAM_SHARED_CATALOG = ${JSON.stringify(payload, null, 2)};\n`, 'utf8');
console.log(`Synced ${INDUSTRIES.length} L1 (${INDUSTRIES.reduce((s, x) => s + x.l2Names.length, 0)} L2), ${CORE_MODULES.length} Core modules -> ${rootOut}`);
