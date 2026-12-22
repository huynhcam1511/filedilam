import os
import sys
import unittest
from datetime import datetime, timezone

FUNCTIONS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "functions"))
if FUNCTIONS_DIR not in sys.path:
    sys.path.insert(0, FUNCTIONS_DIR)

from webapp_plans import (
    get_plan_limits,
    should_upgrade_tier,
    extract_webapp_items_from_order,
    unlock_webapp_entitlements,
)


class _FakeDocSnap:
    def __init__(self, data=None):
        self._data = data
        self.exists = data is not None

    def to_dict(self):
        return dict(self._data) if self._data is not None else {}


class _FakeDocRef:
    def __init__(self, store, col_name, doc_id):
        self._store = store
        self._col_name = col_name
        self._doc_id = doc_id

    def get(self):
        col = self._store.setdefault(self._col_name, {})
        return _FakeDocSnap(col.get(self._doc_id))

    def set(self, data, merge=False):
        col = self._store.setdefault(self._col_name, {})
        if merge and self._doc_id in col:
            merged = dict(col[self._doc_id])
            merged.update(data)
            col[self._doc_id] = merged
        else:
            col[self._doc_id] = dict(data)


class _FakeCollection:
    def __init__(self, store, name):
        self._store = store
        self._name = name

    def document(self, doc_id):
        return _FakeDocRef(self._store, self._name, doc_id)


class _FakeDB:
    def __init__(self, initial=None):
        self.store = initial or {}

    def collection(self, name):
        return _FakeCollection(self.store, name)


class WebAppNetTests(unittest.TestCase):
    def test_plan_limits_and_tier_rank(self):
        free_limits = get_plan_limits("pos", "free")
        starter_limits = get_plan_limits("pos", "starter")
        pro_limits = get_plan_limits("pos", "pro")

        self.assertEqual(free_limits["maxProducts"], 100)
        self.assertEqual(free_limits["monthlyOrders"], 300)
        self.assertEqual(starter_limits["maxProducts"], -1)
        self.assertEqual(starter_limits["monthlyOrders"], -1)
        self.assertEqual(pro_limits["maxStaff"], 10)
        self.assertTrue(should_upgrade_tier("free", "starter"))
        self.assertTrue(should_upgrade_tier("starter", "pro"))
        self.assertFalse(should_upgrade_tier("pro", "starter"))

    def test_unlock_authenticated_user(self):
        db = _FakeDB()
        now = datetime(2026, 12, 22, 6, 0, tzinfo=timezone.utc)
        order = {
            "id": "ORD-1001",
            "user_id": "uid_123",
            "customer_email": "shop@example.com",
            "items": [
                {
                    "product_id": "PRD-999001",
                    "product_name": "POS Ban Hang",
                    "product_type": "web_app",
                    "webapp_app_id": "pos",
                    "webapp_tier": "starter",
                    "webapp_url": "/pos",
                }
            ],
        }
        unlocked = unlock_webapp_entitlements(db, order, order_id="ORD-1001", now=now)
        self.assertEqual(len(unlocked), 1)
        ent = db.store["webapp_entitlements"]["uid_123"]
        self.assertEqual(ent["apps"]["pos"]["tier"], "starter")
        self.assertEqual(ent["apps"]["pos"]["lastOrderId"], "ORD-1001")
        self.assertIsNone(ent["apps"]["pos"]["expiresAt"])

    def test_unlock_guest_checkout_by_email(self):
        db = _FakeDB({
            "products": {
                "PRD-999002": {
                    "type": "web_app",
                    "webapp_app_id": "pos",
                    "webapp_tier": "pro",
                    "webapp_url": "/pos",
                    "name": "POS Pro",
                }
            }
        })
        now = datetime(2026, 12, 22, 6, 0, tzinfo=timezone.utc)
        order = {
            "id": "ORD-1002",
            "customer_email": "Guest@Example.com",
            "product_id": "PRD-999002",
            "product_type": "web_app",
        }
        unlocked = unlock_webapp_entitlements(db, order, order_id="ORD-1002", now=now)
        self.assertEqual(len(unlocked), 1)
        pend = db.store["webapp_pending_entitlements"]["guest@example.com"]
        self.assertEqual(pend["apps"]["pos"]["tier"], "pro")
        self.assertIsNotNone(pend["apps"]["pos"]["expiresAt"])

    def test_ignores_non_webapp_orders(self):
        db = _FakeDB()
        order = {
            "id": "ORD-1003",
            "user_id": "uid_456",
            "product_type": "apps_script",
            "product_name": "Kho Mini App Script",
        }
        unlocked = unlock_webapp_entitlements(db, order, order_id="ORD-1003")
        self.assertEqual(unlocked, [])
        self.assertNotIn("webapp_entitlements", db.store)


if __name__ == "__main__":
    unittest.main()
