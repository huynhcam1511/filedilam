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


class _FakeProviderEntry:
    def __init__(self, provider_id, email=""):
        self.provider_id = provider_id
        self.email = email


class _FakeAuthUser:
    def __init__(self, uid, email, display_name="", provider_data=None, email_verified=False):
        self.uid = uid
        self.email = email
        self.display_name = display_name
        self.provider_data = list(provider_data or [])
        self.email_verified = bool(email_verified)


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
        if "email" in kwargs:
            u.email = str(kwargs["email"] or "").strip().lower()
        if "email_verified" in kwargs:
            u.email_verified = bool(kwargs["email_verified"])
        if "password" in kwargs:
            u.password = kwargs["password"]
        if "disabled" in kwargs:
            u.disabled = bool(kwargs["disabled"])
        return u

    def create_user(**kwargs):
        new_uid = f"uid_created_{len(auth_users_by_uid) + 1}"
        u = _FakeAuthUser(
            new_uid,
            kwargs.get("email", ""),
            kwargs.get("display_name", ""),
            email_verified=bool(kwargs.get("email_verified", False)),
        )
        auth_users_by_uid[new_uid] = u
        return u

    def revoke_refresh_tokens(uid):
        return None

    auth_mod = sys.modules["firebase_admin.auth"]
    auth_mod.verify_id_token = verify_id_token
    auth_mod.get_user = get_user
    auth_mod.get_user_by_email = get_user_by_email
    auth_mod.update_user = update_user
    auth_mod.create_user = create_user
    auth_mod.revoke_refresh_tokens = revoke_refresh_tokens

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
    main_mod.auth.create_user = create_user
    main_mod.auth.revoke_refresh_tokens = revoke_refresh_tokens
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

    def test_phone_user_linking_google_provider_auto_verifies_email(self):
        self.auth_users["uid_phone"].provider_data = [
            _FakeProviderEntry("password", "0938134576@phone.filedilam.vn"),
            _FakeProviderEntry("google.com", "chumoi@gmail.com"),
        ]
        req = _FakeHttpReq(
            path="/webapp/account-profile",
            method="POST",
            headers={"Authorization": "Bearer phone-token"},
            body={
                "wsId": "uid_phone_pos",
                "displayName": "Chủ Quán SĐT",
                "linkedEmail": "chumoi@gmail.com",
                "phone": "0938134576",
            },
        )
        resp = self.main.api(req)
        self.assertEqual(resp.status, 200)
        data = json.loads(resp.get_data())
        self.assertTrue(data["ok"])
        self.assertTrue(data["profile"]["linkedEmailVerified"])
        self.assertEqual(data["profile"]["linkedEmailVerifiedFor"], "chumoi@gmail.com")

        op = self.db.store["webapp_workspaces"]["uid_phone_pos"]["ownerProfile"]
        self.assertTrue(op["linkedEmailVerified"])
        self.assertEqual(op["linkedEmailVerifiedFor"], "chumoi@gmail.com")

        alias = self.db.store["accountAliases"][_email_alias_id("chumoi@gmail.com")]
        self.assertEqual(alias["uid"], "uid_phone")
        self.assertTrue(alias["linkedEmailVerified"])

    def test_resolve_login_returns_email_verified_status_for_emails(self):
        # 1. Alias with linkedEmailVerified = False -> emailVerified: False
        self.db.store["accountAliases"][_email_alias_id("chuquan@gmail.com")]["linkedEmailVerified"] = False
        req_unverified = _FakeHttpReq(
            path="/webapp/resolve-login",
            method="POST",
            body={"identifier": "ChuQuan@gmail.com"},
        )
        resp_unverified = self.main.api(req_unverified)
        self.assertEqual(resp_unverified.status, 200)
        self.assertEqual(json.loads(resp_unverified.get_data()), {
            "ok": True,
            "authEmail": "0938134576@phone.filedilam.vn",
            "emailVerified": False,
            "aliasType": "email",
        })

        # 2. Alias with linkedEmailVerified = True -> emailVerified: True
        self.db.store["accountAliases"][_email_alias_id("chuquan@gmail.com")]["linkedEmailVerified"] = True
        resp_verified = self.main.api(req_unverified)
        self.assertEqual(resp_verified.status, 200)
        self.assertEqual(json.loads(resp_verified.get_data()), {
            "ok": True,
            "authEmail": "0938134576@phone.filedilam.vn",
            "emailVerified": True,
            "aliasType": "email",
        })

        # 3. Direct Firebase Auth user without alias: unverified vs verified
        self.auth_users["uid_unverified_direct"] = _FakeAuthUser(
            "uid_unverified_direct", "chuamo@gmail.com", "Chưa Mở", email_verified=False
        )
        resp_direct_unverified = self.main.api(_FakeHttpReq(
            path="/webapp/resolve-login",
            method="POST",
            body={"identifier": "chuamo@gmail.com"},
        ))
        self.assertEqual(resp_direct_unverified.status, 200)
        self.assertEqual(json.loads(resp_direct_unverified.get_data()), {
            "ok": True,
            "authEmail": "chuamo@gmail.com",
            "emailVerified": False,
            "aliasType": "email",
        })

        self.auth_users["uid_google"].email_verified = True
        resp_direct_verified = self.main.api(_FakeHttpReq(
            path="/webapp/resolve-login",
            method="POST",
            body={"identifier": "minhanh@gmail.com"},
        ))
        self.assertEqual(resp_direct_verified.status, 200)
        self.assertEqual(json.loads(resp_direct_verified.get_data()), {
            "ok": True,
            "authEmail": "minhanh@gmail.com",
            "emailVerified": True,
            "aliasType": "email",
        })

    def test_resend_email_verification_guards_rate_limit_and_zero_link_leak(self):
        from datetime import datetime, timezone

        # 1. Already verified -> 400 ALREADY_VERIFIED
        self.db.store["accountAliases"][_email_alias_id("chuquan@gmail.com")]["linkedEmailVerified"] = True
        resp_already = self.main.api(_FakeHttpReq(
            path="/webapp/resend-email-verification",
            method="POST",
            body={"email": "chuquan@gmail.com"},
        ))
        self.assertEqual(resp_already.status, 400)
        self.assertEqual(json.loads(resp_already.get_data())["error"], "ALREADY_VERIFIED")

        # Prepare unverified account
        self.db.store["accountAliases"][_email_alias_id("chuquan@gmail.com")]["linkedEmailVerified"] = False
        self.db.store["webapp_workspaces"]["uid_phone_pos"]["ownerProfile"]["linkedEmailVerified"] = False

        # 2. SMTP not configured -> 503 SMTP_NOT_CONFIGURED and NO verificationLink / dev_link
        orig_user = self.main.SMTP_USER
        orig_pass = self.main.SMTP_PASS
        orig_sender = self.main._send_email_verification_email
        try:
            self.main.SMTP_USER = ""
            self.main.SMTP_PASS = ""
            resp_no_smtp = self.main.api(_FakeHttpReq(
                path="/webapp/resend-email-verification",
                method="POST",
                body={"email": "chuquan@gmail.com"},
            ))
            self.assertEqual(resp_no_smtp.status, 503)
            data_no_smtp = json.loads(resp_no_smtp.get_data())
            self.assertEqual(data_no_smtp["error"], "SMTP_NOT_CONFIGURED")
            self.assertNotIn("verificationLink", data_no_smtp)
            self.assertNotEqual(data_no_smtp.get("mode"), "dev_link")

            # 3. SMTP configured -> 200 email_sent, no verificationLink leaked
            sent_calls = []
            self.main.SMTP_USER = "noreply@filedilam.vn"
            self.main.SMTP_PASS = "secret"
            self.main._send_email_verification_email = lambda to_em, link, name="": (
                sent_calls.append((to_em, link, name)) or True
            )
            resp_sent = self.main.api(_FakeHttpReq(
                path="/webapp/resend-email-verification",
                method="POST",
                body={"email": "chuquan@gmail.com"},
            ))
            self.assertEqual(resp_sent.status, 200)
            data_sent = json.loads(resp_sent.get_data())
            self.assertTrue(data_sent["ok"])
            self.assertEqual(data_sent["mode"], "email_sent")
            self.assertNotIn("verificationLink", data_sent)
            self.assertEqual(len(sent_calls), 1)
            self.assertEqual(sent_calls[0][0], "chuquan@gmail.com")

            # 4. Immediate resend within 60s -> 429 RATE_LIMITED
            resp_rate = self.main.api(_FakeHttpReq(
                path="/webapp/resend-email-verification",
                method="POST",
                body={"email": "chuquan@gmail.com"},
            ))
            self.assertEqual(resp_rate.status, 429)
            data_rate = json.loads(resp_rate.get_data())
            self.assertEqual(data_rate["error"], "RATE_LIMITED")
            self.assertNotIn("verificationLink", data_rate)
        finally:
            self.main.SMTP_USER = orig_user
            self.main.SMTP_PASS = orig_pass
            self.main._send_email_verification_email = orig_sender

    def test_staff_account_kitchen_role_preserves_access_role_and_sets_portal(self):
        req_post = _FakeHttpReq(
            path="/webapp/staff-account",
            method="POST",
            headers={"Authorization": "Bearer phone-token"},
            body={
                "wsId": "uid_phone_pos",
                "staffId": "EMP-KITCHEN1",
                "name": "Bếp Trưởng",
                "phone": "0911222333",
                "accessRole": "staff",
                "systemRoleId": "kitchen",
                "defaultPortal": "kitchen",
                "branchIds": ["KHO-100001"],
                "password": "password123",
            },
        )
        resp_post = self.main.api(req_post)
        self.assertEqual(resp_post.status, 200)
        data_post = json.loads(resp_post.get_data())
        self.assertTrue(data_post["ok"])
        self.assertEqual(data_post["accessRole"], "staff")
        self.assertEqual(data_post["systemRoleId"], "kitchen")
        self.assertEqual(data_post["defaultPortal"], "kitchen")

        staff_uid = data_post["staffUid"]
        staff_doc = self.db.store["webapp_workspaces/uid_phone_pos/staff"]["EMP-KITCHEN1"]
        self.assertEqual(staff_doc["accessRole"], "staff")
        self.assertEqual(staff_doc["systemRoleId"], "kitchen")
        self.assertEqual(staff_doc["defaultPortal"], "kitchen")

        smap = self.db.store["staffWorkspaceMap"][staff_uid]
        self.assertEqual(smap["role"], "staff")
        self.assertEqual(smap["systemRoleId"], "kitchen")
        self.assertEqual(smap["defaultPortal"], "kitchen")

        ws = self.db.store["webapp_workspaces"]["uid_phone_pos"]
        self.assertEqual(ws["staffRoles"][staff_uid], "staff")
        self.assertEqual(ws["staffPortals"][staff_uid], "kitchen")

        # PATCH back to POS Thu ngân
        req_patch = _FakeHttpReq(
            path="/webapp/staff-account",
            method="PATCH",
            headers={"Authorization": "Bearer phone-token"},
            body={
                "wsId": "uid_phone_pos",
                "staffId": "EMP-KITCHEN1",
                "action": "update",
                "accessRole": "staff",
                "systemRoleId": "staff",
                "defaultPortal": "pos",
                "branchIds": ["KHO-100001"],
            },
        )
        resp_patch = self.main.api(req_patch)
        self.assertEqual(resp_patch.status, 200)
        data_patch = json.loads(resp_patch.get_data())
        self.assertEqual(data_patch["systemRoleId"], "staff")
        self.assertEqual(data_patch["defaultPortal"], "pos")
        self.assertEqual(
            self.db.store["staffWorkspaceMap"][staff_uid]["defaultPortal"],
            "pos",
        )
        self.assertEqual(
            self.db.store["webapp_workspaces"]["uid_phone_pos"]["staffPortals"][staff_uid],
            "pos",
        )

    def test_x12_sister_huong_legacy_auto_migration_idempotent_and_conflict_safe(self):
        huong_uid = "08vk1oxvEEgjVdbI9UKblFsHVTV2"
        huong_synth = "0933963984@phone.filedilam.vn"
        huong_real = "buithihuong04062000@gmail.com"
        huong_ws = f"{huong_uid}_pos_ecom"

        self.auth_users[huong_uid] = _FakeAuthUser(huong_uid, huong_synth, "Chị Hương", email_verified=False)
        self.tokens["huong-token"] = {
            "uid": huong_uid,
            "email": huong_synth,
            "email_verified": False,
            "name": "Chị Hương",
        }
        self.db.store["webapp_workspaces"][huong_ws] = {
            "ownerUid": huong_uid,
            "shopName": "Kho Sỉ Kẽm Nhung",
            "ownerProfile": {"displayName": "Chị Hương", "phone": "0933963984"},
            "securityConfig": {"ownerEmail": huong_synth},
        }
        self.db.store.setdefault("webapp_entitlements", {})[huong_uid] = {
            "uid": huong_uid,
            "email": huong_synth,
        }

        # 1) Conflict guard: if another UID already owns target Gmail, migration must abort cleanly
        self.auth_users["uid_conflict"] = _FakeAuthUser("uid_conflict", huong_real, "Other")
        resp_conflict = self.main.api(_FakeHttpReq(
            path="/webapp/resolve-login",
            method="POST",
            body={"identifier": "0933963984"},
        ))
        self.assertEqual(resp_conflict.status, 200)
        self.assertEqual(self.auth_users[huong_uid].email, huong_synth)
        del self.auth_users["uid_conflict"]

        # 2) Trigger via /webapp/resolve-login by phone -> migrates UID Auth email + aliases + workspace + entitlements
        resp_resolve = self.main.api(_FakeHttpReq(
            path="/webapp/resolve-login",
            method="POST",
            body={"identifier": "0933963984"},
        ))
        self.assertEqual(resp_resolve.status, 200)
        resolved_body = json.loads(resp_resolve.get_data())
        self.assertTrue(resolved_body["ok"])
        self.assertEqual(resolved_body["authEmail"], huong_real)
        self.assertEqual(self.auth_users[huong_uid].email, huong_real)
        self.assertTrue(self.auth_users[huong_uid].email_verified)

        p_alias = self.db.store["accountAliases"]["phone:0933963984"]
        e_alias = self.db.store["accountAliases"][_email_alias_id(huong_real)]
        self.assertEqual(p_alias["uid"], huong_uid)
        self.assertEqual(p_alias["authEmail"], huong_real)
        self.assertTrue(p_alias["linkedEmailVerified"])
        self.assertEqual(e_alias["uid"], huong_uid)
        self.assertEqual(e_alias["authEmail"], huong_real)

        ws_after = self.db.store["webapp_workspaces"][huong_ws]
        self.assertEqual(ws_after["securityConfig"]["ownerEmail"], huong_real)
        self.assertEqual(ws_after["ownerProfile"]["linkedEmail"], huong_real)
        self.assertTrue(ws_after["ownerProfile"]["linkedEmailVerified"])
        self.assertEqual(self.db.store["webapp_entitlements"][huong_uid]["email"], huong_real)

        # 3) Repeat calls via sync-profile & resolve-login remain idempotent
        resp_sync = self.main.api(_FakeHttpReq(
            path="/webapp/sync-profile",
            method="POST",
            headers={"Authorization": "Bearer huong-token"},
            body={"email": huong_synth, "industry": "ecom"},
        ))
        self.assertEqual(resp_sync.status, 200)
        self.assertEqual(self.auth_users[huong_uid].email, huong_real)

    def test_x12_email_first_staff_provisioning_and_conflict_guards(self):
        self.db.store.setdefault("webapp_entitlements", {})["uid_google"] = {
            "uid": "uid_google",
            "apps": {"pos": {"tier": "plus"}},
        }
        # 1) Create staff using real email + optional contact phone
        req_email_staff = _FakeHttpReq(
            path="/webapp/staff-account",
            method="POST",
            headers={"Authorization": "Bearer google-token"},
            body={
                "wsId": "uid_google_pos",
                "staffId": "EMP-MAIL01",
                "name": "Thu Ngân Mail",
                "email": "thungan1@gmail.com",
                "phone": "0977111222",
                "accessRole": "staff",
                "password": "Password123",
            },
        )
        resp_ok = self.main.api(req_email_staff)
        self.assertEqual(resp_ok.status, 200)
        body_ok = json.loads(resp_ok.get_data())
        self.assertTrue(body_ok["ok"])
        self.assertEqual(body_ok["loginEmail"], "thungan1@gmail.com")
        self.assertEqual(body_ok["loginPhone"], "")

        staff_uid = body_ok["staffUid"]
        self.assertTrue(self.auth_users[staff_uid].email_verified)
        self.assertIn(_email_alias_id("thungan1@gmail.com"), self.db.store["accountAliases"])
        # Contact phone must NOT be written as a login alias for email-first staff
        self.assertNotIn("phone:0977111222", self.db.store["accountAliases"])
        staff_doc = self.db.store["webapp_workspaces/uid_google_pos/staff"]["EMP-MAIL01"]
        self.assertEqual(staff_doc["phone"], "0977111222")
        self.assertEqual(staff_doc["loginPhone"], "")
        self.assertEqual(staff_doc["loginEmail"], "thungan1@gmail.com")

        # 2) III.3: Existing non-conflicting Google account is linked cleanly on email-first staff invite (200 OK)
        self.auth_users["uid_google_existing"] = _FakeAuthUser(
            "uid_google_existing",
            "existing.google@gmail.com",
            "Existing Google",
            provider_data=[_FakeProviderEntry("google.com", "existing.google@gmail.com")],
            email_verified=True,
        )
        resp_google_link = self.main.api(_FakeHttpReq(
            path="/webapp/staff-account",
            method="POST",
            headers={"Authorization": "Bearer google-token"},
            body={
                "wsId": "uid_google_pos",
                "staffId": "EMP-GLINK01",
                "name": "Google User",
                "email": "existing.google@gmail.com",
                "accessRole": "staff",
            },
        ))
        self.assertEqual(resp_google_link.status, 200)
        body_g = json.loads(resp_google_link.get_data())
        self.assertTrue(body_g["ok"])
        self.assertEqual(body_g["staffUid"], "uid_google_existing")
        self.assertEqual(body_g["loginEmail"], "existing.google@gmail.com")
        self.assertEqual(self.db.store["staffWorkspaceMap"]["uid_google_existing"]["wsId"], "uid_google_pos")

        # 3) III.3: Passwordless Gmail invite (user has not signed in yet) creates pending invite & claims on first Google Sign-In
        resp_invite = self.main.api(_FakeHttpReq(
            path="/webapp/staff-account",
            method="POST",
            headers={"Authorization": "Bearer google-token"},
            body={
                "wsId": "uid_google_pos",
                "staffId": "EMP-INVITE01",
                "name": "Nhan Vien Moi",
                "email": "new.staff.invite@gmail.com",
                "accessRole": "staff",
            },
        ))
        self.assertEqual(resp_invite.status, 200)
        body_inv = json.loads(resp_invite.get_data())
        self.assertTrue(body_inv["ok"])
        self.assertTrue(body_inv.get("pendingInvite"))
        self.assertIn("new.staff.invite@gmail.com", self.db.store.get("webapp_staff_invites", {}))

        # Employee signs in with Google -> /webapp/accept-staff-invite claims invite & binds workspace
        self.tokens["invite-staff-token"] = {
            "uid": "uid_invited_google",
            "email": "new.staff.invite@gmail.com",
            "email_verified": True,
        }
        resp_claim = self.main.api(_FakeHttpReq(
            path="/webapp/accept-staff-invite",
            method="POST",
            headers={"Authorization": "Bearer invite-staff-token"},
            body={},
        ))
        self.assertEqual(resp_claim.status, 200)
        claim_data = json.loads(resp_claim.get_data())
        self.assertTrue(claim_data["claimed"])
        self.assertEqual(self.db.store["staffWorkspaceMap"]["uid_invited_google"]["wsId"], "uid_google_pos")
        self.assertEqual(
            self.db.store["webapp_workspaces/uid_google_pos/staff"]["EMP-INVITE01"]["authUid"],
            "uid_invited_google",
        )

        # 4) Conflict guard: owner's own workspace / another owner / active staff in another workspace still return 409
        self.auth_users["uid_other_owner"] = _FakeAuthUser(
            "uid_other_owner",
            "other.owner@gmail.com",
            "Other Owner",
            provider_data=[_FakeProviderEntry("google.com", "other.owner@gmail.com")],
            email_verified=True,
        )
        self.db.store["webapp_workspaces"]["uid_other_owner_pos"] = {
            "ownerUid": "uid_other_owner",
            "shopName": "Other Shop",
        }
        resp_owner_conflict = self.main.api(_FakeHttpReq(
            path="/webapp/staff-account",
            method="POST",
            headers={"Authorization": "Bearer google-token"},
            body={
                "wsId": "uid_google_pos",
                "staffId": "EMP-OCONFLICT",
                "name": "Other Owner",
                "email": "other.owner@gmail.com",
                "accessRole": "staff",
            },
        ))
        self.assertEqual(resp_owner_conflict.status, 409)
        err_o = json.loads(resp_owner_conflict.get_data())
        self.assertEqual(err_o["error"], "STAFF_ACCOUNT_CONFLICT")
        self.assertEqual(err_o["reason"], "OWNS_WORKSPACE")

        # 5) Legacy phone-login path still blocks overwriting an existing unmapped Auth account
        self.auth_users["uid_unmapped_auth"] = _FakeAuthUser(
            "uid_unmapped_auth",
            "0911222333@phone.filedilam.vn",
            "Existing Pwd",
            provider_data=[_FakeProviderEntry("password", "0911222333@phone.filedilam.vn")],
            email_verified=False,
        )
        resp_unmapped_conflict = self.main.api(_FakeHttpReq(
            path="/webapp/staff-account",
            method="POST",
            headers={"Authorization": "Bearer google-token"},
            body={
                "wsId": "uid_google_pos",
                "staffId": "EMP-UCONFLICT",
                "name": "Unmapped Phone User",
                "phone": "0911222333",
                "accessRole": "staff",
                "password": "OverwriteAttempt123",
            },
        ))
        self.assertEqual(resp_unmapped_conflict.status, 409)
        err_u = json.loads(resp_unmapped_conflict.get_data())
        self.assertEqual(err_u["error"], "STAFF_ACCOUNT_CONFLICT")
        self.assertEqual(err_u["reason"], "EXISTING_ACCOUNT_PROTECTED")

    def test_x15_passcode_otp_preview_confirm_smtp_rate_limit_verify_attempts_and_disable(self):
        import re

        # 1) Preview returns maskedEmail without sending email
        resp_prev = self.main.api(_FakeHttpReq(
            path="/webapp/send-passcode-otp",
            method="POST",
            headers={"Authorization": "Bearer google-token"},
            body={"wsId": "uid_google_pos", "action": "preview"},
        ))
        self.assertEqual(resp_prev.status, 200)
        prev_data = json.loads(resp_prev.get_data())
        self.assertTrue(prev_data["ok"])
        self.assertIn("@gmail.com", prev_data["maskedEmail"])
        self.assertNotIn("minhanh@gmail.com", prev_data["maskedEmail"])

        # 2) Missing or mismatched confirmEmail -> 400 EMAIL_MISMATCH
        resp_mismatch = self.main.api(_FakeHttpReq(
            path="/webapp/send-passcode-otp",
            method="POST",
            headers={"Authorization": "Bearer google-token"},
            body={"wsId": "uid_google_pos", "confirmEmail": "wrong@gmail.com"},
        ))
        self.assertEqual(resp_mismatch.status, 400)
        self.assertEqual(json.loads(resp_mismatch.get_data())["error"], "EMAIL_MISMATCH")

        # 3) Legacy phone owner with no real email -> 400 OWNER_EMAIL_REQUIRED
        self.db.store["webapp_workspaces"]["uid_other_pos"] = {
            "ownerUid": "uid_other_phone",
            "shopName": "Tiệm SĐT Chưa Email",
        }
        self.tokens["other-phone-token"] = {
            "uid": "uid_other_phone",
            "email": "0909111222@phone.filedilam.vn",
            "email_verified": False,
        }
        resp_no_email = self.main.api(_FakeHttpReq(
            path="/webapp/send-passcode-otp",
            method="POST",
            headers={"Authorization": "Bearer other-phone-token"},
            body={"wsId": "uid_other_pos", "action": "preview"},
        ))
        self.assertEqual(resp_no_email.status, 400)
        self.assertEqual(json.loads(resp_no_email.get_data())["error"], "OWNER_EMAIL_REQUIRED")

        orig_user = self.main.SMTP_USER
        orig_pass = self.main.SMTP_PASS
        orig_html_sender = self.main._send_smtp_html_email
        try:
            # 4) SMTP missing -> 503 SMTP_NOT_CONFIGURED and zero OTP leak
            self.main.SMTP_USER = ""
            self.main.SMTP_PASS = ""
            resp_no_smtp = self.main.api(_FakeHttpReq(
                path="/webapp/send-passcode-otp",
                method="POST",
                headers={"Authorization": "Bearer google-token"},
                body={"wsId": "uid_google_pos", "confirmEmail": "MinhAnh@gmail.com"},
            ))
            self.assertEqual(resp_no_smtp.status, 503)
            no_smtp_body = json.loads(resp_no_smtp.get_data())
            self.assertEqual(no_smtp_body["error"], "SMTP_NOT_CONFIGURED")
            self.assertNotIn("otp", no_smtp_body)

            # 5) SMTP configured -> sends 6-digit OTP & stores SHA-256 hash
            captured_otps = []
            self.main.SMTP_USER = "noreply@filedilam.vn"
            self.main.SMTP_PASS = "secret"

            def _fake_send_html(to_email, subject, html_body, plain_body=""):
                m = re.search(r"(\d{6})", plain_body)
                if m:
                    captured_otps.append((to_email, m.group(1)))
                return True

            self.main._send_smtp_html_email = _fake_send_html
            resp_sent = self.main.api(_FakeHttpReq(
                path="/webapp/send-passcode-otp",
                method="POST",
                headers={"Authorization": "Bearer google-token"},
                body={"wsId": "uid_google_pos", "confirmEmail": "minhanh@gmail.com"},
            ))
            self.assertEqual(resp_sent.status, 200)
            sent_data = json.loads(resp_sent.get_data())
            self.assertTrue(sent_data["ok"])
            self.assertEqual(sent_data["expiresInSeconds"], 600)
            self.assertEqual(len(captured_otps), 1)
            otp_code = captured_otps[0][1]

            # 6) Immediate resend within 60s -> 429 RATE_LIMITED
            resp_rate = self.main.api(_FakeHttpReq(
                path="/webapp/send-passcode-otp",
                method="POST",
                headers={"Authorization": "Bearer google-token"},
                body={"wsId": "uid_google_pos", "confirmEmail": "minhanh@gmail.com"},
            ))
            self.assertEqual(resp_rate.status, 429)
            self.assertEqual(json.loads(resp_rate.get_data())["error"], "RATE_LIMITED")

            # 7) 5 wrong OTP attempts -> 400 INVALID_OTP then 6th call hits 429 OTP_TOO_MANY_ATTEMPTS
            wrong_otp = "000000" if otp_code != "000000" else "999999"
            new_hash = hashlib.sha256(b"new-passcode").hexdigest()
            for i in range(5):
                resp_bad = self.main.api(_FakeHttpReq(
                    path="/webapp/verify-passcode-otp",
                    method="POST",
                    headers={"Authorization": "Bearer google-token"},
                    body={"wsId": "uid_google_pos", "otp": wrong_otp, "newPasscodeHash": new_hash},
                ))
                self.assertEqual(resp_bad.status, 400)
                self.assertEqual(json.loads(resp_bad.get_data())["error"], "INVALID_OTP")
                self.assertEqual(json.loads(resp_bad.get_data())["remainingAttempts"], 4 - i)

            resp_locked = self.main.api(_FakeHttpReq(
                path="/webapp/verify-passcode-otp",
                method="POST",
                headers={"Authorization": "Bearer google-token"},
                body={"wsId": "uid_google_pos", "otp": otp_code, "newPasscodeHash": new_hash},
            ))
            self.assertEqual(resp_locked.status, 429)
            self.assertEqual(json.loads(resp_locked.get_data())["error"], "OTP_TOO_MANY_ATTEMPTS")

            # 8) Reset OTP state, verify valid OTP with invalid hash -> 400, then valid hash -> 200 & single-use
            self.db.store["webapp_passcode_otps"]["uid_google_pos"]["attempts"] = 0
            resp_bad_hash = self.main.api(_FakeHttpReq(
                path="/webapp/verify-passcode-otp",
                method="POST",
                headers={"Authorization": "Bearer google-token"},
                body={"wsId": "uid_google_pos", "otp": otp_code, "newPasscodeHash": "short"},
            ))
            self.assertEqual(resp_bad_hash.status, 400)
            self.assertEqual(json.loads(resp_bad_hash.get_data())["error"], "INVALID_PASSCODE_HASH")

            resp_reset = self.main.api(_FakeHttpReq(
                path="/webapp/verify-passcode-otp",
                method="POST",
                headers={"Authorization": "Bearer google-token"},
                body={"wsId": "uid_google_pos", "otp": otp_code, "newPasscodeHash": new_hash},
            ))
            self.assertEqual(resp_reset.status, 200)
            self.assertEqual(
                self.db.store["webapp_workspaces"]["uid_google_pos"]["securityConfig"]["managerPasscodeHash"],
                new_hash,
            )

            # Reuse same OTP -> 410 OTP_ALREADY_USED
            resp_reused = self.main.api(_FakeHttpReq(
                path="/webapp/verify-passcode-otp",
                method="POST",
                headers={"Authorization": "Bearer google-token"},
                body={"wsId": "uid_google_pos", "otp": otp_code, "newPasscodeHash": new_hash},
            ))
            self.assertEqual(resp_reused.status, 410)
            self.assertEqual(json.loads(resp_reused.get_data())["error"], "OTP_ALREADY_USED")

            # 9) Disable action clears managerPasscodeHash and sets posLockEnabled = False
            self.db.store["webapp_workspaces"]["uid_google_pos"]["securityConfig"]["posLockEnabled"] = True
            self.db.store["webapp_passcode_otps"]["uid_google_pos"]["used"] = False
            resp_disable = self.main.api(_FakeHttpReq(
                path="/webapp/verify-passcode-otp",
                method="POST",
                headers={"Authorization": "Bearer google-token"},
                body={"wsId": "uid_google_pos", "otp": otp_code, "action": "disable"},
            ))
            self.assertEqual(resp_disable.status, 200)
            sec_cfg = self.db.store["webapp_workspaces"]["uid_google_pos"]["securityConfig"]
            self.assertEqual(sec_cfg["managerPasscodeHash"], "")
            self.assertEqual(sec_cfg["posLockEnabled"], False)
        finally:
            self.main.SMTP_USER = orig_user
            self.main.SMTP_PASS = orig_pass
            self.main._send_smtp_html_email = orig_html_sender


if __name__ == "__main__":
    unittest.main()
