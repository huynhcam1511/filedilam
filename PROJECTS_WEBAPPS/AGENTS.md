# MASTER AGENTS — TIÊU CHUẨN PHÁT TRIỂN SẢN PHẨM CON (GOOGLE SHEETS & GAS WEB APP)
> **Phạm vi áp dụng:** Chỉ áp dụng cho các sản phẩm con trong `PROJECTS_WEBAPPS/[TenSanPham]/` (đặc biệt **Dòng 3 — Web App**).  
> **KHÔNG áp dụng** cho Platform Storefront `filedilam` ở thư mục gốc (Firebase / Landing Page / Admin).  
> **Phiên bản:** Master Standard V3.0 (Blueprint Toàn Diện: Cách Ly `/copy`, Auto-Migration, Cascade, POS 0s, Đa Máy In & Phân Quyền 3 Cấp)

---
## 1. NGUYÊN TẮC QUẢN TRỊ & MÔ HÌNH 2 FILE VẬT LÝ (HARD LOCKS)

1. **Google Sheets là Database nền & Quy tắc "Chỉ 1 Tab Hiển Thị" (Single Visible Tab Policy)**:
   - **Chỉ hiển thị duy nhất 1 tab `HDSD`**: Khi người dùng mở Google Sheet, màn hình chỉ hiển thị duy nhất tab hướng dẫn sử dụng kèm nút bấm Mint mở Web App tại ô `B2:D3`.
   - **Khóa & Ẩn toàn bộ các tab Database (`DB_...`)**: Tất cả các tab chứa dữ liệu nguồn (`DB_TaiSan`, `DB_GiaoDich`, `DB_DanhMuc`, `DB_DoiTac`...) bắt buộc phải được **Khóa bảo vệ (Protect Sheet)** và **Ẩn đi (Hide Sheet)** tự động qua Apps Script.
   - **Định hướng người dùng thao tác 100% trên Web App**: Người mua tuyệt đối không thao tác gõ tay trực tiếp trên các dòng Excel/Sheets để tránh làm xáo trộn công thức hay sai lệch cấu trúc dữ liệu. Mọi hành vi Nhập liệu, Tra cứu, Sửa chữa, Xóa đều phải thông qua giao diện Web App.
   - **Ngoại lệ cho Dòng Sản Phẩm Kế Toán / Tài Chính (Mô hình Hybrid: Sheets View-Only + Web App)**:
     - Cho phép hiển thị thêm các **Tab Báo Cáo Tổng Hợp (`BAOCAO_*`, `CONGNO_*`) ở chế độ View-Only (Protect Sheet)** trình bày chuẩn Excel đẹp mắt để kế toán soi số, lọc Filter và in ấn.
     - Toàn bộ các tab dữ liệu gốc (`DB_*`) vẫn **bắt buộc Ẩn & Khóa**; mọi thao tác nhập liệu, sửa, xóa vẫn thực hiện 100% qua Web App (Drawer/Popup hoặc Full-screen).
   - Tuyệt đối CẤM hardcode dữ liệu nghiệp vụ trong code JS hay HTML.
   - CẤM xóa dữ liệu thật, giao dịch đã ghi sổ hoặc hóa đơn/phiếu đã phát hành.

2. **Quy chuẩn đặt tên File Google Sheet & File Code Local**:
   - **Tự động đồng bộ tên File Google Sheet qua Apps Script (`ss.rename()`)**:
     - Trong Google Apps Script hoàn toàn có hàm `SpreadsheetApp.getActiveSpreadsheet().rename(APP_TITLE)`.
     - **Quy tắc**: Mỗi khi nâng cấp Version trong code (VD: từ `v1.0` lên `v1.1`, `v2.0`...), lập trình viên chỉ cần đổi hằng số `APP_TITLE` ở đầu file `.gs`. Khi người dùng hoặc admin chạy hàm `setupDatabaseSheets()` hoặc mở Sheet (`onOpen()`), hệ thống sẽ **tự động đổi tên file Google Sheet** khớp 100% với phiên bản mới mà không cần phải vào Drive đổi thủ công!
     ```javascript
     // Tự động kiểm tra và cập nhật tên Sheet khớp với phiên bản hệ thống
     var currentName = ss.getName();
     if (currentName !== APP_TITLE && !currentName.startsWith('Bản sao của')) {
       ss.rename(APP_TITLE);
     }
     ```
   - **Tên File Google Sheet (Hiển thị cho khách)**:
     - **Dòng sản phẩm có tích hợp Web App (Mô hình Single Visible Tab)**:
       `[TÊN SẢN PHẨM IN HOA CÓ DẤU] — WEB APP v[X.X] — FILE ĐI LÀM`
       *Ví dụ*:
       - `QUẢN LÝ NHÀ TRỌ — THU CHI VÀ TIỀN PHÒNG — WEB APP v1.0 — FILE ĐI LÀM`
       - `QUẢN LÝ KHO MINI — GOOGLE SHEETS SMART — WEB APP v1.0 — FILE ĐI LÀM`
       - `HỆ THỐNG QUẢN LÝ KHÁCH HÀNG & GIỎ HÀNG BẤT ĐỘNG SẢN — WEB APP v1.0 — FILE ĐI LÀM`
       - `BẢNG TÍNH GIÁ VỐN & ĐỊNH GIÁ SẢN PHẨM (COSTING) — WEB APP v1.0 — FILE ĐI LÀM`
       - `QUẢN LÝ TÀI SẢN & THIẾT BỊ DOANH NGHIỆP — WEB APP v1.0 — FILE ĐI LÀM`
       - `QUẢN LÝ CÔNG NỢ KHÁCH HÀNG & NCC — WEB APP v1.0 — FILE ĐI LÀM`
     - **Dòng sản phẩm Workbook thuần túy (Excel / Google Sheets Template, không có Web App)**:
       `[TÊN SẢN PHẨM IN HOA CÓ DẤU] v[X.X] — FILE ĐI LÀM`
       *Ví dụ*:
       - `WEEKLY PLANNER & ROUTINE DASHBOARD M37 v3.7.0 (FULL 7 NGÀY) — FILE ĐI LÀM`
       - `QUẢN LÝ BÁN HÀNG SHOP ONLINE MINI v1.4.0 — FILE ĐI LÀM`
   - **Tên 2 File Code Vật Lý (Local)**:
     - `[TENDUAN]_Code.gs`: Backend logic, menu Sheet, routing `doGet()`, xử lý Sheets, bảo mật và RPC handlers.
     - `[TENDUAN]_Index.html`: File giao diện duy nhất (Monolithic SPA) tích hợp Tailwind CSS, Lucide Icons, Chart.js.

3. **Quy chuẩn Nút Launcher & 2 Chế Độ Mở Linh Hoạt trên cùng 1 bộ code**:
   - **Web App dạng Popup / Sidebar (Drawer) ngay trên mặt Google Sheet**:
     - Menu `File Đi Làm` $\rightarrow$ `Mở Drawer Nhập Liệu` (Sidebar trượt bên phải `showSidebar`) hoặc `Mở Popup Quản Lý` (`showModalDialog`).
     - *Ưu điểm*: Kế toán đứng nguyên trong file Google Sheet, vừa nhập liệu trên Form Web App vừa liếc nhìn bảng số liệu Excel View-Only phía sau nhảy theo thời gian thực.
   - **Web App Full-screen (Link `/exec` qua nút Mint)**:
     - Đặt nút bấm trực quan trên Tab `HDSD` tại ô `B2:D3` merge, nền xanh Mint `#059669`, chữ trắng in đậm: `MỞ ỨNG DỤNG WEB APP (BẤM VÀO ĐÂY)` (và nút **Toàn màn hình** ngay trên Header của Drawer).
     - *Ưu điểm*: Mở giao diện phần mềm toàn màn hình rộng rãi cho Desktop và mượt mà cho Mobile.

5. **Quy trình làm việc nghiêm ngặt**:
   - `AUDIT → ROOT CAUSE → DESIGN IMPACT → IMPLEMENT TRÊN FILE LOCAL → TEST → BÀN GIAO`.
   - Tuyệt đối không báo tính năng "đã hoàn tất / đã chạy" khi chưa kiểm chứng thực tế.
   - Không fake success (không hiển thị toast thành công khi server chưa trả về kết quả hợp lệ).

6. **Quy tắc "Auto-Seed On First Load" & Zero Empty State**:
   - Tuyệt đối KHÔNG bắt người dùng phải mở Apps Script editor để bấm Run hàm `setupDatabaseSheets()`.
   - Hàm backend `getInitialData()` BẮT BUỘC phải tự động kiểm tra: nếu các tab `DB_...` chưa tồn tại hoặc bảng dữ liệu chính rỗng, hệ thống tự động kích hoạt `setupDatabaseSheets()` để nạp bộ dữ liệu mẫu thực chiến (10–15 thực thể đầy đủ trạng thái) ngay trong lần gọi RPC đầu tiên. Hàm setup phải tối ưu tốc độ (< 1.5s), không gọi các hàm `protect()` lặp gây timeout RPC.
   - Luôn trang bị nút "Khởi tạo / Dữ liệu mẫu" trực quan tại Header Web App để người dùng có thể nạp lại dữ liệu chuẩn 1 chạm trực tiếp từ giao diện bất kỳ lúc nào.

7. **Quy tắc "Instant Render & Zero-Blocking UI" (Tải Ngay 0s, Tuyệt Đối Cấm Vòng Quay Treo Màn Hình)**:
   - Web App BẮT BUỘC phải áp dụng triết lý **Instant Render (Nạp trước, Đồng bộ ngầm sau)**: Ngay khi trang HTML tải xong (`App.init()`), hệ thống phải hiển thị ngay lập tức dữ liệu từ LocalStorage / Mock Data trong 0.05 giây để người dùng bấm thao tác được ngay.
   - Quá trình gọi RPC với Google Sheets (`getInitialData`) phải chạy ngầm trong background (Background Sync).
   - Chỉ báo tải chỉ được phép là biểu tượng xoay nhỏ xíu tại nút Refresh trên Header (`sync-icon`). **TUYỆT ĐỐI CẤM** đặt một khối `loading-state` lớn ở giữa màn hình khiến giao diện bị che khuất và "quay hoài" khi đường truyền Google Apps Script bị trễ.

8. **Quy tắc "Inline Embedded Realistic Mock Data By Default" (Chống Trắng Trang / 0 Phòng)**:
   - File `Index.html` bắt buộc nhúng sẵn bộ dữ liệu mẫu thực chiến (10–15 thực thể đầy đủ trạng thái) ngay trong biến khai báo ban đầu (`AppState.data`).
   - Triệt tiêu 100% rủi ro trắng trang hoặc hiển thị 0% do RPC Google Apps Script bị trễ hay do cache LocalStorage bị rỗng.
   - Khi đọc LocalStorage, nếu dữ liệu bị rỗng (`rooms.length === 0`), bắt buộc bỏ qua cache và dùng dữ liệu mẫu nhúng sẵn. CẤM lưu mảng rỗng đè vào LocalStorage.
9. **Quy tắc "Visual Deployment Version Stamping" (Minh bạch phiên bản triển khai, chống kẹt cache bản cũ)**:
   - Trong môi trường Google Apps Script Web App (chạy qua link `/exec`), trình duyệt rất dễ lưu cache hoặc người dùng không biết bản deploy trên Google có thực sự là bản mới nhất hay không.
   - **Bắt buộc**:
     1. Mọi bản nâng cấp trong file `Index.html` **BẮT BUỘC phải dập nổi Huy hiệu phiên bản (Visual Version Badge)** tại 2 vị trí trực quan:
        - Trên thanh Header Topbar cạnh tiêu đề chính: `<span class="text-[10px] text-emerald-700 font-mono font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 shrink-0">vX.Y.Z</span>`.
        - Dưới chân Sidebar đáy màn hình: `<span id="appBuildVersionBadge" class="text-[10px] text-emerald-700 font-mono font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">Phiên bản vX.Y.Z (Active)</span>`.
     2. Phiên bản tuân thủ chuẩn **Semantic Versioning (`vX.Y.Z`)** và **bắt buộc tự động tăng ngay trong cùng turn sửa `Index.html`**:
        - Thay đổi nhỏ (bug/UI/mapping): `+0.0.1` (`v1.0.0` → `v1.0.1`).
        - Thay đổi trung bình (module): `+0.1.0` (`v1.0.1` → `v1.1.0`).
        - Thay đổi toàn bộ / kiến trúc: `+1.0.0` (`v1.1.0` → `v2.0.0`).
     3. Nhờ đó, người dùng và lập trình viên chỉ cần nhìn lướt qua màn hình Web App trong 0.1 giây là biết ngay link đang chạy đúng bản mới hay bị kẹt cache bản cũ.


10. **Quy tắc "Strict Module Scope & Safe Formatter Rule" (Triệt tiêu 100% lỗi gọi hàm ma / sai tên hàm formatter)**:
    - **Bối cảnh lỗi thực tế**: Trong kiến trúc Monolithic SPA gồm nhiều module (`ModuleDashboard`, `ModuleTasksGantt`, `ModuleTeamProjects`...), lập trình viên rất dễ gọi nhầm tên hàm format (VD: gọi `cleanDateDisplay` trong khi hàm trong scope là `toDateVNDisplay`). Khi chạy thật, trình duyệt bị lỗi ngầm `ReferenceError: ... is not defined` làm đứt toàn bộ quá trình render DOM khiến bảng bị trắng xóa!
    - **QUY CHUẨN BẮT BUỘC**:
      1. Tuyệt đối CẤM gọi hàm helper format mà chưa kiểm tra định nghĩa trong cùng scope.
      2. Mọi module con bắt buộc trang bị cơ chế fallback an toàn đa tầng:
         ```javascript
         const safeDate = (typeof toDateVNDisplay === 'function')
           ? toDateVNDisplay(val)
           : (window.App && typeof window.App.formatDate === 'function' ? window.App.formatDate(val) : String(val || ''));
         ```
      3. Toàn bộ các hàm dùng chung cấp App (`formatVND`, `formatDate`, `escapeHtml`, `openDrawer`, `toast`, `confirm`) phải được khai báo tập trung trên `window.App` để các module con tái sử dụng đồng nhất.

11. **Quy tắc "Runtime VM Execution Dry-Run" (Cấm báo hoàn tất khi chưa chạy thử toàn bộ hàm render)**:
    - **Bối cảnh**: Kiểm tra cú pháp tĩnh (`vm.runInContext(code)`) chỉ kiểm tra xem code có bị lỗi cú pháp JS (SyntaxError) hay không, hoàn toàn KHÔNG bắt được các lỗi gọi hàm sai tên (`ReferenceError`) hay truy cập thuộc tính của undefined (`TypeError`) chỉ xảy ra khi hàm thực sự được gọi!
    - **QUY CHUẨN BẮT BUỘC**: Trước khi commit và bàn giao, lập trình viên/Agent BẮT BUỘC phải chạy script test kích hoạt thực thi trực tiếp toàn bộ các hàm render của từng module với dữ liệu mẫu:
      - `ModuleDashboard.render()`
      - `ModuleTasksGantt.render('tasks')`
      - `ModuleTasksGantt.render('gantt')`
      - `ModuleRoutinesMatrix.render()`
      - `ModuleTeamProjects.render('team')`
      - `ModuleTeamProjects.render('projects')`
      - `ModuleCatalogs.render()`
    - Nếu bất kỳ hàm nào ném lỗi runtime, coi như CHƯA ĐẠT và cấm tuyệt đối báo hoàn tất cho người dùng.
    - **Interactive E2E Browser Dry-Run:** Ngoài Node VM `render()`, phải kiểm tra tương tác thật trên trình duyệt (bấm chuyển từng sub-tab xác nhận dữ liệu lọc thay đổi, bấm Thêm/Sửa trong Drawer xác nhận không reload GET, kiểm tra Toast không đè Topbar và không rớt dòng đơn vị `đ`).
    - **GAS `HtmlTemplate` Scriptlet Guard & Compiler Test:**
      - Tuyệt đối **CẤM** viết chuỗi literal `'<?'` hoặc `'<?='` ở bất kỳ đâu trong `*_Index.html` (kể cả trong `indexOf('<?=')` hoặc comment JS), vì trình biên dịch `HtmlService.createTemplateFromFile().evaluate()` quét toàn bộ file HTML và sẽ lỗi `SyntaxError: Invalid or unexpected token` nếu thiếu thẻ đóng `?>`. Phải viết tách `'<' + '?='`.
      - Script test E2E Node VM **BẮT BUỘC** phải giả lập trình biên dịch `HtmlTemplate` (quét toàn bộ cặp `<? ... ?>` và chạy thử `new Function`) ngay trong bước test `doGet()`.

12. **Quy tắc "Single Source of Truth for Web App Deployment URL", Định Tuyến `?ssId=` & Cấm Fake-Save**:
    - **URL Web App là hằng số duy nhất (`WEB_APP_URL`)**:
      - Tuyệt đối CẤM dùng `ScriptApp.getService().getUrl()` để ghi đè `WEB_APP_URL` vì Google Apps Script thường trả về URL của phiên bản triển khai cũ hoặc bản private gây lỗi 404 Drive (*"Rất tiếc, không thể mở tệp tại thời điểm này"*).
      - **Định tuyến `?ssId=` & Hợp đồng `RPC_BASE_ARITY`:** Hàm `getEffectiveWebAppUrl(ssId)` phải gắn `?ssId=` khi mở từ `HDSD!B2`, `showAppModal()`, `showDrawer()`, `openFullscreenLink()`. Trên Frontend, khai báo bảng `RPC_BASE_ARITY` ở đầu `*_Index.html` để `buildRpcArgs()` tự động chèn `ssId` vào đúng tham số cuối của mọi lời gọi RPC. Mọi RPC backend nhận `ssId` và mở qua `SpreadsheetApp.openById(ssId)` (nếu lỗi quyền `NO_SHEET_ACCESS`, hiển thị banner hướng dẫn dán link Sheet để `connectSheetByInput`).
      - **Deploy Cách Ly `/copy` Bắt Buộc (`User accessing the web app`):** Bản Deploy Web App phải đặt **Thực thi bằng tên = `Người dùng truy cập ứng dụng web` (`User accessing the web app`)** và **Ai có quyền truy cập = `Bất kỳ ai`**, đồng thời file Google Sheet Mẫu Gốc chỉ share quyền **`Người xem (Viewer)`** kèm link `/copy`. Khi nâng cấp code, luôn vào *Quản lý các bản triển khai → Chỉnh sửa (✏️) → Phiên bản mới* để giữ nguyên URL `/exec`; nếu phát sinh URL `/exec` mới, bắt buộc cập nhật `WEB_APP_URL` và F5 tải lại Sheet để `onOpen()` / `syncHdsdLauncherLink_` cập nhật nút Mint `HDSD!B2`.
      - **Tự Nâng Cấp Schema Cho Khách Cũ (`Auto-Migration`):** Khi bổ sung bảng `DB_*` hoặc mẫu in mới, backend bắt buộc có hàm `ensure...Sheet_(ss)` tự kiểm tra và tạo ngầm tab/header còn thiếu ngay khi khách cũ mở lại app, tuyệt đối không làm mất dữ liệu cũ và không ép chạy lại `setupDatabaseSheets()`.
      - **Toàn Vẹn Dữ Liệu Khép Kín (`Cascade Update` & Chống Ghi Trùng):** Khi sửa Tên đối tác, Danh mục hoặc Mã/Tên sản phẩm, backend phải chạy `cascadeColValue_()` / `cascadeMaSpInJsonCol_()` đồng bộ dây chuyền sang lịch sử đơn hàng, phiếu kho, sổ giao dịch. Các thao tác xác nhận thanh toán/duyệt phiếu phải chống ghi trùng (`alreadyPaid` / `ClientId`) và nút *Xóa dữ liệu về trống* phải gắn cờ `cleared_sample = 'true'` trong `DB_CaiDat` (giữ nguyên Danh mục, Quỹ, Cài đặt).
      - **Cấm Optimistic Fake-Save khi chạy trên GAS:** Khi `google.script.run` tồn tại, `callServer()` tuyệt đối không chạy fallback lưu vào `AppState`/`localStorage` khi server trả lỗi; chỉ cập nhật state sau khi server trả `success: true` (chỉ dùng fallback local khi preview offline ngoài GAS).
    - **Phản xạ tức thì khi người dùng gửi Link Deploy mới**:
      - Bất cứ khi nào người dùng gửi một đường link có định dạng `https://script.google.com/macros/s/.../exec`:
        1. Agent **lập tức cập nhật `WEB_APP_URL`** ở đầu file `[TENDUAN]_Code.gs` bằng chính xác link đó.
        2. Cập nhật lại công thức Hyperlink của nút Mint trên tab `HDSD` (tại ô `B3:E4` hoặc `B2:D3`).
        3. Commit và push code ngay lập tức.
    - **Phòng vệ tham số rỗng cho các hàm Setup Sheet**:
      - Mọi hàm thiết lập giao diện Sheet như `setupTabHDSD(ss)` hoặc `setupDatabaseSheets(ss)` bắt buộc phải có dòng tự gán:
        ```javascript
        if (!ss) {
          ss = SpreadsheetApp.getActiveSpreadsheet();
        }
        ```
        nhằm bảo đảm khi người dùng hoặc lập trình viên bấm nút "Chạy" trực tiếp từ trình soạn thảo Apps Script thì hàm vẫn chạy thành công 100%, không bao giờ ném lỗi `TypeError: Cannot read properties of undefined`.
---

## 2. CHUẨN THIẾT KẾ UI/UX FINTECH CAO CẤP (MINIMALIST & CLASSY)

1. **Bảng màu chủ đạo**:
   - Primary: Xanh ngọc Mint Emerald (`#059669` / `#10b981`), Mint nhạt nền hover (`#ecfdf5`).
   - Nền & Khung: Slate thanh lịch (`#f8fafc`, `#f1f5f9`, `#e2e8f0`), chữ đen xám sâu (`#0f172a`, `#334155`).
   - Nút chính (CTA): Nền Mint `#059669`, chữ trắng, bo góc `rounded-xl`, chiều cao chuẩn **46px** (`h-[46px]`), hover mượt mà.

2. **CẤM Emoji trẻ con & Iconography đồng bộ**:
   - Tuyệt đối không gắn emoji (⚡, ✨, 🔑, 🏠, 📞, ⏳, ⚠️, 🟢) vào nút bấm, tab, tiêu đề hay thông báo toast.
   - 100% sử dụng hệ thống vector icon **Lucide Icons** qua CDN (`lucide.createIcons()`), nét mảnh tinh tế (`stroke-width="1.75"` hoặc `2`).

3. **Triệt tiêu lậm Card & lậm Pill ("Anti-Pill & Anti-Card Overload")**:
   - Không bọc thông tin hiển nhiên vào các khối card nổi viền dày chiếm diện tích.
   - **CẤM Lồng Card (Strict Anti-Nested Card)**: Khi một khối cha đã là Card (có `border` và `rounded-2xl`), mọi danh sách item, dòng cảnh báo hoặc nhóm field bên trong **TUYỆT ĐỐI KHÔNG** bọc thêm `border` + `rounded-xl` thành card con lồng bên trong; chỉ dùng danh sách phẳng phân cách bằng đường kẻ mảnh (`divide-y divide-slate-100`).
   - CẤM lạm dụng khung pill bo tròn (badge viên thuốc) cho các trường dữ liệu bình thường.
   - Trạng thái chỉ dùng chấm tròn nhỏ tinh tế (`•` bullet) kèm chữ phẳng màu tương ứng (VD: `<span class="text-emerald-600 font-medium text-xs">● Đang hoạt động</span>`).

4. **Quy chuẩn mã sản phẩm & định danh nghiệp vụ (ID / SKU)**:
   - Bắt buộc chuẩn: **Đúng 4 ký tự tiền tố nghiệp vụ + dấu gạch nối `-` + đúng 6 chữ số ngẫu nhiên**: `XXXX-YYYYYY`.
   - Ví dụ chuẩn mẫu cho các giải pháp:
     - Tài sản: `TSAN-839201`
     - Nhân sự: `NHAN-109284`
     - Phiếu bàn giao: `BGIA-582910`
     - Phiếu thu hồi: `THOI-394821`
     - Phiếu bảo trì: `BTRI-749102`
     - Khách hàng: `KHNG-839201`
     - Nhà cung cấp: `NCCP-109284`
     - Hóa đơn / Đơn nợ: `HOAD-582910`
   - CẤM sinh slug tiếng Việt cắt dấu lem nhem kèm timestamp miligiây dài dòng.
   - Mã ID là bất biến và hiển thị dạng text **Monospace** phẳng (`font-mono text-xs font-semibold text-slate-700`), không bọc khung pill.
   - **BẮT BUỘC TỰ SINH (`Auto-Generate`)**: Hệ thống tự sinh mã `XXXX-YYYYYY` khi tạo mới, **CẤM bắt người dùng tự gõ tay Mã khóa chính** (ở Quỹ, Nhân viên, Chiết khấu, Sản phẩm, Đối tác...). Nếu cần mã riêng cho khách tự quản lý (SKU Sản phẩm `SP01`), chỉ để là trường tùy chọn (bỏ trống tự gợi ý).
   - **Thống nhất cấu trúc Số Phiếu / Chứng Từ**: Dùng 1 chuẩn duy nhất **`[LOAI]-[YYYYMM]-[STT]`** (VD: `PT-202612-001`, `PC-202612-001`, `DH-202612-001`, `PNK-202612-001`, `PXK-202612-001`, `KK-202612-001`, `CQ-202612-001`).

5. **Quy chuẩn định dạng số liệu, SĐT & thời gian**:
   - Ngày tháng thống nhất định dạng: `dd/mm/yyyy`.
   - Tiền tệ Việt Nam thống nhất phân cách hàng nghìn: `Intl.NumberFormat('vi-VN')` kèm đơn vị `đ` hoặc `VND` (hiển thị preview định dạng ngay khi nhập form).
   - **Chống mất số `0` đầu của SĐT**: Google Sheets bắt buộc ép Plain Text (`setNumberFormat('@')`) cho cột SĐT; Frontend dùng `formatPhoneVN()` tự động bù `0` nếu SĐT bị mất số `0` đầu.

6. **Quy chuẩn Thương Mại Cao Cấp (Full-Bleed, White-Label, 100–150 Dòng Data & Anti-Infinite Spinner)**:
   - **Hotline hỗ trợ chuẩn FILE ĐI LÀM**: Luôn dùng `0938134576` (`0938.134.576`).
   - **Full-Bleed Canvas (`w-full`)**: Vùng `<main>` phải tràn viền toàn chiều ngang (`w-full`), **CẤM bóp `max-w-7xl`** gây khoảng trắng thừa 2 bên trên màn hình Desktop.
   - **Dữ liệu mẫu 100–150 dòng**: Bộ dữ liệu mẫu (Mock Data & Auto-Seed) phải đạt **100–150 dòng** trải đều nhiều tháng/trạng thái để Dashboard và Báo cáo đạt chuẩn thương mại 400k–500k.
   - **Danh mục chống nhập tay**: Mọi trường lặp lại (*Hạng mục, Nhóm SP, ĐVT, Quỹ/Tài khoản, Phương thức thanh toán, Dự án/Bộ phận, Mẫu tin nhắn Zalo*) phải chuẩn hóa thành Danh mục chọn Dropdown.
   - **White-Label, Đa Khổ Máy In Bill (`K58 / K80 / A5 / A4`) & VietQR Rõ Nét**: Cho phép khách tùy chỉnh **Tên công ty, Heading 1, Heading 2, Upload Logo riêng, Chọn màu chủ đạo (28+ màu)** trong Cài đặt. Cửa sổ In hỗ trợ đủ **4 khổ giấy (`K58`, `K80`, `A5`, `A4`)**, chế độ **Nét Đậm Nhiệt (`.thermal-bw`)**, **Cửa sổ in riêng (`printInNewWindow`)**, **In RawBT (`rawbt:base64,...`)** và **Chép Bill Text ESC/POS (`32`/`42` ký tự)**. Ảnh VietQR khi in giấy bắt buộc dùng `qr_only.png` kích thước tối thiểu `w-36 h-36` (`A4/A5/K58`) và `w-48 h-48` (`K80`).
   - **HDSD 4 Tab siêu chi tiết (Cấm LaTeX thô)**: Bắt buộc đủ **4 Tab** (*1. Người mới A–Z*, *2. Kế toán*, *3. Chi tiết từng Module: Mục đích + Thao tác từng nút*, *4. Nghiệp vụ Song hành: Luồng liên kết từng bước*); dùng mũi tên chuẩn **`→`** / **`↔`**, tuyệt đối **CẤM** gõ `$\rightarrow$` trong template string JS/HTML.
   - **Optimistic UI (`0ms`) & Nút Xóa Dữ Liệu Về Trống**: Thêm/Sửa/Xóa phải cập nhật giao diện ngay lập tức (`0ms`) rồi đồng bộ ngầm với Google Sheets. Bỏ nút `Dữ liệu mẫu` khỏi Topbar; đặt nút **Xóa Dữ Liệu Về Trống** trong *Cài đặt* (kèm cờ `cleared_sample` chống tự seed lại khi F5).
   - **Drawer Sidebar 300px chuyên biệt (`mode === 'drawer'`)**: Khi mở dạng Sidebar trên Google Sheet (rộng 300px), bắt buộc vào thẳng giao diện **Nhập Liệu Nhanh** (các tab form gọn) và ẩn FAB `+` để không đè Bottom Dock.
   - **Anti-Infinite Spinner**: Nút tải lại (`sync-icon`) bắt buộc có cơ chế timeout an toàn (tối đa 12s) để không bao giờ quay mãi khi RPC chậm/lỗi.

---

## 3. CẤU TRÚC PHÂN TẦNG THEO TẦN SUẤT SỬ DỤNG (FREQUENCY-BASED ARCHITECTURE)

Triệt tiêu tư duy "đẻ tab" tràn lan hoặc trùng lặp (Dashboard đã có sẵn KPI và biểu đồ thì KHÔNG tạo thêm tab Báo cáo riêng biệt). Mọi Web App phải được phân cấp theo **3 tầng chu kỳ sử dụng thực tế** gồm đúng **7 hạng mục chức năng**:

### 🟢 TẦNG 1: VẬN HÀNH THƯỜNG XUYÊN (HẰNG NGÀY / TUẦN / THÁNG — Tần suất 80%)
Đặt ở vị trí cao nhất trên thanh điều hướng:
1. **TỔNG QUAN & VIỆC HÔM NAY (Dashboard & Daily Actions)**:
   - **4 – 5 Thẻ KPI Cốt Lõi**: Tổng nguyên giá / Phải Thu / Phải Trả / Dòng tiền thuần / Cảnh báo đỏ.
   - **6 – 8 Biểu Đồ Trực Quan (Chart.js CDN)**: Lưới Desktop 2 cột (`grid grid-cols-1 lg:grid-cols-2 gap-6`).
   - **Khối Việc Cần Xử Lý Ngay (Daily Action Center)**: Nút gọi `tel:`, nút copy tin nhắn nhắc nợ kèm mã VietQR / hạn bảo dưỡng.
2. **GIAO DỊCH THƯỜNG XUYÊN (Transactions / Cấp Phát / Thu-Trả)**:
   - Nghiệp vụ diễn ra liên tục: Bàn giao (`BGIA`), Thu hồi (`THOI`), Thu tiền (`PTHU`), Trả nợ (`PTRA`).
   - Tự động cấn trừ trạng thái thiết bị / công nợ tức thì.

### 🟡 TẦNG 2: QUẢN LÝ BIẾN ĐỘNG ĐỊNH KỲ (LÂU LÂU MỚI LÀM KHI CÓ PHÁT SINH — Tần suất 15%)
Đặt ở phần giữa giao diện:
3. **SỔ THEO DÕI BẢO TRÌ & CHỨNG TỪ (Maintenance / Debt Records)**:
   - Quản lý phiếu bảo trì (`BTRI-XXXXXX`) hoặc hóa đơn nợ (`HOAD-XXXXXX`), trích xuất biên bản in chuẩn A4.
4. **DANH SÁCH THỰC THỂ / ĐỐI TÁC (Core Entities / Staff / Partners)**:
   - Quản lý Tài sản (`TSAN-XXXXXX`), Nhân sự (`NHAN-XXXXXX`), Khách hàng (`KHNG-XXXXXX`), NCC (`NCCP-XXXXXX`).
   - Master-Table tràn viền trên Desktop và Thẻ phẳng gọn trên Mobile (Table-to-Card).

### ⚪ TẦNG 3: CẤU HÌNH & HỖ TRỢ (SETUP 1-2 LẦN BAN ĐẦU / HIẾM KHI SỬA — Tần suất 5%)
Gom về cuối cùng của hệ thống:
5. **DANH MỤC & BẢNG GIÁ (Master Catalogs & Pricing)**:
   - Setup ban đầu: Nhóm tài sản, phòng ban, nhóm đối tác lưu tại tab `DB_DanhMuc`.
6. **CÀI ĐẶT HỆ THỐNG & CƠ SỞ (System Settings)**:
   - Tên cơ sở/doanh nghiệp, Hotline liên hệ, mẫu in biên bản bàn giao A4.
7. **HƯỚNG DẪN SỬ DỤNG & TRỢ GIÚP (User Guide & Onboarding)**:
   - **Quy trình 3 bước Onboarding**: Bước 1 Khai báo danh mục/nhân sự $\rightarrow$ Bước 2 Nhập kho thiết bị $\rightarrow$ Bước 3 Bàn giao theo dõi.
   - Accordion FAQ + Kênh hỗ trợ Zalo 1 chạm của FILE ĐI LÀM.

### 🏪 CHUẨN ĐẶC THÙ CHO DÒNG BÁN HÀNG / QUÁN / TIỆM NHỎ (POS 0s & PHÂN QUYỀN 3 CẤP)
- **Tối ưu tốc độ POS (`0s` chờ):** Với quầy bán hàng trực tiếp (cà phê, trà sữa, sinh tố, tiệm tóc, nail, quán ăn), bấm thanh toán phải xóa giỏ & mở in bill ngay (`< 50ms`), đẩy lưu Sheet vào **Hàng đợi đồng bộ ngầm (Background Queue)** với RPC gọn chỉ `appendRow` (`lightweight: true`, không đọc lại toàn bộ `DB_*` mỗi bill).
- **Khung Ca Làm Việc & Checklist Vận Hành (`DB_CaLamViec` + `DB_Checklist`):** Mọi app vận hành theo ca/ngày tại cửa hàng, spa, kho nên tích hợp luồng chuẩn: *Mở ca (nhập tiền lẻ đầu ca) → Nhân viên tick Checklist đầu/cuối ca → Đóng ca tự chốt Thu/Chi tiền mặt trong ca → Đối chiếu Tiền thực đếm két → Tính chênh lệch thừa/thiếu & In `PHIEU_KET_CA`*.
- **Tách luồng Thanh toán VietQR:** Vẽ ảnh VietQR ngay trên trình duyệt (`0.1s`) mà không chờ Sheet; hỗ trợ **Phiếu Tạm Thu QR** (`Chờ thanh toán QR`) tách khỏi sổ thu thật cho đến khi xác nhận tiền về (hoặc xác nhận hàng loạt).
- **Đồng bộ Quỹ/Ngân hàng/MoMo & VietQR:** Khi lưu Cài đặt (Ngân hàng, SĐT MoMo, Quỹ tiền mặt đầu kỳ) phải đồng bộ thẳng vào `DB_QuyTaiKhoan`; riêng Ví MoMo sinh mã QR chuẩn MoMo riêng, không gửi mã `MoMo` lên `img.vietqr.io`.
- **Phân quyền thẳng 3 cấp, Khóa mở link & Cứu hộ Quên PIN:** Gồm 3 vai trò **Chủ cửa hàng (`OWNER`)**, **Quản lý / Trưởng ca (`MANAGER`)**, **Nhân viên (`STAFF`)**. Cả 3 đều có mật khẩu riêng lưu trong `DB_CaiDat` (`pin_owner`, `pin_manager`, `pin_staff`); **chỉ duy nhất Chủ (`OWNER`)** được vào *Cài đặt* để đổi cả 3 mật khẩu, xem P&L thật và xóa dữ liệu về trống. Mặc định lần đầu `/copy` để `require_pin_on_open = 'false'` và `default_role = 'OWNER'` cho người mua vào thẳng thiết lập; sau khi đổi PIN riêng, Chủ tiệm tích vào ô *"Ẩn số liệu & bắt buộc nhập PIN khi mới mở link"* và chuyển chế độ quầy sang `STAFF` trước khi giao nhân viên. **Cứu hộ Quên mật khẩu:** tuyệt đối không cho reset PIN trên Web App; cung cấp menu `File Đi Làm → Xem / Đặt Lại Mật Khẩu 3 Cấp (Chủ Tiệm)` ngay trên Google Sheet gốc (nhân viên chỉ cầm link `/exec`, không có quyền mở Sheet gốc nên không bao giờ chạm tới menu đó được) và nút **`Chủ tiệm quên mật khẩu?`** trên màn hình khóa hiển thị đúng hướng dẫn này.

---

## 4. PHÂN ĐỊNH 2 TRẢI NGHIỆM ĐỘC LẬP: DESKTOP VS MOBILE VIEW

1. **Giao diện Desktop (Laptop / Màn hình lớn)**:
   - **Sidebar bên trái cố định (240px)** có nút Hamburger thu gọn về Icon-only (~64px). Hiển thị 3 cụm menu có tiêu đề nhỏ (`VẬN HÀNH`, `QUẢN LÝ`, `HỆ THỐNG`).
   - **Đồng bộ chiều cao Header (`h-16`) & Logo Thương Hiệu**:
     - Brand Header của Sidebar trái và thanh Topbar bên phải **BẮT BUỘC phải khóa cùng chiều cao `h-16` (`64px`)** và dùng cùng `border-b border-slate-200` để đường kẻ ngang nối liền thẳng tắp, tuyệt đối không lệch mép.
     - Brand Header đặt Logo **FILE ĐI LÀM** (khối vuông bo góc Mint `#059669` chứa chữ **`F`** hoặc SVG thương hiệu chuẩn) kèm dòng chữ `FILE ĐI LÀM`.
   - **Bảng Master-Table phẳng tràn viền (Edge-to-Edge Full Bleed)**: Cố định tiêu đề (`Freeze Header`), không dùng đường kẻ dọc cột Excel thô kệch, hover hàng nhẹ nhàng (`hover:bg-slate-50`), menu 3 chấm (`MoreVertical`) ở cột ngoài cùng bên phải (tiêu đề `<th>` để rỗng).
   - **Form Nhập liệu / Chi tiết dùng Right Drawer (Zero Popup Policy)**: Trượt êm từ cạnh phải màn hình (Right Slide-over Drawer, độ rộng 450px – 520px), phủ overlay mờ phía sau.
   - **Quy chuẩn kỹ thuật bắt buộc cho `<aside id="action-drawer">`**:
     - *Triệt tiêu xung đột Tailwind*: Khi dùng chung một thẻ `<aside id="action-drawer">` cho cả Drawer Desktop và Bottom Sheet Mobile, bắt buộc phải khai báo `lg:left-auto lg:top-0 lg:bottom-0 lg:right-0 lg:w-[480px] lg:h-full lg:max-h-full lg:rounded-none lg:translate-y-0 lg:translate-x-full` để loại trừ hoàn toàn `left-0` và `translate-y-full` của Mobile.
     - *Media Query CSS cứng*: Bắt buộc bổ sung khối CSS trong thẻ `<style>` để đảm bảo tuyệt đối không bị lệch về bên trái hay đè lên sidebar:
       ```css
       @media (min-width: 1024px) {
         #action-drawer, #team-proj-drawer-panel {
           top: 0 !important;
           bottom: 0 !important;
           right: 0 !important;
           left: auto !important;
           width: 480px !important;
           max-height: 100vh !important;
           height: 100vh !important;
           border-radius: 0 !important;
           transform: translateX(100%) !important;
         }
         #action-drawer.drawer-open, #team-proj-drawer-panel.drawer-open {
           transform: translateX(0) !important;
         }
       }
       ```

2. **Giao diện Mobile (Điện thoại thông minh / Hiện trường)**:
   - **Chuyển bảng thành thẻ gọn (Table-to-Card Transformation)**: Tuyệt đối CẤM bắt người dùng vuốt ngang màn hình tìm cột. Bảng tự động gom thành danh sách thẻ phẳng.
   - **Thanh điều hướng đáy (Bottom Navigation Dock)**: Ghim thanh dock đúng **4 icon chính** (Tổng quan, Giao dịch/Cấp phát, Quản lý/Tài sản, Hệ thống).
   - **Nút hành động nổi (Floating Action Button - FAB)**: Nút `+ Thêm Mới` tròn nổi màu Mint xanh ở góc dưới bên phải (`fixed bottom-20 right-4 w-14 h-14 rounded-full shadow-lg`) để thao tác 1 chạm bằng 1 tay.
   - **Form nhập liệu Bottom Sheet**: Trượt êm từ đáy màn hình lên, phủ nửa hoặc 85% màn hình. Tự bật bàn phím số (`inputmode="numeric"` hoặc `inputmode="tel"`).

3. **Tính đồng nhất Form & Thông báo**:
   - Nhãn rõ ràng kèm đánh dấu bắt buộc: `<label class="block text-xs font-semibold text-slate-700 mb-1.5">Tên trường <span class="text-rose-500">*</span></label>`.
   - Ô input cao 42px – 46px, bo góc `rounded-lg`, focus viền Mint.
   - **Tuyệt đối CẤM `alert()` / `confirm()` mặc định**: 100% dùng Toast Notification 3s và Custom Confirmation Modal màu đỏ.

4. **Quy tắc "Zero Phantom Overlay" (Chống màng phủ vô hình chặn click chuột)**:
   - **CỰC KỲ QUAN TRỌNG TRÊN GOOGLE APPS SCRIPT IFRAME**: Tuyệt đối CẤM chỉ dùng `opacity-0` và `pointer-events-none` cho container phủ màn hình khi phần tử con (như Backdrop) vẫn còn giữ `pointer-events-auto`. Lớp phủ vô hình này sẽ chiếm toàn bộ viewport ở z-index cao và chặn 100% click chuột của người dùng khiến giao diện bị tê liệt.
   - **QUY CHUẨN BẮT BUỘC**: Khi Drawer hoặc Modal đóng, container ngoài cùng BẮT BUỘC phải gắn class `hidden` (`display: none`). Khi mở: gỡ `hidden` rồi mới kích hoạt animation trượt/mờ. Khi đóng: kích hoạt animation xong thì thêm lại `hidden`.

---

## 5. QUY CHUẨN GOOGLE APPS SCRIPT & TRẢI NGHIỆM LINK /COPY

1. **Khởi tạo Menu Sheet tự động, Đồng bộ Link `HDSD!B2` & Cứu Hộ PIN Chủ Tiệm**:
   ```javascript
   function onOpen() {
     var ss = SpreadsheetApp.getActiveSpreadsheet();
     syncHdsdLauncherLink_(ss); // Tự cập nhật nút Mint HDSD!B2 theo ?ssId= của bản sao
     SpreadsheetApp.getUi()
       .createMenu('File Đi Làm')
       .addItem('Mở Ứng Dụng Trong Google Sheets (Khuyên Dùng)', 'showAppModal')
       .addItem('Mở Drawer Nhập Liệu Nhanh', 'showDrawer')
       .addItem('Mở Web App Tab Mới (Toàn Màn Hình)', 'openFullscreenLink')
       .addSeparator()
       .addItem('Xem / Đặt Lại Mật Khẩu 3 Cấp (Chủ Tiệm)', 'resetThreeTierPinsPrompt')
       .addItem('Khóa & Ẩn Database (Bảo vệ dữ liệu)', 'lockAndHideDatabaseSheets')
       .addToUi();
   }

   /**
    * QUY TẮC SINGLE VISIBLE TAB / HYBRID: Khóa & Ẩn toàn bộ tab DB_, giữ HDSD (và View-Only nếu có)
    */
   function lockAndHideDatabaseSheets() {
     var ss = SpreadsheetApp.getActiveSpreadsheet();
     ss.getSheets().forEach(function(sh) {
       var name = sh.getName();
       if (name.indexOf('DB_') === 0) {
         sh.hideSheet();
         sh.protect().setDescription('Khóa bảo vệ Database FILE ĐI LÀM').setWarningOnly(true);
       } else if (name === 'HDSD') {
         sh.showSheet();
         ss.setActiveSheet(sh);
       }
     });
   }
   ```
2. **Ghim hằng số `WEB_APP_URL`**: Cố định URL Web App đã deploy ở đầu file script.
3. **ID bảng tính luôn động**: Luôn dùng `SpreadsheetApp.getActiveSpreadsheet().getId()`.
4. **Cơ chế khóa ghi đồng thời (`LockService`)**: Tất cả hàm thêm, sửa, xóa bắt buộc bọc trong `LockService.getScriptLock()` (waitLock 15s).
5. **Gom dữ liệu 1 chạm (`getInitialData()`)**: Gom toàn bộ database về một Object JSON duy nhất trong 1 lần gọi RPC ban đầu.
6. **Nguyên tắc Ánh xạ Dữ liệu 2 Lớp (Dual Header Mapping Tiếng Việt & CamelCase)**:
   - Google Sheets luôn lưu tiêu đề tiếng Việt có dấu (`['Nhóm', 'Mã', 'Tên', 'Ghi Chú']`), trong khi Web App JS thường dùng key không dấu (`nhom`, `ma`, `ten`, `loai`). Để triệt tiêu 100% rủi ro bảng bị rỗng (Empty State) khi gọi RPC:
     - **Backend (`Code.gs`)**: Trong `getInitialData()`, mọi hàm mapping từ `readSheetData()` bắt buộc sinh đồng thời cả key tiếng Việt có dấu và key camelCase:
       ```javascript
       return {
         nhom: nhom, Nhom: nhom, 'Nhóm': nhom,
         ma: ma, Ma: ma, 'Mã': ma, maDanhMuc: ma,
         ten: ten, Ten: ten, 'Tên': ten, giaTri: ten, TenDanhMuc: ten,
         ghiChu: ghiChu, GhiChu: ghiChu, 'Ghi Chú': ghiChu,
         loai: loaiAlias, LoaiDanhMuc: loaiAlias
       };
       ```
     - **Frontend (`Index.html`)**: Mọi hàm filter, search và table render bắt buộc kiểm tra fallback đa tầng:
       `const ten = item.Ten || item.ten || item['Tên'] || item.giaTri;`
       `const nhom = item.Nhom || item.nhom || item['Nhóm'] || item.loai;`
7. **Quy tắc Chống Lỗi `#ERROR!` Công Thức (`setSpreadsheetLocale('en_US')`)**:
   - Mọi hàm `setupDatabaseSheets(ss)` khi tạo tab hoặc ghi công thức (`SUMIFS`, `QUERY`, `IFERROR`, `ARRAYFORMULA`) **BẮT BUỘC** phải đặt `try { ss.setSpreadsheetLocale('en_US'); } catch (e) {}` ngay đầu hàm để đảm bảo dấu phân cách `,` trong công thức luôn hợp lệ, không bị lỗi `#ERROR!` trên tài khoản Google Tiếng Việt.
   - Các cột ngày tháng trong `DB_*` hoặc bảng View-Only nên định dạng tường minh `setNumberFormat('dd/mm/yyyy')` (hoặc lưu chuỗi chuẩn `'dd/mm/yyyy`) để tránh bị nhảy sang định dạng Mỹ `mm/dd/yyyy`.

---

## 6. QUY TRÌNH PHÁT TRIỂN SIÊU TỐC: 1-PAGE PLAN & TEAM 8 SUBAGENTS CHẠY SONG SONG (BẮT BUỘC)

Mọi dự án mới hoặc nâng cấp lớn **BẮT BUỘC** thực hiện theo quy trình **1-Page Plan (Hỏi ý kiến duyệt) $\rightarrow$ Chạy Song Song Team 8 Vai Trò $\rightarrow$ Master Assembler $\rightarrow$ QA & Interactive Verifier**, tuyệt đối không để 1 agent làm tất cả trong 1 lượt:

```
┌────────────────────────────────────────────────────────────────────────┐
│ BƯỚC 0: 1-PAGE PLAN & HỎI Ý KIẾN NGƯỜI DÙNG (CONTRACT-FIRST LOCKING)   │
│ • Creative & USP Strategist đề xuất 3-5 tính năng thông minh / USP     │
│   vượt trội (cảnh báo quá hạn 2 chiều, 1 chạm Zalo/tel:, tô màu Sheet).│
│ • Trình bày Plan 1 trang: Kiến trúc (Hybrid/Single), Schema DB_,       │
│   luồng liên kết dữ liệu khép kín, 7 hạng mục + 6-8 biểu đồ & phân công│
│ • Chờ người dùng duyệt Plan trước khi bắn Subagents.                   │
├────────────────────────────────────────────────────────────────────────┤
│ BƯỚC 1: BẮN SONG SONG TEAM SẢN XUẤT (PARALLEL FAN-OUT)                 │
│ 1. Creative & USP Strategist   → Spec các tính năng thông minh 1 chạm  │
│ 2. Data & Cross-Link Architect → Schema DB_, liên kết chéo & Mock Data │
│ 3. Backend Engineer            → _part_backend.gs (LockService, RPCs)  │
│ 4. UI Shell & Brand Specialist → _part_shell.html (h-16, Logo F, vX.Y.Z│
│ 5. Core Modules & Charts       → _part_mod1..4.html (KPI, 6-8 Charts)  │
│ 6. Fixed Modules Specialist    → _part_fixed.html (HDSD, Danh mục, CĐ) │
│ 7. Copywriter & Storefront     → Copy bán hàng 5 lớp chuẩn Mục 9       │
├────────────────────────────────────────────────────────────────────────┤
│ BƯỚC 2: MASTER ASSEMBLER GOM VÀ ĐẤU NỐI (FAN-IN)                       │
│ • Ghép chuẩn xác vào đúng 2 File vật lý: [TENDUAN]_Code.gs & _Index.html│
│ • Dọn dẹp toàn bộ file tạm _part_*.                                    │
├────────────────────────────────────────────────────────────────────────┤
│ BƯỚC 3: 8. QA & INTERACTIVE VERIFIER (KIỂM TRA TOÀN DIỆN)              │
│ • Node VM Dry-Run toàn bộ hàm render() các module.                     │
│ • Kiểm tra thao tác từng Popup / Drawer / Bottom Sheet / Confirm Modal.│
│ • Kiểm tra liên kết dữ liệu đầu-cuối giữa các phân hệ & View-Only.     │
│ • Soi trực quan: Thẳng mép h-16, Logo FILE ĐI LÀM, Version vX.Y.Z.     │
└────────────────────────────────────────────────────────────────────────┘
```

- **Quy tắc Không Hỏi Thừa (Auto-Deploy After Build)**: Khi đã hoàn tất code và chạy Dry-Run `0` lỗi ở local (và đã có sẵn dự án Apps Script đang mở), Agent **tự động thực hiện luôn** việc đẩy code lên Apps Script, chạy `setupDatabaseSheets()`, và phát hành bản `/exec` mới rồi báo cáo kết quả hoàn chỉnh — **TUYỆT ĐỐI KHÔNG hỏi lại** các câu thừa như *"Anh có muốn em đẩy lên không?"*.

---

## 7. BỘ THƯ VIỆN CDN CHUẨN TRONG `[TENDUAN]_Index.html`

1. **Tailwind CSS CDN**: `<script src="https://cdn.tailwindcss.com"></script>`
2. **Lucide Icons CDN**: `<script src="https://unpkg.com/lucide@latest"></script>`
3. **Chart.js CDN**: `<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>`

---

## 8. DANH MỤC KIỂM TRA TRƯỚC KHI BÀN GIAO (CHECKLIST 22 ĐIỂM — BLUEPRINT QUẢN TRỊ TÀI CHÍNH)

- [ ] 1. Tên file local đúng chuẩn: `[TENDUAN]_Code.gs` và `[TENDUAN]_Index.html`.
- [ ] 2. Tên file Google Sheet chuẩn: `[TÊN SẢN PHẨM IN HOA CÓ DẤU] — WEB APP v[X.X] — FILE ĐI LÀM`.
- [ ] 3. Chuẩn **Single Visible Tab** (hoặc **Hybrid Kế toán**): Chỉ hiển thị tab `HDSD` (+ `BAOCAO_*` View-Only nếu có), toàn bộ tab `DB_*` đã KHÓA và ẨN.
- [ ] 4. Không chứa bất kỳ emoji trẻ con nào trên giao diện hoặc thông báo.
- [ ] 5. Cấu trúc chuẩn **3 Tầng tần suất (80/15/5)** và thực hiện theo **Mô hình Parallel Subagents & Master Assembler**.
- [ ] 6. Dashboard chuẩn: **4–5 thẻ KPI**, **Việc cần xử lý hôm nay** và **6–8 biểu đồ trực quan** (Grid 2 cột Desktop).
- [ ] 7. Desktop hiển thị bảng tràn viền + Right Drawer; Mobile hiển thị Card + Bottom Sheet + FAB.
- [ ] 8. Mã định danh đúng chuẩn: **4 ký tự tiền tố + 6 số** (`XXXX-YYYYYY`), font monospace phẳng, không bọc pill.
- [ ] 9. Mọi thao tác ghi/sửa/xóa đều bọc `withScriptLock_()` (`LockService` 15s) trong Apps Script.
- [ ] 10. Nút gọi điện thoại gắn `tel:`; ô số tiền/SĐT có `inputmode="numeric"`; SĐT ép Plain Text (`@`).
- [ ] 11. Backend `getInitialData()` tự Auto-Seed khi Sheet rỗng (trừ khi có cờ `cleared_sample = 'true'`), và có **Auto-Migration (`ensure*Sheet_`)** cho khách dùng file cũ.
- [ ] 12. Không có phần tử Drawer/Modal nào mang `pointer-events-auto` che phủ màn hình khi đóng (Zero Phantom Overlay).
- [ ] 13. Giao diện Instant Render `0s`, không chặn màn hình bằng spinner toàn trang; nút Sync có timeout 12s.
- [ ] 14. Biến `AppState.data` nhúng sẵn `DEFAULT_MOCK_DATA` thực chiến 100–150 dòng; cấm fake-save khi `google.script.run` trả lỗi.
- [ ] 15. Gắn Visual Version Badge `vX.Y.Z` đồng bộ ở `<title>`, Topbar, Footer Sidebar và `APP_VERSION` / `APP_TITLE`.
- [ ] 16. **Zero Ma Hàm & Scriptlet Guard:** Đã kiểm tra 100% hàm `App.*()` và RPC khớp nhau; không có literal `'<?'` / `'<?='` trong `<script>` của `*_Index.html`.
- [ ] 17. **Định tuyến `?ssId=` & `RPC_BASE_ARITY`:** Mọi RPC tự động truyền `ssId`; có `NO_SHEET_ACCESS` recovery (`connectSheetByInput`); Deploy cấu hình `User accessing the web app` + `Anyone`, file gốc share `Viewer`.
- [ ] 18. **Cascade & Idempotent:** Đổi tên/mã Master Data tự cascade sang lịch sử; các thao tác thu tiền/xác nhận có chống ghi trùng (`alreadyPaid` / `ClientId`).
- [ ] 19. **POS 0s & Tạm Thu QR:** Xóa giỏ + mở bill/QR `< 50ms`, đồng bộ ngầm `lightweight: true`; hỗ trợ VietQR (`qr_only.png`) + QR MoMo riêng + đồng bộ 2 chiều với `DB_QuyTaiKhoan`.
- [ ] 20. **Đa Khổ Máy In Bill:** Hỗ trợ đủ `K58`, `K80`, `A5`, `A4`, `.thermal-bw`, `printInNewWindow()`, `rawbt:base64,...` và copy text ESC/POS (`32`/`42` ký tự).
- [ ] 21. **Phân Quyền 3 Cấp & Cứu Hộ:** `OWNER`/`MANAGER`/`STAFF` có PIN riêng; mặc định `/copy` tắt khóa (`require_pin_on_open = 'false'`), Chủ tiệm tích bật khóa sau khi đổi PIN; cứu hộ quên PIN qua menu Sheet-only.
- [ ] 22. **Runtime & E2E Node VM Verified:** Đã viết và chạy test E2E Node VM (kiểu `tests/test_*_e2e.cjs`) giả lập `SpreadsheetApp` + `HtmlTemplate` compiler + render mọi view + các luồng nghiệp vụ chính với 100% PASS.
