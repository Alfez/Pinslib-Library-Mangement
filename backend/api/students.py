from fastapi import APIRouter, HTTPException, Depends
from typing import Optional
from datetime import date, datetime, timezone
from core.database import get_db
from core.auth import get_current_admin, get_current_user
from core.phone import require_phone
from models.user import UserCreate, User
from models.notification import Notification
from passlib.context import CryptContext
from pydantic import BaseModel, Field, model_validator
from pymongo import ReturnDocument
from models.fee import FeeTerms
from core.student_fees import build_fee_plan, check_plan_conflicts, ensure_student_fees, update_unpaid_monthly_fees, fee_today, fee_due, fee_paid, fee_view

router = APIRouter(redirect_slashes=False)
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


class StudentUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    shift: Optional[str] = None
    monthly_fee: Optional[float] = Field(default=None, ge=0, le=100000000, multiple_of=0.01, allow_inf_nan=False)
    is_active: Optional[bool] = None
    joining_date: Optional[date] = None
    purpose: Optional[str] = None


class ApproveRequest(FeeTerms):
    shift: str
    joining_date: date

    @model_validator(mode="after")
    def validate_start(self):
        if self.payment_plan == "EMI" and self.first_due_date < self.joining_date:
            raise ValueError("First EMI due date cannot be before the joining date")
        return self


class OwnerStudentCreate(FeeTerms, UserCreate):
    joining_date: date = Field(default_factory=fee_today)

    @model_validator(mode="after")
    def validate_start(self):
        if self.payment_plan == "EMI" and self.first_due_date < self.joining_date:
            raise ValueError("First EMI due date cannot be before the joining date")
        return self


async def _next_student_number(db, library_id: str) -> str:
    library = await db.libraries.find_one({"library_id": library_id})
    if not library:
        raise HTTPException(404, "Library not found")
    if "student_number_sequence" not in library:
        existing = await db.users.find({"role": "STUDENT", "library_id": library_id,
                                        "student_number": {"$regex": r"^LIB-\d+$"}},
                                       {"_id": 0, "student_number": 1}).to_list(None)
        highest = max([1000] + [int(s["student_number"][4:]) for s in existing])
        await db.libraries.update_one({"library_id": library_id}, {"$max": {"student_number_sequence": highest}})
    library = await db.libraries.find_one_and_update(
        {"library_id": library_id}, {"$inc": {"student_number_sequence": 1}},
        return_document=ReturnDocument.AFTER)
    return f"LIB-{library['student_number_sequence']}"


async def _notify(db, user_id: str, title: str, message: str):
    notif = Notification(user_id=user_id, title=title, message=message, type="INFO")
    doc = notif.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.notifications.insert_one(doc)


async def _release_seat(db, user_id: str):
    await db.seats.update_many(
        {"assigned_user_id": user_id},
        {"$set": {"status": "VACANT", "assigned_user_id": None,
                  "updated_at": datetime.now(timezone.utc).isoformat()}},
    )


@router.get("")
@router.get("/")
async def get_students(admin: dict = Depends(get_current_admin)):
    db = get_db()
    students = await db.users.find(
        {"role": "STUDENT", "library_id": admin.get("library_id")}, {"_id": 0, "hashed_password": 0}
    ).to_list(1000)
    for s in students:
        seat = await db.seats.find_one({"assigned_user_id": s["user_id"]}, {"_id": 0})
        s["seat_number"] = seat.get("seat_number") if seat else None
        pending = await db.fees.find(
            {"user_id": s["user_id"], "library_id": admin.get("library_id"), "status": {"$in": ["PENDING", "PARTIAL"]}}, {"_id": 0, "amount": 1, "amount_paid": 1, "status": 1}
        ).to_list(100)
        s["pending_dues"] = round(sum(fee_due(f) for f in pending), 2)
    return students


@router.post("")
@router.post("/")
async def create_student(user_in: OwnerStudentCreate, admin: dict = Depends(get_current_admin)):
    db = get_db()
    user_in.phone = require_phone(user_in.phone)
    existing_user = await db.users.find_one({"email": user_in.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    library = await db.libraries.find_one({"library_id": admin.get("library_id")})
    user = User(**user_in.model_dump(exclude={"password"}))
    user.role = "STUDENT"
    user.approval_status = "APPROVED"
    user.library_id = admin.get("library_id")
    user.library_code = library["code"] if library else None
    user_doc = user.model_dump()
    user_doc["created_at"] = user_doc["created_at"].isoformat()
    user_doc["joining_date"] = user_in.joining_date.isoformat()
    user_doc["fee_plan"] = build_fee_plan(user_in, admin["user_id"])
    user_doc["monthly_fee"] = user_in.monthly_fee if user_in.payment_plan == "MONTHLY" else None
    user_doc["student_number"] = await _next_student_number(db, admin.get("library_id"))

    if user_in.password:
        user_doc["hashed_password"] = pwd_context.hash(user_in.password)

    await db.users.insert_one(user_doc)
    await ensure_student_fees(db, user_doc)

    return_doc = {**user_doc}
    return_doc.pop("hashed_password", None)
    return_doc.pop("_id", None)
    return return_doc


@router.get("/pending")
async def pending_students(admin: dict = Depends(get_current_admin)):
    db = get_db()
    return await db.users.find(
        {"role": "STUDENT", "approval_status": "PENDING", "library_id": admin.get("library_id")},
        {"_id": 0, "hashed_password": 0},
    ).sort("created_at", -1).to_list(200)


@router.post("/me/leave")
async def leave_library(user: dict = Depends(get_current_user)):
    """Student exits the library on their own, only when nothing is outstanding."""
    db = get_db()
    if user.get("role") != "STUDENT":
        raise HTTPException(status_code=403, detail="Only students can leave a library")

    pending = await db.fees.find(
        {"user_id": user["user_id"], "library_id": user.get("library_id"), "status": {"$in": ["PENDING", "PARTIAL"]}}, {"_id": 0, "amount": 1, "amount_paid": 1, "status": 1}
    ).to_list(200)
    dues = round(sum(fee_due(f) for f in pending), 2)
    if dues > 0:
        raise HTTPException(
            status_code=400,
            detail=f"You have pending dues of Rs {dues:.0f}. Please clear them at the desk before leaving.",
        )

    held = await db.book_issues.count_documents({"user_id": user["user_id"], "status": "ISSUED"})
    if held > 0:
        raise HTTPException(
            status_code=400,
            detail=f"Please return {held} library book(s) before leaving.",
        )

    await _release_seat(db, user["user_id"])
    await db.users.update_one(
        {"user_id": user["user_id"]},
        {"$set": {"is_active": False, "approval_status": "LEFT",
                  "left_at": datetime.now(timezone.utc).isoformat()}},
    )

    library = await db.libraries.find_one({"library_id": user.get("library_id")})
    if library:
        await _notify(db, library["owner_user_id"], "Student left the library",
                      f"{user.get('name')} ({user.get('student_number')}) left with no dues pending.")
    return {"message": "You have left the library. Your seat has been released."}


@router.get("/{user_id}")
async def get_student(user_id: str, admin: dict = Depends(get_current_admin)):
    db = get_db()
    student = await db.users.find_one(
        {"user_id": user_id, "role": "STUDENT", "library_id": admin.get("library_id")},
        {"_id": 0, "hashed_password": 0},
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    return student


@router.put("/{user_id}")
async def update_student(user_id: str, data: StudentUpdate, admin: dict = Depends(get_current_admin)):
    db = get_db()
    scope = {"user_id": user_id, "role": "STUDENT", "library_id": admin.get("library_id")}
    student = await db.users.find_one(scope)
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    update_doc = {k: v for k, v in data.model_dump(mode="json").items() if v is not None}
    if not update_doc:
        raise HTTPException(status_code=400, detail="No fields to update")
    if "phone" in update_doc:
        update_doc["phone"] = require_phone(update_doc["phone"])
    fee_changed = "monthly_fee" in update_doc and data.monthly_fee != student.get("monthly_fee")
    if fee_changed:
        if (student.get("fee_plan") or {}).get("type") == "EMI":
            raise HTTPException(400, "This student has a fixed EMI plan; a monthly fee cannot replace it")
        update_doc["fee_plan"] = {"type": "MONTHLY", "monthly_fee": data.monthly_fee, "set_by": admin["user_id"]}
        await update_unpaid_monthly_fees(db, student, data.monthly_fee)
    await db.users.update_one(scope, {"$set": update_doc})
    if fee_changed and student.get("approval_status") == "APPROVED" and student.get("is_active"):
        student.update(update_doc)
        today = fee_today().isoformat()
        await ensure_student_fees(db, student, month=today[:7], due_date=today)
    return await db.users.find_one(scope, {"_id": 0, "hashed_password": 0})


@router.post("/{user_id}/approve")
async def approve_student(user_id: str, req: ApproveRequest, admin: dict = Depends(get_current_admin)):
    db = get_db()
    student = await db.users.find_one(
        {"user_id": user_id, "role": "STUDENT", "library_id": admin.get("library_id")}
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    if student.get("approval_status") != "PENDING":
        raise HTTPException(409, "Only pending student requests can be approved")
    plan = build_fee_plan(req, admin["user_id"])
    await check_plan_conflicts(db, student, plan)
    update_doc = {
        "approval_status": "APPROVED",
        "is_active": True,
        "shift": req.shift,
        "monthly_fee": req.monthly_fee if req.payment_plan == "MONTHLY" else None,
        "joining_date": req.joining_date.isoformat(),
        "fee_plan": plan,
    }
    if not student.get("student_number"):
        update_doc["student_number"] = await _next_student_number(db, admin.get("library_id"))

    scope = {"user_id": user_id, "library_id": admin.get("library_id")}
    result = await db.users.update_one({**scope, "approval_status": "PENDING"}, {"$set": update_doc})
    if not result.modified_count:
        raise HTTPException(409, "This request has already been processed")
    student.update(update_doc)
    await ensure_student_fees(db, student)
    fee_message = (f"Rs {req.total_fee:,.2f} total in {req.installment_count} monthly installments"
                   if req.payment_plan == "EMI" else f"Rs {req.monthly_fee:,.2f}/month")
    await _notify(db, user_id, "Registration approved",
                  f"Welcome aboard! Your {req.shift} shift membership is active at {fee_message}.")
    return await db.users.find_one(scope, {"_id": 0, "hashed_password": 0})


@router.post("/{user_id}/reject")
async def reject_student(user_id: str, admin: dict = Depends(get_current_admin)):
    db = get_db()
    res = await db.users.update_one(
        {"user_id": user_id, "role": "STUDENT", "library_id": admin.get("library_id")},
        {"$set": {"approval_status": "REJECTED", "is_active": False}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Student not found")
    await _notify(db, user_id, "Registration declined", "Please contact the library desk for more details.")
    return {"message": "Registration rejected"}


@router.delete("/{user_id}")
async def deactivate_student(user_id: str, admin: dict = Depends(get_current_admin)):
    db = get_db()
    res = await db.users.update_one(
        {"user_id": user_id, "role": "STUDENT", "library_id": admin.get("library_id")},
        {"$set": {"is_active": False}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Student not found")
    await _release_seat(db, user_id)
    return {"message": "Student deactivated and seat released"}


@router.post("/{user_id}/remove")
async def remove_student(user_id: str, admin: dict = Depends(get_current_admin)):
    """Owner removes a student from the library. Fee and attendance history is kept."""
    db = get_db()
    student = await db.users.find_one(
        {"user_id": user_id, "role": "STUDENT", "library_id": admin.get("library_id")}
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    held = await db.book_issues.count_documents({"user_id": user_id, "status": "ISSUED"})
    if held > 0:
        raise HTTPException(status_code=400, detail=f"Collect {held} issued book(s) before removing this student")

    await _release_seat(db, user_id)
    await db.users.update_one(
        {"user_id": user_id},
        {"$set": {"is_active": False, "approval_status": "REMOVED",
                  "removed_at": datetime.now(timezone.utc).isoformat()}},
    )
    await db.user_sessions.delete_many({"user_id": user_id})
    await _notify(db, user_id, "Membership ended",
                  "The library owner has removed your membership. Contact the desk for details.")
    return {"message": f"{student.get('name')} removed from the library"}


@router.post("/{user_id}/reinstate")
async def reinstate_student(user_id: str, admin: dict = Depends(get_current_admin)):
    """Owner brings a LEFT / REMOVED student back into the library."""
    db = get_db()
    student = await db.users.find_one(
        {"user_id": user_id, "role": "STUDENT", "library_id": admin.get("library_id")}
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    if student.get("approval_status") not in ("LEFT", "REMOVED"):
        raise HTTPException(status_code=400, detail="This student is still active in your library")

    await db.users.update_one(
        {"user_id": user_id},
        {"$set": {
            "approval_status": "PENDING",
            "is_active": False,
            "reinstated_at": datetime.now(timezone.utc).isoformat(),
        }},
    )
    await _notify(db, user_id, "Welcome back",
                  "The library owner is preparing your re-admission. You'll be notified once approved.")
    return {"message": f"{student.get('name')} moved to Pending Approvals"}


@router.get("/{user_id}/credit-history")
async def student_credit_history(user_id: str, admin: dict = Depends(get_current_admin)):
    """Payment record of this person at other libraries registered with us (matched on email or phone)."""
    db = get_db()
    student = await db.users.find_one(
        {"user_id": user_id, "role": "STUDENT", "library_id": admin.get("library_id")}
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    match = [{"email": student.get("email")}]
    if student.get("phone"):
        match.append({"phone": student.get("phone")})

    others = await db.users.find(
        {"role": "STUDENT", "$or": match, "user_id": {"$ne": user_id}}, {"_id": 0, "hashed_password": 0}
    ).to_list(50)

    libraries = []
    total_defaulted = 0.0
    for other in others:
        fees = await db.fees.find({"user_id": other["user_id"]}, {"_id": 0}).sort("month", -1).to_list(200)
        lib = await db.libraries.find_one({"library_id": other.get("library_id")})
        paid = [f for f in fees if f.get("status") == "PAID"]
        unpaid = [f for f in fees if f.get("status") != "PAID"]
        outstanding = round(sum(f.get("amount", 0) for f in unpaid), 2)
        total_defaulted += outstanding
        libraries.append({
            "library_name": lib.get("name") if lib else "Unknown library",
            "library_city": lib.get("city") if lib else None,
            "membership_status": other.get("approval_status"),
            "joining_date": other.get("joining_date"),
            "left_at": other.get("left_at") or other.get("removed_at"),
            "months_paid": len(paid),
            "months_unpaid": len(unpaid),
            "total_paid": round(sum(f.get("amount", 0) for f in paid), 2),
            "outstanding": outstanding,
            "last_payment": paid[0] if paid else None,
            "unpaid_months": [f["month"] for f in unpaid],
        })

    return {
        "matched_records": len(libraries),
        "libraries": libraries,
        "total_outstanding_elsewhere": round(total_defaulted, 2),
        "is_defaulter": total_defaulted > 0,
    }


@router.get("/{user_id}/detail")
async def student_detail(user_id: str, admin: dict = Depends(get_current_admin)):
    db = get_db()
    student = await db.users.find_one(
        {"user_id": user_id, "role": "STUDENT", "library_id": admin.get("library_id")},
        {"_id": 0, "hashed_password": 0},
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    fees = await db.fees.find({"user_id": user_id, "library_id": admin.get("library_id")}, {"_id": 0}).sort("month", -1).to_list(200)
    seat = await db.seats.find_one({"assigned_user_id": user_id}, {"_id": 0})
    issues = await db.book_issues.find({"user_id": user_id}, {"_id": 0}).to_list(200)
    for iss in issues:
        book = await db.books.find_one({"book_id": iss["book_id"]})
        iss["book_title"] = book.get("title") if book else "Unknown"
    attendance = await db.attendance.find({"user_id": user_id}, {"_id": 0}).sort("date", -1).to_list(30)
    complaints = await db.complaints.find({"student_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(50)

    return {
        "student": student,
        "seat": seat,
        "fees": [fee_view(f) for f in fees],
        "total_paid": round(sum(fee_paid(f) for f in fees), 2),
        "total_pending": round(sum(fee_due(f) for f in fees), 2),
        "issued_books": issues,
        "recent_attendance": attendance,
        "complaints": complaints,
        "attendance_days": await db.attendance.count_documents({"user_id": user_id}),
    }
