# MASTER AGENTS — HIẾN PHÁP TỔNG HỆ SINH THÁI FILE ĐI LÀM
> **Thương hiệu:** FILE ĐI LÀM  
> **Mục đích:** Phân tách rạch ròi quy chuẩn giữa **Web App chính `filedilam` (Storefront / Firebase)** và **Các sản phẩm con (`PROJECTS_WEBAPPS/`)**, tránh áp nhầm luật Google Apps Script sang hệ thống bán hàng chính và ngược lại.

---

## 1. PHÂN RANH 2 HỆ THỐNG ĐỘC LẬP

| Hệ thống | Phạm vi thư mục / file | Công nghệ | Bộ quy chuẩn áp dụng |
| :--- | :--- | :--- | :--- |
| **A. Web App chính `filedilam`** *(Storefront & Admin)* | Root (`index.html`, `admin.html`, `admin.js`, `functions/`, `firestore.rules`, `assets/`, v.v.) | HTML/JS + Firebase Hosting / Firestore / Cloud Functions | **Mục 2 & Mục 3** ngay bên dưới (KHÔNG áp dụng luật Single Visible Tab, `DB_`, `LockService` hay Mock Data GAS). |
| **B. Nhà máy Sản phẩm con** *(Template / Phần mềm bán cho khách)* | `PROJECTS_WEBAPPS/[TenSanPham]/` | Google Sheets / Google Apps Script (`_Code.gs`, `_Index.html`) | **Mục 4** (Phân hóa 3 dòng) + [PROJECTS_WEBAPPS/AGENTS.md](PROJECTS_WEBAPPS/AGENTS.md) + các rule trong `.agents/rules/`. |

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

## 4. QUY CHUẨN CHO SẢN PHẨM CON (`PROJECTS_WEBAPPS/`) — PHÂN HÓA 3 DÒNG

Mọi sản phẩm mới trong `PROJECTS_WEBAPPS/[TenSanPham]/` bắt buộc thuộc đúng 1 trong 3 dòng sau:

| Dòng sản phẩm | Mục đích & Nội dung | File code trong `PROJECTS_WEBAPPS/[TenSanPham]/` | Trải nghiệm Google Sheet bàn giao & Rule áp dụng |
| :--- | :--- | :--- | :--- |
| **1. Dòng BUM ORDER** *(Phễu giá rẻ 19k–49k)* | Tài liệu **đọc hiểu & áp dụng ngay**: Bộ Prompt AI, quy trình SOP, bàn giao ca, thủ tục nghị định mới, checklist cuối năm / báo cáo kế toán... Phân bổ vào đủ 6 danh mục trên Landing Page. | **Không cần `.html`**, không cần script phức tạp (có thể dùng 1 file `[TenSanPham]_Code.gs` chỉ để **khai sinh** ra file Google Sheet trình bày đẹp rồi gỡ/không chạy trigger, hoặc dùng Google Docs / PDF). | File Google Sheet/Docs **sạch 100%**, không nút menu thừa, không sheet ẩn rác, không cần ủy quyền. |
| **2. Dòng Google Sheets Thuần** *(Workbook tương tác)* | Planner, bảng tính tự nhảy ngày/tuần, lưu lịch sử, biểu đồ tự động (VD: `WeeklyPlanner`). | **Chỉ 1 file `[TenSanPham]_Code.gs`** (không có `_Index.html`). | Chỉ bàn giao Google Sheet sạch; **ẩn menu thừa bên phải Trợ giúp** sau khi dựng xong; chạy bằng Simple Trigger (`onEdit` / `onSelectionChange`) để khách `/copy` không cần ủy quyền. Tuân thủ `.agents/rules/google_sheets_thuan_standards.md`. |
| **3. Dòng Web App** *(Phần mềm quản lý)* | Phần mềm quản lý có form, nhiều màn hình, báo cáo (Nhà trọ, Kho, BĐS, Công nợ, Công việc Team, POS bán hàng...). | **Đủ cặp 2 file**: `[TenSanPham]_Code.gs` + `[TenSanPham]_Index.html`. | Tuân thủ đầy đủ **[PROJECTS_WEBAPPS/AGENTS.md](PROJECTS_WEBAPPS/AGENTS.md)** (Master Standard V2.5): Single Visible Tab (`HDSD`) hoặc Hybrid Kế toán, nút Mint + menu `File Đi Làm`, `DB_*` ẩn & khóa, POS 0s, phân quyền 3 cấp. |

- **Vị trí lưu trên Google Drive (`huynhcam1511102`)**: Thư mục `FILE_DI_LAM` chia rõ `01_BAN_CHINH_THUC_BAN_KHACH/` (file sạch lấy link `/copy`), `02_BAN_NHAP_DEV/` và `03_TAI_NGUYEN_ANH_BIA/`.
