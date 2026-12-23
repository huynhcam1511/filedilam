/**
 * ============================================================================
 * FILE ĐI LÀM — KẾ HOẠCH HỌC TẬP ĐẠI HỌC, SĂN HỌC BỔNG & TÍNH GPA CHUẨN
 * Dòng sản phẩm: Google Sheets Thuần (Không cần cấp quyền Apps Script khi /copy)
 * ============================================================================
 * Hướng dẫn chạy khai sinh file mẫu (Chỉ chạy 1 lần trên bản Dev):
 *   1. Mở Google Sheet trống -> Tiện ích mở rộng -> Apps Script.
 *   2. Dán toàn bộ code này vào Code.gs -> Lưu.
 *   3. Chạy hàm `buildKeHoachHocTapDaiHoc()` và cấp quyền.
 *   4. Sau khi dựng xong 4 tab hoàn chỉnh, xóa code hoặc dùng bản Sheet sạch lấy link /copy.
 */

var FDL_PALETTE = {
  MINT_PRIMARY: '#B91C1C',   // Đỏ TDTU (Accent chính)
  MINT_DARK: '#0F2942',      // Xanh Navy Đậm TDTU (Banner & Header chính)
  MINT_LIGHT: '#EFF6FF',     // Xanh Navy rất nhạt (Sub-banner)
  MINT_BORDER: '#BFDBFE',    // Viền xanh dịu
  SLATE_DARK: '#0F172A',
  SLATE_TEXT: '#334155',
  SLATE_MUTED: '#64748B',
  FORMULA_BG: '#F8FAFC',
  INPUT_BG: '#FFFFFF',
  HEADER_BG: '#1E3A8A',      // Xanh Navy TDTU cho tiêu đề bảng
  HEADER_TEXT: '#FFFFFF',
  SUBHEADER_BG: '#DBEAFE',   // Xanh nhạt cho header cột
  BORDER: '#CBD5E1',
  WARN_BG: '#FEF2F2',
  WARN_TEXT: '#B91C1C',
  OK_BG: '#ECFDF5',
  OK_TEXT: '#047857',
  AMBER_BG: '#FFFBEB',
  AMBER_TEXT: '#B45309'
};

/**
 * Hàm chính dựng toàn bộ Workbook lên Google Sheet đang mở (Bản Dev).
 */
function buildKeHoachHocTapDaiHoc() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  buildWorkbookOnSpreadsheet_(ss);
}

/**
 * TẠO BẢN SẠCH 100% KHÔNG DÍNH APPS SCRIPT ĐỂ BÁN KHÁCH (/copy không hiện cảnh báo vàng).
 * Chạy hàm này -> Xem link file mới trong "Nhật ký thực thi" -> Mở file đó lấy link /copy!
 */
function createCleanSheetForSale() {
  var cleanSs = SpreadsheetApp.create('KẾ HOẠCH HỌC TẬP ĐẠI HỌC, TÍNH GPA & SĂN HỌC BỔNG v1.0 — FILE ĐI LÀM');
  buildWorkbookOnSpreadsheet_(cleanSs);

  // Tự động di chuyển file sạch vào thư mục "File Đi Làm" trên Drive
  try {
    var targetFolder = null;
    try {
      targetFolder = DriveApp.getFolderById('1tTqKU9bVhxKGly64S3gf5Yu4CfpOas1D');
    } catch (e) {
      var folders = DriveApp.getFoldersByName('File Đi Làm');
      if (folders.hasNext()) targetFolder = folders.next();
    }
    if (targetFolder) {
      DriveApp.getFileById(cleanSs.getId()).moveTo(targetFolder);
    }
  } catch (err) {
    Logger.log('Khong the tu dong chuyen folder: ' + err.message);
  }

  Logger.log('DA TAO FILE SACH 100% KHONG CO APPS SCRIPT: ' + cleanSs.getUrl());
}

function buildWorkbookOnSpreadsheet_(ss) {
  // Bắt buộc dùng en_US để mọi công thức dấu phẩy (,) chạy chuẩn trên cả tài khoản tiếng Việt
  ss.setSpreadsheetLocale('en_US');
  ss.rename('KẾ HOẠCH HỌC TẬP ĐẠI HỌC, TÍNH GPA & SĂN HỌC BỔNG v1.0 — FILE ĐI LÀM');

  var tabNames = ['Dashboard', 'KeHoach_MonHoc', 'CaiDat', 'HDSD'];
  var sheets = {};

  tabNames.forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
    } else {
      sh.clear();
      sh.clearFormats();
      sh.clearConditionalFormatRules();
      sh.clearNotes();
      sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).clearDataValidations();
      var charts = sh.getCharts();
      charts.forEach(function (c) { sh.removeChart(c); });
    }
    sheets[name] = sh;
  });

  ss.getSheets().forEach(function (sh) {
    if (tabNames.indexOf(sh.getName()) === -1) {
      ss.deleteSheet(sh);
    }
  });

  tabNames.forEach(function (name, idx) {
    ss.setActiveSheet(sheets[name]);
    ss.moveActiveSheet(idx + 1);
  });

  buildCaiDatSheet_(sheets['CaiDat']);
  buildKeHoachMonHocSheet_(sheets['KeHoach_MonHoc']);
  buildDashboardSheet_(sheets['Dashboard']);
  buildHdsdSheet_(sheets['HDSD']);

  ss.setActiveSheet(sheets['Dashboard']);
  SpreadsheetApp.flush();
}

/**
 * Tab 3: CaiDat — Chọn Hệ điểm (Hệ 10 / Hệ 4 / Cả 2), Quy chế Trường & Mức Học bổng.
 */
function buildCaiDatSheet_(sh) {
  sh.setTabColor('#64748B');
  sh.setHiddenGridlines(true);

  var colWidths = [28, 250, 150, 130, 155, 36, 220, 140, 140];
  colWidths.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });

  sh.getRange('B2:I2').merge()
    .setValue('CÀI ĐẶT HỆ ĐIỂM, QUY CHẾ TRƯỜNG & TIÊU CHUẨN SĂN HỌC BỔNG')
    .setBackground(FDL_PALETTE.MINT_DARK)
    .setFontColor('#FFFFFF')
    .setFontSize(13)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sh.setRowHeight(2, 38);

  sh.getRange('B3:I3').merge()
    .setValue('Chọn "Hệ điểm chính" ở mục 1 để toàn bộ Dashboard & Bảng tính tự động thích ứng theo quy chế trường bạn (1 hệ số hay 2 hệ số).')
    .setBackground(FDL_PALETTE.MINT_LIGHT)
    .setFontColor(FDL_PALETTE.MINT_DARK)
    .setFontSize(10)
    .setVerticalAlignment('middle');
  sh.setRowHeight(3, 26);

  // --- 1. CẤU HÌNH THÔNG MINH TRƯỜNG & HỌC BỔNG (B5:E15) ---
  sh.getRange('B5:E5').merge()
    .setValue('1. CẤU HÌNH TRƯỜNG & TIÊU CHUẨN HỌC BỔNG (Ô TRẮNG = CHỌN / NHẬP)')
    .setBackground(FDL_PALETTE.HEADER_BG)
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(10);
  sh.setRowHeight(5, 28);

  var configRows = [
    ['Hệ điểm chính của trường', 'Cả Hệ 10 & Hệ 4'],
    ['Điểm qua môn tối thiểu (Hệ 10)', 4.0],
    ['Quy chế Học lại / Cải thiện', 'Lấy điểm cao nhất'],
    ['Tổng tín chỉ toàn khóa yêu cầu', 125],
    ['TC tối thiểu / kỳ để xét Học bổng', 15],
    ['Ngưỡng Điểm Rèn Luyện xét Học bổng', 80],
    ['Mức HB Khá (Hệ 10 / Hệ 4 / % HP)', '7.00 / 2.50 / 30%'],
    ['Mức HB Giỏi (Hệ 10 / Hệ 4 / % HP)', '8.00 / 3.20 / 50%'],
    ['Mức HB Xuất sắc (Hệ 10 / Hệ 4 / % HP)', '9.00 / 3.60 / 100%'],
    ['Đơn giá 1 Tín chỉ (VNĐ)', 1500000],
    ['Tên trường / Chuyên ngành', 'Ngành Quản trị Kinh doanh (Mẫu tham khảo)']
  ];

  for (var i = 0; i < configRows.length; i++) {
    var row = 6 + i;
    sh.getRange(row, 2).setValue(configRows[i][0])
      .setBackground(FDL_PALETTE.FORMULA_BG)
      .setFontWeight('bold')
      .setFontColor(FDL_PALETTE.SLATE_TEXT)
      .setVerticalAlignment('middle');
    sh.getRange(row, 3, 1, 3).merge()
      .setValue(configRows[i][1])
      .setBackground(FDL_PALETTE.INPUT_BG)
      .setFontWeight('bold')
      .setFontColor(FDL_PALETTE.MINT_DARK)
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');
    sh.setRowHeight(row, 25);
  }

  // Tách 3 ô riêng cho dòng 12-14: [Hệ 10, Hệ 4, % Học bổng theo học phí TC]
  sh.getRange('C12:E12').breakApart();
  sh.getRange('C13:E13').breakApart();
  sh.getRange('C14:E14').breakApart();
  sh.getRange('C12:E12').setValues([[7.0, 2.5, 0.30]]);
  sh.getRange('C12:D12').setNumberFormat('0.00');
  sh.getRange('E12').setNumberFormat('0%').setFontColor('#B91C1C');

  sh.getRange('C13:E13').setValues([[8.0, 3.2, 0.50]]);
  sh.getRange('C13:D13').setNumberFormat('0.00');
  sh.getRange('E13').setNumberFormat('0%').setFontColor('#B91C1C');

  sh.getRange('C14:E14').setValues([[9.0, 3.6, 1.00]]);
  sh.getRange('C14:D14').setNumberFormat('0.00');
  sh.getRange('E14').setNumberFormat('0%').setFontColor('#B91C1C');

  sh.getRange('C7').setNumberFormat('0.0');
  sh.getRange('C9').setNumberFormat('0');
  sh.getRange('C10').setNumberFormat('0');
  sh.getRange('C11').setNumberFormat('0');
  sh.getRange('C15').setNumberFormat('#,##0" đ"');

  var dvSystem = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Chỉ Hệ 10', 'Chỉ Hệ 4', 'Cả Hệ 10 & Hệ 4'], true)
    .setAllowInvalid(false)
    .build();
  sh.getRange('C6').setDataValidation(dvSystem);

  var dvRepeat = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Lấy điểm cao nhất', 'Lấy điểm lần sau'], true)
    .setAllowInvalid(false)
    .build();
  sh.getRange('C8').setDataValidation(dvRepeat);

  sh.getRange('B6:E16').setBorder(true, true, true, true, true, true, FDL_PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  // Gắn Hint Tip (Note khi hover) cho toàn bộ các ô cấu hình trên tab CaiDat
  sh.getRange('C6').setNote('Chọn cách tính GPA của trường bạn:\n- Chỉ Hệ 10: Bỏ qua Hệ 4 & Điểm chữ.\n- Chỉ Hệ 4: Tập trung GPA thang 4.0.\n- Cả Hệ 10 & Hệ 4: Hiển thị song song cả hai.');
  sh.getRange('C7').setNote('Điểm tối thiểu (Hệ 10) để được tính là QUA MÔN và cộng tín chỉ đạt (thường là 4.0 hoặc 5.0 tùy trường).');
  sh.getRange('C8').setNote('Cách xử lý khi bạn nhập điểm Học lại / Cải thiện vào cột J:\n- Lấy điểm cao nhất: MAX(Điểm L1, Điểm L2)\n- Lấy điểm lần sau: Luôn lấy Điểm L2 mới nhất.');
  sh.getRange('C9').setNote('Tổng số tín chỉ toàn khóa theo khung chương trình để tính % tiến độ tốt nghiệp trên Dashboard.');
  sh.getRange('C10').setNote('Số tín chỉ tối thiểu bạn phải đăng ký/đạt trong 1 kỳ để đủ điều kiện xét Học bổng (thường là 14 hoặc 15 TC).');
  sh.getRange('C11').setNote('Điểm rèn luyện tối thiểu của kỳ để đủ điều kiện xét Học bổng (thường là 80/100 điểm).');

  sh.getRange('C12').setNote('Ngưỡng GPA Hệ 10 tối thiểu để đạt Học bổng Khá (VD: 7.00).');
  sh.getRange('D12').setNote('Ngưỡng GPA Hệ 4 tối thiểu để đạt Học bổng Khá (VD: 2.50).');
  sh.getRange('E12').setNote('Tỷ lệ % Học bổng Khá được giảm/thưởng trên tổng tiền học phí tín chỉ đã đóng trong kỳ (VD: 30%).');

  sh.getRange('C13').setNote('Ngưỡng GPA Hệ 10 tối thiểu để đạt Học bổng Giỏi (VD: 8.00).');
  sh.getRange('D13').setNote('Ngưỡng GPA Hệ 4 tối thiểu để đạt Học bổng Giỏi (VD: 3.20).');
  sh.getRange('E13').setNote('Tỷ lệ % Học bổng Giỏi được giảm/thưởng trên tổng tiền học phí tín chỉ đã đóng trong kỳ (VD: 50%).');

  sh.getRange('C14').setNote('Ngưỡng GPA Hệ 10 tối thiểu để đạt Học bổng Xuất sắc (VD: 9.00).');
  sh.getRange('D14').setNote('Ngưỡng GPA Hệ 4 tối thiểu để đạt Học bổng Xuất sắc (VD: 3.60).');
  sh.getRange('E14').setNote('Tỷ lệ % Học bổng Xuất sắc được giảm/thưởng trên tổng tiền học phí tín chỉ đã đóng trong kỳ (VD: 100% hoặc 70%).');

  sh.getRange('C15').setNote('Nhập học phí trung bình cho 1 tín chỉ (VNĐ), VD: 1,500,000 đ.\nHệ thống sẽ tự nhân với số TC đạt trong kỳ và % HB để ra Tiền Học Bổng dự kiến.');
  sh.getRange('H15').setNote('Nhập Điểm rèn luyện thực tế của từng kỳ (thang 100) để hệ thống xét điều kiện Học bổng.');

  // --- 2. BẢNG QUY ĐỔI ĐIỂM (B18:E28) ---
  sh.getRange('B18:E18').merge()
    .setValue('2. BẢNG QUY ĐỔI ĐIỂM (TĂNG DẦN ĐỂ TRA CỨU)')
    .setBackground(FDL_PALETTE.HEADER_BG)
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(10);
  sh.setRowHeight(18, 28);

  sh.getRange('B19:E19').setValues([['Ngưỡng từ (Hệ 10)', 'Điểm chữ', 'Điểm Hệ 4', 'Đánh giá']])
    .setBackground(FDL_PALETTE.SUBHEADER_BG)
    .setFontColor(FDL_PALETTE.SLATE_DARK)
    .setFontWeight('bold')
    .setHorizontalAlignment('center');
  sh.setRowHeight(19, 26);

  var scaleRows = [
    [0.0, 'F', 0.0, 'Rớt (Học lại)'],
    [4.0, 'D', 1.0, 'Đạt mức tối thiểu'],
    [5.0, 'D+', 1.5, 'Trung bình yếu'],
    [5.5, 'C', 2.0, 'Trung bình'],
    [6.5, 'C+', 2.5, 'Trung bình khá'],
    [7.0, 'B', 3.0, 'Khá'],
    [8.0, 'B+', 3.5, 'Khá giỏi'],
    [8.5, 'A', 3.7, 'Giỏi'],
    [9.0, 'A+', 4.0, 'Xuất sắc']
  ];
  sh.getRange(20, 2, scaleRows.length, 4).setValues(scaleRows)
    .setBackground(FDL_PALETTE.INPUT_BG)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sh.getRange('B20:B28').setNumberFormat('0.0');
  sh.getRange('D20:D28').setNumberFormat('0.0');
  sh.getRange('E20:E28').setHorizontalAlignment('left');
  sh.getRange('B19:E28').setBorder(true, true, true, true, true, true, FDL_PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  // --- 3. TÍN CHỈ YÊU CẦU THEO KHỐI KIẾN THỨC (G5:I12) ---
  sh.getRange('G5:I5').merge()
    .setValue('3. TÍN CHỈ YÊU CẦU THEO KHỐI')
    .setBackground(FDL_PALETTE.HEADER_BG)
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(10);

  sh.getRange('G6:I6').setValues([['Khối kiến thức', 'TC Yêu cầu', 'Tính GPA?']])
    .setBackground(FDL_PALETTE.SUBHEADER_BG)
    .setFontWeight('bold')
    .setHorizontalAlignment('center');

  var blockRows = [
    ['Đại cương', 25, 'Có'],
    ['Cơ sở ngành', 32, 'Có'],
    ['Chuyên ngành', 38, 'Có'],
    ['Tự chọn', 18, 'Có'],
    ['Tốt nghiệp', 12, 'Có'],
    ['Điều kiện (GDTC/GDQP)', 8, 'Không']
  ];
  sh.getRange(7, 7, blockRows.length, 3).setValues(blockRows)
    .setBackground(FDL_PALETTE.INPUT_BG)
    .setVerticalAlignment('middle');
  sh.getRange('H7:H12').setHorizontalAlignment('center').setNumberFormat('0');
  sh.getRange('I7:I12').setHorizontalAlignment('center').setBackground(FDL_PALETTE.FORMULA_BG);
  sh.getRange('G6:I12').setBorder(true, true, true, true, true, true, FDL_PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  // --- 4. ĐIỂM RÈN LUYỆN THEO TỪNG HỌC KỲ (G14:I23) ---
  sh.getRange('G14:I14').merge()
    .setValue('4. ĐIỂM RÈN LUYỆN THEO KỲ')
    .setBackground(FDL_PALETTE.HEADER_BG)
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(10);
  sh.setRowHeight(14, 28);

  sh.getRange('G15:I15').setValues([['Học kỳ', 'Điểm RL', 'Xếp loại RL']])
    .setBackground(FDL_PALETTE.SUBHEADER_BG)
    .setFontWeight('bold')
    .setHorizontalAlignment('center');

  var drlRows = [
    ['Kỳ 1', 92],
    ['Kỳ 2', 88],
    ['Kỳ 3', 85],
    ['Kỳ 4', 90],
    ['Kỳ 5', 84],
    ['Kỳ 6', 91],
    ['Kỳ 7', 87],
    ['Kỳ 8', 88]
  ];
  sh.getRange(16, 7, drlRows.length, 2).setValues(drlRows);
  sh.getRange('G16:G23').setBackground(FDL_PALETTE.FORMULA_BG).setHorizontalAlignment('center').setFontWeight('bold');
  sh.getRange('H16:H23').setBackground(FDL_PALETTE.INPUT_BG).setHorizontalAlignment('center').setNumberFormat('0');
  for (var r = 16; r <= 23; r++) {
    sh.getRange(r, 9).setFormula(
      '=IF(H' + r + '="","",IF(H' + r + '>=90,"Xuất sắc",IF(H' + r + '>=80,"Tốt",IF(H' + r + '>=65,"Khá","Trung bình"))))'
    ).setBackground(FDL_PALETTE.FORMULA_BG).setHorizontalAlignment('center');
  }
  sh.getRange('G15:I23').setBorder(true, true, true, true, true, true, FDL_PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
}

/**
 * Tab 2: KeHoach_MonHoc — Lộ trình 50 môn học mẫu, tự thích ứng theo Hệ điểm ở CaiDat.
 */
function buildKeHoachMonHocSheet_(sh) {
  sh.setTabColor('#B91C1C');
  sh.setHiddenGridlines(true);

  var widths = [
    85,  // A: Mã môn
    245, // B: Tên môn học
    150, // C: Khối kiến thức
    65,  // D: Số TC
    85,  // E: Kỳ KH
    85,  // F: Kỳ TT
    115, // G: Tiến độ
    105, // H: Trạng thái
    80,  // I: Điểm L1
    95,  // J: Điểm L2/Cải thiện
    95,  // K: Điểm TK (10)
    80,  // L: Điểm chữ
    80,  // M: Hệ 4
    80,  // N: Tính GPA?
    75,  // O: TC Đạt
    85,  // P: Điểm x TC (4)
    85,  // Q: Điểm x TC (10)
    135, // R: Hình thức thi
    145, // S: Điều kiện môn
    205  // T: Mã môn liên quan / Ghi chú
  ];
  widths.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });

  sh.getRange('A1:T1').merge()
    .setValue('KẾ HOẠCH HỌC TẬP & BẢNG ĐIỂM CHI TIẾT (NHẬP LIỆU Ô TRẮNG • Ô XÁM TỰ TÍNH)')
    .setBackground(FDL_PALETTE.MINT_DARK)
    .setFontColor('#FFFFFF')
    .setFontSize(12)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sh.setRowHeight(1, 36);

  sh.getRange('A2:T2').merge()
    .setFormula('="Chế độ hiện tại: " & CaiDat!C6 & "  •  Khi học lại/cải thiện, nhập điểm mới vào cột J (Điểm L2) — hệ thống tự lấy điểm theo quy chế và KHÔNG đếm trùng tín chỉ."')
    .setBackground(FDL_PALETTE.MINT_LIGHT)
    .setFontColor(FDL_PALETTE.MINT_DARK)
    .setFontSize(9.5)
    .setVerticalAlignment('middle');
  sh.setRowHeight(2, 24);

  var headers = [[
    'Mã môn', 'Tên môn học', 'Khối kiến thức', 'Số TC', 'Kỳ KH', 'Kỳ TT',
    'Tiến độ', 'Trạng thái', 'Điểm L1', 'Điểm L2\n(Học lại)', 'Điểm TK\n(Hệ 10)',
    'Điểm\nchữ', 'Điểm\nHệ 4', 'Tính\nGPA?', 'TC Đạt', 'Điểm×TC\n(Hệ 4)',
    'Điểm×TC\n(Hệ 10)', 'Hình thức thi', 'Điều kiện môn', 'Môn liên quan / Ghi chú'
  ]];
  sh.getRange('A4:T4').setValues(headers)
    .setBackground(FDL_PALETTE.HEADER_BG)
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(9.5)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true);
  sh.setRowHeight(4, 38);
  sh.setFrozenRows(4);

  // Gắn Hint Tip (Note khi hover) cho các cột dễ nhầm trên KeHoach_MonHoc
  sh.getRange('I4').setNote('Nhập điểm tổng kết lần học đầu tiên (thang điểm 10).');
  sh.getRange('J4').setNote('Nếu Học lại hoặc Học cải thiện, nhập điểm mới vào đây.\nCông thức tự chọn điểm theo quy chế ở tab CaiDat và KHÔNG cộng trùng tín chỉ.');
  sh.getRange('N4').setNote('Tích chọn nếu môn này được tính vào GPA.\nBỏ tích cho các môn điều kiện như GDTC, GDQP, Kỹ năng mềm.');
  sh.getRange('R4').setNote('Chọn hình thức thi (Đề mở, Đề đóng, Tiểu luận...) để dễ cân đối lịch ôn thi và chọn môn dễ kéo điểm khi cần cải thiện.');
  sh.getRange('S4').setNote('Đánh dấu nếu môn này có Môn tiên quyết, Môn học trước hoặc Môn song hành (ghi rõ mã môn ở cột T).');

  // 50 dòng dữ liệu mẫu GIẢ LẬP hoàn toàn (mã môn, điểm, hình thức thi, điều kiện tiên quyết)
  var sampleCourses = [
    // Kỳ 1
    ['GEN101', 'Nhập môn ngành học', 'Đại cương', 2, 1, 1, 'Đã qua', 8.0, '', true, 'Tiểu luận / Đồ án', 'Không', 'Môn mở đầu'],
    ['GEN102', 'Tin học văn phòng ứng dụng', 'Đại cương', 2, 1, 1, 'Đã qua', 8.8, '', true, 'Thực hành / Máy', 'Không', 'Đã hoàn thành'],
    ['GEN103', 'Pháp luật đại cương', 'Đại cương', 2, 1, 1, 'Đã qua', 7.2, '', true, 'Đề mở', 'Không', 'Môn nền tảng'],
    ['GEN104', 'Toán cao cấp cho Kinh tế', 'Đại cương', 3, 1, 1, 'Đã qua', 7.9, '', true, 'Đề đóng', 'Không', 'Môn nền tảng'],
    ['GEN105', 'Triết học đại cương', 'Đại cương', 3, 1, 1, 'Đã qua', 6.2, '', true, 'Đề mở', 'Không', 'Dễ kéo điểm nếu cải thiện'],
    ['COND01', 'Giáo dục thể chất 1', 'Điều kiện (GDTC/GDQP)', 2, 1, 1, 'Đã qua', 7.5, '', false, 'Thực hành / Máy', 'Không', 'Không tính GPA'],

    // Kỳ 2
    ['GEN106', 'Kỹ năng giao tiếp & Làm việc nhóm', 'Đại cương', 2, 2, 2, 'Đã qua', 8.4, '', true, 'Vấn đáp / Thuyết trình', 'Không', 'Đã hoàn thành'],
    ['BAS201', 'Kinh tế học vi mô', 'Cơ sở ngành', 3, 2, 2, 'Đã qua', 8.1, '', true, 'Đề đóng', 'Không', 'Môn nền tảng'],
    ['BAS202', 'Quản trị học căn bản', 'Cơ sở ngành', 3, 2, 2, 'Đã qua', 7.6, '', true, 'Đề mở', 'Không', 'Môn nền tảng'],
    ['BAS203', 'Xác suất thống kê ứng dụng', 'Cơ sở ngành', 4, 2, 2, 'Đã qua', 5.4, 8.3, true, 'Đề đóng', 'Có môn học trước', 'Học trước: GEN104 (Đã cải thiện)'],
    ['GEN107', 'Kinh tế chính trị đại cương', 'Đại cương', 2, 2, 2, 'Đã qua', 7.4, '', true, 'Đề mở', 'Có môn học trước', 'Học trước: GEN105'],
    ['ENG101', 'Tiếng Anh học thuật 1', 'Đại cương', 3, 2, 2, 'Đã qua', 8.2, '', true, 'Vấn đáp / Thuyết trình', 'Không', 'Chuẩn đầu ra'],
    ['COND02', 'Giáo dục quốc phòng - An ninh', 'Điều kiện (GDTC/GDQP)', 4, 2, 2, 'Đã qua', 8.0, '', false, 'Thực hành / Máy', 'Không', 'Bắt buộc tốt nghiệp'],

    // Kỳ 3
    ['BAS204', 'Kinh tế học vĩ mô', 'Cơ sở ngành', 3, 3, 3, 'Đã qua', 8.5, '', true, 'Đề đóng', 'Có môn học trước', 'Học trước: BAS201'],
    ['BAS205', 'Nguyên lý kế toán tài chính', 'Cơ sở ngành', 3, 3, 3, 'Đã qua', 8.0, '', true, 'Đề đóng', 'Không', 'Môn nền tảng'],
    ['BAS206', 'Marketing căn bản', 'Cơ sở ngành', 3, 3, 3, 'Đã qua', 8.6, '', true, 'Tiểu luận / Đồ án', 'Không', 'Môn nền tảng'],
    ['BAS207', 'Quản trị vận hành & Chuỗi cung ứng', 'Cơ sở ngành', 3, 3, 3, 'Đã qua', 8.4, '', true, 'Đề mở', 'Có môn tiên quyết', 'Tiên quyết: BAS202'],
    ['BAS208', 'Luật kinh doanh đại cương', 'Cơ sở ngành', 2, 3, 3, 'Đã qua', 7.8, '', true, 'Đề mở', 'Có môn học trước', 'Học trước: GEN103'],
    ['ENG102', 'Tiếng Anh học thuật 2', 'Đại cương', 3, 3, 3, 'Đã qua', 8.7, '', true, 'Vấn đáp / Thuyết trình', 'Có môn tiên quyết', 'Tiên quyết: ENG101'],
    ['COND03', 'Giáo dục thể chất 2', 'Điều kiện (GDTC/GDQP)', 2, 3, 3, 'Đã qua', 7.6, '', false, 'Thực hành / Máy', 'Không', 'Không tính GPA'],

    // Kỳ 4
    ['BAS209', 'Tài chính doanh nghiệp', 'Cơ sở ngành', 3, 4, 4, 'Đã qua', 8.2, '', true, 'Đề đóng', 'Có môn tiên quyết', 'Tiên quyết: BAS205'],
    ['MAJ301', 'Quản trị chiến lược doanh nghiệp', 'Chuyên ngành', 3, 4, 4, 'Đã qua', 7.7, '', true, 'Tiểu luận / Đồ án', 'Có môn tiên quyết', 'Tiên quyết: BAS202'],
    ['MAJ302', 'Phân tích dữ liệu kinh doanh', 'Chuyên ngành', 4, 4, 4, 'Đã qua', 8.9, '', true, 'Thực hành / Máy', 'Có môn học trước', 'Học trước: BAS203'],
    ['MAJ303', 'Nghiên cứu thị trường', 'Chuyên ngành', 2, 4, 4, 'Đã qua', 3.4, 7.8, true, 'Tiểu luận / Đồ án', 'Có môn tiên quyết', 'Tiên quyết: BAS206 (Đã học lại)'],
    ['MAJ304', 'Quản trị nguồn nhân lực', 'Chuyên ngành', 3, 4, 4, 'Đã qua', 7.1, '', true, 'Đề mở', 'Có môn học trước', 'Học trước: BAS202'],
    ['MAJ305', 'Kinh doanh số & Thương mại điện tử', 'Chuyên ngành', 3, 4, 4, 'Đã qua', 8.5, '', true, 'Tiểu luận / Đồ án', 'Không', 'Đã hoàn thành'],
    ['GEN108', 'Lịch sử văn minh thế giới', 'Đại cương', 2, 4, 4, 'Đã qua', 6.3, '', true, 'Đề mở', 'Không', 'Đề mở dễ cải thiện'],

    // Kỳ 5
    ['GEN109', 'Tư duy phản biện & Giải quyết vấn đề', 'Đại cương', 2, 5, 5, 'Đã qua', 8.1, '', true, 'Vấn đáp / Thuyết trình', 'Không', 'Đã hoàn thành'],
    ['MAJ306', 'Quản trị thương hiệu', 'Chuyên ngành', 3, 5, 5, 'Đã qua', 8.4, '', true, 'Tiểu luận / Đồ án', 'Có môn tiên quyết', 'Tiên quyết: BAS206'],
    ['MAJ307', 'Kế toán quản trị nâng cao', 'Chuyên ngành', 3, 5, 5, 'Học lại', 3.1, '', true, 'Đề đóng', 'Có môn tiên quyết', 'Rớt! Tiên quyết: BAS205'],
    ['MAJ308', 'Đầu tư & Thị trường tài chính', 'Chuyên ngành', 3, 5, 5, 'Đã qua', 9.1, '', true, 'Đề đóng', 'Có môn tiên quyết', 'Tiên quyết: BAS209'],
    ['BAS210', 'Phương pháp nghiên cứu khoa học', 'Cơ sở ngành', 3, 5, 5, 'Đã qua', 8.3, '', true, 'Tiểu luận / Đồ án', 'Có môn học trước', 'Học trước: BAS203'],
    ['ELC301', 'Phân tích hành vi khách hàng', 'Tự chọn', 3, 5, 4, 'Đã qua', 9.0, '', true, 'Đề mở', 'Môn song hành', 'Song hành: MAJ303'],

    // Kỳ 6 (Full điểm)
    ['MAJ309', 'Quản trị dự án kinh doanh', 'Chuyên ngành', 3, 6, 6, 'Đã qua', 8.6, '', true, 'Tiểu luận / Đồ án', 'Có môn học trước', 'Học trước: MAJ301'],
    ['MAJ310', 'Quản trị rủi ro doanh nghiệp', 'Chuyên ngành', 3, 6, 6, 'Đã qua', 8.2, '', true, 'Đề đóng', 'Có môn tiên quyết', 'Tiên quyết: BAS209'],
    ['MAJ311', 'Hệ thống hoạch định nguồn lực (ERP)', 'Chuyên ngành', 2, 6, 6, 'Đã qua', 9.0, '', true, 'Thực hành / Máy', 'Môn song hành', 'Song hành: MAJ309'],
    ['MAJ312', 'Đạo đức kinh doanh & CSR', 'Chuyên ngành', 3, 6, 6, 'Đã qua', 8.4, '', true, 'Đề mở', 'Không', 'Đã hoàn thành'],
    ['GEN110', 'Kỹ năng đàm phán & Thuyết phục', 'Đại cương', 2, 6, 6, 'Đã qua', 8.8, '', true, 'Vấn đáp / Thuyết trình', 'Không', 'Đã hoàn thành'],
    ['ELC302', 'Marketing nội dung & Truyền thông số', 'Tự chọn', 3, 6, 6, 'Đã qua', 8.5, '', true, 'Tiểu luận / Đồ án', 'Có môn học trước', 'Học trước: MAJ305'],

    // Kỳ 7 (Full điểm - vừa chốt kỳ 7)
    ['MAJ401', 'Phân tích báo cáo tài chính', 'Chuyên ngành', 3, 7, 7, 'Đã qua', 8.7, '', true, 'Đề đóng', 'Có môn tiên quyết', 'Tiên quyết: BAS209'],
    ['ELC401', 'Khởi nghiệp & Mô hình kinh doanh', 'Tự chọn', 3, 7, 7, 'Đã qua', 9.2, '', true, 'Tiểu luận / Đồ án', 'Không', 'Đã hoàn thành'],
    ['ELC402', 'Trí tuệ nhân tạo ứng dụng trong KD', 'Tự chọn', 3, 7, 7, 'Đã qua', 8.9, '', true, 'Thực hành / Máy', 'Không', 'Đã hoàn thành'],
    ['ELC403', 'Quản trị sự thay đổi', 'Tự chọn', 3, 7, 7, 'Cải thiện', 5.8, '', true, 'Đề mở', 'Có môn học trước', 'Đề mở — ưu tiên cải thiện'],
    ['ELC404', 'Quản trị bán hàng B2B', 'Tự chọn', 3, 7, 7, 'Đã qua', 8.3, '', true, 'Vấn đáp / Thuyết trình', 'Không', 'Đã hoàn thành'],
    ['GEN111', 'Tư duy thiết kế (Design Thinking)', 'Đại cương', 2, 7, 7, 'Đã qua', 8.6, '', true, 'Tiểu luận / Đồ án', 'Không', 'Đã hoàn thành'],

    // Kỳ 8 (Đang học kỳ cuối - 15 TC để tính What-if & Săn Học bổng kỳ này)
    ['GRA401', 'Thực tập doanh nghiệp 1', 'Tốt nghiệp', 4, 8, 8, 'Đang học', '', '', true, 'Tiểu luận / Đồ án', 'Có môn tiên quyết', 'Yêu cầu tích lũy >= 90 TC'],
    ['GRA402', 'Chuyên đề tốt nghiệp thực tế', 'Tốt nghiệp', 3, 8, 8, 'Đang học', '', '', true, 'Vấn đáp / Thuyết trình', 'Môn song hành', 'Song hành: GRA401'],
    ['GRA403', 'Khóa luận tốt nghiệp', 'Tốt nghiệp', 5, 8, 8, 'Đang học', '', '', true, 'Vấn đáp / Thuyết trình', 'Có môn tiên quyết', 'Tiên quyết: BAS210'],
    ['MAJ307_R', 'Kế toán quản trị nâng cao (Học lại)', 'Chuyên ngành', 3, 8, 8, 'Đang học', '', '', true, 'Đề đóng', 'Có môn tiên quyết', 'Đăng ký học lại môn MAJ307'],
    ['GEN105_C', 'Triết học đại cương (Cải thiện)', 'Đại cương', 0, 8, 8, 'Chưa học', '', '', false, 'Đề mở', 'Không', 'Hoặc nhập thẳng vào cột J dòng 9']
  ];

  var startRow = 5;
  var totalRows = sampleCourses.length;
  var endRow = startRow + totalRows - 1;

  var inputBlock1 = [];
  var statusBlock = [];
  var gpaCheckBlock = [];
  var extraBlock = []; // R, S, T

  sampleCourses.forEach(function (item) {
    inputBlock1.push([item[0], item[1], item[2], item[3], item[4], item[5]]);
    statusBlock.push([item[6], item[7], item[8]]);
    gpaCheckBlock.push([item[9]]);
    extraBlock.push([item[10], item[11], item[12]]);
  });

  sh.getRange(startRow, 1, totalRows, 6).setValues(inputBlock1);
  sh.getRange(startRow, 8, totalRows, 3).setValues(statusBlock);
  sh.getRange(startRow, 14, totalRows, 1).insertCheckboxes().setValues(gpaCheckBlock);
  sh.getRange(startRow, 18, totalRows, 3).setValues(extraBlock);

  var formulasG = [];
  var formulasKLM = [];
  var formulasOPQ = [];

  for (var r = startRow; r <= endRow; r++) {
    formulasG.push([
      '=IF(OR(E' + r + '="",F' + r + '=""),"",IF(F' + r + '=E' + r + ',"Đúng tiến độ",IF(F' + r + '<E' + r + ',"Học vượt "&(E' + r + '-F' + r + ')&" kỳ","Trễ "&(F' + r + '-E' + r + ')&" kỳ")))'
    ]);
    // Tra cứu vào CaiDat!$B$20:$D$28 (bảng quy đổi điểm mới) và CaiDat!$C$7 (điểm đạt) & CaiDat!$C$8 (quy chế học lại)
    formulasKLM.push([
      '=IF(AND(I' + r + '="",J' + r + '=""),"",IF(J' + r + '="",I' + r + ',IF(I' + r + '="",J' + r + ',IF(CaiDat!$C$8="Lấy điểm cao nhất",MAX(I' + r + ',J' + r + '),J' + r + '))))',
      '=IF(K' + r + '="","",IF(CaiDat!$C$6="Chỉ Hệ 10","—",VLOOKUP(K' + r + ',CaiDat!$B$20:$D$28,2,TRUE)))',
      '=IF(K' + r + '="","",IF(CaiDat!$C$6="Chỉ Hệ 10","—",VLOOKUP(K' + r + ',CaiDat!$B$20:$D$28,3,TRUE)))'
    ]);
    formulasOPQ.push([
      '=IF(K' + r + '="","",IF(K' + r + '>=CaiDat!$C$7,D' + r + ',0))',
      '=IF(AND(N' + r + '=TRUE,ISNUMBER(M' + r + ')),M' + r + '*D' + r + ',0)',
      '=IF(AND(N' + r + '=TRUE,ISNUMBER(K' + r + ')),K' + r + '*D' + r + ',0)'
    ]);
  }

  sh.getRange(startRow, 7, totalRows, 1).setFormulas(formulasG);
  sh.getRange(startRow, 11, totalRows, 3).setFormulas(formulasKLM);
  sh.getRange(startRow, 15, totalRows, 3).setFormulas(formulasOPQ);

  sh.getRange(startRow, 1, totalRows, 20)
    .setBackground(FDL_PALETTE.INPUT_BG)
    .setVerticalAlignment('middle')
    .setFontSize(9.5)
    .setBorder(true, true, true, true, true, true, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);

  sh.getRange(startRow, 7, totalRows, 1).setBackground(FDL_PALETTE.FORMULA_BG);
  sh.getRange(startRow, 11, totalRows, 3).setBackground(FDL_PALETTE.FORMULA_BG);
  sh.getRange(startRow, 15, totalRows, 3).setBackground(FDL_PALETTE.FORMULA_BG);

  sh.getRange(startRow, 1, totalRows, 1).setHorizontalAlignment('center').setFontWeight('bold').setFontColor(FDL_PALETTE.SLATE_MUTED);
  sh.getRange(startRow, 4, totalRows, 3).setHorizontalAlignment('center');
  sh.getRange(startRow, 7, totalRows, 6).setHorizontalAlignment('center');
  sh.getRange(startRow, 15, totalRows, 3).setHorizontalAlignment('center');
  sh.getRange(startRow, 9, totalRows, 3).setNumberFormat('0.0');
  sh.getRange(startRow, 13, totalRows, 1).setNumberFormat('0.0');
  sh.getRange(startRow, 16, totalRows, 2).setNumberFormat('0.0');

  sh.getRange(startRow, 18, totalRows, 2).setHorizontalAlignment('center');

  var dvBlock = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Đại cương', 'Cơ sở ngành', 'Chuyên ngành', 'Tự chọn', 'Tốt nghiệp', 'Điều kiện (GDTC/GDQP)'], true)
    .build();
  sh.getRange(startRow, 3, totalRows, 1).setDataValidation(dvBlock);

  var dvSem = SpreadsheetApp.newDataValidation()
    .requireValueInList(['1', '2', '3', '4', '5', '6', '7', '8'], true)
    .build();
  sh.getRange(startRow, 5, totalRows, 2).setDataValidation(dvSem);

  var dvStatus = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Đã qua', 'Đang học', 'Chưa học', 'Học lại', 'Cải thiện'], true)
    .build();
  sh.getRange(startRow, 8, totalRows, 1).setDataValidation(dvStatus);

  var dvExamType = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Đề mở', 'Đề đóng', 'Vấn đáp / Thuyết trình', 'Tiểu luận / Đồ án', 'Thực hành / Máy'], true)
    .build();
  sh.getRange(startRow, 18, totalRows, 1).setDataValidation(dvExamType);

  var dvPrereq = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Không', 'Có môn tiên quyết', 'Có môn học trước', 'Môn song hành'], true)
    .build();
  sh.getRange(startRow, 19, totalRows, 1).setDataValidation(dvPrereq);

  var rules = [];
  rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('Học lại').setBackground(FDL_PALETTE.WARN_BG).setFontColor(FDL_PALETTE.WARN_TEXT).setBold(true)
    .setRanges([sh.getRange(startRow, 8, totalRows, 1)]).build());
  rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('Đã qua').setBackground(FDL_PALETTE.OK_BG).setFontColor(FDL_PALETTE.OK_TEXT)
    .setRanges([sh.getRange(startRow, 8, totalRows, 1)]).build());
  rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('Cải thiện').setBackground(FDL_PALETTE.AMBER_BG).setFontColor(FDL_PALETTE.AMBER_TEXT).setBold(true)
    .setRanges([sh.getRange(startRow, 8, totalRows, 1)]).build());
  rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('F').setBackground(FDL_PALETTE.WARN_BG).setFontColor(FDL_PALETTE.WARN_TEXT).setBold(true)
    .setRanges([sh.getRange(startRow, 12, totalRows, 1)]).build());
  rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('Đề mở').setBackground('#ECFDF5').setFontColor('#047857')
    .setRanges([sh.getRange(startRow, 18, totalRows, 1)]).build());
  rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('Đề đóng').setBackground('#FFF7ED').setFontColor('#C2410C')
    .setRanges([sh.getRange(startRow, 18, totalRows, 1)]).build());
  rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('Có môn tiên quyết').setBackground('#FEF2F2').setFontColor('#B91C1C').setBold(true)
    .setRanges([sh.getRange(startRow, 19, totalRows, 1)]).build());
  sh.setConditionalFormatRules(rules);

  var sumRow = endRow + 2;
  sh.getRange(sumRow, 1, 1, 3).merge().setValue('TỔNG CỘNG TOÀN KHÓA').setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange(sumRow, 4).setFormula('=SUM(D5:D' + endRow + ')').setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange(sumRow, 15).setFormula('=SUM(O5:O' + endRow + ')').setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange(sumRow, 16).setFormula('=SUM(P5:P' + endRow + ')').setFontWeight('bold').setHorizontalAlignment('center').setNumberFormat('0.0');
  sh.getRange(sumRow, 17).setFormula('=SUM(Q5:Q' + endRow + ')').setFontWeight('bold').setHorizontalAlignment('center').setNumberFormat('0.0');
  sh.getRange(sumRow, 1, 1, 20).setBackground(FDL_PALETTE.SUBHEADER_BG).setBorder(true, true, true, true, true, true, FDL_PALETTE.MINT_PRIMARY, SpreadsheetApp.BorderStyle.SOLID);
}

/**
 * Tab 1: Dashboard — Tự động thích ứng 1 hoặc 2 Hệ điểm + Trung tâm Săn Học Bổng nổi bật + 6 Biểu đồ.
 */
function buildDashboardSheet_(sh) {
  sh.setTabColor('#0F2942');
  sh.setHiddenGridlines(true);

  var widths = [24, 150, 95, 95, 95, 95, 95, 115, 130, 130, 165, 24];
  widths.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });

  sh.getRange('B2:K2').merge()
    .setValue('FILE ĐI LÀM • BẢNG ĐIỀU KHIỂN TIẾN ĐỘ ĐẠI HỌC, GPA & SĂN HỌC BỔNG')
    .setBackground(FDL_PALETTE.MINT_DARK)
    .setFontColor('#FFFFFF')
    .setFontSize(14)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sh.setRowHeight(2, 42);

  sh.getRange('B3:K3').merge()
    .setFormula('="Trường: " & CaiDat!C16 & "  •  Chế độ: " & CaiDat!C6 & "  •  Đơn giá 1 TC: " & TEXT(CaiDat!C15,"#,##0") & " đ"')
    .setBackground(FDL_PALETTE.MINT_LIGHT)
    .setFontColor(FDL_PALETTE.MINT_DARK)
    .setFontSize(10)
    .setVerticalAlignment('middle');
  sh.setRowHeight(3, 26);

  // --- HÀNG 5-6: 6 KPI CARDS THÔNG MINH THEO CHẾ ĐỘ HỆ ĐIỂM ---
  var gpa4Expr = 'IFERROR(SUM(KeHoach_MonHoc!P5:P54)/SUMIFS(KeHoach_MonHoc!D5:D54,KeHoach_MonHoc!N5:N54,TRUE,KeHoach_MonHoc!M5:M54,">=0"),0)';
  var gpa10Expr = 'IFERROR(SUM(KeHoach_MonHoc!Q5:Q54)/SUMIFS(KeHoach_MonHoc!D5:D54,KeHoach_MonHoc!N5:N54,TRUE,KeHoach_MonHoc!K5:K54,">=0"),0)';

  var kpiCols = [
    {
      col: 'B', span: 'C',
      labelFormula: '=IF(CaiDat!C6="Chỉ Hệ 10","GPA TÍCH LŨY (HỆ 10)",IF(CaiDat!C6="Chỉ Hệ 4","GPA TÍCH LŨY (HỆ 4)","GPA TÍCH LŨY (HỆ 4 / HỆ 10)"))',
      formula: '=IF(CaiDat!C6="Chỉ Hệ 10",TEXT(' + gpa10Expr + ',"0.00")&" / 10",IF(CaiDat!C6="Chỉ Hệ 4",TEXT(' + gpa4Expr + ',"0.00")&" / 4.0",TEXT(' + gpa4Expr + ',"0.00")&" (4.0)  •  "&TEXT(' + gpa10Expr + ',"0.00")&" (10)"))',
      fmt: '@'
    },
    {
      col: 'D', span: 'D',
      labelFormula: '="XẾP LOẠI BẰNG"',
      formula: '=IF(CaiDat!C6="Chỉ Hệ 10",IF(' + gpa10Expr + '>=9,"Xuất sắc",IF(' + gpa10Expr + '>=8,"Giỏi",IF(' + gpa10Expr + '>=7,"Khá","Trung bình"))),IF(' + gpa4Expr + '>=3.6,"Xuất sắc",IF(' + gpa4Expr + '>=3.2,"Giỏi",IF(' + gpa4Expr + '>=2.5,"Khá","Trung bình"))))',
      fmt: '@'
    },
    {
      col: 'E', span: 'F',
      labelFormula: '="TÍN CHỈ ĐẠT / TOÀN KHÓA"',
      formula: '=SUM(KeHoach_MonHoc!O5:O54)&" / "&CaiDat!C9&" TC ("&TEXT(IFERROR(SUM(KeHoach_MonHoc!O5:O54)/CaiDat!C9,0),"0%")&")"',
      fmt: '@'
    },
    {
      col: 'G', span: 'H',
      labelFormula: '="MÔN RỚT / CẢI THIỆN"',
      formula: '=COUNTIF(KeHoach_MonHoc!H5:H54,"Học lại")&" rớt  •  "&COUNTIF(KeHoach_MonHoc!H5:H54,"Cải thiện")&" cải thiện"',
      fmt: '@'
    },
    {
      col: 'I', span: 'K',
      labelFormula: '="TỔNG HỌC BỔNG ĐÃ ĐẠT (DỰ KIẾN)"',
      formula: '=TEXT(SUM(J16:J23),"#,##0")&" đ  •  "&COUNTIF(I16:I23,"Đạt HB*")&" kỳ đạt"',
      fmt: '@'
    }
  ];

  sh.setRowHeight(5, 24);
  sh.setRowHeight(6, 38);
  kpiCols.forEach(function (k) {
    var rTitle = sh.getRange(k.col + '5:' + k.span + '5');
    var rVal = sh.getRange(k.col + '6:' + k.span + '6');
    if (k.col !== k.span) {
      rTitle.merge();
      rVal.merge();
    }
    rTitle.setFormula(k.labelFormula)
      .setBackground(FDL_PALETTE.FORMULA_BG)
      .setFontColor(FDL_PALETTE.SLATE_MUTED)
      .setFontWeight('bold')
      .setFontSize(8.5)
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');
    rVal.setFormula(k.formula)
      .setBackground('#FFFFFF')
      .setFontColor(FDL_PALETTE.MINT_DARK)
      .setFontWeight('bold')
      .setFontSize(12)
      .setNumberFormat(k.fmt)
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');
    sh.getRange(k.col + '5:' + k.span + '6').setBorder(true, true, true, true, false, false, FDL_PALETTE.MINT_BORDER, SpreadsheetApp.BorderStyle.SOLID);
  });

  // --- HÀNG 8-12: TRUNG TÂM SĂN HỌC BỔNG & MỤC TIÊU GPA (WHAT-IF) ---
  sh.getRange('B8:K8').merge()
    .setValue('TRUNG TÂM SĂN HỌC BỔNG & MÁY TÍNH MỤC TIÊU GPA (NHẬP Ô TRẮNG BÊN DƯỚI)')
    .setBackground(FDL_PALETTE.HEADER_BG)
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(10);
  sh.setRowHeight(8, 26);

  sh.getRange('B9:C9').merge().setFormula('=IF(CaiDat!C6="Chỉ Hệ 10","GPA Mục tiêu tốt nghiệp (Hệ 10)","GPA Mục tiêu tốt nghiệp (Hệ 4)")')
    .setBackground(FDL_PALETTE.FORMULA_BG).setFontWeight('bold');
  sh.getRange('D9').setValue(3.20).setBackground(FDL_PALETTE.INPUT_BG).setNumberFormat('0.00').setHorizontalAlignment('center').setFontWeight('bold').setFontColor(FDL_PALETTE.MINT_PRIMARY)
    .setNote('Nhập GPA mục tiêu bạn muốn đạt khi tốt nghiệp (thang 4.0 hoặc 10.0 tùy chế độ ở CaiDat!C6).\nÔ J9 sẽ tự tính điểm trung bình tối thiểu cần đạt cho số tín chỉ còn lại.');

  sh.getRange('E9:F9').merge().setValue('TC còn lại (chưa có điểm, tính GPA)').setBackground(FDL_PALETTE.FORMULA_BG).setFontWeight('bold');
  sh.getRange('G9').setFormula('=SUMIFS(KeHoach_MonHoc!D5:D54,KeHoach_MonHoc!N5:N54,TRUE,KeHoach_MonHoc!K5:K54,"")').setBackground(FDL_PALETTE.FORMULA_BG).setHorizontalAlignment('center').setFontWeight('bold');

  sh.getRange('H9:I9').merge().setValue('Điểm TB tối thiểu cần đạt (TC còn lại)').setBackground(FDL_PALETTE.FORMULA_BG).setFontWeight('bold');
  sh.getRange('J9:K9').merge().setFormula(
    '=IF(G9=0,"Hoàn tất",IF(CaiDat!C6="Chỉ Hệ 10",IFERROR((D9*(SUMIFS(KeHoach_MonHoc!D5:D54,KeHoach_MonHoc!N5:N54,TRUE,KeHoach_MonHoc!K5:K54,">=0")+G9)-SUM(KeHoach_MonHoc!Q5:Q54))/G9,0),IFERROR((D9*(SUMIFS(KeHoach_MonHoc!D5:D54,KeHoach_MonHoc!N5:N54,TRUE,KeHoach_MonHoc!M5:M54,">=0")+G9)-SUM(KeHoach_MonHoc!P5:P54))/G9,0)))'
  ).setBackground(FDL_PALETTE.MINT_LIGHT).setFontColor(FDL_PALETTE.MINT_DARK).setNumberFormat('0.00').setHorizontalAlignment('center').setFontWeight('bold').setFontSize(12);

  sh.getRange('B10:C10').merge().setValue('Mục tiêu Săn Học Bổng kỳ này').setBackground(FDL_PALETTE.FORMULA_BG).setFontWeight('bold');
  sh.getRange('D10').setValue('Học bổng Giỏi').setBackground(FDL_PALETTE.INPUT_BG).setHorizontalAlignment('center').setFontWeight('bold').setFontColor('#B45309')
    .setNote('Chọn mức Học bổng bạn muốn săn cho kỳ đang học.\nÔ J10 & K10 sẽ tự hiển thị GPA tối thiểu cần đạt và Tiền Học Bổng dự kiến nhận được.');
  var dvHb = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Học bổng Khá', 'Học bổng Giỏi', 'Học bổng Xuất sắc'], true)
    .setAllowInvalid(false).build();
  sh.getRange('D10').setDataValidation(dvHb);

  sh.getRange('E10:F10').merge().setValue('TC đang học (kỳ hiện tại)').setBackground(FDL_PALETTE.FORMULA_BG).setFontWeight('bold');
  sh.getRange('G10').setFormula('=SUMIFS(KeHoach_MonHoc!D5:D54,KeHoach_MonHoc!H5:H54,"Đang học",KeHoach_MonHoc!N5:N54,TRUE)').setBackground(FDL_PALETTE.FORMULA_BG).setHorizontalAlignment('center').setFontWeight('bold');

  sh.getRange('H10:I10').merge().setValue('Điều kiện GPA & Tiền HB dự kiến').setBackground(FDL_PALETTE.FORMULA_BG).setFontWeight('bold');
  sh.getRange('J10').setFormula(
    '=IF(CaiDat!C6="Chỉ Hệ 10",IF(D10="Học bổng Xuất sắc",CaiDat!C14,IF(D10="Học bổng Giỏi",CaiDat!C13,CaiDat!C12)),IF(D10="Học bổng Xuất sắc",CaiDat!D14,IF(D10="Học bổng Giỏi",CaiDat!D13,CaiDat!D12)))'
  ).setBackground('#FEF3C7').setFontColor('#92400E').setNumberFormat('0.00').setHorizontalAlignment('center').setFontWeight('bold').setFontSize(12);
  sh.getRange('K10').setFormula(
    '=G10*CaiDat!C15*IF(D10="Học bổng Xuất sắc",CaiDat!E14,IF(D10="Học bổng Giỏi",CaiDat!E13,CaiDat!E12))'
  ).setBackground('#FEF3C7').setFontColor('#B91C1C').setNumberFormat('#,##0" đ"').setHorizontalAlignment('center').setFontWeight('bold').setFontSize(11);

  sh.getRange('B11:K11').merge()
    .setFormula(
      '=IF(G10<CaiDat!C10,"Cảnh báo Học Bổng: Kỳ này mới có "&G10&" TC đang học (yêu cầu tối thiểu "&CaiDat!C10&" TC/kỳ để xét HB).","Săn "&D10&": Cần đạt GPA >= "&TEXT(J10,"0.00")&", ĐRL >= "&CaiDat!C11&", 0 môn rớt & Đúng tiến độ -> Nhận ngay "&TEXT(K10,"#,##0")&" đ!")'
    )
    .setBackground('#FFFBEB').setFontColor('#92400E').setFontWeight('bold').setFontSize(9.5);

  sh.getRange('B9:K11').setBorder(true, true, true, true, true, true, FDL_PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.setRowHeight(9, 28);
  sh.setRowHeight(10, 28);
  sh.setRowHeight(11, 26);

  // --- HÀNG 14-24: BẢNG TỔNG HỢP 8 HỌC KỲ & XẾP LOẠI HỌC BỔNG + TIỀN HỌC BỔNG THEO % TÍN CHỈ ---
  sh.getRange('B14:K14').merge()
    .setValue('1. TIẾN ĐỘ & KẾT QUẢ XÉT HỌC BỔNG TỪNG HỌC KỲ (CHU KỲ THEO KỲ)')
    .setBackground(FDL_PALETTE.HEADER_BG)
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(10);
  sh.setRowHeight(14, 26);

  sh.getRange('B15:K15').setValues([[
    'Học kỳ', 'TC KH', 'TC Đạt', 'GPA Hệ 10', 'GPA Hệ 4',
    'Điểm RL', 'Tiến độ kỳ', 'Xếp loại Học Bổng', 'Tiền HB Dự kiến', 'Điều kiện / Ghi chú Học Bổng'
  ]]).setBackground(FDL_PALETTE.SUBHEADER_BG).setFontWeight('bold').setHorizontalAlignment('center');
  sh.setRowHeight(15, 28);

  for (var k = 1; k <= 8; k++) {
    var row = 15 + k;
    sh.getRange(row, 2).setValue('Kỳ ' + k).setFontWeight('bold').setHorizontalAlignment('center').setBackground(FDL_PALETTE.FORMULA_BG);
    sh.getRange(row, 3).setFormula('=SUMIF(KeHoach_MonHoc!$E$5:$E$54,' + k + ',KeHoach_MonHoc!$D$5:$D$54)').setHorizontalAlignment('center').setBackground(FDL_PALETTE.FORMULA_BG);
    sh.getRange(row, 4).setFormula('=SUMIF(KeHoach_MonHoc!$F$5:$F$54,' + k + ',KeHoach_MonHoc!$O$5:$O$54)').setHorizontalAlignment('center').setBackground(FDL_PALETTE.FORMULA_BG);

    sh.getRange(row, 5).setFormula(
      '=IF(CaiDat!$C$6="Chỉ Hệ 4","—",IFERROR(SUMIFS(KeHoach_MonHoc!$Q$5:$Q$54,KeHoach_MonHoc!$F$5:$F$54,' + k + ',KeHoach_MonHoc!$N$5:$N$54,TRUE,KeHoach_MonHoc!$K$5:$K$54,">=0")/SUMIFS(KeHoach_MonHoc!$D$5:$D$54,KeHoach_MonHoc!$F$5:$F$54,' + k + ',KeHoach_MonHoc!$N$5:$N$54,TRUE,KeHoach_MonHoc!$K$5:$K$54,">=0"),""))'
    ).setHorizontalAlignment('center').setNumberFormat('0.00').setBackground(FDL_PALETTE.FORMULA_BG);

    sh.getRange(row, 6).setFormula(
      '=IF(CaiDat!$C$6="Chỉ Hệ 10","—",IFERROR(SUMIFS(KeHoach_MonHoc!$P$5:$P$54,KeHoach_MonHoc!$F$5:$F$54,' + k + ',KeHoach_MonHoc!$N$5:$N$54,TRUE,KeHoach_MonHoc!$M$5:$M$54,">=0")/SUMIFS(KeHoach_MonHoc!$D$5:$D$54,KeHoach_MonHoc!$F$5:$F$54,' + k + ',KeHoach_MonHoc!$N$5:$N$54,TRUE,KeHoach_MonHoc!$M$5:$M$54,">=0"),""))'
    ).setHorizontalAlignment('center').setNumberFormat('0.00').setBackground(FDL_PALETTE.FORMULA_BG);

    sh.getRange(row, 7).setFormula('=CaiDat!H' + (15 + k)).setHorizontalAlignment('center').setBackground(FDL_PALETTE.FORMULA_BG);

    // Giai đoạn / Tiến độ kỳ (Cột H): Kiểm tra không có môn rớt trong kỳ & không có môn trễ tiến độ
    sh.getRange(row, 8).setFormula(
      '=IF(AND(E' + row + '="",F' + row + '=""),"Đang học",IF(COUNTIFS(KeHoach_MonHoc!$F$5:$F$54,' + k + ',KeHoach_MonHoc!$H$5:$H$54,"Học lại")>0,"Có môn rớt",IF(D' + row + '<C' + row + ',"Thiếu TC KH","Đúng tiến độ")))'
    ).setHorizontalAlignment('center').setBackground(FDL_PALETTE.FORMULA_BG);

    // Xếp loại Học Bổng (Cột I): Đúng tiến độ + 0 môn rớt/học lại trong kỳ + Đủ TC tối thiểu + Đủ ĐRL + Đạt ngưỡng GPA
    var activeGpaCell = 'IF(CaiDat!$C$6="Chỉ Hệ 10",E' + row + ',F' + row + ')';
    var xsThresh = 'IF(CaiDat!$C$6="Chỉ Hệ 10",CaiDat!$C$14,CaiDat!$D$14)';
    var gThresh = 'IF(CaiDat!$C$6="Chỉ Hệ 10",CaiDat!$C$13,CaiDat!$D$13)';
    var kThresh = 'IF(CaiDat!$C$6="Chỉ Hệ 10",CaiDat!$C$12,CaiDat!$D$12)';

    sh.getRange(row, 9).setFormula(
      '=IF(AND(E' + row + '="",F' + row + '=""),"",IF(OR(H' + row + '<>"Đúng tiến độ",D' + row + '<CaiDat!$C$10,G' + row + '<CaiDat!$C$11),"Chưa đạt",IF(' + activeGpaCell + '>=' + xsThresh + ',"Đạt HB Xuất sắc",IF(' + activeGpaCell + '>=' + gThresh + ',"Đạt HB Giỏi",IF(' + activeGpaCell + '>=' + kThresh + ',"Đạt HB Khá","Chưa đạt")))))'
    ).setHorizontalAlignment('center').setFontWeight('bold').setBackground(FDL_PALETTE.FORMULA_BG);

    // Tiền Học Bổng dự kiến (Cột J): TC Đạt (tín chỉ đã đóng trong kỳ) * Đơn giá 1 TC * % HB (30% / 50% / 100%)
    sh.getRange(row, 10).setFormula(
      '=IF(I' + row + '="Đạt HB Xuất sắc",D' + row + '*CaiDat!$C$15*CaiDat!$E$14,IF(I' + row + '="Đạt HB Giỏi",D' + row + '*CaiDat!$C$15*CaiDat!$E$13,IF(I' + row + '="Đạt HB Khá",D' + row + '*CaiDat!$C$15*CaiDat!$E$12,0)))'
    ).setHorizontalAlignment('right').setNumberFormat('#,##0" đ"').setFontWeight('bold').setFontColor('#B91C1C').setBackground(FDL_PALETTE.FORMULA_BG);

    // Lý do / Điều kiện Học Bổng (Cột K)
    sh.getRange(row, 11).setFormula(
      '=IF(I' + row + '="","Chưa chốt điểm",IF(I' + row + '="Đạt HB Xuất sắc","Thưởng "&TEXT(CaiDat!$E$14,"0%")&" HP ("&D' + row + '&" TC)",IF(I' + row + '="Đạt HB Giỏi","Thưởng "&TEXT(CaiDat!$E$13,"0%")&" HP ("&D' + row + '&" TC)",IF(I' + row + '="Đạt HB Khá","Thưởng "&TEXT(CaiDat!$E$12,"0%")&" HP ("&D' + row + '&" TC)",IF(H' + row + '<>"Đúng tiến độ",H' + row + ',IF(D' + row + '<CaiDat!$C$10,"Thiếu TC (<"&CaiDat!$C$10&")",IF(G' + row + '<CaiDat!$C$11,"Thiếu ĐRL (<"&CaiDat!$C$11&")","GPA chưa đạt Khá")))))))'
    ).setHorizontalAlignment('center').setBackground(FDL_PALETTE.FORMULA_BG);
  }
  sh.getRange('B15:K23').setBorder(true, true, true, true, true, true, FDL_PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  var hbRules = [];
  hbRules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextStartsWith('Đạt HB').setBackground(FDL_PALETTE.OK_BG).setFontColor(FDL_PALETTE.OK_TEXT).setBold(true)
    .setRanges([sh.getRange('I16:I23')]).build());
  hbRules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('Chưa đạt').setBackground(FDL_PALETTE.WARN_BG).setFontColor(FDL_PALETTE.WARN_TEXT)
    .setRanges([sh.getRange('I16:I23')]).build());
  hbRules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('Đúng tiến độ').setBackground(FDL_PALETTE.OK_BG).setFontColor(FDL_PALETTE.OK_TEXT)
    .setRanges([sh.getRange('H16:H23')]).build());
  hbRules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('Có môn rớt').setBackground(FDL_PALETTE.WARN_BG).setFontColor(FDL_PALETTE.WARN_TEXT).setBold(true)
    .setRanges([sh.getRange('H16:H23')]).build());
  sh.setConditionalFormatRules(hbRules);

  // --- HÀNG 25-32: BẢNG KHỐI KIẾN THỨC & THỐNG KÊ ---
  sh.getRange('B25:F25').merge()
    .setValue('2. TIẾN ĐỘ THEO KHỐI KIẾN THỨC')
    .setBackground(FDL_PALETTE.HEADER_BG).setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(10);
  sh.getRange('B26:F26').setValues([['Khối kiến thức', 'TC Yêu cầu', 'TC Đã đạt', 'Còn thiếu', '% Hoàn thành']])
    .setBackground(FDL_PALETTE.SUBHEADER_BG).setFontWeight('bold').setHorizontalAlignment('center');

  for (var b = 0; b < 6; b++) {
    var rb = 27 + b;
    var cbRow = 7 + b;
    sh.getRange(rb, 2).setFormula('=CaiDat!G' + cbRow).setBackground(FDL_PALETTE.FORMULA_BG).setFontWeight('bold');
    sh.getRange(rb, 3).setFormula('=CaiDat!H' + cbRow).setHorizontalAlignment('center').setBackground(FDL_PALETTE.FORMULA_BG);
    sh.getRange(rb, 4).setFormula('=SUMIF(KeHoach_MonHoc!$C$5:$C$54,B' + rb + ',KeHoach_MonHoc!$O$5:$O$54)').setHorizontalAlignment('center').setBackground(FDL_PALETTE.FORMULA_BG);
    sh.getRange(rb, 5).setFormula('=MAX(0,C' + rb + '-D' + rb + ')').setHorizontalAlignment('center').setBackground(FDL_PALETTE.FORMULA_BG);
    sh.getRange(rb, 6).setFormula('=IFERROR(D' + rb + '/C' + rb + ',0)').setHorizontalAlignment('center').setNumberFormat('0%').setBackground(FDL_PALETTE.FORMULA_BG);
  }
  sh.getRange('B26:F32').setBorder(true, true, true, true, true, true, FDL_PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  sh.getRange('H25:I25').merge()
    .setValue('3. TRẠNG THÁI & PHỔ ĐIỂM')
    .setBackground(FDL_PALETTE.HEADER_BG).setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(10);
  sh.getRange('H26:I26').setValues([['Trạng thái môn', 'Số môn']])
    .setBackground(FDL_PALETTE.SUBHEADER_BG).setFontWeight('bold').setHorizontalAlignment('center');

  var statuses = ['Đã qua', 'Đang học', 'Chưa học', 'Học lại', 'Cải thiện'];
  statuses.forEach(function (st, idx) {
    var rs = 27 + idx;
    sh.getRange(rs, 8).setValue(st).setBackground(FDL_PALETTE.FORMULA_BG).setFontWeight('bold');
    sh.getRange(rs, 9).setFormula('=COUNTIF(KeHoach_MonHoc!$H$5:$H$54,H' + rs + ')').setHorizontalAlignment('center').setBackground(FDL_PALETTE.FORMULA_BG);
  });

  sh.getRange('H34:I34').setValues([['Điểm chữ', 'Số môn']]).setBackground(FDL_PALETTE.SUBHEADER_BG).setFontWeight('bold').setHorizontalAlignment('center');
  var grades = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'F'];
  grades.forEach(function (g, idx) {
    var rg = 35 + idx;
    sh.getRange(rg, 8).setValue(g).setHorizontalAlignment('center').setBackground(FDL_PALETTE.FORMULA_BG).setFontWeight('bold');
    sh.getRange(rg, 9).setFormula('=COUNTIF(KeHoach_MonHoc!$L$5:$L$54,H' + rg + ')').setHorizontalAlignment('center').setBackground(FDL_PALETTE.FORMULA_BG);
  });
  sh.getRange('H26:I31').setBorder(true, true, true, true, true, true, FDL_PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange('H34:I43').setBorder(true, true, true, true, true, true, FDL_PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);

  // --- HÀNG 34-43: MÔN CẦN HỌC LẠI & CẢI THIỆN ---
  sh.getRange('B34:F34').merge()
    .setValue('4. ƯU TIÊN HỌC LẠI & HỌC CẢI THIỆN (KÉO GPA NHANH)')
    .setBackground('#991B1B').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(10);
  sh.getRange('B35:F35').setValues([['Mã môn', 'Tên môn học', 'Số TC', 'Điểm TK', 'Hành động']])
    .setBackground('#FEE2E2').setFontColor('#991B1B').setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange('B36').setFormula(
    '=IFERROR(SORT(FILTER({KeHoach_MonHoc!A5:A54,KeHoach_MonHoc!B5:B54,KeHoach_MonHoc!D5:D54,KeHoach_MonHoc!K5:K54,IF(KeHoach_MonHoc!K5:K54<CaiDat!C7,"Học lại ("&KeHoach_MonHoc!R5:R54&")","Cải thiện ("&KeHoach_MonHoc!R5:R54&")")},KeHoach_MonHoc!N5:N54=TRUE,KeHoach_MonHoc!K5:K54<>"",KeHoach_MonHoc!K5:K54<=6.5),4,TRUE),"Không có môn nào dưới 6.5")'
  );
  sh.getRange('B36:F43').setBackground('#FFFDFD').setBorder(true, true, true, true, true, true, '#FECACA', SpreadsheetApp.BorderStyle.SOLID);

  // --- 6 BIỂU ĐỒ TRỰC QUAN ---
  var chart1 = sh.newChart()
    .setChartType(Charts.ChartType.LINE)
    .addRange(sh.getRange('B15:B23'))
    .addRange(sh.getRange('E15:F23'))
    .setNumHeaders(1)
    .setPosition(45, 2, 0, 0)
    .setOption('title', 'Biến động GPA qua từng Học kỳ')
    .setOption('width', 480)
    .setOption('height', 260)
    .setOption('colors', ['#1E3A8A', '#B91C1C'])
    .setOption('pointSize', 5)
    .build();
  sh.insertChart(chart1);

  var chart2 = sh.newChart()
    .setChartType(Charts.ChartType.COLUMN)
    .addRange(sh.getRange('B15:D23'))
    .setNumHeaders(1)
    .setPosition(45, 7, 0, 0)
    .setOption('title', 'Tín chỉ Kế hoạch vs Đã đạt theo Kỳ')
    .setOption('width', 480)
    .setOption('height', 260)
    .setOption('colors', ['#94A3B8', '#0F2942'])
    .build();
  sh.insertChart(chart2);

  var chart3 = sh.newChart()
    .setChartType(Charts.ChartType.COLUMN)
    .addRange(sh.getRange('B15:B23'))
    .addRange(sh.getRange('G15:G23'))
    .setNumHeaders(1)
    .setPosition(59, 2, 0, 0)
    .setOption('title', 'Điểm Rèn luyện qua từng Học kỳ')
    .setOption('width', 480)
    .setOption('height', 260)
    .setOption('colors', ['#1E3A8A'])
    .setOption('legend', { position: 'none' })
    .build();
  sh.insertChart(chart3);

  var chart4 = sh.newChart()
    .setChartType(Charts.ChartType.BAR)
    .addRange(sh.getRange('B26:D32'))
    .setNumHeaders(1)
    .setPosition(59, 7, 0, 0)
    .setOption('title', 'Tín chỉ Yêu cầu vs Đã đạt theo Khối kiến thức')
    .setOption('width', 480)
    .setOption('height', 260)
    .setOption('colors', ['#CBD5E1', '#B91C1C'])
    .build();
  sh.insertChart(chart4);

  var chart5 = sh.newChart()
    .setChartType(Charts.ChartType.PIE)
    .addRange(sh.getRange('H26:I31'))
    .setNumHeaders(1)
    .setPosition(73, 2, 0, 0)
    .setOption('title', 'Phân bổ Trạng thái Môn học')
    .setOption('width', 480)
    .setOption('height', 260)
    .setOption('colors', ['#0F2942', '#2563EB', '#94A3B8', '#B91C1C', '#F59E0B'])
    .build();
  sh.insertChart(chart5);

  var chart6 = sh.newChart()
    .setChartType(Charts.ChartType.COLUMN)
    .addRange(sh.getRange('H34:I43'))
    .setNumHeaders(1)
    .setPosition(73, 7, 0, 0)
    .setOption('title', 'Phổ Điểm chữ đã đạt (A+ đến F)')
    .setOption('width', 480)
    .setOption('height', 260)
    .setOption('colors', ['#B91C1C'])
    .setOption('legend', { position: 'none' })
    .build();
  sh.insertChart(chart6);
}

/**
 * Tab 4: HDSD — Hướng dẫn nhanh 3 bước cho sinh viên mới /copy file.
 */
function buildHdsdSheet_(sh) {
  sh.setTabColor('#0EA5E9');
  sh.setHiddenGridlines(true);
  sh.setColumnWidth(1, 30);
  sh.setColumnWidth(2, 760);

  sh.getRange('B2').setValue('HƯỚNG DẪN SỬ DỤNG KẾ HOẠCH HỌC TẬP & SĂN HỌC BỔNG (3 BƯỚC)')
    .setBackground(FDL_PALETTE.MINT_DARK)
    .setFontColor('#FFFFFF')
    .setFontSize(13)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sh.setRowHeight(2, 38);

  var steps = [
    ['Bước 1: Chọn Hệ điểm & Tiêu chuẩn Học Bổng (Tab CaiDat)', 'Tại ô C6, chọn đúng hệ điểm trường bạn đang dùng ("Chỉ Hệ 10", "Chỉ Hệ 4" hoặc "Cả Hệ 10 & Hệ 4"). Chỉnh lại TC tối thiểu/kỳ (ô C10), Điểm Rèn luyện (ô C11) và các ngưỡng Học bổng Khá / Giỏi / Xuất sắc (dòng 12-14).'],
    ['Bước 2: Nhập lộ trình môn học & điểm (Tab KeHoach_MonHoc)', 'Chỉ nhập vào các ô nền TRẮNG (Mã môn, Tên môn, Khối, Số TC, Kỳ kế hoạch/thực tế, Điểm L1). Nếu học lại/cải thiện, nhập điểm mới vào cột J — hệ thống tự tính lại điểm mà không cộng trùng tín chỉ.'],
    ['Bước 3: Săn Học Bổng & Tính GPA mục tiêu (Tab Dashboard)', 'Chọn mức Học bổng muốn săn ở ô D10 để biết ngay điều kiện GPA & ĐRL cần đạt cho kỳ đang học. Theo dõi cột "Xếp loại Học Bổng" & "Lý do / Ghi chú Học Bổng" ở bảng 8 học kỳ.']
  ];

  var r = 4;
  steps.forEach(function (st) {
    sh.getRange(r, 2).setValue(st[0])
      .setBackground(FDL_PALETTE.SUBHEADER_BG)
      .setFontColor(FDL_PALETTE.MINT_DARK)
      .setFontWeight('bold')
      .setFontSize(11);
    sh.setRowHeight(r, 28);

    sh.getRange(r + 1, 2).setValue(st[1])
      .setBackground('#FFFFFF')
      .setFontColor(FDL_PALETTE.SLATE_TEXT)
      .setWrap(true)
      .setFontSize(10);
    sh.setRowHeight(r + 1, 48);
    sh.getRange(r, 2, 2, 1).setBorder(true, true, true, true, true, true, FDL_PALETTE.BORDER, SpreadsheetApp.BorderStyle.SOLID);
    r += 3;
  });
}
