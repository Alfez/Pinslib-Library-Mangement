from datetime import datetime, timezone
from typing import Annotated, Optional
from uuid import uuid4

from bson import ObjectId
from pydantic import BeforeValidator, Field
from models.user import BaseDocument as AppBaseDocument


PyObjectId = Annotated[str, BeforeValidator(str)]


class BaseDocument(AppBaseDocument):
    id: Optional[PyObjectId] = Field(default=None, alias="_id")

    @classmethod
    def from_mongo(cls, doc):
        return cls.model_validate(doc)

    def to_mongo(self):
        doc = self.model_dump(mode="json", by_alias=True, exclude_none=True)
        if self.id:
            doc["_id"] = ObjectId(self.id)
        return doc


class MocktestPayment(BaseDocument):
    order_id: str = Field(default_factory=lambda: "mocktest_" + uuid4().hex)
    idempotency_key: str = Field(default_factory=lambda: str(uuid4()))
    user_id: str
    library_id: str
    amount_paise: int = 1900
    currency: str = "INR"
    status: str = "CREATED"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    expires_at: datetime
    open_checkout_key: Optional[str] = None
    payment_session_id: Optional[str] = None
    cf_order_id: Optional[str] = None
    cf_payment_id: Optional[str] = None
    last_payment_status: Optional[str] = None
    paid_at: Optional[datetime] = None
    verified_at: Optional[datetime] = None
