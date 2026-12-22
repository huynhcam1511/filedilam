/**
 * ============================================================================
 * FILE ĐI LÀM — DÒNG GOOGLE SHEETS THUẦN (WORKBOOK TƯƠNG TÁC DÙNG CHUNG)
 * SẢN PHẨM: KẾ HOẠCH SẢN XUẤT & TIẾN ĐỘ XƯỞNG SME (GANTT & BOM)
 * ============================================================================
 * HƯỚNG DẪN DỰNG FILE BÀN GIAO (CHẠY 1 LẦN DUY NHẤT):
 * 1. Tạo 1 Google Sheet mới trong Google Drive (02_BAN_NHAP_DEV).
 * 2. Mở Tiện ích mở rộng -> Apps Script -> Dán toàn bộ file này vào và bấm Lưu.
 * 3. Chọn hàm `buildKeHoachSanXuat` ở thanh trên -> bấm ▶ Chạy.
 * 4. Sau khi dựng xong 6 tab chuẩn, có thể xóa code hoặc giữ nguyên (không có
 *    onOpen/menu thừa), chuyển sang 01_BAN_CHINH_THUC_BAN_KHACH lấy link /copy.
 *
 * Chuẩn FILE ĐI LÀM:
 * - File dùng chung theo Tab (không màn đăng nhập):
 *   + Chủ xưởng: Dashboard (KPI, Chi phí mua NVL thiếu, 6 Biểu đồ trực quan).
 *   + Quản lý / Thủ kho: Ke_Hoach_SX (Gantt 30 ngày) & Dinh_Muc_BOM (Dự trù).
 *   + Nhân viên / Tổ trưởng: Nhat_Ky_San_Luong (nhập cuối ca 3-5 ô có Dropdown).
 * - Nạp sẵn 50 Lệnh sản xuất, 85 dòng Nhật ký OK/NG, 28 dòng BOM, 15 NVL, 10 SKU.
 * - 100% công thức Google Sheets thuần + setSpreadsheetLocale('en_US'), khách /copy
 *   dùng ngay KHÔNG cần ủy quyền Apps Script.
 */

const APP_TITLE = 'KẾ HOẠCH SẢN XUẤT & TIẾN ĐỘ XƯỞNG SME (GANTT & BOM) v1.0 — FILE ĐI LÀM';

const TABS = {
  DASHBOARD: 'Dashboard',
  KE_HOACH: 'Ke_Hoach_SX',
  BOM: 'Dinh_Muc_BOM',
  NHAT_KY: 'Nhat_Ky_San_Luong',
  DANH_MUC: 'Danh_Muc_Kho_NVL',
  HDSD: 'HDSD'
};

const PALETTE = {
  MINT: '#059669',
  MINT_LIGHT: '#ECFDF5',
  MINT_MID: '#34D399',
  MINT_DARK: '#065F46',
  SLATE_DARK: '#0F172A',
  SLATE_TEXT: '#334155',
  SLATE_MUTED: '#64748B',
  SLATE_BG: '#F8FAFC',
  SLATE_ALT: '#F1F5F9',
  BORDER: '#E2E8F0',
  BORDER_DARK: '#CBD5E1',
  RED: '#EF4444',
  RED_BG: '#FEF2F2',
  AMBER: '#F59E0B',
  AMBER_BG: '#FFFBEB',
  WHITE: '#FFFFFF'
};

/**
 * Hàm chính dựng toàn bộ Workbook Kế hoạch Sản xuất (6 tab + 50 LSX + 85 Nhật ký + 6 Biểu đồ)
 */
function buildKeHoachSanXuat() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Không tìm thấy Spreadsheet đang mở.');

  // Tự động đồng bộ tên file chuẩn FILE ĐI LÀM & chuẩn hóa locale en_US
  const currentName = ss.getName();
  if (currentName !== APP_TITLE && !currentName.startsWith('Bản sao của')) {
    ss.rename(APP_TITLE);
  }
  ss.setSpreadsheetLocale('en_US');

  const tabOrder = [
    TABS.DASHBOARD,
    TABS.KE_HOACH,
    TABS.BOM,
    TABS.NHAT_KY,
    TABS.DANH_MUC,
    TABS.HDSD
  ];

  const existingSheets = ss.getSheets();
  const sheetsMap = {};

  tabOrder.forEach((name, idx) => {
    let sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name, idx);
    } else {
      sh.clear();
      sh.clearConditionalFormatRules();
      if (sh.getFilter()) sh.getFilter().remove();
      sh.getCharts().forEach(c => sh.removeChart(c));
    }
    sheetsMap[name] = sh;
  });

  existingSheets.forEach(s => {
    if (tabOrder.indexOf(s.getName()) === -1) {
      ss.deleteSheet(s);
    }
  });

  tabOrder.forEach((name, idx) => {
    ss.setActiveSheet(sheetsMap[name]);
    ss.moveActiveSheet(idx + 1);
  });

  // Dựng từng tab theo thứ tự phụ thuộc dữ liệu
  buildTabDanhMuc_(sheetsMap[TABS.DANH_MUC]);
  const sampleOrders = buildTabKeHoach_(sheetsMap[TABS.KE_HOACH], sheetsMap[TABS.DANH_MUC]);
  buildTabNhatKy_(sheetsMap[TABS.NHAT_KY], sheetsMap[TABS.KE_HOACH], sheetsMap[TABS.DANH_MUC], sampleOrders);
  buildTabBom_(sheetsMap[TABS.BOM], sheetsMap[TABS.DANH_MUC]);
  buildTabDashboard_(sheetsMap[TABS.DASHBOARD], sheetsMap[TABS.KE_HOACH], sheetsMap[TABS.BOM]);
  buildTabHdsd_(sheetsMap[TABS.HDSD]);

  ss.setActiveSheet(sheetsMap[TABS.DASHBOARD]);
  SpreadsheetApp.flush();
  ss.toast('Đã dựng xong Workbook Kế hoạch Sản xuất (50 LSX + 85 Nhật ký + 6 Biểu đồ)!', 'FILE ĐI LÀM', 6);
}

/* ============================================================================
 * HELPER FORMAT CHUNG
 * ============================================================================ */

function ensureGridSize_(sh, minRows, exactCols) {
  if (sh.getMaxRows() < minRows) {
    sh.insertRowsAfter(sh.getMaxRows(), minRows - sh.getMaxRows());
  }
  if (sh.getMaxColumns() < exactCols) {
    sh.insertColumnsAfter(sh.getMaxColumns(), exactCols - sh.getMaxColumns());
  } else if (sh.getMaxColumns() > exactCols) {
    sh.deleteColumns(exactCols + 1, sh.getMaxColumns() - exactCols);
  }
}

function applyBanner_(sh, lastColLetter, title, subtitle) {
  sh.getRange(`A1:${lastColLetter}1`).merge()
    .setValue(title)
    .setBackground(PALETTE.MINT)
    .setFontColor(PALETTE.WHITE)
    .setFontFamily('Google Sans, Arial, sans-serif')
    .setFontSize(14)
    .setFontWeight('bold')
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('left');
  sh.setRowHeight(1, 42);

  sh.getRange(`A2:${lastColLetter}2`).merge()
    .setValue(subtitle)
    .setBackground(PALETTE.MINT_LIGHT)
    .setFontColor(PALETTE.MINT_DARK)
    .setFontFamily('Google Sans, Arial, sans-serif')
    .setFontSize(10)
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('left');
  sh.setRowHeight(2, 26);
  sh.setRowHeight(3, 10);
}

function formatTableHeader_(range) {
  range
    .setBackground(PALETTE.SLATE_DARK)
    .setFontColor(PALETTE.WHITE)
    .setFontFamily('Google Sans, Arial, sans-serif')
    .setFontSize(10)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true);
}

function colIndexToLetter_(col) {
  let letter = '';
  while (col > 0) {
    const temp = (col - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    col = (col - temp - 1) / 26;
  }
  return letter;
}

/* ============================================================================
 * TAB 5: DANH MỤC & KHO NGUYÊN VẬT LIỆU (MASTER DATA)
 * ============================================================================ */

function buildTabDanhMuc_(sh) {
  ensureGridSize_(sh, 50, 17); // A..Q (17 cols)
  applyBanner_(
    sh,
    'Q',
    'DANH MỤC CHUẨN & TỒN KHO NGUYÊN VẬT LIỆU (MASTER DATA)',
    'Khai báo Sản phẩm (10 SKU), Tổ/Chuyền (6 tổ), Tồn kho NVL (15 mã) và Lý do lỗi QC. Ô nền xám nhạt tự động tính.'
  );

  // --- KHỐI 1: SẢN PHẨM (A..D) ---
  sh.getRange('A4:D4').merge().setValue('1. DANH MỤC SẢN PHẨM / THÀNH PHẨM (10 SKU)')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.getRange('A5:D5').setValues([['Mã SP', 'Tên Sản phẩm', 'ĐVT', 'Nhóm hàng']]);
  formatTableHeader_(sh.getRange('A5:D5'));

  const products = [
    ['SPSP-104201', 'Áo Polo Cotton Cao Cấp', 'Cái', 'Hàng dệt may'],
    ['SPSP-104202', 'Quần Tây Công Sở Slimfit', 'Chiếc', 'Hàng dệt may'],
    ['SPSP-104203', 'Áo Khoác Gió 2 Lớp', 'Cái', 'Hàng dệt may'],
    ['SPSP-208310', 'Hộp Giấy Kraft Nắp Gài 25x18', 'Hộp', 'Bao bì'],
    ['SPSP-208311', 'Túi Zip Màng Ghép Bạc 500g', 'Túi', 'Bao bì'],
    ['SPSP-208312', 'Thùng Carton 5 Lớp In Flexo', 'Thùng', 'Bao bì'],
    ['SPSP-305112', 'Kệ Sắt Lắp Ráp 4 Tầng', 'Bộ', 'Cơ khí nhẹ'],
    ['SPSP-305113', 'Bàn Làm Việc Chân Sắt 1m2', 'Cái', 'Nội thất'],
    ['SPSP-305114', 'Tủ Hồ Sơ Sắt Sơn Tĩnh Điện', 'Cái', 'Nội thất'],
    ['SPSP-305115', 'Ghế Xoay Lưới Văn Phòng', 'Cái', 'Nội thất']
  ];
  sh.getRange(6, 1, products.length, 4).setValues(products);
  sh.getRange('A6:D35')
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange('A6:A35').setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.SLATE_TEXT);
  sh.getRange('C6:C35').setHorizontalAlignment('center');

  // --- KHỐI 2: TỔ / CHUYỀN (F..G) ---
  sh.getRange('F4:G4').merge().setValue('2. TỔ / CHUYỀN SẢN XUẤT (6 TỔ)')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.getRange('F5:G5').setValues([['Tên Tổ / Chuyền', 'Tổ trưởng / Ghi chú']]);
  formatTableHeader_(sh.getRange('F5:G5'));

  const teams = [
    ['Chuyền May 01', 'Tổ trưởng: Nguyễn Văn An'],
    ['Chuyền May 02', 'Tổ trưởng: Trần Thị Bình'],
    ['Tổ In & Bế Hộp', 'Tổ trưởng: Lê Minh Cường'],
    ['Tổ Cơ Khí & Hàn', 'Tổ trưởng: Phạm Quốc Dũng'],
    ['Tổ Sơn & Lắp Ráp', 'Tổ trưởng: Vũ Thành Long'],
    ['Tổ Đóng Gói & QC', 'Tổ trưởng: Hoàng Mai Lan']
  ];
  sh.getRange(6, 6, teams.length, 2).setValues(teams);
  sh.getRange('F6:G25')
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  // --- KHỐI 3: KHO NGUYÊN VẬT LIỆU (I..O) ---
  sh.getRange('I4:O4').merge().setValue('3. KHO NGUYÊN VẬT LIỆU (15 MÃ NVL)')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.getRange('I5:O5').setValues([[
    'Mã NVL', 'Tên Nguyên Vật Liệu', 'ĐVT', 'Tồn kho hiện tại', 'Tồn tối thiểu', 'Đơn giá dự kiến', 'Tình trạng tồn'
  ]]);
  formatTableHeader_(sh.getRange('I5:O5'));

  const materials = [
    ['NVLM-410101', 'Vải Cá Sấu Cotton 65/35', 'Mét', 680, 200, 68000],
    ['NVLM-410102', 'Chỉ May Poly 40/2', 'Cuộn', 320, 80, 18000],
    ['NVLM-410103', 'Nút Áo Nhựa 4 Lỗ', 'Cái', 6500, 1500, 350],
    ['NVLM-410104', 'Vải Kaki Tuyết Mưa', 'Mét', 390, 180, 85000],
    ['NVLM-410105', 'Vải Dù Chống Thấm 2 Lớp', 'Mét', 450, 200, 74000],
    ['NVLM-410106', 'Khóa Kéo Nhựa #5', 'Cái', 900, 300, 6500],
    ['NVLM-520201', 'Giấy Kraft Nhật 300gsm', 'Tờ', 3400, 1000, 4200],
    ['NVLM-520202', 'Mực In Offset 4 Màu', 'Kg', 55, 20, 240000],
    ['NVLM-520203', 'Màng Ghép BOPP/AL/PE', 'Mét', 1600, 600, 12500],
    ['NVLM-520204', 'Phôi Carton 5 Lớp Sóng BC', 'Tấm', 1100, 400, 16500],
    ['NVLM-630301', 'Thép Hộp Vuông 25x25x1.2', 'Mét', 480, 200, 32000],
    ['NVLM-630302', 'Gỗ MDF Phủ Melamine 17mm', 'Tấm', 95, 35, 385000],
    ['NVLM-630303', 'Sơn Tĩnh Điện Đen Mờ', 'Kg', 80, 30, 145000],
    ['NVLM-630304', 'Tôn Cán Nguội 0.8mm', 'Tấm', 70, 30, 260000],
    ['NVLM-630305', 'Bộ Chân Xoay & Piston Ghế', 'Bộ', 110, 40, 195000]
  ];
  sh.getRange(6, 9, materials.length, 6).setValues(materials);

  const statusFormulas = [];
  for (let r = 6; r <= 40; r++) {
    statusFormulas.push([`=IF(I${r}="","",IF(L${r}<=M${r},"Sắp hết / Cần nhập","An toàn"))`]);
  }
  sh.getRange(6, 15, 35, 1).setFormulas(statusFormulas);

  sh.getRange('I6:O40')
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange('I6:I40').setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.SLATE_TEXT);
  sh.getRange('K6:K40').setHorizontalAlignment('center');
  sh.getRange('L6:N40').setNumberFormat('#,##0').setHorizontalAlignment('right');
  sh.getRange('O6:O40').setBackground(PALETTE.SLATE_BG).setHorizontalAlignment('center').setFontWeight('bold');

  // --- KHỐI 4: LÝ DO LỖI QC (Q) ---
  sh.getRange('Q4').setValue('4. LÝ DO LỖI QC')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.getRange('Q5').setValue('Nguyên nhân lỗi (NG)');
  formatTableHeader_(sh.getRange('Q5'));

  const qcReasons = [
    ['Không lỗi'],
    ['Sai kích thước / Thông số'],
    ['Lỗi đường may / Mối hàn'],
    ['Trầy xước / Bẩn bề mặt'],
    ['Lỗi in ấn / Sai màu'],
    ['Vật tư đầu vào kém'],
    ['Lỗi thao tác máy'],
    ['Khác']
  ];
  sh.getRange(6, 17, qcReasons.length, 1).setValues(qcReasons);
  sh.getRange('Q6:Q20')
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  const ruleLowStock = SpreadsheetApp.newConditionalFormatRule()
    .whenTextContains('Sắp hết')
    .setBackground(PALETTE.RED_BG).setFontColor(PALETTE.RED)
    .setRanges([sh.getRange('O6:O40')]).build();
  const ruleSafeStock = SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('An toàn')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setRanges([sh.getRange('O6:O40')]).build();
  sh.setConditionalFormatRules([ruleLowStock, ruleSafeStock]);

  sh.setRowHeight(4, 28);
  sh.setRowHeight(5, 34);
  for (let r = 6; r <= 40; r++) sh.setRowHeight(r, 28);

  const widths = [110, 215, 60, 115, 20, 145, 185, 20, 110, 215, 60, 110, 100, 115, 145, 20, 185];
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setFrozenRows(5);
}

/* ============================================================================
 * TAB 2: KẾ HOẠCH SẢN XUẤT & LỊCH GANTT 30 NGÀY (50 LỆNH SẢN XUẤT)
 * ============================================================================ */

function buildTabKeHoach_(sh, shDanhMuc) {
  const GANTT_DAYS = 30;
  const TOTAL_COLS = 13 + GANTT_DAYS; // A..M (13) + N..AQ (30) = 43 cols
  const MAX_DATA_ROW = 110;
  ensureGridSize_(sh, MAX_DATA_ROW + 10, TOTAL_COLS);

  // Banner tách ranh giới cột D/E để tương thích setFrozenColumns(4)
  sh.getRange('A1:D1').merge()
    .setValue('KẾ HOẠCH LỆNH SẢN XUẤT & BIỂU ĐỒ GANTT 30 NGÀY')
    .setBackground(PALETTE.MINT).setFontColor(PALETTE.WHITE)
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(13).setFontWeight('bold')
    .setVerticalAlignment('middle').setHorizontalAlignment('left');
  sh.getRange('E1:AQ1').merge().setBackground(PALETTE.MINT);
  sh.setRowHeight(1, 42);

  sh.getRange('A2:D2').merge()
    .setValue('Quản lý 50+ Lệnh sản xuất, tự cộng OK/NG từ Nhật ký & tô màu Gantt.')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle').setHorizontalAlignment('left');
  sh.getRange('E2:AQ2').merge().setBackground(PALETTE.MINT_LIGHT);
  sh.setRowHeight(2, 26);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const ganttStart = new Date(today.getTime() - 10 * 86400000);

  // Thanh điều khiển Row 3
  sh.setRowHeight(3, 30);
  sh.getRange('A3:B3').merge().setValue('Ngày bắt đầu lịch Gantt:')
    .setFontWeight('bold').setFontSize(10).setFontColor(PALETTE.SLATE_DARK)
    .setHorizontalAlignment('right').setVerticalAlignment('middle');
  sh.getRange('C3').setValue(ganttStart).setNumberFormat('dd/mm/yyyy')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setHorizontalAlignment('center').setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.MINT, SpreadsheetApp.BorderStyle.SOLID);

  sh.getRange('E3:F3').merge().setValue('Quy ước màu Gantt:')
    .setFontWeight('bold').setFontSize(10).setFontColor(PALETTE.SLATE_MUTED)
    .setHorizontalAlignment('right').setVerticalAlignment('middle');
  sh.getRange('G3').setValue('Đang chạy').setBackground(PALETTE.MINT_MID).setFontColor(PALETTE.SLATE_DARK)
    .setFontWeight('bold').setFontSize(9).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.getRange('H3').setValue('Hoàn thành').setBackground(PALETTE.MINT).setFontColor(PALETTE.WHITE)
    .setFontWeight('bold').setFontSize(9).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.getRange('I3').setValue('Trễ hạn').setBackground(PALETTE.RED).setFontColor(PALETTE.WHITE)
    .setFontWeight('bold').setFontSize(9).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.getRange('J3').setValue('Hôm nay').setBackground(PALETTE.AMBER_BG).setFontColor('#92400E')
    .setFontWeight('bold').setFontSize(9).setHorizontalAlignment('center').setVerticalAlignment('middle');

  sh.setRowHeight(4, 8);
  sh.setRowHeight(5, 6);

  // Row 6: Tách ranh giới D/E
  sh.getRange('A6:D6').merge().setValue('THÔNG TIN LỆNH SẢN XUẤT')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.getRange('E6:M6').merge().setValue('TIẾN ĐỘ & TRẠNG THÁI THỰC TẾ')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setHorizontalAlignment('center').setVerticalAlignment('middle');

  const dayOfWeekFormulas = [];
  const ganttDateFormulas = [];
  for (let i = 0; i < GANTT_DAYS; i++) {
    const colLetter = colIndexToLetter_(14 + i);
    dayOfWeekFormulas.push(`=CHOOSE(WEEKDAY(${colLetter}7,2),"T2","T3","T4","T5","T6","T7","CN")`);
    if (i === 0) {
      ganttDateFormulas.push('=$C$3');
    } else {
      const prevLetter = colIndexToLetter_(14 + i - 1);
      ganttDateFormulas.push(`=${prevLetter}7+1`);
    }
  }
  sh.getRange(6, 14, 1, GANTT_DAYS).setFormulas([dayOfWeekFormulas])
    .setBackground(PALETTE.SLATE_ALT).setFontColor(PALETTE.SLATE_MUTED)
    .setFontSize(9).setFontWeight('bold').setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.setRowHeight(6, 24);

  // Row 7: Headers chính
  const headersLeft = [[
    'Mã LSX', 'Đơn hàng / Khách hàng', 'Mã SP', 'Tên Sản phẩm', 'Tổ / Chuyền',
    'SL Kế hoạch', 'SL Đạt (OK)', 'SL Lỗi (NG)', 'Tiến độ (%)', 'Thanh tiến độ',
    'Ngày BĐ', 'Hạn giao', 'Trạng thái'
  ]];
  sh.getRange('A7:M7').setValues(headersLeft);
  formatTableHeader_(sh.getRange('A7:M7'));

  sh.getRange(7, 14, 1, GANTT_DAYS).setFormulas([ganttDateFormulas])
    .setBackground(PALETTE.SLATE_DARK).setFontColor(PALETTE.WHITE)
    .setFontSize(9).setFontWeight('bold').setNumberFormat('dd/mm')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.setRowHeight(7, 34);

  // Sinh 50 Lệnh sản xuất thực chiến (Rows 8..57)
  const addDays = d => new Date(today.getTime() + d * 86400000);
  const catalogMeta = [
    { sku: 'SPSP-104201', team: 'Chuyền May 01', qty: 400 },
    { sku: 'SPSP-104202', team: 'Chuyền May 02', qty: 260 },
    { sku: 'SPSP-104203', team: 'Chuyền May 01', qty: 220 },
    { sku: 'SPSP-208310', team: 'Tổ In & Bế Hộp', qty: 1000 },
    { sku: 'SPSP-208311', team: 'Tổ In & Bế Hộp', qty: 1800 },
    { sku: 'SPSP-208312', team: 'Tổ Đóng Gói & QC', qty: 650 },
    { sku: 'SPSP-305112', team: 'Tổ Cơ Khí & Hàn', qty: 75 },
    { sku: 'SPSP-305113', team: 'Tổ Sơn & Lắp Ráp', qty: 45 },
    { sku: 'SPSP-305114', team: 'Tổ Cơ Khí & Hàn', qty: 35 },
    { sku: 'SPSP-305115', team: 'Tổ Sơn & Lắp Ráp', qty: 90 }
  ];
  const customers = [
    'Thời trang An Phước', 'Chuỗi Cafe Gió', 'Công ty Minh Long', 'Tiệm Bánh Mùa Thu',
    'Nông Sản Tây Nguyên', 'Siêu Thị Mini Mart', 'Văn Phòng TechHub', 'Xưởng Đồng Phục Pro',
    'Quà Tặng Doanh Nghiệp', 'Nội Thất Nhà Phố', 'Bách Hóa Xanh Mini', 'Cơ Khí Tân Tiến',
    'Thực Phẩm Sạch 24h', 'Shop Thời Trang Juno', 'Chuỗi Trà Sữa Mây', 'Showroom KDC Sala',
    'Nhà Sách Phương Nam', 'Kho Vận Miền Nam', 'Xưởng Bánh Kinh Đô', 'Hệ Thống Spa Lotus'
  ];

  const sampleOrders = [];
  for (let i = 0; i < 50; i++) {
    const code = `LSXU-${100201 + i}`;
    const meta = catalogMeta[i % catalogMeta.length];
    const cust = customers[i % customers.length];
    const orderLabel = `ĐH-${2601 + i} | ${cust}`;
    const qty = Math.round(meta.qty * (0.8 + (i % 5) * 0.15));

    // Phân bổ 4 nhóm trạng thái thực tế:
    // 0..11: Hoàn thành (12 LSX), 12..19: Trễ hạn (8 LSX), 20..39: Đang sản xuất (20 LSX), 40..49: Chưa bắt đầu (10 LSX)
    let startOffset, endOffset, mode;
    if (i < 12) {
      mode = 'DONE';
      startOffset = -10 + (i % 4);
      endOffset = -2 + (i % 3);
    } else if (i < 20) {
      mode = 'LATE';
      startOffset = -8 + (i % 3);
      endOffset = -1 - (i % 3);
    } else if (i < 40) {
      mode = 'RUNNING';
      startOffset = -5 + (i % 4);
      endOffset = 2 + (i % 7);
    } else {
      mode = 'PENDING';
      startOffset = 1 + (i % 5);
      endOffset = 8 + (i % 8);
    }

    sampleOrders.push({
      code,
      orderLabel,
      sku: meta.sku,
      team: meta.team,
      qty,
      startDate: addDays(startOffset),
      endDate: addDays(endOffset),
      mode
    });
  }

  // Batch write dữ liệu input để chạy nhanh (< 1s)
  const colAC = sampleOrders.map(o => [o.code, o.orderLabel, o.sku]);
  const colEF = sampleOrders.map(o => [o.team, o.qty]);
  const colKL = sampleOrders.map(o => [o.startDate, o.endDate]);

  sh.getRange(8, 1, 50, 3).setValues(colAC);
  sh.getRange(8, 5, 50, 2).setValues(colEF);
  sh.getRange(8, 11, 50, 2).setValues(colKL);

  // Batch write công thức cho Rows 8..110
  const rowCount = MAX_DATA_ROW - 7;
  const fColD = [], fColGH = [], fColIJ = [], fColM = [];
  for (let r = 8; r <= MAX_DATA_ROW; r++) {
    fColD.push([`=IF(C${r}="","",IFERROR(VLOOKUP(C${r},${TABS.DANH_MUC}!$A$6:$B$50,2,FALSE),""))`]);
    fColGH.push([
      `=IF(A${r}="","",SUMIFS(${TABS.NHAT_KY}!$G$7:$G$250,${TABS.NHAT_KY}!$D$7:$D$250,A${r}))`,
      `=IF(A${r}="","",SUMIFS(${TABS.NHAT_KY}!$H$7:$H$250,${TABS.NHAT_KY}!$D$7:$D$250,A${r}))`
    ]);
    fColIJ.push([
      `=IF(A${r}="","",IFERROR(MIN(1,G${r}/F${r}),0))`,
      `=IF(A${r}="","",SPARKLINE(I${r},{"charttype","bar";"max",1;"color1","#059669";"color2","#E2E8F0"}))`
    ]);
    fColM.push([`=IF(A${r}="","",IF(G${r}>=F${r},"Hoàn thành",IF(AND(L${r}<>"",L${r}<TODAY(),G${r}<F${r}),"Trễ hạn",IF(G${r}>0,"Đang sản xuất","Chưa bắt đầu"))))`]);
    sh.setRowHeight(r, 28);
  }
  sh.getRange(8, 4, rowCount, 1).setFormulas(fColD);
  sh.getRange(8, 7, rowCount, 2).setFormulas(fColGH);
  sh.getRange(8, 9, rowCount, 2).setFormulas(fColIJ);
  sh.getRange(8, 13, rowCount, 1).setFormulas(fColM);

  // Định dạng bảng
  const bodyRange = sh.getRange(8, 1, rowCount, TOTAL_COLS);
  bodyRange
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  sh.getRange(8, 1, rowCount, 1).setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.SLATE_TEXT);
  sh.getRange(8, 3, rowCount, 1).setHorizontalAlignment('center');
  sh.getRange(8, 4, rowCount, 1).setBackground(PALETTE.SLATE_BG);
  sh.getRange(8, 6, rowCount, 3).setNumberFormat('#,##0').setHorizontalAlignment('right');
  sh.getRange(8, 7, rowCount, 2).setBackground(PALETTE.SLATE_BG);
  sh.getRange(8, 9, rowCount, 1).setNumberFormat('0%').setHorizontalAlignment('center').setBackground(PALETTE.SLATE_BG).setFontWeight('bold');
  sh.getRange(8, 10, rowCount, 1).setBackground(PALETTE.SLATE_BG);
  sh.getRange(8, 11, rowCount, 2).setNumberFormat('dd/mm/yyyy').setHorizontalAlignment('center');
  sh.getRange(8, 13, rowCount, 1).setHorizontalAlignment('center').setFontWeight('bold').setBackground(PALETTE.SLATE_BG);

  // Data Validation Dropdowns
  const dvSku = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shDanhMuc.getRange('A6:A50'), true).setAllowInvalid(false).build();
  sh.getRange(8, 3, rowCount, 1).setDataValidation(dvSku);

  const dvTeam = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shDanhMuc.getRange('F6:F30'), true).setAllowInvalid(false).build();
  sh.getRange(8, 5, rowCount, 1).setDataValidation(dvTeam);

  // Conditional Formatting Trạng thái + Gantt 30 ngày
  const ganttGrid = sh.getRange(8, 14, rowCount, GANTT_DAYS);
  const statusCol = sh.getRange(8, 13, rowCount, 1);

  const rules = [
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Hoàn thành')
      .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK).setRanges([statusCol]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Trễ hạn')
      .setBackground(PALETTE.RED_BG).setFontColor(PALETTE.RED).setRanges([statusCol]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Đang sản xuất')
      .setBackground('#EFF6FF').setFontColor('#1D4ED8').setRanges([statusCol]).build(),

    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND($A8<>"",$M8="Trễ hạn",N$7>=$K8,N$7<=$L8)')
      .setBackground(PALETTE.RED).setRanges([ganttGrid]).build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND($A8<>"",$M8="Hoàn thành",N$7>=$K8,N$7<=$L8)')
      .setBackground(PALETTE.MINT).setRanges([ganttGrid]).build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND($A8<>"",OR($M8="Đang sản xuất",$M8="Chưa bắt đầu"),N$7>=$K8,N$7<=$L8)')
      .setBackground(PALETTE.MINT_MID).setRanges([ganttGrid]).build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=N$7=TODAY()')
      .setBackground(PALETTE.AMBER_BG).setRanges([ganttGrid]).build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=N$7=TODAY()')
      .setBackground(PALETTE.AMBER).setFontColor(PALETTE.SLATE_DARK)
      .setRanges([sh.getRange(6, 14, 2, GANTT_DAYS)]).build()
  ];
  sh.setConditionalFormatRules(rules);

  const leftWidths = [105, 200, 100, 195, 135, 90, 90, 80, 80, 110, 95, 95, 115];
  leftWidths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  for (let c = 14; c <= TOTAL_COLS; c++) sh.setColumnWidth(c, 36);

  sh.setFrozenRows(7);
  sh.setFrozenColumns(4);
  return sampleOrders;
}

/* ============================================================================
 * TAB 4: NHẬT KÝ SẢN LƯỢNG & KIỂM SOÁT QC / NG (85 DÒNG MẪU)
 * ============================================================================ */

function buildTabNhatKy_(sh, shKeHoach, shDanhMuc, sampleOrders) {
  const MAX_LOG_ROW = 150;
  ensureGridSize_(sh, MAX_LOG_ROW + 10, 11); // A..K
  applyBanner_(
    sh,
    'K',
    'NHẬT KÝ SẢN LƯỢNG HẰNG NGÀY & KIỂM SOÁT LỖI QC (OK / NG)',
    'Dành cho Tổ trưởng / QC nhập cuối ca (chỉ gõ 3-5 cột nền trắng). Dữ liệu tự cộng dồn về Kế hoạch & Dashboard.'
  );

  // Dải tổng hợp nhanh Row 4
  sh.setRowHeight(4, 30);
  sh.getRange('A4:F4').merge().setValue('TỔNG HỢP SẢN LƯỢNG ĐÃ GHI NHẬN:')
    .setBackground(PALETTE.SLATE_ALT).setFontColor(PALETTE.SLATE_DARK)
    .setFontWeight('bold').setFontSize(10).setHorizontalAlignment('right').setVerticalAlignment('middle');
  sh.getRange('G4').setFormula('=SUM(G7:G250)').setNumberFormat('#,##0')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(11).setHorizontalAlignment('right').setVerticalAlignment('middle');
  sh.getRange('H4').setFormula('=SUM(H7:H250)').setNumberFormat('#,##0')
    .setBackground(PALETTE.RED_BG).setFontColor(PALETTE.RED)
    .setFontWeight('bold').setFontSize(11).setHorizontalAlignment('right').setVerticalAlignment('middle');
  sh.getRange('I4').setFormula('=IFERROR(G4/(G4+H4),0)').setNumberFormat('0.0%')
    .setBackground(PALETTE.MINT).setFontColor(PALETTE.WHITE)
    .setFontWeight('bold').setFontSize(11).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.getRange('J4:K4').merge().setValue('Tỷ lệ đạt chuẩn QC (OK %)')
    .setBackground(PALETTE.SLATE_ALT).setFontColor(PALETTE.SLATE_MUTED)
    .setFontSize(9).setHorizontalAlignment('left').setVerticalAlignment('middle');

  sh.setRowHeight(5, 8);

  const headers = [[
    'Mã NK', 'Ngày SX', 'Ca làm việc', 'Mã LSX', 'Tên Sản phẩm',
    'Tổ / Chuyền', 'SL Đạt (OK)', 'SL Lỗi (NG)', 'Tỷ lệ lỗi (%)',
    'Nguyên nhân lỗi', 'Người ghi nhận / Ghi chú'
  ]];
  sh.getRange('A6:K6').setValues(headers);
  formatTableHeader_(sh.getRange('A6:K6'));
  sh.setRowHeight(6, 34);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = offset => new Date(today.getTime() + offset * 86400000);

  const shifts = ['Ca 1 (Sáng)', 'Ca 2 (Chiều)', 'Ca 3 (Đêm)'];
  const badReasons = [
    'Lỗi đường may / Mối hàn',
    'Trầy xước / Bẩn bề mặt',
    'Sai kích thước / Thông số',
    'Lỗi in ấn / Sai màu',
    'Vật tư đầu vào kém',
    'Lỗi thao tác máy',
    'Khác'
  ];

  // Sinh 85 dòng nhật ký khớp 40 LSX đã chạy (DONE = 100%, LATE = ~65%, RUNNING = ~45%)
  const logs = [];
  let seq = 700101;
  sampleOrders.forEach((o, idx) => {
    if (o.mode === 'PENDING') return;
    if (o.mode === 'DONE') {
      // 3 ca -> đủ 100% SL kế hoạch
      const p1 = Math.floor(o.qty * 0.4);
      const p2 = Math.floor(o.qty * 0.35);
      const p3 = o.qty - p1 - p2;
      const parts = [p1, p2, p3];
      parts.forEach((okQty, k) => {
        const ngQty = k === 0 ? Math.max(1, Math.round(okQty * 0.025)) : Math.round(okQty * 0.01);
        const dayOffset = -((idx + k) % 10);
        logs.push([
          `NKSL-${seq++}`, d(dayOffset), shifts[k % 3], o.code, o.team,
          okQty, ngQty, ngQty > 2 ? badReasons[(idx + k) % badReasons.length] : 'Không lỗi',
          `Ca ${k + 1} hoàn tất`
        ]);
      });
    } else if (o.mode === 'LATE') {
      // 2 ca -> đạt ~65%
      const p1 = Math.round(o.qty * 0.35);
      const p2 = Math.round(o.qty * 0.30);
      [p1, p2].forEach((okQty, k) => {
        const ngQty = Math.max(2, Math.round(okQty * 0.04));
        const dayOffset = -((idx + k) % 9) - 1;
        logs.push([
          `NKSL-${seq++}`, d(dayOffset), shifts[k], o.code, o.team,
          okQty, ngQty, badReasons[(idx + k) % badReasons.length],
          'Chậm tiến độ - cần tăng ca'
        ]);
      });
    } else if (o.mode === 'RUNNING') {
      // 1-2 ca -> đạt ~45-60%
      const numCa = (idx % 2 === 0) ? 2 : 1;
      const targetRatio = 0.50;
      const totalOk = Math.round(o.qty * targetRatio);
      const p1 = numCa === 2 ? Math.floor(totalOk * 0.55) : totalOk;
      const p2 = totalOk - p1;
      const arr = numCa === 2 ? [p1, p2] : [p1];
      arr.forEach((okQty, k) => {
        const ngQty = Math.max(1, Math.round(okQty * 0.02));
        const dayOffset = -((idx + k) % 7);
        logs.push([
          `NKSL-${seq++}`, d(dayOffset), shifts[(idx + k) % 3], o.code, o.team,
          okQty, ngQty, ngQty > 2 ? badReasons[(idx + k) % badReasons.length] : 'Không lỗi',
          'Đang chạy đúng nhịp'
        ]);
      });
    }
  });

  // Đảm bảo nằm trong khoảng 80-90 dòng (hiện tại 12*3 + 8*2 + 10*2 + 10*1 = 82 dòng) -> bổ sung thêm 3 dòng cho tròn 85 dòng
  while (logs.length < 85) {
    const ref = sampleOrders[20 + (logs.length % 10)];
    logs.push([
      `NKSL-${seq++}`, d(-(logs.length % 5)), shifts[logs.length % 3], ref.code, ref.team,
      15, 1, 'Không lỗi', 'Bổ sung ca kiểm tra'
    ]);
  }

  const colAD = logs.map(l => [l[0], l[1], l[2], l[3]]);
  const colFH = logs.map(l => [l[4], l[5], l[6]]);
  const colJK = logs.map(l => [l[7], l[8]]);
  sh.getRange(7, 1, logs.length, 4).setValues(colAD);
  sh.getRange(7, 6, logs.length, 3).setValues(colFH);
  sh.getRange(7, 10, logs.length, 2).setValues(colJK);

  const rowCount = MAX_LOG_ROW - 6;
  const fColE = [], fColI = [];
  for (let r = 7; r <= MAX_LOG_ROW; r++) {
    fColE.push([`=IF(D${r}="","",IFERROR(VLOOKUP(D${r},${TABS.KE_HOACH}!$A$8:$D$110,4,FALSE),""))`]);
    fColI.push([`=IF(D${r}="","",IFERROR(H${r}/(G${r}+H${r}),0))`]);
    sh.setRowHeight(r, 27);
  }
  sh.getRange(7, 5, rowCount, 1).setFormulas(fColE);
  sh.getRange(7, 9, rowCount, 1).setFormulas(fColI);

  sh.getRange(7, 1, rowCount, 11)
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  sh.getRange(7, 1, rowCount, 1).setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.SLATE_TEXT);
  sh.getRange(7, 2, rowCount, 1).setNumberFormat('dd/mm/yyyy').setHorizontalAlignment('center');
  sh.getRange(7, 3, rowCount, 2).setHorizontalAlignment('center');
  sh.getRange(7, 5, rowCount, 1).setBackground(PALETTE.SLATE_BG);
  sh.getRange(7, 7, rowCount, 2).setNumberFormat('#,##0').setHorizontalAlignment('right');
  sh.getRange(7, 9, rowCount, 1).setNumberFormat('0.0%').setHorizontalAlignment('center').setBackground(PALETTE.SLATE_BG);

  const dvShift = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Ca 1 (Sáng)', 'Ca 2 (Chiều)', 'Ca 3 (Đêm)'], true).setAllowInvalid(false).build();
  sh.getRange(7, 3, rowCount, 1).setDataValidation(dvShift);

  const dvLsx = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shKeHoach.getRange('A8:A110'), true).setAllowInvalid(false).build();
  sh.getRange(7, 4, rowCount, 1).setDataValidation(dvLsx);

  const dvTeam = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shDanhMuc.getRange('F6:F30'), true).setAllowInvalid(false).build();
  sh.getRange(7, 6, rowCount, 1).setDataValidation(dvTeam);

  const dvQc = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shDanhMuc.getRange('Q6:Q20'), true).setAllowInvalid(false).build();
  sh.getRange(7, 10, rowCount, 1).setDataValidation(dvQc);

  const widths = [105, 95, 110, 105, 200, 135, 95, 95, 95, 185, 175];
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setFrozenRows(6);
  sh.getRange(6, 1, rowCount + 1, 11).createFilter();
}

/* ============================================================================
 * TAB 3: ĐỊNH MỨC BOM & DỰ TRÙ THIẾU/ĐỦ NGUYÊN VẬT LIỆU (28 DÒNG BOM + 15 NVL)
 * ============================================================================ */

function buildTabBom_(sh, shDanhMuc) {
  const BOM_END = 60;
  const PLAN_END = 40;
  ensureGridSize_(sh, BOM_END + 5, 19); // A..S (19 cols)
  applyBanner_(
    sh,
    'S',
    'ĐỊNH MỨC NGUYÊN VẬT LIỆU (BOM) & DỰ TRÙ CHI PHÍ CẦN MUA THÊM',
    'Tự động nhân SL còn lại của 50+ Lệnh sản xuất chưa hoàn thành với Định mức BOM, đối chiếu Tồn kho & tính Thành tiền cần chi.'
  );

  // --- BÊN TRÁI (A..I): KHAI BÁO BOM (28 DÒNG CHO 10 SKU) ---
  sh.getRange('A4:I4').merge().setValue('1. BẢNG ĐỊNH MỨC NGUYÊN VẬT LIỆU CHO 1 ĐƠN VỊ SẢN PHẨM (28 DÒNG)')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');

  sh.getRange('A5:I5').setValues([[
    'Mã SP', 'Tên Sản phẩm', 'Mã NVL', 'Tên NVL', 'ĐVT',
    'ĐM / 1 SP', 'Hao hụt (%)', 'ĐM Thực tế', 'Nhu cầu LSX chưa xong'
  ]]);
  formatTableHeader_(sh.getRange('A5:I5'));

  const bomData = [
    ['SPSP-104201', 'NVLM-410101', 1.35, 0.03],
    ['SPSP-104201', 'NVLM-410102', 0.15, 0.02],
    ['SPSP-104201', 'NVLM-410103', 3, 0.05],
    ['SPSP-104202', 'NVLM-410104', 1.25, 0.03],
    ['SPSP-104202', 'NVLM-410102', 0.20, 0.02],
    ['SPSP-104202', 'NVLM-410106', 1, 0.02],
    ['SPSP-104203', 'NVLM-410105', 1.60, 0.04],
    ['SPSP-104203', 'NVLM-410106', 1, 0.03],
    ['SPSP-104203', 'NVLM-410102', 0.25, 0.02],
    ['SPSP-208310', 'NVLM-520201', 1, 0.05],
    ['SPSP-208310', 'NVLM-520202', 0.015, 0.05],
    ['SPSP-208311', 'NVLM-520203', 0.60, 0.04],
    ['SPSP-208311', 'NVLM-520202', 0.010, 0.05],
    ['SPSP-208312', 'NVLM-520204', 1.05, 0.03],
    ['SPSP-208312', 'NVLM-520202', 0.020, 0.05],
    ['SPSP-305112', 'NVLM-630301', 8.5, 0.02],
    ['SPSP-305112', 'NVLM-630303', 0.4, 0.05],
    ['SPSP-305112', 'NVLM-630304', 0.6, 0.02],
    ['SPSP-305113', 'NVLM-630301', 5.2, 0.02],
    ['SPSP-305113', 'NVLM-630302', 0.5, 0.03],
    ['SPSP-305113', 'NVLM-630303', 0.35, 0.05],
    ['SPSP-305114', 'NVLM-630304', 2.4, 0.03],
    ['SPSP-305114', 'NVLM-630303', 0.8, 0.05],
    ['SPSP-305114', 'NVLM-630301', 3.0, 0.02],
    ['SPSP-305115', 'NVLM-630305', 1, 0.01],
    ['SPSP-305115', 'NVLM-630303', 0.15, 0.05],
    ['SPSP-305115', 'NVLM-410101', 0.65, 0.03],
    ['SPSP-305115', 'NVLM-630301', 1.8, 0.02]
  ];

  sh.getRange(6, 1, bomData.length, 1).setValues(bomData.map(b => [b[0]]));
  sh.getRange(6, 3, bomData.length, 1).setValues(bomData.map(b => [b[1]]));
  sh.getRange(6, 6, bomData.length, 2).setValues(bomData.map(b => [b[2], b[3]]));

  const fB = [], fDE = [], fHI = [];
  for (let r = 6; r <= BOM_END; r++) {
    fB.push([`=IF(A${r}="","",IFERROR(VLOOKUP(A${r},${TABS.DANH_MUC}!$A$6:$B$50,2,FALSE),""))`]);
    fDE.push([
      `=IF(C${r}="","",IFERROR(VLOOKUP(C${r},${TABS.DANH_MUC}!$I$6:$J$50,2,FALSE),""))`,
      `=IF(C${r}="","",IFERROR(VLOOKUP(C${r},${TABS.DANH_MUC}!$I$6:$K$50,3,FALSE),""))`
    ]);
    fHI.push([
      `=IF(A${r}="","",F${r}*(1+G${r}))`,
      `=IF(A${r}="","",MAX(0,SUMIFS(${TABS.KE_HOACH}!$F$8:$F$110,${TABS.KE_HOACH}!$C$8:$C$110,A${r},${TABS.KE_HOACH}!$M$8:$M$110,"<>Hoàn thành")-SUMIFS(${TABS.KE_HOACH}!$G$8:$G$110,${TABS.KE_HOACH}!$C$8:$C$110,A${r},${TABS.KE_HOACH}!$M$8:$M$110,"<>Hoàn thành"))*H${r})`
    ]);
    sh.setRowHeight(r, 27);
  }
  sh.getRange(6, 2, BOM_END - 5, 1).setFormulas(fB);
  sh.getRange(6, 4, BOM_END - 5, 2).setFormulas(fDE);
  sh.getRange(6, 8, BOM_END - 5, 2).setFormulas(fHI);

  sh.getRange(6, 1, BOM_END - 5, 9)
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(6, 1, BOM_END - 5, 1).setHorizontalAlignment('center');
  sh.getRange(6, 3, BOM_END - 5, 1).setHorizontalAlignment('center');
  sh.getRange(6, 2, BOM_END - 5, 1).setBackground(PALETTE.SLATE_BG);
  sh.getRange(6, 4, BOM_END - 5, 2).setBackground(PALETTE.SLATE_BG);
  sh.getRange(6, 5, BOM_END - 5, 1).setHorizontalAlignment('center');
  sh.getRange(6, 6, BOM_END - 5, 1).setNumberFormat('#,##0.##').setHorizontalAlignment('right');
  sh.getRange(6, 7, BOM_END - 5, 1).setNumberFormat('0.0%').setHorizontalAlignment('center');
  sh.getRange(6, 8, BOM_END - 5, 2).setNumberFormat('#,##0.##').setHorizontalAlignment('right').setBackground(PALETTE.SLATE_BG);

  const dvSku = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shDanhMuc.getRange('A6:A50'), true).setAllowInvalid(false).build();
  sh.getRange(6, 1, BOM_END - 5, 1).setDataValidation(dvSku);

  const dvNvl = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shDanhMuc.getRange('I6:I50'), true).setAllowInvalid(false).build();
  sh.getRange(6, 3, BOM_END - 5, 1).setDataValidation(dvNvl);

  // --- BÊN PHẢI (K..S): DỰ TRÙ VẬT TƯ & THÀNH TIỀN CẦN MUA THÊM ---
  sh.getRange('K4:S4').merge().setValue('2. TỔNG HỢP DỰ TRÙ VẬT TƯ & CHI PHÍ CẦN MUA THÊM')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');

  sh.getRange('K5:S5').setValues([[
    'Mã NVL', 'Tên Nguyên Vật Liệu', 'ĐVT', 'Tổng nhu cầu',
    'Tồn kho hiện tại', 'Chênh lệch', 'Cần mua thêm', 'Thành tiền cần mua (đ)', 'Trạng thái'
  ]]);
  formatTableHeader_(sh.getRange('K5:S5'));

  const planRows = [];
  for (let r = 6; r <= PLAN_END; r++) {
    planRows.push([
      `=IF(${TABS.DANH_MUC}!I${r}="","",${TABS.DANH_MUC}!I${r})`,
      `=IF(K${r}="","",IFERROR(VLOOKUP(K${r},${TABS.DANH_MUC}!$I$6:$J$50,2,FALSE),""))`,
      `=IF(K${r}="","",IFERROR(VLOOKUP(K${r},${TABS.DANH_MUC}!$I$6:$K$50,3,FALSE),""))`,
      `=IF(K${r}="","",SUMIFS($I$6:$I$${BOM_END},$C$6:$C$${BOM_END},K${r}))`,
      `=IF(K${r}="","",IFERROR(VLOOKUP(K${r},${TABS.DANH_MUC}!$I$6:$L$50,4,FALSE),0))`,
      `=IF(K${r}="","",O${r}-N${r})`,
      `=IF(K${r}="","",MAX(0,N${r}-O${r}))`,
      `=IF(K${r}="","",Q${r}*IFERROR(VLOOKUP(K${r},${TABS.DANH_MUC}!$I$6:$N$50,6,FALSE),0))`,
      `=IF(K${r}="","",IF(Q${r}>0,"THIẾU - CẦN ĐẶT",IF(N${r}=0,"Chưa có nhu cầu","ĐỦ VẬT TƯ")))`
    ]);
  }
  sh.getRange(6, 11, PLAN_END - 5, 9).setFormulas(planRows);

  sh.getRange(6, 11, PLAN_END - 5, 9)
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle').setBackground(PALETTE.SLATE_BG)
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(6, 11, PLAN_END - 5, 1).setHorizontalAlignment('center').setFontWeight('bold');
  sh.getRange(6, 13, PLAN_END - 5, 1).setHorizontalAlignment('center');
  sh.getRange(6, 14, PLAN_END - 5, 4).setNumberFormat('#,##0.##').setHorizontalAlignment('right');
  sh.getRange(6, 17, PLAN_END - 5, 1).setFontWeight('bold');
  sh.getRange(6, 18, PLAN_END - 5, 1).setNumberFormat('#,##0').setHorizontalAlignment('right').setFontWeight('bold').setFontColor(PALETTE.RED);
  sh.getRange(6, 19, PLAN_END - 5, 1).setHorizontalAlignment('center').setFontWeight('bold');

  const statusRange = sh.getRange(6, 19, PLAN_END - 5, 1);
  const ruleMissing = SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('THIẾU - CẦN ĐẶT')
    .setBackground(PALETTE.RED_BG).setFontColor(PALETTE.RED).setRanges([statusRange]).build();
  const ruleEnough = SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('ĐỦ VẬT TƯ')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK).setRanges([statusRange]).build();
  sh.setConditionalFormatRules([ruleMissing, ruleEnough]);

  sh.setRowHeight(4, 28);
  sh.setRowHeight(5, 34);
  const widths = [100, 180, 100, 180, 55, 80, 80, 90, 130, 20, 100, 180, 55, 100, 105, 95, 105, 135, 135];
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setFrozenRows(5);
}

/* ============================================================================
 * TAB 1: DASHBOARD TỔNG QUAN ĐIỀU HÀNH (5 KPI + 4 BẢNG + 6 BIỂU ĐỒ)
 * ============================================================================ */

function buildTabDashboard_(sh, shKeHoach, shBom) {
  ensureGridSize_(sh, 80, 10); // A..J
  applyBanner_(
    sh,
    'J',
    'DASHBOARD ĐIỀU HÀNH KẾ HOẠCH SẢN XUẤT — XƯỞNG SME',
    'Góc nhìn Chủ xưởng (30 giây): Theo dõi Tiến độ 50 LSX, Tỷ lệ QC, Chi phí cần mua NVL thiếu & 6 Biểu đồ điều hành.'
  );

  // --- 5 THẺ KPI (Rows 4..5) ---
  const kpis = [
    { cols: 'A4:B4', valCell: 'A5:B5', title: 'TỔNG LỆNH SẢN XUẤT', formula: `=COUNTA(${TABS.KE_HOACH}!A8:A110)`, fmt: '#,##0', color: PALETTE.SLATE_DARK },
    { cols: 'C4:D4', valCell: 'C5:D5', title: 'TIẾN ĐỘ HOÀN THÀNH', formula: `=IFERROR(SUM(${TABS.KE_HOACH}!G8:G110)/SUM(${TABS.KE_HOACH}!F8:F110),0)`, fmt: '0.0%', color: PALETTE.MINT },
    { cols: 'E4:F4', valCell: 'E5:F5', title: 'LSX TRỄ HẠN CẦN GIỤC', formula: `=COUNTIF(${TABS.KE_HOACH}!M8:M110,"Trễ hạn")`, fmt: '#,##0', color: PALETTE.RED },
    { cols: 'G4:H4', valCell: 'G5:H5', title: 'TỶ LỆ ĐẠT CHUẨN QC', formula: `=IFERROR(SUM(${TABS.NHAT_KY}!G7:G250)/(SUM(${TABS.NHAT_KY}!G7:G250)+SUM(${TABS.NHAT_KY}!H7:H250)),0)`, fmt: '0.0%', color: PALETTE.MINT_DARK },
    { cols: 'I4:J4', valCell: 'I5:J5', title: 'TIỀN CẦN CHI MUA NVL', formula: `=SUM(${TABS.BOM}!R6:R40)`, fmt: '#,##0" đ"', color: PALETTE.AMBER }
  ];

  kpis.forEach(k => {
    sh.getRange(k.cols).merge().setValue(k.title)
      .setBackground(PALETTE.SLATE_ALT).setFontColor(PALETTE.SLATE_MUTED)
      .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(9).setFontWeight('bold')
      .setHorizontalAlignment('center').setVerticalAlignment('middle')
      .setBorder(true, true, false, true, false, false, PALETTE.BORDER_DARK, SpreadsheetApp.BorderStyle.SOLID);

    sh.getRange(k.valCell).merge().setFormula(k.formula).setNumberFormat(k.fmt)
      .setBackground(PALETTE.WHITE).setFontColor(k.color)
      .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(16).setFontWeight('bold')
      .setHorizontalAlignment('center').setVerticalAlignment('middle')
      .setBorder(false, true, true, true, false, false, PALETTE.BORDER_DARK, SpreadsheetApp.BorderStyle.SOLID);
  });
  sh.setRowHeight(4, 24);
  sh.setRowHeight(5, 38);
  sh.setRowHeight(6, 10);

  // --- BẢNG 1 (Trái A7:E14): TIẾN ĐỘ THEO 6 TỔ / CHUYỀN ---
  sh.getRange('A7:E7').merge().setValue('1. TIẾN ĐỘ SẢN XUẤT THEO TỔ / CHUYỀN')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.getRange('A8:E8').setValues([['Tổ / Chuyền', 'Số LSX', 'SL Kế hoạch', 'SL Đạt (OK)', '% Hoàn thành']]);
  formatTableHeader_(sh.getRange('A8:E8'));

  const teamRows = [];
  for (let i = 0; i < 6; i++) {
    const r = 9 + i;
    const dmRow = 6 + i;
    teamRows.push([
      `=IF(${TABS.DANH_MUC}!F${dmRow}="","",${TABS.DANH_MUC}!F${dmRow})`,
      `=IF(A${r}="","",COUNTIF(${TABS.KE_HOACH}!$E$8:$E$110,A${r}))`,
      `=IF(A${r}="","",SUMIF(${TABS.KE_HOACH}!$E$8:$E$110,A${r},${TABS.KE_HOACH}!$F$8:$F$110))`,
      `=IF(A${r}="","",SUMIF(${TABS.KE_HOACH}!$E$8:$E$110,A${r},${TABS.KE_HOACH}!$G$8:$G$110))`,
      `=IF(A${r}="","",IFERROR(D${r}/C${r},0))`
    ]);
    sh.setRowHeight(r, 25);
  }
  sh.getRange(9, 1, 6, 5).setFormulas(teamRows);
  sh.getRange('A9:E14')
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10).setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange('B9:D14').setNumberFormat('#,##0').setHorizontalAlignment('right');
  sh.getRange('E9:E14').setNumberFormat('0.0%').setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.MINT_DARK);

  // --- BẢNG 2 (Phải G7:J12): CƠ CẤU TRẠNG THÁI LSX ---
  sh.getRange('G7:J7').merge().setValue('2. CƠ CẤU TRẠNG THÁI LỆNH SẢN XUẤT')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.getRange('G8:J8').setValues([['Trạng thái', 'Số lượng LSX', 'Tỷ trọng', 'Ghi chú']]);
  formatTableHeader_(sh.getRange('G8:J8'));

  const statuses = [
    ['Hoàn thành', 'Đã đạt 100% SL kế hoạch'],
    ['Đang sản xuất', 'Đang chạy đúng tiến độ'],
    ['Trễ hạn', 'Quá hạn giao, cần đốc thúc'],
    ['Chưa bắt đầu', 'Chưa phát sinh sản lượng']
  ];
  statuses.forEach((s, idx) => {
    const r = 9 + idx;
    sh.getRange(r, 7).setValue(s[0]);
    sh.getRange(r, 8).setFormula(`=COUNTIF(${TABS.KE_HOACH}!$M$8:$M$110,G${r})`);
    sh.getRange(r, 9).setFormula(`=IFERROR(H${r}/SUM($H$9:$H$12),0)`);
    sh.getRange(r, 10).setValue(s[1]).setFontColor(PALETTE.SLATE_MUTED).setFontSize(9);
  });
  sh.getRange('G9:J12')
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10).setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange('H9:H12').setNumberFormat('#,##0').setHorizontalAlignment('center').setFontWeight('bold');
  sh.getRange('I9:I12').setNumberFormat('0.0%').setHorizontalAlignment('center');

  sh.setRowHeight(7, 26);
  sh.setRowHeight(8, 30);
  sh.setRowHeight(15, 10);

  // --- BẢNG 3 (Trái A16:D26): XU HƯỚNG SẢN LƯỢNG 10 NGÀY GẦN NHẤT ---
  sh.getRange('A16:D16').merge().setValue('3. XU HƯỚNG SẢN LƯỢNG 10 NGÀY GẦN NHẤT')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.getRange('A17:D17').setValues([['Ngày SX', 'SL Đạt (OK)', 'SL Lỗi (NG)', 'Tỷ lệ NG']]);
  formatTableHeader_(sh.getRange('A17:D17'));

  const trendRows = [];
  for (let i = 0; i < 10; i++) {
    const r = 18 + i;
    const offset = i - 9; // Từ 9 ngày trước -> hôm nay
    trendRows.push([
      `=TODAY()${offset === 0 ? '' : offset}`,
      `=SUMIFS(${TABS.NHAT_KY}!$G$7:$G$250,${TABS.NHAT_KY}!$B$7:$B$250,A${r})`,
      `=SUMIFS(${TABS.NHAT_KY}!$H$7:$H$250,${TABS.NHAT_KY}!$B$7:$B$250,A${r})`,
      `=IFERROR(C${r}/(B${r}+C${r}),0)`
    ]);
    sh.setRowHeight(r, 24);
  }
  sh.getRange(18, 1, 10, 4).setFormulas(trendRows);
  sh.getRange('A18:D27')
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10).setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange('A18:A27').setNumberFormat('dd/mm').setHorizontalAlignment('center');
  sh.getRange('B18:C27').setNumberFormat('#,##0').setHorizontalAlignment('right');
  sh.getRange('D18:D27').setNumberFormat('0.0%').setHorizontalAlignment('center');

  // --- BẢNG 4 (Phải G16:J25): PHÂN TÍCH NGUYÊN NHÂN LỖI QC ---
  sh.getRange('G16:J16').merge().setValue('4. PHÂN TÍCH NGUYÊN NHÂN LỖI QC (NG)')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.getRange('G17:J17').setValues([['Nguyên nhân lỗi', 'Tổng SL Lỗi (NG)', 'Số lượt lỗi', 'Tỷ trọng NG']]);
  formatTableHeader_(sh.getRange('G17:J17'));

  const qcRows = [];
  for (let i = 0; i < 7; i++) {
    const r = 18 + i;
    const dmRow = 7 + i; // Bỏ qua dòng 6 'Không lỗi'
    qcRows.push([
      `=IF(${TABS.DANH_MUC}!Q${dmRow}="","",${TABS.DANH_MUC}!Q${dmRow})`,
      `=IF(G${r}="","",SUMIF(${TABS.NHAT_KY}!$J$7:$J$250,G${r},${TABS.NHAT_KY}!$H$7:$H$250))`,
      `=IF(G${r}="","",COUNTIF(${TABS.NHAT_KY}!$J$7:$J$250,G${r}))`,
      `=IF(G${r}="","",IFERROR(H${r}/SUM($H$18:$H$24),0))`
    ]);
  }
  sh.getRange(18, 7, 7, 4).setFormulas(qcRows);
  sh.getRange('G18:J24')
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10).setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange('H18:I24').setNumberFormat('#,##0').setHorizontalAlignment('right');
  sh.getRange('J18:J24').setNumberFormat('0.0%').setHorizontalAlignment('center');

  sh.setRowHeight(16, 26);
  sh.setRowHeight(17, 30);
  sh.setRowHeight(28, 12);

  // --- 6 BIỂU ĐỒ TRỰC QUAN (LƯỚI 2 CỘT x 3 HÀNG TỪ DÒNG 29) ---
  // Hàng 1 (Row 29): Biểu đồ 1 & 2
  const chart1 = sh.newChart()
    .setChartType(Charts.ChartType.COLUMN)
    .addRange(shKeHoach.getRange('A7:A22'))
    .addRange(shKeHoach.getRange('F7:G22'))
    .setNumHeaders(1)
    .setMergeStrategy(Charts.ChartMergeStrategy.MERGE_COLUMNS)
    .setOption('title', '1. SO SÁNH SẢN LƯỢNG KẾ HOẠCH VS THỰC TẾ (TOP 15 LSX)')
    .setOption('titleTextStyle', { color: PALETTE.SLATE_DARK, fontSize: 11, bold: true })
    .setOption('colors', ['#CBD5E1', PALETTE.MINT])
    .setOption('legend', { position: 'top' })
    .setOption('width', 590)
    .setOption('height', 300)
    .setPosition(29, 1, 0, 0)
    .build();
  sh.insertChart(chart1);

  const chart2 = sh.newChart()
    .setChartType(Charts.ChartType.PIE)
    .addRange(sh.getRange('G8:H12'))
    .setNumHeaders(1)
    .setOption('title', '2. TỶ TRỌNG TRẠNG THÁI LỆNH SẢN XUẤT (50 LSX)')
    .setOption('titleTextStyle', { color: PALETTE.SLATE_DARK, fontSize: 11, bold: true })
    .setOption('pieHole', 0.45)
    .setOption('colors', [PALETTE.MINT, '#3B82F6', PALETTE.RED, '#94A3B8'])
    .setOption('legend', { position: 'right' })
    .setOption('width', 520)
    .setOption('height', 300)
    .setPosition(29, 6, 10, 0)
    .build();
  sh.insertChart(chart2);

  // Hàng 2 (Row 45): Biểu đồ 3 & 4
  const chart3 = sh.newChart()
    .setChartType(Charts.ChartType.BAR)
    .addRange(sh.getRange('A8:A14'))
    .addRange(sh.getRange('E8:E14'))
    .setNumHeaders(1)
    .setMergeStrategy(Charts.ChartMergeStrategy.MERGE_COLUMNS)
    .setOption('title', '3. TỶ LỆ HOÀN THÀNH (%) THEO TỔ / CHUYỀN')
    .setOption('titleTextStyle', { color: PALETTE.SLATE_DARK, fontSize: 11, bold: true })
    .setOption('colors', [PALETTE.MINT])
    .setOption('legend', { position: 'none' })
    .setOption('width', 590)
    .setOption('height', 300)
    .setPosition(45, 1, 0, 0)
    .build();
  sh.insertChart(chart3);

  const chart4 = sh.newChart()
    .setChartType(Charts.ChartType.LINE)
    .addRange(sh.getRange('A17:C27'))
    .setNumHeaders(1)
    .setOption('title', '4. XU HƯỚNG SẢN LƯỢNG ĐẠT (OK) & LỖI (NG) 10 NGÀY GẦN NHẤT')
    .setOption('titleTextStyle', { color: PALETTE.SLATE_DARK, fontSize: 11, bold: true })
    .setOption('colors', [PALETTE.MINT, PALETTE.RED])
    .setOption('legend', { position: 'top' })
    .setOption('curveType', 'function')
    .setOption('width', 520)
    .setOption('height', 300)
    .setPosition(45, 6, 10, 0)
    .build();
  sh.insertChart(chart4);

  // Hàng 3 (Row 61): Biểu đồ 5 & 6
  const chart5 = sh.newChart()
    .setChartType(Charts.ChartType.COLUMN)
    .addRange(shBom.getRange('L5:L15'))
    .addRange(shBom.getRange('N5:O15'))
    .setNumHeaders(1)
    .setMergeStrategy(Charts.ChartMergeStrategy.MERGE_COLUMNS)
    .setOption('title', '5. ĐỐI CHIẾU NHU CẦU NVL VS TỒN KHO HIỆN TẠI (TOP 10 NVL)')
    .setOption('titleTextStyle', { color: PALETTE.SLATE_DARK, fontSize: 11, bold: true })
    .setOption('colors', ['#F59E0B', PALETTE.MINT])
    .setOption('legend', { position: 'top' })
    .setOption('width', 590)
    .setOption('height', 300)
    .setPosition(61, 1, 0, 0)
    .build();
  sh.insertChart(chart5);

  const chart6 = sh.newChart()
    .setChartType(Charts.ChartType.BAR)
    .addRange(sh.getRange('G17:H24'))
    .setNumHeaders(1)
    .setOption('title', '6. PHÂN TÍCH NGUYÊN NHÂN LỖI QC (SỐ LƯỢNG NG)')
    .setOption('titleTextStyle', { color: PALETTE.SLATE_DARK, fontSize: 11, bold: true })
    .setOption('colors', [PALETTE.RED])
    .setOption('legend', { position: 'none' })
    .setOption('width', 520)
    .setOption('height', 300)
    .setPosition(61, 6, 10, 0)
    .build();
  sh.insertChart(chart6);

  const widths = [145, 95, 105, 105, 100, 24, 175, 105, 85, 175];
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
}

/* ============================================================================
 * TAB 6: HƯỚNG DẪN SỬ DỤNG DÙNG CHUNG THEO TAB (3 VAI TRÒ XƯỞNG SME)
 * ============================================================================ */

function buildTabHdsd_(sh) {
  ensureGridSize_(sh, 25, 5); // A..E
  applyBanner_(
    sh,
    'E',
    'HƯỚNG DẪN SỬ DỤNG WORKBOOK KẾ HOẠCH SẢN XUẤT — FILE ĐI LÀM',
    'File Google Sheets dùng chung theo Tab (không cần đăng nhập, không cần cấp quyền Apps Script).'
  );

  sh.getRange('A4:E4').setValues([['Vai trò / Bước', 'Giai đoạn', 'Tab thao tác', 'Thao tác hằng ngày (1 ngày làm việc)', 'Lưu ý bảo vệ công thức']]);
  formatTableHeader_(sh.getRange('A4:E4'));
  sh.setRowHeight(4, 32);

  const steps = [
    [
      'Bước 1\n(Chủ / Quản lý)',
      'Khai báo Danh mục & Định mức (Setup 1 lần)',
      'Danh_Muc_Kho_NVL\nDinh_Muc_BOM',
      'Khai báo Sản phẩm (SKU), Tổ/Chuyền, Tồn kho NVL đầu kỳ & Đơn giá dự kiến tại Danh_Muc_Kho_NVL. Sau đó nhập Định mức tiêu hao cho từng SKU tại Dinh_Muc_BOM.',
      'Ô nền trắng là ô nhập liệu / Dropdown. Ô nền xám nhạt (#F8FAFC) chứa công thức tự tính, không gõ đè lên.'
    ],
    [
      'Bước 2\n(Quản lý / Thủ kho)',
      'Lập Kế hoạch & Dự trù Vật tư',
      'Ke_Hoach_SX\nDinh_Muc_BOM',
      'Thêm Lệnh sản xuất (LSX) mới ở Ke_Hoach_SX: chọn Mã SP, Tổ/Chuyền, SL Kế hoạch, Ngày BĐ và Hạn giao. Thanh Gantt 30 ngày tự tô màu; bên Dinh_Muc_BOM tự báo mã NVL thiếu và Thành tiền cần mua.',
      'Có thể đổi ngày ở ô C3 (Ngày bắt đầu lịch Gantt) để xem lịch sản xuất các tuần trước/sau.'
    ],
    [
      'Bước 3\n(Tổ trưởng / QC)',
      'Nhập Sản lượng Cuối Ca',
      'Nhat_Ky_San_Luong',
      'Cuối mỗi ca, Tổ trưởng chỉ mở đúng tab Nhat_Ky_San_Luong, chọn Ca & Mã LSX bằng Dropdown (Tên SP tự hiện), nhập SL Đạt (OK), SL Lỗi (NG) và Lý do lỗi.',
      'Chủ xưởng khi share file cho nhân viên có thể bật Bảo vệ dải ô cho các cột nền xám nhạt để tránh xóa nhầm.'
    ],
    [
      'Bước 4\n(Chủ xưởng)',
      'Xem Điều hành 30 giây buổi sáng',
      'Dashboard',
      'Mở Dashboard xem 5 KPI (Tổng LSX, % Hoàn thành, Số đơn Trễ hạn, Tỷ lệ QC, Tiền cần chi mua NVL thiếu) và 6 Biểu đồ trực quan để chốt phương án sản xuất & mua hàng trong ngày.',
      'Toàn bộ số liệu & 6 Biểu đồ tự cập nhật tức thì theo dữ liệu của Bước 2 và Bước 3.'
    ]
  ];

  sh.getRange(5, 1, steps.length, 5).setValues(steps)
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle').setWrap(true)
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  sh.getRange('A5:A8').setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.MINT_DARK).setBackground(PALETTE.MINT_LIGHT);
  sh.getRange('B5:B8').setFontWeight('bold').setFontColor(PALETTE.SLATE_DARK);
  sh.getRange('C5:C8').setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.MINT);

  for (let r = 5; r <= 8; r++) sh.setRowHeight(r, 76);

  const widths = [125, 185, 155, 360, 270];
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
}
