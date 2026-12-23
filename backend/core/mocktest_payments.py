"""Student-owned payments; never mixed into library fees or owner ledgers."""
import calendar
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError
from models.mocktest_payment import MocktestPayment


def next_month(value):
    year = value.year + (value.month == 12)
    month = value.month % 12 + 1
    return value.replace(year=year, month=month, day=min(value.day, calendar.monthrange(year, month)[1]))


async def ensure_payment_indexes(db):
    payments = db.mocktest_payments
    await payments.create_index("order_id", unique=True)
    await payments.create_index("cf_payment_id", unique=True, partialFilterExpression={"cf_payment_id": {"$type": "string"}})
    await payments.create_index("open_checkout_key", unique=True, partialFilterExpression={"open_checkout_key": {"$type": "string"}})
    await payments.create_index([("library_id", 1), ("user_id", 1), ("status", 1)])


class MocktestPaymentStore:
    def __init__(self, db, principal):
        self.collection = db.mocktest_payments
        self.scope = {"library_id": principal["library_id"], "user_id": principal["user_id"]}
        self.checkout_key = f"{principal['library_id']}:{principal['user_id']}"

    async def get(self, order_id):
        doc = await self.collection.find_one(dict(self.scope, order_id=order_id))
        if not doc:
            raise HTTPException(404, "Payment order not found")
        return MocktestPayment.from_mongo(doc)

    async def update(self, payment, fields, *, terminal=False, only_unpaid=False):
        query = dict(self.scope, order_id=payment.order_id)
        if only_unpaid:
            query["status"] = {"$ne": "PAID"}
        update = {"$set": fields}
        if terminal:
            update["$unset"] = {"open_checkout_key": ""}
        await self.collection.update_one(query, update)
        return await self.get(payment.order_id)

    async def open_order(self):
        doc = await self.collection.find_one(dict(self.scope, open_checkout_key=self.checkout_key))
        return MocktestPayment.from_mongo(doc) if doc else None

    async def create(self):
        existing = await self.open_order()
        if existing:
            return existing
        payment = MocktestPayment(**self.scope, open_checkout_key=self.checkout_key,
                                  expires_at=datetime.now(timezone.utc) + timedelta(minutes=30))
        try:
            await self.collection.insert_one(payment.to_mongo())
            return payment
        except DuplicateKeyError:
            existing = await self.open_order()
            if not existing:
                raise
            return existing

    async def subscription(self):
        # Derive access from unique paid orders. An atomic PAID transition is the
        # only fulfillment write, so webhook/return races cannot grant twice.
        expires_at = None
        cursor = self.collection.find(dict(self.scope, status="PAID")).sort([("paid_at", 1), ("order_id", 1)])
        async for doc in cursor:
            payment = MocktestPayment.from_mongo(doc)
            start = max(expires_at, payment.paid_at) if expires_at else payment.paid_at
            expires_at = next_month(start)
        return {
            "active": bool(expires_at and expires_at > datetime.now(timezone.utc)),
            "expires_at": expires_at.isoformat() if expires_at else None,
            "price": 19,
            "currency": "INR",
            "period": "one calendar month",
        }
