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


def _get_nested_field(data, dotted_key):
    if not isinstance(data, dict):
        return None
    if "." not in dotted_key:
        return data.get(dotted_key)
    cur = data
    for part in dotted_key.split("."):
        if not isinstance(cur, dict):
            return None
        cur = cur.get(part)
    return cur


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
                actual = _get_nested_field(data, field)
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


class _FakeAuthUser:
    def __init__(self, uid, email, display_name=""):
        self.uid = uid
        self.email = email
        self.display_name = display_name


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


def _email_alias_id(email_lower):
    return "email:" + hashlib.sha256(email_lower.strip().lower().encode("utf-8")).hexdigest()


def _import_main_with_stubs(mock_db, auth_users_by_uid, token_map):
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
        if token in token_map:
            return copy.deepcopy(token_map[token])
        raise ValueError("INVALID_TOKEN")

    def get_user(uid):
        if uid in auth_users_by_uid:
            return auth_users_by_uid[uid]
        raise KeyError("USER_NOT_FOUND")

    def get_user_by_email(email_str):
        target = str(email_str or "").strip().lower()
        for u in auth_users_by_uid.values():
            if str(u.email or "").strip().lower() == target:
                return u
        raise KeyError("USER_NOT_FOUND")

    def update_user(uid, **kwargs):
        u = auth_users_by_uid.get(uid)
        if not u:
            raise KeyError("USER_NOT_FOUND")
        if "display_name" in kwargs:
            u.display_name = kwargs["display_name"]
        return u

    auth_mod = sys.modules["firebase_admin.auth"]
    auth_mod.verify_id_token = verify_id_token
    auth_mod.get_user = get_user
    auth_mod.get_user_by_email = get_user_by_email
    auth_mod.update_user = update_user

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
    main_mod.auth.get_user = get_user
    main_mod.auth.get_user_by_email = get_user_by_email
    main_mod.auth.update_user = update_user
    return main_mod


class TestAccountUnificationXI3(unittest.TestCase):
    def setUp(self):
        self.auth_users = {
            "uid_phone": _FakeAuthUser("uid_phone", "0938134576@phone.filedilam.vn", "Chủ Quán SĐT"),
            "uid_google": _FakeAuthUser("uid_google", "minhanh@gmail.com", "Minh Anh"),
            "uid_other_phone": _FakeAuthUser("uid_other_phone", "0909111222@phone.filedilam.vn", "Khách Khác"),
        }
        self.tokens = {
            "phone-token": {
                "uid": "uid_phone",
                "email": "0938134576@phone.filedilam.vn",
                "email_verified": False,
                "name": "Chủ Quán SĐT",
            },
            "google-token": {
                "uid": "uid_google",
                "email": "minhanh@gmail.com",
                "email_verified": True,
                "name": "Minh Anh",
            },
            "google-other-token": {
                "uid": "uid_google",
                "email": "chuquan@gmail.com",
                "email_verified": True,
                "name": "Minh Anh",
            },
        }
        self.db = _MockFirestoreDB({
            "webapp_workspaces": {
                "uid_phone_pos": {
                    "ownerUid": "uid_phone",
                    "shopName": "Tiệm Cà Phê SĐT",
                    "ownerProfile": {
                        "displayName": "Chủ Quán SĐT",
                        "phone": "0938134576",
                        "linkedEmail": "chuquan@gmail.com",
                        "linkedEmailVerified": True,
                        "linkedEmailVerifiedFor": "chuquan@gmail.com",
                    },
                },
                "uid_google_pos": {
                    "ownerUid": "uid_google",
                    "shopName": "Shop Google",
                    "ownerProfile": {
                        "displayName": "Minh Anh",
                        "linkedEmail": "minhanh@gmail.com",
                    },
                },
            },
            "accountAliases": {
                _email_alias_id("chuquan@gmail.com"): {
                    "uid": "uid_phone",
                    "authEmail": "0938134576@phone.filedilam.vn",
                    "linkedEmail": "chuquan@gmail.com",
                    "hasRealEmail": True,
                    "aliasType": "email",
                    "aliasValue": "chuquan@gmail.com",
                    "active": True,
                },
            },
        })
        self.main = _import_main_with_stubs(self.db, self.auth_users, self.tokens)

    def test_sync_profile_detects_gmail_linked_to_phone_uid_conflict(self):
        req = _FakeHttpReq(
            path="/webapp/sync-profile",
            method="POST",
            headers={"Authorization": "Bearer google-other-token"},
            body={"email": "chuquan@gmail.com", "industry": "retail_fnb"},
        )
        resp = self.main.api(req)
        self.assertEqual(resp.status, 409)
        data = json.loads(resp.get_data())
        self.assertTrue(data["conflict"])
        self.assertEqual(data["error"], "GMAIL_LINKED_TO_OTHER_UID")
        self.assertEqual(data["linkedUid"], "uid_phone")
        self.assertEqual(data["maskedPhone"], "093***576")

        # Existing email alias must NOT be overwritten by the conflicting Google UID
        alias = self.db.store["accountAliases"][_email_alias_id("chuquan@gmail.com")]
        self.assertEqual(alias["uid"], "uid_phone")
        # Conflicting UID must NOT get an entitlement created for that Gmail
        self.assertNotIn("uid_google", self.db.store.get("webapp_entitlements", {}))

    def test_sync_profile_detects_conflict_from_workspace_even_without_alias(self):
        # Remove alias doc to verify workspace fallback check catches legacy linkedEmail
        self.db.store["accountAliases"].clear()
        req = _FakeHttpReq(
            path="/webapp/sync-profile",
            method="POST",
            headers={"Authorization": "Bearer google-other-token"},
            body={"email": "chuquan@gmail.com", "industry": "retail_fnb"},
        )
        resp = self.main.api(req)
        self.assertEqual(resp.status, 409)
        data = json.loads(resp.get_data())
        self.assertTrue(data["conflict"])
        self.assertEqual(data["error"], "GMAIL_LINKED_TO_OTHER_UID")
        self.assertEqual(data["linkedUid"], "uid_phone")
        self.assertEqual(data["maskedPhone"], "093***576")

    def test_sync_profile_upserts_email_and_phone_aliases_when_no_conflict(self):
        # Clean Google user syncing profile
        req = _FakeHttpReq(
            path="/webapp/sync-profile",
            method="POST",
            headers={"Authorization": "Bearer google-token"},
            body={"email": "minhanh@gmail.com", "industry": "retail_fnb"},
        )
        resp = self.main.api(req)
        self.assertEqual(resp.status, 200)
        data = json.loads(resp.get_data())
        self.assertTrue(data["ok"])
        email_alias = self.db.store["accountAliases"][_email_alias_id("minhanh@gmail.com")]
        self.assertEqual(email_alias["uid"], "uid_google")
        self.assertEqual(email_alias["authEmail"], "minhanh@gmail.com")
        self.assertTrue(email_alias["linkedEmailVerified"])

        # Phone user syncing profile also keeps accountAliases/phone:<digits> in sync
        req_phone = _FakeHttpReq(
            path="/webapp/sync-profile",
            method="POST",
            headers={"Authorization": "Bearer phone-token"},
            body={"email": "0938134576@phone.filedilam.vn", "industry": "retail_fnb"},
        )
        resp_phone = self.main.api(req_phone)
        self.assertEqual(resp_phone.status, 200)
        phone_alias = self.db.store["accountAliases"]["phone:0938134576"]
        self.assertEqual(phone_alias["uid"], "uid_phone")
        self.assertEqual(phone_alias["phone"], "0938134576")
        self.assertEqual(self.db.store["webapp_entitlements"]["uid_phone"]["phone"], "0938134576")

    def test_google_user_adds_phone_writes_alias_and_resolves_login(self):
        req = _FakeHttpReq(
            path="/webapp/account-profile",
            method="POST",
            headers={"Authorization": "Bearer google-token"},
            body={
                "wsId": "uid_google_pos",
                "displayName": "Minh Anh",
                "linkedEmail": "minhanh@gmail.com",
                "phone": "+84 912 345 678",
            },
        )
        resp = self.main.api(req)
        self.assertEqual(resp.status, 200)
        data = json.loads(resp.get_data())
        self.assertTrue(data["ok"])
        self.assertEqual(data["profile"]["phone"], "0912345678")

        p_alias = self.db.store["accountAliases"]["phone:0912345678"]
        self.assertEqual(p_alias["uid"], "uid_google")
        self.assertEqual(p_alias["authEmail"], "minhanh@gmail.com")
        self.assertEqual(p_alias["linkedEmail"], "minhanh@gmail.com")
        self.assertTrue(p_alias["active"])

        self.assertEqual(
            self.db.store["webapp_workspaces"]["uid_google_pos"]["ownerProfile"]["phone"],
            "0912345678",
        )
        self.assertEqual(self.db.store["webapp_entitlements"]["uid_google"]["phone"], "0912345678")

        # Verify /webapp/resolve-login with that phone returns Google user's authEmail
        resolve_req = _FakeHttpReq(
            path="/webapp/resolve-login",
            method="POST",
            body={"identifier": "0912 345 678"},
        )
        resolve_resp = self.main.api(resolve_req)
        self.assertEqual(resolve_resp.status, 200)
        self.assertEqual(json.loads(resolve_resp.get_data()), {
            "ok": True,
            "authEmail": "minhanh@gmail.com",
        })

    def test_account_profile_rejects_duplicate_phone_in_auth_or_aliases(self):
        # Case 1: Phone exists in Firebase Auth (0909111222@phone.filedilam.vn) under uid_other_phone
        req_auth_dup = _FakeHttpReq(
            path="/webapp/account-profile",
            method="POST",
            headers={"Authorization": "Bearer google-token"},
            body={
                "wsId": "uid_google_pos",
                "displayName": "Minh Anh",
                "phone": "0909111222",
            },
        )
        resp_auth_dup = self.main.api(req_auth_dup)
        self.assertEqual(resp_auth_dup.status, 409)
        self.assertEqual(json.loads(resp_auth_dup.get_data())["error"], "PHONE_ALREADY_IN_USE")

        # Case 2: Phone exists in accountAliases under another UID
        self.db.store["accountAliases"]["phone:0988777666"] = {
            "uid": "uid_phone",
            "phone": "0988777666",
            "active": True,
        }
        req_alias_dup = _FakeHttpReq(
            path="/webapp/account-profile",
            method="POST",
            headers={"Authorization": "Bearer google-token"},
            body={
                "wsId": "uid_google_pos",
                "displayName": "Minh Anh",
                "phone": "0988777666",
            },
        )
        resp_alias_dup = self.main.api(req_alias_dup)
        self.assertEqual(resp_alias_dup.status, 409)
        self.assertEqual(json.loads(resp_alias_dup.get_data())["error"], "PHONE_ALREADY_IN_USE")

    def test_account_profile_rejects_duplicate_linked_email(self):
        # Phone user trying to link Gmail already owned by Google user (minhanh@gmail.com)
        req = _FakeHttpReq(
            path="/webapp/account-profile",
            method="POST",
            headers={"Authorization": "Bearer phone-token"},
            body={
                "wsId": "uid_phone_pos",
                "displayName": "Chủ Quán SĐT",
                "linkedEmail": "minhanh@gmail.com",
            },
        )
        resp = self.main.api(req)
        self.assertEqual(resp.status, 409)
        self.assertEqual(json.loads(resp.get_data())["error"], "LINKED_EMAIL_ALREADY_IN_USE")

    def test_google_user_empty_linked_email_preserves_alias_and_verification(self):
        alias_id = _email_alias_id("minhanh@gmail.com")
        self.db.store["accountAliases"][alias_id] = {
            "uid": "uid_google",
            "authEmail": "minhanh@gmail.com",
            "linkedEmail": "minhanh@gmail.com",
            "hasRealEmail": True,
            "aliasType": "email",
            "aliasValue": "minhanh@gmail.com",
            "active": True,
        }
        self.db.store["webapp_workspaces"]["uid_google_pos"]["ownerProfile"] = {
            "displayName": "Minh Anh",
            "linkedEmail": "minhanh@gmail.com",
            "linkedEmailVerified": True,
            "linkedEmailVerifiedFor": "minhanh@gmail.com",
        }

        req = _FakeHttpReq(
            path="/webapp/account-profile",
            method="POST",
            headers={"Authorization": "Bearer google-token"},
            body={
                "wsId": "uid_google_pos",
                "displayName": "Minh Anh Updated",
                "linkedEmail": "",
                "phone": "0912345678",
            },
        )
        resp = self.main.api(req)
        self.assertEqual(resp.status, 200)
        data = json.loads(resp.get_data())
        self.assertTrue(data["ok"])

        # Email alias must NOT be deleted
        self.assertIn(alias_id, self.db.store["accountAliases"])
        self.assertEqual(self.db.store["accountAliases"][alias_id]["uid"], "uid_google")
        self.assertTrue(self.db.store["accountAliases"][alias_id]["active"])

        # Workspace ownerProfile linkedEmail & verification flags must NOT be wiped
        op = self.db.store["webapp_workspaces"]["uid_google_pos"]["ownerProfile"]
        self.assertEqual(op["linkedEmail"], "minhanh@gmail.com")
        self.assertTrue(op["linkedEmailVerified"])
        self.assertEqual(op["linkedEmailVerifiedFor"], "minhanh@gmail.com")
        self.assertEqual(op["phone"], "0912345678")


if __name__ == "__main__":
    unittest.main()
