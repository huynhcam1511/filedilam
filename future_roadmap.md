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

## 8. Chuyển đổi `/admin` (và `/ecom`) từ HTML/JS thuần sang React
- **Mục tiêu:** Khi hệ thống lớn lên, tách dần `admin.html` / `admin.js` (~15.600 dòng HTML/JS thuần) sang kiến trúc React + Tailwind giống `pos-app/` để dễ bảo trì, tái sử dụng component (`SideDrawer`, `ConfirmDialog`, `EChartBox`), viết unit test tự động và dùng trực tiếp các công cụ React như `<Agentation />` chuẩn.
- **Định hướng kỹ thuật:**
  - Chia theo từng nhóm module độc lập (Ecom/Sản phẩm, Đơn hàng, Khách hàng Web App, Ma trận ngành, Ads/Analytics) để chuyển cuốn chiếu từng phần, không đập đi làm lại một lúc gây gián đoạn vận hành.
  - Giữ nguyên cấu trúc 3 URL cố định (`/`, `/ecom`, `/admin`) và toàn bộ dữ liệu Firestore/Cloud Functions hiện có.

## 9. Nhánh Mini App Cá nhân & Đời sống — Trục 3 (`/ecom`) (Mô hình Free + 1 gói Gold)
- **Định vị & Mô hình giá:** Nằm trong **Trục 3 (`/ecom` — `Kho File Sheets & Mini App`)** (chạy chung nền tảng React + Đăng nhập Gmail 1 chạm + thanh toán VietQR của FILE ĐI LÀM, tách biệt hoàn toàn với POS kinh doanh của Trục 1). Áp dụng đúng 2 mức đơn giản như Locket Gold: **Free** (dùng cơ bản trên máy) và **Gold (`19k/tháng` hoặc `99k/năm`)** (mở đồng bộ Gmail, nhắc lịch tự động, chia sẻ gia đình & xuất PDF/Excel).
- **Danh sách 20 Mini Web App (`APP-101001` → `APP-105003`):**
  - **Nhóm A — Gia đình, Đời sống & Tâm linh:**
    1. `APP-101001` **Lịch Cúng kiếng & Ngày Giỗ Âm lịch** *(Gia đình)*: Quy đổi Âm ↔ Dương lịch chuẩn theo năm; nhắc trước 3–7 ngày; checklist đồ cúng (Rằm, Mùng 1, Giỗ, Giao thừa); lưu ghi chú mâm cỗ & chi phí từng năm; **Gold:** đồng bộ cho cả nhà cùng xem.
    2. `APP-101002` **Kế hoạch Đám cưới 2 Người** *(Cặp đôi chuẩn bị cưới)*: Dự toán vs chi thực tế; danh sách khách mời 2 họ & tình trạng gửi thiệp; sơ đồ chia bàn tiệc; đếm ngược & checklist theo mốc 6 tháng → 1 ngày; **Gold:** 2 người chỉnh chung real-time.
    3. `APP-101003` **Sổ Chăm Bé & Lịch Tiêm chủng (0–6 tuổi)** *(Mẹ bỉm)*: Ghi cữ bú, ăn dặm, giấc ngủ, lượng tã; biểu đồ cân nặng/chiều cao chuẩn WHO; nhắc lịch tiêm chủng; lưu đơn thuốc từng đợt khám; **Gold:** chia sẻ cho ông bà/bảo mẫu cùng theo dõi.
    4. `APP-101004` **Quản lý Chi phí & Lịch Chăm Thú cưng** *(Nuôi chó/mèo)*: Nhắc lịch tiêm dại, tẩy giun, nhỏ gáy; theo dõi cân nặng & lịch spa; thống kê tiền hạt/cát/thú y theo tháng; lưu hồ sơ dị ứng; **Gold:** không giới hạn số bé & nhắc tự động.
    5. `APP-101005` **Sổ Bảo trì Xe máy / Ô tô Cá nhân** *(Người đi xe)*: Nhắc thay nhớt, lọc gió, lốp theo km/ngày; nhắc hạn đăng kiểm & bảo hiểm; lưu lịch sử gara & giá phụ tùng; tính lít/100km thực tế; **Gold:** quản lý nhiều xe & xuất lịch sử khi bán xe.
    6. `APP-101006` *(Mã `/admin`: `APP-391648`)* **Sổ Mừng Cưới, Sinh nhật, Thôi nôi & Đối ứng Quà cáp** *(Gia đình / Người đi làm)*: Ghi chép ai mừng mình & mình đi mừng ai (đám cưới, thôi nôi, tân gia, sinh nhật); tra cứu đối ứng 2 chiều theo tên/nhóm bạn để đi lại cho khéo; nhắc sinh nhật/đám sắp tới; **Gold:** đồng bộ 2 vợ chồng cùng xem & xuất Excel.
  - **Nhóm B — Sức khỏe & Thói quen Hằng ngày:**
    6. `APP-102001` **Sổ Chu kỳ & Sức khỏe Phụ nữ** *(Nữ giới)*: Dự đoán ngày kinh, rụng trứng & cửa sổ thụ thai; nhắc trước 3 ngày; chạm nhanh ghi triệu chứng/tâm trạng; thống kê chu kỳ 6–12 tháng; **Gold:** khóa mã riêng tư & xuất báo cáo 6 tháng gửi bác sĩ.
    7. `APP-102002` **Nhắc Uống thuốc & Huyết áp / Đường huyết** *(Gia đình)*: Nhắc giờ uống thuốc Sáng–Trưa–Tối kèm ảnh vỉ thuốc; ghi huyết áp, nhịp tim, đường huyết thành biểu đồ; cảnh báo đỏ vượt ngưỡng; lưu lịch tái khám; **Gold:** con cái theo dõi từ xa trên máy mình.
    8. `APP-102003` **Tính Calo, Macro & Thực đơn Giảm cân / Tăng cơ** *(Gym / Eat Clean)*: Tra calo món ăn Việt (phở, cơm tấm, trà sữa...); tính BMR/TDEE; ghi 3 bữa + nước uống trong 5 giây; biểu đồ cân nặng/vòng eo; **Gold:** gợi ý thực đơn 7 ngày & lưu món riêng.
    9. `APP-102004` **Theo dõi Thói quen & Bỏ thói quen xấu (Habit Streak)** *(Cá nhân)*: Đếm chuỗi ngày duy trì liên tiếp; bảng ô vuông màu theo năm kiểu GitHub; nhắc đúng khung giờ vàng; chế độ nghỉ phép không mất streak; **Gold:** không giới hạn thói quen & thống kê năm.
  - **Nhóm C — Tài chính Cá nhân & Gia đình:**
    10. `APP-103001` **Sổ Chi tiêu Cá nhân & 6 Hũ Tài chính** *(Người đi làm)*: Nhập thu/chi trong 3 giây; tự chia thu nhập vào 6 hũ; cảnh báo chạm 80% ngân sách danh mục; biểu đồ tròn chi tiêu tháng; **Gold:** nhiều ví/ngân hàng & xuất Excel cuối năm.
    11. `APP-103002` **Chia tiền Nhóm, Đi chơi & Phòng trọ (Split Bill)** *(Nhóm bạn / Ở ghép)*: Ghi ai đã trả tiền ăn/phòng/điện nước; tối ưu "Ai chuyển cho Ai" ít giao dịch nhất; tạo VietQR cá nhân thu nợ 1 chạm; đánh dấu đã trả/còn thiếu; **Gold:** không giới hạn nhóm & gửi link xem không cần đăng nhập.
    12. `APP-103003` **Theo dõi Trả góp, Nợ thẻ tín dụng & Quỹ Tiết kiệm** *(Cá nhân)*: Liệt kê khoản trả góp, ngày sao kê & hạn thanh toán thẻ; nhắc trước 3 ngày tránh phạt lãi; tính gốc còn lại; thanh tiến độ quỹ tiết kiệm; **Gold:** mô phỏng phương án trả nợ tiết kiệm lãi nhất.
    13. `APP-103004` **Quản lý Tiền Cho thuê Nhà / Phòng đơn lẻ (1–3 phòng)** *(Chủ nhà nhỏ)*: Ghi chỉ số điện/nước tự nhân tiền phòng; tạo phiếu báo tiền có VietQR gửi Zalo; lưu ảnh công tơ & hạn hợp đồng; đánh dấu đã thu/trễ hạn; **Gold:** nhắc thu tiền tự động & lưu nhiều hợp đồng qua các năm.
    14. `APP-103005` *(Mã `/admin`: `APP-842519`)* **Du lịch Nhóm: Lịch trình (Agenda) & Chia tiền Chuyến đi** *(Nhóm bạn / Gia đình đi chơi)*: Lập lịch trình theo ngày/giờ + checklist đồ mang theo; ghi ai chi khoản nào; thuật toán tối ưu Min-Cash-Flow rút gọn số lần chuyển khoản + tạo VietQR thu tiền 1 chạm; **Gold:** gửi link xem lịch trình chung & xuất tổng kết PDF.
    15. `APP-103006` *(Mã `/admin`: `APP-482195`)* **Sổ Tích lũy Vàng & Giá vốn Trung bình** *(Người mua vàng tích sản)*: Ghi từng lần mua (0.1 chỉ, 1 chỉ, 10 chỉ, nhẫn ép vỉ 9999 / SJC / vàng 610), lưu tên tiệm vàng (để bán lại đúng tiệm khỏi mất giá) + tiền công + ảnh tem/hóa đơn; tự tính tổng số chỉ, giá vốn trung bình & lời/lỗ theo giá thị trường; **Gold:** khóa mã riêng tư & theo dõi nhiều loại vàng.
    16. `APP-103007` *(Mã `/admin`: `APP-735820`)* **Sổ Hụi & Lịch Đóng / Hốt Hụi** *(Người chơi hụi / Chủ hụi nhỏ)*: Theo dõi nhiều dây hụi cùng lúc (hụi ngày/tuần/tháng); phân biệt hụi sống vs hụi chết (đã hốt); nhắc đúng ngày đóng hụi + tính tổng tiền cần đóng trong tuần/tháng & lãi/lỗ thực tế từng dây; **Gold:** quản lý nhiều dây hụi & chia sẻ link đối chiếu.
  - **Nhóm D — Học tập, Sinh viên & Nghề nghiệp:**
    14. `APP-104001` **Tính Tín chỉ, GPA & Dự đoán Điểm Qua môn** *(Sinh viên ĐH)*: Nhập môn, tín chỉ & điểm thành phần; quy đổi thang 10 ↔ thang 4; tính điểm cần thi cuối kỳ; đếm tín chỉ tích lũy vs còn thiếu; **Gold:** lưu trọn 4–5 năm học & xuất bảng điểm PDF.
    15. `APP-104002` **Flashcard Học Từ vựng Ngoại ngữ & Ôn thi** *(Học sinh / Văn phòng)*: Thẻ 2 mặt Từ–Nghĩa–Ví dụ; thuật toán lặp lại ngắt quãng (Spaced Repetition); kiểm tra nhanh 5 phút mỗi ngày; đếm từ đã thuộc theo chủ đề; **Gold:** nhập hàng loạt từ Excel & phát âm tự động.
    16. `APP-104003` **Bấm giờ Tập trung Pomodoro & Việc cần làm (To-do)** *(Học sinh / Freelancer)*: Đồng hồ 25p/5p kèm âm thanh trắng; danh sách việc theo độ ưu tiên; thống kê giờ tập trung ngày/tuần; chế độ toàn màn hình tối giản; **Gold:** nhạc nền mở rộng & báo cáo năng suất tháng.
    17. `APP-104004` **Tính Lương Thực nhận (Gross ↔ Net), OT & Thuế TNCN** *(Người đi làm / HR)*: Quy đổi Gross ↔ Net chuẩn BHXH & giảm trừ gia cảnh; ghi giờ OT (150%/200%/300%) hằng ngày; tự cộng lương dự kiến cuối tháng; tính thuế TNCN; **Gold:** lưu lịch sử lương từng năm & xuất bảng đối chiếu.
  - **Nhóm E — Sở thích, Đọc sách & Tiện ích Khác:**
    18. `APP-105001` **Giá sách Cá nhân & Nhật ký Đọc sách** *(Người thích đọc)*: Quản lý sách Đang đọc, Muốn mua, Đã xong & Cho mượn; ghi số trang & trích dẫn hay; đếm mục tiêu đọc năm; nhắc ai mượn quá 30 ngày; **Gold:** xuất ảnh trích dẫn đẹp chia sẻ MXH.
    19. `APP-105002` **Lịch Chơi Thể thao & Chia tiền Sân Cầu lông / Pickleball** *(Nhóm đánh cầu/bóng)*: Điểm danh thành viên cố định & vãng lai; tự chia tiền sân + ống cầu/bóng theo người đi buổi đó; tạo VietQR thu tiền gửi Zalo; theo dõi quỹ nhóm; **Gold:** quản lý nhiều sân & bốc thăm chia cặp ngẫu nhiên.
    20. `APP-105003` **Két sắt Ghi chú, Mật khẩu & Giấy tờ Quan trọng (Mã hóa)** *(Cá nhân)*: Lưu nhanh CCCD, GPLX, MST, BHYT, Biển số xe; lưu STK ngân hàng & hợp đồng; khóa 2 lớp mã hóa; nhắc hạn hết CCCD/Hộ chiếu/Bằng lái trước 30 ngày; **Gold:** đồng bộ mã hóa qua Gmail chống mất dữ liệu khi đổi máy.

## 10. Bộ nâng cấp FnB chuyên sâu & Onboarding Marketing (Khảo sát thực tế 30/12)
- **Mục tiêu:** Bổ sung các tính năng vận hành quầy FnB chuyên sâu và công cụ tạo tài sản marketing tự động khi onboard khách hàng mới (tham khảo từ vận hành thực tế Sapo FnB).
- **Hạng mục kỹ thuật & UI/UX:**
  - **In đồng thời 2 phiếu (Bill khách + Phiếu Bếp/Bar tách riêng):** Khi tạo đơn/thanh toán ở nhóm FnB, tự động đẩy song song 1 hóa đơn thanh toán K58/K80 và 1 phiếu chế biến gọn cho bếp/bar (`Bàn/Khu vực`, `Tên món`, `Đ.vị`, `SL`, `Ghi chú topping/đá/đường` — ẩn đơn giá/thành tiền), hỗ trợ chọn máy in LAN/IP hoặc RawBT riêng cho bếp.
  - **Ô nhập nhanh Số thẻ rung (Pager) / Số bàn trên POS:** Cho phép gõ nhanh số thẻ rung (`1, 2, 9...`) hoặc chọn bàn ngay trên đầu giỏ POS FnB; hiển thị cỡ lớn trên Phiếu bếp và Bill tạm tính để gọi món nhanh.
  - **UI POS Mobile kiểu 2 cột FnB (Danh mục dọc + Lưới món có ảnh):** Trên màn hình điện thoại (`< 640px`), thêm chế độ hiển thị dải tab danh mục dọc bên trái + lưới 2 cột thẻ sản phẩm vuông có ảnh bên phải + thanh tóm tắt giỏ cố định dưới đáy (`Tổng tiền | Tiếp tục`) để thu ngân bấm 1 tay bằng ngón cái.
  - **Đăng nhập POS theo Mã thiết bị / Quầy:** Màn hình chọn nhanh *Chủ cửa hàng / Quản lý* vs *Thiết bị Quầy POS* (khóa chặt phiên thu ngân tại quầy bằng Passcode 6 số).
- **Hạng mục Marketing & Onboarding khách hàng:**
  - **Template Poster "FILE ĐI LÀM × [Tên Quán/Shop]" tự động:** Sau khi khách hoàn tất onboard/lên đơn đầu tiên, tạo nhanh 1 mẫu ảnh/poster đồng hành (logo thương hiệu + ảnh sản phẩm/quán + 3–4 điểm nổi bật + lời cảm ơn) để gửi tặng khách đăng Zalo/Facebook, thúc đẩy referral tự nhiên.

## 11. Bộ Thuế Hộ Kinh Doanh (7 Đầu sổ TT88, Tự tính Thuế & Hóa đơn Đầu vào XML) — Giai đoạn sau Tết / Thành lập HKD
- **Mục tiêu:** Khi sản phẩm đạt doanh thu ổn định (tự nuôi chi phí vận hành) và chính thức thành lập Hộ kinh doanh (HKD) sau Tết, mở rộng bộ công cụ phục vụ tệp HKD kê khai thuế chuẩn quy định mới và tạo thêm nguồn thu Add-on / đối tác.
- **Nhóm tự làm trên lõi FILE ĐI LÀM (không phụ thuộc bên thứ 3):**
  - **Tự động tính thuế GTGT & TNCN theo từng hóa đơn và theo kỳ:** Cấu hình tỷ lệ thuế HKD theo ngành (`1% + 0.5%`, `3% + 1.5%`, `5% + 2%`) $\rightarrow$ tự tính thuế dự kiến trên từng đơn `POS-` và bảng tổng hợp Thuế Tháng/Quý trong Báo cáo Tài chính.
  - **Xuất 7 đầu sổ kế toán Hộ kinh doanh chuẩn Thông tư 88 (`XLSX`):** Tổng hợp từ dữ liệu 8 Core (Doanh thu, Nhập–Xuất–Tồn, Sổ Quỹ, Chi phí, Công nợ, Lương) ra đúng mẫu Excel 7 đầu sổ để chủ tiệm nộp hoặc gửi kế toán.
  - **Nhập Hóa đơn đầu vào từ file XML / Excel tải từ `hoadondientu.gdt.gov.vn`:** Bóc tách MST nhà cung cấp, mặt hàng, tiền hàng, VAT từ file XML để tạo nhanh phiếu Nhập kho / Phiếu chi (tránh rủi ro bị chặn CAPTCHA khi crawl trực tiếp).
- **Nhóm kết nối đối tác pháp lý (Add-on gói Pro / Hoa hồng đại lý):**
  - Kết nối API tổ chức phát hành Hóa đơn điện tử được Tổng cục Thuế cấp phép (MISA meInvoice, Viettel S-Invoice, VNPT, EasyInvoice...) + Chữ ký số của HKD (kết hợp Mục 3 *Hóa đơn điện tử* ở trên).

## 12. Chiến lược Phễu Link-in-Bio TikTok & Giao diện `/ecom` kiểu App Store + POS 2 cột
- **Giai đoạn hiện tại (giữ dòng tiền tự nuôi):** Tiếp tục chạy TikTok Ads vào `/ecom` bán Google Sheets có sẵn; chỉ tắt dần các sản phẩm Apps Script cũ sau khi Trục 1 đã có tệp khách ổn định.
- **Trang Link-in-Bio tổng hợp cho TikTok (khi Trục 1 vững):**
  - **Tầng trên (ưu tiên):** **Trục 1 — Web App Quản lý Bán hàng & Kho** (hiển thị các ngành hàng đủ lõi đang mở).
  - **Tầng dưới:** **Trục 3 — Kho File Google Sheets & Mini App** (Google Sheets thuần `/copy` + Mini Web App).
- **Nâng cấp giao diện `/ecom` kiểu App Store + POS Mobile 2 cột:**
  - **Thanh danh mục dọc bên trái (mobile & desktop):** Cho phép lướt nhanh hàng trăm file Sheets và Mini App mà không bị cuộn dài.
  - **Trải nghiệm Mini App kiểu App Store:** Bấm vào Mini App là **Dùng thử Free ngay bằng Gmail 1 chạm** → mở khóa gói Gold nếu cần đồng bộ/tính năng nâng cao → kèm hướng dẫn 1 chạm **"Thêm vào màn hình chính (PWA)"** để dùng như app điện thoại. Google Sheets vẫn bán & giao link `/copy` như bình thường.

## 13. Menu Online QR Tại Bàn & Lịch Hẹn Ngày Kiểu Google Calendar (Sau đợt hoàn thiện lõi)
- **Menu Online & Gọi món qua QR tại bàn (F&B / Bar / Pub):**
  - Sinh **Mã QR riêng cho từng bàn** (`?menu=<shopSlug>&table=<TenBan>`) in dán tại bàn; khách quét QR tự xem thực đơn có ảnh/giá/topping, tự đặt thêm món đẩy thẳng vào POS & Bếp (có chuông báo xác nhận).
- **Lịch Hẹn Ngày theo KTV / Bàn kiểu Google Calendar (`BookingsPage.jsx`):**
  - Chế độ **`Lịch Ngày theo KTV / Bàn`** (Resource Timeline: trục dọc `08:00 → 23:00`, trục ngang từng cột **KTV/Giường** hoặc **Bàn/Khu VIP** cho Nail/Spa & Bar/Pub đông khách), chạm vào ô giờ trống tạo lịch ngay & chặn trùng giờ.

---

## 14. Chốt đơn Livestream TikTok / Facebook tự động & Nhắn Zalo cá nhân (theo mẫu TPOS)
- **Bắt bình luận Livestream real-time (`A1`, `A2 + SĐT`):** Kết nối phiên Live TikTok / Facebook để tự động gom bình luận đặt hàng vào danh sách chờ xử lý theo từng chiến dịch/phiên Live (hiển thị tên nick, nội dung comment, SĐT, cảnh báo lịch sử boom hàng nếu có).
- **Tạo đơn 1 chạm & Gửi xác nhận sang Zalo cá nhân:** Bấm `Tạo đơn` trực tiếp từ dòng bình luận trên điện thoại/PC và gửi tin nhắn chốt đơn kèm tổng tiền/link VietQR sang **Zalo cá nhân** của khách hàng.
