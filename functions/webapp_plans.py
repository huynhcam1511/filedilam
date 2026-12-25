"""
Cấu hình gói cước, hạn mức (Quota) và hàm mở khóa tự động cho hệ sinh thái Web App (FILE ĐI LÀM).
Tách biệt hoàn toàn với luồng Google Sheets / App Script (/copy).
"""

from datetime import datetime, timezone, timedelta

# Bảng SKU gói cước SaaS chính thức (Authoritative Server-Side Pricing)
WEBAPP_PLAN_SKUS = {
    "webapp_plan_go": {
        "name": "Gói Go — Web App File Đi Làm (1 Tháng)",
        "price": 19000,
        "appId": "pos",
        "tier": "go",
        "billing_cycle": "monthly",
        "duration_days": 30,
        "appUrl": "/",
    },
    "webapp_plan_go_yearly": {
        "name": "Gói Go — Web App File Đi Làm (1 Năm • Tiết kiệm 2 tháng)",
        "price": 190000,
        "appId": "pos",
        "tier": "go",
        "billing_cycle": "yearly",
        "duration_days": 365,
        "appUrl": "/",
    },
    "webapp_plan_plus": {
        "name": "Gói Plus — Web App File Đi Làm (1 Tháng)",
        "price": 39000,
        "appId": "pos",
        "tier": "plus",
        "billing_cycle": "monthly",
        "duration_days": 30,
        "appUrl": "/",
    },
    "webapp_plan_plus_yearly": {
        "name": "Gói Plus — Web App File Đi Làm (1 Năm • Tiết kiệm 2 tháng)",
        "price": 390000,
        "appId": "pos",
        "tier": "plus",
        "billing_cycle": "yearly",
        "duration_days": 365,
        "appUrl": "/",
    },
    "webapp_plan_pro": {
        "name": "Gói Pro — Web App File Đi Làm (1 Tháng)",
        "price": 49000,
        "appId": "pos",
        "tier": "pro",
        "billing_cycle": "monthly",
        "duration_days": 30,
        "appUrl": "/",
    },
    "webapp_plan_pro_yearly": {
        "name": "Gói Pro — Web App File Đi Làm (1 Năm • Tiết kiệm 2 tháng)",
        "price": 490000,
        "appId": "pos",
        "tier": "pro",
        "billing_cycle": "yearly",
        "duration_days": 365,
        "appUrl": "/",
    },
}

# Bảng cấu hình hạn mức tập trung cho từng phân hệ Web App (đồng bộ 100% với quota.js).
# -1 nghĩa là Không giới hạn.
_STANDARD_TIERS = {
    "free": {
        "label": "Free (0đ • Dùng thử)",
        "maxProducts": 100,
        "monthlyOrders": 300,
        "weeklyOrders": 80,
        "maxStaff": 0,
        "maxManagers": 0,
        "maxBranches": 1,
        "maxDevices": 1,
        "monthlyProActions": 15,
    },
    "go": {
        "label": "Go (19k/tháng • +2 Nhân viên)",
        "maxProducts": 300,
        "monthlyOrders": 1500,
        "weeklyOrders": 400,
        "maxStaff": 2,
        "maxManagers": 0,
        "maxBranches": 1,
        "maxDevices": 3,
        "monthlyProActions": 10,
    },
    "plus": {
        "label": "Plus (39k/tháng • 1 QL & 4 NV)",
        "maxProducts": 1000,
        "monthlyOrders": 2500,
        "weeklyOrders": 700,
        "maxStaff": 5,
        "maxManagers": 1,
        "maxBranches": 1,
        "maxDevices": 6,
        "monthlyProActions": 20,
    },
    "starter": {
        "label": "Plus (39k/tháng • 1 QL & 4 NV)",
        "maxProducts": 1000,
        "monthlyOrders": 2500,
        "weeklyOrders": 700,
        "maxStaff": 5,
        "maxManagers": 1,
        "maxBranches": 1,
        "maxDevices": 6,
        "monthlyProActions": 20,
    },
    "lifetime": {
        "label": "Pro Trọn đời (Chuỗi 5 CN)",
        "maxProducts": 5000,
        "monthlyOrders": 5000,
        "maxStaff": 20,
        "maxManagers": 5,
        "maxBranches": 5,
        "maxDevices": -1,
        "monthlyProActions": -1,
    },
    "pro": {
        "label": "Pro (99k/tháng • 5 CN, 5 QL & 15 NV)",
        "maxProducts": 5000,
        "monthlyOrders": 10000,
        "maxStaff": 20,
        "maxManagers": 5,
        "maxBranches": 5,
        "maxDevices": -1,
        "monthlyProActions": -1,
    },
}

WEBAPP_PLAN_CONFIG = {
    "default": _STANDARD_TIERS,
    "pos": _STANDARD_TIERS,
}

TIER_RANK = {"free": 0, "go": 1, "plus": 2, "starter": 2, "lifetime": 3, "pro": 3}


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
                "webapp_billing_cycle": order_data.get("webapp_billing_cycle") or "",
                "webapp_duration_days": order_data.get("webapp_duration_days") or 0,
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
        sku_cfg = WEBAPP_PLAN_SKUS.get(pid.lower())
        ptype = str(item.get("product_type") or item.get("type") or ("web_app" if sku_cfg else "")).strip().lower()
        app_id = str(item.get("webapp_app_id") or item.get("appId") or (sku_cfg["appId"] if sku_cfg else "")).strip().lower()
        tier = str(item.get("webapp_tier") or item.get("tier") or (sku_cfg["tier"] if sku_cfg else "")).strip().lower()
        billing_cycle = str(item.get("webapp_billing_cycle") or item.get("billing_cycle") or (sku_cfg["billing_cycle"] if sku_cfg else "monthly")).strip().lower()
        try:
            duration_days = int(item.get("webapp_duration_days") or item.get("duration_days") or (sku_cfg["duration_days"] if sku_cfg else (365 if billing_cycle == "yearly" else 30)))
        except (ValueError, TypeError):
            duration_days = 365 if billing_cycle == "yearly" else 30
        app_url = str(item.get("webapp_url") or item.get("appUrl") or (sku_cfg["appUrl"] if sku_cfg else "")).strip()
        industry = str(item.get("webapp_industry") or "").strip().lower()
        modules = item.get("webapp_modules") if isinstance(item.get("webapp_modules"), list) else []
        version = str(item.get("webapp_version") or "").strip()
        pname = str(item.get("product_name") or (sku_cfg["name"] if sku_cfg else "") or order_data.get("product_name") or "Web App").strip()

        if db and pid and not sku_cfg and (not ptype or not app_id or not tier):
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
            clean_tier = tier if tier in ("free", "go", "starter", "plus", "pro", "lifetime") else "plus"
            clean_url = app_url or "/"
            webapp_items.append({
                "product_id": pid,
                "product_name": pname,
                "appId": clean_app,
                "tier": clean_tier,
                "billing_cycle": billing_cycle,
                "duration_days": max(1, duration_days),
                "appUrl": clean_url,
                "industry": industry or "all_industries",
                "modules": [str(m).strip() for m in modules if str(m).strip()],
                "version": version or "v1.2.0",
            })

    return webapp_items


def _merge_tier_and_expiry(prev_plan: dict, new_payload: dict, now_dt) -> dict:
    """Merge tier, limits, billingCycle và cộng dồn expiresAt cho 1 gói (app hoặc từng ngành)."""
    prev = prev_plan if isinstance(prev_plan, dict) else {}
    prev_tier = str(prev.get("tier") or "free").lower()
    new_tier = str(new_payload.get("tier") or "starter").lower()

    merged = dict(prev)
    merged.update(new_payload)

    duration_days = max(1, int(new_payload.get("duration_days") or 30))
    if not should_upgrade_tier(prev_tier, new_tier):
        merged["tier"] = prev_tier
        merged["limits"] = prev.get("limits") or new_payload.get("limits")
        merged["expiresAt"] = prev.get("expiresAt")
        merged["billingCycle"] = prev.get("billingCycle") or new_payload.get("billingCycle")
    elif new_tier in ("go", "plus", "pro") and prev_tier == new_tier:
        prev_exp = prev.get("expiresAt")
        base_dt = prev_exp if isinstance(prev_exp, datetime) and prev_exp > now_dt else now_dt
        merged["expiresAt"] = base_dt + timedelta(days=duration_days)

    return merged


def _merge_app_entitlement(prev_data: dict, new_payload: dict, now_dt) -> dict:
    """Cộng dồn industries, industryPlans (tách từng ngành) & modules đã mua."""
    prev = prev_data if isinstance(prev_data, dict) else {}

    prev_inds = list(prev.get("industries") or [])
    if prev.get("industry") and prev["industry"] not in prev_inds:
        prev_inds.append(prev["industry"])
    new_ind = str(new_payload.get("industry") or "").strip().lower()
    if new_ind and new_ind not in prev_inds:
        prev_inds.append(new_ind)

    prev_mods = [str(m).strip() for m in (prev.get("modules") or []) if str(m).strip()]
    for m in (new_payload.get("modules") or []):
        ms = str(m).strip()
        if ms and ms not in prev_mods:
            prev_mods.append(ms)

    merged = _merge_tier_and_expiry(prev, new_payload, now_dt)
    merged["industries"] = prev_inds
    merged["modules"] = prev_mods

    # Tách hạn & tier độc lập cho từng ngành cụ thể khi khách mua nhiều ngành khác nhau trên 1 Gmail
    ind_plans = dict(prev.get("industryPlans") or {})
    if new_ind and new_ind != "all_industries":
        ind_payload = {
            "tier": new_payload.get("tier"),
            "billingCycle": new_payload.get("billingCycle"),
            "duration_days": new_payload.get("duration_days"),
            "limits": new_payload.get("limits"),
            "version": new_payload.get("version"),
            "lastOrderId": new_payload.get("lastOrderId"),
            "updatedAt": new_payload.get("updatedAt"),
            "expiresAt": new_payload.get("expiresAt"),
        }
        ind_plans[new_ind] = _merge_tier_and_expiry(ind_plans.get(new_ind), ind_payload, now_dt)
    merged["industryPlans"] = ind_plans

    return merged


def unlock_webapp_entitlements(db, order_data: dict, order_id: str = "", now=None) -> list:
    """
    Mở khóa gói Web App tự động sau khi đơn hàng thanh toán thành công (PAID).
    - Cộng dồn industries & modules vào webapp_entitlements/{uid} (hoặc webapp_pending_entitlements/{email}).
    """
    if db is None or not isinstance(order_data, dict):
        return []

    webapp_items = extract_webapp_items_from_order(db, order_data)
    if not webapp_items:
        return []

    now_dt = now or datetime.now(timezone.utc)
    uid = str(order_data.get("user_id") or "").strip()
    email = str(order_data.get("customer_email") or "").strip().lower()
    phone = str(order_data.get("customer_phone") or "").strip()
    order_ref_id = str(order_id or order_data.get("id") or "").strip()
    paid_amount = int(order_data.get("amount") or 0)

    unlocked = []
    for item in webapp_items:
        app_id = item["appId"]
        new_tier = item["tier"]
        duration_days = max(1, int(item.get("duration_days") or 30))
        billing_cycle = str(item.get("billing_cycle") or ("yearly" if duration_days >= 300 else "monthly")).lower()
        limits = get_plan_limits(app_id, new_tier)
        expires_at = (now_dt + timedelta(days=duration_days)) if new_tier in ("go", "plus", "pro") else None
        item_industry = str(item.get("industry") or order_data.get("webapp_industry") or "all_industries").strip().lower()
        item_version = str(item.get("version") or order_data.get("webapp_version") or "v1.2.0").strip()

        app_payload = {
            "tier": new_tier,
            "billingCycle": billing_cycle,
            "duration_days": duration_days,
            "limits": limits,
            "industry": item_industry,
            "modules": item.get("modules") or [],
            "version": item_version,
            "lastOrderId": order_ref_id,
            "updatedAt": now_dt,
            "expiresAt": expires_at,
        }

        history_entry = {
            "orderId": order_ref_id,
            "tier": new_tier,
            "billingCycle": billing_cycle,
            "industry": item_industry,
            "version": item_version,
            "amount": paid_amount,
            "paidAt": now_dt,
        }

        def _append_history(prev_doc: dict):
            prev_hist = list(prev_doc.get("paymentHistory") or [])
            if order_ref_id and any(str(h.get("orderId") or "") == order_ref_id for h in prev_hist if isinstance(h, dict)):
                return prev_hist, int(prev_doc.get("totalSpent") or 0)
            prev_hist.insert(0, history_entry)
            new_total = int(prev_doc.get("totalSpent") or 0) + max(0, paid_amount)
            return prev_hist[:50], new_total

        if uid:
            ent_ref = db.collection("webapp_entitlements").document(uid)
            ent_doc = ent_ref.get()
            existing = ent_doc.to_dict() if ent_doc.exists else {}
            apps_map = dict(existing.get("apps") or {})
            apps_map[app_id] = _merge_app_entitlement(apps_map.get(app_id), app_payload, now_dt)
            new_hist, new_total = _append_history(existing)

            update_doc = {
                "uid": uid,
                "email": email or str(existing.get("email") or ""),
                "apps": apps_map,
                "paymentHistory": new_hist,
                "totalSpent": new_total,
                "lastOrderId": order_ref_id,
                "lastPaidAt": now_dt,
                "lastIndustry": item_industry,
                "updatedAt": now_dt,
            }
            if phone:
                update_doc["phone"] = phone
            ent_ref.set(update_doc, merge=True)
        elif email and "@" in email:
            pend_ref = db.collection("webapp_pending_entitlements").document(email)
            pend_doc = pend_ref.get()
            existing = pend_doc.to_dict() if pend_doc.exists else {}
            apps_map = dict(existing.get("apps") or {})
            apps_map[app_id] = _merge_app_entitlement(apps_map.get(app_id), app_payload, now_dt)
            new_hist, new_total = _append_history(existing)

            pend_ref.set({
                "email": email,
                "apps": apps_map,
                "paymentHistory": new_hist,
                "totalSpent": new_total,
                "lastOrderId": order_ref_id,
                "lastPaidAt": now_dt,
                "lastIndustry": item_industry,
                "updatedAt": now_dt,
            }, merge=True)

        unlocked.append(item)

    return unlocked
