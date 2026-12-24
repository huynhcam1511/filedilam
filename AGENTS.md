# MASTER AGENTS — HIẾN PHÁP TỔNG HỆ SINH THÁI FILE ĐI LÀM
> **Thương hiệu:** FILE ĐI LÀM  
> **Định hướng công nghệ:** Hệ sinh thái chỉ tập trung **2 mảng duy nhất**: **(A) Web App SaaS `filedilam`** (Firebase + React) và **(B) Sản phẩm Google Sheets thuần / Tài liệu** bán trên `/ecom`. **NGỪNG hoàn toàn việc phát triển phần mềm bằng Google Apps Script (`_Code.gs` / `_Index.html`).**

---

## 1. PHÂN RANH 2 HỆ THỐNG ĐỘC LẬP

| Hệ thống | Phạm vi thư mục / file | Công nghệ | Bộ quy chuẩn áp dụng |
| :--- | :--- | :--- | :--- |
| **A. Web App SaaS chính `filedilam`** *(Landing, POS/Core, Storefront `/ecom` & `/admin`)* | Root (`index.html`, `pos-app/`, `ecom.html`, `admin.html`, `admin.js`, `functions/`, `firestore.rules`, `assets/`) | React + Tailwind + Firebase Hosting / Firestore / Cloud Functions | **Mục 2, Mục 3 & Mục 5** ngay bên dưới + `.agents/rules/saas-webapp-ui-standards.md`. |
| **B. Sản phẩm Google Sheets & Tài liệu** *(Template bán cho khách trên `/ecom`)* | `PROJECTS_WEBAPPS/[TenSanPham]/` | Google Sheets thuần (công thức, Data Validation, Conditional Formatting) / Google Docs / PDF | **Mục 4** + `.agents/rules/google_sheets_thuan_standards.md` (KHÔNG tạo Web App Apps Script). |

---

## 2. QUY CHUẨN CHO WEB APP CHÍNH `filedilam` (STOREFRONT & FIREBASE)

1. **Quy trình kỹ thuật bất biến:**
   - Làm việc theo chuẩn `AUDIT → ROOT CAUSE → DESIGN IMPACT → IMPLEMENT → TEST → REPORT`.
   - Không báo tính năng "đã hoàn tất / đã chạy" khi chưa kiểm chứng thực tế bằng test hoặc trình duyệt.
   - Không fake success (không hiển thị thông báo thành công khi API / Firestore / Cloud Function chưa trả về kết quả hợp lệ).
2. **Bảo vệ dữ liệu thật & Luồng thanh toán:**
   - Tuyệt đối không xóa/sửa dữ liệu đơn hàng, giao dịch thanh toán, user hoặc quyền truy cập thật trên Firestore/Production.
   - Mọi thay đổi liên quan đến `firestore.rules` phải tuân thủ nguyên tắc bảo mật tối thiểu (least privilege) và ủy quyền cho `firestore-rules-author` khi có yêu cầu sửa rules.
   - Không làm gãy luồng webhook thanh toán, giao link `/copy`, giỏ hàng, mã giảm giá hoặc trang `admin.html`.
   - Hotline hỗ trợ chuẩn của FILE ĐI LÀM: `0938134576` (`0938.134.576`).
3. **Phạm vi thay đổi tối thiểu:**
   - Giữ cấu trúc hiện hữu của Storefront, không tự ý refactor toàn bộ giao diện hay đổi stack ngoài phạm vi yêu cầu.

---

## 3. QUY CHUẨN COPYWRITING MARKETING & CHUYỂN ĐỔI SẢN PHẨM

Mọi nội dung giới thiệu sản phẩm trên Storefront (Tên, Badge, Mô tả ngắn, Chi tiết tính năng, Đối tượng, Cách dùng) bắt buộc viết theo tư duy **thuyết phục khách mua hàng (Conversion-First Copywriting)**, **TUYỆT ĐỐI KHÔNG** viết như tài liệu kỹ thuật khô khan.

1. **Nguyên tắc cốt lõi ("Bán kết quả, không chỉ liệt kê tính năng")**:
   - Đánh thẳng vào **nỗi đau thực tế** (thất thoát hàng, nhầm giá vốn, quên công nợ, mất hàng giờ tổng hợp thủ công) $\rightarrow$ đưa ra **giải pháp tức thì** $\rightarrow$ khẳng định **kết quả đo lường được** và **xóa rào cản mua hàng** (*không cần rành Excel/code, dùng được trên điện thoại, mua 1 lần dùng trọn đời*).
   - Ngôn ngữ gần gũi, thực chiến, câu ngắn dễ quét nhanh trên Mobile.

2. **Bắt buộc Badge (`tag`) đồng bộ cho mọi sản phẩm**:
   - Không để sản phẩm bị trống badge khi cần nổi bật trên lưới.
   - Dùng nhãn ngắn gọn 1–2 từ, **CẤM bọc dấu ngoặc vuông `[...]`**: `TIẾT KIỆM`, `BEST SELLER`, `BÁN CHẠY`, `PHỔ BIẾN`, `MỚI`.

3. **Cấu trúc 5 lớp chuẩn cho mỗi sản phẩm**:
   - **Heading 1 (`name`)**: Rõ công dụng + đối tượng/nền tảng, gọn 6–10 từ.
   - **Heading 2 (`description` — 2 gạch đầu dòng `✓`)**:
     - *Dòng 1*: Giải quyết vấn đề cốt lõi cho ai + thay thế sổ sách rời rạc.
     - *Dòng 2*: Lợi ích tự động hóa + xóa rào cản (không cần rành công thức, mua 1 lần dùng trọn đời).
   - **Thông tin chi tiết (`featuresDetail` — chuẩn hóa duy nhất `<h3>`, `<p>`, `<ul><li>`)**:
     1. *Vấn đề bạn đang gặp phải?* (3 nỗi đau thực tế).
     2. *Bộ công cụ này giúp bạn giải quyết thế nào?* (Chia theo từng Module: Tên Module $\rightarrow$ 1 câu giá trị thực tế $\rightarrow$ 2–3 bullet tính năng in đậm từ khóa).
     3. *Lý do nên dùng ngay hôm nay* (Tự động 100%, không sợ xóa nhầm công thức, hỗ trợ 1-1).
   - **Đối tượng sử dụng (`suitableFor`)**: Bắt buộc ghi rõ 3–4 nhóm khách hàng cụ thể (không được bỏ trống hoặc ghi sơ sài 1–2 từ).
   - **Cách dùng nhanh (`usageGuide`)**: Gói gọn 3 bước bắt đầu trong 3 phút.

---

## 4. QUY CHUẨN CHO SẢN PHẨM GOOGLE SHEETS (`/ecom`) — 2 DÒNG THUẦN

Mọi sản phẩm Google Sheets / Tài liệu bán kèm trên `/ecom` thuộc đúng 1 trong 2 dòng sau (**tuyệt đối không làm Web App Apps Script**):

| Dòng sản phẩm | Mục đích & Nội dung | Cấu trúc bàn giao | Trải nghiệm khách hàng & Rule áp dụng |
| :--- | :--- | :--- | :--- |
| **1. Dòng BUM ORDER** *(Phễu giá rẻ 19k–49k)* | Tài liệu **đọc hiểu & áp dụng ngay**: Bộ Prompt AI, quy trình SOP, bàn giao ca, thủ tục nghị định mới, checklist cuối năm / báo cáo kế toán... Phân bổ vào đủ 6 danh mục trên Landing Page. | Google Sheets trình bày đẹp (không script) hoặc Google Docs / PDF. | File **sạch 100%**, không nút menu thừa, không sheet ẩn rác, không cần ủy quyền. |
| **2. Dòng Google Sheets Thuần** *(Workbook tương tác)* | Planner, bảng tính tự nhảy ngày/tuần, sổ thu chi/công nợ bằng công thức thuần, biểu đồ tự động. | Google Sheet thuần dùng công thức (`QUERY`, `FILTER`, `SUMIFS`...), không có `_Index.html`. | Bàn giao Google Sheet sạch; khách `/copy` dùng ngay không cần cấp quyền Apps Script. Tuân thủ `.agents/rules/google_sheets_thuan_standards.md`. |

- **Vị trí lưu trên Google Drive (`huynhcam1511102`)**: Thư mục `FILE_DI_LAM` chia rõ `01_BAN_CHINH_THUC_BAN_KHACH/` (file sạch lấy link `/copy`), `02_BAN_NHAP_DEV/` và `03_TAI_NGUYEN_ANH_BIA/`.

---

## 5. KIẾN TRÚC WEB APP SAAS (`FILE ĐI LÀM`) — 3 URL CỐ ĐỊNH, FULL 8 CORE & PRICING THEO NGÀNH × QUOTA

1. **Hệ thống 3 URL cố định mãi mãi (Không đẻ thêm link rời rạc):**
   - **`/` (`index.html` + React Web App):** Cổng đăng nhập Gmail 1 chạm, App Launcher & Không gian làm việc hợp nhất ngay tại `/` (đường dẫn `/pos` cũ chỉ dùng redirect 301 về `/`).
   - **`/ecom` (`ecom.html`):** Cửa hàng TMĐT gắn link TikTok, bán Google Sheets thuần và gói mở khóa Web App theo Ngành.
   - **`/admin` (`admin.html`):** Trang quản trị duy nhất (Đơn hàng, Sản phẩm, Ma trận Ngành × Phiên bản, Đo lường giữ chân & Góp ý Beta).

2. **Ma trận 2 Trục (Full 8 Core Dùng Chung × Nhiều Ngành Nghề):**
   - **Trục Dọc (8 Core luôn mở FULL trọn bộ — Không tách lẻ):**
     1. *Trang chủ & Việc hôm nay* (lọc `Hôm nay / 7 ngày / Tháng / Tất cả`)
     2. *Báo cáo Lời / Lỗ* (đối soát két, VietQR, lãi ròng dòng tiền)
     3. *Quầy Thu tiền (POS)* (chạm 0s, tìm viết tắt, giữ đơn, in tạm tính có QR, kết hợp/ghi nợ)
     4. *Xem lại Hóa đơn cũ* (in K58/K80/A5/A4, ESC/POS, RawBT)
     5. *Mở / Chốt Ca & Bàn giao két* (`SHF-XXXXXX`)
     6. *Kho hàng & Định lượng (BOM)* (`PRD-XXXXXX`, `MAT-XXXXXX` — động cơ Core trừ nguyên liệu tự động, bật/tắt theo Industry Preset)
     7. *Nhập hàng & Nhà cung cấp* (`STK-XXXXXX`)
     8. *Sổ Thu – Chi & Khách quen / Công nợ* (`TXN-XXXXXX`, `DEB-XXXXXX`)
   - **Trục Ngang (Ngành nghề / `industryPresets.js`):** Mỗi ngành chỉ là bộ cấu hình từ ngữ, bật/tắt BOM, dữ liệu mẫu riêng và mức giá riêng gắn vào cùng 1 bộ 8 Core (`retail_fnb`, `fashion`, `construction`, `transport`, `rental`, mở rộng `grocery`, `spa_salon`, `garage`).
   - **Mã định danh bắt buộc (`XXX-XXXXXX`):** Mọi bản ghi sinh mới trong Web App phải dùng tiền tố 3 chữ in hoa + 6 chữ số (`PRD-`, `MAT-`, `POS-`, `SHF-`, `STK-`, `TXN-`, `DEB-`).

3. **Quy chuẩn Pricing & Quota (Core bán FULL — Pricing chỉ theo Ngành & Quota):**
   - **Dùng thử (`Free Beta` — 0đ):** Mở **Full 8 Core**, 1 Chủ – 1 Chi nhánh, giới hạn rộng số đơn/sản phẩm & 5 lượt/tháng tính năng nâng cao mới.
   - **1 Mình làm 1 Tiệm (Mua 1 lần dùng trọn đời theo Ngành):** `99k – 149k / Ngành` (mở **Full 8 Core** không giới hạn đơn/sản phẩm của ngành đó, 1 Chủ – 1 Chi nhánh, 20 lượt/tháng tính năng nâng cao mới).
   - **Mở rộng Quy mô (`Pro / Scale` — Thu tháng/năm):** Mở từ **2 Chi nhánh** trở lên, **2+ Nhân viên** phân quyền theo Gmail (`OWNER / MANAGER / STAFF`) dùng chung, và **Không giới hạn** tính năng nâng cao.

4. **Quy chuẩn UI/UX & Bảo mật SaaS (Bắt buộc — Cấm giao diện kiểu Apps Script):**
   - Áp dụng triệt để `.agents/rules/saas-webapp-ui-standards.md`: **Full-Bleed** trên nền trắng (`bg-white`), không card lồng card, không `max-w-* mx-auto` bóp hẹp để thừa khoảng trắng, không kẻ dọc trong bảng, chống lạm dụng pill (`XXX-XXXXXX` dùng `font-mono` sạch), nhập liệu qua **Side Drawer** thay cho modal căn giữa.
   - **Auto-save mặc định:** Mọi cấu hình trong Cài đặt đều tự động lưu (`debounce` + đồng bộ Firestore), không bắt bấm nút `Lưu cài đặt` thủ công.
   - **Bảo mật SaaS hiện đại:** Phân quyền nhân sự theo **Tài khoản Gmail**, hỗ trợ khóa **Tọa độ GPS cửa hàng** chống chỉnh sửa từ xa, và ghi nhận mọi thao tác Thêm/Sửa/Xóa/Thiết lập vào **Nhật ký Hệ thống (`LOG-XXXXXX`)**.
   - **Danh mục Hệ thống linh hoạt:** Danh mục sản phẩm, đơn vị tính, chi phí (Định phí / Biến phí), tài khoản thu/chi và nguồn thu đều khai báo động trong Cài đặt theo ngành nghề, tuyệt đối không hardcode cứng.

