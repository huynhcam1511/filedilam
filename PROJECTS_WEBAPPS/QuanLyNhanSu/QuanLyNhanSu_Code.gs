/**
 * ============================================================================
 * FILE ĐI LÀM — HỆ THỐNG QUẢN LÝ NHÂN SỰ, CHẤM CÔNG, TÍNH LƯƠNG & BHXH
 * Kiến trúc: Hybrid Mode (Google Sheets View-Only + Drawer Sidebar + Web App Fullscreen)
 * Phiên bản: v2.0.0
 * ============================================================================
 */

var APP_VERSION = 'v3.1.3';
var APP_TITLE = 'QUẢN LÝ NHÂN SỰ, CHẤM CÔNG, TÍNH LƯƠNG & BHXH — WEB APP v3.1.3 — FILE ĐI LÀM';
var WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbyDJpIsIse-tZm0-U3LNIMCrYU8TYu0STz7U4NydBtrQiy_O9g4jivJp7wQeDltM-ja/exec';
var DEFAULT_HOTLINE = '0938134576';

function getEffectiveWebAppUrl(ssId) {
  var base = WEB_APP_URL;
  if (!ssId) return base;
  var sep = base.indexOf('?') >= 0 ? '&' : '?';
  return base + sep + 'ssId=' + encodeURIComponent(ssId);
}

function getTargetSpreadsheet_(ssId) {
  if (ssId && String(ssId).trim()) {
    try {
      return SpreadsheetApp.openById(String(ssId).trim());
    } catch (err) {
      throw new Error('NO_SHEET_ACCESS: Không thể truy cập Google Sheet ID "' + ssId + '". Vui lòng kiểm tra quyền chia sẻ hoặc dán lại link Google Sheet.');
    }
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) {
    throw new Error('NO_SHEET_ACCESS: Không xác định được Google Sheet đang kết nối. Vui lòng mở lại từ nút Mint trên tab HDSD hoặc dán link Google Sheet.');
  }
  return active;
}

function syncHdsdLauncherLink_(ss) {
  if (!ss) return;
  try {
    var sh = ss.getSheetByName('HDSD');
    if (!sh) return;
    var url = getEffectiveWebAppUrl(ss.getId());
    sh.getRange('B2:D3').setFormula('=HYPERLINK("' + url + '", "MỞ ỨNG DỤNG WEB APP (BẤM VÀO ĐÂY)")');
  } catch (e) {}
}

// ============================================================================
// 1. LIFECYCLE & MENU
// ============================================================================

function onOpen() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  try {
    var currentName = ss.getName();
    if (currentName !== APP_TITLE && currentName.indexOf('Bản sao của') !== 0) {
      ss.rename(APP_TITLE);
    }
    syncHdsdLauncherLink_(ss);
  } catch (e) {}

  var ui = SpreadsheetApp.getUi();
  ui.createMenu('File Đi Làm')
    .addItem('Mở Ứng Dụng Trong Google Sheets (Khuyên Dùng)', 'showAppModal')
    .addItem('Mở Drawer Nhập Liệu Nhanh', 'showDrawer')
    .addItem('Mở Web App Tab Mới (Toàn Màn Hình)', 'openFullscreenLink')
    .addSeparator()
    .addItem('Xem / Đặt Lại Mật Khẩu 3 Cấp (Chủ Tiệm)', 'resetThreeTierPinsPrompt')
    .addItem('Khóa & Ẩn Database (Bảo vệ dữ liệu)', 'lockAndHideDatabaseSheets')
    .addItem('Khởi Tạo / Làm Mới Dữ Liệu Mẫu', 'setupDatabaseSheets')
    .addToUi();
}

function resetThreeTierPinsPrompt() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('DB_CaiDat');
  var ui = SpreadsheetApp.getUi();
  if (!sh) {
    ui.alert('Chưa có bảng DB_CaiDat. Vui lòng chạy Khởi Tạo Dữ Liệu Mẫu trước.');
    return;
  }
  var snap = getAllDataSnapshot_(ss).caiDat || {};
  var msg = 'Mật khẩu 3 cấp hiện tại:\n' +
    '- Chủ Shop (OWNER): ' + (snap.pin_owner || '8888') + '\n' +
    '- Quản lý / Kế toán (MANAGER): ' + (snap.pin_manager || '6666') + '\n' +
    '- Nhân viên (STAFF): ' + (snap.pin_staff || '1111') + '\n\n' +
    'Bạn có muốn đặt lại toàn bộ về mặc định (8888 / 6666 / 1111) và tắt khóa mở link không?';
  var res = ui.alert('Cứu Hộ Mật Khẩu 3 Cấp (Chủ Tiệm)', msg, ui.ButtonSet.YES_NO);
  if (res === ui.Button.YES) {
    withScriptLock_(function() {
      upsertRowByKey_(sh, 1, 'pin_owner', ['pin_owner', '8888']);
      upsertRowByKey_(sh, 1, 'pin_manager', ['pin_manager', '6666']);
      upsertRowByKey_(sh, 1, 'pin_staff', ['pin_staff', '1111']);
      upsertRowByKey_(sh, 1, 'require_pin_on_open', ['require_pin_on_open', 'false']);
      upsertRowByKey_(sh, 1, 'default_role', ['default_role', 'OWNER']);
    });
    ui.alert('Đã đặt lại mật khẩu 3 cấp về mặc định (8888 / 6666 / 1111).');
  }
}

function doGet(e) {
  var ssId = (e && e.parameter && e.parameter.ssId) ? String(e.parameter.ssId).trim() : '';
  if (!ssId) {
    try {
      var active = SpreadsheetApp.getActiveSpreadsheet();
      if (active) ssId = active.getId();
    } catch (err) {}
  }
  var template = HtmlService.createTemplateFromFile('QuanLyNhanSu_Index');
  template.mode = (e && e.parameter && e.parameter.mode) ? e.parameter.mode : 'app';
  template.ssId = ssId;
  template.webAppUrl = getEffectiveWebAppUrl(ssId);
  return template.evaluate()
    .setTitle(APP_TITLE)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no');
}

function showAppModal() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var ssId = ss ? ss.getId() : '';
  var template = HtmlService.createTemplateFromFile('QuanLyNhanSu_Index');
  template.mode = 'modal';
  template.ssId = ssId;
  template.webAppUrl = getEffectiveWebAppUrl(ssId);
  var html = template.evaluate()
    .setWidth(1240)
    .setHeight(760);
  SpreadsheetApp.getUi().showModalDialog(html, APP_TITLE);
}

function showDrawer() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var ssId = ss ? ss.getId() : '';
  var template = HtmlService.createTemplateFromFile('QuanLyNhanSu_Index');
  template.mode = 'drawer';
  template.ssId = ssId;
  template.webAppUrl = getEffectiveWebAppUrl(ssId);
  var html = template.evaluate()
    .setTitle('File Đi Làm — Nhập Liệu Nhanh')
    .setWidth(360);
  SpreadsheetApp.getUi().showSidebar(html);
}

function openFullscreenLink() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var url = getEffectiveWebAppUrl(ss ? ss.getId() : '');
  var htmlContent =
    '<div style="font-family:Inter,Arial,sans-serif;padding:20px;text-align:center;color:#0f172a;">' +
    '<h3 style="margin:0 0 10px 0;font-size:16px;font-weight:700;color:#059669;">MỞ ỨNG DỤNG WEB APP TOÀN MÀN HÌNH</h3>' +
    '<p style="margin:0 0 18px 0;font-size:13px;color:#475569;line-height:1.5;">Nhấn nút bên dưới để mở giao diện quản lý toàn màn hình trên tab mới.</p>' +
    '<a href="' + url + '" target="_blank" rel="noopener noreferrer" onclick="setTimeout(function(){google.script.host.close();},300);" ' +
    'style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:10px;">Mở Web App Ngay</a>' +
    '</div>';
  var output = HtmlService.createHtmlOutput(htmlContent)
    .setWidth(420)
    .setHeight(190);
  SpreadsheetApp.getUi().showModalDialog(output, 'File Đi Làm — Web App');
}

function lockAndHideDatabaseSheets(ss) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ss.getSheets();
  var visibleOrder = ['HDSD', 'BAOCAO_BHXH_TH', 'BAOCAO_BHXH_CHITIET', 'BAOCAO_BANGLUONG'];

  for (var i = 0; i < sheets.length; i++) {
    var sh = sheets[i];
    var name = sh.getName();
    if (name.indexOf('DB_') === 0) {
      try {
        sh.hideSheet();
        protectSheetWarningOnly_(sh, 'Dữ liệu hệ thống — Vui lòng thao tác qua Web App');
      } catch (e) {}
    } else if (name.indexOf('BAOCAO_') === 0) {
      try {
        if (sh.isSheetHidden()) sh.showSheet();
        protectSheetWarningOnly_(sh, 'Báo cáo chỉ xem — Tự động đồng bộ từ Database');
      } catch (e) {}
    } else if (name === 'HDSD') {
      try {
        if (sh.isSheetHidden()) sh.showSheet();
      } catch (e) {}
    }
  }

  for (var j = 0; j < visibleOrder.length; j++) {
    var target = ss.getSheetByName(visibleOrder[j]);
    if (target) {
      try {
        ss.setActiveSheet(target);
        ss.moveActiveSheet(j + 1);
      } catch (e) {}
    }
  }

  var hdsd = ss.getSheetByName('HDSD');
  if (hdsd) {
    try {
      ss.setActiveSheet(hdsd);
    } catch (e) {}
  }
}

function protectSheetWarningOnly_(sheet, description) {
  var protections = sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET);
  if (protections && protections.length > 0) {
    for (var i = 0; i < protections.length; i++) {
      protections[i].setDescription(description);
      protections[i].setWarningOnly(true);
    }
  } else {
    var p = sheet.protect().setDescription(description);
    p.setWarningOnly(true);
  }
}

// ============================================================================
// 2. INTERNAL HELPERS & SCRIPT LOCK
// ============================================================================

function withScriptLock_(fn) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    return fn();
  } catch (err) {
    return {
      success: false,
      message: err && err.message ? err.message : String(err)
    };
  } finally {
    try {
      lock.releaseLock();
    } catch (e) {}
  }
}

function generateId_(prefix) {
  var num = Math.floor(100000 + Math.random() * 900000);
  return prefix + '-' + num;
}

function parseNumber_(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (val === null || val === undefined || val === '') return 0;
  var cleaned = String(val).replace(/[^\d.-]/g, '');
  var num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function formatDateVN_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    var d = val.getDate();
    var m = val.getMonth() + 1;
    var y = val.getFullYear();
    return (d < 10 ? '0' + d : '' + d) + '/' + (m < 10 ? '0' + m : '' + m) + '/' + y;
  }
  return String(val).trim();
}

function calcPIT_(taxableIncome) {
  var tn = parseNumber_(taxableIncome);
  if (tn <= 0) return 0;
  // Biểu thuế lũy tiến 5 bậc 2026: 5% (<=10tr), 10% (10-30tr), 20% (30-60tr), 30% (60-100tr), 35% (>100tr)
  if (tn <= 10000000) return Math.round(tn * 0.05);
  if (tn <= 30000000) return Math.round(500000 + (tn - 10000000) * 0.10);
  if (tn <= 60000000) return Math.round(2500000 + (tn - 30000000) * 0.20);
  if (tn <= 100000000) return Math.round(8500000 + (tn - 60000000) * 0.30);
  return Math.round(20500000 + (tn - 100000000) * 0.35);
}

function calcBHXHBreakdown_(luongBHXH, bienDong) {
  var base = (bienDong === 'Báo giảm' || bienDong === 'Thai sản') ? 0 : parseNumber_(luongBHXH);
  var nvBHXH = Math.round(base * 0.08);
  var nvBHYT = Math.round(base * 0.015);
  var nvBHTN = Math.round(base * 0.01);
  var nvTong = nvBHXH + nvBHYT + nvBHTN;

  var dnBHXH = Math.round(base * 0.175);
  var dnBHYT = Math.round(base * 0.03);
  var dnBHTN = Math.round(base * 0.01);
  var dnTong = dnBHXH + dnBHYT + dnBHTN;

  var tong32 = nvTong + dnTong;
  return {
    luongBHXH: base,
    nvBHXH: nvBHXH,
    nvBHYT: nvBHYT,
    nvBHTN: nvBHTN,
    nvTong: nvTong,
    dnBHXH: dnBHXH,
    dnBHYT: dnBHYT,
    dnBHTN: dnBHTN,
    dnTong: dnTong,
    tong32: tong32
  };
}

function getOrCreateSheet_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  return sh;
}

function writeSheetTable_(sh, headers, rows) {
  sh.clear();
  var allRows = [headers];
  if (rows && rows.length > 0) {
    for (var i = 0; i < rows.length; i++) {
      allRows.push(rows[i]);
    }
  }
  sh.getRange(1, 1, allRows.length, headers.length).setValues(allRows);
  var headerRange = sh.getRange(1, 1, 1, headers.length);
  headerRange.setBackground('#059669')
    .setFontColor('#ffffff')
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sh.setFrozenRows(1);
}

// ============================================================================
// 3. SETUP DATABASE SHEETS, HDSD & BAOCAO VIEW-ONLY
// ============================================================================

function setupDatabaseSheets(ss) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  try {
    ss.setSpreadsheetLocale('en_US');
  } catch (e) {}

  try {
    var currentName = ss.getName();
    if (currentName !== APP_TITLE && currentName.indexOf('Bản sao của') !== 0) {
      ss.rename(APP_TITLE);
    }
  } catch (e) {}

  // 1. DB_NhanSu
  var headersNhanSu = [
    'Mã NV', 'Họ Tên', 'SĐT', 'Phòng Ban', 'Cấp Bậc', 'Loại Hợp Đồng',
    'Lần Ký HĐ', 'Ngày Vào Làm', 'Hạn Hợp Đồng', 'Lương Cơ Bản', 'Phụ Cấp',
    'Lương Đóng BHXH', 'Mã BHXH', 'Người Phụ Thuộc', 'Phép Năm', 'Trạng Thái'
  ];
  var employees = [
    ['NHAN-100001', 'Nguyễn Minh Tuấn', '0901234501', 'Ban Giám Đốc', 'Giám đốc', 'HĐ Không thời hạn', 2, '01/03/2021', 'Không thời hạn', 42000000, 6000000, 36000000, '7921000001', 2, 14, 'Đang làm việc'],
    ['NHAN-100002', 'Trần Thị Thu Hà', '0901234502', 'Hành Chính Nhân Sự', 'Trưởng phòng', 'HĐ Không thời hạn', 2, '15/06/2022', 'Không thời hạn', 24000000, 3000000, 20000000, '7921000002', 1, 13, 'Đang làm việc'],
    ['NHAN-100003', 'Lê Hoàng Phúc', '0901234503', 'Kế Toán', 'Trưởng phòng', 'HĐ Không thời hạn', 2, '10/01/2022', 'Không thời hạn', 25000000, 3000000, 21000000, '7921000003', 1, 13, 'Đang làm việc'],
    ['NHAN-100004', 'Phạm Ngọc Lan', '0901234504', 'Kế Toán', 'Chuyên viên', 'HĐ Xác định 12T', 1, '01/04/2024', '01/04/2027', 14500000, 1500000, 12000000, '7921000004', 0, 12, 'Đang làm việc'],
    ['NHAN-100005', 'Võ Quốc Bảo', '0901234505', 'Kinh Doanh', 'Trưởng phòng', 'HĐ Không thời hạn', 2, '05/08/2022', 'Không thời hạn', 26000000, 4000000, 22000000, '7921000005', 2, 13, 'Đang làm việc'],
    ['NHAN-100006', 'Đặng Thùy Linh', '0901234506', 'Kinh Doanh', 'Chuyên viên', 'HĐ Xác định 12T', 1, '12/05/2025', '12/05/2027', 13000000, 2000000, 11000000, '7921000006', 0, 12, 'Đang làm việc'],
    ['NHAN-100007', 'Hoàng Gia Huy', '0901234507', 'Kinh Doanh', 'Chuyên viên', 'HĐ Xác định 12T', 1, '01/02/2025', '01/02/2027', 13500000, 2000000, 11500000, '7921000007', 1, 12, 'Đang làm việc'],
    ['NHAN-100008', 'Bùi Phương Thảo', '0901234508', 'Hành Chính Nhân Sự', 'Chuyên viên', 'HĐ Xác định 12T', 1, '15/09/2024', '15/09/2026', 12500000, 1500000, 10500000, '7921000008', 0, 12, 'Thai sản'],
    ['NHAN-100009', 'Ngô Đức Anh', '0901234509', 'Kỹ Thuật', 'Trưởng phòng', 'HĐ Không thời hạn', 2, '01/11/2021', 'Không thời hạn', 28000000, 3500000, 24000000, '7921000009', 2, 14, 'Đang làm việc'],
    ['NHAN-100010', 'Trương Thanh Tùng', '0901234510', 'Kỹ Thuật', 'Chuyên viên', 'HĐ Xác định 12T', 1, '10/03/2025', '10/03/2027', 17000000, 2000000, 15000000, '7921000010', 1, 12, 'Đang làm việc'],
    ['NHAN-100011', 'Đỗ Khánh Vy', '0901234511', 'Kỹ Thuật', 'Chuyên viên', 'HĐ Thử việc 2T', 1, '01/11/2026', '31/12/2026', 12000000, 1000000, 0, '7921000011', 0, 0, 'Thử việc'],
    ['NHAN-100012', 'Huỳnh Nhật Nam', '0901234512', 'Kinh Doanh', 'Nhân viên', 'HĐ Thử việc 2T', 1, '15/11/2026', '15/01/2027', 10500000, 1000000, 0, '7921000012', 0, 0, 'Thử việc']
  ];
  writeSheetTable_(getOrCreateSheet_(ss, 'DB_NhanSu'), headersNhanSu, employees);

  // 2. DB_ChamCong (72 rows: T07/2026..T12/2026)
  var headersChamCong = [
    'Mã CC', 'Tháng', 'Mã NV', 'Công Chuẩn', 'Công Thực Tế',
    'Nghỉ Phép (P)', 'Không Lương (KL)', 'Giờ OT', 'Hệ Số OT (%)', 'Ghi Chú'
  ];
  var months6 = ['T07/2026', 'T08/2026', 'T09/2026', 'T10/2026', 'T11/2026', 'T12/2026'];
  var rowsChamCong = [];
  var ccSeq = 100001;
  for (var mIdx = 0; mIdx < months6.length; mIdx++) {
    var thangCC = months6[mIdx];
    for (var eIdx = 0; eIdx < employees.length; eIdx++) {
      var emp = employees[eIdx];
      var maNV = emp[0];
      var trangThai = emp[15];
      var congChuan = 26;
      var nghiPhep = (eIdx % 4 === 0 && trangThai === 'Đang làm việc') ? 1 : 0;
      var khongLuong = (trangThai === 'Thai sản') ? 26 : ((eIdx === 6 && mIdx === 4) ? 1 : 0);
      var congThucTe = (trangThai === 'Thai sản') ? 0 : (congChuan - khongLuong);
      var gioOT = (trangThai === 'Thai sản' || trangThai === 'Thử việc') ? 0 : ((eIdx === 8 && mIdx === 5) ? 44 : ((eIdx % 3 === 0) ? 8 : (eIdx % 2 === 0 ? 4 : 0)));
      var heSoOT = 150;
      var ghiChuCC = trangThai === 'Thai sản' ? 'Nghỉ chế độ thai sản' : (gioOT > 40 ? 'Vượt trần OT 40h/tháng' : (gioOT > 0 ? 'Tăng ca dự án cuối tháng' : 'Đủ công chuẩn'));
      rowsChamCong.push([
        'CCNG-' + ccSeq++, thangCC, maNV, congChuan, congThucTe,
        nghiPhep, khongLuong, gioOT, heSoOT, ghiChuCC
      ]);
    }
  }
  writeSheetTable_(getOrCreateSheet_(ss, 'DB_ChamCong'), headersChamCong, rowsChamCong);

  // 3. DB_KPI_TamUng (24 rows)
  var headersKpi = ['Mã KT', 'Tháng', 'Mã NV', 'Loại', 'Số Tiền', 'Lý Do', 'Ngày Ghi Nhận'];
  var rowsKpi = [
    ['KTUN-200001', 'T10/2026', 'NHAN-100001', 'Thưởng KPI', 5000000, 'Đạt 108% kế hoạch doanh thu Q3', '25/10/2026'],
    ['KTUN-200002', 'T10/2026', 'NHAN-100005', 'Hoa hồng', 4500000, 'Hoa hồng hợp đồng doanh nghiệp T10', '28/10/2026'],
    ['KTUN-200003', 'T10/2026', 'NHAN-100006', 'Hoa hồng', 3200000, 'Doanh số ký mới tháng 10', '28/10/2026'],
    ['KTUN-200004', 'T10/2026', 'NHAN-100007', 'Tạm ứng', 2000000, 'Tạm ứng chi phí công tác tỉnh', '15/10/2026'],
    ['KTUN-200005', 'T10/2026', 'NHAN-100009', 'Thưởng KPI', 3000000, 'Hoàn thành triển khai hệ thống ERP', '29/10/2026'],
    ['KTUN-200006', 'T10/2026', 'NHAN-100010', 'Thưởng KPI', 1800000, 'Đạt SLA xử lý ticket kỹ thuật', '29/10/2026'],
    ['KTUN-200007', 'T10/2026', 'NHAN-100004', 'Tạm ứng', 1500000, 'Tạm ứng lương giữa tháng 10', '16/10/2026'],
    ['KTUN-200008', 'T10/2026', 'NHAN-100002', 'Thưởng KPI', 2200000, 'Hoàn thành tuyển dụng Q3 đúng hạn', '30/10/2026'],

    ['KTUN-200009', 'T11/2026', 'NHAN-100005', 'Hoa hồng', 5200000, 'Hoa hồng vượt chỉ tiêu tháng 11', '26/11/2026'],
    ['KTUN-200010', 'T11/2026', 'NHAN-100006', 'Hoa hồng', 3800000, 'Doanh số khách hàng B2B T11', '26/11/2026'],
    ['KTUN-200011', 'T11/2026', 'NHAN-100007', 'Hoa hồng', 2900000, 'Doanh số mở rộng đại lý T11', '27/11/2026'],
    ['KTUN-200012', 'T11/2026', 'NHAN-100003', 'Thưởng KPI', 2500000, 'Quyết toán sổ sách quý 3 chuẩn', '28/11/2026'],
    ['KTUN-200013', 'T11/2026', 'NHAN-100009', 'Thưởng KPI', 3500000, 'Tối ưu hạ tầng server giảm 20% chi phí', '28/11/2026'],
    ['KTUN-200014', 'T11/2026', 'NHAN-100010', 'Tạm ứng', 2500000, 'Tạm ứng lương tháng 11', '15/11/2026'],
    ['KTUN-200015', 'T11/2026', 'NHAN-100004', 'Khấu trừ', 500000, 'Bù trừ chi phí đồng phục / thiết bị', '29/11/2026'],
    ['KTUN-200016', 'T11/2026', 'NHAN-100001', 'Thưởng KPI', 6000000, 'Thưởng hiệu quả điều hành T11', '30/11/2026'],

    ['KTUN-200017', 'T12/2026', 'NHAN-100005', 'Hoa hồng', 6500000, 'Hoa hồng chốt hợp đồng cuối năm', '20/12/2026'],
    ['KTUN-200018', 'T12/2026', 'NHAN-100006', 'Hoa hồng', 4100000, 'Doanh số bán hàng tháng 12', '21/12/2026'],
    ['KTUN-200019', 'T12/2026', 'NHAN-100007', 'Hoa hồng', 3400000, 'Doanh số tháng 12', '21/12/2026'],
    ['KTUN-200020', 'T12/2026', 'NHAN-100002', 'Thưởng KPI', 2800000, 'Hoàn tất đánh giá nhân sự cuối năm', '22/12/2026'],
    ['KTUN-200021', 'T12/2026', 'NHAN-100003', 'Thưởng KPI', 3000000, 'Lập ngân sách tài chính 2027', '22/12/2026'],
    ['KTUN-200022', 'T12/2026', 'NHAN-100009', 'Thưởng KPI', 4000000, 'Đảm bảo uptime 99.98% năm 2026', '23/12/2026'],
    ['KTUN-200023', 'T12/2026', 'NHAN-100010', 'Tạm ứng', 2000000, 'Tạm ứng lương tháng 12', '15/12/2026'],
    ['KTUN-200024', 'T12/2026', 'NHAN-100006', 'Tạm ứng', 1500000, 'Tạm ứng chi phí gặp khách hàng', '16/12/2026']
  ];
  writeSheetTable_(getOrCreateSheet_(ss, 'DB_KPI_TamUng'), headersKpi, rowsKpi);

  // 4. DB_BHXH (12 months T01/2026..T12/2026 across 10 insured employees + events = 120+ rows)
  var headersBHXH = [
    'Mã BH', 'Tháng', 'Mã NV', 'Lương Đóng BHXH', 'Biến Động',
    'NV BHXH (8%)', 'NV BHYT (1.5%)', 'NV BHTN (1%)', 'NV Tổng (10.5%)',
    'DN BHXH (17.5%)', 'DN BHYT (3%)', 'DN BHTN (1%)', 'DN Tổng (21.5%)',
    'Tổng BHXH (32%)', 'Ghi Chú'
  ];
  var rowsBHXH = [];
  var bhSeq = 300001;
  for (var mo = 1; mo <= 12; mo++) {
    var thangBH = (mo < 10 ? 'T0' + mo : 'T' + mo) + '/2026';
    for (var idx = 0; idx < 10; idx++) {
      var empBH = employees[idx];
      var maNVBH = empBH[0];
      var luongDong = empBH[11];
      var bienDong = 'Đang đóng';
      var ghiChuBH = 'Đóng định kỳ';

      if (maNVBH === 'NHAN-100006' && mo === 2) {
        bienDong = 'Báo tăng';
        ghiChuBH = 'Ký HĐ chính thức, báo tăng mới';
      } else if (maNVBH === 'NHAN-100008' && mo >= 9) {
        bienDong = 'Thai sản';
        ghiChuBH = 'Nghỉ chế độ thai sản';
      } else if (maNVBH === 'NHAN-100010' && mo === 3) {
        bienDong = 'Báo tăng';
        ghiChuBH = 'Báo tăng tham gia BHXH';
      } else if (maNVBH === 'NHAN-100007' && mo === 1) {
        bienDong = 'Báo giảm';
        ghiChuBH = 'Tạm hoãn trước ký lại HĐ';
      }

      var bd = calcBHXHBreakdown_(luongDong, bienDong);
      rowsBHXH.push([
        'BHXH-' + bhSeq++, thangBH, maNVBH, bd.luongBHXH, bienDong,
        bd.nvBHXH, bd.nvBHYT, bd.nvBHTN, bd.nvTong,
        bd.dnBHXH, bd.dnBHYT, bd.dnBHTN, bd.dnTong,
        bd.tong32, ghiChuBH
      ]);
    }
    // Add 2 entries in T11 & T12 for probation/new adjustment so rows >= 124
    if (mo >= 11) {
      var bdExtra1 = calcBHXHBreakdown_(0, 'Báo giảm');
      rowsBHXH.push([
        'BHXH-' + bhSeq++, thangBH, 'NHAN-100011', 0, 'Chưa tham gia',
        0, 0, 0, 0, 0, 0, 0, 0, 0, 'Đang thử việc 2 tháng'
      ]);
      rowsBHXH.push([
        'BHXH-' + bhSeq++, thangBH, 'NHAN-100012', 0, 'Chưa tham gia',
        0, 0, 0, 0, 0, 0, 0, 0, 0, 'Đang thử việc 2 tháng'
      ]);
    }
  }
  writeSheetTable_(getOrCreateSheet_(ss, 'DB_BHXH'), headersBHXH, rowsBHXH);

  // 5. DB_BangLuong (72 rows: T07/2026..T12/2026)
  var headersBangLuong = [
    'Mã BL', 'Tháng', 'Mã NV', 'Lương CB', 'Phụ Cấp', 'Tiền OT',
    'Thưởng KPI', 'Tổng Thu Nhập', 'BHXH NV (10.5%)', 'Thuế TNCN',
    'Tạm Ứng / Trừ', 'Thực Lĩnh', 'Trạng Thái'
  ];
  var rowsBangLuong = [];
  var blSeq = 400001;
  var giamTruBanThan = 15500000;
  var giamTruPhuThuoc = 6200000;

  for (var mB = 0; mB < months6.length; mB++) {
    var thangBL = months6[mB];
    for (var eB = 0; eB < employees.length; eB++) {
      var empBL = employees[eB];
      var idNV = empBL[0];
      var luongCB = empBL[9];
      var phuCap = empBL[10];
      var luongBH = empBL[11];
      var phuThuoc = empBL[13];
      var statusNV = empBL[15];

      // Find attendance
      var ccFound = null;
      for (var cI = 0; cI < rowsChamCong.length; cI++) {
        if (rowsChamCong[cI][1] === thangBL && rowsChamCong[cI][2] === idNV) {
          ccFound = rowsChamCong[cI];
          break;
        }
      }
      var congChuanBL = ccFound ? ccFound[3] : 26;
      var congThucTeBL = ccFound ? ccFound[4] : 26;
      var gioOTBL = ccFound ? ccFound[7] : 0;
      var heSoOTBL = ccFound ? ccFound[8] : 150;

      var luongTheoCong = Math.round((luongCB / congChuanBL) * congThucTeBL);
      var tienOT = Math.round((luongCB / congChuanBL / 8) * gioOTBL * (heSoOTBL / 100));

      var thuongKPI = 0;
      var tamUngTru = 0;
      for (var kI = 0; kI < rowsKpi.length; kI++) {
        if (rowsKpi[kI][1] === thangBL && rowsKpi[kI][2] === idNV) {
          var loaiK = rowsKpi[kI][3];
          if (loaiK === 'Thưởng KPI' || loaiK === 'Hoa hồng') {
            thuongKPI += rowsKpi[kI][4];
          } else {
            tamUngTru += rowsKpi[kI][4];
          }
        }
      }

      var phuCapThuc = (statusNV === 'Thai sản') ? 0 : phuCap;
      var tongThuNhap = luongTheoCong + phuCapThuc + tienOT + thuongKPI;
      var bhxhNV = (statusNV === 'Thai sản' || statusNV === 'Thử việc') ? 0 : Math.round(luongBH * 0.105);
      var tnct = Math.max(0, tongThuNhap - bhxhNV - giamTruBanThan - (phuThuoc * giamTruPhuThuoc));
      var thueTNCN = calcPIT_(tnct);
      var thucLinh = Math.max(0, tongThuNhap - bhxhNV - thueTNCN - tamUngTru);
      var trangThaiBL = (thangBL === 'T12/2026' && eB >= 8) ? 'Chờ chi' : 'Đã chi';

      rowsBangLuong.push([
        'BLNG-' + blSeq++, thangBL, idNV, luongTheoCong, phuCapThuc, tienOT,
        thuongKPI, tongThuNhap, bhxhNV, thueTNCN, tamUngTru, thucLinh, trangThaiBL
      ]);
    }
  }
  writeSheetTable_(getOrCreateSheet_(ss, 'DB_BangLuong'), headersBangLuong, rowsBangLuong);

  // 6. DB_DanhMuc
  var headersDanhMuc = ['Nhóm', 'Mã', 'Tên', 'Ghi Chú'];
  var rowsDanhMuc = [
    ['Phòng Ban', 'DMUC-500001', 'Ban Giám Đốc', 'Khối điều hành chiến lược'],
    ['Phòng Ban', 'DMUC-500002', 'Hành Chính Nhân Sự', 'Tuyển dụng, C&B, văn phòng'],
    ['Phòng Ban', 'DMUC-500003', 'Kế Toán', 'Tài chính, thuế, thanh toán'],
    ['Phòng Ban', 'DMUC-500004', 'Kinh Doanh', 'Phát triển thị trường & doanh thu'],
    ['Phòng Ban', 'DMUC-500005', 'Kỹ Thuật', 'Triển khai hệ thống & vận hành'],
    ['Cấp Bậc', 'DMUC-500006', 'Giám đốc', 'Cấp điều hành'],
    ['Cấp Bậc', 'DMUC-500007', 'Trưởng phòng', 'Quản lý bộ phận'],
    ['Cấp Bậc', 'DMUC-500008', 'Chuyên viên', 'Nhân sự chuyên môn chính thức'],
    ['Cấp Bậc', 'DMUC-500009', 'Nhân viên', 'Nhân sự hỗ trợ / thử việc'],
    ['Loại Hợp Đồng', 'DMUC-500010', 'HĐ Không thời hạn', 'Ký sau khi hết 2 lần HĐ xác định'],
    ['Loại Hợp Đồng', 'DMUC-500011', 'HĐ Xác định 12T', 'Hợp đồng lao động 12 tháng'],
    ['Loại Hợp Đồng', 'DMUC-500012', 'HĐ Thử việc 2T', 'Thử việc tối đa 60 ngày'],
    ['Tỷ Lệ BHXH', 'DMUC-500013', 'Người lao động (10.5%)', 'BHXH 8% + BHYT 1.5% + BHTN 1%'],
    ['Tỷ Lệ BHXH', 'DMUC-500014', 'Doanh nghiệp (21.5%)', 'BHXH 17.5% + BHYT 3% + BHTN 1%'],
    ['Mẫu Zalo', 'DMUC-500015', 'Nhắc gia hạn hợp đồng', 'Kính gửi anh/chị {hoTen}, hợp đồng lao động sẽ hết hạn vào {hanHD}. Vui lòng liên hệ Phòng HCNS để làm thủ tục gia hạn.'],
    ['Mẫu Zalo', 'DMUC-500016', 'Thông báo phiếu lương', 'Phòng Kế toán gửi anh/chị {hoTen} phiếu lương tháng {thang}: Thực lĩnh {thucLinh} VND. Trân trọng.']
  ];
  writeSheetTable_(getOrCreateSheet_(ss, 'DB_DanhMuc'), headersDanhMuc, rowsDanhMuc);

  // 7. DB_CaiDat
  var headersCaiDat = ['Khóa', 'Giá Trị'];
  var rowsCaiDat = [
    ['tenCongTy', 'CÔNG TY TNHH GIẢI PHÁP FILE ĐI LÀM'],
    ['heading1', 'HỆ THỐNG QUẢN LÝ NHÂN SỰ & TÍNH LƯƠNG'],
    ['heading2', 'Minh bạch chấm công, bảo hiểm xã hội và phiếu lương chuẩn A4'],
    ['logoUrl', ''],
    ['primaryColor', '#059669'],
    ['hotline', DEFAULT_HOTLINE],
    ['vungLuong', 'Vùng I (4.960.000 đ)'],
    ['mucThamChieu', '2340000'],
    ['giamTruBanThan', '15500000'],
    ['giamTruPhuThuoc', '6200000'],
    ['congChuan', '26'],
    ['pin_owner', '8888'],
    ['pin_manager', '6666'],
    ['pin_staff', '1111'],
    ['require_pin_on_open', 'false'],
    ['default_role', 'OWNER']
  ];
  writeSheetTable_(getOrCreateSheet_(ss, 'DB_CaiDat'), headersCaiDat, rowsCaiDat);

  // 7b. DB_DonNghiPhepOT (Leaves & OT requests)
  var headersDon = ['Mã Đơn', 'Mã NV', 'Loại Đơn', 'Từ Ngày', 'Đến Ngày', 'Số Lượng', 'Lý Do', 'Trạng Thái', 'Người Duyệt'];
  var rowsDon = [
    ['DNOT-600001', 'NHAN-100004', 'Nghỉ phép (P)', '12/12/2026', '12/12/2026', 1, 'Nghỉ giải quyết việc gia đình', 'Đã duyệt', 'Quản lý'],
    ['DNOT-600002', 'NHAN-100009', 'Đăng ký OT', '15/12/2026', '15/12/2026', 4, 'Kiểm kê kho cuối năm', 'Chờ duyệt', ''],
    ['DNOT-600003', 'NHAN-100006', 'Nghỉ không lương (KL)', '18/12/2026', '18/12/2026', 1, 'Nghỉ việc riêng', 'Chờ duyệt', ''],
    ['DNOT-600004', 'NHAN-100005', 'Đăng ký OT', '20/12/2026', '20/12/2026', 3, 'Livestream bán hàng cuối tuần', 'Đã duyệt', 'Chủ shop']
  ];
  writeSheetTable_(getOrCreateSheet_(ss, 'DB_DonNghiPhepOT'), headersDon, rowsDon);

  // 7c. DB_HopDong (Contracts & Salary Adjustments)
  var headersHD = ['Mã HĐ', 'Mã NV', 'Loại Hợp Đồng', 'Ngày Ký', 'Ngày Hết Hạn', 'Mức Lương Mới', 'Phụ Cấp Mới', 'Ghi Chú'];
  var rowsHD = [
    ['HDLD-700001', 'NHAN-100001', 'Không XĐTH', '05/02/2020', '', 28000000, 3000000, 'Hợp đồng chính thức'],
    ['HDLD-700002', 'NHAN-100004', 'XĐTH lần 2', '10/04/2025', '10/04/2026', 12000000, 1200000, 'Chuẩn bị tái ký sang Không XĐTH'],
    ['HDLD-700003', 'NHAN-100006', 'XĐTH lần 1', '01/02/2026', '31/01/2027', 13000000, 1500000, 'Điều chỉnh tăng lương sau thử việc'],
    ['HDLD-700004', 'NHAN-100011', 'Thử việc', '15/02/2026', '15/04/2026', 16000000, 1000000, 'Thử việc 2 tháng']
  ];
  writeSheetTable_(getOrCreateSheet_(ss, 'DB_HopDong'), headersHD, rowsHD);

  // 8. HDSD Sheet
  setupTabHDSD(ss);

  // 9. 3 View-Only BAOCAO_* Sheets with en_US formulas
  setupBaoCaoSheets_(ss);

  // 10. Hide DB_* and Protect BAOCAO_*
  lockAndHideDatabaseSheets(ss);

  return { success: true, message: 'Đã khởi tạo dữ liệu mẫu và thiết lập cấu trúc hệ thống.' };
}

function setupTabHDSD(ss) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = getOrCreateSheet_(ss, 'HDSD');
  sh.clear();

  try {
    sh.setHiddenGridlines(true);
  } catch (e) {}

  sh.setColumnWidth(1, 36);
  sh.setColumnWidth(2, 260);
  sh.setColumnWidth(3, 260);
  sh.setColumnWidth(4, 260);

  var webUrl = getEffectiveWebAppUrl(ss.getId());

  // Mint button at B2:D3
  var btnRange = sh.getRange('B2:D3');
  btnRange.merge();
  btnRange.setFormula('=HYPERLINK("' + webUrl + '", "MỞ ỨNG DỤNG WEB APP (BẤM VÀO ĐÂY)")');
  btnRange.setBackground('#059669')
    .setFontColor('#ffffff')
    .setFontWeight('bold')
    .setFontSize(13)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sh.setRowHeight(2, 28);
  sh.setRowHeight(3, 28);

  // Title banner
  sh.getRange('B5:D5').merge()
    .setValue('HƯỚNG DẪN SỬ DỤNG HỆ THỐNG QUẢN LÝ NHÂN SỰ, CHẤM CÔNG, TÍNH LƯƠNG & BHXH')
    .setFontSize(12)
    .setFontWeight('bold')
    .setFontColor('#0f172a')
    .setBackground('#ecfdf5')
    .setVerticalAlignment('middle');
  sh.setRowHeight(5, 34);

  var guideRows = [
    ['Bước 1: Nhập liệu trên Web App', 'Mở nút Mint phía trên hoặc menu File Đi Làm -> Mở Drawer Nhập Liệu / Mở Web App Toàn Màn Hình để thêm nhân sự, chấm công và phát sinh KPI/Tạm ứng.'],
    ['Bước 2: Chốt công & Tính lương tự động', 'Trong Web App, vào mục Bảng Lương & Phiếu Lương, chọn tháng cần tính và nhấn Chốt Bảng Lương. Hệ thống tự khấu trừ BHXH 10.5%, Thuế TNCN lũy tiến và Tạm ứng.'],
    ['Bước 3: Tra cứu báo cáo chỉ xem (View-Only)', 'Các tab BAOCAO_BHXH_TH, BAOCAO_BHXH_CHITIET và BAOCAO_BANGLUONG tự động cập nhật bằng công thức chuẩn. Không chỉnh sửa trực tiếp trên các tab DB_ bị ẩn.'],
    ['Hỗ trợ kỹ thuật FILE ĐI LÀM', 'Hotline / Zalo: ' + DEFAULT_HOTLINE + ' — Phiên bản hệ thống: ' + APP_VERSION]
  ];

  for (var i = 0; i < guideRows.length; i++) {
    var rowNum = 7 + i;
    sh.getRange(rowNum, 2).setValue(guideRows[i][0])
      .setFontWeight('bold')
      .setFontColor('#065f46')
      .setBackground('#f8fafc')
      .setVerticalAlignment('middle');
    sh.getRange(rowNum, 3, 1, 2).merge()
      .setValue(guideRows[i][1])
      .setFontColor('#334155')
      .setBackground('#ffffff')
      .setWrap(true)
      .setVerticalAlignment('middle');
    sh.setRowHeight(rowNum, 42);
  }

  sh.getRange('B7:D10').setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);
}

function setupBaoCaoSheets_(ss) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. BAOCAO_BHXH_TH: 12-month matrix T01/2026..T12/2026 using SUMIFS
  var shTH = getOrCreateSheet_(ss, 'BAOCAO_BHXH_TH');
  shTH.clear();
  shTH.getRange('A1:G1').merge()
    .setValue('BÁO CÁO TỔNG HỢP BHXH 12 THÁNG NĂM 2026 (CHỈ XEM)')
    .setFontSize(12).setFontWeight('bold').setFontColor('#ffffff').setBackground('#0f172a');
  var thHeaders = [
    'Tháng', 'Số Nhân Sự Đóng', 'Tổng Quỹ Lương BHXH',
    'NLĐ Đóng (10.5%)', 'DN Đóng (21.5%)', 'Tổng Phải Nộp (32%)', 'Ghi Chú'
  ];
  shTH.getRange(2, 1, 1, thHeaders.length).setValues([thHeaders])
    .setBackground('#059669').setFontColor('#ffffff').setFontWeight('bold');

  var thFormulas = [];
  for (var m = 1; m <= 12; m++) {
    var r = m + 2;
    var mLabel = (m < 10 ? 'T0' + m : 'T' + m) + '/2026';
    thFormulas.push([
      mLabel,
      '=COUNTIFS(DB_BHXH!$B$2:$B, A' + r + ', DB_BHXH!$D$2:$D, ">0")',
      '=SUMIFS(DB_BHXH!$D$2:$D, DB_BHXH!$B$2:$B, A' + r + ')',
      '=SUMIFS(DB_BHXH!$I$2:$I, DB_BHXH!$B$2:$B, A' + r + ')',
      '=SUMIFS(DB_BHXH!$M$2:$M, DB_BHXH!$B$2:$B, A' + r + ')',
      '=SUMIFS(DB_BHXH!$N$2:$N, DB_BHXH!$B$2:$B, A' + r + ')',
      '=IF(F' + r + '>0, "Đã phát sinh", "Chưa phát sinh")'
    ]);
  }
  shTH.getRange(3, 1, 12, 7).setValues(thFormulas);
  shTH.getRange(15, 1, 1, 7).setValues([[
    'TỔNG CỘNG NĂM',
    '=AVERAGE(B3:B14)',
    '=SUM(C3:C14)',
    '=SUM(D3:D14)',
    '=SUM(E3:E14)',
    '=SUM(F3:F14)',
    'Tự động tổng hợp'
  ]]).setFontWeight('bold').setBackground('#ecfdf5');
  shTH.getRange('C3:F15').setNumberFormat('#,##0');
  shTH.setFrozenRows(2);

  // 2. BAOCAO_BHXH_CHITIET: filtered detail view of DB_BHXH for current month
  var shCT = getOrCreateSheet_(ss, 'BAOCAO_BHXH_CHITIET');
  shCT.clear();
  shCT.getRange('A1:I1').merge()
    .setValue('CHI TIẾT BHXH THÁNG HIỆN TẠI (CHỈ XEM)')
    .setFontSize(12).setFontWeight('bold').setFontColor('#ffffff').setBackground('#0f172a');
  shCT.getRange('A2').setValue('Tháng lọc:');
  shCT.getRange('B2').setValue('T12/2026').setFontWeight('bold').setBackground('#ecfdf5');

  var ctHeaders = [
    'Mã BH', 'Tháng', 'Mã NV', 'Lương Đóng BHXH', 'Biến Động',
    'NLĐ (10.5%)', 'DN (21.5%)', 'Tổng (32%)', 'Ghi Chú'
  ];
  shCT.getRange(4, 1, 1, ctHeaders.length).setValues([ctHeaders])
    .setBackground('#059669').setFontColor('#ffffff').setFontWeight('bold');
  shCT.getRange('A5').setFormula(
    '=IFERROR(FILTER({DB_BHXH!A2:A, DB_BHXH!B2:B, DB_BHXH!C2:C, DB_BHXH!D2:D, DB_BHXH!E2:E, DB_BHXH!I2:I, DB_BHXH!M2:M, DB_BHXH!N2:N, DB_BHXH!O2:O}, DB_BHXH!B2:B=B2), "Không có dữ liệu")'
  );
  shCT.getRange('D5:H100').setNumberFormat('#,##0');
  shCT.setFrozenRows(4);

  // 3. BAOCAO_BANGLUONG: summary payroll view from DB_BangLuong
  var shBL = getOrCreateSheet_(ss, 'BAOCAO_BANGLUONG');
  shBL.clear();
  shBL.getRange('A1:J1').merge()
    .setValue('BÁO CÁO TỔNG HỢP BẢNG LƯƠNG (CHỈ XEM)')
    .setFontSize(12).setFontWeight('bold').setFontColor('#ffffff').setBackground('#0f172a');
  var blHeaders = [
    'Mã BL', 'Tháng', 'Mã NV', 'Lương CB', 'Phụ Cấp & OT',
    'Thưởng KPI', 'Tổng Thu Nhập', 'BHXH & Thuế TNCN', 'Thực Lĩnh', 'Trạng Thái'
  ];
  shBL.getRange(2, 1, 1, blHeaders.length).setValues([blHeaders])
    .setBackground('#059669').setFontColor('#ffffff').setFontWeight('bold');
  shBL.getRange('A3').setFormula(
    '=ARRAYFORMULA(IF(DB_BangLuong!A2:A="", "", {DB_BangLuong!A2:A, DB_BangLuong!B2:B, DB_BangLuong!C2:C, DB_BangLuong!D2:D, DB_BangLuong!E2:E+DB_BangLuong!F2:F, DB_BangLuong!G2:G, DB_BangLuong!H2:H, DB_BangLuong!I2:I+DB_BangLuong!J2:J, DB_BangLuong!L2:L, DB_BangLuong!M2:M}))'
  );
  shBL.getRange('D3:I200').setNumberFormat('#,##0');
  shBL.setFrozenRows(2);
}

// ============================================================================
// 4. READ DATA WITH DUAL HEADER MAPPING
// ============================================================================

function readSheetObjects_(ss, sheetName, keyMap) {
  var sh = ss.getSheetByName(sheetName);
  if (!sh) return [];
  var lastRow = sh.getLastRow();
  var lastCol = sh.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  var values = sh.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0];
  var result = [];

  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var isEmpty = true;
    for (var c = 0; c < row.length; c++) {
      if (row[c] !== '' && row[c] !== null && row[c] !== undefined) {
        isEmpty = false;
        break;
      }
    }
    if (isEmpty) continue;

    var obj = {};
    for (var col = 0; col < headers.length; col++) {
      var h = String(headers[col]).trim();
      var cellVal = row[col];
      if (Object.prototype.toString.call(cellVal) === '[object Date]') {
        cellVal = formatDateVN_(cellVal);
      }
      obj[h] = cellVal;
      if (keyMap && keyMap[h]) {
        obj[keyMap[h]] = cellVal;
      }
    }
    result.push(obj);
  }
  return result;
}

function getAllDataSnapshot_(ss) {
  var nhanSu = readSheetObjects_(ss, 'DB_NhanSu', {
    'Mã NV': 'maNV',
    'Họ Tên': 'hoTen',
    'SĐT': 'sdt',
    'Phòng Ban': 'phongBan',
    'Cấp Bậc': 'capBac',
    'Loại Hợp Đồng': 'loaiHopDong',
    'Lần Ký HĐ': 'lanKyHD',
    'Ngày Vào Làm': 'ngayVaoLam',
    'Hạn Hợp Đồng': 'hanHopDong',
    'Lương Cơ Bản': 'luongCoBan',
    'Phụ Cấp': 'phuCap',
    'Lương Đóng BHXH': 'luongDongBHXH',
    'Mã BHXH': 'maBHXH',
    'Người Phụ Thuộc': 'nguoiPhuThuoc',
    'Phép Năm': 'phepNam',
    'Trạng Thái': 'trangThai'
  });

  var chamCong = readSheetObjects_(ss, 'DB_ChamCong', {
    'Mã CC': 'maCC',
    'Tháng': 'thang',
    'Mã NV': 'maNV',
    'Công Chuẩn': 'congChuan',
    'Công Thực Tế': 'congThucTe',
    'Nghỉ Phép (P)': 'nghiPhep',
    'Không Lương (KL)': 'khongLuong',
    'Giờ OT': 'gioOT',
    'Hệ Số OT (%)': 'heSoOT',
    'Ghi Chú': 'ghiChu'
  });

  var kpiTamUng = readSheetObjects_(ss, 'DB_KPI_TamUng', {
    'Mã KT': 'maKT',
    'Tháng': 'thang',
    'Mã NV': 'maNV',
    'Loại': 'loai',
    'Số Tiền': 'soTien',
    'Lý Do': 'lyDo',
    'Ngày Ghi Nhận': 'ngayGhiNhan'
  });

  var bhxh = readSheetObjects_(ss, 'DB_BHXH', {
    'Mã BH': 'maBH',
    'Tháng': 'thang',
    'Mã NV': 'maNV',
    'Lương Đóng BHXH': 'luongDongBHXH',
    'Biến Động': 'bienDong',
    'NV BHXH (8%)': 'nvBHXH',
    'NV BHYT (1.5%)': 'nvBHYT',
    'NV BHTN (1%)': 'nvBHTN',
    'NV Tổng (10.5%)': 'nvTong',
    'DN BHXH (17.5%)': 'dnBHXH',
    'DN BHYT (3%)': 'dnBHYT',
    'DN BHTN (1%)': 'dnBHTN',
    'DN Tổng (21.5%)': 'dnTong',
    'Tổng BHXH (32%)': 'tong32',
    'Ghi Chú': 'ghiChu'
  });

  var bangLuong = readSheetObjects_(ss, 'DB_BangLuong', {
    'Mã BL': 'maBL',
    'Tháng': 'thang',
    'Mã NV': 'maNV',
    'Lương CB': 'luongCB',
    'Phụ Cấp': 'phuCap',
    'Tiền OT': 'tienOT',
    'Thưởng KPI': 'thuongKPI',
    'Tổng Thu Nhập': 'tongThuNhap',
    'BHXH NV (10.5%)': 'bhxhNV',
    'Thuế TNCN': 'thueTNCN',
    'Tạm Ứng / Trừ': 'tamUngTru',
    'Thực Lĩnh': 'thucLinh',
    'Trạng Thái': 'trangThai'
  });

  var danhMuc = readSheetObjects_(ss, 'DB_DanhMuc', {
    'Nhóm': 'nhom',
    'Mã': 'ma',
    'Tên': 'ten',
    'Ghi Chú': 'ghiChu'
  });

  var caiDatRows = readSheetObjects_(ss, 'DB_CaiDat', {
    'Khóa': 'khoa',
    'Giá Trị': 'giaTri'
  });

  var caiDat = {};
  for (var i = 0; i < caiDatRows.length; i++) {
    var k = caiDatRows[i].khoa;
    if (k) caiDat[k] = caiDatRows[i].giaTri;
  }

  var donNghiPhepOT = readSheetObjects_(ss, 'DB_DonNghiPhepOT', {
    'Mã Đơn': 'maDon',
    'Mã NV': 'maNV',
    'Loại Đơn': 'loaiDon',
    'Từ Ngày': 'tuNgay',
    'Đến Ngày': 'denNgay',
    'Số Lượng': 'soLuong',
    'Lý Do': 'lyDo',
    'Trạng Thái': 'trangThai',
    'Người Duyệt': 'nguoiDuyet'
  });

  var hopDong = readSheetObjects_(ss, 'DB_HopDong', {
    'Mã HĐ': 'maHD',
    'Mã NV': 'maNV',
    'Loại Hợp Đồng': 'loaiHopDong',
    'Ngày Ký': 'ngayKy',
    'Ngày Hết Hạn': 'ngayHetHan',
    'Mức Lương Mới': 'mucLuongMoi',
    'Phụ Cấp Mới': 'phuCapMoi',
    'Ghi Chú': 'ghiChu'
  });

  return {
    ssId: ss.getId(),
    nhanSu: nhanSu,
    chamCong: chamCong,
    kpiTamUng: kpiTamUng,
    bhxh: bhxh,
    bangLuong: bangLuong,
    danhMuc: danhMuc,
    caiDat: caiDat,
    caiDatRows: caiDatRows,
    donNghiPhepOT: donNghiPhepOT,
    hopDong: hopDong,
    appVersion: APP_VERSION,
    webAppUrl: getEffectiveWebAppUrl(ss.getId())
  };
}

function ensureMissingSchema_(ss) {
  if (!ss) return;
  if (!ss.getSheetByName('DB_DonNghiPhepOT')) {
    var headersDon = ['Mã Đơn', 'Mã NV', 'Loại Đơn', 'Từ Ngày', 'Đến Ngày', 'Số Lượng', 'Lý Do', 'Trạng Thái', 'Người Duyệt'];
    var shDon = getOrCreateSheet_(ss, 'DB_DonNghiPhepOT');
    writeSheetTable_(shDon, headersDon, []);
    try { shDon.hideSheet(); protectSheetWarningOnly_(shDon, 'Dữ liệu hệ thống — Vui lòng thao tác qua Web App'); } catch (e) {}
  }
  if (!ss.getSheetByName('DB_HopDong')) {
    var headersHD = ['Mã HĐ', 'Mã NV', 'Loại Hợp Đồng', 'Ngày Ký', 'Ngày Hết Hạn', 'Mức Lương Mới', 'Phụ Cấp Mới', 'Ghi Chú'];
    var shHD = getOrCreateSheet_(ss, 'DB_HopDong');
    writeSheetTable_(shHD, headersHD, []);
    try { shHD.hideSheet(); protectSheetWarningOnly_(shHD, 'Dữ liệu hệ thống — Vui lòng thao tác qua Web App'); } catch (e) {}
  }
  var shCD = ss.getSheetByName('DB_CaiDat');
  if (shCD) {
    var cdVals = shCD.getDataRange().getValues();
    var hasPinOwner = false;
    for (var i = 1; i < cdVals.length; i++) {
      if (String(cdVals[i][0]).trim() === 'pin_owner') { hasPinOwner = true; break; }
    }
    if (!hasPinOwner) {
      upsertRowByKey_(shCD, 1, 'pin_owner', ['pin_owner', '8888']);
      upsertRowByKey_(shCD, 1, 'pin_manager', ['pin_manager', '6666']);
      upsertRowByKey_(shCD, 1, 'pin_staff', ['pin_staff', '1111']);
      upsertRowByKey_(shCD, 1, 'require_pin_on_open', ['require_pin_on_open', 'false']);
      upsertRowByKey_(shCD, 1, 'default_role', ['default_role', 'OWNER']);
    }
  }
}

function getInitialData(ssId) {
  try {
    var ss = getTargetSpreadsheet_(ssId);
    var shNhanSu = ss.getSheetByName('DB_NhanSu');
    var clearedFlag = false;
    var shCD = ss.getSheetByName('DB_CaiDat');
    if (shCD && shCD.getLastRow() >= 2) {
      var cdRows = shCD.getDataRange().getValues();
      for (var i = 1; i < cdRows.length; i++) {
        if (String(cdRows[i][0]).trim() === 'cleared_sample' && String(cdRows[i][1]).trim() === 'true') {
          clearedFlag = true;
          break;
        }
      }
    }
    if (!shNhanSu || (shNhanSu.getLastRow() < 2 && !clearedFlag)) {
      setupDatabaseSheets(ss);
    } else {
      ensureMissingSchema_(ss);
    }
    return {
      success: true,
      data: getAllDataSnapshot_(ss)
    };
  } catch (err) {
    return {
      success: false,
      message: err && err.message ? err.message : String(err)
    };
  }
}

function connectSheetByInput(urlOrId) {
  try {
    var raw = String(urlOrId || '').trim();
    var m = raw.match(/\/d\/([a-zA-Z0-9-_]+)/);
    var id = m ? m[1] : raw;
    if (!id) throw new Error('Vui lòng dán link Google Sheet hoặc Spreadsheet ID hợp lệ.');
    var ss = getTargetSpreadsheet_(id);
    var shNhanSu = ss.getSheetByName('DB_NhanSu');
    if (!shNhanSu || shNhanSu.getLastRow() < 2) {
      setupDatabaseSheets(ss);
    }
    return { success: true, ssId: ss.getId(), data: getAllDataSnapshot_(ss) };
  } catch (err) {
    return { success: false, message: err && err.message ? err.message : String(err) };
  }
}

// ============================================================================
// 5. CRUD RPCS (ALL WRAPPED IN withScriptLock_)
// ============================================================================

function upsertRowByKey_(sh, keyColIndex, keyValue, rowArray) {
  var lastRow = sh.getLastRow();
  if (lastRow >= 2) {
    var keys = sh.getRange(2, keyColIndex, lastRow - 1, 1).getValues();
    for (var i = 0; i < keys.length; i++) {
      if (String(keys[i][0]).trim() === String(keyValue).trim()) {
        sh.getRange(i + 2, 1, 1, rowArray.length).setValues([rowArray]);
        return 'updated';
      }
    }
  }
  sh.appendRow(rowArray);
  return 'inserted';
}

function deleteRowByKey_(sh, keyColIndex, keyValue) {
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return false;
  var keys = sh.getRange(2, keyColIndex, lastRow - 1, 1).getValues();
  for (var i = keys.length - 1; i >= 0; i--) {
    if (String(keys[i][0]).trim() === String(keyValue).trim()) {
      sh.deleteRow(i + 2);
      return true;
    }
  }
  return false;
}

function saveEmployee(payload, ssId) {
  return withScriptLock_(function() {
    if (!payload) throw new Error('Thiếu dữ liệu nhân sự.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_NhanSu');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_NhanSu.');

    var maNV = (payload.maNV || payload['Mã NV'] || '').trim();
    if (!maNV) maNV = generateId_('NHAN');

    var row = [
      maNV,
      payload.hoTen || payload['Họ Tên'] || '',
      payload.sdt || payload['SĐT'] || '',
      payload.phongBan || payload['Phòng Ban'] || 'Kinh Doanh',
      payload.capBac || payload['Cấp Bậc'] || 'Chuyên viên',
      payload.loaiHopDong || payload['Loại Hợp Đồng'] || 'HĐ Xác định 12T',
      parseNumber_(payload.lanKyHD !== undefined ? payload.lanKyHD : payload['Lần Ký HĐ']) || 1,
      payload.ngayVaoLam || payload['Ngày Vào Làm'] || formatDateVN_(new Date()),
      payload.hanHopDong || payload['Hạn Hợp Đồng'] || '',
      parseNumber_(payload.luongCoBan !== undefined ? payload.luongCoBan : payload['Lương Cơ Bản']),
      parseNumber_(payload.phuCap !== undefined ? payload.phuCap : payload['Phụ Cấp']),
      parseNumber_(payload.luongDongBHXH !== undefined ? payload.luongDongBHXH : payload['Lương Đóng BHXH']),
      payload.maBHXH || payload['Mã BHXH'] || '',
      parseNumber_(payload.nguoiPhuThuoc !== undefined ? payload.nguoiPhuThuoc : payload['Người Phụ Thuộc']),
      parseNumber_(payload.phepNam !== undefined ? payload.phepNam : payload['Phép Năm']),
      payload.trangThai || payload['Trạng Thái'] || 'Đang làm việc'
    ];

    upsertRowByKey_(sh, 1, maNV, row);
    return {
      success: true,
      data: getAllDataSnapshot_(ss).nhanSu,
      savedId: maNV
    };
  });
}

function deleteEmployee(maNV, ssId) {
  return withScriptLock_(function() {
    if (!maNV) throw new Error('Thiếu mã nhân viên cần xóa.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_NhanSu');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_NhanSu.');

    var deleted = deleteRowByKey_(sh, 1, maNV);
    if (!deleted) throw new Error('Không tìm thấy nhân viên: ' + maNV);
    return {
      success: true,
      data: getAllDataSnapshot_(ss).nhanSu
    };
  });
}

function saveAttendance(payload, ssId) {
  return withScriptLock_(function() {
    if (!payload) throw new Error('Thiếu dữ liệu chấm công.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_ChamCong');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_ChamCong.');

    var maCC = (payload.maCC || payload['Mã CC'] || '').trim();
    if (!maCC) maCC = generateId_('CCNG');

    var row = [
      maCC,
      payload.thang || payload['Tháng'] || 'T12/2026',
      payload.maNV || payload['Mã NV'] || '',
      parseNumber_(payload.congChuan !== undefined ? payload.congChuan : payload['Công Chuẩn']) || 26,
      parseNumber_(payload.congThucTe !== undefined ? payload.congThucTe : payload['Công Thực Tế']),
      parseNumber_(payload.nghiPhep !== undefined ? payload.nghiPhep : payload['Nghỉ Phép (P)']),
      parseNumber_(payload.khongLuong !== undefined ? payload.khongLuong : payload['Không Lương (KL)']),
      parseNumber_(payload.gioOT !== undefined ? payload.gioOT : payload['Giờ OT']),
      parseNumber_(payload.heSoOT !== undefined ? payload.heSoOT : payload['Hệ Số OT (%)']) || 150,
      payload.ghiChu || payload['Ghi Chú'] || ''
    ];

    upsertRowByKey_(sh, 1, maCC, row);
    return {
      success: true,
      data: getAllDataSnapshot_(ss).chamCong,
      savedId: maCC
    };
  });
}

function deleteAttendance(maCC, ssId) {
  return withScriptLock_(function() {
    if (!maCC) throw new Error('Thiếu mã chấm công cần xóa.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_ChamCong');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_ChamCong.');

    var deleted = deleteRowByKey_(sh, 1, maCC);
    if (!deleted) throw new Error('Không tìm thấy bản ghi chấm công: ' + maCC);
    return {
      success: true,
      data: getAllDataSnapshot_(ss).chamCong
    };
  });
}

function saveKpiAdvance(payload, ssId) {
  return withScriptLock_(function() {
    if (!payload) throw new Error('Thiếu dữ liệu KPI / Tạm ứng.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_KPI_TamUng');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_KPI_TamUng.');

    var maKT = (payload.maKT || payload['Mã KT'] || '').trim();
    if (!maKT) maKT = generateId_('KTUN');

    var row = [
      maKT,
      payload.thang || payload['Tháng'] || 'T12/2026',
      payload.maNV || payload['Mã NV'] || '',
      payload.loai || payload['Loại'] || 'Thưởng KPI',
      parseNumber_(payload.soTien !== undefined ? payload.soTien : payload['Số Tiền']),
      payload.lyDo || payload['Lý Do'] || '',
      payload.ngayGhiNhan || payload['Ngày Ghi Nhận'] || formatDateVN_(new Date())
    ];

    upsertRowByKey_(sh, 1, maKT, row);
    return {
      success: true,
      data: getAllDataSnapshot_(ss).kpiTamUng,
      savedId: maKT
    };
  });
}

function deleteKpiAdvance(maKT, ssId) {
  return withScriptLock_(function() {
    if (!maKT) throw new Error('Thiếu mã phát sinh cần xóa.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_KPI_TamUng');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_KPI_TamUng.');

    var deleted = deleteRowByKey_(sh, 1, maKT);
    if (!deleted) throw new Error('Không tìm thấy bản ghi KPI/Tạm ứng: ' + maKT);
    return {
      success: true,
      data: getAllDataSnapshot_(ss).kpiTamUng
    };
  });
}

function saveBHXHRecord(payload, ssId) {
  return saveBHXH(payload, ssId);
}

function saveBHXH(payload, ssId) {
  return withScriptLock_(function() {
    if (!payload) throw new Error('Thiếu dữ liệu BHXH.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_BHXH');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_BHXH.');

    var maBH = (payload.maBH || payload['Mã BH'] || '').trim();
    if (!maBH) maBH = generateId_('BHXH');

    var bienDong = payload.bienDong || payload['Biến Động'] || 'Đang đóng';
    var luongDong = parseNumber_(payload.luongDongBHXH !== undefined ? payload.luongDongBHXH : payload['Lương Đóng BHXH']);
    var bd = calcBHXHBreakdown_(luongDong, bienDong);

    var row = [
      maBH,
      payload.thang || payload['Tháng'] || 'T12/2026',
      payload.maNV || payload['Mã NV'] || '',
      bd.luongBHXH,
      bienDong,
      bd.nvBHXH,
      bd.nvBHYT,
      bd.nvBHTN,
      bd.nvTong,
      bd.dnBHXH,
      bd.dnBHYT,
      bd.dnBHTN,
      bd.dnTong,
      bd.tong32,
      payload.ghiChu || payload['Ghi Chú'] || ''
    ];

    upsertRowByKey_(sh, 1, maBH, row);
    return {
      success: true,
      data: getAllDataSnapshot_(ss).bhxh,
      savedId: maBH
    };
  });
}

function deleteBHXH(maBH, ssId) {
  return withScriptLock_(function() {
    if (!maBH) throw new Error('Thiếu mã BHXH cần xóa.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_BHXH');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_BHXH.');

    var deleted = deleteRowByKey_(sh, 1, maBH);
    if (!deleted) throw new Error('Không tìm thấy bản ghi BHXH: ' + maBH);
    return {
      success: true,
      data: getAllDataSnapshot_(ss).bhxh
    };
  });
}

function generateMonthlyPayroll(thang, ssId) {
  return withScriptLock_(function() {
    var targetMonth = (thang || 'T12/2026').trim();
    var ss = getTargetSpreadsheet_(ssId);
    var shBL = ss.getSheetByName('DB_BangLuong');
    if (!shBL) throw new Error('Chưa khởi tạo bảng DB_BangLuong.');

    var snap = getAllDataSnapshot_(ss);
    var employees = snap.nhanSu;
    var chamCongList = snap.chamCong;
    var kpiList = snap.kpiTamUng;
    var bhxhList = snap.bhxh;
    var caiDat = snap.caiDat || {};

    var defaultCongChuan = parseNumber_(caiDat.congChuan) || 26;
    var giamTruBanThan = parseNumber_(caiDat.giamTruBanThan) || 11000000;
    var giamTruPhuThuoc = parseNumber_(caiDat.giamTruPhuThuoc) || 4400000;

    // Map existing payroll rows for targetMonth by maNV
    var existingByMaNV = {};
    for (var b = 0; b < snap.bangLuong.length; b++) {
      if (snap.bangLuong[b].thang === targetMonth) {
        existingByMaNV[snap.bangLuong[b].maNV] = snap.bangLuong[b];
      }
    }

    for (var i = 0; i < employees.length; i++) {
      var emp = employees[i];
      if (emp.trangThai === 'Nghỉ việc') continue;

      var maNV = emp.maNV;
      var luongCB = parseNumber_(emp.luongCoBan);
      var phuCap = emp.trangThai === 'Thai sản' ? 0 : parseNumber_(emp.phuCap);
      var nguoiPhuThuoc = parseNumber_(emp.nguoiPhuThuoc);

      var cc = null;
      for (var c = 0; c < chamCongList.length; c++) {
        if (chamCongList[c].thang === targetMonth && chamCongList[c].maNV === maNV) {
          cc = chamCongList[c];
          break;
        }
      }

      var congChuan = cc ? (parseNumber_(cc.congChuan) || defaultCongChuan) : defaultCongChuan;
      var congThucTe = cc ? parseNumber_(cc.congThucTe) : (emp.trangThai === 'Thai sản' ? 0 : congChuan);
      var gioOT = cc ? parseNumber_(cc.gioOT) : 0;
      var heSoOT = cc ? (parseNumber_(cc.heSoOT) || 150) : 150;

      var luongTheoCong = Math.round((luongCB / congChuan) * congThucTe);
      var tienOT = Math.round((luongCB / congChuan / 8) * gioOT * (heSoOT / 100));

      var thuongKPI = 0;
      var tamUngTru = 0;
      for (var k = 0; k < kpiList.length; k++) {
        if (kpiList[k].thang === targetMonth && kpiList[k].maNV === maNV) {
          var amt = parseNumber_(kpiList[k].soTien);
          if (kpiList[k].loai === 'Thưởng KPI' || kpiList[k].loai === 'Hoa hồng') {
            thuongKPI += amt;
          } else {
            tamUngTru += amt;
          }
        }
      }

      var bhxhNV = 0;
      var bhFound = null;
      for (var h = 0; h < bhxhList.length; h++) {
        if (bhxhList[h].thang === targetMonth && bhxhList[h].maNV === maNV) {
          bhFound = bhxhList[h];
          break;
        }
      }
      if (bhFound) {
        bhxhNV = parseNumber_(bhFound.nvTong);
      } else if (emp.trangThai !== 'Thai sản' && emp.trangThai !== 'Thử việc') {
        bhxhNV = Math.round(parseNumber_(emp.luongDongBHXH) * 0.105);
      }

      var tongThuNhap = luongTheoCong + phuCap + tienOT + thuongKPI;
      var tnct = Math.max(0, tongThuNhap - bhxhNV - giamTruBanThan - (nguoiPhuThuoc * giamTruPhuThuoc));
      var thueTNCN = calcPIT_(tnct);
      var thucLinh = Math.max(0, tongThuNhap - bhxhNV - thueTNCN - tamUngTru);

      var existing = existingByMaNV[maNV];
      var maBL = existing ? existing.maBL : generateId_('BLNG');
      var trangThaiBL = existing && existing.trangThai === 'Đã chi trả' ? 'Đã chi trả' : 'Chờ duyệt';

      var row = [
        maBL, targetMonth, maNV, luongTheoCong, phuCap, tienOT,
        thuongKPI, tongThuNhap, bhxhNV, thueTNCN, tamUngTru, thucLinh, trangThaiBL
      ];
      upsertRowByKey_(shBL, 1, maBL, row);
    }

    return {
      success: true,
      data: getAllDataSnapshot_(ss).bangLuong
    };
  });
}

function updatePayrollStatus(maBL, trangThai, ssId) {
  return withScriptLock_(function() {
    if (!maBL) throw new Error('Thiếu mã bảng lương.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_BangLuong');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_BangLuong.');

    var lastRow = sh.getLastRow();
    if (lastRow < 2) throw new Error('Không tìm thấy dữ liệu bảng lương.');
    var keys = sh.getRange(2, 1, lastRow - 1, 1).getValues();
    var found = false;
    for (var i = 0; i < keys.length; i++) {
      if (String(keys[i][0]).trim() === String(maBL).trim()) {
        sh.getRange(i + 2, 13).setValue(trangThai || 'Đã chi trả');
        found = true;
        break;
      }
    }
    if (!found) throw new Error('Không tìm thấy phiếu lương: ' + maBL);

    return {
      success: true,
      data: getAllDataSnapshot_(ss).bangLuong
    };
  });
}

function saveCatalog(payload, ssId) {
  return withScriptLock_(function() {
    if (!payload) throw new Error('Thiếu dữ liệu danh mục.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_DanhMuc');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_DanhMuc.');

    var ma = (payload.ma || payload['Mã'] || '').trim();
    if (!ma) ma = generateId_('DMUC');

    var row = [
      payload.nhom || payload['Nhóm'] || 'Phòng Ban',
      ma,
      payload.ten || payload['Tên'] || '',
      payload.ghiChu || payload['Ghi Chú'] || ''
    ];

    upsertRowByKey_(sh, 2, ma, row);
    return {
      success: true,
      data: getAllDataSnapshot_(ss).danhMuc,
      savedId: ma
    };
  });
}

function deleteCatalog(ma, ssId) {
  return withScriptLock_(function() {
    if (!ma) throw new Error('Thiếu mã danh mục cần xóa.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_DanhMuc');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_DanhMuc.');

    var deleted = deleteRowByKey_(sh, 2, ma);
    if (!deleted) throw new Error('Không tìm thấy danh mục: ' + ma);
    return {
      success: true,
      data: getAllDataSnapshot_(ss).danhMuc
    };
  });
}

function saveSettings(payload, ssId) {
  return withScriptLock_(function() {
    if (!payload) throw new Error('Thiếu dữ liệu cài đặt.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_CaiDat');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_CaiDat.');

    var keys = Object.keys(payload);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      upsertRowByKey_(sh, 1, k, [k, String(payload[k] !== undefined && payload[k] !== null ? payload[k] : '')]);
    }

    return {
      success: true,
      data: getAllDataSnapshot_(ss).caiDat
    };
  });
}

function saveCatalogs(catalogsObj, ssId) {
  return withScriptLock_(function() {
    if (!catalogsObj) throw new Error('Thiếu dữ liệu danh mục.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_DanhMuc');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_DanhMuc.');
    var headers = ['Nhóm', 'Mã', 'Tên', 'Ghi Chú'];
    var rows = [];
    var seq = 500001;
    var map = { phongBan: 'Phòng Ban', capBac: 'Cấp Bậc', loaiHD: 'Loại Hợp Đồng', mauZalo: 'Mẫu Zalo' };
    Object.keys(map).forEach(function(key) {
      var arr = Array.isArray(catalogsObj[key]) ? catalogsObj[key] : [];
      arr.forEach(function(item) {
        if (typeof item === 'string') {
          rows.push([map[key], 'DMUC-' + seq++, item, '']);
        } else if (item && typeof item === 'object') {
          rows.push([map[key], item.id || ('DMUC-' + seq++), item.ten || item.name || '', item.noiDung || item.ghiChu || '']);
        }
      });
    });
    writeSheetTable_(sh, headers, rows);
    return { success: true, data: getAllDataSnapshot_(ss).danhMuc };
  });
}

function saveLeaveOT(payload, ssId) {
  return withScriptLock_(function() {
    if (!payload) throw new Error('Thiếu dữ liệu đơn nghỉ phép / OT.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_DonNghiPhepOT');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_DonNghiPhepOT.');
    var ma = String(payload.maDon || payload.id || '').trim() || generateId_('DNOT');
    var trangThai = payload.trangThai || 'Chờ duyệt';
    var maNV = payload.maNV || payload.empId || '';
    var loaiDon = payload.loaiDon || 'Nghỉ phép (P)';
    var qty = parseNumber_(payload.soLuong || 1);
    var row = [
      ma, maNV, loaiDon,
      payload.tuNgay || '',
      payload.denNgay || payload.tuNgay || '',
      qty,
      payload.lyDo || '',
      trangThai,
      payload.nguoiDuyet || ''
    ];
    upsertRowByKey_(sh, 1, ma, row);

    // Cross-Link Cascade: khi Duyệt đơn -> tự động cập nhật DB_ChamCong & DB_NhanSu (Phép Năm)
    if (trangThai === 'Đã duyệt' && maNV) {
      var mMatch = String(payload.tuNgay || '').match(/(\d{2})\/(\d{4})/);
      var thangCC = mMatch ? ('T' + mMatch[1] + '/' + mMatch[2]) : 'T12/2026';
      var shCC = ss.getSheetByName('DB_ChamCong');
      if (shCC) {
        var ccVals = shCC.getDataRange().getValues();
        var foundRow = -1;
        for (var r = 1; r < ccVals.length; r++) {
          if (String(ccVals[r][1]).trim() === thangCC && String(ccVals[r][2]).trim() === maNV) {
            foundRow = r + 1;
            var curTT = parseNumber_(ccVals[r][4]);
            var curP = parseNumber_(ccVals[r][5]);
            var curKL = parseNumber_(ccVals[r][6]);
            var curOT = parseNumber_(ccVals[r][7]);
            if (loaiDon.indexOf('OT') >= 0) curOT += qty;
            else if (loaiDon.indexOf('KL') >= 0) { curKL += qty; curTT = Math.max(0, curTT - qty); }
            else curP += qty;
            shCC.getRange(foundRow, 5, 1, 4).setValues([[curTT, curP, curKL, curOT]]);
            break;
          }
        }
      }
      if (loaiDon.indexOf('Nghỉ phép') >= 0) {
        var shNS = ss.getSheetByName('DB_NhanSu');
        if (shNS) {
          var nsVals = shNS.getDataRange().getValues();
          for (var n = 1; n < nsVals.length; n++) {
            if (String(nsVals[n][0]).trim() === maNV) {
              var curPhep = parseNumber_(nsVals[n][14]);
              shNS.getRange(n + 1, 15).setValue(Math.max(0, curPhep - qty));
              break;
            }
          }
        }
      }
    }

    return { success: true, data: getAllDataSnapshot_(ss), savedId: ma };
  });
}

function deleteLeaveOT(maDon, ssId) {
  return withScriptLock_(function() {
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_DonNghiPhepOT');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_DonNghiPhepOT.');
    deleteRowByKey_(sh, 1, maDon);
    return { success: true, data: getAllDataSnapshot_(ss).donNghiPhepOT };
  });
}

function saveContract(payload, ssId) {
  return withScriptLock_(function() {
    if (!payload) throw new Error('Thiếu dữ liệu hợp đồng.');
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_HopDong');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_HopDong.');
    var ma = String(payload.maHD || payload.id || '').trim() || generateId_('HDLD');
    var maNV = payload.maNV || payload.empId || '';
    var loaiHD = payload.loaiHopDong || payload.loaiHD || 'XĐTH lần 1';
    var ngayHetHan = payload.ngayHetHan || '';
    var mucLuongMoi = parseNumber_(payload.mucLuongMoi);
    var phuCapMoi = parseNumber_(payload.phuCapMoi);
    var row = [
      ma, maNV, loaiHD,
      payload.ngayKy || '',
      ngayHetHan,
      mucLuongMoi,
      phuCapMoi,
      payload.ghiChu || ''
    ];
    upsertRowByKey_(sh, 1, ma, row);

    // Cross-Link Cascade: tự động cập nhật DB_NhanSu (Loại HĐ, Hạn HĐ, Lương CB, Phụ Cấp)
    if (maNV) {
      var shNS = ss.getSheetByName('DB_NhanSu');
      if (shNS) {
        var nsVals = shNS.getDataRange().getValues();
        for (var i = 1; i < nsVals.length; i++) {
          if (String(nsVals[i][0]).trim() === maNV) {
            if (loaiHD !== 'Phụ lục tăng lương') {
              shNS.getRange(i + 1, 6).setValue(loaiHD);
              shNS.getRange(i + 1, 9).setValue(ngayHetHan);
            }
            if (mucLuongMoi > 0) shNS.getRange(i + 1, 10).setValue(mucLuongMoi);
            if (phuCapMoi >= 0) shNS.getRange(i + 1, 11).setValue(phuCapMoi);
            break;
          }
        }
      }
    }

    return { success: true, data: getAllDataSnapshot_(ss), savedId: ma };
  });
}

function deleteContract(maHD, ssId) {
  return withScriptLock_(function() {
    var ss = getTargetSpreadsheet_(ssId);
    var sh = ss.getSheetByName('DB_HopDong');
    if (!sh) throw new Error('Chưa khởi tạo bảng DB_HopDong.');
    deleteRowByKey_(sh, 1, maHD);
    return { success: true, data: getAllDataSnapshot_(ss).hopDong };
  });
}

function resetSampleData(ssId) {
  return withScriptLock_(function() {
    var ss = getTargetSpreadsheet_(ssId);
    setupDatabaseSheets(ss);
    return {
      success: true,
      data: getAllDataSnapshot_(ss)
    };
  });
}
