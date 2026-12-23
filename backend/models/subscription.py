from pydantic import Field
from datetime import datetime, timezone
from typing import Optional
import uuid
from .user import BaseDocument


DEFAULT_MONTHLY_FEE = 249.0


class Subscription(BaseDocument):
    subscription_id: str = Field(default_factory=lambda: f"sub_{uuid.uuid4().hex[:12]}")
    library_id: str
    monthly_amount: float = DEFAULT_MONTHLY_FEE
    status: str = "TRIAL"  # TRIAL, ACTIVE, DUE, OVERDUE, CANCELLED
    next_due_date: Optional[str] = None  # YYYY-MM-DD
    last_paid_at: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class SubscriptionPayment(BaseDocument):
    payment_id: str = Field(default_factory=lambda: f"spay_{uuid.uuid4().hex[:12]}")
    library_id: str
    amount: float
    period_month: str  # YYYY-MM this payment covers
    method: str = "MANUAL"
    note: Optional[str] = None
    recorded_by: str  # super admin user_id
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class OwnerQuery(BaseDocument):
    query_id: str = Field(default_factory=lambda: f"oq_{uuid.uuid4().hex[:12]}")
    library_id: str
    owner_user_id: str
    subject: str
    status: str = "OPEN"  # OPEN, ANSWERED, CLOSED
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    last_message_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class OwnerQueryMessage(BaseDocument):
    message_id: str = Field(default_factory=lambda: f"oqm_{uuid.uuid4().hex[:12]}")
    query_id: str
    sender_role: str  # OWNER or SUPER_ADMIN
    sender_id: str
    body: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
