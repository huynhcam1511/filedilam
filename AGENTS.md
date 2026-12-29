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
   - **Trục Ngang (Ngành nghề 2 cấp & Kênh bán / `industryPresets.js`):**
     - **Chỉ đổi lớp vỏ (từ ngữ, đơn vị, dữ liệu mẫu) trên cùng 1 bộ 8 Core — KHÔNG phân hóa cứng TM/SX/DV:** Thực tế tại Việt Nam (Cá nhân, HKD, DNTN, Công ty TNHH nhỏ), 1 ngành thường là mô hình lai làm cả mua bán + dịch vụ/cho thuê + sản xuất/gia công. Vì vậy **nhóm ngành nào cũng phải mở đủ** các khả năng lõi (Bán hàng, BOM/Sản xuất, Dịch vụ/Cho thuê & Đặt cọc), không khóa cứng hay gắn nhãn phân hóa *"chỉ Thương mại / Sản xuất / Dịch vụ"*.
     - **Tách Kênh bán khỏi Ngành hàng:** *Bán Online / Livestream / Sàn TMĐT (Shopee, TikTok, Lazada, Zalo/FB, COD)* và *Khách sỉ / Đại lý* là **Kênh bán** (chọn nhiều song song với Ngành hàng), không phải 1 ngành hàng riêng.
     - **Danh mục Ngành 2 cấp:** Nhóm Cấp 1 (**29 Nhóm chuẩn tách biệt**) $\rightarrow$ Ngành cụ thể Cấp 2 (230+ ngành thực tế VN + tự nhập), tất cả chạy trên cùng lõi 8 Core.
     - **Hút về Lõi — Công tắc hóa tính năng đặc thù & 2 tầng Version:** Tuyệt đối **không** nhân bản màn hình hay viết code tách rời cho từng nhóm ngành. Mọi tính năng chung (90%) code 1 lần ở Core để cả 29 nhóm tự hưởng; tính năng đặc thù của một vài nhóm (10%, VD: *Chốt điện nước*, *Tiền cọc & Ngày trả*, *Số lô / Hạn sử dụng*) phải viết thành **Module / Công tắc (Feature Toggle) nằm trong Core** để nhóm nào cần thì bật lên (nhóm khác dùng ké được ngay). Nhóm chưa có dữ liệu mẫu riêng tự kế thừa từ bộ mẫu gốc gần nhất. Tách bạch **`CORE Version`** (nâng cấp tính năng lõi) và **`Preset Version`** (mức độ hoàn thiện từ ngữ & dữ liệu mẫu của từng nhóm trong 29 nhóm).
   - **Mã định danh bắt buộc (`XXX-XXXXXX`):** Mọi bản ghi sinh mới trong Web App phải dùng tiền tố 3 chữ in hoa + 6 chữ số (`PRD-`, `MAT-`, `POS-`, `SHF-`, `STK-`, `TXN-`, `DEB-`).

3. **Quy chuẩn Pricing, Tài khoản & Thiết bị Đồng thời (Core bán FULL — Pricing chỉ theo Quy mô):**
   - **Free (`0đ`):** Full 8 Core • 200 SP & NVL • 1.500 đơn/tháng (`weeklyOrders: -1`) • 1 Chủ tiệm + **1 Nhân viên** • 1 Chi nhánh • 1 Kho • **Chủ tối đa 3 thiết bị, NV 1 thiết bị/tài khoản** • 30 lượt xuất Excel/tháng (không gắn cam kết *"trọn đời"* / *"mãi mãi"* cho gói 0đ).
   - **Go (`29k/tháng`):** Full 8 Core • 600 SP & NVL • 4.000 đơn/tháng • 1 Chủ + **3 Nhân viên** • 1 Chi nhánh • 1 Kho • **Chủ tối đa 4 thiết bị, NV 1 thiết bị/tài khoản** • 80 lượt xuất Excel/tháng.
   - **Plus (`69k/tháng`):** Full 8 Core • 2.000 SP & NVL • 8.000 đơn/tháng • 1 Chủ + **2 Quản lý & 8 Nhân viên** • 1 Chi nhánh • 1 Kho • **Chủ tối đa 4 thiết bị, NV 1 thiết bị/tài khoản** • 200 lượt xuất Excel/tháng • mở **Đẩy ĐVVC 2 chiều, Đối soát COD & Phân quyền chi tiết**.
   - **Pro (`99k/tháng` — Decoy Pricing chủ lực):** Full 8 Core • 5.000 SP & NVL • 20.000 đơn/tháng • 1 Chủ + **5 Quản lý & 35 Nhân viên** • 1 Chi nhánh • 1 Kho (mở thêm tính Add-on **+49k/CN/tháng**, **+29k/Kho/tháng**) • **Chủ tối đa 4 thiết bị, NV 1 thiết bị/tài khoản** • **Không giới hạn xuất Excel** • **Khóa GPS & Nhật ký thao tác (`LOG-`)**.
   - **Chính sách tặng tháng 2 tầng (Bonus Months — không hạ giá gốc):** (1) **Kích hoạt lần đầu** (`firstTimeBonusMonths: 1` qua `webapp_config/pos`): tặng `+1 tháng` cho đơn trả phí đầu tiên; (2) **Ưu đãi chu kỳ**: 3 tháng (`+0`), 6 tháng (`+1`), 12 tháng (`+2`), cộng dồn ngày còn dư khi gia hạn sớm hoặc nâng cấp.
   - **Chống xài chung tài khoản (Per-Account Concurrency):** Tài khoản Chủ tiệm tối đa `3` thiết bị ở Free / `4` thiết bị ở gói trả phí; mỗi tài khoản Nhân viên / Quản lý chỉ hoạt động trên **1 thiết bị tại 1 thời điểm** (*Single Active Session*) + Chủ tiệm có quyền **Đăng xuất từ xa**.

4. **QUY CHUẨN KIẾN TRÚC DỮ LIỆU, BẢO MẬT & UI/UX SAAS WEB APP (BẮT BUỘC TUÂN THỦ 100%):**
   - **Quy chuẩn UI/UX SaaS (Desktop + Mobile) & Cổng kiểm tra tự động:** Toàn bộ chuẩn bố cục Desktop & Mobile (`375px–430px`, Bottom Tab Bar, Mobile List View, vùng chạm `44px`, chống zoom iOS `16px`, PWA), bảng dữ liệu, `SideDrawer`, Motion/Hover, Dynamic Brand Theme (`--fdl-primary*`) và chống AI slop áp dụng theo một nguồn chuẩn duy nhất tại `.agents/rules/saas-webapp-ui-standards.md` (Mục 1–7). Mọi chỉnh sửa trong `pos-app/src/` **bắt buộc pass** cổng kiểm tra `npm run audit:ui` (`pos-app/scripts/audit-ui.mjs`).
   - **Chống thao tác nhầm (`ConfirmDialog` bắt buộc):** Tuyệt đối **cấm** xóa dữ liệu (nhân viên, sản phẩm, khuyến mãi, giao dịch thu–chi) hoặc chốt/tạo phiếu tiền (Thu nợ, Trả nợ NCC, Chốt & Chi lương) chỉ bằng 1 cú bấm không hỏi lại — bắt buộc qua `ConfirmDialog`.
   - **Lưu dữ liệu thật 100% (Zero Fake Save):** Mọi phân hệ (`products`, `orders`, `cashbook`, `shifts`, `stock_ins`, `staff`, `roster`, `attendance`, `sessions`, `rolePermissions`, `promotions`) **BẮT BUỘC** vừa ghi (`setDoc` / `deleteDoc`) vừa lắng nghe real-time (`onSnapshot`) từ Firestore `webapp_workspaces/{wsId}/...` (kèm `localStorage` fallback khi Dùng thử chưa đăng nhập và báo lỗi rõ ràng nếu ghi thất bại) — tuyệt đối không chỉ `setState` trên RAM để F5 là mất dữ liệu.
   - **Bảo mật Hybrid Auth (SĐT + Gmail, bỏ hẳn Mã PIN 4 số):** Hỗ trợ đăng nhập **Hybrid Auth (Số điện thoại hoặc Gmail liên kết + Mật khẩu, và Google 1 chạm)**; hiển thị định danh qua `formatUserIdentity()` (ẩn đuôi kỹ thuật `@phone.filedilam.vn`). Phân quyền nhân sự 1 nguồn duy nhất trong `Hồ sơ Nhân sự EMP-` (cấp tài khoản SĐT + mật khẩu khởi tạo qua Cloud Function / `staffWorkspaceMap`, không dùng mã PIN 4 số), Chủ tiệm tự bật/tắt **Ma trận Phân quyền chi tiết**, kết hợp **Khóa tọa độ GPS cửa hàng**, **Single Active Session** và **Nhật ký Hệ thống (`LOG-XXXXXX`)**.
   - **Auto-save & Danh mục động:** Cấu hình trong Cài đặt tự động lưu; danh mục sản phẩm, đơn vị, chi phí, tài khoản thu/chi và kênh bán khai báo động theo từng ngành nghề.

---

## 6. QUY CHUẨN LẬP KẾ HOẠCH (`/plan`) & THEO DÕI TIẾN ĐỘ (`/teamwork`)

1. **Một Plan theo ngày đặt tại gốc Workspace (dùng chung mọi đoạn chat):** Mỗi ngày dùng duy nhất **1 file Plan tại thư mục gốc workspace** theo định dạng `PLAN_DDMM.md` (hiện tại: `PLAN_2912.md`; sang ngày mới tạo file mới kế thừa các hạng mục chưa xong để tránh phình file). Khi có yêu cầu hoặc góp ý mới trong ngày, **gom thẳng vào file Plan của ngày đó ở gốc workspace** theo các Phase tiếp nối — **tuyệt đối không** lưu bản gốc riêng trong `brain/<conversation-id>/` khiến các đoạn chat khác nhau bị lệch dữ liệu.
2. **Cấu trúc đánh số La Mã bắt buộc (`PHASE I, II, III...` → `I.1, I.2...`):**
   - Mỗi đợt công việc chia thành **`PHASE I`**, **`PHASE II`**, **`PHASE III`**...
   - Bên trong mỗi Phase đánh mã hạng mục thống nhất **`I.1`, `I.2`, ..., `II.1`, `II.2`**...
   - Khi chạy `/teamwork` hoặc `update_steps`, phải **dùng chung chính xác mã và tên hạng mục** từ Plan để người dùng theo dõi 1-1 dễ dàng.
3. **Đánh dấu `[x]` tức thì theo tiến độ:** Làm xong hạng mục nào thì cập nhật `- [ ]` thành `- [x]` ngay trong file Plan trước khi chuyển sang hạng mục hoặc Phase kế tiếp.
4. **Khoanh vùng rõ "Chờ duyệt — Chưa code":** Khi đang ở bước thảo luận/lập `/plan` hoặc user chưa duyệt triển khai, **chỉ cập nhật vào file Plan**, tuyệt đối không tự ý sửa code lắt nhắt trước khi được duyệt.

