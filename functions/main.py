from firebase_functions import https_fn, options, scheduler_fn
from firebase_admin import initialize_app, get_app, firestore, auth
import random
import string
from datetime import datetime, timezone, timedelta
from promotions import build_promotion_order
from webapp_plans import (
    unlock_webapp_entitlements,
    get_plan_limits,
    should_upgrade_tier,
    build_plan_snapshot,
    merge_grandfathered_limits,
    calculate_subscription_months,
    get_first_time_bonus_months_from_config,
    has_prior_paid_base_order,
    _resolve_owner_pos_limits as _resolve_owner_pos_limits_core,
    WEBAPP_PLAN_SKUS,
    BASE_PLAN_TIERS,
    ADDON_PLAN_TIERS,
)
from html import escape
import json
import math
import re
import smtplib
import email.utils
import email.utils as email_utils
import urllib.request
import urllib.parse
import urllib.error
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.mime.image import MIMEImage
import base64
import hashlib
import os
import hmac
import secrets
import unicodedata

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

    def _build_combo_entry(src, c_name, c_url, c_type):
        pid = str(src.get("product_id") or src.get("id") or "").strip()
        sku_cfg = WEBAPP_PLAN_SKUS.get(pid.lower()) if pid else None
        resolved_type = "web_app" if sku_cfg else c_type
        resolved_name = c_name if (c_name and c_name != "File Đã Mua") else (sku_cfg["name"] if sku_cfg else c_name)
        entry = {
            "product_id": pid,
            "product_name": resolved_name,
            "product_file_url": c_url,
            "product_type": resolved_type,
        }
        webapp_keys = (
            "webapp_app_id",
            "webapp_tier",
            "tier",
            "webapp_billing_cycle",
            "billing_cycle",
            "webapp_duration_days",
            "webapp_industry",
            "webapp_version",
            "webapp_url",
        )
        if resolved_type == "web_app" or any(src.get(k) not in (None, "") for k in webapp_keys):
            for k in webapp_keys:
                if src.get(k) not in (None, ""):
                    entry[k] = src.get(k)
            if sku_cfg:
                entry.setdefault("webapp_app_id", sku_cfg["appId"])
                entry.setdefault("webapp_tier", sku_cfg["tier"])
                entry.setdefault("webapp_billing_cycle", sku_cfg["billing_cycle"])
                entry.setdefault("webapp_duration_days", sku_cfg["duration_days"])
                entry.setdefault("webapp_url", sku_cfg["appUrl"])
        return entry

    # 1. Bóc tách và chuẩn hóa danh sách combo_items cấp cao nhất (nếu có)
    raw_combo = order_data.get("combo_items")
    normalized_combo = []
    if isinstance(raw_combo, list) and len(raw_combo) > 0:
        for it in raw_combo:
            if isinstance(it, dict):
                c_name = it.get("product_name") or it.get("name") or it.get("title") or "File Đã Mua"
                c_url = ensure_copy_link(it.get("product_file_url") or it.get("sheetUrl") or it.get("delivery_link") or it.get("file_url") or "")
                c_type = normalize_product_type(it.get("product_type") or it.get("type"), c_name)
                normalized_combo.append(_build_combo_entry(it, c_name, c_url, c_type))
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
                        expanded_from_items.append(_build_combo_entry(c, c_name, c_url, c_type))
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
                        expanded_from_items.append(_build_combo_entry(it, c_name, c_url, c_type))
                else:
                    c_name = it_name or "File Đã Mua"
                    c_url = ensure_copy_link(it.get("product_file_url") or it.get("sheetUrl") or it.get("delivery_link") or it.get("file_url") or "")
                    c_type = normalize_product_type(it.get("product_type") or it.get("type"), c_name)
                    expanded_from_items.append(_build_combo_entry(it, c_name, c_url, c_type))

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
        missing_link_items = []
        for idx, it in enumerate(items_list, 1):
            it_name = it.get("product_name") or order_data.get("product_name") or f"File #{idx}"
            raw_file_url = str(it.get("product_file_url") or order_data.get("product_file_url") or "").strip()
            if (not raw_file_url or raw_file_url == "https://filedilam.web.app") and it.get("product_id"):
                try:
                    raw_file_url = get_product_delivery_url(firestore.client(), it.get("product_id")) or raw_file_url
                except Exception:
                    pass
            it_ptype = normalize_product_type(it.get("product_type") or it.get("type"), it_name)
            it_appscript = (it_ptype == "apps_script")
            it_docs = (it_ptype == "google_docs")
            if not raw_file_url or raw_file_url == "https://filedilam.web.app":
                missing_link_items.append(it_name)
                print(f"[Email] CẢNH BÁO THIẾU LINK FILE cho sản phẩm '{it_name}' (Đơn #{order_data.get('id', '')})")
                files_html_parts.append(f"""
        <div style="margin: 20px 0 16px 0; padding: 18px 20px; background-color: #fffbeb; border: 1.5px dashed #d97706; border-radius: 10px; text-align: center;">
          <div style="font-size: 13px; font-weight: 700; color: #b45309; margin-bottom: 6px;">
            {it_name}
          </div>
          <div style="font-size: 13px; color: #334155; line-height: 1.5;">
            Link file đang được Admin đồng bộ lại. Vui lòng nhắn Zalo <strong>0938.134.576</strong> kèm mã đơn <strong>#{order_data.get('id', '')}</strong> để nhận link trực tiếp ngay!
          </div>
        </div>
        """)
                plain_links.append(f"- {it_name}: (Chưa có link file - Liên hệ Zalo 0938.134.576)")
                continue
            it_url = ensure_copy_link(raw_file_url)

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


def _send_smtp_html_email(to_email: str, subject: str, html_body: str, plain_body: str = "") -> bool:
    if not to_email or "@" not in str(to_email):
        return False
    if not SMTP_USER or not SMTP_PASS:
        return False
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = str(subject or "")
        msg["From"] = f'"File Đi Làm" <{SMTP_USER}>'
        msg["To"] = str(to_email)
        msg["Reply-To"] = SMTP_USER
        msg["Date"] = email.utils.formatdate(localtime=True)
        msg["Message-ID"] = email.utils.make_msgid(domain="gmail.com")
        msg.attach(MIMEText(str(plain_body or ""), "plain", "utf-8"))
        msg.attach(MIMEText(str(html_body or ""), "html", "utf-8"))

        server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15)
        server.login(SMTP_USER, SMTP_PASS)
        server.sendmail(SMTP_USER, [to_email], msg.as_string())
        server.quit()
        return True
    except Exception as exc:
        print(f"[Email SMTP] Failed sending to {to_email}: {exc}")
        return False


ERROR_ALERT_COOLDOWN_SECONDS = 900
TICKET_ALERT_LEASE_MS = 30_000
_VALID_TICKET_SOURCES = ("one_tap_error", "error_boundary", "pos_drawer", "chat_center")
_VALID_TICKET_ROLES = ("owner", "manager", "staff", "guest")
_VALID_TICKET_CATEGORIES = ("bug_save_load", "bug_data_sync", "bug_shipping", "feature_feedback", "general")
_SCREENSHOT_DATA_URL_RE = re.compile(r"^data:image/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$", re.IGNORECASE)
_SIMPLE_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def _strip_header_crlf(val: str) -> str:
    return re.sub(r"[\r\n]+", " ", str(val or "")).strip()


def _is_valid_email_addr(val: str) -> bool:
    s = str(val or "").strip()
    if not s or "\r" in s or "\n" in s or len(s) > 150:
        return False
    return bool(_SIMPLE_EMAIL_RE.match(s))


def _sanitize_screenshot_data_url(raw_val) -> tuple:
    raw = str(raw_val or "").strip()
    if not raw or len(raw) > 250_000:
        return "", "", b""
    m = _SCREENSHOT_DATA_URL_RE.match(raw)
    if not m:
        return "", "", b""
    ext = m.group(1).lower()
    subtype = "jpeg" if ext == "jpg" else ext
    b64_part = m.group(2)
    try:
        decoded = base64.b64decode(b64_part, validate=True)
    except Exception:
        return "", "", b""
    if not decoded or len(decoded) > 200_000:
        return "", "", b""
    return raw, subtype, decoded


def _sanitize_error_context(raw_ctx, now_ms: int) -> dict:
    if not isinstance(raw_ctx, dict) or not raw_ctx:
        return {}
    raw_err = str(raw_ctx.get("rawError") or "")[:1000]
    friendly_err = str(raw_ctx.get("friendlyError") or "")[:300]
    stack_str = str(raw_ctx.get("stack") or "")[:800]
    tab_str = _strip_header_crlf(str(raw_ctx.get("tab") or ""))[:64]
    action_str = _strip_header_crlf(str(raw_ctx.get("action") or ""))[:100]
    http_status_raw = raw_ctx.get("httpStatus")
    http_status = None
    if isinstance(http_status_raw, (int, float)) and not isinstance(http_status_raw, bool):
        st_int = int(http_status_raw)
        if 100 <= st_int <= 599:
            http_status = st_int
    ts_raw = raw_ctx.get("timestampMs")
    ts_ms = int(now_ms)
    if isinstance(ts_raw, (int, float)) and not isinstance(ts_raw, bool) and int(ts_raw) > 0:
        ts_ms = int(ts_raw)
    if not any([raw_err, friendly_err, stack_str, tab_str, action_str, http_status is not None]):
        return {}
    return {
        "rawError": raw_err,
        "friendlyError": friendly_err,
        "stack": stack_str,
        "tab": tab_str,
        "action": action_str,
        "httpStatus": http_status,
        "timestampMs": ts_ms,
    }


def _compute_ticket_fingerprint(error_ctx: dict, explicit_fp: str, ticket_category: str, subject: str) -> str:
    clean_fp = _strip_header_crlf(explicit_fp)[:128]
    if clean_fp:
        return clean_fp
    err_ctx = error_ctx if isinstance(error_ctx, dict) else {}
    raw_err = str(err_ctx.get("rawError") or "").strip().lower()
    if raw_err:
        norm = re.sub(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", "<uuid>", raw_err)
        norm = re.sub(r"\b(tck|pos|ord|bok|stk|txn|deb)-\d+\b", r"\1-<id>", norm)
        norm = re.sub(r"https?://\S+", "<url>", norm)
        norm = re.sub(r"\d{4,}", "<num>", norm)[:120]
    else:
        norm = _strip_header_crlf(subject).lower()[:120]
    seed = f"{err_ctx.get('action') or ''}|{err_ctx.get('tab') or ''}|{err_ctx.get('httpStatus') or ''}|{ticket_category}|{norm}"
    digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()[:12].upper()
    return f"FP-{digest}"


def _verify_support_ticket_ws_access(db_conn, caller_uid: str, ws_id: str, caller_email: str = ""):
    clean_ws = str(ws_id or "").strip()
    if not clean_ws:
        return "", {}, None
    ws_doc = db_conn.collection("webapp_workspaces").document(clean_ws).get()
    if ws_doc.exists:
        ws_data = ws_doc.to_dict() or {}
        owner_uid = str(ws_data.get("ownerUid") or "").strip()
        if owner_uid == caller_uid:
            return clean_ws, ws_data, None
        cmap_doc = db_conn.collection("staffWorkspaceMap").document(caller_uid).get()
        if cmap_doc.exists:
            cmap = cmap_doc.to_dict() or {}
            if cmap.get("wsId") == clean_ws and cmap.get("active") is True:
                return clean_ws, ws_data, None
        norm_email = str(caller_email or "").strip().lower()
        staff_emails = [str(e).strip().lower() for e in (ws_data.get("staffEmails") or []) if str(e).strip()]
        if norm_email and norm_email in staff_emails:
            return clean_ws, ws_data, None
        return clean_ws, ws_data, json_response({"ok": False, "error": "FORBIDDEN"}, 403)
    if clean_ws.startswith(f"{caller_uid}_"):
        return clean_ws, {}, None
    return clean_ws, {}, json_response({"ok": False, "error": "FORBIDDEN"}, 403)


def _send_smtp_ticket_alert_email(
    to_email: str,
    subject: str,
    html_body: str,
    plain_body: str = "",
    img_subtype: str = "",
    img_bytes: bytes = b"",
) -> bool:
    if not _is_valid_email_addr(to_email):
        return False
    if not SMTP_USER or not SMTP_PASS:
        return False
    try:
        clean_subject = _strip_header_crlf(subject)[:200] or "[File Đi Làm] Cảnh báo Ticket lỗi mới"
        alt_part = MIMEMultipart("alternative")
        alt_part.attach(MIMEText(str(plain_body or ""), "plain", "utf-8"))
        alt_part.attach(MIMEText(str(html_body or ""), "html", "utf-8"))

        if img_bytes and img_subtype:
            msg = MIMEMultipart("related")
            msg.attach(alt_part)
            img_part = MIMEImage(img_bytes, _subtype=img_subtype)
            img_part.add_header("Content-ID", "<ticket-screenshot>")
            img_part.add_header("Content-Disposition", "inline", filename=f"screenshot.{img_subtype}")
            msg.attach(img_part)
        else:
            msg = alt_part

        msg["Subject"] = clean_subject
        msg["From"] = f'"File Đi Làm" <{SMTP_USER}>'
        msg["To"] = str(to_email).strip()
        msg["Reply-To"] = SMTP_USER
        msg["Date"] = email_utils.formatdate(localtime=True)
        msg["Message-ID"] = email_utils.make_msgid(domain="gmail.com")

        server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15)
        server.login(SMTP_USER, SMTP_PASS)
        server.sendmail(SMTP_USER, [str(to_email).strip()], msg.as_string())
        server.quit()
        return True
    except Exception as exc:
        print(f"[Ticket Alert SMTP] Failed sending to {to_email}: {exc}")
        return False


def _maybe_send_admin_ticket_alert(db_conn, ticket_doc: dict, description: str = "") -> tuple:
    if not isinstance(ticket_doc, dict):
        return False, False

    cfg = {}
    try:
        cfg_doc = db_conn.collection("webapp_config").document("pos").get()
        if cfg_doc.exists:
            cfg = cfg_doc.to_dict() or {}
    except Exception:
        cfg = {}

    raw_alert_email = str(cfg.get("adminAlertEmail") or "").strip()
    to_email = raw_alert_email if _is_valid_email_addr(raw_alert_email) else ADMIN_NOTIFICATION_EMAIL

    raw_cooldown = cfg.get("errorAlertCooldownSeconds")
    cooldown_sec = ERROR_ALERT_COOLDOWN_SECONDS
    if isinstance(raw_cooldown, (int, float)) and not isinstance(raw_cooldown, bool):
        cooldown_sec = max(60, int(raw_cooldown))
    cooldown_ms = cooldown_sec * 1000

    ticket_id = str(ticket_doc.get("id") or "").strip()
    shop_key = str(ticket_doc.get("wsId") or ticket_doc.get("shopCode") or ticket_doc.get("uid") or "unknown").strip()
    fp = str(ticket_doc.get("fingerprint") or "").strip() or "FP-DEFAULT"
    dedup_key = hashlib.sha256(f"{shop_key}|{fp}".encode("utf-8")).hexdigest()
    dedup_ref = db_conn.collection("webapp_ticket_alert_dedup").document(dedup_key)

    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    lease_token = secrets.token_hex(8)

    @firestore.transactional
    def _acquire_lease(tx):
        snap = dedup_ref.get(transaction=tx)
        cur = snap.to_dict() if snap.exists else {}
        last_sent_ms = int(cur.get("lastSentAtMs") or 0)
        sending_until_ms = int(cur.get("sendingUntilMs") or 0)
        cur_suppressed = int(cur.get("suppressedCount") or 0)

        if last_sent_ms > 0 and (now_ms - last_sent_ms) < cooldown_ms:
            tx.set(dedup_ref, {
                "shopKey": shop_key,
                "fingerprint": fp,
                "suppressedCount": cur_suppressed + 1,
                "latestTicketId": ticket_id,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }, merge=True)
            return False, True, cur_suppressed + 1

        if sending_until_ms > now_ms:
            tx.set(dedup_ref, {
                "shopKey": shop_key,
                "fingerprint": fp,
                "suppressedCount": cur_suppressed + 1,
                "latestTicketId": ticket_id,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }, merge=True)
            return False, True, cur_suppressed + 1

        tx.set(dedup_ref, {
            "shopKey": shop_key,
            "fingerprint": fp,
            "sendingUntilMs": now_ms + TICKET_ALERT_LEASE_MS,
            "leaseToken": lease_token,
            "latestTicketId": ticket_id,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }, merge=True)
        return True, False, cur_suppressed

    try:
        should_send, email_suppressed, prev_suppressed = _acquire_lease(db_conn.transaction())
    except Exception as exc:
        print(f"[Ticket Alert] Failed acquiring lease for {ticket_id}: {exc}")
        return False, False

    if not should_send:
        return False, email_suppressed

    err_ctx = ticket_doc.get("errorContext") if isinstance(ticket_doc.get("errorContext"), dict) else {}
    shop_name = str(ticket_doc.get("shopName") or "Cửa hàng Web App").strip()
    shop_code = str(ticket_doc.get("shopCode") or "").strip()
    ws_id = str(ticket_doc.get("wsId") or "").strip()
    contact_phone = str(ticket_doc.get("contactPhone") or "").strip()
    contact_email = str(ticket_doc.get("contactEmail") or "").strip()
    role_mode = str(ticket_doc.get("roleMode") or "").strip()
    app_version = str(ticket_doc.get("appVersion") or "").strip()
    current_host = str(ticket_doc.get("currentHost") or "").strip()
    ticket_cat = str(ticket_doc.get("ticketCategory") or "general").strip()
    source_str = str(ticket_doc.get("source") or "one_tap_error").strip()
    subject_text = _strip_header_crlf(str(ticket_doc.get("subject") or "Báo lỗi hệ thống"))
    raw_err = str(err_ctx.get("rawError") or "").strip()
    stack_str = str(err_ctx.get("stack") or "").strip()
    tab_str = str(err_ctx.get("tab") or "").strip()
    action_str = str(err_ctx.get("action") or "").strip()
    http_status = err_ctx.get("httpStatus")
    desc_text = str(description or "").strip()

    _, img_subtype, img_bytes = _sanitize_screenshot_data_url(ticket_doc.get("screenshotDataUrl") or "")
    has_screenshot = bool(img_bytes and img_subtype)

    email_subject = _strip_header_crlf(f"[CẢNH BÁO LỖI {ticket_id}] {shop_name} — {subject_text}")[:200]
    suppressed_note_html = (
        f"<p style='margin:8px 0;padding:8px 12px;background:#fffbeb;border-left:3px solid #f59e0b;color:#92400e;font-size:13px;'>"
        f"Đã gộp/chặn <b>{int(prev_suppressed)}</b> cảnh báo trùng lặp trong kỳ trước cho nhóm lỗi <code>{escape(fp)}</code>.</p>"
        if prev_suppressed > 0 else ""
    )
    screenshot_html = (
        "<div style='margin-top:16px;'>"
        "<div style='font-size:13px;font-weight:700;color:#0f172a;margin-bottom:6px;'>Ảnh chụp màn hình đính kèm:</div>"
        "<img src='cid:ticket-screenshot' alt='Screenshot' style='max-width:100%;border:1px solid #cbd5e1;border-radius:8px;display:block;' />"
        "</div>"
        if has_screenshot else ""
    )
    error_block_html = ""
    if raw_err or stack_str or tab_str or action_str or http_status is not None:
        error_block_html = (
            "<div style='margin-top:14px;padding:12px 14px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;'>"
            "<div style='font-size:13px;font-weight:700;color:#991b1b;margin-bottom:6px;'>Chi tiết kỹ thuật tự động thu thập:</div>"
            f"<div style='font-size:12.5px;color:#334155;line-height:1.5;'>"
            f"<b>Tab:</b> {escape(tab_str or '-')} &bull; <b>Action:</b> {escape(action_str or '-')}"
            f"{f' &bull; <b>HTTP:</b> {int(http_status)}' if http_status is not None else ''}"
            f" &bull; <b>Fingerprint:</b> <code>{escape(fp)}</code>"
            "</div>"
            + (f"<pre style='margin:8px 0 0;padding:8px;background:#ffffff;border:1px solid #fecaca;border-radius:6px;font-size:12px;color:#7f1d1d;white-space:pre-wrap;word-break:break-word;'>{escape(raw_err)}</pre>" if raw_err else "")
            + (f"<pre style='margin:8px 0 0;padding:8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;font-size:11px;color:#475569;white-space:pre-wrap;word-break:break-word;'>{escape(stack_str)}</pre>" if stack_str else "")
            + "</div>"
        )

    html_body = f"""<!DOCTYPE html>
<html><body style="margin:0;padding:16px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:20px 24px;">
    <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #e2e8f0;padding-bottom:12px;margin-bottom:14px;">
      <div>
        <div style="font-size:16px;font-weight:700;color:#0f172a;">Ticket Hỗ trợ / Báo lỗi mới: {escape(ticket_id)}</div>
        <div style="font-size:12.5px;color:#64748b;margin-top:2px;">Nguồn: {escape(source_str)} &bull; Phân loại: {escape(ticket_cat)}</div>
      </div>
    </div>
    {suppressed_note_html}
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:12px;">
      <tr><td style="padding:4px 0;color:#64748b;width:130px;">Cửa hàng:</td><td style="padding:4px 0;font-weight:600;">{escape(shop_name)} {f'({escape(shop_code)})' if shop_code else ''}</td></tr>
      <tr><td style="padding:4px 0;color:#64748b;">Workspace ID:</td><td style="padding:4px 0;font-family:monospace;">{escape(ws_id or '-')}</td></tr>
      <tr><td style="padding:4px 0;color:#64748b;">Liên hệ khách:</td><td style="padding:4px 0;">{escape(contact_phone or '-')} &bull; {escape(contact_email or '-')}</td></tr>
      <tr><td style="padding:4px 0;color:#64748b;">Vai trò / Phiên bản:</td><td style="padding:4px 0;">{escape(role_mode or '-')} &bull; {escape(app_version or '-')} &bull; {escape(current_host or '-')}</td></tr>
      <tr><td style="padding:4px 0;color:#64748b;">Chủ đề:</td><td style="padding:4px 0;font-weight:600;">{escape(subject_text)}</td></tr>
    </table>
    {f"<div style='padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;line-height:1.5;white-space:pre-wrap;word-break:break-word;'>{escape(desc_text)}</div>" if desc_text else ""}
    {error_block_html}
    {screenshot_html}
    <div style="margin-top:18px;padding-top:12px;border-top:1px solid #e2e8f0;font-size:12.5px;color:#475569;">
      Xử lý trực tiếp tại <a href="https://filedilam.web.app/admin" target="_blank" style="color:#059669;font-weight:600;">Trang Quản Trị /admin</a>.
    </div>
  </div>
</body></html>"""

    plain_body = (
        f"Ticket moi: {ticket_id}\n"
        f"Cua hang: {shop_name} ({shop_code}) | wsId: {ws_id}\n"
        f"Lien he: {contact_phone} | {contact_email}\n"
        f"Nguon: {source_str} | Tab: {tab_str} | Action: {action_str} | HTTP: {http_status}\n"
        f"Fingerprint: {fp}\n"
        f"Chu de: {subject_text}\n"
        f"Mo ta: {desc_text}\n"
        f"Loi goc: {raw_err}\n"
    )

    sent = False
    try:
        sent = _send_smtp_ticket_alert_email(
            to_email,
            email_subject,
            html_body,
            plain_body,
            img_subtype=img_subtype,
            img_bytes=img_bytes,
        )
    except Exception as exc:
        print(f"[Ticket Alert] SMTP exception for {ticket_id}: {exc}")
        sent = False

    if sent:
        try:
            sent_at_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
            dedup_ref.set({
                "lastSentAtMs": sent_at_ms,
                "suppressedCount": 0,
                "sendingUntilMs": 0,
                "leaseToken": "",
                "latestTicketId": ticket_id,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }, merge=True)
        except Exception as exc:
            print(f"[Ticket Alert] Failed committing sent state for {ticket_id}: {exc}")
        return True, False

    try:
        @firestore.transactional
        def _release_lease(tx):
            snap = dedup_ref.get(transaction=tx)
            cur = snap.to_dict() if snap.exists else {}
            if cur.get("leaseToken") == lease_token:
                tx.set(dedup_ref, {
                    "sendingUntilMs": 0,
                    "leaseToken": "",
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                }, merge=True)
        _release_lease(db_conn.transaction())
    except Exception as exc:
        print(f"[Ticket Alert] Failed releasing lease for {ticket_id}: {exc}")
    return False, False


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
        addon_tier_labels = {
            "addon_branch": "Mở rộng Chi nhánh",
            "addon_warehouse": "Mở rộng Kho hàng",
            "addon_manager": "Mở rộng Quản lý",
            "addon_staff": "Mở rộng Nhân viên",
        }
        resolved_base_tiers = [
            str(it.get("webapp_tier") or it.get("tier") or "").strip().lower()
            for it in webapp_items
            if str(it.get("webapp_tier") or it.get("tier") or "").strip().lower() in BASE_PLAN_TIERS
            and str(it.get("webapp_tier") or it.get("tier") or "").strip().lower() != "free"
        ]
        fallback_tier_raw = str(
            order_data.get("webapp_tier")
            or (webapp_items[0].get("webapp_tier") or webapp_items[0].get("tier") if webapp_items else "")
            or "go"
        ).strip().lower()
        if resolved_base_tiers:
            primary_tier_label = f"Gói {resolved_base_tiers[0].upper()}"
        elif fallback_tier_raw in addon_tier_labels:
            primary_tier_label = addon_tier_labels[fallback_tier_raw]
        else:
            primary_tier_label = f"Gói {fallback_tier_raw.upper()}"
        for it in webapp_items:
            p_name = escape(str(it.get("product_name") or order_data.get("product_name") or "Gói Web App File Đi Làm"))
            tier_raw = str(it.get("webapp_tier") or it.get("tier") or order_data.get("webapp_tier") or "go").strip().lower()
            tier_badge_label = addon_tier_labels.get(tier_raw) or f"Gói {tier_raw.upper()}"
            cycle = str(it.get("webapp_billing_cycle") or it.get("billing_cycle") or order_data.get("webapp_billing_cycle") or "monthly").lower()
            if cycle == "3month":
                cycle_label = "3 Tháng"
            elif cycle == "6month":
                cycle_label = "6 Tháng (Tặng +1 tháng)"
            elif cycle == "yearly":
                cycle_label = "12 Tháng (Tặng +2 tháng)"
            elif cycle == "biennial":
                cycle_label = "2 Năm"
            else:
                cycle_label = "1 Tháng"
            ver_label = escape(str(it.get("webapp_version") or order_data.get("webapp_version") or "v2.1.0"))
            cards_html.append(f"""
            <div style="margin: 18px 0; padding: 20px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px;">
              <div style="font-size: 12px; font-weight: 700; color: #059669; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 6px;">
                Đã kích hoạt thành công &bull; {escape(tier_badge_label)}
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
            plain_parts.append(f"- {p_name} ({tier_badge_label} • {cycle_label} • {amount_str}): {target_app_url}")

        subject = f"[FILE ĐI LÀM] Kích hoạt thành công {primary_tier_label} — Đơn #{safe_order_id}"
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
        "Access-Control-Allow-Methods": "POST, GET, PUT, PATCH, DELETE, OPTIONS",
    }

_EMAIL_RE = re.compile(r"^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$")

def _is_synthetic_email(email_str: str) -> bool:
    em = str(email_str or "").strip().lower()
    return em.endswith("@phone.filedilam.vn") or em.endswith("@khachhang.filedilam.vn")

def _is_valid_real_email(email_str: str) -> bool:
    em = str(email_str or "").strip().lower()
    if not em or len(em) > 150 or _is_synthetic_email(em):
        return False
    return bool(_EMAIL_RE.match(em))

def _alias_key_email(email_lower: str) -> str:
    digest = hashlib.sha256(str(email_lower or "").strip().lower().encode("utf-8")).hexdigest()
    return f"email:{digest}"

def _alias_key_phone(phone_digits: str) -> str:
    return f"phone:{str(phone_digits or '').strip()}"

def _is_auth_user_email_verified(user_rec, target_email: str) -> bool:
    if user_rec is None:
        return False
    norm_target = str(target_email or "").strip().lower()
    if not norm_target:
        return False
    auth_em = str(getattr(user_rec, "email", "") or "").strip().lower()
    if getattr(user_rec, "email_verified", False) is True and auth_em == norm_target:
        return True
    for prov in (getattr(user_rec, "provider_data", None) or []):
        if str(getattr(prov, "provider_id", "") or "").strip().lower() == "google.com":
            prov_em = str(getattr(prov, "email", "") or "").strip().lower()
            if prov_em == norm_target:
                return True
    return False

def _mask_email(email_str: str) -> str:
    em = str(email_str or "").strip().lower()
    local, sep, domain = em.partition("@")
    if not sep or not domain:
        return em
    if len(local) <= 1:
        masked_local = "*"
    elif len(local) == 2:
        masked_local = f"{local[0]}*"
    else:
        masked_local = f"{local[0]}***"
    return f"{masked_local}@{domain}"

def _mask_phone(phone_str: str) -> str:
    digits = normalize_vietnam_phone(phone_str)
    if not digits:
        return ""
    if len(digits) <= 6:
        return f"{digits[:2]}***"
    return f"{digits[:3]}***{digits[-3:]}"

_LEGACY_MIGRATION_UID = "08vk1oxvEEgjVdbI9UKblFsHVTV2"
_LEGACY_MIGRATION_PHONE = "0933963984"
_LEGACY_MIGRATION_SYNTH_EMAIL = "0933963984@phone.filedilam.vn"
_LEGACY_MIGRATION_TARGET_EMAIL = "buithihuong04062000@gmail.com"
_LEGACY_MIGRATION_WS_ID = "08vk1oxvEEgjVdbI9UKblFsHVTV2_pos_ecom"

def _ensure_legacy_phone_email_migration(db_conn, auth_client, identifier_or_uid: str) -> bool:
    raw = str(identifier_or_uid or "").strip()
    if not raw:
        return False
    norm = raw.lower()
    norm_phone = normalize_vietnam_phone(raw)
    if not (
        raw == _LEGACY_MIGRATION_UID
        or norm == _LEGACY_MIGRATION_SYNTH_EMAIL
        or norm == _LEGACY_MIGRATION_TARGET_EMAIL
        or norm_phone == _LEGACY_MIGRATION_PHONE
    ):
        return False

    try:
        u_rec = auth_client.get_user(_LEGACY_MIGRATION_UID)
    except Exception:
        return False

    cur_email = str(getattr(u_rec, "email", "") or "").strip().lower()
    if cur_email != _LEGACY_MIGRATION_SYNTH_EMAIL:
        return False

    other_user = None
    try:
        other_user = auth_client.get_user_by_email(_LEGACY_MIGRATION_TARGET_EMAIL)
    except Exception:
        other_user = None
    if other_user is not None and str(getattr(other_user, "uid", "") or "").strip() != _LEGACY_MIGRATION_UID:
        return False

    try:
        auth_client.update_user(
            _LEGACY_MIGRATION_UID,
            email=_LEGACY_MIGRATION_TARGET_EMAIL,
            email_verified=True,
        )
    except Exception as exc:
        print(f"[Legacy Migration] update_user failed for {_LEGACY_MIGRATION_UID}: {exc}")
        return False

    now = datetime.now(timezone.utc)
    try:
        db_conn.collection("accountAliases").document(_alias_key_phone(_LEGACY_MIGRATION_PHONE)).set({
            "uid": _LEGACY_MIGRATION_UID,
            "authEmail": _LEGACY_MIGRATION_TARGET_EMAIL,
            "linkedEmail": _LEGACY_MIGRATION_TARGET_EMAIL,
            "hasRealEmail": True,
            "linkedEmailVerified": True,
            "aliasType": "phone",
            "aliasValue": _LEGACY_MIGRATION_PHONE,
            "phone": _LEGACY_MIGRATION_PHONE,
            "active": True,
            "updatedAt": now,
        }, merge=True)
        db_conn.collection("accountAliases").document(_alias_key_email(_LEGACY_MIGRATION_TARGET_EMAIL)).set({
            "uid": _LEGACY_MIGRATION_UID,
            "authEmail": _LEGACY_MIGRATION_TARGET_EMAIL,
            "linkedEmail": _LEGACY_MIGRATION_TARGET_EMAIL,
            "hasRealEmail": True,
            "linkedEmailVerified": True,
            "aliasType": "email",
            "aliasValue": _LEGACY_MIGRATION_TARGET_EMAIL,
            "active": True,
            "updatedAt": now,
        }, merge=True)
        db_conn.collection("webapp_workspaces").document(_LEGACY_MIGRATION_WS_ID).set({
            "securityConfig": {
                "ownerEmail": _LEGACY_MIGRATION_TARGET_EMAIL,
            },
            "ownerProfile": {
                "linkedEmail": _LEGACY_MIGRATION_TARGET_EMAIL,
                "linkedEmailVerified": True,
                "linkedEmailVerifiedFor": _LEGACY_MIGRATION_TARGET_EMAIL,
            },
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }, merge=True)
        db_conn.collection("webapp_entitlements").document(_LEGACY_MIGRATION_UID).set({
            "uid": _LEGACY_MIGRATION_UID,
            "email": _LEGACY_MIGRATION_TARGET_EMAIL,
            "linkedEmail": _LEGACY_MIGRATION_TARGET_EMAIL,
            "linkedEmailVerified": True,
            "linkedEmailVerifiedFor": _LEGACY_MIGRATION_TARGET_EMAIL,
            "updatedAt": now,
        }, merge=True)
    except Exception as exc:
        print(f"[Legacy Migration] Firestore sync warning for {_LEGACY_MIGRATION_UID}: {exc}")

    return True

def _resolve_owner_real_email(db_conn, auth_client, owner_uid: str, ws_data: dict, caller=None) -> str:
    candidates = []
    try:
        auth_user = auth_client.get_user(owner_uid)
        candidates.append(getattr(auth_user, "email", ""))
    except Exception:
        pass
    if caller and str(caller.get("uid") or "").strip() == owner_uid:
        candidates.append(caller.get("email"))
    op = ws_data.get("ownerProfile") if isinstance(ws_data.get("ownerProfile"), dict) else {}
    candidates.append(op.get("linkedEmail"))
    try:
        ent_snap = db_conn.collection("webapp_entitlements").document(owner_uid).get()
        if ent_snap.exists:
            ed = ent_snap.to_dict() or {}
            candidates.append(ed.get("linkedEmail"))
            candidates.append(ed.get("email"))
    except Exception:
        pass
    for cand in candidates:
        c_str = str(cand or "").strip().lower()
        if _is_valid_real_email(c_str):
            return c_str
    return ""

def _send_password_reset_email(to_email: str, reset_link: str, display_name: str = "") -> bool:
    if not _is_valid_real_email(to_email) or not reset_link:
        return False
    try:
        greeting = escape(display_name.strip() or "bạn")
        safe_link = escape(reset_link, quote=True)
        html_content = f"""<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:16px 8px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;line-height:1.6;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="padding:20px 24px;border-bottom:1px solid #f1f5f9;">
      <div style="font-size:17px;font-weight:700;color:#0f172a;">File Đi Làm</div>
      <div style="font-size:13px;color:#64748b;margin-top:2px;">Khôi phục mật khẩu đăng nhập</div>
    </div>
    <div style="padding:24px;">
      <p style="font-size:14.5px;margin:0 0 14px 0;color:#334155;">Xin chào <strong>{greeting}</strong>,</p>
      <p style="font-size:14px;margin:0 0 20px 0;color:#334155;">
        Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản File Đi Làm của bạn. Vui lòng bấm nút bên dưới để tạo mật khẩu mới:
      </p>
      <div style="text-align:center;margin:22px 0;">
        <a href="{safe_link}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#059669;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:12px 24px;border-radius:8px;">
          Đặt lại mật khẩu ngay
        </a>
      </div>
      <div style="font-size:12px;color:#64748b;line-height:1.5;word-break:break-all;margin-bottom:18px;">
        Hoặc copy đường dẫn sau vào trình duyệt:<br>
        <a href="{safe_link}" target="_blank" style="color:#059669;">{safe_link}</a>
      </div>
      <div style="padding-top:14px;border-top:1px solid #f1f5f9;font-size:12.5px;color:#64748b;">
        Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này. Cần hỗ trợ gấp? Nhắn Zalo/Hotline: <strong style="color:#0f172a;">0938 134 576</strong>.
      </div>
    </div>
  </div>
</body>
</html>"""
        plain_text = (
            f"Xin chao {display_name.strip() or 'ban'},\n\n"
            "Ban da yeu cau dat lai mat khau tai khoan File Di Lam.\n"
            f"Vui long mo link sau de dat mat khau moi:\n{reset_link}\n\n"
            "Neu ban khong thuc hien yeu cau nay, hay bo qua email nay.\n"
            "Ho tro Zalo/Hotline: 0938 134 576\n"
        )
        msg = MIMEMultipart("alternative")
        msg["Subject"] = "[File Đi Làm] Khôi phục mật khẩu tài khoản"
        msg["From"] = f'"File Đi Làm" <{SMTP_USER}>'
        msg["To"] = to_email
        msg["Reply-To"] = SMTP_USER
        msg["Date"] = email.utils.formatdate(localtime=True)
        msg["Message-ID"] = email.utils.make_msgid(domain="gmail.com")
        msg.attach(MIMEText(plain_text, "plain", "utf-8"))
        msg.attach(MIMEText(html_content, "html", "utf-8"))
        server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15)
        server.login(SMTP_USER, SMTP_PASS)
        server.sendmail(SMTP_USER, [to_email], msg.as_string())
        server.quit()
        return True
    except Exception as exc:
        print(f"[Auth Reset Email] Failed sending to {to_email}: {exc}")
        return False

def _send_email_verification_email(to_email: str, verify_link: str, display_name: str = "") -> bool:
    if not _is_valid_real_email(to_email) or not verify_link:
        return False
    if not SMTP_USER or not SMTP_PASS:
        return False
    try:
        greeting = escape(display_name.strip() or "bạn")
        safe_link = escape(verify_link, quote=True)
        html_content = f"""<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:16px 8px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;line-height:1.6;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="padding:20px 24px;border-bottom:1px solid #f1f5f9;">
      <div style="font-size:17px;font-weight:700;color:#0f172a;">File Đi Làm</div>
      <div style="font-size:13px;color:#64748b;margin-top:2px;">Xác thực địa chỉ Email tài khoản</div>
    </div>
    <div style="padding:24px;">
      <p style="font-size:14.5px;margin:0 0 14px 0;color:#334155;">Xin chào <strong>{greeting}</strong>,</p>
      <p style="font-size:14px;margin:0 0 20px 0;color:#334155;">
        Bạn vừa yêu cầu xác thực địa chỉ Email <strong>{escape(to_email)}</strong> cho tài khoản File Đi Làm để nhận thông báo kích hoạt gói dịch vụ và hóa đơn. Liên kết có hiệu lực trong 30 phút:
      </p>
      <div style="text-align:center;margin:22px 0;">
        <a href="{safe_link}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#059669;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:12px 24px;border-radius:8px;">
          Xác thực Email ngay
        </a>
      </div>
      <div style="font-size:12px;color:#64748b;line-height:1.5;word-break:break-all;margin-bottom:18px;">
        Hoặc copy đường dẫn sau vào trình duyệt:<br>
        <a href="{safe_link}" target="_blank" style="color:#059669;">{safe_link}</a>
      </div>
      <div style="padding-top:14px;border-top:1px solid #f1f5f9;font-size:12.5px;color:#64748b;">
        Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này. Hỗ trợ Zalo/Hotline: <strong style="color:#0f172a;">0938 134 576</strong>.
      </div>
    </div>
  </div>
</body>
</html>"""
        plain_text = (
            f"Xin chao {display_name.strip() or 'ban'},\n\n"
            f"Vui long mo lien ket sau trong vong 30 phut de xac thuc email {to_email} tai File Di Lam:\n"
            f"{verify_link}\n\n"
            "Neu ban khong thuc hien yeu cau nay, hay bo qua email nay.\n"
            "Ho tro Zalo/Hotline: 0938 134 576\n"
        )
        msg = MIMEMultipart("alternative")
        msg["Subject"] = "[File Đi Làm] Xác thực địa chỉ Email tài khoản"
        msg["From"] = f'"File Đi Làm" <{SMTP_USER}>'
        msg["To"] = to_email
        msg["Reply-To"] = SMTP_USER
        msg["Date"] = email.utils.formatdate(localtime=True)
        msg["Message-ID"] = email.utils.make_msgid(domain="gmail.com")
        msg.attach(MIMEText(plain_text, "plain", "utf-8"))
        msg.attach(MIMEText(html_content, "html", "utf-8"))
        server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15)
        server.login(SMTP_USER, SMTP_PASS)
        server.sendmail(SMTP_USER, [to_email], msg.as_string())
        server.quit()
        return True
    except Exception as exc:
        print(f"[Verify Email] Failed sending to {to_email}: {exc}")
        return False

def _resolve_owner_pos_limits(db_conn, owner_uid: str, industry_id: str = "", now=None, workspace_data=None) -> dict:
    def _auth_creation_ms_resolver():
        try:
            u_rec = auth.get_user(owner_uid)
            return getattr(getattr(u_rec, "user_metadata", None), "creation_timestamp", None)
        except Exception:
            return None

    return _resolve_owner_pos_limits_core(
        db_conn,
        owner_uid,
        industry_id=industry_id,
        now=now,
        workspace_data=workspace_data,
        auth_creation_ms_resolver=_auth_creation_ms_resolver,
    )

def _verify_staff_admin_caller(db_conn, caller_uid: str, ws_id: str):
    if not ws_id:
        return None, None, "", False, json_response({"error": "MISSING_WORKSPACE_ID"}, 400)
    ws_ref = db_conn.collection("webapp_workspaces").document(ws_id)
    ws_doc = ws_ref.get()
    if not ws_doc.exists:
        return None, None, "", False, json_response({"error": "WORKSPACE_NOT_FOUND"}, 404)
    ws_data = ws_doc.to_dict() or {}
    owner_uid = str(ws_data.get("ownerUid") or "").strip()
    if not owner_uid:
        return None, None, "", False, json_response({"error": "WORKSPACE_OWNER_NOT_FOUND"}, 404)
    if caller_uid == owner_uid:
        return ws_ref, ws_data, owner_uid, True, None
    cmap_doc = db_conn.collection("staffWorkspaceMap").document(caller_uid).get()
    if not cmap_doc.exists:
        return None, None, owner_uid, False, json_response({"error": "FORBIDDEN"}, 403)
    cmap = cmap_doc.to_dict() or {}
    if cmap.get("wsId") != ws_id or cmap.get("active") is not True or cmap.get("role") != "manager":
        return None, None, owner_uid, False, json_response({"error": "FORBIDDEN"}, 403)
    mgr_perms = (ws_data.get("rolePermissions") or {}).get("manager") or {}
    can_manage_hr = mgr_perms.get("manage_hr") if isinstance(mgr_perms.get("manage_hr"), bool) else True
    if not can_manage_hr:
        return None, None, owner_uid, False, json_response({"error": "PERMISSION_DENIED"}, 403)
    return ws_ref, ws_data, owner_uid, False, None

def _revoke_workspace_user_sessions(ws_ref, target_uid: str, target_email: str = ""):
    norm_email = str(target_email or "").strip().lower()
    for sdoc in ws_ref.collection("sessions").stream():
        sd = sdoc.to_dict() or {}
        s_uid = str(sd.get("uid") or "").strip()
        s_email = str(sd.get("email") or "").strip().lower()
        if (target_uid and s_uid == target_uid) or (norm_email and s_email == norm_email):
            sdoc.reference.set(
                {"revoked": True, "status": "revoked", "updatedAt": firestore.SERVER_TIMESTAMP},
                merge=True,
            )


_VTP_API_BASE = "https://partner.viettelpost.vn/v2"


def _vtp_mask_secret(raw_val: str) -> str:
    s = str(raw_val or "").strip()
    if not s:
        return ""
    if len(s) <= 4:
        return "••••"
    return "••••" + s[-4:]


def _verify_vtp_caller(db_conn, caller_uid: str, ws_id: str, owner_only: bool = False, caller_email: str = ""):
    if not ws_id:
        return None, None, "", False, json_response({"ok": False, "error": "MISSING_WORKSPACE_ID"}, 400)
    ws_ref = db_conn.collection("webapp_workspaces").document(ws_id)
    ws_doc = ws_ref.get()
    if not ws_doc.exists:
        return None, None, "", False, json_response({"ok": False, "error": "WORKSPACE_NOT_FOUND"}, 404)
    ws_data = ws_doc.to_dict() or {}
    owner_uid = str(ws_data.get("ownerUid") or "").strip()
    if not owner_uid:
        return None, None, "", False, json_response({"ok": False, "error": "WORKSPACE_OWNER_NOT_FOUND"}, 404)
    if caller_uid == owner_uid:
        return ws_ref, ws_data, owner_uid, True, None
    if owner_only:
        return None, None, owner_uid, False, json_response({"ok": False, "error": "FORBIDDEN"}, 403)
    cmap_doc = db_conn.collection("staffWorkspaceMap").document(caller_uid).get()
    if cmap_doc.exists:
        cmap = cmap_doc.to_dict() or {}
        if cmap.get("wsId") == ws_id and cmap.get("active") is True:
            return ws_ref, ws_data, owner_uid, False, None
    norm_email = str(caller_email or "").strip().lower()
    staff_emails = [str(e).strip().lower() for e in (ws_data.get("staffEmails") or []) if str(e).strip()]
    if norm_email and norm_email in staff_emails:
        return ws_ref, ws_data, owner_uid, False, None
    return None, None, owner_uid, False, json_response({"ok": False, "error": "FORBIDDEN"}, 403)


def _build_vtp_webhook_url(req, ws_id: str, webhook_secret: str) -> str:
    req_host = str(req.headers.get("X-Forwarded-Host") or getattr(req, "host", "") or "").strip()
    if req_host.startswith("localhost") or req_host.startswith("127.0.0.1"):
        base_url = f"http://{req_host}"
    elif "filedilam" in req_host and "cloudfunctions.net" not in req_host:
        base_url = f"https://{req_host}"
    else:
        base_url = "https://filedilam.web.app"
    return (
        f"{base_url}/api/vtp/webhook?wsId={urllib.parse.quote(str(ws_id or ''))}"
        f"&secret={urllib.parse.quote(str(webhook_secret or ''))}"
    )


def _parse_positive_cm(val):
    if val is None or val == "":
        return 0
    try:
        num = int(round(float(val)))
        return num if num > 0 else 0
    except (TypeError, ValueError):
        return 0


def _resolve_shipping_dimensions(req_data: dict = None, order_data: dict = None, default_cm: int = 0):
    req_d = req_data if isinstance(req_data, dict) else {}
    ord_d = order_data if isinstance(order_data, dict) else {}

    def _pick(cm_key, short_key):
        for candidate in (
            req_d.get(cm_key),
            req_d.get(short_key),
            ord_d.get(cm_key),
            ord_d.get(short_key),
        ):
            parsed = _parse_positive_cm(candidate)
            if parsed > 0:
                return parsed
        return int(default_cm) if default_cm > 0 else 0

    return (
        _pick("lengthCm", "length"),
        _pick("widthCm", "width"),
        _pick("heightCm", "height"),
    )


def _vtp_http_json(method: str, url: str, token: str = "", payload: dict = None, timeout: int = 12):
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
    }
    if token:
        headers["Token"] = str(token).strip()
    body_bytes = None
    if payload is not None:
        body_bytes = json.dumps(payload).encode("utf-8")
    req_obj = urllib.request.Request(url, data=body_bytes, method=method.upper(), headers=headers)
    try:
        with urllib.request.urlopen(req_obj, timeout=timeout) as resp:
            status_code = getattr(resp, "status", None) or resp.getcode() or 200
            raw_body = resp.read().decode("utf-8", errors="replace")
            try:
                parsed = json.loads(raw_body) if raw_body else {}
            except Exception:
                parsed = {"raw": raw_body}
            return int(status_code), parsed, ""
    except urllib.error.HTTPError as http_err:
        err_body = ""
        try:
            err_body = http_err.read().decode("utf-8", errors="replace")
        except Exception:
            pass
        try:
            parsed = json.loads(err_body) if err_body else {}
        except Exception:
            parsed = {}
        err_msg = str(parsed.get("message") or getattr(http_err, "reason", "") or f"HTTP {http_err.code}")
        return int(http_err.code), parsed, err_msg
    except Exception as exc:
        return 0, {}, str(exc)


def _vtp_fetch_pickup_stores(token: str):
    http_status, parsed, err_msg = _vtp_http_json(
        "GET",
        f"{_VTP_API_BASE}/user/listInventory",
        token=token,
        timeout=12,
    )
    if http_status != 200 or not isinstance(parsed, dict):
        return False, [], err_msg or f"HTTP {http_status}"
    if parsed.get("error") is True or int(parsed.get("status") or 200) != 200:
        raw_vtp_msg = str(parsed.get("message") or "Token Viettel Post không hợp lệ.").strip()
        if "another machine" in raw_vtp_msg.lower():
            raw_vtp_msg = (
                "Viettel Post báo tài khoản này đang đăng nhập ở máy hoặc trình duyệt khác "
                "nên Token vừa bị thu hồi (Account have logged in on another machine!). "
                "Vui lòng vào viettelpost.vn > Cài đặt tài khoản > Quản lý token > Thêm mới token."
            )
        return False, [], raw_vtp_msg
    raw_list = parsed.get("data") if isinstance(parsed.get("data"), list) else []
    stores = []
    for item in raw_list:
        if not isinstance(item, dict):
            continue
        gid = item.get("groupaddressId")
        if gid is None:
            gid = item.get("GROUPADDRESS_ID")
        if gid is None or str(gid).strip() == "":
            continue
        stores.append({
            "groupaddressId": str(gid).strip(),
            "name": str(item.get("name") or item.get("NAME") or "").strip(),
            "phone": str(item.get("phone") or item.get("PHONE") or "").strip(),
            "address": str(item.get("address") or item.get("ADDRESS") or "").strip(),
            "provinceId": item.get("provinceId") if item.get("provinceId") is not None else item.get("PROVINCE_ID"),
            "districtId": item.get("districtId") if item.get("districtId") is not None else item.get("DISTRICT_ID"),
            "wardsId": item.get("wardsId") if item.get("wardsId") is not None else item.get("WARDS_ID"),
        })
    return True, stores, ""


def _map_vtp_status(vtp_status_code: int):
    code = int(vtp_status_code)
    if code in (107, 201):
        return "cancelled", "Đã hủy"
    if code in (502, 503, 504, 505):
        return "returned", "Hoàn hàng"
    if code == 501:
        return "completed", "Giao thành công"
    if 200 <= code <= 403:
        return "shipping", "Đang giao hàng"
    if 100 <= code <= 106:
        return "new", "Chờ lấy hàng"
    if code == 500:
        return "shipping", "Đang xử lý giao"
    return "", ""


def _compute_order_stock_deltas(items, product_docs_map):
    deltas = {}
    for item in (items or []):
        if not isinstance(item, dict):
            continue
        item_id = str(item.get("id") or item.get("productId") or "").strip()
        if not item_id:
            continue
        try:
            sold_qty = max(0.0, float(item.get("qty") or 0))
        except (TypeError, ValueError):
            sold_qty = 0.0
        if sold_qty <= 0:
            continue
        pdata = product_docs_map.get(item_id) or {}
        recipe = pdata.get("recipe") if isinstance(pdata.get("recipe"), list) else []
        use_recipe = len(recipe) > 0 and str(pdata.get("deductMode") or "").strip() != "finished"
        if use_recipe:
            for r in recipe:
                if not isinstance(r, dict):
                    continue
                mat_id = str(r.get("materialId") or "").strip()
                if not mat_id:
                    continue
                try:
                    r_qty = max(0.0, float(r.get("qty") or 0)) * sold_qty
                except (TypeError, ValueError):
                    r_qty = 0.0
                if r_qty > 0:
                    deltas[mat_id] = deltas.get(mat_id, 0.0) + r_qty
        else:
            deltas[item_id] = deltas.get(item_id, 0.0) + sold_qty
    return deltas


def _apply_vtp_status_transition(
    db_conn,
    ws_id: str,
    order_ref,
    vtp_status_code: int,
    vtp_status_name: str = "",
    auto_sync_cod: bool = True,
    tracking_code_hint: str = "",
):
    ws_ref = db_conn.collection("webapp_workspaces").document(ws_id)
    next_shipping_status, default_status_name = _map_vtp_status(vtp_status_code)
    is_cancel_or_return = next_shipping_status in ("returned", "cancelled")
    transaction = db_conn.transaction()

    @firestore.transactional
    def _tx_apply(tx):
        order_snap = order_ref.get(transaction=tx)
        if not order_snap.exists:
            return {"ok": False, "error": "ORDER_NOT_FOUND"}
        cur_order = order_snap.to_dict() or {}
        order_id = str(cur_order.get("id") or order_ref.id).strip()
        items = cur_order.get("items") if isinstance(cur_order.get("items"), list) else []
        should_restore_stock = (
            is_cancel_or_return
            and (not bool(cur_order.get("stockRestored")))
            and len(items) > 0
        )

        snap_map = {}
        product_docs_map = {}
        additions = {}
        if should_restore_stock:
            for item in items:
                if not isinstance(item, dict):
                    continue
                item_id = str(item.get("id") or item.get("productId") or "").strip()
                if item_id and item_id not in snap_map:
                    p_ref = ws_ref.collection("products").document(item_id)
                    p_snap = p_ref.get(transaction=tx)
                    snap_map[item_id] = {"ref": p_ref, "snap": p_snap}
                    if p_snap.exists:
                        product_docs_map[item_id] = p_snap.to_dict() or {}

            material_ids = set()
            for pdata in product_docs_map.values():
                recipe = pdata.get("recipe") if isinstance(pdata.get("recipe"), list) else []
                for r in recipe:
                    if isinstance(r, dict):
                        mid = str(r.get("materialId") or "").strip()
                        if mid and mid not in snap_map:
                            material_ids.add(mid)

            for mat_id in material_ids:
                m_ref = ws_ref.collection("products").document(mat_id)
                m_snap = m_ref.get(transaction=tx)
                snap_map[mat_id] = {"ref": m_ref, "snap": m_snap}
                if m_snap.exists:
                    product_docs_map[mat_id] = m_snap.to_dict() or {}

            additions = _compute_order_stock_deltas(items, product_docs_map)

        pay_method = str(cur_order.get("paymentMethod") or "").strip().lower()
        should_settle_cod = (
            bool(auto_sync_cod)
            and pay_method == "cod"
            and int(vtp_status_code) == 501
            and str(cur_order.get("codStatus") or "").strip().lower() != "received"
        )
        cashbook_doc_id = f"TXN-VTP-{order_id}"
        cash_ref = ws_ref.collection("cashbook").document(cashbook_doc_id)
        cash_snap = cash_ref.get(transaction=tx) if should_settle_cod else None

        # All reads completed; now perform writes
        if should_restore_stock:
            for target_id, add_qty in additions.items():
                entry = snap_map.get(target_id)
                if entry and entry["snap"].exists:
                    cur_stock = float((entry["snap"].to_dict() or {}).get("stock") or 0)
                    next_stock = round(cur_stock + add_qty, 4)
                    tx.update(entry["ref"], {
                        "stock": next_stock,
                        "updatedAt": firestore.SERVER_TIMESTAMP,
                    })

        order_patch = {
            "carrierStatus": str(vtp_status_name or default_status_name or "").strip(),
            "carrierStatusCode": int(vtp_status_code),
            "carrierSyncedAt": firestore.SERVER_TIMESTAMP,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }
        if next_shipping_status:
            order_patch["shippingStatus"] = next_shipping_status
        if tracking_code_hint and not str(cur_order.get("trackingCode") or "").strip():
            order_patch["trackingCode"] = str(tracking_code_hint).strip()
        if should_restore_stock:
            order_patch["stockRestored"] = True
        if is_cancel_or_return and pay_method == "cod":
            order_patch["codStatus"] = "failed"

        cod_created = False
        if should_settle_cod:
            order_patch["codStatus"] = "received"
            order_patch["codReceivedAt"] = firestore.SERVER_TIMESTAMP
            order_patch["codReconciledAt"] = firestore.SERVER_TIMESTAMP
            net_amount = max(
                0,
                int(round(float(cur_order.get("total") or 0)))
                - int(round(float(cur_order.get("platformFee") or 0))),
            )
            if net_amount > 0 and (cash_snap is None or not cash_snap.exists):
                now_vn = datetime.now(timezone.utc) + timedelta(hours=7)
                resolved_tracking = str(cur_order.get("trackingCode") or tracking_code_hint or "").strip()
                tx.set(cash_ref, {
                    "id": cashbook_doc_id,
                    "type": "in",
                    "category": "T01 - Nhận COD",
                    "title": f"Nhận COD đơn {order_id} (Viettel Post)",
                    "partner": cur_order.get("customerName") or cur_order.get("customerPhone") or "Viettel Post",
                    "refOrderId": order_id,
                    "orderId": order_id,
                    "amount": net_amount,
                    "accountId": "bank",
                    "accountLabel": "Đối soát Viettel Post",
                    "date": now_vn.strftime("%Y-%m-%d"),
                    "dateStr": now_vn.strftime("%d/%m/%Y"),
                    "note": f"Mã vận đơn: {resolved_tracking}" if resolved_tracking else "",
                    "createdAt": firestore.SERVER_TIMESTAMP,
                })
                cod_created = True

        tx.update(order_ref, order_patch)
        return {
            "ok": True,
            "orderId": order_id,
            "shippingStatus": next_shipping_status or cur_order.get("shippingStatus") or "",
            "carrierStatus": order_patch["carrierStatus"],
            "carrierStatusCode": int(vtp_status_code),
            "stockRestored": bool(should_restore_stock or cur_order.get("stockRestored")),
            "codSettled": bool(should_settle_cod),
            "codCashbookCreated": cod_created,
        }

    return _tx_apply(transaction)


_GHN_API_BASE = "https://online-gateway.ghn.vn/shiip/public-api"
_GHTK_API_BASE = "https://services.giaohangtietkiem.vn"
_GHN_MASTER_CACHE = {"provinces": None, "districts": {}, "wards": {}}


def _build_carrier_webhook_url(req, carrier_slug: str, ws_id: str, webhook_secret: str) -> str:
    req_host = str(req.headers.get("X-Forwarded-Host") or getattr(req, "host", "") or "").strip()
    if req_host.startswith("localhost") or req_host.startswith("127.0.0.1"):
        base_url = f"http://{req_host}"
    elif "filedilam" in req_host and "cloudfunctions.net" not in req_host:
        base_url = f"https://{req_host}"
    else:
        base_url = "https://filedilam.web.app"
    return (
        f"{base_url}/api/{carrier_slug}/webhook?wsId={urllib.parse.quote(str(ws_id or ''))}"
        f"&secret={urllib.parse.quote(str(webhook_secret or ''))}"
    )


def _carrier_http_json(method: str, url: str, headers: dict = None, payload: dict = None, timeout: int = 12):
    req_headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
    }
    if isinstance(headers, dict):
        for hk, hv in headers.items():
            if hv is not None and str(hv).strip() != "":
                req_headers[str(hk)] = str(hv).strip()
    body_bytes = None
    if payload is not None:
        body_bytes = json.dumps(payload).encode("utf-8")
    req_obj = urllib.request.Request(url, data=body_bytes, method=method.upper(), headers=req_headers)
    try:
        with urllib.request.urlopen(req_obj, timeout=timeout) as resp:
            status_code = getattr(resp, "status", None) or resp.getcode() or 200
            raw_body = resp.read().decode("utf-8", errors="replace")
            try:
                parsed = json.loads(raw_body) if raw_body else {}
            except Exception:
                parsed = {"raw": raw_body}
            return int(status_code), parsed, ""
    except urllib.error.HTTPError as http_err:
        err_body = ""
        try:
            err_body = http_err.read().decode("utf-8", errors="replace")
        except Exception:
            pass
        try:
            parsed = json.loads(err_body) if err_body else {}
        except Exception:
            parsed = {}
        err_msg = str(
            (parsed.get("message") if isinstance(parsed, dict) else "")
            or getattr(http_err, "reason", "")
            or f"HTTP {http_err.code}"
        )
        return int(http_err.code), parsed, err_msg
    except Exception as exc:
        return 0, {}, str(exc)


def _vn_strip_accents(text: str) -> str:
    s = str(text or "").strip().replace("đ", "d").replace("Đ", "D")
    nfkd = unicodedata.normalize("NFKD", s)
    ascii_str = "".join(ch for ch in nfkd if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", ascii_str).strip().lower()


def _vn_norm_admin_name(text: str, kind: str = "generic") -> str:
    norm = _vn_strip_accents(text)
    if not norm:
        return ""
    if kind == "province":
        norm = re.sub(r"\s*-\s*", " - ", norm)
        norm = re.sub(r"^(?:tinh|thanh pho)\s+|^tp\.?\s*", "", norm).strip()
        aliases = {
            "tphcm": "ho chi minh",
            "tp hcm": "ho chi minh",
            "tp.hcm": "ho chi minh",
            "hcm": "ho chi minh",
            "sai gon": "ho chi minh",
            "hn": "ha noi",
            "thua thien hue": "hue",
            "thua thien - hue": "hue",
            "ba ria vung tau": "ba ria - vung tau",
        }
        return aliases.get(norm, norm)
    if kind == "district":
        return re.sub(r"^(quan|q\.?|huyen|h\.?|thi xa|tx\.?|thanh pho|tp\.?)\s+", "", norm).strip()
    if kind == "ward":
        return re.sub(r"^(phuong|p\.?|xa|x\.?|thi tran|tt\.?)\s+", "", norm).strip()
    return norm


def _parse_vn_address_hints(order_data: dict, req_data: dict = None):
    rd = req_data if isinstance(req_data, dict) else {}
    od = order_data if isinstance(order_data, dict) else {}

    province_hint = str(rd.get("shippingProvince") or od.get("shippingProvince") or "").strip()
    district_hint = str(rd.get("shippingDistrict") or od.get("shippingDistrict") or "").strip()
    ward_raw = str(rd.get("shippingWard") or od.get("shippingWard") or "").strip()
    address_raw = str(rd.get("shippingAddress") or od.get("shippingAddress") or "").strip()
    hamlet_hint = str(rd.get("shippingAddressDetail") or od.get("shippingAddressDetail") or "").strip()

    ward_hint = ward_raw
    if ward_raw:
        m = re.match(r"^(.*?)\s*\(([^)]+)\)\s*$", ward_raw)
        if m:
            ward_hint = m.group(1).strip()
            if not district_hint:
                district_hint = m.group(2).strip()

    if address_raw or hamlet_hint:
        combined_text = ", ".join([x for x in (hamlet_hint, address_raw) if x])
        parts = [p.strip() for p in combined_text.split(",") if p.strip()]
        if not province_hint and len(parts) >= 2:
            province_hint = parts[-1]
        prov_norm_cmp = _vn_norm_admin_name(province_hint, kind="province")
        if not district_hint:
            for seg in reversed(parts):
                if (
                    _vn_strip_accents(seg) == _vn_strip_accents(province_hint)
                    or (prov_norm_cmp and _vn_norm_admin_name(seg, kind="province") == prov_norm_cmp)
                    or _vn_strip_accents(seg) == _vn_strip_accents(ward_hint)
                ):
                    continue
                if _is_explicit_district_segment(seg):
                    district_hint = seg
                    break
        if not district_hint and len(parts) >= 3:
            cand_dist = parts[-2]
            if (
                _vn_strip_accents(cand_dist) != _vn_strip_accents(ward_hint)
                and _vn_norm_admin_name(cand_dist, kind="province") != prov_norm_cmp
            ):
                district_hint = cand_dist
        if not ward_hint and len(parts) >= 4:
            ward_hint = parts[-3]
        if not hamlet_hint and parts:
            hamlet_hint = parts[0]

    return province_hint, district_hint, ward_hint, hamlet_hint


_GHTK_DEFAULT_DISTRICT_BY_PROVINCE = {
    # 5 centrally governed cities + aliases
    "ho chi minh": "Quận 1",
    "tp hcm": "Quận 1",
    "tp.hcm": "Quận 1",
    "tphcm": "Quận 1",
    "hcm": "Quận 1",
    "sai gon": "Quận 1",
    "ha noi": "Quận Hoàn Kiếm",
    "hn": "Quận Hoàn Kiếm",
    "da nang": "Quận Hải Châu",
    "hai phong": "Quận Hồng Bàng",
    "can tho": "Quận Ninh Kiều",
    # 58 provinces + aliases
    "an giang": "TP. Long Xuyên",
    "ba ria - vung tau": "TP. Vũng Tàu",
    "ba ria vung tau": "TP. Vũng Tàu",
    "vung tau": "TP. Vũng Tàu",
    "ba ria": "TP. Vũng Tàu",
    "bac giang": "TP. Bắc Giang",
    "bac kan": "TP. Bắc Kạn",
    "bac can": "TP. Bắc Kạn",
    "bac lieu": "TP. Bạc Liêu",
    "bac ninh": "TP. Bắc Ninh",
    "ben tre": "TP. Bến Tre",
    "binh dinh": "TP. Quy Nhơn",
    "binh duong": "TP. Thủ Dầu Một",
    "binh phuoc": "TP. Đồng Xoài",
    "binh thuan": "TP. Phan Thiết",
    "ca mau": "TP. Cà Mau",
    "cao bang": "TP. Cao Bằng",
    "dak lak": "TP. Buôn Ma Thuột",
    "dac lac": "TP. Buôn Ma Thuột",
    "dak nong": "TP. Gia Nghĩa",
    "dac nong": "TP. Gia Nghĩa",
    "dien bien": "TP. Điện Biên Phủ",
    "dong nai": "TP. Biên Hòa",
    "dong thap": "TP. Cao Lãnh",
    "gia lai": "TP. Pleiku",
    "ha giang": "TP. Hà Giang",
    "ha nam": "TP. Phủ Lý",
    "ha tinh": "TP. Hà Tĩnh",
    "hai duong": "TP. Hải Dương",
    "hau giang": "TP. Vị Thanh",
    "hoa binh": "TP. Hòa Bình",
    "hung yen": "TP. Hưng Yên",
    "khanh hoa": "TP. Nha Trang",
    "kien giang": "TP. Rạch Giá",
    "kon tum": "TP. Kon Tum",
    "lai chau": "TP. Lai Châu",
    "lam dong": "TP. Đà Lạt",
    "lang son": "TP. Lạng Sơn",
    "lao cai": "TP. Lào Cai",
    "long an": "TP. Tân An",
    "nam dinh": "TP. Nam Định",
    "nghe an": "TP. Vinh",
    "ninh binh": "TP. Ninh Bình",
    "ninh thuan": "TP. Phan Rang - Tháp Chàm",
    "phu tho": "TP. Việt Trì",
    "phu yen": "TP. Tuy Hòa",
    "quang binh": "TP. Đồng Hới",
    "quang nam": "TP. Tam Kỳ",
    "quang ngai": "TP. Quảng Ngãi",
    "quang ninh": "TP. Hạ Long",
    "quang tri": "TP. Đông Hà",
    "soc trang": "TP. Sóc Trăng",
    "son la": "TP. Sơn La",
    "tay ninh": "TP. Tây Ninh",
    "thai binh": "TP. Thái Bình",
    "thai nguyen": "TP. Thái Nguyên",
    "thanh hoa": "TP. Thanh Hóa",
    "hue": "TP. Huế",
    "thua thien hue": "TP. Huế",
    "thua thien - hue": "TP. Huế",
    "tien giang": "TP. Mỹ Tho",
    "tra vinh": "TP. Trà Vinh",
    "tuyen quang": "TP. Tuyên Quang",
    "vinh long": "TP. Vĩnh Long",
    "vinh phuc": "TP. Vĩnh Yên",
    "yen bai": "TP. Yên Bái",
}

_GHTK_PAREN_CITY_NORMALIZE = {
    "vung tau": "TP. Vũng Tàu",
    "bac lieu": "TP. Bạc Liêu",
    "ben tre": "TP. Bến Tre",
    "ca mau": "TP. Cà Mau",
    "cao lanh": "TP. Cao Lãnh",
    "sa dec": "TP. Sa Đéc",
    "hong ngu": "TP. Hồng Ngự",
    "vi thanh": "TP. Vị Thanh",
    "da lat": "TP. Đà Lạt",
    "bao loc": "TP. Bảo Lộc",
    "tan an": "TP. Tân An",
    "kien tuong": "Thị xã Kiến Tường",
    "tuy hoa": "TP. Tuy Hòa",
    "uong bi": "TP. Uông Bí",
    "mong cai": "TP. Móng Cái",
    "dong ha": "TP. Đông Hà",
    "quang tri": "Thị xã Quảng Trị",
    "soc trang": "TP. Sóc Trăng",
    "tay ninh": "TP. Tây Ninh",
    "sam son": "TP. Sầm Sơn",
    "my tho": "TP. Mỹ Tho",
    "go cong": "TP. Gò Công",
    "cai lay": "Thị xã Cai Lậy",
    "tra vinh": "TP. Trà Vinh",
    "duyen hai": "Thị xã Duyên Hải",
    "vinh long": "TP. Vĩnh Long",
    "binh minh": "Thị xã Bình Minh",
    "phuc yen": "TP. Phúc Yên",
    "nghia lo": "Thị xã Nghĩa Lộ",
}


def _normalize_ghtk_district_label(raw_dist: str) -> str:
    clean = str(raw_dist or "").strip()
    if not clean:
        return ""
    stripped = _vn_strip_accents(clean)
    if stripped in _GHTK_PAREN_CITY_NORMALIZE:
        return _GHTK_PAREN_CITY_NORMALIZE[stripped]
    return clean


def _is_ward_prefixed(text: str) -> bool:
    return bool(re.match(r"^(phuong|p\.?|xa|x\.?|thi tran|tt\.?)\s+", _vn_strip_accents(text)))


def _is_explicit_district_segment(text: str) -> bool:
    return bool(
        re.match(
            r"^(quan|q\.?|huyen|h\.?|thi xa|tx\.?|thanh pho|tp\.?)\s+.+",
            _vn_strip_accents(text),
        )
    )


def _resolve_ghtk_district(province_hint: str, district_hint: str, ward_hint: str, shipping_address: str) -> str:
    clean_prov = str(province_hint or "").strip()
    clean_dist = str(district_hint or "").strip()
    clean_ward = str(ward_hint or "").strip()
    clean_addr = str(shipping_address or "").strip()

    prov_norm = _vn_norm_admin_name(clean_prov, kind="province")
    prov_stripped = _vn_strip_accents(clean_prov)

    # 1. Use explicit district_hint if non-empty, not "Khác", and not an accidental ward segment
    if clean_dist and _vn_strip_accents(clean_dist) != "khac" and not _is_ward_prefixed(clean_dist):
        if _vn_strip_accents(clean_dist) != prov_stripped and _vn_norm_admin_name(clean_dist, kind="province") != prov_norm:
            return _normalize_ghtk_district_label(clean_dist)

    # 2. Scan ward_hint (e.g. "(Quận 3)", "(TP. Thủ Đức)") & shipping_address segments for explicit district prefixes
    candidates = []
    for text_src in (clean_ward, clean_addr):
        if not text_src:
            continue
        for paren_match in re.findall(r"\(([^)]+)\)", text_src):
            candidates.append(paren_match.strip())
        for seg in text_src.split(","):
            seg_clean = seg.strip()
            if seg_clean:
                candidates.append(seg_clean)
                m_paren = re.match(r"^(.*?)\s*\(([^)]+)\)\s*$", seg_clean)
                if m_paren:
                    candidates.append(m_paren.group(2).strip())

    for cand in candidates:
        if not cand or _vn_strip_accents(cand) == "khac":
            continue
        cand_stripped = _vn_strip_accents(cand)
        cand_prov_norm = _vn_norm_admin_name(cand, kind="province")
        if prov_stripped and (cand_stripped == prov_stripped or (prov_norm and cand_prov_norm == prov_norm)):
            continue
        if _is_explicit_district_segment(cand):
            return _normalize_ghtk_district_label(cand)
        if cand_stripped in _GHTK_PAREN_CITY_NORMALIZE and cand in (re.findall(r"\(([^)]+)\)", clean_ward) + re.findall(r"\(([^)]+)\)", clean_addr)):
            return _GHTK_PAREN_CITY_NORMALIZE[cand_stripped]

    # 3. Lookup normalized province in _GHTK_DEFAULT_DISTRICT_BY_PROVINCE
    if prov_norm and prov_norm in _GHTK_DEFAULT_DISTRICT_BY_PROVINCE:
        return _GHTK_DEFAULT_DISTRICT_BY_PROVINCE[prov_norm]
    if prov_stripped and prov_stripped in _GHTK_DEFAULT_DISTRICT_BY_PROVINCE:
        return _GHTK_DEFAULT_DISTRICT_BY_PROVINCE[prov_stripped]

    # 4. Never return "Khác". Fallback to ward_hint or province_hint if non-empty
    for fb in (clean_ward, clean_prov):
        fb_clean = str(fb or "").strip()
        if fb_clean and _vn_strip_accents(fb_clean) != "khac":
            return fb_clean
    return ""


def _match_ghn_admin_item(target_hint: str, items: list, name_keys: tuple, kind: str):
    if not target_hint or not items:
        return None
    full_target = _vn_strip_accents(target_hint)
    core_target = _vn_norm_admin_name(target_hint, kind=kind)
    if not full_target and not core_target:
        return None

    # Pass 1: exact normalized full or core match against primary name keys
    for it in items:
        if not isinstance(it, dict):
            continue
        candidates = []
        for k in name_keys:
            val = it.get(k)
            if val:
                candidates.append(str(val))
        exts = it.get("NameExtension")
        if isinstance(exts, list):
            candidates.extend(str(x) for x in exts if x)
        for cand in candidates:
            if _vn_strip_accents(cand) == full_target:
                return it
        for cand in candidates:
            if core_target and _vn_norm_admin_name(cand, kind=kind) == core_target:
                return it

    # Pass 2: safe substring fallback only for sufficiently specific names (>= 4 chars)
    if len(core_target) >= 4:
        for it in items:
            if not isinstance(it, dict):
                continue
            for k in name_keys:
                cand_core = _vn_norm_admin_name(str(it.get(k) or ""), kind=kind)
                if cand_core and (core_target in cand_core or cand_core in core_target):
                    return it
    return None


def _ghn_fetch_shops(token: str):
    http_status, parsed, err_msg = _carrier_http_json(
        "POST",
        f"{_GHN_API_BASE}/v2/shop/all",
        headers={"Token": token},
        payload={"offset": 0, "limit": 50, "client_phone": ""},
        timeout=12,
    )
    if http_status != 200 or not isinstance(parsed, dict) or int(parsed.get("code") or 0) != 200:
        return False, [], (parsed.get("message") if isinstance(parsed, dict) else "") or err_msg or f"HTTP {http_status}"
    data_obj = parsed.get("data")
    if isinstance(data_obj, dict):
        raw_shops = data_obj.get("shops") if isinstance(data_obj.get("shops"), list) else []
    elif isinstance(data_obj, list):
        raw_shops = data_obj
    else:
        raw_shops = []
    shops = []
    for item in raw_shops:
        if not isinstance(item, dict):
            continue
        sid = item.get("_id") if item.get("_id") is not None else item.get("id")
        if sid is None or str(sid).strip() == "":
            continue
        shops.append({
            "shopId": str(sid).strip(),
            "name": str(item.get("name") or "").strip(),
            "phone": str(item.get("phone") or "").strip(),
            "address": str(item.get("address") or "").strip(),
            "districtId": item.get("district_id"),
            "wardCode": str(item.get("ward_code") or "").strip(),
        })
    return True, shops, ""


def _ghn_resolve_destination(token: str, order_data: dict, req_data: dict = None):
    rd = req_data if isinstance(req_data, dict) else {}
    od = order_data if isinstance(order_data, dict) else {}

    explicit_dist = rd.get("toDistrictId") or od.get("ghnDistrictId") or od.get("toDistrictId")
    explicit_ward = str(rd.get("toWardCode") or od.get("ghnWardCode") or od.get("toWardCode") or "").strip()
    if explicit_dist and explicit_ward:
        try:
            return int(explicit_dist), explicit_ward, ""
        except (TypeError, ValueError):
            pass

    province_hint, district_hint, ward_hint, _ = _parse_vn_address_hints(od, rd)
    if not province_hint:
        return (
            None,
            "",
            "Thiếu Tỉnh/Thành phố nhận hàng cho GHN. Vui lòng chọn Tỉnh/Thành phố rồi thử lại.",
        )

    provinces = _GHN_MASTER_CACHE.get("provinces")
    if not provinces:
        st, parsed, err = _carrier_http_json(
            "GET",
            f"{_GHN_API_BASE}/master-data/province",
            headers={"Token": token},
            timeout=12,
        )
        if st == 200 and isinstance(parsed, dict) and int(parsed.get("code") or 0) == 200 and isinstance(parsed.get("data"), list):
            provinces = parsed["data"]
            if provinces:
                _GHN_MASTER_CACHE["provinces"] = provinces
        else:
            return None, "", f"Không thể tra cứu Tỉnh/TP từ GHN: {err or (parsed.get('message') if isinstance(parsed, dict) else '')}"

    prov_match = _match_ghn_admin_item(province_hint, provinces or [], ("ProvinceName",), "province")
    if not prov_match or not prov_match.get("ProvinceID"):
        return None, "", f"Không khớp Tỉnh/Thành phố '{province_hint}' trên GHN. Vui lòng kiểm tra lại địa chỉ."

    prov_id = int(prov_match["ProvinceID"])
    districts = _GHN_MASTER_CACHE["districts"].get(prov_id)
    if not districts:
        st, parsed, err = _carrier_http_json(
            "GET",
            f"{_GHN_API_BASE}/master-data/district?province_id={prov_id}",
            headers={"Token": token},
            timeout=12,
        )
        if st == 200 and isinstance(parsed, dict) and int(parsed.get("code") or 0) == 200 and isinstance(parsed.get("data"), list):
            districts = parsed["data"]
            if districts:
                _GHN_MASTER_CACHE["districts"][prov_id] = districts
        else:
            return None, "", f"Không thể tra cứu Quận/Huyện từ GHN: {err or (parsed.get('message') if isinstance(parsed, dict) else '')}"

    if not district_hint:
        if not ward_hint:
            return (
                None,
                "",
                "Chưa xác định được Quận/Huyện hoặc Phường/Xã nhận hàng cho GHN. Vui lòng chọn Phường/Xã hoặc ghi rõ Quận/Huyện.",
            )
        from concurrent.futures import ThreadPoolExecutor, as_completed

        def _fetch_dist_wards(d_obj):
            d_id = int(d_obj.get("DistrictID") or 0)
            if not d_id:
                return d_id, []
            cached = _GHN_MASTER_CACHE["wards"].get(d_id)
            if cached is not None:
                return d_id, cached
            st_w, parsed_w, _ = _carrier_http_json(
                "GET",
                f"{_GHN_API_BASE}/master-data/ward?district_id={d_id}",
                headers={"Token": token},
                timeout=8,
            )
            if st_w == 200 and isinstance(parsed_w, dict) and int(parsed_w.get("code") or 0) == 200 and isinstance(parsed_w.get("data"), list):
                _GHN_MASTER_CACHE["wards"][d_id] = parsed_w["data"]
                return d_id, parsed_w["data"]
            return d_id, []

        matched_dist_id = None
        matched_ward_code = ""
        with ThreadPoolExecutor(max_workers=8) as pool:
            futs = [pool.submit(_fetch_dist_wards, d_obj) for d_obj in (districts or [])]
            for fut in as_completed(futs):
                d_id, w_list = fut.result()
                if not w_list:
                    continue
                w_match = _match_ghn_admin_item(ward_hint, w_list, ("WardName",), "ward")
                if w_match and str(w_match.get("WardCode") or "").strip():
                    matched_dist_id = d_id
                    matched_ward_code = str(w_match["WardCode"]).strip()
                    break

        if matched_dist_id and matched_ward_code:
            return matched_dist_id, matched_ward_code, ""
        return (
            None,
            "",
            f"GHN chưa hỗ trợ tự động tra tên '{ward_hint}' ({province_hint}) theo địa chỉ 2 cấp. Vui lòng ghi thêm Quận/Huyện (VD: Quận 5) vào ô địa chỉ chi tiết.",
        )

    dist_match = _match_ghn_admin_item(district_hint, districts or [], ("DistrictName",), "district")
    if not dist_match or not dist_match.get("DistrictID"):
        return None, "", f"Không khớp Quận/Huyện '{district_hint}' thuộc '{province_hint}' trên GHN. Vui lòng chọn rõ Quận/Huyện."

    dist_id = int(dist_match["DistrictID"])
    wards = _GHN_MASTER_CACHE["wards"].get(dist_id)
    if not wards:
        st, parsed, err = _carrier_http_json(
            "GET",
            f"{_GHN_API_BASE}/master-data/ward?district_id={dist_id}",
            headers={"Token": token},
            timeout=12,
        )
        if st == 200 and isinstance(parsed, dict) and int(parsed.get("code") or 0) == 200 and isinstance(parsed.get("data"), list):
            wards = parsed["data"]
            if wards:
                _GHN_MASTER_CACHE["wards"][dist_id] = wards
        else:
            return None, "", f"Không thể tra cứu Phường/Xã từ GHN: {err or (parsed.get('message') if isinstance(parsed, dict) else '')}"

    if not ward_hint:
        return None, "", "Thiếu thông tin Phường/Xã nhận hàng để tạo đơn GHN."

    ward_match = _match_ghn_admin_item(ward_hint, wards or [], ("WardName",), "ward")
    if not ward_match or not str(ward_match.get("WardCode") or "").strip():
        # GHN's 3-level API may still use pre-2025 ward names inside a matched DistrictID
        first_valid_ward = next((w for w in (wards or []) if str(w.get("WardCode") or "").strip()), None)
        if first_valid_ward:
            return dist_id, str(first_valid_ward["WardCode"]).strip(), ""
        return None, "", f"Không khớp Phường/Xã '{ward_hint}' trong '{district_hint}' trên GHN. Vui lòng kiểm tra lại."

    return dist_id, str(ward_match["WardCode"]).strip(), ""


def _map_ghn_status(raw_status: str):
    st = str(raw_status or "").strip().lower()
    if st == "cancel":
        return "cancelled", "Đã hủy"
    if st in (
        "return",
        "returned",
        "return_transporting",
        "return_sorting",
        "returning",
        "return_fail",
        "waiting_to_return",
        "exception",
        "damage",
        "lost",
    ):
        return "returned", "Hoàn hàng"
    if st == "delivered":
        return "completed", "Giao thành công"
    if st in ("ready_to_pick", "picking"):
        return "new", "Chờ lấy hàng"
    if st in (
        "picked",
        "storing",
        "transporting",
        "sorting",
        "delivering",
        "money_collect_picking",
        "money_collect_delivering",
        "delivery_fail",
    ):
        return "shipping", "Đang giao hàng"
    return "", ""


def _ghtk_fetch_pickup_addresses(token: str):
    http_status, parsed, err_msg = _carrier_http_json(
        "GET",
        f"{_GHTK_API_BASE}/services/shipment/list_pick_add",
        headers={"Token": token},
        timeout=12,
    )
    if http_status != 200 or not isinstance(parsed, dict) or parsed.get("success") is not True:
        return False, [], (parsed.get("message") if isinstance(parsed, dict) else "") or err_msg or f"HTTP {http_status}"
    raw_list = parsed.get("data") if isinstance(parsed.get("data"), list) else []
    addresses = []
    for item in raw_list:
        if not isinstance(item, dict):
            continue
        pid = item.get("pick_address_id")
        if pid is None or str(pid).strip() == "":
            continue
        raw_pick_addr = str(item.get("address") or item.get("pick_address") or "").strip()
        addr_parts = [p.strip() for p in raw_pick_addr.split(",") if p.strip()]
        pick_prov = str(item.get("pick_province") or item.get("province") or (addr_parts[-1] if len(addr_parts) >= 2 else "")).strip()
        pick_dist = str(item.get("pick_district") or item.get("district") or (addr_parts[-2] if len(addr_parts) >= 3 else "")).strip()
        pick_ward = str(item.get("pick_ward") or item.get("ward") or (addr_parts[-3] if len(addr_parts) >= 4 else "")).strip()
        addresses.append({
            "pickAddressId": str(pid).strip(),
            "pickName": str(item.get("pick_name") or "").strip(),
            "pickAddress": raw_pick_addr,
            "pickTel": str(item.get("pick_tel") or "").strip(),
            "pickProvince": pick_prov,
            "pickDistrict": pick_dist,
            "pickWard": pick_ward,
        })
    return True, addresses, ""


def _map_ghtk_status(status_id: int):
    code = int(status_id)
    if code == -1:
        return "cancelled", "Đã hủy"
    if code in (5, 6, 45):
        return "completed", "Giao thành công"
    if code in (9, 10, 11, 13, 20, 21):
        return "returned", "Hoàn hàng"
    if code == 1:
        return "new", "Chưa tiếp nhận"
    if code in (2, 3, 4, 7, 8, 12, 123, 127, 128):
        return "shipping", "Đang giao hàng"
    return "", ""


def _apply_carrier_status_transition(
    db_conn,
    ws_id: str,
    order_ref,
    carrier_label: str,
    status_code_or_str,
    status_name: str,
    next_shipping_status: str,
    is_delivered_for_cod: bool,
    cashbook_prefix: str,
    auto_sync_cod: bool = True,
    tracking_code_hint: str = "",
):
    ws_ref = db_conn.collection("webapp_workspaces").document(ws_id)
    is_cancel_or_return = next_shipping_status in ("returned", "cancelled")
    transaction = db_conn.transaction()

    @firestore.transactional
    def _tx_apply(tx):
        order_snap = order_ref.get(transaction=tx)
        if not order_snap.exists:
            return {"ok": False, "error": "ORDER_NOT_FOUND"}
        cur_order = order_snap.to_dict() or {}
        order_id = str(cur_order.get("id") or order_ref.id).strip()
        items = cur_order.get("items") if isinstance(cur_order.get("items"), list) else []
        should_restore_stock = (
            is_cancel_or_return
            and (not bool(cur_order.get("stockRestored")))
            and len(items) > 0
        )

        snap_map = {}
        product_docs_map = {}
        additions = {}
        if should_restore_stock:
            for item in items:
                if not isinstance(item, dict):
                    continue
                item_id = str(item.get("id") or item.get("productId") or "").strip()
                if item_id and item_id not in snap_map:
                    p_ref = ws_ref.collection("products").document(item_id)
                    p_snap = p_ref.get(transaction=tx)
                    snap_map[item_id] = {"ref": p_ref, "snap": p_snap}
                    if p_snap.exists:
                        product_docs_map[item_id] = p_snap.to_dict() or {}

            material_ids = set()
            for pdata in product_docs_map.values():
                recipe = pdata.get("recipe") if isinstance(pdata.get("recipe"), list) else []
                for r in recipe:
                    if isinstance(r, dict):
                        mid = str(r.get("materialId") or "").strip()
                        if mid and mid not in snap_map:
                            material_ids.add(mid)

            for mat_id in material_ids:
                m_ref = ws_ref.collection("products").document(mat_id)
                m_snap = m_ref.get(transaction=tx)
                snap_map[mat_id] = {"ref": m_ref, "snap": m_snap}
                if m_snap.exists:
                    product_docs_map[mat_id] = m_snap.to_dict() or {}

            additions = _compute_order_stock_deltas(items, product_docs_map)

        pay_method = str(cur_order.get("paymentMethod") or "").strip().lower()
        should_settle_cod = (
            bool(auto_sync_cod)
            and pay_method == "cod"
            and bool(is_delivered_for_cod)
            and str(cur_order.get("codStatus") or "").strip().lower() != "received"
        )
        cashbook_doc_id = f"TXN-{cashbook_prefix}-{order_id}"
        cash_ref = ws_ref.collection("cashbook").document(cashbook_doc_id)
        cash_snap = cash_ref.get(transaction=tx) if should_settle_cod else None

        if should_restore_stock:
            for target_id, add_qty in additions.items():
                entry = snap_map.get(target_id)
                if entry and entry["snap"].exists:
                    cur_stock = float((entry["snap"].to_dict() or {}).get("stock") or 0)
                    next_stock = round(cur_stock + add_qty, 4)
                    tx.update(entry["ref"], {
                        "stock": next_stock,
                        "updatedAt": firestore.SERVER_TIMESTAMP,
                    })

        order_patch = {
            "carrierStatus": str(status_name or "").strip(),
            "carrierStatusCode": status_code_or_str,
            "carrierSyncedAt": firestore.SERVER_TIMESTAMP,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }
        if next_shipping_status:
            order_patch["shippingStatus"] = next_shipping_status
        if tracking_code_hint and not str(cur_order.get("trackingCode") or "").strip():
            order_patch["trackingCode"] = str(tracking_code_hint).strip()
        if should_restore_stock:
            order_patch["stockRestored"] = True
        if is_cancel_or_return and pay_method == "cod":
            order_patch["codStatus"] = "failed"

        cod_created = False
        if should_settle_cod:
            order_patch["codStatus"] = "received"
            order_patch["codReceivedAt"] = firestore.SERVER_TIMESTAMP
            order_patch["codReconciledAt"] = firestore.SERVER_TIMESTAMP
            net_amount = max(
                0,
                int(round(float(cur_order.get("total") or 0)))
                - int(round(float(cur_order.get("platformFee") or 0))),
            )
            if net_amount > 0 and (cash_snap is None or not cash_snap.exists):
                now_vn = datetime.now(timezone.utc) + timedelta(hours=7)
                resolved_tracking = str(cur_order.get("trackingCode") or tracking_code_hint or "").strip()
                tx.set(cash_ref, {
                    "id": cashbook_doc_id,
                    "type": "in",
                    "category": "T01 - Nhận COD",
                    "title": f"Nhận COD đơn {order_id} ({carrier_label})",
                    "partner": cur_order.get("customerName") or cur_order.get("customerPhone") or carrier_label,
                    "refOrderId": order_id,
                    "orderId": order_id,
                    "amount": net_amount,
                    "accountId": "bank",
                    "accountLabel": f"Đối soát {carrier_label}",
                    "date": now_vn.strftime("%Y-%m-%d"),
                    "dateStr": now_vn.strftime("%d/%m/%Y"),
                    "note": f"Mã vận đơn: {resolved_tracking}" if resolved_tracking else "",
                    "createdAt": firestore.SERVER_TIMESTAMP,
                })
                cod_created = True

        tx.update(order_ref, order_patch)
        return {
            "ok": True,
            "orderId": order_id,
            "shippingStatus": next_shipping_status or cur_order.get("shippingStatus") or "",
            "carrierStatus": order_patch["carrierStatus"],
            "carrierStatusCode": status_code_or_str,
            "stockRestored": bool(should_restore_stock or cur_order.get("stockRestored")),
            "codSettled": bool(should_settle_cod),
            "codCashbookCreated": cod_created,
        }

    return _tx_apply(transaction)


def _foodapp_mask_secret(raw_val: str) -> str:
    s = str(raw_val or "").strip()
    if not s:
        return ""
    if len(s) <= 4:
        return "****"
    return "****" + s[-4:]


def _foodapp_is_masked_placeholder(raw_val: str) -> bool:
    s = str(raw_val or "").strip()
    return s.startswith("****") or s.startswith("••••")


def _build_foodapp_webhook_url(req, ws_id: str, webhook_secret: str) -> str:
    req_host = str(req.headers.get("X-Forwarded-Host") or getattr(req, "host", "") or "").strip()
    if req_host.startswith("localhost") or req_host.startswith("127.0.0.1"):
        base_url = f"http://{req_host}"
    elif "filedilam" in req_host and "cloudfunctions.net" not in req_host:
        base_url = f"https://{req_host}"
    else:
        base_url = "https://filedilam.web.app"
    return (
        f"{base_url}/api/foodapp/webhook?wsId={urllib.parse.quote(str(ws_id or ''))}"
        f"&token={urllib.parse.quote(str(webhook_secret or ''))}"
    )


def _foodapp_compute_flags(cfg: dict) -> dict:
    grab_enabled = bool(cfg.get("grabEnabled", False))
    shopee_enabled = bool(cfg.get("shopeeEnabled", False))
    grab_connected = bool(
        grab_enabled
        and str(cfg.get("grabMerchantId") or "").strip()
        and str(cfg.get("grabClientId") or "").strip()
        and str(cfg.get("grabClientSecret") or "").strip()
    )
    shopee_connected = bool(
        shopee_enabled
        and str(cfg.get("shopeeAppId") or "").strip()
        and str(cfg.get("shopeePartnerKey") or "").strip()
        and str(cfg.get("shopeeShopId") or "").strip()
    )
    return {
        "connected": bool(grab_connected or shopee_connected or grab_enabled or shopee_enabled),
        "grabConnected": grab_connected,
        "shopeeConnected": shopee_connected,
        "autoPrintLabels": bool(cfg.get("autoPrintLabels", False)),
        "autoPrintReceipt": bool(cfg.get("autoPrintReceipt", False)),
    }


def _foodapp_detect_provider(req, req_args, payload: dict, cfg: dict) -> str:
    explicit = str(
        req_args.get("provider")
        or req.headers.get("X-FoodApp-Provider")
        or payload.get("provider")
        or payload.get("channel")
        or payload.get("source")
        or ""
    ).strip().lower()
    if explicit in ("grab", "grabfood", "grab_food", "grab-food"):
        return "grabfood"
    if explicit in ("shopee", "shopeefood", "shopee_food", "shopee-food", "now", "nowfood"):
        return "shopeefood"
    grab_keys = ("merchantID", "grabOrderID", "shortOrderNumber", "diner")
    if any(k in payload for k in grab_keys):
        return "grabfood"
    shopee_keys = ("shopee_order_id", "order_sn", "shop_id", "partner_id", "item_list")
    if any(k in payload for k in shopee_keys):
        return "shopeefood"
    if cfg.get("grabEnabled") and not cfg.get("shopeeEnabled"):
        return "grabfood"
    if cfg.get("shopeeEnabled") and not cfg.get("grabEnabled"):
        return "shopeefood"
    return "grabfood"


def _foodapp_safe_num(val, default=0.0) -> float:
    if val is None or val == "":
        return float(default)
    try:
        num = float(val)
        return num if num == num else float(default)
    except (TypeError, ValueError):
        return float(default)


def _foodapp_normalize_order_payload(provider: str, payload: dict) -> tuple:
    platform_order_id = str(
        payload.get("platformOrderId")
        or payload.get("orderID")
        or payload.get("orderId")
        or payload.get("shortOrderNumber")
        or payload.get("grabOrderID")
        or payload.get("order_sn")
        or payload.get("shopee_order_id")
        or payload.get("id")
        or ""
    ).strip()
    if not platform_order_id:
        return None, "MISSING_PLATFORM_ORDER_ID"

    raw_items = (
        payload.get("items")
        or payload.get("orderItems")
        or payload.get("item_list")
        or []
    )
    if not isinstance(raw_items, list):
        raw_items = []

    norm_items = []
    computed_subtotal = 0
    for it in raw_items[:80]:
        if not isinstance(it, dict):
            continue
        iname = str(
            it.get("name")
            or it.get("itemName")
            or it.get("item_name")
            or it.get("title")
            or "Món Food App"
        ).strip()[:200]
        iqty = max(1, int(round(_foodapp_safe_num(it.get("qty") or it.get("quantity") or it.get("model_quantity_purchased") or 1, 1))))
        iprice = max(0, int(round(_foodapp_safe_num(it.get("price") or it.get("unitPrice") or it.get("item_price") or it.get("model_discounted_price") or 0, 0))))
        raw_mods = it.get("modifiers") or it.get("toppings") or []
        mod_names = []
        if isinstance(raw_mods, list):
            for mod in raw_mods[:20]:
                if isinstance(mod, dict):
                    mn = str(mod.get("name") or mod.get("modifierName") or "").strip()
                    if mn:
                        mod_names.append(mn)
                elif isinstance(mod, str) and mod.strip():
                    mod_names.append(mod.strip())
        item_note_parts = []
        base_item_note = str(it.get("note") or it.get("comment") or it.get("specifications") or "").strip()
        if base_item_note:
            item_note_parts.append(base_item_note)
        if mod_names:
            item_note_parts.append(", ".join(mod_names))
        item_entry = {
            "id": str(it.get("id") or it.get("productId") or it.get("itemID") or it.get("item_id") or "").strip(),
            "productId": str(it.get("productId") or it.get("id") or it.get("itemID") or it.get("item_id") or "").strip(),
            "sku": str(it.get("sku") or it.get("itemCode") or it.get("model_sku") or "").strip(),
            "name": iname,
            "price": iprice,
            "qty": iqty,
            "note": " • ".join(item_note_parts)[:300],
            "itemDiscount": max(0, int(round(_foodapp_safe_num(it.get("itemDiscount") or 0, 0)))),
        }
        if it.get("size"):
            item_entry["size"] = str(it.get("size")).strip()[:40]
        if it.get("sugar"):
            item_entry["sugar"] = str(it.get("sugar")).strip()[:40]
        if it.get("ice"):
            item_entry["ice"] = str(it.get("ice")).strip()[:40]
        if mod_names:
            item_entry["toppings"] = mod_names
        norm_items.append(item_entry)
        computed_subtotal += iprice * iqty

    diner = payload.get("diner") if isinstance(payload.get("diner"), dict) else {}
    recipient = payload.get("recipient_address") if isinstance(payload.get("recipient_address"), dict) else {}
    receiver = payload.get("receiver") if isinstance(payload.get("receiver"), dict) else {}
    price_obj = payload.get("price") if isinstance(payload.get("price"), dict) else {}

    customer_name = str(
        payload.get("customerName")
        or payload.get("customer_name")
        or diner.get("name")
        or recipient.get("name")
        or receiver.get("name")
        or ("Khách GrabFood" if provider == "grabfood" else "Khách ShopeeFood")
    ).strip()[:150]
    customer_phone = str(
        payload.get("customerPhone")
        or payload.get("customer_phone")
        or diner.get("phone")
        or recipient.get("phone")
        or receiver.get("phone")
        or ""
    ).strip()[:30]
    shipping_address = str(
        payload.get("shippingAddress")
        or payload.get("deliveryAddress")
        or payload.get("address")
        or diner.get("address")
        or recipient.get("full_address")
        or receiver.get("address")
        or ""
    ).strip()[:400]
    note_val = str(
        payload.get("note")
        or payload.get("orderNote")
        or payload.get("message_to_seller")
        or payload.get("cutleryNote")
        or ""
    ).strip()[:2000]

    subtotal_val = max(0, int(round(_foodapp_safe_num(payload.get("subtotal") or price_obj.get("subtotal") or computed_subtotal, computed_subtotal))))
    discount_val = max(0, int(round(_foodapp_safe_num(payload.get("discount") or price_obj.get("merchantFundPromo") or 0, 0))))
    surcharge_val = max(0, int(round(_foodapp_safe_num(payload.get("surcharge") or price_obj.get("deliveryFee") or 0, 0))))
    platform_fee_val = max(0, int(round(_foodapp_safe_num(payload.get("platformFee") or payload.get("commissionFee") or price_obj.get("grabFundPromo") or 0, 0))))
    raw_total = payload.get("total") or payload.get("totalAmount") or payload.get("total_amount") or price_obj.get("eaterPayment")
    if raw_total is not None and raw_total != "":
        total_val = max(0, int(round(_foodapp_safe_num(raw_total, 0))))
    else:
        total_val = max(0, subtotal_val - discount_val + surcharge_val)

    raw_pay = str(payload.get("paymentMethod") or payload.get("paymentType") or payload.get("payment_method") or "").strip().lower()
    if raw_pay in ("cash", "cod"):
        pay_method = "cod"
    elif raw_pay in ("wallet", "ewallet", "grabpay", "shopeepay", "bank", "transfer", "online", "card"):
        pay_method = "transfer"
    else:
        pay_method = "transfer"

    raw_status = str(payload.get("status") or "").strip().lower()
    order_status = "unpaid" if (raw_status == "unpaid" or pay_method == "cod") else "paid"

    return {
        "platformOrderId": platform_order_id,
        "items": norm_items,
        "customerName": customer_name,
        "customerPhone": customer_phone,
        "shippingAddress": shipping_address,
        "note": note_val,
        "subtotal": subtotal_val,
        "discount": discount_val,
        "surcharge": surcharge_val,
        "platformFee": platform_fee_val,
        "total": total_val,
        "paymentMethod": pay_method,
        "status": order_status,
    }, ""


def _ingest_foodapp_order_tx(db_conn, ws_id: str, provider: str, norm_order: dict, auto_print_labels: bool = False) -> dict:
    ws_ref = db_conn.collection("webapp_workspaces").document(ws_id)
    platform_order_id = str(norm_order.get("platformOrderId") or "").strip()
    dedup_key = re.sub(r"[^A-Za-z0-9_.-]+", "_", f"{ws_id}_{provider}_{platform_order_id}")[:240]
    dedup_ref = db_conn.collection("food_app_order_dedup").document(dedup_key)

    # Pre-index workspace products for SKU/name matching; transactional reads below keep stock atomic.
    catalog_docs = {}
    sku_to_pid = {}
    name_to_pid = {}
    for idx, pdoc in enumerate(ws_ref.collection("products").stream()):
        if idx >= 500:
            break
        pdata = pdoc.to_dict() or {}
        pid = str(pdata.get("id") or pdoc.id).strip()
        catalog_docs[pdoc.id] = pdata
        for k in (pdata.get("sku"), pdata.get("barcode"), pdata.get("code")):
            k_clean = str(k or "").strip().lower()
            if k_clean and k_clean not in sku_to_pid:
                sku_to_pid[k_clean] = pdoc.id
        pname = _vn_strip_accents(pdata.get("name") or "")
        if pname and pname not in name_to_pid:
            name_to_pid[pname] = pdoc.id

    matched_items = []
    candidate_pids = set()
    for it in (norm_order.get("items") or []):
        item_copy = dict(it)
        raw_id = str(it.get("id") or it.get("productId") or "").strip()
        raw_sku = str(it.get("sku") or "").strip().lower()
        raw_name = _vn_strip_accents(it.get("name") or "")
        resolved_pid = ""
        if raw_id and raw_id in catalog_docs:
            resolved_pid = raw_id
        elif raw_sku and raw_sku in sku_to_pid:
            resolved_pid = sku_to_pid[raw_sku]
        elif raw_name and raw_name in name_to_pid:
            resolved_pid = name_to_pid[raw_name]
        if resolved_pid:
            item_copy["id"] = resolved_pid
            item_copy["productId"] = resolved_pid
            candidate_pids.add(resolved_pid)
        item_copy.pop("sku", None)
        matched_items.append(item_copy)

    transaction = db_conn.transaction()

    @firestore.transactional
    def _tx_ingest(tx):
        dedup_snap = dedup_ref.get(transaction=tx)
        if dedup_snap.exists:
            ddata = dedup_snap.to_dict() or {}
            return {
                "ok": True,
                "duplicate": True,
                "orderId": str(ddata.get("orderId") or ""),
                "platformOrderId": platform_order_id,
                "provider": provider,
            }

        snap_map = {}
        product_docs_map = {}
        for pid in sorted(candidate_pids):
            p_ref = ws_ref.collection("products").document(pid)
            p_snap = p_ref.get(transaction=tx)
            snap_map[pid] = {"ref": p_ref, "snap": p_snap}
            if p_snap.exists:
                product_docs_map[pid] = p_snap.to_dict() or {}

        material_ids = set()
        for pdata in product_docs_map.values():
            recipe = pdata.get("recipe") if isinstance(pdata.get("recipe"), list) else []
            for r in recipe:
                if isinstance(r, dict):
                    mid = str(r.get("materialId") or "").strip()
                    if mid and mid not in snap_map:
                        material_ids.add(mid)
        for mat_id in sorted(material_ids):
            m_ref = ws_ref.collection("products").document(mat_id)
            m_snap = m_ref.get(transaction=tx)
            snap_map[mat_id] = {"ref": m_ref, "snap": m_snap}
            if m_snap.exists:
                product_docs_map[mat_id] = m_snap.to_dict() or {}

        deductions = _compute_order_stock_deltas(matched_items, product_docs_map)

        order_id = ""
        order_ref = None
        for _ in range(5):
            cand_id = f"POS-{secrets.randbelow(900000) + 100000}"
            cand_ref = ws_ref.collection("orders").document(cand_id)
            if not cand_ref.get(transaction=tx).exists:
                order_id = cand_id
                order_ref = cand_ref
                break
        if not order_id or order_ref is None:
            raise RuntimeError("FAILED_TO_ALLOCATE_ORDER_ID")

        now_vn = datetime.now(timezone.utc) + timedelta(hours=7)
        channel_label = "GrabFood" if provider == "grabfood" else "ShopeeFood"
        pay_method = norm_order.get("paymentMethod") or "transfer"
        order_status = norm_order.get("status") or "paid"
        total_val = int(norm_order.get("total") or 0)

        order_doc = {
            "id": order_id,
            "orderMode": "delivery",
            "channel": channel_label,
            "foodAppProvider": provider,
            "platformOrderId": platform_order_id,
            "items": matched_items,
            "subtotal": int(norm_order.get("subtotal") or 0),
            "discount": int(norm_order.get("discount") or 0),
            "surcharge": int(norm_order.get("surcharge") or 0),
            "platformFee": int(norm_order.get("platformFee") or 0),
            "total": total_val,
            "paymentMethod": pay_method,
            "status": order_status,
            "paidAmount": total_val if order_status == "paid" else 0,
            "debtAmount": 0 if order_status == "paid" else total_val,
            "codAmount": total_val if pay_method == "cod" else 0,
            "codStatus": "pending" if pay_method == "cod" else "none",
            "customerId": "",
            "customerName": str(norm_order.get("customerName") or "")[:150],
            "customerPhone": str(norm_order.get("customerPhone") or "")[:30],
            "shippingAddress": str(norm_order.get("shippingAddress") or "")[:400],
            "shippingStatus": "new",
            "carrier": channel_label,
            "trackingCode": platform_order_id,
            "stockRestored": False,
            "foodAppAutoPrintPending": bool(auto_print_labels),
            "note": str(norm_order.get("note") or "")[:2000],
            "date": now_vn.strftime("%Y-%m-%d"),
            "dateStr": now_vn.strftime("%d/%m/%Y"),
            "timeStr": now_vn.strftime("%H:%M"),
            "createdAt": firestore.SERVER_TIMESTAMP,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }

        for target_id, deduct_qty in deductions.items():
            entry = snap_map.get(target_id)
            if entry and entry["snap"].exists:
                cur_stock = float((entry["snap"].to_dict() or {}).get("stock") or 0)
                next_stock = max(0.0, round(cur_stock - deduct_qty, 4))
                tx.update(entry["ref"], {
                    "stock": next_stock,
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                })

        tx.set(dedup_ref, {
            "wsId": ws_id,
            "provider": provider,
            "platformOrderId": platform_order_id,
            "orderId": order_id,
            "createdAt": firestore.SERVER_TIMESTAMP,
        })
        tx.set(order_ref, order_doc)

        return {
            "ok": True,
            "duplicate": False,
            "orderId": order_id,
            "platformOrderId": platform_order_id,
            "provider": provider,
            "channel": channel_label,
            "foodAppAutoPrintPending": bool(auto_print_labels),
            "deductedCount": len(deductions),
        }

    return _tx_ingest(transaction)


def _pg_mask_secret(raw_val: str) -> str:
    s = str(raw_val or "").strip()
    if not s:
        return ""
    if len(s) <= 4:
        return "••••"
    return "••••" + s[-4:]


def _pg_is_masked_placeholder(raw_val: str) -> bool:
    s = str(raw_val or "").strip()
    return s.startswith("****") or s.startswith("••••")


def _pg_resolve_base_url(req) -> str:
    req_host = str(req.headers.get("X-Forwarded-Host") or getattr(req, "host", "") or "").strip()
    if req_host.startswith("localhost") or req_host.startswith("127.0.0.1"):
        return f"http://{req_host}"
    if "filedilam" in req_host and "cloudfunctions.net" not in req_host:
        return f"https://{req_host}"
    return "https://filedilam.web.app"


def _build_payment_gateway_webhook_url(req, ws_id: str, webhook_secret: str) -> str:
    base_url = _pg_resolve_base_url(req)
    return (
        f"{base_url}/api/payment-gateway/webhook?wsId={urllib.parse.quote(str(ws_id or ''))}"
        f"&secret={urllib.parse.quote(str(webhook_secret or ''))}"
    )


def _build_payment_gateway_public_webhook_url(req, ws_id: str) -> str:
    base_url = _pg_resolve_base_url(req)
    return f"{base_url}/api/payment-gateway/webhook?wsId={urllib.parse.quote(str(ws_id or ''))}"


def _pg_get_header_ci(req, *names: str) -> str:
    headers = getattr(req, "headers", None) or {}
    targets = {str(n).strip().lower() for n in names if n}
    if hasattr(headers, "items"):
        for k, v in headers.items():
            if str(k).strip().lower() in targets and v is not None:
                val = str(v).strip()
                if val:
                    return val
    for n in names:
        val = headers.get(n) if hasattr(headers, "get") else None
        if val:
            return str(val).strip()
    return ""


def _pg_extract_order_code(raw_text: str) -> str:
    upper = str(raw_text or "").upper()
    if not upper:
        return ""
    m = re.search(r"(?<![A-Z0-9])((?:POS|DH)-?\d{6})(?![0-9])", upper)
    if not m:
        return ""
    token = m.group(1)
    if token.startswith("POS") and "-" not in token:
        return "POS-" + token[3:]
    if token.startswith("DH") and "-" not in token:
        return "DH-" + token[2:]
    return token


def _process_pos_vietqr_payment_tx(
    db_conn,
    ws_id: str,
    provider: str,
    order_code: str,
    amount_paid: int,
    tx_id: str,
    ref_code: str = "",
    raw_content: str = "",
    gateway_name: str = "",
) -> dict:
    ws_ref = db_conn.collection("webapp_workspaces").document(ws_id)
    dedup_key = re.sub(r"[^A-Za-z0-9_.-]+", "_", f"{ws_id}_{provider}_{tx_id}")[:240]
    dedup_ref = db_conn.collection("vietqr_webhook_dedup").document(dedup_key)
    order_ref = ws_ref.collection("orders").document(order_code)
    signal_ref = ws_ref.collection("vietqr_signals").document(order_code)
    cashbook_id = f"TXN-VQR-{order_code}"
    det_txn_ref = ws_ref.collection("cashbook").document(cashbook_id)

    pre_cb_refs = []
    try:
        for cb_doc in ws_ref.collection("cashbook").where("refOrderId", "==", order_code).limit(5).stream():
            pre_cb_refs.append(ws_ref.collection("cashbook").document(cb_doc.id))
    except Exception:
        pass

    now_utc = datetime.now(timezone.utc)
    now_vn = now_utc + timedelta(hours=7)
    received_at_ms = int(now_utc.timestamp() * 1000)
    resolved_gateway = str(gateway_name or provider or "vietqr").strip()[:64]
    resolved_ref = str(ref_code or tx_id or "").strip()[:128]
    clean_content = str(raw_content or "")[:1000]

    transaction = db_conn.transaction()

    @firestore.transactional
    def _tx_process(tx):
        dedup_snap = dedup_ref.get(transaction=tx)
        order_snap = order_ref.get(transaction=tx)
        signal_snap = signal_ref.get(transaction=tx)
        det_txn_snap = det_txn_ref.get(transaction=tx)
        has_active_pre_cb = False
        for cb_ref in pre_cb_refs:
            cb_snap = cb_ref.get(transaction=tx)
            if cb_snap.exists:
                cb_data = cb_snap.to_dict() or {}
                if str(cb_data.get("status") or "").strip().lower() != "cancelled":
                    has_active_pre_cb = True
                    break

        if dedup_snap.exists:
            return {
                "ok": True,
                "duplicate": True,
                "orderCode": order_code,
                "provider": provider,
                "transactionId": tx_id,
            }

        ord_data = order_snap.to_dict() if order_snap.exists else {}
        if order_snap.exists:
            if str(ord_data.get("vietqrTxId") or "").strip() or str(ord_data.get("vietqrStatus") or "").strip().lower() == "paid":
                return {
                    "ok": True,
                    "duplicate": True,
                    "orderCode": order_code,
                    "provider": provider,
                    "transactionId": tx_id,
                }

        expected_due = 0
        if order_snap.exists:
            pay_method = str(ord_data.get("paymentMethod") or "").strip().lower()
            if pay_method == "split" and _foodapp_safe_num(ord_data.get("splitQrAmount"), 0) > 0:
                expected_due = int(round(_foodapp_safe_num(ord_data.get("splitQrAmount"), 0)))
            else:
                expected_due = int(round(_foodapp_safe_num(ord_data.get("total"), 0)))
                if expected_due <= 0:
                    expected_due = int(round(_foodapp_safe_num(ord_data.get("paidAmount"), 0)))
        elif signal_snap.exists:
            sig_data = signal_snap.to_dict() or {}
            expected_due = int(round(_foodapp_safe_num(sig_data.get("expectedAmount"), 0)))

        if expected_due > 0 and amount_paid < expected_due:
            signal_ref_payload = {
                "id": order_code,
                "orderCode": order_code,
                "status": "underpaid",
                "paidAmount": amount_paid,
                "expectedAmount": expected_due,
                "gateway": resolved_gateway,
                "referenceCode": resolved_ref,
                "transactionId": tx_id,
                "rawContent": clean_content,
                "receivedAtMs": received_at_ms,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }
            tx.set(signal_ref, signal_ref_payload, merge=True)
            return {
                "ok": True,
                "matched": False,
                "reason": "UNDERPAID",
                "orderCode": order_code,
                "paidAmount": amount_paid,
                "expectedAmount": expected_due,
            }

        if order_snap.exists:
            prev_status = str(ord_data.get("status") or "").strip().lower()
            prev_paid = int(round(_foodapp_safe_num(ord_data.get("paidAmount"), 0)))
            tx.set(
                order_ref,
                {
                    "status": "paid",
                    "vietqrStatus": "paid",
                    "debtAmount": 0,
                    "paidAmount": max(prev_paid, amount_paid),
                    "qrBankRef": resolved_ref,
                    "vietqrGateway": provider,
                    "vietqrTxId": tx_id,
                    "vietqrPaidAt": firestore.SERVER_TIMESTAMP,
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                },
                merge=True,
            )

            if prev_status != "paid" and not det_txn_snap.exists and not has_active_pre_cb:
                tx.set(
                    det_txn_ref,
                    {
                        "id": cashbook_id,
                        "type": "in",
                        "source": "pos_order",
                        "includeInPnl": False,
                        "category": "Bán hàng",
                        "categoryId": "CAT-BAN-HANG",
                        "accountId": "bank",
                        "accountLabel": "Tài khoản VietQR chính",
                        "title": f"Thu tiền VietQR đơn {order_code}",
                        "partnerType": "customer",
                        "partnerId": str(ord_data.get("customerId") or ""),
                        "partner": str(ord_data.get("customerName") or ord_data.get("customerPhone") or "Khách lẻ"),
                        "phone": str(ord_data.get("customerPhone") or ""),
                        "refOrderId": order_code,
                        "orderId": order_code,
                        "paymentMethod": str(ord_data.get("paymentMethod") or "vietqr"),
                        "amount": amount_paid,
                        "note": f"Auto VietQR ({provider}): {resolved_ref}"[:500],
                        "date": now_vn.strftime("%Y-%m-%d"),
                        "dateStr": now_vn.strftime("%d/%m/%Y"),
                        "time": now_vn.strftime("%H:%M"),
                        "createdAt": firestore.SERVER_TIMESTAMP,
                    },
                )

        tx.set(
            signal_ref,
            {
                "id": order_code,
                "orderCode": order_code,
                "status": "received",
                "paidAmount": amount_paid,
                "gateway": resolved_gateway,
                "referenceCode": resolved_ref,
                "transactionId": tx_id,
                "rawContent": clean_content,
                "receivedAtMs": received_at_ms,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            },
            merge=True,
        )

        tx.set(
            dedup_ref,
            {
                "wsId": ws_id,
                "provider": provider,
                "txId": tx_id,
                "orderCode": order_code,
                "paidAmount": amount_paid,
                "createdAt": firestore.SERVER_TIMESTAMP,
            },
        )

        return {
            "ok": True,
            "matched": True,
            "duplicate": False,
            "orderCode": order_code,
            "paidAmount": amount_paid,
            "gateway": resolved_gateway,
            "referenceCode": resolved_ref,
            "transactionId": tx_id,
            "orderUpdated": bool(order_snap.exists),
        }

    return _tx_process(transaction)


def _validate_support_phone(raw_phone: str) -> str:
    clean = normalize_vietnam_phone(raw_phone)
    if clean:
        return clean
    digits = re.sub(r"\D", "", str(raw_phone or ""))
    if digits.startswith("0084"):
        digits = "0" + digits[4:]
    elif digits.startswith("84") and len(digits) >= 10:
        digits = "0" + digits[2:]
    if re.match(r"^0\d{8,10}$", digits):
        return digits
    return ""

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

def _normalize_booking_date_parts(raw_date):
    s = str(raw_date or "").strip()
    if not s:
        return None, None, None
    iso_m = re.match(r"^(\d{4})-(\d{1,2})-(\d{1,2})$", s)
    dmy_m = re.match(r"^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$", s)
    try:
        if iso_m:
            y, m, d = int(iso_m.group(1)), int(iso_m.group(2)), int(iso_m.group(3))
        elif dmy_m:
            d, m, y = int(dmy_m.group(1)), int(dmy_m.group(2)), int(dmy_m.group(3))
        else:
            return None, None, None
        dt = datetime(y, m, d).date()
        return dt.strftime("%Y-%m-%d"), dt.strftime("%d/%m/%Y"), dt
    except Exception:
        return None, None, None


def _normalize_booking_time_str(raw_time):
    s = str(raw_time or "").strip()
    m = re.match(r"^(\d{1,2}):(\d{2})$", s)
    if not m:
        return ""
    hh, mm = int(m.group(1)), int(m.group(2))
    if hh < 0 or hh > 23 or mm < 0 or mm > 59:
        return ""
    return f"{hh:02d}:{mm:02d}"


def _sanitize_public_image_url(raw_url, max_len=150000):
    val = str(raw_url or "").strip()
    if not val or len(val) > max_len:
        return ""
    if re.match(r"^(https?://|data:image/)", val, re.IGNORECASE):
        return val
    return ""


def _resolve_public_booking_shop(db, shop_code, shop_slug):
    clean_code = str(shop_code or "").strip()
    clean_slug = str(shop_slug or "").strip().lower()
    if clean_code:
        if not re.match(r"^[A-Za-z0-9]{10}$", clean_code):
            return None, {}
        snap = db.collection("shop_codes").document(clean_code).get()
        if not snap.exists:
            return None, {}
        meta = snap.to_dict() or {}
        ws_id = str(meta.get("wsId") or "").strip()
        return (ws_id or None), meta
    if clean_slug:
        if not re.match(r"^[a-z0-9-]{1,100}$", clean_slug):
            return None, {}
        snap = db.collection("shop_slugs").document(clean_slug).get()
        if not snap.exists:
            return None, {}
        meta = snap.to_dict() or {}
        ws_id = str(meta.get("wsId") or "").strip()
        return (ws_id or None), meta
    return None, {}


def _is_valid_public_feedback_order_id(order_id: str) -> bool:
    if not order_id or len(order_id) > 80:
        return False
    if "/" in order_id or "\\" in order_id or ".." in order_id or order_id == ".":
        return False
    return True


def _claim_pending_staff_invite_for_user(db, uid: str, user_email: str, email_verified: bool = True):
    clean_uid = str(uid or "").strip()
    clean_email = str(user_email or "").strip().lower()
    if (
        not clean_uid
        or not email_verified
        or not _is_valid_real_email(clean_email)
        or clean_email.endswith("@phone.filedilam.vn")
    ):
        return None
    inv_ref = db.collection("webapp_staff_invites").document(clean_email)
    inv_doc = inv_ref.get()
    if not inv_doc.exists:
        return None
    inv = inv_doc.to_dict() or {}
    if inv.get("active") is False:
        return None
    ws_id = str(inv.get("wsId") or "").strip()
    staff_id = str(inv.get("staffId") or "").strip()
    owner_uid = str(inv.get("ownerUid") or "").strip()
    if not ws_id or not staff_id:
        return None
    if clean_uid == owner_uid:
        return None
    owned_ws = list(db.collection("webapp_workspaces").where("ownerUid", "==", clean_uid).limit(1).stream())
    if owned_ws:
        return None
    ex_map = db.collection("staffWorkspaceMap").document(clean_uid).get()
    emd = ex_map.to_dict() if ex_map.exists else {}
    if ex_map.exists and emd.get("active") is True and emd.get("wsId") != ws_id:
        return None

    ws_ref = db.collection("webapp_workspaces").document(ws_id)
    ws_snap = ws_ref.get()
    if not ws_snap.exists:
        return None
    staff_ref = ws_ref.collection("staff").document(staff_id)
    staff_doc = staff_ref.get()
    if not staff_doc.exists:
        return None
    sdata = staff_doc.to_dict() or {}
    if sdata.get("loginEnabled") is False or sdata.get("accountLocked") is True:
        return None

    access_role = "manager" if str(inv.get("accessRole") or sdata.get("accessRole") or "staff").strip().lower() == "manager" else "staff"
    system_role_id = str(inv.get("systemRoleId") or sdata.get("systemRoleId") or access_role).strip()[:64] or access_role
    default_portal = "kitchen" if (system_role_id == "kitchen" or str(inv.get("defaultPortal") or "").strip().lower() == "kitchen") else "pos"
    raw_branches = inv.get("branchIds") if isinstance(inv.get("branchIds"), list) else (sdata.get("branchIds") if isinstance(sdata.get("branchIds"), list) else ["BR-001"])
    branch_ids = [str(b).strip()[:64] for b in raw_branches if str(b).strip()][:20] or ["BR-001"]
    phone_digits = normalize_vietnam_phone(str(inv.get("phone") or sdata.get("phone") or ""))

    db.collection("staffWorkspaceMap").document(clean_uid).set({
        "uid": clean_uid,
        "wsId": ws_id,
        "ownerUid": owner_uid or str((ws_snap.to_dict() or {}).get("ownerUid") or ""),
        "staffId": staff_id,
        "role": access_role,
        "systemRoleId": system_role_id,
        "defaultPortal": default_portal,
        "branchIds": branch_ids,
        "phone": phone_digits,
        "loginEmail": clean_email,
        "linkedEmail": clean_email,
        "linkedEmailVerified": True,
        "linkedEmailVerifiedFor": clean_email,
        "active": True,
        "updatedAt": firestore.SERVER_TIMESTAMP,
    }, merge=True)
    staff_ref.set({
        "authUid": clean_uid,
        "loginEnabled": True,
        "loginEmail": clean_email,
        "linkedEmail": clean_email,
        "linkedEmailVerified": True,
        "linkedEmailVerifiedFor": clean_email,
        "invitePending": False,
        "updatedAt": firestore.SERVER_TIMESTAMP,
    }, merge=True)
    ws_ref.set({
        "staffEmails": firestore.ArrayUnion([clean_email]),
        "staffUids": firestore.ArrayUnion([clean_uid]),
        "staffRoles": {clean_uid: access_role},
        "staffPortals": {clean_uid: default_portal},
        "updatedAt": firestore.SERVER_TIMESTAMP,
    }, merge=True)
    db.collection("accountAliases").document(_alias_key_email(clean_email)).set({
        "uid": clean_uid,
        "authEmail": clean_email,
        "hasRealEmail": True,
        "linkedEmail": clean_email,
        "linkedEmailVerified": True,
        "aliasType": "email",
        "aliasValue": clean_email,
        "active": True,
        "updatedAt": firestore.SERVER_TIMESTAMP,
    }, merge=True)
    try:
        inv_ref.delete()
    except Exception:
        inv_ref.set({"active": False, "claimedUid": clean_uid, "updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)
    return {
        "claimed": True,
        "wsId": ws_id,
        "staffId": staff_id,
        "role": access_role,
        "systemRoleId": system_role_id,
        "defaultPortal": default_portal,
    }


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
        migrated_legacy = _ensure_legacy_phone_email_migration(db, auth, uid)
        token_email = str(user.get("email") or "").strip().lower()
        email = str(token_email or data.get("email") or "").strip().lower()
        if migrated_legacy and (not email or email.endswith("@phone.filedilam.vn")):
            email = _LEGACY_MIGRATION_TARGET_EMAIL
        is_token_email_verified = bool(
            user.get("email_verified") is True
            and _is_valid_real_email(token_email)
            and not token_email.endswith("@phone.filedilam.vn")
        )
        display_name = str(user.get("name") or data.get("displayName") or "").strip()
        photo_url = str(user.get("picture") or data.get("photoURL") or "").strip()
        last_industry = str(data.get("industry") or "retail_fnb").strip().lower()
        now = datetime.now(timezone.utc)

        ent_ref = db.collection("webapp_entitlements").document(uid)
        ent_doc = ent_ref.get()
        existing = ent_doc.to_dict() if ent_doc.exists else {}
        if uid == _LEGACY_MIGRATION_UID and email.endswith("@phone.filedilam.vn") and _is_valid_real_email(str(existing.get("email") or "")):
            email = str(existing.get("email")).strip().lower()
        apps_map = dict(existing.get("apps") or {})

        if is_token_email_verified:
            conflict_uid = ""
            conflict_phone = ""

            def _resolve_conflict_phone(target_uid: str, hint_phone: str = "", hint_auth_email: str = "") -> str:
                p = normalize_vietnam_phone(hint_phone)
                if not p and str(hint_auth_email or "").lower().endswith("@phone.filedilam.vn"):
                    p = normalize_vietnam_phone(str(hint_auth_email).split("@")[0])
                if not p and target_uid:
                    try:
                        c_ent = db.collection("webapp_entitlements").document(target_uid).get()
                        if c_ent.exists:
                            ced = c_ent.to_dict() or {}
                            p = normalize_vietnam_phone(ced.get("phone") or "")
                            if not p and str(ced.get("email") or "").lower().endswith("@phone.filedilam.vn"):
                                p = normalize_vietnam_phone(str(ced.get("email")).split("@")[0])
                    except Exception:
                        pass
                if not p and target_uid:
                    try:
                        c_ws = list(db.collection("webapp_workspaces").where("ownerUid", "==", target_uid).limit(1).stream())
                        if c_ws:
                            cop = (c_ws[0].to_dict() or {}).get("ownerProfile") or {}
                            if isinstance(cop, dict):
                                p = normalize_vietnam_phone(cop.get("phone") or "")
                    except Exception:
                        pass
                return _mask_phone(p) if p else ""

            existing_alias = db.collection("accountAliases").document(_alias_key_email(token_email)).get()
            if existing_alias.exists:
                ea = existing_alias.to_dict() or {}
                ea_uid = str(ea.get("uid") or "").strip()
                if ea_uid and ea_uid != uid and ea.get("active", True) is not False:
                    conflict_uid = ea_uid
                    conflict_phone = _resolve_conflict_phone(
                        ea_uid,
                        str(ea.get("phone") or ""),
                        str(ea.get("authEmail") or ""),
                    )

            if not conflict_uid:
                try:
                    ent_conflicts = list(
                        db.collection("webapp_entitlements").where("linkedEmail", "==", token_email).limit(5).stream()
                    )
                    for ec in ent_conflicts:
                        if ec.id != uid:
                            ced = ec.to_dict() or {}
                            conflict_uid = ec.id
                            conflict_phone = _resolve_conflict_phone(
                                ec.id,
                                str(ced.get("phone") or ""),
                                str(ced.get("email") or ""),
                            )
                            break
                except Exception:
                    pass

            if not conflict_uid:
                try:
                    ws_conflicts = list(
                        db.collection("webapp_workspaces")
                        .where("ownerProfile.linkedEmail", "==", token_email)
                        .limit(5)
                        .stream()
                    )
                    for wc in ws_conflicts:
                        wd = wc.to_dict() or {}
                        w_owner = str(wd.get("ownerUid") or "").strip()
                        if w_owner and w_owner != uid:
                            cop = wd.get("ownerProfile") if isinstance(wd.get("ownerProfile"), dict) else {}
                            conflict_uid = w_owner
                            conflict_phone = _resolve_conflict_phone(w_owner, str(cop.get("phone") or ""))
                            break
                except Exception:
                    pass

            if conflict_uid:
                return json_response({
                    "ok": False,
                    "conflict": True,
                    "error": "GMAIL_LINKED_TO_OTHER_UID",
                    "linkedUid": conflict_uid,
                    "maskedPhone": conflict_phone,
                }, 409)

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
        if is_token_email_verified:
            profile_doc["linkedEmail"] = token_email
            profile_doc["linkedEmailVerified"] = True
            profile_doc["linkedEmailVerifiedFor"] = token_email
        if not existing.get("firstLoginAt"):
            profile_doc["firstLoginAt"] = now
        if existing.get("paymentHistory"):
            profile_doc["paymentHistory"] = existing["paymentHistory"]
        if existing.get("totalSpent"):
            profile_doc["totalSpent"] = existing["totalSpent"]

        ent_ref.set(profile_doc, merge=True)

        synced_linked_email = str(profile_doc.get("linkedEmail") or existing.get("linkedEmail") or "").strip().lower()
        synced_verified = bool(profile_doc.get("linkedEmailVerified") if is_token_email_verified else existing.get("linkedEmailVerified"))
        synced_verified_for = str(profile_doc.get("linkedEmailVerifiedFor") or existing.get("linkedEmailVerifiedFor") or "").strip().lower()
        ws_snaps = []
        if is_token_email_verified:
            try:
                db.collection("accountAliases").document(_alias_key_email(token_email)).set({
                    "uid": uid,
                    "authEmail": email,
                    "hasRealEmail": True,
                    "linkedEmail": token_email,
                    "linkedEmailVerified": True,
                    "aliasType": "email",
                    "aliasValue": token_email,
                    "active": True,
                    "updatedAt": now,
                }, merge=True)
            except Exception:
                pass
            try:
                ws_snaps = list(db.collection("webapp_workspaces").where("ownerUid", "==", uid).limit(5).stream())
                for ws_snap in ws_snaps:
                    op = (ws_snap.to_dict() or {}).get("ownerProfile") or {}
                    op_email = str(op.get("linkedEmail") or "").strip().lower() if isinstance(op, dict) else ""
                    op_verified = bool(op.get("linkedEmailVerified")) if isinstance(op, dict) else False
                    op_v_for = str(op.get("linkedEmailVerifiedFor") or "").strip().lower() if isinstance(op, dict) else ""
                    has_conflicting_verified = bool(
                        op_email
                        and op_email != token_email
                        and op_verified
                        and op_v_for == op_email
                        and _is_valid_real_email(op_email)
                    )
                    already_synced = bool(op_email == token_email and op_verified and op_v_for == token_email)
                    if not has_conflicting_verified and not already_synced:
                        ws_snap.reference.set({
                            "ownerProfile": {
                                "linkedEmail": token_email,
                                "linkedEmailVerified": True,
                                "linkedEmailVerifiedFor": token_email,
                                "updatedAt": firestore.SERVER_TIMESTAMP,
                            },
                            "updatedAt": firestore.SERVER_TIMESTAMP,
                        }, merge=True)
            except Exception:
                pass
        else:
            try:
                ws_snaps = list(db.collection("webapp_workspaces").where("ownerUid", "==", uid).limit(1).stream())
                if ws_snaps and not synced_linked_email:
                    op = (ws_snaps[0].to_dict() or {}).get("ownerProfile") or {}
                    if isinstance(op, dict):
                        synced_linked_email = str(op.get("linkedEmail") or "").strip().lower()
                        synced_verified = bool(op.get("linkedEmailVerified"))
                        synced_verified_for = str(op.get("linkedEmailVerifiedFor") or "").strip().lower()
                elif not ws_snaps and not synced_linked_email:
                    smap = db.collection("staffWorkspaceMap").document(uid).get()
                    if smap.exists:
                        sd = smap.to_dict() or {}
                        synced_linked_email = str(sd.get("linkedEmail") or "").strip().lower()
                        synced_verified = bool(sd.get("linkedEmailVerified"))
                        synced_verified_for = str(sd.get("linkedEmailVerifiedFor") or "").strip().lower()
            except Exception:
                pass

        owner_phone = ""
        for ws_snap in ws_snaps:
            op = (ws_snap.to_dict() or {}).get("ownerProfile") or {}
            if isinstance(op, dict) and op.get("phone"):
                owner_phone = normalize_vietnam_phone(str(op.get("phone") or ""))
                if owner_phone:
                    break
        if not owner_phone and existing.get("phone"):
            owner_phone = normalize_vietnam_phone(str(existing.get("phone") or ""))
        if not owner_phone and email.endswith("@phone.filedilam.vn"):
            owner_phone = normalize_vietnam_phone(email.split("@")[0])
        if owner_phone:
            try:
                p_alias_ref = db.collection("accountAliases").document(_alias_key_phone(owner_phone))
                p_alias_doc = p_alias_ref.get()
                p_alias_data = p_alias_doc.to_dict() if p_alias_doc.exists else {}
                p_alias_uid = str(p_alias_data.get("uid") or "").strip()
                if not p_alias_doc.exists or not p_alias_uid or p_alias_uid == uid or p_alias_data.get("active") is False:
                    effective_linked = synced_linked_email or (token_email if is_token_email_verified else "")
                    p_alias_ref.set({
                        "uid": uid,
                        "authEmail": email,
                        "hasRealEmail": bool(effective_linked or _is_valid_real_email(email)),
                        "linkedEmail": effective_linked,
                        "aliasType": "phone",
                        "aliasValue": owner_phone,
                        "phone": owner_phone,
                        "active": True,
                        "updatedAt": now,
                    }, merge=True)
                if existing.get("phone") != owner_phone:
                    ent_ref.set({"phone": owner_phone, "updatedAt": now}, merge=True)
            except Exception:
                pass
        is_verified_match = bool(
            synced_linked_email
            and _is_valid_real_email(synced_linked_email)
            and not synced_linked_email.endswith("@phone.filedilam.vn")
            and synced_verified
            and synced_verified_for == synced_linked_email
        )

        claimed_staff_invite = None
        if is_token_email_verified:
            try:
                claimed_staff_invite = _claim_pending_staff_invite_for_user(
                    db, uid, token_email, email_verified=True
                )
            except Exception:
                claimed_staff_invite = None

        return json_response({
            "ok": True,
            "uid": uid,
            "tier": (apps_map.get("pos") or {}).get("tier", "free"),
            "claimedPending": claimed_pending,
            "claimedStaffInvite": claimed_staff_invite,
            "linkedEmail": synced_linked_email,
            "linkedEmailVerified": is_verified_match,
            "linkedEmailVerifiedFor": synced_verified_for if is_verified_match else "",
        })

    if path == "/webapp/accept-staff-invite" and method == "POST":
        user = require_user(req)
        if not user or not user.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        uid = str(user["uid"]).strip()
        token_email = str(user.get("email") or "").strip().lower()
        email_verified = bool(user.get("email_verified") is True)
        claimed_info = None
        if token_email and email_verified:
            claimed_info = _claim_pending_staff_invite_for_user(
                db, uid, token_email, email_verified=True
            )
        return json_response({
            "ok": True,
            "claimed": bool(claimed_info),
            **(claimed_info or {}),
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

        req_product_id = str(data.get("product_id") or "")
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
            raw_req_email = str(data.get("customer_email") or "").strip().lower()
            candidate_webapp_email = raw_req_email if raw_req_email else str(user.get("email") or "").strip().lower()
            if not _is_valid_real_email(candidate_webapp_email) or candidate_webapp_email.endswith("@phone.filedilam.vn"):
                return json_response({
                    "error": "Vui lòng nhập địa chỉ Email thật để nhận thông báo kích hoạt và hóa đơn."
                }, 400)
            codes = []
            data["coupon_code"] = None
            data["coupon_codes"] = []
            data["discount_amount"] = 0
        else:
            candidate_webapp_email = ""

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
                "email": candidate_webapp_email if is_webapp_order else (data.get("customer_email") or user.get("email", "")),
                "phone": phone,
                "auth_provider": data.get("auth_provider", "quick_checkout"),
                "updated_at": now,
            }
            if not profile_doc.exists:
                profile_payload["created_at"] = now
            profile_ref.set(profile_payload, merge=True)

        now = datetime.now(timezone.utc)
        req_amount = int(data.get("amount") or 0)
        req_package_type = str(data.get("package_type") or "standard")
        req_package_name = str(data.get("package_name") or ("Bản Kèm 1-1 (1 buổi 1 tiếng)" if req_package_type == "coaching" else "Bản Tự Dùng"))

        quoted_items = None
        quoted_discount = 0
        if (codes or data.get("discount_amount")) and not is_webapp_order:
            try:
                today = (now + timedelta(hours=7)).date().isoformat()
                quoted_items, quoted_discount = build_promotion_order(db, data, codes, today, user["uid"], now)
            except (ValueError, KeyError, TypeError) as error:
                return json_response({"error": str(error)}, 400)

        # Check for existing PENDING order to reuse (prevents lost/duplicate orders on mobile app-switching)
        def _normalize_order_items_sig(item_list, fallback_pid=""):
            if isinstance(item_list, list) and len(item_list) > 0:
                sig = []
                for it in item_list:
                    if not isinstance(it, dict):
                        continue
                    pid = str(it.get("product_id") or "").strip()
                    raw_qty = it.get("quantity") if it.get("quantity") is not None else it.get("qty")
                    try:
                        qty = 1 if raw_qty is None else int(raw_qty)
                    except (ValueError, TypeError):
                        qty = 0
                    sig.append((pid, qty))
                return sorted(sig)
            fp = str(fallback_pid or "").strip()
            return [(fp, 1)] if fp else []

        incoming_items_sig = _normalize_order_items_sig(raw_items_check, req_product_id)

        user_orders = db.collection("orders").where("user_id", "==", user["uid"]).stream()
        for doc in user_orders:
            o_data = doc.to_dict()
            if o_data.get("status") == "PENDING":
                if (o_data.get("coupon_codes") or []) != codes:
                    continue
                if quoted_items is not None and (o_data.get("items") != quoted_items or o_data.get("package_type") != req_package_type):
                    continue
                existing_items_sig = _normalize_order_items_sig(o_data.get("items"), o_data.get("product_id"))
                if existing_items_sig != incoming_items_sig:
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
                        reused_email = candidate_webapp_email if is_webapp_order else (data.get("customer_email") or user.get("email", ""))
                        reused_update = {
                            "customer_name": str(data.get("customer_name") or ""),
                            "customer_email": reused_email,
                            "customer_phone": phone,
                        }
                        reused_combo = extract_combo_items({**data, "items": o_data.get("items") or data.get("items")})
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
                    raw_qty = it.get("quantity") if it.get("quantity") is not None else it.get("qty")
                    try:
                        it_qty = 1 if raw_qty is None else int(raw_qty)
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
                        resolved_url = get_product_delivery_url(db, it_pid, p_data) or str(it.get("product_file_url") or "")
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
                        if sku_cfg.get("extra_branches"):
                            item_dict["extra_branches"] = int(sku_cfg["extra_branches"])
                        if sku_cfg.get("extra_warehouses"):
                            item_dict["extra_warehouses"] = int(sku_cfg["extra_warehouses"])
                        if sku_cfg.get("extra_managers"):
                            item_dict["extra_managers"] = int(sku_cfg["extra_managers"])
                        if sku_cfg.get("extra_staff"):
                            item_dict["extra_staff"] = int(sku_cfg["extra_staff"])
                    elif resolved_type == "web_app":
                        item_dict["webapp_app_id"] = str(it.get("webapp_app_id") or "pos")
                        item_dict["webapp_tier"] = str(it.get("webapp_tier") or "plus")
                        item_dict["webapp_billing_cycle"] = str(it.get("webapp_billing_cycle") or "monthly")
                        item_dict["webapp_duration_days"] = int(it.get("webapp_duration_days") or 30)
                        item_dict["webapp_url"] = str(it.get("webapp_url") or "/")
                        item_dict["webapp_industry"] = str(it.get("webapp_industry") or "all_industries")
                        if it.get("extra_branches") or it.get("extraBranches"):
                            item_dict["extra_branches"] = int(it.get("extra_branches") or it.get("extraBranches") or 0)
                        if it.get("extra_warehouses") or it.get("extraWarehouses"):
                            item_dict["extra_warehouses"] = int(it.get("extra_warehouses") or it.get("extraWarehouses") or 0)
                        if it.get("extra_managers") or it.get("extraManagers"):
                            item_dict["extra_managers"] = int(it.get("extra_managers") or it.get("extraManagers") or 0)
                        if it.get("extra_staff") or it.get("extraStaff"):
                            item_dict["extra_staff"] = int(it.get("extra_staff") or it.get("extraStaff") or 0)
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
        elif items:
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

        customer_email = candidate_webapp_email if is_webapp_order else (data.get("customer_email") or user.get("email", ""))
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
        if quoted_items is not None:
            order_doc_data.update(product_id=quoted_items[0]["product_id"],
                                  product_file_url=quoted_items[0]["product_file_url"],
                                  product_type=quoted_items[0]["product_type"],
                                  items=quoted_items, discount_amount=quoted_discount,
                                  coupon_codes=codes, coupon_code=codes[0] if codes else None)
        elif items:
            order_doc_data["items"] = items

        order_combo_items = extract_combo_items({**data, "items": order_doc_data.get("items") or data.get("items")})
        if order_combo_items:
            order_doc_data["combo_items"] = order_combo_items
            order_doc_data["is_combo"] = True

        top_sku = WEBAPP_PLAN_SKUS.get(req_product_id.lower())
        if top_sku:
            order_doc_data["product_type"] = "web_app"
            if len(items) <= 1 or not str(order_doc_data.get("product_name") or "").strip():
                order_doc_data["product_name"] = top_sku["name"]
            order_doc_data["webapp_app_id"] = top_sku["appId"]
            order_doc_data["webapp_tier"] = top_sku["tier"]
            order_doc_data["webapp_billing_cycle"] = top_sku["billing_cycle"]
            order_doc_data["webapp_duration_days"] = top_sku["duration_days"]
            order_doc_data["webapp_url"] = top_sku["appUrl"]
            if top_sku.get("extra_branches"):
                order_doc_data["extra_branches"] = int(top_sku["extra_branches"])
            if top_sku.get("extra_warehouses"):
                order_doc_data["extra_warehouses"] = int(top_sku["extra_warehouses"])
            if top_sku.get("extra_managers"):
                order_doc_data["extra_managers"] = int(top_sku["extra_managers"])
            if top_sku.get("extra_staff"):
                order_doc_data["extra_staff"] = int(top_sku["extra_staff"])
            order_doc_data["webapp_industry"] = str(data.get("webapp_industry") or "all_industries").strip().lower()
            order_doc_data["webapp_version"] = str(data.get("webapp_version") or "v2.1.0").strip()
            order_doc_data["webapp_core_version"] = str(data.get("webapp_core_version") or "v2.1.0").strip()
            order_doc_data["order_source"] = str(data.get("order_source") or "ecom_checkout").strip()
        elif is_webapp_order:
            order_doc_data["webapp_industry"] = str(data.get("webapp_industry") or "all_industries").strip().lower()
            order_doc_data["webapp_version"] = str(data.get("webapp_version") or "v2.1.0").strip()
            order_doc_data["order_source"] = str(data.get("order_source") or "ecom_checkout").strip()

        if is_webapp_order:
            webapp_order_items = [
                it for it in (order_doc_data.get("items") or [])
                if isinstance(it, dict) and (
                    str(it.get("product_type") or "").strip().lower() == "web_app"
                    or str(it.get("product_id") or "").strip().lower() in WEBAPP_PLAN_SKUS
                )
            ]
            snap_src = next(
                (it for it in webapp_order_items if str(it.get("webapp_tier") or "").strip().lower() in BASE_PLAN_TIERS),
                None,
            )
            if snap_src:
                snap_app = str(snap_src.get("webapp_app_id") or "pos").strip().lower()
                snap_tier = str(snap_src.get("webapp_tier") or "plus").strip().lower()
                snap_cycle = str(snap_src.get("webapp_billing_cycle") or "monthly").strip().lower()
                snap_days = int(snap_src.get("webapp_duration_days") or 30)
                snap_qty = max(1, int(snap_src.get("qty") or 1))
                snap_amt = int(snap_src.get("price") or 0) * snap_qty
                if snap_amt <= 0:
                    snap_amt = req_amount
                if snap_tier in ("go", "plus", "pro"):
                    is_first_paid_preview = True
                    try:
                        uid_val = str(user.get("uid") or "").strip()
                        ent_preview_snap = None
                        if uid_val and not uid_val.startswith("guest_"):
                            ent_preview_snap = db.collection("webapp_entitlements").document(uid_val).get()
                        elif candidate_webapp_email:
                            ent_preview_snap = db.collection("webapp_pending_entitlements").document(candidate_webapp_email).get()
                        if ent_preview_snap and ent_preview_snap.exists:
                            ent_hist = (ent_preview_snap.to_dict() or {}).get("paymentHistory") or []
                            is_first_paid_preview = not has_prior_paid_base_order(ent_hist)
                    except Exception:
                        is_first_paid_preview = True
                    cfg_first_bonus = get_first_time_bonus_months_from_config(db)
                    bonus_preview = calculate_subscription_months(
                        billing_cycle=snap_cycle,
                        is_first_paid_order=is_first_paid_preview,
                        first_time_bonus_months=cfg_first_bonus,
                        qty=snap_qty,
                    )
                    snap_days = int(bonus_preview["duration_days"])
                    order_doc_data["paidMonths"] = bonus_preview["paidMonths"]
                    order_doc_data["cycleBonusMonths"] = bonus_preview["cycleBonusMonths"]
                    order_doc_data["firstTimeBonusMonths"] = bonus_preview["firstTimeBonusMonths"]
                    order_doc_data["totalMonths"] = bonus_preview["totalMonths"]
                    order_doc_data["duration_days"] = snap_days
                    order_doc_data["webapp_duration_days"] = snap_days
                order_doc_data["planSnapshot"] = build_plan_snapshot(
                    snap_app,
                    snap_tier,
                    snap_cycle,
                    snap_amt,
                    snap_days,
                )
            elif not webapp_order_items:
                candidate_tier = (
                    top_sku["tier"]
                    if top_sku
                    else str(order_doc_data.get("webapp_tier") or data.get("webapp_tier") or "").strip().lower()
                )
                if candidate_tier in BASE_PLAN_TIERS:
                    if top_sku:
                        snap_app = top_sku["appId"]
                        snap_tier = top_sku["tier"]
                        snap_cycle = top_sku["billing_cycle"]
                        snap_days = top_sku["duration_days"]
                    else:
                        snap_app = str(order_doc_data.get("webapp_app_id") or data.get("webapp_app_id") or "pos").strip().lower()
                        snap_tier = candidate_tier
                        snap_cycle = str(order_doc_data.get("webapp_billing_cycle") or data.get("webapp_billing_cycle") or "monthly").strip().lower()
                        snap_days = int(order_doc_data.get("webapp_duration_days") or data.get("webapp_duration_days") or 30)
                    if snap_tier in ("go", "plus", "pro"):
                        is_first_paid_preview = True
                        try:
                            uid_val = str(user.get("uid") or "").strip()
                            ent_preview_snap = None
                            if uid_val and not uid_val.startswith("guest_"):
                                ent_preview_snap = db.collection("webapp_entitlements").document(uid_val).get()
                            elif candidate_webapp_email:
                                ent_preview_snap = db.collection("webapp_pending_entitlements").document(candidate_webapp_email).get()
                            if ent_preview_snap and ent_preview_snap.exists:
                                ent_hist = (ent_preview_snap.to_dict() or {}).get("paymentHistory") or []
                                is_first_paid_preview = not has_prior_paid_base_order(ent_hist)
                        except Exception:
                            is_first_paid_preview = True
                        cfg_first_bonus = get_first_time_bonus_months_from_config(db)
                        bonus_preview = calculate_subscription_months(
                            billing_cycle=snap_cycle,
                            is_first_paid_order=is_first_paid_preview,
                            first_time_bonus_months=cfg_first_bonus,
                            qty=1,
                        )
                        snap_days = int(bonus_preview["duration_days"])
                        order_doc_data["paidMonths"] = bonus_preview["paidMonths"]
                        order_doc_data["cycleBonusMonths"] = bonus_preview["cycleBonusMonths"]
                        order_doc_data["firstTimeBonusMonths"] = bonus_preview["firstTimeBonusMonths"]
                        order_doc_data["totalMonths"] = bonus_preview["totalMonths"]
                        order_doc_data["duration_days"] = snap_days
                        order_doc_data["webapp_duration_days"] = snap_days
                    order_doc_data["planSnapshot"] = build_plan_snapshot(
                        snap_app,
                        snap_tier,
                        snap_cycle,
                        req_amount,
                        snap_days,
                    )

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
        
    elif path == "/webapp/my-orders" and method == "GET":
        user = require_user(req)
        if not user:
            return json_response({"error": "AUTH_REQUIRED"}, 401)
        email = str(user.get("email") or "").strip().lower()
        if not email:
            return json_response({"orders": []})
        try:
            q_snaps = db.collection("orders").where("customer_email", "==", email).limit(50).stream()
            rows = []
            for s in q_snaps:
                d = s.to_dict() or {}
                pid = str(d.get("product_id") or "").lower()
                ptype = str(d.get("product_type") or "").lower()
                if ptype != "web_app" and not pid.startswith("webapp_"):
                    continue
                created_at = d.get("created_at")
                paid_at = d.get("paid_at")
                def _iso(v):
                    if v is None:
                        return ""
                    if hasattr(v, "isoformat"):
                        return v.isoformat()
                    return str(v)
                rows.append({
                    "order_id": d.get("order_id") or s.id,
                    "product_id": d.get("product_id") or "",
                    "product_name": d.get("product_name") or "Gói Web App File Đi Làm",
                    "amount": int(d.get("amount") or 0),
                    "status": str(d.get("status") or "PENDING").upper(),
                    "transfer_note": d.get("transfer_note") or d.get("order_id") or s.id,
                    "webapp_industry": d.get("webapp_industry") or "",
                    "webapp_duration_days": int(d.get("webapp_duration_days") or 30),
                    "created_at": _iso(created_at),
                    "paid_at": _iso(paid_at),
                })
            rows.sort(key=lambda r: r.get("created_at") or "", reverse=True)
            return json_response({"orders": rows[:30]})
        except Exception as exc:
            return json_response({"error": str(exc), "orders": []}, 500)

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
        feedback_type = str(data.get("feedbackType") or "beta").strip().lower()
        if feedback_type not in ("beta", "weekly"):
            feedback_type = "beta"
        week_label = str(data.get("weekLabel") or "").strip()[:24]
        sentiment = str(data.get("sentiment") or "").strip().lower()[:24]
        raw_reasons = data.get("reasons") if isinstance(data.get("reasons"), list) else []
        reasons = [str(r).strip()[:120] for r in raw_reasons[:15] if str(r).strip()]
        shop_name = str(data.get("shopName") or "").strip()[:200]
        shop_code = str(data.get("shopCode") or "").strip()[:20]
        member_code = str(data.get("memberCode") or "").strip()[:32]
        role_mode = str(data.get("roleMode") or "").strip()[:24]
        message = str(data.get("message") or "").strip()[:2000]
        app_id = str(data.get("appId") or "pos").strip()
        if not message:
            if feedback_type == "weekly" and (sentiment or reasons):
                sentiment_label = (
                    "Hài lòng" if sentiment == "satisfied"
                    else ("Không hài lòng" if sentiment == "unsatisfied" else sentiment)
                )
                parts = [p for p in [sentiment_label, ", ".join(reasons)] if p]
                message = " • ".join(parts)
            else:
                return json_response({"error": "EMPTY_MESSAGE"}, 400)
        sender_email = str(user.get("email") or "").strip() or "unknown"
        try:
            msg = MIMEMultipart("alternative")
            if feedback_type == "weekly":
                subj_week = f" Tuần {week_label}" if week_label else ""
                subj_sent = f" [{sentiment.upper()}]" if sentiment else ""
                msg["Subject"] = f"[WEEKLY FEEDBACK{subj_week}]{subj_sent} ({app_id}) từ {sender_email}"
            else:
                msg["Subject"] = f"[WEBAPP REQUEST] ({app_id}) từ {sender_email}"
            msg["From"] = f'"File Đi Làm" <{SMTP_USER}>'
            msg["To"] = SMTP_USER
            if "@" in sender_email:
                msg["Reply-To"] = sender_email
            msg["Date"] = email_utils.formatdate(localtime=True)
            meta_lines = [
                f"Người gửi: {sender_email} (uid: {user.get('uid')})",
                f"App: {app_id}",
                f"Loại: {feedback_type}",
            ]
            if week_label:
                meta_lines.append(f"Tuần: {week_label}")
            if sentiment:
                meta_lines.append(f"Đánh giá: {sentiment}")
            if reasons:
                meta_lines.append(f"Lý do: {', '.join(reasons)}")
            if shop_name or shop_code:
                meta_lines.append(f"Cửa hàng: {shop_name} ({shop_code})".strip())
            if member_code or role_mode:
                meta_lines.append(f"Định danh: {member_code} / {role_mode}".strip(" /"))
            body_txt = "\n".join(meta_lines) + f"\n\nNội dung:\n{message}"
            meta_html = "".join(
                f"<p style='margin:4px 0;'><b>{escape(line.split(':', 1)[0])}:</b> {escape(line.split(':', 1)[1].strip())}</p>"
                for line in meta_lines
                if ":" in line
            )
            body_html = f"{meta_html}<pre style='font-family:sans-serif;white-space:pre-wrap;background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #e2e8f0;'>{escape(message)}</pre>"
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

    elif path == "/webapp/support-request" and method == "POST":
        data = req.get_json(silent=True) or {}
        raw_phone = str(data.get("phone") or "").strip()
        clean_phone = _validate_support_phone(raw_phone)
        if not clean_phone:
            return json_response({
                "ok": False,
                "error": "INVALID_PHONE",
                "message": "Số điện thoại chưa hợp lệ. Vui lòng nhập số Việt Nam (VD: 0938134576).",
            }, 400)
        clean_name = str(data.get("name") or "").strip()[:120]
        clean_note = str(data.get("note") or "").strip()[:500]
        clean_source = str(data.get("source") or "landing").strip()[:40]
        if clean_source not in ("signup_modal", "login_page", "landing"):
            clean_source = "landing"
        zalo_url = f"https://zalo.me/{clean_phone}"
        req_id = f"SUP-{int(datetime.now(timezone.utc).timestamp() * 1000)}-{secrets.token_hex(2).upper()}"
        db.collection("webapp_support_requests").document(req_id).set({
            "id": req_id,
            "phone": clean_phone,
            "name": clean_name,
            "note": clean_note,
            "source": clean_source,
            "zaloUrl": zalo_url,
            "status": "new",
            "createdAt": firestore.SERVER_TIMESTAMP,
        })
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = f"[HỖ TRỢ KHÁCH HÀNG] SĐT {clean_phone} ({clean_source})"
            msg["From"] = f'"File Đi Làm" <{SMTP_USER}>'
            msg["To"] = ADMIN_NOTIFICATION_EMAIL
            msg["Date"] = email_utils.formatdate(localtime=True)
            body_txt = (
                f"Yêu cầu hỗ trợ mới ({req_id})\n"
                f"SĐT: {clean_phone}\n"
                f"Zalo 1 chạm: {zalo_url}\n"
                f"Tên: {clean_name or '(Không nhập)'}\n"
                f"Nguồn: {clean_source}\n"
                f"Ghi chú: {clean_note or '(Không có)'}\n"
            )
            body_html = (
                f"<div style='font-family:sans-serif;line-height:1.6;'>"
                f"<h3 style='margin:0 0 8px 0;'>Yêu cầu hỗ trợ gọi lại ({escape(req_id)})</h3>"
                f"<p style='margin:4px 0;'><b>Số điện thoại:</b> {escape(clean_phone)}</p>"
                f"<p style='margin:4px 0;'><b>Zalo 1 chạm:</b> <a href='{escape(zalo_url)}' target='_blank'>{escape(zalo_url)}</a></p>"
                f"<p style='margin:4px 0;'><b>Tên:</b> {escape(clean_name or '(Không nhập)')}</p>"
                f"<p style='margin:4px 0;'><b>Nguồn:</b> {escape(clean_source)}</p>"
                f"<p style='margin:4px 0;'><b>Ghi chú:</b> {escape(clean_note or '(Không có)')}</p>"
                f"</div>"
            )
            msg.attach(MIMEText(body_txt, "plain", "utf-8"))
            msg.attach(MIMEText(body_html, "html", "utf-8"))
            if SMTP_PASS:
                server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15)
                server.login(SMTP_USER, SMTP_PASS)
                server.sendmail(SMTP_USER, [ADMIN_NOTIFICATION_EMAIL], msg.as_string())
                server.quit()
        except Exception as e:
            print(f"[WebApp Support Request Email] Lỗi gửi mail: {e}")
        return json_response({"ok": True, "id": req_id, "phone": clean_phone})

    elif path == "/webapp/support-tickets" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        data = req.get_json(silent=True) or {}
        if not isinstance(data, dict):
            data = {}

        raw_ws_id = str(data.get("wsId") or "").strip()[:128]
        ws_id, ws_data, ws_err = _verify_support_ticket_ws_access(db, caller_uid, raw_ws_id, caller_email)
        if ws_err is not None:
            return ws_err

        now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
        tickets_col = db.collection("webapp_support_tickets")
        raw_tid = str(data.get("ticketId") or data.get("id") or "").strip().upper()
        ticket_id = ""
        if re.match(r"^TCK-\d{6}$", raw_tid):
            if not tickets_col.document(raw_tid).get().exists:
                ticket_id = raw_tid
        if not ticket_id:
            for _ in range(10):
                cand = f"TCK-{secrets.randbelow(900000) + 100000}"
                if not tickets_col.document(cand).get().exists:
                    ticket_id = cand
                    break
            if not ticket_id:
                ticket_id = f"TCK-{str(now_ms)[-6:]}"

        raw_source = str(data.get("source") or "one_tap_error").strip()
        source = raw_source if raw_source in _VALID_TICKET_SOURCES else "one_tap_error"

        raw_role = str(data.get("roleMode") or "owner").strip().lower()
        role_mode = raw_role if raw_role in _VALID_TICKET_ROLES else "owner"

        raw_cat = str(data.get("ticketCategory") or "bug_save_load").strip()
        ticket_category = raw_cat if raw_cat in _VALID_TICKET_CATEGORIES else (raw_cat[:64] or "general")

        owner_profile = ws_data.get("ownerProfile") if isinstance(ws_data.get("ownerProfile"), dict) else {}
        shop_code = _strip_header_crlf(str(data.get("shopCode") or ws_data.get("shopCode") or ""))[:32]
        shop_name = _strip_header_crlf(str(data.get("shopName") or ws_data.get("shopName") or ws_data.get("name") or ""))[:200]
        contact_phone = _strip_header_crlf(str(data.get("contactPhone") or owner_profile.get("phone") or ""))[:40]
        contact_email = _strip_header_crlf(str(data.get("contactEmail") or owner_profile.get("linkedEmail") or caller_email or ""))[:150]
        app_version = _strip_header_crlf(str(data.get("appVersion") or ""))[:32]
        current_host = _strip_header_crlf(str(data.get("currentHost") or getattr(req, "host", "") or ""))[:120]

        error_ctx = _sanitize_error_context(data.get("errorContext"), now_ms)
        subject_raw = _strip_header_crlf(str(data.get("subject") or ""))
        if not subject_raw:
            fallback_title = error_ctx.get("friendlyError") or error_ctx.get("rawError") or "Báo lỗi kỹ thuật"
            subject_raw = f"Báo lỗi hệ thống: {fallback_title}"
        subject = subject_raw[:240]

        fingerprint = _compute_ticket_fingerprint(
            error_ctx,
            str(data.get("fingerprint") or ""),
            ticket_category,
            subject,
        )
        clean_screenshot, _, _ = _sanitize_screenshot_data_url(data.get("screenshotDataUrl") or "")

        raw_desc = str(data.get("description") or data.get("message") or data.get("text") or "").strip()
        if not raw_desc:
            parts = []
            if error_ctx.get("tab") or error_ctx.get("action"):
                parts.append(f"Vị trí: {error_ctx.get('tab') or '-'} / {error_ctx.get('action') or '-'}")
            if error_ctx.get("friendlyError"):
                parts.append(f"Thông báo: {error_ctx.get('friendlyError')}")
            if error_ctx.get("rawError"):
                parts.append(f"Lỗi gốc: {error_ctx.get('rawError')}")
            raw_desc = "\n".join(parts) or subject
        msg_text = raw_desc[:2000]

        sender_name = _strip_header_crlf(
            str(data.get("senderName") or caller.get("name") or contact_email or contact_phone or "Chủ cửa hàng")
        )[:120] or "Chủ cửa hàng"
        msg_id = f"MSG-{str(now_ms)[-6:]}"
        first_msg = {
            "id": msg_id,
            "senderRole": "customer",
            "senderName": sender_name,
            "text": msg_text,
            "createdAtMs": now_ms,
        }

        ticket_doc = {
            "id": ticket_id,
            "uid": caller_uid,
            "wsId": ws_id,
            "shopCode": shop_code,
            "shopName": shop_name,
            "contactPhone": contact_phone,
            "contactEmail": contact_email,
            "roleMode": role_mode,
            "appVersion": app_version,
            "ticketCategory": ticket_category,
            "currentHost": current_host,
            "subject": subject,
            "status": "Mới tiếp nhận",
            "source": source,
            "fingerprint": fingerprint,
            "screenshotDataUrl": clean_screenshot,
            "messages": [first_msg],
            "lastMessageAtMs": now_ms,
            "lastSenderRole": "customer",
            "unreadByAdmin": True,
            "unreadByCustomer": False,
        }
        if error_ctx:
            ticket_doc["errorContext"] = error_ctx

        firestore_doc = {
            **ticket_doc,
            "createdAt": firestore.SERVER_TIMESTAMP,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }
        tickets_col.document(ticket_id).set(firestore_doc)

        if error_ctx.get("rawError"):
            try:
                err_id = f"ERR-{ticket_id}-{now_ms}"
                db.collection("webapp_errors").document(err_id).set({
                    "uid": caller_uid,
                    "appId": "pos",
                    "email": contact_email[:150],
                    "page": str(error_ctx.get("tab") or "pos")[:100],
                    "action": str(error_ctx.get("action") or source)[:100],
                    "message": str(error_ctx.get("rawError") or "")[:1000],
                    "status": "new",
                    "ticketId": ticket_id,
                    "createdAt": firestore.SERVER_TIMESTAMP,
                })
            except Exception as log_exc:
                print(f"[Support Ticket] Non-blocking webapp_errors write failed: {log_exc}")

        email_sent, email_suppressed = _maybe_send_admin_ticket_alert(db, ticket_doc, description=msg_text)
        return json_response({
            "ok": True,
            "ticketId": ticket_id,
            "ticket": ticket_doc,
            "emailSent": bool(email_sent),
            "emailSuppressed": bool(email_suppressed),
        })

    elif path == "/webapp/support-tickets/reply" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        data = req.get_json(silent=True) or {}
        if not isinstance(data, dict):
            data = {}

        ticket_id = str(data.get("ticketId") or data.get("id") or "").strip().upper()
        if not re.match(r"^TCK-\d{6}$", ticket_id):
            return json_response({"ok": False, "error": "INVALID_TICKET_ID"}, 400)

        reply_text = str(data.get("text") or data.get("message") or "").strip()[:2000]
        if not reply_text:
            return json_response({"ok": False, "error": "EMPTY_REPLY"}, 400)

        doc_ref = db.collection("webapp_support_tickets").document(ticket_id)
        doc_snap = doc_ref.get()
        if not doc_snap.exists:
            return json_response({"ok": False, "error": "TICKET_NOT_FOUND"}, 404)

        ticket_data = doc_snap.to_dict() or {}
        ticket_uid = str(ticket_data.get("uid") or "").strip()
        ticket_ws_id = str(ticket_data.get("wsId") or "").strip()
        has_access = (ticket_uid == caller_uid)
        if not has_access and ticket_ws_id:
            _, _, ws_err = _verify_support_ticket_ws_access(db, caller_uid, ticket_ws_id, caller_email)
            has_access = (ws_err is None)
        if not has_access:
            return json_response({"ok": False, "error": "FORBIDDEN"}, 403)

        now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
        existing_msgs = list(ticket_data.get("messages") or [])
        if len(existing_msgs) >= 100:
            existing_msgs = existing_msgs[-99:]

        sender_name = _strip_header_crlf(
            str(data.get("senderName") or caller.get("name") or ticket_data.get("contactEmail") or "Chủ cửa hàng")
        )[:120] or "Chủ cửa hàng"
        new_msg = {
            "id": f"MSG-{str(now_ms)[-6:]}",
            "senderRole": "customer",
            "senderName": sender_name,
            "text": reply_text,
            "createdAtMs": now_ms,
        }
        next_msgs = existing_msgs + [new_msg]
        cur_status = str(ticket_data.get("status") or "Mới tiếp nhận").strip()
        next_status = "Mới tiếp nhận" if cur_status == "Đã hoàn tất" else cur_status

        doc_ref.update({
            "messages": next_msgs,
            "status": next_status,
            "lastMessageAtMs": now_ms,
            "lastSenderRole": "customer",
            "unreadByAdmin": True,
            "unreadByCustomer": False,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        })
        return json_response({
            "ok": True,
            "ticketId": ticket_id,
            "status": next_status,
            "message": new_msg,
        })

    elif path == "/webapp/resolve-login" and method == "POST":
        data = req.get_json(silent=True) or {}
        identifier = str(data.get("identifier") or "").strip()
        if not identifier:
            return json_response({"ok": False})
        _ensure_legacy_phone_email_migration(db, auth, identifier)
        if "@" in identifier:
            norm_email = identifier.lower()
            alias_doc = db.collection("accountAliases").document(_alias_key_email(norm_email)).get()
            if alias_doc and alias_doc.exists:
                ad = alias_doc.to_dict() or {}
                if ad.get("active", True) is False:
                    return json_response({"ok": False})
                auth_email = str(ad.get("authEmail") or "").strip().lower()
                alias_uid = str(ad.get("uid") or "").strip()
                email_verified = ad.get("linkedEmailVerified") is True
                if alias_uid and (not email_verified or not auth_email):
                    try:
                        u_rec = auth.get_user(alias_uid)
                        if not auth_email:
                            auth_email = str(getattr(u_rec, "email", "") or "").strip().lower()
                        if not email_verified and _is_auth_user_email_verified(u_rec, norm_email):
                            email_verified = True
                    except Exception:
                        pass
                if auth_email:
                    return json_response({
                        "ok": True,
                        "authEmail": auth_email,
                        "emailVerified": bool(email_verified),
                        "aliasType": "email",
                    })
                return json_response({"ok": False})
            try:
                u_rec = auth.get_user_by_email(norm_email)
                resolved_auth_email = str(getattr(u_rec, "email", "") or norm_email).strip().lower()
                email_verified = _is_auth_user_email_verified(u_rec, norm_email)
                return json_response({
                    "ok": True,
                    "authEmail": resolved_auth_email,
                    "emailVerified": bool(email_verified),
                    "aliasType": "email",
                })
            except Exception:
                return json_response({"ok": False})
        digits = normalize_vietnam_phone(identifier)
        if digits:
            alias_doc = db.collection("accountAliases").document(_alias_key_phone(digits)).get()
            if alias_doc and alias_doc.exists:
                ad = alias_doc.to_dict() or {}
                auth_email = str(ad.get("authEmail") or "").strip().lower()
                if auth_email and ad.get("active", True) is not False:
                    return json_response({"ok": True, "authEmail": auth_email})
        return json_response({"ok": False})

    elif path == "/webapp/resend-email-verification" and method == "POST":
        data = req.get_json(silent=True) or {}
        target_email = str(data.get("email") or "").strip().lower()[:150]
        if not _is_valid_real_email(target_email) or target_email.endswith("@phone.filedilam.vn"):
            return json_response({
                "ok": False,
                "error": "INVALID_EMAIL",
                "message": "Vui lòng nhập địa chỉ Gmail hợp lệ để gửi lại email xác thực.",
            }, 400)

        alias_snap = db.collection("accountAliases").document(_alias_key_email(target_email)).get()
        alias_data = alias_snap.to_dict() if alias_snap.exists else {}
        if alias_snap.exists and alias_data.get("active", True) is False:
            alias_data = {}

        uid = str(alias_data.get("uid") or "").strip()
        auth_user = None
        if uid:
            try:
                auth_user = auth.get_user(uid)
            except Exception:
                auth_user = None
        if auth_user is None:
            try:
                auth_user = auth.get_user_by_email(target_email)
                if auth_user is not None:
                    uid = str(auth_user.uid).strip()
            except Exception:
                auth_user = None

        if not uid or auth_user is None:
            return json_response({
                "ok": False,
                "error": "ACCOUNT_NOT_FOUND",
                "message": "Không tìm thấy tài khoản tương ứng với Gmail này.",
            }, 404)

        ws_id = ""
        ws_owner_profile = {}
        try:
            ws_snaps = list(db.collection("webapp_workspaces").where("ownerUid", "==", uid).limit(1).stream())
            if ws_snaps:
                ws_id = ws_snaps[0].id
                ws_owner_profile = (ws_snaps[0].to_dict() or {}).get("ownerProfile") or {}
            else:
                smap = db.collection("staffWorkspaceMap").document(uid).get()
                if smap.exists:
                    smap_d = smap.to_dict() or {}
                    if smap_d.get("active", True) is True and smap_d.get("wsId"):
                        ws_id = str(smap_d["wsId"]).strip()
        except Exception:
            pass

        ent_verified = False
        try:
            ent_snap = db.collection("webapp_entitlements").document(uid).get()
            if ent_snap.exists:
                ed = ent_snap.to_dict() or {}
                if (
                    str(ed.get("linkedEmail") or "").strip().lower() == target_email
                    and ed.get("linkedEmailVerified") is True
                    and str(ed.get("linkedEmailVerifiedFor") or "").strip().lower() == target_email
                ):
                    ent_verified = True
        except Exception:
            pass

        op_verified = bool(
            isinstance(ws_owner_profile, dict)
            and str(ws_owner_profile.get("linkedEmail") or "").strip().lower() == target_email
            and ws_owner_profile.get("linkedEmailVerified") is True
            and str(ws_owner_profile.get("linkedEmailVerifiedFor") or "").strip().lower() == target_email
        )
        already_verified = (
            alias_data.get("linkedEmailVerified") is True
            or _is_auth_user_email_verified(auth_user, target_email)
            or op_verified
            or ent_verified
        )
        if already_verified:
            return json_response({
                "ok": False,
                "error": "ALREADY_VERIFIED",
                "message": "Gmail này đã được xác thực trước đó. Bạn có thể đăng nhập ngay.",
            }, 400)

        now = datetime.now(timezone.utc)
        try:
            recent_snaps = list(
                db.collection("webapp_email_verifications")
                .where("uid", "==", uid)
                .where("email", "==", target_email)
                .stream()
            )
            for r_snap in recent_snaps:
                rd = r_snap.to_dict() or {}
                created_dt = parse_to_utc_datetime(rd.get("createdAt"))
                if created_dt and (now - created_dt).total_seconds() < 60:
                    return json_response({
                        "ok": False,
                        "error": "RATE_LIMITED",
                        "message": "Bạn vừa gửi yêu cầu xác thực. Vui lòng đợi 60 giây trước khi gửi lại.",
                    }, 429)
        except Exception:
            pass

        if not SMTP_USER or not SMTP_PASS:
            return json_response({
                "ok": False,
                "error": "SMTP_NOT_CONFIGURED",
                "message": "Máy chủ chưa cấu hình gửi email. Vui lòng bấm Đăng nhập với Google.",
            }, 503)

        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        db.collection("webapp_email_verifications").document(token_hash).set({
            "uid": uid,
            "workspaceId": ws_id,
            "email": target_email,
            "expiresAt": now + timedelta(minutes=30),
            "used": False,
            "source": "resend_login",
            "createdAt": now,
        })

        req_host = str(req.headers.get("X-Forwarded-Host") or req.host or "").strip()
        if req_host.startswith("localhost") or req_host.startswith("127.0.0.1"):
            base_url = f"http://{req_host}"
        elif "filedilam" in req_host and "cloudfunctions.net" not in req_host:
            base_url = f"https://{req_host}"
        else:
            base_url = "https://filedilam.web.app"
        verify_link = f"{base_url}/api/webapp/confirm-email-verification?token={urllib.parse.quote(raw_token)}"

        display_name = str(getattr(auth_user, "display_name", "") or "").strip()
        sent = _send_email_verification_email(target_email, verify_link, display_name)
        if not sent:
            return json_response({
                "ok": False,
                "error": "FAILED_TO_SEND_EMAIL",
                "message": "Không thể gửi email xác thực lúc này. Vui lòng thử lại sau.",
            }, 500)

        return json_response({
            "ok": True,
            "mode": "email_sent",
            "maskedEmail": _mask_email(target_email),
        })

    elif path == "/webapp/forgot-password" and method == "POST":
        data = req.get_json(silent=True) or {}
        identifier = str(data.get("identifier") or "").strip()
        if not identifier:
            return json_response({"ok": False, "error": "MISSING_IDENTIFIER"}, 400)

        _ensure_legacy_phone_email_migration(db, auth, identifier)
        user_record = None
        alias_data = {}
        if "@" in identifier:
            norm_email = identifier.lower()
            alias_snap = db.collection("accountAliases").document(_alias_key_email(norm_email)).get()
            if alias_snap.exists:
                alias_data = alias_snap.to_dict() or {}
            try:
                user_record = auth.get_user_by_email(norm_email)
            except Exception:
                user_record = None
            if user_record is None and alias_data:
                if alias_data.get("uid"):
                    try:
                        user_record = auth.get_user(str(alias_data["uid"]))
                    except Exception:
                        user_record = None
                if user_record is None and alias_data.get("authEmail"):
                    try:
                        user_record = auth.get_user_by_email(str(alias_data["authEmail"]).strip().lower())
                    except Exception:
                        user_record = None
        else:
            digits = normalize_vietnam_phone(identifier)
            if digits:
                alias_snap = db.collection("accountAliases").document(_alias_key_phone(digits)).get()
                if alias_snap.exists:
                    alias_data = alias_snap.to_dict() or {}
                try:
                    user_record = auth.get_user_by_email(f"{digits}@phone.filedilam.vn")
                except Exception:
                    user_record = None
                if user_record is None and alias_data:
                    if alias_data.get("uid"):
                        try:
                            user_record = auth.get_user(str(alias_data["uid"]))
                        except Exception:
                            user_record = None
                    if user_record is None and alias_data.get("authEmail"):
                        try:
                            user_record = auth.get_user_by_email(str(alias_data["authEmail"]).strip().lower())
                        except Exception:
                            user_record = None

        if user_record is None:
            return json_response({"ok": False, "error": "ACCOUNT_NOT_FOUND"}, 404)

        auth_email = str(getattr(user_record, "email", "") or "").strip().lower()
        real_email = ""
        if _is_valid_real_email(auth_email):
            real_email = auth_email
        else:
            candidates = [alias_data.get("linkedEmail")]
            try:
                smap = db.collection("staffWorkspaceMap").document(user_record.uid).get()
                if smap.exists:
                    smap_d = smap.to_dict() or {}
                    candidates.append(smap_d.get("linkedEmail"))
                    if smap_d.get("wsId") and smap_d.get("staffId"):
                        st_doc = (
                            db.collection("webapp_workspaces")
                            .document(str(smap_d["wsId"]))
                            .collection("staff")
                            .document(str(smap_d["staffId"]))
                            .get()
                        )
                        if st_doc.exists:
                            candidates.append((st_doc.to_dict() or {}).get("linkedEmail"))
            except Exception:
                pass
            try:
                ws_snaps = list(db.collection("webapp_workspaces").where("ownerUid", "==", user_record.uid).limit(1).stream())
                for wd in ws_snaps:
                    op = (wd.to_dict() or {}).get("ownerProfile") or {}
                    if isinstance(op, dict):
                        candidates.append(op.get("linkedEmail"))
            except Exception:
                pass
            try:
                ent_snap = db.collection("webapp_entitlements").document(user_record.uid).get()
                if ent_snap.exists:
                    ed = ent_snap.to_dict() or {}
                    candidates.append(ed.get("linkedEmail"))
                    candidates.append(ed.get("email"))
            except Exception:
                pass
            for cand in candidates:
                if _is_valid_real_email(str(cand or "")):
                    real_email = str(cand).strip().lower()
                    break

        if not real_email:
            return json_response({"ok": True, "method": "zalo_owner_reset", "hasRealEmail": False})

        try:
            reset_link = auth.generate_password_reset_link(auth_email)
        except Exception as exc:
            print(f"[Forgot Password] Failed generating reset link for {user_record.uid}: {exc}")
            return json_response({"ok": False, "error": "FAILED_TO_GENERATE_RESET_LINK"}, 500)

        if not _send_password_reset_email(real_email, reset_link, str(getattr(user_record, "display_name", "") or "")):
            return json_response({"ok": False, "error": "FAILED_TO_SEND_EMAIL"}, 500)

        return json_response({
            "ok": True,
            "method": "email_sent",
            "maskedEmail": _mask_email(real_email),
        })

    elif path == "/webapp/account-profile" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"error": "AUTH_REQUIRED"}, 401)
        uid = str(caller["uid"]).strip()
        try:
            auth_user = auth.get_user(uid)
        except Exception:
            return json_response({"error": "USER_NOT_FOUND"}, 404)

        auth_email = str(getattr(auth_user, "email", "") or caller.get("email") or "").strip().lower()
        token_email = str(caller.get("email") or auth_email or "").strip().lower()
        is_real_auth_email = _is_valid_real_email(token_email)
        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("wsId") or "").strip()
        display_name = str(data.get("displayName") or "").strip()[:100]
        linked_email = str(data.get("linkedEmail") or "").strip().lower()[:150]
        if not linked_email and is_real_auth_email:
            linked_email = token_email
        birthday = str(data.get("birthday") or "").strip()[:30]
        address = str(data.get("address") or "").strip()[:300]
        notes = str(data.get("notes") or "").strip()[:500]
        raw_phone = str(data.get("phone") or "").strip()[:30]
        norm_phone = normalize_vietnam_phone(raw_phone) if raw_phone else ""
        if raw_phone and not norm_phone:
            return json_response({"error": "INVALID_PHONE"}, 400)

        if linked_email:
            if not _is_valid_real_email(linked_email):
                return json_response({"error": "INVALID_LINKED_EMAIL"}, 400)
            existing_alias = db.collection("accountAliases").document(_alias_key_email(linked_email)).get()
            if existing_alias.exists:
                ea = existing_alias.to_dict() or {}
                if ea.get("uid") and ea.get("uid") != uid:
                    return json_response({"error": "LINKED_EMAIL_ALREADY_IN_USE"}, 409)
            try:
                other_u = auth.get_user_by_email(linked_email)
                if other_u and other_u.uid != uid:
                    return json_response({"error": "LINKED_EMAIL_ALREADY_IN_USE"}, 409)
            except Exception:
                pass

        effective_phone = norm_phone
        if not effective_phone and auth_email.endswith("@phone.filedilam.vn"):
            effective_phone = normalize_vietnam_phone(auth_email.split("@")[0])
        if effective_phone:
            existing_p_alias = db.collection("accountAliases").document(_alias_key_phone(effective_phone)).get()
            if existing_p_alias.exists:
                epa = existing_p_alias.to_dict() or {}
                if epa.get("uid") and epa.get("uid") != uid and epa.get("active", True) is not False:
                    return json_response({"error": "PHONE_ALREADY_IN_USE"}, 409)
            try:
                other_p_u = auth.get_user_by_email(f"{effective_phone}@phone.filedilam.vn")
                if other_p_u and other_p_u.uid != uid:
                    return json_response({"error": "PHONE_ALREADY_IN_USE"}, 409)
            except Exception:
                pass

        ws_ref = None
        ws_data = {}
        is_owner = False
        is_staff = False
        staff_id = ""
        map_ref = db.collection("staffWorkspaceMap").document(uid)
        map_doc = map_ref.get()
        map_data = map_doc.to_dict() if map_doc.exists else {}

        if ws_id:
            ws_ref = db.collection("webapp_workspaces").document(ws_id)
            ws_doc = ws_ref.get()
            if not ws_doc.exists:
                return json_response({"error": "WORKSPACE_NOT_FOUND"}, 404)
            ws_data = ws_doc.to_dict() or {}
            is_owner = (ws_data.get("ownerUid") == uid)
            is_staff = (
                map_doc.exists
                and map_data.get("wsId") == ws_id
                and map_data.get("active", True) is True
            )
            if not is_owner and not is_staff:
                return json_response({"error": "FORBIDDEN"}, 403)
            if is_staff:
                staff_id = str(map_data.get("staffId") or "").strip()
        elif map_doc.exists and map_data.get("wsId") and map_data.get("active", True) is True:
            is_staff = True
            ws_id = str(map_data["wsId"]).strip()
            staff_id = str(map_data.get("staffId") or "").strip()
            ws_ref = db.collection("webapp_workspaces").document(ws_id)
        else:
            ws_snaps = list(db.collection("webapp_workspaces").where("ownerUid", "==", uid).limit(1).stream())
            if ws_snaps:
                is_owner = True
                ws_id = ws_snaps[0].id
                ws_ref = ws_snaps[0].reference
                ws_data = ws_snaps[0].to_dict() or {}

        old_linked_email = ""
        old_phone = ""
        now = datetime.now(timezone.utc)

        if display_name:
            try:
                auth.update_user(uid, display_name=display_name)
            except Exception as exc:
                print(f"[Account Profile] Auth update_user failed for {uid}: {exc}")

        resolved_display_name = display_name or str(getattr(auth_user, "display_name", "") or "")
        google_linked_emails = set()
        for prov in (getattr(auth_user, "provider_data", None) or []):
            if str(getattr(prov, "provider_id", "") or "").strip().lower() == "google.com":
                prov_email = str(getattr(prov, "email", "") or "").strip().lower()
                if _is_valid_real_email(prov_email):
                    google_linked_emails.add(prov_email)

        next_linked_verified = False
        next_linked_verified_for = ""
        if is_owner and ws_ref is not None:
            prev_op = ws_data.get("ownerProfile") if isinstance(ws_data.get("ownerProfile"), dict) else {}
            old_linked_email = str(prev_op.get("linkedEmail") or "").strip().lower()
            old_phone = normalize_vietnam_phone(str(prev_op.get("phone") or ""))
            prev_verified = bool(prev_op.get("linkedEmailVerified"))
            prev_verified_for = str(prev_op.get("linkedEmailVerifiedFor") or "").strip().lower()
            if linked_email and linked_email == old_linked_email and prev_verified and prev_verified_for == linked_email:
                next_linked_verified = True
                next_linked_verified_for = linked_email
            elif linked_email and (
                (is_real_auth_email and linked_email == token_email and caller.get("email_verified") is True)
                or (linked_email in google_linked_emails)
            ):
                next_linked_verified = True
                next_linked_verified_for = linked_email
            else:
                next_linked_verified = False
                next_linked_verified_for = ""
        elif is_staff and ws_ref is not None and staff_id:
            st_ref_pre = ws_ref.collection("staff").document(staff_id)
            st_doc_pre = st_ref_pre.get()
            st_data_pre = st_doc_pre.to_dict() if st_doc_pre.exists else {}
            old_linked_email = str(st_data_pre.get("linkedEmail") or map_data.get("linkedEmail") or "").strip().lower()
            old_phone = normalize_vietnam_phone(str(st_data_pre.get("phone") or map_data.get("phone") or ""))
            prev_verified = bool(st_data_pre.get("linkedEmailVerified") or map_data.get("linkedEmailVerified"))
            prev_verified_for = str(st_data_pre.get("linkedEmailVerifiedFor") or map_data.get("linkedEmailVerifiedFor") or "").strip().lower()
            if linked_email and linked_email == old_linked_email and prev_verified and prev_verified_for == linked_email:
                next_linked_verified = True
                next_linked_verified_for = linked_email
            elif linked_email and linked_email in google_linked_emails:
                next_linked_verified = True
                next_linked_verified_for = linked_email
        else:
            ent_snap_pre = db.collection("webapp_entitlements").document(uid).get()
            if ent_snap_pre.exists:
                ed_pre = ent_snap_pre.to_dict() or {}
                old_linked_email = str(ed_pre.get("linkedEmail") or "").strip().lower()
                if linked_email and linked_email == old_linked_email and bool(ed_pre.get("linkedEmailVerified")) and str(ed_pre.get("linkedEmailVerifiedFor") or "").strip().lower() == linked_email:
                    next_linked_verified = True
                    next_linked_verified_for = linked_email
            if not next_linked_verified and linked_email and linked_email in google_linked_emails:
                next_linked_verified = True
                next_linked_verified_for = linked_email

        profile_out = {
            "displayName": resolved_display_name,
            "linkedEmail": linked_email,
            "linkedEmailVerified": next_linked_verified,
            "linkedEmailVerifiedFor": next_linked_verified_for,
            "birthday": birthday,
            "address": address,
            "notes": notes,
            "phone": effective_phone,
        }

        if is_owner and ws_ref is not None:
            ws_ref.set({
                "ownerProfile": {
                    **profile_out,
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                },
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }, merge=True)
        elif is_staff and ws_ref is not None and staff_id:
            st_ref = ws_ref.collection("staff").document(staff_id)
            st_patch = {
                "birthday": birthday,
                "address": address,
                "notes": notes,
                "linkedEmail": linked_email,
                "linkedEmailVerified": next_linked_verified,
                "linkedEmailVerifiedFor": next_linked_verified_for,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }
            if display_name:
                st_patch["name"] = display_name
            st_ref.set(st_patch, merge=True)
            map_patch = {
                "linkedEmail": linked_email,
                "linkedEmailVerified": next_linked_verified,
                "linkedEmailVerifiedFor": next_linked_verified_for,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }
            if effective_phone:
                map_patch["phone"] = effective_phone
            map_ref.set(map_patch, merge=True)

        ent_patch = {
            "linkedEmail": linked_email,
            "linkedEmailVerified": next_linked_verified,
            "linkedEmailVerifiedFor": next_linked_verified_for,
            "updatedAt": now,
        }
        if effective_phone:
            ent_patch["phone"] = effective_phone
        elif raw_phone == "" and old_phone and not auth_email.endswith("@phone.filedilam.vn"):
            ent_patch["phone"] = ""
        db.collection("webapp_entitlements").document(uid).set(ent_patch, merge=True)

        if old_linked_email and old_linked_email != linked_email and not (is_real_auth_email and old_linked_email == token_email):
            old_alias_ref = db.collection("accountAliases").document(_alias_key_email(old_linked_email))
            old_alias_doc = old_alias_ref.get()
            if old_alias_doc.exists and (old_alias_doc.to_dict() or {}).get("uid") == uid:
                old_alias_ref.delete()

        if old_phone and old_phone != effective_phone:
            old_p_ref = db.collection("accountAliases").document(_alias_key_phone(old_phone))
            old_p_doc = old_p_ref.get()
            if old_p_doc.exists and (old_p_doc.to_dict() or {}).get("uid") == uid:
                old_p_ref.delete()

        effective_alias_linked_email = linked_email or (auth_email if _is_valid_real_email(auth_email) else "")
        has_real_email = bool(effective_alias_linked_email)
        alias_payload = {
            "uid": uid,
            "authEmail": auth_email,
            "hasRealEmail": has_real_email,
            "linkedEmail": effective_alias_linked_email,
            "linkedEmailVerified": next_linked_verified,
            "active": True,
            "updatedAt": now,
        }
        if linked_email:
            db.collection("accountAliases").document(_alias_key_email(linked_email)).set({
                **alias_payload,
                "aliasType": "email",
                "aliasValue": linked_email,
            }, merge=True)
        if effective_phone:
            db.collection("accountAliases").document(_alias_key_phone(effective_phone)).set({
                **alias_payload,
                "aliasType": "phone",
                "aliasValue": effective_phone,
                "phone": effective_phone,
            }, merge=True)

        return json_response({"ok": True, "profile": profile_out})

    elif path == "/webapp/send-email-verification" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"error": "AUTH_REQUIRED"}, 401)
        uid = str(caller["uid"]).strip()
        try:
            auth_user = auth.get_user(uid)
        except Exception:
            return json_response({"error": "USER_NOT_FOUND"}, 404)

        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("workspaceId") or data.get("wsId") or "").strip()
        target_email = str(data.get("email") or "").strip().lower()[:150]

        if not ws_id:
            try:
                ws_snaps = list(db.collection("webapp_workspaces").where("ownerUid", "==", uid).limit(1).stream())
                if ws_snaps:
                    ws_id = ws_snaps[0].id
                else:
                    smap = db.collection("staffWorkspaceMap").document(uid).get()
                    if smap.exists:
                        smap_d = smap.to_dict() or {}
                        if smap_d.get("active", True) is True and smap_d.get("wsId"):
                            ws_id = str(smap_d["wsId"]).strip()
            except Exception:
                pass
        else:
            ws_doc = db.collection("webapp_workspaces").document(ws_id).get()
            if not ws_doc.exists:
                return json_response({"error": "WORKSPACE_NOT_FOUND"}, 404)
            ws_d = ws_doc.to_dict() or {}
            if ws_d.get("ownerUid") != uid:
                smap = db.collection("staffWorkspaceMap").document(uid).get()
                smap_d = smap.to_dict() if smap.exists else {}
                if not (smap.exists and smap_d.get("wsId") == ws_id and smap_d.get("active", True) is True):
                    return json_response({"error": "FORBIDDEN"}, 403)

        if not target_email:
            if ws_id:
                ws_doc = db.collection("webapp_workspaces").document(ws_id).get()
                if ws_doc.exists:
                    op = (ws_doc.to_dict() or {}).get("ownerProfile") or {}
                    if isinstance(op, dict):
                        target_email = str(op.get("linkedEmail") or "").strip().lower()
            if not target_email:
                ent_snap = db.collection("webapp_entitlements").document(uid).get()
                if ent_snap.exists:
                    target_email = str((ent_snap.to_dict() or {}).get("linkedEmail") or "").strip().lower()
            if not target_email:
                auth_em = str(getattr(auth_user, "email", "") or "").strip().lower()
                if _is_valid_real_email(auth_em):
                    target_email = auth_em

        if not _is_valid_real_email(target_email) or target_email.endswith("@phone.filedilam.vn"):
            return json_response({
                "error": "Vui lòng nhập địa chỉ Email thật hợp lệ để xác thực."
            }, 400)

        existing_alias = db.collection("accountAliases").document(_alias_key_email(target_email)).get()
        if existing_alias.exists:
            ea = existing_alias.to_dict() or {}
            if ea.get("uid") and ea.get("uid") != uid:
                return json_response({"error": "LINKED_EMAIL_ALREADY_IN_USE"}, 409)
        try:
            other_u = auth.get_user_by_email(target_email)
            if other_u and other_u.uid != uid:
                return json_response({"error": "LINKED_EMAIL_ALREADY_IN_USE"}, 409)
        except Exception:
            pass

        now = datetime.now(timezone.utc)
        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        db.collection("webapp_email_verifications").document(token_hash).set({
            "uid": uid,
            "workspaceId": ws_id,
            "email": target_email,
            "expiresAt": now + timedelta(minutes=30),
            "used": False,
            "createdAt": now,
        })

        req_host = str(req.headers.get("X-Forwarded-Host") or req.host or "").strip()
        if req_host.startswith("localhost") or req_host.startswith("127.0.0.1"):
            base_url = f"http://{req_host}"
        elif "filedilam" in req_host and "cloudfunctions.net" not in req_host:
            base_url = f"https://{req_host}"
        else:
            base_url = "https://filedilam.web.app"
        verify_link = f"{base_url}/api/webapp/confirm-email-verification?token={urllib.parse.quote(raw_token)}"

        if not SMTP_USER or not SMTP_PASS:
            return json_response({
                "ok": True,
                "mode": "dev_link",
                "email": target_email,
                "verificationLink": verify_link,
                "message": "Máy chủ chưa cấu hình SMTP, vui lòng mở liên kết xác thực trực tiếp.",
            })

        display_name = str(getattr(auth_user, "display_name", "") or "").strip()
        sent = _send_email_verification_email(target_email, verify_link, display_name)
        if not sent:
            return json_response({
                "ok": False,
                "error": "FAILED_TO_SEND_EMAIL",
                "message": "Không thể gửi email xác thực lúc này. Vui lòng kiểm tra lại địa chỉ Email hoặc thử lại sau.",
            }, 500)

        return json_response({
            "ok": True,
            "mode": "email_sent",
            "email": target_email,
            "maskedEmail": _mask_email(target_email),
        })

    elif path == "/webapp/confirm-email-verification" and method == "GET":
        raw_token = str(req.args.get("token") or "").strip()

        def _render_verify_html(ok_flag: bool, title_txt: str, body_txt: str, status_code: int = 200):
            badge_bg = "#ecfdf5" if ok_flag else "#fef2f2"
            badge_fg = "#047857" if ok_flag else "#b91c1c"
            badge_txt = "Xác thực thành công" if ok_flag else "Không thể xác thực"
            html_page = f"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{escape(title_txt)} - File Đi Làm</title>
</head>
<body style="margin:0;padding:24px 16px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;box-sizing:border-box;">
  <div style="max-width:440px;width:100%;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:28px 24px;text-align:center;">
    <div style="display:inline-block;padding:4px 10px;border-radius:6px;background:{badge_bg};color:{badge_fg};font-size:12px;font-weight:600;margin-bottom:14px;">{escape(badge_txt)}</div>
    <h1 style="margin:0 0 10px 0;font-size:18px;font-weight:700;color:#0f172a;">{escape(title_txt)}</h1>
    <p style="margin:0 0 22px 0;font-size:14px;color:#475569;line-height:1.6;">{escape(body_txt)}</p>
    <a href="/" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 20px;border-radius:8px;">Quay lại File Đi Làm</a>
  </div>
</body>
</html>"""
            return https_fn.Response(html_page, status=status_code, content_type="text/html; charset=utf-8")

        if not raw_token:
            return _render_verify_html(False, "Liên kết không hợp lệ", "Thiếu mã xác thực Email. Vui lòng yêu cầu gửi lại email xác thực trong ứng dụng.", 400)

        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        ver_ref = db.collection("webapp_email_verifications").document(token_hash)
        ver_doc = ver_ref.get()
        if not ver_doc.exists:
            return _render_verify_html(False, "Liên kết không tồn tại", "Mã xác thực không hợp lệ hoặc đã bị thu hồi. Vui lòng gửi lại email xác thực mới.", 404)

        vd = ver_doc.to_dict() or {}
        if vd.get("used") is True:
            return _render_verify_html(False, "Liên kết đã được sử dụng", "Liên kết xác thực này đã được dùng trước đó. Bạn có thể quay lại ứng dụng để kiểm tra trạng thái.", 410)

        now = datetime.now(timezone.utc)
        exp_dt = parse_to_utc_datetime(vd.get("expiresAt"))
        if not exp_dt or exp_dt < now:
            return _render_verify_html(False, "Liên kết đã hết hạn", "Mã xác thực đã quá hạn 30 phút. Vui lòng quay lại ứng dụng và bấm gửi lại email xác thực.", 410)

        uid = str(vd.get("uid") or "").strip()
        ws_id = str(vd.get("workspaceId") or "").strip()
        verified_email = str(vd.get("email") or "").strip().lower()
        if not uid or not _is_valid_real_email(verified_email):
            return _render_verify_html(False, "Dữ liệu xác thực không hợp lệ", "Không thể xác nhận tài khoản hoặc email liên kết.", 400)

        ver_ref.set({"used": True, "usedAt": now}, merge=True)

        db.collection("webapp_entitlements").document(uid).set({
            "linkedEmail": verified_email,
            "linkedEmailVerified": True,
            "linkedEmailVerifiedFor": verified_email,
            "updatedAt": now,
        }, merge=True)

        if not ws_id:
            ws_snaps = list(db.collection("webapp_workspaces").where("ownerUid", "==", uid).limit(1).stream())
            if ws_snaps:
                ws_id = ws_snaps[0].id

        if ws_id:
            ws_ref = db.collection("webapp_workspaces").document(ws_id)
            ws_doc = ws_ref.get()
            if ws_doc.exists:
                ws_d = ws_doc.to_dict() or {}
                if ws_d.get("ownerUid") == uid:
                    ws_ref.set({
                        "ownerProfile": {
                            "linkedEmail": verified_email,
                            "linkedEmailVerified": True,
                            "linkedEmailVerifiedFor": verified_email,
                            "updatedAt": firestore.SERVER_TIMESTAMP,
                        },
                        "updatedAt": firestore.SERVER_TIMESTAMP,
                    }, merge=True)
                else:
                    smap_ref = db.collection("staffWorkspaceMap").document(uid)
                    smap_doc = smap_ref.get()
                    if smap_doc.exists:
                        smap_d = smap_doc.to_dict() or {}
                        staff_id = str(smap_d.get("staffId") or "").strip()
                        if smap_d.get("wsId") == ws_id and staff_id:
                            ws_ref.collection("staff").document(staff_id).set({
                                "linkedEmail": verified_email,
                                "linkedEmailVerified": True,
                                "linkedEmailVerifiedFor": verified_email,
                                "updatedAt": firestore.SERVER_TIMESTAMP,
                            }, merge=True)
                        smap_ref.set({
                            "linkedEmail": verified_email,
                            "linkedEmailVerified": True,
                            "linkedEmailVerifiedFor": verified_email,
                            "updatedAt": firestore.SERVER_TIMESTAMP,
                        }, merge=True)

        db.collection("accountAliases").document(_alias_key_email(verified_email)).set({
            "uid": uid,
            "hasRealEmail": True,
            "linkedEmail": verified_email,
            "linkedEmailVerified": True,
            "aliasType": "email",
            "aliasValue": verified_email,
            "active": True,
            "updatedAt": now,
        }, merge=True)

        return _render_verify_html(
            True,
            f"Đã xác thực Email {verified_email}",
            "Địa chỉ Email của bạn đã được liên kết và xác thực thành công. Bạn có thể quay lại File Đi Làm để tiếp tục sử dụng hoặc thanh toán nâng cấp gói.",
            200,
        )

    elif path == "/webapp/staff-account" and method in ("POST", "PATCH"):
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("wsId") or "").strip()

        ws_ref, ws_data, owner_uid, _is_owner, err_resp = _verify_staff_admin_caller(db, caller_uid, ws_id)
        if err_resp is not None:
            return err_resp

        limits = _resolve_owner_pos_limits(db, owner_uid, ws_data.get("industry") or "", workspace_data=ws_data)
        max_staff = int(limits.get("maxStaff", 0))
        max_managers = int(limits.get("maxManagers", 0))

        staff_id = str(data.get("staffId") or "").strip()[:64]
        if method == "POST":
            if not staff_id:
                staff_id = f"EMP-{int(datetime.now(timezone.utc).timestamp() * 1000) % 1000000:06d}"
            name = str(data.get("name") or "").strip()[:100]
            if not name:
                return json_response({"error": "MISSING_NAME"}, 400)
            raw_email = str(data.get("email") or data.get("loginEmail") or "").strip().lower()[:150]
            raw_phone = str(data.get("phone") or data.get("loginPhone") or "").strip()[:30]
            digits = normalize_vietnam_phone(raw_phone) if raw_phone else ""
            is_email_login = bool(raw_email)
            if is_email_login:
                if not _is_valid_real_email(raw_email):
                    return json_response({"error": "INVALID_EMAIL"}, 400)
                auth_email = raw_email
            else:
                if not digits:
                    return json_response({"error": "INVALID_PHONE"}, 400)
                auth_email = f"{digits}@phone.filedilam.vn"

            access_role = "manager" if str(data.get("accessRole") or "").strip().lower() == "manager" else "staff"
            raw_sys_role = str(data.get("systemRoleId") or "").strip()[:64]
            system_role_id = raw_sys_role or access_role
            raw_portal = str(data.get("defaultPortal") or "").strip().lower()
            default_portal = "kitchen" if (system_role_id == "kitchen" or raw_portal == "kitchen") else "pos"
            raw_branches = data.get("branchIds")
            branch_ids = [str(b).strip()[:64] for b in raw_branches if str(b).strip()][:20] if isinstance(raw_branches, list) else ["BR-001"]
            if not branch_ids:
                branch_ids = ["BR-001"]
            password = str(data.get("password") or "")

            existing_staff_docs = list(ws_ref.collection("staff").stream())
            active_logins = [
                s for s in existing_staff_docs
                if s.id != staff_id
                and (s.to_dict() or {}).get("loginEnabled") is True
                and "@" in str((s.to_dict() or {}).get("loginEmail") or "")
            ]
            used_total = len(active_logins)
            used_managers = sum(1 for s in active_logins if (s.to_dict() or {}).get("accessRole") == "manager")

            if max_staff != -1 and used_total >= max_staff:
                return json_response({
                    "error": "QUOTA_EXCEEDED_STAFF",
                    "maxStaff": max_staff,
                    "usedStaff": used_total,
                }, 403)
            if access_role == "manager" and max_managers != -1 and used_managers >= max_managers:
                return json_response({
                    "error": "QUOTA_EXCEEDED_MANAGERS",
                    "maxManagers": max_managers,
                    "usedManagers": used_managers,
                }, 403)

            existing_user = None
            try:
                existing_user = auth.get_user_by_email(auth_email)
            except Exception:
                existing_user = None

            if existing_user is None:
                if is_email_login and not password:
                    inv_ref = db.collection("webapp_staff_invites").document(auth_email)
                    inv_snap = inv_ref.get()
                    if inv_snap.exists:
                        inv_d = inv_snap.to_dict() or {}
                        if inv_d.get("active") is not False and inv_d.get("wsId") and inv_d.get("wsId") != ws_id:
                            return json_response({"error": "STAFF_ACCOUNT_CONFLICT", "reason": "ACTIVE_IN_OTHER_WORKSPACE"}, 409)
                    staff_ref = ws_ref.collection("staff").document(staff_id)
                    prev_staff_doc = staff_ref.get()
                    inv_ref.set({
                        "email": auth_email,
                        "wsId": ws_id,
                        "ownerUid": owner_uid,
                        "staffId": staff_id,
                        "name": name,
                        "phone": digits,
                        "accessRole": access_role,
                        "systemRoleId": system_role_id,
                        "defaultPortal": default_portal,
                        "branchIds": branch_ids,
                        "active": True,
                        "updatedAt": firestore.SERVER_TIMESTAMP,
                    }, merge=True)
                    ws_ref.set({
                        "staffEmails": firestore.ArrayUnion([auth_email]),
                        "updatedAt": firestore.SERVER_TIMESTAMP,
                    }, merge=True)
                    staff_payload = {
                        "id": staff_id,
                        "name": name,
                        "phone": digits,
                        "loginEnabled": True,
                        "authUid": "",
                        "loginPhone": "",
                        "loginEmail": auth_email,
                        "linkedEmail": auth_email,
                        "linkedEmailVerified": False,
                        "accessRole": access_role,
                        "systemRoleId": system_role_id,
                        "defaultPortal": default_portal,
                        "branchIds": branch_ids,
                        "accountLocked": False,
                        "provisionedBy": "admin_api",
                        "invitePending": True,
                        "updatedAt": firestore.SERVER_TIMESTAMP,
                    }
                    if not prev_staff_doc.exists:
                        staff_payload["createdAt"] = firestore.SERVER_TIMESTAMP
                    staff_ref.set(staff_payload, merge=True)
                    return json_response({
                        "ok": True,
                        "staffUid": "",
                        "staffId": staff_id,
                        "loginPhone": "",
                        "loginEmail": auth_email,
                        "accessRole": access_role,
                        "systemRoleId": system_role_id,
                        "defaultPortal": default_portal,
                        "pendingInvite": True,
                    })

                if not is_email_login and len(password) < 6:
                    return json_response({"error": "WEAK_PASSWORD"}, 400)
                if is_email_login and password and len(password) < 6:
                    return json_response({"error": "WEAK_PASSWORD"}, 400)
                try:
                    create_kwargs = {"email": auth_email, "password": password, "display_name": name}
                    if is_email_login:
                        create_kwargs["email_verified"] = True
                    user_rec = auth.create_user(**create_kwargs)
                    staff_uid = user_rec.uid
                except Exception as exc:
                    print(f"[Staff Account] create_user failed: {exc}")
                    return json_response({"error": "AUTH_CREATE_FAILED"}, 500)
            else:
                staff_uid = existing_user.uid
                if staff_uid == owner_uid:
                    return json_response({"error": "STAFF_ACCOUNT_CONFLICT", "reason": "OWN_STORE_ACCOUNT"}, 409)
                owned_ws = list(db.collection("webapp_workspaces").where("ownerUid", "==", staff_uid).limit(1).stream())
                if owned_ws:
                    return json_response({"error": "STAFF_ACCOUNT_CONFLICT", "reason": "OWNS_WORKSPACE"}, 409)
                ex_map = db.collection("staffWorkspaceMap").document(staff_uid).get()
                emd = ex_map.to_dict() if ex_map.exists else {}
                if ex_map.exists and emd.get("active") is True and emd.get("wsId") != ws_id:
                    return json_response({"error": "STAFF_ACCOUNT_CONFLICT", "reason": "ACTIVE_IN_OTHER_WORKSPACE"}, 409)

                if not is_email_login:
                    has_google_provider = any(
                        str(getattr(prov, "provider_id", "") or "").strip().lower() == "google.com"
                        for prov in (getattr(existing_user, "provider_data", None) or [])
                    )
                    is_mapped_to_this_ws = bool(ex_map.exists and emd.get("wsId") == ws_id)
                    if has_google_provider:
                        return json_response({"error": "STAFF_ACCOUNT_CONFLICT", "reason": "GOOGLE_ACCOUNT_EXISTS"}, 409)
                    if not is_mapped_to_this_ws:
                        return json_response({"error": "STAFF_ACCOUNT_CONFLICT", "reason": "EXISTING_ACCOUNT_PROTECTED"}, 409)

                if password and len(password) < 6:
                    return json_response({"error": "WEAK_PASSWORD"}, 400)
                if not is_email_login or password:
                    update_kwargs = {"display_name": name, "disabled": False}
                    if is_email_login:
                        update_kwargs["email_verified"] = True
                    if password:
                        update_kwargs["password"] = password
                    try:
                        auth.update_user(staff_uid, **update_kwargs)
                    except Exception as exc:
                        print(f"[Staff Account] update_user failed for {staff_uid}: {exc}")
                        return json_response({"error": "AUTH_UPDATE_FAILED"}, 500)
                try:
                    db.collection("webapp_staff_invites").document(auth_email).delete()
                except Exception:
                    pass

            staff_ref = ws_ref.collection("staff").document(staff_id)
            prev_staff_doc = staff_ref.get()
            prev_staff_data = prev_staff_doc.to_dict() if prev_staff_doc.exists else {}
            prev_auth_uid = str(prev_staff_data.get("authUid") or "").strip()
            if prev_auth_uid and prev_auth_uid != staff_uid:
                prev_map_ref = db.collection("staffWorkspaceMap").document(prev_auth_uid)
                prev_map_doc = prev_map_ref.get()
                if prev_map_doc.exists and (prev_map_doc.to_dict() or {}).get("wsId") == ws_id:
                    prev_map_ref.set({"active": False, "updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)

            smap_payload = {
                "uid": staff_uid,
                "wsId": ws_id,
                "ownerUid": owner_uid,
                "staffId": staff_id,
                "role": access_role,
                "systemRoleId": system_role_id,
                "defaultPortal": default_portal,
                "branchIds": branch_ids,
                "phone": digits,
                "active": True,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }
            if is_email_login:
                smap_payload["loginEmail"] = auth_email
                smap_payload["linkedEmail"] = auth_email
                smap_payload["linkedEmailVerified"] = True
                smap_payload["linkedEmailVerifiedFor"] = auth_email
            db.collection("staffWorkspaceMap").document(staff_uid).set(smap_payload, merge=True)

            if is_email_login:
                db.collection("accountAliases").document(_alias_key_email(auth_email)).set({
                    "uid": staff_uid,
                    "authEmail": auth_email,
                    "hasRealEmail": True,
                    "linkedEmail": auth_email,
                    "linkedEmailVerified": True,
                    "aliasType": "email",
                    "aliasValue": auth_email,
                    "active": True,
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                }, merge=True)
            else:
                db.collection("accountAliases").document(_alias_key_phone(digits)).set({
                    "uid": staff_uid,
                    "authEmail": auth_email,
                    "hasRealEmail": False,
                    "linkedEmail": str(prev_staff_data.get("linkedEmail") or "").strip().lower(),
                    "aliasType": "phone",
                    "aliasValue": digits,
                    "phone": digits,
                    "active": True,
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                }, merge=True)

            ws_ref.set({
                "staffEmails": firestore.ArrayUnion([auth_email]),
                "staffUids": firestore.ArrayUnion([staff_uid]),
                "staffRoles": {staff_uid: access_role},
                "staffPortals": {staff_uid: default_portal},
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }, merge=True)

            staff_payload = {
                "id": staff_id,
                "name": name,
                "phone": digits,
                "loginEnabled": True,
                "authUid": staff_uid,
                "loginPhone": "" if is_email_login else digits,
                "loginEmail": auth_email,
                "accessRole": access_role,
                "systemRoleId": system_role_id,
                "defaultPortal": default_portal,
                "branchIds": branch_ids,
                "accountLocked": False,
                "provisionedBy": "admin_api",
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }
            if is_email_login:
                staff_payload["linkedEmail"] = auth_email
                staff_payload["linkedEmailVerified"] = True
                staff_payload["linkedEmailVerifiedFor"] = auth_email
            if not prev_staff_doc.exists:
                staff_payload["createdAt"] = firestore.SERVER_TIMESTAMP
            staff_ref.set(staff_payload, merge=True)

            return json_response({
                "ok": True,
                "staffUid": staff_uid,
                "staffId": staff_id,
                "loginPhone": "" if is_email_login else digits,
                "loginEmail": auth_email,
                "accessRole": access_role,
                "systemRoleId": system_role_id,
                "defaultPortal": default_portal,
            })

        # PATCH /api/webapp/staff-account
        if not staff_id:
            return json_response({"error": "MISSING_STAFF_ID"}, 400)
        action = str(data.get("action") or "").strip().lower()
        if action not in ("update", "reset_password", "toggle_lock", "revoke"):
            return json_response({"error": "INVALID_ACTION"}, 400)

        staff_ref = ws_ref.collection("staff").document(staff_id)
        staff_doc = staff_ref.get()
        staff_data = staff_doc.to_dict() if staff_doc.exists else {}
        staff_uid = str(staff_data.get("authUid") or "").strip()
        if not staff_uid:
            map_matches = list(
                db.collection("staffWorkspaceMap")
                .where("wsId", "==", ws_id)
                .where("staffId", "==", staff_id)
                .limit(1)
                .stream()
            )
            if map_matches:
                staff_uid = map_matches[0].id
        staff_login_email = str(staff_data.get("loginEmail") or "").strip().lower()
        if not staff_uid:
            inv_ref = db.collection("webapp_staff_invites").document(staff_login_email) if staff_login_email else None
            inv_snap = inv_ref.get() if inv_ref is not None else None
            if inv_snap is not None and inv_snap.exists and (inv_snap.to_dict() or {}).get("wsId") == ws_id:
                if action == "toggle_lock":
                    locked = bool(data["locked"]) if "locked" in data else (not bool(staff_data.get("accountLocked")))
                    inv_ref.set({"active": (not locked), "updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)
                    staff_ref.set({"accountLocked": locked, "updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)
                    return json_response({"ok": True, "action": "toggle_lock", "staffId": staff_id, "staffUid": "", "locked": locked})
                if action == "update":
                    next_role = "manager" if str(data.get("accessRole") or staff_data.get("accessRole") or "staff").strip().lower() == "manager" else "staff"
                    raw_sys_role = str(data.get("systemRoleId") or staff_data.get("systemRoleId") or "").strip()[:64]
                    next_sys_role = raw_sys_role or next_role
                    raw_portal = str(data.get("defaultPortal") or "").strip().lower()
                    next_portal = "kitchen" if (next_sys_role == "kitchen" or raw_portal == "kitchen") else "pos"
                    next_name = str(data.get("name") or staff_data.get("name") or "").strip()[:100]
                    raw_branches = data.get("branchIds") if "branchIds" in data else (staff_data.get("branchIds") or ["BR-001"])
                    next_branches = [str(b).strip()[:64] for b in raw_branches if str(b).strip()][:20] if isinstance(raw_branches, list) else ["BR-001"]
                    if not next_branches:
                        next_branches = ["BR-001"]
                    inv_patch = {
                        "accessRole": next_role,
                        "systemRoleId": next_sys_role,
                        "defaultPortal": next_portal,
                        "branchIds": next_branches,
                        "updatedAt": firestore.SERVER_TIMESTAMP,
                    }
                    if next_name:
                        inv_patch["name"] = next_name
                    inv_ref.set(inv_patch, merge=True)
                    st_patch = {
                        "accessRole": next_role,
                        "systemRoleId": next_sys_role,
                        "defaultPortal": next_portal,
                        "branchIds": next_branches,
                        "updatedAt": firestore.SERVER_TIMESTAMP,
                    }
                    if next_name:
                        st_patch["name"] = next_name
                    staff_ref.set(st_patch, merge=True)
                    return json_response({
                        "ok": True,
                        "action": "update",
                        "staffId": staff_id,
                        "staffUid": "",
                        "accessRole": next_role,
                        "systemRoleId": next_sys_role,
                        "defaultPortal": next_portal,
                        "branchIds": next_branches,
                    })
                if action == "revoke":
                    try:
                        inv_ref.delete()
                    except Exception:
                        inv_ref.set({"active": False, "updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)
                    staff_ref.set({
                        "loginEnabled": False,
                        "accountLocked": False,
                        "invitePending": False,
                        "updatedAt": firestore.SERVER_TIMESTAMP,
                    }, merge=True)
                    if staff_login_email:
                        ws_ref.update({"updatedAt": firestore.SERVER_TIMESTAMP, "staffEmails": firestore.ArrayRemove([staff_login_email])})
                    return json_response({"ok": True, "action": "revoke", "staffId": staff_id, "staffUid": ""})
            return json_response({"error": "STAFF_ACCOUNT_NOT_FOUND"}, 404)

        smap_ref = db.collection("staffWorkspaceMap").document(staff_uid)
        smap_doc = smap_ref.get()
        if not smap_doc.exists or (smap_doc.to_dict() or {}).get("wsId") != ws_id:
            return json_response({"error": "STAFF_WORKSPACE_MISMATCH"}, 403)
        if staff_uid == caller_uid and action in ("revoke", "toggle_lock"):
            return json_response({"error": "CANNOT_MODIFY_SELF"}, 400)

        if action == "reset_password":
            new_password = str(data.get("password") or data.get("newPassword") or "")
            if len(new_password) < 6:
                return json_response({"error": "WEAK_PASSWORD"}, 400)
            try:
                auth.update_user(staff_uid, password=new_password)
                auth.revoke_refresh_tokens(staff_uid)
            except Exception as exc:
                print(f"[Staff Account] reset_password failed for {staff_uid}: {exc}")
                return json_response({"error": "AUTH_UPDATE_FAILED"}, 500)
            _revoke_workspace_user_sessions(ws_ref, staff_uid, staff_login_email)
            staff_ref.set({"updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)
            return json_response({"ok": True, "action": "reset_password", "staffId": staff_id, "staffUid": staff_uid})

        if action == "toggle_lock":
            locked = bool(data["locked"]) if "locked" in data else (not bool(staff_data.get("accountLocked")))
            try:
                auth.update_user(staff_uid, disabled=locked)
                if locked:
                    auth.revoke_refresh_tokens(staff_uid)
            except Exception as exc:
                print(f"[Staff Account] toggle_lock failed for {staff_uid}: {exc}")
                return json_response({"error": "AUTH_UPDATE_FAILED"}, 500)
            smap_ref.set({"active": (not locked), "updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)
            staff_ref.set({"accountLocked": locked, "updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)
            if locked:
                _revoke_workspace_user_sessions(ws_ref, staff_uid, staff_login_email)
            return json_response({"ok": True, "action": "toggle_lock", "staffId": staff_id, "staffUid": staff_uid, "locked": locked})

        if action == "update":
            next_role = "manager" if str(data.get("accessRole") or staff_data.get("accessRole") or "staff").strip().lower() == "manager" else "staff"
            raw_sys_role = str(data.get("systemRoleId") or staff_data.get("systemRoleId") or "").strip()[:64]
            next_sys_role = raw_sys_role or next_role
            raw_portal = str(data.get("defaultPortal") or "").strip().lower()
            next_portal = "kitchen" if (next_sys_role == "kitchen" or raw_portal == "kitchen") else "pos"
            if next_role == "manager" and staff_data.get("accessRole") != "manager":
                existing_staff_docs = list(ws_ref.collection("staff").stream())
                used_managers = sum(
                    1 for s in existing_staff_docs
                    if s.id != staff_id
                    and (s.to_dict() or {}).get("loginEnabled") is True
                    and (s.to_dict() or {}).get("accessRole") == "manager"
                )
                if max_managers != -1 and used_managers >= max_managers:
                    return json_response({
                        "error": "QUOTA_EXCEEDED_MANAGERS",
                        "maxManagers": max_managers,
                        "usedManagers": used_managers,
                    }, 403)
            next_name = str(data.get("name") or staff_data.get("name") or "").strip()[:100]
            raw_branches = data.get("branchIds") if "branchIds" in data else (staff_data.get("branchIds") or ["BR-001"])
            next_branches = [str(b).strip()[:64] for b in raw_branches if str(b).strip()][:20] if isinstance(raw_branches, list) else ["BR-001"]
            if not next_branches:
                next_branches = ["BR-001"]
            if next_name:
                try:
                    auth.update_user(staff_uid, display_name=next_name)
                except Exception as exc:
                    print(f"[Staff Account] update display_name failed for {staff_uid}: {exc}")
            smap_ref.set({
                "role": next_role,
                "systemRoleId": next_sys_role,
                "defaultPortal": next_portal,
                "branchIds": next_branches,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }, merge=True)
            st_patch = {
                "accessRole": next_role,
                "systemRoleId": next_sys_role,
                "defaultPortal": next_portal,
                "branchIds": next_branches,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }
            if next_name:
                st_patch["name"] = next_name
            staff_ref.set(st_patch, merge=True)
            ws_ref.set({
                "staffRoles": {staff_uid: next_role},
                "staffPortals": {staff_uid: next_portal},
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }, merge=True)
            return json_response({
                "ok": True,
                "action": "update",
                "staffId": staff_id,
                "staffUid": staff_uid,
                "accessRole": next_role,
                "systemRoleId": next_sys_role,
                "defaultPortal": next_portal,
                "branchIds": next_branches,
            })

        # action == "revoke"
        try:
            auth.revoke_refresh_tokens(staff_uid)
        except Exception:
            pass
        smap_ref.set({"active": False, "updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)
        staff_ref.set({
            "loginEnabled": False,
            "accountLocked": False,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }, merge=True)
        _revoke_workspace_user_sessions(ws_ref, staff_uid, staff_login_email)
        ws_remove = {"updatedAt": firestore.SERVER_TIMESTAMP, "staffUids": firestore.ArrayRemove([staff_uid])}
        if staff_login_email:
            ws_remove["staffEmails"] = firestore.ArrayRemove([staff_login_email])
        ws_ref.update(ws_remove)
        return json_response({"ok": True, "action": "revoke", "staffId": staff_id, "staffUid": staff_uid})

    elif path == "/webapp/send-passcode-otp" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        data = req.get_json(silent=True) or {}
        if not isinstance(data, dict):
            data = {}
        ws_id = str(data.get("wsId") or "").strip()
        if not ws_id:
            return json_response({"ok": False, "error": "MISSING_WORKSPACE_ID"}, 400)

        ws_ref = db.collection("webapp_workspaces").document(ws_id)
        ws_snap = ws_ref.get()
        if not ws_snap.exists:
            return json_response({"ok": False, "error": "WORKSPACE_NOT_FOUND"}, 404)
        ws_data = ws_snap.to_dict() or {}
        owner_uid = str(ws_data.get("ownerUid") or "").strip()
        if not owner_uid or caller_uid != owner_uid:
            return json_response({"ok": False, "error": "FORBIDDEN"}, 403)

        owner_real_email = _resolve_owner_real_email(db, auth, owner_uid, ws_data, caller=caller)
        if not owner_real_email:
            return json_response({
                "ok": False,
                "error": "OWNER_EMAIL_REQUIRED",
                "message": "Tài khoản Chủ cửa hàng chưa có Email/Gmail thật để nhận mã OTP.",
            }, 400)

        action = str(data.get("action") or "").strip().lower()
        masked_email = _mask_email(owner_real_email)
        if action == "preview":
            return json_response({
                "ok": True,
                "maskedEmail": masked_email,
            })

        confirm_email = str(data.get("confirmEmail") or "").strip().lower()
        if not confirm_email or confirm_email != owner_real_email:
            return json_response({
                "ok": False,
                "error": "EMAIL_MISMATCH",
                "message": "Email xác nhận không khớp với Email Chủ cửa hàng.",
            }, 400)

        now = datetime.now(timezone.utc)
        otp_ref = db.collection("webapp_passcode_otps").document(ws_id)
        existing_otp_snap = otp_ref.get()
        if existing_otp_snap.exists:
            existing_otp = existing_otp_snap.to_dict() or {}
            created_dt = parse_to_utc_datetime(existing_otp.get("createdAt"))
            if created_dt and (now - created_dt).total_seconds() < 60:
                return json_response({
                    "ok": False,
                    "error": "RATE_LIMITED",
                    "message": "Vui lòng đợi 60 giây trước khi gửi lại mã OTP.",
                }, 429)

        if not SMTP_USER or not SMTP_PASS:
            return json_response({
                "ok": False,
                "error": "SMTP_NOT_CONFIGURED",
                "message": "Máy chủ chưa cấu hình gửi email OTP.",
            }, 503)

        otp_code = f"{secrets.randbelow(1000000):06d}"
        otp_hash = hashlib.sha256(otp_code.encode("utf-8")).hexdigest()
        expires_at = now + timedelta(minutes=10)
        shop_name = escape(str(ws_data.get("shopName") or ws_data.get("name") or "Cửa hàng của bạn"))
        subject = "[File Đi Làm] Mã OTP đặt lại Passcode Quản lý"
        html_body = f"""<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:16px 8px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;line-height:1.6;">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="padding:20px 24px;border-bottom:1px solid #f1f5f9;">
      <div style="font-size:17px;font-weight:700;color:#0f172a;">File Đi Làm</div>
      <div style="font-size:13px;color:#64748b;margin-top:2px;">Khôi phục Passcode Quản lý • {shop_name}</div>
    </div>
    <div style="padding:24px;">
      <p style="font-size:14px;margin:0 0 14px 0;color:#334155;">
        Mã xác nhận OTP 6 chữ số để đặt lại hoặc tắt Passcode Quản lý cho cửa hàng <strong>{shop_name}</strong>:
      </p>
      <div style="text-align:center;margin:20px 0;">
        <span style="display:inline-block;padding:12px 24px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;font-family:monospace;font-size:28px;font-weight:700;letter-spacing:6px;color:#0f172a;">{otp_code}</span>
      </div>
      <p style="font-size:13px;margin:0 0 14px 0;color:#475569;">
        Mã OTP có hiệu lực trong <strong>10 phút</strong>. Tuyệt đối không chia sẻ mã này cho nhân viên hoặc người khác.
      </p>
      <div style="padding-top:12px;border-top:1px solid #f1f5f9;font-size:12px;color:#64748b;">
        Hỗ trợ Zalo / Hotline: <strong style="color:#0f172a;">0938 134 576</strong>.
      </div>
    </div>
  </div>
</body>
</html>"""
        plain_body = (
            f"Ma OTP dat lai Passcode Quan ly File Di Lam: {otp_code}\n"
            "Ma co hieu luc trong 10 phut. Khong chia se ma nay cho nguoi khac."
        )
        sent = _send_smtp_html_email(owner_real_email, subject, html_body, plain_body)
        if not sent:
            return json_response({
                "ok": False,
                "error": "FAILED_TO_SEND_EMAIL",
                "message": "Không thể gửi email OTP lúc này. Vui lòng thử lại sau.",
            }, 500)

        otp_ref.set({
            "wsId": ws_id,
            "ownerUid": owner_uid,
            "email": owner_real_email,
            "otpHash": otp_hash,
            "expiresAt": expires_at,
            "attempts": 0,
            "used": False,
            "createdAt": now,
            "updatedAt": now,
        })
        return json_response({
            "ok": True,
            "maskedEmail": masked_email,
            "expiresInSeconds": 600,
        })

    elif path == "/webapp/verify-passcode-otp" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        data = req.get_json(silent=True) or {}
        if not isinstance(data, dict):
            data = {}
        ws_id = str(data.get("wsId") or "").strip()
        if not ws_id:
            return json_response({"ok": False, "error": "MISSING_WORKSPACE_ID"}, 400)

        ws_ref = db.collection("webapp_workspaces").document(ws_id)
        ws_snap = ws_ref.get()
        if not ws_snap.exists:
            return json_response({"ok": False, "error": "WORKSPACE_NOT_FOUND"}, 404)
        ws_data = ws_snap.to_dict() or {}
        owner_uid = str(ws_data.get("ownerUid") or "").strip()
        if not owner_uid or caller_uid != owner_uid:
            return json_response({"ok": False, "error": "FORBIDDEN"}, 403)

        otp_ref = db.collection("webapp_passcode_otps").document(ws_id)
        otp_snap = otp_ref.get()
        if not otp_snap.exists:
            return json_response({"ok": False, "error": "OTP_NOT_FOUND"}, 404)
        otp_doc = otp_snap.to_dict() or {}
        if otp_doc.get("used") is True:
            return json_response({"ok": False, "error": "OTP_ALREADY_USED"}, 410)
        now = datetime.now(timezone.utc)
        expires_at = parse_to_utc_datetime(otp_doc.get("expiresAt"))
        if not expires_at or expires_at < now:
            return json_response({"ok": False, "error": "OTP_EXPIRED"}, 410)
        attempts = int(otp_doc.get("attempts") or 0)
        if attempts >= 5:
            return json_response({"ok": False, "error": "OTP_TOO_MANY_ATTEMPTS"}, 429)

        raw_otp = str(data.get("otp") or "").strip()
        if not re.match(r"^\d{6}$", raw_otp):
            otp_ref.set({"attempts": attempts + 1, "updatedAt": now}, merge=True)
            return json_response({
                "ok": False,
                "error": "INVALID_OTP",
                "remainingAttempts": max(0, 4 - attempts),
            }, 400)
        candidate_hash = hashlib.sha256(raw_otp.encode("utf-8")).hexdigest()
        expected_hash = str(otp_doc.get("otpHash") or "")
        if not expected_hash or not hmac.compare_digest(candidate_hash, expected_hash):
            otp_ref.set({"attempts": attempts + 1, "updatedAt": now}, merge=True)
            return json_response({
                "ok": False,
                "error": "INVALID_OTP",
                "remainingAttempts": max(0, 4 - attempts),
            }, 400)

        action = str(data.get("action") or "reset").strip().lower()
        if action == "disable":
            otp_ref.set({"used": True, "usedAt": now, "updatedAt": now}, merge=True)
            ws_ref.set({
                "securityConfig": {
                    "managerPasscodeHash": "",
                    "posLockEnabled": False,
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                },
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }, merge=True)
            return json_response({
                "ok": True,
                "action": "disable",
                "posLockEnabled": False,
            })

        new_hash = str(data.get("newPasscodeHash") or "").strip().lower()
        if not re.match(r"^[a-f0-9]{64}$", new_hash):
            return json_response({"ok": False, "error": "INVALID_PASSCODE_HASH"}, 400)

        otp_ref.set({"used": True, "usedAt": now, "updatedAt": now}, merge=True)
        ws_ref.set({
            "securityConfig": {
                "managerPasscodeHash": new_hash,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            },
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }, merge=True)
        return json_response({
            "ok": True,
            "action": "reset",
        })

    elif path == "/webapp/public-booking" and method == "GET":
        shop_code = str(req.args.get("s") or req.args.get("shopCode") or "").strip()
        shop_slug = str(req.args.get("shop") or req.args.get("shopSlug") or "").strip()
        raw_date = str(req.args.get("date") or "").strip()

        filter_iso_date = None
        if raw_date:
            filter_iso_date, _, _ = _normalize_booking_date_parts(raw_date)
            if not filter_iso_date:
                return json_response({"error": "INVALID_DATE"}, 400)

        ws_id, shop_meta = _resolve_public_booking_shop(db, shop_code, shop_slug)
        if not ws_id:
            return json_response({"error": "SHOP_NOT_FOUND"}, 404)

        ws_ref = db.collection("webapp_workspaces").document(ws_id)
        ws_snap = ws_ref.get()
        ws_data = ws_snap.to_dict() if ws_snap.exists else {}
        if not isinstance(ws_data, dict):
            ws_data = {}

        shop_name = str(
            ws_data.get("shopName")
            or ws_data.get("name")
            or shop_meta.get("shopName")
            or "Cửa hàng"
        ).strip()[:200]
        tagline = str(
            ws_data.get("tagline")
            or shop_meta.get("tagline")
            or ""
        ).strip()[:200]
        logo_url = _sanitize_public_image_url(
            ws_data.get("logoUrl") or shop_meta.get("logoUrl") or "",
            max_len=400000,
        )

        services = []
        for p_doc in ws_ref.collection("products").stream():
            pd = p_doc.to_dict() or {}
            pid = str(pd.get("id") or p_doc.id).strip()
            if not pid:
                continue
            if pd.get("deletedAt") or pd.get("deletedAtMs") or pd.get("active") is False or pd.get("status") == "cancelled":
                continue
            if pd.get("isMaterial") or pd.get("isSemiFinished") or pd.get("isOutOfStock"):
                continue
            if pd.get("allowDirectSale") is False:
                continue
            if pid.upper().startswith("MAT-") or pid.upper().startswith("SEM-"):
                continue
            try:
                price_val = max(0, int(round(float(pd.get("price") or 0))))
            except (TypeError, ValueError):
                price_val = 0
            services.append({
                "id": pid,
                "name": str(pd.get("displayName") or pd.get("name") or "").strip()[:200],
                "price": price_val,
                "unit": str(pd.get("unit") or "").strip()[:40],
                "category": str(pd.get("category") or "").strip()[:80],
                "imageUrl": _sanitize_public_image_url(pd.get("imageUrl") or pd.get("image") or "", max_len=150000),
            })

        booked_slots = []
        for b_doc in ws_ref.collection("bookings").stream():
            bd = b_doc.to_dict() or {}
            if bd.get("deletedAt") or bd.get("deletedAtMs") or bd.get("active") is False:
                continue
            st = str(bd.get("status") or "confirmed").strip().lower()
            if st == "cancelled":
                continue
            b_iso, _, _ = _normalize_booking_date_parts(
                bd.get("bookingDateIso") or bd.get("bookingDate") or bd.get("dateStr") or bd.get("date")
            )
            b_time = _normalize_booking_time_str(
                bd.get("bookingTime") or bd.get("timeStr") or bd.get("time")
            )
            if not b_iso or not b_time:
                continue
            if filter_iso_date and b_iso != filter_iso_date:
                continue
            booked_slots.append({
                "date": b_iso,
                "time": b_time,
            })

        return json_response({
            "ok": True,
            "shopName": shop_name,
            "tagline": tagline,
            "logoUrl": logo_url,
            "services": services,
            "bookedSlots": booked_slots,
        })

    elif path == "/webapp/public-booking" and method == "POST":
        data = req.get_json(silent=True) or {}
        if not isinstance(data, dict):
            return json_response({"error": "INVALID_BODY"}, 400)

        shop_code = str(data.get("s") or data.get("shopCode") or "").strip()
        shop_slug = str(data.get("shop") or data.get("shopSlug") or "").strip()
        ws_id, _ = _resolve_public_booking_shop(db, shop_code, shop_slug)
        if not ws_id:
            return json_response({"error": "SHOP_NOT_FOUND"}, 404)

        customer_name = str(data.get("customerName") or "").strip()[:120]
        if not customer_name:
            return json_response({"error": "MISSING_CUSTOMER_NAME"}, 400)

        norm_phone = normalize_vietnam_phone(str(data.get("customerPhone") or "").strip())
        if not norm_phone:
            return json_response({"error": "INVALID_PHONE"}, 400)

        iso_date, dmy_date, date_obj = _normalize_booking_date_parts(
            data.get("bookingDate") or data.get("date")
        )
        now_vn = datetime.now(timezone.utc) + timedelta(hours=7)
        today_vn = now_vn.date()
        now_vn_hm = now_vn.strftime("%H:%M")
        if not iso_date or not date_obj or date_obj < today_vn:
            return json_response({"error": "INVALID_BOOKING_DATE"}, 400)

        clean_time = _normalize_booking_time_str(data.get("bookingTime") or data.get("time"))
        if not clean_time:
            return json_response({"error": "INVALID_BOOKING_TIME"}, 400)
        if date_obj == today_vn and clean_time < now_vn_hm:
            return json_response({"error": "INVALID_BOOKING_TIME"}, 400)

        clean_note = str(data.get("note") or "").strip()[:500]
        ws_ref = db.collection("webapp_workspaces").document(ws_id)
        bookings_col = ws_ref.collection("bookings")

        raw_items = data.get("items")
        if not isinstance(raw_items, list):
            raw_service_ids = data.get("serviceIds")
            if isinstance(raw_service_ids, list):
                raw_items = [{"id": sid, "qty": 1} for sid in raw_service_ids]
            else:
                raw_items = []

        products_by_id = {}
        for p_doc in ws_ref.collection("products").stream():
            pd = p_doc.to_dict() or {}
            pid = str(pd.get("id") or p_doc.id).strip()
            if not pid:
                continue
            if pd.get("deletedAt") or pd.get("deletedAtMs") or pd.get("active") is False or pd.get("status") == "cancelled":
                continue
            if pd.get("isMaterial") or pd.get("isSemiFinished") or pd.get("isOutOfStock"):
                continue
            if pd.get("allowDirectSale") is False:
                continue
            products_by_id[pid] = pd

        resolved_items = []
        estimated_total = 0
        for entry in raw_items[:20]:
            if isinstance(entry, str):
                pid = entry.strip()
                qty = 1
            elif isinstance(entry, dict):
                pid = str(entry.get("id") or entry.get("productId") or "").strip()
                try:
                    qty = max(1, min(20, int(entry.get("qty") or 1)))
                except (TypeError, ValueError):
                    qty = 1
            else:
                continue
            if not pid or pid not in products_by_id:
                continue
            pd = products_by_id[pid]
            try:
                price_val = max(0, int(round(float(pd.get("price") or 0))))
            except (TypeError, ValueError):
                price_val = 0
            item_name = str(pd.get("displayName") or pd.get("name") or pid).strip()[:200]
            resolved_items.append({
                "id": pid,
                "productId": pid,
                "name": item_name,
                "price": price_val,
                "qty": qty,
            })
            estimated_total += price_val * qty

        slot_lock_id = re.sub(r"[^A-Za-z0-9_.-]+", "_", f"{ws_id}__{iso_date}__{clean_time.replace(':', '')}")[:240]
        slot_lock_ref = db.collection("public_booking_slots").document(slot_lock_id)
        transaction = db.transaction()

        @firestore.transactional
        def _create_public_booking_tx(tx):
            slot_lock_snap = slot_lock_ref.get(transaction=tx)
            try:
                booking_snaps = list(bookings_col.stream(transaction=tx))
            except TypeError:
                booking_snaps = list(bookings_col.stream())

            active_booking_ids = set()
            pending_public_total = 0
            pending_for_phone = 0
            for b_doc in booking_snaps:
                bd = b_doc.to_dict() or {}
                if bd.get("deletedAt") or bd.get("deletedAtMs") or bd.get("active") is False:
                    continue
                st = str(bd.get("status") or "confirmed").strip().lower()
                if st == "cancelled":
                    continue
                active_booking_ids.add(str(bd.get("id") or b_doc.id).strip())
                b_iso, _, _ = _normalize_booking_date_parts(
                    bd.get("bookingDateIso") or bd.get("bookingDate") or bd.get("dateStr") or bd.get("date")
                )
                b_time = _normalize_booking_time_str(
                    bd.get("bookingTime") or bd.get("timeStr") or bd.get("time")
                )
                if b_iso == iso_date and b_time == clean_time:
                    return {"error": "SLOT_ALREADY_BOOKED", "status": 409}
                if st == "pending" and bd.get("source") == "public_booking":
                    pending_public_total += 1
                    if normalize_vietnam_phone(str(bd.get("customerPhone") or "")) == norm_phone:
                        pending_for_phone += 1

            if slot_lock_snap.exists:
                lock_data = slot_lock_snap.to_dict() or {}
                locked_bid = str(lock_data.get("bookingId") or "").strip()
                if locked_bid and locked_bid in active_booking_ids:
                    return {"error": "SLOT_ALREADY_BOOKED", "status": 409}

            if pending_for_phone >= 3:
                return {"error": "TOO_MANY_PENDING_BOOKINGS", "status": 429}
            if pending_public_total >= 50:
                return {"error": "BOOKING_QUEUE_FULL", "status": 429}

            booking_id = ""
            for _ in range(8):
                cand = f"BOK-{secrets.randbelow(900000) + 100000}"
                if not bookings_col.document(cand).get(transaction=tx).exists:
                    booking_id = cand
                    break
            if not booking_id:
                booking_id = f"BOK-{secrets.randbelow(900000) + 100000}"

            booking_doc = {
                "id": booking_id,
                "customerId": "",
                "customerName": customer_name,
                "customerPhone": norm_phone,
                "bookingDate": dmy_date,
                "bookingDateIso": iso_date,
                "bookingTime": clean_time,
                "staffId": "",
                "staffName": "",
                "status": "pending",
                "source": "public_booking",
                "items": resolved_items,
                "estimatedTotal": estimated_total,
                "depositAmount": 0,
                "depositMethod": "cash",
                "note": clean_note,
                "active": True,
                "isDemo": False,
                "createdAt": firestore.SERVER_TIMESTAMP,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }
            tx.set(bookings_col.document(booking_id), booking_doc)
            tx.set(slot_lock_ref, {
                "wsId": ws_id,
                "bookingId": booking_id,
                "date": iso_date,
                "time": clean_time,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            })
            return {"ok": True, "bookingId": booking_id}

        tx_result = _create_public_booking_tx(transaction)
        if tx_result.get("error"):
            return json_response({"error": tx_result["error"]}, int(tx_result.get("status") or 400))
        booking_id = tx_result["bookingId"]

        return json_response({
            "ok": True,
            "bookingId": booking_id,
            "status": "pending",
            "bookingDate": dmy_date,
            "bookingDateIso": iso_date,
            "bookingTime": clean_time,
            "estimatedTotal": estimated_total,
        }, 201)

    elif path == "/webapp/public-feedback" and method == "GET":
        shop_code = str(req.args.get("s") or req.args.get("shopCode") or "").strip()
        shop_slug = str(req.args.get("shop") or req.args.get("shopSlug") or "").strip()
        order_id = str(req.args.get("o") or req.args.get("orderId") or "").strip().upper()
        if not order_id:
            return json_response({"error": "MISSING_ORDER_ID"}, 400)
        if not _is_valid_public_feedback_order_id(order_id):
            return json_response({"error": "INVALID_ORDER_ID"}, 400)

        ws_id, shop_meta = _resolve_public_booking_shop(db, shop_code, shop_slug)
        if not ws_id:
            return json_response({"error": "SHOP_NOT_FOUND"}, 404)

        ws_ref = db.collection("webapp_workspaces").document(ws_id)
        ws_snap = ws_ref.get()
        ws_data = ws_snap.to_dict() if ws_snap.exists else {}
        if not isinstance(ws_data, dict):
            ws_data = {}

        order_snap = ws_ref.collection("orders").document(order_id).get()
        if not order_snap.exists:
            return json_response({"error": "ORDER_NOT_FOUND"}, 404)
        order_data = order_snap.to_dict() or {}

        shop_name = str(
            ws_data.get("shopName")
            or ws_data.get("name")
            or shop_meta.get("shopName")
            or "Cửa hàng"
        ).strip()[:200]
        tagline = str(
            ws_data.get("tagline")
            or shop_meta.get("tagline")
            or ""
        ).strip()[:200]
        logo_url = _sanitize_public_image_url(
            ws_data.get("logoUrl") or shop_meta.get("logoUrl") or "",
            max_len=400000,
        )

        raw_existing_rating = order_data.get("customerRating")
        already_submitted = (
            not isinstance(raw_existing_rating, bool)
            and isinstance(raw_existing_rating, (int, float))
            and math.isfinite(raw_existing_rating)
            and 1 <= int(raw_existing_rating) <= 5
        )
        return json_response({
            "ok": True,
            "shopName": shop_name,
            "tagline": tagline,
            "logoUrl": logo_url,
            "orderId": order_id,
            "orderDateStr": str(order_data.get("dateStr") or order_data.get("date") or "").strip()[:32],
            "alreadySubmitted": already_submitted,
            "existingRating": int(raw_existing_rating) if already_submitted else None,
            "existingFeedback": str(order_data.get("customerFeedback") or "").strip()[:1000] if already_submitted else "",
        })

    elif path == "/webapp/public-feedback" and method == "POST":
        data = req.get_json(silent=True) or {}
        if not isinstance(data, dict):
            return json_response({"error": "INVALID_BODY"}, 400)

        shop_code = str(data.get("s") or data.get("shopCode") or "").strip()
        shop_slug = str(data.get("shop") or data.get("shopSlug") or "").strip()
        order_id = str(data.get("o") or data.get("orderId") or "").strip().upper()
        if not order_id:
            return json_response({"error": "MISSING_ORDER_ID"}, 400)
        if not _is_valid_public_feedback_order_id(order_id):
            return json_response({"error": "INVALID_ORDER_ID"}, 400)

        raw_rating = data.get("rating")
        if isinstance(raw_rating, bool) or raw_rating is None:
            return json_response({"error": "INVALID_RATING"}, 400)
        try:
            rating_float = float(raw_rating)
            if not math.isfinite(rating_float):
                return json_response({"error": "INVALID_RATING"}, 400)
            rating = int(rating_float)
            if rating_float != rating or rating < 1 or rating > 5:
                return json_response({"error": "INVALID_RATING"}, 400)
        except (TypeError, ValueError, OverflowError):
            return json_response({"error": "INVALID_RATING"}, 400)

        clean_comment = "" if data.get("comment") is None else str(data.get("comment")).strip()
        if len(clean_comment) > 1000:
            return json_response({"error": "COMMENT_TOO_LONG"}, 400)

        clean_name = "" if data.get("customerName") is None else str(data.get("customerName")).strip()
        if len(clean_name) > 120:
            return json_response({"error": "CUSTOMER_NAME_TOO_LONG"}, 400)

        clean_phone = "" if data.get("customerPhone") is None else str(data.get("customerPhone")).strip()
        if len(clean_phone) > 30:
            return json_response({"error": "CUSTOMER_PHONE_TOO_LONG"}, 400)

        ws_id, _ = _resolve_public_booking_shop(db, shop_code, shop_slug)
        if not ws_id:
            return json_response({"error": "SHOP_NOT_FOUND"}, 404)

        ws_ref = db.collection("webapp_workspaces").document(ws_id)
        order_ref = ws_ref.collection("orders").document(order_id)
        order_snap = order_ref.get()
        if not order_snap.exists:
            return json_response({"error": "ORDER_NOT_FOUND"}, 404)
        order_data = order_snap.to_dict() or {}

        now_utc = datetime.now(timezone.utc)
        now_ms = int(now_utc.timestamp() * 1000)
        order_ref.update({
            "customerRating": rating,
            "customerFeedback": clean_comment,
            "customerFeedbackAtMs": now_ms,
            "customerFeedbackName": clean_name,
            "customerFeedbackPhone": clean_phone,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        })

        customer_id = str(order_data.get("customerId") or "").strip()
        if customer_id:
            partner_ref = ws_ref.collection("partners").document(customer_id)
            partner_snap = partner_ref.get()
            if partner_snap.exists:
                pdata = partner_snap.to_dict() or {}
                now_vn = now_utc + timedelta(hours=7)
                feedback_entry_id = f"FBK-{order_id}"
                care_entry = {
                    "id": feedback_entry_id,
                    "type": "feedback",
                    "orderId": order_id,
                    "rating": rating,
                    "comment": clean_comment,
                    "customerName": clean_name or str(pdata.get("name") or "").strip()[:120],
                    "dateStr": now_vn.strftime("%d/%m/%Y"),
                    "createdAtMs": now_ms,
                }
                prev_care = [
                    c for c in (pdata.get("careHistory") or [])
                    if isinstance(c, dict) and c.get("id") != feedback_entry_id
                ]
                next_care = ([care_entry] + prev_care)[:30]
                partner_ref.update({
                    "lastRating": rating,
                    "lastFeedback": clean_comment,
                    "lastFeedbackAtMs": now_ms,
                    "careHistory": next_care,
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                })

        return json_response({
            "ok": True,
            "orderId": order_id,
            "rating": rating,
            "customerRating": rating,
        }, 200)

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
        if not is_admin_user(user):
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)

        orders_stream = db.collection("orders").stream()
        orders = []
        for doc in orders_stream:
            o = doc.to_dict()
            orders.append({
                "order_id": doc.id,
                "amount": o.get("amount", 0),
                "expected_amount": int(o.get("expected_amount") or 0),
                "paid_amount": int(o.get("paid_amount") or 0),
                "order_type": o.get("order_type") or "",
                "status": o.get("status", "PENDING"),
                "product_id": o.get("product_id", ""),
                "product_name": o.get("product_name", ""),
                "package_type": o.get("package_type", "standard"),
                "package_name": o.get("package_name", "Bản Tự Dùng"),
                "flow_type": o.get("flow_type") or "",
                "product_file_url": o.get("product_file_url", ""),
                "product_type": o.get("product_type", "excel"),
                "webapp_app_id": o.get("webapp_app_id") or "",
                "webapp_tier": o.get("webapp_tier") or "",
                "webapp_billing_cycle": o.get("webapp_billing_cycle") or "",
                "webapp_industry": o.get("webapp_industry") or "",
                "webapp_extra_branches": int(o.get("webapp_extra_branches") or 0),
                "webapp_extra_staff": int(o.get("webapp_extra_staff") or 0),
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

    elif path == "/admin/webapp-summary" and method == "GET":
        user = require_user(req)
        if not is_admin_user(user):
            return json_response({"error": "ADMIN_AUTH_REQUIRED"}, 403)

        app_id = str(req.args.get("appId") or "pos").strip().lower() or "pos"
        now = datetime.now(timezone.utc)
        month_key = now.strftime("%Y-%m")

        legacy_ind_alias = {
            "fnb": "retail_fnb",
            "cafe": "retail_fnb",
            "coffee": "retail_fnb",
            "retail": "grocery",
            "beauty": "spa_salon",
            "spa": "spa_salon",
            "salon": "spa_salon",
            "bridal": "wedding",
            "wedding_rental": "wedding",
            "camera": "rental",
            "camera_rental": "rental",
            "real_estate": "construction",
            "bds": "construction",
            "bakery": "central_kitchen",
            "laundry": "spa_salon",
            "flower": "fashion",
        }
        valid_btypes = ("commerce", "production", "service")

        def infer_default_btypes(ind_id):
            norm = legacy_ind_alias.get(ind_id, ind_id) or "retail_fnb"
            if norm in ("retail_fnb", "coffee_tea", "restaurant", "central_kitchen"):
                return ["commerce", "production"]
            if norm in ("grocery", "fashion", "ecom", "cosmetics", "pharmacy", "electronics", "mom_baby"):
                return ["commerce"]
            if norm in ("spa_salon", "garage", "rental", "wedding", "hotel_homestay", "clinic", "transport"):
                return ["service", "commerce"]
            if norm in ("construction", "interior", "workshop"):
                return ["commerce", "production"]
            return ["commerce"]

        accounts_map = {}

        def ensure_acc(uid_val):
            u_clean = str(uid_val or "").strip()
            if not u_clean:
                return None
            if u_clean not in accounts_map:
                accounts_map[u_clean] = {
                    "uid": u_clean,
                    "email": "",
                    "linkedEmail": "",
                    "linkedEmailVerified": False,
                    "phone": "",
                    "displayName": "",
                    "shopName": "",
                    "wsId": "",
                    "industry": "",
                    "businessTypes": [],
                    "blocked": False,
                    "apps": {},
                    "sessionsCount": 0,
                    "activated": False,
                    "firstSeenDate": "",
                    "lastActiveDate": "",
                    "firstSeenMs": 0,
                    "lastLoginMs": 0,
                    "monthlyOrdersCount": 0,
                    "monthlyProActionsCount": 0,
                    "productsCount": 0,
                    "staffCount": 0,
                    "branchesCount": 1,
                }
            return accounts_map[u_clean]

        def to_ms(val):
            if val is None:
                return 0
            try:
                if hasattr(val, "timestamp"):
                    return int(val.timestamp() * 1000)
                dt = parse_to_utc_datetime(val)
                if dt:
                    return int(dt.timestamp() * 1000)
            except Exception:
                pass
            return 0

        # 1. Entitlements
        for doc in db.collection("webapp_entitlements").limit(350).stream():
            d = doc.to_dict() or {}
            acc = ensure_acc(doc.id)
            if not acc:
                continue
            raw_email = str(d.get("email") or "").strip().lower()
            if raw_email and not raw_email.endswith("@phone.filedilam.vn"):
                acc["email"] = raw_email
            acc["displayName"] = str(d.get("displayName") or acc["displayName"] or "").strip()
            ent_linked = str(d.get("linkedEmail") or "").strip().lower()
            if ent_linked and not ent_linked.endswith("@phone.filedilam.vn") and _is_valid_real_email(ent_linked):
                v_for = str(d.get("linkedEmailVerifiedFor") or "").strip().lower()
                acc["linkedEmail"] = ent_linked
                acc["linkedEmailVerified"] = bool(d.get("linkedEmailVerified")) and (v_for == ent_linked)
            apps = d.get("apps") if isinstance(d.get("apps"), dict) else {}
            app_info = apps.get(app_id) if isinstance(apps.get(app_id), dict) else {}
            acc["blocked"] = bool(d.get("blocked") or app_info.get("blocked"))
            # Serialize app_info safely
            safe_app = {}
            for k, v in app_info.items():
                if k in ("createdAt", "updatedAt"):
                    safe_app[k] = serialize_datetime(v)
                else:
                    safe_app[k] = v
            acc["apps"][app_id] = safe_app
            acc["lastLoginMs"] = max(acc["lastLoginMs"], to_ms(d.get("lastLoginAt")), to_ms(app_info.get("updatedAt")))
            acc["firstSeenMs"] = acc["firstSeenMs"] or to_ms(d.get("firstLoginAt")) or to_ms(d.get("createdAt"))

        # 2. Telemetry
        for doc in db.collection("webapp_telemetry").where("appId", "==", app_id).limit(400).stream():
            t = doc.to_dict() or {}
            uid_val = str(t.get("uid") or doc.id).replace(f"_{app_id}", "").strip()
            acc = ensure_acc(uid_val)
            if not acc:
                continue
            meta = t.get("meta") if isinstance(t.get("meta"), dict) else {}
            m_email = str(t.get("email") or meta.get("email") or "").strip().lower()
            if m_email and not m_email.endswith("@phone.filedilam.vn") and not acc["email"]:
                acc["email"] = m_email
            if not acc["displayName"]:
                acc["displayName"] = str(t.get("displayName") or meta.get("displayName") or "").strip()
            meta_linked = str(meta.get("linkedEmail") or "").strip().lower()
            if meta_linked and not meta_linked.endswith("@phone.filedilam.vn") and _is_valid_real_email(meta_linked):
                meta_v_for = str(meta.get("linkedEmailVerifiedFor") or "").strip().lower()
                meta_is_verified = bool(meta.get("linkedEmailVerified")) and (meta_v_for == meta_linked)
                if not acc["linkedEmail"]:
                    acc["linkedEmail"] = meta_linked
                    acc["linkedEmailVerified"] = meta_is_verified
                elif acc["linkedEmail"] == meta_linked and meta_is_verified:
                    acc["linkedEmailVerified"] = True
                elif (not acc["linkedEmailVerified"]) and meta_is_verified:
                    acc["linkedEmail"] = meta_linked
                    acc["linkedEmailVerified"] = True
            acc["sessionsCount"] = max(acc["sessionsCount"], int(t.get("sessionsCount") or 0))
            acc["activated"] = acc["activated"] or bool(t.get("activated"))
            acc["firstSeenDate"] = acc["firstSeenDate"] or str(meta.get("firstSeenDate") or "")
            acc["lastActiveDate"] = str(meta.get("lastActiveDate") or acc["lastActiveDate"] or "")
            acc["lastLoginMs"] = max(acc["lastLoginMs"], to_ms(t.get("lastSeenAt")), to_ms(t.get("updatedAt")))
            acc["firstSeenMs"] = acc["firstSeenMs"] or to_ms(t.get("firstSeenAt"))
            if isinstance(meta.get("productsCount"), (int, float)):
                acc["productsCount"] = max(acc["productsCount"], int(meta.get("productsCount") or 0))

        # 3. Usage counters for current month
        for doc in db.collection("webapp_usage").where("monthKey", "==", month_key).limit(400).stream():
            u = doc.to_dict() or {}
            if str(u.get("appId") or "pos").strip().lower() != app_id:
                continue
            acc = ensure_acc(u.get("uid"))
            if not acc:
                continue
            acc["monthlyOrdersCount"] = max(acc["monthlyOrdersCount"], int(u.get("ordersCount") or 0))
            acc["monthlyProActionsCount"] = max(acc["monthlyProActionsCount"], int(u.get("proActionsCount") or 0))

        # 4. Workspaces metadata ONLY (Zero-Snooping: NO operational subcollections accessed)
        for doc in db.collection("webapp_workspaces").limit(350).stream():
            ws = doc.to_dict() or {}
            owner_uid = str(ws.get("ownerUid") or "").strip()
            if not owner_uid:
                continue
            acc = ensure_acc(owner_uid)
            if not acc:
                continue
            acc["wsId"] = acc["wsId"] or doc.id
            s_name = str(ws.get("shopName") or ws.get("name") or "").strip()
            if s_name:
                acc["shopName"] = s_name
            raw_ind = str(ws.get("industryId") or ws.get("industry") or "").strip().lower()
            if raw_ind:
                acc["industry"] = legacy_ind_alias.get(raw_ind, raw_ind)
            raw_btypes = ws.get("businessTypes")
            if isinstance(raw_btypes, list):
                cleaned_bt = [str(x).strip().lower() for x in raw_btypes if str(x).strip().lower() in valid_btypes]
                if cleaned_bt:
                    acc["businessTypes"] = list(dict.fromkeys(cleaned_bt))
            if not acc["businessTypes"]:
                ind_fallback = acc["industry"] or (acc["apps"].get(app_id, {}).get("industries") or ["retail_fnb"])[0]
                acc["businessTypes"] = infer_default_btypes(ind_fallback)
            op = ws.get("ownerProfile") if isinstance(ws.get("ownerProfile"), dict) else {}
            if op:
                acc["phone"] = acc["phone"] or str(op.get("phone") or "").strip()
                op_email = str(op.get("linkedEmail") or "").strip().lower()
                if op_email and not op_email.endswith("@phone.filedilam.vn") and _is_valid_real_email(op_email):
                    op_v_for = str(op.get("linkedEmailVerifiedFor") or "").strip().lower()
                    op_is_verified = bool(op.get("linkedEmailVerified")) and (op_v_for == op_email)
                    if not acc["linkedEmail"]:
                        acc["linkedEmail"] = op_email
                        acc["linkedEmailVerified"] = op_is_verified
                    elif acc["linkedEmail"] == op_email:
                        if op_is_verified:
                            acc["linkedEmailVerified"] = True
                    elif (not acc["linkedEmailVerified"]) and (op_v_for == op_email):
                        acc["linkedEmail"] = op_email
                        acc["linkedEmailVerified"] = op_is_verified
            acc["phone"] = acc["phone"] or str(ws.get("shopPhone") or ws.get("phone") or "").strip()
            staff_emails = ws.get("staffEmails") if isinstance(ws.get("staffEmails"), list) else []
            staff_uids = ws.get("staffUids") if isinstance(ws.get("staffUids"), list) else []
            acc["staffCount"] = max(acc["staffCount"], len(set([*staff_emails, *staff_uids])))
            branches = ws.get("branches") if isinstance(ws.get("branches"), list) else []
            acc["branchesCount"] = max(acc["branchesCount"], len(branches) if len(branches) > 0 else 1)

        accounts = sorted(accounts_map.values(), key=lambda x: int(x.get("lastLoginMs") or 0), reverse=True)
        return json_response({"accounts": accounts, "monthKey": month_key})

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

    elif path == "/vtp/config" and method in ("GET", "POST", "DELETE"):
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        req_args = getattr(req, "args", None) or {}
        data = req.get_json(silent=True) or {} if method in ("POST", "DELETE") else {}
        ws_id = str(req_args.get("wsId") or data.get("wsId") or "").strip()

        ws_ref, ws_data, _owner_uid, is_owner, err_resp = _verify_vtp_caller(
            db,
            caller_uid,
            ws_id,
            owner_only=(method in ("POST", "DELETE")),
            caller_email=caller_email,
        )
        if err_resp is not None:
            return err_resp

        cfg_ref = db.collection("vtp_configs").document(ws_id)

        if method == "GET":
            cfg_doc = cfg_ref.get()
            cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
            raw_token = str(cfg.get("token") or "").strip()
            connected = bool(cfg_doc.exists and raw_token)
            resp = {
                "ok": True,
                "connected": connected,
                "tokenMasked": cfg.get("tokenMasked") or _vtp_mask_secret(raw_token),
                "tokenSource": str(cfg.get("tokenSource") or "manual"),
                "defaultPickupStoreId": str(cfg.get("defaultPickupStoreId") or ""),
                "defaultPickupStoreName": str(cfg.get("defaultPickupStoreName") or ""),
                "defaultServiceCode": str(cfg.get("defaultServiceCode") or "LCOD"),
                "pickupStores": cfg.get("pickupStores") if isinstance(cfg.get("pickupStores"), list) else [],
                "autoSyncCod": bool(cfg.get("autoSyncCod", True)),
                "webhookSecretMasked": _vtp_mask_secret(cfg.get("webhookSecret") or ""),
            }
            if is_owner and connected and cfg.get("webhookSecret"):
                resp["webhookUrl"] = _build_vtp_webhook_url(req, ws_id, str(cfg.get("webhookSecret") or ""))
            return json_response(resp)

        if method == "DELETE":
            cfg_ref.delete()
            ws_ref.set({
                "vtpConnected": False,
                "vtpDefaultService": firestore.DELETE_FIELD,
                "vtpPickupStoreName": firestore.DELETE_FIELD,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }, merge=True)
            return json_response({"ok": True, "connected": False})

        # POST /vtp/config (owner only)
        existing_doc = cfg_ref.get()
        existing_cfg = existing_doc.to_dict() if existing_doc.exists else {}
        provided_username = str(data.get("username") or "").strip()
        provided_password = str(data.get("password") or "").strip()
        provided_token = str(data.get("token") or "").strip()
        if provided_username or provided_password:
            if not provided_username or not provided_password:
                return json_response({
                    "ok": False,
                    "error": "VTP_MISSING_CREDENTIALS",
                    "message": "Vui lòng nhập đầy đủ Số điện thoại/Email và Mật khẩu Viettel Post.",
                }, 400)

            login_status, login_parsed, login_err = _vtp_http_json(
                "POST",
                f"{_VTP_API_BASE}/user/Login",
                payload={"USERNAME": provided_username, "PASSWORD": provided_password},
                timeout=12,
            )
            try:
                login_api_status = int(login_parsed.get("status") or 200) if isinstance(login_parsed, dict) else 0
            except (TypeError, ValueError):
                login_api_status = 0
            login_data = login_parsed.get("data") if isinstance(login_parsed, dict) and isinstance(login_parsed.get("data"), dict) else {}
            short_token = str(login_data.get("token") or "").strip()
            if (
                login_status != 200
                or not isinstance(login_parsed, dict)
                or login_parsed.get("error") is True
                or login_api_status != 200
                or not short_token
            ):
                raw_msg = str((login_parsed.get("message") if isinstance(login_parsed, dict) else "") or login_err or "").strip()
                return json_response({
                    "ok": False,
                    "error": "VTP_LOGIN_FAILED",
                    "message": raw_msg or "Đăng nhập Viettel Post thất bại. Vui lòng kiểm tra lại tài khoản và mật khẩu.",
                }, 400)

            oc_status, oc_parsed, oc_err = _vtp_http_json(
                "POST",
                f"{_VTP_API_BASE}/user/ownerconnect",
                token=short_token,
                payload={"USERNAME": provided_username, "PASSWORD": provided_password},
                timeout=12,
            )
            try:
                oc_api_status = int(oc_parsed.get("status") or 200) if isinstance(oc_parsed, dict) else 0
            except (TypeError, ValueError):
                oc_api_status = 0
            oc_data = oc_parsed.get("data") if isinstance(oc_parsed, dict) and isinstance(oc_parsed.get("data"), dict) else {}
            partner_token = str(oc_data.get("token") or "").strip()
            if (
                oc_status != 200
                or not isinstance(oc_parsed, dict)
                or oc_parsed.get("error") is True
                or oc_api_status != 200
                or not partner_token
            ):
                # Fallback to short_token from /user/Login if ownerconnect is not enabled on account
                ok_short, short_stores, short_err = _vtp_fetch_pickup_stores(short_token)
                if ok_short:
                    effective_token = short_token
                    pickup_stores = short_stores
                    token_source = "login_session"
                else:
                    oc_msg = str((oc_parsed.get("message") if isinstance(oc_parsed, dict) else "") or oc_err or "").strip()
                    return json_response({
                        "ok": False,
                        "error": "VTP_OWNERCONNECT_FAILED",
                        "message": oc_msg or short_err or "Không thể cấp Token đối tác 1 năm từ Viettel Post.",
                    }, 400)
            else:
                ok_stores, fetched_stores, err_msg = _vtp_fetch_pickup_stores(partner_token)
                if not ok_stores:
                    return json_response({
                        "ok": False,
                        "error": "VTP_INVALID_TOKEN",
                        "message": err_msg or "Token Viettel Post không hợp lệ.",
                    }, 400)
                effective_token = partner_token
                pickup_stores = fetched_stores
                token_source = "ownerconnect"
        elif provided_token:
            ok_stores, fetched_stores, err_msg = _vtp_fetch_pickup_stores(provided_token)
            if not ok_stores:
                return json_response({
                    "ok": False,
                    "error": "VTP_INVALID_TOKEN",
                    "message": err_msg or "Token Viettel Post không hợp lệ.",
                }, 400)
            effective_token = provided_token
            pickup_stores = fetched_stores
            token_source = "manual"
        else:
            effective_token = str(existing_cfg.get("token") or "").strip()
            if not effective_token:
                return json_response({"ok": False, "error": "MISSING_VTP_TOKEN"}, 400)
            pickup_stores = existing_cfg.get("pickupStores") if isinstance(existing_cfg.get("pickupStores"), list) else []
            token_source = str(existing_cfg.get("tokenSource") or "manual")

        req_store_id = str(
            data.get("defaultPickupStoreId")
            if "defaultPickupStoreId" in data
            else (existing_cfg.get("defaultPickupStoreId") or "")
        ).strip()
        selected_store = next(
            (s for s in pickup_stores if str(s.get("groupaddressId") or "") == req_store_id),
            None,
        )
        if selected_store is None and not req_store_id and pickup_stores:
            selected_store = pickup_stores[0]
            req_store_id = str(selected_store.get("groupaddressId") or "")

        store_name = str(selected_store.get("name") or "") if selected_store else ""
        default_service = str(data.get("defaultServiceCode") or existing_cfg.get("defaultServiceCode") or "LCOD").strip().upper() or "LCOD"
        auto_sync_cod = bool(data["autoSyncCod"]) if "autoSyncCod" in data else bool(existing_cfg.get("autoSyncCod", True))
        webhook_secret = str(existing_cfg.get("webhookSecret") or "").strip() or secrets.token_urlsafe(24)
        token_masked = _vtp_mask_secret(effective_token)

        cfg_payload = {
            "workspaceId": ws_id,
            "ownerUid": _owner_uid,
            "token": effective_token,
            "tokenMasked": token_masked,
            "tokenSource": token_source,
            "pickupStores": pickup_stores,
            "defaultPickupStoreId": req_store_id,
            "defaultPickupStoreName": store_name,
            "defaultServiceCode": default_service,
            "autoSyncCod": auto_sync_cod,
            "webhookSecret": webhook_secret,
            "updatedBy": caller_uid,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }
        cfg_ref.set(cfg_payload, merge=True)
        ws_ref.set({
            "vtpConnected": True,
            "vtpDefaultService": default_service,
            "vtpPickupStoreName": store_name,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }, merge=True)

        return json_response({
            "ok": True,
            "connected": True,
            "tokenMasked": token_masked,
            "tokenSource": token_source,
            "defaultPickupStoreId": req_store_id,
            "defaultPickupStoreName": store_name,
            "defaultServiceCode": default_service,
            "pickupStores": pickup_stores,
            "autoSyncCod": auto_sync_cod,
            "webhookSecretMasked": _vtp_mask_secret(webhook_secret),
            "webhookUrl": _build_vtp_webhook_url(req, ws_id, webhook_secret),
        })

    elif path == "/vtp/stores" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("wsId") or "").strip()

        ws_ref, _ws_data, _owner_uid, _is_owner, err_resp = _verify_vtp_caller(
            db, caller_uid, ws_id, owner_only=False, caller_email=caller_email
        )
        if err_resp is not None:
            return err_resp

        cfg_ref = db.collection("vtp_configs").document(ws_id)
        cfg_doc = cfg_ref.get()
        cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
        token = str(cfg.get("token") or "").strip()
        if not token:
            return json_response({"ok": False, "error": "VTP_NOT_CONFIGURED"}, 400)

        ok_stores, stores, err_msg = _vtp_fetch_pickup_stores(token)
        if not ok_stores:
            return json_response({
                "ok": False,
                "error": "VTP_FETCH_STORES_FAILED",
                "message": err_msg or "Không thể tải danh sách kho Viettel Post.",
            }, 502)

        cfg_ref.set({
            "pickupStores": stores,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }, merge=True)
        return json_response({"ok": True, "pickupStores": stores})

    elif path == "/vtp/push-order" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("wsId") or "").strip()
        order_id = str(data.get("orderId") or "").strip()

        ws_ref, ws_data, _owner_uid, _is_owner, err_resp = _verify_vtp_caller(
            db, caller_uid, ws_id, owner_only=False, caller_email=caller_email
        )
        if err_resp is not None:
            return err_resp
        if not order_id:
            return json_response({"ok": False, "error": "MISSING_ORDER_ID"}, 400)

        # Pre-flight validation BEFORE acquiring Firestore pushing lock
        cfg_doc = db.collection("vtp_configs").document(ws_id).get()
        cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
        vtp_token = str(cfg.get("token") or "").strip()
        if not cfg_doc.exists or not vtp_token:
            return json_response({
                "ok": False,
                "error": "VTP_NOT_CONFIGURED",
                "message": "Chưa kết nối tài khoản Viettel Post.",
            }, 400)

        pickup_stores = cfg.get("pickupStores") if isinstance(cfg.get("pickupStores"), list) else []
        req_store_id = str(data.get("groupaddressId") or cfg.get("defaultPickupStoreId") or "").strip()
        selected_store = next(
            (s for s in pickup_stores if str(s.get("groupaddressId") or "") == req_store_id),
            None,
        )
        if selected_store is None:
            return json_response({
                "ok": False,
                "error": "VTP_MISSING_PICKUP_STORE",
                "message": "Chưa chọn kho lấy hàng Viettel Post.",
            }, 400)

        order_ref = ws_ref.collection("orders").document(order_id)
        pre_order_doc = order_ref.get()
        if not pre_order_doc.exists:
            return json_response({"ok": False, "error": "ORDER_NOT_FOUND"}, 404)
        pre_order = pre_order_doc.to_dict() or {}

        customer_name = str(pre_order.get("customerName") or data.get("customerName") or "").strip()
        customer_phone = str(pre_order.get("customerPhone") or data.get("customerPhone") or "").strip()
        shipping_address = str(pre_order.get("shippingAddress") or data.get("shippingAddress") or "").strip()
        raw_weight = data.get("weightGram") if data.get("weightGram") is not None else pre_order.get("weightGram")
        try:
            weight_gram = int(round(float(raw_weight or 0)))
        except (TypeError, ValueError):
            weight_gram = 0
        if weight_gram <= 0 and isinstance(pre_order.get("items"), list):
            computed_w = 0.0
            for it in pre_order["items"]:
                if isinstance(it, dict):
                    try:
                        iw = float(it.get("weightGram") or 0)
                        iq = max(1, int(round(float(it.get("qty") or 1))))
                        if iw > 0:
                            computed_w += iw * iq
                    except (TypeError, ValueError):
                        pass
            weight_gram = int(round(computed_w))

        missing_fields = []
        if not customer_name:
            missing_fields.append("customerName")
        if not customer_phone:
            missing_fields.append("customerPhone")
        if not shipping_address:
            missing_fields.append("shippingAddress")
        if weight_gram <= 0:
            missing_fields.append("weightGram")
        if missing_fields:
            return json_response({
                "ok": False,
                "error": "VTP_INVALID_ORDER_FIELDS",
                "missingFields": missing_fields,
                "message": f"Thiếu hoặc sai thông tin giao hàng: {', '.join(missing_fields)}",
            }, 400)

        # Layer 2: Atomic Firestore transaction lock
        now_utc = datetime.now(timezone.utc)
        transaction = db.transaction()

        @firestore.transactional
        def _acquire_push_lock(tx):
            snap = order_ref.get(transaction=tx)
            if not snap.exists:
                return "NOT_FOUND", None, ""
            cur = snap.to_dict() or {}
            existing_tracking = str(cur.get("trackingCode") or "").strip()
            push_st = str(cur.get("carrierPushStatus") or "").strip().lower()
            lock_dt = parse_to_utc_datetime(cur.get("carrierPushLockAt"))
            lock_fresh = (
                push_st == "pushing"
                and lock_dt is not None
                and (now_utc - lock_dt).total_seconds() < 120
            )
            if existing_tracking or push_st == "pushed" or lock_fresh:
                return "CONFLICT", cur, existing_tracking
            next_attempt = int(cur.get("carrierPushAttempt") or 0) + 1
            tx.update(order_ref, {
                "carrierPushStatus": "pushing",
                "carrierPushLockAt": now_utc,
                "carrierPushAttempt": next_attempt,
                "carrierPushError": "",
                "updatedAt": firestore.SERVER_TIMESTAMP,
            })
            return "LOCKED", {**cur, "carrierPushAttempt": next_attempt}, ""

        lock_state, cur_order, conflict_tracking = _acquire_push_lock(transaction)
        if lock_state == "NOT_FOUND":
            return json_response({"ok": False, "error": "ORDER_NOT_FOUND"}, 404)
        if lock_state == "CONFLICT":
            return json_response({
                "ok": False,
                "error": "ORDER_ALREADY_PUSHED",
                "trackingCode": conflict_tracking,
            }, 409)

        service_code = str(
            data.get("serviceCode") or cur_order.get("carrierServiceCode") or cfg.get("defaultServiceCode") or "LCOD"
        ).strip().upper() or "LCOD"
        order_items = cur_order.get("items") if isinstance(cur_order.get("items"), list) else []
        product_name = ", ".join([
            str(it.get("name") or "").strip()
            for it in order_items
            if isinstance(it, dict) and str(it.get("name") or "").strip()
        ])[:200] or "Hàng hóa"
        product_qty = sum([
            max(1, int(round(float(it.get("qty") or 1))))
            for it in order_items
            if isinstance(it, dict)
        ]) or 1
        product_price = max(0, int(round(float(cur_order.get("total") or cur_order.get("subtotal") or 0))))

        is_cod = str(cur_order.get("paymentMethod") or "").strip().lower() == "cod"
        if is_cod:
            raw_cod = float(cur_order.get("codAmount") or 0)
            money_collection = max(0, int(round(raw_cod if raw_cod > 0 else float(cur_order.get("total") or 0))))
        else:
            money_collection = 0

        raw_order_payment = data.get("orderPayment")
        if raw_order_payment in (1, 2, 3, "1", "2", "3"):
            order_payment = int(raw_order_payment)
        elif not is_cod:
            order_payment = 1
        elif str(data.get("feePayer") or "").strip().lower() == "receiver":
            order_payment = 2
        else:
            order_payment = 3

        gid_raw = str(selected_store.get("groupaddressId") or "").strip()
        gid_val = int(gid_raw) if gid_raw.isdigit() else gid_raw
        length_cm, width_cm, height_cm = _resolve_shipping_dimensions(data, cur_order, default_cm=0)

        vtp_payload = {
            "ORDER_NUMBER": order_id,
            "GROUPADDRESS_ID": gid_val,
            "SENDER_FULLNAME": selected_store.get("name") or ws_data.get("shopName") or "Cửa hàng",
            "SENDER_PHONE": selected_store.get("phone") or ws_data.get("shopPhone") or ws_data.get("phone") or "",
            "SENDER_ADDRESS": selected_store.get("address") or ws_data.get("shopAddress") or ws_data.get("address") or "",
            "RECEIVER_FULLNAME": customer_name,
            "RECEIVER_PHONE": customer_phone,
            "RECEIVER_ADDRESS": shipping_address,
            "PRODUCT_NAME": product_name,
            "PRODUCT_QUANTITY": product_qty,
            "PRODUCT_WEIGHT": weight_gram,
            "PRODUCT_PRICE": product_price,
            "PRODUCT_TYPE": "HH",
            "MONEY_COLLECTION": money_collection,
            "ORDER_PAYMENT": order_payment,
            "ORDER_SERVICE": service_code,
            "ORDER_NOTE": str(cur_order.get("note") or data.get("note") or "").strip()[:500],
        }
        if length_cm > 0:
            vtp_payload["PRODUCT_LENGTH"] = length_cm
        if width_cm > 0:
            vtp_payload["PRODUCT_WIDTH"] = width_cm
        if height_cm > 0:
            vtp_payload["PRODUCT_HEIGHT"] = height_cm

        try:
            http_status, resp_json, err_msg = _vtp_http_json(
                "POST",
                f"{_VTP_API_BASE}/order/createOrder",
                token=vtp_token,
                payload=vtp_payload,
                timeout=15,
            )
            vtp_data = resp_json.get("data") if isinstance(resp_json, dict) and isinstance(resp_json.get("data"), dict) else {}
            vtp_ok = (
                http_status == 200
                and isinstance(resp_json, dict)
                and resp_json.get("error") is not True
                and int(resp_json.get("status") or 200) == 200
                and bool(str(vtp_data.get("ORDER_NUMBER") or "").strip())
            )
            if not vtp_ok:
                fail_msg = str(
                    (resp_json.get("message") if isinstance(resp_json, dict) else "")
                    or err_msg
                    or f"VTP createOrder failed (HTTP {http_status})"
                )[:300]
                order_ref.update({
                    "carrierPushStatus": "failed",
                    "carrierPushError": fail_msg,
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                })
                return json_response({
                    "ok": False,
                    "error": "VTP_PUSH_FAILED",
                    "message": fail_msg,
                }, 502)

            tracking_code = str(vtp_data["ORDER_NUMBER"]).strip()
            carrier_fee = int(round(float(vtp_data.get("MONEY_TOTAL") or 0)))
            vtp_update_doc = {
                "trackingCode": tracking_code,
                "carrier": "Viettel Post",
                "carrierProvider": "viettelpost",
                "carrierPushStatus": "pushed",
                "carrierServiceCode": service_code,
                "carrierStatus": "Chờ lấy hàng",
                "carrierStatusCode": 100,
                "shippingStatus": "new",
                "carrierFee": carrier_fee,
                "weightGram": weight_gram,
                "carrierPushError": "",
                "carrierSyncedAt": firestore.SERVER_TIMESTAMP,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }
            if length_cm > 0:
                vtp_update_doc["lengthCm"] = length_cm
            if width_cm > 0:
                vtp_update_doc["widthCm"] = width_cm
            if height_cm > 0:
                vtp_update_doc["heightCm"] = height_cm
            order_ref.update(vtp_update_doc)
            return json_response({
                "ok": True,
                "orderId": order_id,
                "trackingCode": tracking_code,
                "carrierFee": carrier_fee,
                "serviceCode": service_code,
            })
        except Exception as exc:
            err_text = str(exc)[:300]
            order_ref.update({
                "carrierPushStatus": "failed",
                "carrierPushError": err_text,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            })
            return json_response({
                "ok": False,
                "error": "VTP_PUSH_FAILED",
                "message": err_text,
            }, 502)

    elif path == "/vtp/sync-orders" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("wsId") or "").strip()

        ws_ref, _ws_data, _owner_uid, _is_owner, err_resp = _verify_vtp_caller(
            db, caller_uid, ws_id, owner_only=False, caller_email=caller_email
        )
        if err_resp is not None:
            return err_resp

        cfg_doc = db.collection("vtp_configs").document(ws_id).get()
        cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
        vtp_token = str(cfg.get("token") or "").strip()
        if not cfg_doc.exists or not vtp_token:
            return json_response({"ok": False, "error": "VTP_NOT_CONFIGURED"}, 400)

        auto_sync_cod = bool(cfg.get("autoSyncCod", True))
        requested_ids = data.get("orderIds") if isinstance(data.get("orderIds"), list) else []
        target_orders = []
        if requested_ids:
            for oid in requested_ids[:30]:
                clean_oid = str(oid or "").strip()
                if not clean_oid:
                    continue
                odoc = ws_ref.collection("orders").document(clean_oid).get()
                if odoc.exists:
                    odata = odoc.to_dict() or {}
                    if str(odata.get("trackingCode") or "").strip():
                        target_orders.append((odoc.reference, odata))
        else:
            for odoc in ws_ref.collection("orders").where("carrierProvider", "==", "viettelpost").stream():
                odata = odoc.to_dict() or {}
                if (
                    str(odata.get("trackingCode") or "").strip()
                    and str(odata.get("shippingStatus") or "").strip().lower() not in ("completed", "cancelled", "returned")
                ):
                    target_orders.append((odoc.reference, odata))
                    if len(target_orders) >= 30:
                        break

        results = []
        errors = []
        for order_ref, odata in target_orders:
            tracking = str(odata.get("trackingCode") or "").strip()
            http_status, resp_json, err_msg = _vtp_http_json(
                "POST",
                f"{_VTP_API_BASE}/order/getOrderInfoByCode",
                token=vtp_token,
                payload={"ORDER_NUMBER": tracking},
                timeout=12,
            )
            if http_status != 200 or not isinstance(resp_json, dict) or resp_json.get("error") is True:
                errors.append({"orderId": order_ref.id, "trackingCode": tracking, "error": err_msg or resp_json.get("message") or "SYNC_FAILED"})
                continue
            raw_data = resp_json.get("data")
            info = raw_data[0] if isinstance(raw_data, list) and raw_data else (raw_data if isinstance(raw_data, dict) else {})
            if not info or info.get("ORDER_STATUS") is None:
                errors.append({"orderId": order_ref.id, "trackingCode": tracking, "error": "MISSING_ORDER_STATUS"})
                continue
            try:
                vtp_code = int(info.get("ORDER_STATUS"))
            except (TypeError, ValueError):
                errors.append({"orderId": order_ref.id, "trackingCode": tracking, "error": "INVALID_ORDER_STATUS"})
                continue
            vtp_name = str(info.get("ORDER_STATUS_NAME") or info.get("STATUS_NAME") or "").strip()
            tr_res = _apply_vtp_status_transition(
                db,
                ws_id,
                order_ref,
                vtp_code,
                vtp_name,
                auto_sync_cod=auto_sync_cod,
                tracking_code_hint=tracking,
            )
            results.append(tr_res)

        return json_response({
            "ok": True,
            "synced": len(results),
            "results": results,
            "errors": errors,
        })

    elif path == "/vtp/webhook" and method == "POST":
        req_args = getattr(req, "args", None) or {}
        payload = req.get_json(silent=True) or {}
        ws_id = str(req_args.get("wsId") or payload.get("wsId") or "").strip()
        if not ws_id:
            return json_response({"ok": False, "error": "MISSING_WORKSPACE_ID"}, 400)

        cfg_doc = db.collection("vtp_configs").document(ws_id).get()
        if not cfg_doc.exists:
            return json_response({"ok": False, "error": "UNAUTHORIZED_WEBHOOK"}, 401)
        cfg = cfg_doc.to_dict() or {}
        expected_secret = str(cfg.get("webhookSecret") or "").strip()
        provided_secret = str(
            req.headers.get("X-VTP-Secret")
            or req_args.get("secret")
            or payload.get("TOKEN")
            or ""
        ).strip()
        if not expected_secret or not provided_secret or not hmac.compare_digest(provided_secret, expected_secret):
            return json_response({"ok": False, "error": "UNAUTHORIZED_WEBHOOK"}, 401)

        vtp_data = payload.get("DATA") if isinstance(payload.get("DATA"), dict) else payload
        order_ref_id = str(vtp_data.get("ORDER_REFERENCE") or vtp_data.get("ORDER_ID") or "").strip()
        tracking_code = str(vtp_data.get("ORDER_NUMBER") or vtp_data.get("TRACKING_CODE") or "").strip()
        raw_status = vtp_data.get("ORDER_STATUS")
        if raw_status is None:
            return json_response({"ok": False, "error": "INVALID_VTP_STATUS"}, 400)
        try:
            vtp_status_code = int(raw_status)
        except (TypeError, ValueError):
            return json_response({"ok": False, "error": "INVALID_VTP_STATUS"}, 400)
        status_name = str(vtp_data.get("STATUS_NAME") or vtp_data.get("ORDER_STATUS_NAME") or "").strip()

        ws_ref = db.collection("webapp_workspaces").document(ws_id)
        target_order_ref = None
        if order_ref_id:
            cand_ref = ws_ref.collection("orders").document(order_ref_id)
            if cand_ref.get().exists:
                target_order_ref = cand_ref
        if target_order_ref is None and tracking_code:
            matches = list(ws_ref.collection("orders").where("trackingCode", "==", tracking_code).limit(1).stream())
            if matches:
                target_order_ref = matches[0].reference
        if target_order_ref is None:
            return json_response({"ok": False, "error": "ORDER_NOT_FOUND"}, 404)

        res = _apply_vtp_status_transition(
            db,
            ws_id,
            target_order_ref,
            vtp_status_code,
            status_name,
            auto_sync_cod=bool(cfg.get("autoSyncCod", True)),
            tracking_code_hint=tracking_code,
        )
        return json_response(res)

    elif path == "/ghn/config" and method in ("GET", "POST", "DELETE"):
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        req_args = getattr(req, "args", None) or {}
        data = req.get_json(silent=True) or {} if method in ("POST", "DELETE") else {}
        ws_id = str(req_args.get("wsId") or data.get("wsId") or "").strip()

        ws_ref, ws_data, _owner_uid, is_owner, err_resp = _verify_vtp_caller(
            db,
            caller_uid,
            ws_id,
            owner_only=(method in ("POST", "DELETE")),
            caller_email=caller_email,
        )
        if err_resp is not None:
            return err_resp

        cfg_ref = db.collection("ghn_configs").document(ws_id)

        if method == "GET":
            cfg_doc = cfg_ref.get()
            cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
            raw_token = str(cfg.get("token") or "").strip()
            connected = bool(cfg_doc.exists and raw_token)
            resp = {
                "ok": True,
                "connected": connected,
                "tokenMasked": cfg.get("tokenMasked") or _vtp_mask_secret(raw_token),
                "shopId": str(cfg.get("shopId") or ""),
                "shopName": str(cfg.get("shopName") or ""),
                "shops": cfg.get("shops") if isinstance(cfg.get("shops"), list) else [],
                "defaultServiceTypeId": int(cfg.get("defaultServiceTypeId") or 2),
                "defaultRequiredNote": str(cfg.get("defaultRequiredNote") or "CHOXEMHANGKHONGTHU"),
                "autoSyncCod": bool(cfg.get("autoSyncCod", True)),
                "webhookSecretMasked": _vtp_mask_secret(cfg.get("webhookSecret") or ""),
            }
            if is_owner and connected and cfg.get("webhookSecret"):
                resp["webhookUrl"] = _build_carrier_webhook_url(req, "ghn", ws_id, str(cfg.get("webhookSecret") or ""))
            return json_response(resp)

        if method == "DELETE":
            cfg_ref.delete()
            ws_ref.set({
                "ghnConnected": False,
                "ghnShopId": firestore.DELETE_FIELD,
                "ghnShopName": firestore.DELETE_FIELD,
                "ghnServiceTypeId": firestore.DELETE_FIELD,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }, merge=True)
            return json_response({"ok": True, "connected": False})

        # POST /ghn/config (owner only)
        existing_doc = cfg_ref.get()
        existing_cfg = existing_doc.to_dict() if existing_doc.exists else {}
        provided_token = str(data.get("token") or "").strip()
        if provided_token:
            ok_shops, fetched_shops, err_msg = _ghn_fetch_shops(provided_token)
            if not ok_shops:
                return json_response({
                    "ok": False,
                    "error": "GHN_INVALID_TOKEN",
                    "message": err_msg or "Token GHN không hợp lệ.",
                }, 400)
            effective_token = provided_token
            shops = fetched_shops
        else:
            effective_token = str(existing_cfg.get("token") or "").strip()
            if not effective_token:
                return json_response({"ok": False, "error": "MISSING_GHN_TOKEN"}, 400)
            shops = existing_cfg.get("shops") if isinstance(existing_cfg.get("shops"), list) else []

        req_shop_id = str(
            data.get("shopId")
            if "shopId" in data
            else (existing_cfg.get("shopId") or "")
        ).strip()
        selected_shop = next(
            (s for s in shops if str(s.get("shopId") or "") == req_shop_id),
            None,
        )
        if selected_shop is None and not req_shop_id and shops:
            selected_shop = shops[0]
            req_shop_id = str(selected_shop.get("shopId") or "")

        shop_name = str(selected_shop.get("name") or "") if selected_shop else str(existing_cfg.get("shopName") or "")
        try:
            service_type_id = int(data.get("defaultServiceTypeId") or existing_cfg.get("defaultServiceTypeId") or 2)
        except (TypeError, ValueError):
            service_type_id = 2
        if service_type_id not in (2, 5):
            service_type_id = 2
        req_note = str(data.get("defaultRequiredNote") or existing_cfg.get("defaultRequiredNote") or "CHOXEMHANGKHONGTHU").strip().upper()
        if req_note not in ("KHONGCHOXEMHANG", "CHOXEMHANGKHONGTHU", "CHOTHUHANG"):
            req_note = "CHOXEMHANGKHONGTHU"
        auto_sync_cod = bool(data["autoSyncCod"]) if "autoSyncCod" in data else bool(existing_cfg.get("autoSyncCod", True))
        webhook_secret = str(existing_cfg.get("webhookSecret") or "").strip() or secrets.token_urlsafe(24)
        token_masked = _vtp_mask_secret(effective_token)

        cfg_payload = {
            "workspaceId": ws_id,
            "ownerUid": _owner_uid,
            "token": effective_token,
            "tokenMasked": token_masked,
            "shops": shops,
            "shopId": req_shop_id,
            "shopName": shop_name,
            "defaultServiceTypeId": service_type_id,
            "defaultRequiredNote": req_note,
            "autoSyncCod": auto_sync_cod,
            "webhookSecret": webhook_secret,
            "updatedBy": caller_uid,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }
        cfg_ref.set(cfg_payload, merge=True)
        ws_ref.set({
            "ghnConnected": True,
            "ghnShopId": req_shop_id,
            "ghnShopName": shop_name,
            "ghnServiceTypeId": service_type_id,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }, merge=True)

        return json_response({
            "ok": True,
            "connected": True,
            "tokenMasked": token_masked,
            "shopId": req_shop_id,
            "shopName": shop_name,
            "shops": shops,
            "defaultServiceTypeId": service_type_id,
            "defaultRequiredNote": req_note,
            "autoSyncCod": auto_sync_cod,
            "webhookSecretMasked": _vtp_mask_secret(webhook_secret),
            "webhookUrl": _build_carrier_webhook_url(req, "ghn", ws_id, webhook_secret),
        })

    elif path == "/ghn/stores" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("wsId") or "").strip()

        _ws_ref, _ws_data, _owner_uid, _is_owner, err_resp = _verify_vtp_caller(
            db, caller_uid, ws_id, owner_only=False, caller_email=caller_email
        )
        if err_resp is not None:
            return err_resp

        cfg_ref = db.collection("ghn_configs").document(ws_id)
        cfg_doc = cfg_ref.get()
        cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
        token = str(cfg.get("token") or "").strip()
        if not token:
            return json_response({"ok": False, "error": "GHN_NOT_CONFIGURED"}, 400)

        ok_shops, shops, err_msg = _ghn_fetch_shops(token)
        if not ok_shops:
            return json_response({
                "ok": False,
                "error": "GHN_FETCH_STORES_FAILED",
                "message": err_msg or "Không thể tải danh sách cửa hàng GHN.",
            }, 502)

        cfg_ref.set({
            "shops": shops,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }, merge=True)
        return json_response({"ok": True, "shops": shops})

    elif path == "/ghn/push-order" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("wsId") or "").strip()
        order_id = str(data.get("orderId") or "").strip()

        ws_ref, _ws_data, _owner_uid, _is_owner, err_resp = _verify_vtp_caller(
            db, caller_uid, ws_id, owner_only=False, caller_email=caller_email
        )
        if err_resp is not None:
            return err_resp
        if not order_id:
            return json_response({"ok": False, "error": "MISSING_ORDER_ID"}, 400)

        cfg_doc = db.collection("ghn_configs").document(ws_id).get()
        cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
        ghn_token = str(cfg.get("token") or "").strip()
        if not cfg_doc.exists or not ghn_token:
            return json_response({
                "ok": False,
                "error": "GHN_NOT_CONFIGURED",
                "message": "Chưa kết nối tài khoản Giao Hàng Nhanh (GHN).",
            }, 400)

        req_shop_id = str(data.get("shopId") or cfg.get("shopId") or "").strip()
        if not req_shop_id:
            return json_response({
                "ok": False,
                "error": "GHN_MISSING_SHOP",
                "message": "Chưa chọn ShopId GHN.",
            }, 400)

        order_ref = ws_ref.collection("orders").document(order_id)
        pre_order_doc = order_ref.get()
        if not pre_order_doc.exists:
            return json_response({"ok": False, "error": "ORDER_NOT_FOUND"}, 404)
        pre_order = pre_order_doc.to_dict() or {}

        customer_name = str(pre_order.get("customerName") or data.get("customerName") or "").strip()
        customer_phone = str(pre_order.get("customerPhone") or data.get("customerPhone") or "").strip()
        shipping_address = str(pre_order.get("shippingAddress") or data.get("shippingAddress") or "").strip()
        raw_weight = data.get("weightGram") if data.get("weightGram") is not None else pre_order.get("weightGram")
        try:
            weight_gram = int(round(float(raw_weight or 0)))
        except (TypeError, ValueError):
            weight_gram = 0
        if weight_gram <= 0 and isinstance(pre_order.get("items"), list):
            computed_w = 0.0
            for it in pre_order["items"]:
                if isinstance(it, dict):
                    try:
                        iw = float(it.get("weightGram") or 0)
                        iq = max(1, int(round(float(it.get("qty") or 1))))
                        if iw > 0:
                            computed_w += iw * iq
                    except (TypeError, ValueError):
                        pass
            weight_gram = int(round(computed_w))

        missing_fields = []
        if not customer_name:
            missing_fields.append("customerName")
        if not customer_phone:
            missing_fields.append("customerPhone")
        if not shipping_address:
            missing_fields.append("shippingAddress")
        if weight_gram <= 0:
            missing_fields.append("weightGram")
        if missing_fields:
            return json_response({
                "ok": False,
                "error": "GHN_INVALID_ORDER_FIELDS",
                "missingFields": missing_fields,
                "message": f"Thiếu hoặc sai thông tin giao hàng: {', '.join(missing_fields)}",
            }, 400)

        # Resolve GHN destination BEFORE locking order transaction
        to_district_id, to_ward_code, addr_err = _ghn_resolve_destination(ghn_token, pre_order, data)
        if not to_district_id or not to_ward_code:
            return json_response({
                "ok": False,
                "error": "GHN_ADDRESS_UNRESOLVED",
                "message": addr_err or "Không xác định được Quận/Huyện & Phường/Xã GHN.",
            }, 400)

        # Atomic Firestore transaction lock
        now_utc = datetime.now(timezone.utc)
        transaction = db.transaction()

        @firestore.transactional
        def _acquire_ghn_lock(tx):
            snap = order_ref.get(transaction=tx)
            if not snap.exists:
                return "NOT_FOUND", None, ""
            cur = snap.to_dict() or {}
            existing_tracking = str(cur.get("trackingCode") or "").strip()
            push_st = str(cur.get("carrierPushStatus") or "").strip().lower()
            lock_dt = parse_to_utc_datetime(cur.get("carrierPushLockAt"))
            lock_fresh = (
                push_st == "pushing"
                and lock_dt is not None
                and (now_utc - lock_dt).total_seconds() < 120
            )
            if existing_tracking or push_st == "pushed" or lock_fresh:
                return "CONFLICT", cur, existing_tracking
            next_attempt = int(cur.get("carrierPushAttempt") or 0) + 1
            tx.update(order_ref, {
                "carrierPushStatus": "pushing",
                "carrierPushLockAt": now_utc,
                "carrierPushAttempt": next_attempt,
                "carrierPushError": "",
                "updatedAt": firestore.SERVER_TIMESTAMP,
            })
            return "LOCKED", {**cur, "carrierPushAttempt": next_attempt}, ""

        lock_state, cur_order, conflict_tracking = _acquire_ghn_lock(transaction)
        if lock_state == "NOT_FOUND":
            return json_response({"ok": False, "error": "ORDER_NOT_FOUND"}, 404)
        if lock_state == "CONFLICT":
            return json_response({
                "ok": False,
                "error": "ORDER_ALREADY_PUSHED",
                "trackingCode": conflict_tracking,
            }, 409)

        order_items = cur_order.get("items") if isinstance(cur_order.get("items"), list) else []
        product_price = max(0, int(round(float(cur_order.get("total") or cur_order.get("subtotal") or 0))))
        is_cod = str(cur_order.get("paymentMethod") or "").strip().lower() == "cod"
        if is_cod:
            raw_cod = float(cur_order.get("codAmount") or 0)
            cod_amount = max(0, int(round(raw_cod if raw_cod > 0 else float(cur_order.get("total") or 0))))
        else:
            cod_amount = 0

        fee_payer = str(data.get("feePayer") or cur_order.get("feePayer") or "sender").strip().lower()
        payment_type_id = 2 if fee_payer == "receiver" else 1
        required_note = str(data.get("requiredNote") or cfg.get("defaultRequiredNote") or "CHOXEMHANGKHONGTHU").strip().upper()
        if required_note not in ("KHONGCHOXEMHANG", "CHOXEMHANGKHONGTHU", "CHOTHUHANG"):
            required_note = "CHOXEMHANGKHONGTHU"
        try:
            service_type_id = int(data.get("serviceTypeId") or cfg.get("defaultServiceTypeId") or 2)
        except (TypeError, ValueError):
            service_type_id = 2
        if service_type_id not in (2, 5):
            service_type_id = 2

        ghn_items = []
        for it in order_items:
            if not isinstance(it, dict):
                continue
            iname = str(it.get("name") or "").strip()[:120] or "Hàng hóa"
            iqty = max(1, int(round(float(it.get("qty") or 1))))
            iw = int(round(float(it.get("weightGram") or 0)))
            ghn_items.append({
                "name": iname,
                "quantity": iqty,
                "weight": max(1, iw) if iw > 0 else max(1, int(round(weight_gram / max(1, len(order_items))))),
            })
        if not ghn_items:
            ghn_items = [{"name": "Hàng hóa", "quantity": 1, "weight": weight_gram}]

        length_cm, width_cm, height_cm = _resolve_shipping_dimensions(data, cur_order, default_cm=10)
        ghn_payload = {
            "payment_type_id": payment_type_id,
            "required_note": required_note,
            "client_order_code": order_id,
            "to_name": customer_name,
            "to_phone": customer_phone,
            "to_address": shipping_address,
            "to_ward_code": str(to_ward_code),
            "to_district_id": int(to_district_id),
            "cod_amount": cod_amount,
            "weight": weight_gram,
            "length": length_cm,
            "width": width_cm,
            "height": height_cm,
            "insurance_value": min(5000000, product_price),
            "service_type_id": service_type_id,
            "note": str(cur_order.get("note") or data.get("note") or "").strip()[:500],
            "items": ghn_items,
        }

        try:
            http_status, resp_json, err_msg = _carrier_http_json(
                "POST",
                f"{_GHN_API_BASE}/v2/shipping-order/create",
                headers={"Token": ghn_token, "ShopId": req_shop_id},
                payload=ghn_payload,
                timeout=15,
            )
            ghn_data = resp_json.get("data") if isinstance(resp_json, dict) and isinstance(resp_json.get("data"), dict) else {}
            ghn_ok = (
                http_status == 200
                and isinstance(resp_json, dict)
                and int(resp_json.get("code") or 0) == 200
                and bool(str(ghn_data.get("order_code") or "").strip())
            )
            if not ghn_ok:
                fail_msg = str(
                    (resp_json.get("message") if isinstance(resp_json, dict) else "")
                    or err_msg
                    or f"GHN create order failed (HTTP {http_status})"
                )[:300]
                order_ref.update({
                    "carrierPushStatus": "failed",
                    "carrierPushError": fail_msg,
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                })
                return json_response({
                    "ok": False,
                    "error": "GHN_PUSH_FAILED",
                    "message": fail_msg,
                }, 502)

            tracking_code = str(ghn_data["order_code"]).strip()
            carrier_fee = int(round(float(ghn_data.get("total_fee") or 0)))
            order_ref.update({
                "trackingCode": tracking_code,
                "carrier": "GHN",
                "carrierProvider": "ghn",
                "carrierPushStatus": "pushed",
                "carrierServiceCode": str(service_type_id),
                "carrierStatus": "Chờ lấy hàng",
                "carrierStatusCode": "ready_to_pick",
                "shippingStatus": "new",
                "carrierFee": carrier_fee,
                "weightGram": weight_gram,
                "lengthCm": length_cm,
                "widthCm": width_cm,
                "heightCm": height_cm,
                "carrierPushError": "",
                "carrierSyncedAt": firestore.SERVER_TIMESTAMP,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            })
            return json_response({
                "ok": True,
                "orderId": order_id,
                "trackingCode": tracking_code,
                "carrierFee": carrier_fee,
                "serviceTypeId": service_type_id,
            })
        except Exception as exc:
            err_text = str(exc)[:300]
            order_ref.update({
                "carrierPushStatus": "failed",
                "carrierPushError": err_text,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            })
            return json_response({
                "ok": False,
                "error": "GHN_PUSH_FAILED",
                "message": err_text,
            }, 502)

    elif path == "/ghn/sync-orders" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("wsId") or "").strip()

        ws_ref, _ws_data, _owner_uid, _is_owner, err_resp = _verify_vtp_caller(
            db, caller_uid, ws_id, owner_only=False, caller_email=caller_email
        )
        if err_resp is not None:
            return err_resp

        cfg_doc = db.collection("ghn_configs").document(ws_id).get()
        cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
        ghn_token = str(cfg.get("token") or "").strip()
        if not cfg_doc.exists or not ghn_token:
            return json_response({"ok": False, "error": "GHN_NOT_CONFIGURED"}, 400)

        shop_id = str(cfg.get("shopId") or "").strip()
        auto_sync_cod = bool(cfg.get("autoSyncCod", True))
        requested_ids = data.get("orderIds") if isinstance(data.get("orderIds"), list) else []
        target_orders = []
        if requested_ids:
            for oid in requested_ids[:30]:
                clean_oid = str(oid or "").strip()
                if not clean_oid:
                    continue
                odoc = ws_ref.collection("orders").document(clean_oid).get()
                if odoc.exists:
                    odata = odoc.to_dict() or {}
                    if str(odata.get("trackingCode") or "").strip():
                        target_orders.append((odoc.reference, odata))
        else:
            for odoc in ws_ref.collection("orders").where("carrierProvider", "==", "ghn").stream():
                odata = odoc.to_dict() or {}
                if (
                    str(odata.get("trackingCode") or "").strip()
                    and str(odata.get("shippingStatus") or "").strip().lower() not in ("completed", "cancelled", "returned")
                ):
                    target_orders.append((odoc.reference, odata))
                    if len(target_orders) >= 30:
                        break

        results = []
        errors = []
        for order_ref, odata in target_orders:
            tracking = str(odata.get("trackingCode") or "").strip()
            req_headers = {"Token": ghn_token}
            if shop_id:
                req_headers["ShopId"] = shop_id
            http_status, resp_json, err_msg = _carrier_http_json(
                "POST",
                f"{_GHN_API_BASE}/v2/shipping-order/detail",
                headers=req_headers,
                payload={"order_code": tracking},
                timeout=12,
            )
            if http_status != 200 or not isinstance(resp_json, dict) or int(resp_json.get("code") or 0) != 200:
                errors.append({"orderId": order_ref.id, "trackingCode": tracking, "error": err_msg or (resp_json.get("message") if isinstance(resp_json, dict) else "") or "SYNC_FAILED"})
                continue
            info = resp_json.get("data") if isinstance(resp_json.get("data"), dict) else {}
            raw_status = str(info.get("status") or info.get("Status") or "").strip().lower()
            if not raw_status:
                errors.append({"orderId": order_ref.id, "trackingCode": tracking, "error": "MISSING_GHN_STATUS"})
                continue
            next_ship, default_label = _map_ghn_status(raw_status)
            tr_res = _apply_carrier_status_transition(
                db,
                ws_id,
                order_ref,
                "GHN",
                raw_status,
                str(info.get("status_name") or default_label or raw_status).strip(),
                next_ship,
                is_delivered_for_cod=(raw_status == "delivered"),
                cashbook_prefix="GHN",
                auto_sync_cod=auto_sync_cod,
                tracking_code_hint=tracking,
            )
            results.append(tr_res)

        return json_response({
            "ok": True,
            "synced": len(results),
            "results": results,
            "errors": errors,
        })

    elif path == "/ghn/webhook" and method == "POST":
        req_args = getattr(req, "args", None) or {}
        payload = req.get_json(silent=True) or {}
        ws_id = str(req_args.get("wsId") or payload.get("wsId") or "").strip()
        if not ws_id:
            return json_response({"ok": False, "error": "MISSING_WORKSPACE_ID"}, 400)

        cfg_doc = db.collection("ghn_configs").document(ws_id).get()
        if not cfg_doc.exists:
            return json_response({"ok": False, "error": "UNAUTHORIZED_WEBHOOK"}, 401)
        cfg = cfg_doc.to_dict() or {}
        expected_secret = str(cfg.get("webhookSecret") or "").strip()
        provided_secret = str(
            req.headers.get("X-GHN-Secret")
            or req_args.get("secret")
            or ""
        ).strip()
        if not expected_secret or not provided_secret or not hmac.compare_digest(provided_secret, expected_secret):
            return json_response({"ok": False, "error": "UNAUTHORIZED_WEBHOOK"}, 401)

        order_ref_id = str(payload.get("ClientOrderCode") or payload.get("client_order_code") or "").strip()
        tracking_code = str(payload.get("OrderCode") or payload.get("order_code") or "").strip()
        raw_status = str(payload.get("Status") or payload.get("status") or "").strip().lower()
        if not raw_status:
            return json_response({"ok": False, "error": "INVALID_GHN_STATUS"}, 400)

        ws_ref = db.collection("webapp_workspaces").document(ws_id)
        target_order_ref = None
        if order_ref_id:
            cand_ref = ws_ref.collection("orders").document(order_ref_id)
            if cand_ref.get().exists:
                target_order_ref = cand_ref
        if target_order_ref is None and tracking_code:
            matches = list(ws_ref.collection("orders").where("trackingCode", "==", tracking_code).limit(1).stream())
            if matches:
                target_order_ref = matches[0].reference
        if target_order_ref is None:
            return json_response({"ok": False, "error": "ORDER_NOT_FOUND"}, 404)

        next_ship, default_label = _map_ghn_status(raw_status)
        status_name = str(payload.get("Description") or payload.get("Reason") or default_label or raw_status).strip()
        res = _apply_carrier_status_transition(
            db,
            ws_id,
            target_order_ref,
            "GHN",
            raw_status,
            status_name,
            next_ship,
            is_delivered_for_cod=(raw_status == "delivered"),
            cashbook_prefix="GHN",
            auto_sync_cod=bool(cfg.get("autoSyncCod", True)),
            tracking_code_hint=tracking_code,
        )
        return json_response(res)

    elif path == "/ghtk/config" and method in ("GET", "POST", "DELETE"):
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        req_args = getattr(req, "args", None) or {}
        data = req.get_json(silent=True) or {} if method in ("POST", "DELETE") else {}
        ws_id = str(req_args.get("wsId") or data.get("wsId") or "").strip()

        ws_ref, ws_data, _owner_uid, is_owner, err_resp = _verify_vtp_caller(
            db,
            caller_uid,
            ws_id,
            owner_only=(method in ("POST", "DELETE")),
            caller_email=caller_email,
        )
        if err_resp is not None:
            return err_resp

        cfg_ref = db.collection("ghtk_configs").document(ws_id)

        if method == "GET":
            cfg_doc = cfg_ref.get()
            cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
            raw_token = str(cfg.get("token") or "").strip()
            connected = bool(cfg_doc.exists and raw_token)
            resp = {
                "ok": True,
                "connected": connected,
                "tokenMasked": cfg.get("tokenMasked") or _vtp_mask_secret(raw_token),
                "defaultPickAddressId": str(cfg.get("defaultPickAddressId") or ""),
                "defaultPickName": str(cfg.get("defaultPickName") or ""),
                "defaultPickAddress": str(cfg.get("defaultPickAddress") or ""),
                "defaultPickTel": str(cfg.get("defaultPickTel") or ""),
                "pickupAddresses": cfg.get("pickupAddresses") if isinstance(cfg.get("pickupAddresses"), list) else [],
                "defaultTransport": str(cfg.get("defaultTransport") or "road"),
                "autoSyncCod": bool(cfg.get("autoSyncCod", True)),
                "webhookSecretMasked": _vtp_mask_secret(cfg.get("webhookSecret") or ""),
            }
            if is_owner and connected and cfg.get("webhookSecret"):
                resp["webhookUrl"] = _build_carrier_webhook_url(req, "ghtk", ws_id, str(cfg.get("webhookSecret") or ""))
            return json_response(resp)

        if method == "DELETE":
            cfg_ref.delete()
            ws_ref.set({
                "ghtkConnected": False,
                "ghtkPickupName": firestore.DELETE_FIELD,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }, merge=True)
            return json_response({"ok": True, "connected": False})

        # POST /ghtk/config (owner only)
        existing_doc = cfg_ref.get()
        existing_cfg = existing_doc.to_dict() if existing_doc.exists else {}
        provided_token = str(data.get("token") or "").strip()
        if provided_token:
            ok_addr, fetched_addrs, err_msg = _ghtk_fetch_pickup_addresses(provided_token)
            if not ok_addr:
                return json_response({
                    "ok": False,
                    "error": "GHTK_INVALID_TOKEN",
                    "message": err_msg or "Token GHTK không hợp lệ.",
                }, 400)
            effective_token = provided_token
            pickup_addresses = fetched_addrs
        else:
            effective_token = str(existing_cfg.get("token") or "").strip()
            if not effective_token:
                return json_response({"ok": False, "error": "MISSING_GHTK_TOKEN"}, 400)
            pickup_addresses = existing_cfg.get("pickupAddresses") if isinstance(existing_cfg.get("pickupAddresses"), list) else []

        req_pick_id = str(
            data.get("defaultPickAddressId")
            if "defaultPickAddressId" in data
            else (existing_cfg.get("defaultPickAddressId") or "")
        ).strip()
        selected_pick = next(
            (p for p in pickup_addresses if str(p.get("pickAddressId") or "") == req_pick_id),
            None,
        )
        if selected_pick is None and not req_pick_id and pickup_addresses:
            selected_pick = pickup_addresses[0]
            req_pick_id = str(selected_pick.get("pickAddressId") or "")

        pick_name = str(selected_pick.get("pickName") or "") if selected_pick else str(existing_cfg.get("defaultPickName") or "")
        pick_addr = str(selected_pick.get("pickAddress") or "") if selected_pick else str(existing_cfg.get("defaultPickAddress") or "")
        pick_tel = str(selected_pick.get("pickTel") or "") if selected_pick else str(existing_cfg.get("defaultPickTel") or "")
        default_transport = str(data.get("defaultTransport") or existing_cfg.get("defaultTransport") or "road").strip().lower()
        if default_transport not in ("road", "fly"):
            default_transport = "road"
        auto_sync_cod = bool(data["autoSyncCod"]) if "autoSyncCod" in data else bool(existing_cfg.get("autoSyncCod", True))
        webhook_secret = str(existing_cfg.get("webhookSecret") or "").strip() or secrets.token_urlsafe(24)
        token_masked = _vtp_mask_secret(effective_token)

        cfg_payload = {
            "workspaceId": ws_id,
            "ownerUid": _owner_uid,
            "token": effective_token,
            "tokenMasked": token_masked,
            "pickupAddresses": pickup_addresses,
            "defaultPickAddressId": req_pick_id,
            "defaultPickName": pick_name,
            "defaultPickAddress": pick_addr,
            "defaultPickTel": pick_tel,
            "defaultTransport": default_transport,
            "autoSyncCod": auto_sync_cod,
            "webhookSecret": webhook_secret,
            "updatedBy": caller_uid,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }
        cfg_ref.set(cfg_payload, merge=True)
        ws_ref.set({
            "ghtkConnected": True,
            "ghtkPickupName": pick_name,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }, merge=True)

        return json_response({
            "ok": True,
            "connected": True,
            "tokenMasked": token_masked,
            "defaultPickAddressId": req_pick_id,
            "defaultPickName": pick_name,
            "defaultPickAddress": pick_addr,
            "defaultPickTel": pick_tel,
            "pickupAddresses": pickup_addresses,
            "defaultTransport": default_transport,
            "autoSyncCod": auto_sync_cod,
            "webhookSecretMasked": _vtp_mask_secret(webhook_secret),
            "webhookUrl": _build_carrier_webhook_url(req, "ghtk", ws_id, webhook_secret),
        })

    elif path == "/ghtk/stores" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("wsId") or "").strip()

        _ws_ref, _ws_data, _owner_uid, _is_owner, err_resp = _verify_vtp_caller(
            db, caller_uid, ws_id, owner_only=False, caller_email=caller_email
        )
        if err_resp is not None:
            return err_resp

        cfg_ref = db.collection("ghtk_configs").document(ws_id)
        cfg_doc = cfg_ref.get()
        cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
        token = str(cfg.get("token") or "").strip()
        if not token:
            return json_response({"ok": False, "error": "GHTK_NOT_CONFIGURED"}, 400)

        ok_addr, addresses, err_msg = _ghtk_fetch_pickup_addresses(token)
        if not ok_addr:
            return json_response({
                "ok": False,
                "error": "GHTK_FETCH_STORES_FAILED",
                "message": err_msg or "Không thể tải danh sách kho GHTK.",
            }, 502)

        cfg_ref.set({
            "pickupAddresses": addresses,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }, merge=True)
        return json_response({"ok": True, "pickupAddresses": addresses})

    elif path == "/ghtk/push-order" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("wsId") or "").strip()
        order_id = str(data.get("orderId") or "").strip()

        ws_ref, ws_data, _owner_uid, _is_owner, err_resp = _verify_vtp_caller(
            db, caller_uid, ws_id, owner_only=False, caller_email=caller_email
        )
        if err_resp is not None:
            return err_resp
        if not order_id:
            return json_response({"ok": False, "error": "MISSING_ORDER_ID"}, 400)

        cfg_doc = db.collection("ghtk_configs").document(ws_id).get()
        cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
        ghtk_token = str(cfg.get("token") or "").strip()
        if not cfg_doc.exists or not ghtk_token:
            return json_response({
                "ok": False,
                "error": "GHTK_NOT_CONFIGURED",
                "message": "Chưa kết nối tài khoản Giao Hàng Tiết Kiệm (GHTK).",
            }, 400)

        pickup_addresses = cfg.get("pickupAddresses") if isinstance(cfg.get("pickupAddresses"), list) else []
        req_pick_id = str(data.get("pickAddressId") or cfg.get("defaultPickAddressId") or "").strip()
        selected_pick = next(
            (p for p in pickup_addresses if str(p.get("pickAddressId") or "") == req_pick_id),
            None,
        )
        if selected_pick is None and not (cfg.get("defaultPickAddress") and cfg.get("defaultPickTel")):
            return json_response({
                "ok": False,
                "error": "GHTK_MISSING_PICKUP_STORE",
                "message": "Chưa chọn kho lấy hàng GHTK.",
            }, 400)

        order_ref = ws_ref.collection("orders").document(order_id)
        pre_order_doc = order_ref.get()
        if not pre_order_doc.exists:
            return json_response({"ok": False, "error": "ORDER_NOT_FOUND"}, 404)
        pre_order = pre_order_doc.to_dict() or {}

        customer_name = str(pre_order.get("customerName") or data.get("customerName") or "").strip()
        customer_phone = str(pre_order.get("customerPhone") or data.get("customerPhone") or "").strip()
        shipping_address = str(pre_order.get("shippingAddress") or data.get("shippingAddress") or "").strip()
        pre_province_hint, _pre_dist_hint, _pre_ward_hint, _pre_hamlet_hint = _parse_vn_address_hints(pre_order, data)
        raw_weight = data.get("weightGram") if data.get("weightGram") is not None else pre_order.get("weightGram")
        try:
            weight_gram = int(round(float(raw_weight or 0)))
        except (TypeError, ValueError):
            weight_gram = 0
        if weight_gram <= 0 and isinstance(pre_order.get("items"), list):
            computed_w = 0.0
            for it in pre_order["items"]:
                if isinstance(it, dict):
                    try:
                        iw = float(it.get("weightGram") or 0)
                        iq = max(1, int(round(float(it.get("qty") or 1))))
                        if iw > 0:
                            computed_w += iw * iq
                    except (TypeError, ValueError):
                        pass
            weight_gram = int(round(computed_w))

        missing_fields = []
        if not customer_name:
            missing_fields.append("customerName")
        if not customer_phone:
            missing_fields.append("customerPhone")
        if not shipping_address:
            missing_fields.append("shippingAddress")
        if not pre_province_hint:
            missing_fields.append("shippingProvince")
        if weight_gram <= 0:
            missing_fields.append("weightGram")
        if missing_fields:
            return json_response({
                "ok": False,
                "error": "GHTK_INVALID_ORDER_FIELDS",
                "missingFields": missing_fields,
                "message": f"Thiếu hoặc sai thông tin giao hàng: {', '.join(missing_fields)}",
            }, 400)

        # Atomic Firestore transaction lock
        now_utc = datetime.now(timezone.utc)
        transaction = db.transaction()

        @firestore.transactional
        def _acquire_ghtk_lock(tx):
            snap = order_ref.get(transaction=tx)
            if not snap.exists:
                return "NOT_FOUND", None, ""
            cur = snap.to_dict() or {}
            existing_tracking = str(cur.get("trackingCode") or "").strip()
            push_st = str(cur.get("carrierPushStatus") or "").strip().lower()
            lock_dt = parse_to_utc_datetime(cur.get("carrierPushLockAt"))
            lock_fresh = (
                push_st == "pushing"
                and lock_dt is not None
                and (now_utc - lock_dt).total_seconds() < 120
            )
            if existing_tracking or push_st == "pushed" or lock_fresh:
                return "CONFLICT", cur, existing_tracking
            next_attempt = int(cur.get("carrierPushAttempt") or 0) + 1
            tx.update(order_ref, {
                "carrierPushStatus": "pushing",
                "carrierPushLockAt": now_utc,
                "carrierPushAttempt": next_attempt,
                "carrierPushError": "",
                "updatedAt": firestore.SERVER_TIMESTAMP,
            })
            return "LOCKED", {**cur, "carrierPushAttempt": next_attempt}, ""

        lock_state, cur_order, conflict_tracking = _acquire_ghtk_lock(transaction)
        if lock_state == "NOT_FOUND":
            return json_response({"ok": False, "error": "ORDER_NOT_FOUND"}, 404)
        if lock_state == "CONFLICT":
            return json_response({
                "ok": False,
                "error": "ORDER_ALREADY_PUSHED",
                "trackingCode": conflict_tracking,
            }, 409)

        order_items = cur_order.get("items") if isinstance(cur_order.get("items"), list) else []
        order_value = max(0, int(round(float(cur_order.get("total") or cur_order.get("subtotal") or 0))))
        is_cod = str(cur_order.get("paymentMethod") or "").strip().lower() == "cod"
        if is_cod:
            raw_cod = float(cur_order.get("codAmount") or 0)
            pick_money = max(0, int(round(raw_cod if raw_cod > 0 else float(cur_order.get("total") or 0))))
        else:
            pick_money = 0

        fee_payer = str(data.get("feePayer") or cur_order.get("feePayer") or "sender").strip().lower()
        is_freeship = 0 if fee_payer == "receiver" else 1
        transport = str(data.get("transport") or cfg.get("defaultTransport") or "road").strip().lower()
        if transport not in ("road", "fly"):
            transport = "road"

        province_hint, district_hint, ward_hint, hamlet_hint = _parse_vn_address_hints(cur_order, data)
        ghtk_province = province_hint
        ghtk_district = _resolve_ghtk_district(province_hint, district_hint, ward_hint, shipping_address)
        ghtk_ward = ward_hint or ""
        ghtk_hamlet = hamlet_hint or shipping_address or "Khác"

        ghtk_products = []
        for it in order_items:
            if not isinstance(it, dict):
                continue
            iname = str(it.get("name") or "").strip()[:120] or "Hàng hóa"
            iqty = max(1, int(round(float(it.get("qty") or 1))))
            iw_gram = float(it.get("weightGram") or 0)
            if iw_gram <= 0:
                iw_gram = float(weight_gram) / max(1, len(order_items)) / iqty
            ghtk_products.append({
                "name": iname,
                "weight": round(max(0.01, iw_gram / 1000.0), 3),
                "quantity": iqty,
            })
        if not ghtk_products:
            ghtk_products = [{
                "name": "Hàng hóa",
                "weight": round(max(0.01, float(weight_gram) / 1000.0), 3),
                "quantity": 1,
            }]

        pick_id_val = str((selected_pick or {}).get("pickAddressId") or req_pick_id or "").strip()
        pick_name_val = str((selected_pick or {}).get("pickName") or cfg.get("defaultPickName") or ws_data.get("shopName") or "Cửa hàng").strip()
        pick_addr_val = str((selected_pick or {}).get("pickAddress") or cfg.get("defaultPickAddress") or ws_data.get("shopAddress") or ws_data.get("address") or "").strip()
        pick_tel_val = str((selected_pick or {}).get("pickTel") or cfg.get("defaultPickTel") or ws_data.get("shopPhone") or ws_data.get("phone") or "").strip()
        pick_addr_parts = [p.strip() for p in pick_addr_val.split(",") if p.strip()]
        pick_province_val = str(
            (selected_pick or {}).get("pickProvince")
            or cfg.get("defaultPickProvince")
            or ws_data.get("province")
            or ws_data.get("shopProvince")
            or (pick_addr_parts[-1] if len(pick_addr_parts) >= 2 else "")
            or ghtk_province
        ).strip()
        pick_ward_val = str(
            (selected_pick or {}).get("pickWard")
            or cfg.get("defaultPickWard")
            or ws_data.get("ward")
            or ws_data.get("shopWard")
            or ""
        ).strip()
        raw_pick_district = str(
            (selected_pick or {}).get("pickDistrict")
            or cfg.get("defaultPickDistrict")
            or ws_data.get("district")
            or ws_data.get("shopDistrict")
            or (pick_addr_parts[-2] if len(pick_addr_parts) >= 3 else "")
        ).strip()
        pick_district_val = _resolve_ghtk_district(
            pick_province_val,
            raw_pick_district,
            pick_ward_val,
            pick_addr_val,
        )

        push_attempt = int(cur_order.get("carrierPushAttempt") or 1)
        ghtk_client_order_id = order_id if push_attempt <= 1 else f"{order_id}-R{push_attempt}"

        ghtk_order_obj = {
            "id": ghtk_client_order_id,
            "pick_name": pick_name_val,
            "pick_address": pick_addr_val or "Cửa hàng",
            "pick_province": pick_province_val,
            "pick_district": pick_district_val,
            "pick_tel": pick_tel_val,
            "name": customer_name,
            "address": shipping_address,
            "province": ghtk_province,
            "district": ghtk_district,
            "ward": ghtk_ward,
            "hamlet": ghtk_hamlet,
            "tel": customer_phone,
            "is_freeship": is_freeship,
            "pick_money": pick_money,
            "value": order_value,
            "note": str(cur_order.get("note") or data.get("note") or "").strip()[:500],
            "transport": transport,
        }
        if pick_ward_val:
            ghtk_order_obj["pick_ward"] = pick_ward_val
        if pick_id_val:
            ghtk_order_obj["pick_address_id"] = pick_id_val
        length_cm, width_cm, height_cm = _resolve_shipping_dimensions(data, cur_order, default_cm=0)
        if length_cm > 0:
            ghtk_order_obj["length"] = length_cm
        if width_cm > 0:
            ghtk_order_obj["width"] = width_cm
        if height_cm > 0:
            ghtk_order_obj["height"] = height_cm

        ghtk_payload = {
            "products": ghtk_products,
            "order": ghtk_order_obj,
        }

        try:
            http_status, resp_json, err_msg = _carrier_http_json(
                "POST",
                f"{_GHTK_API_BASE}/services/shipment/order",
                headers={"Token": ghtk_token},
                payload=ghtk_payload,
                timeout=15,
            )
            ghtk_order_resp = resp_json.get("order") if isinstance(resp_json, dict) and isinstance(resp_json.get("order"), dict) else {}
            ghtk_ok = (
                http_status == 200
                and isinstance(resp_json, dict)
                and resp_json.get("success") is True
                and bool(str(ghtk_order_resp.get("label") or "").strip())
            )
            if not ghtk_ok:
                raw_msg = str((resp_json.get("message") if isinstance(resp_json, dict) else "") or "").strip()
                raw_err_obj = resp_json.get("error") if isinstance(resp_json, dict) else None
                err_detail = ""
                if isinstance(raw_err_obj, dict):
                    err_detail = json.dumps(raw_err_obj, ensure_ascii=False)
                elif raw_err_obj:
                    err_detail = str(raw_err_obj).strip()
                if raw_msg and err_detail and err_detail not in raw_msg:
                    combined_fail = f"{raw_msg} ({err_detail})"
                else:
                    combined_fail = raw_msg or err_detail or err_msg or f"GHTK create order failed (HTTP {http_status})"
                fail_msg = combined_fail[:300]
                order_ref.update({
                    "carrierPushStatus": "failed",
                    "carrierPushError": fail_msg,
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                })
                return json_response({
                    "ok": False,
                    "error": "GHTK_PUSH_FAILED",
                    "message": fail_msg,
                }, 502)

            tracking_code = str(ghtk_order_resp["label"]).strip()
            carrier_fee = int(round(float(ghtk_order_resp.get("fee") or 0)))
            ghtk_update_doc = {
                "trackingCode": tracking_code,
                "carrier": "GHTK",
                "carrierProvider": "ghtk",
                "carrierPushStatus": "pushed",
                "carrierServiceCode": transport,
                "carrierStatus": "Đã tiếp nhận",
                "carrierStatusCode": 1,
                "shippingStatus": "new",
                "carrierFee": carrier_fee,
                "weightGram": weight_gram,
                "carrierPushError": "",
                "carrierSyncedAt": firestore.SERVER_TIMESTAMP,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }
            if length_cm > 0:
                ghtk_update_doc["lengthCm"] = length_cm
            if width_cm > 0:
                ghtk_update_doc["widthCm"] = width_cm
            if height_cm > 0:
                ghtk_update_doc["heightCm"] = height_cm
            order_ref.update(ghtk_update_doc)
            return json_response({
                "ok": True,
                "orderId": order_id,
                "trackingCode": tracking_code,
                "carrierFee": carrier_fee,
                "transport": transport,
            })
        except Exception as exc:
            err_text = str(exc)[:300]
            order_ref.update({
                "carrierPushStatus": "failed",
                "carrierPushError": err_text,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            })
            return json_response({
                "ok": False,
                "error": "GHTK_PUSH_FAILED",
                "message": err_text,
            }, 502)

    elif path == "/ghtk/sync-orders" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("wsId") or "").strip()

        ws_ref, _ws_data, _owner_uid, _is_owner, err_resp = _verify_vtp_caller(
            db, caller_uid, ws_id, owner_only=False, caller_email=caller_email
        )
        if err_resp is not None:
            return err_resp

        cfg_doc = db.collection("ghtk_configs").document(ws_id).get()
        cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
        ghtk_token = str(cfg.get("token") or "").strip()
        if not cfg_doc.exists or not ghtk_token:
            return json_response({"ok": False, "error": "GHTK_NOT_CONFIGURED"}, 400)

        auto_sync_cod = bool(cfg.get("autoSyncCod", True))
        requested_ids = data.get("orderIds") if isinstance(data.get("orderIds"), list) else []
        target_orders = []
        if requested_ids:
            for oid in requested_ids[:30]:
                clean_oid = str(oid or "").strip()
                if not clean_oid:
                    continue
                odoc = ws_ref.collection("orders").document(clean_oid).get()
                if odoc.exists:
                    odata = odoc.to_dict() or {}
                    if str(odata.get("trackingCode") or "").strip():
                        target_orders.append((odoc.reference, odata))
        else:
            for odoc in ws_ref.collection("orders").where("carrierProvider", "==", "ghtk").stream():
                odata = odoc.to_dict() or {}
                if (
                    str(odata.get("trackingCode") or "").strip()
                    and str(odata.get("shippingStatus") or "").strip().lower() not in ("completed", "cancelled", "returned")
                ):
                    target_orders.append((odoc.reference, odata))
                    if len(target_orders) >= 30:
                        break

        results = []
        errors = []
        for order_ref, odata in target_orders:
            tracking = str(odata.get("trackingCode") or "").strip()
            http_status, resp_json, err_msg = _carrier_http_json(
                "GET",
                f"{_GHTK_API_BASE}/services/shipment/v2/{urllib.parse.quote(tracking)}",
                headers={"Token": ghtk_token},
                timeout=12,
            )
            if http_status != 200 or not isinstance(resp_json, dict) or resp_json.get("success") is not True:
                errors.append({"orderId": order_ref.id, "trackingCode": tracking, "error": err_msg or (resp_json.get("message") if isinstance(resp_json, dict) else "") or "SYNC_FAILED"})
                continue
            info = resp_json.get("order") if isinstance(resp_json.get("order"), dict) else {}
            raw_status = info.get("status")
            if raw_status is None:
                errors.append({"orderId": order_ref.id, "trackingCode": tracking, "error": "MISSING_GHTK_STATUS"})
                continue
            try:
                status_id = int(raw_status)
            except (TypeError, ValueError):
                errors.append({"orderId": order_ref.id, "trackingCode": tracking, "error": "INVALID_GHTK_STATUS"})
                continue
            next_ship, default_label = _map_ghtk_status(status_id)
            status_name = str(info.get("status_text") or default_label or "").strip()
            tr_res = _apply_carrier_status_transition(
                db,
                ws_id,
                order_ref,
                "GHTK",
                status_id,
                status_name,
                next_ship,
                is_delivered_for_cod=(status_id in (5, 6, 45)),
                cashbook_prefix="GHTK",
                auto_sync_cod=auto_sync_cod,
                tracking_code_hint=tracking,
            )
            results.append(tr_res)

        return json_response({
            "ok": True,
            "synced": len(results),
            "results": results,
            "errors": errors,
        })

    elif path in ("/ghtk/cancel-order", "/ghn/cancel-order", "/vtp/cancel-order") and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("wsId") or "").strip()
        order_id = str(data.get("orderId") or "").strip()

        ws_ref, _ws_data, _owner_uid, _is_owner, err_resp = _verify_vtp_caller(
            db, caller_uid, ws_id, owner_only=False, caller_email=caller_email
        )
        if err_resp is not None:
            return err_resp
        if not order_id:
            return json_response({"ok": False, "error": "MISSING_ORDER_ID"}, 400)

        order_ref = ws_ref.collection("orders").document(order_id)
        order_snap = order_ref.get()
        if not order_snap.exists:
            return json_response({"ok": False, "error": "ORDER_NOT_FOUND"}, 404)
        odata = order_snap.to_dict() or {}
        tracking = str(data.get("trackingCode") or odata.get("trackingCode") or "").strip()
        if not tracking:
            return json_response({"ok": False, "error": "MISSING_TRACKING_CODE", "message": "Đơn chưa có mã vận đơn."}, 400)

        if path == "/ghtk/cancel-order":
            cfg_doc = db.collection("ghtk_configs").document(ws_id).get()
            cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
            token = str(cfg.get("token") or "").strip()
            if not token:
                return json_response({"ok": False, "error": "GHTK_NOT_CONFIGURED", "message": "Chưa kết nối GHTK."}, 400)
            http_status, resp_json, err_msg = _carrier_http_json(
                "POST",
                f"{_GHTK_API_BASE}/services/shipment/cancel/{urllib.parse.quote(tracking)}",
                headers={"Token": token},
                payload={},
                timeout=12,
            )
            ok_cancel = http_status == 200 and isinstance(resp_json, dict) and resp_json.get("success") is True
            fail_msg = str((resp_json.get("message") if isinstance(resp_json, dict) else "") or err_msg or f"GHTK từ chối hủy đơn (HTTP {http_status})")
            carrier_label = "GHTK"
            status_code_val = -1
        elif path == "/ghn/cancel-order":
            cfg_doc = db.collection("ghn_configs").document(ws_id).get()
            cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
            token = str(cfg.get("token") or "").strip()
            shop_id = str(cfg.get("defaultShopId") or "").strip()
            if not token or not shop_id:
                return json_response({"ok": False, "error": "GHN_NOT_CONFIGURED", "message": "Chưa kết nối GHN."}, 400)
            http_status, resp_json, err_msg = _carrier_http_json(
                "POST",
                f"{_GHN_API_BASE}/v2/switch-status/cancel",
                headers={"Token": token, "ShopId": shop_id},
                payload={"order_codes": [tracking]},
                timeout=12,
            )
            ok_cancel = http_status == 200 and isinstance(resp_json, dict) and int(resp_json.get("code") or 0) == 200
            fail_msg = str((resp_json.get("message") if isinstance(resp_json, dict) else "") or err_msg or f"GHN từ chối hủy đơn (HTTP {http_status})")
            carrier_label = "GHN"
            status_code_val = "cancel"
        else:
            cfg_doc = db.collection("vtp_configs").document(ws_id).get()
            cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
            token = str(cfg.get("token") or "").strip()
            if not token:
                return json_response({"ok": False, "error": "VTP_NOT_CONFIGURED", "message": "Chưa kết nối Viettel Post."}, 400)
            http_status, resp_json, err_msg = _vtp_http_json(
                "POST",
                f"{_VTP_API_BASE}/order/UpdateOrder",
                token=token,
                payload={
                    "TYPE": 4,
                    "ORDER_NUMBER": tracking,
                    "NOTE": "Hủy đơn từ File Đi Làm",
                },
                timeout=12,
            )
            ok_cancel = (
                http_status == 200
                and isinstance(resp_json, dict)
                and resp_json.get("error") is not True
                and int(resp_json.get("status") or 200) == 200
            )
            fail_msg = str((resp_json.get("message") if isinstance(resp_json, dict) else "") or err_msg or f"Viettel Post từ chối hủy đơn (HTTP {http_status})")
            carrier_label = "Viettel Post"
            status_code_val = 505

        if not ok_cancel:
            return json_response({
                "ok": False,
                "error": "CARRIER_CANCEL_FAILED",
                "message": fail_msg[:300],
            }, 502)

        @firestore.transactional
        def _cancel_order_tx(tx):
            o_snap = order_ref.get(transaction=tx)
            cur_order = o_snap.to_dict() if o_snap.exists else {}
            items = cur_order.get("items") if isinstance(cur_order.get("items"), list) else []
            should_restore_stock = (not bool(cur_order.get("stockRestored"))) and len(items) > 0
            snap_map = {}
            product_docs_map = {}
            additions = {}
            if should_restore_stock:
                ws_ref = db.collection("webapp_workspaces").document(ws_id)
                for item in items:
                    if not isinstance(item, dict):
                        continue
                    iid = str(item.get("id") or item.get("productId") or "").strip()
                    if iid and iid not in snap_map:
                        p_ref = ws_ref.collection("products").document(iid)
                        p_snap = p_ref.get(transaction=tx)
                        snap_map[iid] = {"ref": p_ref, "snap": p_snap}
                        if p_snap.exists:
                            product_docs_map[iid] = p_snap.to_dict() or {}
                material_ids = set()
                for pdata in product_docs_map.values():
                    recipe = pdata.get("recipe") if isinstance(pdata.get("recipe"), list) else []
                    for r in recipe:
                        if isinstance(r, dict):
                            mid = str(r.get("materialId") or "").strip()
                            if mid and mid not in snap_map:
                                material_ids.add(mid)
                for mat_id in material_ids:
                    m_ref = ws_ref.collection("products").document(mat_id)
                    m_snap = m_ref.get(transaction=tx)
                    snap_map[mat_id] = {"ref": m_ref, "snap": m_snap}
                    if m_snap.exists:
                        product_docs_map[mat_id] = m_snap.to_dict() or {}
                additions = _compute_order_stock_deltas(items, product_docs_map)

            if should_restore_stock:
                for target_id, add_qty in additions.items():
                    entry = snap_map.get(target_id)
                    if entry and entry["snap"].exists:
                        cur_stock = float((entry["snap"].to_dict() or {}).get("stock") or 0)
                        tx.update(entry["ref"], {
                            "stock": round(cur_stock + add_qty, 4),
                            "updatedAt": firestore.SERVER_TIMESTAMP,
                        })

            tx_patch = {
                "carrierStatus": "Đã hủy",
                "carrierStatusCode": status_code_val,
                "shippingStatus": "cancelled",
                "carrierSyncedAt": firestore.SERVER_TIMESTAMP,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }
            if should_restore_stock:
                tx_patch["stockRestored"] = True
            if str(cur_order.get("paymentMethod") or "").strip().lower() == "cod":
                tx_patch["codStatus"] = "failed"
            tx.update(order_ref, tx_patch)

        _cancel_order_tx(db.transaction())
        return json_response({
            "ok": True,
            "orderId": order_id,
            "trackingCode": tracking,
            "carrier": carrier_label,
            "carrierStatus": "Đã hủy",
        })

    elif path == "/ghtk/webhook" and method == "POST":
        req_args = getattr(req, "args", None) or {}
        payload = req.get_json(silent=True) or (req.form.to_dict() if getattr(req, "form", None) else {})
        if not isinstance(payload, dict):
            payload = {}
        ws_id = str(req_args.get("wsId") or payload.get("wsId") or "").strip()
        if not ws_id:
            return json_response({"ok": False, "error": "MISSING_WORKSPACE_ID"}, 400)

        cfg_doc = db.collection("ghtk_configs").document(ws_id).get()
        if not cfg_doc.exists:
            return json_response({"ok": False, "error": "UNAUTHORIZED_WEBHOOK"}, 401)
        cfg = cfg_doc.to_dict() or {}
        expected_secret = str(cfg.get("webhookSecret") or "").strip()
        provided_secret = str(
            req.headers.get("X-GHTK-Secret")
            or req_args.get("secret")
            or ""
        ).strip()
        if not expected_secret or not provided_secret or not hmac.compare_digest(provided_secret, expected_secret):
            return json_response({"ok": False, "error": "UNAUTHORIZED_WEBHOOK"}, 401)

        order_ref_id = str(payload.get("partner_id") or "").strip()
        tracking_code = str(payload.get("label_id") or "").strip()
        raw_status = payload.get("status_id")
        if raw_status is None or str(raw_status).strip() == "":
            return json_response({"ok": False, "error": "INVALID_GHTK_STATUS"}, 400)
        try:
            status_id = int(raw_status)
        except (TypeError, ValueError):
            return json_response({"ok": False, "error": "INVALID_GHTK_STATUS"}, 400)

        ws_ref = db.collection("webapp_workspaces").document(ws_id)
        target_order_ref = None
        if order_ref_id:
            cand_ref = ws_ref.collection("orders").document(order_ref_id)
            if cand_ref.get().exists:
                target_order_ref = cand_ref
        if target_order_ref is None and tracking_code:
            matches = list(ws_ref.collection("orders").where("trackingCode", "==", tracking_code).limit(1).stream())
            if matches:
                target_order_ref = matches[0].reference
        if target_order_ref is None:
            return json_response({"ok": False, "error": "ORDER_NOT_FOUND"}, 404)

        next_ship, default_label = _map_ghtk_status(status_id)
        status_name = str(payload.get("status_text") or payload.get("reason") or default_label or "").strip()
        res = _apply_carrier_status_transition(
            db,
            ws_id,
            target_order_ref,
            "GHTK",
            status_id,
            status_name,
            next_ship,
            is_delivered_for_cod=(status_id in (5, 6, 45)),
            cashbook_prefix="GHTK",
            auto_sync_cod=bool(cfg.get("autoSyncCod", True)),
            tracking_code_hint=tracking_code,
        )
        return json_response(res)

    elif path == "/foodapp/config" and method in ("GET", "POST", "DELETE"):
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        req_args = getattr(req, "args", None) or {}
        data = req.get_json(silent=True) or {} if method in ("POST", "DELETE") else {}
        ws_id = str(req_args.get("wsId") or data.get("wsId") or "").strip()

        ws_ref, ws_data, _owner_uid, _is_owner, err_resp = _verify_vtp_caller(
            db,
            caller_uid,
            ws_id,
            owner_only=True,
            caller_email=caller_email,
        )
        if err_resp is not None:
            return err_resp

        cfg_ref = db.collection("food_app_configs").document(ws_id)

        if method == "GET":
            cfg_doc = cfg_ref.get()
            cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
            grab_secret = str(cfg.get("grabClientSecret") or "").strip()
            shopee_key = str(cfg.get("shopeePartnerKey") or "").strip()
            webhook_secret = str(cfg.get("webhookSecret") or "").strip()
            if cfg_doc.exists and not webhook_secret:
                webhook_secret = secrets.token_urlsafe(24)
                cfg_ref.set({"webhookSecret": webhook_secret, "updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)
            flags = _foodapp_compute_flags(cfg)
            return json_response({
                "ok": True,
                **flags,
                "grabEnabled": bool(cfg.get("grabEnabled", False)),
                "grabMerchantId": str(cfg.get("grabMerchantId") or ""),
                "grabClientId": str(cfg.get("grabClientId") or ""),
                "grabClientSecretMasked": _foodapp_mask_secret(grab_secret),
                "hasGrabClientSecret": bool(grab_secret),
                "shopeeEnabled": bool(cfg.get("shopeeEnabled", False)),
                "shopeeAppId": str(cfg.get("shopeeAppId") or ""),
                "shopeePartnerKeyMasked": _foodapp_mask_secret(shopee_key),
                "hasShopeePartnerKey": bool(shopee_key),
                "shopeeShopId": str(cfg.get("shopeeShopId") or ""),
                "webhookSecretMasked": _foodapp_mask_secret(webhook_secret),
                "webhookUrl": _build_foodapp_webhook_url(req, ws_id, webhook_secret) if webhook_secret else "",
            })

        if method == "DELETE":
            cfg_ref.delete()
            empty_flags = {
                "connected": False,
                "grabConnected": False,
                "shopeeConnected": False,
                "autoPrintLabels": False,
                "autoPrintReceipt": False,
            }
            ws_ref.set({
                "foodAppSettings": empty_flags,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }, merge=True)
            return json_response({
                "ok": True,
                **empty_flags,
                "foodAppSettings": empty_flags,
            })

        # POST /foodapp/config (Owner only)
        existing_doc = cfg_ref.get()
        existing_cfg = existing_doc.to_dict() if existing_doc.exists else {}

        grab_enabled = bool(data["grabEnabled"]) if "grabEnabled" in data else bool(existing_cfg.get("grabEnabled", False))
        grab_merchant_id = str(data.get("grabMerchantId") if "grabMerchantId" in data else (existing_cfg.get("grabMerchantId") or "")).strip()[:120]
        grab_client_id = str(data.get("grabClientId") if "grabClientId" in data else (existing_cfg.get("grabClientId") or "")).strip()[:120]
        raw_grab_secret = str(data.get("grabClientSecret") or "").strip()
        if data.get("clearGrabClientSecret") is True:
            grab_client_secret = ""
        elif raw_grab_secret and not _foodapp_is_masked_placeholder(raw_grab_secret):
            grab_client_secret = raw_grab_secret[:256]
        else:
            grab_client_secret = str(existing_cfg.get("grabClientSecret") or "").strip()

        shopee_enabled = bool(data["shopeeEnabled"]) if "shopeeEnabled" in data else bool(existing_cfg.get("shopeeEnabled", False))
        shopee_app_id = str(data.get("shopeeAppId") if "shopeeAppId" in data else (existing_cfg.get("shopeeAppId") or "")).strip()[:120]
        shopee_shop_id = str(data.get("shopeeShopId") if "shopeeShopId" in data else (existing_cfg.get("shopeeShopId") or "")).strip()[:120]
        raw_shopee_key = str(data.get("shopeePartnerKey") or "").strip()
        if data.get("clearShopeePartnerKey") is True:
            shopee_partner_key = ""
        elif raw_shopee_key and not _foodapp_is_masked_placeholder(raw_shopee_key):
            shopee_partner_key = raw_shopee_key[:256]
        else:
            shopee_partner_key = str(existing_cfg.get("shopeePartnerKey") or "").strip()

        auto_print_labels = bool(data["autoPrintLabels"]) if "autoPrintLabels" in data else bool(existing_cfg.get("autoPrintLabels", False))
        auto_print_receipt = bool(data["autoPrintReceipt"]) if "autoPrintReceipt" in data else bool(existing_cfg.get("autoPrintReceipt", False))

        if data.get("regenerateWebhookSecret") is True:
            webhook_secret = secrets.token_urlsafe(24)
        else:
            webhook_secret = str(existing_cfg.get("webhookSecret") or "").strip() or secrets.token_urlsafe(24)

        cfg_payload = {
            "workspaceId": ws_id,
            "ownerUid": _owner_uid,
            "grabEnabled": grab_enabled,
            "grabMerchantId": grab_merchant_id,
            "grabClientId": grab_client_id,
            "grabClientSecret": grab_client_secret,
            "shopeeEnabled": shopee_enabled,
            "shopeeAppId": shopee_app_id,
            "shopeePartnerKey": shopee_partner_key,
            "shopeeShopId": shopee_shop_id,
            "autoPrintLabels": auto_print_labels,
            "autoPrintReceipt": auto_print_receipt,
            "webhookSecret": webhook_secret,
            "updatedBy": caller_uid,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }
        cfg_ref.set(cfg_payload, merge=True)

        flags = _foodapp_compute_flags(cfg_payload)
        ws_ref.set({
            "foodAppSettings": flags,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }, merge=True)

        return json_response({
            "ok": True,
            **flags,
            "foodAppSettings": flags,
            "grabEnabled": grab_enabled,
            "grabMerchantId": grab_merchant_id,
            "grabClientId": grab_client_id,
            "grabClientSecretMasked": _foodapp_mask_secret(grab_client_secret),
            "hasGrabClientSecret": bool(grab_client_secret),
            "shopeeEnabled": shopee_enabled,
            "shopeeAppId": shopee_app_id,
            "shopeePartnerKeyMasked": _foodapp_mask_secret(shopee_partner_key),
            "hasShopeePartnerKey": bool(shopee_partner_key),
            "shopeeShopId": shopee_shop_id,
            "webhookSecretMasked": _foodapp_mask_secret(webhook_secret),
            "webhookUrl": _build_foodapp_webhook_url(req, ws_id, webhook_secret),
        })

    elif path == "/foodapp/sync-orders" and method == "POST":
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        data = req.get_json(silent=True) or {}
        ws_id = str(data.get("wsId") or "").strip()

        _ws_ref, _ws_data, _owner_uid, _is_owner, err_resp = _verify_vtp_caller(
            db, caller_uid, ws_id, owner_only=False, caller_email=caller_email
        )
        if err_resp is not None:
            return err_resp

        cfg_doc = db.collection("food_app_configs").document(ws_id).get()
        cfg = cfg_doc.to_dict() if cfg_doc.exists else {}

        grab_merchant_id = str(cfg.get("grabMerchantId") or "").strip()
        grab_client_id = str(cfg.get("grabClientId") or "").strip()
        grab_client_secret = str(cfg.get("grabClientSecret") or "").strip()
        has_grab_creds = bool(cfg.get("grabEnabled") and grab_merchant_id and grab_client_id and grab_client_secret)

        shopee_app_id = str(cfg.get("shopeeAppId") or "").strip()
        shopee_partner_key = str(cfg.get("shopeePartnerKey") or "").strip()
        shopee_shop_id = str(cfg.get("shopeeShopId") or "").strip()
        has_shopee_creds = bool(cfg.get("shopeeEnabled") and shopee_app_id and shopee_partner_key and shopee_shop_id)

        if not has_grab_creds and not has_shopee_creds:
            return json_response({
                "ok": False,
                "error": "FOODAPP_NOT_CONNECTED",
                "message": "Chưa cấu hình API đối tác GrabFood / ShopeeFood. Vui lòng nhập API key trong Thiết lập hoặc cấu hình Webhook.",
            }, 400)

        auto_print_labels = bool(cfg.get("autoPrintLabels", False))
        synced_orders = []
        duplicate_orders = []
        errors = []

        if has_grab_creds:
            oauth_status, oauth_json, oauth_err = _carrier_http_json(
                "POST",
                "https://api.grab.com/grabid/v1/oauth2/token",
                payload={
                    "client_id": grab_client_id,
                    "client_secret": grab_client_secret,
                    "grant_type": "client_credentials",
                    "scope": "food.partner_api",
                },
                timeout=12,
            )
            access_token = str(oauth_json.get("access_token") or "").strip() if isinstance(oauth_json, dict) else ""
            if oauth_status != 200 or not access_token:
                errors.append({
                    "provider": "grabfood",
                    "error": "GRABFOOD_AUTH_FAILED",
                    "status": oauth_status,
                    "message": oauth_err or (oauth_json.get("error_description") if isinstance(oauth_json, dict) else "") or f"GrabFood xác thực thất bại (HTTP {oauth_status}).",
                })
            else:
                ord_status, ord_json, ord_err = _carrier_http_json(
                    "GET",
                    f"https://partner-api.grab.com/grabfood/partner/v1/orders?merchantID={urllib.parse.quote(grab_merchant_id)}",
                    headers={"Authorization": f"Bearer {access_token}"},
                    timeout=12,
                )
                if ord_status != 200 or not isinstance(ord_json, dict):
                    errors.append({
                        "provider": "grabfood",
                        "error": "GRABFOOD_FETCH_FAILED",
                        "status": ord_status,
                        "message": ord_err or (ord_json.get("message") if isinstance(ord_json, dict) else "") or f"GrabFood không trả về danh sách đơn (HTTP {ord_status}).",
                    })
                else:
                    raw_list = ord_json.get("orders") if isinstance(ord_json.get("orders"), list) else []
                    for raw_ord in raw_list[:30]:
                        if not isinstance(raw_ord, dict):
                            continue
                        norm_ord, norm_err = _foodapp_normalize_order_payload("grabfood", raw_ord)
                        if norm_err or not norm_ord:
                            continue
                        res_tx = _ingest_foodapp_order_tx(db, ws_id, "grabfood", norm_ord, auto_print_labels=auto_print_labels)
                        if res_tx.get("duplicate"):
                            duplicate_orders.append(res_tx)
                        else:
                            synced_orders.append(res_tx)

        if has_shopee_creds:
            now_ts = int(datetime.now(timezone.utc).timestamp())
            api_path = "/api/v2/order/get_order_list"
            base_sign_str = f"{shopee_app_id}{api_path}{now_ts}{shopee_shop_id}"
            sign = hmac.new(shopee_partner_key.encode("utf-8"), base_sign_str.encode("utf-8"), hashlib.sha256).hexdigest()
            query_str = urllib.parse.urlencode({
                "partner_id": shopee_app_id,
                "shop_id": shopee_shop_id,
                "timestamp": now_ts,
                "sign": sign,
                "time_range_field": "create_time",
                "time_from": now_ts - 86400,
                "time_to": now_ts,
                "page_size": 20,
            })
            sh_status, sh_json, sh_err = _carrier_http_json(
                "GET",
                f"https://partner.shopeemobile.com{api_path}?{query_str}",
                timeout=12,
            )
            sh_err_code = str(sh_json.get("error") or "").strip() if isinstance(sh_json, dict) else ""
            if sh_status != 200 or not isinstance(sh_json, dict) or sh_err_code:
                errors.append({
                    "provider": "shopeefood",
                    "error": sh_err_code or "SHOPEEFOOD_FETCH_FAILED",
                    "status": sh_status,
                    "message": (sh_json.get("message") if isinstance(sh_json, dict) else "") or sh_err or f"ShopeeFood từ chối đồng bộ (HTTP {sh_status}).",
                })
            else:
                resp_obj = sh_json.get("response") if isinstance(sh_json.get("response"), dict) else {}
                raw_list = resp_obj.get("order_list") if isinstance(resp_obj.get("order_list"), list) else []
                for raw_ord in raw_list[:30]:
                    if not isinstance(raw_ord, dict):
                        continue
                    norm_ord, norm_err = _foodapp_normalize_order_payload("shopeefood", raw_ord)
                    if norm_err or not norm_ord:
                        continue
                    res_tx = _ingest_foodapp_order_tx(db, ws_id, "shopeefood", norm_ord, auto_print_labels=auto_print_labels)
                    if res_tx.get("duplicate"):
                        duplicate_orders.append(res_tx)
                    else:
                        synced_orders.append(res_tx)

        if errors and not synced_orders and not duplicate_orders:
            return json_response({
                "ok": False,
                "error": "FOODAPP_SYNC_FAILED",
                "message": errors[0]["message"],
                "errors": errors,
                "synced": 0,
            }, 502)

        return json_response({
            "ok": True,
            "synced": len(synced_orders),
            "duplicates": len(duplicate_orders),
            "orders": synced_orders,
            "errors": errors,
        })

    elif path == "/foodapp/webhook" and method == "POST":
        req_args = getattr(req, "args", None) or {}
        payload = req.get_json(silent=True) or (req.form.to_dict() if getattr(req, "form", None) else {})
        if not isinstance(payload, dict):
            payload = {}
        ws_id = str(req_args.get("wsId") or payload.get("wsId") or "").strip()
        if not ws_id:
            return json_response({"ok": False, "error": "MISSING_WORKSPACE_ID"}, 400)

        cfg_doc = db.collection("food_app_configs").document(ws_id).get()
        if not cfg_doc.exists:
            return json_response({"ok": False, "error": "UNAUTHORIZED_WEBHOOK"}, 401)
        cfg = cfg_doc.to_dict() or {}
        expected_secret = str(cfg.get("webhookSecret") or "").strip()
        provided_token = str(
            req_args.get("token")
            or req_args.get("secret")
            or req.headers.get("X-FoodApp-Token")
            or req.headers.get("X-FoodApp-Secret")
            or payload.get("token")
            or ""
        ).strip()
        if not expected_secret or not provided_token or not hmac.compare_digest(provided_token, expected_secret):
            return json_response({"ok": False, "error": "UNAUTHORIZED_WEBHOOK"}, 401)

        provider = _foodapp_detect_provider(req, req_args, payload, cfg)
        norm_order, norm_err = _foodapp_normalize_order_payload(provider, payload)
        if norm_err or not norm_order:
            return json_response({"ok": False, "error": norm_err or "INVALID_FOODAPP_PAYLOAD"}, 400)

        res = _ingest_foodapp_order_tx(
            db,
            ws_id,
            provider,
            norm_order,
            auto_print_labels=bool(cfg.get("autoPrintLabels", False)),
        )
        return json_response(res)

    elif path == "/payment-gateway/config" and method in ("GET", "POST", "DELETE"):
        caller = require_user(req)
        if not caller or not caller.get("uid"):
            return json_response({"ok": False, "error": "AUTH_REQUIRED"}, 401)
        caller_uid = str(caller["uid"]).strip()
        caller_email = str(caller.get("email") or "").strip().lower()
        req_args = getattr(req, "args", None) or {}
        data = req.get_json(silent=True) or {} if method in ("POST", "DELETE") else {}
        ws_id = str(req_args.get("wsId") or data.get("wsId") or "").strip()

        ws_ref, _ws_data, _owner_uid, _is_owner, err_resp = _verify_vtp_caller(
            db,
            caller_uid,
            ws_id,
            owner_only=True,
            caller_email=caller_email,
        )
        if err_resp is not None:
            return err_resp

        cfg_ref = db.collection("payment_gateway_configs").document(ws_id)

        if method == "GET":
            cfg_doc = cfg_ref.get()
            cfg = cfg_doc.to_dict() if cfg_doc.exists else {}
            provider = str(cfg.get("provider") or "sepay").strip().lower()
            if provider not in ("sepay", "casso"):
                provider = "sepay"
            enabled = bool(cfg.get("enabled", False))
            api_key = str(cfg.get("apiKey") or "").strip()
            auto_print = bool(cfg.get("autoPrintOnPaid", True))
            webhook_secret = str(cfg.get("webhookSecret") or "").strip()
            if cfg_doc.exists and not webhook_secret:
                webhook_secret = secrets.token_urlsafe(24)
                cfg_ref.set({"webhookSecret": webhook_secret, "updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)
            connected = bool(enabled and (api_key or webhook_secret))
            return json_response({
                "ok": True,
                "connected": connected,
                "provider": provider,
                "enabled": enabled,
                "apiKeyMasked": _pg_mask_secret(api_key),
                "hasApiKey": bool(api_key),
                "autoPrintOnPaid": auto_print,
                "webhookSecretMasked": _pg_mask_secret(webhook_secret),
                "webhookUrl": _build_payment_gateway_webhook_url(req, ws_id, webhook_secret) if webhook_secret else "",
            })

        if method == "DELETE":
            cfg_ref.delete()
            empty_flags = {
                "provider": "",
                "connected": False,
                "autoPrintOnPaid": False,
                "webhookUrl": "",
            }
            ws_ref.set({
                "paymentGateway": empty_flags,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }, merge=True)
            return json_response({
                "ok": True,
                **empty_flags,
                "paymentGateway": empty_flags,
            })

        # POST /payment-gateway/config (Owner only)
        existing_doc = cfg_ref.get()
        existing_cfg = existing_doc.to_dict() if existing_doc.exists else {}

        raw_provider = str(data.get("provider") or existing_cfg.get("provider") or "sepay").strip().lower()
        provider = raw_provider if raw_provider in ("sepay", "casso") else "sepay"
        enabled = bool(data["enabled"]) if "enabled" in data else bool(existing_cfg.get("enabled", True))
        auto_print = bool(data["autoPrintOnPaid"]) if "autoPrintOnPaid" in data else bool(existing_cfg.get("autoPrintOnPaid", True))

        raw_api_key = str(data.get("apiKey") or "").strip()
        if data.get("clearApiKey") is True:
            api_key = ""
        elif raw_api_key and not _pg_is_masked_placeholder(raw_api_key):
            api_key = raw_api_key[:256]
        else:
            api_key = str(existing_cfg.get("apiKey") or "").strip()

        if data.get("regenerateWebhookSecret") is True:
            webhook_secret = secrets.token_urlsafe(24)
        else:
            webhook_secret = str(existing_cfg.get("webhookSecret") or "").strip() or secrets.token_urlsafe(24)

        cfg_payload = {
            "workspaceId": ws_id,
            "ownerUid": _owner_uid,
            "provider": provider,
            "enabled": enabled,
            "apiKey": api_key,
            "webhookSecret": webhook_secret,
            "autoPrintOnPaid": auto_print,
            "updatedBy": caller_uid,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }
        cfg_ref.set(cfg_payload, merge=True)

        connected = bool(enabled and (api_key or webhook_secret))
        ws_flags = {
            "provider": provider if connected else "",
            "connected": connected,
            "autoPrintOnPaid": auto_print,
            "webhookUrl": _build_payment_gateway_public_webhook_url(req, ws_id) if connected else "",
        }
        ws_ref.set({
            "paymentGateway": ws_flags,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }, merge=True)

        return json_response({
            "ok": True,
            "connected": connected,
            "provider": provider,
            "enabled": enabled,
            "apiKeyMasked": _pg_mask_secret(api_key),
            "hasApiKey": bool(api_key),
            "autoPrintOnPaid": auto_print,
            "webhookSecretMasked": _pg_mask_secret(webhook_secret),
            "webhookUrl": _build_payment_gateway_webhook_url(req, ws_id, webhook_secret),
            "paymentGateway": ws_flags,
        })

    elif path == "/payment-gateway/webhook" and method == "POST":
        req_args = getattr(req, "args", None) or {}
        payload = req.get_json(silent=True) or (req.form.to_dict() if getattr(req, "form", None) else {})
        if not isinstance(payload, dict):
            payload = {}
        ws_id = str(req_args.get("wsId") or payload.get("wsId") or "").strip()
        if not ws_id:
            return json_response({"ok": False, "error": "MISSING_WORKSPACE_ID"}, 400)

        cfg_doc = db.collection("payment_gateway_configs").document(ws_id).get()
        if not cfg_doc.exists:
            return json_response({"ok": False, "error": "UNAUTHORIZED_WEBHOOK"}, 401)
        cfg = cfg_doc.to_dict() or {}
        if not cfg.get("enabled"):
            return json_response({"ok": False, "error": "UNAUTHORIZED_WEBHOOK"}, 401)

        cfg_provider = str(cfg.get("provider") or "").strip().lower()
        expected_secret = str(cfg.get("webhookSecret") or "").strip()
        expected_api_key = str(cfg.get("apiKey") or "").strip()

        provided_secret = str(req_args.get("secret") or req_args.get("token") or "").strip()
        if provided_secret:
            if not expected_secret or not hmac.compare_digest(provided_secret, expected_secret):
                return json_response({"ok": False, "error": "UNAUTHORIZED_WEBHOOK"}, 401)
            secret_matched = True
        else:
            secret_matched = False

        auth_hdr = _pg_get_header_ci(req, "Authorization")
        bearer_key = ""
        if auth_hdr:
            m_auth = re.match(r"^(?:Apikey|Bearer)\s+(.+)$", auth_hdr, re.IGNORECASE)
            if m_auth:
                bearer_key = m_auth.group(1).strip()
        casso_key = _pg_get_header_ci(req, "secure-token", "x-casso-webhook-token")

        if expected_api_key:
            if cfg_provider == "casso":
                candidate_key = casso_key
            elif cfg_provider == "sepay":
                candidate_key = bearer_key
            else:
                candidate_key = bearer_key or casso_key
            if not candidate_key or not hmac.compare_digest(candidate_key, expected_api_key):
                return json_response({"ok": False, "error": "UNAUTHORIZED_WEBHOOK"}, 401)
            apikey_matched = True
        else:
            apikey_matched = False

        if not (secret_matched or apikey_matched):
            return json_response({"ok": False, "error": "UNAUTHORIZED_WEBHOOK"}, 401)

        # Payload normalization: Casso batch vs SePay single transaction
        if "data" in payload and isinstance(payload.get("data"), (list, dict)):
            if payload.get("error") not in (None, 0, "0"):
                return json_response({"ok": False, "error": "INVALID_CASSO_PAYLOAD"}, 400)
            raw_data = payload.get("data")
            items = raw_data if isinstance(raw_data, list) else [raw_data]
            if len(items) == 0:
                return json_response({"ok": True, "matched": False, "reason": "EMPTY_DATA"})

            results = []
            for item in items[:50]:
                if not isinstance(item, dict):
                    continue
                amount_paid = int(round(_foodapp_safe_num(item.get("amount"), 0)))
                if amount_paid <= 0:
                    continue
                raw_content = str(item.get("description") or item.get("content") or "")
                order_code = _pg_extract_order_code(raw_content)
                if not order_code:
                    results.append({"ok": True, "matched": False, "reason": "NO_ORDER_CODE"})
                    continue
                ref_code = str(item.get("tid") or item.get("id") or item.get("referenceCode") or "").strip()
                raw_tx_id = str(item.get("id") or item.get("tid") or item.get("referenceCode") or "").strip()
                tx_when = str(item.get("when") or item.get("transactionDate") or "").strip()
                tx_id = raw_tx_id or hashlib.sha256(
                    f"{order_code}|{amount_paid}|{raw_content}|{tx_when}".encode("utf-8")
                ).hexdigest()[:24]
                gateway_name = str(item.get("bankName") or item.get("bankSubAccId") or "Casso").strip()
                res = _process_pos_vietqr_payment_tx(
                    db,
                    ws_id,
                    "casso",
                    order_code,
                    amount_paid,
                    tx_id,
                    ref_code=ref_code,
                    raw_content=raw_content,
                    gateway_name=gateway_name,
                )
                results.append(res)

            if len(results) == 0:
                return json_response({"ok": True, "matched": False, "reason": "NO_POSITIVE_AMOUNT"})
            if len(results) == 1:
                return json_response(results[0])
            return json_response({
                "ok": True,
                "matched": any(bool(r.get("matched")) for r in results),
                "results": results,
            })

        # SePay single transaction JSON
        transfer_type = str(payload.get("transferType") or "").strip().lower()
        if transfer_type and transfer_type != "in":
            return json_response({"ok": True, "matched": False, "reason": "IGNORED_OUTGOING"})

        raw_amt = payload.get("transferAmount")
        if raw_amt in (None, ""):
            raw_amt = payload.get("amount")
        amount_paid = int(round(_foodapp_safe_num(raw_amt, 0)))
        if amount_paid <= 0:
            return json_response({"ok": True, "matched": False, "reason": "INVALID_AMOUNT"})

        raw_content = str(payload.get("content") or payload.get("description") or "")
        code_hint = str(payload.get("code") or "").strip()
        order_code = _pg_extract_order_code(code_hint) or _pg_extract_order_code(raw_content)
        if not order_code:
            return json_response({"ok": True, "matched": False, "reason": "NO_ORDER_CODE"})

        ref_code = str(payload.get("referenceCode") or payload.get("id") or "").strip()
        raw_tx_id = str(payload.get("id") or payload.get("tid") or payload.get("referenceCode") or "").strip()
        tx_when = str(payload.get("transactionDate") or payload.get("when") or "").strip()
        tx_id = raw_tx_id or hashlib.sha256(
            f"{order_code}|{amount_paid}|{raw_content}|{tx_when}".encode("utf-8")
        ).hexdigest()[:24]
        gateway_name = str(payload.get("gateway") or "SePay").strip()

        res = _process_pos_vietqr_payment_tx(
            db,
            ws_id,
            "sepay",
            order_code,
            amount_paid,
            tx_id,
            ref_code=ref_code,
            raw_content=raw_content,
            gateway_name=gateway_name,
        )
        return json_response(res)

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


def _is_real_customer_email(email_val: str) -> bool:
    clean = str(email_val or "").strip().lower()
    if not clean or "@" not in clean or "." not in clean:
        return False
    if clean.endswith("@phone.filedilam.vn") or clean.endswith("@khachhang.filedilam.vn"):
        return False
    return True


def process_plan_renewal_reminders(db=None, schedule_time=None) -> dict:
    """
    Quét định kỳ (throttle tối đa 1 lần / 6 giờ qua webapp_config/renewal_reminder_state)
    để gửi Email nhắc gia hạn gói trả phí (go/plus/pro) ở mốc 7 ngày, 3 ngày và 1 ngày trước expiresAt.
    """
    if db is None:
        db = get_db()

    now = parse_to_utc_datetime(schedule_time) or datetime.now(timezone.utc)
    state_ref = db.collection("webapp_config").document("renewal_reminder_state")
    try:
        state_snap = state_ref.get()
        if state_snap.exists:
            last_run = parse_to_utc_datetime((state_snap.to_dict() or {}).get("lastRunAt"))
            if last_run and (now - last_run).total_seconds() < 6 * 3600:
                return {"skipped": True, "reason": "throttled", "reminded_count": 0}
        state_ref.set({"lastRunAt": now, "updatedAt": now}, merge=True)
    except Exception as se:
        print(f"[Renewal Reminder] Không đọc/ghi được throttle state: {se}")

    tier_names = {"go": "Cơ bản", "plus": "Nâng cao", "pro": "Chuyên nghiệp"}
    reminded_uids = []

    try:
        ent_stream = db.collection("webapp_entitlements").stream()
        for ent_doc in ent_stream:
            ent_data = ent_doc.to_dict() if hasattr(ent_doc, "to_dict") else {}
            if not isinstance(ent_data, dict):
                continue
            uid = str(ent_data.get("uid") or getattr(ent_doc, "id", "")).strip()
            if not uid:
                continue

            apps_map = ent_data.get("apps") if isinstance(ent_data.get("apps"), dict) else {}
            pos_app = apps_map.get("pos") if isinstance(apps_map.get("pos"), dict) else {}
            tier = str(pos_app.get("tier") or "").strip().lower()
            if tier not in ("go", "plus", "pro"):
                continue

            exp_dt = parse_to_utc_datetime(pos_app.get("expiresAt"))
            if not exp_dt:
                continue

            diff_seconds = (exp_dt - now).total_seconds()
            if diff_seconds <= 0 or diff_seconds > 7 * 86400:
                continue

            if diff_seconds <= 86400:
                milestone = "1d"
                days_left = 1
            elif diff_seconds <= 3 * 86400:
                milestone = "3d"
                days_left = max(2, int((diff_seconds + 86399) // 86400))
            else:
                milestone = "7d"
                days_left = max(4, int((diff_seconds + 86399) // 86400))

            exp_key = exp_dt.isoformat()
            milestone_key = f"{exp_key}:{milestone}"
            reminded_list = pos_app.get("remindedMilestones") if isinstance(pos_app.get("remindedMilestones"), list) else []
            if milestone_key in reminded_list or exp_dt.strftime("%Y-%m-%d") + f":{milestone}" in reminded_list:
                continue

            ws_docs = []
            try:
                ws_docs = list(db.collection("webapp_workspaces").where("ownerUid", "==", uid).limit(3).stream())
            except Exception:
                ws_docs = []

            ws_data = (ws_docs[0].to_dict() or {}) if ws_docs else {}
            notif_cfg = ws_data.get("notificationSettings") if isinstance(ws_data.get("notificationSettings"), dict) else {}
            if notif_cfg.get("planRenewalEmail") is False:
                continue

            candidates = [
                ent_data.get("linkedEmail"),
                pos_app.get("linkedEmail"),
                (ws_data.get("ownerProfile") or {}).get("linkedEmail") if isinstance(ws_data.get("ownerProfile"), dict) else "",
                ws_data.get("notifyEmail"),
                ent_data.get("email"),
                ws_data.get("email"),
            ]
            target_email = next((str(c).strip().lower() for c in candidates if _is_real_customer_email(c)), "")
            if not target_email:
                continue

            shop_name = escape(str(ws_data.get("shopName") or ws_data.get("name") or "Cửa hàng của bạn"))
            tier_label = escape(tier_names.get(tier, tier.upper()))
            exp_vn = (exp_dt + timedelta(hours=7)).strftime("%d/%m/%Y")
            renew_url = "https://filedilam.web.app/?view=renew"

            subject = f"[File Đi Làm] Gói {tier_names.get(tier, tier.upper())} của {ws_data.get('shopName') or 'bạn'} còn {days_left} ngày ({exp_vn})"
            html_body = f"""
            <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;">
              <h2 style="margin:0 0 12px;font-size:18px;color:#0f172a;">Nhắc gia hạn gói {tier_label} — {shop_name}</h2>
              <p style="font-size:14px;line-height:1.6;margin:0 0 12px;">
                Gói <strong>{tier_label}</strong> của cửa hàng <strong>{shop_name}</strong> sẽ hết hạn vào ngày <strong>{exp_vn}</strong> (còn khoảng <strong>{days_left} ngày</strong>).
              </p>
              <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">
                Gia hạn sớm ngay hôm nay để giữ nguyên dữ liệu cửa hàng, nhân sự và được <strong>cộng dồn thêm số ngày còn lại</strong> (tặng thêm +1 tháng khi chọn 6 tháng hoặc +2 tháng khi chọn 12 tháng).
              </p>
              <div style="margin:20px 0;">
                <a href="{renew_url}" style="display:inline-block;padding:12px 22px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">
                  Gia hạn ngay 1 chạm (VietQR)
                </a>
              </div>
              <p style="font-size:12px;color:#475569;margin:16px 0 0;">
                Hỗ trợ trực tiếp qua Zalo / Hotline: 0938.134.576. Nếu bạn đã gia hạn, vui lòng bỏ qua thông báo này.
              </p>
            </div>
            """
            plain_body = (
                f"Goi {tier_names.get(tier, tier)} cua {ws_data.get('shopName') or 'cua hang'} se het han ngay {exp_vn} (con {days_left} ngay). "
                f"Gia han ngay 1 cham tai: {renew_url}"
            )

            sent = _send_smtp_html_email(target_email, subject, html_body, plain_body)
            if sent:
                updated_milestones = (reminded_list + [milestone_key])[-20:]
                try:
                    db.collection("webapp_entitlements").document(uid).set(
                        {"apps": {"pos": {"remindedMilestones": updated_milestones}}, "updatedAt": now},
                        merge=True,
                    )
                except Exception as ue:
                    print(f"[Renewal Reminder] Lỗi lưu remindedMilestones cho {uid}: {ue}")
                reminded_uids.append({"uid": uid, "milestone": milestone, "email": target_email})
    except Exception as exc:
        print(f"[Renewal Reminder] Lỗi quét gia hạn: {exc}")

    return {"skipped": False, "reminded_count": len(reminded_uids), "items": reminded_uids}


@scheduler_fn.on_schedule(**schedule_kwargs)
def check_pending_orders_reminder(event: scheduler_fn.ScheduledEvent) -> None:
    db = get_db()
    schedule_time = getattr(event, "schedule_time", None)
    process_pending_order_reminders(db, schedule_time)
    process_paid_order_retention_vouchers(db, schedule_time)
    process_plan_renewal_reminders(db, schedule_time)

