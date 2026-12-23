from pydantic import Field
from datetime import datetime, timezone
from typing import Optional
import uuid
from .user import BaseDocument


class MessageThread(BaseDocument):
    thread_id: str = Field(default_factory=lambda: f"thread_{uuid.uuid4().hex[:12]}")
    library_id: str
    student_id: str
    subject: str
    status: str = "OPEN"  # OPEN, RESOLVED
    last_message_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class Message(BaseDocument):
    message_id: str = Field(default_factory=lambda: f"msg_{uuid.uuid4().hex[:12]}")
    thread_id: str
    sender_id: str
    sender_role: str  # STUDENT, ADMIN
    body: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class Complaint(BaseDocument):
    complaint_id: str = Field(default_factory=lambda: f"comp_{uuid.uuid4().hex[:12]}")
    library_id: str
    student_id: str
    raised_by: str
    category: str = "GENERAL"  # GENERAL, NOISE, DAMAGE, PAYMENT, MISCONDUCT
    severity: str = "LOW"  # LOW, MEDIUM, HIGH
    description: str
    status: str = "OPEN"  # OPEN, RESOLVED
    resolution: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
