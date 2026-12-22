/**
 * ============================================================================
 * FILE ĐI LÀM — DÒNG BUM ORDER (GOOGLE SHEETS THUẦN)
 * SẢN PHẨM: CẨM NANG BÁN HÀNG SHOPEE THỰC CHIẾN TỪ A–Z (CẬP NHẬT 2026–2027)
 * NGUỒN THAM CHIẾU: HỌC VIỆN SHOPEE (banhang.shopee.vn/edu) CẬP NHẬT 12/2026
 * ============================================================================
 * HƯỚNG DẪN SỬ DỤNG CHO ADMIN (TẠO FILE BÀN GIAO):
 * 1. Tạo 1 Google Sheet mới trong Google Drive (02_BAN_NHAP_DEV).
 * 2. Mở Tiện ích mở rộng -> Apps Script -> Dán toàn bộ file này vào và bấm Lưu.
 * 3. Chọn hàm `buildCamNangShopeeAZ` ở thanh trên -> bấm ▶ Chạy (1 lần duy nhất).
 * 4. Sau khi Sheet dựng xong 5 tab, có thể xóa code trong Apps Script (vì file
 *    chạy 100% bằng công thức Google Sheets thuần, không có onOpen/menu thừa)
 *    -> chuyển file sang 01_BAN_CHINH_THUC_BAN_KHACH lấy link /copy.
 *
 * Lưu ý: Khách /copy về dùng ngay, KHÔNG cần ủy quyền Apps Script.
 */

const APP_TITLE = 'HƯỚNG DẪN BÁN HÀNG SHOPEE TỪ A–Z (2026–2027) v1.0 — FILE ĐI LÀM';

const THEME = {
  PRIMARY: '#EE4D2D',      // Cam Shopee
  PRIMARY_DARK: '#B91C1C', // Đỏ cam đậm
  PRIMARY_SOFT: '#FFF5F1', // Cam nhạt nền
  MINT: '#059669',         // Xanh File Đi Làm
  MINT_SOFT: '#ECFDF5',
  MINT_DARK: '#065F46',
  HEADER_DARK: '#1E293B',
  BORDER: '#CBD5E1',
  ZEBRA: '#F8FAFC',
  TEXT: '#0F172A',
  MUTED: '#475569',
  WARN_BG: '#FEF3C7',
  WARN_TEXT: '#92400E',
  DANGER_BG: '#FEE2E2',
  DANGER_TEXT: '#991B1B',
  INPUT_BG: '#EFF6FF',     // Ô xanh dương nhạt để khách tự nhập liệu
  FONT: 'Google Sans, Arial, sans-serif'
};

function buildCamNangShopeeAZ() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw Error('Không tìm thấy Spreadsheet đang mở.');

  const currentName = ss.getName();
  if (currentName !== APP_TITLE && !currentName.startsWith('Bản sao của')) {
    ss.rename(APP_TITLE);
  }

  // Tạo tạm 1 sheet để tránh lỗi xóa hết sheet
  const tempSheet = ss.insertSheet('__TEMP_BUILD__');
  ss.getSheets().forEach(s => {
    if (s.getSheetId() !== tempSheet.getSheetId()) {
      ss.deleteSheet(s);
    }
  });

  // Dựng đủ 5 tab thực chiến
  buildTab1LoTrinhPhapLy_(ss);
  buildTab2SeoVaNeViPham_(ss);
  buildTab3TinhGiaBieuPhi2026_(ss);
  buildTab4VanHanhSaoQuaTa_(ss);
  buildTab5KeoDonTraffic_(ss);

  // Xóa sheet tạm và kích hoạt Tab 1
  ss.deleteSheet(tempSheet);
  ss.setActiveSheet(ss.getSheets()[0]);
}

// ============================================================================
// HELPER DÙNG CHUNG CHO 5 TAB
// ============================================================================

function setupSheetBase_(ss, name, maxCols, tabColor) {
  const sh = ss.insertSheet(name);
  sh.setTabColor(tabColor || THEME.PRIMARY);
  if (sh.getMaxColumns() > maxCols) {
    sh.deleteColumns(maxCols + 1, sh.getMaxColumns() - maxCols);
  } else if (sh.getMaxColumns() < maxCols) {
    sh.insertColumnsAfter(sh.getMaxColumns(), maxCols - sh.getMaxColumns());
  }
  sh.setHiddenGridlines(false);
  return sh;
}

function renderBanner_(sh, lastColLetter, title, subtitle, bgColor, subBgColor, subTextColor) {
  sh.getRange(`A1:${lastColLetter}1`).merge()
    .setValue(title)
    .setBackground(bgColor || THEME.PRIMARY)
    .setFontColor('#FFFFFF')
    .setFontFamily(THEME.FONT)
    .setFontSize(14)
    .setFontWeight('bold')
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('left');
  sh.setRowHeight(1, 42);

  sh.getRange(`A2:${lastColLetter}2`).merge()
    .setValue(subtitle)
    .setBackground(subBgColor || THEME.PRIMARY_SOFT)
    .setFontColor(subTextColor || THEME.PRIMARY_DARK)
    .setFontFamily(THEME.FONT)
    .setFontSize(10)
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('left')
    .setWrap(true);
  sh.setRowHeight(2, 30);
  sh.setRowHeight(3, 10);
}

function renderProgressCard_(sh, checkColLetter, startRow, endRow, totalColsLetter) {
  sh.getRange('A4').setValue('TỔNG ĐẦU VIỆC');
  sh.getRange('B4').setValue('ĐÃ HOÀN THÀNH');
  sh.getRange('C4').setValue('CÒN LẠI');
  sh.getRange('D4').setValue('TIẾN ĐỘ (%)');
  sh.getRange(`E4:${totalColsLetter}4`).merge().setValue('THANH TIẾN ĐỘ THỰC HIỆN');

  sh.getRange(`A4:${totalColsLetter}4`)
    .setBackground(THEME.HEADER_DARK)
    .setFontColor('#FFFFFF')
    .setFontFamily(THEME.FONT)
    .setFontSize(9)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sh.setRowHeight(4, 24);

  const rangeCheck = `${checkColLetter}${startRow}:${checkColLetter}${endRow}`;
  sh.getRange('A5').setFormula(`=COUNTA(C${startRow}:C${endRow})`);
  sh.getRange('B5').setFormula(`=COUNTIF(${rangeCheck}, TRUE)`);
  sh.getRange('C5').setFormula('=A5-B5');
  sh.getRange('D5').setFormula('=IF(A5=0, 0, B5/A5)').setNumberFormat('0%');
  sh.getRange(`E5:${totalColsLetter}5`).merge()
    .setFormula(`=SPARKLINE(B5, {"charttype","bar";"max",MAX(1,A5);"color1","${THEME.MINT}";"color2","#E2E8F0"})`);

  sh.getRange(`A5:${totalColsLetter}5`)
    .setBackground('#FFFFFF')
    .setFontColor(THEME.TEXT)
    .setFontFamily(THEME.FONT)
    .setFontSize(13)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, THEME.BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sh.setRowHeight(5, 34);
  sh.setRowHeight(6, 10);
}

function styleTableHeader_(sh, row, lastColLetter, headers) {
  sh.getRange(`A${row}:${lastColLetter}${row}`)
    .setValues([headers])
    .setBackground(THEME.MINT)
    .setFontColor('#FFFFFF')
    .setFontFamily(THEME.FONT)
    .setFontSize(10)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true);
  sh.setRowHeight(row, 30);
}

function trimUnusedRows_(sh, lastUsedRow) {
  const maxRows = sh.getMaxRows();
  if (maxRows > lastUsedRow + 3) {
    sh.deleteRows(lastUsedRow + 4, maxRows - (lastUsedRow + 3));
  }
}

// ============================================================================
// TAB 1: LỘ TRÌNH MỞ SHOP & PHÁP LÝ 2026–2027
// ============================================================================

function buildTab1LoTrinhPhapLy_(ss) {
  const sh = setupSheetBase_(ss, '01_LoTrinh_PhapLy', 6, THEME.PRIMARY);
  renderBanner_(
    sh, 'F',
    'PHẦN 1: LỘ TRÌNH MỞ SHOP SHOPEE CHUẨN & PHÁP LÝ THUẾ 2026–2027',
    'Cập nhật Luật TMĐT 122/2025/QH15 (từ 01/07/2026) & Chính sách miễn Phí Cố Định 200 đơn cho Shop mới (từ 01/11/2026) — Tích chọn vào ô [Đã xong] để theo dõi tiến độ.',
    THEME.PRIMARY, THEME.PRIMARY_SOFT, THEME.PRIMARY_DARK
  );

  const tasks = [
    ['1. Pháp lý & Định danh', 'Xác thực Thông tin Định danh & Mã số Thuế trước khi bán', 'Bắt buộc theo Luật TMĐT 122/2025/QH15 (từ 01/07/2026): Vào Kênh Người Bán > Hồ sơ Shop > Thông tin Thuế & Định danh để cập nhật CCCD/GPKD và MST cá nhân/HKD.', 'Không xác thực sẽ bị khóa quyền đăng bán hoặc tạm giữ tiền đối soát.', true],
    ['1. Pháp lý & Định danh', 'Liên kết Tài khoản Ngân hàng chính chủ trùng tên định danh', 'Triển khai bắt buộc từ 08/07/2026: Tên chủ tài khoản ngân hàng nhận tiền ví Shopee phải khớp 100% với tên trên CCCD hoặc Giấy phép kinh doanh đã xác thực.', 'Dùng TK người thân đứng tên sẽ không rút được tiền về ví.', false],
    ['1. Pháp lý & Định danh', 'Hiểu rõ cơ chế Shopee khấu trừ & nộp thuế thay (1,5%)', 'Từ 01/07/2025, Shopee khấu trừ & nộp thay thuế cho Cá nhân/HKD đối với bán lẻ hàng hóa: 1% GTGT + 0,5% TNCN = 1,5% trên doanh thu đơn thành công.', 'Luôn cộng sẵn 1,5% thuế này vào bảng tính giá ở Tab 3 để không bị hụt lãi.', false],
    ['2. Thiết lập Gian hàng', 'Đặt tên Shop dễ nhớ + Thiết lập Hồ sơ & Banner chuyên nghiệp', 'Tên shop ngắn gọn, dễ đọc, gợi nhớ ngành hàng (VD: Tiệm Nail Nhà Bơ). Ảnh đại diện rõ nét, phần Mô tả Shop ghi rõ giờ làm việc, cam kết đổi trả & bảo hành.', 'Tránh đặt tên chứa từ khóa "Shopee", "Official", "Mall" khi chưa được duyệt.', false],
    ['2. Thiết lập Gian hàng', 'Cài đặt Địa chỉ lấy hàng & Đơn vị vận chuyển phù hợp', 'Vào Cài đặt Vận chuyển: Bật Nhanh (SPX, GHN, J&T...) và Hỏa Tốc nếu ở nội thành HCM/HN. Kiểm tra kỹ địa chỉ kho để shipper đến lấy đúng giờ.', 'Không bật kênh vận chuyển không có điểm gửi gần nhà kẻo giao trễ.', false],
    ['3. Chứng từ & Sản phẩm', 'Chuẩn bị sẵn chứng từ nguồn gốc (nếu bán ngành kiểm soát)', 'Với mỹ phẩm, thực phẩm, thiết bị y tế, đồ cho mẹ & bé: chuẩn bị sẵn hóa đơn đầu vào, công bố sản phẩm hoặc giấy ủy quyền phân phối để tải lên khi sàn yêu cầu.', 'Hàng tự làm (handmade/nail box) ghi rõ mô tả xuất xứ & thành phần an toàn.', false],
    ['3. Chứng từ & Sản phẩm', 'Tận dụng Ưu đãi Shop mới: Miễn Phí Cố Định 200 đơn / 30 ngày', 'Áp dụng từ 01/11/2026: Shop mới (non-Mall) được miễn 100% Phí Cố Định (tiết kiệm tới 17% với ngành Sắc đẹp) cho tối đa 200 đơn thành công trong 30 ngày đầu.', 'Chỉ tính 30 ngày từ lúc đăng SP đầu tiên thành công -> chuẩn bị sẵn ảnh/giá rồi hãy đăng!', true],
    ['4. Kích hoạt bán hàng', 'Tạo bộ 3 công cụ giữ chân khách: Voucher Follow + Mua kèm + Combo', 'Vào Kênh Marketing: Tạo Mã giảm giá cho người theo dõi mới (5k–10k), Combo khuyến mãi (Mua 2 giảm 5%), và Mua kèm Deal Sốc để tăng giá trị trung bình mỗi đơn.', 'Đơn giá trị cao giúp gánh nhẹ 3.000đ Phí Hạ Tầng cố định của Shopee.', false],
    ['4. Kích hoạt bán hàng', 'Đặt hàng test (từ tài khoản khách khác mạng/thiết bị) kiểm tra luồng', 'Kiểm tra lại hiển thị giá, phí ship khách thấy, tin nhắn trả lời tự động trong Shopee Chat và thử quy trình in phiếu gửi hàng.', 'Tuyệt đối không tự đặt đơn ảo cùng Wifi/thiết bị để tránh bị khóa shop.', false],
    ['5. Quản trị tài chính', 'Kết nối sổ theo dõi đơn hàng & đối soát COD hàng tuần', 'Mỗi tuần tải file đối soát từ Kênh Người Bán > Tài chính > Doanh thu để đối chiếu tiền về ví, đơn hoàn và phí sàn thực tế.', 'Dùng kèm Web App Quản lý Bán hàng Đa kênh để kiểm soát lãi thật từng ngày.', false]
  ];

  const startRow = 8;
  const endRow = startRow + tasks.length - 1;
  renderProgressCard_(sh, 'F', startRow, endRow, 'F');

  styleTableHeader_(sh, 7, 'F', [
    'STT', 'Giai đoạn', 'Đầu việc cần làm', 'Hướng dẫn thực chiến chi tiết', 'Lưu ý sống còn (2026)', 'Đã xong'
  ]);

  const rowsData = tasks.map((t, idx) => [idx + 1, t[0], t[1], t[2], t[3], false]);
  sh.getRange(startRow, 1, rowsData.length, 6).setValues(rowsData);
  sh.getRange(startRow, 6, rowsData.length, 1).insertCheckboxes();

  for (let i = 0; i < tasks.length; i++) {
    const r = startRow + i;
    const isHighlight = tasks[i][4];
    const bg = isHighlight ? THEME.WARN_BG : (i % 2 === 0 ? '#FFFFFF' : THEME.ZEBRA);
    sh.getRange(r, 1, 1, 6)
      .setBackground(bg)
      .setFontFamily(THEME.FONT)
      .setFontSize(10)
      .setVerticalAlignment('middle')
      .setWrap(true)
      .setBorder(true, true, true, true, true, true, THEME.BORDER, SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(r, 1).setHorizontalAlignment('center').setFontWeight('bold');
    sh.getRange(r, 2).setFontWeight('bold').setFontColor(THEME.PRIMARY_DARK);
    sh.getRange(r, 3).setFontWeight('bold');
    if (isHighlight) sh.getRange(r, 5).setFontColor(THEME.WARN_TEXT).setFontWeight('bold');
    sh.setRowHeight(r, 52);
  }

  // Conditional formatting khi tick xong -> gạch ngang mờ
  const ruleDone = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(`=$F${startRow}=TRUE`)
    .setBackground('#ECFDF5')
    .setFontColor('#64748B')
    .setRanges([sh.getRange(`A${startRow}:E${endRow}`)])
    .build();
  sh.setConditionalFormatRules([ruleDone]);

  const widths = [48, 165, 250, 390, 260, 80];
  widths.forEach((w, idx) => sh.setColumnWidth(idx + 1, w));
  sh.setFrozenRows(7);
  trimUnusedRows_(sh, endRow);
}

// ============================================================================
// TAB 2: ĐĂNG SẢN PHẨM CHUẨN SEO & NÉ VI PHẠM / TỪ KHÓA CẤM
// ============================================================================

function buildTab2SeoVaNeViPham_(ss) {
  const sh = setupSheetBase_(ss, '02_SEO_Va_NeViPham', 5, '#D97706');
  renderBanner_(
    sh, 'E',
    'PHẦN 2: ĐĂNG SẢN PHẨM CHUẨN SEO SHOPEE & DANH SÁCH LỖI CẤM / KHÓA BÀI 2026',
    'Áp dụng đúng cấu trúc đặt tên (10–120 ký tự), tránh lỗi phân loại gây hiểu lầm (từ 16/10/2025) và thay thế các từ khóa phóng đại dễ bị quét xóa sản phẩm.',
    '#D97706', '#FFFBEB', '#92400E'
  );

  // MỤC A: CÔNG THỨC SEO & 7 LỖI KHÓA SẢN PHẨM
  sh.getRange('A4:E4').merge()
    .setValue('A. CÔNG THỨC ĐẶT TÊN CHUẨN SEO & 7 LỖI KHIẾN SẢN PHẨM BỊ KHÓA / BÓP HIỂN THỊ')
    .setBackground(THEME.HEADER_DARK).setFontColor('#FFFFFF').setFontFamily(THEME.FONT).setFontSize(10).setFontWeight('bold');
  sh.setRowHeight(4, 28);

  styleTableHeader_(sh, 5, 'E', ['Hạng mục', 'Quy định / Công thức chuẩn Shopee 2026', 'Ví dụ ĐÚNG (Nên làm)', 'Ví dụ SAI (Dễ bị khóa/bóp)', 'Mức độ rủi ro']);

  const seoRules = [
    ['Cấu trúc Tên Sản Phẩm (10–120 ký tự)', '[Loại sản phẩm / Từ khóa chính] + [Đặc điểm nổi bật / Chất liệu] + [Công dụng / Phong cách] + [Quy cách / Size]', 'Nail Box Thiết Kế Thủ Công Sơn Gel Hàn Quốc Dáng Ngắn Tặng Kèm Keo Dũa (Hộp 10 Móng)', 'XẢ KHO FREESHIP Nail box đẹp rẻ vô địch siêu hot trend tiktok shopee...', 'Bắt buộc chuẩn'],
    ['Phân loại sản phẩm (Cập nhật 16/10/2025)', 'Mọi phân loại trong cùng 1 link phải cùng bản chất sản phẩm & mức giá hợp lý, không gắn phụ kiện rẻ để kéo giá hiển thị thấp.', 'Link Nail Box chỉ gồm các phân loại: Size XS, S, M, L hoặc Mẫu A, Mẫu B.', 'Bán bộ Nail Box 150k nhưng thêm phân loại "Keo dán móng 2.000đ" để hiện giá từ 2k.', 'RẤT CAO (Khóa SP)'],
    ['Ảnh bìa & Hình ảnh sản phẩm', 'Ảnh vuông 1:1 (tối thiểu 500x500px), rõ sản phẩm chiếm 70% khung hình, không dính logo Shopee/Mall hoặc logo hãng khác khi không chính hãng.', 'Ảnh chụp tay thật sắc nét, nền sạch, chèn 1 khung tag nhỏ gọn nếu chạy Sale.', 'Ảnh tải từ web dính watermark TikTok, chữ che kín mặt sản phẩm.', 'CAO (Giảm hiển thị)'],
    ['Mô tả sản phẩm & Hashtag', 'Viết rõ thông số, chất liệu, hướng dẫn sử dụng, chính sách bảo hành/đổi trả. Chỉ dùng tối đa 3–5 hashtag liên quan trực tiếp.', 'Mô tả chia 3 đoạn rõ ràng + 3 hashtag: #nailbox #nailthietke #mongtaygia.', 'Nhồi 30 từ khóa không liên quan cuối bài để câu view.', 'TRUNG BÌNH (Spam)'],
    ['Không thay đổi nội dung link cũ', 'Tuyệt đối không sửa 1 sản phẩm đang có lượt bán/đánh giá cao thành 1 sản phẩm hoàn toàn khác.', 'Hết mẫu cũ -> tạo sản phẩm mới; mẫu cũ chỉ cập nhật phiên bản nâng cấp cùng loại.', 'Link đang bán Kẹp tóc 1.000 lượt mua, sửa tên & ảnh thành Máy hơ gel.', 'RẤT CAO (Khóa + Tạ)'],
    ['Tỷ lệ Hàng đặt trước (Pre-order)', 'Giữ số lượng sản phẩm bật "Hàng đặt trước" (thời gian chuẩn bị > 2 ngày) dưới 10% tổng số sản phẩm của shop.', 'Chỉ bật đặt trước với mẫu thiết kế riêng; các mẫu bán chạy làm sẵn kho.', 'Toàn bộ shop đều để Hàng đặt trước 7 ngày.', 'CAO (Phạt Sao Quả Tạ)']
  ];

  sh.getRange(6, 1, seoRules.length, 5).setValues(seoRules);
  for (let i = 0; i < seoRules.length; i++) {
    const r = 6 + i;
    sh.getRange(r, 1, 1, 5)
      .setBackground(i % 2 === 0 ? '#FFFFFF' : THEME.ZEBRA)
      .setFontFamily(THEME.FONT).setFontSize(10).setVerticalAlignment('middle').setWrap(true)
      .setBorder(true, true, true, true, true, true, THEME.BORDER, SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(r, 1).setFontWeight('bold');
    sh.getRange(r, 3).setFontColor(THEME.MINT_DARK);
    sh.getRange(r, 4).setFontColor(THEME.DANGER_TEXT);
    sh.getRange(r, 5).setHorizontalAlignment('center').setFontWeight('bold');
    sh.setRowHeight(r, 54);
  }

  sh.setRowHeight(12, 12);

  // MỤC B: TỪ KHÓA CẤM & TỪ THAY THẾ AN TOÀN
  sh.getRange('A13:E13').merge()
    .setValue('B. BẢNG TRA NHANH TỪ KHÓA NHẠY CẢM / CẤM TRÊN SHOPEE → TỪ THAY THẾ AN TOÀN')
    .setBackground(THEME.HEADER_DARK).setFontColor('#FFFFFF').setFontFamily(THEME.FONT).setFontSize(10).setFontWeight('bold');
  sh.setRowHeight(13, 28);

  styleTableHeader_(sh, 14, 'E', ['Nhóm ngành / Lỗi', 'Từ khóa BỊ CẤM / RỦI RO CAO', 'Từ khóa THAY THẾ AN TOÀN', 'Lý do Shopee quét', 'Ghi chú áp dụng']);

  const kwRules = [
    ['Làm đẹp / Sắc đẹp / Nail', 'Trị, Chữa, Điều trị (trị nấm, trị thâm, trị mụn), Kháng viêm, Tiêu diệt vi khuẩn', 'Hỗ trợ giảm, Chăm sóc, Làm dịu, Cải thiện, Bảo vệ, Dưỡng ẩm', 'Shopee cấm từ ngữ khẳng định công dụng y tế đối với mỹ phẩm/chăm sóc cá nhân.', 'Áp dụng cho cả Tên, Mô tả & Ảnh'],
    ['Cam kết tuyệt đối / Phóng đại', '100% hiệu quả, Trắng bật tông sau 1 lần, Vĩnh viễn, Thần tốc, Tốt nhất, Rẻ vô địch', 'Hỗ trợ sáng da, Bền màu nhiều ngày, Giá ưu đãi, Thiết kế tinh xảo', 'Vi phạm quy định quảng cáo sai sự thật / gây hiểu lầm.', 'Không viết lên ảnh bìa'],
    ['Điều hướng ngoài sàn', 'Zalo, SĐT, Inbox FB, Chuyển khoản trước, Đặt cọc ngoài, TikTok, Lazada', 'Nhắn tin qua Shopee Chat để shop tư vấn chọn size/mẫu', 'Nghiêm cấm kéo khách giao dịch ngoài sàn (phạt 2–3 điểm Sao Quả Tạ).', 'Cẩn thận cả khi chat với khách'],
    ['Từ ngữ gây hiểu lầm vận chuyển', 'Freeship, Miễn phí vận chuyển, Hoàn xu, Giá 0đ (trong tiêu đề sản phẩm)', 'Áp dụng mã Freeship của sàn tại bước thanh toán', 'Chính sách Freeship thuộc quyền thiết lập của sàn, không tự ghi vào tên SP.', 'Chỉ dùng banner/frame đúng quy định'],
    ['Thương hiệu & Xuất xứ nhạy cảm', 'Auth, Rep 1:1, Fake, Super Fake, Like Auth, OEM không rõ nguồn', 'Hàng thiết kế, Hàng nội địa, Chính hãng (chỉ dùng nếu có giấy ủy quyền)', 'Chống hàng giả/vi phạm sở hữu trí tuệ.', 'Quét AI cực gắt cả hình ảnh logo']
  ];

  sh.getRange(15, 1, kwRules.length, 5).setValues(kwRules);
  for (let i = 0; i < kwRules.length; i++) {
    const r = 15 + i;
    sh.getRange(r, 1, 1, 5)
      .setBackground(i % 2 === 0 ? '#FFFFFF' : THEME.ZEBRA)
      .setFontFamily(THEME.FONT).setFontSize(10).setVerticalAlignment('middle').setWrap(true)
      .setBorder(true, true, true, true, true, true, THEME.BORDER, SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(r, 1).setFontWeight('bold');
    sh.getRange(r, 2).setBackground(THEME.DANGER_BG).setFontColor(THEME.DANGER_TEXT).setFontWeight('bold');
    sh.getRange(r, 3).setBackground(THEME.MINT_SOFT).setFontColor(THEME.MINT_DARK).setFontWeight('bold');
    sh.setRowHeight(r, 48);
  }

  [175, 270, 270, 270, 160].forEach((w, idx) => sh.setColumnWidth(idx + 1, w));
  sh.setFrozenRows(5);
  trimUnusedRows_(sh, 19);
}

// ============================================================================
// TAB 3: BẢNG TÍNH GIÁ BÁN & LÃI THẬT THEO BIỂU PHÍ SHOPEE 2026
// ============================================================================

function buildTab3TinhGiaBieuPhi2026_(ss) {
  const sh = setupSheetBase_(ss, '03_TinhGia_BieuPhi_2026', 14, THEME.MINT);
  renderBanner_(
    sh, 'N',
    'PHẦN 3: BẢNG TÍNH GIÁ BÁN & LÃI RÒNG SHOPEE (CHUẨN BIỂU PHÍ MỚI NHẤT 2026)',
    'Ô nền XANH DƯƠNG NHẠT là ô bạn tự nhập. Tất cả phí sàn đã cập nhật theo Shopee Việt Nam 2026 (đã gồm GTGT 8%): Phí xử lý GD 6%, Phí hạ tầng 3.000đ, Voucher Xtra 5,5%, Thuế HKD 1,5%.',
    THEME.MINT, THEME.MINT_SOFT, THEME.MINT_DARK
  );

  // KHU A: THAM SỐ BIỂU PHÍ MẶC ĐỊNH 2026 (Rows 4-9)
  sh.getRange('A4:N4').merge()
    .setValue('A. THAM SỐ BIỂU PHÍ SHOPEE 2026 (DÙNG ĐỂ TÍNH TỰ ĐỘNG CHO BẢNG BÊN DƯỚI — CÓ THỂ SỬA KHI SÀN THAY ĐỔI)')
    .setBackground(THEME.HEADER_DARK).setFontColor('#FFFFFF').setFontFamily(THEME.FONT).setFontSize(10).setFontWeight('bold');
  sh.setRowHeight(4, 26);

  const feeParams = [
    ['Phí Xử Lý Giao Dịch (từ 01/05/2026)', 0.06, '0.0%', 'Thay thế Phí Thanh Toán cũ (áp dụng mọi hình thức thanh toán)'],
    ['Phí Hạ Tầng cố định / đơn', 3000, '#,##0', 'Thu 3.000đ/đơn thành công (đã gồm GTGT 8%)'],
    ['Gói Voucher Xtra (từ 23/05/2026)', 0.055, '0.0%', 'Tối đa 50.000đ/SP. (Lưu ý: Freeship Xtra & Content Xtra đã NGỪNG)'],
    ['Thuế HKD/Cá nhân sàn khấu trừ thay', 0.015, '0.0%', 'Bán lẻ hàng hóa: 1% GTGT + 0,5% TNCN = 1,5% trên doanh thu']
  ];

  // Đặt tham số ở cột B (row 5..8), hiển thị gọn 2 bên
  for (let i = 0; i < feeParams.length; i++) {
    const r = 5 + i;
    sh.getRange(`A${r}:B${r}`).merge().setValue(feeParams[i][0]).setFontWeight('bold').setBackground('#F8FAFC');
    sh.getRange(`C${r}`).setValue(feeParams[i][1]).setNumberFormat(feeParams[i][2]).setBackground(THEME.INPUT_BG).setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(`D${r}:G${r}`).merge().setValue(feeParams[i][3]).setFontColor(THEME.MUTED).setBackground('#FFFFFF');
    sh.getRange(`A${r}:G${r}`).setFontFamily(THEME.FONT).setFontSize(9.5).setVerticalAlignment('middle')
      .setBorder(true, true, true, true, true, true, THEME.BORDER, SpreadsheetApp.BorderStyle.SOLID);
    sh.setRowHeight(r, 24);
  }

  // Bảng tra nhanh % Phí Cố Định Shop Thường từ 23/05/2026 ở cột H..N (Rows 5-8)
  sh.getRange('H5:N5').merge().setValue('TRA NHANH % PHÍ CỐ ĐỊNH SHOP THƯỜNG (TỪ 23/05/2026 — SHOP MỚI MIỄN 200 ĐƠN / 30 NGÀY)')
    .setBackground(THEME.PRIMARY_SOFT).setFontColor(THEME.PRIMARY_DARK).setFontWeight('bold').setFontFamily(THEME.FONT).setFontSize(9);
  const catFees = [
    ['Sắc đẹp / Nail: 17,0%', 'Sức khỏe: 15,5%–17,0%', 'Thời trang: 13,5%–16,5%', 'Thú cưng: 14,0%', 'Sách/VPP: 11,0%–16,0%', 'Mẹ & Bé: 10,5%', 'Thực phẩm: 10,0%'],
    ['Gia dụng/TV: 7,5%–8,0%', 'Chuột/Phím: 6,0%', 'Ô tô: 3,5%', 'Điện thoại/Laptop: 2,0%', 'Xe máy: 1,5%', 'PiShip (nếu bật): 2.700đ', 'Rút tiền ví: 10.800đ/lần'],
    ['Ghi chú: Nhập đúng % Phí Cố Định ngành của bạn vào cột [F] bên dưới (VD: Nail/Sắc đẹp nhập 17%, nếu đang trong 30 ngày miễn phí shop mới nhập 0%).', '', '', '', '', '', '']
  ];
  sh.getRange('H6:N7').setValues(catFees.slice(0, 2)).setFontFamily(THEME.FONT).setFontSize(9).setBackground('#FFFFFF').setHorizontalAlignment('center');
  sh.getRange('H8:N8').merge().setValue(catFees[2][0]).setFontFamily(THEME.FONT).setFontSize(9).setBackground(THEME.WARN_BG).setFontColor(THEME.WARN_TEXT).setWrap(true);
  sh.getRange('H5:N8').setBorder(true, true, true, true, true, true, THEME.BORDER, SpreadsheetApp.BorderStyle.SOLID).setVerticalAlignment('middle');

  sh.setRowHeight(9, 12);

  // KHU B: BẢNG TÍNH GIÁ BÁN & LÃI RÒNG (Rows 10+)
  sh.getRange('A10:N10').merge()
    .setValue('B. BẢNG TÍNH GIÁ BÁN, TỔNG PHÍ SÀN & LÃI RÒNG TỪNG SẢN PHẨM (CÓ SẴN 3 MẪU + 15 DÒNG TRỐNG)')
    .setBackground(THEME.HEADER_DARK).setFontColor('#FFFFFF').setFontFamily(THEME.FONT).setFontSize(10).setFontWeight('bold');
  sh.setRowHeight(10, 28);

  styleTableHeader_(sh, 11, 'N', [
    'Mã SP',
    'Tên sản phẩm',
    'Giá vốn nhập\n(đ)',
    'Đóng gói / Hộp\n(đ)',
    'Giá bán dự kiến\n(đ)',
    '% Phí Cố Định\n(Ngành)',
    'Bật Voucher Xtra?\n(Có/Không)',
    '% Chi phí Ads\n(/Doanh thu)',
    'Phí Cố Định\n+ XLGD (6%)',
    'Phí Voucher Xtra\n+ Hạ tầng + Thuế',
    'Chi phí Ads\n(đ)',
    'Tiền về ví\n(Sau phí & thuế)',
    'Lãi Ròng\n(đ)',
    'Giá Bán Hòa Vốn\n(Gợi ý)'
  ]);
  sh.setRowHeight(11, 38);

  const sampleProducts = [
    ['NB-01', 'Bộ Nail Box Thiết Kế (Ngành Sắc Đẹp 17%)', 45000, 5000, 149000, 0.17, 'Có', 0.08],
    ['TT-02', 'Áo Thun Cotton Form Rộng (Ngành Thời Trang 15%)', 65000, 4000, 179000, 0.15, 'Có', 0.10],
    ['GD-03', 'Kệ Đựng Mỹ Phẩm Để Bàn (Ngành Gia Dụng 8%)', 80000, 7000, 169000, 0.08, 'Không', 0.05]
  ];

  const totalDataRows = 18; // 3 mẫu + 15 dòng trống
  const startRow = 12;
  const endRow = startRow + totalDataRows - 1;

  for (let i = 0; i < totalDataRows; i++) {
    const r = startRow + i;
    if (i < sampleProducts.length) {
      sh.getRange(r, 1, 1, 8).setValues([sampleProducts[i]]);
    } else {
      sh.getRange(r, 1, 1, 8).setValues([[`SP-${String(i + 1).padStart(2, '0')}`, '', 0, 0, 0, 0.17, 'Không', 0]]);
    }

    // Công thức cột I..N (100% động)
    // I: Phí Cố Định + Phí Xử Lý Giao Dịch (6% = $C$5)
    sh.getRange(r, 9).setFormula(`=IF(E${r}=0, 0, E${r}*(F${r}+$C$5))`);
    // J: Voucher Xtra (5.5% max 50k nếu "Có") + Phí Hạ Tầng (3000 = $C$6) + Thuế HKD (1.5% = $C$8)
    sh.getRange(r, 10).setFormula(`=IF(E${r}=0, 0, IF(G${r}="Có", MIN(E${r}*$C$7, 50000), 0) + $C$6 + E${r}*$C$8)`);
    // K: Chi phí Ads (đ)
    sh.getRange(r, 11).setFormula(`=IF(E${r}=0, 0, E${r}*H${r})`);
    // L: Tiền về ví (sau phí sàn & thuế, chưa trừ vốn/đóng gói/ads ngoài)
    sh.getRange(r, 12).setFormula(`=IF(E${r}=0, 0, E${r}-I${r}-J${r})`);
    // M: Lãi Ròng (đ) = Tiền về ví - Giá vốn - Đóng gói - Ads
    sh.getRange(r, 13).setFormula(`=IF(E${r}=0, 0, L${r}-C${r}-D${r}-K${r})`);
    // N: Giá Bán Hòa Vốn (Gợi ý) = (Vốn + Đóng gói + Hạ tầng) / (1 - (%CốĐịnh + %XLGD + %VoucherXtra + %Thuế + %Ads))
    sh.getRange(r, 14).setFormula(`=IF(C${r}=0, 0, (C${r}+D${r}+$C$6) / MAX(0.05, 1 - (F${r}+$C$5+IF(G${r}="Có",$C$7,0)+$C$8+H${r})))`);

    // Định dạng dòng
    const rowBg = i % 2 === 0 ? '#FFFFFF' : THEME.ZEBRA;
    sh.getRange(r, 1, 1, 14)
      .setBackground(rowBg)
      .setFontFamily(THEME.FONT).setFontSize(10).setVerticalAlignment('middle')
      .setBorder(true, true, true, true, true, true, THEME.BORDER, SpreadsheetApp.BorderStyle.SOLID);

    // Tô nền xanh nhạt cho cột tự nhập (B..H)
    sh.getRange(r, 2, 1, 7).setBackground(THEME.INPUT_BG);
    sh.getRange(r, 1).setHorizontalAlignment('center').setFontWeight('bold');
    sh.getRange(r, 3, 1, 3).setNumberFormat('#,##0');
    sh.getRange(r, 6).setNumberFormat('0.0%').setHorizontalAlignment('center');
    sh.getRange(r, 7).setHorizontalAlignment('center');
    sh.getRange(r, 8).setNumberFormat('0.0%').setHorizontalAlignment('center');
    sh.getRange(r, 9, 1, 6).setNumberFormat('#,##0');
    sh.getRange(r, 13).setFontWeight('bold');
    sh.getRange(r, 14).setFontWeight('bold').setFontColor(THEME.PRIMARY_DARK);
    sh.setRowHeight(r, 28);
  }

  // Data validation Có / Không cho cột G (Voucher Xtra)
  const ruleVoucher = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Có', 'Không'], true)
    .setAllowInvalid(false)
    .build();
  sh.getRange(startRow, 7, totalDataRows, 1).setDataValidation(ruleVoucher);

  // Conditional formatting Lãi Ròng: Âm tô đỏ, Dương tô xanh
  const ruleLoss = SpreadsheetApp.newConditionalFormatRule()
    .whenNumberLessThan(0)
    .setBackground(THEME.DANGER_BG).setFontColor(THEME.DANGER_TEXT)
    .setRanges([sh.getRange(startRow, 13, totalDataRows, 1)])
    .build();
  const ruleProfit = SpreadsheetApp.newConditionalFormatRule()
    .whenNumberGreaterThan(0)
    .setBackground(THEME.MINT_SOFT).setFontColor(THEME.MINT_DARK)
    .setRanges([sh.getRange(startRow, 13, totalDataRows, 1)])
    .build();
  sh.setConditionalFormatRules([ruleLoss, ruleProfit]);

  const widths = [68, 235, 95, 95, 105, 95, 105, 95, 105, 115, 90, 110, 100, 115];
  widths.forEach((w, idx) => sh.setColumnWidth(idx + 1, w));
  sh.setFrozenRows(11);
  trimUnusedRows_(sh, endRow);
}

// ============================================================================
// TAB 4: VẬN HÀNH ĐƠN HÀNG, CHỈ SỐ & TRÁNH SAO QUẢ TẠ
// ============================================================================

function buildTab4VanHanhSaoQuaTa_(ss) {
  const sh = setupSheetBase_(ss, '04_VanHanh_SaoQuaTa', 5, '#0284C7');
  renderBanner_(
    sh, 'E',
    'PHẦN 4: VẬN HÀNH ĐƠN HÀNG, MỐC GIAO NHANH (FHR) & TRÁNH SAO QUẢ TẠ',
    'Cập nhật chu kỳ reset Sao Quả Tạ theo quý mới (11/06/2026), mốc Giao Hàng Nhanh (10/06/2026) và chỉ số đánh giá tiêu cực PQR.',
    '#0284C7', '#F0F9FF', '#075985'
  );

  // MỤC A: 4 CHỈ SỐ VẬN HÀNH SỐNG CÒN
  sh.getRange('A4:E4').merge()
    .setValue('A. 4 CHỈ SỐ VẬN HÀNH BẮT BUỘC THEO DÕI MỖI TUẦN (T2–CN)')
    .setBackground(THEME.HEADER_DARK).setFontColor('#FFFFFF').setFontFamily(THEME.FONT).setFontSize(10).setFontWeight('bold');
  sh.setRowHeight(4, 26);

  styleTableHeader_(sh, 5, 'E', ['Chỉ số', 'Mục tiêu an toàn', 'Ngưỡng bị phạt Sao Quả Tạ', 'Cách tính của Shopee', 'Cách giữ chỉ số xanh']);

  const metrics = [
    ['NFR — Tỷ lệ đơn không thành công', '< 2,0%', '≥ 10%: 1 điểm | ≥ 10% & ≥ 30 đơn: 2 điểm | ≥ 60%: 3–4 điểm', 'Đơn shop hủy + đơn hệ thống hủy (không giao) + hoàn tiền lỗi shop / tổng đơn tuần.', 'Kiểm tồn kho mỗi sáng; hết hàng báo khách đổi mẫu hoặc ẩn phân loại ngay, tuyệt đối không nhờ khách hủy.'],
    ['LSR — Tỷ lệ giao hàng trễ', '< 5,0%', '≥ 10%: 1 điểm | ≥ 10% & ≥ 30 đơn: 2 điểm', 'Số đơn bàn giao cho ĐVVC sau hạn chuẩn bị hàng / tổng đơn tuần.', 'Chốt đơn & bấm chuẩn bị hàng theo 2 khung giờ cố định trong ngày (10h sáng & 16h chiều).'],
    ['FHR — Tỷ lệ giao hàng nhanh (10/06/2026)', 'Càng cao càng tốt (Shop Yêu Thích)', 'Không phạt tạ nhưng ảnh hưởng nhãn Shop Yêu Thích & hiển thị', 'Đơn 0h–17h59: giao ĐVVC trước 23h59 cùng ngày. Đơn 18h–23h59: giao trước 11h59 hôm sau (CN -> T2).', 'Gói sẵn các mẫu bán chạy để shipper đến lấy kịp chuyến chiều; giữ phiếu bàn giao có dấu/ảnh.'],
    ['PQR — Đánh giá chất lượng tiêu cực (1–2 sao)', '< 10% mỗi sản phẩm', 'SP có ≥ 3 đơn 1–2 sao & ≥ 15 đánh giá/tuần bị phạt 1–3 điểm', 'Tỷ lệ đơn bị đánh giá 1–2 sao trên tổng đơn hoàn thành/đánh giá trong tuần.', 'Kiểm tra kỹ lỗi trước khi gói; tặng kèm thiệp cảm ơn + hướng dẫn xử lý nhanh qua chat nếu SP lỗi.']
  ];

  sh.getRange(6, 1, metrics.length, 5).setValues(metrics);
  for (let i = 0; i < metrics.length; i++) {
    const r = 6 + i;
    sh.getRange(r, 1, 1, 5)
      .setBackground(i % 2 === 0 ? '#FFFFFF' : THEME.ZEBRA)
      .setFontFamily(THEME.FONT).setFontSize(10).setVerticalAlignment('middle').setWrap(true)
      .setBorder(true, true, true, true, true, true, THEME.BORDER, SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(r, 1).setFontWeight('bold');
    sh.getRange(r, 2).setFontWeight('bold').setFontColor(THEME.MINT_DARK).setHorizontalAlignment('center');
    sh.getRange(r, 3).setFontColor(THEME.DANGER_TEXT);
    sh.setRowHeight(r, 52);
  }

  sh.setRowHeight(10, 12);

  // MỤC B: 5 MỨC PHẠT SAO QUẢ TẠ & CHU KỲ RESET
  sh.getRange('A11:E11').merge()
    .setValue('B. BẢNG 5 MỨC PHẠT SAO QUẢ TẠ (RESET VÀO THỨ HAI CUỐI CÙNG CỦA QUÝ: THÁNG 3, 6, 9, 12)')
    .setBackground(THEME.HEADER_DARK).setFontColor('#FFFFFF').setFontFamily(THEME.FONT).setFontSize(10).setFontWeight('bold');
  sh.setRowHeight(11, 26);

  styleTableHeader_(sh, 12, 'E', ['Mức phạt', 'Điểm tích lũy', 'Thời gian phạt', 'Hình thức hạn chế đặc quyền', 'Lưu ý cứu shop']);

  const penalties = [
    ['Mức 1', '3 – 5 điểm', '7 ngày', 'Cấm tham gia CTKM của Shopee; Hạn chế hiển thị sản phẩm mức trung bình.', 'Rà soát ngay nguyên nhân tại Kênh Người Bán > Hiệu quả Hoạt động.'],
    ['Mức 2', '6 – 8 điểm', '14 ngày', 'Như Mức 1 + Không được nhận ưu đãi miễn phí vận chuyển.', 'Đơn mất Freeship sẽ giảm chuyển đổi mạnh -> tạm ngưng Ads nếu lỗ.'],
    ['Mức 3', '9 – 11 điểm', '28 ngày', 'Nâng lên Hạn chế hiển thị mức độ cao (tụt traffic tự nhiên rất mạnh).', 'Tập trung giao chuẩn 100% đơn hiện có để không nhảy lên mức 4.'],
    ['Mức 4', '12 – 14 điểm', '28 ngày', 'Cấm đăng bán SP mới và chỉnh sửa SP đã đăng (có thể giới hạn tối đa 50 SP).', 'Nếu bị tính nhầm điểm do ĐVVC không đến lấy, gửi khiếu nại ngay kèm ảnh/video.'],
    ['Mức 5', '≥ 15 điểm', '28 ngày (hoặc khóa vĩnh viễn)', 'Giới hạn tài khoản bán hàng. (Lỗi nặng như gửi kiện rỗng, buff đơn ảo, lừa đảo có thể khóa ngay lập tức).', 'Tuyệt đối không gửi kiện rỗng, không chửi khách trên chat/đánh giá (2 điểm/lần).']
  ];

  sh.getRange(13, 1, penalties.length, 5).setValues(penalties);
  for (let i = 0; i < penalties.length; i++) {
    const r = 13 + i;
    sh.getRange(r, 1, 1, 5)
      .setBackground(i >= 3 ? THEME.DANGER_BG : (i % 2 === 0 ? '#FFFFFF' : THEME.ZEBRA))
      .setFontFamily(THEME.FONT).setFontSize(10).setVerticalAlignment('middle').setWrap(true)
      .setBorder(true, true, true, true, true, true, THEME.BORDER, SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(r, 1).setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(r, 2).setFontWeight('bold').setHorizontalAlignment('center').setFontColor(THEME.DANGER_TEXT);
    sh.getRange(r, 3).setHorizontalAlignment('center');
    sh.setRowHeight(r, 42);
  }

  [185, 130, 185, 310, 290].forEach((w, idx) => sh.setColumnWidth(idx + 1, w));
  sh.setFrozenRows(5);
  trimUnusedRows_(sh, 17);
}

// ============================================================================
// TAB 5: KÉO TRAFFIC (SHOPEE VIDEO, LIVE, GMV MAX ADS & MEGA SALE)
// ============================================================================

function buildTab5KeoDonTraffic_(ss) {
  const sh = setupSheetBase_(ss, '05_KeoDon_Traffic', 6, '#7C3AED');
  renderBanner_(
    sh, 'F',
    'PHẦN 5: CHECKLIST KÉO ĐƠN SHOPEE VIDEO, LIVESTREAM, GMV MAX ADS & MEGA SALE',
    'Tích hợp quy trình kéo traffic tự nhiên (Shopee Video + Live) và chạy quảng cáo GMV Max tối ưu ROAS — Đánh dấu [Đã làm] để giữ nhịp tăng trưởng mỗi tuần.',
    '#7C3AED', '#F5F3FF', '#5B21B6'
  );

  const growthTasks = [
    ['1. Shopee Video (Kéo đơn 0đ)', 'Quay video ngắn 15–30s tập trung 3 giây đầu (Hook) & gắn đúng giỏ hàng SP', 'Quay cận cảnh sản phẩm dùng thật (lên tay, test chất liệu, mở hộp), thêm chữ to ở 3 giây đầu giữ chân người xem.', 'Không lấy video có logo TikTok/Reels đăng lại lên Shopee Video.', false],
    ['1. Shopee Video (Kéo đơn 0đ)', 'Duy trì đăng đều 1–2 video/ngày & chèn Voucher riêng của Shopee Video', 'Video có gắn giỏ hàng sẽ được ưu tiên phân phối kèm mã giảm giá riêng của kênh Video.', 'Tương tác trả lời bình luận dưới video để tăng đề xuất.', false],
    ['2. Shopee Live (Chốt đơn trực tiếp)', 'Lên lịch Live khung giờ vàng (12h–13h30 và 20h–22h30) & ghim Deal mồi', 'Chuẩn bị 1–2 mã giá sốc số lượng ít để kéo mắt xem, sau đó giới thiệu combo chủ lực có biên lãi cao.', 'Không nhắc tên nền tảng khác, không để màn hình trống người quá lâu.', false],
    ['2. Shopee Live (Chốt đơn trực tiếp)', 'Kết hợp gói Voucher Xtra (5,5%) để kích hoạt mã giảm giá Live/Video tới 27%', 'Từ 15/09/2025 Content Xtra đã gộp vào Voucher Xtra: Nếu shop bật Voucher Xtra, khách mua qua Live/Video được hưởng mã giảm sâu hơn hẳn.', 'Nhớ kiểm tra biên lãi ở Tab 3 trước khi bật Voucher Xtra (5,5%).', false],
    ['3. Shopee Ads (GMV Max)', 'Test sản phẩm bằng Dịch vụ Hiển thị Shopee (GMV Max) với ngân sách nhỏ', 'Chọn 2–3 sản phẩm đã có từ 5–10 đánh giá 5 sao trở lên để chạy GMV Max (Tùy chỉnh ROAS hoặc Tự động) thay vì dàn trải toàn bộ shop.', 'ROAS mục tiêu tối thiểu phải lớn hơn [1 / Biên lãi ròng] mới có lời.', false],
    ['3. Shopee Ads (GMV Max)', 'Tối ưu giá thầu & ngân sách trước ngày Double Day (11.11, 12.12, 25, Tết)', 'Tăng dần ngân sách trước ngày Sale 2–3 ngày để máy học ổn định; không tăng/tắt đột ngột ngay lúc 00h00.', 'Theo dõi chi phí Ads/Doanh thu thực tế hàng ngày.', false],
    ['4. Mega Sale & Quay vòng khách', 'Thiết lập Combo + Quà tặng kèm đơn từ X đồng để đẩy giá trị đơn hàng', 'Khách mua 1 món dễ lỗ vì Phí hạ tầng 3.000đ + Phí ship; tạo Combo 2–3 món giúp tăng AOV và gánh nhẹ phí sàn.', 'Gửi kèm thiệp cảm ơn + hướng dẫn sử dụng trong gói hàng để xin đánh giá 5 sao tự nhiên.', false]
  ];

  const startRow = 8;
  const endRow = startRow + growthTasks.length - 1;
  renderProgressCard_(sh, 'F', startRow, endRow, 'F');

  styleTableHeader_(sh, 7, 'F', [
    'STT', 'Kênh kéo đơn', 'Đầu việc thực chiến', 'Cách triển khai ra đơn nhanh', 'Lưu ý tránh mất tiền oan', 'Đã làm'
  ]);

  const rowsData = growthTasks.map((t, idx) => [idx + 1, t[0], t[1], t[2], t[3], t[4]]);
  sh.getRange(startRow, 1, rowsData.length, 6).setValues(rowsData);
  sh.getRange(startRow, 6, rowsData.length, 1).insertCheckboxes();

  for (let i = 0; i < growthTasks.length; i++) {
    const r = startRow + i;
    sh.getRange(r, 1, 1, 6)
      .setBackground(i % 2 === 0 ? '#FFFFFF' : THEME.ZEBRA)
      .setFontFamily(THEME.FONT).setFontSize(10).setVerticalAlignment('middle').setWrap(true)
      .setBorder(true, true, true, true, true, true, THEME.BORDER, SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(r, 1).setHorizontalAlignment('center').setFontWeight('bold');
    sh.getRange(r, 2).setFontWeight('bold').setFontColor('#5B21B6');
    sh.getRange(r, 3).setFontWeight('bold');
    sh.setRowHeight(r, 52);
  }

  const ruleDone = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(`=$F${startRow}=TRUE`)
    .setBackground('#ECFDF5').setFontColor('#64748B')
    .setRanges([sh.getRange(`A${startRow}:E${endRow}`)])
    .build();
  sh.setConditionalFormatRules([ruleDone]);

  [48, 175, 250, 380, 260, 80].forEach((w, idx) => sh.setColumnWidth(idx + 1, w));
  sh.setFrozenRows(7);
  trimUnusedRows_(sh, endRow);
}
