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

3. **Quy chuẩn Pricing, Tài khoản Gmail & Thiết bị Đồng thời (Core bán FULL — Pricing chỉ theo Quy mô):**
   - **Free (`0đ`):** Full 8 Core • 50 SP • 150 đơn/tháng • 1 Chủ tiệm • 1 Chi nhánh • **1 thiết bị**.
   - **Go (`19k/tháng`):** Full 8 Core • 200 SP • 1.500 đơn/tháng • 1 Chủ + **2 Nhân viên Gmail** • 1 Chi nhánh • **3 thiết bị**.
   - **Plus (`69k/tháng`):** Full 8 Core • 1.000 SP • 2.000 đơn/tháng • 1 Chủ + **1 Quản lý & 4 Nhân viên Gmail** • 1 Chi nhánh • **6 thiết bị**.
   - **Pro (`99k/tháng` — Decoy Pricing chủ lực):** Full 8 Core • 5.000 SP • 10.000 đơn/tháng • **Tới 5 Chi nhánh** • **5 Quản lý & 15 Nhân viên Gmail** • **Không giới hạn thiết bị** • **Khóa GPS & Nhật ký thao tác**.
   - **Chống xài chung Gmail:** Chủ tiệm tối đa 2 thiết bị cùng lúc (Free: 1); mỗi Gmail nhân viên chỉ hoạt động trên **1 thiết bị tại 1 thời điểm** (*Single Active Session*) + Chủ tiệm có quyền **Đăng xuất từ xa**.

4. **QUY CHUẨN UI/UX & KỸ THUẬT SAAS WEB APP (HỢP NHẤT — BẮT BUỘC TUÂN THỦ 100%):**
   - **Bố cục Full-Bleed, Điều hướng & 5 Page Archetypes:**
     - Màn hình Onboarding/Wizard dùng **Full-Bleed Canvas (`100dvh`, `overflow: hidden`)** khóa đồng thời `html` & `body` (qua `.fdl-app-locked` trong shell) để không lộ thanh scroll thừa; tuyệt đối cấm **nested cards**, **floating form boxes**, **thanh nhấn sáng mép trái trên card chọn**, **pill báo lỗi/trạng thái**, và trùng lặp label–placeholder *(chi tiết xem `.agents/rules/saas-webapp-ui-standards.md` §6)*.
     - Điều hướng dùng **Left Sidebar Accordion (`w-56` mở rộng / `w-16` icon rail thu gọn, 7 nhóm mở đơn + nút `Bán hàng (POS)` ghim đầu)** kết hợp **Topbar 1 Tầng (`h-12`)** (bỏ Topbar 2 tầng & hover mega-menu; giữ **Master Search `Ctrl+K`** ở giữa, `Hỗ trợ` và Avatar 2 dòng mở 4 mục; mobile `< lg` dùng Drawer; chế độ `PosPage` ẩn Sidebar + Topbar để Focus Fullscreen).
     - Mọi màn hình trong `pos-app/src/pages/` bắt buộc tuân thủ đúng 1 trong **5 Page Archetypes**: *(1) Master List* (`flex h-full min-h-0 w-full flex-col bg-white overflow-hidden` + `flex-1 min-h-0 overflow-auto`, không card nổi, không `max-w-* mx-auto`), *(2) Detail & Form* (`SideDrawer` ghim đáy hoặc Split-View 80/20), *(3) Settings & Profile Hub 3 cột* (`Secondary Sidebar w-56` + giữa Hidden Grid + phải Bookmark TOC `w-52`), *(4) Analytics & Reports Hub* (`ReportsCatalogPage` 3 cột Hidden Grid `xl:grid-cols-3`, `DashboardPage`), *(5) Focus Fullscreen Workspace* (`PosPage`).
     - Toolbar module gọn **1 hàng** (`sticky top-0 z-30 border-b border-slate-200 bg-white px-5 py-3`, tìm kiếm `w-56` + `<FilterDropdown>` + 1 CTA).
   - **Bảng dữ liệu & Side Drawer:**
     - `<th>` sticky (`sticky top-0 z-20 bg-white`), **tuyệt đối không dùng viền dọc** (`border-r`/`border-l`), chỉ dùng viền ngang mảnh + `hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_#10b981]`, padding `px-3.5 py-2.5`.
     - Mọi thao tác Thêm / Sửa / Chi tiết đi qua **`SideDrawer` trượt phải** và **BẮT BUỘC dùng prop `onSubmit` + `footer`** để nút `Hủy / Lưu` ghim cố định ở thanh đáy (cấm để nút trôi lơ lửng giữa thân drawer).
   - **Chống thao tác nhầm (ConfirmDialog bắt buộc):**
     - Tuyệt đối **cấm** xóa dữ liệu (nhân viên, sản phẩm, giao dịch thu–chi) hoặc chốt/tạo phiếu tiền (Thu nợ, Trả nợ NCC, Chốt & Chi lương) chỉ bằng 1 cú bấm không hỏi lại — bắt buộc qua `ConfirmDialog`.
   - **Lưu dữ liệu thật 100% (Zero Fake Save):**
     - Mọi phân hệ (`products`, `orders`, `cashbook`, `shifts`, `stock_ins`, `staff`, `roster`, `attendance`, `sessions`, `rolePermissions`) **BẮT BUỘC** vừa ghi (`setDoc` / `deleteDoc`) vừa lắng nghe real-time (`onSnapshot`) từ Firestore `webapp_workspaces/{wsId}/...` (và có `localStorage` fallback khi Dùng thử chưa đăng nhập) — tuyệt đối không chỉ `setState` trên RAM để F5 là mất dữ liệu.
   - **Typography (Single `Inter` Scale), Icon & Ngày giờ:**
     - Dùng **duy nhất font `Inter`** xuyên suốt `sans`, `heading`, `mono`, `serif` (`13px` base, `<select>` `12px`, bỏ hoàn toàn `Montserrat` và `Google Sans Flex` trong app); mã định danh `XXX-XXXXXX` dùng `font-mono` (`tabular-nums`) sạch không đóng pill sặc sỡ; trạng thái dùng chấm tròn `w-1.5 h-1.5 rounded-full`; ảnh sản phẩm dùng ảnh thật `w-9 h-9` hoặc chữ cái đầu/màu trung tính (cấm emoji túi xách `🛍️`).
     - **Cấm dùng mũi tên Unicode (`←`, `→`) trong nút bấm** (lệch baseline trên Windows/Inter) — luôn dùng icon SVG (`lucide-react`).
     - Ngày giờ thống nhất `dd/mm/yyyy` & `HH:mm` (24h). Không chèn hint dài dòng `Tác dụng:...`.
   - **Bảo mật Hybrid Auth (SĐT + Gmail, bỏ hẳn Mã PIN 4 số):**
     - Hỗ trợ đăng nhập **Hybrid Auth (Số điện thoại hoặc Gmail liên kết + Mật khẩu, và Google 1 chạm)**; hiển thị định danh qua `formatUserIdentity()` (ẩn đuôi kỹ thuật `@phone.filedilam.vn`). Phân quyền nhân sự 1 nguồn duy nhất trong `Hồ sơ Nhân sự EMP-` (cấp tài khoản SĐT + mật khẩu khởi tạo qua Cloud Function / `staffWorkspaceMap`, không dùng mã PIN 4 số), Chủ tiệm tự bật/tắt **Ma trận Phân quyền chi tiết**, kết hợp **Khóa tọa độ GPS cửa hàng**, **Single Active Session** và **Nhật ký Hệ thống (`LOG-XXXXXX`)**.
   - **Auto-save & Danh mục động:** Cấu hình trong Cài đặt tự động lưu; danh mục sản phẩm, đơn vị, chi phí, tài khoản thu/chi và kênh bán khai báo động theo từng ngành nghề.

