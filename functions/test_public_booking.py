import concurrent.futures
import json
import os
import re
import sys
import threading
import unittest
from datetime import datetime, timedelta, timezone

FUNCTIONS_DIR = os.path.dirname(os.path.abspath(__file__))
if FUNCTIONS_DIR not in sys.path:
    sys.path.insert(0, FUNCTIONS_DIR)

from test_account_unification import (
    _FakeHttpReq,
    _MockFirestoreDB,
    _import_main_with_stubs,
)


def _future_iso_date(days=10):
    dt = (datetime.now(timezone.utc) + timedelta(hours=7) + timedelta(days=days)).date()
    return dt.strftime("%Y-%m-%d")


class PublicBookingTests(unittest.TestCase):
    def setUp(self):
        self.future_iso = _future_iso_date(10)
        self.seed = {
            "shop_codes": {
                "AbCdEf1234": {
                    "code": "AbCdEf1234",
                    "ownerUid": "owner-1",
                    "wsId": "ws_studio_1",
                    "shopName": "Studio Áo Cưới Ánh Dương",
                    "tagline": "Chụp ảnh & Cho thuê váy cưới",
                    "logoUrl": "https://example.com/logo.png",
                }
            },
            "shop_slugs": {
                "tiem-ao-cuoi-anh-duong": {
                    "slug": "tiem-ao-cuoi-anh-duong",
                    "ownerUid": "owner-1",
                    "wsId": "ws_studio_1",
                    "shopName": "Studio Áo Cưới Ánh Dương",
                }
            },
            "webapp_workspaces": {
                "ws_studio_1": {
                    "ownerUid": "owner-1",
                    "shopName": "Studio Áo Cưới Ánh Dương",
                    "tagline": "Chụp ảnh & Cho thuê váy cưới",
                    "logoUrl": "https://example.com/logo.png",
                }
            },
            "webapp_workspaces/ws_studio_1/products": {
                "PRD-100001": {
                    "id": "PRD-100001",
                    "name": "Gói chụp Pre-wedding Studio",
                    "price": 3500000,
                    "cost": 1200000,
                    "stock": 8,
                    "unit": "Gói",
                    "category": "Chụp ảnh",
                    "imageUrl": "https://example.com/prewed.jpg",
                    "recipe": [{"materialId": "MAT-100001", "qty": 1}],
                    "supplier": "NCC Bí mật",
                    "allowDirectSale": True,
                },
                "PRD-100002": {
                    "id": "PRD-100002",
                    "name": "Váy cưới đuôi cá Luxury",
                    "price": 2000000,
                    "cost": 800000,
                    "stock": 3,
                    "unit": "Bộ",
                    "category": "Váy cưới",
                    "imageUrl": "",
                    "allowDirectSale": True,
                },
                "MAT-100001": {
                    "id": "MAT-100001",
                    "name": "Phim ảnh nội bộ",
                    "price": 0,
                    "cost": 50000,
                    "stock": 100,
                    "isMaterial": True,
                },
                "PRD-100003": {
                    "id": "PRD-100003",
                    "name": "Váy đã ngừng cho thuê",
                    "price": 1500000,
                    "isOutOfStock": True,
                },
                "PRD-100004": {
                    "id": "PRD-100004",
                    "name": "Sản phẩm đã xóa",
                    "price": 900000,
                    "deletedAtMs": 1700000000000,
                },
            },
            "webapp_workspaces/ws_studio_1/bookings": {
                "BOK-111111": {
                    "id": "BOK-111111",
                    "customerName": "Nguyễn Thị Bí Mật",
                    "customerPhone": "0912345678",
                    "bookingDate": "20/05/2099",
                    "bookingDateIso": self.future_iso,
                    "bookingTime": "09:30",
                    "status": "confirmed",
                    "depositAmount": 500000,
                    "note": "Khách VIP nội bộ",
                    "staffName": "Thợ chính Lan",
                    "active": True,
                },
                "BOK-222222": {
                    "id": "BOK-222222",
                    "customerName": "Khách đã hủy",
                    "customerPhone": "0988888888",
                    "bookingDateIso": self.future_iso,
                    "bookingTime": "10:00",
                    "status": "cancelled",
                    "active": False,
                },
            },
        }
        self.mock_db = _MockFirestoreDB(self.seed)
        self.main = _import_main_with_stubs(self.mock_db, {}, {})

    def test_get_public_booking_strict_allowlist_and_no_pii_or_cost_leak(self):
        req = _FakeHttpReq(
            "/api/webapp/public-booking",
            method="GET",
            args={"s": "AbCdEf1234", "date": self.future_iso},
        )
        resp = self.main.api(req)
        self.assertEqual(resp.status, 200)
        body = json.loads(resp.get_data(as_text=True))
        self.assertTrue(body["ok"])
        self.assertEqual(body["shopName"], "Studio Áo Cưới Ánh Dương")

        services = body["services"]
        service_ids = {s["id"] for s in services}
        self.assertEqual(service_ids, {"PRD-100001", "PRD-100002"})
        for svc in services:
            self.assertEqual(set(svc.keys()), {"id", "name", "price", "unit", "category", "imageUrl"})
            self.assertNotIn("cost", svc)
            self.assertNotIn("stock", svc)
            self.assertNotIn("recipe", svc)
            self.assertNotIn("supplier", svc)

        booked_slots = body["bookedSlots"]
        self.assertEqual(booked_slots, [{"date": self.future_iso, "time": "09:30"}])
        for slot in booked_slots:
            self.assertEqual(set(slot.keys()), {"date", "time"})
            self.assertNotIn("customerName", slot)
            self.assertNotIn("customerPhone", slot)
            self.assertNotIn("note", slot)

    def test_get_public_booking_resolves_slug_and_returns_404_when_missing(self):
        req_slug = _FakeHttpReq(
            "/api/webapp/public-booking",
            method="GET",
            args={"shop": "tiem-ao-cuoi-anh-duong", "date": self.future_iso},
        )
        resp_slug = self.main.api(req_slug)
        self.assertEqual(resp_slug.status, 200)

        req_missing = _FakeHttpReq(
            "/api/webapp/public-booking",
            method="GET",
            args={"s": "ZZZZZZZZZZ"},
        )
        resp_missing = self.main.api(req_missing)
        self.assertEqual(resp_missing.status, 404)

    def test_post_public_booking_validates_phone_date_time_and_slot_conflict(self):
        # Invalid phone
        resp_phone = self.main.api(_FakeHttpReq(
            "/api/webapp/public-booking",
            method="POST",
            body={
                "s": "AbCdEf1234",
                "customerName": "Trần Minh Anh",
                "customerPhone": "12345",
                "bookingDate": self.future_iso,
                "bookingTime": "14:00",
            },
        ))
        self.assertEqual(resp_phone.status, 400)
        self.assertEqual(json.loads(resp_phone.get_data(as_text=True))["error"], "INVALID_PHONE")

        # Past date rejected
        resp_past = self.main.api(_FakeHttpReq(
            "/api/webapp/public-booking",
            method="POST",
            body={
                "s": "AbCdEf1234",
                "customerName": "Trần Minh Anh",
                "customerPhone": "0909123456",
                "bookingDate": "2020-01-01",
                "bookingTime": "14:00",
            },
        ))
        self.assertEqual(resp_past.status, 400)
        self.assertEqual(json.loads(resp_past.get_data(as_text=True))["error"], "INVALID_BOOKING_DATE")

        # Invalid time rejected
        resp_time = self.main.api(_FakeHttpReq(
            "/api/webapp/public-booking",
            method="POST",
            body={
                "s": "AbCdEf1234",
                "customerName": "Trần Minh Anh",
                "customerPhone": "0909123456",
                "bookingDate": self.future_iso,
                "bookingTime": "25:99",
            },
        ))
        self.assertEqual(resp_time.status, 400)
        self.assertEqual(json.loads(resp_time.get_data(as_text=True))["error"], "INVALID_BOOKING_TIME")

        # Slot conflict rejected (09:30 already booked)
        resp_conflict = self.main.api(_FakeHttpReq(
            "/api/webapp/public-booking",
            method="POST",
            body={
                "s": "AbCdEf1234",
                "customerName": "Trần Minh Anh",
                "customerPhone": "0909123456",
                "bookingDate": self.future_iso,
                "bookingTime": "09:30",
            },
        ))
        self.assertEqual(resp_conflict.status, 409)
        self.assertEqual(json.loads(resp_conflict.get_data(as_text=True))["error"], "SLOT_ALREADY_BOOKED")

    def test_post_public_booking_creates_bok_id_with_server_prices_and_anti_spam_cap(self):
        # Cancelled slot (10:00) can be booked and spoofed price is ignored
        resp_ok = self.main.api(_FakeHttpReq(
            "/api/webapp/public-booking",
            method="POST",
            body={
                "s": "AbCdEf1234",
                "customerName": "Lê Thu Hà",
                "customerPhone": "+84909123456",
                "bookingDate": self.future_iso,
                "bookingTime": "10:00",
                "items": [{"id": "PRD-100001", "qty": 2, "price": 1}],
                "note": "Thử váy buổi sáng",
            },
        ))
        self.assertEqual(resp_ok.status, 201)
        body = json.loads(resp_ok.get_data(as_text=True))
        self.assertTrue(body["ok"])
        self.assertRegex(body["bookingId"], r"^BOK-\d{6}$")
        self.assertEqual(body["status"], "pending")
        self.assertEqual(body["estimatedTotal"], 7000000)

        saved = self.mock_db.store["webapp_workspaces/ws_studio_1/bookings"][body["bookingId"]]
        self.assertEqual(saved["status"], "pending")
        self.assertEqual(saved["source"], "public_booking")
        self.assertEqual(saved["customerPhone"], "0909123456")
        self.assertLessEqual(len(saved.keys()), 80)

        # Create 2 more pending bookings for same phone (cap = 3), then 4th is rejected
        for slot in ("11:00", "13:30"):
            r = self.main.api(_FakeHttpReq(
                "/api/webapp/public-booking",
                method="POST",
                body={
                    "s": "AbCdEf1234",
                    "customerName": "Lê Thu Hà",
                    "customerPhone": "0909123456",
                    "bookingDate": self.future_iso,
                    "bookingTime": slot,
                },
            ))
            self.assertEqual(r.status, 201)

        r_spam = self.main.api(_FakeHttpReq(
            "/api/webapp/public-booking",
            method="POST",
            body={
                "s": "AbCdEf1234",
                "customerName": "Lê Thu Hà",
                "customerPhone": "0909123456",
                "bookingDate": self.future_iso,
                "bookingTime": "15:00",
            },
        ))
        self.assertEqual(r_spam.status, 429)
        self.assertEqual(json.loads(r_spam.get_data(as_text=True))["error"], "TOO_MANY_PENDING_BOOKINGS")

    def test_post_public_booking_rejects_past_time_on_today(self):
        orig_datetime = self.main.datetime

        class _FixedDateTime(datetime):
            @classmethod
            def now(cls, tz=None):
                base = datetime(2026, 12, 31, 15, 0, 0, tzinfo=timezone.utc)  # 22:00 VN
                return base.astimezone(tz) if tz is not None else base.replace(tzinfo=None)

        self.main.datetime = _FixedDateTime
        try:
            resp = self.main.api(_FakeHttpReq(
                "/api/webapp/public-booking",
                method="POST",
                body={
                    "s": "AbCdEf1234",
                    "customerName": "Khách Đặt Giờ Cũ",
                    "customerPhone": "0909123456",
                    "bookingDate": "2026-12-31",
                    "bookingTime": "09:00",
                },
            ))
            self.assertEqual(resp.status, 400)
            body = json.loads(resp.get_data(as_text=True))
            self.assertIn(body.get("error"), ("INVALID_BOOKING_TIME", "INVALID_BOOKING_DATE"))
        finally:
            self.main.datetime = orig_datetime

    def test_post_public_booking_prevents_concurrent_double_booking_race(self):
        tx_lock = threading.Lock()
        tx_owner = {"tid": None}
        orig_transactional = self.main.firestore.transactional
        orig_collection = self.mock_db.collection
        barrier = threading.Barrier(2, timeout=1.5)

        def _locked_transactional(fn):
            wrapped = orig_transactional(fn)

            def _runner(transaction, *args, **kwargs):
                with tx_lock:
                    tx_owner["tid"] = threading.get_ident()
                    try:
                        return wrapped(transaction, *args, **kwargs)
                    finally:
                        tx_owner["tid"] = None

            return _runner

        class _RaceWorkspaceCol:
            def __init__(self, inner):
                self._inner = inner

            def document(self, doc_id):
                doc_ref = self._inner.document(doc_id)
                orig_col_fn = doc_ref.collection

                def _subcol(sub_name):
                    sub = orig_col_fn(sub_name)
                    if sub_name == "bookings":
                        orig_stream = sub.stream

                        def _synchronized_stream():
                            res = list(orig_stream())
                            if tx_owner["tid"] != threading.get_ident():
                                try:
                                    barrier.wait()
                                except Exception:
                                    pass
                            return res

                        sub.stream = _synchronized_stream
                    return sub

                doc_ref.collection = _subcol
                return doc_ref

            def __getattr__(self, name):
                return getattr(self._inner, name)

        def _wrapped_collection(name):
            col = orig_collection(name)
            if name == "webapp_workspaces":
                return _RaceWorkspaceCol(col)
            return col

        self.main.firestore.transactional = _locked_transactional
        self.mock_db.collection = _wrapped_collection
        try:
            def _submit_booking(idx):
                return self.main.api(_FakeHttpReq(
                    "/api/webapp/public-booking",
                    method="POST",
                    body={
                        "s": "AbCdEf1234",
                        "customerName": f"Khách Đồng Thời {idx}",
                        "customerPhone": f"090912345{idx}",
                        "bookingDate": self.future_iso,
                        "bookingTime": "14:00",
                    },
                ))

            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                futs = [pool.submit(_submit_booking, 1), pool.submit(_submit_booking, 2)]
                resps = [f.result() for f in futs]

            statuses = sorted(r.status for r in resps)
            self.assertEqual(
                statuses,
                [201, 409],
                f"Concurrent double-booking must allow 1 (201) and reject 1 (409), got {statuses}",
            )
            created_for_slot = [
                bid
                for bid, doc in self.mock_db.store["webapp_workspaces/ws_studio_1/bookings"].items()
                if doc.get("bookingDateIso") == self.future_iso and doc.get("bookingTime") == "14:00"
            ]
            self.assertEqual(len(created_for_slot), 1)
        finally:
            self.main.firestore.transactional = orig_transactional
            self.mock_db.collection = orig_collection


if __name__ == "__main__":
    unittest.main()
