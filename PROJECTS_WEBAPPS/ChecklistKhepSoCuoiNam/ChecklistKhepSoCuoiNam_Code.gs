/**
 * ============================================================================
 * FILE ĐI LÀM — DÒNG BUM ORDER (GOOGLE SHEETS THUẦN)
 * SẢN PHẨM: CHECKLIST 35 ĐẦU VIỆC KHÉP SỔ CUỐI NĂM & QUYẾT TOÁN THUẾ SME
 * CHUẨN ÁP DỤNG: THÔNG TƯ 133/2016/TT-BTC & THÔNG TƯ 200/2014/TT-BTC (2026)
 * ============================================================================
 * HƯỚNG DẪN SỬ DỤNG CHO ADMIN (TẠO FILE BÀN GIAO):
 * 1. Tạo 1 Google Sheet mới trong Google Drive (02_BAN_NHAP_DEV).
 * 2. Mở Tiện ích mở rộng -> Apps Script -> Dán toàn bộ file này vào và bấm Lưu.
 * 3. Chọn hàm `buildChecklistKhepSoCuoiNam` ở thanh trên -> bấm ▶ Chạy (1 lần duy nhất).
 * 4. Sau khi Sheet dựng xong, có thể xóa code trong Apps Script (hoặc giữ nguyên vì
 *    không có onOpen/menu thừa) -> chuyển file sang 01_BAN_CHINH_THUC_BAN_KHACH lấy link /copy.
 *
 * Lưu ý: Sheet chạy 100% bằng công thức Google Sheets thuần (COUNTIF, SPARKLINE, Checkbox),
 * khách /copy về dùng ngay, KHÔNG cần ủy quyền Apps Script.
 */

const APP_TITLE = 'CHECKLIST 35 ĐẦU VIỆC KHÉP SỔ CUỐI NĂM & QUYẾT TOÁN THUẾ SME (TT133/200 - 2026) v1.0 — FILE ĐI LÀM';
const SHEET_NAME = 'Checklist Khép Sổ 2026';

function buildChecklistKhepSoCuoiNam() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw Error('Không tìm thấy Spreadsheet đang mở.');

  // Đổi tên file chuẩn FILE ĐI LÀM
  const currentName = ss.getName();
  if (currentName !== APP_TITLE && !currentName.startsWith('Bản sao của')) {
    ss.rename(APP_TITLE);
  }

  // Tạo hoặc làm sạch sheet chính
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.getSheets()[0];
    sh.setName(SHEET_NAME);
  }
  sh.clear();
  sh.clearConditionalFormatRules();
  if (sh.getFilter()) sh.getFilter().remove();

  // Xóa các sheet trống thừa khác để bàn giao sạch 1 tab duy nhất
  ss.getSheets().forEach(s => {
    if (s.getSheetId() !== sh.getSheetId()) {
      ss.deleteSheet(s);
    }
  });

  const tasks = get35YearEndTasks_(); // Đúng 35 đầu việc
  const startRow = 9;
  const endRow = startRow + tasks.length - 1; // Row 43

  // Đảm bảo đủ hàng & cột (8 cột A..H)
  if (sh.getMaxRows() < endRow + 5) {
    sh.insertRowsAfter(sh.getMaxRows(), endRow + 5 - sh.getMaxRows());
  }
  if (sh.getMaxColumns() > 8) {
    sh.deleteColumns(9, sh.getMaxColumns() - 8);
  }

  // 1. HEADER BANNER (Rows 1-3)
  sh.getRange('A1:H1').merge()
    .setValue('CHECKLIST 35 ĐẦU VIỆC KHÉP SỔ CUỐI NĂM & QUYẾT TOÁN THUẾ SME')
    .setBackground('#059669')
    .setFontColor('#FFFFFF')
    .setFontFamily('Google Sans, Arial, sans-serif')
    .setFontSize(14)
    .setFontWeight('bold')
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('left');
  sh.setRowHeight(1, 42);

  sh.getRange('A2:H2').merge()
    .setValue('Chuẩn Thông tư 133/2016 & Thông tư 200/2014 | Cập nhật quy định Hóa đơn điện tử, BHXH & Thuế 2026 — Dành cho Kế toán Tổng hợp / Kế toán Thuế')
    .setBackground('#ECFDF5')
    .setFontColor('#065F46')
    .setFontFamily('Google Sans, Arial, sans-serif')
    .setFontSize(10)
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('left');
  sh.setRowHeight(2, 28);
  sh.setRowHeight(3, 10);

  // 2. BẢNG TỔNG HỢP TIẾN ĐỘ (Rows 4-6) - 100% công thức thuần
  sh.getRange('A4:B4').merge().setValue('TỔNG ĐẦU VIỆC');
  sh.getRange('C4').setValue('ĐÃ HOÀN THÀNH');
  sh.getRange('D4').setValue('CÒN LẠI');
  sh.getRange('E4').setValue('TIẾN ĐỘ (%)');
  sh.getRange('F4:H4').merge().setValue('THANH TIẾN ĐỘ TRỰC QUAN');

  sh.getRange('A4:H4')
    .setBackground('#F1F5F9')
    .setFontColor('#475569')
    .setFontSize(9)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sh.setRowHeight(4, 24);

  sh.getRange('A5:B5').merge().setFormula(`=COUNTA(D${startRow}:D${endRow})`);
  sh.getRange('C5').setFormula(`=COUNTIF(B${startRow}:B${endRow}, TRUE)`).setFontColor('#059669');
  sh.getRange('D5').setFormula(`=COUNTA(D${startRow}:D${endRow})-COUNTIF(B${startRow}:B${endRow}, TRUE)`).setFontColor('#DC2626');
  sh.getRange('E5').setFormula(`=IFERROR(COUNTIF(B${startRow}:B${endRow}, TRUE)/COUNTA(D${startRow}:D${endRow}), 0)`).setNumberFormat('0%').setFontColor('#0F172A');
  sh.getRange('F5:H5').merge()
    .setFormula(`=SPARKLINE(E5, {"charttype","bar";"max",1;"color1","#059669";"color2","#E2E8F0"})`);

  sh.getRange('A5:H5')
    .setBackground('#FFFFFF')
    .setFontSize(13)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
  sh.setRowHeight(5, 34);
  sh.setRowHeight(6, 10);

  // 3. TIÊU ĐỀ BẢNG (Row 8)
  sh.setRowHeight(7, 6);
  const headers = [[
    'STT',
    'Xong',
    'Nhóm công việc',
    'Đầu việc cần thực hiện (What)',
    'Chứng từ / Nơi đối chiếu (Where)',
    'Lưu ý rủi ro xuất toán & Thời hạn (Why & When)',
    'Phụ trách',
    'Ghi chú nội bộ'
  ]];
  sh.getRange('A8:H8')
    .setValues(headers)
    .setBackground('#0F172A')
    .setFontColor('#FFFFFF')
    .setFontFamily('Google Sans, Arial, sans-serif')
    .setFontSize(10)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true);
  sh.setRowHeight(8, 36);

  // 4. ĐỔ 35 ĐẦU VIỆC (Rows 9..43)
  const rows = tasks.map((t, idx) => [
    idx + 1,
    false,
    t.group,
    t.task,
    t.docs,
    t.note,
    t.owner,
    ''
  ]);

  const dataRange = sh.getRange(startRow, 1, tasks.length, 8);
  dataRange.setValues(rows)
    .setFontFamily('Google Sans, Arial, sans-serif')
    .setFontSize(10)
    .setFontColor('#1E293B')
    .setVerticalAlignment('middle')
    .setWrap(true)
    .setBorder(true, true, true, true, true, true, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);

  // Gắn Checkbox cột B
  sh.getRange(startRow, 2, tasks.length, 1).insertCheckboxes();

  // Căn lề từng cột & tô màu nhẹ theo nhóm
  sh.getRange(startRow, 1, tasks.length, 2).setHorizontalAlignment('center');
  sh.getRange(startRow, 3, tasks.length, 1).setFontWeight('bold').setFontColor('#065F46');
  sh.getRange(startRow, 7, tasks.length, 1).setHorizontalAlignment('center');

  // Tô nền xen kẽ dịu mắt
  const bgColors = tasks.map((_, i) => {
    const bg = i % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    return [bg, bg, '#F0FDF4', bg, bg, bg, bg, bg];
  });
  dataRange.setBackgrounds(bgColors);

  // Chiều cao dòng thoáng dễ đọc
  for (let r = startRow; r <= endRow; r++) {
    sh.setRowHeight(r, 46);
  }

  // 5. ĐỘ RỘNG CỘT CHUẨN
  const widths = [48, 56, 185, 310, 230, 290, 120, 180];
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));

  // 6. CONDITIONAL FORMATTING: Tick xong -> nền Mint nhạt + gạch ngang đầu việc
  const ruleDoneRow = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(`=$B${startRow}=TRUE`)
    .setBackground('#ECFDF5')
    .setRanges([sh.getRange(startRow, 1, tasks.length, 8)])
    .build();

  const ruleStrikeTask = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(`=$B${startRow}=TRUE`)
    .setStrikethrough(true)
    .setFontColor('#64748B')
    .setRanges([sh.getRange(startRow, 4, tasks.length, 1)])
    .build();

  sh.setConditionalFormatRules([ruleDoneRow, ruleStrikeTask]);

  // 7. CỐ ĐỊNH TIÊU ĐỀ & BẬT FILTER
  sh.setFrozenRows(8);
  sh.getRange(8, 1, tasks.length + 1, 8).createFilter();
  sh.setHiddenGridlines(false);

  SpreadsheetApp.flush();
  ss.toast('Đã dựng xong Checklist 35 đầu việc khép sổ cuối năm!', 'FILE ĐI LÀM', 6);
}

/**
 * Danh sách đúng 35 đầu việc thực chiến chia theo 6 giai đoạn khép sổ cuối năm
 */
function get35YearEndTasks_() {
  return [
    // NHÓM 1: TIỀN MẶT & TIỀN GỬI NGÂN HÀNG (5)
    {
      group: '1. Tiền & Ngân hàng',
      task: 'Kiểm kê quỹ tiền mặt thực tế cuối ngày 31/12 và lập Biên bản kiểm kê quỹ',
      docs: 'Sổ quỹ tiền mặt, Biên bản kiểm kê quỹ có chữ ký Thủ quỹ & Giám đốc',
      note: 'Quỹ tiền mặt âm hoặc tồn ảo quá lớn dễ bị thuế soi chi phí lãi vay',
      owner: 'KT Thanh toán'
    },
    {
      group: '1. Tiền & Ngân hàng',
      task: 'Đối chiếu số dư tất cả tài khoản ngân hàng (VND & ngoại tệ) đến 31/12',
      docs: 'Sổ phụ ngân hàng tháng 12, Giấy xác nhận số dư ngân hàng cuối năm',
      note: 'Số dư TK 112 trên sổ cái phải khớp tuyệt đối từng đồng với xác nhận NH',
      owner: 'KT Thanh toán'
    },
    {
      group: '1. Tiền & Ngân hàng',
      task: 'Đánh giá lại tỷ giá các khoản mục tiền tệ có gốc ngoại tệ cuối năm (TK 1122, 131, 331)',
      docs: 'Tỷ giá mua/bán của NHTM nơi giao dịch tại ngày 31/12, Bút toán TK 413',
      note: 'Bắt buộc theo TT 133/200; chênh lệch tỷ giá đánh giá lại có quy định tính thuế riêng',
      owner: 'KT Tổng hợp'
    },
    {
      group: '1. Tiền & Ngân hàng',
      task: 'Rà soát các khoản tiền đang chuyển, lãi tiền gửi & phí ngân hàng chưa hạch toán',
      docs: 'Sao kê ngân hàng, Giấy báo Có/Nợ tháng 12',
      note: 'Không bỏ sót lãi tiền gửi không kỳ hạn (doanh thu tài chính TK 515)',
      owner: 'KT Thanh toán'
    },
    {
      group: '1. Tiền & Ngân hàng',
      task: 'Kiểm tra tính hợp lệ thanh toán không dùng tiền mặt với hóa đơn từ 20 triệu đồng trở lên',
      docs: 'Ủy nhiệm chi, Sao kê chuyển khoản từ TK công ty sang TK nhà cung cấp',
      note: 'Thanh toán tiền mặt cho hóa đơn >= 20tr sẽ bị loại thuế GTGT & chi phí TNDN',
      owner: 'KT Thuế'
    },

    // NHÓM 2: CÔNG NỢ PHẢI THU, PHẢI TRẢ & TẠM ỨNG (6)
    {
      group: '2. Công nợ & Tạm ứng',
      task: 'Lập và gửi Biên bản đối chiếu công nợ với toàn bộ Khách hàng (TK 131) tại 31/12',
      docs: 'Biên bản đối chiếu công nợ có xác nhận 2 bên, Bảng tổng hợp công nợ 131',
      note: 'Hoàn tất trước 15/01 năm sau; kiểm tra các khoản người mua trả tiền trước',
      owner: 'KT Công nợ'
    },
    {
      group: '2. Công nợ & Tạm ứng',
      task: 'Lập và đối chiếu Biên bản công nợ với toàn bộ Nhà cung cấp (TK 331) tại 31/12',
      docs: 'Biên bản đối chiếu công nợ NCC, Hóa đơn & Hợp đồng mua vào',
      note: 'Chú ý các khoản trả trước cho người bán quá hạn chưa lấy hóa đơn',
      owner: 'KT Công nợ'
    },
    {
      group: '2. Công nợ & Tạm ứng',
      task: 'Thu hồi hoặc hoàn ứng toàn bộ các khoản Tạm ứng nhân viên (TK 141) tồn đọng',
      docs: 'Đề nghị tạm ứng, Giấy thanh toán tạm ứng, Hóa đơn chứng từ kèm theo',
      note: 'Tránh treo tạm ứng kéo dài qua nhiều năm gây nghi ngờ chi hộ / thu nhập cá nhân',
      owner: 'KT Thanh toán'
    },
    {
      group: '2. Công nợ & Tạm ứng',
      task: 'Rà soát nợ phải thu khó đòi và trích lập dự phòng (nếu có đủ hồ sơ theo quy định)',
      docs: 'Hợp đồng, Công văn đòi nợ, Biên bản xác nhận nợ quá hạn',
      note: 'Chỉ được tính chi phí hợp lý khi có đủ bằng chứng nợ quá hạn theo Thông tư 48',
      owner: 'KT Tổng hợp'
    },
    {
      group: '2. Công nợ & Tạm ứng',
      task: 'Kiểm tra các khoản vay ngân hàng, vay cá nhân & hạch toán đủ chi phí lãi vay (TK 341, 635)',
      docs: 'Hợp đồng tín dụng, Khế ước nhận nợ, Bảng tính lãi vay',
      note: 'Lưu ý trần lãi vay 20%/năm nếu vay cá nhân & giới hạn EBITDA nếu có giao dịch liên kết',
      owner: 'KT Tổng hợp'
    },
    {
      group: '2. Công nợ & Tạm ứng',
      task: 'Đối chiếu công nợ nội bộ, vốn góp chủ sở hữu & kiểm tra tiến độ góp vốn điều lệ',
      docs: 'Giấy phép ĐKKD, Chứng từ góp vốn (chuyển khoản nếu là tổ chức)',
      note: 'Nếu góp thiếu vốn điều lệ, phần lãi vay tương ứng vốn thiếu không được trừ TNDN',
      owner: 'KT Tổng hợp'
    },

    // NHÓM 3: HÀNG TỒN KHO, CCDC & TÀI SẢN CỐ ĐỊNH (6)
    {
      group: '3. Kho & Tài sản',
      task: 'Tổ chức kiểm kê hàng tồn kho thực tế cuối năm & đối chiếu với Sổ kho (TK 152, 155, 156)',
      docs: 'Biên bản kiểm kê kho cuối năm, Báo cáo Nhập - Xuất - Tồn',
      note: 'Xử lý hàng thừa/thiếu, hàng hết hạn/hỏng trước khi khóa sổ',
      owner: 'KT Kho'
    },
    {
      group: '3. Kho & Tài sản',
      task: 'Kiểm tra giá vốn hàng bán, phương pháp tính giá xuất kho (Bình quân / FIFO) tránh âm kho',
      docs: 'Bảng tính giá thành / Giá xuất kho tháng 1–12',
      note: 'Tuyệt đối không để tình trạng xuất âm kho tại bất kỳ thời điểm nào trong năm',
      owner: 'KT Kho'
    },
    {
      group: '3. Kho & Tài sản',
      task: 'Kiểm kê Tài sản cố định (TK 211) & chạy khấu hao đủ 12 tháng (TK 214)',
      docs: 'Thẻ TSCĐ, Bảng tính & phân bổ khấu hao TSCĐ, Hóa đơn mua tài sản',
      note: 'Kiểm tra khung thời gian khấu hao đúng TT 45/2013 & xe ô tô dưới 9 chỗ (trần 1,6 tỷ)',
      owner: 'KT Tài sản'
    },
    {
      group: '3. Kho & Tài sản',
      task: 'Rà soát Công cụ dụng cụ & Chi phí trả trước (TK 242) phân bổ hết kỳ cuối năm',
      docs: 'Bảng theo dõi phân bổ CCDC & Chi phí trả trước (thuê nhà, bảo hiểm, phần mềm)',
      note: 'Thời gian phân bổ CCDC tối đa không quá 36 tháng theo quy định thuế',
      owner: 'KT Tổng hợp'
    },
    {
      group: '3. Kho & Tài sản',
      task: 'Rà soát chi phí xây dựng cơ bản dở dang (TK 241) hoặc công trình hoàn thành bàn giao',
      docs: 'Biên bản nghiệm thu, Quyết toán khối lượng, Hợp đồng thi công',
      note: 'Kết chuyển sang TSCĐ hoặc ghi nhận giá vốn kịp thời khi đã bàn giao đưa vào sử dụng',
      owner: 'KT Tổng hợp'
    },
    {
      group: '3. Kho & Tài sản',
      task: 'Kiểm tra định mức tiêu hao nguyên vật liệu & lập bảng giải trình nếu có biến động bất thường',
      docs: 'Bảng định mức NVL, Lệnh sản xuất, Phiếu xuất kho sản xuất',
      note: 'Thuế thường kiểm tra phần vượt định mức hợp lý khi quyết toán doanh nghiệp sản xuất',
      owner: 'KT Giá thành'
    },

    // NHÓM 4: HÓA ĐƠN ĐIỆN TỬ, CHI PHÍ HỢP LỆ & THUẾ GTGT (6)
    {
      group: '4. Hóa đơn & Thuế GTGT',
      task: 'Đối chiếu toàn bộ Hóa đơn đầu ra trên phần mềm với dữ liệu Trang Thuế Điện Tử (hoadondientu.gdt.gov.vn)',
      docs: 'Bảng kê hóa đơn bán ra, Dữ liệu XML hóa đơn trên cổng Tổng cục Thuế',
      note: 'Phát hiện sớm hóa đơn xuất sai thời điểm, thiếu sót hoặc chưa gửi CQT cấp mã',
      owner: 'KT Thuế'
    },
    {
      group: '4. Hóa đơn & Thuế GTGT',
      task: 'Đối chiếu toàn bộ Hóa đơn đầu vào với Trang Hóa Đơn Điện Tử & lọc nhà cung cấp bỏ trốn',
      docs: 'Bảng kê hóa đơn mua vào, Tra cứu MST trạng thái hoạt động của NCC',
      note: 'Loại ngay hóa đơn của doanh nghiệp ngừng hoạt động / bỏ địa chỉ kinh doanh',
      owner: 'KT Thuế'
    },
    {
      group: '4. Hóa đơn & Thuế GTGT',
      task: 'Kiểm tra các hóa đơn điều chỉnh, thay thế, hủy trong năm đã kê khai bổ sung đúng kỳ chưa',
      docs: 'Biên bản thỏa thuận điều chỉnh/hủy hóa đơn, Tờ khai GTGT bổ sung',
      note: 'Tránh lệch doanh thu giữa Báo cáo tài chính và tổng các tờ khai GTGT 4 quý',
      owner: 'KT Thuế'
    },
    {
      group: '4. Hóa đơn & Thuế GTGT',
      task: 'Khớp số dư cuối kỳ TK 1331 & TK 33311 trên Bảng CĐPS với chỉ tiêu [43] / [40] Tờ khai GTGT Q4/T12',
      docs: 'Bảng cân đối phát sinh năm, Tờ khai thuế GTGT tháng 12 / Quý 4',
      note: 'Chỉ tiêu thuế GTGT còn được khấu trừ chuyển kỳ sau [43] phải khớp 100% với dư Nợ 1331',
      owner: 'KT Thuế'
    },
    {
      group: '4. Hóa đơn & Thuế GTGT',
      task: 'Rà soát & tách riêng các khoản chi phí không được trừ khi tính thuế TNDN (phạt thuế, chi không hóa đơn...)',
      docs: 'Bảng tổng hợp chi phí loại trừ (chỉ tiêu B4 trên tờ khai 03/TNDN)',
      note: 'Hạch toán kế toán bình thường nhưng phải loại ở chỉ tiêu B4 khi quyết toán TNDN',
      owner: 'KT Thuế'
    },
    {
      group: '4. Hóa đơn & Thuế GTGT',
      task: 'Kiểm tra đầy đủ hồ sơ chứng minh chi phí hợp lý: Hợp đồng, Nghiệm thu, Phiếu giao nhận, Vé máy bay...',
      docs: 'Bộ hồ sơ thanh toán từng khoản chi lớn (Marketing, Tư vấn, Vận chuyển, Tiếp khách)',
      note: 'Hóa đơn đơn lẻ không có hợp đồng/nghiệm thu rất dễ bị xuất toán khi thanh tra',
      owner: 'KT Thanh toán'
    },

    // NHÓM 5: TIỀN LƯƠNG, BHXH & QUYẾT TOÁN THUẾ TNCN (5)
    {
      group: '5. Lương, BHXH & TNCN',
      task: 'Đối chiếu quỹ lương hạch toán (TK 334) với Bảng lương thực tế & Chứng từ chi lương cả năm',
      docs: 'Bảng lương 12 tháng, Bảng chấm công, Ủy nhiệm chi / Phiếu chi lương có chữ ký',
      note: 'Chi phí lương chỉ được trừ TNDN nếu thực chi trước hạn nộp hồ sơ quyết toán (31/03)',
      owner: 'KT Tiền lương'
    },
    {
      group: '5. Lương, BHXH & TNCN',
      task: 'Đối chiếu số dư TK 3383, 3384, 3386 với Thông báo kết quả đóng BHXH (Mẫu C12-TS) tháng 12',
      docs: 'Thông báo C12-TS của cơ quan BHXH tháng 12, Chứng từ nộp tiền BHXH',
      note: 'Cập nhật mức đóng & quy định Luật BHXH mới áp dụng; tránh lệch số phải nộp cuối năm',
      owner: 'KT Tiền lương'
    },
    {
      group: '5. Lương, BHXH & TNCN',
      task: 'Thu thập đầy đủ CCCD/MST, Giấy ủy quyền quyết toán & Hồ sơ người phụ thuộc của nhân viên',
      docs: 'Mẫu 08/UQ-QTT-TNCN, Giấy khai sinh/hồ sơ chứng minh người phụ thuộc',
      note: 'Kiểm tra MST cá nhân & tình trạng trùng người phụ thuộc trước khi lên tờ khai 05/QTT',
      owner: 'HR / KT Lương'
    },
    {
      group: '5. Lương, BHXH & TNCN',
      task: 'Kiểm tra khấu trừ 10% thuế TNCN đối với lao động thời vụ / hợp đồng dưới 3 tháng & bản cam kết 08',
      docs: 'Hợp đồng dịch vụ/thời vụ, Bản cam kết 08/CK-TNCN, Chứng từ khấu trừ thuế TNCN điện tử',
      note: 'Thu nhập >= 2 triệu/lần không có cam kết 08 hợp lệ bắt buộc phải khấu trừ 10%',
      owner: 'KT Thuế'
    },
    {
      group: '5. Lương, BHXH & TNCN',
      task: 'Lập và nộp Tờ khai Quyết toán thuế TNCN (Mẫu 05/QTT-TNCN) & nộp số thuế còn thiếu (nếu có)',
      docs: 'Tờ khai 05/QTT-TNCN và các bảng kê 05-1BK, 05-2BK, 05-3BK trên HTKK/eTax',
      note: 'Hạn chót nộp hồ sơ & tiền thuế: ngày 31/03 năm sau',
      owner: 'KT Thuế'
    },

    // NHÓM 6: KẾT CHUYỂN, THUẾ TNDN & NỘP BCTC (7)
    {
      group: '6. Kết chuyển & BCTC',
      task: 'Kiểm tra lại toàn bộ định khoản doanh thu, giá vốn, chi phí và thực hiện bút toán kết chuyển cuối năm',
      docs: 'Bút toán kết chuyển 511, 515, 711, 632, 641, 642, 635, 811 sang TK 911 -> 421',
      note: 'Sau kết chuyển, toàn bộ tài khoản đầu 5, 6, 7, 8, 9 phải có số dư cuối kỳ bằng 0',
      owner: 'KT Tổng hợp'
    },
    {
      group: '6. Kết chuyển & BCTC',
      task: 'Rà soát Bảng cân đối phát sinh (CĐPS): kiểm tra các tài khoản có số dư ngược bên bất thường',
      docs: 'Bảng cân đối tài khoản phát sinh cả năm (bậc 1 & chi tiết)',
      note: 'TK 111, 112, 15x, 211 không được dư Có; 131 & 331 tách rõ dư Nợ/Có khi lên CĐKT',
      owner: 'KT Tổng hợp'
    },
    {
      group: '6. Kết chuyển & BCTC',
      task: 'Kiểm tra số thuế TNDN đã tạm nộp 4 quý đảm bảo >= 80% số thuế TNDN phải nộp cả năm',
      docs: 'Giấy nộp tiền NSNN 4 quý, Bảng tính dự kiến thuế TNDN năm',
      note: 'Nếu tạm nộp < 80% phải tính tiền chậm nộp cho phần thiếu kể từ sau ngày 30/01',
      owner: 'KT Thuế'
    },
    {
      group: '6. Kết chuyển & BCTC',
      task: 'Lập Tờ khai Quyết toán thuế TNDN (Mẫu 03/TNDN) & kiểm tra chuyển lỗ các năm trước (nếu có)',
      docs: 'Tờ khai 03/TNDN, Phụ lục 03-1A kết quả SXKD, Phụ lục chuyển lỗ 03-2A',
      note: 'Thời hạn chuyển lỗ tối đa 5 năm liên tục kể từ năm tiếp sau năm phát sinh lỗ',
      owner: 'KT Thuế'
    },
    {
      group: '6. Kết chuyển & BCTC',
      task: 'Lập bộ Báo cáo tài chính hoàn chỉnh (CĐKT, KQKD, Lưu chuyển tiền tệ, Thuyết minh BCTC)',
      docs: 'Bộ BCTC theo Thông tư 133 (hoặc TT 200) xuất định dạng XML từ HTKK',
      note: 'Kiểm tra tổng Tài sản = Tổng Nguồn vốn & khớp Lưu chuyển tiền tệ với tiền cuối kỳ',
      owner: 'KT Tổng hợp'
    },
    {
      group: '6. Kết chuyển & BCTC',
      task: 'Nộp Bộ BCTC + Quyết toán TNDN + Quyết toán TNCN qua cổng thuedientu.gdt.gov.vn & lưu biên nhận',
      docs: 'Thông báo chấp nhận hồ sơ khai thuế điện tử của Tổng cục Thuế (file PDF/Email)',
      note: 'Hạn chót: ngày cuối cùng của tháng thứ 3 kể từ ngày kết thúc năm tài chính (31/03)',
      owner: 'KT Thuế'
    },
    {
      group: '6. Kết chuyển & BCTC',
      task: 'In, đóng quyển sổ sách kế toán (Sổ nhật ký chung, Sổ cái, Sổ chi tiết) & lưu trữ hồ sơ cả năm',
      docs: 'Thùng/File hồ sơ chứng từ tháng 1–12, USB/Drive sao lưu dữ liệu phần mềm kế toán',
      note: 'Lưu trữ tối thiểu 10 năm theo Luật Kế toán; sẵn sàng xuất trình khi có thanh tra thuế',
      owner: 'KT Tổng hợp'
    }
  ];
}
