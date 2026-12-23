from pydantic import Field
from datetime import datetime, timezone
from typing import Optional
import uuid
from .user import BaseDocument


class Library(BaseDocument):
    library_id: str = Field(default_factory=lambda: f"lib_{uuid.uuid4().hex[:12]}")
    name: str
    code: str
    owner_user_id: str
    status: str = "ACTIVE"  # ACTIVE, SUSPENDED
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    country: Optional[str] = None
    pincode: Optional[str] = None
    phone: Optional[str] = None
    contact_email: Optional[str] = None
    description: Optional[str] = None
    opens_at: Optional[str] = None
    closes_at: Optional[str] = None
    maps_link: Optional[str] = None
    fees: dict = Field(default_factory=dict)
    facilities: list = Field(default_factory=list)
    photos: list = Field(default_factory=list)
    is_listed: bool = False
    logo_path: Optional[str] = None
    verification_status: str = "UNVERIFIED"  # UNVERIFIED, VERIFIED, REJECTED
    verification_note: Optional[str] = None
    verified_at: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
