"""
Cấu hình gói cước, hạn mức (Quota) và hàm mở khóa tự động cho hệ sinh thái Web App (FILE ĐI LÀM).
Tách biệt hoàn toàn với luồng Google Sheets / App Script (/copy).
"""

from datetime import datetime, timezone, timedelta

# Bảng cấu hình hạn mức tập trung cho từng phân hệ Web App.
# -1 nghĩa là Không giới hạn.
WEBAPP_PLAN_CONFIG = {
    "default": {
        "free": {
            "label": "Miễn phí",
            "maxProducts": 100,
            "monthlyOrders": 300,
            "maxStaff": 0,
            "maxBranches": 1,
            "monthlyProActions": 5,
        },
        "starter": {
            "label": "Khởi đầu (Trọn đời 1 chủ)",
            "maxProducts": -1,
            "monthlyOrders": -1,
            "maxStaff": 0,
            "maxBranches": 1,
            "monthlyProActions": 20,
        },
        "pro": {
            "label": "Mở rộng (Pro)",
            "maxProducts": -1,
            "monthlyOrders": -1,
            "maxStaff": 10,
            "maxBranches": 5,
            "monthlyProActions": -1,
        },
    },
    "pos": {
        "free": {
            "label": "Miễn phí",
            "maxProducts": 100,
            "monthlyOrders": 300,
            "maxStaff": 0,
            "maxBranches": 1,
            "monthlyProActions": 5,
        },
        "starter": {
            "label": "Khởi đầu (Trọn đời 1 chủ)",
            "maxProducts": -1,
            "monthlyOrders": -1,
            "maxStaff": 0,
            "maxBranches": 1,
            "monthlyProActions": 20,
        },
        "pro": {
            "label": "Mở rộng (Pro)",
            "maxProducts": -1,
            "monthlyOrders": -1,
            "maxStaff": 10,
            "maxBranches": 5,
            "monthlyProActions": -1,
        },
    },
}

TIER_RANK = {"free": 0, "starter": 1, "pro": 2}


def get_plan_limits(app_id: str, tier: str) -> dict:
    """Trả về bản sao cấu hình hạn mức cho (app_id, tier)."""
    clean_app = str(app_id or "default").strip().lower()
    clean_tier = str(tier or "free").strip().lower()
    app_cfg = WEBAPP_PLAN_CONFIG.get(clean_app) or WEBAPP_PLAN_CONFIG["default"]
    limits = app_cfg.get(clean_tier) or app_cfg["free"]
    return dict(limits)


def should_upgrade_tier(current_tier: str, new_tier: str) -> bool:
    """Chỉ nâng cấp lên gói bằng hoặc cao hơn, không hạ cấp nhầm."""
    cur_rank = TIER_RANK.get(str(current_tier or "free").lower(), 0)
    new_rank = TIER_RANK.get(str(new_tier or "free").lower(), 0)
    return new_rank >= cur_rank


def extract_webapp_items_from_order(db, order_data: dict) -> list:
    """
    Trích xuất danh sách sản phẩm loại 'web_app' từ đơn hàng.
    Nếu đơn hàng thiếu metadata (appId/tier/appUrl), tự tra cứu bổ sung từ collection 'products'.
    """
    if not isinstance(order_data, dict):
        return []

    raw_items = []
    if isinstance(order_data.get("items"), list) and order_data["items"]:
        raw_items = order_data["items"]
    else:
        raw_items = [
            {
                "product_id": order_data.get("product_id") or "",
                "product_name": order_data.get("product_name") or "",
                "product_type": order_data.get("product_type") or order_data.get("type") or "",
                "webapp_app_id": order_data.get("webapp_app_id") or "",
                "webapp_tier": order_data.get("webapp_tier") or "",
                "webapp_url": order_data.get("webapp_url") or "",
                "webapp_industry": order_data.get("webapp_industry") or "",
                "webapp_modules": order_data.get("webapp_modules") or [],
                "webapp_version": order_data.get("webapp_version") or "",
            }
        ]

    webapp_items = []
    for item in raw_items:
        if not isinstance(item, dict):
            continue
        pid = str(item.get("product_id") or "").strip()
        ptype = str(item.get("product_type") or item.get("type") or "").strip().lower()
        app_id = str(item.get("webapp_app_id") or item.get("appId") or "").strip().lower()
        tier = str(item.get("webapp_tier") or item.get("tier") or "").strip().lower()
        app_url = str(item.get("webapp_url") or item.get("appUrl") or "").strip()
        industry = str(item.get("webapp_industry") or "").strip().lower()
        modules = item.get("webapp_modules") if isinstance(item.get("webapp_modules"), list) else []
        version = str(item.get("webapp_version") or "").strip()
        pname = str(item.get("product_name") or order_data.get("product_name") or "Web App").strip()

        if db and pid and (not ptype or not app_id or not tier):
            try:
                p_doc = db.collection("products").document(pid).get()
                if p_doc.exists:
                    pdata = p_doc.to_dict() or {}
                    if not ptype:
                        ptype = str(pdata.get("type") or "").strip().lower()
                    if not app_id:
                        app_id = str(pdata.get("webapp_app_id") or pdata.get("appId") or "").strip().lower()
                    if not tier:
                        tier = str(pdata.get("webapp_tier") or pdata.get("tier") or "").strip().lower()
                    if not app_url:
                        app_url = str(pdata.get("webapp_url") or pdata.get("appUrl") or pdata.get("sheetUrl") or "").strip()
                    if not industry:
                        industry = str(pdata.get("webapp_industry") or "").strip().lower()
                    if not modules and isinstance(pdata.get("webapp_modules"), list):
                        modules = pdata.get("webapp_modules")
                    if not version:
                        version = str(pdata.get("webapp_version") or "").strip()
                    if not pname or pname == "Web App":
                        pname = str(pdata.get("name") or pname).strip()
            except Exception as exc:
                print(f"[WebApp] Lỗi tra cứu product {pid}: {exc}")

        if ptype == "web_app":
            clean_app = app_id or "pos"
            clean_tier = tier if tier in ("free", "starter", "pro") else "starter"
            clean_url = app_url or f"/{clean_app}"
            webapp_items.append({
                "product_id": pid,
                "product_name": pname,
                "appId": clean_app,
                "tier": clean_tier,
                "appUrl": clean_url,
                "industry": industry or "retail_fnb",
                "modules": [str(m).strip() for m in modules if str(m).strip()],
                "version": version or "v1.0.0",
            })

    return webapp_items


def unlock_webapp_entitlements(db, order_data: dict, order_id: str = "", now=None) -> list:
    """
    Mở khóa gói Web App tự động sau khi đơn hàng thanh toán thành công (PAID).
    - Nếu có user_id: ghi trực tiếp vào webapp_entitlements/{uid}.
    - Nếu khách mua chưa đăng nhập (chỉ có email): ghi vào webapp_pending_entitlements/{email}
      để tự động kích hoạt khi khách đăng nhập Google bằng email đó.
    """
    if db is None or not isinstance(order_data, dict):
        return []

    webapp_items = extract_webapp_items_from_order(db, order_data)
    if not webapp_items:
        return []

    now_dt = now or datetime.now(timezone.utc)
    uid = str(order_data.get("user_id") or "").strip()
    email = str(order_data.get("customer_email") or "").strip().lower()
    order_ref_id = str(order_id or order_data.get("id") or "").strip()

    unlocked = []
    for item in webapp_items:
        app_id = item["appId"]
        new_tier = item["tier"]
        limits = get_plan_limits(app_id, new_tier)
        expires_at = (now_dt + timedelta(days=30)) if new_tier == "pro" else None

        app_payload = {
            "tier": new_tier,
            "limits": limits,
            "industry": item.get("industry") or "retail_fnb",
            "modules": item.get("modules") or [],
            "version": item.get("version") or "v1.0.0",
            "lastOrderId": order_ref_id,
            "updatedAt": now_dt,
            "expiresAt": expires_at,
        }

        if uid:
            ent_ref = db.collection("webapp_entitlements").document(uid)
            ent_doc = ent_ref.get()
            existing = ent_doc.to_dict() if ent_doc.exists else {}
            apps_map = dict(existing.get("apps") or {})
            current_tier = (apps_map.get(app_id) or {}).get("tier", "free")

            if should_upgrade_tier(current_tier, new_tier):
                apps_map[app_id] = app_payload
            elif new_tier == "pro" and current_tier == "pro":
                # Gia hạn thêm 30 ngày nếu đang ở gói Pro
                prev_exp = (apps_map.get(app_id) or {}).get("expiresAt")
                base_dt = prev_exp if isinstance(prev_exp, datetime) and prev_exp > now_dt else now_dt
                app_payload["expiresAt"] = base_dt + timedelta(days=30)
                apps_map[app_id] = app_payload

            ent_ref.set({
                "uid": uid,
                "email": email,
                "apps": apps_map,
                "updatedAt": now_dt,
            }, merge=True)
        elif email and "@" in email:
            pend_ref = db.collection("webapp_pending_entitlements").document(email)
            pend_doc = pend_ref.get()
            existing = pend_doc.to_dict() if pend_doc.exists else {}
            apps_map = dict(existing.get("apps") or {})
            apps_map[app_id] = app_payload
            pend_ref.set({
                "email": email,
                "apps": apps_map,
                "updatedAt": now_dt,
            }, merge=True)

        unlocked.append(item)

    return unlocked
