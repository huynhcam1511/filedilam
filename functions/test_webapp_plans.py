import copy
import email as py_email
import email.header as py_email_header
import json
import os
import sys
import types
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

FUNCTIONS_DIR = os.path.dirname(os.path.abspath(__file__))
if FUNCTIONS_DIR not in sys.path:
    sys.path.insert(0, FUNCTIONS_DIR)

import webapp_plans  # noqa: E402


class _MockArrayUnion:
    def __init__(self, values):
        self.values = list(values or [])


class _MockArrayRemove:
    def __init__(self, values):
        self.values = list(values or [])


_SERVER_TIMESTAMP_SENTINEL = "__SERVER_TIMESTAMP__"


def _resolve_field_value(cur_val, new_val):
    if isinstance(new_val, _MockArrayUnion):
        merged = list(cur_val) if isinstance(cur_val, list) else []
        for item in new_val.values:
            if item not in merged:
                merged.append(copy.deepcopy(item))
        return merged
    if isinstance(new_val, _MockArrayRemove):
        cur_list = list(cur_val) if isinstance(cur_val, list) else []
        return [item for item in cur_list if item not in new_val.values]
    if isinstance(new_val, dict) and isinstance(cur_val, dict):
        merged = copy.deepcopy(cur_val)
        for k, v in new_val.items():
            merged[k] = _resolve_field_value(merged.get(k), v)
        return merged
    return copy.deepcopy(new_val)


class _MockDocSnapshot:
    def __init__(self, doc_id, data, ref):
        self.id = doc_id
        self._data = copy.deepcopy(data) if data is not None else None
        self.reference = ref

    @property
    def exists(self):
        return self._data is not None

    def to_dict(self):
        return copy.deepcopy(self._data) if self._data is not None else {}


class _MockDocRef:
    def __init__(self, store, col_name, doc_id):
        self._store = store
        self._col_name = col_name
        self.id = doc_id

    def collection(self, subcol_name):
        return _MockCollection(self._store, f"{self._col_name}/{self.id}/{subcol_name}")

    def get(self):
        col = self._store.setdefault(self._col_name, {})
        return _MockDocSnapshot(self.id, col.get(self.id), self)

    def set(self, data, merge=False):
        col = self._store.setdefault(self._col_name, {})
        if merge and self.id in col and isinstance(col[self.id], dict):
            updated = copy.deepcopy(col[self.id])
            for k, v in (data or {}).items():
                updated[k] = _resolve_field_value(updated.get(k), v)
            col[self.id] = updated
        else:
            fresh = {}
            for k, v in (data or {}).items():
                fresh[k] = _resolve_field_value(None, v)
            col[self.id] = fresh

    def update(self, data):
        col = self._store.setdefault(self._col_name, {})
        if self.id not in col or not isinstance(col[self.id], dict):
            raise KeyError(f"Document {self._col_name}/{self.id} not found for update")
        updated = copy.deepcopy(col[self.id])
        for k, v in (data or {}).items():
            if "." in k:
                parts = k.split(".")
                cursor = updated
                for part in parts[:-1]:
                    if not isinstance(cursor.get(part), dict):
                        cursor[part] = {}
                    cursor = cursor[part]
                cursor[parts[-1]] = _resolve_field_value(cursor.get(parts[-1]), v)
            else:
                updated[k] = _resolve_field_value(updated.get(k), v)
        col[self.id] = updated


class _MockQuery:
    def __init__(self, store, col_name, filters=None, limit_n=None):
        self._store = store
        self._col_name = col_name
        self._filters = list(filters or [])
        self._limit_n = limit_n

    def where(self, field, op, value):
        return _MockQuery(self._store, self._col_name, self._filters + [(field, op, value)], self._limit_n)

    def limit(self, count):
        return _MockQuery(self._store, self._col_name, self._filters, int(count))

    def stream(self):
        col = self._store.get(self._col_name, {})
        results = []
        for doc_id, data in col.items():
            matched = True
            for field, op, value in self._filters:
                actual = data.get(field) if isinstance(data, dict) else None
                if op == "==" and actual != value:
                    matched = False
                    break
            if matched:
                results.append(_MockDocSnapshot(doc_id, data, _MockDocRef(self._store, self._col_name, doc_id)))
                if self._limit_n is not None and len(results) >= self._limit_n:
                    break
        return results


class _MockCollection:
    def __init__(self, store, col_name):
        self._store = store
        self._col_name = col_name

    def document(self, doc_id):
        return _MockDocRef(self._store, self._col_name, str(doc_id))

    def where(self, field, op, value):
        return _MockQuery(self._store, self._col_name, [(field, op, value)])

    def stream(self):
        return _MockQuery(self._store, self._col_name).stream()


class MockFirestoreDB:
    def __init__(self, seed=None):
        self.store = copy.deepcopy(seed) if seed else {}

    def collection(self, name):
        return _MockCollection(self.store, name)


class _FakeUserRecord:
    def __init__(self, uid, email, password=None, display_name="", disabled=False):
        self.uid = uid
        self.email = email
        self.password = password
        self.display_name = display_name
        self.disabled = disabled


def _make_auth_stubs():
    state = {
        "users_by_uid": {},
        "users_by_email": {},
        "revoked_uids": [],
        "create_calls": [],
        "update_calls": [],
        "counter": 0,
    }

    def verify_id_token(token):
        if isinstance(token, str) and token.startswith("uid:"):
            uid = token.split(":", 1)[1]
            return {"uid": uid, "email": f"{uid}@gmail.com"}
        return {"uid": "uid_test_owner", "email": "owner@gmail.com"}

    def get_user_by_email(email):
        norm = str(email or "").strip().lower()
        rec = state["users_by_email"].get(norm)
        if rec is None:
            raise KeyError(f"User not found: {norm}")
        return rec

    def create_user(email=None, password=None, display_name="", disabled=False, uid=None):
        norm = str(email or "").strip().lower()
        if norm in state["users_by_email"]:
            raise ValueError(f"Email already exists: {norm}")
        state["counter"] += 1
        new_uid = uid or f"uid_staff_{state['counter']}"
        rec = _FakeUserRecord(new_uid, norm, password=password, display_name=display_name, disabled=disabled)
        state["users_by_uid"][new_uid] = rec
        state["users_by_email"][norm] = rec
        state["create_calls"].append({"uid": new_uid, "email": norm, "password": password, "display_name": display_name})
        return rec

    def update_user(uid, **kwargs):
        rec = state["users_by_uid"].get(uid)
        if rec is None:
            raise KeyError(f"User not found: {uid}")
        if "password" in kwargs:
            rec.password = kwargs["password"]
        if "display_name" in kwargs:
            rec.display_name = kwargs["display_name"]
        if "disabled" in kwargs:
            rec.disabled = bool(kwargs["disabled"])
        if "email" in kwargs:
            old_email = rec.email
            new_email = str(kwargs["email"] or "").strip().lower()
            if old_email in state["users_by_email"]:
                del state["users_by_email"][old_email]
            rec.email = new_email
            state["users_by_email"][new_email] = rec
        state["update_calls"].append({"uid": uid, **kwargs})
        return rec

    def revoke_refresh_tokens(uid):
        state["revoked_uids"].append(uid)

    return state, {
        "verify_id_token": verify_id_token,
        "get_user_by_email": get_user_by_email,
        "create_user": create_user,
        "update_user": update_user,
        "revoke_refresh_tokens": revoke_refresh_tokens,
    }


def _import_main_with_stubs(mock_db):
    """Import functions/main.py cleanly using lightweight Firebase stubs."""
    if "firebase_functions" not in sys.modules:
        ff_mod = types.ModuleType("firebase_functions")

        class _Response:
            def __init__(self, response="", status=200, headers=None, mimetype="text/plain", content_type=None, **kwargs):
                self.response = response
                self.status = status
                self.headers = headers or {}
                self.mimetype = content_type or mimetype

            def get_data(self, as_text=True):
                return self.response if as_text else str(self.response).encode("utf-8")

        class _Request:
            pass

        https_fn_mod = types.ModuleType("firebase_functions.https_fn")
        https_fn_mod.Response = _Response
        https_fn_mod.Request = _Request
        https_fn_mod.on_request = lambda *a, **kw: (lambda fn: fn)

        options_mod = types.ModuleType("firebase_functions.options")
        scheduler_mod = types.ModuleType("firebase_functions.scheduler_fn")
        scheduler_mod.on_schedule = lambda *a, **kw: (lambda fn: fn)
        scheduler_mod.ScheduledEvent = object
        scheduler_mod.Timezone = lambda tz: tz

        ff_mod.https_fn = https_fn_mod
        ff_mod.options = options_mod
        ff_mod.scheduler_fn = scheduler_mod
        sys.modules["firebase_functions"] = ff_mod
        sys.modules["firebase_functions.https_fn"] = https_fn_mod
        sys.modules["firebase_functions.options"] = options_mod
        sys.modules["firebase_functions.scheduler_fn"] = scheduler_mod

    if "firebase_admin" not in sys.modules:
        fa_mod = types.ModuleType("firebase_admin")
        fa_mod._app_inited = False

        def _get_app():
            if not fa_mod._app_inited:
                raise ValueError("not initialized")
            return object()

        def _initialize_app():
            fa_mod._app_inited = True
            return object()

        firestore_mod = types.ModuleType("firebase_admin.firestore")
        firestore_mod.client = lambda: mock_db
        firestore_mod.SERVER_TIMESTAMP = _SERVER_TIMESTAMP_SENTINEL
        firestore_mod.ArrayUnion = _MockArrayUnion
        firestore_mod.ArrayRemove = _MockArrayRemove

        auth_mod = types.ModuleType("firebase_admin.auth")

        fa_mod.get_app = _get_app
        fa_mod.initialize_app = _initialize_app
        fa_mod.firestore = firestore_mod
        fa_mod.auth = auth_mod
        sys.modules["firebase_admin"] = fa_mod
        sys.modules["firebase_admin.firestore"] = firestore_mod
        sys.modules["firebase_admin.auth"] = auth_mod

    auth_state, auth_funcs = _make_auth_stubs()
    auth_mod = sys.modules["firebase_admin.auth"]
    for fn_name, fn_impl in auth_funcs.items():
        setattr(auth_mod, fn_name, fn_impl)
    auth_mod._state = auth_state

    firestore_mod = sys.modules["firebase_admin.firestore"]
    firestore_mod.client = lambda: mock_db
    firestore_mod.SERVER_TIMESTAMP = _SERVER_TIMESTAMP_SENTINEL
    firestore_mod.ArrayUnion = _MockArrayUnion
    firestore_mod.ArrayRemove = _MockArrayRemove

    import main as main_mod  # noqa: E402
    main_mod.firestore.client = lambda: mock_db
    main_mod.firestore.SERVER_TIMESTAMP = _SERVER_TIMESTAMP_SENTINEL
    main_mod.firestore.ArrayUnion = _MockArrayUnion
    main_mod.firestore.ArrayRemove = _MockArrayRemove
    for fn_name, fn_impl in auth_funcs.items():
        setattr(main_mod.auth, fn_name, fn_impl)
    main_mod._test_auth_state = auth_state
    return main_mod


class _FakeHttpReq:
    def __init__(self, path, method="POST", body=None, headers=None):
        self.path = path
        self.method = method
        self._body = body or {}
        self.headers = headers or {"Authorization": "Bearer test-token"}

    def get_json(self, silent=True):
        return copy.deepcopy(self._body)


class TestWebAppPlansAndSkus(unittest.TestCase):
    def test_cach_2_base_skus_prices_and_durations(self):
        expected = {
            "webapp_plan_go_3month": ("go", "3month", 57000, 90),
            "webapp_plan_go_6month": ("go", "6month", 114000, 210),
            "webapp_plan_go_yearly": ("go", "yearly", 228000, 420),
            "webapp_plan_plus_3month": ("plus", "3month", 147000, 90),
            "webapp_plan_plus_6month": ("plus", "6month", 294000, 210),
            "webapp_plan_plus_yearly": ("plus", "yearly", 588000, 420),
            "webapp_plan_pro_3month": ("pro", "3month", 297000, 90),
            "webapp_plan_pro_6month": ("pro", "6month", 594000, 210),
            "webapp_plan_pro_yearly": ("pro", "yearly", 1188000, 420),
        }
        for sku, (tier, cycle, price, days) in expected.items():
            self.assertIn(sku, webapp_plans.WEBAPP_PLAN_SKUS)
            cfg = webapp_plans.WEBAPP_PLAN_SKUS[sku]
            self.assertEqual(cfg["tier"], tier)
            self.assertEqual(cfg["billing_cycle"], cycle)
            self.assertEqual(cfg["price"], price)
            self.assertEqual(cfg["duration_days"], days)

    def test_addon_branch_and_warehouse_skus(self):
        branch_expected = {
            "webapp_addon_branch_3month": ("3month", 147000, 90),
            "webapp_addon_branch_6month": ("6month", 294000, 210),
            "webapp_addon_branch_yearly": ("yearly", 588000, 420),
        }
        for sku, (cycle, price, days) in branch_expected.items():
            cfg = webapp_plans.WEBAPP_PLAN_SKUS[sku]
            self.assertEqual(cfg["tier"], "addon_branch")
            self.assertEqual(cfg["billing_cycle"], cycle)
            self.assertEqual(cfg["price"], price)
            self.assertEqual(cfg["duration_days"], days)
            self.assertEqual(cfg["extra_branches"], 1)

        wh_expected = {
            "webapp_addon_warehouse_3month": ("3month", 87000, 90),
            "webapp_addon_warehouse_6month": ("6month", 174000, 210),
            "webapp_addon_warehouse_yearly": ("yearly", 348000, 420),
        }
        for sku, (cycle, price, days) in wh_expected.items():
            cfg = webapp_plans.WEBAPP_PLAN_SKUS[sku]
            self.assertEqual(cfg["tier"], "addon_warehouse")
            self.assertEqual(cfg["billing_cycle"], cycle)
            self.assertEqual(cfg["price"], price)
            self.assertEqual(cfg["duration_days"], days)
            self.assertEqual(cfg["extra_warehouses"], 1)

        self.assertEqual(
            webapp_plans.ADDON_PLAN_TIERS,
            ("addon_branch", "addon_warehouse", "addon_staff"),
        )

    def test_legacy_skus_preserved_for_backward_compatibility(self):
        legacy_checks = {
            "webapp_plan_go": ("go", "monthly", 19000, 30),
            "webapp_plan_go_2year": ("go", "biennial", 360000, 730),
            "webapp_plan_plus": ("plus", "monthly", 49000, 30),
            "webapp_plan_plus_2year": ("plus", "biennial", 890000, 730),
            "webapp_plan_pro": ("pro", "monthly", 99000, 30),
            "webapp_plan_pro_2year": ("pro", "biennial", 1890000, 730),
            "webapp_addon_branch_monthly": ("addon_branch", "monthly", 25000, 30),
            "webapp_addon_staff_monthly": ("addon_staff", "monthly", 15000, 30),
            "webapp_addon_staff_yearly": ("addon_staff", "yearly", 150000, 365),
        }
        for sku, (tier, cycle, price, days) in legacy_checks.items():
            self.assertIn(sku, webapp_plans.WEBAPP_PLAN_SKUS)
            cfg = webapp_plans.WEBAPP_PLAN_SKUS[sku]
            self.assertEqual(cfg["tier"], tier)
            self.assertEqual(cfg["billing_cycle"], cycle)
            self.assertEqual(cfg["price"], price)
            self.assertEqual(cfg["duration_days"], days)

    def test_build_plan_snapshot_monthly_equivalent_and_warehouse_limits(self):
        cases = [
            ("go", "3month", 57000, 90, 19000, 1),
            ("go", "6month", 114000, 210, 19000, 1),
            ("go", "yearly", 228000, 420, 19000, 1),
            ("plus", "3month", 147000, 90, 49000, 1),
            ("plus", "6month", 294000, 210, 49000, 1),
            ("plus", "yearly", 588000, 420, 49000, 1),
            ("pro", "3month", 297000, 90, 99000, 5),
            ("pro", "6month", 594000, 210, 99000, 5),
            ("pro", "yearly", 1188000, 420, 99000, 5),
        ]
        for tier, cycle, amt, days, equiv, expected_wh in cases:
            snap = webapp_plans.build_plan_snapshot("pos", tier, cycle, amt, days)
            self.assertEqual(snap["lockedPrice"]["amount"], amt)
            self.assertEqual(snap["lockedPrice"]["billingCycle"], cycle)
            self.assertEqual(snap["lockedPrice"]["monthlyEquivalent"], equiv)
            self.assertEqual(snap["lockedPrice"]["currency"], "VND")
            self.assertEqual(snap["lockedLimits"]["maxWarehouses"], expected_wh)
            self.assertTrue(snap["grandfathering"])


class TestExtractionAndLimitsResolution(unittest.TestCase):
    def test_extract_webapp_items_multi_sku_and_product_fallback(self):
        db = MockFirestoreDB({
            "products": {
                "custom_pos_pack": {
                    "type": "web_app",
                    "name": "Gói Pos Tùy Chỉnh",
                    "webapp_app_id": "pos",
                    "webapp_tier": "plus",
                    "webapp_url": "/",
                    "webapp_industry": "ecom",
                }
            }
        })
        order_data = {
            "items": [
                {"product_id": "webapp_plan_plus_6month", "qty": 1, "webapp_industry": "retail_fnb"},
                {"product_id": "webapp_addon_branch_6month", "qty": 2, "webapp_industry": "retail_fnb"},
                {"product_id": "webapp_addon_warehouse_6month", "qty": 3, "webapp_industry": "retail_fnb"},
                {"product_id": "custom_pos_pack", "qty": 1, "price": 49000},
            ]
        }
        items = webapp_plans.extract_webapp_items_from_order(db, order_data)
        self.assertEqual(len(items), 4)
        self.assertEqual(items[0]["tier"], "plus")
        self.assertEqual(items[0]["duration_days"], 210)
        self.assertEqual(items[1]["tier"], "addon_branch")
        self.assertEqual(items[1]["qty"], 2)
        self.assertEqual(items[1]["extra_branches"], 1)
        self.assertEqual(items[2]["tier"], "addon_warehouse")
        self.assertEqual(items[2]["qty"], 3)
        self.assertEqual(items[2]["extra_warehouses"], 1)
        self.assertEqual(items[3]["tier"], "plus")
        self.assertEqual(items[3]["industry"], "ecom")
        self.assertEqual(items[0]["version"], "v2.0.0")
        self.assertEqual(items[3]["version"], "v2.0.0")

    def test_resolve_owner_pos_limits_with_grandfathering_and_extra_warehouses(self):
        now = datetime.now(timezone.utc)
        db = MockFirestoreDB({
            "webapp_entitlements": {
                "owner_gf": {
                    "apps": {
                        "pos": {
                            "tier": "plus",
                            "expiresAt": (now + timedelta(days=30)).isoformat(),
                            "grandfathering": True,
                            "lockedLimits": {
                                "maxBranches": 3,
                                "maxWarehouses": 2,
                                "maxStaff": 6,  # older lower limit -> upgraded to 10
                            },
                            "extraBranches": 2,
                            "extraWarehouses": 4,
                            "extraStaff": 1,
                        }
                    }
                },
                "owner_expired": {
                    "apps": {
                        "pos": {
                            "tier": "pro",
                            "expiresAt": (now - timedelta(days=2)).isoformat(),
                            "grandfathering": True,
                            "lockedLimits": {"maxWarehouses": 10, "maxBranches": 10},
                            "extraBranches": 1,
                            "extraWarehouses": 2,
                        }
                    }
                },
            }
        })
        limits = webapp_plans._resolve_owner_pos_limits(db, "owner_gf")
        self.assertEqual(limits["tier"], "plus")
        self.assertEqual(limits["maxBranches"], 5)  # 3 locked + 2 extra
        self.assertEqual(limits["maxWarehouses"], 6)  # 2 locked + 4 extra
        self.assertEqual(limits["maxStaff"], 11)  # max(10, 6) + 1 extra
        self.assertEqual(limits["extraBranches"], 2)
        self.assertEqual(limits["extraWarehouses"], 4)

        expired_limits = webapp_plans._resolve_owner_pos_limits(db, "owner_expired")
        self.assertEqual(expired_limits["tier"], "free")
        self.assertEqual(expired_limits["maxBranches"], 2)  # free base 1 + 1 extra
        self.assertEqual(expired_limits["maxWarehouses"], 3)  # free base 1 + 2 extra


class TestUnlockWebAppEntitlements(unittest.TestCase):
    def test_multi_sku_unlock_idempotency_and_second_order_accumulation(self):
        now_t1 = datetime(2026, 12, 28, 10, 0, 0, tzinfo=timezone.utc)
        db = MockFirestoreDB()
        order_1 = {
            "id": "DH-100001",
            "user_id": "uid_shop_1",
            "customer_email": "shop1@gmail.com",
            "customer_phone": "0938134576",
            "amount": 1056000,
            "webapp_industry": "retail_fnb",
            "items": [
                {"product_id": "webapp_plan_plus_6month", "qty": 1, "webapp_industry": "retail_fnb"},
                {"product_id": "webapp_addon_branch_6month", "qty": 2, "webapp_industry": "retail_fnb"},
                {"product_id": "webapp_addon_warehouse_6month", "qty": 1, "webapp_industry": "retail_fnb"},
            ],
        }

        unlocked_1 = webapp_plans.unlock_webapp_entitlements(db, order_1, order_id="DH-100001", now=now_t1)
        self.assertEqual(len(unlocked_1), 3)

        ent_1 = db.collection("webapp_entitlements").document("uid_shop_1").get().to_dict()
        pos_1 = ent_1["apps"]["pos"]
        self.assertEqual(pos_1["tier"], "plus")
        self.assertEqual(pos_1["expiresAt"], now_t1 + timedelta(days=210))
        self.assertEqual(pos_1["extraBranches"], 2)
        self.assertEqual(pos_1["extraWarehouses"], 1)
        self.assertEqual(ent_1["totalSpent"], 1056000)
        self.assertEqual(len(ent_1["paymentHistory"]), 1)
        self.assertEqual(ent_1["paymentHistory"][0]["orderId"], "DH-100001")

        # Re-calling with SAME order_id must be strictly idempotent
        now_dup = now_t1 + timedelta(minutes=5)
        unlocked_dup = webapp_plans.unlock_webapp_entitlements(db, order_1, order_id="DH-100001", now=now_dup)
        self.assertEqual(unlocked_dup, [])
        ent_after_dup = db.collection("webapp_entitlements").document("uid_shop_1").get().to_dict()
        self.assertEqual(ent_after_dup["apps"]["pos"]["expiresAt"], now_t1 + timedelta(days=210))
        self.assertEqual(ent_after_dup["apps"]["pos"]["extraBranches"], 2)
        self.assertEqual(ent_after_dup["apps"]["pos"]["extraWarehouses"], 1)
        self.assertEqual(ent_after_dup["totalSpent"], 1056000)
        self.assertEqual(len(ent_after_dup["paymentHistory"]), 1)

        # Calling with SECOND order_id accumulates add-ons and extends expiresAt
        now_t2 = now_t1 + timedelta(days=10)
        order_2 = {
            "id": "DH-100002",
            "user_id": "uid_shop_1",
            "customer_email": "shop1@gmail.com",
            "amount": 528000,
            "webapp_industry": "retail_fnb",
            "items": [
                {"product_id": "webapp_plan_plus_3month", "qty": 1, "webapp_industry": "retail_fnb"},
                {"product_id": "webapp_addon_branch_3month", "qty": 1, "webapp_industry": "retail_fnb"},
                {"product_id": "webapp_addon_warehouse_3month", "qty": 2, "webapp_industry": "retail_fnb"},
            ],
        }
        unlocked_2 = webapp_plans.unlock_webapp_entitlements(db, order_2, order_id="DH-100002", now=now_t2)
        self.assertEqual(len(unlocked_2), 3)

        ent_2 = db.collection("webapp_entitlements").document("uid_shop_1").get().to_dict()
        pos_2 = ent_2["apps"]["pos"]
        self.assertEqual(pos_2["tier"], "plus")
        self.assertEqual(pos_2["expiresAt"], now_t1 + timedelta(days=210 + 90))
        self.assertEqual(pos_2["extraBranches"], 3)
        self.assertEqual(pos_2["extraWarehouses"], 3)
        self.assertEqual(ent_2["totalSpent"], 1056000 + 528000)
        self.assertEqual(len(ent_2["paymentHistory"]), 2)

    def test_addon_only_order_preserves_existing_base_tier_and_expiry(self):
        existing_exp = datetime(2027, 6, 1, 0, 0, 0, tzinfo=timezone.utc)
        now_t = datetime(2026, 12, 28, 12, 0, 0, tzinfo=timezone.utc)
        db = MockFirestoreDB({
            "webapp_entitlements": {
                "uid_plus_user": {
                    "uid": "uid_plus_user",
                    "email": "plus@gmail.com",
                    "totalSpent": 294000,
                    "paymentHistory": [{"orderId": "DH-000001", "amount": 294000}],
                    "apps": {
                        "pos": {
                            "tier": "plus",
                            "billingCycle": "6month",
                            "expiresAt": existing_exp,
                            "limits": webapp_plans.get_plan_limits("pos", "plus"),
                            "extraBranches": 1,
                            "extraWarehouses": 0,
                        }
                    },
                }
            }
        })

        addon_order = {
            "id": "DH-200001",
            "user_id": "uid_plus_user",
            "customer_email": "plus@gmail.com",
            "amount": 147000,
            "webapp_industry": "fashion",
            "items": [
                {"product_id": "webapp_addon_branch_3month", "qty": 1, "webapp_industry": "fashion"},
            ],
        }
        unlocked = webapp_plans.unlock_webapp_entitlements(db, addon_order, order_id="DH-200001", now=now_t)
        self.assertEqual(len(unlocked), 1)

        ent = db.collection("webapp_entitlements").document("uid_plus_user").get().to_dict()
        pos = ent["apps"]["pos"]
        self.assertEqual(pos["tier"], "plus")
        self.assertEqual(pos["expiresAt"], existing_exp)
        self.assertEqual(pos["extraBranches"], 2)
        self.assertEqual(ent["totalSpent"], 294000 + 147000)


class TestMainPyOrderAndLimitsIntegration(unittest.TestCase):
    def test_main_resolve_owner_pos_limits_and_multi_sku_orders_endpoint(self):
        mock_db = MockFirestoreDB({
            "webapp_entitlements": {
                "uid_gf": {
                    "apps": {
                        "pos": {
                            "tier": "plus",
                            "expiresAt": (datetime.now(timezone.utc) + timedelta(days=60)).isoformat(),
                            "grandfathering": True,
                            "lockedLimits": {"maxWarehouses": 3, "maxStaff": 6},
                            "extraBranches": 1,
                            "extraWarehouses": 2,
                        }
                    }
                }
            }
        })
        main_mod = _import_main_with_stubs(mock_db)

        # Verify main._resolve_owner_pos_limits merges grandfathering + maxWarehouses
        resolved = main_mod._resolve_owner_pos_limits(mock_db, "uid_gf")
        self.assertEqual(resolved["maxBranches"], 2)
        self.assertEqual(resolved["maxWarehouses"], 5)  # 3 locked + 2 extra
        self.assertEqual(resolved["maxStaff"], 10)  # max(10, 6)

        # 1) Multi-SKU POST /orders: server recomputes total, preserves combined name, builds base planSnapshot
        req_multi = _FakeHttpReq(
            path="/api/orders",
            method="POST",
            body={
                "product_id": "webapp_plan_plus_6month",
                "product_name": "Gói Nâng cao (6 tháng + 1 tháng) + 1 Chi nhánh + 1 Kho",
                "product_type": "web_app",
                "amount": 1000,  # tampered client amount must be overridden by server sum
                "items": [
                    {"product_id": "webapp_plan_plus_6month", "qty": 1, "product_type": "web_app", "webapp_industry": "retail_fnb"},
                    {"product_id": "webapp_addon_branch_6month", "qty": 1, "product_type": "web_app", "webapp_industry": "retail_fnb"},
                    {"product_id": "webapp_addon_warehouse_6month", "qty": 1, "product_type": "web_app", "webapp_industry": "retail_fnb"},
                ],
                "customer_email": "owner@gmail.com",
                "customer_name": "Chủ Shop",
                "webapp_industry": "retail_fnb",
            },
        )
        res_multi = main_mod.api(req_multi)
        self.assertEqual(res_multi.status, 200)
        body_multi = json.loads(res_multi.get_data())
        self.assertEqual(body_multi["amount"], 294000 + 294000 + 174000)

        saved_order = mock_db.collection("orders").document(body_multi["order_id"]).get().to_dict()
        self.assertEqual(saved_order["product_name"], "Gói Nâng cao (6 tháng + 1 tháng) + 1 Chi nhánh + 1 Kho")
        self.assertIn("planSnapshot", saved_order)
        self.assertEqual(saved_order["planSnapshot"]["lockedPrice"]["monthlyEquivalent"], 49000)
        self.assertEqual(saved_order["planSnapshot"]["lockedLimits"]["maxWarehouses"], 1)
        self.assertEqual(saved_order["webapp_version"], "v2.0.0")
        self.assertEqual(saved_order["webapp_core_version"], "v2.0.0")

        # 2) Identical non-tampered payload reuses existing PENDING order
        req_multi_honest = copy.deepcopy(req_multi)
        req_multi_honest._body["amount"] = 294000 + 294000 + 174000
        res_reuse = main_mod.api(req_multi_honest)
        body_reuse = json.loads(res_reuse.get_data())
        self.assertTrue(body_reuse.get("reused"))
        self.assertEqual(body_reuse["order_id"], body_multi["order_id"])

        # 3) Changed add-on qty does NOT reuse stale PENDING order even if top product_id unchanged
        req_changed_qty = _FakeHttpReq(
            path="/api/orders",
            method="POST",
            body={
                "product_id": "webapp_plan_plus_6month",
                "product_name": "Gói Nâng cao + 2 Chi nhánh",
                "product_type": "web_app",
                "amount": 294000 + 2 * 294000,
                "items": [
                    {"product_id": "webapp_plan_plus_6month", "qty": 1, "product_type": "web_app", "webapp_industry": "retail_fnb"},
                    {"product_id": "webapp_addon_branch_6month", "qty": 2, "product_type": "web_app", "webapp_industry": "retail_fnb"},
                ],
                "customer_email": "owner@gmail.com",
                "webapp_industry": "retail_fnb",
            },
        )
        res_changed = main_mod.api(req_changed_qty)
        body_changed = json.loads(res_changed.get_data())
        self.assertFalse(body_changed.get("reused", False))
        self.assertNotEqual(body_changed["order_id"], body_multi["order_id"])
        self.assertEqual(body_changed["amount"], 294000 + 2 * 294000)

        # 4) Add-on-only order omits planSnapshot (never writes 'free' snapshot)
        req_addon_only = _FakeHttpReq(
            path="/api/orders",
            method="POST",
            body={
                "product_id": "webapp_addon_branch_3month",
                "product_name": "Mở thêm 1 Chi nhánh (3 Tháng)",
                "product_type": "web_app",
                "amount": 147000,
                "items": [
                    {"product_id": "webapp_addon_branch_3month", "qty": 1, "product_type": "web_app", "webapp_industry": "retail_fnb"},
                ],
                "customer_email": "owner@gmail.com",
                "webapp_industry": "retail_fnb",
            },
        )
        res_addon = main_mod.api(req_addon_only)
        self.assertEqual(res_addon.status, 200)
        body_addon = json.loads(res_addon.get_data())
        self.assertEqual(body_addon["amount"], 147000)
        saved_addon = mock_db.collection("orders").document(body_addon["order_id"]).get().to_dict()
        self.assertNotIn("planSnapshot", saved_addon)

    def test_gate2_zero_qty_rejected_in_orders_and_skipped_in_extract(self):
        mock_db = MockFirestoreDB()
        main_mod = _import_main_with_stubs(mock_db)

        # 1) Mixed items where add-on has qty: 0 -> HTTP 400 INVALID_QUANTITY
        req_mixed_zero = _FakeHttpReq(
            path="/api/orders",
            method="POST",
            body={
                "product_id": "webapp_plan_go_3month",
                "product_type": "web_app",
                "amount": 57000,
                "items": [
                    {"product_id": "webapp_plan_go_3month", "qty": 1, "product_type": "web_app"},
                    {"product_id": "webapp_addon_branch_3month", "qty": 0, "product_type": "web_app"},
                ],
                "customer_email": "owner@gmail.com",
                "webapp_industry": "retail_fnb",
            },
        )
        res_mixed = main_mod.api(req_mixed_zero)
        self.assertEqual(res_mixed.status, 400)
        self.assertEqual(json.loads(res_mixed.get_data())["error"], "INVALID_QUANTITY")

        # 2) Single item with qty: 0 -> HTTP 400 INVALID_QUANTITY
        req_single_zero = _FakeHttpReq(
            path="/api/orders",
            method="POST",
            body={
                "product_id": "webapp_addon_branch_3month",
                "product_type": "web_app",
                "amount": 0,
                "items": [
                    {"product_id": "webapp_addon_branch_3month", "qty": 0, "product_type": "web_app"},
                ],
                "customer_email": "owner@gmail.com",
                "webapp_industry": "retail_fnb",
            },
        )
        res_single = main_mod.api(req_single_zero)
        self.assertEqual(res_single.status, 400)
        self.assertEqual(json.loads(res_single.get_data())["error"], "INVALID_QUANTITY")

        # 3) Direct extract_webapp_items_from_order skips qty <= 0 items
        extracted = webapp_plans.extract_webapp_items_from_order(
            mock_db,
            {
                "items": [
                    {"product_id": "webapp_plan_go_3month", "qty": 1, "product_type": "web_app"},
                    {"product_id": "webapp_addon_branch_3month", "qty": 0, "product_type": "web_app"},
                    {"product_id": "webapp_addon_warehouse_3month", "qty": -2, "product_type": "web_app"},
                ]
            },
        )
        self.assertEqual(len(extracted), 1)
        self.assertEqual(extracted[0]["product_id"], "webapp_plan_go_3month")

    def test_gate2_send_order_success_email_multi_sku_and_addon_only_labels(self):
        mock_db = MockFirestoreDB()
        main_mod = _import_main_with_stubs(mock_db)

        multi_order = {
            "id": "DH-300001",
            "product_id": "webapp_plan_plus_6month",
            "product_name": "Gói Nâng cao (6 tháng + 1 tháng) + 1 Chi nhánh + 1 Kho",
            "product_type": "web_app",
            "amount": 762000,
            "webapp_industry": "retail_fnb",
            "items": [
                {
                    "product_id": "webapp_addon_branch_6month",
                    "product_name": "Mở thêm 1 Chi nhánh phụ (6 Tháng • Tặng +1 tháng)",
                    "product_type": "web_app",
                    "webapp_app_id": "pos",
                    "webapp_tier": "addon_branch",
                    "webapp_billing_cycle": "6month",
                    "webapp_duration_days": 210,
                    "webapp_industry": "retail_fnb",
                    "qty": 1,
                    "price": 294000,
                },
                {
                    "product_id": "webapp_plan_plus_6month",
                    "product_name": "Gói Nâng cao — Web App File Đi Làm (6 Tháng • Tặng +1 tháng)",
                    "product_type": "web_app",
                    "webapp_app_id": "pos",
                    "webapp_tier": "plus",
                    "webapp_billing_cycle": "6month",
                    "webapp_duration_days": 210,
                    "webapp_industry": "retail_fnb",
                    "qty": 1,
                    "price": 294000,
                },
                {
                    "product_id": "webapp_addon_warehouse_6month",
                    "product_name": "Mở thêm 1 Kho hàng (6 Tháng • Tặng +1 tháng)",
                    "product_type": "web_app",
                    "webapp_app_id": "pos",
                    "webapp_tier": "addon_warehouse",
                    "webapp_billing_cycle": "6month",
                    "webapp_duration_days": 210,
                    "webapp_industry": "retail_fnb",
                    "qty": 1,
                    "price": 174000,
                },
            ],
        }

        combo = main_mod.extract_combo_items(multi_order)
        self.assertEqual(len(combo), 3)
        self.assertEqual([c.get("webapp_tier") for c in combo], ["addon_branch", "plus", "addon_warehouse"])
        self.assertEqual([c.get("webapp_billing_cycle") for c in combo], ["6month", "6month", "6month"])

        captured = []

        class _FakeSmtp:
            def login(self, user, pwd):
                return None

            def sendmail(self, from_addr, to_addrs, raw_msg):
                parsed = py_email.message_from_string(raw_msg)
                decoded_parts = []
                for chunk, charset in py_email_header.decode_header(parsed.get("Subject", "")):
                    if isinstance(chunk, bytes):
                        decoded_parts.append(chunk.decode(charset or "utf-8"))
                    else:
                        decoded_parts.append(chunk)
                subj = "".join(decoded_parts)
                html_txt = ""
                plain_txt = ""
                for part in parsed.walk():
                    ctype = part.get_content_type()
                    payload = part.get_payload(decode=True)
                    if payload is None:
                        continue
                    text = payload.decode(part.get_content_charset() or "utf-8", errors="replace")
                    if ctype == "text/html":
                        html_txt = text
                    elif ctype == "text/plain":
                        plain_txt = text
                captured.append((to_addrs, subj, html_txt, plain_txt))

            def quit(self):
                return None

        with mock.patch.object(main_mod.smtplib, "SMTP_SSL", return_value=_FakeSmtp()):
            ok = main_mod.send_order_success_email("shop@gmail.com", "Chủ Shop", "DH-300001", multi_order)
            self.assertTrue(ok)
            self.assertEqual(len(captured), 1)
            _, subj, html, plain = captured[0]
            self.assertIn("Gói PLUS", subj)
            self.assertIn("6 Tháng (Tặng +1 tháng)", html)
            self.assertIn("Mở rộng Chi nhánh", html)
            self.assertIn("Mở rộng Kho hàng", html)
            self.assertNotIn("ADDON_BRANCH", subj + html + plain)
            self.assertNotIn("ADDON_WAREHOUSE", subj + html + plain)

            # Add-on-only order email renders Vietnamese label and zero raw ADDON_BRANCH
            captured.clear()
            addon_only_order = {
                "id": "DH-300002",
                "product_id": "webapp_addon_branch_3month",
                "product_name": "Mở thêm 1 Chi nhánh phụ (3 Tháng)",
                "product_type": "web_app",
                "webapp_app_id": "pos",
                "webapp_tier": "addon_branch",
                "webapp_billing_cycle": "3month",
                "webapp_industry": "retail_fnb",
                "amount": 147000,
                "items": [
                    {
                        "product_id": "webapp_addon_branch_3month",
                        "product_name": "Mở thêm 1 Chi nhánh phụ (3 Tháng)",
                        "product_type": "web_app",
                        "webapp_app_id": "pos",
                        "webapp_tier": "addon_branch",
                        "webapp_billing_cycle": "3month",
                        "webapp_industry": "retail_fnb",
                        "qty": 1,
                        "price": 147000,
                    }
                ],
            }
            ok_addon = main_mod.send_order_success_email("shop@gmail.com", "Chủ Shop", "DH-300002", addon_only_order)
            self.assertTrue(ok_addon)
            self.assertEqual(len(captured), 1)
            _, a_subj, a_html, a_plain = captured[0]
            self.assertIn("Mở rộng Chi nhánh", a_subj)
            self.assertIn("Mở rộng Chi nhánh", a_html)
            self.assertIn("3 Tháng", a_html)
            self.assertNotIn("ADDON_BRANCH", a_subj + a_html + a_plain)

    def test_e2e_minimal_pricing_items_order_to_activation_email_and_stale_combo_recovery(self):
        mock_db = MockFirestoreDB()
        main_mod = _import_main_with_stubs(mock_db)

        # 1) Minimal PricingSection-style payload (no product_name / webapp_tier / webapp_billing_cycle inside items)
        req = _FakeHttpReq(
            path="/api/orders",
            method="POST",
            body={
                "product_id": "webapp_plan_pro_yearly",
                "product_name": "Gói Chuyên nghiệp (12 tháng + 2 tháng) + 1 Chi nhánh + 1 Kho",
                "product_type": "web_app",
                "amount": 1188000 + 588000 + 348000,
                "items": [
                    {"product_id": "webapp_plan_pro_yearly", "qty": 1, "product_type": "web_app", "webapp_industry": "ecom"},
                    {"product_id": "webapp_addon_branch_yearly", "qty": 1, "product_type": "web_app", "webapp_industry": "ecom"},
                    {"product_id": "webapp_addon_warehouse_yearly", "qty": 1, "product_type": "web_app", "webapp_industry": "ecom"},
                ],
                "customer_email": "proshop@gmail.com",
                "customer_name": "Anh Minh",
                "webapp_industry": "ecom",
                "order_source": "in_app_fullscreen",
            },
        )
        res = main_mod.api(req)
        self.assertEqual(res.status, 200)
        order_id = json.loads(res.get_data())["order_id"]

        stored_order = mock_db.collection("orders").document(order_id).get().to_dict()
        self.assertEqual(len(stored_order.get("combo_items") or []), 3)
        for ci in stored_order["combo_items"]:
            self.assertNotEqual(ci.get("product_name"), "File Đã Mua")
            self.assertTrue(ci.get("webapp_tier"))
            self.assertEqual(ci.get("webapp_billing_cycle"), "yearly")

        captured = []

        class _FakeSmtp:
            def login(self, user, pwd):
                return None

            def sendmail(self, from_addr, to_addrs, raw_msg):
                parsed = py_email.message_from_string(raw_msg)
                subj = "".join(
                    c.decode(cs or "utf-8") if isinstance(c, bytes) else c
                    for c, cs in py_email_header.decode_header(parsed.get("Subject", ""))
                )
                html_txt, plain_txt = "", ""
                for part in parsed.walk():
                    payload = part.get_payload(decode=True)
                    if payload is None:
                        continue
                    txt = payload.decode(part.get_content_charset() or "utf-8", errors="replace")
                    if part.get_content_type() == "text/html":
                        html_txt = txt
                    elif part.get_content_type() == "text/plain":
                        plain_txt = txt
                captured.append((to_addrs, subj, html_txt, plain_txt))

            def quit(self):
                return None

        with mock.patch.object(main_mod.smtplib, "SMTP_SSL", return_value=_FakeSmtp()):
            ok = main_mod.send_order_success_email(
                stored_order["customer_email"],
                stored_order["customer_name"],
                stored_order["id"],
                stored_order,
            )
            self.assertTrue(ok)
            self.assertEqual(len(captured), 1)
            _, subj, html, plain = captured[0]
            self.assertIn("Gói PRO", subj)
            self.assertIn("Gói PRO", html)
            self.assertIn("Mở rộng Chi nhánh", html)
            self.assertIn("Mở rộng Kho hàng", html)
            self.assertIn("12 Tháng (Tặng +2 tháng)", html)
            self.assertNotIn("File Đã Mua", subj + html + plain)

            # 2) Stale combo_items with "File Đã Mua" recovers via WEBAPP_PLAN_SKUS fallback
            captured.clear()
            stale_order = {
                "id": "DH-400001",
                "customer_email": "proshop@gmail.com",
                "customer_name": "Anh Minh",
                "amount": 588000,
                "webapp_industry": "retail_fnb",
                "combo_items": [
                    {"product_id": "webapp_addon_branch_6month", "product_name": "File Đã Mua", "product_type": "google_sheets"},
                    {"product_id": "webapp_plan_plus_6month", "product_name": "File Đã Mua", "product_type": "google_sheets"},
                ],
            }
            recovered = main_mod.extract_combo_items(stale_order)
            self.assertEqual([r["product_name"] for r in recovered], [
                webapp_plans.WEBAPP_PLAN_SKUS["webapp_addon_branch_6month"]["name"],
                webapp_plans.WEBAPP_PLAN_SKUS["webapp_plan_plus_6month"]["name"],
            ])
            self.assertEqual([r["webapp_tier"] for r in recovered], ["addon_branch", "plus"])
            self.assertEqual([r["webapp_billing_cycle"] for r in recovered], ["6month", "6month"])

            ok_stale = main_mod.send_order_success_email("proshop@gmail.com", "Anh Minh", "DH-400001", stale_order)
            self.assertTrue(ok_stale)
            self.assertEqual(len(captured), 1)
            _, s_subj, s_html, s_plain = captured[0]
            self.assertIn("Gói PLUS", s_subj)
            self.assertIn("Mở rộng Chi nhánh", s_html)
            self.assertIn("6 Tháng (Tặng +1 tháng)", s_html)
            self.assertNotIn("File Đã Mua", s_subj + s_html + s_plain)


class TestStaffAccountEndpoints(unittest.TestCase):
    def _seed_workspace_and_entitlement(self, ws_id="uid_test_owner_pos_retail_fnb"):
        now = datetime.now(timezone.utc)
        return MockFirestoreDB({
            "webapp_workspaces": {
                ws_id: {
                    "ownerUid": "uid_test_owner",
                    "industry": "retail_fnb",
                    "staffEmails": [],
                    "staffUids": [],
                    "staffRoles": {},
                }
            },
            "webapp_entitlements": {
                "uid_test_owner": {
                    "apps": {
                        "pos": {
                            "tier": "plus",
                            "expiresAt": (now + timedelta(days=30)).isoformat(),
                        }
                    }
                }
            },
        })

    def test_post_staff_account_creates_phone_login_and_syncs_workspace(self):
        ws_id = "uid_test_owner_pos_retail_fnb"
        mock_db = self._seed_workspace_and_entitlement(ws_id)
        main_mod = _import_main_with_stubs(mock_db)

        req = _FakeHttpReq(
            path="/api/webapp/staff-account",
            method="POST",
            body={
                "wsId": ws_id,
                "staffId": "EMP-000001",
                "name": "Nguyễn Văn A",
                "phone": "0912 345 678",
                "accessRole": "staff",
                "branchIds": ["BR-001"],
                "password": "secret123",
            },
        )
        res = main_mod.api(req)
        self.assertEqual(res.status, 200)
        payload = json.loads(res.get_data())
        self.assertTrue(payload["ok"])
        staff_uid = payload["staffUid"]
        self.assertEqual(payload["staffId"], "EMP-000001")
        self.assertEqual(payload["loginPhone"], "0912345678")
        self.assertEqual(payload["loginEmail"], "0912345678@phone.filedilam.vn")

        # Auth stub created user with expected synthetic email and initial password
        created_user = main_mod._test_auth_state["users_by_uid"].get(staff_uid)
        self.assertIsNotNone(created_user)
        self.assertEqual(created_user.email, "0912345678@phone.filedilam.vn")
        self.assertEqual(created_user.password, "secret123")

        # staffWorkspaceMap & accountAliases updated
        smap = mock_db.collection("staffWorkspaceMap").document(staff_uid).get().to_dict()
        self.assertEqual(smap["wsId"], ws_id)
        self.assertEqual(smap["staffId"], "EMP-000001")
        self.assertTrue(smap["active"])

        alias_doc = mock_db.collection("accountAliases").document("phone:0912345678").get().to_dict()
        self.assertEqual(alias_doc["uid"], staff_uid)
        self.assertEqual(alias_doc["authEmail"], "0912345678@phone.filedilam.vn")

        # Workspace arrays & roles merged via ArrayUnion
        ws_doc = mock_db.collection("webapp_workspaces").document(ws_id).get().to_dict()
        self.assertIn(staff_uid, ws_doc["staffUids"])
        self.assertIn("0912345678@phone.filedilam.vn", ws_doc["staffEmails"])
        self.assertEqual(ws_doc["staffRoles"][staff_uid], "staff")

        # Staff subdoc has metadata and NO plaintext password
        staff_doc = mock_db.collection("webapp_workspaces").document(ws_id).collection("staff").document("EMP-000001").get().to_dict()
        self.assertTrue(staff_doc["loginEnabled"])
        self.assertEqual(staff_doc["authUid"], staff_uid)
        self.assertEqual(staff_doc["provisionedBy"], "admin_api")
        self.assertNotIn("password", staff_doc)
        self.assertNotIn("initialPassword", staff_doc)

    def test_patch_staff_account_reset_password_updates_auth_and_revokes_sessions(self):
        ws_id = "uid_test_owner_pos_retail_fnb"
        mock_db = self._seed_workspace_and_entitlement(ws_id)
        main_mod = _import_main_with_stubs(mock_db)

        # 1) Provision staff account via POST
        create_res = main_mod.api(_FakeHttpReq(
            path="/api/webapp/staff-account",
            method="POST",
            body={
                "wsId": ws_id,
                "staffId": "EMP-000002",
                "name": "Trần Thị B",
                "phone": "0988776655",
                "accessRole": "manager",
                "password": "oldpass123",
            },
        ))
        self.assertEqual(create_res.status, 200)
        staff_uid = json.loads(create_res.get_data())["staffUid"]

        # Seed active workspace sessions (two belonging to staff, one to owner)
        ws_ref = mock_db.collection("webapp_workspaces").document(ws_id)
        ws_ref.collection("sessions").document("SES-STAFF-1").set({
            "id": "SES-STAFF-1",
            "uid": staff_uid,
            "email": "0988776655@phone.filedilam.vn",
            "revoked": False,
            "status": "active",
        })
        ws_ref.collection("sessions").document("SES-STAFF-2").set({
            "id": "SES-STAFF-2",
            "uid": "",
            "email": "0988776655@phone.filedilam.vn",
            "revoked": False,
            "status": "active",
        })
        ws_ref.collection("sessions").document("SES-OWNER-1").set({
            "id": "SES-OWNER-1",
            "uid": "uid_test_owner",
            "email": "owner@gmail.com",
            "revoked": False,
            "status": "active",
        })

        # 2) Weak password rejected before touching Auth or sessions
        weak_res = main_mod.api(_FakeHttpReq(
            path="/api/webapp/staff-account",
            method="PATCH",
            body={
                "wsId": ws_id,
                "staffId": "EMP-000002",
                "action": "reset_password",
                "password": "123",
            },
        ))
        self.assertEqual(weak_res.status, 400)
        self.assertEqual(json.loads(weak_res.get_data())["error"], "WEAK_PASSWORD")
        self.assertEqual(main_mod._test_auth_state["revoked_uids"], [])

        # 3) Remove cached authUid from staff doc to also verify staffWorkspaceMap query fallback
        ws_ref.collection("staff").document("EMP-000002").update({"authUid": ""})

        # 4) Reset password via PATCH
        reset_res = main_mod.api(_FakeHttpReq(
            path="/api/webapp/staff-account",
            method="PATCH",
            body={
                "wsId": ws_id,
                "staffId": "EMP-000002",
                "action": "reset_password",
                "password": "newpass456",
            },
        ))
        self.assertEqual(reset_res.status, 200)
        reset_body = json.loads(reset_res.get_data())
        self.assertTrue(reset_body["ok"])
        self.assertEqual(reset_body["action"], "reset_password")
        self.assertEqual(reset_body["staffUid"], staff_uid)

        # Verify Auth password updated and refresh tokens revoked
        self.assertEqual(main_mod._test_auth_state["users_by_uid"][staff_uid].password, "newpass456")
        self.assertIn(staff_uid, main_mod._test_auth_state["revoked_uids"])

        # Verify staff sessions revoked while owner session stays active
        s1 = ws_ref.collection("sessions").document("SES-STAFF-1").get().to_dict()
        s2 = ws_ref.collection("sessions").document("SES-STAFF-2").get().to_dict()
        s_owner = ws_ref.collection("sessions").document("SES-OWNER-1").get().to_dict()
        self.assertTrue(s1["revoked"])
        self.assertEqual(s1["status"], "revoked")
        self.assertTrue(s2["revoked"])
        self.assertEqual(s2["status"], "revoked")
        self.assertFalse(s_owner["revoked"])
        self.assertEqual(s_owner["status"], "active")


if __name__ == "__main__":
    unittest.main()
