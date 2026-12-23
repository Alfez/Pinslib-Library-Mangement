from pydantic import Field
from datetime import datetime, timezone
from typing import Optional
import uuid
from .user import BaseDocument


class LedgerEntry(BaseDocument):
    entry_id: str = Field(default_factory=lambda: f"led_{uuid.uuid4().hex[:12]}")
    library_id: str
    kind: str  # INCOME or EXPENSE
    amount: float
    category: str
    note: Optional[str] = None
    entry_date: str  # YYYY-MM-DD
    status: str = "ACTIVE"  # ACTIVE, PENDING
    created_by: str
    created_by_name: Optional[str] = None
    created_by_role: str = "ADMIN"  # ADMIN or MANAGER
    approved_by: Optional[str] = None
    approved_at: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


INCOME_CATEGORIES = [
    "Fees", "Registration", "Late Fee", "Book Sales", "Donation", "Miscellaneous",
]
EXPENSE_CATEGORIES = [
    "Rent", "Electricity", "Water", "Internet", "Salaries", "Repairs & Maintenance",
    "Cleaning", "Stationery", "Books", "Marketing", "Miscellaneous",
]
