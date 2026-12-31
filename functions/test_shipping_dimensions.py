import json
import os
import sys
import unittest
from unittest.mock import patch

FUNCTIONS_DIR = os.path.dirname(os.path.abspath(__file__))
if FUNCTIONS_DIR not in sys.path:
    sys.path.insert(0, FUNCTIONS_DIR)

from test_account_unification import (
    _FakeAuthUser,
    _FakeHttpReq,
    _MockFirestoreDB,
    _import_main_with_stubs,
)


class ShippingDimensionsTests(unittest.TestCase):
    def setUp(self):
        self.owner_uid = "owner-ship-1"
        self.ws_id = f"{self.owner_uid}_pos_retail_general"
        self.token = "tok-owner-1"
        self.auth_headers = {"Authorization": f"Bearer {self.token}"}
        self.auth_users = {
            self.owner_uid: _FakeAuthUser(
                uid=self.owner_uid,
                email="owner@gmail.com",
                display_name="Chủ Shop",
                email_verified=True,
            )
        }
        self.token_map = {
            self.token: {
                "uid": self.owner_uid,
                "email": "owner@gmail.com",
                "email_verified": True,
            }
        }
        self.base_seed = {
            "webapp_workspaces": {
                self.ws_id: {
                    "ownerUid": self.owner_uid,
                    "shopName": "Shop Kiện Hàng",
                    "shopPhone": "0901234567",
                    "shopAddress": "123 Lê Lợi, Q.1, TP. Hồ Chí Minh",
                    "province": "TP. Hồ Chí Minh",
                }
            },
            "ghn_configs": {
                self.ws_id: {
                    "token": "ghn-token-1",
                    "shopId": "123456",
                    "defaultServiceTypeId": 2,
                }
            },
            "vtp_configs": {
                self.ws_id: {
                    "token": "vtp-token-1",
                    "defaultPickupStoreId": "9901",
                    "defaultServiceCode": "LCOD",
                    "pickupStores": [
                        {
                            "groupaddressId": "9901",
                            "name": "Kho Q1",
                            "phone": "0901234567",
                            "address": "123 Lê Lợi, TP. Hồ Chí Minh",
                        }
                    ],
                }
            },
            "ghtk_configs": {
                self.ws_id: {
                    "token": "ghtk-token-1",
                    "defaultPickAddressId": "pick-1",
                    "pickupAddresses": [
                        {
                            "pickAddressId": "pick-1",
                            "pickName": "Kho GHTK Q1",
                            "pickAddress": "123 Lê Lợi, Quận 1, TP. Hồ Chí Minh",
                            "pickProvince": "TP. Hồ Chí Minh",
                            "pickDistrict": "Quận 1",
                            "pickTel": "0901234567",
                        }
                    ],
                }
            },
        }

    def _run_api(self, mock_db, path, body):
        main_mod = _import_main_with_stubs(mock_db, self.auth_users, self.token_map)
        req = _FakeHttpReq(path=path, method="POST", body=body, headers=self.auth_headers)
        resp = main_mod.api(req)
        payload = json.loads(resp.get_data(as_text=True))
        return main_mod, resp.status, payload

    def test_ghn_reads_dimensions_from_cur_order_and_data_and_persists(self):
        # 1) Dimensions saved on cur_order as lengthCm/widthCm/heightCm
        seed1 = json.loads(json.dumps(self.base_seed))
        seed1[f"webapp_workspaces/{self.ws_id}/orders"] = {
            "POS-100001": {
                "id": "POS-100001",
                "customerName": "Anh Nam",
                "customerPhone": "0909111222",
                "shippingAddress": "10 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh",
                "shippingDistrict": "Quận 1",
                "shippingWard": "Phường Bến Nghé",
                "weightGram": 850,
                "lengthCm": 32,
                "widthCm": 22,
                "heightCm": 14,
                "total": 250000,
                "paymentMethod": "cod",
                "items": [{"name": "Áo sơ mi", "qty": 1, "weightGram": 850}],
            }
        }
        db1 = _MockFirestoreDB(seed1)
        captured_ghn = []

        def fake_carrier_http(method, url, headers=None, payload=None, timeout=15):
            captured_ghn.append(payload)
            return 200, {"code": 200, "data": {"order_code": "GHN-888111", "total_fee": 28000}}, ""

        main_mod = _import_main_with_stubs(db1, self.auth_users, self.token_map)
        with patch.object(main_mod, "_ghn_resolve_destination", return_value=(1442, "20101", "")), \
             patch.object(main_mod, "_carrier_http_json", side_effect=fake_carrier_http):
            req = _FakeHttpReq(
                path="/api/ghn/push-order",
                method="POST",
                body={"wsId": self.ws_id, "orderId": "POS-100001"},
                headers=self.auth_headers,
            )
            resp = main_mod.api(req)
        self.assertEqual(resp.status, 200)
        self.assertEqual(captured_ghn[0]["length"], 32)
        self.assertEqual(captured_ghn[0]["width"], 22)
        self.assertEqual(captured_ghn[0]["height"], 14)
        saved_order = db1.store[f"webapp_workspaces/{self.ws_id}/orders"]["POS-100001"]
        self.assertEqual(saved_order["lengthCm"], 32)
        self.assertEqual(saved_order["widthCm"], 22)
        self.assertEqual(saved_order["heightCm"], 14)

        # 2) Request data overrides cur_order & defaults to 10 when missing
        seed2 = json.loads(json.dumps(self.base_seed))
        seed2[f"webapp_workspaces/{self.ws_id}/orders"] = {
            "POS-100002": {
                "id": "POS-100002",
                "customerName": "Chị Lan",
                "customerPhone": "0909333444",
                "shippingAddress": "20 Hai Bà Trưng, TP. Hồ Chí Minh",
                "weightGram": 500,
                "length": 15,
                "total": 120000,
                "paymentMethod": "cash",
                "items": [{"name": "Phụ kiện", "qty": 1, "weightGram": 500}],
            }
        }
        db2 = _MockFirestoreDB(seed2)
        captured_ghn_2 = []

        def fake_carrier_http_2(method, url, headers=None, payload=None, timeout=15):
            captured_ghn_2.append(payload)
            return 200, {"code": 200, "data": {"order_code": "GHN-888222", "total_fee": 22000}}, ""

        main_mod = _import_main_with_stubs(db2, self.auth_users, self.token_map)
        with patch.object(main_mod, "_ghn_resolve_destination", return_value=(1442, "20101", "")), \
             patch.object(main_mod, "_carrier_http_json", side_effect=fake_carrier_http_2):
            req = _FakeHttpReq(
                path="/api/ghn/push-order",
                method="POST",
                body={"wsId": self.ws_id, "orderId": "POS-100002", "lengthCm": 40, "width": 25},
                headers=self.auth_headers,
            )
            resp = main_mod.api(req)
        self.assertEqual(resp.status, 200)
        self.assertEqual(captured_ghn_2[0]["length"], 40)
        self.assertEqual(captured_ghn_2[0]["width"], 25)
        self.assertEqual(captured_ghn_2[0]["height"], 10)
        saved_order_2 = db2.store[f"webapp_workspaces/{self.ws_id}/orders"]["POS-100002"]
        self.assertEqual(saved_order_2["lengthCm"], 40)
        self.assertEqual(saved_order_2["widthCm"], 25)
        self.assertEqual(saved_order_2["heightCm"], 10)

    def test_vtp_reads_dimensions_when_positive_and_persists(self):
        # 1) Positive dimensions from cur_order and request data
        seed1 = json.loads(json.dumps(self.base_seed))
        seed1[f"webapp_workspaces/{self.ws_id}/orders"] = {
            "POS-200001": {
                "id": "POS-200001",
                "customerName": "Anh Tuấn",
                "customerPhone": "0912000111",
                "shippingAddress": "55 Trần Hưng Đạo, Hà Nội",
                "weightGram": 1200,
                "lengthCm": 28,
                "widthCm": 18,
                "total": 450000,
                "paymentMethod": "cod",
                "items": [{"name": "Hộp quà", "qty": 1, "weightGram": 1200}],
            },
            "POS-200002": {
                "id": "POS-200002",
                "customerName": "Chị Hoa",
                "customerPhone": "0912000222",
                "shippingAddress": "88 Cầu Giấy, Hà Nội",
                "weightGram": 400,
                "total": 180000,
                "paymentMethod": "cash",
                "items": [{"name": "Sổ tay", "qty": 1, "weightGram": 400}],
            },
        }
        db1 = _MockFirestoreDB(seed1)
        captured_vtp = []

        def fake_vtp_http(method, url, token="", payload=None, timeout=15):
            captured_vtp.append(payload)
            return 200, {
                "error": False,
                "status": 200,
                "data": {"ORDER_NUMBER": f"VTP-{payload['ORDER_NUMBER']}", "MONEY_TOTAL": 31000},
            }, ""

        main_mod = _import_main_with_stubs(db1, self.auth_users, self.token_map)
        with patch.object(main_mod, "_vtp_http_json", side_effect=fake_vtp_http):
            resp1 = main_mod.api(_FakeHttpReq(
                path="/api/vtp/push-order",
                method="POST",
                body={"wsId": self.ws_id, "orderId": "POS-200001", "heightCm": 12},
                headers=self.auth_headers,
            ))
            resp2 = main_mod.api(_FakeHttpReq(
                path="/api/vtp/push-order",
                method="POST",
                body={"wsId": self.ws_id, "orderId": "POS-200002"},
                headers=self.auth_headers,
            ))

        self.assertEqual(resp1.status, 200)
        self.assertEqual(captured_vtp[0]["PRODUCT_LENGTH"], 28)
        self.assertEqual(captured_vtp[0]["PRODUCT_WIDTH"], 18)
        self.assertEqual(captured_vtp[0]["PRODUCT_HEIGHT"], 12)
        saved1 = db1.store[f"webapp_workspaces/{self.ws_id}/orders"]["POS-200001"]
        self.assertEqual(saved1["lengthCm"], 28)
        self.assertEqual(saved1["widthCm"], 18)
        self.assertEqual(saved1["heightCm"], 12)

        self.assertEqual(resp2.status, 200)
        self.assertNotIn("PRODUCT_LENGTH", captured_vtp[1])
        self.assertNotIn("PRODUCT_WIDTH", captured_vtp[1])
        self.assertNotIn("PRODUCT_HEIGHT", captured_vtp[1])

    def test_ghtk_reads_dimensions_when_positive_and_persists(self):
        seed1 = json.loads(json.dumps(self.base_seed))
        seed1[f"webapp_workspaces/{self.ws_id}/orders"] = {
            "POS-300001": {
                "id": "POS-300001",
                "customerName": "Chị Mai",
                "customerPhone": "0988111222",
                "shippingAddress": "12 Đường 3/2, Ninh Kiều, Cần Thơ",
                "shippingProvince": "Cần Thơ",
                "shippingDistrict": "Ninh Kiều",
                "weightGram": 1500,
                "lengthCm": 35,
                "width": 25,
                "total": 520000,
                "paymentMethod": "cod",
                "items": [{"name": "Combo mỹ phẩm", "qty": 1, "weightGram": 1500}],
            },
            "POS-300002": {
                "id": "POS-300002",
                "customerName": "Anh Bình",
                "customerPhone": "0988333444",
                "shippingAddress": "15 Quang Trung, Cần Thơ",
                "shippingProvince": "Cần Thơ",
                "weightGram": 300,
                "total": 100000,
                "paymentMethod": "cash",
                "items": [{"name": "Son môi", "qty": 1, "weightGram": 300}],
            },
        }
        db1 = _MockFirestoreDB(seed1)
        captured_ghtk = []

        def fake_ghtk_http(method, url, headers=None, payload=None, timeout=15):
            captured_ghtk.append(payload)
            return 200, {
                "success": True,
                "order": {"label": f"S1.{payload['order']['id']}", "fee": 26000},
            }, ""

        main_mod = _import_main_with_stubs(db1, self.auth_users, self.token_map)
        with patch.object(main_mod, "_carrier_http_json", side_effect=fake_ghtk_http):
            resp1 = main_mod.api(_FakeHttpReq(
                path="/api/ghtk/push-order",
                method="POST",
                body={"wsId": self.ws_id, "orderId": "POS-300001", "height": 16},
                headers=self.auth_headers,
            ))
            resp2 = main_mod.api(_FakeHttpReq(
                path="/api/ghtk/push-order",
                method="POST",
                body={"wsId": self.ws_id, "orderId": "POS-300002"},
                headers=self.auth_headers,
            ))

        self.assertEqual(resp1.status, 200)
        self.assertEqual(captured_ghtk[0]["order"]["length"], 35)
        self.assertEqual(captured_ghtk[0]["order"]["width"], 25)
        self.assertEqual(captured_ghtk[0]["order"]["height"], 16)
        saved1 = db1.store[f"webapp_workspaces/{self.ws_id}/orders"]["POS-300001"]
        self.assertEqual(saved1["lengthCm"], 35)
        self.assertEqual(saved1["widthCm"], 25)
        self.assertEqual(saved1["heightCm"], 16)

        self.assertEqual(resp2.status, 200)
        self.assertNotIn("length", captured_ghtk[1]["order"])
        self.assertNotIn("width", captured_ghtk[1]["order"])
        self.assertNotIn("height", captured_ghtk[1]["order"])


if __name__ == "__main__":
    unittest.main()
