from firebase_functions import https_fn, options, scheduler_fn
from firebase_admin import initialize_app, get_app, firestore, auth
import random
import string
from datetime import datetime, timezone, timedelta
from promotions import build_promotion_order
from webapp_plans import unlock_webapp_entitlements, get_plan_limits, should_upgrade_tier, WEBAPP_PLAN_SKUS
from html import escape
import json
import re
import smtplib
import email.utils
import urllib.request
import urllib.parse
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.mime.image import MIMEImage
import base64
import hashlib
import os
import hmac

SMTP_USER = "kiencam.work@gmail.com"
SMTP_PASS = "eohmiuavreukunhk"
ADMIN_NOTIFICATION_EMAIL = "huynhkiencam151102@gmail.com"
ADMIN_EMAILS = {"huynhkiencam151102@gmail.com", "kiencam.work@gmail.com"}

def is_admin_user(user):
    if not user:
        return False
    email = str(user.get("email") or "").strip().lower()
    return email in ADMIN_EMAILS and bool(user.get("email_verified", True))

def get_product_delivery_url(db_conn, product_id, fallback_data=None):
    pid = str(product_id or "").strip()
    if pid:
        try:
            sec_doc = db_conn.collection("product_secrets").document(pid).get()
            if sec_doc.exists:
                sd = sec_doc.to_dict() or {}
                u = sd.get("sheetUrl") or sd.get("delivery_link") or sd.get("fileUrl") or sd.get("product_file_url") or ""
                if u:
                    return str(u)
        except Exception:
            pass
    if isinstance(fallback_data, dict):
        return str(fallback_data.get("sheetUrl") or fallback_data.get("delivery_link") or fallback_data.get("fileUrl") or fallback_data.get("product_file_url") or "")
    return ""

def normalize_vietnam_phone(phone_str: str) -> str:
    """
    Chuẩn hóa số điện thoại Việt Nam về định dạng 10 số bắt đầu bằng '0'.
    Xử lý tiền tố +84, 0084, 84, hoặc 9 số không có 0 đầu.
    """
    if not phone_str:
        return ""
    digits = re.sub(r"\D", "", str(phone_str))
    if not digits:
        return ""
    if digits.startswith("0084"):
        digits = digits[4:]
        if not digits.startswith("0"):
            digits = "0" + digits
    elif digits.startswith("84") and len(digits) >= 11:
        digits = digits[2:]
        if not digits.startswith("0"):
            digits = "0" + digits
    elif not digits.startswith("0") and len(digits) == 9:
        digits = "0" + digits

    if len(digits) == 10 and digits.startswith("0"):
        return digits
    return ""

def get_zalo_link(phone_str: str) -> str:
    """Sinh đường link Zalo 1 chạm https://zalo.me/<SĐT_chuẩn_hóa> hoặc chuỗi rỗng."""
    clean = normalize_vietnam_phone(phone_str)
    if clean:
        return f"https://zalo.me/{clean}"
    return ""

# Tương thích ngược với các tên gọi khác nếu có
normalize_phone_vn = normalize_vietnam_phone
get_zalo_chat_url = get_zalo_link


def ensure_copy_link(url):
    raw = str(url or "").strip()
    if "docs.google.com/document" in raw:
        m = re.search(r"docs\.google\.com/document/(?:u/\d+/)?d/([a-zA-Z0-9_-]+)", raw)
        if m:
            return f"https://docs.google.com/document/d/{m.group(1)}/copy"
    if "docs.google.com/spreadsheets" in raw:
        m = re.search(r"docs\.google\.com/spreadsheets/(?:u/\d+/)?d/([a-zA-Z0-9_-]+)", raw)
        if m:
            return f"https://docs.google.com/spreadsheets/d/{m.group(1)}/copy"
    if "drive.google.com" in raw:
        m = re.search(r"drive\.google\.com/(?:(?:u/\d+/)?file/d/|open\?id=)([a-zA-Z0-9_-]+)", raw)
        if m:
            return f"https://drive.google.com/file/d/{m.group(1)}/copy"
    return raw

def normalize_product_type(ptype_str, name=""):
    """
    Chuẩn hoá định dạng sản phẩm:
    - web_app -> 'web_app' (Phần mềm chạy trực tiếp trên Web)
    - apps_script -> 'apps_script' (Google Apps Script trên Sheets)
    - google_docs / docs / doc -> 'google_docs'
    - google_sheets / excel -> 'google_sheets'
    """
    raw = str(ptype_str or "").strip().lower().replace("-", "_").replace(" ", "_")
    if raw in ["web_app", "saas_app"]:
        return "web_app"
    if raw in ["apps_script", "appscript", "webapp", "google_apps_script", "app_script"]:
        return "apps_script"
    if raw in ["google_docs", "googledocs", "google_doc", "docs", "doc"]:
        return "google_docs"
    if raw in ["google_sheets", "googlesheets", "sheet", "sheets", "excel", "xlsx", "google_sheet"]:
        return "google_sheets"

    # Fallback kiểm tra từ khóa trong tên file nếu chưa có định dạng rõ ràng
    name_lower = str(name or "").lower()
    if any(kw in name_lower for kw in ["apps script", "appscript", "google apps script"]):
        return "apps_script"
    return "google_sheets"


def extract_combo_items(order_data):
    """
    Bóc tách và chuẩn hóa danh sách các file con trong đơn hàng combo:
    Mỗi file con trả về đảm bảo đủ các trường:
    - product_name (tên file con)
    - product_file_url (link copy chuẩn)
    - product_type ('apps_script' hoặc 'google_sheets')
    """
    if not isinstance(order_data, dict):
        return []

    # 1. Bóc tách và chuẩn hóa danh sách combo_items cấp cao nhất (nếu có)
    raw_combo = order_data.get("combo_items")
    normalized_combo = []
    if isinstance(raw_combo, list) and len(raw_combo) > 0:
        for it in raw_combo:
            if isinstance(it, dict):
                c_name = it.get("product_name") or it.get("name") or it.get("title") or "File Đã Mua"
                c_url = ensure_copy_link(it.get("product_file_url") or it.get("sheetUrl") or it.get("delivery_link") or it.get("file_url") or "")
                c_type = normalize_product_type(it.get("product_type") or it.get("type"), c_name)
                normalized_combo.append({
                    "product_id": str(it.get("product_id") or it.get("id") or ""),
                    "product_name": c_name,
                    "product_file_url": c_url,
                    "product_type": c_type
                })
            elif isinstance(it, str) and it.strip():
                cid = it.strip()
                try:
                    db_conn = get_db()
                    if db_conn:
                        c_doc = db_conn.collection("products").document(cid).get()
                        if c_doc.exists:
                            cd = c_doc.to_dict()
                            c_name = cd.get("name") or "File Google Sheets"
                            c_url = ensure_copy_link(get_product_delivery_url(db_conn, cid, cd))
                            c_type = normalize_product_type(cd.get("type"), c_name)
                            normalized_combo.append({
                                "product_id": cid,
                                "product_name": c_name,
                                "product_file_url": c_url,
                                "product_type": c_type
                            })
                except Exception:
                    pass

    # 2. Bóc tách và mở rộng từ danh sách items (nếu có)
    items = order_data.get("items")
    expanded_from_items = []
    if isinstance(items, list) and len(items) > 0:
        for it in items:
            if not isinstance(it, dict):
                continue
            nested = it.get("combo_items")
            if isinstance(nested, list) and len(nested) > 0:
                for c in nested:
                    if isinstance(c, dict):
                        c_name = c.get("product_name") or c.get("name") or c.get("title") or "File Đã Mua"
                        c_url = ensure_copy_link(c.get("product_file_url") or c.get("sheetUrl") or c.get("delivery_link") or c.get("file_url") or "")
                        c_type = normalize_product_type(c.get("product_type") or c.get("type"), c_name)
                        expanded_from_items.append({
                            "product_id": str(c.get("product_id") or c.get("id") or ""),
                            "product_name": c_name,
                            "product_file_url": c_url,
                            "product_type": c_type
                        })
                    elif isinstance(c, str) and c.strip():
                        cid = c.strip()
                        try:
                            db_conn = get_db()
                            if db_conn:
                                c_doc = db_conn.collection("products").document(cid).get()
                                if c_doc.exists:
                                    cd = c_doc.to_dict()
                                    c_name = cd.get("name") or "File Google Sheets"
                                    c_url = ensure_copy_link(cd.get("sheetUrl") or cd.get("delivery_link") or cd.get("fileUrl") or "")
                                    c_type = normalize_product_type(cd.get("type"), c_name)
                                    expanded_from_items.append({
                                        "product_id": cid,
                                        "product_name": c_name,
                                        "product_file_url": c_url,
                                        "product_type": c_type
                                    })
                        except Exception:
                            pass
            else:
                # Kiểm tra nếu item này là combo nhưng chưa được lồng combo_items
                it_name = str(it.get("product_name") or it.get("name") or it.get("title") or "")
                it_name_lower = it_name.lower()
                is_it_combo = (
                    it.get("is_combo") is True
                    or str(it.get("product_type") or "").lower() == "combo"
                    or str(it.get("type") or "").lower() == "combo"
                    or it_name_lower.startswith("combo ")
                    or it_name_lower.startswith("combo-")
                    or it_name_lower.startswith("combo:")
                    or it_name_lower.startswith("gói combo")
                    or (isinstance(it.get("child_links"), list) and len(it.get("child_links")) > 1)
                )
                expanded_sub = []
                it_pid = it.get("product_id")
                if is_it_combo and it_pid:
                    try:
                        db_conn = get_db()
                        if db_conn:
                            p_doc = db_conn.collection("products").document(str(it_pid)).get()
                            if p_doc.exists:
                                p_dict = p_doc.to_dict()
                                db_combo = p_dict.get("combo_items")
                                if isinstance(db_combo, list) and len(db_combo) > 0:
                                    for cid in db_combo:
                                        if isinstance(cid, str):
                                            c_doc = db_conn.collection("products").document(cid).get()
                                            if c_doc.exists:
                                                cd = c_doc.to_dict()
                                                expanded_sub.append({
                                                    "product_id": cid,
                                                    "product_name": cd.get("name") or "File Google Sheets",
                                                    "product_file_url": ensure_copy_link(get_product_delivery_url(db_conn, cid, cd)),
                                                    "product_type": normalize_product_type(cd.get("type"), cd.get("name"))
                                                })
                                        elif isinstance(cid, dict):
                                            c_name = cid.get("product_name") or cid.get("name") or "File Google Sheets"
                                            expanded_sub.append({
                                                "product_id": str(cid.get("product_id") or cid.get("id") or ""),
                                                "product_name": c_name,
                                                "product_file_url": ensure_copy_link(cid.get("product_file_url") or cid.get("sheetUrl") or ""),
                                                "product_type": normalize_product_type(cid.get("product_type") or cid.get("type"), c_name)
                                            })
                    except Exception:
                        pass
                if len(expanded_sub) > 1:
                    expanded_from_items.extend(expanded_sub)
                elif is_it_combo and ("+" in it_name or " & " in it_name):
                    clean_it_name = re.sub(r'^(combo\s*[\-:]*|\s*gói\s*combo[\s\-:]*)', '', it_name, flags=re.I).strip()
                    it_parts = [p.strip() for p in re.split(r'\s*\+\s*|\s+&\s+', clean_it_name) if p.strip()]
                    if len(it_parts) >= 2:
                        it_links = it.get("child_links") or []
                        for idx, part in enumerate(it_parts):
                            p_url = it_links[idx] if (idx < len(it_links) and it_links[idx]) else (it.get("product_file_url") or "")
                            expanded_from_items.append({
                                "product_id": "",
                                "product_name": part,
                                "product_file_url": ensure_copy_link(p_url),
                                "product_type": normalize_product_type("", part)
                            })
                    else:
                        c_name = it_name or "File Đã Mua"
                        c_url = ensure_copy_link(it.get("product_file_url") or it.get("sheetUrl") or it.get("delivery_link") or it.get("file_url") or "")
                        c_type = normalize_product_type(it.get("product_type") or it.get("type"), c_name)
                        expanded_from_items.append({
                            "product_id": str(it.get("product_id") or it.get("id") or ""),
                            "product_name": c_name,
                            "product_file_url": c_url,
                            "product_type": c_type
                        })
                else:
                    c_name = it_name or "File Đã Mua"
                    c_url = ensure_copy_link(it.get("product_file_url") or it.get("sheetUrl") or it.get("delivery_link") or it.get("file_url") or "")
                    c_type = normalize_product_type(it.get("product_type") or it.get("type"), c_name)
                    expanded_from_items.append({
                        "product_id": str(it.get("product_id") or it.get("id") or ""),
                        "product_name": c_name,
                        "product_file_url": c_url,
                        "product_type": c_type
                    })

    # Quyết định kết quả bóc tách tối ưu nhất:
    # Ưu tiên danh sách có nhiều file thực tế hơn (tránh trường hợp items chứa combo chưa mở rộng lấn át combo_items đã mở rộng)
    if len(normalized_combo) > 1 and len(normalized_combo) >= len(expanded_from_items):
        return normalized_combo
    if len(expanded_from_items) > 1:
        return expanded_from_items
    if len(normalized_combo) > 0:
        return normalized_combo
    if len(expanded_from_items) > 0:
        return expanded_from_items

    # 3. Kiểm tra cờ combo hoặc từ khóa tên combo
    order_ptype = str(order_data.get("product_type") or "").lower()
    is_combo_flag = order_data.get("is_combo") is True or order_ptype == "combo"
    prod_name = str(order_data.get("product_name") or "")
    if not is_combo_flag:
        name_lower = prod_name.lower()
        if (
            name_lower.startswith("combo ")
            or name_lower.startswith("combo-")
            or name_lower.startswith("combo:")
            or name_lower.startswith("gói combo")
            or (isinstance(order_data.get("child_links"), list) and len(order_data.get("child_links")) > 1)
        ):
            is_combo_flag = True

    # 4. Tra cứu từ Firestore DB nếu có database connection và product_id là combo
    pid = order_data.get("product_id")
    if pid and is_combo_flag:
        try:
            db_conn = get_db()
            if db_conn:
                p_doc = db_conn.collection("products").document(str(pid)).get()
                if p_doc.exists:
                    p_dict = p_doc.to_dict()
                    db_combo = p_dict.get("combo_items")
                    if isinstance(db_combo, list) and len(db_combo) > 0:
                        child_items = []
                        for cid in db_combo:
                            if isinstance(cid, str):
                                c_doc = db_conn.collection("products").document(cid).get()
                                if c_doc.exists:
                                    cd = c_doc.to_dict()
                                    child_items.append({
                                        "product_id": cid,
                                        "product_name": cd.get("name") or "File Google Sheets",
                                        "product_file_url": ensure_copy_link(cd.get("sheetUrl") or cd.get("delivery_link") or cd.get("fileUrl") or ""),
                                        "product_type": normalize_product_type(cd.get("type"), cd.get("name"))
                                    })
                            elif isinstance(cid, dict):
                                c_name = cid.get("product_name") or cid.get("name") or cid.get("title") or "File Google Sheets"
                                c_url = ensure_copy_link(cid.get("product_file_url") or cid.get("sheetUrl") or cid.get("delivery_link") or cid.get("fileUrl") or "")
                                c_type = normalize_product_type(cid.get("product_type") or cid.get("type"), c_name)
                                child_items.append({
                                    "product_id": str(cid.get("product_id") or cid.get("id") or ""),
                                    "product_name": c_name,
                                    "product_file_url": c_url,
                                    "product_type": c_type
                                })
                        if len(child_items) > 1:
                            return child_items
        except Exception:
            pass

    # 5. Phân giải dự phòng từ tên combo (VD: "Combo A + B" hoặc "Combo A & B") kèm child_links nếu có
    if is_combo_flag:
        clean_name = re.sub(r'^(combo\s*[\-:]*|\s*gói\s*combo[\s\-:]*)', '', prod_name, flags=re.I).strip()
        raw_parts = [p.strip() for p in re.split(r'\s*\+\s*|\s+&\s+', clean_name) if p.strip()]
        if len(raw_parts) >= 2:
            child_links = order_data.get("child_links")
            if not isinstance(child_links, list):
                child_links = []
            fallback_items = []
            for idx, part in enumerate(raw_parts):
                part_url = child_links[idx] if (idx < len(child_links) and child_links[idx]) else (order_data.get("product_file_url") or "")
                fallback_items.append({
                    "product_id": "",
                    "product_name": part,
                    "product_file_url": ensure_copy_link(part_url),
                    "product_type": normalize_product_type("", part)
                })
            return fallback_items

    return []


def resolve_customer_greeting_name(customer_name, default_label="bạn"):
    raw = str(customer_name or "").strip()
    if not raw or raw.lower() in ("khách hàng", "quý khách", "khach hang", "quy khach"):
        return default_label
    return raw


INTERNAL_TEST_PHONES = ("0938134576", "0948275769")
INTERNAL_TEST_EMAILS = (
    "huynhkiencam151102@gmail.com",
    "huynhkiencam151102",
    "kiencam.work@gmail.com",
    "kiencam.work",
    "anhthi20041105@gmail.com",
    "anhthi20041105",
)
INTERNAL_TEST_NAMES = (
    "huỳnh kiến cẩm",
    "huynh kien cam",
    "kien cam huynh",
    "kiencam",
    "nguyễn thị anh thi",
    "nguyen thi anh thi",
    "anh thi",
)


def is_internal_test_order(customer_email="", customer_name="", customer_phone="", order_data=None):
    """Nhận diện đơn test nội bộ (đồng bộ với isInternalTestOrder bên admin.js)."""
    od = order_data if isinstance(order_data, dict) else {}
    if od.get("is_test") is True:
        return True

    raw_phone = str(customer_phone or od.get("customer_phone") or "").replace(" ", "").strip()
    clean_phone = normalize_vietnam_phone(raw_phone)
    if clean_phone and clean_phone in INTERNAL_TEST_PHONES:
        return True
    if raw_phone and any(p in raw_phone for p in INTERNAL_TEST_PHONES):
        return True

    email = str(customer_email or od.get("customer_email") or "").strip().lower()
    if email and any(te in email for te in INTERNAL_TEST_EMAILS):
        return True

    name = str(customer_name or od.get("customer_name") or "").strip().lower()
    if name and any(tn in name for tn in INTERNAL_TEST_NAMES):
        return True

    return False


def send_single_delivery_email(customer_email, customer_name, order_id, file_item, order_data=None):
    """
    Gửi 1 email bàn giao file cho 1 sản phẩm hoặc 1 nhóm sản phẩm cùng loại (Google Sheets hoặc Apps Script):
    - Giữ nguyên toàn bộ thiết kế và hướng dẫn tương ứng:
      + apps_script: Cảnh báo đỏ, 6 bước cấp quyền bảo mật, danh sách nút link tạo bản sao.
      + google_sheets: Hướng dẫn Google Sheets 3 bước ngắn gọn, danh sách nút link tạo bản sao.
    """
    if not customer_email or "@" not in customer_email:
        print(f"[Email] Bỏ qua gửi email do địa chỉ không hợp lệ: {customer_email}")
        return False

    try:
        order_data = order_data or {}
        items_list = file_item if isinstance(file_item, list) else [file_item]
        first_item = items_list[0] if items_list else {}

        if len(items_list) == 1:
            product_name = first_item.get("product_name") or order_data.get("product_name") or "File Quản Lý Google Sheets"
        else:
            product_name = ", ".join([str(it.get("product_name") or "File") for it in items_list])

        first_ptype = normalize_product_type(first_item.get("product_type") or first_item.get("type"), first_item.get("product_name") or "")
        has_appscript = (first_ptype == "apps_script")
        is_google_docs = (first_ptype == "google_docs")

        files_html_parts = []
        plain_links = []
        for idx, it in enumerate(items_list, 1):
            it_name = it.get("product_name") or order_data.get("product_name") or f"File #{idx}"
            raw_file_url = it.get("product_file_url") or order_data.get("product_file_url") or "https://filedilam.web.app"
            it_url = ensure_copy_link(raw_file_url)
            it_ptype = normalize_product_type(it.get("product_type") or it.get("type"), it_name)
            it_appscript = (it_ptype == "apps_script")
            it_docs = (it_ptype == "google_docs")

            if it_appscript:
                btn_title = f"Đã đọc kỹ hướng dẫn &rarr; Bắt đầu Bước 1: Khởi động & Tạo bản sao ({it_name})"
                box_label = f"Link {idx}/{len(items_list)} — Khởi động & Cấp quyền Web App:" if len(items_list) > 1 else "Link khởi động & Cấp quyền Web App (Mở trên máy tính):"
            elif it_docs:
                btn_title = f"Bắt đầu: Tạo bản sao Google Docs ({it_name})"
                box_label = f"Link {idx}/{len(items_list)} — Tạo bản sao Google Docs:" if len(items_list) > 1 else "Link tạo bản sao Google Docs:"
            else:
                btn_title = f"Đã đọc kỹ hướng dẫn &rarr; Bắt đầu: Tạo bản sao Google Sheets ({it_name})"
                box_label = f"Link {idx}/{len(items_list)} — Tạo bản sao Google Sheets:" if len(items_list) > 1 else "Link tạo bản sao Google Sheets:"

            files_html_parts.append(f"""
        <div style="margin: 20px 0 16px 0; padding: 22px 20px; background-color: #f0fdf4; border: 2px dashed #059669; border-radius: 10px; text-align: center;">
          <div style="font-size: 13px; font-weight: 700; color: #065f46; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.3px;">
            {box_label}
          </div>
          <a href="{it_url}" target="_blank" rel="noopener noreferrer" style="display: block; text-align: center; background-color: #059669; color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 700; padding: 15px 24px; border-radius: 8px; letter-spacing: 0.2px; box-shadow: 0 4px 6px -1px rgba(5, 150, 105, 0.25);">
            {btn_title}
          </a>
          <div style="margin-top: 12px; font-size: 12px; color: #64748b; line-height: 1.5;">
            Link dự phòng (Copy dán vào trình duyệt máy tính):<br>
            <a href="{it_url}" target="_blank" style="color: #059669; text-decoration: underline; word-break: break-all;">{it_url}</a>
          </div>
        </div>
        """)
            plain_links.append(f"- {it_name}: {it_url}")

        files_html = "\n".join(files_html_parts)
        file_url = "\n".join(plain_links)

        pkg_name = order_data.get("package_name") or "Bản Tự Dùng"

        if has_appscript:
            guide_section_html = """<!-- Hướng dẫn sử dụng & Khởi động Web App Apps Script chuẩn xác từng bước -->
      <!-- Hộp lưu ý quan trọng bắt buộc đọc trước khi làm (Dành cho bản Web App / Apps Script) -->
      <div style="margin-top: 24px; margin-bottom: 24px; padding: 16px 18px; background-color: #fef2f2; border: 1.5px solid #fecaca; border-left: 5px solid #ef4444; border-radius: 8px;">
        <div style="font-size: 14.5px; font-weight: 700; color: #b91c1c; margin-bottom: 8px;">
          LƯU Ý CỰC KỲ QUAN TRỌNG TRƯỚC KHI BẮT ĐẦU:
        </div>
        <div style="font-size: 13.5px; color: #7f1d1d; line-height: 1.6;">
          • <strong>Hãy đọc kỹ toàn bộ 6 bước hướng dẫn bên dưới trước khi thao tác:</strong> Đường link mở file được đặt ở <strong>cuối email này</strong> để bạn nắm rõ các bước xác nhận trước khi bấm.<br>
          • <strong>BẮT BUỘC KÍCH HOẠT LẦN ĐẦU BẰNG MÁY TÍNH (PC / LAPTOP):</strong> Tuyệt đối không bấm kích hoạt lần đầu bằng điện thoại vì trình duyệt di động sẽ chặn pop-up uỷ quyền tài khoản Google.<br>
          • <strong>Sử dụng trên Điện thoại / iPad:</strong> Sau khi hoàn thành xong <strong>Bước 6</strong> trên máy tính, bạn xem hướng dẫn ngay dưới Bước 6 để lấy link mở trên điện thoại / iPad dùng như ứng dụng thật.
        </div>
      </div>

      <div style="padding-top: 10px; border-top: 1px solid #e2e8f0;">
        <div style="font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 14px; letter-spacing: -0.2px;">
          Quy trình 6 bước kích hoạt lần đầu (Thực hiện trên máy tính):
        </div>

        <!-- Video hướng dẫn thao tác thực tế -->
        <div style="margin-bottom: 22px; padding: 14px 16px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px;">
          <div style="font-size: 13.5px; font-weight: 600; color: #065f46; margin-bottom: 6px;">
            Video quay màn hình thao tác thực tế (Khuyên xem):
          </div>
          <div style="font-size: 13px; color: #047857; line-height: 1.5; margin-bottom: 10px;">
            Bạn có thể bấm nút bên dưới để xem video quay lại toàn bộ quá trình tạo bản sao và cấp quyền hệ thống trong 30 giây:
          </div>
          <a href="https://filedilam.web.app/assets/guide/huong_dan_kich_hoat_appscript.mp4" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #059669; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 600; padding: 8px 18px; border-radius: 6px;">
            Xem video hướng dẫn thao tác thực tế
          </a>
        </div>
        
        <div style="font-size: 13.5px; color: #334155; line-height: 1.6;">
          
          <!-- Bước 1 -->
          <div style="margin-bottom: 24px;">
            <div style="margin-bottom: 8px;">
              <strong style="color: #0f172a;">Bước 1. Bấm nút nhận link ở cuối email này &rarr; Bấm "Tạo một bản sao" (Make a copy):</strong><br>
              <span style="color: #64748b; font-size: 13px;">File sẽ được tự động nhân bản và lưu trữ riêng tư vào Google Drive cá nhân của bạn.</span>
            </div>
            <div style="border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; max-width: 520px;">
              <img src="https://filedilam.web.app/assets/guide/01_tao_ban_sao.jpg" alt="Bước 1: Bấm Tạo một bản sao" style="display: block; width: 100%; height: auto;" />
            </div>
          </div>

          <!-- Bước 2 -->
          <div style="margin-bottom: 24px;">
            <div style="margin-bottom: 8px;">
              <strong style="color: #0f172a;">Bước 2. Bấm vào Menu ứng dụng trên thanh công cụ trang tính:</strong><br>
              <span style="color: #64748b; font-size: 13px;">Khi tạo bản sao xong, đợi khoảng <strong>10–20 giây</strong> là bên phải mục <strong>Trợ giúp (Help)</strong> trên thanh menu sẽ xuất hiện nút ứng dụng (VD: <strong>File Đi Làm &rarr; Mở Ứng Dụng Quản Lý</strong>).</span><br>
              <span style="color: #b45309; font-size: 12.5px; font-weight: 600; display: inline-block; margin-top: 5px; background: #fef3c7; padding: 4px 10px; border-radius: 4px; border: 1px solid #fde68a; line-height: 1.45;">Lưu ý: Nếu đợi 10–20 giây chưa thấy nút menu xuất hiện, bạn chỉ cần tải lại trang (F5 hoặc reload trình duyệt).</span>
            </div>
            <div style="border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; max-width: 520px;">
              <img src="https://filedilam.web.app/assets/guide/02_menu_mo_ung_dung.jpg" alt="Bước 2: Bấm menu mở ứng dụng" style="display: block; width: 100%; height: auto;" />
            </div>
          </div>

          <!-- Bước 3 -->
          <div style="margin-bottom: 24px;">
            <div style="margin-bottom: 8px;">
              <strong style="color: #0f172a;">Bước 3. Hộp thoại "Phải uỷ quyền" xuất hiện &rarr; Bấm OK:</strong><br>
              <span style="color: #64748b; font-size: 13px;">Google thông báo tập lệnh cần quyền để chạy trên bảng tính của bạn &rarr; Bấm <strong>OK</strong> rồi chọn tài khoản Gmail của bạn.</span>
            </div>
            <div style="border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; max-width: 520px;">
              <img src="https://filedilam.web.app/assets/guide/03_phai_uy_quyen_ok.jpg" alt="Bước 3: Hộp thoại uỷ quyền bấm OK" style="display: block; width: 100%; height: auto;" />
            </div>
          </div>

          <!-- Bước 4 -->
          <div style="margin-bottom: 24px;">
            <div style="margin-bottom: 8px;">
              <strong style="color: #0f172a;">Bước 4. Màn hình cảnh báo xác minh &rarr; Bấm vào dòng "Truy cập ... (không an toàn)":</strong><br>
              <span style="color: #64748b; font-size: 13px;">Vì đây là bản sao file của bạn, Google hiện cảnh báo lần đầu &rarr; Bấm trực tiếp vào dòng link gạch chân trong khung màu hồng (<strong>Truy cập ... (không an toàn)</strong>). <em>(Nếu màn hình của bạn hiện nút <strong>Nâng cao (Advanced)</strong> ở góc trái bên dưới thì bấm Nâng cao trước rồi bấm link Đi tới).</em></span>
            </div>
            <div style="border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; max-width: 520px;">
              <img src="https://filedilam.web.app/assets/guide/04_canh_bao_bam_nang_cao.jpg" alt="Bước 4: Bấm Truy cập (không an toàn)" style="display: block; width: 100%; height: auto;" />
            </div>
          </div>

          <!-- Bước 5 -->
          <div style="margin-bottom: 24px;">
            <div style="margin-bottom: 8px;">
              <strong style="color: #0f172a;">Bước 5. Bấm vào dòng "Đi tới hệ thống / Menu bản sao (Không an toàn)":</strong><br>
              <span style="color: #64748b; font-size: 13px;">Bấm trực tiếp vào đường link bên dưới để xác nhận mở ứng dụng trên tài khoản của bạn.</span>
            </div>
            <div style="border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; max-width: 520px;">
              <img src="https://filedilam.web.app/assets/guide/05_di_toi_he_thong_khong_an_toan.jpg" alt="Bước 5: Đi tới hệ thống không an toàn" style="display: block; width: 100%; height: auto;" />
            </div>
          </div>

          <!-- Bước 6 -->
          <div style="margin-bottom: 24px;">
            <div style="margin-bottom: 8px;">
              <strong style="color: #0f172a;">Bước 6. Bấm "Tiếp tục" (Hoặc Cho phép / Allow):</strong><br>
              <span style="color: #64748b; font-size: 13px;">Sau khi bấm Cho phép / Tiếp tục xong, bạn bấm lại vào Menu ứng dụng &rarr; Chọn <strong>Mở ứng dụng</strong>. Sau đó đợi khoảng <strong>10–20 giây</strong> là ứng dụng Web App sẽ mở ra. Nếu chưa thấy thì tải lại trang (reload / F5).</span><br>
              <span style="color: #059669; font-size: 12.5px; font-weight: 600; display: inline-block; margin-top: 5px; background: #ecfdf5; padding: 4px 10px; border-radius: 4px; border: 1px solid #a7f3d0; line-height: 1.45;">Bạn chỉ cần cấp quyền duy nhất 1 lần đầu tiên này, những lần sau mở là dùng được ngay!</span>
            </div>
            <div style="border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; max-width: 520px;">
              <img src="https://filedilam.web.app/assets/guide/06_cho_phep_tiep_tuc.jpg" alt="Bước 6: Bấm Tiếp tục / Cho phép" style="display: block; width: 100%; height: auto;" />
            </div>
          </div>

          <!-- Bước 7: Mở trên điện thoại & Safari Home screen -->
          <div style="margin-bottom: 20px; padding: 16px 18px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #059669; border-radius: 8px;">
            <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-bottom: 8px;">
              Cách mở trên Điện thoại hoặc iPad / Laptop sau khi hoàn thành Bước 6:
            </div>
            <div style="font-size: 13px; color: #334155; line-height: 1.6;">
              Sau khi đã hoàn thành cấp quyền xong ở <strong>Bước 6</strong> trên máy tính, giao diện Web App sẽ hiển thị ra. Bạn chỉ cần <strong>copy đường link trình duyệt của ứng dụng Web App</strong> đó để gửi qua Zalo / Tin nhắn và mở trực tiếp trên điện thoại, iPad hoặc laptop khác bất kỳ lúc nào mà không cần mở lại file Sheet.<br><br>
              <strong style="color: #0f172a;">Mẹo tạo biểu tượng App ra màn hình chính (Dùng như ứng dụng thật):</strong><br>
              • <strong>Trên iPhone / iPad (Safari):</strong> Bấm biểu tượng <strong>Chia sẻ (Share)</strong> &rarr; Chọn <strong>Thêm vào MH chính (Add to Home Screen)</strong>.<br>
              • <strong>Trên Android (Chrome):</strong> Bấm dấu 3 chấm góc phải trên &rarr; Chọn <strong>Cài đặt ứng dụng / Thêm vào màn hình chính</strong>.
            </div>
          </div>

        </div>
      </div>"""
        else:
            guide_section_html = """      <!-- Hướng dẫn sử dụng file Google Sheets thông thường -->
      <div style="margin-top: 24px; padding-top: 20px; border-top: 1px solid #e2e8f0;">
        <div style="font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 14px; letter-spacing: -0.2px;">
          Hướng dẫn nhận và sử dụng file Google Sheets:
        </div>
        <div style="font-size: 13.5px; color: #334155; line-height: 1.65;">
          <div style="margin-bottom: 12px;">
            <strong style="color: #0f172a;">1. Bấm nút nhận file ở cuối email này:</strong><br>
            Hệ thống Google Drive sẽ mở trang nhân bản &rarr; Bạn bấm <strong>Tạo một bản sao (Make a copy)</strong>.
          </div>
          <div style="margin-bottom: 12px;">
            <strong style="color: #0f172a;">2. File được lưu vĩnh viễn trên Drive cá nhân:</strong><br>
            Bản sao này hoàn toàn thuộc quyền sở hữu của riêng bạn. Bạn có thể chỉnh sửa dữ liệu, thêm dòng cột hoặc chia sẻ cho nhân sự / cộng sự tùy ý.
          </div>
          <div style="margin-bottom: 16px;">
            <strong style="color: #0f172a;">3. Tương thích mọi thiết bị:</strong><br>
            Bạn có thể mở chỉnh sửa trên máy tính hoặc tải ứng dụng <strong>Google Trang tính (Google Sheets)</strong> trên điện thoại (App Store / CH Play) để theo dõi và nhập liệu mọi lúc mọi nơi.
          </div>
        </div>
      </div>"""

        return_offers = []

        parent_combo_name = order_data.get("product_name") if (order_data.get("is_combo") or order_data.get("combo_items")) else None
        combo_row_html = ""
        if parent_combo_name and parent_combo_name != product_name:
            combo_row_html = f"""
          <tr>
            <td style="padding: 8px 0; color: #64748b; border-bottom: 1px solid #f8fafc;">Gói Combo:</td>
            <td style="padding: 8px 0; font-weight: 600; color: #059669; border-bottom: 1px solid #f8fafc;">{parent_combo_name}</td>
          </tr>
        """

        html_content = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Kích hoạt đơn hàng #{order_id} - {product_name} - File Đi Làm</title>
</head>
<body style="margin: 0; padding: 16px 8px; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #0f172a; line-height: 1.6; -webkit-font-smoothing: antialiased;">
  <div style="max-width: 580px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
    
    <!-- Header: Thanh lịch, chuẩn Fintech kèm Logo chính thức -->
    <div style="padding: 24px 32px 20px 32px; border-bottom: 1px solid #f1f5f9; display: flex; align-items: center; gap: 14px;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="width: 44px; vertical-align: middle;">
            <img src="https://filedilam.web.app/assets/logo.jpg" alt="Logo File Đi Làm" style="width: 42px; height: 42px; border-radius: 8px; display: block; border: 1px solid #e2e8f0;" />
          </td>
          <td style="padding-left: 12px; vertical-align: middle;">
            <div style="font-size: 17px; font-weight: 700; color: #0f172a; letter-spacing: -0.3px; line-height: 1.2;">File Đi Làm</div>
            <div style="font-size: 13px; color: #64748b; margin-top: 2px;">Xác nhận kích hoạt đơn hàng thành công</div>
          </td>
        </tr>
      </table>
    </div>

    <!-- Body Content -->
    <div style="padding: 22px 18px 24px 18px;">
      <p style="font-size: 15px; margin: 0 0 16px 0; color: #334155;">
        Xin chào <strong>{escape(resolve_customer_greeting_name(customer_name, 'bạn'))}</strong>,
      </p>
      <p style="font-size: 14.5px; margin: 0 0 24px 0; color: #334155; line-height: 1.6;">
        Hệ thống File Đi Làm đã nhận đủ thanh toán cho đơn hàng của bạn. {"Bản quyền <strong>Ứng dụng Web App Quản Lý</strong> đã được cấp phép vĩnh viễn" if has_appscript else "Bản quyền <strong>file Google Sheets</strong> đã được cấp phép vĩnh viễn"} vào tài khoản của bạn.
      </p>

      <!-- Bảng thông tin đơn hàng dạng phẳng -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 13.5px;">
        <tbody>
          <tr>
            <td style="padding: 8px 0; color: #64748b; width: 110px; border-bottom: 1px solid #f8fafc;">Sản phẩm:</td>
            <td style="padding: 8px 0; font-weight: 600; color: #0f172a; border-bottom: 1px solid #f8fafc;">{product_name}</td>
          </tr>
          {combo_row_html}
          <tr>
            <td style="padding: 8px 0; color: #64748b; border-bottom: 1px solid #f8fafc;">Mã đơn:</td>
            <td style="padding: 8px 0; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-weight: 600; color: #059669; border-bottom: 1px solid #f8fafc;">#{order_id}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b; border-bottom: 1px solid #f8fafc;">Gói sở hữu:</td>
            <td style="padding: 8px 0; color: #0f172a; border-bottom: 1px solid #f8fafc;">{pkg_name}</td>
          </tr>
        </tbody>
      </table>

{guide_section_html}

      <!-- Danh sách nút nhận file (Chỉ bấm sau khi đã đọc hướng dẫn) -->
      {files_html}
      
      <!-- Hỗ trợ kỹ thuật -->
      <div style="margin-top: 24px; padding-top: 18px; border-top: 1px solid #f1f5f9; font-size: 13px; color: #64748b; line-height: 1.5;">
        Nếu cần hỗ trợ kỹ thuật hoặc có bất kỳ câu hỏi nào trong quá trình thao tác, bạn vui lòng liên hệ Zalo/Hotline: <strong style="color: #0f172a;">0938 134 576</strong> (hoặc phản hồi trực tiếp email này). Đội ngũ kỹ thuật hỗ trợ cả Thứ 7 và Chủ Nhật.
      </div>
    </div>

    <!-- Footer phẳng, tối giản -->
    <div style="padding: 14px 18px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; font-size: 12px; color: #94a3b8; text-align: center; line-height: 1.5;">
      File Đi Làm &middot; Hệ thống quản lý và tự động hoá quy trình trên Google Sheets<br>
      Website: <a href="https://filedilam.web.app" target="_blank" style="color: #64748b; text-decoration: underline;">filedilam.web.app</a>
    </div>
  </div>
</body>
</html>"""

        plain_text = f"""Xin chào {resolve_customer_greeting_name(customer_name, 'bạn')},

Hệ thống File Đi Làm xác nhận đã nhận đủ thanh toán cho đơn hàng #{order_id}.
Sản phẩm: {product_name}
Phân loại: {pkg_name}

Bạn có thể truy cập link nhận file trực tiếp tại:
{file_url}

Nếu cần hỗ trợ kỹ thuật hoặc có bất kỳ câu hỏi nào, vui lòng liên hệ Zalo/Hotline: 0938 134 576.
Trân trọng,
File Đi Làm - https://filedilam.web.app
"""

        subject_suffix = product_name if len(items_list) == 1 else (
            f"Bộ {len(items_list)} file Web App Apps Script" if has_appscript else f"Bộ {len(items_list)} file Google Sheets"
        )
        test_prefix = "[TEST] " if is_internal_test_order(customer_email, customer_name, order_data=order_data) else ""
        msg = MIMEMultipart("alternative")
        msg["Subject"] = f"{test_prefix}[File Đi Làm] Link nhận file đơn #{order_id} - {subject_suffix}"
        msg["From"] = f'"File Đi Làm" <{SMTP_USER}>'
        msg["To"] = customer_email
        msg["Reply-To"] = SMTP_USER
        msg["Date"] = email.utils.formatdate(localtime=True)
        msg["Message-ID"] = email.utils.make_msgid(domain="gmail.com")
        msg.attach(MIMEText(plain_text, "plain", "utf-8"))
        msg.attach(MIMEText(html_content, "html", "utf-8"))

        server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15)
        server.login(SMTP_USER, SMTP_PASS)
        server.sendmail(SMTP_USER, [customer_email], msg.as_string())
        server.quit()
        print(f"[Email] Gửi email thành công tới {customer_email} cho file {product_name} (đơn #{order_id})")
        return True
    except Exception as e:
        print(f"[Email] Lỗi gửi email cho file {product_name} đơn #{order_id} ({customer_email}): {e}")
        return False


def send_retention_voucher_email(customer_email, customer_name, order_id, order_data=None):
    """
    EMAIL 3 ĐỘC LẬP: Thư cảm ơn và quà tặng đồng hành (Chăm sóc & hỗ trợ công việc sau 30-60 phút).
    - Tiêu đề: Thư cảm ơn và quà tặng đồng hành gửi bạn [Tên khách] - File Đi Làm
    - Tông giọng: Tự nhiên, chân thành như một người đồng nghiệp/sáng lập gửi hỗ trợ công việc.
    - Tránh các từ ngữ kích hoạt bộ lọc quảng cáo (Voucher, giảm %, khuyến mãi sốc, giá gốc, giá niêm yết).
    - Đặc quyền: Tài trợ 40% chi phí khi cần thêm giải pháp đồng hành (quy tắc trần 20.000đ áp dụng ở backend/checkout).
    """
    if not customer_email or "@" not in customer_email:
        return False

    try:
        order_data = order_data or {}
        # Lấy danh sách ID các file khách vừa mua
        purchased_ids = set()
        combo_items = extract_combo_items(order_data)
        for ci in (combo_items or []):
            cid = ci.get("product_id") or ci.get("id")
            if cid:
                purchased_ids.add(str(cid))
        single_pid = order_data.get("product_id")
        if single_pid:
            purchased_ids.add(str(single_pid))

        CATALOG_PRODS = [
            {"id": "PRD-662235", "name": "Quản Lý Kho & Nhập Xuất Tồn", "type": "Web App (Apps Script)", "price": 49000, "original_price": 129000, "sales": 23},
            {"id": "PRD-818270", "name": "Quản Lý Bán Hàng Online", "type": "Google Sheets", "price": 39000, "original_price": 99000, "sales": 67},
            {"id": "PRD-791771", "name": "Tính Giá Vốn F&B", "type": "Web App (Apps Script)", "price": 39000, "original_price": 89000, "sales": 8},
            {"id": "PRD-801788", "name": "Quản Lý Nhà Trọ", "type": "Web App (Apps Script)", "price": 79000, "original_price": 299000, "sales": 1},
            {"id": "PRD-506079", "name": "Quản Lý Tiến Độ Dự Án & Công Việc Đội Nhóm", "type": "Web App (Apps Script)", "price": 69000, "original_price": 149000, "sales": 0},
            {"id": "PRD-262098", "name": "Quản Lý Công Việc & Thói Quen", "type": "Google Sheets", "price": 29000, "original_price": 109000, "sales": 0}
        ]

        available_prods = [p for p in CATALOG_PRODS if p["id"] not in purchased_ids]
        available_prods.sort(key=lambda x: x.get("sales", 0), reverse=True)
        suggested_prods = available_prods[:2]

        raw_name = str(customer_name or "").strip()
        clean_name = "" if raw_name.lower() in ("khách hàng", "quý khách") else raw_name
        safe_name_html = escape(clean_name) if clean_name else "bạn"
        if not clean_name:
            subject_name_part = "bạn"
        elif clean_name.lower().startswith("bạn "):
            subject_name_part = clean_name
        else:
            subject_name_part = f"bạn {clean_name}"
        raw_phone = str(order_data.get("customer_phone") or "").strip()
        clean_phone = normalize_vietnam_phone(raw_phone) or raw_phone

        q_name = urllib.parse.quote(clean_name)
        q_email = urllib.parse.quote(str(customer_email or "").strip())
        q_phone = urllib.parse.quote(clean_phone)
        user_params = f"name={q_name}&email={q_email}&phone={q_phone}&coupon=MEMBER40"

        cards_html = []
        for sp in suggested_prods:
            p_name = sp["name"]
            p_type = sp["type"]
            p_id = sp["id"]
            p_price = sp["price"]
            p_orig = sp.get("original_price") or (p_price * 2)
            discount_val = (p_price * 40 + 50) // 100
            member_price = p_price - discount_val
            total_savings = p_orig - member_price
            orig_fmt = f"{p_orig:,}".replace(",", ".") + " đ"
            price_fmt = f"{p_price:,}".replace(",", ".") + " đ"
            member_fmt = f"{member_price:,}".replace(",", ".") + " đ"
            saved_fmt = f"{total_savings:,}".replace(",", ".") + " đ"

            direct_buy_url = f"https://filedilam.web.app/?add={p_id}&{user_params}"

            cards_html.append(f"""
            <!-- Thẻ sản phẩm tối giản chuẩn Fintech: 1 dòng giá gọn + 1 nút CTA -->
            <div style="background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; margin-bottom: 12px; text-align: left;">
              <div style="font-size: 14.5px; font-weight: 700; color: #0f172a; line-height: 1.35; margin-bottom: 2px;">
                {escape(p_name)}
              </div>
              <div style="font-size: 12px; color: #059669; font-weight: 500; margin-bottom: 10px;">
                &bull; {escape(p_type)}
              </div>

              <div style="margin-bottom: 12px; line-height: 1.4;">
                <span style="font-size: 17px; font-weight: 700; color: #059669; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">{member_fmt}</span>
                <span style="font-size: 13px; color: #94a3b8; text-decoration: line-through; margin-left: 6px;">{price_fmt}</span>
                <span style="font-size: 12px; color: #059669; font-weight: 600; margin-left: 6px;">&bull; Ưu đãi 40%</span>
              </div>

              <div>
                <a href="{direct_buy_url}" target="_blank" rel="noopener noreferrer" style="display: block; text-align: center; background-color: #059669; color: #ffffff; text-decoration: none; font-size: 13.5px; font-weight: 700; padding: 10px 14px; border-radius: 6px; letter-spacing: 0.1px;">
                  Nhận ưu đãi ngay &rarr;
                </a>
              </div>
            </div>
            """)
        suggested_box_html = "".join(cards_html)
        explore_all_url = f"https://filedilam.web.app/?{user_params}"

        html_content = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Thư cảm ơn và quà tặng đồng hành gửi {escape(subject_name_part)} - File Đi Làm</title>
</head>
<body style="margin: 0; padding: 32px 16px; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #0f172a; line-height: 1.6; -webkit-font-smoothing: antialiased;">
  <div style="max-width: 580px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
    
    <!-- Header: Thanh lịch kèm Logo chính thức -->
    <div style="padding: 18px 18px 14px 18px; border-bottom: 1px solid #f1f5f9;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="width: 44px; vertical-align: middle;">
            <img src="https://filedilam.web.app/assets/logo.jpg" alt="Logo File Đi Làm" style="width: 42px; height: 42px; border-radius: 8px; display: block; border: 1px solid #e2e8f0;" />
          </td>
          <td style="padding-left: 12px; vertical-align: middle;">
            <div style="font-size: 17px; font-weight: 700; color: #0f172a; letter-spacing: -0.3px; line-height: 1.2;">File Đi Làm</div>
            <div style="font-size: 13px; color: #64748b; margin-top: 2px;">Thư cảm ơn &amp; Đồng hành cùng công việc của bạn</div>
          </td>
        </tr>
      </table>
    </div>

    <!-- Body Content -->
    <div style="padding: 28px 32px 32px 32px;">
      <p style="font-size: 15px; margin: 0 0 14px 0; color: #334155;">
        Chào <strong>{safe_name_html}</strong>,
      </p>
      <p style="font-size: 14px; margin: 0 0 14px 0; color: #334155; line-height: 1.65;">
        Mình là Cẩm từ đội ngũ <strong>File Đi Làm</strong>. Trước hết, mình xin gửi lời cảm ơn chân thành vì bạn đã tin tưởng lựa chọn giải pháp từ hệ thống.
      </p>
      <p style="font-size: 14px; margin: 0 0 20px 0; color: #475569; line-height: 1.65;">
        Không biết là bạn đã kịp mở file và bắt đầu thao tác thử chưa? Trong quá trình nhập liệu hoặc vận hành thực tế, nếu gặp bất kỳ vướng mắc nào về cách dùng hoặc cần điều chỉnh thêm theo thói quen làm việc, bạn cứ nhắn tin Zalo cho mình bất cứ lúc nào qua số <strong>0938 134 576</strong> nhé. Đội ngũ luôn sẵn sàng hỗ trợ bạn.
      </p>

      <!-- Khối Quà Tặng Đồng Hành (Phẳng, không đóng khung bọc ngoài) -->
      <div style="margin: 24px 0 20px 0; padding-top: 20px; border-top: 1px solid #e2e8f0;">
        <div style="font-size: 14.5px; font-weight: 700; color: #0f172a; margin-bottom: 6px; letter-spacing: -0.2px;">
          ĐẶC QUYỀN ĐỒNG HÀNH CÙNG BẠN
        </div>
        <p style="font-size: 13.5px; color: #475569; line-height: 1.65; margin: 0 0 12px 0;">
          Để đồng hành lâu dài cùng công việc của bạn, hệ thống đã kích hoạt sẵn <strong>Đặc quyền tài trợ 40% chi phí khi cần thêm giải pháp đồng hành</strong>.
        </p>
        <div style="font-size: 13.5px; color: #334155; margin-bottom: 14px;">
          Mã đặc quyền của bạn: <span style="font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 14.5px; font-weight: 700; color: #059669; background: #ecfdf5; padding: 3px 8px; border-radius: 4px; border: 1px solid #a7f3d0;">MEMBER40</span>
        </div>

        <div style="font-size: 12.5px; font-weight: 700; color: #475569; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.3px;">
          2 giải pháp bổ trợ thường được dùng kèm hiệu quả nhất:
        </div>
        {suggested_box_html}

        <div style="text-align: center; margin-top: 14px;">
          <a href="{explore_all_url}" target="_blank" rel="noopener noreferrer" style="font-size: 13px; color: #059669; font-weight: 600; text-decoration: underline;">
            Khám phá thêm các giải pháp khác (Đã kích hoạt sẵn MEMBER40) &rarr;
          </a>
        </div>
      </div>

      <!-- Lời kết chân thành -->
      <div style="margin-top: 24px; padding-top: 18px; border-top: 1px solid #f1f5f9; font-size: 13.5px; color: #64748b; line-height: 1.65;">
        Chúc công việc của bạn luôn trôi chảy và đạt hiệu suất cao nhất mỗi ngày!<br><br>
        Thân mến,<br>
        <strong style="color: #0f172a;">Kiến Cẩm &amp; Đội ngũ File Đi Làm</strong><br>
        <span style="font-size: 12.5px; color: #94a3b8;">Hotline / Zalo hỗ trợ: 0938 134 576</span>
      </div>
    </div>

    <!-- Footer phẳng, tối giản -->
    <div style="padding: 16px 32px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; font-size: 12px; color: #94a3b8; text-align: center; line-height: 1.5;">
      File Đi Làm &middot; Hệ thống quản lý và tự động hoá quy trình trên Google Sheets<br>
      Website: <a href="https://filedilam.web.app" target="_blank" style="color: #64748b; text-decoration: underline;">filedilam.web.app</a>
    </div>
  </div>
</body>
</html>"""

        plain_text = f"""Chào {clean_name or 'bạn'},

Mình là Cẩm từ đội ngũ File Đi Làm. Cảm ơn bạn rất nhiều vì đã tin tưởng lựa chọn giải pháp từ hệ thống!

Không biết bạn đã kịp mở file thao tác thử chưa? Nếu có bất kỳ câu hỏi nào trong quá trình sử dụng, bạn cứ nhắn tin cho mình qua Zalo số 0938 134 576 nhé.

Để đồng hành lâu dài cùng bạn, hệ thống đã kích hoạt sẵn Đặc quyền tài trợ 40% chi phí khi cần thêm giải pháp đồng hành:
Mã đặc quyền: MEMBER40

Bạn có thể tham khảo thêm tại:
{explore_all_url}

Chúc công việc của bạn luôn trôi chảy và hiệu quả!
Thân mến,
Kiến Cẩm - File Đi Làm
Hotline/Zalo: 0938 134 576
"""

        msg = MIMEMultipart("alternative")
        msg["Subject"] = f"Thư cảm ơn và quà tặng đồng hành gửi {subject_name_part} - File Đi Làm"
        msg["From"] = f'"File Đi Làm" <{SMTP_USER}>'
        msg["To"] = customer_email
        msg["Reply-To"] = SMTP_USER
        msg["Date"] = email.utils.formatdate(localtime=True)
        msg["Message-ID"] = email.utils.make_msgid(domain="gmail.com")
        msg.attach(MIMEText(plain_text, "plain", "utf-8"))
        msg.attach(MIMEText(html_content, "html", "utf-8"))

        server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15)
        server.login(SMTP_USER, SMTP_PASS)
        server.sendmail(SMTP_USER, [customer_email], msg.as_string())
        server.quit()
        print(f"[Email] Đã gửi thư cảm ơn & quà tặng đồng hành tới {customer_email}")
        return True
    except Exception as e:
        print(f"[Email] Lỗi gửi thư cảm ơn tới {customer_email}: {e}")
        return False

def format_vnd_email(val):
    try:
        num = int(round(float(val or 0)))
        return f"{num:,}".replace(",", ".") + " đ"
    except Exception:
        return "0 đ"

def send_order_invoice_email(customer_email, customer_name, order_id, order_data):
    """
    Gửi đúng 1 email Hóa đơn thanh toán tổng đơn hàng cho khách hàng:
    - Hiển thị danh sách sản phẩm, giá từng món, giảm giá (nếu có) và Tổng thanh toán.
    - Giải thích rõ các email hướng dẫn + link nhận từng file sẽ được gửi tách riêng ngay sau đó.
    """
    if not customer_email or "@" not in customer_email:
        return False

    try:
        order_data = order_data or {}
        now_vn = datetime.now(timezone(timedelta(hours=7))).strftime("%d/%m/%Y %H:%M")

        raw_items = order_data.get("items")
        line_items = []
        if isinstance(raw_items, list) and len(raw_items) > 0:
            for it in raw_items:
                if not isinstance(it, dict):
                    continue
                it_name = str(it.get("product_name") or it.get("name") or it.get("title") or "Sản phẩm File Đi Làm")
                qty = int(it.get("quantity") or it.get("qty") or 1)
                unit_price = float(it.get("price") or it.get("unit_price") or 0)
                line_total = float(it.get("total_price") or (unit_price * qty))
                line_items.append({
                    "name": it_name,
                    "qty": qty,
                    "total": line_total
                })

        if not line_items:
            fallback_price = float(order_data.get("original_amount") or order_data.get("amount") or order_data.get("total_amount") or 0)
            line_items.append({
                "name": str(order_data.get("product_name") or "Gói sản phẩm File Đi Làm"),
                "qty": 1,
                "total": fallback_price
            })

        subtotal = sum(x["total"] for x in line_items)
        final_amount = float(order_data.get("amount") or order_data.get("total_amount") or subtotal)
        discount_amount = float(order_data.get("discount_amount") or max(0.0, subtotal - final_amount))
        coupon_code = str(order_data.get("coupon_code") or "").strip()

        rows_html = ""
        rows_plain = ""
        for idx, x in enumerate(line_items, 1):
            rows_html += f"""
            <tr>
              <td style="padding: 10px 8px; border-bottom: 1px solid #f1f5f9; color: #0f172a; font-size: 13.5px; line-height: 1.45;">
                {idx}. {escape(x['name'])}
              </td>
              <td style="padding: 10px 8px; border-bottom: 1px solid #f1f5f9; color: #475569; font-size: 13.5px; text-align: center; white-space: nowrap;">
                {x['qty']}
              </td>
              <td style="padding: 10px 8px; border-bottom: 1px solid #f1f5f9; color: #0f172a; font-weight: 600; font-size: 13.5px; text-align: right; white-space: nowrap;">
                {format_vnd_email(x['total'])}
              </td>
            </tr>"""
            rows_plain += f"  {idx}. {x['name']} (SL: {x['qty']}) - {format_vnd_email(x['total'])}\n"

        discount_row_html = ""
        if discount_amount > 0:
            code_label = f" ({escape(coupon_code)})" if coupon_code else ""
            discount_row_html = f"""
            <tr>
              <td colspan="2" style="padding: 8px 8px; color: #64748b; font-size: 13px; text-align: right;">Giảm giá{code_label}:</td>
              <td style="padding: 8px 8px; color: #059669; font-weight: 600; font-size: 13px; text-align: right; white-space: nowrap;">-{format_vnd_email(discount_amount)}</td>
            </tr>"""

        greet_name = resolve_customer_greeting_name(customer_name, "bạn")
        cust_display = escape(greet_name)
        order_id_esc = escape(str(order_id or ""))
        raw_phone_inv = str(order_data.get("customer_phone") or "").strip()
        clean_phone_inv = normalize_vietnam_phone(raw_phone_inv) or raw_phone_inv
        q_email_inv = urllib.parse.quote(str(customer_email or "").strip())
        q_phone_inv = urllib.parse.quote(clean_phone_inv)
        member_explore_url = f"https://filedilam.web.app/?email={q_email_inv}&phone={q_phone_inv}&coupon=MEMBER40"

        html_content = f"""<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin: 0; padding: 16px 8px; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #0f172a; line-height: 1.6; -webkit-font-smoothing: antialiased;">
  <div style="max-width: 580px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">

    <!-- Header chuẩn Fintech đồng bộ kèm Logo chính thức -->
    <div style="padding: 24px 32px 20px 32px; border-bottom: 1px solid #f1f5f9;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="width: 44px; vertical-align: middle;">
            <img src="https://filedilam.web.app/assets/logo.jpg" alt="Logo File Đi Làm" style="width: 42px; height: 42px; border-radius: 8px; display: block; border: 1px solid #e2e8f0;" />
          </td>
          <td style="padding-left: 12px; vertical-align: middle;">
            <div style="font-size: 17px; font-weight: 700; color: #0f172a; letter-spacing: -0.3px; line-height: 1.2;">File Đi Làm</div>
            <div style="font-size: 13px; color: #64748b; margin-top: 2px;">Hóa đơn thanh toán đơn hàng</div>
          </td>
        </tr>
      </table>
    </div>

    <!-- Body phẳng, tối giản, không bọc card thừa -->
    <div style="padding: 24px 32px 28px 32px;">
      <p style="margin: 0 0 18px; font-size: 14.5px; color: #334155; line-height: 1.6;">
        Xin chào <strong>{cust_display}</strong>,<br>
        Cảm ơn bạn đã tin tưởng sử dụng giải pháp từ File Đi Làm. Hệ thống xác nhận đơn hàng của bạn đã thanh toán thành công.
      </p>

      <!-- Đặc quyền thành viên MEMBER40 dạng phiếu coupon căn giữa ngay đầu thư -->
      <div style="margin: 0 0 24px 0; padding: 18px 16px; background-color: #f0fdf4; border: 1.5px dashed #10b981; border-radius: 10px; text-align: center;">
        <div style="font-size: 12px; font-weight: 700; color: #065f46; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 10px;">
          Quà tặng Thành viên &bull; Tài trợ 40% khi mua thêm file khác
        </div>
        <div style="margin: 0 auto 10px auto;">
          <span style="display: inline-block; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 24px; font-weight: 800; letter-spacing: 3px; color: #059669; background: #ffffff; padding: 10px 24px; border-radius: 8px; border: 1.5px dashed #059669; line-height: 1.2;">MEMBER40</span>
        </div>
        <div style="font-size: 12.5px; color: #475569; line-height: 1.5; margin-bottom: 14px;">
          Đã mở khóa sẵn cho tài khoản của bạn khi cần bổ sung công cụ quản lý khác
        </div>
        <a href="{member_explore_url}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #059669; color: #ffffff; text-decoration: none; font-size: 13.5px; font-weight: 700; padding: 10px 20px; border-radius: 8px;">
          Xem kho file ưu đãi -40% &rarr;
        </a>
      </div>

      <!-- Bảng thông tin đơn hàng phẳng -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 13.5px;">
        <tbody>
          <tr>
            <td style="padding: 8px 0; color: #64748b; width: 130px; border-bottom: 1px solid #f1f5f9;">Mã đơn hàng:</td>
            <td style="padding: 8px 0; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-weight: 600; color: #0f172a; border-bottom: 1px solid #f1f5f9;">#{order_id_esc}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b; border-bottom: 1px solid #f1f5f9;">Thời gian:</td>
            <td style="padding: 8px 0; color: #0f172a; border-bottom: 1px solid #f1f5f9;">{now_vn}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b; border-bottom: 1px solid #f1f5f9;">Email nhận file:</td>
            <td style="padding: 8px 0; color: #0f172a; border-bottom: 1px solid #f1f5f9;">{escape(str(customer_email))}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b; border-bottom: 1px solid #f1f5f9;">Trạng thái:</td>
            <td style="padding: 8px 0; font-weight: 600; color: #059669; border-bottom: 1px solid #f1f5f9;">&#9679; Đã thanh toán</td>
          </tr>
        </tbody>
      </table>

      <!-- Bảng chi tiết sản phẩm phẳng -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 22px;">
        <thead>
          <tr>
            <th style="padding: 8px 0; border-bottom: 1.5px solid #e2e8f0; text-align: left; font-size: 11.5px; color: #64748b; text-transform: uppercase; letter-spacing: 0.4px;">Sản phẩm</th>
            <th style="padding: 8px 8px; border-bottom: 1.5px solid #e2e8f0; text-align: center; font-size: 11.5px; color: #64748b; text-transform: uppercase; letter-spacing: 0.4px;">SL</th>
            <th style="padding: 8px 0; border-bottom: 1.5px solid #e2e8f0; text-align: right; font-size: 11.5px; color: #64748b; text-transform: uppercase; letter-spacing: 0.4px;">Thành tiền</th>
          </tr>
        </thead>
        <tbody>
          {rows_html}
          <tr>
            <td colspan="2" style="padding: 12px 8px 4px 0; color: #64748b; font-size: 13px; text-align: right;">Tạm tính:</td>
            <td style="padding: 12px 0 4px 0; color: #334155; font-size: 13px; text-align: right; white-space: nowrap;">{format_vnd_email(subtotal)}</td>
          </tr>
          {discount_row_html}
          <tr>
            <td colspan="2" style="padding: 10px 8px 0 0; border-top: 1.5px solid #e2e8f0; color: #0f172a; font-weight: 700; font-size: 14.5px; text-align: right;">Tổng thanh toán:</td>
            <td style="padding: 10px 0 0 0; border-top: 1.5px solid #e2e8f0; color: #059669; font-weight: 700; font-size: 16px; text-align: right; white-space: nowrap;">{format_vnd_email(final_amount)}</td>
          </tr>
        </tbody>
      </table>

      <!-- Ghi chú cách nhận file phẳng, không đóng khung bọc ngoài -->
      <div style="margin-top: 20px; padding-top: 18px; border-top: 1px solid #e2e8f0; font-size: 13.5px; color: #334155; line-height: 1.6;">
        <strong style="color: #0f172a;">Cách nhận file:</strong> Các sản phẩm trong đơn hàng này được hệ thống gom theo từng nhóm hướng dẫn (<strong>Google Sheets</strong> / <strong>Web App Apps Script</strong>) kèm nút tạo bản sao và hướng dẫn chi tiết, gửi ngay sau email này để bạn dễ tìm kiếm và lưu trữ.
      </div>

      <div style="margin-top: 18px; padding-top: 16px; border-top: 1px solid #f1f5f9; font-size: 13px; color: #64748b; line-height: 1.5;">
        Nếu cần hỗ trợ kỹ thuật hoặc xuất chứng từ, bạn vui lòng liên hệ Zalo/Hotline: <strong style="color: #0f172a;">0938 134 576</strong> (làm việc cả Thứ 7 và Chủ Nhật).
      </div>
    </div>

    <!-- Footer phẳng, tối giản -->
    <div style="padding: 14px 18px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; font-size: 12px; color: #94a3b8; text-align: center; line-height: 1.5;">
      File Đi Làm &middot; Hệ thống quản lý và tự động hoá quy trình trên Google Sheets<br>
      Website: <a href="https://filedilam.web.app" target="_blank" style="color: #64748b; text-decoration: underline;">filedilam.web.app</a>
    </div>
  </div>
</body>
</html>"""

        plain_text = (
            f"Xin chào {greet_name},\n\n"
            f"Hệ thống File Đi Làm xác nhận đơn hàng #{order_id} đã thanh toán thành công.\n\n"
            f"Quà tặng Thành viên: Tài trợ 40% khi mua thêm file khác (Mã: MEMBER40).\n"
            f"Bấm link để tự động áp dụng ưu đãi -40%: {member_explore_url}\n\n"
            f"Chi tiết sản phẩm:\n{rows_plain}"
            f"Tổng thanh toán: {format_vnd_email(final_amount)}\n\n"
            f"Mỗi nhóm sản phẩm đã được gửi kèm hướng dẫn và link tạo bản sao trong email bàn giao ngay sau email này.\n"
            f"Hỗ trợ Zalo/Hotline: 0938 134 576."
        )

        test_prefix = "[TEST] " if is_internal_test_order(customer_email, customer_name, order_data=order_data) else ""
        msg = MIMEMultipart("alternative")
        msg["Subject"] = f"{test_prefix}[File Đi Làm] Hóa đơn đã thanh toán #{order_id} ({format_vnd_email(final_amount)})"
        msg["From"] = f"File Đi Làm <{SMTP_USER}>"
        msg["To"] = customer_email
        msg["Reply-To"] = SMTP_USER
        msg["Date"] = email.utils.formatdate(localtime=True)
        msg["Message-ID"] = email.utils.make_msgid(domain="gmail.com")
        msg.attach(MIMEText(plain_text, "plain", "utf-8"))
        msg.attach(MIMEText(html_content, "html", "utf-8"))

        server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15)
        server.login(SMTP_USER, SMTP_PASS)
        server.sendmail(SMTP_USER, customer_email, msg.as_string())
        server.quit()
        print(f"[Email] Đã gửi hóa đơn tổng đơn #{order_id} tới {customer_email}")
        return True
    except Exception as e:
        print(f"[Email] Lỗi gửi hóa đơn tổng đơn #{order_id}: {e}")
        return False


def send_webapp_activation_email(customer_email, customer_name, order_id, webapp_items, order_data=None):
    """Gửi email xác nhận thanh toán & hướng dẫn kích hoạt gói Web App SaaS (tách biệt hoàn toàn với Google Sheets)."""
    if not customer_email or "@" not in customer_email or not webapp_items:
        return False
    try:
        order_data = order_data or {}
        cust_name = escape(customer_name or "Quý khách")
        safe_order_id = escape(str(order_id or ""))
        safe_email = escape(str(customer_email or ""))
        paid_amount = int(order_data.get("amount") or 0)
        amount_str = f"{paid_amount:,}đ".replace(",", ".") if paid_amount > 0 else "0đ"
        ind_code = str(order_data.get("webapp_industry") or (webapp_items[0].get("webapp_industry") if webapp_items else "") or "ecom").strip().lower()
        ind_labels = {
            "ecom": "Bán hàng Online & Sàn TMĐT",
            "retail_fnb": "Bán lẻ & F&B",
            "fashion": "Thời trang & Mỹ phẩm",
            "grocery": "Tạp hóa & Siêu thị mini",
            "spa_salon": "Spa / Tiệm tóc / Nail",
            "rental": "Nhà trọ & Phòng cho thuê",
            "garage": "Gara & Sửa xe",
            "wedding": "Cưới hỏi & Studio",
            "construction": "Xây dựng & Vật tư",
            "interior": "Nội thất & Thi công",
            "transport": "Vận tải & Chành xe",
        }
        ind_label = ind_labels.get(ind_code, "Đa ngành nghề")
        target_app_url = f"https://filedilam.web.app/?industry={ind_code}" if ind_code and ind_code != "all_industries" else "https://filedilam.web.app/"

        cards_html = []
        plain_parts = []
        primary_tier = "PRO"
        for it in webapp_items:
            p_name = escape(str(it.get("product_name") or order_data.get("product_name") or "Gói Web App File Đi Làm"))
            tier = str(it.get("webapp_tier") or it.get("tier") or order_data.get("webapp_tier") or "go").upper()
            primary_tier = tier
            cycle = str(it.get("webapp_billing_cycle") or order_data.get("webapp_billing_cycle") or "monthly").lower()
            cycle_label = "1 Năm (Tiết kiệm 2 tháng)" if cycle == "yearly" else "1 Tháng"
            ver_label = escape(str(it.get("webapp_version") or order_data.get("webapp_version") or "v1.2.0"))
            cards_html.append(f"""
            <div style="margin: 18px 0; padding: 20px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px;">
              <div style="font-size: 12px; font-weight: 700; color: #059669; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 6px;">
                Đã kích hoạt thành công &bull; Gói {escape(tier)}
              </div>
              <div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 12px;">{p_name}</div>
              <table style="width: 100%; border-collapse: collapse; font-size: 13.5px; color: #334155;">
                <tr><td style="padding: 5px 0; color: #64748b;">Tài khoản Gmail kích hoạt</td><td style="padding: 5px 0; text-align: right; font-weight: 600; color: #0f172a;">{safe_email}</td></tr>
                <tr><td style="padding: 5px 0; color: #64748b;">Ngành áp dụng</td><td style="padding: 5px 0; text-align: right; font-weight: 600; color: #0f172a;">{escape(ind_label)}</td></tr>
                <tr><td style="padding: 5px 0; color: #64748b;">Chu kỳ &amp; Phiên bản</td><td style="padding: 5px 0; text-align: right; font-weight: 600; color: #0f172a;">{escape(cycle_label)} &bull; {ver_label}</td></tr>
                <tr><td style="padding: 5px 0; color: #64748b;">Số tiền đã thanh toán</td><td style="padding: 5px 0; text-align: right; font-weight: 700; color: #059669;">{amount_str}</td></tr>
              </table>
              <div style="margin-top: 18px; text-align: center;">
                <a href="{escape(target_app_url)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background: #059669; color: #ffffff; text-decoration: none; font-size: 14.5px; font-weight: 700; padding: 12px 26px; border-radius: 10px;">
                  Mở Phần Mềm Làm Việc Ngay &rarr;
                </a>
              </div>
            </div>
            """)
            plain_parts.append(f"- {p_name} (Gói {tier} • {cycle_label} • {amount_str}): {target_app_url}")

        subject = f"[FILE ĐI LÀM] Kích hoạt thành công Gói {primary_tier} — Đơn #{safe_order_id}"
        html_body = f"""
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; line-height: 1.6; padding: 16px;">
          <h2 style="color: #059669; margin: 0 0 8px; font-size: 20px;">Chào mừng {cust_name}! Gói Web App đã sẵn sàng</h2>
          <p style="margin: 0 0 14px; font-size: 14px; color: #334155;">Đơn hàng <strong>#{safe_order_id}</strong> đã được xác nhận thanh toán tự động. Tài khoản <strong>{safe_email}</strong> của bạn đã được mở khóa đầy đủ hạn mức gói mới.</p>
          {''.join(cards_html)}
          <div style="margin: 18px 0; padding: 16px 18px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
            <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-bottom: 8px;">Bắt đầu sử dụng nhanh trong 2 phút</div>
            <ol style="margin: 0; padding-left: 18px; font-size: 13.5px; color: #334155;">
              <li style="margin-bottom: 6px;">Bấm nút <strong>Mở Phần Mềm Làm Việc Ngay</strong> ở trên và đăng nhập đúng bằng Gmail <strong>{safe_email}</strong>.</li>
              <li style="margin-bottom: 6px;">Vào mục <strong>Cài đặt</strong> để điền tên cửa hàng, tài khoản ngân hàng VietQR và xóa dữ liệu mẫu khi sẵn sàng chạy thật.</li>
              <li>Nếu dùng gói Go/Plus/Pro, bạn có thể thêm Gmail nhân viên &amp; phân quyền ngay trong mục <strong>Nhân sự</strong>.</li>
            </ol>
          </div>
          <p style="font-size: 13px; color: #64748b; margin-top: 16px;">Cần hỗ trợ thiết lập 1-1, liên hệ Hotline / Zalo: <strong style="color: #0f172a;">0938.134.576</strong>.</p>
        </div>
        """
        plain_body = f"Chao {customer_name or 'Quy khach'}, don hang #{order_id} da kich hoat thanh cong:\n" + "\n".join(plain_parts) + "\nHo tro Zalo/Hotline: 0938.134.576"
        return _send_smtp_html_email(customer_email, subject, html_body, plain_body)
    except Exception as exc:
        print(f"[Email WebApp] Lỗi gửi email kích hoạt: {exc}")
        return False


def send_order_success_email(customer_email, customer_name, order_id, order_data):
    """
    Xử lý gửi email bàn giao đơn hàng thành công:
    - Nếu đơn chỉ gồm Web App SaaS: gửi 1 email Kích hoạt & Hóa đơn Web App sạch (không kèm mã giảm giá Google Sheets).
    - Nếu đơn có Google Sheets / Apps Script: gửi Hóa đơn tổng + email bàn giao file /copy.
    """
    if not customer_email or "@" not in customer_email:
        print(f"[Email] Bỏ qua gửi email do địa chỉ không hợp lệ: {customer_email}")
        return False

    order_data = order_data or {}
    combo_items = extract_combo_items(order_data)

    if not combo_items:
        combo_items = [{
            "product_name": order_data.get("product_name") or "File Quản Lý Google Sheets",
            "product_file_url": order_data.get("product_file_url") or "https://filedilam.web.app",
            "product_type": order_data.get("product_type") or "google_sheets",
            "product_id": order_data.get("product_id") or "",
            "webapp_app_id": order_data.get("webapp_app_id") or "",
            "webapp_tier": order_data.get("webapp_tier") or "",
            "webapp_billing_cycle": order_data.get("webapp_billing_cycle") or "",
            "webapp_industry": order_data.get("webapp_industry") or "",
            "webapp_version": order_data.get("webapp_version") or "",
            "webapp_url": order_data.get("webapp_url") or "",
        }]

    webapp_items = []
    appscript_items = []
    sheets_items = []
    for item in combo_items:
        p_name = item.get("product_name") or order_data.get("product_name") or ""
        ptype = normalize_product_type(item.get("product_type") or item.get("type"), p_name)
        if ptype == "web_app":
            webapp_items.append(item)
        elif ptype == "apps_script":
            appscript_items.append(item)
        else:
            sheets_items.append(item)

    if sheets_items or appscript_items:
        send_order_invoice_email(customer_email, customer_name, order_id, order_data)

    all_success = True
    if webapp_items:
        print(f"[Email] Đơn #{order_id}: Gửi email kích hoạt {len(webapp_items)} Web App.")
        if not send_webapp_activation_email(customer_email, customer_name, order_id, webapp_items, order_data):
            all_success = False

    if sheets_items:
        print(f"[Email] Đơn #{order_id}: Gửi 1 email gom {len(sheets_items)} file Google Sheets/Docs.")
        if not send_single_delivery_email(
            customer_email=customer_email,
            customer_name=customer_name,
            order_id=order_id,
            file_item=sheets_items,
            order_data=order_data
        ):
            all_success = False

    if appscript_items:
        print(f"[Email] Đơn #{order_id}: Gửi 1 email gom {len(appscript_items)} file Web App Apps Script.")
        if not send_single_delivery_email(
            customer_email=customer_email,
            customer_name=customer_name,
            order_id=order_id,
            file_item=appscript_items,
            order_data=order_data
        ):
            all_success = False

    return all_success

def send_admin_new_order_notification(order_id, order_data):
    """
    Gửi thông báo có đơn hàng mới từ kiencam.work@gmail.com đến huynhkiencam151102@gmail.com
    giúp Admin nắm bắt ngay đơn hàng mới tạo trên hệ thống, kèm link Zalo 1 chạm.
    """
    try:
        cust_name = order_data.get("customer_name") or "Khách hàng"
        cust_email = order_data.get("customer_email") or "Chưa cung cấp"
        cust_phone = order_data.get("customer_phone") or "Chưa cung cấp"
        admin_cust_label = resolve_customer_greeting_name(cust_name, cust_email if "@" in cust_email else "Khách hàng")
        clean_phone = normalize_vietnam_phone(cust_phone)
        zalo_link = get_zalo_link(cust_phone)
        amount = int(order_data.get("amount") or 0)
        amount_fmt = f"{amount:,}".replace(",", ".") + " đ"
        product_name = order_data.get("product_name") or "Sản phẩm File Đi Làm"
        package_name = order_data.get("package_name") or "Bản Tự Dùng"
        status = order_data.get("status") or "PENDING"
        status_label = "Đã thanh toán (PAID)" if status == "PAID" else "Chờ thanh toán (PENDING)"

        items = order_data.get("items") or []
        items_detail = ""
        if isinstance(items, list) and len(items) > 0:
            item_rows = []
            for idx, it in enumerate(items, 1):
                i_name = escape(str(it.get("product_name") or it.get("name") or "File"))
                i_price = f"{int(it.get('price') or 0):,}".replace(",", ".") + " đ"
                item_rows.append(f"<tr><td style='padding:6px 10px; border-bottom:1px solid #f1f5f9; font-size:13px; color:#334155;'>{idx}. {i_name}</td><td style='padding:6px 10px; border-bottom:1px solid #f1f5f9; font-size:13px; text-align:right; font-weight:600; color:#0f172a;'>{i_price}</td></tr>")
            items_detail = f"""
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:10px; background:#f8fafc; border-radius:8px; border:1px solid #e2e8f0;">
              <tr><th align="left" style="padding:8px 10px; font-size:12px; color:#64748b; font-weight:600; border-bottom:1px solid #e2e8f0;">Chi tiết sản phẩm</th><th align="right" style="padding:8px 10px; font-size:12px; color:#64748b; font-weight:600; border-bottom:1px solid #e2e8f0;">Giá</th></tr>
              {''.join(item_rows)}
            </table>
            """

        phone_cell_html = f'<a href="tel:{escape(cust_phone)}" style="color:#059669; text-decoration:none;">{escape(cust_phone)}</a>'
        if zalo_link:
            phone_cell_html += f' <a href="{zalo_link}" target="_blank" rel="noopener noreferrer" style="margin-left: 8px; display: inline-block; background-color: #0068ff; color: #ffffff; text-decoration: none; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 4px; vertical-align: middle;">Chat Zalo</a>'

        zalo_cta_html = ""
        if zalo_link:
            zalo_cta_html = f"""
            <div style="margin: 18px 0; text-align: center;">
              <a href="{zalo_link}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #0068ff; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 700; padding: 10px 20px; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(0, 104, 255, 0.3);">
                Mở Chat Zalo Với Khách ({cust_phone})
              </a>
            </div>
            """

        html_content = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Đơn hàng mới #{order_id}</title>
</head>
<body style="margin: 0; padding: 16px 8px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; line-height: 1.5;">
  <div style="max-width: 520px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
    <div style="height: 4px; background: #059669;"></div>
    <div style="padding: 24px;">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px;">
        <span style="font-size: 13px; font-weight: 700; color: #059669; text-transform: uppercase; letter-spacing: 0.5px;">File Đi Làm &bull; Thông báo đơn hàng</span>
        <span style="font-size: 12px; color: #64748b; font-family: monospace;">#{order_id}</span>
      </div>
      <h2 style="margin: 0 0 16px 0; font-size: 18px; font-weight: 700; color: #0f172a;">Có đơn hàng mới #{order_id}</h2>
      
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 16px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #64748b; width: 120px; border-bottom: 1px solid #f1f5f9;">Trạng thái:</td>
          <td style="padding: 8px 12px; font-size: 13px; font-weight: 600; color: {'#059669' if status == 'PAID' else '#d97706'}; border-bottom: 1px solid #f1f5f9;">{status_label}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Tổng tiền:</td>
          <td style="padding: 8px 12px; font-size: 14px; font-weight: 700; color: #059669; font-family: monospace; border-bottom: 1px solid #f1f5f9;">{amount_fmt}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Khách hàng:</td>
          <td style="padding: 8px 12px; font-size: 13px; font-weight: 600; color: #0f172a; border-bottom: 1px solid #f1f5f9;">{escape(cust_name)}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Email:</td>
          <td style="padding: 8px 12px; font-size: 13px; color: #0f172a; font-family: monospace; border-bottom: 1px solid #f1f5f9;">{escape(cust_email)}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Số điện thoại:</td>
          <td style="padding: 8px 12px; font-size: 13px; font-weight: 600; color: #0f172a; font-family: monospace; border-bottom: 1px solid #f1f5f9;">{phone_cell_html}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #64748b;">Sản phẩm:</td>
          <td style="padding: 8px 12px; font-size: 13px; color: #0f172a;">{escape(product_name)} ({escape(package_name)})</td>
        </tr>
      </table>

      {items_detail}

      {zalo_cta_html}

      <div style="margin-top: 20px; text-align: center;">
        <a href="https://filedilam.web.app/admin.html" target="_blank" style="display: inline-block; background-color: #059669; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 600; padding: 10px 20px; border-radius: 8px;">Mở Admin Dashboard</a>
      </div>
    </div>
  </div>
</body>
</html>"""

        zalo_plain = f" (Zalo: {zalo_link})" if zalo_link else ""
        plain_text = f"""[File Đi Làm] Có đơn hàng mới #{order_id}

- Trạng thái: {status_label}
- Tổng tiền: {amount_fmt}
- Khách hàng: {cust_name}
- Email: {cust_email}
- SĐT: {cust_phone}{zalo_plain}
- Sản phẩm: {product_name} ({package_name})
- Link Zalo 1 chạm: {zalo_link or 'Chưa có'}

Xem chi tiết tại: https://filedilam.web.app/admin.html
"""

        test_prefix = "[TEST] " if is_internal_test_order(cust_email, cust_name, cust_phone, order_data) else ""
        msg = MIMEMultipart("alternative")
        msg["Subject"] = f"{test_prefix}[ADMIN] [KHÁCH LÊN ĐƠN] #{order_id} • {amount_fmt} - {admin_cust_label} ({product_name[:30]})"
        msg["From"] = f'"File Đi Làm" <{SMTP_USER}>'
        msg["To"] = ADMIN_NOTIFICATION_EMAIL
        msg["Reply-To"] = cust_email if ("@" in cust_email and not cust_email.endswith("@khachhang.filedilam.vn")) else SMTP_USER
        msg["Date"] = email.utils.formatdate(localtime=True)
        msg["Message-ID"] = email.utils.make_msgid(domain="gmail.com")
        msg.attach(MIMEText(plain_text, "plain", "utf-8"))
        msg.attach(MIMEText(html_content, "html", "utf-8"))

        server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15)
        server.login(SMTP_USER, SMTP_PASS)
        server.sendmail(SMTP_USER, [ADMIN_NOTIFICATION_EMAIL], msg.as_string())
        server.quit()
        print(f"[Admin Email] Đã gửi thông báo đơn hàng mới #{order_id} đến {ADMIN_NOTIFICATION_EMAIL}")
        return True
    except Exception as e:
        print(f"[Admin Email] Lỗi gửi thông báo đơn hàng mới #{order_id} đến Admin: {e}")
        return False

def send_admin_payment_success_notification(order_id, order_data, payment_details=None):
    """
    Gửi thông báo 'Nổ tiền' phẳng, tối giản theo chuẩn AGENTS_MASTER.md
    từ kiencam.work@gmail.com đến huynhkiencam151102@gmail.com khi đơn hàng thanh toán thành công.
    Tiêu đề: [ĐÃ THANH TOÁN] +<Số_tiền>đ - Đơn #<Mã_đơn> - <Tên_khách_hàng>
    """
    try:
        amount = int(order_data.get("amount") or 0)
        if not amount and payment_details:
            try:
                amount = int(float(payment_details.get("transferAmount") or 0))
            except (ValueError, TypeError):
                amount = 0
        amount_str = f"{amount:,}".replace(",", ".")
        
        cust_name = order_data.get("customer_name") or "Khách hàng"
        cust_email = order_data.get("customer_email") or "Chưa cung cấp"
        cust_phone = order_data.get("customer_phone") or "Chưa cung cấp"
        admin_cust_label = resolve_customer_greeting_name(cust_name, cust_email if "@" in cust_email else "Khách hàng")
        clean_phone = normalize_vietnam_phone(cust_phone)
        zalo_link = get_zalo_link(cust_phone)
        
        product_name = order_data.get("product_name") or "Sản phẩm File Đi Làm"
        package_name = order_data.get("package_name") or "Bản Tự Dùng"
        
        sepay_payload = payment_details or {}
        gateway = sepay_payload.get("gateway") or "SePay / Ngân hàng (TPBank)"
        sepay_id = str(sepay_payload.get("id") or order_data.get("sepay_transaction_id") or "Tự động")
        ref_code = str(sepay_payload.get("referenceCode") or order_data.get("reference_code") or "N/A")
        transfer_content = str(sepay_payload.get("content") or sepay_payload.get("description") or f"DH{order_id}")
        
        vn_now_str = datetime.now(timezone(timedelta(hours=7))).strftime("%H:%M:%S %d/%m/%Y")
        
        items = order_data.get("items") or []
        items_detail = ""
        if isinstance(items, list) and len(items) > 0:
            item_rows = []
            for idx, it in enumerate(items, 1):
                i_name = escape(str(it.get("product_name") or it.get("name") or "File"))
                i_price = f"{int(it.get('price') or 0):,}".replace(",", ".") + " đ"
                item_rows.append(f"<tr><td style='padding:4px 0; color:#64748b; font-size:13px;'>{idx}. {i_name}</td><td style='padding:4px 0; text-align:right; font-weight:600; color:#0f172a; font-size:13px;'>{i_price}</td></tr>")
            items_detail = f"""
            <div style="padding-top: 14px; border-top: 1px solid #f1f5f9; margin-bottom: 18px;">
              <div style="font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px;">
                Chi tiết sản phẩm / Combo
              </div>
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                {''.join(item_rows)}
              </table>
            </div>
            """

        phone_cell_html = f'<a href="tel:{escape(cust_phone)}" style="color:#0f172a; text-decoration:none; font-weight:600;">{escape(cust_phone)}</a>'
        if zalo_link:
            phone_cell_html += f' <a href="{zalo_link}" target="_blank" rel="noopener noreferrer" style="margin-left:8px; color:#0068ff; text-decoration:none; font-size:12px; font-weight:600;">Nhắn Zalo &rarr;</a>'

        zalo_cta_html = ""
        if zalo_link:
            zalo_cta_html = f"""
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top: 8px;">
              <tr>
                <td>
                  <a href="{zalo_link}" target="_blank" rel="noopener noreferrer" style="display: block; width: 100%; box-sizing: border-box; background-color: #059669; color: #ffffff !important; text-decoration: none; font-size: 14px; font-weight: 600; line-height: 46px; height: 46px; border-radius: 8px; text-align: center;">
                    Mở Zalo khách ({cust_phone})
                  </a>
                </td>
              </tr>
              <tr>
                <td align="center" style="padding-top: 12px;">
                  <a href="https://filedilam.web.app/admin.html" target="_blank" style="font-size: 12.5px; color: #64748b; text-decoration: none;">
                    Mở trang quản trị Admin &rarr;
                  </a>
                </td>
              </tr>
            </table>
            """
        else:
            zalo_cta_html = f"""
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top: 8px;">
              <tr>
                <td align="center">
                  <a href="https://filedilam.web.app/admin.html" target="_blank" style="font-size: 13px; color: #059669; text-decoration: none; font-weight: 600;">
                    Mở trang quản trị Admin &rarr;
                  </a>
                </td>
              </tr>
            </table>
            """

        html_content = f"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Đã thanh toán #{order_id}</title>
</head>
<body style="margin: 0; padding: 24px 12px; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; line-height: 1.5;">
  <div style="max-width: 500px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
    
    <!-- Header phẳng, tối giản thương hiệu -->
    <div style="padding: 20px 24px 16px 24px; border-bottom: 1px solid #f1f5f9;">
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td align="left">
            <span style="font-size: 13px; font-weight: 700; color: #059669; letter-spacing: 0.3px;">FILE ĐI LÀM</span>
            <span style="color: #cbd5e1; margin: 0 6px;">|</span>
            <span style="font-size: 13px; color: #64748b;">Nổ tiền SePay</span>
          </td>
          <td align="right">
            <span style="font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; font-weight: 600; color: #64748b;">#{order_id}</span>
          </td>
        </tr>
      </table>
    </div>

    <div style="padding: 24px;">
      
      <!-- Số tiền biến động phẳng, thanh lịch -->
      <div style="margin-bottom: 24px;">
        <div style="font-size: 12px; color: #64748b; font-weight: 500; margin-bottom: 4px;">Số tiền thực nhận</div>
        <div style="font-size: 32px; font-weight: 700; color: #059669; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: -0.5px; line-height: 1;">
          +{amount_str} đ
        </div>
        <div style="font-size: 12px; color: #94a3b8; margin-top: 6px;">
          Ghi nhận lúc {vn_now_str} &bull; <span style="color: #059669; font-weight: 600;">Đã thanh toán</span>
        </div>
      </div>

      <!-- Khối 1: Khách hàng & Sản phẩm (Phẳng, không đóng khung card) -->
      <div style="padding-top: 16px; border-top: 1px solid #f1f5f9; margin-bottom: 20px;">
        <div style="font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">
          Thông tin khách hàng
        </div>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size: 13.5px;">
          <tr>
            <td style="padding: 5px 0; color: #64748b; width: 110px;">Khách hàng:</td>
            <td style="padding: 5px 0; font-weight: 600; color: #0f172a;">{escape(cust_name)}</td>
          </tr>
          <tr>
            <td style="padding: 5px 0; color: #64748b;">Số điện thoại:</td>
            <td style="padding: 5px 0; color: #0f172a;">{phone_cell_html}</td>
          </tr>
          <tr>
            <td style="padding: 5px 0; color: #64748b;">Email nhận file:</td>
            <td style="padding: 5px 0; color: #0f172a; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 13px;">{escape(cust_email)}</td>
          </tr>
          <tr>
            <td style="padding: 5px 0; color: #64748b;">Sản phẩm:</td>
            <td style="padding: 5px 0; color: #0f172a;">{escape(product_name)} <span style="color: #64748b; font-size: 12px;">({escape(package_name)})</span></td>
          </tr>
        </table>
      </div>

      {items_detail}

      <!-- Khối 2: Chi tiết đối soát giao dịch SePay (Dạng bảng phẳng thanh mảnh) -->
      <div style="padding-top: 16px; border-top: 1px solid #f1f5f9; margin-bottom: 24px;">
        <div style="font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">
          Chi tiết giao dịch ngân hàng
        </div>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size: 12.5px;">
          <tr>
            <td style="padding: 4px 0; color: #64748b; width: 110px;">Ngân hàng:</td>
            <td style="padding: 4px 0; color: #0f172a; font-weight: 500;">{escape(gateway)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #64748b;">Mã GD SePay:</td>
            <td style="padding: 4px 0; color: #0f172a; font-family: ui-monospace, Menlo, Consolas, monospace;">{escape(sepay_id)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #64748b;">Mã tham chiếu:</td>
            <td style="padding: 4px 0; color: #0f172a; font-family: ui-monospace, Menlo, Consolas, monospace;">{escape(ref_code)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #64748b;">Nội dung CK:</td>
            <td style="padding: 4px 0; color: #475569; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px;">{escape(transfer_content)}</td>
          </tr>
        </table>
      </div>

      <!-- Nút hành động chuẩn: Đơn giản, cao 46px, không bóng đổ lòe loẹt -->
      {zalo_cta_html}

    </div>

    <!-- Footer phẳng một dòng -->
    <div style="padding: 12px 24px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; font-size: 11.5px; color: #94a3b8; text-align: center;">
      File Đi Làm &bull; Thông báo giao dịch tự động SePay
    </div>

  </div>
</body>
</html>"""

        zalo_plain = f" (Zalo: {zalo_link})" if zalo_link else ""
        plain_text = f"""[ĐÃ THANH TOÁN] +{amount_str}đ - Đơn #{order_id} - {cust_name}

Thông tin giao dịch SePay:
- Mã đơn hàng: #{order_id}
- Số tiền: +{amount_str} đ
- Trạng thái: ĐÃ THANH TOÁN (PAID)
- Cổng thanh toán: {gateway}
- Mã GD SePay: {sepay_id}
- Mã tham chiếu: {ref_code}
- Nội dung CK: {transfer_content}
- Thời gian: {vn_now_str} (GMT+7)

Thông tin khách hàng:
- Khách hàng: {cust_name}
- Email: {cust_email}
- SĐT: {cust_phone}{zalo_plain}
- Sản phẩm: {product_name} ({package_name})
- Link Zalo: {zalo_link or 'Chưa có SĐT hợp lệ'}

Xem chi tiết tại Admin Dashboard: https://filedilam.web.app/admin.html
"""

        test_prefix = "[TEST] " if is_internal_test_order(cust_email, cust_name, cust_phone, order_data) else ""
        subject = f"{test_prefix}[ADMIN] [ĐÃ THANH TOÁN] #{order_id} • +{amount_str}đ - {admin_cust_label}"
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f'"File Đi Làm" <{SMTP_USER}>'
        msg["To"] = ADMIN_NOTIFICATION_EMAIL
        msg["Reply-To"] = cust_email if ("@" in cust_email and not cust_email.endswith("@khachhang.filedilam.vn")) else SMTP_USER
        msg["Date"] = email.utils.formatdate(localtime=True)
        msg["Message-ID"] = email.utils.make_msgid(domain="gmail.com")
        msg.attach(MIMEText(plain_text, "plain", "utf-8"))
        msg.attach(MIMEText(html_content, "html", "utf-8"))

        server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15)
        server.login(SMTP_USER, SMTP_PASS)
        server.sendmail(SMTP_USER, [ADMIN_NOTIFICATION_EMAIL], msg.as_string())
        server.quit()
        print(f"[Admin Email] Đã gửi thông báo thanh toán thành công đơn #{order_id} đến {ADMIN_NOTIFICATION_EMAIL}")
        return True
    except Exception as e:
        print(f"[Admin Email] Lỗi gửi thông báo thanh toán thành công đơn #{order_id} đến Admin: {e}")
        return False


# Compatibility alias
def send_admin_payment_notification(order_id, order_data, amount_paid=None, sepay_payload=None):
    if sepay_payload is None and isinstance(amount_paid, dict):
        sepay_payload = amount_paid
    return send_admin_payment_success_notification(order_id, order_data, payment_details=sepay_payload)

def send_admin_payment_reminder_notification(order_id, order_data):
    """
    Gửi email thông báo cho Admin khi hệ thống tự động nhắc đơn hàng PENDING sau 10-15 phút.
    Tiêu đề: [NHẮC THANH TOÁN] Đơn #<Mã_đơn> - <Tên_khách> (SĐT: <SĐT>)
    """
    try:
        cust_name = order_data.get("customer_name") or "Khách hàng"
        cust_email = order_data.get("customer_email") or "Chưa cung cấp"
        cust_phone = order_data.get("customer_phone") or "Chưa cung cấp"
        admin_cust_label = resolve_customer_greeting_name(cust_name, cust_email if "@" in cust_email else "Khách hàng")
        clean_phone = normalize_vietnam_phone(cust_phone)
        zalo_link = get_zalo_link(cust_phone)
        amount = int(order_data.get("amount") or 0)
        amount_fmt = f"{amount:,}".replace(",", ".") + " đ"
        product_name = order_data.get("product_name") or "Sản phẩm File Đi Làm"
        package_name = order_data.get("package_name") or "Bản Tự Dùng"
        
        test_prefix = "[TEST] " if is_internal_test_order(cust_email, cust_name, cust_phone, order_data) else ""
        admin_contact_tag = f"SĐT: {cust_phone}" if (cust_phone and cust_phone != "Chưa cung cấp") else f"Email: {cust_email}"
        subject = f"{test_prefix}[ADMIN] [NHẮC THANH TOÁN] #{order_id} • {amount_fmt} - {admin_cust_label} ({admin_contact_tag})"
        
        phone_cell_html = f'<a href="tel:{escape(cust_phone)}" style="color:#059669; text-decoration:none;">{escape(cust_phone)}</a>'
        if zalo_link:
            phone_cell_html += f' <a href="{zalo_link}" target="_blank" rel="noopener noreferrer" style="margin-left: 8px; display: inline-block; background-color: #0068ff; color: #ffffff; text-decoration: none; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 4px; vertical-align: middle;">Chat Zalo</a>'

        zalo_btn_html = ""
        if zalo_link:
            zalo_btn_html = f"""
            <div style="margin: 20px 0 16px 0; text-align: center;">
              <a href="{zalo_link}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #0068ff; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 12px 24px; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(0, 104, 255, 0.3);">
                Mở Chat Zalo Với Khách Hàng ({cust_phone})
              </a>
            </div>
            """

        html_content = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Nhắc thanh toán #{order_id}</title>
</head>
<body style="margin: 0; padding: 16px 8px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; line-height: 1.5;">
  <div style="max-width: 520px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
    <div style="height: 4px; background: #d97706;"></div>
    <div style="padding: 24px;">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px;">
        <span style="font-size: 13px; font-weight: 700; color: #d97706; text-transform: uppercase; letter-spacing: 0.5px;">File Đi Làm &bull; Tự động nhắc thanh toán</span>
        <span style="font-size: 12px; color: #64748b; font-family: monospace;">#{order_id}</span>
      </div>
      <h2 style="margin: 0 0 12px 0; font-size: 17px; font-weight: 700; color: #0f172a;">Đơn hàng #{order_id} sau 10 phút chưa thanh toán</h2>
      
      <p style="margin: 0 0 16px 0; font-size: 13.5px; color: #475569; line-height: 1.6;">
        Đơn #{order_id} của khách <strong>{escape(cust_name)}</strong> (SĐT: {escape(cust_phone)}) sau 10 phút chưa thanh toán. Hệ thống đã tự động gửi email nhắc thanh toán kèm mã VietQR cho khách.
      </p>

      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 16px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #64748b; width: 120px; border-bottom: 1px solid #f1f5f9;">Trạng thái:</td>
          <td style="padding: 8px 12px; font-size: 13px; font-weight: 600; color: #d97706; border-bottom: 1px solid #f1f5f9;">Đang chờ thanh toán (PENDING)</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Số tiền:</td>
          <td style="padding: 8px 12px; font-size: 14px; font-weight: 700; color: #059669; font-family: monospace; border-bottom: 1px solid #f1f5f9;">{amount_fmt}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Khách hàng:</td>
          <td style="padding: 8px 12px; font-size: 13px; font-weight: 600; color: #0f172a; border-bottom: 1px solid #f1f5f9;">{escape(cust_name)}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Email:</td>
          <td style="padding: 8px 12px; font-size: 13px; color: #0f172a; font-family: monospace; border-bottom: 1px solid #f1f5f9;">{escape(cust_email)}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Số điện thoại:</td>
          <td style="padding: 8px 12px; font-size: 13px; font-weight: 600; color: #0f172a; font-family: monospace; border-bottom: 1px solid #f1f5f9;">{phone_cell_html}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #64748b;">Sản phẩm:</td>
          <td style="padding: 8px 12px; font-size: 13px; color: #0f172a;">{escape(product_name)} ({escape(package_name)})</td>
        </tr>
      </table>

      {zalo_btn_html}

      <div style="margin-top: 20px; text-align: center;">
        <a href="https://filedilam.web.app/admin.html" target="_blank" style="display: inline-block; background-color: #059669; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 600; padding: 10px 20px; border-radius: 8px;">Mở Admin Dashboard</a>
      </div>
    </div>
  </div>
</body>
</html>"""

        zalo_plain = f" (Zalo: {zalo_link})" if zalo_link else ""
        plain_text = f"""[File Đi Làm] Thông báo nhắc thanh toán đơn hàng #{order_id}

Đơn #{order_id} - {cust_name} (SĐT: {cust_phone}) sau 10 phút chưa thanh toán. Hệ thống đã tự động gửi email nhắc cho khách.

- Trạng thái: Chờ thanh toán (PENDING)
- Tổng tiền: {amount_fmt}
- Khách hàng: {cust_name}
- Email: {cust_email}
- SĐT: {cust_phone}{zalo_plain}
- Sản phẩm: {product_name} ({package_name})
- Link Zalo 1 chạm: {zalo_link or 'Chưa có SĐT hợp lệ'}

Xem chi tiết tại: https://filedilam.web.app/admin.html
"""

        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f'"File Đi Làm" <{SMTP_USER}>'
        msg["To"] = ADMIN_NOTIFICATION_EMAIL
        msg["Reply-To"] = cust_email if ("@" in cust_email and not cust_email.endswith("@khachhang.filedilam.vn")) else SMTP_USER
        msg["Date"] = email.utils.formatdate(localtime=True)
        msg["Message-ID"] = email.utils.make_msgid(domain="gmail.com")
        msg.attach(MIMEText(plain_text, "plain", "utf-8"))
        msg.attach(MIMEText(html_content, "html", "utf-8"))

        server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15)
        server.login(SMTP_USER, SMTP_PASS)
        server.sendmail(SMTP_USER, [ADMIN_NOTIFICATION_EMAIL], msg.as_string())
        server.quit()
        print(f"[Admin Email] Đã gửi thông báo nhắc thanh toán đơn #{order_id} đến {ADMIN_NOTIFICATION_EMAIL}")
        return True
    except Exception as e:
        print(f"[Admin Email] Lỗi gửi thông báo nhắc thanh toán đơn #{order_id} đến Admin: {e}")
        return False


def generate_vietqr_emvco(amount, order_id, account="59215112002"):
    def field(tag, val):
        s = str(val)
        return f"{tag}{len(s):02d}{s}"

    # Tag 38 Provider:
    # 00: GUID NAPAS 'A000000727'
    # 01: Beneficiary Org (00: Bin '970423', 01: Account '59215112002') -> 25 ký tự
    # 02: Service Code 'QRIBFTTA'
    recipient = "000697042301" + f"{len(str(account)):02d}" + str(account)
    provider = "0010A000000727" + f"01{len(recipient):02d}" + recipient + "0208QRIBFTTA"
    payload = "000201010212" + f"38{len(provider):02d}" + provider + "5303704" + field("54", amount) + "5802VN" + field("62", field("08", order_id)) + "6304"

    crc = 0xFFFF
    for ch in payload:
        crc ^= ord(ch) << 8
        for _ in range(8):
            if crc & 0x8000:
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF
            else:
                crc = (crc << 1) & 0xFFFF
    return payload + f"{crc:04X}"

def send_payment_reminder_email(customer_email, customer_name, order_id, order_data):
    if not customer_email or "@" not in customer_email:
        print(f"[Email] Bỏ qua gửi email nhắc do địa chỉ không hợp lệ: {customer_email}")
        return False
    
    try:
        product_name = order_data.get("product_name") or "File Quản Lý Google Sheets"
        amount = int(order_data.get("amount") or 0)
        amount_fmt = f"{amount:,}".replace(",", ".") + " đ"
        phone = order_data.get("customer_phone") or ""
        
        # 1. Tạo đường dẫn ảnh VietQR chuẩn PNG render qua QuickChart EMVCo (100% hiển thị trên Gmail App iPad/iPhone/Android và Desktop)
        emvco_payload = generate_vietqr_emvco(amount, order_id)
        quickchart_qr_url = f"https://quickchart.io/qr?size=320&text={urllib.parse.quote(emvco_payload)}"
        img_src = quickchart_qr_url
        qr_bytes = None

        real_cust_name = resolve_customer_greeting_name(customer_name, "")
        cust_display_name = real_cust_name if real_cust_name else "bạn"

        customer_name_row = f'<tr><td align="left" style="white-space: nowrap; width: 120px; padding: 7px 12px; font-size: 13px; color: #64748b;">Họ tên:</td><td align="right" style="padding: 7px 12px; font-size: 13px; font-weight: 600; color: #0f172a;">{escape(real_cust_name)}</td></tr>' if real_cust_name else ''
        phone_row = f'<tr><td align="left" style="white-space: nowrap; width: 120px; padding: 7px 12px; font-size: 13px; color: #64748b;">Số điện thoại:</td><td align="right" style="white-space: nowrap; padding: 7px 12px; font-size: 13px; font-weight: 600; color: #0f172a; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">{escape(phone)}</td></tr>' if phone else ''

        html_content = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Nhắc thanh toán đơn hàng #{order_id}</title>
</head>
<body style="margin: 0; padding: 16px 8px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; line-height: 1.5; -webkit-font-smoothing: antialiased;">
  
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 500px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
    
    <!-- Thanh viền màu xanh Mint nhận diện thương hiệu -->
    <tr>
      <td style="height: 4px; background: #059669; font-size: 0; line-height: 0;">&nbsp;</td>
    </tr>

    <!-- Header đơn giản, thanh lịch -->
    <tr>
      <td style="padding: 20px 20px 14px 20px; border-bottom: 1px solid #f1f5f9;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td align="left" style="vertical-align: middle;">
              <div style="font-size: 17px; font-weight: 700; color: #0f172a; letter-spacing: -0.3px;">FILE ĐI LÀM</div>
              <div style="font-size: 12.5px; color: #64748b; margin-top: 2px;">Đơn hàng đang chờ thanh toán</div>
            </td>
            <td align="right" style="vertical-align: middle;">
              <span style="display: inline-block; padding: 4px 10px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 6px; font-size: 12px; font-weight: 600; color: #059669; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">#{order_id}</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Thân thư -->
    <tr>
      <td style="padding: 20px 18px;">
        
        <p style="margin: 0 0 10px 0; font-size: 15px; color: #1e293b; line-height: 1.5;">
          Xin chào <strong>{escape(cust_display_name)}</strong>,
        </p>
        
        <p style="margin: 0 0 18px 0; font-size: 13.5px; color: #475569; line-height: 1.6;">
          Hệ thống thấy bạn đang gặp vướng mắc khi thanh toán đơn hàng #{order_id}. Bạn vui lòng quét mã VietQR bên dưới hoặc chuyển khoản theo thông tin để kích hoạt file. Nếu bạn cần hỗ trợ, hãy liên hệ Zalo: 0938 134 576.
        </p>

        <!-- Bảng đối chiếu thông tin (Chống co chữ, chống wraptext vô lý) -->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 20px;">
          <tr>
            <td style="padding: 10px 14px 6px 14px; font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid #edf2f7;" colspan="2">
              Thông tin đơn hàng & Khách hàng
            </td>
          </tr>
          {customer_name_row}
          {phone_row}
          <tr>
            <td align="left" style="white-space: nowrap; width: 120px; padding: 7px 12px; font-size: 13px; color: #64748b;">Email nhận file:</td>
            <td align="right" style="padding: 7px 12px; font-size: 13px; font-weight: 600; color: #0f172a; word-break: break-all;">{escape(customer_email)}</td>
          </tr>
          <tr>
            <td align="left" style="white-space: nowrap; width: 120px; padding: 7px 12px; font-size: 13px; color: #64748b;">Mã đơn hàng:</td>
            <td align="right" style="white-space: nowrap; padding: 7px 12px; font-size: 13px; font-weight: 600; color: #0f172a; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">#{order_id}</td>
          </tr>
          <tr>
            <td align="left" style="white-space: nowrap; width: 120px; padding: 7px 12px; font-size: 13px; color: #64748b;">Sản phẩm:</td>
            <td align="right" style="padding: 7px 12px; font-size: 13px; font-weight: 600; color: #0f172a;">{escape(product_name)}</td>
          </tr>
          <tr>
            <td align="left" style="white-space: nowrap; width: 120px; padding: 10px 12px; font-size: 13.5px; font-weight: 600; color: #0f172a; border-top: 1px dashed #cbd5e1;">Số tiền:</td>
            <td align="right" style="white-space: nowrap; padding: 10px 12px; font-size: 16px; font-weight: 700; color: #059669; border-top: 1px dashed #cbd5e1; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">{amount_fmt}</td>
          </tr>
        </table>

        <!-- Khung quét mã VietQR chuẩn mẫu ngân hàng -->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 20px;">
          <tr>
            <td align="center" style="padding: 18px 14px 14px 14px;">
              <div style="font-size: 14.5px; font-weight: 700; color: #0f172a;">Mã QR chuyển khoản tự động (VietQR)</div>
              <div style="font-size: 12px; color: #64748b; margin-top: 3px;">Mở ứng dụng ngân hàng bất kỳ để quét mã</div>
              
              <!-- Ảnh VietQR mẫu chuẩn Napas + TPBank -->
              <table align="center" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff !important; border: 1px solid #e2e8f0; border-radius: 10px; margin: 12px auto 12px auto;">
                <tr>
                  <td style="padding: 6px; background-color: #ffffff !important; border-radius: 10px;">
                    <img src="{img_src}" alt="VietQR đơn #{order_id}" width="260" style="display: block; width: 100%; max-width: 260px; height: auto; border: 0; outline: none; margin: 0 auto; background-color: #ffffff !important; border-radius: 6px;" />
                  </td>
                </tr>
              </table>

              <!-- Bảng thông tin chuyển khoản 2 cột rõ ràng, chống co chữ -->
              <table align="center" cellpadding="0" cellspacing="0" border="0" style="max-width: 380px; width: 100%; background: #f8fafc; border: 1px solid #edf2f7; border-radius: 6px; margin: 0 auto;">
                <tr>
                  <td align="left" style="white-space: nowrap; width: 100px; padding: 7px 12px; font-size: 12.5px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Ngân hàng:</td>
                  <td align="right" style="white-space: nowrap; padding: 7px 12px; font-size: 12.5px; font-weight: 600; color: #0f172a; border-bottom: 1px solid #f1f5f9;">TPBank (Tiên Phong)</td>
                </tr>
                <tr>
                  <td align="left" style="white-space: nowrap; width: 100px; padding: 7px 12px; font-size: 12.5px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Số tài khoản:</td>
                  <td align="right" style="white-space: nowrap; padding: 7px 12px; font-size: 13.5px; font-weight: 700; color: #0f172a; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; border-bottom: 1px solid #f1f5f9;">59215112002</td>
                </tr>
                <tr>
                  <td align="left" style="white-space: nowrap; width: 100px; padding: 7px 12px; font-size: 12.5px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Chủ tài khoản:</td>
                  <td align="right" style="white-space: nowrap; padding: 7px 12px; font-size: 12.5px; font-weight: 600; color: #0f172a; border-bottom: 1px solid #f1f5f9;">HUYNH KIEN CAM</td>
                </tr>
                <tr>
                  <td align="left" style="white-space: nowrap; width: 100px; padding: 7px 12px; font-size: 12.5px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Số tiền:</td>
                  <td align="right" style="white-space: nowrap; padding: 7px 12px; font-size: 13.5px; font-weight: 700; color: #059669; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; border-bottom: 1px solid #f1f5f9;">{amount_fmt}</td>
                </tr>
                <tr>
                  <td align="left" style="white-space: nowrap; width: 100px; padding: 7px 12px; font-size: 12.5px; color: #64748b;">Nội dung CK:</td>
                  <td align="right" style="white-space: nowrap; padding: 7px 12px;">
                    <span style="display: inline-block; background: #0f172a; color: #ffffff; padding: 2px 8px; border-radius: 4px; font-size: 13px; font-weight: 700; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">{order_id}</span>
                  </td>
                </tr>
              </table>

            </td>
          </tr>
        </table>

        <!-- Khung kích hoạt tự động -->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; margin-bottom: 16px;">
          <tr>
            <td style="padding: 12px 14px; font-size: 12.5px; color: #065f46; line-height: 1.5;">
              <strong>Bàn giao tự động 24/7:</strong> Ngay sau khi ngân hàng báo nhận tiền thành công, hệ thống sẽ tự động gửi email kèm đường dẫn nhận file Google Sheets về đúng hòm thư này trong vòng 3 - 5 giây.
            </td>
          </tr>
        </table>

        <!-- Hỗ trợ kỹ thuật -->
        <div style="font-size: 12.5px; color: #64748b; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 12px;">
          Nếu bạn đã chuyển khoản hoặc cần hỗ trợ thêm, vui lòng phản hồi trực tiếp email này hoặc liên hệ Hotline/Zalo: <strong style="color: #0f172a;">0938 134 576</strong>.
        </div>

      </td>
    </tr>

    <!-- Footer phẳng, tối giản -->
    <tr>
      <td style="padding: 14px 20px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; font-size: 12px; color: #94a3b8; text-align: center; line-height: 1.5;">
        File Đi Làm &bull; Hệ thống quản lý và tự động hoá quy trình trên Google Sheets<br>
        Website: <a href="https://filedilam.web.app" target="_blank" style="color: #64748b; text-decoration: underline;">filedilam.web.app</a>
      </td>
    </tr>

  </table>

</body>
</html>"""

        plain_text = f"""Xin chào {cust_display_name},

Hệ thống thấy bạn đang gặp vướng mắc khi thanh toán đơn hàng #{order_id}. Nếu bạn cần hỗ trợ, hãy liên hệ Zalo: 0938 134 576.

Hệ thống File Đi Làm gửi bạn thông tin thanh toán cho đơn hàng #{order_id}:
- Họ tên khách hàng: {customer_name or 'Quý khách'}
- Số điện thoại: {phone or 'Chưa cập nhật'}
- Email nhận file: {customer_email}
- Sản phẩm: {product_name}
- Số tiền thanh toán: {amount_fmt}

Thông tin chuyển khoản ngân hàng (TPBank):
- Số tài khoản: 59215112002
- Chủ tài khoản: HUYNH KIEN CAM
- Số tiền: {amount_fmt}
- Nội dung chuyển khoản: {order_id}

Ngay sau khi ngân hàng báo nhận tiền thành công, hệ thống sẽ tự động gửi email kèm đường dẫn nhận file Google Sheets về hòm thư này trong vòng 3 - 5 giây.
Nếu cần hỗ trợ thêm, vui lòng liên hệ Hotline/Zalo: 0938 134 576.

Trân trọng,
File Đi Làm - https://filedilam.web.app
"""

        test_prefix = "[TEST] " if is_internal_test_order(customer_email, customer_name, phone, order_data) else ""
        msg_root = MIMEMultipart("related")
        msg_root["Subject"] = f"{test_prefix}[File Đi Làm] Nhắc thanh toán đơn #{order_id} ({amount_fmt})"
        msg_root["From"] = f'"File Đi Làm" <{SMTP_USER}>'
        msg_root["To"] = customer_email
        msg_root["Reply-To"] = SMTP_USER
        msg_root["Date"] = email.utils.formatdate(localtime=True)
        msg_root["Message-ID"] = email.utils.make_msgid(domain="gmail.com")

        msg_alt = MIMEMultipart("alternative")
        msg_alt.attach(MIMEText(plain_text, "plain", "utf-8"))
        msg_alt.attach(MIMEText(html_content, "html", "utf-8"))
        msg_root.attach(msg_alt)

        if qr_bytes:
            img_part = MIMEImage(qr_bytes, "png")
            img_part.add_header("Content-ID", "<vietqr_code>")
            img_part.add_header("Content-Disposition", "inline", filename=f"vietqr_{order_id}.png")
            msg_root.attach(img_part)

        server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15)
        server.login(SMTP_USER, SMTP_PASS)
        server.sendmail(SMTP_USER, [customer_email], msg_root.as_string())
        server.quit()
        print(f"[Email] Gửi email nhắc thanh toán thành công tới {customer_email} cho đơn {order_id}")
        return True
    except Exception as e:
        print(f"[Email] Lỗi gửi email nhắc thanh toán cho đơn {order_id} ({customer_email}): {e}")
        return False

try:
    get_app()
except ValueError:
    initialize_app()

def get_db():
    return firestore.client()

def generate_order_id(phone=None):
    digits = "".join(filter(str.isdigit, str(phone or "")))
    if len(digits) >= 4:
        return "DH" + digits[-4:] + "".join(random.choices(string.digits, k=2))
    return "DH" + "".join(random.choices(string.digits, k=6))

def cors_headers():
    return {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "POST, GET, PUT, OPTIONS",
    }

def serialize_datetime(val):
    if not val:
        return None
    if hasattr(val, "isoformat"):
        return val.isoformat()
    if hasattr(val, "seconds"):
        return datetime.fromtimestamp(val.seconds, tz=timezone.utc).isoformat()
    match = re.search(r'seconds=(\d+)', str(val))
    if match:
        return datetime.fromtimestamp(int(match.group(1)), tz=timezone.utc).isoformat()
    return str(val)

def extract_date_str(val):
    if not val:
        return ""
    if hasattr(val, "strftime"):
        return val.strftime("%Y-%m-%d")
    if hasattr(val, "seconds"):
        return datetime.fromtimestamp(val.seconds, tz=timezone.utc).strftime("%Y-%m-%d")
    match = re.search(r'seconds=(\d+)', str(val))
    if match:
        return datetime.fromtimestamp(int(match.group(1)), tz=timezone.utc).strftime("%Y-%m-%d")
    return str(val)[:10]

def json_response(payload, status=200):
    return https_fn.Response(json.dumps(payload, default=str), status=status, content_type="application/json", headers=cors_headers())

def require_user(req):
    header = req.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return None
    try:
        return auth.verify_id_token(header.split(" ", 1)[1])
    except Exception:
        return None

@https_fn.on_request()
def api(req: https_fn.Request) -> https_fn.Response:
    db = get_db()
    path = req.path
    if path.startswith("/api/"):
        path = path[4:]
    elif path == "/api":
        path = "/"
    method = req.method
    
    if method == "OPTIONS":
        return https_fn.Response(status=204, headers=cors_headers())

    if path == "/coupons" and method == "GET":
        today = (datetime.now(timezone.utc) + timedelta(hours=7)).date().isoformat()
        coupons_list = []
        for doc in db.collection("coupons").where("is_active", "==", True).stream():
            c = doc.to_dict() or {}
            c["id"] = doc.id
            c["code"] = str(c.get("code") or doc.id).upper()
            if c.get("start_date") and today < str(c["start_date"]):
                continue
            if c.get("end_date") and today > str(c["end_date"]):
                continue
            coupons_list.append(c)
        coupons_list.sort(key=lambda x: str(x.get("end_date") or "9999-12-31"))
        return json_response({"coupons": coupons_list})

    if path == "/custom-order" and method == "GET":
        order_id = str(req.args.get("id") or "").strip().upper()
        if not order_id:
            return json_response({"error": "MISSING_ORDER_ID"}, 400)
        doc = db.collection("orders").document(order_id).get()
        if not doc.exists:
            return json_response({"error": "ORDER_NOT_FOUND"}, 404)
        od = doc.to_dict() or {}
        st = str(od.get("status") or "PENDING").upper()
        is_paid_full = (st == "PAID")

        linked_prod = None
        lpid = str(od.get("linked_product_id") or od.get("product_id") or "").strip()
        if lpid:
            pdoc = db.collection("products").document(lpid).get()
            if pdoc.exists:
                pd = pdoc.to_dict() or {}
                linked_prod = {
                    "id": lpid,
                    "name": pd.get("name") or od.get("product_name") or "",
                    "subtitle": pd.get("subtitle") or pd.get("heading2") or "",
                    "description": pd.get("description") or pd.get("heading3") or "",
                    "image": pd.get("image") or pd.get("cover_url") or "",
                    "gallery": pd.get("gallery") or pd.get("images") or pd.get("screenshots") or []
                }

        return json_response({
            "success": True,
            "order": {
                "order_id": od.get("order_id") or order_id,
                "order_type": od.get("order_type") or "custom",
                "status": st,
                "customer_name": od.get("customer_name") or "",
                "customer_phone": od.get("customer_phone") or "",
                "customer_email": "" if str(od.get("customer_email") or "").endswith("@khachhang.filedilam.vn") else (od.get("customer_email") or ""),
                "product_name": od.get("product_name") or "Thiết kế File & Web App riêng",
                "expected_amount": int(od.get("expected_amount") or od.get("amount") or 0),
                "paid_amount": int(od.get("paid_amount") or 0),
                "amount": int(od.get("amount") or 0),
                "demo_url": od.get("demo_url") or "",
                "product_file_url": ensure_copy_link(od.get("product_file_url") or "") if is_paid_full else "",
                "payment_history": od.get("payment_history") or [],
                "linked_product": linked_prod
            }
        })

    if path == "/admin/create-custom-order" and method == "POST":
        user = require_user(req)
        if not is_admin_user(user):
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)
        data = req.get_json(silent=True) or {}
        expected_amount = int(float(data.get("expected_amount") or 0))
        amount = int(float(data.get("amount") or 0))
        if expected_amount <= 0 and amount > 0:
            expected_amount = amount
        if amount <= 0:
            amount = max(0, expected_amount // 2)
        if expected_amount <= 0:
            return json_response({"error": "INVALID_EXPECTED_AMOUNT"}, 400)

        order_id = ""
        for _ in range(10):
            cand = "DH" + str(random.randint(100000, 999999))
            if not db.collection("orders").document(cand).get().exists:
                order_id = cand
                break
        if not order_id:
            order_id = "DH" + str(int(datetime.now(timezone.utc).timestamp()))[-6:]

        now = datetime.now(timezone.utc)
        cust_phone = str(data.get("customer_phone") or "").strip()
        cust_email = str(data.get("customer_email") or "").strip()

        order_doc = {
            "id": order_id,
            "order_id": order_id,
            "order_type": "custom",
            "status": "PENDING_DEPOSIT",
            "customer_name": str(data.get("customer_name") or "").strip() or "Khách thiết kế riêng",
            "customer_phone": cust_phone,
            "customer_email": cust_email,
            "product_id": str(data.get("linked_product_id") or "").strip(),
            "linked_product_id": str(data.get("linked_product_id") or "").strip(),
            "product_name": str(data.get("product_name") or "").strip() or "Thiết kế File & Web App riêng",
            "product_file_url": str(data.get("product_file_url") or "").strip(),
            "demo_url": str(data.get("demo_url") or "").strip(),
            "expected_amount": expected_amount,
            "paid_amount": 0,
            "amount": amount,
            "payment_history": [],
            "created_at": now,
            "created_by": user.get("email")
        }
        db.collection("orders").document(order_id).set(order_doc)
        return json_response({"success": True, "order_id": order_id, "order": {**order_doc, "created_at": now.isoformat()}})

    if path == "/admin/update-custom-order" and method == "POST":
        user = require_user(req)
        if not user or user.get("email") != "huynhkiencam151102@gmail.com":
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)
        data = req.get_json(silent=True) or {}
        order_id = str(data.get("order_id") or "").strip().upper()
        if not order_id:
            return json_response({"error": "MISSING_ORDER_ID"}, 400)
        doc_ref = db.collection("orders").document(order_id)
        doc = doc_ref.get()
        if not doc.exists:
            return json_response({"error": "ORDER_NOT_FOUND"}, 404)
        od = doc.to_dict() or {}
        updates = {}
        for fld in ["customer_name", "customer_phone", "customer_email", "product_name", "demo_url", "product_file_url", "linked_product_id"]:
            if fld in data and data.get(fld) is not None:
                updates[fld] = str(data.get(fld)).strip()
                if fld == "linked_product_id" and updates[fld]:
                    updates["product_id"] = updates[fld]
        if "expected_amount" in data and data.get("expected_amount") is not None:
            updates["expected_amount"] = int(float(data.get("expected_amount") or 0))
        if "amount" in data and data.get("amount") is not None:
            updates["amount"] = max(0, int(float(data.get("amount") or 0)))

        cur_status = str(od.get("status") or "").upper()
        new_amt = updates.get("amount", int(od.get("amount") or 0))
        if cur_status == "DEPOSIT_PAID" and new_amt > 0:
            updates["status"] = "PENDING_FINAL"
        updates["updated_at"] = datetime.now(timezone.utc)
        doc_ref.update(updates)
        return json_response({"success": True, "order_id": order_id, "status": updates.get("status", cur_status)})

    if path == "/admin/confirm-payment" and method == "POST":
        user = require_user(req)
        if not user or user.get("email") != "huynhkiencam151102@gmail.com":
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)
        data = req.get_json(silent=True) or {}
        order_id = str(data.get("order_id") or "").strip().upper()
        if not order_id:
            return json_response({"error": "MISSING_ORDER_ID"}, 400)
        
        doc_ref = db.collection("orders").document(order_id)
        doc = doc_ref.get()
        if not doc.exists:
            return json_response({"error": "ORDER_NOT_FOUND"}, 404)
        
        order_data = doc.to_dict()
        now = datetime.now(timezone.utc)
        collected_amt = int(float(data.get("collected_amount") or order_data.get("amount") or 0))
        is_custom = (order_data.get("order_type") == "custom") or (str(order_data.get("status") or "").upper() in ("PENDING_DEPOSIT", "DEPOSIT_PAID", "PENDING_FINAL"))
        history = list(order_data.get("payment_history") or [])
        expected_amt = int(order_data.get("expected_amount") or order_data.get("amount") or collected_amt)
        prev_paid = int(order_data.get("paid_amount") or 0)
        new_paid = prev_paid + collected_amt
        history.append({
            "amount": collected_amt,
            "paid_at": now.isoformat(),
            "method": "Thủ công (Admin)",
            "reference_code": "",
            "sepay_id": "",
            "note": "Thanh toán đủ" if (not is_custom or new_paid >= expected_amt) else f"Thu đợt {len(history) + 1}"
        })

        if is_custom and new_paid < expected_amt:
            next_remaining = max(0, expected_amt - new_paid)
            doc_ref.update({
                "status": "DEPOSIT_PAID",
                "paid_amount": new_paid,
                "amount": next_remaining,
                "payment_history": history,
                "deposit_paid_at": now,
                "manual_confirm_by": user.get("email")
            })
            return json_response({
                "success": True,
                "order_id": order_id,
                "status": "DEPOSIT_PAID",
                "paid_amount": new_paid,
                "remaining_amount": next_remaining
            })

        doc_ref.update({
            "status": "PAID",
            "paid_amount": new_paid if is_custom else collected_amt,
            "amount": 0 if is_custom else int(order_data.get("amount") or collected_amt),
            "payment_history": history,
            "paid_at": now,
            "manual_confirm_by": user.get("email")
        })

        # Cập nhật lượt mua sản phẩm
        target_pids = set()
        order_items = order_data.get("items")
        if isinstance(order_items, list) and len(order_items) > 0:
            for it in order_items:
                if isinstance(it, dict) and it.get("product_id"):
                    target_pids.add(it["product_id"])
        combo_items_list = order_data.get("combo_items")
        if isinstance(combo_items_list, list) and len(combo_items_list) > 0:
            for cit in combo_items_list:
                if isinstance(cit, dict) and cit.get("product_id"):
                    target_pids.add(cit["product_id"])
                elif isinstance(cit, str) and cit.strip():
                    target_pids.add(cit.strip())
        elif order_data.get("product_id"):
            target_pids.add(order_data["product_id"])

        for pid in target_pids:
            try:
                p_ref = db.collection("products").document(pid)
                if p_ref.get().exists:
                    p_ref.update({"downloads_count": firestore.Increment(1)})
            except Exception as e:
                print(f"[Admin Confirm] Failed to increment downloads_count for {pid}: {e}")

        # Tự động mở khóa gói Web App nếu đơn hàng có sản phẩm Web App
        try:
            unlock_webapp_entitlements(db, order_data, order_id=order_id)
        except Exception as we:
            print(f"[Admin Confirm] Lỗi mở khóa Web App cho đơn {order_id}: {we}")

        # Tự động gửi email bàn giao file khi Admin xác nhận thanh toán thủ công
        cust_email = order_data.get("customer_email")
        cust_name = order_data.get("customer_name") or ""
        send_order_success_email(cust_email, cust_name, order_id, order_data)

        return json_response({
            "success": True,
            "order_id": order_id,
            "status": "PAID"
        })

    if path == "/admin/send-payment-reminder" and method == "POST":
        user = require_user(req)
        if not user or user.get("email") != "huynhkiencam151102@gmail.com":
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)
        data = req.get_json(silent=True) or {}
        order_id = str(data.get("order_id") or "").strip().upper()
        if not order_id:
            return json_response({"error": "MISSING_ORDER_ID"}, 400)

        doc_ref = db.collection("orders").document(order_id)
        doc = doc_ref.get()
        if not doc.exists:
            return json_response({"error": "ORDER_NOT_FOUND"}, 404)

        order_data = doc.to_dict()
        cust_email = str(order_data.get("customer_email") or "").strip()
        if not cust_email or "@" not in cust_email or cust_email.endswith("@khachhang.filedilam.vn"):
            return json_response({"error": "CUSTOMER_EMAIL_INVALID"}, 400)

        cust_name = order_data.get("customer_name") or ""
        success = send_payment_reminder_email(cust_email, cust_name, order_id, order_data)
        if success:
            now = datetime.now(timezone.utc)
            doc_ref.update({"reminder_sent_at": now})
            return json_response({"success": True, "email": cust_email})
        else:
            return json_response({"error": "FAILED_TO_SEND_EMAIL"}, 500)

    if path == "/admin/check-pending-reminders" and method == "POST":
        user = require_user(req)
        if not user or user.get("email") != "huynhkiencam151102@gmail.com":
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)
        res = process_pending_order_reminders(db)
        return json_response({"success": True, "result": res})

    if path == "/admin/update-order-email" and method == "POST":
        user = require_user(req)
        if not user or user.get("email") != "huynhkiencam151102@gmail.com":
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)
        data = req.get_json(silent=True) or {}
        order_id = str(data.get("order_id") or "").strip().upper()
        new_email = str(data.get("new_email") or "").strip().lower()
        resend_email = bool(data.get("resend_email", True))

        if not order_id:
            return json_response({"error": "MISSING_ORDER_ID"}, 400)
        if not new_email or "@" not in new_email or "." not in new_email:
            return json_response({"error": "INVALID_EMAIL"}, 400)

        doc_ref = db.collection("orders").document(order_id)
        doc = doc_ref.get()
        if not doc.exists:
            return json_response({"error": "ORDER_NOT_FOUND"}, 404)

        order_data = doc.to_dict()
        old_email = order_data.get("customer_email") or ""
        now = datetime.now(timezone.utc)

        update_payload = {
            "customer_email": new_email,
            "email_updated_at": now,
            "email_updated_by": user.get("email"),
            "previous_email": old_email
        }

        doc_ref.update(update_payload)
        order_data["customer_email"] = new_email

        # Đồng thời cập nhật vào customer_profiles nếu có liên kết user_id
        target_uid = order_data.get("user_id")
        if target_uid:
            try:
                db.collection("customer_profiles").document(target_uid).set({
                    "email": new_email,
                    "updated_at": now
                }, merge=True)
            except Exception as pe:
                print(f"[Admin Update Email] Lỗi cập nhật customer_profiles cho {target_uid}: {pe}")

        email_sent = False
        if resend_email:
            cust_name = order_data.get("customer_name") or ""
            is_paid = (order_data.get("status") or "").upper() == "PAID"
            if is_paid:
                email_sent = send_order_success_email(new_email, cust_name, order_id, order_data)
            else:
                email_sent = send_payment_reminder_email(new_email, cust_name, order_id, order_data)

        return json_response({
            "success": True,
            "order_id": order_id,
            "old_email": old_email,
            "new_email": new_email,
            "email_sent": email_sent
        })

    if path == "/admin/resend-delivery-email" and method == "POST":
        user = require_user(req)
        if not user or user.get("email") != "huynhkiencam151102@gmail.com":
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)
        data = req.get_json(silent=True) or {}
        order_id = str(data.get("order_id") or "").strip().upper()
        override_email = str(data.get("email") or "").strip().lower()

        if not order_id:
            return json_response({"error": "MISSING_ORDER_ID"}, 400)

        doc_ref = db.collection("orders").document(order_id)
        doc = doc_ref.get()
        if not doc.exists:
            return json_response({"error": "ORDER_NOT_FOUND"}, 404)

        order_data = doc.to_dict()
        target_email = override_email or order_data.get("customer_email") or ""
        if not target_email or "@" not in target_email:
            return json_response({"error": "INVALID_EMAIL"}, 400)

        cust_name = order_data.get("customer_name") or ""
        is_paid = (order_data.get("status") or "").upper() == "PAID"

        email_sent = False
        if is_paid:
            email_sent = send_order_success_email(target_email, cust_name, order_id, order_data)
        else:
            email_sent = send_payment_reminder_email(target_email, cust_name, order_id, order_data)

        return json_response({
            "success": True,
            "order_id": order_id,
            "email": target_email,
            "email_sent": email_sent
        })

    if path == "/webapp/sync-profile" and method == "POST":
        user = require_user(req)
        if not user or not user.get("uid"):
            return json_response({"error": "AUTH_REQUIRED"}, 401)
        data = req.get_json(silent=True) or {}
        uid = str(user["uid"]).strip()
        email = str(user.get("email") or data.get("email") or "").strip().lower()
        display_name = str(user.get("name") or data.get("displayName") or "").strip()
        photo_url = str(user.get("picture") or data.get("photoURL") or "").strip()
        last_industry = str(data.get("industry") or "retail_fnb").strip().lower()
        now = datetime.now(timezone.utc)

        ent_ref = db.collection("webapp_entitlements").document(uid)
        ent_doc = ent_ref.get()
        existing = ent_doc.to_dict() if ent_doc.exists else {}
        apps_map = dict(existing.get("apps") or {})

        # Tự động gộp quyền đang chờ (webapp_pending_entitlements/{email}) nếu khách đã thanh toán trước khi đăng nhập
        claimed_pending = False
        if email and "@" in email:
            pend_ref = db.collection("webapp_pending_entitlements").document(email)
            pend_doc = pend_ref.get()
            if pend_doc.exists:
                pend_data = pend_doc.to_dict() or {}
                pend_apps = pend_data.get("apps") or {}
                if isinstance(pend_apps, dict):
                    for aid, ainfo in pend_apps.items():
                        if isinstance(ainfo, dict):
                            apps_map[aid] = ainfo
                if pend_data.get("paymentHistory"):
                    existing_hist = list(existing.get("paymentHistory") or [])
                    existing_ids = {str(h.get("orderId") or "") for h in existing_hist if isinstance(h, dict)}
                    for ph in pend_data.get("paymentHistory") or []:
                        if isinstance(ph, dict) and str(ph.get("orderId") or "") not in existing_ids:
                            existing_hist.insert(0, ph)
                    existing["paymentHistory"] = existing_hist[:50]
                if pend_data.get("totalSpent"):
                    existing["totalSpent"] = int(existing.get("totalSpent") or 0) + int(pend_data.get("totalSpent") or 0)
                pend_ref.delete()
                claimed_pending = True

        if "pos" not in apps_map:
            apps_map["pos"] = {
                "tier": "free",
                "limits": get_plan_limits("pos", "free"),
                "industry": last_industry,
                "industries": [last_industry] if last_industry else [],
                "updatedAt": now,
            }

        profile_doc = {
            "uid": uid,
            "email": email,
            "displayName": display_name or str(existing.get("displayName") or ""),
            "photoURL": photo_url or str(existing.get("photoURL") or ""),
            "lastIndustry": last_industry,
            "lastLoginAt": now,
            "apps": apps_map,
            "updatedAt": now,
        }
        if not existing.get("firstLoginAt"):
            profile_doc["firstLoginAt"] = now
        if existing.get("paymentHistory"):
            profile_doc["paymentHistory"] = existing["paymentHistory"]
        if existing.get("totalSpent"):
            profile_doc["totalSpent"] = existing["totalSpent"]

        ent_ref.set(profile_doc, merge=True)
        return json_response({
            "ok": True,
            "uid": uid,
            "tier": (apps_map.get("pos") or {}).get("tier", "free"),
            "claimedPending": claimed_pending,
        })

    if path == "/admin/generate-magic-link" and method == "POST":
        user = require_user(req)
        if not user or user.get("email") != "huynhkiencam151102@gmail.com":
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)
        data = req.get_json(silent=True) or {}
        target_uid = str(data.get("user_id") or "").strip()
        order_id = str(data.get("order_id") or "").strip()

        if not target_uid and order_id:
            order_doc = db.collection("orders").document(order_id).get()
            if order_doc.exists:
                target_uid = order_doc.to_dict().get("user_id")

        if not target_uid:
            return json_response({"error": "MISSING_USER_ID"}, 400)

        try:
            # Tạo Custom Token của Firebase Auth có hạn sử dụng
            custom_token = auth.create_custom_token(target_uid)
            token_str = custom_token.decode("utf-8") if isinstance(custom_token, bytes) else str(custom_token)
            magic_url = f"https://filedilam.web.app/?magic={token_str}&tab=my-files"
            return json_response({
                "magic_url": magic_url,
                "user_id": target_uid
            })
        except Exception as e:
            return json_response({"error": "FAILED_TO_CREATE_MAGIC_TOKEN", "detail": str(e)}, 500)

    if path == "/profile" and method in ("GET", "PUT"):
        user = require_user(req)
        if not user:
            return json_response({"error": "AUTH_REQUIRED"}, 401)
        profile_ref = db.collection("customer_profiles").document(user["uid"])
        if method == "GET":
            profile_doc = profile_ref.get()
            if not profile_doc.exists:
                return json_response({"error": "PROFILE_NOT_FOUND"}, 404)
            return json_response(profile_doc.to_dict())

        data = req.get_json(silent=True) or {}
        phone = "".join(ch for ch in str(data.get("phone", "")) if ch.isdigit())
        if len(phone) < 9 or len(phone) > 11:
            return json_response({"error": "INVALID_PHONE"}, 400)
        now = datetime.now(timezone.utc)
        existing = profile_ref.get()
        payload = {
            "user_id": user["uid"],
            "email": user.get("email", ""),
            "phone": phone,
            "auth_provider": data.get("auth_provider", "unknown"),
            "updated_at": now,
        }
        if not existing.exists:
            payload["created_at"] = now
        profile_ref.set(payload, merge=True)
        return json_response(payload)

    if path == "/orders" and method == "POST":
        data = req.get_json(silent=True) or {}
        user = require_user(req)
        if not user:
            guest_email = str(data.get("customer_email") or "").strip().lower()
            if not guest_email or "@" not in guest_email or "." not in guest_email:
                return json_response({"error": "AUTH_REQUIRED"}, 401)
            guest_hash = hashlib.sha256(guest_email.encode("utf-8")).hexdigest()[:20]
            user = {"uid": f"guest_{guest_hash}", "email": guest_email, "is_guest": True}
        profile_ref = db.collection("customer_profiles").document(user["uid"])
        profile_doc = profile_ref.get()
        
        phone = ""
        if profile_doc.exists:
            profile = profile_doc.to_dict()
            phone = "".join(ch for ch in str(profile.get("phone", "")) if ch.isdigit())
        
        if len(phone) < 9 or len(phone) > 11:
            req_phone = "".join(ch for ch in str(data.get("customer_phone", "")) if ch.isdigit())
            if 9 <= len(req_phone) <= 11:
                phone = req_phone
            elif user.get("phone_number"):
                user_p = "".join(ch for ch in str(user.get("phone_number", "")) if ch.isdigit())
                if 9 <= len(user_p) <= 11:
                    phone = user_p
            elif user.get("email", "").endswith("@khachhang.filedilam.vn"):
                email_p = "".join(ch for ch in user["email"].split("@")[0] if ch.isdigit())
                if 9 <= len(email_p) <= 11:
                    phone = email_p

            # Graceful fallback: never block an authenticated customer from creating an order
            if len(phone) < 9 or len(phone) > 11:
                phone = "09" + "".join(random.choices(string.digits, k=8))

            now = datetime.now(timezone.utc)
            profile_payload = {
                "user_id": user["uid"],
                "email": data.get("customer_email") or user.get("email", ""),
                "phone": phone,
                "auth_provider": data.get("auth_provider", "quick_checkout"),
                "updated_at": now,
            }
            if not profile_doc.exists:
                profile_payload["created_at"] = now
            profile_ref.set(profile_payload, merge=True)

        now = datetime.now(timezone.utc)
        req_product_id = str(data.get("product_id") or "")
        req_amount = int(data.get("amount") or 0)
        req_package_type = str(data.get("package_type") or "standard")
        req_package_name = str(data.get("package_name") or ("Bản Kèm 1-1 (1 buổi 1 tiếng)" if req_package_type == "coaching" else "Bản Tự Dùng"))

        codes = data.get("coupon_codes") or ([data["coupon_code"]] if data.get("coupon_code") else [])
        if not isinstance(codes, list):
            return json_response({"error": "Mã giảm giá không hợp lệ."}, 400)

        # Khóa mã giảm giá Google Sheets (MEMBER40, v.v.) tuyệt đối không áp cho gói Web App SaaS
        raw_items_check = data.get("items") if isinstance(data.get("items"), list) else []
        is_webapp_order = (
            req_product_id.lower() in WEBAPP_PLAN_SKUS
            or str(data.get("product_type") or "").strip().lower() == "web_app"
            or any(
                isinstance(it, dict) and (
                    str(it.get("product_id") or "").strip().lower() in WEBAPP_PLAN_SKUS
                    or str(it.get("product_type") or "").strip().lower() == "web_app"
                )
                for it in raw_items_check
            )
        )
        if is_webapp_order:
            codes = []
            data["coupon_code"] = None
            data["coupon_codes"] = []
            data["discount_amount"] = 0

        quoted_items = None
        quoted_discount = 0
        if (codes or data.get("discount_amount")) and not is_webapp_order:
            try:
                today = (now + timedelta(hours=7)).date().isoformat()
                quoted_items, quoted_discount = build_promotion_order(db, data, codes, today, user["uid"], now)
            except (ValueError, KeyError, TypeError) as error:
                return json_response({"error": str(error)}, 400)

        # Check for existing PENDING order to reuse (prevents lost/duplicate orders on mobile app-switching)
        user_orders = db.collection("orders").where("user_id", "==", user["uid"]).stream()
        for doc in user_orders:
            o_data = doc.to_dict()
            if o_data.get("status") == "PENDING":
                if (o_data.get("coupon_codes") or []) != codes:
                    continue
                if quoted_items is not None and (o_data.get("items") != quoted_items or o_data.get("package_type") != req_package_type):
                    continue
                if str(o_data.get("product_id") or "") == req_product_id and int(o_data.get("amount") or 0) == req_amount:
                    c_at = o_data.get("created_at")
                    age_sec = 999999
                    if hasattr(c_at, "timestamp"):
                        age_sec = (now - c_at).total_seconds()
                    elif hasattr(c_at, "seconds"):
                        age_sec = now.timestamp() - c_at.seconds
                    elif isinstance(c_at, str):
                        try:
                            age_sec = (now - datetime.fromisoformat(c_at.replace("Z", "+00:00"))).total_seconds()
                        except Exception:
                            pass
                    if age_sec <= 600:
                        reused_update = {
                            "customer_name": str(data.get("customer_name") or ""),
                            "customer_email": data.get("customer_email") or user.get("email", ""),
                            "customer_phone": phone,
                        }
                        reused_combo = extract_combo_items(data)
                        if reused_combo:
                            reused_update["combo_items"] = reused_combo
                            reused_update["is_combo"] = True
                        doc.reference.set(reused_update, merge=True)
                        c_at_str = c_at.isoformat() if hasattr(c_at, "isoformat") else str(c_at)
                        return json_response({
                            "order_id": o_data.get("id"),
                            "amount": o_data.get("amount", req_amount),
                            "transfer_note": o_data.get("id"),
                            "package_type": o_data.get("package_type", req_package_type),
                            "package_name": o_data.get("package_name", req_package_name),
                            "created_at": c_at_str,
                            "reused": True
                        })

        raw_items = data.get("items")
        items = []
        server_items_total = 0
        if isinstance(raw_items, list) and len(raw_items) > 0:
            for it in raw_items:
                if isinstance(it, dict):
                    it_pid = str(it.get("product_id") or "").strip()
                    try:
                        it_qty = int(it.get("quantity") or it.get("qty") or 1)
                    except (ValueError, TypeError):
                        it_qty = 0
                    if it_qty <= 0:
                        return json_response({"error": "INVALID_QUANTITY"}, 400)
                    sku_cfg = WEBAPP_PLAN_SKUS.get(it_pid.lower())
                    p_snap = None if sku_cfg else (db.collection("products").document(it_pid).get() if it_pid else None)
                    if sku_cfg:
                        base_price = int(sku_cfg["price"])
                        resolved_url = sku_cfg["appUrl"]
                        resolved_name = sku_cfg["name"]
                        resolved_type = "web_app"
                    elif p_snap and p_snap.exists:
                        p_data = p_snap.to_dict() or {}
                        base_price = int(p_data.get("price") or 0)
                        if req_package_type == "coaching" and int(p_data.get("coachingPrice") or 0) > 0:
                            base_price = int(p_data.get("coachingPrice") or 0)
                        resolved_url = get_product_delivery_url(db, it_pid, p_data)
                        resolved_name = str(p_data.get("name") or it.get("product_name") or "")
                        resolved_type = str(p_data.get("type") or it.get("product_type") or "google_sheets")
                    else:
                        base_price = max(0, int(it.get("price") or 0))
                        resolved_url = str(it.get("product_file_url") or "")
                        resolved_name = str(it.get("product_name") or "")
                        resolved_type = str(it.get("product_type") or "google_sheets")
                    server_items_total += base_price * it_qty
                    item_dict = {
                        "product_id": it_pid,
                        "product_name": resolved_name,
                        "product_file_url": resolved_url,
                        "product_type": resolved_type,
                        "qty": it_qty,
                        "price": base_price
                    }
                    if sku_cfg:
                        item_dict["webapp_app_id"] = sku_cfg["appId"]
                        item_dict["webapp_tier"] = sku_cfg["tier"]
                        item_dict["webapp_billing_cycle"] = sku_cfg["billing_cycle"]
                        item_dict["webapp_duration_days"] = sku_cfg["duration_days"]
                        item_dict["webapp_url"] = sku_cfg["appUrl"]
                        item_dict["webapp_industry"] = str(it.get("webapp_industry") or "all_industries")
                    elif resolved_type == "web_app":
                        item_dict["webapp_app_id"] = str(it.get("webapp_app_id") or "pos")
                        item_dict["webapp_tier"] = str(it.get("webapp_tier") or "plus")
                        item_dict["webapp_billing_cycle"] = str(it.get("webapp_billing_cycle") or "monthly")
                        item_dict["webapp_duration_days"] = int(it.get("webapp_duration_days") or 30)
                        item_dict["webapp_url"] = str(it.get("webapp_url") or "/")
                        item_dict["webapp_industry"] = str(it.get("webapp_industry") or "all_industries")
                    if it.get("combo_items"):
                        item_dict["combo_items"] = it.get("combo_items")
                    if it.get("is_combo"):
                        item_dict["is_combo"] = True
                    items.append(item_dict)

        # Server-side price verification: never trust client-submitted amount for catalog items
        verified_amount = req_amount
        resolved_single_url = str(data.get("product_file_url") or "")
        if quoted_items is not None:
            quoted_sum = sum(max(0, int(q.get("price") or 0)) * max(1, int(q.get("qty") or q.get("quantity") or 1)) for q in quoted_items)
            if quoted_sum > 0:
                verified_amount = max(0, quoted_sum - max(0, int(quoted_discount or 0)))
        elif items and server_items_total > 0:
            verified_amount = server_items_total
        elif req_product_id:
            single_sku_cfg = WEBAPP_PLAN_SKUS.get(req_product_id.lower())
            if single_sku_cfg:
                verified_amount = int(single_sku_cfg["price"])
                resolved_single_url = single_sku_cfg["appUrl"]
            else:
                sp_snap = db.collection("products").document(req_product_id).get()
                if sp_snap.exists:
                    sp_data = sp_snap.to_dict() or {}
                    sp_price = int(sp_data.get("price") or 0)
                    if req_package_type == "coaching" and int(sp_data.get("coachingPrice") or 0) > 0:
                        sp_price = int(sp_data.get("coachingPrice") or 0)
                    if sp_price > 0:
                        verified_amount = sp_price
                    resolved_single_url = get_product_delivery_url(db, req_product_id, sp_data) or resolved_single_url

        if verified_amount <= 0:
            return json_response({"error": "INVALID_ORDER_AMOUNT"}, 400)
        req_amount = verified_amount

        customer_email = data.get("customer_email") or user.get("email", "")
        order_id = generate_order_id(phone)
        while db.collection("orders").document(order_id).get().exists:
            order_id = generate_order_id(phone)
            
        doc_ref = db.collection("orders").document(order_id)
        order_doc_data = {
            "id": order_id,
            "customer_name": str(data.get("customer_name") or ""),
            "customer_email": customer_email,
            "customer_phone": phone,
            "user_id": user["uid"],
            "product_id": req_product_id,
            "product_name": data.get("product_name", ""),
            "product_file_url": resolved_single_url,
            "product_type": data.get("product_type", "excel"),
            "amount": req_amount,
            "coupon_code": data.get("coupon_code"),
            "coupon_codes": data.get("coupon_codes") if isinstance(data.get("coupon_codes"), list) else [],
            "discount_amount": int(data.get("discount_amount") or 0),
            "package_type": req_package_type,
            "package_name": req_package_name,
            "flow_type": str(data.get("flow_type") or "") if data.get("flow_type") in ("flow_1", "flow_2", "flow_3") else "",
            "status": "PENDING",
            "created_at": now
        }
        order_combo_items = extract_combo_items(data)
        if order_combo_items:
            order_doc_data["combo_items"] = order_combo_items
            order_doc_data["is_combo"] = True

        if quoted_items is not None:
            order_doc_data.update(product_id=quoted_items[0]["product_id"],
                                  product_file_url=quoted_items[0]["product_file_url"],
                                  product_type=quoted_items[0]["product_type"],
                                  items=quoted_items, discount_amount=quoted_discount,
                                  coupon_codes=codes, coupon_code=codes[0] if codes else None)
        elif items:
            order_doc_data["items"] = items

        top_sku = WEBAPP_PLAN_SKUS.get(req_product_id.lower())
        if top_sku:
            order_doc_data["product_type"] = "web_app"
            order_doc_data["product_name"] = top_sku["name"]
            order_doc_data["webapp_app_id"] = top_sku["appId"]
            order_doc_data["webapp_tier"] = top_sku["tier"]
            order_doc_data["webapp_billing_cycle"] = top_sku["billing_cycle"]
            order_doc_data["webapp_duration_days"] = top_sku["duration_days"]
            order_doc_data["webapp_url"] = top_sku["appUrl"]
            order_doc_data["webapp_industry"] = str(data.get("webapp_industry") or "all_industries").strip().lower()
            order_doc_data["webapp_version"] = str(data.get("webapp_version") or "v1.2.0").strip()
            order_doc_data["webapp_core_version"] = str(data.get("webapp_core_version") or "v1.2.0").strip()
            order_doc_data["order_source"] = str(data.get("order_source") or "ecom_checkout").strip()
        elif is_webapp_order:
            order_doc_data["webapp_industry"] = str(data.get("webapp_industry") or "all_industries").strip().lower()
            order_doc_data["webapp_version"] = str(data.get("webapp_version") or "v1.2.0").strip()
            order_doc_data["order_source"] = str(data.get("order_source") or "ecom_checkout").strip()

        doc_ref.set(order_doc_data)

        # Lưu ý luồng Automation 100%: Khi khách vừa bấm xác nhận đặt hàng, hệ thống KHÔNG bắn email ngay để tránh spam.
        # Sau 10-15 phút, Cron Job (check_pending_orders_reminder) sẽ tự động kiểm tra trạng thái đơn:
        # - Nếu ĐÃ THANH TOÁN (PAID) -> Đã có mail báo tiền về SePay cho Admin & mail bàn giao cho khách.
        # - Nếu CHƯA THANH TOÁN (PENDING) -> Tự động gửi email nhắc thanh toán kèm VietQR cho khách & báo Admin kèm Zalo 1 chạm.
        
        return json_response({
            "order_id": order_id,
            "amount": req_amount,
            "transfer_note": order_id,
            "package_type": req_package_type,
            "package_name": req_package_name,
            "created_at": now.isoformat(),
            "reused": False
        })
        
    elif path.startswith("/orders/") and method == "GET":
        user = require_user(req)
        order_id = path.split("/")[-1]
        doc = db.collection("orders").document(order_id).get()
        if not doc.exists:
            return json_response({"error": "ORDER_NOT_FOUND"}, 404)
        
        order_data = doc.to_dict()
        if user:
            if order_data.get("user_id") != user["uid"]:
                return json_response({"error": "FORBIDDEN"}, 403)
        else:
            req_email = str(req.args.get("email") or "").strip().lower()
            order_email = str(order_data.get("customer_email") or "").strip().lower()
            if not (str(order_data.get("user_id") or "").startswith("guest_") and req_email and req_email == order_email):
                return json_response({"error": "AUTH_REQUIRED"}, 401)
        return json_response({
            "order_id": order_data.get("id"),
            "status": order_data.get("status"),
            "amount": order_data.get("amount"),
            "product_id": order_data.get("product_id", ""),
            "product_name": order_data.get("product_name", ""),
            "product_type": order_data.get("product_type", "excel"),
            "package_type": order_data.get("package_type", "standard"),
            "package_name": order_data.get("package_name", "Bản Tự Dùng"),
            "items": order_data.get("items") if order_data.get("status") == "PAID" else None,
            "product_file_url": order_data.get("product_file_url") if order_data.get("status") == "PAID" else None
        })
        
    elif path == "/webapp/claim-entitlement" and method == "POST":
        user = require_user(req)
        if not user:
            return json_response({"error": "AUTH_REQUIRED"}, 401)
        uid = user["uid"]
        email = str(user.get("email") or "").strip().lower()
        ent_ref = db.collection("webapp_entitlements").document(uid)
        ent_doc = ent_ref.get()
        ent_data = ent_doc.to_dict() if ent_doc.exists else {"uid": uid, "email": email, "apps": {}}
        apps_map = dict(ent_data.get("apps") or {})

        claimed = []
        if email and "@" in email:
            safe_email_doc_id = "email_" + re.sub(r"[^a-z0-9@._-]", "", email)
            source_refs = [
                db.collection("webapp_pending_entitlements").document(email),
                db.collection("webapp_entitlements").document(safe_email_doc_id),
            ]
            merged_any = False
            for src_ref in source_refs:
                src_doc = src_ref.get()
                if not src_doc.exists:
                    continue
                src_apps = dict((src_doc.to_dict() or {}).get("apps") or {})
                for app_id, payload_app in src_apps.items():
                    cur_app = dict(apps_map.get(app_id) or {})
                    cur_tier = cur_app.get("tier", "free")
                    new_tier = payload_app.get("tier", "starter")
                    if should_upgrade_tier(cur_tier, new_tier) or not cur_app:
                        apps_map[app_id] = payload_app
                        claimed.append(app_id)
                    else:
                        prev_inds = list(cur_app.get("industries") or [])
                        new_inds = [x for x in (payload_app.get("industries") or []) if x not in prev_inds]
                        if new_inds:
                            cur_app["industries"] = prev_inds + new_inds
                            apps_map[app_id] = cur_app
                            claimed.append(app_id)
                merged_any = True
                src_ref.delete()

            if merged_any:
                ent_ref.set({
                    "uid": uid,
                    "email": email,
                    "apps": apps_map,
                    "updatedAt": datetime.now(timezone.utc)
                }, merge=True)

        return json_response({
            "success": True,
            "uid": uid,
            "apps": apps_map,
            "claimed": claimed
        })

    elif path == "/my-orders" and method == "GET":
        user = require_user(req)
        if not user:
            return json_response({"error": "AUTH_REQUIRED"}, 401)
        
        docs = db.collection("orders").where("user_id", "==", user["uid"]).where("status", "==", "PAID").stream()
        orders = []
        for doc in docs:
            order_data = doc.to_dict()
            orders.append({
                "order_id": order_data.get("id"),
                "status": "PAID",
                "product_id": order_data.get("product_id", ""),
                "product_name": order_data.get("product_name"),
                "product_file_url": order_data.get("product_file_url"),
                "product_type": order_data.get("product_type", "excel"),
                "package_type": order_data.get("package_type", "standard"),
                "package_name": order_data.get("package_name", "Bản Tự Dùng"),
                "items": order_data.get("items") or [],
                "amount": order_data.get("amount"),
                "paid_at": order_data.get("paid_at"),
                "has_reviewed": bool(order_data.get("has_reviewed")),
                "review_stars": order_data.get("review_stars", 0),
                "review_comment": order_data.get("review_comment", ""),
                "created_at": order_data.get("created_at")
            })
            
        orders.sort(key=lambda x: str(x.get("created_at") or ""), reverse=True)
        return json_response(orders)

    elif path == "/webapp/feedback" and method == "POST":
        user = require_user(req)
        if not user:
            return json_response({"error": "AUTH_REQUIRED"}, 401)
        data = req.get_json(silent=True) or {}
        message = str(data.get("message") or "").strip()[:1000]
        app_id = str(data.get("appId") or "pos").strip()
        if not message:
            return json_response({"error": "EMPTY_MESSAGE"}, 400)
        sender_email = str(user.get("email") or "").strip() or "unknown"
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = f"[WEBAPP REQUEST] ({app_id}) từ {sender_email}"
            msg["From"] = f'"File Đi Làm" <{SMTP_USER}>'
            msg["To"] = SMTP_USER
            if "@" in sender_email:
                msg["Reply-To"] = sender_email
            msg["Date"] = email.utils.formatdate(localtime=True)
            body_txt = f"Người gửi: {sender_email} (uid: {user.get('uid')})\nApp: {app_id}\n\nNội dung:\n{message}"
            body_html = f"<p><b>Người gửi:</b> {escape(sender_email)} ({escape(str(user.get('uid')))} )</p><p><b>App:</b> {escape(app_id)}</p><pre style='font-family:sans-serif;white-space:pre-wrap;background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #e2e8f0;'>{escape(message)}</pre>"
            msg.attach(MIMEText(body_txt, "plain", "utf-8"))
            msg.attach(MIMEText(body_html, "html", "utf-8"))
            if SMTP_PASS:
                server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15)
                server.login(SMTP_USER, SMTP_PASS)
                server.sendmail(SMTP_USER, [SMTP_USER], msg.as_string())
                server.quit()
        except Exception as e:
            print(f"[WebApp Feedback Email] Lỗi gửi mail: {e}")
        return json_response({"ok": True})

    elif path == "/reviews" and method == "POST":
        user = require_user(req)
        if not user:
            return json_response({"error": "AUTH_REQUIRED"}, 401)
        data = req.get_json(silent=True) or {}
        order_id = str(data.get("order_id", "")).strip().upper()
        if not order_id:
            return json_response({"error": "MISSING_ORDER_ID"}, 400)
            
        try:
            stars = int(data.get("stars", 5))
            if stars < 1 or stars > 5:
                stars = 5
        except (ValueError, TypeError):
            stars = 5

        comment = str(data.get("comment", "")).strip()[:500]

        order_doc = db.collection("orders").document(order_id).get()
        if not order_doc.exists:
            return json_response({"error": "ORDER_NOT_FOUND"}, 404)
        order = order_doc.to_dict()

        if order.get("user_id") != user["uid"] and order.get("customer_email") != user.get("email"):
            return json_response({"error": "PERMISSION_DENIED"}, 403)
        if order.get("status") != "PAID":
            return json_response({"error": "ORDER_NOT_PAID"}, 400)

        product_id = order.get("product_id") or data.get("product_id")
        now = datetime.now(timezone.utc)

        db.collection("reviews").document(order_id).set({
            "id": order_id,
            "order_id": order_id,
            "user_id": user["uid"],
            "customer_phone": order.get("customer_phone", ""),
            "product_id": product_id,
            "product_name": order.get("product_name", ""),
            "stars": stars,
            "comment": comment,
            "created_at": now
        })

        db.collection("orders").document(order_id).set({
            "has_reviewed": True,
            "review_stars": stars,
            "review_comment": comment,
            "reviewed_at": now
        }, merge=True)

        rating_avg = stars
        rating_count = 1
        if product_id:
            try:
                rev_stream = db.collection("reviews").where("product_id", "==", product_id).stream()
                all_stars = [r.to_dict().get("stars", 5) for r in rev_stream if r.to_dict().get("stars")]
                if all_stars:
                    rating_count = len(all_stars)
                    rating_avg = round(sum(all_stars) / rating_count, 1)
                db.collection("products").document(product_id).set({
                    "rating_avg": rating_avg,
                    "rating_count": rating_count
                }, merge=True)
            except Exception as re_err:
                print(f"Error updating product ratings: {re_err}")

        return json_response({
            "success": True,
            "order_id": order_id,
            "stars": stars,
            "comment": comment,
            "rating_avg": rating_avg,
            "rating_count": rating_count
        })

    elif path == "/admin/stats" and method == "GET":
        user = require_user(req)
        if not user or user.get("email") != "huynhkiencam151102@gmail.com":
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)
        
        now = datetime.now(timezone.utc)
        today_str = now.strftime("%Y-%m-%d")
        month_str = now.strftime("%Y-%m")
        
        orders_stream = db.collection("orders").stream()
        total_revenue = 0
        today_revenue = 0
        month_revenue = 0
        paid_orders_count = 0
        total_orders_count = 0
        unique_customers = set()
        product_sales = {}
        daily_revenue_map = {}
        
        for i in range(13, -1, -1):
            day = (now - timedelta(days=i)).strftime("%Y-%m-%d")
            daily_revenue_map[day] = {"date": day, "revenue": 0, "count": 0}

        for doc in orders_stream:
            total_orders_count += 1
            o = doc.to_dict()
            status = str(o.get("status", "")).upper()
            amount = int(o.get("amount") or 0)
            
            created_at = o.get("created_at") or o.get("paid_at")
            created_str = extract_date_str(created_at)
            created_month = created_str[:7]
            
            if status == "PAID":
                paid_orders_count += 1
                total_revenue += amount
                
                cust_id = o.get("customer_phone") or o.get("customer_email") or o.get("user_id")
                if cust_id:
                    unique_customers.add(cust_id)
                    
                if created_str == today_str:
                    today_revenue += amount
                if created_month == month_str:
                    month_revenue += amount
                    
                if created_str in daily_revenue_map:
                    daily_revenue_map[created_str]["revenue"] += amount
                    daily_revenue_map[created_str]["count"] += 1
                    
                # Ghi nhận doanh số / lượt mua cho từng sản phẩm (bao gồm tách các item trong combo)
                order_items = o.get("items")
                if isinstance(order_items, list) and len(order_items) > 0:
                    item_count = len(order_items)
                    for it in order_items:
                        sub_pid = it.get("product_id") or "other"
                        sub_pname = it.get("product_name") or "File con"
                        # Phân bổ doanh thu nếu có giá item hoặc chia đều
                        sub_price = int(it.get("price") or 0)
                        sub_rev = sub_price if sub_price > 0 else round(amount / item_count)
                        if sub_pid not in product_sales:
                            product_sales[sub_pid] = {
                                "id": sub_pid,
                                "name": sub_pname,
                                "count": 0,
                                "revenue": 0,
                                "price": sub_price or amount
                            }
                        product_sales[sub_pid]["count"] += 1
                        product_sales[sub_pid]["revenue"] += sub_rev
                else:
                    pid = o.get("product_id") or "other"
                    pname = o.get("product_name") or "File tổng hợp"
                    if pid not in product_sales:
                        product_sales[pid] = {
                            "id": pid,
                            "name": pname,
                            "count": 0,
                            "revenue": 0,
                            "price": amount
                        }
                    product_sales[pid]["count"] += 1
                    product_sales[pid]["revenue"] += amount

        best_sellers = sorted(product_sales.values(), key=lambda x: x["revenue"], reverse=True)[:10]
        daily_list = sorted(daily_revenue_map.values(), key=lambda x: x["date"])
        
        return json_response({
            "total_revenue": total_revenue,
            "today_revenue": today_revenue,
            "month_revenue": month_revenue,
            "paid_orders_count": paid_orders_count,
            "total_orders_count": total_orders_count,
            "customers_count": len(unique_customers),
            "aov": round(total_revenue / paid_orders_count) if paid_orders_count > 0 else 0,
            "daily_revenue": daily_list,
            "best_sellers": best_sellers
        })

    elif path == "/admin/orders" and method == "GET":
        user = require_user(req)
        if not user or user.get("email") != "huynhkiencam151102@gmail.com":
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)
            
        orders_stream = db.collection("orders").stream()
        orders = []
        for doc in orders_stream:
            o = doc.to_dict()
            orders.append({
                "order_id": doc.id,
                "amount": o.get("amount", 0),
                "status": o.get("status", "PENDING"),
                "product_id": o.get("product_id", ""),
                "product_name": o.get("product_name", ""),
                "package_type": o.get("package_type", "standard"),
                "package_name": o.get("package_name", "Bản Tự Dùng"),
                "flow_type": o.get("flow_type") or "",
                "product_file_url": o.get("product_file_url", ""),
                "product_type": o.get("product_type", "excel"),
                "items": o.get("items") or [],
                "customer_name": o.get("customer_name", ""),
                "customer_phone": o.get("customer_phone", ""),
                "customer_email": o.get("customer_email", ""),
                "user_id": o.get("user_id", ""),
                "coupon_code": o.get("coupon_code") or "",
                "coupon_codes": o.get("coupon_codes") or [],
                "discount_amount": int(o.get("discount_amount") or 0),
                "has_reviewed": bool(o.get("has_reviewed")),
                "review_stars": o.get("review_stars", 0),
                "review_comment": o.get("review_comment", ""),
                "created_at": serialize_datetime(o.get("created_at")),
                "paid_at": serialize_datetime(o.get("paid_at"))
            })
        orders.sort(key=lambda x: str(x.get("created_at") or ""), reverse=True)
        return json_response(orders)

    elif path == "/track" and method == "POST":
        payload = req.get_json(silent=True) or {}
        event_type = str(payload.get("type") or "page_view")
        session_id = str(payload.get("session_id") or "")
        source = str(payload.get("source") or "direct").lower()
        now = datetime.now(timezone.utc)
        today_str = now.strftime("%Y-%m-%d")
        
        from google.cloud import firestore as gc_firestore
        daily_ref = db.collection("daily_analytics").document(today_str)
        
        if event_type == "page_view":
            is_new = bool(payload.get("is_new_session"))
            update_data = {
                "date": today_str,
                "page_views": gc_firestore.Increment(1),
                f"sources.{source}": gc_firestore.Increment(1),
                "updated_at": now
            }
            if is_new:
                update_data["unique_sessions"] = gc_firestore.Increment(1)
            daily_ref.set(update_data, merge=True)
            
        elif event_type == "dwell_time":
            seconds = int(payload.get("seconds") or 0)
            if 0 < seconds <= 1800:
                daily_ref.set({
                    "date": today_str,
                    "total_dwell_seconds": gc_firestore.Increment(seconds),
                    "dwell_samples": gc_firestore.Increment(1),
                    "updated_at": now
                }, merge=True)
                
        elif event_type == "view_detail":
            daily_ref.set({
                "date": today_str,
                "view_detail_count": gc_firestore.Increment(1),
                "updated_at": now
            }, merge=True)

        elif event_type == "buy_now":
            daily_ref.set({
                "date": today_str,
                "buy_now_count": gc_firestore.Increment(1),
                "add_to_cart_count": gc_firestore.Increment(1),
                "updated_at": now
            }, merge=True)

        elif event_type == "open_cart_drawer":
            flow_type = str(payload.get("flow_type") or "")
            update_data = {
                "date": today_str,
                "open_cart_count": gc_firestore.Increment(1),
                "updated_at": now
            }
            if flow_type == "flow_1":
                update_data["open_cart_flow_1"] = gc_firestore.Increment(1)
            elif flow_type == "flow_2":
                update_data["open_cart_flow_2"] = gc_firestore.Increment(1)
            daily_ref.set(update_data, merge=True)

        elif event_type == "add_to_cart":
            prod_id = str(payload.get("product_id") or "")
            prod_name = str(payload.get("product_name") or "")
            cart_total = int(payload.get("cart_total") or 0)
            items = payload.get("items") or []
            action_source = str(payload.get("action_source") or "home")
            
            update_data = {
                "date": today_str,
                "add_to_cart_count": gc_firestore.Increment(1),
                "updated_at": now
            }
            if action_source == "detail":
                update_data["add_to_cart_detail"] = gc_firestore.Increment(1)
            else:
                update_data["add_to_cart_home"] = gc_firestore.Increment(1)
            if prod_id:
                safe_pid = re.sub(r'[^A-Za-z0-9_-]', '_', prod_id)
                update_data[f"cart_products.{safe_pid}"] = gc_firestore.Increment(1)
            daily_ref.set(update_data, merge=True)
            
            if session_id:
                db.collection("cart_sessions").document(session_id).set({
                    "session_id": session_id,
                    "status": "IN_CART",
                    "source": source,
                    "items": items,
                    "cart_total": cart_total,
                    "last_product_id": prod_id,
                    "last_product_name": prod_name,
                    "created_at": now,
                    "updated_at": now
                }, merge=True)

        elif event_type == "checkout_opened":
            daily_ref.set({
                "date": today_str,
                "checkout_opened_count": gc_firestore.Increment(1),
                "updated_at": now
            }, merge=True)
            if session_id:
                db.collection("cart_sessions").document(session_id).set({
                    "status": "CHECKOUT_OPENED",
                    "updated_at": now
                }, merge=True)

        elif event_type == "button_click":
            btn_key = re.sub(r'[^a-zA-Z0-9_]', '_', str(payload.get("button_key") or "unknown"))[:40]
            daily_ref.set({
                "date": today_str,
                "button_clicks": {
                    btn_key: gc_firestore.Increment(1)
                },
                "updated_at": now
            }, merge=True)

        elif event_type == "screen_dwell":
            scr = str(payload.get("screen") or "home")
            if scr not in ("home", "detail", "checkout"):
                scr = "home"
            sec = int(payload.get("seconds") or 0)
            if 0 < sec <= 1800:
                daily_ref.set({
                    "date": today_str,
                    "screen_dwell": {
                        f"{scr}_seconds": gc_firestore.Increment(sec),
                        f"{scr}_samples": gc_firestore.Increment(1),
                    },
                    "updated_at": now
                }, merge=True)

        return json_response({"status": "ok"})

    elif path == "/admin/analytics" and method == "GET":
        user = require_user(req)
        if not user or user.get("email") != "huynhkiencam151102@gmail.com":
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)
            
        from google.cloud import firestore as gc_firestore
        docs = db.collection("daily_analytics").order_by("date", direction=gc_firestore.Query.DESCENDING).limit(60).stream()
        daily_metrics = [d.to_dict() for d in docs]
        
        cart_docs = db.collection("cart_sessions").order_by("updated_at", direction=gc_firestore.Query.DESCENDING).limit(50).stream()
        cart_sessions = []
        for cd in cart_docs:
            cdata = cd.to_dict()
            cart_sessions.append({
                "session_id": cdata.get("session_id"),
                "status": cdata.get("status"),
                "source": cdata.get("source"),
                "cart_total": cdata.get("cart_total", 0),
                "items": cdata.get("items", []),
                "last_product_name": cdata.get("last_product_name"),
                "updated_at": serialize_datetime(cdata.get("updated_at"))
            })
            
        return json_response({
            "daily_metrics": daily_metrics,
            "cart_sessions": cart_sessions
        })
        
    elif path == "/admin/migrate-product-secrets" and method == "POST":
        user = require_user(req)
        if not is_admin_user(user):
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)
        migrated = 0
        for p_doc in db.collection("products").stream():
            pdata = p_doc.to_dict() or {}
            secret_fields = {}
            for k in ("sheetUrl", "delivery_link", "fileUrl", "product_file_url"):
                if pdata.get(k):
                    secret_fields[k] = pdata[k]
            if secret_fields:
                db.collection("product_secrets").document(p_doc.id).set({
                    **secret_fields,
                    "productId": p_doc.id,
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                }, merge=True)
                p_doc.reference.update({
                    "sheetUrl": firestore.DELETE_FIELD,
                    "delivery_link": firestore.DELETE_FIELD,
                    "fileUrl": firestore.DELETE_FIELD,
                    "product_file_url": firestore.DELETE_FIELD,
                    "hasDeliveryLink": True,
                })
                migrated += 1
        return json_response({"ok": True, "migrated": migrated})

    elif path == "/webhooks/sepay" and method == "POST":
        expected_sepay_key = os.environ.get("SEPAY_API_KEY", "").strip()
        if expected_sepay_key:
            auth_hdr = str(req.headers.get("Authorization") or "").strip()
            provided_key = auth_hdr
            for prefix in ("Apikey ", "Bearer "):
                if auth_hdr.startswith(prefix):
                    provided_key = auth_hdr[len(prefix):].strip()
                    break
            if not provided_key or not hmac.compare_digest(provided_key, expected_sepay_key):
                return json_response({"error": "UNAUTHORIZED_WEBHOOK"}, 401)
        else:
            print("[SePay Webhook] WARNING: SEPAY_API_KEY env var is not configured yet.")
        payload = req.get_json(silent=True) or {}
        transfer_type = str(payload.get("transferType", "in")).lower()
        if transfer_type == "in":
            raw_content = str(payload.get("content") or payload.get("description") or payload.get("code") or "")
            content_upper = raw_content.upper()
            compact_content = re.sub(r'[^A-Z0-9]', '', content_upper)
            
            try:
                amount_paid = int(float(payload.get("transferAmount") or 0))
            except (ValueError, TypeError):
                amount_paid = 0

            matched_doc = None
            matched_order = None

            # Stream all PENDING / PENDING_DEPOSIT / PENDING_FINAL orders
            pending_orders = list(db.collection("orders").where("status", "in", ["PENDING", "PENDING_DEPOSIT", "PENDING_FINAL"]).stream())

            # TIER 1: Match by exact Order ID (e.g. DH120289 or DH324085)
            for doc in pending_orders:
                order = doc.to_dict()
                order_id = str(order.get("id") or order.get("order_id") or "").upper()
                compact_order_id = re.sub(r'[^A-Z0-9]', '', order_id)
                expected_cur = int(order.get("amount", 0))
                if compact_order_id and compact_order_id in compact_content:
                    if expected_cur > 0 and amount_paid >= expected_cur:
                        matched_doc = doc
                        matched_order = order
                        print(f"[SePay] Tier 1 matched Order ID: {order_id}")
                        break

            # TIER 2 (Fail-safe): If customer omitted Order ID and typed their Phone Number
            if not matched_doc:
                candidate_matches = []
                for doc in pending_orders:
                    order = doc.to_dict()
                    cust_phone = re.sub(r'\D', '', str(order.get("customer_phone", "")))
                    if len(cust_phone) >= 9:
                        phone_without_zero = cust_phone[1:] if cust_phone.startswith("0") else cust_phone
                        # Check if full phone or 9 digits without leading 0 appears in transfer content
                        if (cust_phone in compact_content) or (phone_without_zero in compact_content):
                            order_amount = int(order.get("amount", 0))
                            if amount_paid >= order_amount:
                                is_exact_amount = (order_amount == amount_paid)
                                candidate_matches.append((doc, order, is_exact_amount))
                
                if candidate_matches:
                    # Prefer exact amount match first, otherwise most recent
                    candidate_matches.sort(key=lambda x: (1 if x[2] else 0), reverse=True)
                    matched_doc = candidate_matches[0][0]
                    matched_order = candidate_matches[0][1]
                    print(f"[SePay] Tier 2 matched Phone for Order ID: {matched_order.get('id')}")

            if matched_doc and matched_order:
                now = datetime.now(timezone.utc)
                cur_st = str(matched_order.get("status") or "PENDING").upper()
                is_custom = (matched_order.get("order_type") == "custom") or (cur_st in ("PENDING_DEPOSIT", "PENDING_FINAL"))
                history = list(matched_order.get("payment_history") or [])
                expected_amt = int(matched_order.get("expected_amount") or matched_order.get("amount") or amount_paid)
                prev_paid = int(matched_order.get("paid_amount") or 0)
                new_paid = prev_paid + amount_paid
                history.append({
                    "amount": amount_paid,
                    "paid_at": now.isoformat(),
                    "method": "SePay",
                    "reference_code": str(payload.get("referenceCode") or ""),
                    "sepay_id": str(payload.get("id") or ""),
                    "note": "Thanh toán đủ" if (not is_custom or new_paid >= expected_amt) else f"Thu đợt {len(history) + 1}"
                })

                if is_custom and new_paid < expected_amt:
                    next_rem = max(0, expected_amt - new_paid)
                    matched_doc.reference.update({
                        "status": "DEPOSIT_PAID",
                        "paid_amount": new_paid,
                        "amount": next_rem,
                        "payment_history": history,
                        "deposit_paid_at": now,
                        "sepay_transaction_id": payload.get("id"),
                        "reference_code": payload.get("referenceCode")
                    })
                    try:
                        send_admin_payment_success_notification(
                            order_id=matched_order.get("id") or matched_order.get("order_id"),
                            order_data={**matched_order, "amount": amount_paid, "paid_amount": new_paid},
                            payment_details=payload
                        )
                    except Exception as admin_notify_err:
                        print(f"[Admin Notify] Lỗi email cọc đơn {matched_order.get('id')}: {admin_notify_err}")
                    return json_response({"success": True, "status": "DEPOSIT_PAID", "paid_amount": new_paid})

                matched_doc.reference.update({
                    "status": "PAID",
                    "paid_amount": new_paid if is_custom else amount_paid,
                    "amount": 0 if is_custom else int(matched_order.get("amount") or amount_paid),
                    "payment_history": history,
                    "paid_at": now,
                    "sepay_transaction_id": payload.get("id"),
                    "reference_code": payload.get("referenceCode")
                })

                # Cập nhật lượt tải / lượt mua cho sản phẩm
                # Nếu đơn hàng có danh sách items (combo gồm nhiều file), tăng downloads_count cho từng file
                target_pids = set()
                order_items = matched_order.get("items")
                if isinstance(order_items, list) and len(order_items) > 0:
                    for it in order_items:
                        it_pid = it.get("product_id")
                        if it_pid:
                            target_pids.add(str(it_pid))
                
                # Bổ sung các product_id từ combo_items nếu có
                combo_items_list = matched_order.get("combo_items")
                if isinstance(combo_items_list, list) and len(combo_items_list) > 0:
                    for cit in combo_items_list:
                        if isinstance(cit, dict) and cit.get("product_id"):
                            target_pids.add(str(cit["product_id"]))
                        elif isinstance(cit, str) and cit.strip():
                            target_pids.add(cit.strip())
                
                # Bổ sung product_id gốc nếu có
                product_id = matched_order.get("product_id")
                if product_id:
                    target_pids.add(str(product_id))

                if target_pids:
                    try:
                        from google.cloud import firestore as gc_firestore
                        for pid in target_pids:
                            db.collection("products").document(pid).set({
                                "downloads_count": gc_firestore.Increment(1)
                            }, merge=True)
                    except Exception as pe:
                        print(f"Lỗi cập nhật downloads_count: {pe}")

                print(f"Kich hoat file {matched_order.get('product_file_url')} cho {matched_order.get('customer_email')}")

                # Tự động mở khóa gói Web App nếu đơn hàng có sản phẩm Web App
                try:
                    unlock_webapp_entitlements(db, matched_order, order_id=matched_order.get("id"))
                except Exception as we:
                    print(f"[SePay Webhook] Lỗi mở khóa Web App cho đơn {matched_order.get('id')}: {we}")

                # Tự động gửi email bàn giao file cho khách hàng qua kiencam.work@gmail.com
                cust_email = matched_order.get("customer_email")
                cust_name = matched_order.get("customer_name") or ""
                send_order_success_email(cust_email, cust_name, matched_order.get("id"), matched_order)

                # R1: Gửi email 'Nổ tiền' tức thì cho Admin (huynhkiencam151102@gmail.com)
                try:
                    send_admin_payment_success_notification(
                        order_id=matched_order.get("id"),
                        order_data=matched_order,
                        payment_details=payload
                    )
                except Exception as admin_notify_err:
                    print(f"[Admin Notify] Lỗi khi gửi email nổ tiền cho đơn {matched_order.get('id')}: {admin_notify_err}")
        return json_response({"success": True})

    return json_response({"error": "NOT_FOUND"}, 404)

def parse_to_utc_datetime(dt_val):
    """Chuyển đổi linh hoạt datetime, Timestamp, số hoặc chuỗi ISO về datetime UTC."""
    if not dt_val:
        return None
    if isinstance(dt_val, datetime):
        return dt_val if dt_val.tzinfo else dt_val.replace(tzinfo=timezone.utc)
    if hasattr(dt_val, "to_datetime"):
        d = dt_val.to_datetime()
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    if isinstance(dt_val, (int, float)):
        return datetime.fromtimestamp(dt_val, tz=timezone.utc)
    if isinstance(dt_val, str):
        cleaned = dt_val.strip().replace("Z", "+00:00")
        try:
            d = datetime.fromisoformat(cleaned)
            return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
        except Exception:
            pass
    return None

def process_pending_order_reminders(db=None, schedule_time=None) -> dict:
    """
    Quét các đơn hàng PENDING tạo từ 10-60 phút trước chưa được gửi nhắc (reminder_sent_at is None),
    tự động gửi email nhắc kèm VietQR cho khách hàng, cập nhật cờ reminder_sent_at trong Firestore,
    và gửi email thông báo tổng kết kèm link Zalo 1 chạm cho Admin.
    """
    if db is None:
        db = get_db()

    now = parse_to_utc_datetime(schedule_time) or datetime.now(timezone.utc)

    pending_stream = db.collection("orders").where("status", "==", "PENDING").stream()
    processed_ids = []

    for doc in pending_stream:
        order_data = doc.to_dict() if hasattr(doc, "to_dict") else {}
        order_id = str(order_data.get("id") or getattr(doc, "id", "")).strip().upper()
        if not order_id:
            continue

        # Bỏ qua nếu đã gửi nhắc rồi (Idempotency)
        if order_data.get("reminder_sent_at"):
            continue

        c_at = parse_to_utc_datetime(order_data.get("created_at"))
        if not c_at:
            continue

        age_seconds = (now - c_at).total_seconds()

        # Cửa sổ thời gian: 10 phút đến 60 phút (600 <= age_seconds <= 3600)
        if 600 <= age_seconds <= 3600:
            # 1. Cập nhật cờ reminder_sent_at ngay lập tức trong Firestore để chống lặp
            try:
                doc.reference.update({"reminder_sent_at": now})
            except Exception as ue:
                print(f"[Reminder Scanner] Lỗi cập nhật reminder_sent_at cho đơn #{order_id}: {ue}")

            cust_email = str(order_data.get("customer_email") or "").strip()
            cust_name = order_data.get("customer_name") or ""

            # 2. Gửi email nhắc thanh toán cho khách nếu email hợp lệ (không phải email ảo)
            if cust_email and "@" in cust_email and not cust_email.endswith("@khachhang.filedilam.vn"):
                try:
                    send_payment_reminder_email(cust_email, cust_name, order_id, order_data)
                except Exception as ce:
                    print(f"[Reminder Scanner] Lỗi gửi email nhắc cho khách {cust_email}: {ce}")
            else:
                print(f"[Reminder Scanner] Bỏ qua gửi email khách cho đơn #{order_id} (email ảo hoặc không hợp lệ: {cust_email})")

            # 3. Gửi email thông báo cho Admin kèm link Zalo 1 chạm
            try:
                send_admin_payment_reminder_notification(order_id, order_data)
            except Exception as ae:
                print(f"[Reminder Scanner] Lỗi gửi thông báo Admin cho đơn #{order_id}: {ae}")

            processed_ids.append(order_id)

    print(f"[Reminder Scanner] Đã xử lý {len(processed_ids)} đơn hàng PENDING: {processed_ids}")
    return {"processed_count": len(processed_ids), "order_ids": processed_ids}

# Alias
scan_and_remind_pending_orders = process_pending_order_reminders

# Cấu hình Scheduled Function định kỳ mỗi 10 phút
try:
    VN_TZ = scheduler_fn.Timezone("Asia/Ho_Chi_Minh")
except Exception:
    VN_TZ = None

schedule_kwargs = {"schedule": "every 10 minutes"}
if VN_TZ is not None:
    schedule_kwargs["timezone"] = VN_TZ

def process_paid_order_retention_vouchers(db=None, schedule_time=None) -> dict:
    """
    Quét các đơn hàng PAID đã thanh toán từ 30 phút đến 24 giờ trước (retention_voucher_sent_at is None),
    tự động gửi Thư cảm ơn và quà tặng đồng hành (MEMBER40) sau khi khách đã làm quen với file,
    giúp tăng tỷ lệ đọc ở tab Primary và trải nghiệm tự nhiên nhất.
    """
    if db is None:
        db = get_db()

    now = parse_to_utc_datetime(schedule_time) or datetime.now(timezone.utc)
    processed_ids = []

    try:
        paid_stream = db.collection("orders").where("status", "==", "PAID").stream()
        for doc in paid_stream:
            order_data = doc.to_dict() if hasattr(doc, "to_dict") else {}
            order_id = str(order_data.get("id") or getattr(doc, "id", "")).strip().upper()
            if not order_id:
                continue

            # Đã gửi thư cảm ơn rồi thì bỏ qua
            if order_data.get("retention_voucher_sent_at"):
                continue

            # Tính thời gian từ lúc thanh toán thành công (hoặc lúc tạo đơn)
            paid_at = parse_to_utc_datetime(order_data.get("paid_at") or order_data.get("updated_at") or order_data.get("created_at"))
            if not paid_at:
                continue

            age_seconds = (now - paid_at).total_seconds()

            # Gửi sau 30 phút (>= 1800 giây) và trong vòng 24 giờ (<= 86400 giây)
            if 1800 <= age_seconds <= 86400:
                cust_email = str(order_data.get("customer_email") or "").strip()
                cust_name = order_data.get("customer_name") or ""

                if cust_email and "@" in cust_email and not cust_email.endswith("@khachhang.filedilam.vn"):
                    try:
                        # Đã gộp Thư cảm ơn & MEMBER40 vào email Hóa đơn thanh toán (Mail 1), không gửi tách thêm
                        doc.reference.update({"retention_voucher_sent_at": now})
                        processed_ids.append(order_id)
                    except Exception as err:
                        print(f"[Retention Scheduler] Lỗi gửi thư cảm ơn đơn #{order_id}: {err}")
    except Exception as e:
        print(f"[Retention Scheduler] Lỗi quét đơn hàng PAID: {e}")

    return {"retention_processed_count": len(processed_ids), "order_ids": processed_ids}

@scheduler_fn.on_schedule(**schedule_kwargs)
def check_pending_orders_reminder(event: scheduler_fn.ScheduledEvent) -> None:
    db = get_db()
    schedule_time = getattr(event, "schedule_time", None)
    process_pending_order_reminders(db, schedule_time)
    process_paid_order_retention_vouchers(db, schedule_time)

