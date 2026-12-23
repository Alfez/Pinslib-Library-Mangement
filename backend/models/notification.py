from pydantic import Field
from datetime import datetime, timezone
import uuid
from .user import BaseDocument


class Notification(BaseDocument):
    notification_id: str = Field(default_factory=lambda: f"notif_{uuid.uuid4().hex[:12]}")
    user_id: str
    title: str
    message: str
    type: str = "INFO"  # INFO, FEE_REMINDER, SEAT
    is_read: bool = False
    ref_id: str | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
