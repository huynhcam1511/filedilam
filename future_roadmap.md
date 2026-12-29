# Lộ trình mở rộng tương lai — FILE ĐI LÀM SaaS Web App

Tài liệu này ghi nhận các hạng mục nâng cao **ngoài phạm vi phát hành hiện tại** để giữ giao diện vận hành gọn sạch, tập trung vào 8 phân hệ cốt lõi, và làm cơ sở triển khai ở các giai đoạn tiếp theo.

---

## 1. Cân điện tử
- **Mục tiêu:** Đọc trực tiếp trọng lượng sản phẩm từ cân điện tử (qua Web Serial API / USB HID / cầu nối in-mã-vạch) ngay tại quầy POS cho các ngành thực phẩm tươi sống, nông sản, trái cây, tạp hóa bán lẻ theo kg/gram.
- **Định hướng kỹ thuật:**
  - Cấu hình cổng kết nối (Serial baud rate, chuẩn giao tiếp ổn định trọng lượng) trong Cài đặt phần cứng.
  - Hỗ trợ đọc mã vạch cân in sẵn (EAN-13 nhúng mã hàng + trọng lượng/giá tiền) và truyền trọng lượng trực tiếp vào dòng giỏ hàng POS.

## 2. Màn hình phụ (Customer Display)
- **Mục tiêu:** Hiển thị đồng bộ giỏ hàng, chiết khấu, tổng thanh toán và mã VietQR động trên màn hình thứ hai hướng về phía khách hàng.
- **Định hướng kỹ thuật:**
  - Sử dụng `BroadcastChannel` / Window Placement API trên trình duyệt desktop để mở cửa sổ màn hình phụ không cần cài thêm phần mềm trung gian.
  - Tự động hiển thị trạng thái chờ (banner cửa hàng), danh sách món đang quét, mã QR thanh toán và màn hình cảm ơn sau khi hoàn tất đơn.

## 3. Hóa đơn điện tử (e-Invoice)
- **Mục tiêu:** Cho phép cửa hàng/hộ kinh doanh phát hành hóa đơn điện tử có mã của cơ quan thuế trực tiếp từ hóa đơn POS hoặc đơn hàng.
- **Định hướng kỹ thuật:**
  - Tích hợp thông qua nhà cung cấp hóa đơn điện tử đối tác (VNPT, Viettel S-Invoice, MISA meInvoice, EasyInvoice) qua Cloud Functions backend.
  - Hỗ trợ ký số/phát hành theo từng đơn hoặc xuất gộp cuối ngày, lưu trữ mã tra cứu & link PDF hóa đơn trên từng bản ghi `POS-XXXXXX`.

## 4. Kết nối API / Webhook mở rộng
- **Mục tiêu:** Cho phép gói Pro / doanh nghiệp đồng bộ dữ liệu đơn hàng, tồn kho, công nợ với hệ thống kế toán, phần mềm vận chuyển, sàn TMĐT hoặc công cụ BI bên ngoài.
- **Định hướng kỹ thuật:**
  - Cấp API Key theo Workspace (phân quyền chỉ đọc / ghi có giới hạn rate limit), quản lý tại `/admin` hoặc Cài đặt nâng cao.
  - Webhook sự kiện thời gian thực (`order.created`, `order.paid`, `stock_in.completed`, `shift.closed`) có chữ ký HMAC-SHA256 và nhật ký gửi lại (retry log).

## 5. Trợ lý AI hỏi đáp trực tiếp trên dữ liệu shop (Lớp 2 — Gemini Flash qua Cloud Functions)
- **Mục tiêu:** Cho phép Chủ tiệm và Quản lý đặt câu hỏi tự do bằng tiếng Việt tự nhiên về tình hình kinh doanh (*"Tuần này lãi hay lỗ?"*, *"Sản phẩm nào bán chậm cần xả?"*, *"Viết mô tả sản phẩm cho Kẽm nhung pastel"*) dựa trên số liệu thực tế của cửa hàng.
- **Định hướng kỹ thuật & Kiểm soát chi phí:**
  - Gọi qua backend `functions/main.py` sử dụng `gemini-2.5-flash`, tuyệt đối không lộ API key ở frontend; xác thực Firebase ID Token & phân quyền `owner` / `manager` (ẩn giá vốn, lợi nhuận đối với vai trò nhân viên).
  - Chỉ tổng hợp snapshot số liệu cần thiết của đúng `workspaceId` đó (top tồn kho, tóm tắt đơn/doanh thu/công nợ) thay vì gửi toàn bộ collection lên AI.
  - Gắn hạn mức lượt hỏi AI mỗi tháng theo gói (`Nâng cao` / `Chuyên nghiệp`) để kiểm soát chi phí API.

## 6. Micro-interactions, Animation & Âm thanh phản hồi nâng cao
- **Mục tiêu:** Tạo cảm giác bấm "đã tay", chuyên nghiệp như phần mềm POS chuyên dụng mà vẫn nhẹ mượt trên máy cấu hình thấp và tôn trọng `prefers-reduced-motion`.
- **Định hướng kỹ thuật:**
  - **Âm thanh POS đa trạng thái (Web Audio API, bật/tắt trong Cài đặt thông báo):** Tiếng *tít* ngắn khi quét mã vạch / thêm món, tiếng *ting* khi thanh toán thành công (đã có nền tảng), tiếng báo lỗi nhẹ khi hết tồn kho / sai thao tác, và thông báo âm thanh khi nhận đơn giao mới hoặc COD đối soát.
  - **Animation tinh tế (`150ms–200ms`):** Số liệu KPI `count-up` mượt khi chuyển kỳ lọc, badge số lượng giỏ hàng nảy nhẹ khi thêm món trên Mobile POS, rung nhẹ ô nhập khi sai mật khẩu, và chuyển cảnh tab mượt không giật khung.

## 7. Chống bot spam & Bảo vệ chi phí quy mô lớn (Firebase App Check & Rate Limit)
- **Mục tiêu:** Chặn script/bot lạm dụng API và tạo tài khoản/dữ liệu rác khi lượng người dùng tăng cao mà **không làm chậm hoặc gây phiền trải nghiệm người dùng thật** (không hiện CAPTCHA thủ công cho khách).
- **Định hướng kỹ thuật:**
  - **Firebase App Check (miễn phí, chạy ngầm):** Xác thực yêu cầu xuất phát từ đúng ứng dụng Web App chính chủ (`filedilam.web.app`), chặn bot gọi trực tiếp Firestore/Cloud Functions từ ngoài trình duyệt.
  - **Rate limit nhẹ ở Cloud Functions (`functions/main.py`):** Trả `429 Too Many Requests` theo IP/UID cho các endpoint nhạy cảm (tạo nhân viên, đồng bộ/đẩy ĐVVC, gửi feedback) khi vượt ngưỡng bất thường theo phút/giờ.
  - **Kiểm soát tạo shop Free hàng loạt (nếu cần):** Giới hạn nhẹ theo SĐT/tần suất khởi tạo khi tệp khách đã lớn.
