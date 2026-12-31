import json
import os
import sys
import unittest

FUNCTIONS_DIR = os.path.dirname(os.path.abspath(__file__))
if FUNCTIONS_DIR not in sys.path:
    sys.path.insert(0, FUNCTIONS_DIR)

from test_account_unification import (
    _FakeHttpReq,
    _MockFirestoreDB,
    _import_main_with_stubs,
)


class PublicFeedbackTests(unittest.TestCase):
    def setUp(self):
        self.seed = {
            "shop_codes": {
                "FbShop1234": {
                    "code": "FbShop1234",
                    "ownerUid": "owner-1",
                    "wsId": "ws_fb_1",
                    "shopName": "Tiệm Trà Sữa Mây",
                    "tagline": "Trà sữa chuẩn vị",
                    "logoUrl": "https://example.com/logo.png",
                }
            },
            "webapp_workspaces": {
                "ws_fb_1": {
                    "ownerUid": "owner-1",
                    "shopName": "Tiệm Trà Sữa Mây",
                    "tagline": "Trà sữa chuẩn vị",
                    "logoUrl": "https://example.com/logo.png",
                }
            },
            "webapp_workspaces/ws_fb_1/orders": {
                "POS-261231001": {
                    "id": "POS-261231001",
                    "dateStr": "31/12/2026",
                    "total": 85000,
                    "customerId": "CUS-100001",
                    "customerName": "Chị Lan Bí Mật",
                    "customerPhone": "0909888777",
                    "cashierName": "Thu ngân Vy",
                },
                "POS-261231002": {
                    "id": "POS-261231002",
                    "dateStr": "31/12/2026",
                    "total": 45000,
                    "customerId": "",
                },
            },
            "webapp_workspaces/ws_fb_1/partners": {
                "CUS-100001": {
                    "id": "CUS-100001",
                    "kind": "customer",
                    "name": "Chị Lan",
                    "phone": "0909888777",
                    "careHistory": [
                        {"id": f"OLD-{i}", "type": "note", "comment": f"old {i}"}
                        for i in range(30)
                    ],
                }
            },
        }
        self.mock_db = _MockFirestoreDB(self.seed)
        self.main = _import_main_with_stubs(self.mock_db, {}, {})

    def test_get_public_feedback_validates_params_and_hides_pii(self):
        # Missing orderId
        res_missing_o = self.main.api(_FakeHttpReq(
            "/api/webapp/public-feedback",
            method="GET",
            args={"s": "FbShop1234"},
        ))
        self.assertEqual(res_missing_o.status, 400)
        self.assertEqual(json.loads(res_missing_o.get_data(as_text=True))["error"], "MISSING_ORDER_ID")

        # Invalid orderId (contains '/', '..', '.', or > 80 chars)
        for bad_oid in ("POS-1/bad", "..", "POS-1/../bad", ".", "A" * 81):
            res_bad_oid = self.main.api(_FakeHttpReq(
                "/api/webapp/public-feedback",
                method="GET",
                args={"s": "FbShop1234", "o": bad_oid},
            ))
            self.assertEqual(res_bad_oid.status, 400, f"Expected 400 for GET o={bad_oid!r}")
            self.assertEqual(json.loads(res_bad_oid.get_data(as_text=True))["error"], "INVALID_ORDER_ID")

        # Unknown shop
        res_missing_shop = self.main.api(_FakeHttpReq(
            "/api/webapp/public-feedback",
            method="GET",
            args={"s": "NotExist01", "o": "POS-261231001"},
        ))
        self.assertEqual(res_missing_shop.status, 404)
        self.assertEqual(json.loads(res_missing_shop.get_data(as_text=True))["error"], "SHOP_NOT_FOUND")

        # Unknown order
        res_missing_order = self.main.api(_FakeHttpReq(
            "/api/webapp/public-feedback",
            method="GET",
            args={"s": "FbShop1234", "o": "POS-999999"},
        ))
        self.assertEqual(res_missing_order.status, 404)
        self.assertEqual(json.loads(res_missing_order.get_data(as_text=True))["error"], "ORDER_NOT_FOUND")

        # Valid request returns strict public metadata with zero PII leak
        res_ok = self.main.api(_FakeHttpReq(
            "/api/webapp/public-feedback",
            method="GET",
            args={"s": "FbShop1234", "o": "POS-261231001"},
        ))
        self.assertEqual(res_ok.status, 200)
        body = json.loads(res_ok.get_data(as_text=True))
        self.assertTrue(body["ok"])
        self.assertEqual(body["shopName"], "Tiệm Trà Sữa Mây")
        self.assertEqual(body["orderId"], "POS-261231001")
        self.assertEqual(body["orderDateStr"], "31/12/2026")
        self.assertFalse(body["alreadySubmitted"])
        self.assertNotIn("customerPhone", body)
        self.assertNotIn("customerName", body)
        self.assertNotIn("total", body)
        self.assertNotIn("cashierName", body)

    def test_post_public_feedback_validates_bounds_and_updates_order_and_partner(self):
        # Invalid orderId (contains '/', '..', '.', or > 80 chars)
        for bad_oid in ("POS-1/bad", "..", "POS-1/../bad", ".", "A" * 81):
            res_bad_oid = self.main.api(_FakeHttpReq(
                "/api/webapp/public-feedback",
                method="POST",
                body={"s": "FbShop1234", "o": bad_oid, "rating": 5},
            ))
            self.assertEqual(res_bad_oid.status, 400, f"Expected 400 for POST o={bad_oid!r}")
            self.assertEqual(json.loads(res_bad_oid.get_data(as_text=True))["error"], "INVALID_ORDER_ID")

        # Invalid ratings (including non-finite floats like inf / -inf / nan and overflow ints)
        for bad_rating in (0, 6, -1, 3.5, True, "abc", None, "inf", "-inf", "nan", 10**400):
            res_bad = self.main.api(_FakeHttpReq(
                "/api/webapp/public-feedback",
                method="POST",
                body={"s": "FbShop1234", "o": "POS-261231001", "rating": bad_rating},
            ))
            self.assertEqual(res_bad.status, 400, f"Expected 400 for rating={bad_rating!r}")
            self.assertEqual(json.loads(res_bad.get_data(as_text=True))["error"], "INVALID_RATING")

        # Comment > 1000
        res_long_comment = self.main.api(_FakeHttpReq(
            "/api/webapp/public-feedback",
            method="POST",
            body={"s": "FbShop1234", "o": "POS-261231001", "rating": 5, "comment": "x" * 1001},
        ))
        self.assertEqual(res_long_comment.status, 400)
        self.assertEqual(json.loads(res_long_comment.get_data(as_text=True))["error"], "COMMENT_TOO_LONG")

        # customerName > 120
        res_long_name = self.main.api(_FakeHttpReq(
            "/api/webapp/public-feedback",
            method="POST",
            body={"s": "FbShop1234", "o": "POS-261231001", "rating": 5, "customerName": "A" * 121},
        ))
        self.assertEqual(res_long_name.status, 400)
        self.assertEqual(json.loads(res_long_name.get_data(as_text=True))["error"], "CUSTOMER_NAME_TOO_LONG")

        # customerPhone > 30
        res_long_phone = self.main.api(_FakeHttpReq(
            "/api/webapp/public-feedback",
            method="POST",
            body={"s": "FbShop1234", "o": "POS-261231001", "rating": 5, "customerPhone": "0" * 31},
        ))
        self.assertEqual(res_long_phone.status, 400)
        self.assertEqual(json.loads(res_long_phone.get_data(as_text=True))["error"], "CUSTOMER_PHONE_TOO_LONG")

        # Valid POST updates orders/{o} and partners/{customerId}
        res_ok = self.main.api(_FakeHttpReq(
            "/api/webapp/public-feedback",
            method="POST",
            body={
                "s": "FbShop1234",
                "o": "POS-261231001",
                "rating": 5,
                "comment": "Trà sữa rất ngon, phục vụ nhanh!",
                "customerName": "Chị Lan",
                "customerPhone": "0909888777",
            },
        ))
        self.assertEqual(res_ok.status, 200)
        body_ok = json.loads(res_ok.get_data(as_text=True))
        self.assertTrue(body_ok["ok"])
        self.assertEqual(body_ok["rating"], 5)

        saved_order = self.mock_db.store["webapp_workspaces/ws_fb_1/orders"]["POS-261231001"]
        self.assertEqual(saved_order["customerRating"], 5)
        self.assertEqual(saved_order["customerFeedback"], "Trà sữa rất ngon, phục vụ nhanh!")
        self.assertEqual(saved_order["customerFeedbackName"], "Chị Lan")
        self.assertEqual(saved_order["customerFeedbackPhone"], "0909888777")
        self.assertIsInstance(saved_order["customerFeedbackAtMs"], int)

        saved_partner = self.mock_db.store["webapp_workspaces/ws_fb_1/partners"]["CUS-100001"]
        self.assertEqual(saved_partner["lastRating"], 5)
        self.assertEqual(saved_partner["lastFeedback"], "Trà sữa rất ngon, phục vụ nhanh!")
        self.assertEqual(len(saved_partner["careHistory"]), 30)
        self.assertEqual(saved_partner["careHistory"][0]["id"], "FBK-POS-261231001")
        self.assertEqual(saved_partner["careHistory"][0]["rating"], 5)

        # GET now reflects alreadySubmitted: True
        res_after = self.main.api(_FakeHttpReq(
            "/api/webapp/public-feedback",
            method="GET",
            args={"s": "FbShop1234", "o": "POS-261231001"},
        ))
        body_after = json.loads(res_after.get_data(as_text=True))
        self.assertTrue(body_after["alreadySubmitted"])
        self.assertEqual(body_after["existingRating"], 5)

        # Order without customerId succeeds without touching partners
        res_walkin = self.main.api(_FakeHttpReq(
            "/api/webapp/public-feedback",
            method="POST",
            body={"s": "FbShop1234", "o": "POS-261231002", "rating": 4, "comment": "Ổn áp"},
        ))
        self.assertEqual(res_walkin.status, 200)
        self.assertEqual(
            self.mock_db.store["webapp_workspaces/ws_fb_1/orders"]["POS-261231002"]["customerRating"],
            4,
        )


if __name__ == "__main__":
    unittest.main()
