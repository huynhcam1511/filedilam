/**
 * ============================================================================
 * FILE ĐI LÀM — DÒNG GOOGLE SHEETS THUẦN (WORKBOOK TƯƠNG TÁC)
 * SẢN PHẨM: KẾ HOẠCH SẢN XUẤT & TIẾN ĐỘ XƯỞNG SME (GANTT & BOM)
 * ============================================================================
 * HƯỚNG DẪN DỰNG FILE BÀN GIAO (CHẠY 1 LẦN DUY NHẤT):
 * 1. Tạo 1 Google Sheet mới trong Google Drive (02_BAN_NHAP_DEV).
 * 2. Mở Tiện ích mở rộng -> Apps Script -> Dán toàn bộ file này vào và bấm Lưu.
 * 3. Chọn hàm `buildKeHoachSanXuat` ở thanh trên -> bấm ▶ Chạy.
 * 4. Sau khi dựng xong 6 tab chuẩn, có thể xóa code hoặc giữ nguyên (không có
 *    onOpen/menu thừa), chuyển sang 01_BAN_CHINH_THUC_BAN_KHACH lấy link /copy.
 *
 * Lưu ý: 100% tính toán (Gantt 30 ngày, Tiến độ LSX, Dự trù BOM, QC/NG,
 * Dashboard & Biểu đồ) chạy bằng công thức Google Sheets thuần.
 * Khách /copy về dùng ngay, KHÔNG cần ủy quyền Apps Script.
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
 * Hàm chính dựng toàn bộ Workbook Kế hoạch Sản xuất (6 tab + Dữ liệu mẫu + Biểu đồ)
 */
function buildKeHoachSanXuat() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Không tìm thấy Spreadsheet đang mở.');

  // Tự động đồng bộ tên file chuẩn FILE ĐI LÀM & chuẩn hóa locale en_US để công thức dấu phẩy (,) chạy 100%
  const currentName = ss.getName();
  if (currentName !== APP_TITLE && !currentName.startsWith('Bản sao của')) {
    ss.rename(APP_TITLE);
  }
  ss.setSpreadsheetLocale('en_US');

  // Tạo hoặc làm sạch 6 tab theo đúng thứ tự
  const tabOrder = [
    TABS.DASHBOARD,
    TABS.KE_HOACH,
    TABS.BOM,
    TABS.NHAT_KY,
    TABS.DANH_MUC,
    TABS.HDSD
  ];

  // Đảm bảo có ít nhất 1 sheet tạm để xóa sạch các sheet thừa an toàn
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

  // Xóa các sheet không nằm trong danh sách chuẩn
  existingSheets.forEach(s => {
    if (tabOrder.indexOf(s.getName()) === -1) {
      ss.deleteSheet(s);
    }
  });

  // Sắp xếp lại thứ tự tab
  tabOrder.forEach((name, idx) => {
    ss.setActiveSheet(sheetsMap[name]);
    ss.moveActiveSheet(idx + 1);
  });

  // Dựng từng tab theo thứ tự phụ thuộc dữ liệu
  buildTabDanhMuc_(sheetsMap[TABS.DANH_MUC]);
  buildTabKeHoach_(sheetsMap[TABS.KE_HOACH], sheetsMap[TABS.DANH_MUC]);
  buildTabNhatKy_(sheetsMap[TABS.NHAT_KY], sheetsMap[TABS.KE_HOACH], sheetsMap[TABS.DANH_MUC]);
  buildTabBom_(sheetsMap[TABS.BOM], sheetsMap[TABS.DANH_MUC]);
  buildTabDashboard_(sheetsMap[TABS.DASHBOARD], sheetsMap[TABS.KE_HOACH]);
  buildTabHdsd_(sheetsMap[TABS.HDSD]);

  // Đặt tab Dashboard làm màn hình mở đầu
  ss.setActiveSheet(sheetsMap[TABS.DASHBOARD]);
  SpreadsheetApp.flush();
  ss.toast('Đã dựng xong Workbook Kế hoạch Sản xuất (6 tab + Gantt + BOM + Dashboard)!', 'FILE ĐI LÀM', 6);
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

/* ============================================================================
 * TAB 5: DANH MỤC & KHO NGUYÊN VẬT LIỆU (MASTER DATA)
 * ============================================================================ */

function buildTabDanhMuc_(sh) {
  ensureGridSize_(sh, 45, 17); // A..Q (17 cols)
  applyBanner_(
    sh,
    'Q',
    'DANH MỤC CHUẨN & TỒN KHO NGUYÊN VẬT LIỆU (MASTER DATA)',
    'Khai báo Sản phẩm (SKU), Tổ/Chuyền, Tồn kho NVL và Lý do lỗi QC. Các ô nền xám nhạt tự động tính toán.'
  );

  // --- KHỐI 1: SẢN PHẨM (A..D) ---
  sh.getRange('A4:D4').merge().setValue('1. DANH MỤC SẢN PHẨM / THÀNH PHẨM')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.getRange('A5:D5').setValues([['Mã SP', 'Tên Sản phẩm', 'ĐVT', 'Nhóm hàng']]);
  formatTableHeader_(sh.getRange('A5:D5'));

  const products = [
    ['SPSP-104201', 'Áo Polo Cotton Cao Cấp', 'Cái', 'Hàng dệt may'],
    ['SPSP-104202', 'Quần Tây Công Sở Slimfit', 'Chiếc', 'Hàng dệt may'],
    ['SPSP-208310', 'Hộp Giấy Kraft Nắp Gài 25x18', 'Hộp', 'Bao bì'],
    ['SPSP-208311', 'Túi Zip Màng Ghép Bạc 500g', 'Túi', 'Bao bì'],
    ['SPSP-305112', 'Kệ Sắt Lắp Ráp 4 Tầng', 'Bộ', 'Cơ khí nhẹ'],
    ['SPSP-305113', 'Bàn Làm Việc Chân Sắt 1m2', 'Cái', 'Nội thất']
  ];
  sh.getRange(6, 1, products.length, 4).setValues(products);
  sh.getRange('A6:D30')
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange('A6:A30').setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.SLATE_TEXT);
  sh.getRange('C6:C30').setHorizontalAlignment('center');

  // --- KHỐI 2: TỔ / CHUYỀN (F..G) ---
  sh.getRange('F4:G4').merge().setValue('2. TỔ / CHUYỀN SẢN XUẤT')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.getRange('F5:G5').setValues([['Tên Tổ / Chuyền', 'Tổ trưởng / Ghi chú']]);
  formatTableHeader_(sh.getRange('F5:G5'));

  const teams = [
    ['Chuyền May 01', 'Tổ trưởng: Nguyễn Văn An'],
    ['Chuyền May 02', 'Tổ trưởng: Trần Thị Bình'],
    ['Tổ In & Bế Hộp', 'Tổ trưởng: Lê Minh Cường'],
    ['Tổ Cơ Khí & Hàn', 'Tổ trưởng: Phạm Quốc Dũng'],
    ['Tổ Đóng Gói & QC', 'Tổ trưởng: Hoàng Mai Lan']
  ];
  sh.getRange(6, 6, teams.length, 2).setValues(teams);
  sh.getRange('F6:G25')
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  // --- KHỐI 3: KHO NGUYÊN VẬT LIỆU (I..O) ---
  sh.getRange('I4:O4').merge().setValue('3. KHO NGUYÊN VẬT LIỆU (NVL)')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.getRange('I5:O5').setValues([[
    'Mã NVL', 'Tên Nguyên Vật Liệu', 'ĐVT', 'Tồn kho hiện tại', 'Tồn tối thiểu', 'Đơn giá dự kiến', 'Tình trạng tồn'
  ]]);
  formatTableHeader_(sh.getRange('I5:O5'));

  const materials = [
    ['NVLM-410101', 'Vải Cá Sấu Cotton 65/35', 'Mét', 420, 150, 68000],
    ['NVLM-410102', 'Chỉ May Poly 40/2', 'Cuộn', 180, 50, 18000],
    ['NVLM-410103', 'Nút Áo Nhựa 4 Lỗ', 'Cái', 3500, 1000, 350],
    ['NVLM-410104', 'Vải Kaki Tuyết Mưa', 'Mét', 160, 120, 85000],
    ['NVLM-520201', 'Giấy Kraft Nhật 300gsm', 'Tờ', 1800, 600, 4200],
    ['NVLM-520202', 'Mực In Offset 4 Màu', 'Kg', 25, 15, 240000],
    ['NVLM-520203', 'Màng Ghép BOPP/AL/PE', 'Mét', 900, 400, 12500],
    ['NVLM-630301', 'Thép Hộp Vuông 25x25x1.2', 'Mét', 190, 100, 32000],
    ['NVLM-630302', 'Gỗ MDF Phủ Melamine 17mm', 'Tấm', 45, 20, 385000],
    ['NVLM-630303', 'Sơn Tĩnh Điện Đen Mờ', 'Kg', 30, 15, 145000]
  ];
  sh.getRange(6, 9, materials.length, 6).setValues(materials);

  const statusFormulas = [];
  for (let r = 6; r <= 35; r++) {
    statusFormulas.push([`=IF(I${r}="","",IF(L${r}<=M${r},"Sắp hết / Cần nhập","An toàn"))`]);
  }
  sh.getRange(6, 15, 30, 1).setFormulas(statusFormulas);

  sh.getRange('I6:O35')
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange('I6:I35').setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.SLATE_TEXT);
  sh.getRange('K6:K35').setHorizontalAlignment('center');
  sh.getRange('L6:N35').setNumberFormat('#,##0').setHorizontalAlignment('right');
  sh.getRange('O6:O35').setBackground(PALETTE.SLATE_BG).setHorizontalAlignment('center').setFontWeight('bold');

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

  // Conditional Formatting cho Tình trạng tồn kho NVL
  const ruleLowStock = SpreadsheetApp.newConditionalFormatRule()
    .whenTextContains('Sắp hết')
    .setBackground(PALETTE.RED_BG).setFontColor(PALETTE.RED)
    .setRanges([sh.getRange('O6:O35')]).build();
  const ruleSafeStock = SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('An toàn')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setRanges([sh.getRange('O6:O35')]).build();
  sh.setConditionalFormatRules([ruleLowStock, ruleSafeStock]);

  sh.setRowHeight(4, 28);
  sh.setRowHeight(5, 34);
  for (let r = 6; r <= 35; r++) sh.setRowHeight(r, 28);

  const widths = [110, 210, 65, 115, 22, 145, 180, 22, 110, 210, 65, 110, 100, 115, 145, 22, 185];
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setFrozenRows(5);
}

/* ============================================================================
 * TAB 2: KẾ HOẠCH SẢN XUẤT & LỊCH GANTT 30 NGÀY
 * ============================================================================ */

function buildTabKeHoach_(sh, shDanhMuc) {
  const GANTT_DAYS = 30;
  const TOTAL_COLS = 13 + GANTT_DAYS; // A..M (13) + N..AQ (30) = 43 cols
  ensureGridSize_(sh, 55, TOTAL_COLS);

  // Banner tách ranh giới cột D/E để tương thích setFrozenColumns(4)
  sh.getRange('A1:D1').merge()
    .setValue('KẾ HOẠCH LỆNH SẢN XUẤT & BIỂU ĐỒ GANTT 30 NGÀY')
    .setBackground(PALETTE.MINT).setFontColor(PALETTE.WHITE)
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(13).setFontWeight('bold')
    .setVerticalAlignment('middle').setHorizontalAlignment('left');
  sh.getRange('E1:AQ1').merge().setBackground(PALETTE.MINT);
  sh.setRowHeight(1, 42);

  sh.getRange('A2:D2').merge()
    .setValue('Tự động cộng sản lượng OK/NG từ Nhật ký & tô màu tiến độ Gantt.')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle').setHorizontalAlignment('left');
  sh.getRange('E2:AQ2').merge().setBackground(PALETTE.MINT_LIGHT);
  sh.setRowHeight(2, 26);
  sh.setRowHeight(3, 10);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const ganttStart = new Date(today.getTime() - 5 * 86400000); // Bắt đầu từ 5 ngày trước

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

  // Row 6: Nhãn Thứ trong tuần cho Gantt (N6:AQ6) & Tiêu đề nhóm cột trái (tách ranh giới D/E)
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

  // Dữ liệu mẫu 10 Lệnh sản xuất thực chiến (Rows 8..17)
  const addDays = d => new Date(today.getTime() + d * 86400000);
  const sampleOrders = [
    ['LSXU-100201', 'ĐH-2601 | Thời trang An Phước', 'SPSP-104201', 'Chuyền May 01', 500, addDays(-4), addDays(2)],
    ['LSXU-100202', 'ĐH-2602 | Chuỗi Cafe Gió', 'SPSP-104201', 'Chuyền May 02', 300, addDays(-5), addDays(-1)], // Trễ hạn
    ['LSXU-100203', 'ĐH-2603 | Công ty Minh Long', 'SPSP-104202', 'Chuyền May 01', 250, addDays(-3), addDays(4)],
    ['LSXU-100204', 'ĐH-2604 | Tiệm Bánh Mùa Thu', 'SPSP-208310', 'Tổ In & Bế Hộp', 1200, addDays(-5), addDays(0)], // Hoàn thành
    ['LSXU-100205', 'ĐH-2605 | Nông Sản Sạch Tây Nguyên', 'SPSP-208311', 'Tổ In & Bế Hộp', 2000, addDays(-2), addDays(6)],
    ['LSXU-100206', 'ĐH-2606 | Siêu Thị Mini Mart', 'SPSP-305112', 'Tổ Cơ Khí & Hàn', 80, addDays(-4), addDays(3)],
    ['LSXU-100207', 'ĐH-2607 | Văn Phòng TechHub', 'SPSP-305113', 'Tổ Cơ Khí & Hàn', 40, addDays(-6), addDays(-2)], // Trễ hạn
    ['LSXU-100208', 'ĐH-2608 | Xưởng Đồng Phục Pro', 'SPSP-104202', 'Chuyền May 02', 400, addDays(1), addDays(9)],   // Chưa bắt đầu
    ['LSXU-100209', 'ĐH-2609 | Quà Tặng Doanh Nghiệp', 'SPSP-208310', 'Tổ Đóng Gói & QC', 800, addDays(0), addDays(7)],
    ['LSXU-100210', 'ĐH-2610 | Nội Thất Nhà Phố', 'SPSP-305113', 'Tổ Đóng Gói & QC', 60, addDays(2), addDays(11)]
  ];

  // Ghi dữ liệu vào các cột input (A, B, C, E, F, K, L)
  sampleOrders.forEach((o, idx) => {
    const r = 8 + idx;
    sh.getRange(r, 1, 1, 3).setValues([[o[0], o[1], o[2]]]);
    sh.getRange(r, 5, 1, 2).setValues([[o[3], o[4]]]);
    sh.getRange(r, 11, 1, 2).setValues([[o[5], o[6]]]);
  });

  // Công thức cho toàn bộ Rows 8..40 (33 dòng sẵn sàng mở rộng)
  const END_ROW = 40;
  for (let r = 8; r <= END_ROW; r++) {
    sh.getRange(r, 4).setFormula(`=IF(C${r}="","",IFERROR(VLOOKUP(C${r},${TABS.DANH_MUC}!$A$6:$B$50,2,FALSE),""))`);
    sh.getRange(r, 7).setFormula(`=IF(A${r}="","",SUMIFS(${TABS.NHAT_KY}!$G$7:$G$200,${TABS.NHAT_KY}!$D$7:$D$200,A${r}))`);
    sh.getRange(r, 8).setFormula(`=IF(A${r}="","",SUMIFS(${TABS.NHAT_KY}!$H$7:$H$200,${TABS.NHAT_KY}!$D$7:$D$200,A${r}))`);
    sh.getRange(r, 9).setFormula(`=IF(A${r}="","",IFERROR(MIN(1,G${r}/F${r}),0))`);
    sh.getRange(r, 10).setFormula(`=IF(A${r}="","",SPARKLINE(I${r},{"charttype","bar";"max",1;"color1","#059669";"color2","#E2E8F0"}))`);
    sh.getRange(r, 13).setFormula(`=IF(A${r}="","",IF(G${r}>=F${r},"Hoàn thành",IF(AND(L${r}<>"",L${r}<TODAY(),G${r}<F${r}),"Trễ hạn",IF(G${r}>0,"Đang sản xuất","Chưa bắt đầu"))))`);
    sh.setRowHeight(r, 30);
  }

  // Định dạng bảng
  const bodyRange = sh.getRange(8, 1, END_ROW - 7, TOTAL_COLS);
  bodyRange
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  sh.getRange(8, 1, END_ROW - 7, 1).setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.SLATE_TEXT);
  sh.getRange(8, 3, END_ROW - 7, 1).setHorizontalAlignment('center');
  sh.getRange(8, 4, END_ROW - 7, 1).setBackground(PALETTE.SLATE_BG);
  sh.getRange(8, 6, END_ROW - 7, 3).setNumberFormat('#,##0').setHorizontalAlignment('right');
  sh.getRange(8, 7, END_ROW - 7, 2).setBackground(PALETTE.SLATE_BG);
  sh.getRange(8, 9, END_ROW - 7, 1).setNumberFormat('0%').setHorizontalAlignment('center').setBackground(PALETTE.SLATE_BG).setFontWeight('bold');
  sh.getRange(8, 10, END_ROW - 7, 1).setBackground(PALETTE.SLATE_BG);
  sh.getRange(8, 11, END_ROW - 7, 2).setNumberFormat('dd/mm/yyyy').setHorizontalAlignment('center');
  sh.getRange(8, 13, END_ROW - 7, 1).setHorizontalAlignment('center').setFontWeight('bold').setBackground(PALETTE.SLATE_BG);

  // Data Validation Dropdowns
  const dvSku = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shDanhMuc.getRange('A6:A50'), true).setAllowInvalid(false).build();
  sh.getRange(8, 3, END_ROW - 7, 1).setDataValidation(dvSku);

  const dvTeam = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shDanhMuc.getRange('F6:F30'), true).setAllowInvalid(false).build();
  sh.getRange(8, 5, END_ROW - 7, 1).setDataValidation(dvTeam);

  // Conditional Formatting cho Trạng thái + Thanh Gantt 30 ngày
  const ganttGrid = sh.getRange(8, 14, END_ROW - 7, GANTT_DAYS);
  const statusCol = sh.getRange(8, 13, END_ROW - 7, 1);

  const rules = [
    // Trạng thái cột M
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Hoàn thành')
      .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK).setRanges([statusCol]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Trễ hạn')
      .setBackground(PALETTE.RED_BG).setFontColor(PALETTE.RED).setRanges([statusCol]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Đang sản xuất')
      .setBackground('#EFF6FF').setFontColor('#1D4ED8').setRanges([statusCol]).build(),

    // Gantt Bars (Ưu tiên Trễ hạn -> Hoàn thành -> Đang chạy -> Hôm nay)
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

  // Độ rộng cột
  const leftWidths = [105, 195, 100, 190, 130, 90, 90, 80, 80, 110, 95, 95, 115];
  leftWidths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  for (let c = 14; c <= TOTAL_COLS; c++) {
    sh.setColumnWidth(c, 36);
  }

  sh.setFrozenRows(7);
  sh.setFrozenColumns(4);
}

/* ============================================================================
 * TAB 4: NHẬT KÝ SẢN LƯỢNG & KIỂM SOÁT QC / NG
 * ============================================================================ */

function buildTabNhatKy_(sh, shKeHoach, shDanhMuc) {
  ensureGridSize_(sh, 80, 11); // A..K
  applyBanner_(
    sh,
    'K',
    'NHẬT KÝ SẢN LƯỢNG HẰNG NGÀY & KIỂM SOÁT LỖI QC (OK / NG)',
    'Tổ trưởng hoặc QC nhập sản lượng theo ca. Số liệu tự động cộng dồn về Kế hoạch sản xuất & Dashboard.'
  );

  // Dải tổng hợp nhanh Row 4
  sh.setRowHeight(4, 30);
  sh.getRange('A4:F4').merge().setValue('TỔNG HỢP SẢN LƯỢNG ĐÃ GHI NHẬN:')
    .setBackground(PALETTE.SLATE_ALT).setFontColor(PALETTE.SLATE_DARK)
    .setFontWeight('bold').setFontSize(10).setHorizontalAlignment('right').setVerticalAlignment('middle');
  sh.getRange('G4').setFormula('=SUM(G7:G200)').setNumberFormat('#,##0')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(11).setHorizontalAlignment('right').setVerticalAlignment('middle');
  sh.getRange('H4').setFormula('=SUM(H7:H200)').setNumberFormat('#,##0')
    .setBackground(PALETTE.RED_BG).setFontColor(PALETTE.RED)
    .setFontWeight('bold').setFontSize(11).setHorizontalAlignment('right').setVerticalAlignment('middle');
  sh.getRange('I4').setFormula('=IFERROR(G4/(G4+H4),0)').setNumberFormat('0.0%')
    .setBackground(PALETTE.MINT).setFontColor(PALETTE.WHITE)
    .setFontWeight('bold').setFontSize(11).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.getRange('J4:K4').merge().setValue('Tỷ lệ đạt chuẩn QC (OK %)')
    .setBackground(PALETTE.SLATE_ALT).setFontColor(PALETTE.SLATE_MUTED)
    .setFontSize(9).setHorizontalAlignment('left').setVerticalAlignment('middle');

  sh.setRowHeight(5, 8);

  // Headers Row 6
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

  // 15 dòng nhật ký mẫu khớp với 10 LSX
  const logs = [
    ['NKSL-700101', d(-4), 'Ca 1 (Sáng)', 'LSXU-100201', 'Chuyền May 01', 140, 4, 'Lỗi đường may / Mối hàn', 'An - Tổ 1'],
    ['NKSL-700102', d(-3), 'Ca 1 (Sáng)', 'LSXU-100201', 'Chuyền May 01', 165, 3, 'Không lỗi', 'An - Tổ 1'],
    ['NKSL-700103', d(-2), 'Ca 2 (Chiều)', 'LSXU-100201', 'Chuyền May 01', 95, 2, 'Không lỗi', 'An - Tổ 1'],
    ['NKSL-700104', d(-4), 'Ca 1 (Sáng)', 'LSXU-100202', 'Chuyền May 02', 90, 8, 'Vật tư đầu vào kém', 'Bình - Tổ 2'],
    ['NKSL-700105', d(-2), 'Ca 1 (Sáng)', 'LSXU-100202', 'Chuyền May 02', 110, 5, 'Lỗi đường may / Mối hàn', 'Bình - Tổ 2'],
    ['NKSL-700106', d(-2), 'Ca 1 (Sáng)', 'LSXU-100203', 'Chuyền May 01', 120, 2, 'Không lỗi', 'An - Tổ 1'],
    ['NKSL-700107', d(-4), 'Ca 1 (Sáng)', 'LSXU-100204', 'Tổ In & Bế Hộp', 450, 5, 'Lỗi in ấn / Sai màu', 'Cường - Tổ In'],
    ['NKSL-700108', d(-2), 'Ca 1 (Sáng)', 'LSXU-100204', 'Tổ In & Bế Hộp', 420, 4, 'Không lỗi', 'Cường - Tổ In'],
    ['NKSL-700109', d(-1), 'Ca 2 (Chiều)', 'LSXU-100204', 'Tổ In & Bế Hộp', 330, 3, 'Không lỗi', 'Cường - Tổ In'],
    ['NKSL-700110', d(-1), 'Ca 1 (Sáng)', 'LSXU-100205', 'Tổ In & Bế Hộp', 650, 12, 'Lỗi thao tác máy', 'Cường - Tổ In'],
    ['NKSL-700111', d(-3), 'Ca 1 (Sáng)', 'LSXU-100206', 'Tổ Cơ Khí & Hàn', 25, 1, 'Không lỗi', 'Dũng - Cơ khí'],
    ['NKSL-700112', d(-1), 'Ca 1 (Sáng)', 'LSXU-100206', 'Tổ Cơ Khí & Hàn', 30, 2, 'Trầy xước / Bẩn bề mặt', 'Dũng - Cơ khí'],
    ['NKSL-700113', d(-5), 'Ca 1 (Sáng)', 'LSXU-100207', 'Tổ Cơ Khí & Hàn', 15, 2, 'Sai kích thước / Thông số', 'Dũng - Cơ khí'],
    ['NKSL-700114', d(-3), 'Ca 2 (Chiều)', 'LSXU-100207', 'Tổ Cơ Khí & Hàn', 12, 1, 'Trầy xước / Bẩn bề mặt', 'Dũng - Cơ khí'],
    ['NKSL-700115', d(0), 'Ca 1 (Sáng)', 'LSXU-100209', 'Tổ Đóng Gói & QC', 220, 2, 'Không lỗi', 'Lan - QC']
  ];

  logs.forEach((l, idx) => {
    const r = 7 + idx;
    sh.getRange(r, 1, 1, 4).setValues([[l[0], l[1], l[2], l[3]]]);
    sh.getRange(r, 6, 1, 3).setValues([[l[4], l[5], l[6]]]);
    sh.getRange(r, 10, 1, 2).setValues([[l[7], l[8]]]);
  });

  const END_ROW = 60;
  for (let r = 7; r <= END_ROW; r++) {
    sh.getRange(r, 5).setFormula(`=IF(D${r}="","",IFERROR(VLOOKUP(D${r},${TABS.KE_HOACH}!$A$8:$D$40,4,FALSE),""))`);
    sh.getRange(r, 9).setFormula(`=IF(D${r}="","",IFERROR(H${r}/(G${r}+H${r}),0))`);
    sh.setRowHeight(r, 28);
  }

  sh.getRange(7, 1, END_ROW - 6, 11)
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  sh.getRange(7, 1, END_ROW - 6, 1).setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.SLATE_TEXT);
  sh.getRange(7, 2, END_ROW - 6, 1).setNumberFormat('dd/mm/yyyy').setHorizontalAlignment('center');
  sh.getRange(7, 3, END_ROW - 6, 2).setHorizontalAlignment('center');
  sh.getRange(7, 5, END_ROW - 6, 1).setBackground(PALETTE.SLATE_BG);
  sh.getRange(7, 7, END_ROW - 6, 2).setNumberFormat('#,##0').setHorizontalAlignment('right');
  sh.getRange(7, 9, END_ROW - 6, 1).setNumberFormat('0.0%').setHorizontalAlignment('center').setBackground(PALETTE.SLATE_BG);

  // Dropdowns
  const dvShift = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Ca 1 (Sáng)', 'Ca 2 (Chiều)', 'Ca 3 (Đêm)'], true).setAllowInvalid(false).build();
  sh.getRange(7, 3, END_ROW - 6, 1).setDataValidation(dvShift);

  const dvLsx = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shKeHoach.getRange('A8:A40'), true).setAllowInvalid(false).build();
  sh.getRange(7, 4, END_ROW - 6, 1).setDataValidation(dvLsx);

  const dvTeam = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shDanhMuc.getRange('F6:F30'), true).setAllowInvalid(false).build();
  sh.getRange(7, 6, END_ROW - 6, 1).setDataValidation(dvTeam);

  const dvQc = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shDanhMuc.getRange('Q6:Q20'), true).setAllowInvalid(false).build();
  sh.getRange(7, 10, END_ROW - 6, 1).setDataValidation(dvQc);

  const widths = [105, 95, 110, 105, 195, 130, 95, 95, 95, 185, 165];
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setFrozenRows(6);
  sh.getRange(6, 1, END_ROW - 5, 11).createFilter();
}

/* ============================================================================
 * TAB 3: ĐỊNH MỨC BOM & DỰ TRÙ THIẾU/ĐỦ NGUYÊN VẬT LIỆU
 * ============================================================================ */

function buildTabBom_(sh, shDanhMuc) {
  ensureGridSize_(sh, 55, 18); // A..R (18 cols)
  applyBanner_(
    sh,
    'R',
    'ĐỊNH MỨC NGUYÊN VẬT LIỆU (BOM) & DỰ TRÙ CẦN MUA THÊM',
    'Tự động nhân số lượng còn lại của các Lệnh sản xuất chưa hoàn thành với Định mức BOM và đối chiếu Tồn kho.'
  );

  // --- BÊN TRÁI (A..I): KHAI BÁO BOM ---
  sh.getRange('A4:I4').merge().setValue('1. BẢNG ĐỊNH MỨC NGUYÊN VẬT LIỆU CHO 1 ĐƠN VỊ SẢN PHẨM (BOM)')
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
    ['SPSP-104202', 'NVLM-410102', 0.2, 0.02],
    ['SPSP-208310', 'NVLM-520201', 1, 0.05],
    ['SPSP-208310', 'NVLM-520202', 0.015, 0.05],
    ['SPSP-208311', 'NVLM-520203', 0.6, 0.04],
    ['SPSP-208311', 'NVLM-520202', 0.01, 0.05],
    ['SPSP-305112', 'NVLM-630301', 8.5, 0.02],
    ['SPSP-305112', 'NVLM-630303', 0.4, 0.05],
    ['SPSP-305113', 'NVLM-630301', 5.2, 0.02],
    ['SPSP-305113', 'NVLM-630302', 0.5, 0.03],
    ['SPSP-305113', 'NVLM-630303', 0.35, 0.05]
  ];

  bomData.forEach((b, idx) => {
    const r = 6 + idx;
    sh.getRange(r, 1).setValue(b[0]);
    sh.getRange(r, 3).setValue(b[1]);
    sh.getRange(r, 6, 1, 2).setValues([[b[2], b[3]]]);
  });

  const BOM_END = 45;
  for (let r = 6; r <= BOM_END; r++) {
    sh.getRange(r, 2).setFormula(`=IF(A${r}="","",IFERROR(VLOOKUP(A${r},${TABS.DANH_MUC}!$A$6:$B$50,2,FALSE),""))`);
    sh.getRange(r, 4).setFormula(`=IF(C${r}="","",IFERROR(VLOOKUP(C${r},${TABS.DANH_MUC}!$I$6:$J$50,2,FALSE),""))`);
    sh.getRange(r, 5).setFormula(`=IF(C${r}="","",IFERROR(VLOOKUP(C${r},${TABS.DANH_MUC}!$I$6:$K$50,3,FALSE),""))`);
    sh.getRange(r, 8).setFormula(`=IF(A${r}="","",F${r}*(1+G${r}))`);
    sh.getRange(r, 9).setFormula(
      `=IF(A${r}="","",MAX(0,SUMIFS(${TABS.KE_HOACH}!$F$8:$F$40,${TABS.KE_HOACH}!$C$8:$C$40,A${r},${TABS.KE_HOACH}!$M$8:$M$40,"<>Hoàn thành")-SUMIFS(${TABS.KE_HOACH}!$G$8:$G$40,${TABS.KE_HOACH}!$C$8:$C$40,A${r},${TABS.KE_HOACH}!$M$8:$M$40,"<>Hoàn thành"))*H${r})`
    );
    sh.setRowHeight(r, 28);
  }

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

  // Dropdowns BOM
  const dvSku = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shDanhMuc.getRange('A6:A50'), true).setAllowInvalid(false).build();
  sh.getRange(6, 1, BOM_END - 5, 1).setDataValidation(dvSku);

  const dvNvl = SpreadsheetApp.newDataValidation()
    .requireValueInRange(shDanhMuc.getRange('I6:I50'), true).setAllowInvalid(false).build();
  sh.getRange(6, 3, BOM_END - 5, 1).setDataValidation(dvNvl);

  // --- BÊN PHẢI (K..R): DỰ TRÙ VẬT TƯ & CẢNH BÁO THIẾU/ĐỦ ---
  sh.getRange('K4:R4').merge().setValue('2. TỔNG HỢP DỰ TRÙ VẬT TƯ & CẢNH BÁO CẦN MUA THÊM')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');

  sh.getRange('K5:R5').setValues([[
    'Mã NVL', 'Tên Nguyên Vật Liệu', 'ĐVT', 'Tổng nhu cầu',
    'Tồn kho hiện tại', 'Chênh lệch', 'Cần mua thêm', 'Trạng thái'
  ]]);
  formatTableHeader_(sh.getRange('K5:R5'));

  const PLAN_END = 35;
  for (let r = 6; r <= PLAN_END; r++) {
    sh.getRange(r, 11).setFormula(`=IF(${TABS.DANH_MUC}!I${r}="","",${TABS.DANH_MUC}!I${r})`);
    sh.getRange(r, 12).setFormula(`=IF(K${r}="","",IFERROR(VLOOKUP(K${r},${TABS.DANH_MUC}!$I$6:$J$50,2,FALSE),""))`);
    sh.getRange(r, 13).setFormula(`=IF(K${r}="","",IFERROR(VLOOKUP(K${r},${TABS.DANH_MUC}!$I$6:$K$50,3,FALSE),""))`);
    sh.getRange(r, 14).setFormula(`=IF(K${r}="","",SUMIFS($I$6:$I$${BOM_END},$C$6:$C$${BOM_END},K${r}))`);
    sh.getRange(r, 15).setFormula(`=IF(K${r}="","",IFERROR(VLOOKUP(K${r},${TABS.DANH_MUC}!$I$6:$L$50,4,FALSE),0))`);
    sh.getRange(r, 16).setFormula(`=IF(K${r}="","",O${r}-N${r})`);
    sh.getRange(r, 17).setFormula(`=IF(K${r}="","",MAX(0,N${r}-O${r}))`);
    sh.getRange(r, 18).setFormula(`=IF(K${r}="","",IF(Q${r}>0,"THIẾU - CẦN ĐẶT",IF(N${r}=0,"Chưa có nhu cầu","ĐỦ VẬT TƯ")))`);
  }

  sh.getRange(6, 11, PLAN_END - 5, 8)
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle').setBackground(PALETTE.SLATE_BG)
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(6, 11, PLAN_END - 5, 1).setHorizontalAlignment('center').setFontWeight('bold');
  sh.getRange(6, 13, PLAN_END - 5, 1).setHorizontalAlignment('center');
  sh.getRange(6, 14, PLAN_END - 5, 4).setNumberFormat('#,##0.##').setHorizontalAlignment('right');
  sh.getRange(6, 17, PLAN_END - 5, 1).setFontWeight('bold');
  sh.getRange(6, 18, PLAN_END - 5, 1).setHorizontalAlignment('center').setFontWeight('bold');

  // Conditional Formatting cảnh báo thiếu vật tư
  const statusRange = sh.getRange(6, 18, PLAN_END - 5, 1);
  const ruleMissing = SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('THIẾU - CẦN ĐẶT')
    .setBackground(PALETTE.RED_BG).setFontColor(PALETTE.RED).setRanges([statusRange]).build();
  const ruleEnough = SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('ĐỦ VẬT TƯ')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK).setRanges([statusRange]).build();
  sh.setConditionalFormatRules([ruleMissing, ruleEnough]);

  sh.setRowHeight(4, 28);
  sh.setRowHeight(5, 34);
  const widths = [100, 175, 100, 175, 55, 80, 80, 90, 130, 22, 100, 175, 55, 100, 105, 95, 105, 135];
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setFrozenRows(5);
}

/* ============================================================================
 * TAB 1: DASHBOARD TỔNG QUAN ĐIỀU HÀNH SẢN XUẤT
 * ============================================================================ */

function buildTabDashboard_(sh, shKeHoach) {
  ensureGridSize_(sh, 38, 10); // A..J
  applyBanner_(
    sh,
    'J',
    'DASHBOARD ĐIỀU HÀNH KẾ HOẠCH SẢN XUẤT — XƯỞNG SME',
    'Theo dõi tức thời Tiến độ Lệnh sản xuất, Tỷ lệ đạt chuẩn QC và Cảnh báo thiếu hụt Nguyên vật liệu.'
  );

  // --- 5 THẺ KPI (Rows 4..5) ---
  const kpis = [
    { cols: 'A4:B4', valCell: 'A5:B5', title: 'TỔNG LỆNH SẢN XUẤT', formula: `=COUNTA(${TABS.KE_HOACH}!A8:A40)`, fmt: '#,##0', color: PALETTE.SLATE_DARK },
    { cols: 'C4:D4', valCell: 'C5:D5', title: 'TIẾN ĐỘ HOÀN THÀNH', formula: `=IFERROR(SUM(${TABS.KE_HOACH}!G8:G40)/SUM(${TABS.KE_HOACH}!F8:F40),0)`, fmt: '0.0%', color: PALETTE.MINT },
    { cols: 'E4:F4', valCell: 'E5:F5', title: 'LSX TRỄ HẠN', formula: `=COUNTIF(${TABS.KE_HOACH}!M8:M40,"Trễ hạn")`, fmt: '#,##0', color: PALETTE.RED },
    { cols: 'G4:H4', valCell: 'G5:H5', title: 'TỶ LỆ ĐẠT CHUẨN QC', formula: `=IFERROR(SUM(${TABS.NHAT_KY}!G7:G200)/(SUM(${TABS.NHAT_KY}!G7:G200)+SUM(${TABS.NHAT_KY}!H7:H200)),0)`, fmt: '0.0%', color: PALETTE.MINT_DARK },
    { cols: 'I4:J4', valCell: 'I5:J5', title: 'NVL THIẾU CẦN ĐẶT', formula: `=COUNTIF(${TABS.BOM}!R6:R35,"THIẾU - CẦN ĐẶT")`, fmt: '#,##0', color: PALETTE.AMBER }
  ];

  kpis.forEach(k => {
    sh.getRange(k.cols).merge().setValue(k.title)
      .setBackground(PALETTE.SLATE_ALT).setFontColor(PALETTE.SLATE_MUTED)
      .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(9).setFontWeight('bold')
      .setHorizontalAlignment('center').setVerticalAlignment('middle')
      .setBorder(true, true, false, true, false, false, PALETTE.BORDER_DARK, SpreadsheetApp.BorderStyle.SOLID);

    sh.getRange(k.valCell).merge().setFormula(k.formula).setNumberFormat(k.fmt)
      .setBackground(PALETTE.WHITE).setFontColor(k.color)
      .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(18).setFontWeight('bold')
      .setHorizontalAlignment('center').setVerticalAlignment('middle')
      .setBorder(false, true, true, true, false, false, PALETTE.BORDER_DARK, SpreadsheetApp.BorderStyle.SOLID);
  });
  sh.setRowHeight(4, 24);
  sh.setRowHeight(5, 38);
  sh.setRowHeight(6, 12);

  // --- BẢNG 1 (Trái A7:E14): TIẾN ĐỘ THEO TỔ / CHUYỀN ---
  sh.getRange('A7:E7').merge().setValue('TIẾN ĐỘ SẢN XUẤT THEO TỔ / CHUYỀN')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.getRange('A8:E8').setValues([['Tổ / Chuyền', 'Số LSX', 'SL Kế hoạch', 'SL Đạt (OK)', '% Hoàn thành']]);
  formatTableHeader_(sh.getRange('A8:E8'));

  for (let i = 0; i < 6; i++) {
    const r = 9 + i;
    const dmRow = 6 + i;
    sh.getRange(r, 1).setFormula(`=IF(${TABS.DANH_MUC}!F${dmRow}="","",${TABS.DANH_MUC}!F${dmRow})`);
    sh.getRange(r, 2).setFormula(`=IF(A${r}="","",COUNTIF(${TABS.KE_HOACH}!$E$8:$E$40,A${r}))`);
    sh.getRange(r, 3).setFormula(`=IF(A${r}="","",SUMIF(${TABS.KE_HOACH}!$E$8:$E$40,A${r},${TABS.KE_HOACH}!$F$8:$F$40))`);
    sh.getRange(r, 4).setFormula(`=IF(A${r}="","",SUMIF(${TABS.KE_HOACH}!$E$8:$E$40,A${r},${TABS.KE_HOACH}!$G$8:$G$40))`);
    sh.getRange(r, 5).setFormula(`=IF(A${r}="","",IFERROR(D${r}/C${r},0))`);
    sh.setRowHeight(r, 26);
  }
  sh.getRange('A9:E14')
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10).setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange('B9:D14').setNumberFormat('#,##0').setHorizontalAlignment('right');
  sh.getRange('E9:E14').setNumberFormat('0.0%').setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.MINT_DARK);

  // --- BẢNG 2 (Phải G7:J14): CƠ CẤU TRẠNG THÁI LSX ---
  sh.getRange('G7:J7').merge().setValue('CƠ CẤU TRẠNG THÁI LỆNH SẢN XUẤT')
    .setBackground(PALETTE.MINT_LIGHT).setFontColor(PALETTE.MINT_DARK)
    .setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.getRange('G8:J8').setValues([['Trạng thái', 'Số lượng LSX', 'Tỷ trọng', 'Ghi chú']]);
  formatTableHeader_(sh.getRange('G8:J8'));

  const statuses = [
    ['Hoàn thành', 'Đã đạt 100% SL kế hoạch'],
    ['Đang sản xuất', 'Đang chạy đúng tiến độ'],
    ['Trễ hạn', 'Quá hạn giao, chưa đủ SL'],
    ['Chưa bắt đầu', 'Chưa phát sinh sản lượng']
  ];
  statuses.forEach((s, idx) => {
    const r = 9 + idx;
    sh.getRange(r, 7).setValue(s[0]);
    sh.getRange(r, 8).setFormula(`=COUNTIF(${TABS.KE_HOACH}!$M$8:$M$40,G${r})`);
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
  sh.setRowHeight(15, 14);

  // --- BIỂU ĐỒ 1 (Trái A16): SO SÁNH SL KẾ HOẠCH VS SL ĐẠT (OK) ---
  const barChart = sh.newChart()
    .setChartType(Charts.ChartType.COLUMN)
    .addRange(shKeHoach.getRange('A7:A17'))
    .addRange(shKeHoach.getRange('F7:G17'))
    .setNumHeaders(1)
    .setMergeStrategy(Charts.ChartMergeStrategy.MERGE_COLUMNS)
    .setOption('title', 'SO SÁNH SẢN LƯỢNG KẾ HOẠCH VS THỰC TẾ (THEO LSX)')
    .setOption('titleTextStyle', { color: PALETTE.SLATE_DARK, fontSize: 11, bold: true })
    .setOption('colors', ['#CBD5E1', PALETTE.MINT])
    .setOption('legend', { position: 'top' })
    .setOption('width', 590)
    .setOption('height', 310)
    .setPosition(16, 1, 0, 0)
    .build();
  sh.insertChart(barChart);

  // --- BIỂU ĐỒ 2 (Phải F16): TỶ TRỌNG TRẠNG THÁI LSX ---
  const pieChart = sh.newChart()
    .setChartType(Charts.ChartType.PIE)
    .addRange(sh.getRange('G8:H12'))
    .setNumHeaders(1)
    .setOption('title', 'TỶ TRỌNG TRẠNG THÁI LỆNH SẢN XUẤT')
    .setOption('titleTextStyle', { color: PALETTE.SLATE_DARK, fontSize: 11, bold: true })
    .setOption('pieHole', 0.45)
    .setOption('colors', [PALETTE.MINT, '#3B82F6', PALETTE.RED, '#94A3B8'])
    .setOption('legend', { position: 'right' })
    .setOption('width', 490)
    .setOption('height', 310)
    .setPosition(16, 6, 10, 0)
    .build();
  sh.insertChart(pieChart);

  const widths = [145, 85, 105, 105, 100, 24, 130, 95, 85, 175];
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
}

/* ============================================================================
 * TAB 6: HƯỚNG DẪN SỬ DỤNG 3 BƯỚC
 * ============================================================================ */

function buildTabHdsd_(sh) {
  ensureGridSize_(sh, 25, 5); // A..E
  applyBanner_(
    sh,
    'E',
    'HƯỚNG DẪN SỬ DỤNG WORKBOOK KẾ HOẠCH SẢN XUẤT — FILE ĐI LÀM',
    'Quy trình 3 bước vận hành chuẩn cho xưởng sản xuất / gia công SME. Không cần cấp quyền Apps Script.'
  );

  sh.getRange('A4:E4').setValues([['Bước', 'Giai đoạn', 'Tab thao tác', 'Hướng dẫn chi tiết', 'Lưu ý quan trọng']]);
  formatTableHeader_(sh.getRange('A4:E4'));
  sh.setRowHeight(4, 32);

  const steps = [
    [
      'Bước 1',
      'Khai báo Danh mục & Định mức (Setup 1 lần)',
      'Danh_Muc_Kho_NVL\nDinh_Muc_BOM',
      'Nhập danh sách Sản phẩm (SKU), Tổ/Chuyền, Nguyên vật liệu & Tồn kho đầu kỳ tại tab Danh_Muc_Kho_NVL. Sau đó khai báo định mức tiêu hao cho từng SKU tại tab Dinh_Muc_BOM.',
      'Các cột nền xám nhạt (#F8FAFC) chứa công thức tự động, không gõ đè lên.'
    ],
    [
      'Bước 2',
      'Lập Kế hoạch & Theo dõi Gantt',
      'Ke_Hoach_SX',
      'Tạo Lệnh sản xuất (LSX) mới: chọn Mã SP, Tổ/Chuyền, nhập SL Kế hoạch, Ngày Bắt đầu và Hạn giao. Hệ thống tự động kéo thanh Gantt 30 ngày và tính nhu cầu vật tư thiếu/đủ.',
      'Có thể đổi ngày ở ô C3 (Ngày bắt đầu lịch Gantt) để xem lịch sản xuất các tuần trước/sau.'
    ],
    [
      'Bước 3',
      'Cập nhật Sản lượng & Kiểm soát Dashboard',
      'Nhat_Ky_San_Luong\nDashboard',
      'Hằng ngày theo ca, nhập SL Đạt (OK) và SL Lỗi (NG) vào Nhat_Ky_San_Luong. Toàn bộ % Hoàn thành, Trạng thái LSX, Cảnh báo trễ hạn và Biểu đồ Dashboard tự cập nhật tức thì.',
      'Khi nhập đủ SL Kế hoạch, trạng thái LSX tự chuyển sang Hoàn thành (xanh Mint đậm).'
    ]
  ];

  sh.getRange(5, 1, steps.length, 5).setValues(steps)
    .setFontFamily('Google Sans, Arial, sans-serif').setFontSize(10)
    .setVerticalAlignment('middle').setWrap(true)
    .setBorder(true, true, true, true, true, true, PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  sh.getRange('A5:A7').setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.MINT_DARK).setBackground(PALETTE.MINT_LIGHT);
  sh.getRange('B5:B7').setFontWeight('bold').setFontColor(PALETTE.SLATE_DARK);
  sh.getRange('C5:C7').setHorizontalAlignment('center').setFontWeight('bold').setFontColor(PALETTE.MINT);

  for (let r = 5; r <= 7; r++) sh.setRowHeight(r, 78);

  const widths = [80, 190, 155, 360, 260];
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
}

/**
 * Chuyển đổi chỉ số cột (1-based) sang chữ cái cột Excel/Sheets (VD: 14 -> 'N', 43 -> 'AQ')
 */
function colIndexToLetter_(col) {
  let letter = '';
  while (col > 0) {
    const temp = (col - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    col = (col - temp - 1) / 26;
  }
  return letter;
}
