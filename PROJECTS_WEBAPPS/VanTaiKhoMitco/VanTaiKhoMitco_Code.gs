// ============================================================================
// MITCO TRANSPORT & WAREHOUSE WEB APP - BACKEND (GOOGLE APPS SCRIPT)
// Standard: AGENTS_MASTER.md V2.4
// ============================================================================

var APP_TITLE = 'QUẢN LÝ VẬN TẢI & KHO MITCO — WEB APP v1.0 — FILE ĐI LÀM';
var WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbzEGZhuViZ3Qqg6SzBXsx9pyTxhWIGzCCIX1Un_CObzvLRka0_VfMTXFaM01BHDQAF5pg/exec';

function getEffectiveWebAppUrl() {
  return WEB_APP_URL;
}

// ============================================================================
// 1. WEB APP ENTRY & MENU LAUNCHER
// ============================================================================

function doGet() {
  return HtmlService.createHtmlOutputFromFile('VanTaiKhoMitco_Index')
    .setTitle('MITCO — Quản lý Vận tải & Kho')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function onOpen() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) {
    var currentName = ss.getName();
    if (currentName !== APP_TITLE && !currentName.startsWith('Bản sao của')) {
      ss.rename(APP_TITLE);
    }
  }
  SpreadsheetApp.getUi()
    .createMenu('File Đi Làm')
    .addItem('Mở Ứng Dụng Quản Lý', 'openWebApp')
    .addSeparator()
    .addItem('Khóa & Ẩn Database (Bảo vệ dữ liệu)', 'lockAndHideDatabaseSheets')
    .addToUi();
}

function openWebApp() {
  var url = getEffectiveWebAppUrl();
  var html = HtmlService.createHtmlOutput(
    '<div style="font-family:Inter,Arial,sans-serif;padding:20px;text-align:center;">' +
    '<h3 style="margin:0 0 10px;color:#0f172a;font-size:16px;">MITCO — Quản lý Vận tải & Kho</h3>' +
    '<p style="margin:0 0 18px;color:#475569;font-size:13px;">Nhấn nút bên dưới để mở giao diện Web App toàn màn hình.</p>' +
    '<a href="' + url + '" target="_blank" onclick="google.script.host.close()" ' +
    'style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:10px;">' +
    'Mở Ứng Dụng Web App</a>' +
    '</div>'
  ).setWidth(380).setHeight(180);
  SpreadsheetApp.getUi().showModalDialog(html, 'File Đi Làm — Khởi chạy Web App');
}

// ============================================================================
// 2. SHEET SETUP, HDSD & DATABASE PROTECTION
// ============================================================================

var SHEET_CONFIGS_ = {
  users: {
    name: 'DB_Users',
    prefix: 'USER',
    headers: ['Mã', 'Tên Đăng Nhập', 'Họ Tên', 'Mật Khẩu', 'Quản Trị', 'Quyền'],
    keys: ['id', 'username', 'fullName', 'password', 'isAdmin', 'perms']
  },
  vanChuyen: {
    name: 'DB_VanChuyen',
    prefix: 'VCHY',
    headers: ['Mã', 'Ngày', 'Biển Số', 'Tài Xế', 'Tuyến Đường', 'Hàng Hóa', 'Trọng Lượng Lào (tấn)', 'Trọng Lượng Cửa Khẩu (tấn)', 'Trọng Lượng Cảng (tấn)', 'Phí Thanh Toán Cảng', 'Đơn Giá', 'Thành Tiền', 'Trạng Thái', 'Người Tạo', 'Ghi Chú'],
    keys: ['id', 'date', 'plate', 'driver', 'route', 'cargo', 'laoWeight', 'ckWeight', 'cangWeight', 'cangFee', 'unitPrice', 'totalAmount', 'status', 'createdBy', 'note']
  },
  suaChua: {
    name: 'DB_SuaChua',
    prefix: 'SUAC',
    headers: ['Mã', 'Ngày', 'Biển Số', 'Hạng Mục Sửa Chữa', 'Vật Tư Sử Dụng', 'Số Lượng', 'Đơn Giá', 'Thành Tiền', 'Nhà Cung Cấp / Xưởng', 'Trạng Thái', 'Người Tạo', 'Ghi Chú'],
    keys: ['id', 'date', 'plate', 'itemName', 'material', 'qty', 'unitPrice', 'totalAmount', 'vendor', 'status', 'createdBy', 'note']
  },
  vatTuNhap: {
    name: 'DB_VatTuNhap',
    prefix: 'VTNH',
    headers: ['Mã', 'Ngày', 'Mã Vật Tư', 'Tên Vật Tư', 'ĐVT', 'Số Lượng', 'Đơn Giá', 'Thành Tiền', 'Nhà Cung Cấp', 'Người Nhập', 'Ghi Chú'],
    keys: ['id', 'date', 'itemCode', 'itemName', 'unit', 'qty', 'unitPrice', 'totalAmount', 'supplier', 'createdBy', 'note']
  },
  vatTuXuat: {
    name: 'DB_VatTuXuat',
    prefix: 'VTXU',
    headers: ['Mã', 'Ngày', 'Mã Vật Tư', 'Tên Vật Tư', 'ĐVT', 'Số Lượng', 'Đơn Giá', 'Thành Tiền', 'Biển Số / Bộ Phận', 'Người Nhận', 'Người Xuất', 'Ghi Chú'],
    keys: ['id', 'date', 'itemCode', 'itemName', 'unit', 'qty', 'unitPrice', 'totalAmount', 'plate', 'receiver', 'createdBy', 'note']
  },
  lopNhap: {
    name: 'DB_LopNhap',
    prefix: 'LPNH',
    headers: ['Mã', 'Ngày', 'Mã Lốp', 'Quy Cách / Hãng Lốp', 'Số Seri', 'Số Lượng', 'Đơn Giá', 'Thành Tiền', 'Nhà Cung Cấp', 'Người Nhập', 'Ghi Chú'],
    keys: ['id', 'date', 'tireCode', 'tireSpec', 'serial', 'qty', 'unitPrice', 'totalAmount', 'supplier', 'createdBy', 'note']
  },
  lopXuat: {
    name: 'DB_LopXuat',
    prefix: 'LPXU',
    headers: ['Mã', 'Ngày', 'Mã Lốp', 'Quy Cách / Hãng Lốp', 'Số Seri', 'Biển Số', 'Vị Trí Lắp', 'Số Km Xe', 'Số Lượng', 'Đơn Giá', 'Thành Tiền', 'Người Xuất', 'Ghi Chú'],
    keys: ['id', 'date', 'tireCode', 'tireSpec', 'serial', 'plate', 'position', 'odometer', 'qty', 'unitPrice', 'totalAmount', 'createdBy', 'note']
  },
  nhot: {
    name: 'DB_Nhot',
    prefix: 'NHOT',
    headers: ['Mã', 'Ngày', 'Loại Giao Dịch', 'Tên Nhớt / Dầu', 'ĐVT', 'Số Lượng (Lít)', 'Đơn Giá', 'Thành Tiền', 'Biển Số / NCC', 'Số Km Xe', 'Người Thực Hiện', 'Ghi Chú'],
    keys: ['id', 'date', 'txType', 'oilName', 'unit', 'qty', 'unitPrice', 'totalAmount', 'target', 'odometer', 'createdBy', 'note']
  },
  thuHoiNhap: {
    name: 'DB_ThuHoiNhap',
    prefix: 'THNH',
    headers: ['Mã', 'Ngày', 'Tên Phế Liệu / Thu Hồi', 'ĐVT', 'Số Lượng', 'Biển Số / Nguồn', 'Tình Trạng', 'Người Giao', 'Người Nhận', 'Ghi Chú'],
    keys: ['id', 'date', 'itemName', 'unit', 'qty', 'source', 'condition', 'deliverer', 'receiver', 'note']
  },
  thuHoiBan: {
    name: 'DB_ThuHoiBan',
    prefix: 'THBA',
    headers: ['Mã', 'Ngày', 'Tên Phế Liệu / Thu Hồi', 'ĐVT', 'Số Lượng', 'Đơn Giá', 'Thành Tiền', 'Khách Mua', 'Người Bán', 'Ghi Chú'],
    keys: ['id', 'date', 'itemName', 'unit', 'qty', 'unitPrice', 'totalAmount', 'buyer', 'seller', 'note']
  },
  xangDau: {
    name: 'DB_XangDau',
    prefix: 'XANG',
    headers: ['Mã', 'Ngày', 'Biển Số', 'Tài Xế', 'Trạm Đổ / Loại Dầu', 'Số Lít', 'Đơn Giá', 'Thành Tiền', 'Số Km Hiện Tại', 'Số Km Trước', 'Định Mức (L/100km)', 'Chênh Lệch', 'Người Nhập', 'Ghi Chú'],
    keys: ['id', 'date', 'plate', 'driver', 'station', 'liters', 'unitPrice', 'totalAmount', 'kmCurrent', 'kmPrev', 'norm', 'diff', 'createdBy', 'note']
  },
  dinhMucXe: {
    name: 'DB_DinhMucXe',
    prefix: 'DMXE',
    headers: ['Mã', 'Biển Số', 'Định Mức (L/100km)', 'Mức Xả / Cảnh Báo', 'Chủ Xe / Tài Xế', 'Loại Xe', 'Ghi Chú'],
    keys: ['id', 'plate', 'norm', 'alertLevel', 'owner', 'vehicleType', 'note']
  },
  danhMuc: {
    name: 'DB_DanhMuc',
    prefix: 'DMUC',
    headers: ['Mã', 'Loại Danh Mục', 'Tên Danh Mục', 'Mã Tham Chiếu', 'ĐVT', 'Đơn Giá', 'Ghi Chú', 'Trạng Thái'],
    keys: ['id', 'category', 'name', 'refCode', 'unit', 'unitPrice', 'note', 'status']
  },
  caiDat: {
    name: 'DB_CaiDat',
    prefix: 'CDAT',
    headers: ['Mã', 'Khóa', 'Giá Trị', 'Mô Tả'],
    keys: ['id', 'key', 'value', 'description']
  }
};

function setupTabHDSD(ss) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('HDSD');
  if (!sheet) {
    sheet = ss.insertSheet('HDSD', 0);
  } else {
    ss.setActiveSheet(sheet);
    ss.moveActiveSheet(1);
  }

  sheet.clear();
  sheet.setHiddenGridlines(true);
  sheet.setColumnWidth(1, 32);
  sheet.setColumnWidth(2, 220);
  sheet.setColumnWidth(3, 220);
  sheet.setColumnWidth(4, 220);
  sheet.setColumnWidth(5, 180);

  // Nut Mint B2:D3
  var btnRange = sheet.getRange('B2:D3');
  btnRange.merge();
  btnRange.setFormula('=HYPERLINK("' + getEffectiveWebAppUrl() + '", "MỞ ỨNG DỤNG WEB APP (BẤM VÀO ĐÂY)")');
  btnRange.setBackground('#059669')
    .setFontColor('#ffffff')
    .setFontFamily('Inter')
    .setFontSize(13)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(2, 26);
  sheet.setRowHeight(3, 26);

  // Huong dan 3 buoc
  var guideRows = [
    ['HƯỚNG DẪN SỬ DỤNG HỆ THỐNG MITCO — QUẢN LÝ VẬN TẢI & KHO', '', '', ''],
    ['Bước 1: Nhấn vào nút xanh Mint phía trên hoặc chọn Menu "File Đi Làm" -> "Mở Ứng Dụng Quản Lý".', '', '', ''],
    ['Bước 2: Đăng nhập bằng tài khoản Quản trị mặc định (Tên đăng nhập: quanly | Mật khẩu: 1) hoặc tài khoản bộ phận.', '', '', ''],
    ['Bước 3: Thao tác 100% trên Web App. Tuyệt đối KHÔNG chỉnh sửa trực tiếp các sheet DB_* đã ẩn để tránh sai lệch dữ liệu.', '', '', '']
  ];

  sheet.getRange('B5:E8').setValues(guideRows);
  sheet.getRange('B5:E5').merge().setFontSize(12).setFontWeight('bold').setFontColor('#0f172a').setBackground('#f1f5f9');
  sheet.getRange('B6:E6').merge().setFontSize(10).setFontColor('#334155');
  sheet.getRange('B7:E7').merge().setFontSize(10).setFontColor('#334155');
  sheet.getRange('B8:E8').merge().setFontSize(10).setFontColor('#b91c1c').setFontWeight('bold');
  sheet.getRange('B5:E8').setVerticalAlignment('middle').setWrap(true);
  for (var r = 5; r <= 8; r++) {
    sheet.setRowHeight(r, 32);
  }
}

function lockAndHideDatabaseSheets(ss) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  var keys = Object.keys(SHEET_CONFIGS_);
  for (var i = 0; i < keys.length; i++) {
    var cfg = SHEET_CONFIGS_[keys[i]];
    var sh = ss.getSheetByName(cfg.name);
    if (sh) {
      sh.hideSheet();
      var protections = sh.getProtections(SpreadsheetApp.ProtectionType.SHEET);
      if (protections.length === 0) {
        sh.protect().setDescription('MITCO Protected Database: ' + cfg.name).setWarningOnly(true);
      }
    }
  }
}

function setupDatabaseSheets(ss, forceReset) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  setupTabHDSD(ss);

  var seedData = buildSeedData_();
  var keys = Object.keys(SHEET_CONFIGS_);

  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    var cfg = SHEET_CONFIGS_[key];
    var sh = ss.getSheetByName(cfg.name);
    if (!sh) {
      sh = ss.insertSheet(cfg.name);
    }

    var needSeed = forceReset || sh.getLastRow() <= 1;
    if (needSeed) {
      sh.clearContents();
      var rows = [cfg.headers];
      var dataRows = seedData[key] || [];
      for (var j = 0; j < dataRows.length; j++) {
        rows.push(dataRows[j]);
      }
      sh.getRange(1, 1, rows.length, cfg.headers.length).setValues(rows);
      sh.getRange(1, 1, 1, cfg.headers.length).setFontWeight('bold').setBackground('#f1f5f9');
    }
    sh.hideSheet();
  }

  // Remove default Sheet1 if empty and other sheets exist
  var defaultSheet = ss.getSheetByName('Trang tính1') || ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }
}

function buildSeedData_() {
  return {
    users: [
      ['USER-100001', 'quanly', 'Quản Lý Hệ Thống', '1', true, JSON.stringify(['lao', 'cuakhau', 'cang', 'suachua', 'vattu', 'xang', 'ketoan', 'admin'])],
      ['USER-100002', 'hung', 'Nguyễn Văn Hùng', '123456', false, JSON.stringify(['lao'])],
      ['USER-100003', 'tuan', 'Trần Minh Tuấn', '123456', false, JSON.stringify(['cuakhau'])],
      ['USER-100004', 'nam', 'Lê Hoàng Nam', '123456', false, JSON.stringify(['cang'])],
      ['USER-100005', 'lan', 'Phạm Thị Lan', '123456', false, JSON.stringify(['suachua'])],
      ['USER-100006', 'minh', 'Vũ Quang Minh', '123456', false, JSON.stringify(['xang'])],
      ['USER-100007', 'ha', 'Đặng Thu Hà', '123456', false, JSON.stringify(['vattu'])],
      ['USER-100008', 'duc', 'Bùi Anh Đức', '123456', false, JSON.stringify(['xang'])],
      ['USER-100009', 'thao', 'Ngô Phương Thảo', '123456', false, JSON.stringify(['ketoan'])]
    ],
    vanChuyen: [
      ['VCHY-102938', '01/12/2026', '75C-08912', 'Nguyễn Văn Hùng', 'Xekong - Lao Bảo - Cảng Chân Mây', 'Than đá', 34.5, 34.4, 34.35, 1250000, 420000, 14427000, 'Hoàn tất', 'hung', 'Giao nhận đủ tại cảng'],
      ['VCHY-102939', '02/12/2026', '75C-09145', 'Lê Văn Bình', 'Salavan - La Lay - Cảng Tiên Sa', 'Quặng sắt', 36.2, 36.1, 0, 0, 450000, 16245000, 'Chờ cảng', 'hung', 'Đã qua cửa khẩu La Lay'],
      ['VCHY-102940', '03/12/2026', '75H-01234', 'Trần Quốc Bảo', 'Savannakhet - Lao Bảo - Chân Mây', 'Gỗ dăm', 31.8, 0, 0, 0, 390000, 12402000, 'Chờ cửa khẩu', 'hung', 'Xe đang di chuyển từ Lào'],
      ['VCHY-102941', '04/12/2026', '75C-08912', 'Nguyễn Văn Hùng', 'Xekong - La Lay - Cảng Vũng Áng', 'Than cám', 35.0, 34.95, 34.9, 1300000, 430000, 15007000, 'Hoàn tất', 'hung', 'Hoàn thành đúng tiến độ'],
      ['VCHY-102942', '04/12/2026', '75H-02567', 'Phan Văn Dũng', 'Champasak - Bờ Y - Quy Nhơn', 'Tinh bột sắn', 32.4, 32.3, 0, 0, 480000, 15504000, 'Chờ cảng', 'hung', 'Chờ hạ bãi']
    ],
    suaChua: [
      ['SUAC-100001', '01/12/2026', '75C-08912', 'Thay bố thắng cầu sau', 'Bộ bố thắng Hino', 2, 1450000, 2900000, 'Gara Hoàng Long', 'Hoàn tất', 'lan', 'Bảo dưỡng định kỳ'],
      ['SUAC-100002', '02/12/2026', '75C-09145', 'Sửa chữa hệ thống hơi phanh', 'Van chia hơi Wabco', 1, 2100000, 2100000, 'Gara Minh Phát', 'Hoàn tất', 'lan', 'Thay van mới'],
      ['SUAC-100003', '03/12/2026', '75H-01234', 'Thay nhíp lá sau bên phụ', 'Nhíp lá số 3', 2, 1850000, 3700000, 'Xưởng Cơ Khí MITCO', 'Đang xử lý', 'lan', 'Chờ kiểm tra lại bu-lông'],
      ['SUAC-100004', '04/12/2026', '75H-02567', 'Kiểm tra hệ thống điện cabin', 'Rơ-le tổng 24V', 1, 650000, 650000, 'Gara Hoàng Long', 'Hoàn tất', 'lan', 'Xử lý chạm dây']
    ],
    vatTuNhap: [
      ['VTNH-200001', '01/12/2026', 'VT-001', 'Bố thắng trước/sau Howo', 'Bộ', 20, 1350000, 27000000, 'Công ty Phụ Tùng Miền Trung', 'ha', 'Nhập kho đầu tháng'],
      ['VTNH-200002', '02/12/2026', 'VT-002', 'Lọc dầu động cơ LF9009', 'Cái', 30, 320000, 9600000, 'Đại lý Fleetguard Đà Nẵng', 'ha', 'Hàng chính hãng'],
      ['VTNH-200003', '03/12/2026', 'VT-003', 'Lọc gió kép A5500', 'Bộ', 15, 580000, 8700000, 'Công ty Phụ Tùng Miền Trung', 'ha', 'Dự phòng đội xe']
    ],
    vatTuXuat: [
      ['VTXU-210001', '02/12/2026', 'VT-001', 'Bố thắng trước/sau Howo', 'Bộ', 2, 1350000, 2700000, '75C-08912', 'Nguyễn Văn Hùng', 'ha', 'Thay thế định kỳ'],
      ['VTXU-210002', '03/12/2026', 'VT-002', 'Lọc dầu động cơ LF9009', 'Cái', 2, 320000, 640000, '75C-09145', 'Lê Văn Bình', 'ha', 'Thay nhớt kèm lọc']
    ],
    lopNhap: [
      ['LPNH-300001', '01/12/2026', 'LP-12R22.5', 'Lốp bố thép 12R22.5 Double Coin', 'DC-2026-001..010', 10, 5600000, 56000000, 'Nhà phân phối Lốp Á Châu', 'ha', 'Nhập lô 10 vỏ'],
      ['LPNH-300002', '03/12/2026', 'LP-1100R20', 'Lốp 11.00R20 Casumina', 'CSM-2026-101..106', 6, 4800000, 28800000, 'Đại lý Lốp Huế', 'ha', 'Dự phòng mooc']
    ],
    lopXuat: [
      ['LPXU-310001', '02/12/2026', 'LP-12R22.5', 'Lốp bố thép 12R22.5 Double Coin', 'DC-2026-001', '75C-08912', 'Trục lái trái', 148200, 1, 5600000, 5600000, 'ha', 'Thay lốp mòn'],
      ['LPXU-310002', '04/12/2026', 'LP-1100R20', 'Lốp 11.00R20 Casumina', 'CSM-2026-101', '75H-01234', 'Mooc trục 2 phải', 112500, 1, 4800000, 4800000, 'ha', 'Nổ lốp dọc tuyến']
    ],
    nhot: [
      ['NHOT-400001', '01/12/2026', 'Nhập', 'Nhớt động cơ Shell Rimula R4 X 15W-40', 'Lít', 418, 92000, 38456000, 'NPP Dầu Nhớt Miền Trung', 0, 'ha', 'Nhập 2 phuy 209L'],
      ['NHOT-400002', '03/12/2026', 'Xuất', 'Nhớt động cơ Shell Rimula R4 X 15W-40', 'Lít', 38, 92000, 3496000, '75C-09145', 165400, 'ha', 'Thay nhớt định kỳ 10.000km']
    ],
    thuHoiNhap: [
      ['THNH-500001', '02/12/2026', 'Lốp cũ hỏng 12R22.5', 'Cái', 2, '75C-08912', 'Hỏng bố, không vá được', 'Nguyễn Văn Hùng', 'ha', 'Lưu kho phế liệu'],
      ['THNH-500002', '03/12/2026', 'Nhíp gãy & sắt vụn', 'Kg', 85, '75H-01234', 'Phế liệu thép', 'Trần Quốc Bảo', 'ha', 'Thu hồi từ xưởng']
    ],
    thuHoiBan: [
      ['THBA-510001', '04/12/2026', 'Lốp cũ hỏng 12R22.5', 'Cái', 4, 350000, 1400000, 'Cơ sở thu mua Tân Tiến', 'ha', 'Thanh lý đợt 1']
    ],
    xangDau: [
      ['XANG-600001', '01/12/2026', '75C-08912', 'Nguyễn Văn Hùng', 'Trạm Petrolimex Lao Bảo (DO 0.05S)', 280, 20850, 5838000, 148500, 147720, 36, -0.8, 'minh', 'Tiết kiệm nhiên liệu'],
      ['XANG-600002', '02/12/2026', '75C-09145', 'Lê Văn Bình', 'Bồn nội bộ MITCO (DO 0.05S)', 310, 20500, 6355000, 165400, 164600, 36, 22.0, 'duc', 'Cảnh báo vượt định mức đèo dốc'],
      ['XANG-600003', '03/12/2026', '75H-01234', 'Trần Quốc Bảo', 'Trạm PVOIL Cam Lộ (DO 0.05S)', 245, 20850, 5108250, 112500, 111800, 35, 0.0, 'minh', 'Đạt chuẩn định mức']
    ],
    dinhMucXe: [
      ['DMXE-700001', '75C-08912', 36, 39, 'Nguyễn Văn Hùng', 'Đầu kéo Howo A7', 'Tuyến đèo Lào - Cảng'],
      ['DMXE-700002', '75C-09145', 36, 39, 'Lê Văn Bình', 'Đầu kéo Hino 700', 'Tuyến La Lay - Tiên Sa'],
      ['DMXE-700003', '75H-01234', 35, 38, 'Trần Quốc Bảo', 'Đầu kéo Chenglong H7', 'Tuyến Lao Bảo - Chân Mây'],
      ['DMXE-700004', '75H-02567', 34, 37, 'Phan Văn Dũng', 'Đầu kéo Dongfeng', 'Tuyến Bờ Y - Quy Nhơn']
    ],
    danhMuc: [
      ['DMUC-800001', 'Tuyến Đường', 'Xekong - Lao Bảo - Cảng Chân Mây', 'TD-01', 'Chuyến', 420000, 'Đơn giá theo tấn', 'Hoạt động'],
      ['DMUC-800002', 'Tuyến Đường', 'Salavan - La Lay - Cảng Tiên Sa', 'TD-02', 'Chuyến', 450000, 'Đơn giá theo tấn', 'Hoạt động'],
      ['DMUC-800003', 'Vật Tư', 'Bố thắng trước/sau Howo', 'VT-001', 'Bộ', 1350000, 'Kho vật tư chính', 'Hoạt động'],
      ['DMUC-800004', 'Vật Tư', 'Lọc dầu động cơ LF9009', 'VT-002', 'Cái', 320000, 'Kho vật tư chính', 'Hoạt động'],
      ['DMUC-800005', 'Lốp Xe', 'Lốp bố thép 12R22.5 Double Coin', 'LP-12R22.5', 'Cái', 5600000, 'Kho lốp', 'Hoạt động']
    ],
    caiDat: [
      ['CDAT-900001', 'companyName', 'CÔNG TY VẬN TẢI & KHO MITCO', 'Tên đơn vị hiển thị trên phiếu in'],
      ['CDAT-900002', 'hotline', '0905 123 456', 'Số điện thoại điều vận 24/7'],
      ['CDAT-900003', 'address', 'KCN Phú Bài, Hương Thủy, Thừa Thiên Huế', 'Địa chỉ bãi xe và kho vật tư'],
      ['CDAT-900004', 'fuelPriceDefault', '20850', 'Đơn giá dầu DO mặc định (VND/lít)']
    ]
  };
}

// ============================================================================
// 3. HELPERS & DUAL HEADER MAPPING
// ============================================================================

function genId_(prefix) {
  var num = Math.floor(100000 + Math.random() * 900000);
  return prefix + '-' + num;
}

function formatDateVN_(val) {
  if (!val) {
    val = new Date();
  }
  if (val instanceof Date) {
    var d = ('0' + val.getDate()).slice(-2);
    var m = ('0' + (val.getMonth() + 1)).slice(-2);
    var y = val.getFullYear();
    return d + '/' + m + '/' + y;
  }
  var s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    var p = s.split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }
  return s;
}

function parseNum_(v) {
  if (typeof v === 'number') return isNaN(v) ? 0 : v;
  if (!v) return 0;
  var n = Number(String(v).replace(/,/g, '').trim());
  return isNaN(n) ? 0 : n;
}

function parsePerms_(val) {
  if (Array.isArray(val)) return val;
  if (!val) return [];
  var s = String(val).trim();
  if (s.charAt(0) === '[') {
    try {
      var arr = JSON.parse(s);
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }
  return s.split(',').map(function(x) { return x.trim(); }).filter(Boolean);
}

function readSheetMapped_(ss, sheetKey, excludeFields) {
  var cfg = SHEET_CONFIGS_[sheetKey];
  if (!cfg) return [];
  var sh = ss.getSheetByName(cfg.name);
  if (!sh || sh.getLastRow() <= 1) return [];

  var values = sh.getDataRange().getValues();
  var headers = values[0];
  var out = [];

  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    if (!row[0] && !row[1]) continue;
    var obj = {};
    for (var c = 0; c < cfg.keys.length; c++) {
      var camel = cfg.keys[c];
      if (excludeFields && excludeFields.indexOf(camel) !== -1) continue;

      var val = row[c];
      if (val instanceof Date) {
        val = formatDateVN_(val);
      }
      if (camel === 'perms') {
        val = parsePerms_(val);
      } else if (camel === 'isAdmin') {
        val = (val === true || String(val).toLowerCase() === 'true');
      }

      // Dual Header Mapping: both camelCase and Vietnamese header key
      obj[camel] = val;
      var vnHeader = headers[c] || cfg.headers[c];
      if (vnHeader) {
        obj[vnHeader] = val;
      }
    }
    out.push(obj);
  }
  return out;
}

function checkPerm_(auth, permKey) {
  if (!auth || (!auth.id && !auth.userId && !auth.username)) {
    return { ok: false, error: 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.' };
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_CONFIGS_.users.name);
  if (!sh || sh.getLastRow() <= 1) {
    return { ok: false, error: 'Hệ thống chưa có dữ liệu người dùng.' };
  }

  var rows = sh.getDataRange().getValues();
  var targetId = auth.id || auth.userId || '';
  var targetUser = String(auth.username || '').toLowerCase();
  var found = null;

  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if ((targetId && String(r[0]) === String(targetId)) ||
        (targetUser && String(r[1]).toLowerCase() === targetUser)) {
      found = {
        id: String(r[0]),
        username: String(r[1]),
        fullName: String(r[2]),
        isAdmin: (r[4] === true || String(r[4]).toLowerCase() === 'true'),
        perms: parsePerms_(r[5])
      };
      break;
    }
  }

  if (!found) {
    return { ok: false, error: 'Tài khoản không tồn tại trong hệ thống.' };
  }
  if (found.isAdmin || found.perms.indexOf('admin') !== -1) {
    return { ok: true, user: found };
  }
  if (permKey === 'any' || found.perms.indexOf(permKey) !== -1) {
    return { ok: true, user: found };
  }
  return { ok: false, error: 'Bạn không có quyền "' + permKey + '" để thực hiện thao tác này.' };
}

function appendMappedRow_(sheetKey, rowArray) {
  var cfg = SHEET_CONFIGS_[sheetKey];
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(cfg.name);
  if (!sh) {
    setupDatabaseSheets(ss, false);
    sh = ss.getSheetByName(cfg.name);
  }
  sh.appendRow(rowArray);
}

function updateRowById_(sheetKey, id, updaterFn) {
  var cfg = SHEET_CONFIGS_[sheetKey];
  if (!cfg) return { ok: false, error: 'Bảng dữ liệu không hợp lệ: ' + sheetKey };
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(cfg.name);
  if (!sh || sh.getLastRow() <= 1) return { ok: false, error: 'Không tìm thấy dữ liệu.' };

  var data = sh.getDataRange().getValues();
  for (var r = 1; r < data.length; r++) {
    if (String(data[r][0]) === String(id)) {
      var updatedRow = updaterFn(data[r], cfg);
      sh.getRange(r + 1, 1, 1, cfg.headers.length).setValues([updatedRow]);
      return { ok: true, row: updatedRow };
    }
  }
  return { ok: false, error: 'Không tìm thấy bản ghi có mã ' + id };
}

// ============================================================================
// 4. INITIAL DATA & AUTHENTICATION RPCs
// ============================================================================

function getInitialData() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var shUsers = ss.getSheetByName(SHEET_CONFIGS_.users.name);
  var shVC = ss.getSheetByName(SHEET_CONFIGS_.vanChuyen.name);

  if (!shUsers || shUsers.getLastRow() <= 1 || !shVC || shVC.getLastRow() <= 1) {
    setupDatabaseSheets(ss, false);
  }

  return {
    ok: true,
    data: {
      users: readSheetMapped_(ss, 'users', ['password']),
      vanChuyen: readSheetMapped_(ss, 'vanChuyen'),
      suaChua: readSheetMapped_(ss, 'suaChua'),
      vatTuNhap: readSheetMapped_(ss, 'vatTuNhap'),
      vatTuXuat: readSheetMapped_(ss, 'vatTuXuat'),
      lopNhap: readSheetMapped_(ss, 'lopNhap'),
      lopXuat: readSheetMapped_(ss, 'lopXuat'),
      nhot: readSheetMapped_(ss, 'nhot'),
      thuHoiNhap: readSheetMapped_(ss, 'thuHoiNhap'),
      thuHoiBan: readSheetMapped_(ss, 'thuHoiBan'),
      xangDau: readSheetMapped_(ss, 'xangDau'),
      dinhMucXe: readSheetMapped_(ss, 'dinhMucXe'),
      danhMuc: readSheetMapped_(ss, 'danhMuc'),
      caiDat: readSheetMapped_(ss, 'caiDat')
    }
  };
}

function apiLogin(username, password) {
  var u = String(username || '').trim().toLowerCase();
  var p = String(password || '').trim();
  if (!u || !p) {
    return { ok: false, error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' };
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_CONFIGS_.users.name);
  if (!sh || sh.getLastRow() <= 1) {
    setupDatabaseSheets(ss, false);
    sh = ss.getSheetByName(SHEET_CONFIGS_.users.name);
  }

  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var row = rows[i];
    if (String(row[1]).trim().toLowerCase() === u && String(row[3]).trim() === p) {
      return {
        ok: true,
        user: {
          id: String(row[0]),
          username: String(row[1]),
          fullName: String(row[2]),
          isAdmin: (row[4] === true || String(row[4]).toLowerCase() === 'true'),
          perms: parsePerms_(row[5])
        }
      };
    }
  }
  return { ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu.' };
}

// ============================================================================
// 5. WRITE RPCs (LOCKED & PERMISSION-CHECKED)
// ============================================================================

function apiSaveVanChuyen(auth, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var perm = checkPerm_(auth, 'lao');
    if (!perm.ok) return perm;

    var p = payload || {};
    var id = p.id || genId_('VCHY');
    var dateStr = formatDateVN_(p.date || p['Ngày']);
    var plate = String(p.plate || p['Biển Số'] || '').trim().toUpperCase();
    var driver = String(p.driver || p['Tài Xế'] || '').trim();
    var route = String(p.route || p['Tuyến Đường'] || '').trim();
    var cargo = String(p.cargo || p['Hàng Hóa'] || '').trim();
    var laoW = parseNum_(p.laoWeight !== undefined ? p.laoWeight : p['Trọng Lượng Lào (tấn)']);
    var ckW = parseNum_(p.ckWeight !== undefined ? p.ckWeight : p['Trọng Lượng Cửa Khẩu (tấn)']);
    var cangW = parseNum_(p.cangWeight !== undefined ? p.cangWeight : p['Trọng Lượng Cảng (tấn)']);
    var cangFee = parseNum_(p.cangFee !== undefined ? p.cangFee : p['Phí Thanh Toán Cảng']);
    var unitPrice = parseNum_(p.unitPrice !== undefined ? p.unitPrice : p['Đơn Giá']);
    var baseWeight = cangW > 0 ? cangW : (ckW > 0 ? ckW : laoW);
    var totalAmount = parseNum_(p.totalAmount) || Math.round(baseWeight * unitPrice);
    var status = String(p.status || p['Trạng Thái'] || (cangW > 0 ? 'Hoàn tất' : (ckW > 0 ? 'Chờ cảng' : 'Chờ cửa khẩu')));
    var note = String(p.note || p['Ghi Chú'] || '').trim();

    var row = [id, dateStr, plate, driver, route, cargo, laoW, ckW, cangW, cangFee, unitPrice, totalAmount, status, perm.user.username, note];

    if (p.id) {
      var upd = updateRowById_('vanChuyen', p.id, function() { return row; });
      if (upd.ok) return { ok: true, id: id };
    }
    appendMappedRow_('vanChuyen', row);
    return { ok: true, id: id };
  } finally {
    lock.releaseLock();
  }
}

function apiConfirmCuaKhau(auth, id, ckTk) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var perm = checkPerm_(auth, 'cuakhau');
    if (!perm.ok) return perm;

    var rowId = id;
    var weightVal = ckTk;
    if (id && typeof id === 'object') {
      rowId = id.id;
      weightVal = id.ckTk !== undefined ? id.ckTk : (id.ckTrongLuong !== undefined ? id.ckTrongLuong : ckTk);
    }
    var weight = parseNum_(weightVal);
    return updateRowById_('vanChuyen', rowId, function(row) {
      row[7] = weight;
      var unitPrice = parseNum_(row[10]);
      if (unitPrice > 0 && weight > 0 && parseNum_(row[8]) === 0) {
        row[11] = Math.round(weight * unitPrice);
      }
      if (parseNum_(row[8]) === 0) {
        row[12] = 'Chờ cảng';
      }
      return row;
    });
  } finally {
    lock.releaseLock();
  }
}

function apiConfirmCang(auth, id, cangTk, cangPt) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var perm = checkPerm_(auth, 'cang');
    if (!perm.ok) return perm;

    var rowId = id;
    var weightVal = cangTk;
    var feeVal = cangPt;
    if (id && typeof id === 'object') {
      rowId = id.id;
      weightVal = id.cangTrongLuong !== undefined ? id.cangTrongLuong : (id.cangTk !== undefined ? id.cangTk : cangTk);
      feeVal = id.cangPt !== undefined ? id.cangPt : (id.cangFee !== undefined ? id.cangFee : cangPt);
    }
    var weight = parseNum_(weightVal);
    var fee = parseNum_(feeVal);
    return updateRowById_('vanChuyen', rowId, function(row) {
      row[8] = weight;
      row[9] = fee;
      var unitPrice = parseNum_(row[10]);
      if (unitPrice > 0 && weight > 0) {
        row[11] = Math.round(weight * unitPrice);
      }
      row[12] = 'Hoàn tất';
      return row;
    });
  } finally {
    lock.releaseLock();
  }
}

function apiSaveSuaChua(auth, items) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var perm = checkPerm_(auth, 'suachua');
    if (!perm.ok) return perm;

    var list = Array.isArray(items) ? items : [items];
    var createdIds = [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i] || {};
      var id = p.id || genId_('SUAC');
      var dateStr = formatDateVN_(p.date || p['Ngày']);
      var plate = String(p.plate || p['Biển Số'] || '').trim().toUpperCase();
      var itemName = String(p.itemName || p['Hạng Mục Sửa Chữa'] || '').trim();
      var material = String(p.material || p['Vật Tư Sử Dụng'] || '').trim();
      var qty = parseNum_(p.qty || p['Số Lượng'] || 1);
      var unitPrice = parseNum_(p.unitPrice || p['Đơn Giá']);
      var totalAmount = parseNum_(p.totalAmount) || Math.round(qty * unitPrice);
      var vendor = String(p.vendor || p['Nhà Cung Cấp / Xưởng'] || '').trim();
      var status = String(p.status || p['Trạng Thái'] || 'Hoàn tất');
      var note = String(p.note || p['Ghi Chú'] || '').trim();

      var row = [id, dateStr, plate, itemName, material, qty, unitPrice, totalAmount, vendor, status, perm.user.username, note];
      if (p.id) {
        var upd = updateRowById_('suaChua', p.id, function() { return row; });
        if (!upd.ok) appendMappedRow_('suaChua', row);
      } else {
        appendMappedRow_('suaChua', row);
      }
      createdIds.push(id);
    }
    return { ok: true, ids: createdIds };
  } finally {
    lock.releaseLock();
  }
}

function apiSaveVatTu(auth, type, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var perm = checkPerm_(auth, 'vattu');
    if (!perm.ok) return perm;

    var p = payload || {};
    var dateStr = formatDateVN_(p.date || p['Ngày']);
    var qty = parseNum_(p.qty || p['Số Lượng'] || 1);
    var unitPrice = parseNum_(p.unitPrice || p['Đơn Giá']);
    var totalAmount = parseNum_(p.totalAmount) || Math.round(qty * unitPrice);
    var note = String(p.note || p['Ghi Chú'] || '').trim();
    var id = '';

    if (type === 'nhap') {
      id = p.id || genId_('VTNH');
      appendMappedRow_('vatTuNhap', [
        id, dateStr,
        String(p.itemCode || ''), String(p.itemName || ''), String(p.unit || 'Cái'),
        qty, unitPrice, totalAmount,
        String(p.supplier || ''), perm.user.username, note
      ]);
    } else if (type === 'xuat') {
      id = p.id || genId_('VTXU');
      appendMappedRow_('vatTuXuat', [
        id, dateStr,
        String(p.itemCode || ''), String(p.itemName || ''), String(p.unit || 'Cái'),
        qty, unitPrice, totalAmount,
        String(p.plate || '').toUpperCase(), String(p.receiver || ''), perm.user.username, note
      ]);
    } else if (type === 'nlop') {
      id = p.id || genId_('LPNH');
      appendMappedRow_('lopNhap', [
        id, dateStr,
        String(p.tireCode || ''), String(p.tireSpec || ''), String(p.serial || ''),
        qty, unitPrice, totalAmount,
        String(p.supplier || ''), perm.user.username, note
      ]);
    } else if (type === 'lop') {
      id = p.id || genId_('LPXU');
      appendMappedRow_('lopXuat', [
        id, dateStr,
        String(p.tireCode || ''), String(p.tireSpec || ''), String(p.serial || ''),
        String(p.plate || '').toUpperCase(), String(p.position || ''), parseNum_(p.odometer),
        qty, unitPrice, totalAmount, perm.user.username, note
      ]);
    } else if (type === 'nnhot' || type === 'nhot') {
      id = p.id || genId_('NHOT');
      var txType = type === 'nnhot' ? 'Nhập' : 'Xuất';
      appendMappedRow_('nhot', [
        id, dateStr, txType,
        String(p.oilName || ''), String(p.unit || 'Lít'),
        qty, unitPrice, totalAmount,
        String(p.target || p.plate || p.supplier || ''), parseNum_(p.odometer),
        perm.user.username, note
      ]);
    } else if (type === 'thu') {
      id = p.id || genId_('THNH');
      appendMappedRow_('thuHoiNhap', [
        id, dateStr,
        String(p.itemName || ''), String(p.unit || 'Cái'),
        qty, String(p.source || p.plate || ''), String(p.condition || 'Thu hồi'),
        String(p.deliverer || ''), perm.user.username, note
      ]);
    } else if (type === 'ban') {
      id = p.id || genId_('THBA');
      appendMappedRow_('thuHoiBan', [
        id, dateStr,
        String(p.itemName || ''), String(p.unit || 'Cái'),
        qty, unitPrice, totalAmount,
        String(p.buyer || ''), perm.user.username, note
      ]);
    } else {
      return { ok: false, error: 'Loại giao dịch kho không hợp lệ: ' + type };
    }

    return { ok: true, id: id };
  } finally {
    lock.releaseLock();
  }
}

function apiSaveXangDau(auth, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var perm = checkPerm_(auth, 'xang');
    if (!perm.ok) return perm;

    var p = payload || {};
    var id = p.id || genId_('XANG');
    var dateStr = formatDateVN_(p.date || p['Ngày']);
    var plate = String(p.plate || '').trim().toUpperCase();
    var driver = String(p.driver || '').trim();
    var station = String(p.station || '').trim();
    var liters = parseNum_(p.liters);
    var unitPrice = parseNum_(p.unitPrice);
    var totalAmount = parseNum_(p.totalAmount) || Math.round(liters * unitPrice);
    var kmCurrent = parseNum_(p.kmCurrent);
    var kmPrev = parseNum_(p.kmPrev);
    var norm = parseNum_(p.norm);

    if (norm === 0 && plate) {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      var dmList = readSheetMapped_(ss, 'dinhMucXe');
      for (var i = 0; i < dmList.length; i++) {
        if (String(dmList[i].plate).toUpperCase() === plate) {
          norm = parseNum_(dmList[i].norm);
          break;
        }
      }
    }

    var diff = parseNum_(p.diff);
    if (diff === 0 && kmCurrent > kmPrev && norm > 0) {
      var expected = ((kmCurrent - kmPrev) / 100) * norm;
      diff = Math.round((liters - expected) * 10) / 10;
    }

    var row = [
      id, dateStr, plate, driver, station,
      liters, unitPrice, totalAmount,
      kmCurrent, kmPrev, norm, diff,
      perm.user.username, String(p.note || '').trim()
    ];

    if (p.id) {
      var upd = updateRowById_('xangDau', p.id, function() { return row; });
      if (upd.ok) return { ok: true, id: id };
    }
    appendMappedRow_('xangDau', row);
    return { ok: true, id: id };
  } finally {
    lock.releaseLock();
  }
}

function apiSaveDinhMuc(auth, plate, dm, mx, chu) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var perm = checkPerm_(auth, 'xang');
    if (!perm.ok) return perm;

    var cleanPlate = String(plate || '').trim().toUpperCase();
    if (!cleanPlate) return { ok: false, error: 'Biển số xe không được để trống.' };

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(SHEET_CONFIGS_.dinhMucXe.name);
    if (!sh) {
      setupDatabaseSheets(ss, false);
      sh = ss.getSheetByName(SHEET_CONFIGS_.dinhMucXe.name);
    }

    var rows = sh.getDataRange().getValues();
    var normVal = parseNum_(dm);
    var alertVal = parseNum_(mx);
    var ownerVal = String(chu || '').trim();

    for (var i = 1; i < rows.length; i++) {
      if (String(rows[i][1]).trim().toUpperCase() === cleanPlate) {
        rows[i][2] = normVal;
        rows[i][3] = alertVal;
        rows[i][4] = ownerVal;
        sh.getRange(i + 1, 1, 1, SHEET_CONFIGS_.dinhMucXe.headers.length).setValues([rows[i]]);
        return { ok: true, id: String(rows[i][0]) };
      }
    }

    var newId = genId_('DMXE');
    sh.appendRow([newId, cleanPlate, normVal, alertVal, ownerVal, 'Đầu kéo', '']);
    return { ok: true, id: newId };
  } finally {
    lock.releaseLock();
  }
}

function apiUpdatePerms(auth, targetUserId, perms) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var perm = checkPerm_(auth, 'admin');
    if (!perm.ok) return perm;

    var cleanPerms = Array.isArray(perms) ? perms : parsePerms_(perms);
    return updateRowById_('users', targetUserId, function(row) {
      row[5] = JSON.stringify(cleanPerms);
      row[4] = (cleanPerms.indexOf('admin') !== -1);
      return row;
    });
  } finally {
    lock.releaseLock();
  }
}

function apiSaveCatalog(auth, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var perm = checkPerm_(auth, 'admin');
    if (!perm.ok) {
      perm = checkPerm_(auth, 'vattu');
      if (!perm.ok) return perm;
    }

    var p = payload || {};
    var id = p.id || genId_('DMUC');
    var row = [
      id,
      String(p.category || 'Vật Tư').trim(),
      String(p.name || '').trim(),
      String(p.refCode || '').trim(),
      String(p.unit || 'Cái').trim(),
      parseNum_(p.unitPrice),
      String(p.note || '').trim(),
      String(p.status || 'Hoạt động').trim()
    ];

    if (p.id) {
      var upd = updateRowById_('danhMuc', p.id, function() { return row; });
      if (upd.ok) return { ok: true, id: id };
    }
    appendMappedRow_('danhMuc', row);
    return { ok: true, id: id };
  } finally {
    lock.releaseLock();
  }
}

function apiSaveSettings(auth, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var perm = checkPerm_(auth, 'admin');
    if (!perm.ok) return perm;

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(SHEET_CONFIGS_.caiDat.name);
    if (!sh) {
      setupDatabaseSheets(ss, false);
      sh = ss.getSheetByName(SHEET_CONFIGS_.caiDat.name);
    }

    var p = payload || {};
    var rows = sh.getDataRange().getValues();
    var keysToSave = Object.keys(p);

    for (var k = 0; k < keysToSave.length; k++) {
      var keyName = keysToSave[k];
      var val = String(p[keyName] !== undefined ? p[keyName] : '');
      var found = false;
      for (var r = 1; r < rows.length; r++) {
        if (String(rows[r][1]) === keyName) {
          sh.getRange(r + 1, 3).setValue(val);
          found = true;
          break;
        }
      }
      if (!found) {
        sh.appendRow([genId_('CDAT'), keyName, val, '']);
      }
    }
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function resolveSheetKey_(nameOrKey) {
  if (!nameOrKey) return '';
  if (SHEET_CONFIGS_[nameOrKey]) return nameOrKey;
  var target = String(nameOrKey).trim();
  for (var k in SHEET_CONFIGS_) {
    if (SHEET_CONFIGS_[k].name === target || k.toLowerCase() === target.toLowerCase()) {
      return k;
    }
  }
  return target;
}

function normalizeRowPayload_(sheetKey, p) {
  var out = Object.assign({}, p || {});
  if (sheetKey === 'vanChuyen') {
    if (out.route === undefined && (out.laoKho !== undefined || out.noiBoc !== undefined)) {
      out.route = out.laoKho !== undefined ? out.laoKho : out.noiBoc;
    }
    if (out.cargo === undefined && (out.laoHang !== undefined || out.loaiHang !== undefined)) {
      out.cargo = out.laoHang !== undefined ? out.laoHang : out.loaiHang;
    }
    if (out.laoWeight === undefined && out.laoTrongLuong !== undefined) {
      out.laoWeight = out.laoTrongLuong;
    }
    if (out.ckWeight === undefined && (out.ckTrongLuong !== undefined || out.ckTk !== undefined)) {
      out.ckWeight = out.ckTrongLuong !== undefined ? out.ckTrongLuong : out.ckTk;
    }
    if (out.cangWeight === undefined && out.cangTrongLuong !== undefined) {
      out.cangWeight = out.cangTrongLuong;
    }
    if (out.cangFee === undefined && out.cangPt !== undefined) {
      out.cangFee = out.cangPt;
    }
    if (!out.status) {
      var cw = parseNum_(out.cangWeight);
      var kw = parseNum_(out.ckWeight);
      out.status = cw > 0 ? 'Hoàn tất' : (kw > 0 ? 'Chờ cảng' : 'Chờ cửa khẩu');
    }
  }
  return out;
}

var SHEET_PERM_MAP_ = {
  vanChuyen: 'lao',
  suaChua: 'suachua',
  vatTuNhap: 'vattu',
  vatTuXuat: 'vattu',
  lopNhap: 'vattu',
  lopXuat: 'vattu',
  nhot: 'vattu',
  thuHoiNhap: 'vattu',
  thuHoiBan: 'vattu',
  xangDau: 'xang',
  dinhMucXe: 'admin',
  danhMuc: 'admin'
};

function apiAddRow(auth, sheetKey, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var rawKey = sheetKey;
    var rawPayload = payload;
    if (sheetKey && typeof sheetKey === 'object') {
      rawKey = sheetKey.sheet || sheetKey.sheetKey || '';
      rawPayload = sheetKey.row || sheetKey.payload || sheetKey;
    }
    var resolvedKey = resolveSheetKey_(rawKey);
    var requiredPerm = SHEET_PERM_MAP_[resolvedKey] || 'admin';
    var perm = checkPerm_(auth, requiredPerm);
    if (!perm.ok) return perm;

    var cfg = SHEET_CONFIGS_[resolvedKey];
    if (!cfg) return { ok: false, error: 'Bảng dữ liệu không hợp lệ: ' + rawKey };
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(cfg.name);
    if (!sh) return { ok: false, error: 'Không tìm thấy sheet: ' + cfg.name };

    var p = normalizeRowPayload_(resolvedKey, rawPayload);
    var row = [];
    for (var c = 0; c < cfg.keys.length; c++) {
      var k = cfg.keys[c];
      var h = cfg.headers[c];
      if (c === 0 && !p[k]) {
        row.push(genId_(resolvedKey.slice(0, 4).toUpperCase()));
      } else if (p[k] !== undefined) {
        row.push(p[k]);
      } else if (p[h] !== undefined) {
        row.push(p[h]);
      } else {
        row.push('');
      }
    }
    sh.appendRow(row);
    return { ok: true, id: row[0] };
  } finally {
    lock.releaseLock();
  }
}

function apiUpdateRow(auth, sheetKey, id, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var rawKey = sheetKey;
    var rowId = id;
    var rawPayload = payload;
    if (sheetKey && typeof sheetKey === 'object') {
      rawKey = sheetKey.sheet || sheetKey.sheetKey || '';
      rowId = sheetKey.id;
      rawPayload = sheetKey.row || sheetKey.payload || sheetKey;
    }
    var resolvedKey = resolveSheetKey_(rawKey);
    var requiredPerm = SHEET_PERM_MAP_[resolvedKey] || 'admin';
    var perm = checkPerm_(auth, 'admin');
    if (!perm.ok) perm = checkPerm_(auth, 'ketoan');
    if (!perm.ok && requiredPerm !== 'admin') perm = checkPerm_(auth, requiredPerm);
    if (!perm.ok) return perm;

    var p = normalizeRowPayload_(resolvedKey, rawPayload);
    return updateRowById_(resolvedKey, rowId, function(row, cfg) {
      for (var c = 1; c < cfg.keys.length; c++) {
        var k = cfg.keys[c];
        var h = cfg.headers[c];
        if (p[k] !== undefined) {
          row[c] = p[k];
        } else if (p[h] !== undefined) {
          row[c] = p[h];
        }
      }
      return row;
    });
  } finally {
    lock.releaseLock();
  }
}

function apiDeleteRow(auth, sheetKey, id) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var rawKey = sheetKey;
    var rowId = id;
    if (sheetKey && typeof sheetKey === 'object') {
      rawKey = sheetKey.sheet || sheetKey.sheetKey || '';
      rowId = sheetKey.id;
    }
    var resolvedKey = resolveSheetKey_(rawKey);
    var perm = checkPerm_(auth, 'admin');
    if (!perm.ok) return perm;

    var cfg = SHEET_CONFIGS_[resolvedKey];
    if (!cfg) return { ok: false, error: 'Bảng dữ liệu không hợp lệ: ' + rawKey };
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(cfg.name);
    if (!sh || sh.getLastRow() <= 1) return { ok: false, error: 'Không tìm thấy dữ liệu.' };

    var data = sh.getDataRange().getValues();
    for (var r = 1; r < data.length; r++) {
      if (String(data[r][0]) === String(rowId)) {
        sh.deleteRow(r + 1);
        return { ok: true, id: rowId };
      }
    }
    return { ok: false, error: 'Không tìm thấy bản ghi có mã ' + rowId };
  } finally {
    lock.releaseLock();
  }
}

function apiResetSeedData(auth) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var perm = checkPerm_(auth, 'admin');
    if (!perm.ok) return perm;

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    setupDatabaseSheets(ss, true);
    return getInitialData();
  } finally {
    lock.releaseLock();
  }
}
