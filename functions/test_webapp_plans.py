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
_DELETE_FIELD_SENTINEL = "__DELETE_FIELD__"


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
            if v == _DELETE_FIELD_SENTINEL:
                merged.pop(k, None)
            else:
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

    def get(self, transaction=None):
        col = self._store.setdefault(self._col_name, {})
        return _MockDocSnapshot(self.id, col.get(self.id), self)

    def delete(self):
        col = self._store.setdefault(self._col_name, {})
        col.pop(self.id, None)

    def set(self, data, merge=False):
        col = self._store.setdefault(self._col_name, {})
        if merge and self.id in col and isinstance(col[self.id], dict):
            updated = copy.deepcopy(col[self.id])
            for k, v in (data or {}).items():
                if v == _DELETE_FIELD_SENTINEL:
                    updated.pop(k, None)
                else:
                    updated[k] = _resolve_field_value(updated.get(k), v)
            col[self.id] = updated
        else:
            fresh = {}
            for k, v in (data or {}).items():
                if v != _DELETE_FIELD_SENTINEL:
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
                if v == _DELETE_FIELD_SENTINEL:
                    cursor.pop(parts[-1], None)
                else:
                    cursor[parts[-1]] = _resolve_field_value(cursor.get(parts[-1]), v)
            else:
                if v == _DELETE_FIELD_SENTINEL:
                    updated.pop(k, None)
                else:
                    updated[k] = _resolve_field_value(updated.get(k), v)
        col[self.id] = updated


class _MockTransaction:
    def __init__(self, db_instance):
        self._db = db_instance

    def get(self, ref):
        return ref.get(transaction=self)

    def set(self, ref, data, merge=False):
        ref.set(data, merge=merge)

    def update(self, ref, data):
        ref.update(data)

    def delete(self, ref):
        ref.delete()


def _mock_transactional(fn):
    def _wrapper(transaction, *args, **kwargs):
        store_backup = copy.deepcopy(transaction._db.store)
        try:
            return fn(transaction, *args, **kwargs)
        except Exception:
            transaction._db.store.clear()
            transaction._db.store.update(store_backup)
            raise

    return _wrapper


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

    def transaction(self):
        return _MockTransaction(self)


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
        firestore_mod.DELETE_FIELD = _DELETE_FIELD_SENTINEL
        firestore_mod.ArrayUnion = _MockArrayUnion
        firestore_mod.ArrayRemove = _MockArrayRemove
        firestore_mod.transactional = _mock_transactional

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
    firestore_mod.DELETE_FIELD = _DELETE_FIELD_SENTINEL
    firestore_mod.ArrayUnion = _MockArrayUnion
    firestore_mod.ArrayRemove = _MockArrayRemove
    firestore_mod.transactional = _mock_transactional

    import main as main_mod  # noqa: E402
    main_mod.firestore.client = lambda: mock_db
    main_mod.firestore.SERVER_TIMESTAMP = _SERVER_TIMESTAMP_SENTINEL
    main_mod.firestore.DELETE_FIELD = _DELETE_FIELD_SENTINEL
    main_mod.firestore.ArrayUnion = _MockArrayUnion
    main_mod.firestore.ArrayRemove = _MockArrayRemove
    main_mod.firestore.transactional = _mock_transactional
    for fn_name, fn_impl in auth_funcs.items():
        setattr(main_mod.auth, fn_name, fn_impl)
    main_mod._test_auth_state = auth_state
    return main_mod


class _FakeFormDict:
    def __init__(self, data=None):
        self._data = dict(data or {})

    def to_dict(self):
        return copy.deepcopy(self._data)

    def __bool__(self):
        return bool(self._data)


class _FakeHttpReq:
    def __init__(self, path, method="POST", body=None, headers=None, args=None, host="filedilam.web.app", form=None):
        self.path = path
        self.method = method
        self._body = copy.deepcopy(body) if body is not None else {}
        self.headers = headers if headers is not None else {"Authorization": "Bearer test-token"}
        self.args = args or {}
        self.host = host
        self.form = _FakeFormDict(form) if form is not None else _FakeFormDict()

    def get_json(self, silent=True):
        return copy.deepcopy(self._body) if self._body else None


class TestWebAppPlansAndSkus(unittest.TestCase):
    def test_cach_2_base_skus_prices_and_durations(self):
        expected = {
            "webapp_plan_go_3month": ("go", "3month", 87000, 90),
            "webapp_plan_go_6month": ("go", "6month", 174000, 210),
            "webapp_plan_go_yearly": ("go", "yearly", 348000, 420),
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

    def test_addon_branch_warehouse_manager_and_staff_skus(self):
        branch_expected = {
            "webapp_addon_branch_3month": ("3month", 87000, 90),
            "webapp_addon_branch_6month": ("6month", 174000, 210),
            "webapp_addon_branch_yearly": ("yearly", 348000, 420),
        }
        for sku, (cycle, price, days) in branch_expected.items():
            cfg = webapp_plans.WEBAPP_PLAN_SKUS[sku]
            self.assertEqual(cfg["tier"], "addon_branch")
            self.assertEqual(cfg["billing_cycle"], cycle)
            self.assertEqual(cfg["price"], price)
            self.assertEqual(cfg["duration_days"], days)
            self.assertEqual(cfg["extra_branches"], 1)

        wh_expected = {
            "webapp_addon_warehouse_3month": ("3month", 57000, 90),
            "webapp_addon_warehouse_6month": ("6month", 114000, 210),
            "webapp_addon_warehouse_yearly": ("yearly", 228000, 420),
        }
        for sku, (cycle, price, days) in wh_expected.items():
            cfg = webapp_plans.WEBAPP_PLAN_SKUS[sku]
            self.assertEqual(cfg["tier"], "addon_warehouse")
            self.assertEqual(cfg["billing_cycle"], cycle)
            self.assertEqual(cfg["price"], price)
            self.assertEqual(cfg["duration_days"], days)
            self.assertEqual(cfg["extra_warehouses"], 1)

        mgr_expected = {
            "webapp_addon_manager_3month": ("3month", 45000, 90),
            "webapp_addon_manager_6month": ("6month", 90000, 210),
            "webapp_addon_manager_yearly": ("yearly", 180000, 420),
        }
        for sku, (cycle, price, days) in mgr_expected.items():
            cfg = webapp_plans.WEBAPP_PLAN_SKUS[sku]
            self.assertEqual(cfg["tier"], "addon_manager")
            self.assertEqual(cfg["billing_cycle"], cycle)
            self.assertEqual(cfg["price"], price)
            self.assertEqual(cfg["duration_days"], days)
            self.assertEqual(cfg["extra_managers"], 1)
            self.assertEqual(cfg["extra_staff"], 1)

        staff_expected = {
            "webapp_addon_staff_3month": ("3month", 27000, 90),
            "webapp_addon_staff_6month": ("6month", 54000, 210),
            "webapp_addon_staff_yearly": ("yearly", 108000, 420),
        }
        for sku, (cycle, price, days) in staff_expected.items():
            cfg = webapp_plans.WEBAPP_PLAN_SKUS[sku]
            self.assertEqual(cfg["tier"], "addon_staff")
            self.assertEqual(cfg["billing_cycle"], cycle)
            self.assertEqual(cfg["price"], price)
            self.assertEqual(cfg["duration_days"], days)
            self.assertEqual(cfg["extra_staff"], 1)

        self.assertEqual(
            webapp_plans.ADDON_PLAN_TIERS,
            ("addon_branch", "addon_warehouse", "addon_manager", "addon_staff"),
        )

    def test_legacy_skus_preserved_for_backward_compatibility(self):
        legacy_checks = {
            "webapp_plan_go": ("go", "monthly", 29000, 30),
            "webapp_plan_go_2year": ("go", "biennial", 550000, 730),
            "webapp_plan_plus": ("plus", "monthly", 49000, 30),
            "webapp_plan_plus_2year": ("plus", "biennial", 890000, 730),
            "webapp_plan_pro": ("pro", "monthly", 99000, 30),
            "webapp_plan_pro_2year": ("pro", "biennial", 1890000, 730),
            "webapp_addon_branch_monthly": ("addon_branch", "monthly", 49000, 30),
            "webapp_addon_staff_monthly": ("addon_staff", "monthly", 15000, 30),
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
            ("go", "3month", 87000, 90, 29000, 1),
            ("go", "6month", 174000, 210, 29000, 1),
            ("go", "yearly", 348000, 420, 29000, 1),
            ("plus", "3month", 147000, 90, 49000, 2),
            ("plus", "6month", 294000, 210, 49000, 2),
            ("plus", "yearly", 588000, 420, 49000, 2),
            ("pro", "3month", 297000, 90, 99000, 3),
            ("pro", "6month", 594000, 210, 99000, 3),
            ("pro", "yearly", 1188000, 420, 99000, 3),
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
        self.assertEqual(items[0]["version"], "v2.1.0")
        self.assertEqual(items[3]["version"], "v2.1.0")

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
                            "extraManagers": 2,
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
        self.assertEqual(limits["maxManagers"], 6)  # 4 plus base + 2 extraManagers
        self.assertEqual(limits["maxStaff"], 17)  # max(14, 6) + 1 extraStaff + 2 extraManagers
        self.assertEqual(limits["extraBranches"], 2)
        self.assertEqual(limits["extraWarehouses"], 4)
        self.assertEqual(limits["extraManagers"], 2)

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
        # First paid base order receives 6 + 1 (cycle bonus) + 1 (firstTimeBonusMonths) = 8 months (240 days)
        self.assertEqual(pos_1["expiresAt"], now_t1 + timedelta(days=240))
        self.assertEqual(pos_1["extraBranches"], 2)
        self.assertEqual(pos_1["extraWarehouses"], 1)
        self.assertEqual(ent_1["totalSpent"], 1056000)
        self.assertEqual(len(ent_1["paymentHistory"]), 1)
        self.assertEqual(ent_1["paymentHistory"][0]["orderId"], "DH-100001")
        self.assertEqual(ent_1["paymentHistory"][0]["firstTimeBonusMonths"], 1)
        self.assertEqual(ent_1["paymentHistory"][0]["totalMonths"], 8)

        # Re-calling with SAME order_id must be strictly idempotent
        now_dup = now_t1 + timedelta(minutes=5)
        unlocked_dup = webapp_plans.unlock_webapp_entitlements(db, order_1, order_id="DH-100001", now=now_dup)
        self.assertEqual(unlocked_dup, [])
        ent_after_dup = db.collection("webapp_entitlements").document("uid_shop_1").get().to_dict()
        self.assertEqual(ent_after_dup["apps"]["pos"]["expiresAt"], now_t1 + timedelta(days=240))
        self.assertEqual(ent_after_dup["apps"]["pos"]["extraBranches"], 2)
        self.assertEqual(ent_after_dup["apps"]["pos"]["extraWarehouses"], 1)
        self.assertEqual(ent_after_dup["totalSpent"], 1056000)
        self.assertEqual(len(ent_after_dup["paymentHistory"]), 1)

        # Calling with SECOND order_id accumulates add-ons and extends expiresAt (no second first-time bonus)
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
        self.assertEqual(pos_2["expiresAt"], now_t1 + timedelta(days=240 + 90))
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
        self.assertEqual(resolved["maxStaff"], 14)  # max(14, 6)

        # 1) Multi-SKU POST /orders: server recomputes total, preserves combined name, builds base planSnapshot
        req_multi = _FakeHttpReq(
            path="/api/orders",
            method="POST",
            body={
                "product_id": "webapp_plan_plus_6month",
                "product_name": "Gói Nâng cao (6 tháng + 1 tháng) + 1 Chi nhánh + 1 Kho + 1 Quản lý",
                "product_type": "web_app",
                "amount": 1000,  # tampered client amount must be overridden by server sum
                "items": [
                    {"product_id": "webapp_plan_plus_6month", "qty": 1, "product_type": "web_app", "webapp_industry": "retail_fnb"},
                    {"product_id": "webapp_addon_branch_6month", "qty": 1, "product_type": "web_app", "webapp_industry": "retail_fnb"},
                    {"product_id": "webapp_addon_warehouse_6month", "qty": 1, "product_type": "web_app", "webapp_industry": "retail_fnb"},
                    {"product_id": "webapp_addon_manager_6month", "qty": 1, "product_type": "web_app", "webapp_industry": "retail_fnb"},
                ],
                "customer_email": "owner@gmail.com",
                "customer_name": "Chủ Shop",
                "webapp_industry": "retail_fnb",
            },
        )
        res_multi = main_mod.api(req_multi)
        self.assertEqual(res_multi.status, 200)
        body_multi = json.loads(res_multi.get_data())
        self.assertEqual(body_multi["amount"], 294000 + 174000 + 114000 + 90000)

        saved_order = mock_db.collection("orders").document(body_multi["order_id"]).get().to_dict()
        self.assertEqual(saved_order["product_name"], "Gói Nâng cao (6 tháng + 1 tháng) + 1 Chi nhánh + 1 Kho + 1 Quản lý")
        self.assertIn("planSnapshot", saved_order)
        self.assertEqual(saved_order["planSnapshot"]["lockedPrice"]["monthlyEquivalent"], 49000)
        self.assertEqual(saved_order["planSnapshot"]["lockedLimits"]["maxWarehouses"], 2)
        self.assertEqual(saved_order["items"][3]["extra_managers"], 1)
        self.assertEqual(saved_order["webapp_version"], "v2.1.0")
        self.assertEqual(saved_order["webapp_core_version"], "v2.1.0")

        # 2) Identical non-tampered payload reuses existing PENDING order
        req_multi_honest = copy.deepcopy(req_multi)
        req_multi_honest._body["amount"] = 294000 + 174000 + 114000 + 90000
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
                "amount": 294000 + 2 * 174000,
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
        self.assertEqual(body_changed["amount"], 294000 + 2 * 174000)

        # 4) Add-on-only order omits planSnapshot (never writes 'free' snapshot)
        req_addon_only = _FakeHttpReq(
            path="/api/orders",
            method="POST",
            body={
                "product_id": "webapp_addon_branch_3month",
                "product_name": "Mở thêm 1 Chi nhánh (3 Tháng)",
                "product_type": "web_app",
                "amount": 87000,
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
        self.assertEqual(body_addon["amount"], 87000)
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


class _FakeUrlopenResponse:
    def __init__(self, payload, status=200):
        self._raw = json.dumps(payload).encode("utf-8")
        self.status = status

    def getcode(self):
        return self.status

    def read(self):
        return self._raw

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False


class TestViettelPostEndpoints(unittest.TestCase):
    def _seed_ws(self, ws_id="uid_test_owner_pos"):
        return MockFirestoreDB({
            "webapp_workspaces": {
                ws_id: {
                    "ownerUid": "uid_test_owner",
                    "shopName": "Shop Test VTP",
                    "shopPhone": "0909111222",
                    "shopAddress": "10 Lý Thường Kiệt, Hà Nội",
                    "staffEmails": ["cashier@gmail.com"],
                    "staffUids": ["uid_staff_active"],
                }
            },
            "staffWorkspaceMap": {
                "uid_staff_active": {
                    "uid": "uid_staff_active",
                    "wsId": ws_id,
                    "active": True,
                    "role": "staff",
                },
                "uid_staff_other_ws": {
                    "uid": "uid_staff_other_ws",
                    "wsId": "other_ws",
                    "active": True,
                    "role": "staff",
                },
            },
        })

    def test_vtp_config_security_masking_and_least_privilege_webhook(self):
        ws_id = "uid_test_owner_pos"
        mock_db = self._seed_ws(ws_id)
        main_mod = _import_main_with_stubs(mock_db)

        fake_token = "test-vtp-fixture-00001234"
        stores_resp = {
            "status": 200,
            "error": False,
            "data": [
                {
                    "groupaddressId": 778899,
                    "name": "Kho Trung Tâm",
                    "phone": "0909111222",
                    "address": "10 Lý Thường Kiệt, Hà Nội",
                    "provinceId": 1,
                    "districtId": 2,
                    "wardsId": 3,
                }
            ],
        }

        # 1) Non-owner (staff) CANNOT save VTP config
        staff_post = main_mod.api(_FakeHttpReq(
            path="/api/vtp/config",
            method="POST",
            headers={"Authorization": "Bearer uid:uid_staff_active"},
            body={"wsId": ws_id, "token": fake_token},
        ))
        self.assertEqual(staff_post.status, 403)

        # 2) Invalid VTP token rejected cleanly
        with mock.patch.object(
            main_mod.urllib.request,
            "urlopen",
            return_value=_FakeUrlopenResponse({"status": 201, "error": True, "message": "Invalid token"}),
        ):
            bad_post = main_mod.api(_FakeHttpReq(
                path="/api/vtp/config",
                method="POST",
                body={"wsId": ws_id, "token": "bad-token-9999"},
            ))
            self.assertEqual(bad_post.status, 400)
            self.assertEqual(json.loads(bad_post.get_data())["error"], "VTP_INVALID_TOKEN")
            self.assertFalse(mock_db.collection("vtp_configs").document(ws_id).get().exists)

        # 3) Owner saves valid token -> listInventory called, raw token never returned
        captured_reqs = []

        def _mock_urlopen_stores(req_obj, timeout=12):
            captured_reqs.append(req_obj)
            return _FakeUrlopenResponse(stores_resp)

        with mock.patch.object(main_mod.urllib.request, "urlopen", side_effect=_mock_urlopen_stores):
            ok_post = main_mod.api(_FakeHttpReq(
                path="/api/vtp/config",
                method="POST",
                body={
                    "wsId": ws_id,
                    "token": fake_token,
                    "defaultServiceCode": "NCOD",
                    "autoSyncCod": True,
                },
            ))
        self.assertEqual(ok_post.status, 200)
        post_body = json.loads(ok_post.get_data())
        self.assertTrue(post_body["connected"])
        self.assertEqual(post_body["tokenMasked"], "••••1234")
        self.assertNotIn(fake_token, ok_post.get_data())
        self.assertEqual(post_body["defaultPickupStoreId"], "778899")
        self.assertEqual(post_body["defaultServiceCode"], "NCOD")
        self.assertIn("/api/vtp/webhook?wsId=", post_body["webhookUrl"])
        self.assertEqual(captured_reqs[0].headers.get("Token"), fake_token)

        ws_summary = mock_db.collection("webapp_workspaces").document(ws_id).get().to_dict()
        self.assertTrue(ws_summary["vtpConnected"])
        self.assertEqual(ws_summary["vtpDefaultService"], "NCOD")
        self.assertEqual(ws_summary["vtpPickupStoreName"], "Kho Trung Tâm")

        # 4) GET /vtp/config as Owner includes webhookUrl, still masks token
        owner_get = main_mod.api(_FakeHttpReq(
            path="/api/vtp/config",
            method="GET",
            args={"wsId": ws_id},
        ))
        self.assertEqual(owner_get.status, 200)
        owner_get_body = json.loads(owner_get.get_data())
        self.assertEqual(owner_get_body["tokenMasked"], "••••1234")
        self.assertIn("webhookUrl", owner_get_body)
        self.assertNotIn(fake_token, owner_get.get_data())

        # 5) GET /vtp/config as active Staff omits webhookUrl & raw secret
        staff_get = main_mod.api(_FakeHttpReq(
            path="/api/vtp/config",
            method="GET",
            headers={"Authorization": "Bearer uid:uid_staff_active"},
            args={"wsId": ws_id},
        ))
        self.assertEqual(staff_get.status, 200)
        staff_get_body = json.loads(staff_get.get_data())
        self.assertTrue(staff_get_body["connected"])
        self.assertEqual(staff_get_body["tokenMasked"], "••••1234")
        self.assertNotIn("webhookUrl", staff_get_body)
        self.assertNotIn(fake_token, staff_get.get_data())
        raw_secret = mock_db.collection("vtp_configs").document(ws_id).get().to_dict()["webhookSecret"]
        self.assertNotIn(raw_secret, staff_get.get_data())

        # 6) Outsider denied
        outsider_get = main_mod.api(_FakeHttpReq(
            path="/api/vtp/config",
            method="GET",
            headers={"Authorization": "Bearer uid:uid_outsider"},
            args={"wsId": ws_id},
        ))
        self.assertEqual(outsider_get.status, 403)

        # 7) POST /vtp/stores refreshes stores
        with mock.patch.object(
            main_mod.urllib.request,
            "urlopen",
            return_value=_FakeUrlopenResponse({
                "status": 200,
                "error": False,
                "data": [
                    {"groupaddressId": 778899, "name": "Kho Trung Tâm", "phone": "0909111222", "address": "10 LTK"},
                    {"groupaddressId": 889900, "name": "Kho Phụ HCM", "phone": "0909333444", "address": "20 Lê Lợi"},
                ],
            }),
        ):
            refresh_res = main_mod.api(_FakeHttpReq(
                path="/api/vtp/stores",
                method="POST",
                headers={"Authorization": "Bearer uid:uid_staff_active"},
                body={"wsId": ws_id},
            ))
        self.assertEqual(refresh_res.status, 200)
        self.assertEqual(len(json.loads(refresh_res.get_data())["pickupStores"]), 2)

    def test_vtp_config_ownerconnect_flow_precedence_and_zero_credential_storage(self):
        ws_id = "uid_test_owner_pos"
        mock_db = self._seed_ws(ws_id)
        main_mod = _import_main_with_stubs(mock_db)

        secret_user = "0938134576"
        secret_pass = "SuperSecretVtpPass!99"
        short_tok = "vtp-short-login-tok-111"
        partner_tok = "vtp-partner-1yr-tok-9999"

        # 1) Missing password or username -> 400 VTP_MISSING_CREDENTIALS
        miss_res = main_mod.api(_FakeHttpReq(
            path="/api/vtp/config",
            method="POST",
            body={"wsId": ws_id, "username": secret_user, "password": ""},
        ))
        self.assertEqual(miss_res.status, 400)
        self.assertEqual(json.loads(miss_res.get_data())["error"], "VTP_MISSING_CREDENTIALS")

        # 2) Login failure -> 400 VTP_LOGIN_FAILED
        with mock.patch.object(
            main_mod.urllib.request,
            "urlopen",
            return_value=_FakeUrlopenResponse({"status": 201, "error": True, "message": "Sai tài khoản hoặc mật khẩu"}),
        ):
            bad_login = main_mod.api(_FakeHttpReq(
                path="/api/vtp/config",
                method="POST",
                body={"wsId": ws_id, "username": secret_user, "password": "wrong"},
            ))
        self.assertEqual(bad_login.status, 400)
        self.assertEqual(json.loads(bad_login.get_data())["error"], "VTP_LOGIN_FAILED")
        self.assertFalse(mock_db.collection("vtp_configs").document(ws_id).get().exists)

        # 3) ownerconnect failure -> 400 VTP_OWNERCONNECT_FAILED
        def _mock_oc_fail(req_obj, timeout=12):
            if "/user/Login" in req_obj.full_url:
                return _FakeUrlopenResponse({"status": 200, "error": False, "data": {"token": short_tok}})
            if "/user/ownerconnect" in req_obj.full_url:
                return _FakeUrlopenResponse({"status": 400, "error": True, "message": "Ownerconnect denied"})
            raise AssertionError(f"Unexpected URL: {req_obj.full_url}")

        with mock.patch.object(main_mod.urllib.request, "urlopen", side_effect=_mock_oc_fail):
            oc_fail_res = main_mod.api(_FakeHttpReq(
                path="/api/vtp/config",
                method="POST",
                body={"wsId": ws_id, "username": secret_user, "password": secret_pass},
            ))
        self.assertEqual(oc_fail_res.status, 400)
        self.assertEqual(json.loads(oc_fail_res.get_data())["error"], "VTP_OWNERCONNECT_FAILED")
        self.assertFalse(mock_db.collection("vtp_configs").document(ws_id).get().exists)

        # 4) Full success & precedence: {username, password} overrides token -> Login -> ownerconnect -> listInventory
        call_log = []

        def _mock_oc_success(req_obj, timeout=12):
            call_log.append((req_obj.full_url, req_obj.headers.get("Token"), req_obj.data.decode("utf-8") if req_obj.data else ""))
            if "/user/Login" in req_obj.full_url:
                return _FakeUrlopenResponse({"status": 200, "error": False, "data": {"token": short_tok}})
            if "/user/ownerconnect" in req_obj.full_url:
                self.assertEqual(req_obj.headers.get("Token"), short_tok)
                return _FakeUrlopenResponse({"status": 200, "error": False, "data": {"token": partner_tok}})
            if "/user/listInventory" in req_obj.full_url:
                self.assertEqual(req_obj.headers.get("Token"), partner_tok)
                return _FakeUrlopenResponse({
                    "status": 200,
                    "error": False,
                    "data": [{"groupaddressId": 556677, "name": "Kho Partner 1Y", "phone": "0909000111", "address": "123 Lê Lợi"}],
                })
            raise AssertionError(f"Unexpected URL: {req_obj.full_url}")

        with mock.patch.object(main_mod.urllib.request, "urlopen", side_effect=_mock_oc_success):
            ok_res = main_mod.api(_FakeHttpReq(
                path="/api/vtp/config",
                method="POST",
                body={
                    "wsId": ws_id,
                    "username": secret_user,
                    "password": secret_pass,
                    "token": "manual-token-should-be-ignored",
                    "defaultServiceCode": "LCOD",
                },
            ))
        self.assertEqual(ok_res.status, 200)
        ok_body = json.loads(ok_res.get_data())
        self.assertEqual(ok_body["tokenSource"], "ownerconnect")
        self.assertEqual(ok_body["tokenMasked"], "••••9999")
        self.assertNotIn(partner_tok, ok_res.get_data())
        self.assertNotIn(secret_pass, ok_res.get_data())
        self.assertNotIn(secret_user, ok_res.get_data())
        self.assertEqual(len(call_log), 3)

        # Zero credential persistence in Firestore
        saved_cfg = mock_db.collection("vtp_configs").document(ws_id).get().to_dict()
        saved_ws = mock_db.collection("webapp_workspaces").document(ws_id).get().to_dict()
        self.assertEqual(saved_cfg["token"], partner_tok)
        self.assertEqual(saved_cfg["tokenSource"], "ownerconnect")
        self.assertNotIn("username", saved_cfg)
        self.assertNotIn("password", saved_cfg)
        self.assertNotIn(secret_pass, json.dumps(saved_cfg))
        self.assertNotIn(secret_user, json.dumps(saved_cfg))
        self.assertNotIn(secret_pass, json.dumps(saved_ws))

        # 5) Config-only update preserves tokenSource: "ownerconnect"
        cfg_only = main_mod.api(_FakeHttpReq(
            path="/api/vtp/config",
            method="POST",
            body={"wsId": ws_id, "defaultServiceCode": "NCOD", "autoSyncCod": False},
        ))
        self.assertEqual(cfg_only.status, 200)
        cfg_only_body = json.loads(cfg_only.get_data())
        self.assertEqual(cfg_only_body["tokenSource"], "ownerconnect")
        self.assertEqual(cfg_only_body["defaultServiceCode"], "NCOD")
        self.assertEqual(mock_db.collection("vtp_configs").document(ws_id).get().to_dict()["tokenSource"], "ownerconnect")

        # 6) GET /vtp/config returns tokenSource: "ownerconnect"
        get_res = main_mod.api(_FakeHttpReq(
            path="/api/vtp/config",
            method="GET",
            args={"wsId": ws_id},
        ))
        self.assertEqual(get_res.status, 200)
        self.assertEqual(json.loads(get_res.get_data())["tokenSource"], "ownerconnect")

        # 7) Manual token update switches tokenSource to "manual"
        with mock.patch.object(
            main_mod.urllib.request,
            "urlopen",
            return_value=_FakeUrlopenResponse({"status": 200, "error": False, "data": []}),
        ):
            manual_res = main_mod.api(_FakeHttpReq(
                path="/api/vtp/config",
                method="POST",
                body={"wsId": ws_id, "token": "manual-tok-4321"},
            ))
        self.assertEqual(manual_res.status, 200)
        self.assertEqual(json.loads(manual_res.get_data())["tokenSource"], "manual")
        get_after_manual = json.loads(main_mod.api(_FakeHttpReq(path="/api/vtp/config", method="GET", args={"wsId": ws_id})).get_data())
        self.assertEqual(get_after_manual["tokenSource"], "manual")

        # 8) DELETE /vtp/config blocked for staff, succeeds for owner
        staff_del = main_mod.api(_FakeHttpReq(
            path="/api/vtp/config",
            method="DELETE",
            headers={"Authorization": "Bearer uid:uid_staff_active"},
            args={"wsId": ws_id},
        ))
        self.assertEqual(staff_del.status, 403)

        owner_del = main_mod.api(_FakeHttpReq(
            path="/api/vtp/config",
            method="DELETE",
            args={"wsId": ws_id},
        ))
        self.assertEqual(owner_del.status, 200)
        self.assertFalse(mock_db.collection("vtp_configs").document(ws_id).get().exists)
        ws_after_del = mock_db.collection("webapp_workspaces").document(ws_id).get().to_dict()
        self.assertFalse(ws_after_del["vtpConnected"])
        self.assertNotIn("vtpDefaultService", ws_after_del)

    def test_vtp_push_order_preflight_idempotency_and_failure_recovery(self):
        ws_id = "uid_test_owner_pos"
        mock_db = self._seed_ws(ws_id)
        main_mod = _import_main_with_stubs(mock_db)

        ws_ref = mock_db.collection("webapp_workspaces").document(ws_id)
        ws_ref.collection("orders").document("POS-100001").set({
            "id": "POS-100001",
            "customerName": "Nguyễn Văn A",
            "customerPhone": "0912345678",
            "shippingAddress": "123 Cầu Giấy, Hà Nội",
            "paymentMethod": "cod",
            "total": 450000,
            "codAmount": 450000,
            "weightGram": 600,
            "items": [{"id": "PRD-000001", "name": "Áo khoác", "qty": 1, "weightGram": 600}],
            "note": "Giao giờ hành chính",
        })
        ws_ref.collection("orders").document("POS-BAD").set({
            "id": "POS-BAD",
            "customerName": "Khách thiếu địa chỉ",
            "customerPhone": "",
            "shippingAddress": "",
            "paymentMethod": "cod",
            "total": 100000,
            "weightGram": 0,
            "items": [{"id": "PRD-000001", "name": "Áo", "qty": 1}],
        })

        # 1) Pre-flight VTP_NOT_CONFIGURED
        res_not_cfg = main_mod.api(_FakeHttpReq(
            path="/api/vtp/push-order",
            method="POST",
            body={"wsId": ws_id, "orderId": "POS-100001"},
        ))
        self.assertEqual(res_not_cfg.status, 400)
        self.assertEqual(json.loads(res_not_cfg.get_data())["error"], "VTP_NOT_CONFIGURED")

        # Seed VTP config without pickup store -> VTP_MISSING_PICKUP_STORE
        mock_db.collection("vtp_configs").document(ws_id).set({
            "token": "test-vtp-fixture-00005678",
            "tokenMasked": "••••5678",
            "pickupStores": [],
            "defaultPickupStoreId": "",
            "defaultServiceCode": "LCOD",
            "webhookSecret": "sec-abc",
        })
        res_no_store = main_mod.api(_FakeHttpReq(
            path="/api/vtp/push-order",
            method="POST",
            body={"wsId": ws_id, "orderId": "POS-100001"},
        ))
        self.assertEqual(res_no_store.status, 400)
        self.assertEqual(json.loads(res_no_store.get_data())["error"], "VTP_MISSING_PICKUP_STORE")

        # Add pickup store -> test VTP_INVALID_ORDER_FIELDS leaves order untouched (no pushing lock!)
        mock_db.collection("vtp_configs").document(ws_id).set({
            "pickupStores": [
                {
                    "groupaddressId": "555111",
                    "name": "Kho Chính",
                    "phone": "0909111222",
                    "address": "10 LTK, Hà Nội",
                }
            ],
            "defaultPickupStoreId": "555111",
        }, merge=True)
        res_bad_fields = main_mod.api(_FakeHttpReq(
            path="/api/vtp/push-order",
            method="POST",
            body={"wsId": ws_id, "orderId": "POS-BAD"},
        ))
        self.assertEqual(res_bad_fields.status, 400)
        self.assertEqual(json.loads(res_bad_fields.get_data())["error"], "VTP_INVALID_ORDER_FIELDS")
        bad_order_after = ws_ref.collection("orders").document("POS-BAD").get().to_dict()
        self.assertNotIn("carrierPushStatus", bad_order_after)

        # 2) VTP API failure resets carrierPushStatus = 'failed' and allows safe retry
        with mock.patch.object(
            main_mod.urllib.request,
            "urlopen",
            side_effect=RuntimeError("VTP timeout"),
        ):
            res_fail = main_mod.api(_FakeHttpReq(
                path="/api/vtp/push-order",
                method="POST",
                body={"wsId": ws_id, "orderId": "POS-100001"},
            ))
        self.assertEqual(res_fail.status, 502)
        self.assertEqual(json.loads(res_fail.get_data())["error"], "VTP_PUSH_FAILED")
        failed_order = ws_ref.collection("orders").document("POS-100001").get().to_dict()
        self.assertEqual(failed_order["carrierPushStatus"], "failed")
        self.assertIn("VTP timeout", failed_order["carrierPushError"])

        # 3) Retry succeeds and updates trackingCode + carrier fields
        sent_payloads = []

        def _mock_create_order(req_obj, timeout=15):
            sent_payloads.append(json.loads(req_obj.data.decode("utf-8")))
            return _FakeUrlopenResponse({
                "status": 200,
                "error": False,
                "data": {"ORDER_NUMBER": "VTP99887766", "MONEY_TOTAL": 28000},
            })

        with mock.patch.object(main_mod.urllib.request, "urlopen", side_effect=_mock_create_order):
            res_ok = main_mod.api(_FakeHttpReq(
                path="/api/vtp/push-order",
                method="POST",
                body={"wsId": ws_id, "orderId": "POS-100001"},
            ))
        self.assertEqual(res_ok.status, 200)
        ok_body = json.loads(res_ok.get_data())
        self.assertEqual(ok_body["trackingCode"], "VTP99887766")
        self.assertEqual(ok_body["carrierFee"], 28000)

        self.assertEqual(len(sent_payloads), 1)
        vtp_req = sent_payloads[0]
        self.assertEqual(vtp_req["ORDER_NUMBER"], "POS-100001")
        self.assertEqual(vtp_req["GROUPADDRESS_ID"], 555111)
        self.assertEqual(vtp_req["PRODUCT_WEIGHT"], 600)
        self.assertEqual(vtp_req["MONEY_COLLECTION"], 450000)
        self.assertEqual(vtp_req["ORDER_PAYMENT"], 3)
        self.assertEqual(vtp_req["ORDER_SERVICE"], "LCOD")

        pushed_order = ws_ref.collection("orders").document("POS-100001").get().to_dict()
        self.assertEqual(pushed_order["trackingCode"], "VTP99887766")
        self.assertEqual(pushed_order["carrierPushStatus"], "pushed")
        self.assertEqual(pushed_order["carrierProvider"], "viettelpost")
        self.assertEqual(pushed_order["carrierFee"], 28000)

        # 4) Re-pushing already pushed order -> 409 ORDER_ALREADY_PUSHED (VTP NOT called)
        with mock.patch.object(
            main_mod.urllib.request,
            "urlopen",
            side_effect=AssertionError("Must not call VTP on duplicate push"),
        ):
            res_dup = main_mod.api(_FakeHttpReq(
                path="/api/vtp/push-order",
                method="POST",
                body={"wsId": ws_id, "orderId": "POS-100001"},
            ))
        self.assertEqual(res_dup.status, 409)
        dup_body = json.loads(res_dup.get_data())
        self.assertEqual(dup_body["error"], "ORDER_ALREADY_PUSHED")
        self.assertEqual(dup_body["trackingCode"], "VTP99887766")

        # 5) Fresh pushing lock (< 120s) -> 409 ORDER_ALREADY_PUSHED
        ws_ref.collection("orders").document("POS-LOCKED").set({
            "id": "POS-LOCKED",
            "customerName": "Khách B",
            "customerPhone": "0988776655",
            "shippingAddress": "Hà Nội",
            "paymentMethod": "vietqr",
            "total": 200000,
            "weightGram": 300,
            "carrierPushStatus": "pushing",
            "carrierPushLockAt": datetime.now(timezone.utc),
        })
        res_locked = main_mod.api(_FakeHttpReq(
            path="/api/vtp/push-order",
            method="POST",
            body={"wsId": ws_id, "orderId": "POS-LOCKED"},
        ))
        self.assertEqual(res_locked.status, 409)

    def test_vtp_webhook_and_sync_stock_restoration_and_idempotent_cod_cashbook(self):
        ws_id = "uid_test_owner_pos"
        mock_db = self._seed_ws(ws_id)
        main_mod = _import_main_with_stubs(mock_db)

        webhook_secret = "vtp-webhook-secret-xyz"
        mock_db.collection("vtp_configs").document(ws_id).set({
            "token": "test-vtp-fixture-00009999",
            "tokenMasked": "••••9999",
            "autoSyncCod": True,
            "webhookSecret": webhook_secret,
            "pickupStores": [{"groupaddressId": "555111", "name": "Kho Chính"}],
            "defaultPickupStoreId": "555111",
        })

        ws_ref = mock_db.collection("webapp_workspaces").document(ws_id)
        # Seed BOM material + finished product + returnable order
        ws_ref.collection("products").document("MAT-000001").set({"id": "MAT-000001", "name": "Vải cotton", "stock": 10.0})
        ws_ref.collection("products").document("PRD-000001").set({
            "id": "PRD-000001",
            "name": "Áo thun",
            "stock": 5,
            "deductMode": "recipe",
            "recipe": [{"materialId": "MAT-000001", "qty": 2}],
        })
        ws_ref.collection("products").document("PRD-000002").set({
            "id": "PRD-000002",
            "name": "Nón lưỡi trai",
            "stock": 8,
            "deductMode": "finished",
        })
        ws_ref.collection("orders").document("POS-RET").set({
            "id": "POS-RET",
            "trackingCode": "VTP-RET-01",
            "carrierProvider": "viettelpost",
            "paymentMethod": "cod",
            "codStatus": "pending",
            "shippingStatus": "shipping",
            "stockRestored": False,
            "total": 300000,
            "items": [
                {"id": "PRD-000001", "name": "Áo thun", "qty": 2},
                {"id": "PRD-000002", "name": "Nón lưỡi trai", "qty": 1},
            ],
        })
        ws_ref.collection("orders").document("POS-COD").set({
            "id": "POS-COD",
            "trackingCode": "VTP-COD-01",
            "carrierProvider": "viettelpost",
            "paymentMethod": "cod",
            "codStatus": "pending",
            "shippingStatus": "shipping",
            "customerName": "Chị Lan",
            "customerPhone": "0911222333",
            "total": 500000,
            "platformFee": 20000,
            "items": [{"id": "PRD-000002", "name": "Nón lưỡi trai", "qty": 1}],
        })

        # 1) Webhook with wrong secret -> 401
        bad_wh = main_mod.api(_FakeHttpReq(
            path="/api/vtp/webhook",
            method="POST",
            headers={},
            args={"wsId": ws_id, "secret": "wrong-secret"},
            body={"DATA": {"ORDER_REFERENCE": "POS-RET", "ORDER_STATUS": 502}},
        ))
        self.assertEqual(bad_wh.status, 401)

        # 2) Valid webhook ORDER_STATUS=502 (returned) -> restores BOM MAT-000001 (+4) & finished PRD-000002 (+1)
        ret_wh = main_mod.api(_FakeHttpReq(
            path="/api/vtp/webhook",
            method="POST",
            headers={"X-VTP-Secret": webhook_secret},
            args={"wsId": ws_id},
            body={"DATA": {"ORDER_REFERENCE": "POS-RET", "ORDER_NUMBER": "VTP-RET-01", "ORDER_STATUS": 502, "STATUS_NAME": "Chuyển hoàn"}},
        ))
        self.assertEqual(ret_wh.status, 200)
        ret_order = ws_ref.collection("orders").document("POS-RET").get().to_dict()
        self.assertEqual(ret_order["shippingStatus"], "returned")
        self.assertEqual(ret_order["codStatus"], "failed")
        self.assertTrue(ret_order["stockRestored"])
        self.assertEqual(ws_ref.collection("products").document("MAT-000001").get().to_dict()["stock"], 14.0)
        self.assertEqual(ws_ref.collection("products").document("PRD-000002").get().to_dict()["stock"], 9.0)

        # Duplicate 502 webhook does NOT double-restore stock
        ret_wh_dup = main_mod.api(_FakeHttpReq(
            path="/api/vtp/webhook",
            method="POST",
            headers={"X-VTP-Secret": webhook_secret},
            args={"wsId": ws_id},
            body={"DATA": {"ORDER_REFERENCE": "POS-RET", "ORDER_STATUS": 503}},
        ))
        self.assertEqual(ret_wh_dup.status, 200)
        self.assertEqual(ws_ref.collection("products").document("MAT-000001").get().to_dict()["stock"], 14.0)
        self.assertEqual(ws_ref.collection("products").document("PRD-000002").get().to_dict()["stock"], 9.0)

        # 3) Sync orders queries VTP for POS-COD -> 501 creates deterministic TXN-VTP-POS-COD (480,000đ)
        with mock.patch.object(
            main_mod.urllib.request,
            "urlopen",
            return_value=_FakeUrlopenResponse({
                "status": 200,
                "error": False,
                "data": {"ORDER_NUMBER": "VTP-COD-01", "ORDER_STATUS": 501, "ORDER_STATUS_NAME": "Giao thành công"},
            }),
        ):
            sync_res = main_mod.api(_FakeHttpReq(
                path="/api/vtp/sync-orders",
                method="POST",
                headers={"Authorization": "Bearer uid:uid_staff_active"},
                body={"wsId": ws_id},
            ))
        self.assertEqual(sync_res.status, 200)
        sync_body = json.loads(sync_res.get_data())
        self.assertEqual(sync_body["synced"], 1)

        cod_order = ws_ref.collection("orders").document("POS-COD").get().to_dict()
        self.assertEqual(cod_order["shippingStatus"], "completed")
        self.assertEqual(cod_order["codStatus"], "received")

        txn_doc = ws_ref.collection("cashbook").document("TXN-VTP-POS-COD").get()
        self.assertTrue(txn_doc.exists)
        txn = txn_doc.to_dict()
        self.assertEqual(txn["id"], "TXN-VTP-POS-COD")
        self.assertEqual(txn["type"], "in")
        self.assertEqual(txn["category"], "T01 - Nhận COD")
        self.assertEqual(txn["amount"], 480000)
        self.assertEqual(txn["accountId"], "bank")
        self.assertEqual(txn["refOrderId"], "POS-COD")

        # Duplicate 501 webhook does NOT create duplicate cashbook entry
        cod_wh_dup = main_mod.api(_FakeHttpReq(
            path="/api/vtp/webhook",
            method="POST",
            args={"wsId": ws_id, "secret": webhook_secret},
            body={"DATA": {"ORDER_NUMBER": "VTP-COD-01", "ORDER_STATUS": 501}},
        ))
        self.assertEqual(cod_wh_dup.status, 200)
        self.assertEqual(len(list(ws_ref.collection("cashbook").stream())), 1)


class TestGhnEndpoints(unittest.TestCase):
    def _seed_ws(self, ws_id="uid_test_owner_ghn"):
        return MockFirestoreDB({
            "webapp_workspaces": {
                ws_id: {
                    "ownerUid": "uid_test_owner",
                    "shopName": "Shop Test GHN",
                    "shopPhone": "0909111222",
                    "shopAddress": "10 Lê Lợi, Quận 1, TP. Hồ Chí Minh",
                    "staffEmails": ["cashier@gmail.com"],
                    "staffUids": ["uid_staff_active"],
                }
            },
            "staffWorkspaceMap": {
                "uid_staff_active": {
                    "uid": "uid_staff_active",
                    "wsId": ws_id,
                    "active": True,
                    "role": "staff",
                },
            },
        })

    def test_ghn_config_uses_post_shop_all_masking_and_least_privilege(self):
        ws_id = "uid_test_owner_ghn"
        mock_db = self._seed_ws(ws_id)
        main_mod = _import_main_with_stubs(mock_db)
        fake_token = "test-ghn-fixture-00004321"

        # 1) Staff cannot save GHN config
        staff_post = main_mod.api(_FakeHttpReq(
            path="/api/ghn/config",
            method="POST",
            headers={"Authorization": "Bearer uid:uid_staff_active"},
            body={"wsId": ws_id, "token": fake_token},
        ))
        self.assertEqual(staff_post.status, 403)

        # 2) Invalid token rejected
        with mock.patch.object(
            main_mod.urllib.request,
            "urlopen",
            return_value=_FakeUrlopenResponse({"code": 401, "message": "Token invalid"}),
        ):
            bad_post = main_mod.api(_FakeHttpReq(
                path="/api/ghn/config",
                method="POST",
                body={"wsId": ws_id, "token": "bad-ghn-token"},
            ))
        self.assertEqual(bad_post.status, 400)
        self.assertEqual(json.loads(bad_post.get_data())["error"], "GHN_INVALID_TOKEN")
        self.assertFalse(mock_db.collection("ghn_configs").document(ws_id).get().exists)

        # 3) Valid token calls POST /v2/shop/all with JSON offset/limit/client_phone
        captured_reqs = []

        def _mock_shop_all(req_obj, timeout=12):
            captured_reqs.append(req_obj)
            return _FakeUrlopenResponse({
                "code": 200,
                "message": "Success",
                "data": {
                    "shops": [
                        {
                            "_id": 192837,
                            "name": "Kho GHN Q1",
                            "phone": "0909111222",
                            "address": "10 Lê Lợi, Q1",
                            "district_id": 1442,
                            "ward_code": "20101",
                        }
                    ]
                },
            })

        with mock.patch.object(main_mod.urllib.request, "urlopen", side_effect=_mock_shop_all):
            ok_post = main_mod.api(_FakeHttpReq(
                path="/api/ghn/config",
                method="POST",
                body={"wsId": ws_id, "token": fake_token, "defaultServiceTypeId": 2},
            ))
        self.assertEqual(ok_post.status, 200)
        self.assertEqual(len(captured_reqs), 1)
        self.assertEqual(captured_reqs[0].get_method(), "POST")
        self.assertIn("/v2/shop/all", captured_reqs[0].full_url)
        self.assertEqual(captured_reqs[0].headers.get("Token"), fake_token)
        self.assertEqual(json.loads(captured_reqs[0].data.decode("utf-8")), {"offset": 0, "limit": 50, "client_phone": ""})

        post_body = json.loads(ok_post.get_data())
        self.assertTrue(post_body["connected"])
        self.assertEqual(post_body["tokenMasked"], "••••4321")
        self.assertEqual(post_body["shopId"], "192837")
        self.assertEqual(post_body["shopName"], "Kho GHN Q1")
        self.assertNotIn(fake_token, ok_post.get_data())
        self.assertIn("/api/ghn/webhook?wsId=", post_body["webhookUrl"])

        ws_summary = mock_db.collection("webapp_workspaces").document(ws_id).get().to_dict()
        self.assertTrue(ws_summary["ghnConnected"])
        self.assertEqual(ws_summary["ghnShopId"], "192837")
        self.assertEqual(ws_summary["ghnShopName"], "Kho GHN Q1")
        self.assertEqual(ws_summary["ghnServiceTypeId"], 2)

        # 4) Staff GET omits webhookUrl & raw secret
        staff_get = main_mod.api(_FakeHttpReq(
            path="/api/ghn/config",
            method="GET",
            headers={"Authorization": "Bearer uid:uid_staff_active"},
            args={"wsId": ws_id},
        ))
        self.assertEqual(staff_get.status, 200)
        staff_body = json.loads(staff_get.get_data())
        self.assertTrue(staff_body["connected"])
        self.assertNotIn("webhookUrl", staff_body)
        self.assertNotIn(fake_token, staff_get.get_data())

        # 5) POST /ghn/stores refreshes shops via POST /v2/shop/all
        with mock.patch.object(main_mod.urllib.request, "urlopen", side_effect=_mock_shop_all):
            stores_res = main_mod.api(_FakeHttpReq(
                path="/api/ghn/stores",
                method="POST",
                headers={"Authorization": "Bearer uid:uid_staff_active"},
                body={"wsId": ws_id},
            ))
        self.assertEqual(stores_res.status, 200)
        self.assertEqual(len(json.loads(stores_res.get_data())["shops"]), 1)

        # 6) DELETE /ghn/config owner-only cleanup
        self.assertEqual(main_mod.api(_FakeHttpReq(
            path="/api/ghn/config",
            method="DELETE",
            headers={"Authorization": "Bearer uid:uid_staff_active"},
            args={"wsId": ws_id},
        )).status, 403)
        del_res = main_mod.api(_FakeHttpReq(
            path="/api/ghn/config",
            method="DELETE",
            args={"wsId": ws_id},
        ))
        self.assertEqual(del_res.status, 200)
        self.assertFalse(mock_db.collection("ghn_configs").document(ws_id).get().exists)
        self.assertFalse(mock_db.collection("webapp_workspaces").document(ws_id).get().to_dict()["ghnConnected"])

    def test_ghn_push_order_address_resolution_prelock_failfast_and_success(self):
        ws_id = "uid_test_owner_ghn"
        mock_db = self._seed_ws(ws_id)
        main_mod = _import_main_with_stubs(mock_db)
        main_mod._GHN_MASTER_CACHE["provinces"] = None
        main_mod._GHN_MASTER_CACHE["districts"].clear()
        main_mod._GHN_MASTER_CACHE["wards"].clear()

        mock_db.collection("ghn_configs").document(ws_id).set({
            "token": "test-ghn-fixture-00008888",
            "tokenMasked": "••••8888",
            "shopId": "192837",
            "shopName": "Kho GHN Q1",
            "defaultServiceTypeId": 2,
            "defaultRequiredNote": "CHOXEMHANGKHONGTHU",
            "webhookSecret": "ghn-sec-123",
        })
        ws_ref = mock_db.collection("webapp_workspaces").document(ws_id)
        ws_ref.collection("orders").document("POS-GHN-NOADDR").set({
            "id": "POS-GHN-NOADDR",
            "customerName": "Anh Nam",
            "customerPhone": "0912345678",
            "shippingAddress": "Số 5 đường ABC",
            "paymentMethod": "cod",
            "total": 250000,
            "weightGram": 500,
            "items": [{"id": "PRD-1", "name": "Áo", "qty": 1, "weightGram": 500}],
        })
        ws_ref.collection("orders").document("POS-GHN-01").set({
            "id": "POS-GHN-01",
            "customerName": "Chị Hoa",
            "customerPhone": "0987654321",
            "shippingProvince": "TP. Hồ Chí Minh",
            "shippingWard": "Phường 1 (Quận 3)",
            "shippingAddress": "45 Lê Văn Sỹ, Phường 1 (Quận 3), TP. Hồ Chí Minh",
            "paymentMethod": "cod",
            "total": 350000,
            "codAmount": 350000,
            "weightGram": 800,
            "items": [{"id": "PRD-1", "name": "Váy linen", "qty": 1, "weightGram": 800}],
        })

        # 1) Unresolved address fails fast BEFORE acquiring lock
        res_unres = main_mod.api(_FakeHttpReq(
            path="/api/ghn/push-order",
            method="POST",
            body={"wsId": ws_id, "orderId": "POS-GHN-NOADDR"},
        ))
        self.assertEqual(res_unres.status, 400)
        self.assertEqual(json.loads(res_unres.get_data())["error"], "GHN_ADDRESS_UNRESOLVED")
        self.assertNotIn("carrierPushStatus", ws_ref.collection("orders").document("POS-GHN-NOADDR").get().to_dict())

        # 2) Valid 2-level address with "(Quận 3)" hint resolves master-data (1 province, 1 district, 1 ward) & creates order
        called_urls = []
        sent_create_payloads = []

        def _mock_ghn_flow(req_obj, timeout=15):
            url = req_obj.full_url
            called_urls.append(url)
            if "/master-data/province" in url:
                return _FakeUrlopenResponse({"code": 200, "data": [{"ProvinceID": 202, "ProvinceName": "Hồ Chí Minh"}]})
            if "/master-data/district" in url:
                return _FakeUrlopenResponse({"code": 200, "data": [{"DistrictID": 1444, "DistrictName": "Quận 3"}]})
            if "/master-data/ward" in url:
                return _FakeUrlopenResponse({"code": 200, "data": [{"WardCode": "20301", "WardName": "Phường 1"}]})
            if "/v2/shipping-order/create" in url:
                sent_create_payloads.append(json.loads(req_obj.data.decode("utf-8")))
                self.assertEqual(req_obj.headers.get("Shopid"), "192837")
                return _FakeUrlopenResponse({"code": 200, "data": {"order_code": "GHNXYZ123", "total_fee": 22000}})
            raise AssertionError(f"Unexpected GHN URL: {url}")

        with mock.patch.object(main_mod.urllib.request, "urlopen", side_effect=_mock_ghn_flow):
            res_ok = main_mod.api(_FakeHttpReq(
                path="/api/ghn/push-order",
                method="POST",
                body={"wsId": ws_id, "orderId": "POS-GHN-01"},
            ))
        self.assertEqual(res_ok.status, 200)
        ok_body = json.loads(res_ok.get_data())
        self.assertEqual(ok_body["trackingCode"], "GHNXYZ123")
        self.assertEqual(ok_body["carrierFee"], 22000)
        self.assertEqual(len(sent_create_payloads), 1)
        self.assertEqual(sent_create_payloads[0]["to_district_id"], 1444)
        self.assertEqual(sent_create_payloads[0]["to_ward_code"], "20301")
        self.assertEqual(sent_create_payloads[0]["cod_amount"], 350000)
        self.assertEqual(sent_create_payloads[0]["weight"], 800)

        saved_order = ws_ref.collection("orders").document("POS-GHN-01").get().to_dict()
        self.assertEqual(saved_order["carrier"], "GHN")
        self.assertEqual(saved_order["carrierProvider"], "ghn")
        self.assertEqual(saved_order["carrierPushStatus"], "pushed")

        # 3) Duplicate push returns 409 ORDER_ALREADY_PUSHED
        res_dup = main_mod.api(_FakeHttpReq(
            path="/api/ghn/push-order",
            method="POST",
            body={"wsId": ws_id, "orderId": "POS-GHN-01"},
        ))
        self.assertEqual(res_dup.status, 409)
        self.assertEqual(json.loads(res_dup.get_data())["error"], "ORDER_ALREADY_PUSHED")

    def test_ghn_webhook_and_sync_stock_restoration_and_cod_cashbook(self):
        ws_id = "uid_test_owner_ghn"
        mock_db = self._seed_ws(ws_id)
        main_mod = _import_main_with_stubs(mock_db)

        wh_secret = "ghn-wh-secret-999"
        mock_db.collection("ghn_configs").document(ws_id).set({
            "token": "test-ghn-fixture-00007777",
            "shopId": "192837",
            "autoSyncCod": True,
            "webhookSecret": wh_secret,
        })
        ws_ref = mock_db.collection("webapp_workspaces").document(ws_id)
        ws_ref.collection("products").document("PRD-G1").set({"id": "PRD-G1", "name": "Áo", "stock": 5, "deductMode": "finished"})
        ws_ref.collection("orders").document("POS-GHN-RET").set({
            "id": "POS-GHN-RET",
            "trackingCode": "GHN-RET-01",
            "carrierProvider": "ghn",
            "paymentMethod": "cod",
            "codStatus": "pending",
            "shippingStatus": "shipping",
            "stockRestored": False,
            "total": 200000,
            "items": [{"id": "PRD-G1", "name": "Áo", "qty": 2}],
        })
        ws_ref.collection("orders").document("POS-GHN-COD").set({
            "id": "POS-GHN-COD",
            "trackingCode": "GHN-COD-01",
            "carrierProvider": "ghn",
            "paymentMethod": "cod",
            "codStatus": "pending",
            "shippingStatus": "shipping",
            "customerName": "Anh Bình",
            "total": 400000,
            "platformFee": 15000,
            "items": [{"id": "PRD-G1", "name": "Áo", "qty": 1}],
        })

        # 1) Wrong secret -> 401
        self.assertEqual(main_mod.api(_FakeHttpReq(
            path="/api/ghn/webhook",
            method="POST",
            headers={"X-GHN-Secret": "wrong"},
            args={"wsId": ws_id},
            body={"ClientOrderCode": "POS-GHN-RET", "Status": "return"},
        )).status, 401)

        # 2) Valid webhook "return" restores stock idempotently
        res_ret = main_mod.api(_FakeHttpReq(
            path="/api/ghn/webhook",
            method="POST",
            headers={"X-GHN-Secret": wh_secret},
            args={"wsId": ws_id},
            body={"ClientOrderCode": "POS-GHN-RET", "OrderCode": "GHN-RET-01", "Status": "return"},
        ))
        self.assertEqual(res_ret.status, 200)
        self.assertEqual(ws_ref.collection("products").document("PRD-G1").get().to_dict()["stock"], 7.0)
        self.assertEqual(ws_ref.collection("orders").document("POS-GHN-RET").get().to_dict()["shippingStatus"], "returned")

        # Duplicate returned webhook does NOT double-restore
        main_mod.api(_FakeHttpReq(
            path="/api/ghn/webhook",
            method="POST",
            headers={"X-GHN-Secret": wh_secret},
            args={"wsId": ws_id},
            body={"ClientOrderCode": "POS-GHN-RET", "OrderCode": "GHN-RET-01", "Status": "returned"},
        ))
        self.assertEqual(ws_ref.collection("products").document("PRD-G1").get().to_dict()["stock"], 7.0)

        # 3) Sync orders transitions delivered -> completed and creates TXN-GHN-POS-GHN-COD
        with mock.patch.object(
            main_mod.urllib.request,
            "urlopen",
            return_value=_FakeUrlopenResponse({
                "code": 200,
                "data": {"order_code": "GHN-COD-01", "status": "delivered"},
            }),
        ):
            sync_res = main_mod.api(_FakeHttpReq(
                path="/api/ghn/sync-orders",
                method="POST",
                body={"wsId": ws_id},
            ))
        self.assertEqual(sync_res.status, 200)
        self.assertEqual(json.loads(sync_res.get_data())["synced"], 1)
        txn = ws_ref.collection("cashbook").document("TXN-GHN-POS-GHN-COD").get().to_dict()
        self.assertEqual(txn["amount"], 385000)

        # Duplicate delivered webhook does NOT duplicate cashbook
        main_mod.api(_FakeHttpReq(
            path="/api/ghn/webhook",
            method="POST",
            args={"wsId": ws_id, "secret": wh_secret},
            body={"OrderCode": "GHN-COD-01", "Status": "delivered"},
        ))
        self.assertEqual(len(list(ws_ref.collection("cashbook").stream())), 1)


class TestGhtkEndpoints(unittest.TestCase):
    def _seed_ws(self, ws_id="uid_test_owner_ghtk"):
        return MockFirestoreDB({
            "webapp_workspaces": {
                ws_id: {
                    "ownerUid": "uid_test_owner",
                    "shopName": "Shop Test GHTK",
                    "shopPhone": "0909333444",
                    "shopAddress": "20 Hai Bà Trưng, Hà Nội",
                    "staffEmails": ["cashier@gmail.com"],
                    "staffUids": ["uid_staff_active"],
                }
            },
            "staffWorkspaceMap": {
                "uid_staff_active": {
                    "uid": "uid_staff_active",
                    "wsId": ws_id,
                    "active": True,
                    "role": "staff",
                },
            },
        })

    def test_ghtk_config_stores_and_delete(self):
        ws_id = "uid_test_owner_ghtk"
        mock_db = self._seed_ws(ws_id)
        main_mod = _import_main_with_stubs(mock_db)
        fake_token = "test-ghtk-fixture-00009911"

        self.assertEqual(main_mod.api(_FakeHttpReq(
            path="/api/ghtk/config",
            method="POST",
            headers={"Authorization": "Bearer uid:uid_staff_active"},
            body={"wsId": ws_id, "token": fake_token},
        )).status, 403)

        with mock.patch.object(
            main_mod.urllib.request,
            "urlopen",
            return_value=_FakeUrlopenResponse({"success": False, "message": "Invalid GHTK token"}),
        ):
            bad_res = main_mod.api(_FakeHttpReq(
                path="/api/ghtk/config",
                method="POST",
                body={"wsId": ws_id, "token": "bad-ghtk"},
            ))
        self.assertEqual(bad_res.status, 400)
        self.assertEqual(json.loads(bad_res.get_data())["error"], "GHTK_INVALID_TOKEN")

        with mock.patch.object(
            main_mod.urllib.request,
            "urlopen",
            return_value=_FakeUrlopenResponse({
                "success": True,
                "data": [
                    {
                        "pick_address_id": "112233",
                        "pick_name": "Kho GHTK HN",
                        "address": "20 Hai Bà Trưng, Hà Nội",
                        "pick_tel": "0909333444",
                    }
                ],
            }),
        ):
            ok_res = main_mod.api(_FakeHttpReq(
                path="/api/ghtk/config",
                method="POST",
                body={"wsId": ws_id, "token": fake_token, "defaultTransport": "fly"},
            ))
        self.assertEqual(ok_res.status, 200)
        body = json.loads(ok_res.get_data())
        self.assertTrue(body["connected"])
        self.assertEqual(body["tokenMasked"], "••••9911")
        self.assertEqual(body["defaultPickAddressId"], "112233")
        self.assertEqual(body["defaultTransport"], "fly")
        self.assertNotIn(fake_token, ok_res.get_data())

        ws_doc = mock_db.collection("webapp_workspaces").document(ws_id).get().to_dict()
        self.assertTrue(ws_doc["ghtkConnected"])
        self.assertEqual(ws_doc["ghtkPickupName"], "Kho GHTK HN")

        # DELETE cleans up
        del_res = main_mod.api(_FakeHttpReq(
            path="/api/ghtk/config",
            method="DELETE",
            args={"wsId": ws_id},
        ))
        self.assertEqual(del_res.status, 200)
        self.assertFalse(mock_db.collection("ghtk_configs").document(ws_id).get().exists)
        self.assertFalse(mock_db.collection("webapp_workspaces").document(ws_id).get().to_dict()["ghtkConnected"])

    def test_ghtk_push_order_nonempty_district_hamlet_freeship_and_kg_weight(self):
        ws_id = "uid_test_owner_ghtk"
        mock_db = self._seed_ws(ws_id)
        main_mod = _import_main_with_stubs(mock_db)

        mock_db.collection("ghtk_configs").document(ws_id).set({
            "token": "test-ghtk-fixture-00002222",
            "pickupAddresses": [
                {
                    "pickAddressId": "112233",
                    "pickName": "Kho GHTK HN",
                    "pickAddress": "20 Hai Bà Trưng, Hà Nội",
                    "pickTel": "0909333444",
                }
            ],
            "defaultPickAddressId": "112233",
            "defaultTransport": "road",
        })
        ws_ref = mock_db.collection("webapp_workspaces").document(ws_id)
        ws_ref.collection("orders").document("POS-GHTK-01").set({
            "id": "POS-GHTK-01",
            "customerName": "Chị Mai",
            "customerPhone": "0938111222",
            "shippingProvince": "Hà Nội",
            "shippingWard": "Phường Tràng Tiền",
            "shippingAddress": "Số 8 Tràng Tiền, Hà Nội",
            "paymentMethod": "vietqr",
            "total": 420000,
            "weightGram": 750,
            "items": [{"id": "PRD-1", "name": "Túi vải", "qty": 1, "weightGram": 750}],
        })

        captured_payloads = []

        def _mock_ghtk_push(req_obj, timeout=15):
            captured_payloads.append(json.loads(req_obj.data.decode("utf-8")))
            return _FakeUrlopenResponse({
                "success": True,
                "order": {"label": "S123456.HN.1", "fee": 25000},
            })

        with mock.patch.object(main_mod.urllib.request, "urlopen", side_effect=_mock_ghtk_push):
            res = main_mod.api(_FakeHttpReq(
                path="/api/ghtk/push-order",
                method="POST",
                body={"wsId": ws_id, "orderId": "POS-GHTK-01", "feePayer": "receiver"},
            ))
        self.assertEqual(res.status, 200)
        res_body = json.loads(res.get_data())
        self.assertEqual(res_body["trackingCode"], "S123456.HN.1")
        self.assertEqual(res_body["carrierFee"], 25000)

        payload = captured_payloads[0]
        self.assertEqual(payload["products"][0]["weight"], 0.75)
        self.assertEqual(payload["order"]["district"], "Quận Hoàn Kiếm")
        self.assertNotEqual(payload["order"]["district"], "Khác")
        self.assertTrue(payload["order"]["hamlet"])
        self.assertEqual(payload["order"]["is_freeship"], 0)
        self.assertEqual(payload["order"]["pick_money"], 0)

    def test_ghtk_2level_district_resolution_all_63_provinces_and_prelock_validation(self):
        ws_id = "uid_test_owner_ghtk"
        mock_db = self._seed_ws(ws_id)
        main_mod = _import_main_with_stubs(mock_db)

        # 1) All 63 normalized Vietnamese provinces + aliases map to a real district (never "Khác")
        all_63_provinces = [
            "TP. Hồ Chí Minh", "Hà Nội", "Đà Nẵng", "Hải Phòng", "Cần Thơ",
            "An Giang", "Bà Rịa - Vũng Tàu", "Bắc Giang", "Bắc Kạn", "Bạc Liêu",
            "Bắc Ninh", "Bến Tre", "Bình Định", "Bình Dương", "Bình Phước",
            "Bình Thuận", "Cà Mau", "Cao Bằng", "Đắk Lắk", "Đắk Nông",
            "Điện Biên", "Đồng Nai", "Đồng Tháp", "Gia Lai", "Hà Giang",
            "Hà Nam", "Hà Tĩnh", "Hải Dương", "Hậu Giang", "Hòa Bình",
            "Hưng Yên", "Khánh Hòa", "Kiên Giang", "Kon Tum", "Lai Châu",
            "Lâm Đồng", "Lạng Sơn", "Lào Cai", "Long An", "Nam Định",
            "Nghệ An", "Ninh Bình", "Ninh Thuận", "Phú Thọ", "Phú Yên",
            "Quảng Bình", "Quảng Nam", "Quảng Ngãi", "Quảng Ninh", "Quảng Trị",
            "Sóc Trăng", "Sơn La", "Tây Ninh", "Thái Bình", "Thái Nguyên",
            "Thanh Hóa", "Thừa Thiên Huế", "Tiền Giang", "Trà Vinh", "Tuyên Quang",
            "Vĩnh Long", "Vĩnh Phúc", "Yên Bái",
        ]
        for prov in all_63_provinces:
            resolved = main_mod._resolve_ghtk_district(prov, "", "", "")
            self.assertTrue(resolved, f"Missing GHTK default district for {prov}")
            self.assertNotEqual(resolved, "Khác", f"Resolved Khác for {prov}")

        for alias in ("TP. HCM", "TP.HCM", "TP.Hồ Chí Minh", "HCM", "Sài Gòn", "Huế", "Thừa Thiên Huế", "Thừa Thiên - Huế", "Bà Rịa Vũng Tàu", "Bà Rịa-Vũng Tàu"):
            resolved_alias = main_mod._resolve_ghtk_district(alias, "", "", "")
            self.assertTrue(resolved_alias)
            self.assertNotEqual(resolved_alias, "Khác")

        self.assertEqual(main_mod._resolve_ghtk_district("TP.HCM", "", "Phường Bến Nghé", ""), "Quận 1")
        self.assertEqual(main_mod._resolve_ghtk_district("Thừa Thiên - Huế", "", "Phường Vĩnh Ninh", ""), "TP. Huế")

        # 2) Specific resolution rules: parenthesized district, city normalization, explicit district in address, never Khác
        self.assertEqual(
            main_mod._resolve_ghtk_district("TP. Hồ Chí Minh", "", "Phường 1 (Quận 3)", ""),
            "Quận 3",
        )
        self.assertEqual(
            main_mod._resolve_ghtk_district("TP. Hồ Chí Minh", "", "Phường Tân Phú (TP. Thủ Đức)", ""),
            "TP. Thủ Đức",
        )
        self.assertEqual(
            main_mod._resolve_ghtk_district("Bà Rịa - Vũng Tàu", "Vũng Tàu", "Phường 1", ""),
            "TP. Vũng Tàu",
        )
        self.assertEqual(
            main_mod._resolve_ghtk_district("Đà Nẵng", "", "", "10 Bạch Đằng, Quận Sơn Trà, Đà Nẵng"),
            "Quận Sơn Trà",
        )
        self.assertEqual(
            main_mod._resolve_ghtk_district("TP. Hồ Chí Minh", "", "Phường Bến Nghé", "123 Nguyễn Huệ, Phường Bến Nghé, TP. Hồ Chí Minh"),
            "Quận 1",
        )
        # Unrecognized province falls back cleanly without returning "Khác"
        self.assertEqual(main_mod._resolve_ghtk_district("Tỉnh Lạ", "", "Phường Trung Tâm", ""), "Phường Trung Tâm")

        # 3) Pre-lock validation rejects missing shippingProvince BEFORE acquiring lock
        mock_db.collection("ghtk_configs").document(ws_id).set({
            "token": "test-ghtk-fixture-00004444",
            "pickupAddresses": [{"pickAddressId": "112233", "pickName": "Kho HN", "pickAddress": "20 Hai Bà Trưng, Hà Nội", "pickTel": "0909333444"}],
            "defaultPickAddressId": "112233",
        })
        ws_ref = mock_db.collection("webapp_workspaces").document(ws_id)
        ws_ref.collection("orders").document("POS-GHTK-NOPROV").set({
            "id": "POS-GHTK-NOPROV",
            "customerName": "Khách thiếu tỉnh",
            "customerPhone": "0912345678",
            "shippingAddress": "Số 5 đường ABC",
            "weightGram": 500,
        })
        no_prov_res = main_mod.api(_FakeHttpReq(
            path="/api/ghtk/push-order",
            method="POST",
            body={"wsId": ws_id, "orderId": "POS-GHTK-NOPROV"},
        ))
        self.assertEqual(no_prov_res.status, 400)
        no_prov_body = json.loads(no_prov_res.get_data())
        self.assertEqual(no_prov_body["error"], "GHTK_INVALID_ORDER_FIELDS")
        self.assertIn("shippingProvince", no_prov_body["missingFields"])
        saved_noprov = ws_ref.collection("orders").document("POS-GHTK-NOPROV").get().to_dict()
        self.assertNotIn("carrierPushStatus", saved_noprov)
        self.assertNotIn("carrierPushLockAt", saved_noprov)

        # 4) Detailed error propagation when GHTK rejects payload
        ws_ref.collection("orders").document("POS-GHTK-ERR").set({
            "id": "POS-GHTK-ERR",
            "customerName": "Chị Lan",
            "customerPhone": "0938111222",
            "shippingProvince": "TP. Hồ Chí Minh",
            "shippingWard": "Phường Bến Nghé",
            "shippingAddress": "123 Nguyễn Huệ, Phường Bến Nghé, TP. Hồ Chí Minh",
            "weightGram": 500,
            "total": 200000,
        })
        with mock.patch.object(
            main_mod.urllib.request,
            "urlopen",
            return_value=_FakeUrlopenResponse({"success": False, "message": "Địa chỉ không hợp lệ", "error": {"code": "ERR_ADDR"}}),
        ):
            err_res = main_mod.api(_FakeHttpReq(
                path="/api/ghtk/push-order",
                method="POST",
                body={"wsId": ws_id, "orderId": "POS-GHTK-ERR"},
            ))
        self.assertEqual(err_res.status, 502)
        err_body = json.loads(err_res.get_data())
        self.assertIn("Địa chỉ không hợp lệ", err_body["message"])
        self.assertIn("ERR_ADDR", err_body["message"])
        failed_order = ws_ref.collection("orders").document("POS-GHTK-ERR").get().to_dict()
        self.assertEqual(failed_order["carrierPushStatus"], "failed")
        self.assertIn("ERR_ADDR", failed_order["carrierPushError"])

    def test_ghtk_webhook_json_and_form_urlencoded_plus_sync_transitions(self):
        ws_id = "uid_test_owner_ghtk"
        mock_db = self._seed_ws(ws_id)
        main_mod = _import_main_with_stubs(mock_db)

        wh_secret = "ghtk-wh-sec-555"
        mock_db.collection("ghtk_configs").document(ws_id).set({
            "token": "test-ghtk-fixture-00003333",
            "autoSyncCod": True,
            "webhookSecret": wh_secret,
        })
        ws_ref = mock_db.collection("webapp_workspaces").document(ws_id)
        ws_ref.collection("products").document("PRD-K1").set({"id": "PRD-K1", "name": "Bình nước", "stock": 10, "deductMode": "finished"})
        ws_ref.collection("orders").document("POS-GHTK-RET").set({
            "id": "POS-GHTK-RET",
            "trackingCode": "GHTK-RET-1",
            "carrierProvider": "ghtk",
            "paymentMethod": "cod",
            "codStatus": "pending",
            "shippingStatus": "shipping",
            "stockRestored": False,
            "total": 180000,
            "items": [{"id": "PRD-K1", "name": "Bình nước", "qty": 3}],
        })
        ws_ref.collection("orders").document("POS-GHTK-COD").set({
            "id": "POS-GHTK-COD",
            "trackingCode": "GHTK-COD-1",
            "carrierProvider": "ghtk",
            "paymentMethod": "cod",
            "codStatus": "pending",
            "shippingStatus": "shipping",
            "customerName": "Anh Tuấn",
            "total": 300000,
            "platformFee": 10000,
            "items": [{"id": "PRD-K1", "name": "Bình nước", "qty": 1}],
        })

        # 1) application/x-www-form-urlencoded webhook status_id=9 (returned)
        form_wh = main_mod.api(_FakeHttpReq(
            path="/api/ghtk/webhook",
            method="POST",
            headers={"X-GHTK-Secret": wh_secret},
            args={"wsId": ws_id},
            body=None,
            form={"partner_id": "POS-GHTK-RET", "label_id": "GHTK-RET-1", "status_id": "9", "reason": "Khách bom hàng"},
        ))
        self.assertEqual(form_wh.status, 200)
        self.assertEqual(ws_ref.collection("orders").document("POS-GHTK-RET").get().to_dict()["shippingStatus"], "returned")
        self.assertEqual(ws_ref.collection("products").document("PRD-K1").get().to_dict()["stock"], 13.0)

        # 2) Sync orders transitions status=5 -> completed & TXN-GHTK-POS-GHTK-COD
        with mock.patch.object(
            main_mod.urllib.request,
            "urlopen",
            return_value=_FakeUrlopenResponse({
                "success": True,
                "order": {"label_id": "GHTK-COD-1", "status": 5, "status_text": "Đã giao hàng/Chưa đối soát"},
            }),
        ):
            sync_res = main_mod.api(_FakeHttpReq(
                path="/api/ghtk/sync-orders",
                method="POST",
                body={"wsId": ws_id},
            ))
        self.assertEqual(sync_res.status, 200)
        self.assertEqual(json.loads(sync_res.get_data())["synced"], 1)
        txn = ws_ref.collection("cashbook").document("TXN-GHTK-POS-GHTK-COD").get().to_dict()
        self.assertEqual(txn["amount"], 290000)

        # 3) JSON webhook status_id=6 is idempotent for cashbook
        json_wh = main_mod.api(_FakeHttpReq(
            path="/api/ghtk/webhook",
            method="POST",
            args={"wsId": ws_id, "secret": wh_secret},
            body={"partner_id": "POS-GHTK-COD", "label_id": "GHTK-COD-1", "status_id": 6},
        ))
        self.assertEqual(json_wh.status, 200)
        self.assertEqual(len(list(ws_ref.collection("cashbook").stream())), 1)


class TestSupportRequestAndWeeklyFeedback(unittest.TestCase):
    def test_support_request_phone_validation_write_and_admin_email(self):
        mock_db = MockFirestoreDB()
        main_mod = _import_main_with_stubs(mock_db)

        # 1) Invalid phone -> 400 INVALID_PHONE
        bad_res = main_mod.api(_FakeHttpReq(
            path="/api/webapp/support-request",
            method="POST",
            headers={},
            body={"phone": "1234", "source": "signup_modal"},
        ))
        self.assertEqual(bad_res.status, 400)
        self.assertEqual(json.loads(bad_res.get_data())["error"], "INVALID_PHONE")

        # 2) Valid VN phone (+84 format) -> writes webapp_support_requests & emails ADMIN_NOTIFICATION_EMAIL
        sent_emails = []

        class _FakeSmtp:
            def login(self, user, pwd):
                return None

            def sendmail(self, from_addr, to_addrs, raw_msg):
                parsed = py_email.message_from_string(raw_msg)
                html_txt = ""
                for part in parsed.walk():
                    if part.get_content_type() == "text/html":
                        html_txt = part.get_payload(decode=True).decode("utf-8", errors="replace")
                sent_emails.append((to_addrs, html_txt))

            def quit(self):
                return None

        with mock.patch.object(main_mod.smtplib, "SMTP_SSL", return_value=_FakeSmtp()):
            ok_res = main_mod.api(_FakeHttpReq(
                path="/api/webapp/support-request",
                method="POST",
                headers={},
                body={"phone": "+84 938 134 576", "name": "Chị Lan", "source": "signup_modal"},
            ))
        self.assertEqual(ok_res.status, 200)
        ok_body = json.loads(ok_res.get_data())
        self.assertTrue(ok_body["ok"])
        self.assertEqual(ok_body["phone"], "0938134576")
        saved_req = mock_db.collection("webapp_support_requests").document(ok_body["id"]).get().to_dict()
        self.assertEqual(saved_req["phone"], "0938134576")
        self.assertEqual(saved_req["source"], "signup_modal")
        self.assertEqual(saved_req["status"], "new")
        self.assertEqual(saved_req["zaloUrl"], "https://zalo.me/0938134576")

        self.assertEqual(len(sent_emails), 1)
        self.assertEqual(sent_emails[0][0], [main_mod.ADMIN_NOTIFICATION_EMAIL])
        self.assertIn("https://zalo.me/0938134576", sent_emails[0][1])

        # 3) Non-blocking if SMTP fails
        with mock.patch.object(main_mod.smtplib, "SMTP_SSL", side_effect=RuntimeError("SMTP down")):
            res_nosmtp = main_mod.api(_FakeHttpReq(
                path="/api/webapp/support-request",
                method="POST",
                headers={},
                body={"phone": "0912345678", "source": "login_page"},
            ))
        self.assertEqual(res_nosmtp.status, 200)

    def test_weekly_feedback_endpoint_accepts_structured_payload_and_sends_email(self):
        mock_db = MockFirestoreDB()
        main_mod = _import_main_with_stubs(mock_db)

        # 1) Legacy empty message rejected
        empty_res = main_mod.api(_FakeHttpReq(
            path="/api/webapp/feedback",
            method="POST",
            body={"appId": "pos", "message": ""},
        ))
        self.assertEqual(empty_res.status, 400)
        self.assertEqual(json.loads(empty_res.get_data())["error"], "EMPTY_MESSAGE")

        # 2) Weekly feedback with sentiment + reasons succeeds even with empty message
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
                plain_txt = ""
                for part in parsed.walk():
                    if part.get_content_type() == "text/plain":
                        plain_txt = part.get_payload(decode=True).decode("utf-8", errors="replace")
                captured.append((subj, plain_txt))

            def quit(self):
                return None

        with mock.patch.object(main_mod.smtplib, "SMTP_SSL", return_value=_FakeSmtp()):
            weekly_res = main_mod.api(_FakeHttpReq(
                path="/api/webapp/feedback",
                method="POST",
                body={
                    "appId": "pos",
                    "feedbackType": "weekly",
                    "weekKey": "2026-W53",
                    "weekLabel": "53/2026",
                    "sentiment": "satisfied",
                    "reasons": ["Dễ sử dụng", "Tốc độ nhanh"],
                    "shopName": "Tiệm ABC",
                    "shopCode": "ABC1234567",
                    "memberCode": "OWN-123456",
                    "roleMode": "owner",
                    "message": "",
                },
            ))
        self.assertEqual(weekly_res.status, 200)
        self.assertTrue(json.loads(weekly_res.get_data())["ok"])
        self.assertEqual(len(captured), 1)
        subj, plain = captured[0]
        self.assertIn("53/2026", subj)
        self.assertIn("SATISFIED", subj)
        self.assertIn("Dễ sử dụng, Tốc độ nhanh", plain)

    def test_fair_use_7_day_trial_parity_limits_and_staff_account_quota(self):
        now = datetime(2026, 12, 31, 12, 0, 0, tzinfo=timezone.utc)
        day3_created = (now - timedelta(days=2)).isoformat()
        day6_created = (now - timedelta(days=5)).isoformat()
        day8_created = (now - timedelta(days=7)).isoformat()

        self.assertEqual(webapp_plans.TRIAL_FAIR_USE_DAYS, 7)
        self.assertEqual(webapp_plans.get_plan_limits("pos", "free")["maxDevices"], 4)
        self.assertEqual(webapp_plans.get_plan_limits("pos", "free")["historyDaysLimit"], 30)
        self.assertEqual(webapp_plans.get_plan_limits("pos", "go")["historyDaysLimit"], 90)
        self.assertEqual(webapp_plans.get_plan_limits("pos", "plus")["historyDaysLimit"], 365)
        self.assertEqual(webapp_plans.get_plan_limits("pos", "starter")["historyDaysLimit"], 365)
        self.assertEqual(webapp_plans.get_plan_limits("pos", "lifetime_plus")["historyDaysLimit"], 365)
        self.assertEqual(webapp_plans.get_plan_limits("pos", "pro")["historyDaysLimit"], -1)
        self.assertEqual(webapp_plans.get_plan_limits("pos", "lifetime")["historyDaysLimit"], -1)
        self.assertEqual(webapp_plans.get_plan_limits("pos", "lifetime_pro")["historyDaysLimit"], -1)
        self.assertEqual(webapp_plans.TRIAL_FAIR_USE_LIMITS["historyDaysLimit"], 365)

        db = MockFirestoreDB({
            "webapp_workspaces": {
                "ws_trial_active": {
                    "ownerUid": "uid_trial_active",
                    "industry": "retail_fnb",
                    "createdAt": day3_created,
                },
                "ws_trial_warning": {
                    "ownerUid": "uid_trial_warning",
                    "industry": "retail_fnb",
                    "createdAt": day6_created,
                },
                "ws_trial_expired": {
                    "ownerUid": "uid_trial_expired",
                    "industry": "retail_fnb",
                    "createdAt": day8_created,
                },
                "ws_prior_paid": {
                    "ownerUid": "uid_prior_paid",
                    "industry": "retail_fnb",
                    "createdAt": day3_created,
                },
            },
            "webapp_entitlements": {
                "uid_prior_paid": {
                    "apps": {
                        "pos": {
                            "tier": "pro",
                            "expiresAt": (now - timedelta(days=1)).isoformat(),
                            "trialStartedAt": day3_created,
                        }
                    },
                    "paymentHistory": [{"orderId": "DH-1", "tier": "pro"}],
                },
            },
        })

        # 1) webapp_plans._resolve_owner_pos_limits unlocks Fair Use during Days 1-7 (Days 1-4 early, Days 5-7 warning)
        trial_limits = webapp_plans._resolve_owner_pos_limits(db, "uid_trial_active", now=now)
        self.assertEqual(trial_limits["tier"], "free")
        self.assertTrue(trial_limits["isTrialActive"])
        self.assertEqual(trial_limits["trialPhase"], "trial_early")
        self.assertEqual(trial_limits["trialDaysLeft"], 5)
        self.assertEqual(trial_limits["maxStaff"], 4)
        self.assertEqual(trial_limits["maxManagers"], 1)
        self.assertEqual(trial_limits["maxProducts"], 2000)
        self.assertEqual(trial_limits["monthlyOrders"], 5000)
        self.assertEqual(trial_limits["monthlyProActions"], 200)
        self.assertEqual(trial_limits["historyDaysLimit"], 365)
        self.assertTrue(trial_limits["codReconcile"])
        self.assertTrue(trial_limits["customRoles"])
        self.assertEqual(trial_limits["maxBranches"], 1)
        self.assertEqual(trial_limits["maxWarehouses"], 1)
        self.assertEqual(trial_limits["maxOwnerDevices"], 3)
        self.assertEqual(trial_limits["maxStaffDevices"], 1)
        self.assertFalse(trial_limits["gpsLock"])
        self.assertFalse(trial_limits["auditLog"])

        warn_limits = webapp_plans._resolve_owner_pos_limits(db, "uid_trial_warning", now=now)
        self.assertTrue(warn_limits["isTrialActive"])
        self.assertEqual(warn_limits["trialPhase"], "trial_warning")
        self.assertEqual(warn_limits["trialDay"], 6)
        self.assertEqual(warn_limits["trialDaysLeft"], 2)

        # 2) Day 8+ reverts to standard free (1 staff, 0 managers, 200 products, 30d history)
        expired_trial_limits = webapp_plans._resolve_owner_pos_limits(db, "uid_trial_expired", now=now)
        self.assertEqual(expired_trial_limits["tier"], "free")
        self.assertFalse(expired_trial_limits["isTrialActive"])
        self.assertEqual(expired_trial_limits["maxStaff"], 1)
        self.assertEqual(expired_trial_limits["maxManagers"], 0)
        self.assertEqual(expired_trial_limits["maxProducts"], 200)
        self.assertEqual(expired_trial_limits["maxDevices"], 4)
        self.assertEqual(expired_trial_limits["historyDaysLimit"], 30)

        # 3) Prior paid expired account NEVER gets Fair Use trial again
        prior_paid_limits = webapp_plans._resolve_owner_pos_limits(db, "uid_prior_paid", now=now)
        self.assertEqual(prior_paid_limits["tier"], "free")
        self.assertFalse(prior_paid_limits["isTrialActive"])
        self.assertEqual(prior_paid_limits["maxStaff"], 1)
        self.assertEqual(prior_paid_limits["maxManagers"], 0)

        # 4) main._resolve_owner_pos_limits + /api/webapp/staff-account parity
        main_mod = _import_main_with_stubs(db)
        main_trial = main_mod._resolve_owner_pos_limits(db, "uid_trial_active", now=now)
        self.assertEqual(main_trial["maxStaff"], 4)
        self.assertEqual(main_trial["maxManagers"], 1)

        # Live workspace created 2 days ago via /api/webapp/staff-account allows manager creation (maxManagers=1, maxStaff=4)
        db.collection("webapp_workspaces").document("ws_live_trial").set({
            "ownerUid": "uid_test_owner",
            "industry": "retail_fnb",
            "createdAt": (datetime.now(timezone.utc) - timedelta(days=2)).isoformat(),
            "staffUids": [],
            "staffEmails": [],
            "staffRoles": {},
        })
        res_mgr = main_mod.api(_FakeHttpReq(
            path="/api/webapp/staff-account",
            method="POST",
            body={
                "wsId": "ws_live_trial",
                "staffId": "EMP-TRIAL-MGR",
                "name": "Quản lý Thử nghiệm",
                "phone": "0901112233",
                "accessRole": "manager",
                "password": "pass1234",
            },
        ))
        self.assertEqual(res_mgr.status, 200)

        # 2nd manager on Day 2 Fair Use trial is blocked (maxManagers=1)
        res_mgr2 = main_mod.api(_FakeHttpReq(
            path="/api/webapp/staff-account",
            method="POST",
            body={
                "wsId": "ws_live_trial",
                "staffId": "EMP-TRIAL-MGR2",
                "name": "Quản lý 2",
                "phone": "0901112244",
                "accessRole": "manager",
                "password": "pass1234",
            },
        ))
        self.assertEqual(res_mgr2.status, 403)
        self.assertEqual(json.loads(res_mgr2.get_data())["error"], "QUOTA_EXCEEDED_MANAGERS")


if __name__ == "__main__":
    unittest.main()
