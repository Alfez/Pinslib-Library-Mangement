from pydantic import ConfigDict, Field
from typing import Optional
from datetime import datetime, timezone
import uuid
from .user import BaseDocument

class AttendanceBase(BaseDocument):
    user_id: str
    check_in_time: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    check_out_time: Optional[datetime] = None
    date: str # YYYY-MM-DD
    method: str = "MANUAL" # MANUAL, QR
    status: str = "PRESENT" # PRESENT, ABSENT, LATE

class Attendance(AttendanceBase):
    attendance_id: str = Field(default_factory=lambda: f"att_{uuid.uuid4().hex[:12]}")
