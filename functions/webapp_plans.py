"""
Cấu hình gói cước, hạn mức (Quota) và hàm mở khóa tự động cho hệ sinh thái Web App (FILE ĐI LÀM).
Tách biệt hoàn toàn với luồng Google Sheets / App Script (/copy).
"""

from datetime import datetime, timezone, timedelta

# Phiên bản bảng giá dùng cho Price Snapshot & Grandfathering
PLAN_VERSION = "2026-12-v1"
CORE_VERSION = "v2.1.0"

# Bảng SKU gói cước SaaS chính thức (Authoritative Server-Side Pricing)
WEBAPP_PLAN_SKUS = {
    "webapp_plan_go": {
        "name": "Gói Cơ bản — Web App File Đi Làm (1 Tháng)",
        "price": 29000,
        "appId": "pos",
        "tier": "go",
        "billing_cycle": "monthly",
        "duration_days": 30,
        "appUrl": "/",
    },
    "webapp_plan_go_3month": {
        "name": "Gói Cơ bản — Web App File Đi Làm (3 Tháng)",
        "price": 87000,
        "appId": "pos",
        "tier": "go",
        "billing_cycle": "3month",
        "duration_days": 90,
        "appUrl": "/",
    },
    "webapp_plan_go_6month": {
        "name": "Gói Cơ bản — Web App File Đi Làm (6 Tháng • Tặng +1 tháng)",
        "price": 174000,
        "appId": "pos",
        "tier": "go",
        "billing_cycle": "6month",
        "duration_days": 210,
        "appUrl": "/",
    },
    "webapp_plan_go_yearly": {
        "name": "Gói Cơ bản — Web App File Đi Làm (12 Tháng • Tặng +2 tháng)",
        "price": 348000,
        "appId": "pos",
        "tier": "go",
        "billing_cycle": "yearly",
        "duration_days": 420,
        "appUrl": "/",
    },
    "webapp_plan_go_2year": {
        "name": "Gói Cơ bản — Web App File Đi Làm (2 Năm • Tiết kiệm 5 tháng)",
        "price": 550000,
        "appId": "pos",
        "tier": "go",
        "billing_cycle": "biennial",
        "duration_days": 730,
        "appUrl": "/",
    },
    "webapp_plan_plus": {
        "name": "Gói Nâng cao — Web App File Đi Làm (1 Tháng)",
        "price": 49000,
        "appId": "pos",
        "tier": "plus",
        "billing_cycle": "monthly",
        "duration_days": 30,
        "appUrl": "/",
    },
    "webapp_plan_plus_3month": {
        "name": "Gói Nâng cao — Web App File Đi Làm (3 Tháng)",
        "price": 147000,
        "appId": "pos",
        "tier": "plus",
        "billing_cycle": "3month",
        "duration_days": 90,
        "appUrl": "/",
    },
    "webapp_plan_plus_6month": {
        "name": "Gói Nâng cao — Web App File Đi Làm (6 Tháng • Tặng +1 tháng)",
        "price": 294000,
        "appId": "pos",
        "tier": "plus",
        "billing_cycle": "6month",
        "duration_days": 210,
        "appUrl": "/",
    },
    "webapp_plan_plus_yearly": {
        "name": "Gói Nâng cao — Web App File Đi Làm (12 Tháng • Tặng +2 tháng)",
        "price": 588000,
        "appId": "pos",
        "tier": "plus",
        "billing_cycle": "yearly",
        "duration_days": 420,
        "appUrl": "/",
    },
    "webapp_plan_plus_2year": {
        "name": "Gói Nâng cao — Web App File Đi Làm (2 Năm • Tiết kiệm 5 tháng)",
        "price": 890000,
        "appId": "pos",
        "tier": "plus",
        "billing_cycle": "biennial",
        "duration_days": 730,
        "appUrl": "/",
    },
    "webapp_plan_pro": {
        "name": "Gói Chuyên nghiệp — Web App File Đi Làm (1 Tháng)",
        "price": 99000,
        "appId": "pos",
        "tier": "pro",
        "billing_cycle": "monthly",
        "duration_days": 30,
        "appUrl": "/",
    },
    "webapp_plan_pro_3month": {
        "name": "Gói Chuyên nghiệp — Web App File Đi Làm (3 Tháng)",
        "price": 297000,
        "appId": "pos",
        "tier": "pro",
        "billing_cycle": "3month",
        "duration_days": 90,
        "appUrl": "/",
    },
    "webapp_plan_pro_6month": {
        "name": "Gói Chuyên nghiệp — Web App File Đi Làm (6 Tháng • Tặng +1 tháng)",
        "price": 594000,
        "appId": "pos",
        "tier": "pro",
        "billing_cycle": "6month",
        "duration_days": 210,
        "appUrl": "/",
    },
    "webapp_plan_pro_yearly": {
        "name": "Gói Chuyên nghiệp — Web App File Đi Làm (12 Tháng • Tặng +2 tháng)",
        "price": 1188000,
        "appId": "pos",
        "tier": "pro",
        "billing_cycle": "yearly",
        "duration_days": 420,
        "appUrl": "/",
    },
    "webapp_plan_pro_2year": {
        "name": "Gói Chuyên nghiệp — Web App File Đi Làm (2 Năm • Tiết kiệm 5 tháng)",
        "price": 1890000,
        "appId": "pos",
        "tier": "pro",
        "billing_cycle": "biennial",
        "duration_days": 730,
        "appUrl": "/",
    },
    "webapp_addon_branch_monthly": {
        "name": "Mở thêm 1 Chi nhánh phụ (1 Tháng)",
        "price": 49000,
        "appId": "pos",
        "tier": "addon_branch",
        "billing_cycle": "monthly",
        "duration_days": 30,
        "extra_branches": 1,
        "appUrl": "/",
    },
    "webapp_addon_branch_3month": {
        "name": "Mở thêm 1 Chi nhánh phụ (3 Tháng)",
        "price": 87000,
        "appId": "pos",
        "tier": "addon_branch",
        "billing_cycle": "3month",
        "duration_days": 90,
        "extra_branches": 1,
        "appUrl": "/",
    },
    "webapp_addon_branch_6month": {
        "name": "Mở thêm 1 Chi nhánh phụ (6 Tháng • Tặng +1 tháng)",
        "price": 174000,
        "appId": "pos",
        "tier": "addon_branch",
        "billing_cycle": "6month",
        "duration_days": 210,
        "extra_branches": 1,
        "appUrl": "/",
    },
    "webapp_addon_branch_yearly": {
        "name": "Mở thêm 1 Chi nhánh phụ (12 Tháng • Tặng +2 tháng)",
        "price": 348000,
        "appId": "pos",
        "tier": "addon_branch",
        "billing_cycle": "yearly",
        "duration_days": 420,
        "extra_branches": 1,
        "appUrl": "/",
    },
    "webapp_addon_warehouse_3month": {
        "name": "Mở thêm 1 Kho hàng (3 Tháng)",
        "price": 57000,
        "appId": "pos",
        "tier": "addon_warehouse",
        "billing_cycle": "3month",
        "duration_days": 90,
        "extra_warehouses": 1,
        "appUrl": "/",
    },
    "webapp_addon_warehouse_6month": {
        "name": "Mở thêm 1 Kho hàng (6 Tháng • Tặng +1 tháng)",
        "price": 114000,
        "appId": "pos",
        "tier": "addon_warehouse",
        "billing_cycle": "6month",
        "duration_days": 210,
        "extra_warehouses": 1,
        "appUrl": "/",
    },
    "webapp_addon_warehouse_yearly": {
        "name": "Mở thêm 1 Kho hàng (12 Tháng • Tặng +2 tháng)",
        "price": 228000,
        "appId": "pos",
        "tier": "addon_warehouse",
        "billing_cycle": "yearly",
        "duration_days": 420,
        "extra_warehouses": 1,
        "appUrl": "/",
    },
    "webapp_addon_manager_3month": {
        "name": "Mở thêm 1 Quản lý (3 Tháng)",
        "price": 45000,
        "appId": "pos",
        "tier": "addon_manager",
        "billing_cycle": "3month",
        "duration_days": 90,
        "extra_managers": 1,
        "extra_staff": 1,
        "appUrl": "/",
    },
    "webapp_addon_manager_6month": {
        "name": "Mở thêm 1 Quản lý (6 Tháng • Tặng +1 tháng)",
        "price": 90000,
        "appId": "pos",
        "tier": "addon_manager",
        "billing_cycle": "6month",
        "duration_days": 210,
        "extra_managers": 1,
        "extra_staff": 1,
        "appUrl": "/",
    },
    "webapp_addon_manager_yearly": {
        "name": "Mở thêm 1 Quản lý (12 Tháng • Tặng +2 tháng)",
        "price": 180000,
        "appId": "pos",
        "tier": "addon_manager",
        "billing_cycle": "yearly",
        "duration_days": 420,
        "extra_managers": 1,
        "extra_staff": 1,
        "appUrl": "/",
    },
    "webapp_addon_staff_monthly": {
        "name": "Mở thêm 1 Nhân viên (1 Tháng)",
        "price": 15000,
        "appId": "pos",
        "tier": "addon_staff",
        "billing_cycle": "monthly",
        "duration_days": 30,
        "extra_staff": 1,
        "appUrl": "/",
    },
    "webapp_addon_staff_3month": {
        "name": "Mở thêm 1 Nhân viên (3 Tháng)",
        "price": 27000,
        "appId": "pos",
        "tier": "addon_staff",
        "billing_cycle": "3month",
        "duration_days": 90,
        "extra_staff": 1,
        "appUrl": "/",
    },
    "webapp_addon_staff_6month": {
        "name": "Mở thêm 1 Nhân viên (6 Tháng • Tặng +1 tháng)",
        "price": 54000,
        "appId": "pos",
        "tier": "addon_staff",
        "billing_cycle": "6month",
        "duration_days": 210,
        "extra_staff": 1,
        "appUrl": "/",
    },
    "webapp_addon_staff_yearly": {
        "name": "Mở thêm 1 Nhân viên (12 Tháng • Tặng +2 tháng)",
        "price": 108000,
        "appId": "pos",
        "tier": "addon_staff",
        "billing_cycle": "yearly",
        "duration_days": 420,
        "extra_staff": 1,
        "appUrl": "/",
    },
}

# Bảng cấu hình hạn mức tập trung cho từng phân hệ Web App (đồng bộ 100% với quota.js).
# -1 nghĩa là Không giới hạn.
_STANDARD_TIERS = {
    "free": {
        "label": "Free (0đ • Khởi đầu)",
        "maxProducts": 200,
        "monthlyOrders": 1500,
        "weeklyOrders": -1,
        "maxStaff": 1,
        "maxManagers": 0,
        "maxBranches": 1,
        "maxWarehouses": 1,
        "maxOwnerDevices": 3,
        "maxStaffDevices": 1,
        "maxDevices": 4,
        "monthlyProActions": 30,
        "historyDaysLimit": 30,
        "shiftsPayroll": True,
        "codReconcile": False,
        "autoBomDeduct": True,
        "comboProduction": True,
        "customRoles": False,
        "gpsLock": False,
        "auditLog": False,
    },
    "go": {
        "label": "Go (29k/tháng • 4 Nhân viên)",
        "maxProducts": 600,
        "monthlyOrders": 4000,
        "weeklyOrders": -1,
        "maxStaff": 4,
        "maxManagers": 0,
        "maxBranches": 1,
        "maxWarehouses": 1,
        "maxOwnerDevices": 4,
        "maxStaffDevices": 1,
        "maxDevices": 8,
        "monthlyProActions": 80,
        "historyDaysLimit": 90,
        "shiftsPayroll": True,
        "codReconcile": False,
        "autoBomDeduct": True,
        "comboProduction": True,
        "customRoles": False,
        "gpsLock": False,
        "auditLog": False,
    },
    "plus": {
        "label": "Plus (49k/tháng • 4 Quản lý & 10 Nhân viên)",
        "maxProducts": 2000,
        "monthlyOrders": 8000,
        "weeklyOrders": -1,
        "maxStaff": 14,
        "maxManagers": 4,
        "maxBranches": 1,
        "maxWarehouses": 2,
        "maxOwnerDevices": 4,
        "maxStaffDevices": 1,
        "maxDevices": 18,
        "monthlyProActions": 200,
        "historyDaysLimit": 365,
        "shiftsPayroll": True,
        "codReconcile": True,
        "autoBomDeduct": True,
        "comboProduction": True,
        "customRoles": True,
        "gpsLock": False,
        "auditLog": False,
    },
    "starter": {
        "label": "Plus (49k/tháng • 4 Quản lý & 10 Nhân viên)",
        "maxProducts": 2000,
        "monthlyOrders": 8000,
        "weeklyOrders": -1,
        "maxStaff": 14,
        "maxManagers": 4,
        "maxBranches": 1,
        "maxWarehouses": 2,
        "maxOwnerDevices": 4,
        "maxStaffDevices": 1,
        "maxDevices": 18,
        "monthlyProActions": 200,
        "historyDaysLimit": 365,
        "shiftsPayroll": True,
        "codReconcile": True,
        "autoBomDeduct": True,
        "comboProduction": True,
        "customRoles": True,
        "gpsLock": False,
        "auditLog": False,
    },
    "lifetime_plus": {
        "label": "Plus Trọn đời (4 Quản lý & 10 Nhân viên)",
        "maxProducts": 2000,
        "monthlyOrders": 8000,
        "weeklyOrders": -1,
        "maxStaff": 14,
        "maxManagers": 4,
        "maxBranches": 1,
        "maxWarehouses": 2,
        "maxOwnerDevices": 4,
        "maxStaffDevices": 1,
        "maxDevices": 18,
        "monthlyProActions": 200,
        "historyDaysLimit": 365,
        "shiftsPayroll": True,
        "codReconcile": True,
        "autoBomDeduct": True,
        "comboProduction": True,
        "customRoles": True,
        "gpsLock": False,
        "auditLog": False,
    },
    "lifetime": {
        "label": "Pro Trọn đời (5 Chi nhánh, 8 Quản lý & 30 Nhân viên)",
        "maxProducts": 5000,
        "monthlyOrders": 20000,
        "weeklyOrders": -1,
        "maxStaff": 38,
        "maxManagers": 8,
        "maxBranches": 5,
        "maxWarehouses": 5,
        "maxOwnerDevices": 4,
        "maxStaffDevices": 1,
        "maxDevices": -1,
        "monthlyProActions": -1,
        "historyDaysLimit": -1,
        "shiftsPayroll": True,
        "codReconcile": True,
        "autoBomDeduct": True,
        "comboProduction": True,
        "customRoles": True,
        "gpsLock": True,
        "auditLog": True,
    },
    "lifetime_pro": {
        "label": "Pro Trọn đời (5 Chi nhánh, 8 Quản lý & 30 Nhân viên)",
        "maxProducts": 5000,
        "monthlyOrders": 20000,
        "weeklyOrders": -1,
        "maxStaff": 38,
        "maxManagers": 8,
        "maxBranches": 5,
        "maxWarehouses": 5,
        "maxOwnerDevices": 4,
        "maxStaffDevices": 1,
        "maxDevices": -1,
        "monthlyProActions": -1,
        "historyDaysLimit": -1,
        "shiftsPayroll": True,
        "codReconcile": True,
        "autoBomDeduct": True,
        "comboProduction": True,
        "customRoles": True,
        "gpsLock": True,
        "auditLog": True,
    },
    "pro": {
        "label": "Pro (99k/tháng • 8 Quản lý & 30 Nhân viên)",
        "maxProducts": 5000,
        "monthlyOrders": 20000,
        "weeklyOrders": -1,
        "maxStaff": 38,
        "maxManagers": 8,
        "maxBranches": 2,
        "maxWarehouses": 3,
        "maxOwnerDevices": 4,
        "maxStaffDevices": 1,
        "maxDevices": -1,
        "monthlyProActions": -1,
        "historyDaysLimit": -1,
        "shiftsPayroll": True,
        "codReconcile": True,
        "autoBomDeduct": True,
        "comboProduction": True,
        "customRoles": True,
        "gpsLock": True,
        "auditLog": True,
    },
}

NUMERIC_QUOTA_KEYS = (
    "maxProducts",
    "monthlyOrders",
    "weeklyOrders",
    "maxStaff",
    "maxManagers",
    "maxBranches",
    "maxWarehouses",
    "maxDevices",
    "maxOwnerDevices",
    "maxStaffDevices",
    "monthlyProActions",
    "historyDaysLimit",
)

WEBAPP_PLAN_CONFIG = {
    "default": _STANDARD_TIERS,
    "pos": _STANDARD_TIERS,
}

TRIAL_FAIR_USE_DAYS = 7
TRIAL_FAIR_USE_LIMITS = {
    **_STANDARD_TIERS["free"],
    "label": "Dùng thử 7 ngày (Fair Use)",
    "maxProducts": 2000,
    "monthlyOrders": 5000,
    "weeklyOrders": -1,
    "maxStaff": 4,
    "maxManagers": 1,
    "maxBranches": 1,
    "maxWarehouses": 1,
    "maxOwnerDevices": 3,
    "maxStaffDevices": 1,
    "maxDevices": 7,
    "monthlyProActions": 200,
    "historyDaysLimit": 365,
    "shiftsPayroll": True,
    "codReconcile": True,
    "autoBomDeduct": True,
    "comboProduction": True,
    "customRoles": True,
    "gpsLock": False,
    "auditLog": False,
}

TIER_RANK = {
    "free": 0,
    "go": 1,
    "plus": 2,
    "starter": 2,
    "lifetime_plus": 2,
    "lifetime": 3,
    "lifetime_pro": 3,
    "pro": 3,
}

BASE_PLAN_TIERS = ("free", "go", "starter", "plus", "pro", "lifetime", "lifetime_plus", "lifetime_pro")
ADDON_PLAN_TIERS = ("addon_branch", "addon_warehouse", "addon_manager", "addon_staff")


def parse_to_utc_datetime(dt_val):
    """Chuyển đổi linh hoạt datetime, Timestamp, số hoặc chuỗi ISO về datetime UTC."""
    if not dt_val:
        return None
    if isinstance(dt_val, datetime):
        return dt_val if dt_val.tzinfo else dt_val.replace(tzinfo=timezone.utc)
    if hasattr(dt_val, "to_datetime"):
        d = dt_val.to_datetime()
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    if hasattr(dt_val, "seconds") and isinstance(getattr(dt_val, "seconds", None), (int, float)):
        return datetime.fromtimestamp(float(dt_val.seconds), tz=timezone.utc)
    if isinstance(dt_val, (int, float)):
        ts = float(dt_val)
        if abs(ts) > 1e11:
            ts = ts / 1000.0
        return datetime.fromtimestamp(ts, tz=timezone.utc)
    if isinstance(dt_val, str):
        cleaned = dt_val.strip().replace("Z", "+00:00")
        try:
            d = datetime.fromisoformat(cleaned)
            return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
        except Exception:
            return None
    return None


def get_first_time_bonus_months_from_config(db) -> int:
    """Đọc cấu hình thưởng kích hoạt lần đầu từ webapp_config/pos (mặc định 1 tháng)."""
    if db is None:
        return 1
    try:
        cfg_snap = db.collection("webapp_config").document("pos").get()
        if not cfg_snap.exists:
            return 1
        cfg = cfg_snap.to_dict() or {}
        if cfg.get("firstTimeBonusEnabled") is False:
            return 0
        raw_val = cfg.get("firstTimeBonusMonths")
        if raw_val is None:
            return 1
        return max(0, int(raw_val))
    except Exception as exc:
        print(f"[WebApp] Lỗi đọc webapp_config/pos firstTimeBonusMonths: {exc}")
        return 1


def has_prior_paid_base_order(payment_history) -> bool:
    """Kiểm tra khách đã có đơn mua gói cơ bản (go/plus/pro/starter/lifetime*) trước đó chưa."""
    if not isinstance(payment_history, list):
        return False
    paid_base_tiers = {"go", "plus", "pro", "starter", "lifetime", "lifetime_plus", "lifetime_pro"}
    for entry in payment_history:
        if not isinstance(entry, dict):
            continue
        t = str(entry.get("tier") or "").strip().lower()
        if t in paid_base_tiers:
            return True
    return False


def calculate_subscription_months(
    billing_cycle: str,
    is_first_paid_order: bool = False,
    first_time_bonus_months: int = 1,
    qty: int = 1,
) -> dict:
    """Công thức tặng tháng 2 tầng: totalMonths = paidMonths + cycleBonusMonths + (firstTimeBonusMonths nếu lần đầu)."""
    clean_cycle = str(billing_cycle or "6month").strip().lower()
    if clean_cycle == "monthly":
        paid_months, cycle_bonus = 1, 0
    elif clean_cycle in ("3month", "3months", "quarter"):
        paid_months, cycle_bonus = 3, 0
    elif clean_cycle in ("yearly", "annual", "year", "12month"):
        paid_months, cycle_bonus = 12, 2
    elif clean_cycle in ("biennial", "2year", "2_year", "2years"):
        paid_months, cycle_bonus = 24, 5
    else:
        paid_months, cycle_bonus = 6, 1

    safe_qty = max(1, int(qty or 1))
    safe_first = max(0, int(first_time_bonus_months or 0))
    applied_first = safe_first if is_first_paid_order else 0
    total_months = (paid_months + cycle_bonus) * safe_qty + applied_first
    return {
        "paidMonths": paid_months * safe_qty,
        "cycleBonusMonths": cycle_bonus * safe_qty,
        "firstTimeBonusMonths": applied_first,
        "totalMonths": total_months,
        "duration_days": total_months * 30,
    }


def get_plan_limits(app_id: str, tier: str) -> dict:
    """Trả về bản sao cấu hình hạn mức cho (app_id, tier)."""
    clean_app = str(app_id or "default").strip().lower()
    clean_tier = str(tier or "free").strip().lower()
    if clean_tier == "starter":
        clean_tier = "plus"
    app_cfg = WEBAPP_PLAN_CONFIG.get(clean_app) or WEBAPP_PLAN_CONFIG["default"]
    limits = app_cfg.get(clean_tier) or app_cfg["free"]
    return dict(limits)


def merge_grandfathered_limits(standard_base: dict, locked_limits: dict) -> dict:
    """
    Merge hạn mức Grandfathering theo quy tắc bảo toàn & tự nâng lên mức chuẩn mới cao hơn:
    lấy max(standard_base[k], locked_limits[k]), trong đó -1 (không giới hạn) luôn thắng.
    """
    merged = dict(standard_base or get_plan_limits("pos", "free"))
    if not isinstance(locked_limits, dict):
        return merged
    for key, raw_locked in locked_limits.items():
        if key in NUMERIC_QUOTA_KEYS:
            try:
                locked_val = int(raw_locked)
            except (TypeError, ValueError):
                continue
            base_raw = merged.get(key)
            if base_raw is None:
                merged[key] = locked_val
                continue
            try:
                base_val = int(base_raw)
            except (TypeError, ValueError):
                merged[key] = locked_val
                continue
            if base_val == -1 or locked_val == -1:
                merged[key] = -1
            else:
                merged[key] = max(base_val, locked_val)
        elif raw_locked is not None:
            merged[key] = raw_locked
    return merged


def resolve_trial_window_state(
    tier: str = "free",
    entitlement=None,
    active_ent=None,
    workspace=None,
    auth_creation_ms=None,
    auth_creation_ms_resolver=None,
    now=None,
) -> dict:
    """Giải mã trạng thái dùng thử 7 ngày (Fair Use) đồng bộ 100% với quota.js."""
    clean_tier = str(tier or "free").strip().lower()
    if clean_tier != "free":
        return {
            "isTrialActive": False,
            "phase": "paid",
            "trialDay": None,
            "daysLeft": 0,
        }

    ent_dict = entitlement if isinstance(entitlement, dict) else {}
    act_dict = active_ent if isinstance(active_ent, dict) else {}
    ws_dict = workspace if isinstance(workspace, dict) else {}

    has_prior_paid = (
        act_dict.get("hasPriorPaidBaseOrder") is True
        or ent_dict.get("hasPriorPaidBaseOrder") is True
        or has_prior_paid_base_order(ent_dict.get("paymentHistory"))
        or parse_to_utc_datetime(act_dict.get("expiresAt")) is not None
        or parse_to_utc_datetime(ent_dict.get("expiresAt")) is not None
    )
    if has_prior_paid:
        return {
            "isTrialActive": False,
            "phase": "free",
            "trialDay": None,
            "daysLeft": 0,
        }

    trial_start_dt = (
        parse_to_utc_datetime(act_dict.get("trialStartedAt"))
        or parse_to_utc_datetime(ent_dict.get("trialStartedAt"))
        or parse_to_utc_datetime(act_dict.get("createdAt"))
        or parse_to_utc_datetime(ent_dict.get("createdAt"))
        or parse_to_utc_datetime(ws_dict.get("trialStartedAt"))
        or parse_to_utc_datetime(ws_dict.get("createdAt"))
        or parse_to_utc_datetime(auth_creation_ms)
    )
    if trial_start_dt is None and callable(auth_creation_ms_resolver):
        try:
            trial_start_dt = parse_to_utc_datetime(auth_creation_ms_resolver())
        except Exception:
            trial_start_dt = None
    if trial_start_dt is None:
        return {
            "isTrialActive": False,
            "phase": "free",
            "trialDay": None,
            "daysLeft": 0,
        }

    now_utc = parse_to_utc_datetime(now) or datetime.now(timezone.utc)
    elapsed_sec = max(0.0, (now_utc - trial_start_dt).total_seconds())
    diff_days = int(elapsed_sec // 86400)
    if diff_days >= TRIAL_FAIR_USE_DAYS:
        return {
            "isTrialActive": False,
            "phase": "free",
            "trialDay": None,
            "daysLeft": 0,
        }

    return {
        "isTrialActive": True,
        "phase": "trial_early" if diff_days < 4 else "trial_warning",
        "trialDay": diff_days + 1,
        "daysLeft": TRIAL_FAIR_USE_DAYS - diff_days,
    }


def _find_owner_workspace_data(db_conn, owner_uid: str, industry_id: str = "") -> dict:
    if db_conn is None or not owner_uid:
        return {}
    try:
        ws_snaps = list(db_conn.collection("webapp_workspaces").where("ownerUid", "==", owner_uid).limit(5).stream())
        ind = str(industry_id or "").strip().lower()
        first_data = {}
        for snap in ws_snaps:
            wd = snap.to_dict() or {}
            if not first_data:
                first_data = wd
            if ind and str(wd.get("industry") or "").strip().lower() == ind:
                return wd
        return first_data
    except Exception:
        return {}


def _resolve_owner_pos_limits(
    db_conn,
    owner_uid: str,
    industry_id: str = "",
    now=None,
    workspace_data=None,
    auth_creation_ms=None,
    auth_creation_ms_resolver=None,
) -> dict:
    """Giải mã hạn mức POS thực tế của Chủ tiệm (hỗ trợ Fair Use 7 ngày, industryPlans, grandfathering & add-ons)."""
    ent_doc = db_conn.collection("webapp_entitlements").document(owner_uid).get()
    ent_data = ent_doc.to_dict() if ent_doc.exists else {}
    pos_app = dict((ent_data.get("apps") or {}).get("pos") or {})
    ind = str(industry_id or "").strip().lower()
    ind_plans = pos_app.get("industryPlans") if isinstance(pos_app.get("industryPlans"), dict) else {}
    active_ent = dict(pos_app)
    if ind and ind not in ("core", "all_industries") and isinstance(ind_plans.get(ind), dict):
        active_ent.update(ind_plans[ind])

    now_utc = parse_to_utc_datetime(now) or datetime.now(timezone.utc)
    tier = str(active_ent.get("tier") or "free").strip().lower()
    if tier not in ("free", "lifetime", "lifetime_plus", "lifetime_pro"):
        exp_dt = parse_to_utc_datetime(active_ent.get("expiresAt"))
        if exp_dt and exp_dt < now_utc:
            tier = "free"

    trial_state = {"isTrialActive": False, "phase": "paid" if tier != "free" else "free", "trialDay": None, "daysLeft": 0}
    if tier == "free":
        ws_dict = workspace_data if isinstance(workspace_data, dict) else None
        has_ent_start = any(
            parse_to_utc_datetime(v) is not None
            for v in (
                active_ent.get("trialStartedAt"),
                ent_data.get("trialStartedAt"),
                active_ent.get("createdAt"),
                ent_data.get("createdAt"),
            )
        )
        if ws_dict is None and not has_ent_start:
            ws_dict = _find_owner_workspace_data(db_conn, owner_uid, ind)
        trial_state = resolve_trial_window_state(
            tier=tier,
            entitlement=ent_data,
            active_ent=active_ent,
            workspace=ws_dict,
            auth_creation_ms=auth_creation_ms,
            auth_creation_ms_resolver=auth_creation_ms_resolver,
            now=now_utc,
        )

    if tier == "free" and trial_state["isTrialActive"]:
        standard_base = dict(TRIAL_FAIR_USE_LIMITS)
    else:
        standard_base = get_plan_limits("pos", tier)

    if tier != "free" and active_ent.get("grandfathering") is True and isinstance(active_ent.get("lockedLimits"), dict):
        base = merge_grandfathered_limits(standard_base, active_ent["lockedLimits"])
    else:
        base = dict(standard_base)

    extra_staff = max(
        0,
        int(active_ent.get("extraStaff") or pos_app.get("extraStaff") or ent_data.get("extraStaff") or 0),
    )
    extra_managers = max(
        0,
        int(active_ent.get("extraManagers") or pos_app.get("extraManagers") or ent_data.get("extraManagers") or 0),
    )
    extra_branches = max(
        0,
        int(active_ent.get("extraBranches") or pos_app.get("extraBranches") or ent_data.get("extraBranches") or 0),
    )
    extra_warehouses = max(
        0,
        int(active_ent.get("extraWarehouses") or pos_app.get("extraWarehouses") or ent_data.get("extraWarehouses") or 0),
    )
    if base.get("maxManagers", 0) != -1:
        base["maxManagers"] = int(base.get("maxManagers", 0)) + extra_managers
    if base.get("maxStaff", 0) != -1:
        base["maxStaff"] = int(base.get("maxStaff", 0)) + extra_staff + extra_managers
    if base.get("maxDevices", 4) != -1:
        staff_dev_factor = max(1, int(base.get("maxStaffDevices", 1) or 1))
        base["maxDevices"] = int(base.get("maxDevices", 4)) + (extra_staff + extra_managers) * staff_dev_factor
    if base.get("maxBranches", 1) != -1:
        base["maxBranches"] = int(base.get("maxBranches", 1)) + extra_branches
    if base.get("maxWarehouses", 1) != -1:
        base["maxWarehouses"] = int(base.get("maxWarehouses", 1)) + extra_warehouses
    base["tier"] = tier
    base["extraStaff"] = extra_staff
    base["extraManagers"] = extra_managers
    base["extraBranches"] = extra_branches
    base["extraWarehouses"] = extra_warehouses
    base["isTrialActive"] = trial_state["isTrialActive"]
    base["trialPhase"] = trial_state["phase"]
    base["trialDay"] = trial_state["trialDay"]
    base["trialDaysLeft"] = trial_state["daysLeft"]
    return base


def build_plan_snapshot(app_id: str, tier: str, billing_cycle: str, paid_amount: int, duration_days: int) -> dict:
    """Tạo snapshot giá & hạn mức tại thời điểm mua để bảo toàn quyền lợi (Grandfathering)."""
    clean_cycle = str(billing_cycle or "monthly").strip().lower()
    amt = max(0, int(paid_amount or 0))
    days = max(1, int(duration_days or 30))
    if clean_cycle in ("yearly", "annual", "year"):
        months = 12
    elif clean_cycle in ("6month", "6months", "half_year"):
        months = 6
    elif clean_cycle in ("3month", "3months", "quarter"):
        months = 3
    elif clean_cycle in ("biennial", "2year", "2_year", "2years"):
        months = 24
    elif clean_cycle == "monthly":
        months = 1
    else:
        months = 24 if days >= 700 else (12 if days >= 300 else max(1, round(days / 30)))
    monthly_equiv = round(amt / months) if months > 0 else amt
    return {
        "planVersion": PLAN_VERSION,
        "lockedPrice": {
            "amount": amt,
            "billingCycle": clean_cycle,
            "monthlyEquivalent": monthly_equiv,
            "currency": "VND",
        },
        "lockedLimits": get_plan_limits(app_id, tier),
        "grandfathering": True,
    }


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
                "extra_branches": order_data.get("extra_branches") or order_data.get("extraBranches") or 0,
                "extra_warehouses": order_data.get("extra_warehouses") or order_data.get("extraWarehouses") or 0,
                "extra_managers": order_data.get("extra_managers") or order_data.get("extraManagers") or 0,
                "extra_staff": order_data.get("extra_staff") or order_data.get("extraStaff") or 0,
                "qty": order_data.get("qty") if order_data.get("qty") is not None else (order_data.get("quantity") if order_data.get("quantity") is not None else 1),
                "price": order_data.get("amount") or 0,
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
            if tier in BASE_PLAN_TIERS or tier in ADDON_PLAN_TIERS:
                clean_tier = tier
            else:
                clean_tier = "plus"
            clean_url = app_url or "/"
            raw_qty = item.get("qty") if item.get("qty") is not None else item.get("quantity")
            try:
                qty = 1 if raw_qty is None else int(raw_qty)
            except (ValueError, TypeError):
                qty = 0
            if qty <= 0:
                continue
            try:
                item_price = max(0, int(item.get("price") or (sku_cfg["price"] if sku_cfg else 0) or 0))
            except (ValueError, TypeError):
                item_price = int(sku_cfg["price"]) if sku_cfg else 0
            try:
                extra_branches = max(
                    0,
                    int(
                        item.get("extra_branches")
                        or item.get("extraBranches")
                        or (sku_cfg.get("extra_branches") if sku_cfg else 0)
                        or (1 if clean_tier == "addon_branch" else 0)
                    ),
                )
            except (ValueError, TypeError):
                extra_branches = 1 if clean_tier == "addon_branch" else 0
            try:
                extra_warehouses = max(
                    0,
                    int(
                        item.get("extra_warehouses")
                        or item.get("extraWarehouses")
                        or (sku_cfg.get("extra_warehouses") if sku_cfg else 0)
                        or (1 if clean_tier == "addon_warehouse" else 0)
                    ),
                )
            except (ValueError, TypeError):
                extra_warehouses = 1 if clean_tier == "addon_warehouse" else 0
            try:
                extra_managers = max(
                    0,
                    int(
                        item.get("extra_managers")
                        or item.get("extraManagers")
                        or (sku_cfg.get("extra_managers") if sku_cfg else 0)
                        or (1 if clean_tier == "addon_manager" else 0)
                    ),
                )
            except (ValueError, TypeError):
                extra_managers = 1 if clean_tier == "addon_manager" else 0
            try:
                extra_staff = max(
                    0,
                    int(
                        item.get("extra_staff")
                        or item.get("extraStaff")
                        or (sku_cfg.get("extra_staff") if sku_cfg else 0)
                        or (1 if clean_tier == "addon_staff" else 0)
                    ),
                )
            except (ValueError, TypeError):
                extra_staff = 1 if clean_tier == "addon_staff" else 0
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
                "version": version or CORE_VERSION,
                "qty": qty,
                "price": item_price,
                "extra_branches": extra_branches,
                "extra_warehouses": extra_warehouses,
                "extra_managers": extra_managers,
                "extra_staff": extra_staff,
            })

    return webapp_items


def _merge_tier_and_expiry(prev_plan: dict, new_payload: dict, now_dt) -> dict:
    """Merge tier, limits, billingCycle và cộng dồn expiresAt cho cả gia hạn lẫn nâng cấp gói còn hạn."""
    prev = prev_plan if isinstance(prev_plan, dict) else {}
    prev_tier = str(prev.get("tier") or "free").lower()
    new_tier = str(new_payload.get("tier") or "starter").lower()
    now_utc = parse_to_utc_datetime(now_dt) or datetime.now(timezone.utc)
    prev_exp = parse_to_utc_datetime(prev.get("expiresAt"))

    effective_prev_tier = (
        "free"
        if (prev_tier in ("go", "plus", "pro") and prev_exp is not None and prev_exp <= now_utc)
        else prev_tier
    )

    merged = dict(prev)
    merged.update(new_payload)

    duration_days = max(1, int(new_payload.get("duration_days") or 30))
    if not should_upgrade_tier(effective_prev_tier, new_tier):
        merged["tier"] = prev_tier
        prev_standard = get_plan_limits("pos", prev_tier)
        if prev.get("grandfathering") is True and isinstance(prev.get("lockedLimits"), dict):
            eff_locked = merge_grandfathered_limits(prev_standard, prev["lockedLimits"])
            merged["limits"] = dict(eff_locked)
            merged["lockedLimits"] = dict(eff_locked)
        else:
            merged["limits"] = prev.get("limits") or new_payload.get("limits")
            if prev.get("lockedLimits"):
                merged["lockedLimits"] = prev.get("lockedLimits")
        if prev.get("planVersion"):
            merged["planVersion"] = prev.get("planVersion")
        if prev.get("lockedPrice"):
            merged["lockedPrice"] = prev.get("lockedPrice")
        if "grandfathering" in prev:
            merged["grandfathering"] = prev.get("grandfathering")
        merged["expiresAt"] = prev.get("expiresAt")
        merged["billingCycle"] = prev.get("billingCycle") or new_payload.get("billingCycle")
    elif new_tier in ("go", "plus", "pro"):
        base_dt = prev_exp if (prev_exp is not None and prev_exp > now_utc) else now_utc
        merged["expiresAt"] = base_dt + timedelta(days=duration_days)
        merged["remindedMilestones"] = []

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
            "planVersion": new_payload.get("planVersion"),
            "lockedPrice": new_payload.get("lockedPrice"),
            "lockedLimits": new_payload.get("lockedLimits"),
            "grandfathering": new_payload.get("grandfathering"),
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
    - Hỗ trợ add-on (addon_branch, addon_staff) cộng dồn vào extraBranches / extraStaff (idempotent theo orderId).
    - Ghi snapshot (planVersion, lockedPrice, lockedLimits, grandfathering) cho gói chính.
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

    target_ref = None
    is_uid_target = False
    if uid:
        target_ref = db.collection("webapp_entitlements").document(uid)
        is_uid_target = True
    elif email and "@" in email:
        target_ref = db.collection("webapp_pending_entitlements").document(email)

    already_processed_before_call = False
    existing_initial = {}
    if target_ref is not None:
        try:
            snap_initial = target_ref.get()
            if snap_initial.exists:
                existing_initial = snap_initial.to_dict() or {}
                if order_ref_id:
                    init_hist = existing_initial.get("paymentHistory") or []
                    already_processed_before_call = any(
                        str(h.get("orderId") or "") == order_ref_id
                        for h in init_hist
                        if isinstance(h, dict)
                    )
        except Exception:
            already_processed_before_call = False
            existing_initial = {}

    if order_ref_id and already_processed_before_call:
        return []

    cfg_first_bonus_months = get_first_time_bonus_months_from_config(db)
    is_first_paid_base_eligible = not has_prior_paid_base_order(existing_initial.get("paymentHistory") or [])

    unlocked = []
    for item in webapp_items:
        app_id = item["appId"]
        new_tier = item["tier"]
        qty = max(1, int(item.get("qty") or 1))
        duration_days = max(1, int(item.get("duration_days") or 30))
        billing_cycle = str(item.get("billing_cycle") or ("yearly" if duration_days >= 300 else "monthly")).lower()
        item_industry = str(item.get("industry") or order_data.get("webapp_industry") or "all_industries").strip().lower()
        item_version = str(item.get("version") or order_data.get("webapp_version") or CORE_VERSION).strip()
        item_price = max(0, int(item.get("price") or 0))
        snapshot_amount = (item_price * qty) if item_price > 0 else paid_amount

        applied_bonus_meta = None
        if new_tier in ("go", "plus", "pro"):
            applied_bonus_meta = calculate_subscription_months(
                billing_cycle=billing_cycle,
                is_first_paid_order=is_first_paid_base_eligible,
                first_time_bonus_months=cfg_first_bonus_months,
                qty=qty,
            )
            duration_days = max(1, int(applied_bonus_meta["duration_days"]))
            is_first_paid_base_eligible = False

        history_entry = {
            "orderId": order_ref_id,
            "tier": new_tier,
            "billingCycle": billing_cycle,
            "industry": item_industry,
            "version": item_version,
            "amount": paid_amount,
            "paidAt": now_dt,
            "durationDays": duration_days,
        }
        if applied_bonus_meta:
            history_entry["paidMonths"] = applied_bonus_meta["paidMonths"]
            history_entry["cycleBonusMonths"] = applied_bonus_meta["cycleBonusMonths"]
            history_entry["firstTimeBonusMonths"] = applied_bonus_meta["firstTimeBonusMonths"]
            history_entry["totalMonths"] = applied_bonus_meta["totalMonths"]

        def _append_history(prev_doc: dict):
            prev_hist = list(prev_doc.get("paymentHistory") or [])
            if order_ref_id and any(str(h.get("orderId") or "") == order_ref_id for h in prev_hist if isinstance(h, dict)):
                return prev_hist, int(prev_doc.get("totalSpent") or 0)
            prev_hist.insert(0, history_entry)
            new_total = int(prev_doc.get("totalSpent") or 0) + max(0, paid_amount)
            return prev_hist[:50], new_total

        if target_ref is not None:
            ent_doc = target_ref.get()
            existing = ent_doc.to_dict() if ent_doc.exists else {}
            apps_map = dict(existing.get("apps") or {})

            if new_tier in ADDON_PLAN_TIERS:
                if not already_processed_before_call:
                    prev_app = dict(apps_map.get(app_id) or {})
                    if not prev_app:
                        prev_app = {
                            "tier": "free",
                            "limits": get_plan_limits(app_id, "free"),
                            "industry": item_industry,
                            "industries": [item_industry] if item_industry else [],
                            "modules": [],
                        }
                    if new_tier == "addon_branch":
                        inc_branches = max(1, int(item.get("extra_branches") or 1)) * qty
                        prev_app["extraBranches"] = max(0, int(prev_app.get("extraBranches") or 0)) + inc_branches
                    elif new_tier == "addon_warehouse":
                        inc_warehouses = max(1, int(item.get("extra_warehouses") or 1)) * qty
                        prev_app["extraWarehouses"] = max(0, int(prev_app.get("extraWarehouses") or 0)) + inc_warehouses
                    elif new_tier == "addon_manager":
                        inc_managers = max(1, int(item.get("extra_managers") or 1)) * qty
                        prev_app["extraManagers"] = max(0, int(prev_app.get("extraManagers") or 0)) + inc_managers
                    elif new_tier == "addon_staff":
                        inc_staff = max(1, int(item.get("extra_staff") or 1)) * qty
                        prev_app["extraStaff"] = max(0, int(prev_app.get("extraStaff") or 0)) + inc_staff
                    prev_app["lastOrderId"] = order_ref_id
                    prev_app["updatedAt"] = now_dt
                    apps_map[app_id] = prev_app
            else:
                limits = get_plan_limits(app_id, new_tier)
                expires_at = (now_dt + timedelta(days=duration_days)) if new_tier in ("go", "plus", "pro") else None
                snapshot = build_plan_snapshot(app_id, new_tier, billing_cycle, snapshot_amount, duration_days)
                app_payload = {
                    "tier": new_tier,
                    "billingCycle": billing_cycle,
                    "duration_days": duration_days,
                    "limits": limits,
                    "planVersion": snapshot["planVersion"],
                    "lockedPrice": snapshot["lockedPrice"],
                    "lockedLimits": snapshot["lockedLimits"],
                    "grandfathering": True,
                    "industry": item_industry,
                    "modules": item.get("modules") or [],
                    "version": item_version,
                    "lastOrderId": order_ref_id,
                    "updatedAt": now_dt,
                    "expiresAt": expires_at,
                    "remindedMilestones": [],
                }
                apps_map[app_id] = _merge_app_entitlement(apps_map.get(app_id), app_payload, now_dt)

            new_hist, new_total = _append_history(existing)
            if is_uid_target:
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
            else:
                update_doc = {
                    "email": email,
                    "apps": apps_map,
                    "paymentHistory": new_hist,
                    "totalSpent": new_total,
                    "lastOrderId": order_ref_id,
                    "lastPaidAt": now_dt,
                    "lastIndustry": item_industry,
                    "updatedAt": now_dt,
                }
            target_ref.set(update_doc, merge=True)

        unlocked.append(item)

    return unlocked
