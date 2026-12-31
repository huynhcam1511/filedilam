import base64
import copy
import email as py_email
import hashlib
import json
import os
import sys
import unittest
from email import header as py_email_header
from unittest import mock

FUNCTIONS_DIR = os.path.dirname(os.path.abspath(__file__))
if FUNCTIONS_DIR not in sys.path:
    sys.path.insert(0, FUNCTIONS_DIR)

from test_account_unification import (
    _FakeAuthUser,
    _FakeHttpReq,
    _MockFirestoreDB,
    _import_main_with_stubs,
)

# Valid 1x1 transparent PNG bytes
_TINY_PNG_BYTES = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
)
_TINY_PNG_DATA_URL = "data:image/png;base64," + base64.b64encode(_TINY_PNG_BYTES).decode("ascii")


def _decode_header_str(val):
    if not val:
        return ""
    return "".join(
        chunk.decode(charset or "utf-8") if isinstance(chunk, bytes) else chunk
        for chunk, charset in py_email_header.decode_header(val)
    )


class _RecordingSmtp:
    def __init__(self, outbox, fail_login=False, fail_send=False):
        self._outbox = outbox
        self._fail_login = fail_login
        self._fail_send = fail_send

    def login(self, user, pwd):
        if self._fail_login:
            raise RuntimeError("SMTP auth failed")

    def sendmail(self, from_addr, to_addrs, raw_msg):
        if self._fail_send:
            raise RuntimeError("SMTP send failed")
        parsed = py_email.message_from_string(raw_msg)
        self._outbox.append({
            "from": from_addr,
            "to": list(to_addrs),
            "raw": raw_msg,
            "parsed": parsed,
            "subject": _decode_header_str(parsed.get("Subject", "")),
        })

    def quit(self):
        return None


class SupportTicketsBackendTests(unittest.TestCase):
    def setUp(self):
        self.auth_users = {
            "uid_owner": _FakeAuthUser("uid_owner", "owner@gmail.com", "Chủ Shop", email_verified=True),
            "uid_staff": _FakeAuthUser("uid_staff", "0912345678@phone.filedilam.vn", "Nhân Viên A"),
            "uid_stranger": _FakeAuthUser("uid_stranger", "stranger@gmail.com", "Người Lạ", email_verified=True),
        }
        self.tokens = {
            "owner-token": {"uid": "uid_owner", "email": "owner@gmail.com", "name": "Chủ Shop"},
            "staff-token": {"uid": "uid_staff", "email": "0912345678@phone.filedilam.vn", "name": "Nhân Viên A"},
            "stranger-token": {"uid": "uid_stranger", "email": "stranger@gmail.com", "name": "Người Lạ"},
        }
        self.seed = {
            "webapp_workspaces": {
                "ws_shop_1": {
                    "ownerUid": "uid_owner",
                    "shopCode": "SHOP000001",
                    "shopName": "Tiệm Cà Phê Mộc",
                    "ownerProfile": {
                        "phone": "0938134576",
                        "linkedEmail": "owner@gmail.com",
                    },
                },
                "ws_shop_2": {
                    "ownerUid": "uid_owner",
                    "shopCode": "SHOP000002",
                    "shopName": "Tiệm Bánh An",
                },
            },
            "staffWorkspaceMap": {
                "uid_staff": {
                    "wsId": "ws_shop_1",
                    "active": True,
                    "role": "staff",
                },
            },
            "webapp_config": {
                "pos": {
                    "errorAlertCooldownSeconds": 900,
                },
            },
        }
        self.db = _MockFirestoreDB(self.seed)
        self.main = _import_main_with_stubs(self.db, self.auth_users, self.tokens)

    def _post_ticket(self, token=None, body=None, outbox=None, fail_send=False):
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        req = _FakeHttpReq("/api/webapp/support-tickets", method="POST", body=body or {}, headers=headers)
        if outbox is not None:
            with mock.patch.object(
                self.main.smtplib,
                "SMTP_SSL",
                side_effect=lambda *a, **kw: _RecordingSmtp(outbox, fail_send=fail_send),
            ):
                return self.main.api(req)
        return self.main.api(req)

    def _post_reply(self, token=None, body=None):
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        req = _FakeHttpReq("/api/webapp/support-tickets/reply", method="POST", body=body or {}, headers=headers)
        return self.main.api(req)

    def test_post_support_ticket_requires_auth_and_verifies_workspace_access(self):
        # Unauthenticated -> 401
        resp_unauth = self._post_ticket(token=None, body={"wsId": "ws_shop_1", "subject": "Lỗi POS"})
        self.assertEqual(resp_unauth.status, 401)
        self.assertEqual(json.loads(resp_unauth.get_data())["error"], "AUTH_REQUIRED")

        # Stranger accessing someone else's workspace -> 403
        resp_forbidden = self._post_ticket(token="stranger-token", body={"wsId": "ws_shop_1", "subject": "Lỗi POS"})
        self.assertEqual(resp_forbidden.status, 403)
        self.assertEqual(json.loads(resp_forbidden.get_data())["error"], "FORBIDDEN")

    def test_post_support_ticket_validates_id_persists_context_and_strips_bad_screenshots(self):
        outbox = []
        oversized_png = "data:image/png;base64," + base64.b64encode(b"A" * 205_000).decode("ascii")
        bad_screenshots = [
            "javascript:alert(1)",
            "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
            "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
            "data:image/png;base64,!!!not-valid-base64!!!",
            oversized_png,
        ]
        for idx, bad_ss in enumerate(bad_screenshots):
            tid = f"TCK-10000{idx}"
            resp = self._post_ticket(
                token="owner-token",
                outbox=outbox,
                body={
                    "ticketId": tid,
                    "wsId": "ws_shop_1",
                    "source": "one_tap_error",
                    "ticketCategory": "bug_save_load",
                    "subject": "Lỗi lưu đơn POS",
                    "description": "Khách bấm thanh toán nhưng không lưu.",
                    "fingerprint": f"FP-BADSS-{idx}",
                    "screenshotDataUrl": bad_ss,
                    "errorContext": {
                        "rawError": "FirebaseError: DEADLINE_EXCEEDED",
                        "friendlyError": "Kết nối chậm, vui lòng thử lại.",
                        "stack": "Error: DEADLINE_EXCEEDED\n  at checkoutOrderTransaction",
                        "tab": "pos",
                        "action": "checkoutOrderTransaction",
                        "httpStatus": 504,
                        "timestampMs": 1735600000000,
                    },
                },
            )
            self.assertEqual(resp.status, 200, f"failed for bad screenshot index {idx}")
            payload = json.loads(resp.get_data())
            self.assertTrue(payload["ok"])
            self.assertEqual(payload["ticketId"], tid)
            saved = self.db.store["webapp_support_tickets"][tid]
            self.assertEqual(saved["screenshotDataUrl"], "")
            self.assertEqual(saved["source"], "one_tap_error")
            self.assertEqual(saved["fingerprint"], f"FP-BADSS-{idx}")
            self.assertEqual(saved["errorContext"]["rawError"], "FirebaseError: DEADLINE_EXCEEDED")
            self.assertEqual(saved["errorContext"]["httpStatus"], 504)

        # Missing ticketId -> auto-generates TCK-XXXXXX, computes fingerprint, keeps valid PNG screenshot & writes webapp_errors
        resp_gen = self._post_ticket(
            token="staff-token",
            outbox=outbox,
            body={
                "wsId": "ws_shop_1",
                "source": "error_boundary",
                "screenshotDataUrl": _TINY_PNG_DATA_URL,
                "errorContext": {
                    "rawError": "TypeError: Cannot read properties of undefined",
                    "tab": "orders",
                    "action": "renderOrderRow",
                    "timestampMs": 1735600001000,
                },
            },
        )
        self.assertEqual(resp_gen.status, 200)
        gen_payload = json.loads(resp_gen.get_data())
        gen_tid = gen_payload["ticketId"]
        self.assertRegex(gen_tid, r"^TCK-\d{6}$")
        saved_gen = self.db.store["webapp_support_tickets"][gen_tid]
        self.assertEqual(saved_gen["screenshotDataUrl"], _TINY_PNG_DATA_URL)
        self.assertEqual(saved_gen["source"], "error_boundary")
        self.assertRegex(saved_gen["fingerprint"], r"^FP-[0-9A-F]{12}$")
        err_docs = self.db.store.get("webapp_errors", {})
        self.assertTrue(any(d.get("ticketId") == gen_tid for d in err_docs.values()))

    def test_admin_alert_email_recipient_resolution_and_fallback(self):
        cases = [
            ("valid override", "ops-alerts@filedilam.vn", "ops-alerts@filedilam.vn"),
            ("missing", "", self.main.ADMIN_NOTIFICATION_EMAIL),
            ("invalid format", "not-an-email", self.main.ADMIN_NOTIFICATION_EMAIL),
            ("newline injected", "ops@filedilam.vn\r\nBcc: evil@attacker.com", self.main.ADMIN_NOTIFICATION_EMAIL),
        ]
        for idx, (label, cfg_email, expected_to) in enumerate(cases):
            outbox = []
            self.db.collection("webapp_config").document("pos").set({"adminAlertEmail": cfg_email}, merge=True)
            resp = self._post_ticket(
                token="owner-token",
                outbox=outbox,
                body={
                    "wsId": "ws_shop_1",
                    "fingerprint": f"FP-RCPT-{idx}",
                    "subject": f"Test recipient {label}",
                    "errorContext": {"rawError": f"Error {idx}", "tab": "pos", "action": "save"},
                },
            )
            self.assertEqual(resp.status, 200)
            payload = json.loads(resp.get_data())
            self.assertTrue(payload["emailSent"], label)
            self.assertEqual(len(outbox), 1, label)
            self.assertEqual(outbox[0]["to"], [expected_to], label)

    def test_admin_alert_email_header_escaping_and_multipart_inline_screenshot(self):
        outbox = []
        resp = self._post_ticket(
            token="owner-token",
            outbox=outbox,
            body={
                "ticketId": "TCK-777888",
                "wsId": "ws_shop_1",
                "shopName": "<script>alert('shop')</script>",
                "subject": "Lỗi thanh toán\r\nBcc: evil@attacker.com",
                "description": "<img src=x onerror=alert(1)>",
                "fingerprint": "FP-XSS-MIME-01",
                "screenshotDataUrl": _TINY_PNG_DATA_URL,
                "errorContext": {
                    "rawError": "<b>RAW_XSS</b> & fail",
                    "stack": "at <script>fn()</script>\nline 2",
                    "tab": "pos",
                    "action": "checkout",
                    "httpStatus": 500,
                },
            },
        )
        self.assertEqual(resp.status, 200)
        self.assertEqual(len(outbox), 1)
        sent = outbox[0]

        # Subject has no CR/LF header injection
        self.assertNotIn("\r", sent["subject"])
        self.assertNotIn("\n", sent["subject"])
        self.assertNotIn("\r\nBcc:", sent["raw"].split("\n\n", 1)[0])

        parsed = sent["parsed"]
        # Top-level must be multipart/related containing multipart/alternative + inline image/png
        self.assertEqual(parsed.get_content_type(), "multipart/related")
        top_parts = parsed.get_payload()
        self.assertEqual(len(top_parts), 2)
        self.assertEqual(top_parts[0].get_content_type(), "multipart/alternative")
        self.assertEqual(top_parts[1].get_content_type(), "image/png")
        self.assertEqual(top_parts[1].get("Content-ID"), "<ticket-screenshot>")
        self.assertIn("inline", top_parts[1].get("Content-Disposition", ""))
        self.assertEqual(top_parts[1].get_payload(decode=True), _TINY_PNG_BYTES)

        alt_parts = top_parts[0].get_payload()
        html_part = next(p for p in alt_parts if p.get_content_type() == "text/html")
        html_body = html_part.get_payload(decode=True).decode("utf-8")

        # All untrusted fields must be html.escaped
        self.assertNotIn("<script>alert('shop')</script>", html_body)
        self.assertIn("&lt;script&gt;alert(&#x27;shop&#x27;)&lt;/script&gt;", html_body)
        self.assertNotIn("<img src=x onerror=alert(1)>", html_body)
        self.assertIn("&lt;img src=x onerror=alert(1)&gt;", html_body)
        self.assertNotIn("<b>RAW_XSS</b>", html_body)
        self.assertIn("&lt;b&gt;RAW_XSS&lt;/b&gt; &amp; fail", html_body)
        self.assertNotIn("<script>fn()</script>", html_body)
        self.assertIn("src='cid:ticket-screenshot'", html_body)

    def test_two_phase_anti_spam_lease_cooldown_retry_and_isolation(self):
        # 1) First alert for (ws_shop_1, FP-DEDUP-1) sends email
        outbox = []
        r1 = self._post_ticket(
            token="owner-token",
            outbox=outbox,
            body={
                "ticketId": "TCK-200001",
                "wsId": "ws_shop_1",
                "fingerprint": "FP-DEDUP-1",
                "errorContext": {"rawError": "Timeout", "tab": "pos", "action": "save"},
            },
        )
        self.assertEqual(r1.status, 200)
        p1 = json.loads(r1.get_data())
        self.assertTrue(p1["emailSent"])
        self.assertFalse(p1["emailSuppressed"])
        self.assertEqual(len(outbox), 1)

        # 2) Second identical (fingerprint + shop) within cooldown -> suppresses email, increments suppressedCount, STILL writes ticket
        r2 = self._post_ticket(
            token="owner-token",
            outbox=outbox,
            body={
                "ticketId": "TCK-200002",
                "wsId": "ws_shop_1",
                "fingerprint": "FP-DEDUP-1",
                "errorContext": {"rawError": "Timeout", "tab": "pos", "action": "save"},
            },
        )
        self.assertEqual(r2.status, 200)
        p2 = json.loads(r2.get_data())
        self.assertFalse(p2["emailSent"])
        self.assertTrue(p2["emailSuppressed"])
        self.assertEqual(len(outbox), 1)
        self.assertIn("TCK-200002", self.db.store["webapp_support_tickets"])
        dedup_key_1 = hashlib.sha256(b"ws_shop_1|FP-DEDUP-1").hexdigest()
        self.assertEqual(self.db.store["webapp_ticket_alert_dedup"][dedup_key_1]["suppressedCount"], 1)

        # 3) Different shop with SAME fingerprint -> sends email immediately
        r_diff_shop = self._post_ticket(
            token="owner-token",
            outbox=outbox,
            body={
                "ticketId": "TCK-200003",
                "wsId": "ws_shop_2",
                "fingerprint": "FP-DEDUP-1",
                "errorContext": {"rawError": "Timeout", "tab": "pos", "action": "save"},
            },
        )
        self.assertEqual(r_diff_shop.status, 200)
        self.assertTrue(json.loads(r_diff_shop.get_data())["emailSent"])
        self.assertEqual(len(outbox), 2)

        # 4) Same shop with DIFFERENT fingerprint -> sends email immediately
        r_diff_fp = self._post_ticket(
            token="owner-token",
            outbox=outbox,
            body={
                "ticketId": "TCK-200004",
                "wsId": "ws_shop_1",
                "fingerprint": "FP-DEDUP-2",
                "errorContext": {"rawError": "Other error", "tab": "orders", "action": "void"},
            },
        )
        self.assertEqual(r_diff_fp.status, 200)
        self.assertTrue(json.loads(r_diff_fp.get_data())["emailSent"])
        self.assertEqual(len(outbox), 3)

        # 5) Expired cooldown for (ws_shop_1, FP-DEDUP-1) -> sends email immediately & includes suppressed count note
        self.db.collection("webapp_ticket_alert_dedup").document(dedup_key_1).set(
            {"lastSentAtMs": 1},
            merge=True,
        )
        r_expired = self._post_ticket(
            token="owner-token",
            outbox=outbox,
            body={
                "ticketId": "TCK-200005",
                "wsId": "ws_shop_1",
                "fingerprint": "FP-DEDUP-1",
                "errorContext": {"rawError": "Timeout", "tab": "pos", "action": "save"},
            },
        )
        self.assertEqual(r_expired.status, 200)
        p_exp = json.loads(r_expired.get_data())
        self.assertTrue(p_exp["emailSent"])
        self.assertFalse(p_exp["emailSuppressed"])
        self.assertEqual(len(outbox), 4)
        self.assertEqual(self.db.store["webapp_ticket_alert_dedup"][dedup_key_1]["suppressedCount"], 0)

        # 6) SMTP failure clears sendingUntilMs lease so very next error alert retries cleanly
        r_fail = self._post_ticket(
            token="owner-token",
            outbox=outbox,
            fail_send=True,
            body={
                "ticketId": "TCK-200006",
                "wsId": "ws_shop_1",
                "fingerprint": "FP-SMTP-RETRY",
                "errorContext": {"rawError": "Transient error", "tab": "pos", "action": "sync"},
            },
        )
        self.assertEqual(r_fail.status, 200)
        p_fail = json.loads(r_fail.get_data())
        self.assertFalse(p_fail["emailSent"])
        self.assertFalse(p_fail["emailSuppressed"])
        dedup_retry_key = hashlib.sha256(b"ws_shop_1|FP-SMTP-RETRY").hexdigest()
        dedup_retry_doc = self.db.store["webapp_ticket_alert_dedup"][dedup_retry_key]
        self.assertEqual(dedup_retry_doc["sendingUntilMs"], 0)
        self.assertEqual(dedup_retry_doc["leaseToken"], "")

        r_retry_ok = self._post_ticket(
            token="owner-token",
            outbox=outbox,
            fail_send=False,
            body={
                "ticketId": "TCK-200007",
                "wsId": "ws_shop_1",
                "fingerprint": "FP-SMTP-RETRY",
                "errorContext": {"rawError": "Transient error", "tab": "pos", "action": "sync"},
            },
        )
        self.assertEqual(r_retry_ok.status, 200)
        p_retry = json.loads(r_retry_ok.get_data())
        self.assertTrue(p_retry["emailSent"])
        self.assertFalse(p_retry["emailSuppressed"])
        self.assertEqual(len(outbox), 5)

        # 7) Active in-flight sendingUntilMs lease suppresses concurrent duplicate alert
        inflight_key = hashlib.sha256(b"ws_shop_1|FP-INFLIGHT").hexdigest()
        self.db.collection("webapp_ticket_alert_dedup").document(inflight_key).set({
            "sendingUntilMs": 9_999_999_999_999,
            "leaseToken": "active-lease",
            "suppressedCount": 0,
        })
        r_inflight = self._post_ticket(
            token="owner-token",
            outbox=outbox,
            body={
                "ticketId": "TCK-200008",
                "wsId": "ws_shop_1",
                "fingerprint": "FP-INFLIGHT",
                "errorContext": {"rawError": "Concurrent error", "tab": "pos", "action": "sync"},
            },
        )
        self.assertEqual(r_inflight.status, 200)
        p_inf = json.loads(r_inflight.get_data())
        self.assertFalse(p_inf["emailSent"])
        self.assertTrue(p_inf["emailSuppressed"])
        self.assertEqual(self.db.store["webapp_ticket_alert_dedup"][inflight_key]["suppressedCount"], 1)
        self.assertEqual(len(outbox), 5)

    def test_support_ticket_reply_appends_reopens_and_enforces_access(self):
        outbox = []
        r_create = self._post_ticket(
            token="owner-token",
            outbox=outbox,
            body={
                "ticketId": "TCK-300001",
                "wsId": "ws_shop_1",
                "subject": "Cần hỗ trợ in bill",
                "description": "Máy in K80 không ra chữ",
            },
        )
        self.assertEqual(r_create.status, 200)

        # Simulate admin resolving and clearing unread flags
        self.db.collection("webapp_support_tickets").document("TCK-300001").update({
            "status": "Đã hoàn tất",
            "unreadByAdmin": False,
            "unreadByCustomer": True,
        })

        # Unauthenticated reply -> 401
        r_unauth = self._post_reply(token=None, body={"ticketId": "TCK-300001", "text": "Alo"})
        self.assertEqual(r_unauth.status, 401)

        # Non-member / non-owner reply -> 403
        r_forbidden = self._post_reply(token="stranger-token", body={"ticketId": "TCK-300001", "text": "Xen ngang"})
        self.assertEqual(r_forbidden.status, 403)
        self.assertEqual(json.loads(r_forbidden.get_data())["error"], "FORBIDDEN")

        # Active workspace staff member replies -> appends message, sets unreadByAdmin=True, reopens status
        r_staff_reply = self._post_reply(
            token="staff-token",
            body={"ticketId": "TCK-300001", "text": "Vẫn chưa in được anh ơi"},
        )
        self.assertEqual(r_staff_reply.status, 200)
        reply_payload = json.loads(r_staff_reply.get_data())
        self.assertTrue(reply_payload["ok"])
        self.assertEqual(reply_payload["status"], "Mới tiếp nhận")

        updated_ticket = self.db.store["webapp_support_tickets"]["TCK-300001"]
        self.assertEqual(updated_ticket["status"], "Mới tiếp nhận")
        self.assertTrue(updated_ticket["unreadByAdmin"])
        self.assertFalse(updated_ticket["unreadByCustomer"])
        self.assertEqual(len(updated_ticket["messages"]), 2)
        self.assertEqual(updated_ticket["messages"][-1]["text"], "Vẫn chưa in được anh ơi")
        self.assertEqual(updated_ticket["messages"][-1]["senderRole"], "customer")


if __name__ == "__main__":
    unittest.main()
