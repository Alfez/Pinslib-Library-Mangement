from pydantic import BaseModel, ConfigDict, Field, EmailStr
from typing import Optional, List
from datetime import datetime, timezone
import uuid

class BaseDocument(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)

class UserBase(BaseDocument):
    email: str
    name: str
    role: str = "STUDENT" # ADMIN or STUDENT
    picture: Optional[str] = None
    shift: Optional[str] = None # Morning, Evening, Full Day
    phone: Optional[str] = None
    purpose: Optional[str] = None  # exam / goal the student is preparing for
    student_number: Optional[str] = None
    monthly_fee: Optional[float] = None
    approval_status: str = "APPROVED"  # PENDING, APPROVED, REJECTED
    status: str = "ACTIVE"  # ACTIVE, SUSPENDED
    library_id: Optional[str] = None
    library_code: Optional[str] = None
    is_active: bool = True

class UserCreate(UserBase):
    password: Optional[str] = None

class User(UserBase):
    user_id: str = Field(default_factory=lambda: f"user_{uuid.uuid4().hex[:12]}")
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserLogin(BaseModel):
    email: str
    password: str

class Session(BaseDocument):
    session_id: str = Field(default_factory=lambda: f"sess_{uuid.uuid4().hex[:12]}")
    user_id: str
    session_token: str
    expires_at: datetime
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
