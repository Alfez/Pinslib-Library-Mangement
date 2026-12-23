from fastapi import APIRouter, HTTPException, Depends
from typing import Optional, List
from datetime import date, datetime, timezone
from calendar import monthrange
from core.student_fees import ensure_student_fees, fee_paid, fee_due, fee_view
from core.database import get_db
from core.auth import get_current_user, get_current_admin, get_admin_or_manager
from models.fee import Fee, FeeBase
from models.notification import Notification
from models.ledger import LedgerEntry
from pydantic import BaseModel, Field, field_validator
from pymongo.errors import DuplicateKeyError
import uuid

router = APIRouter(redirect_slashes=False)


class MarkPaidRequest(BaseModel):
    payment_method: str = "CASH"
    amount: Optional[float] = Field(default=None, gt=0, le=100000000, multiple_of=0.01, allow_inf_nan=False)
    payment_id: Optional[str] = Field(default=None, min_length=8, max_length=100)


class InvoiceRequest(BaseModel):
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    due_day: int = Field(default=5, ge=1, le=31)
    user_ids: Optional[List[str]] = None

    @field_validator("month")
    @classmethod
    def valid_month(cls, value):
        date.fromisoformat(value + "-01")
        return value


class ManualFeeRequest(BaseModel):
    user_id: str
    month: str  # YYYY-MM
    amount: float = Field(gt=0, le=100000000, multiple_of=0.01, allow_inf_nan=False)
    record_type: str = "RECEIPT"  # RECEIPT (past/current collected) or ADVANCE (prepaid future)
    payment_method: str = "CASH"  # CASH or ONLINE
    mark_paid: bool = True
    note: Optional[str] = None


async def _book_fee_income(db, admin: dict, fee: dict, receipt: str, now_iso: str, label: str = ""):
    """Create a balance-sheet ledger income entry for a paid fee.
    Manager entries stay PENDING for owner approval; owner entries are ACTIVE."""
    is_manager = admin.get("role") == "STAFF" and (
        (admin.get("staff", {}).get("role") or "").lower() == "manager"
    )
    student = await db.users.find_one({"user_id": fee["user_id"]})
    student_name = (student or {}).get("name") or "Student"
    note = f"Fee for {fee['month']} · {student_name} · {receipt}"
    if label:
        note = f"{label} · " + note
    ledger_entry = LedgerEntry(
        library_id=admin.get("library_id"),
        kind="INCOME",
        amount=round(float(fee.get("amount", 0)), 2),
        category="Fees",
        note=note,
        entry_date=now_iso[:10],
        status="PENDING" if is_manager else "ACTIVE",
        created_by=admin["user_id"],
        created_by_name=admin.get("name") or (admin.get("staff") or {}).get("name"),
        created_by_role="MANAGER" if is_manager else "ADMIN",
        approved_by=None if is_manager else admin["user_id"],
        approved_at=None if is_manager else now_iso,
    )
    ldoc = ledger_entry.model_dump()
    ldoc["created_at"] = ldoc["created_at"].isoformat()
    ldoc["source"] = "FEE"
    ldoc["source_id"] = fee["fee_id"]
    if fee.get("payment_id"):
        ldoc["entry_id"] = f"fee_payment_{fee['fee_id']}_{fee['payment_id']}"
        ldoc["source_payment_id"] = fee["payment_id"]
    await db.ledger.update_one({"entry_id": ldoc["entry_id"], "library_id": admin.get("library_id")}, {"$setOnInsert": ldoc}, upsert=True)


@router.get("")
@router.get("/")
async def get_fees(user: dict = Depends(get_current_user)):
    db = get_db()
    library_id = user.get("library_id")
    role = user.get("role")
    privileged = role == "ADMIN"
    if role == "STAFF":
        staff = await db.staff.find_one({"user_id": user.get("user_id")})
        if staff:
            library_id = staff.get("library_id", library_id)
            if (staff.get("role") or "").lower() == "manager":
                privileged = True
    query = {"library_id": library_id}
    if not privileged:
        query["user_id"] = user.get("user_id")

    fees = await db.fees.find(query, {"_id": 0}).sort("month", -1).to_list(2000)

    for fee in fees:
        u = await db.users.find_one({"user_id": fee["user_id"]})
        if u:
            fee["user_name"] = u.get("name")
            fee["user_email"] = u.get("email")
            fee["student_number"] = u.get("student_number")

    return [fee_view(fee) for fee in fees]


@router.post("")
@router.post("/")
async def create_fee(fee_in: FeeBase, admin: dict = Depends(get_current_admin)):
    db = get_db()
    fee = Fee(**fee_in.model_dump())
    student = await db.users.find_one({"user_id": fee.user_id, "role": "STUDENT", "library_id": admin.get("library_id")})
    if not student:
        raise HTTPException(404, "Student not found in your library")
    if student.get("approval_status") != "APPROVED":
        raise HTTPException(400, "Approve the student and agree their fee first")
    if (student.get("fee_plan") or {}).get("type") == "EMI":
        raise HTTPException(400, "Use the existing EMI installments in the fee ledger")
    if student.get("monthly_fee") is None or fee.amount != student["monthly_fee"]:
        raise HTTPException(400, "Amount must match the student's owner-set monthly fee")
    if await db.fees.find_one({"library_id": admin.get("library_id"), "user_id": fee.user_id, "month": fee.month}):
        raise HTTPException(409, "A fee record already exists for this month")
    fee.billing_type = "MONTHLY"
    fee.status = "PENDING"
    fee.fee_id = f"monthly_{fee.user_id}_{fee.month}"
    doc = fee.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    doc["library_id"] = admin.get("library_id")

    try:
        await db.fees.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(409, "A fee record already exists for this month")
    return_doc = {**doc}
    return_doc.pop("_id", None)
    return return_doc


@router.post("/generate-invoices")
async def generate_invoices(req: InvoiceRequest, admin: dict = Depends(get_current_admin)):
    db = get_db()
    query = {
        "role": "STUDENT",
        "is_active": True,
        "approval_status": "APPROVED",
        "library_id": admin.get("library_id"),
    }
    if req.user_ids:
        query["user_id"] = {"$in": req.user_ids}
    students = await db.users.find(query, {"_id": 0}).to_list(1000)

    year, month_number = map(int, req.month.split("-"))
    due_date = f"{req.month}-{min(req.due_day, monthrange(year, month_number)[1]):02d}"
    created = 0
    for s in students:
        effective_due = max(due_date, s.get("joining_date") or due_date)
        created += await ensure_student_fees(db, s, month=req.month, due_date=effective_due)

    return {"created": created, "month": req.month, "due_date": due_date}


@router.get("/students-mini")
async def students_mini(admin: dict = Depends(get_admin_or_manager)):
    """Lightweight active student list for the manual receipt / advance picker."""
    db = get_db()
    students = await db.users.find(
        {
            "role": "STUDENT",
            "is_active": True,
            "approval_status": "APPROVED",
            "library_id": admin.get("library_id"),
        },
        {"_id": 0, "user_id": 1, "name": 1, "student_number": 1, "monthly_fee": 1, "fee_plan": 1},
    ).sort("name", 1).to_list(2000)
    return students


@router.post("/manual")
async def create_manual_fee(req: ManualFeeRequest, admin: dict = Depends(get_admin_or_manager)):
    """Owner/Manager create a manual fee record for a student — either a back-dated
    receipt (last month's collection) or an advance (prepaid future month)."""
    db = get_db()
    student = await db.users.find_one(
        {"user_id": req.user_id, "role": "STUDENT", "library_id": admin.get("library_id")}
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found in your library")
    if (student.get("fee_plan") or {}).get("type") == "EMI":
        raise HTTPException(400, "Record payment against an existing EMI installment in the fee ledger")
    if student.get("approval_status") != "APPROVED":
        raise HTTPException(400, "Approve the student and agree their fee first")
    if req.amount is None or req.amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be greater than zero")

    existing = await db.fees.find_one({"user_id": req.user_id, "month": req.month, "library_id": admin.get("library_id")})
    if existing:
        raise HTTPException(status_code=400, detail=f"A fee record for {req.month} already exists for this student")

    label = "Advance" if req.record_type.upper() == "ADVANCE" else "Receipt"
    now_iso = datetime.now(timezone.utc).isoformat()
    due_date = f"{req.month}-05"
    if (student.get("joining_date") or "").startswith(req.month):
        due_date = max(due_date, student["joining_date"])
    fee = Fee(
        fee_id=f"monthly_{req.user_id}_{req.month}",
        user_id=req.user_id,
        amount=round(float(req.amount), 2),
        month=req.month,
        due_date=due_date,
    )
    doc = fee.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    doc["library_id"] = admin.get("library_id")
    doc["record_type"] = label.upper()
    doc["note"] = req.note

    receipt = None
    if req.mark_paid:
        receipt = f"REC-{uuid.uuid4().hex[:6].upper()}"
        doc["status"] = "PAID"
        doc["payment_method"] = req.payment_method
        doc["paid_at"] = now_iso
        doc["receipt_number"] = receipt

    try:
        inserted = await db.fees.update_one(
            {"fee_id": doc["fee_id"], "library_id": admin.get("library_id"), "user_id": req.user_id},
            {"$setOnInsert": doc}, upsert=True)
    except DuplicateKeyError:
        raise HTTPException(400, f"A fee record for {req.month} already exists for this student")
    if inserted.upserted_id is None:
        raise HTTPException(400, f"A fee record for {req.month} already exists for this student")

    if req.mark_paid:
        await _book_fee_income(db, admin, doc, receipt, now_iso, label=label)
        notif = Notification(
            user_id=req.user_id,
            title=f"{label} recorded",
            message=f"{label} of Rs {req.amount:.2f} for {req.month} recorded. Receipt {receipt}.",
            type="INFO",
            ref_id=doc["fee_id"],
        )
        ndoc = notif.model_dump()
        ndoc["created_at"] = ndoc["created_at"].isoformat()
        await db.notifications.insert_one(ndoc)

    return_doc = {**doc}
    return_doc.pop("_id", None)
    return_doc["user_name"] = student.get("name")
    return_doc["student_number"] = student.get("student_number")
    return return_doc


@router.post("/{fee_id}/pay")
async def mark_fee_paid(fee_id: str, req: MarkPaidRequest, admin: dict = Depends(get_admin_or_manager)):
    db = get_db()
    fee = await db.fees.find_one({"fee_id": fee_id, "library_id": admin.get("library_id")})
    if not fee:
        raise HTTPException(status_code=404, detail="Fee not found")
    scope = {"fee_id": fee_id, "library_id": admin.get("library_id")}
    if req.payment_id and any(p.get("payment_id") == req.payment_id for p in fee.get("payments", [])):
        return fee_view({k: v for k, v in fee.items() if k != "_id"})
    remaining = fee_due(fee)
    if remaining <= 0:
        raise HTTPException(400, "No payment is due for this fee")
    amount = remaining if req.amount is None else req.amount
    if amount > remaining:
        raise HTTPException(400, f"Payment cannot exceed the remaining due of Rs {remaining:.2f}")
    paid_total = round(fee_paid(fee) + amount, 2)
    balance = round(float(fee["amount"]) - paid_total, 2)
    receipt = f"REC-{uuid.uuid4().hex[:10].upper()}"
    now_iso = datetime.now(timezone.utc).isoformat()
    payment_id = req.payment_id or uuid.uuid4().hex
    payment = {"payment_id": payment_id, "amount": amount, "receipt_number": receipt,
               "paid_at": now_iso, "payment_method": req.payment_method,
               "recorded_by": admin["user_id"], "balance_after": balance}
    update_data = {
        "status": "PAID" if balance == 0 else "PARTIAL", "amount_paid": paid_total,
        "payment_method": req.payment_method, "paid_at": now_iso, "receipt_number": receipt,
    }
    result = await db.fees.update_one(
        {**scope, "amount": fee["amount"], "amount_paid": fee.get("amount_paid"),
         "$expr": {"$eq": [{"$ifNull": ["$payment_version", 0]}, fee.get("payment_version", 0)]}},
        {"$set": update_data, "$push": {"payments": payment}, "$inc": {"payment_version": 1}},
    )
    if not result.modified_count:
        updated = await db.fees.find_one(scope, {"_id": 0})
        if req.payment_id and any(p.get("payment_id") == req.payment_id for p in updated.get("payments", [])):
            return fee_view(updated)
        raise HTTPException(409, "The balance changed. Review the remaining due before recording this payment.")

    await _book_fee_income(db, admin, {**fee, "amount": amount, "payment_id": payment_id}, receipt, now_iso)
    notif = Notification(user_id=fee["user_id"], title="Fee payment recorded",
                         message=f"Rs {amount:.2f} received for {fee['month']}. Remaining due: Rs {balance:.2f}. Receipt {receipt}.",
                         type="INFO", ref_id=fee_id)
    doc = notif.model_dump(mode="json")
    await db.notifications.insert_one(doc)
    return fee_view(await db.fees.find_one(scope, {"_id": 0}))
