from pydantic import ConfigDict, Field
from typing import Optional
from datetime import datetime, timezone
import uuid
from .user import BaseDocument

class SeatBase(BaseDocument):
    seat_number: str
    zone: str # Zone A, Zone B, Quiet Cabin, etc.
    shift: str # Morning, Evening, Full Day
    status: str = "VACANT" # VACANT, OCCUPIED, RESERVED, MAINTENANCE
    assigned_user_id: Optional[str] = None

class Seat(SeatBase):
    seat_id: str = Field(default_factory=lambda: f"seat_{uuid.uuid4().hex[:12]}")
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
