from pydantic import BaseModel, Field, model_validator
from typing import Optional, Literal
from datetime import date, datetime, timezone
import uuid
from .user import BaseDocument

class FeeTerms(BaseModel):
    payment_plan: Literal["MONTHLY", "EMI"] = "MONTHLY"
    monthly_fee: Optional[float] = Field(default=None, ge=0, le=100000000, multiple_of=0.01, allow_inf_nan=False)
    total_fee: Optional[float] = Field(default=None, gt=0, le=100000000, multiple_of=0.01, allow_inf_nan=False)
    installment_count: Optional[int] = Field(default=None, ge=2, le=60)
    first_due_date: Optional[date] = None

    @model_validator(mode="after")
    def validate_terms(self):
        if self.payment_plan == "MONTHLY" and self.monthly_fee is None:
            raise ValueError("Enter the student's agreed monthly fee")
        if self.payment_plan == "EMI":
            if self.total_fee is None or self.installment_count is None or self.first_due_date is None:
                raise ValueError("EMI requires total fee, number of installments, and first due date")
            if round(self.total_fee * 100) < self.installment_count:
                raise ValueError("Each installment must be at least Rs 0.01")
            if self.first_due_date.year > 9994:
                raise ValueError("First due date is too far in the future")
        return self


class FeeBase(BaseDocument):
    user_id: str
    amount: float = Field(ge=0, le=100000000, multiple_of=0.01, allow_inf_nan=False)
    month: str # e.g., "YYYY-MM"
    status: str = "PENDING" # PENDING, PAID
    due_date: Optional[str] = None # YYYY-MM-DD
    payment_method: Optional[str] = None # CASH, ONLINE

class Fee(FeeBase):
    amount_paid: Optional[float] = None
    payments: list[dict] = Field(default_factory=list)
    payment_version: int = 0
    library_id: Optional[str] = None
    billing_type: Optional[Literal["MONTHLY", "EMI"]] = None
    plan_id: Optional[str] = None
    installment_number: Optional[int] = None
    installment_count: Optional[int] = None
    plan_total: Optional[float] = None
    fee_id: str = Field(default_factory=lambda: f"fee_{uuid.uuid4().hex[:12]}")
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    paid_at: Optional[datetime] = None
    receipt_number: Optional[str] = None
