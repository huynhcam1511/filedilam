# BACKLOG NÂNG CẤP WEB APP SAAS (`FILE ĐI LÀM`) — GÓI PRO & INDUSTRY

> File này lưu các task tính năng nâng cao đã chốt cho giai đoạn mở rộng **Gói Pro (2+ nhân viên / nhiều chi nhánh)** và các **Phân hệ Industry riêng**.

---

## 1. [PRO-001] Kết nối SePay Webhook Tự động báo trạng thái thanh toán VietQR theo từng Workspace

- **Trạng thái:** `[ ] Backlog (Giai đoạn nâng cấp Pro)`
- **Phân tầng gói cước:**
  - **Gói Free Beta / 1 mình làm (Lifetime 1 lần):** Dùng VietQR tĩnh + thu ngân/chủ tiệm tự bấm xác nhận tay (không yêu cầu cấu hình SePay phức tạp).
  - **Gói Pro (2+ nhân viên / nhiều chi nhánh):** Mở khóa tính năng **Kết nối SePay Webhook theo từng Workspace** giúp nhân viên thu ngân thấy tiền vào ngay trên màn hình POS mà không cần cầm điện thoại của chủ tiệm để kiểm tra biến động số dư.
- **Phạm vi kỹ thuật dự kiến:**
  1. **Màn `Trang trí Tiệm & Cài đặt → Thanh toán & Máy in`:** Thêm mục cấu hình SePay (chỉ mở cho gói `Pro`): hiển thị `Webhook URL` riêng theo `wsId`, ô nhập `SePay API Key / Webhook Secret`, nút kiểm tra kết nối.
  2. **Cloud Function (`sepayWorkspaceWebhook`):** Nhận webhook từ SePay theo `wsId`, xác thực `Authorization / API Key`, tách mã đơn `POS-XXXXXX` / `QRC-XXXXXX` từ nội dung chuyển khoản và đối chiếu số tiền.
  3. **Realtime Firestore → POS (`PosPage.jsx`):** Tự động cập nhật trạng thái đơn chờ QR sang **"Đã nhận đủ tiền"** và phát thông báo trên quầy thu ngân trong 1–2 giây.

---

## 2. [IND-001] Triển khai Phân hệ riêng theo từng Industry (sau khi hoàn thiện Trục Core)

- **Trạng thái:** `[ ] Backlog (Ưu tiên làm chuẩn từng ngành, bắt đầu từ Bán lẻ & F&B)`
- **Ngành 1 — `retail_fnb` (`Bán lẻ & F&B`):**
  - Sơ đồ Bàn / Mang về
  - Topping & Ghi chú nhanh theo món
  - In tem dán ly / Phiếu bếp
  - Bộ dữ liệu mẫu riêng của ngành
- **Các ngành tiếp theo:** `fashion` (Size/Màu, In tem mã vạch, Đổi trả), `grocery` (Barcode, Hạn sử dụng, Giá sỉ/lẻ), `construction`, `transport`, `rental`, `spa_salon`, `garage`, `wedding`, `interior`.
