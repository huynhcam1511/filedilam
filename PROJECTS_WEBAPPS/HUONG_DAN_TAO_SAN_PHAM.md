# HƯỚNG DẪN TỰ TẠO & VẬN HÀNH 3 DÒNG SẢN PHẨM — FILE ĐI LÀM

Tài liệu này là **khung sườn chuẩn** để tạo nhanh sản phẩm mới trong Antigravity, lưu đúng cấu trúc máy tính & Google Drive (`huynhcam1511102/FILE_DI_LAM`), test `/copy` và đăng bán lên `filedilam.web.app/admin`.

---

## 1. Phân biệt 3 dòng sản phẩm của FILE ĐI LÀM

| Tiêu chí | 1. Dòng BUM ORDER *(19k–49k)* | 2. Dòng Google Sheets Thuần | 3. Dòng Web App *(Google Sheets + HTML)* |
| :--- | :--- | :--- | :--- |
| **Bản chất** | **Để đọc hiểu & áp dụng ngay**: Bộ Prompt AI, quy trình SOP, bàn giao ca, thủ tục nghị định mới, checklist cuối năm / báo cáo kế toán... | **Workbook tương tác trên ô Sheets**: Planner, bảng tính tự nhảy ngày/tuần, biểu đồ tự động (VD: `WeeklyPlanner`). | **Phần mềm quản lý đa màn hình**: Nhà trọ, Kho, BĐS, Công nợ, Công việc Team... |
| **Số file code** | **Không cần `.html`**, không cần script chạy nền (chỉ cần 1 file `.gs` để khai sinh Sheet đẹp rồi xong, hoặc làm trực tiếp trên Google Docs / Sheets). | **1 file duy nhất**: `[TenSanPham]_Code.gs` | **Đủ cặp 2 file**: `[TenSanPham]_Code.gs` + `[TenSanPham]_Index.html` |
| **Nơi lưu local** | `PROJECTS_WEBAPPS/[TenSanPham]/` | `PROJECTS_WEBAPPS/[TenSanPham]/` | `PROJECTS_WEBAPPS/[TenSanPham]/` |
| **Giao diện bàn giao** | File sạch 100%, dễ đọc, phân mục rõ, không nút menu thừa, không sheet ẩn rác. | Chỉ bàn giao Google Sheet sạch, **ẩn menu bên phải Trợ giúp**, ít sheet ẩn nhất có thể. | Chỉ hiện **1 tab `HDSD`** có nút Mint mở Web App + **1 menu mở Web App** bên phải Trợ giúp; tab `DB_*` ẩn & khóa. |
| **Khách `/copy` xong** | Mở đọc & dùng ngay, **0% lỗi kỹ thuật**. | Dùng ngay trên Sheet qua `onEdit`/`onSelectionChange`, **không cần ủy quyền**. | Bấm nút mở Web App & cấp quyền 1 lần đầu tiên. |
| **Vị trí trên Landing Page** | Gắn vào đúng 1 trong 6 danh mục (`Kinh doanh`, `Nhân sự`, `Công việc`, `Marketing`, `Kế toán`, `Phát triển bản thân`). Tự xếp cuối ở tab *Tất cả* (giá cao → thấp) và dùng làm *Order Bump*. | Đăng theo danh mục phù hợp. | Đăng theo danh mục phù hợp (sản phẩm chủ lực). |

---

## 2. Cấu trúc lưu trữ chuẩn (Máy tính & Google Drive)

### Trên máy tính (`FILE_DI_LAM_MVP/PROJECTS_WEBAPPS/`)
```text
PROJECTS_WEBAPPS/
├── HUONG_DAN_TAO_SAN_PHAM.md
├── ChecklistKhiepSoCuoiNam/          # [Dòng 1: BUM ORDER]
│   └── ChecklistKhiepSoCuoiNam_Code.gs   (chỉ dùng để dựng Sheet đẹp)
├── WeeklyPlanner/                    # [Dòng 2: Google Sheets Thuần]
│   └── WeeklyPlanner_Code.gs
└── BatDongSan/                       # [Dòng 3: Web App]
    ├── BatDongSan_Code.gs
    └── BatDongSan_Index.html
```
- **Quy tắc đặt `[TenSanPham]`**: Viết liền PascalCase, **không dấu, không khoảng trắng**.

### Trên Google Drive (`huynhcam1511102`)
```text
Google Drive/
└── FILE_DI_LAM/
    ├── 01_BAN_CHINH_THUC_BAN_KHACH/  # File sạch lấy link /copy gắn lên Admin
    ├── 02_BAN_NHAP_DEV/              # File đang chỉnh sửa / test
    └── 03_TAI_NGUYEN_ANH_BIA/        # Ảnh bìa & ảnh chi tiết
```
- **Đặt tên file Drive dòng Web App**: `[TÊN SẢN PHẨM IN HOA CÓ DẤU] — WEB APP v[X.X] — FILE ĐI LÀM`
- **Đặt tên file Drive dòng Sheets thuần & BUM ORDER**: `[TÊN SẢN PHẨM IN HOA CÓ DẤU] v[X.X] — FILE ĐI LÀM`

---

## 3. Khung Prompt mẫu (Copy dán vào Antigravity để tạo nhanh)

### Mẫu A — Tạo sản phẩm BUM ORDER (Bộ Prompt / SOP / Checklist / Thủ tục)
> Tạo cho tôi sản phẩm **BUM ORDER** tại `PROJECTS_WEBAPPS/[TenSanPham]/[TenSanPham]_Code.gs`.
> - **Danh mục trên web**: [Kinh doanh / Kế toán / Nhân sự / Marketing / Công việc / Phát triển bản thân]
> - **Mục đích tài liệu**: [VD: Checklist khép sổ cuối năm & gửi báo cáo kế toán / Bộ SOP bàn giao ca / Bộ 50 Prompt AI cho...]
> - **Nội dung chính cần có**: [Liệt kê các nhóm mục, bảng tra cứu, cột cần hiển thị]
> - **Yêu cầu kỹ thuật**:
>   1. Dùng `[TenSanPham]_Code.gs` chỉ để **khai sinh** ra file Google Sheet trình bày cực đẹp, dễ đọc hiểu (màu pastel thanh lịch, phân cấp tiêu đề rõ ràng, wrap text gọn, checkbox nếu là checklist).
>   2. Không tạo thêm sheet ẩn thừa, không gắn menu thừa bên phải nút Trợ giúp, không yêu cầu khách ủy quyền Apps Script.

### Mẫu B — Tạo sản phẩm Google Sheets Thuần (1 file `.gs`)
> Tạo cho tôi sản phẩm **Google Sheets Thuần** mới tại `PROJECTS_WEBAPPS/[TenSanPham]/[TenSanPham]_Code.gs`.
> - **Mục đích sản phẩm**: [VD: Weekly Planner / Sổ thu chi cá nhân theo tháng]
> - **Các phần chính trên Sheet**: [Liệt kê bảng, cột, dropdown, biểu đồ]
> - **Yêu cầu kỹ thuật**:
>   1. Chỉ dùng 1 file `[TenSanPham]_Code.gs` để khai sinh toàn bộ bố cục, công thức, format, dropdown và dữ liệu mẫu.
>   2. Tính năng tự nhảy ngày/tuần/tháng chỉ dùng Simple Trigger (`onEdit` / `onSelectionChange`) để khách `/copy` dùng ngay không cần ủy quyền.
>   3. Ẩn sạch menu thừa bên phải nút Trợ giúp sau khi dựng xong Sheet; chỉ giữ tối thiểu sheet ẩn cần cho biểu đồ/lưu trữ.

### Mẫu C — Tạo sản phẩm Web App (2 file `.gs` + `.html`)
> Tạo cho tôi sản phẩm **Web App** mới theo chuẩn `AGENTS.md` tại `PROJECTS_WEBAPPS/[TenSanPham]/`:
> - `[TenSanPham]_Code.gs`
> - `[TenSanPham]_Index.html`
> - **Mục đích sản phẩm**: [VD: Quản lý kho mini nhập xuất tồn]
> - **Các chức năng chính**: [Liệt kê 3–5 màn hình/chức năng chính]
> - **Yêu cầu kỹ thuật**: Tuân thủ `AGENTS.md` (1 tab `HDSD` duy nhất hiển thị, các tab `DB_*` ẩn & khóa, nút mở Web App ở `B2:D3` và 1 menu gọn bên phải Trợ giúp, Desktop Drawer + Mobile Bottom Sheet, tự nạp dữ liệu mẫu khi mở lần đầu).

---

## 4. Quy trình 5 bước đưa sản phẩm lên bán

1. **Bước 1 — Tạo code bằng Antigravity**: Dán Mẫu A, B hoặc C ở trên và chỉnh sửa đến khi ưng ý.
2. **Bước 2 — Đưa vào Google Sheets**:
   - Tạo Google Sheet mới trong `02_BAN_NHAP_DEV` → mở **Tiện ích mở rộng → Apps Script** → dán code và chạy hàm dựng Sheet.
   - *(Nếu là Dòng Web App)*: tạo thêm `Index.html`, bấm **Triển khai → Ứng dụng web**, lấy link `/exec` dán vào `WEB_APP_URL` trong `Code.gs`.
   - *(Nếu là Dòng BUM ORDER)*: sau khi script dựng xong Google Sheet đẹp rồi có thể xóa script (hoặc giữ nguyên không có menu/trigger) rồi chuyển file sang `01_BAN_CHINH_THUC_BAN_KHACH` và đổi tên chuẩn.
3. **Bước 3 — Test trải nghiệm `/copy` như khách hàng**:
   - Đổi đuôi `/edit` thành `/copy` → mở ở tab ẩn danh tạo bản sao, kiểm tra không lỗi, không dư menu, không lộ sheet ẩn rác.
4. **Bước 4 — Chụp ảnh & Đăng lên Admin**:
   - Chụp 1 ảnh bìa + 2–3 ảnh chi tiết.
   - Vào `filedilam.web.app/admin` → **Thêm sản phẩm mới** → chọn đúng danh mục, điền `Heading 1`, `Heading 2`, `Heading 3`, giá bán, ảnh bìa, ảnh chi tiết, link Google Sheets → bấm **Lưu & Đăng bán**.
5. **Bước 5 — Kiểm tra lại ngoài Landing Page**:
   - Mở link sản phẩm ngoài `filedilam.web.app` kiểm tra hiển thị ảnh, mô tả, giá và đặt hàng test.
