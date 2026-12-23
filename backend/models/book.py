from pydantic import ConfigDict, Field
from typing import Optional
from datetime import datetime, timezone
import uuid
from .user import BaseDocument

class BookBase(BaseDocument):
    title: str
    author: str
    isbn: Optional[str] = None
    category: str = "General"
    total_copies: int = 1
    available_copies: int = 1

class Book(BookBase):
    book_id: str = Field(default_factory=lambda: f"book_{uuid.uuid4().hex[:12]}")
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class BookIssueBase(BaseDocument):
    book_id: str
    user_id: str
    due_date: datetime

class BookIssue(BookIssueBase):
    issue_id: str = Field(default_factory=lambda: f"issue_{uuid.uuid4().hex[:12]}")
    issued_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    returned_at: Optional[datetime] = None
    status: str = "ISSUED" # ISSUED, RETURNED, OVERDUE
