import copy
import hashlib
import json
import os
import sys
import types
import unittest

FUNCTIONS_DIR = os.path.dirname(os.path.abspath(__file__))
if FUNCTIONS_DIR not in sys.path:
    sys.path.insert(0, FUNCTIONS_DIR)

_SERVER_TIMESTAMP_SENTINEL = "__SERVER_TIMESTAMP__"
_DELETE_FIELD_SENTINEL = "__DELETE_FIELD__"


class _MockArrayUnion:
    def __init__(self, values):
        self.values = list(values or [])


class _MockArrayRemove:
    def __init__(self, values):
        self.values = list(values or [])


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


class _MockFirestoreDB:
    def __init__(self, seed=None):
        self.store = copy.deepcopy(seed) if seed else {}

    def collection(self, name):
        return _MockCollection(self.store, name)

    def transaction(self):
        return _MockTransaction(self)


def _import_main_with_stubs(mock_db):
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

    def verify_id_token(token):
        if token == "owner-token":
            return {"uid": "uid_owner", "email": "owner@gmail.com"}
        if token == "staff-token":
            return {"uid": "uid_staff", "email": "staff@gmail.com"}
        raise ValueError("INVALID_TOKEN")

    auth_mod = sys.modules["firebase_admin.auth"]
    auth_mod.verify_id_token = verify_id_token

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
    main_mod.auth.verify_id_token = verify_id_token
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
        self.headers = headers if headers is not None else {}
        self.args = args or {}
        self.host = host
        self.form = _FakeFormDict(form) if form is not None else _FakeFormDict()

    def get_json(self, silent=True):
        return copy.deepcopy(self._body) if self._body else None


class TestPaymentGatewayWebhook(unittest.TestCase):
    def setUp(self):
        self.ws_id = "uid_owner_pos"
        self.db = _MockFirestoreDB({
            "webapp_workspaces": {
                self.ws_id: {
                    "ownerUid": "uid_owner",
                    "staffEmails": ["staff@gmail.com"],
                    "shopName": "Tiệm Cà Phê Test",
                }
            }
        })
        self.main = _import_main_with_stubs(self.db)

    def _call_api(self, path, method="POST", body=None, headers=None, args=None):
        req = _FakeHttpReq(path, method=method, body=body, headers=headers, args=args)
        resp = self.main.api(req)
        return resp.status, json.loads(resp.get_data(as_text=True))

    def test_config_owner_only_save_get_and_delete(self):
        # Staff cannot read or write payment-gateway config (secret protection)
        st, body = self._call_api(
            "/api/payment-gateway/config",
            method="GET",
            headers={"Authorization": "Bearer staff-token"},
            args={"wsId": self.ws_id},
        )
        self.assertEqual(st, 403)
        self.assertEqual(body.get("error"), "FORBIDDEN")

        # Owner saves SePay config
        st, body = self._call_api(
            "/api/payment-gateway/config",
            method="POST",
            headers={"Authorization": "Bearer owner-token"},
            body={
                "wsId": self.ws_id,
                "provider": "sepay",
                "enabled": True,
                "apiKey": "sepay_live_key_9876",
                "autoPrintOnPaid": True,
            },
        )
        self.assertEqual(st, 200)
        self.assertTrue(body["ok"])
        self.assertTrue(body["connected"])
        self.assertEqual(body["provider"], "sepay")
        self.assertEqual(body["apiKeyMasked"], "••••9876")
        self.assertIn("/api/payment-gateway/webhook?wsId=", body["webhookUrl"])
        self.assertIn("&secret=", body["webhookUrl"])

        # Workspace doc has non-secret paymentGateway flags WITHOUT webhookSecret
        ws_doc = self.db.store["webapp_workspaces"][self.ws_id]
        self.assertTrue(ws_doc["paymentGateway"]["connected"])
        self.assertEqual(ws_doc["paymentGateway"]["provider"], "sepay")
        self.assertTrue(ws_doc["paymentGateway"]["autoPrintOnPaid"])
        self.assertNotIn("secret=", ws_doc["paymentGateway"]["webhookUrl"])

        # Sending masked placeholder preserves existing apiKey
        st, body2 = self._call_api(
            "/api/payment-gateway/config",
            method="POST",
            headers={"Authorization": "Bearer owner-token"},
            body={
                "wsId": self.ws_id,
                "provider": "sepay",
                "enabled": True,
                "apiKey": "••••9876",
                "autoPrintOnPaid": False,
            },
        )
        self.assertEqual(st, 200)
        self.assertEqual(self.db.store["payment_gateway_configs"][self.ws_id]["apiKey"], "sepay_live_key_9876")
        self.assertFalse(body2["autoPrintOnPaid"])

        # Owner deletes config
        st, del_body = self._call_api(
            "/api/payment-gateway/config",
            method="DELETE",
            headers={"Authorization": "Bearer owner-token"},
            args={"wsId": self.ws_id},
        )
        self.assertEqual(st, 200)
        self.assertFalse(del_body["connected"])
        self.assertNotIn(self.ws_id, self.db.store.get("payment_gateway_configs", {}))
        self.assertFalse(self.db.store["webapp_workspaces"][self.ws_id]["paymentGateway"]["connected"])

    def test_sepay_auth_validation_fail_closed(self):
        self.db.store.setdefault("payment_gateway_configs", {})[self.ws_id] = {
            "workspaceId": self.ws_id,
            "ownerUid": "uid_owner",
            "provider": "sepay",
            "enabled": True,
            "apiKey": "sepay_secret_key_abc",
            "webhookSecret": "url_secret_xyz",
            "autoPrintOnPaid": True,
        }

        payload = {
            "id": 9001,
            "gateway": "MBBank",
            "transferType": "in",
            "transferAmount": 120000,
            "content": "Thanh toan POS-100001",
            "referenceCode": "FT26364001",
        }

        # Missing Authorization header when apiKey is configured -> 401
        st, _ = self._call_api(
            "/api/payment-gateway/webhook",
            body=payload,
            args={"wsId": self.ws_id, "secret": "url_secret_xyz"},
        )
        self.assertEqual(st, 401)

        # Wrong Apikey -> 401
        st, _ = self._call_api(
            "/api/payment-gateway/webhook",
            body=payload,
            headers={"Authorization": "Apikey wrong_key"},
            args={"wsId": self.ws_id, "secret": "url_secret_xyz"},
        )
        self.assertEqual(st, 401)

        # Wrong URL secret -> 401 even if Apikey is right
        st, _ = self._call_api(
            "/api/payment-gateway/webhook",
            body=payload,
            headers={"Authorization": "Apikey sepay_secret_key_abc"},
            args={"wsId": self.ws_id, "secret": "bad_secret"},
        )
        self.assertEqual(st, 401)

        # Valid Apikey + valid secret -> 200 & signal created
        st, res = self._call_api(
            "/payment-gateway/webhook",
            body=payload,
            headers={"Authorization": "Apikey sepay_secret_key_abc"},
            args={"wsId": self.ws_id, "secret": "url_secret_xyz"},
        )
        self.assertEqual(st, 200)
        self.assertTrue(res["ok"])
        self.assertTrue(res["matched"])
        self.assertEqual(res["orderCode"], "POS-100001")
        sig = self.db.store[f"webapp_workspaces/{self.ws_id}/vietqr_signals"]["POS-100001"]
        self.assertEqual(sig["status"], "received")
        self.assertEqual(sig["paidAmount"], 120000)

    def test_casso_auth_and_empty_ping(self):
        self.db.store.setdefault("payment_gateway_configs", {})[self.ws_id] = {
            "workspaceId": self.ws_id,
            "ownerUid": "uid_owner",
            "provider": "casso",
            "enabled": True,
            "apiKey": "casso_secure_token_123",
            "webhookSecret": "casso_url_sec",
            "autoPrintOnPaid": True,
        }

        # Invalid secure-token -> 401
        st, _ = self._call_api(
            "/api/payment-gateway/webhook",
            body={"error": 0, "data": []},
            headers={"Secure-Token": "wrong_token"},
            args={"wsId": self.ws_id, "secret": "casso_url_sec"},
        )
        self.assertEqual(st, 401)

        # Valid secure-token + empty data: [] test ping -> 200 EMPTY_DATA
        st, res = self._call_api(
            "/api/payment-gateway/webhook",
            body={"error": 0, "data": []},
            headers={"Secure-Token": "casso_secure_token_123"},
            args={"wsId": self.ws_id, "secret": "casso_url_sec"},
        )
        self.assertEqual(st, 200)
        self.assertEqual(res, {"ok": True, "matched": False, "reason": "EMPTY_DATA"})

        # Valid Casso transaction with missing hyphen in DH order code
        st, res2 = self._call_api(
            "/api/payment-gateway/webhook",
            body={
                "error": 0,
                "data": [
                    {
                        "id": 778899,
                        "tid": "FT998877",
                        "description": "CK DH223344 MUA HANG",
                        "amount": 350000,
                        "when": "2026-12-30 16:00:00",
                    }
                ],
            },
            headers={"secure-token": "casso_secure_token_123"},
            args={"wsId": self.ws_id, "secret": "casso_url_sec"},
        )
        self.assertEqual(st, 200)
        self.assertTrue(res2["matched"])
        self.assertEqual(res2["orderCode"], "DH-223344")
        self.assertEqual(res2["paidAmount"], 350000)

    def test_order_code_parsing_and_missing_tx_id_fallback(self):
        self.db.store.setdefault("payment_gateway_configs", {})[self.ws_id] = {
            "workspaceId": self.ws_id,
            "ownerUid": "uid_owner",
            "provider": "sepay",
            "enabled": True,
            "apiKey": "k1",
            "webhookSecret": "s1",
        }

        # Unrelated transfer without order code
        st, res_none = self._call_api(
            "/api/payment-gateway/webhook",
            body={
                "id": 111,
                "transferType": "in",
                "transferAmount": 50000,
                "content": "Chuyen tien an trua",
            },
            headers={"Authorization": "Bearer k1"},
            args={"wsId": self.ws_id, "secret": "s1"},
        )
        self.assertEqual(st, 200)
        self.assertEqual(res_none, {"ok": True, "matched": False, "reason": "NO_ORDER_CODE"})

        # Missing id/tid/referenceCode uses deterministic SHA-256 fallback and dedups repeat
        payload_no_id = {
            "transferType": "in",
            "transferAmount": 90000,
            "content": "MBVCB.123.POS556677.CT",
            "transactionDate": "2026-12-30 16:10:00",
        }
        st1, r1 = self._call_api(
            "/api/payment-gateway/webhook",
            body=payload_no_id,
            headers={"Authorization": "Apikey k1"},
            args={"wsId": self.ws_id, "secret": "s1"},
        )
        self.assertEqual(st1, 200)
        self.assertTrue(r1["matched"])
        self.assertEqual(r1["orderCode"], "POS-556677")
        expected_hash = hashlib.sha256(
            "POS-556677|90000|MBVCB.123.POS556677.CT|2026-12-30 16:10:00".encode("utf-8")
        ).hexdigest()[:24]
        self.assertEqual(r1["transactionId"], expected_hash)

        # Replay exact same payload without tx_id -> duplicate: True
        st2, r2 = self._call_api(
            "/api/payment-gateway/webhook",
            body=payload_no_id,
            headers={"Authorization": "Apikey k1"},
            args={"wsId": self.ws_id, "secret": "s1"},
        )
        self.assertEqual(st2, 200)
        self.assertTrue(r2["duplicate"])

    def test_underpaid_handling_for_existing_order_and_signal(self):
        self.db.store.setdefault("payment_gateway_configs", {})[self.ws_id] = {
            "workspaceId": self.ws_id,
            "ownerUid": "uid_owner",
            "provider": "sepay",
            "enabled": True,
            "apiKey": "k1",
            "webhookSecret": "s1",
        }
        orders_col = f"webapp_workspaces/{self.ws_id}/orders"
        self.db.store[orders_col] = {
            "POS-300001": {
                "id": "POS-300001",
                "paymentMethod": "vietqr",
                "status": "unpaid",
                "total": 200000,
                "paidAmount": 0,
                "debtAmount": 200000,
            }
        }

        st, res = self._call_api(
            "/api/payment-gateway/webhook",
            body={
                "id": 5001,
                "transferType": "in",
                "transferAmount": 150000,
                "content": "POS-300001",
                "referenceCode": "FT5001",
            },
            headers={"Authorization": "Apikey k1"},
            args={"wsId": self.ws_id, "secret": "s1"},
        )
        self.assertEqual(st, 200)
        self.assertFalse(res["matched"])
        self.assertEqual(res["reason"], "UNDERPAID")
        self.assertEqual(self.db.store[orders_col]["POS-300001"]["status"], "unpaid")
        sig = self.db.store[f"webapp_workspaces/{self.ws_id}/vietqr_signals"]["POS-300001"]
        self.assertEqual(sig["status"], "underpaid")
        self.assertEqual(sig["paidAmount"], 150000)

    def test_existing_paid_vietqr_order_stamps_vietqr_status_without_duplicate_cashbook(self):
        self.db.store.setdefault("payment_gateway_configs", {})[self.ws_id] = {
            "workspaceId": self.ws_id,
            "ownerUid": "uid_owner",
            "provider": "sepay",
            "enabled": True,
            "apiKey": "k1",
            "webhookSecret": "s1",
        }
        orders_col = f"webapp_workspaces/{self.ws_id}/orders"
        cashbook_col = f"webapp_workspaces/{self.ws_id}/cashbook"
        # Simulate checkoutOrderTransaction immediately marking status='paid' before bank webhook
        self.db.store[orders_col] = {
            "POS-400001": {
                "id": "POS-400001",
                "paymentMethod": "vietqr",
                "status": "paid",
                "total": 250000,
                "paidAmount": 250000,
                "debtAmount": 0,
            }
        }
        self.db.store[cashbook_col] = {
            "TXN-400001": {
                "id": "TXN-400001",
                "type": "in",
                "source": "pos_order",
                "includeInPnl": False,
                "refOrderId": "POS-400001",
                "amount": 250000,
            }
        }

        st, res = self._call_api(
            "/api/payment-gateway/webhook",
            body={
                "id": 7001,
                "gateway": "VCB",
                "transferType": "in",
                "transferAmount": 250000,
                "content": "POS-400001",
                "referenceCode": "FT7001",
            },
            headers={"Authorization": "Apikey k1"},
            args={"wsId": self.ws_id, "secret": "s1"},
        )
        self.assertEqual(st, 200)
        self.assertTrue(res["matched"])
        self.assertFalse(res["duplicate"])

        ord_after = self.db.store[orders_col]["POS-400001"]
        self.assertEqual(ord_after["vietqrStatus"], "paid")
        self.assertEqual(ord_after["qrBankRef"], "FT7001")
        self.assertEqual(ord_after["vietqrTxId"], "7001")

        # Must NOT create duplicate TXN- cashbook entry
        self.assertEqual(len(self.db.store[cashbook_col]), 1)

        # Duplicate webhook replay is idempotent
        st_dup, res_dup = self._call_api(
            "/api/payment-gateway/webhook",
            body={
                "id": 7001,
                "gateway": "VCB",
                "transferType": "in",
                "transferAmount": 250000,
                "content": "POS-400001",
                "referenceCode": "FT7001",
            },
            headers={"Authorization": "Apikey k1"},
            args={"wsId": self.ws_id, "secret": "s1"},
        )
        self.assertEqual(st_dup, 200)
        self.assertTrue(res_dup["duplicate"])
        self.assertEqual(len(self.db.store[cashbook_col]), 1)

    def test_unpaid_order_creates_single_cashbook_entry_and_marks_paid(self):
        self.db.store.setdefault("payment_gateway_configs", {})[self.ws_id] = {
            "workspaceId": self.ws_id,
            "ownerUid": "uid_owner",
            "provider": "sepay",
            "enabled": True,
            "apiKey": "k1",
            "webhookSecret": "s1",
        }
        orders_col = f"webapp_workspaces/{self.ws_id}/orders"
        cashbook_col = f"webapp_workspaces/{self.ws_id}/cashbook"
        self.db.store[orders_col] = {
            "POS-400002": {
                "id": "POS-400002",
                "paymentMethod": "split",
                "splitCashAmount": 100000,
                "splitQrAmount": 150000,
                "status": "unpaid",
                "total": 250000,
                "paidAmount": 100000,
                "debtAmount": 150000,
                "customerName": "Anh Minh",
            }
        }

        st, res = self._call_api(
            "/api/payment-gateway/webhook",
            body={
                "id": 8001,
                "gateway": "TPBank",
                "transferType": "in",
                "transferAmount": 150000,
                "content": "POS-400002",
                "referenceCode": "FT8001",
            },
            headers={"Authorization": "Apikey k1"},
            args={"wsId": self.ws_id, "secret": "s1"},
        )
        self.assertEqual(st, 200)
        self.assertTrue(res["matched"])
        ord_after = self.db.store[orders_col]["POS-400002"]
        self.assertEqual(ord_after["status"], "paid")
        self.assertEqual(ord_after["vietqrStatus"], "paid")
        self.assertEqual(ord_after["debtAmount"], 0)
        self.assertEqual(ord_after["paidAmount"], 150000)

        cb_entries = self.db.store[cashbook_col]
        self.assertEqual(len(cb_entries), 1)
        cb_doc = next(iter(cb_entries.values()))
        self.assertEqual(cb_doc["source"], "pos_order")
        self.assertIs(cb_doc["includeInPnl"], False)
        self.assertEqual(cb_doc["refOrderId"], "POS-400002")
        self.assertEqual(cb_doc["amount"], 150000)


if __name__ == "__main__":
    unittest.main()
