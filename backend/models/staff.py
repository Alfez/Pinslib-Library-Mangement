from pydantic import Field
from datetime import datetime, timezone
from typing import Optional
import uuid
import secrets
from .user import BaseDocument


class Staff(BaseDocument):
    staff_id: str = Field(default_factory=lambda: f"staff_{uuid.uuid4().hex[:12]}")
    library_id: str
    name: str
    phone: Optional[str] = None
    email: Optional[str] = None
    user_id: Optional[str] = None  # linked login account
    role: str = "Staff"  # e.g. Manager, Cleaner, Librarian, Guard
    wage: Optional[float] = None
    is_active: bool = True
    staff_code: str = Field(default_factory=lambda: secrets.token_urlsafe(8))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class StaffAttendance(BaseDocument):
    attendance_id: str = Field(default_factory=lambda: f"satt_{uuid.uuid4().hex[:12]}")
    staff_id: str
    library_id: str
    date: str  # YYYY-MM-DD
    check_in_time: str
    check_out_time: Optional[str] = None
    method: str = "MANUAL"  # QR or MANUAL
    status: str = "PRESENT"  # PRESENT, CHECKED_OUT, ABSENT
