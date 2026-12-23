from fastapi import APIRouter, HTTPException, Depends
from datetime import datetime, timezone
from pydantic import BaseModel, Field
from core.student_fees import update_unpaid_monthly_fees, ensure_student_fees, fee_today, fee_due, fee_paid, fee_view
from passlib.context import CryptContext
from core.database import get_db
from core.auth import get_super_admin
from core.phone import require_phone
from core.purge import purge_library, purge_student
from models.notification import Notification

router = APIRouter(redirect_slashes=False)
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


class ResetPasswordRequest(BaseModel):
    new_password: str


class DeleteConfirm(BaseModel):
    confirm: str


class LibraryDetailsUpdate(BaseModel):
    name: str | None = None
    address: str | None = None
    city: str | None = None
    state: str | None = None
    country: str | None = None
    pincode: str | None = None
    phone: str | None = None
    contact_email: str | None = None
    description: str | None = None
    opens_at: str | None = None
    closes_at: str | None = None
    maps_link: str | None = None
    is_listed: bool | None = None


class StudentDetailsUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    shift: str | None = None
    monthly_fee: float | None = Field(default=None, ge=0, le=100000000, multiple_of=0.01, allow_inf_nan=False)
    joining_date: str | None = None
    is_active: bool | None = None


async def _notify(db, user_id: str, title: str, message: str):
    notif = Notification(user_id=user_id, title=title, message=message, type="INFO")
    doc = notif.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.notifications.insert_one(doc)


@router.get("/overview")
async def overview(admin: dict = Depends(get_super_admin)):
    db = get_db()
    libraries = await db.libraries.find({}, {"_id": 0}).to_list(500)
    for lib in libraries:
        owner = await db.users.find_one(
            {"user_id": lib["owner_user_id"]}, {"_id": 0, "hashed_password": 0}
        )
        lib["owner"] = owner
        lib["student_count"] = await db.users.count_documents(
            {"library_id": lib["library_id"], "role": "STUDENT", "is_active": True}
        )
        lib["seat_count"] = await db.seats.count_documents({"library_id": lib["library_id"]})
        pending = await db.fees.find(
            {"library_id": lib["library_id"], "status": {"$in": ["PENDING", "PARTIAL"]}}, {"_id": 0, "amount": 1, "amount_paid": 1, "status": 1}
        ).to_list(5000)
        lib["dues_amount"] = round(sum(fee_due(f) for f in pending), 2)

    return {
        "libraries": libraries,
        "total_libraries": len(libraries),
        "suspended_libraries": len([l for l in libraries if l["status"] == "SUSPENDED"]),
        "total_students": await db.users.count_documents({"role": "STUDENT"}),
        "suspended_students": await db.users.count_documents({"role": "STUDENT", "status": "SUSPENDED"}),
    }


@router.get("/logins")
async def login_activity(role: str | None = None, limit: int = 200, admin: dict = Depends(get_super_admin)):
    db = get_db()
    query = {"role": role} if role else {"role": {"$in": ["ADMIN", "STAFF", "STUDENT"]}}
    events = await db.login_events.find(query, {"_id": 0}).sort("at", -1).to_list(min(max(limit, 1), 1000))
    libs = {lib["library_id"]: lib for lib in await db.libraries.find({}, {"_id": 0, "library_id": 1, "name": 1, "code": 1}).to_list(1000)}
    ids = list({e["user_id"] for e in events})
    phones = {u["user_id"]: u.get("phone") for u in await db.users.find({"user_id": {"$in": ids}}, {"_id": 0, "user_id": 1, "phone": 1}).to_list(len(ids) or 1)}
    for e in events:
        e["phone"] = phones.get(e["user_id"]) or e.get("phone")
        lib = libs.get(e.get("library_id")) or {}
        e["library_name"] = lib.get("name")
        e["library_code"] = lib.get("code")
    return events



@router.get("/students")
async def all_students(admin: dict = Depends(get_super_admin)):
    db = get_db()
    students = await db.users.find(
        {"role": "STUDENT"}, {"_id": 0, "hashed_password": 0}
    ).sort("created_at", -1).to_list(2000)
    libs = {l["library_id"]: l["name"] for l in await db.libraries.find({}, {"_id": 0}).to_list(500)}
    for s in students:
        s["library_name"] = libs.get(s.get("library_id"), "—")
    return students


@router.post("/libraries/{library_id}/delete")
async def delete_library(library_id: str, data: DeleteConfirm, admin: dict = Depends(get_super_admin)):
    db = get_db()
    library = await db.libraries.find_one({"library_id": library_id}, {"_id": 0, "code": 1, "name": 1})
    if not library:
        raise HTTPException(status_code=404, detail="Library not found")
    if data.confirm.strip().upper() != library["code"].upper():
        raise HTTPException(status_code=400, detail="Type the library code exactly to confirm")
    counts = await purge_library(library_id)
    return {"deleted": True, "library": library["name"], "counts": counts}


@router.post("/students/{user_id}/delete")
async def delete_student(user_id: str, data: DeleteConfirm, admin: dict = Depends(get_super_admin)):
    db = get_db()
    student = await db.users.find_one({"user_id": user_id, "role": "STUDENT"}, {"_id": 0, "email": 1, "name": 1})
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    if data.confirm.strip().upper() != "DELETE":
        raise HTTPException(status_code=400, detail="Type DELETE to confirm")
    counts = await purge_student(user_id)
    return {"deleted": True, "student": student["name"], "counts": counts}


@router.post("/libraries/{library_id}/{action}")
async def set_library_status(library_id: str, action: str, admin: dict = Depends(get_super_admin)):
    if action not in ("suspend", "activate"):
        raise HTTPException(status_code=400, detail="Invalid action")

    db = get_db()
    library = await db.libraries.find_one({"library_id": library_id})
    if not library:
        raise HTTPException(status_code=404, detail="Library not found")

    status = "SUSPENDED" if action == "suspend" else "ACTIVE"
    await db.libraries.update_one(
        {"library_id": library_id},
        {"$set": {"status": status, "status_changed_at": datetime.now(timezone.utc).isoformat()}},
    )
    await _notify(
        db, library["owner_user_id"],
        "Account suspended" if status == "SUSPENDED" else "Account reactivated",
        "Your library console is locked. Please pay to activate your account."
        if status == "SUSPENDED" else "Your library console is active again. Welcome back.",
    )
    return {"library_id": library_id, "status": status}


@router.post("/users/{user_id}/reset-password")
async def reset_user_password(user_id: str, req: ResetPasswordRequest, admin: dict = Depends(get_super_admin)):
    """Super admin sets a new login password for any library owner, staff or student."""
    if not req.new_password or len(req.new_password) < 4:
        raise HTTPException(status_code=400, detail="Password must be at least 4 characters")

    db = get_db()
    target = await db.users.find_one({"user_id": user_id})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    if target.get("role") == "SUPER_ADMIN":
        raise HTTPException(status_code=403, detail="Cannot reset another platform admin's password here")

    await db.users.update_one(
        {"user_id": user_id},
        {"$set": {"hashed_password": pwd_context.hash(req.new_password)}},
    )
    # Invalidate all active sessions for this user so the old password can't linger.
    await db.user_sessions.delete_many({"user_id": user_id})

    await _notify(
        db, user_id,
        "Login password updated",
        "Your login password was reset by the platform administrator. Please sign in with your new password.",
    )
    return {"user_id": user_id, "email": target.get("email"), "message": "Password updated"}


@router.post("/users/{user_id}/{action}")
async def set_user_status(user_id: str, action: str, admin: dict = Depends(get_super_admin)):
    if action not in ("suspend", "activate"):
        raise HTTPException(status_code=400, detail="Invalid action")

    db = get_db()
    target = await db.users.find_one({"user_id": user_id})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    status = "SUSPENDED" if action == "suspend" else "ACTIVE"
    await db.users.update_one({"user_id": user_id}, {"$set": {"status": status}})
    await _notify(
        db, user_id,
        "Membership suspended" if status == "SUSPENDED" else "Membership reactivated",
        "Attendance and borrowing are paused. Please contact the library desk."
        if status == "SUSPENDED" else "Your membership is active again.",
    )
    return {"user_id": user_id, "status": status}



# ============ LIBRARY DETAIL (VIEW + EDIT) ============
@router.get("/libraries/{library_id}/detail")
async def library_detail(library_id: str, admin: dict = Depends(get_super_admin)):
    db = get_db()
    library = await db.libraries.find_one({"library_id": library_id}, {"_id": 0})
    if not library:
        raise HTTPException(status_code=404, detail="Library not found")
    owner = await db.users.find_one(
        {"user_id": library["owner_user_id"]}, {"_id": 0, "hashed_password": 0}
    )
    library["owner"] = owner
    library["student_count"] = await db.users.count_documents(
        {"library_id": library_id, "role": "STUDENT", "is_active": True}
    )
    library["seat_count"] = await db.seats.count_documents({"library_id": library_id})
    return library


@router.put("/libraries/{library_id}/details")
async def update_library_details(library_id: str, data: LibraryDetailsUpdate, admin: dict = Depends(get_super_admin)):
    db = get_db()
    update_doc = {k: v for k, v in data.model_dump().items() if v is not None}
    if not update_doc:
        raise HTTPException(status_code=400, detail="No fields to update")
    res = await db.libraries.update_one({"library_id": library_id}, {"$set": update_doc})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Library not found")
    return await db.libraries.find_one({"library_id": library_id}, {"_id": 0})


# ============ STUDENT DETAIL (VIEW + EDIT) ============
@router.get("/students/{user_id}/detail")
async def platform_student_detail(user_id: str, admin: dict = Depends(get_super_admin)):
    db = get_db()
    student = await db.users.find_one(
        {"user_id": user_id, "role": "STUDENT"}, {"_id": 0, "hashed_password": 0}
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    library = await db.libraries.find_one({"library_id": student.get("library_id")}, {"_id": 0})
    fees = await db.fees.find({"user_id": user_id}, {"_id": 0}).sort("month", -1).to_list(200)
    seat = await db.seats.find_one({"assigned_user_id": user_id}, {"_id": 0})
    complaints = await db.complaints.find({"student_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(50)

    return {
        "student": student,
        "library_name": (library or {}).get("name", "—"),
        "seat": seat,
        "fees": [fee_view(f) for f in fees],
        "total_paid": round(sum(fee_paid(f) for f in fees), 2),
        "total_pending": round(sum(fee_due(f) for f in fees), 2),
        "complaints": complaints,
        "attendance_days": await db.attendance.count_documents({"user_id": user_id}),
    }


@router.put("/students/{user_id}/details")
async def update_student_details(user_id: str, data: StudentDetailsUpdate, admin: dict = Depends(get_super_admin)):
    db = get_db()
    student = await db.users.find_one({"user_id": user_id, "role": "STUDENT"})
    if not student:
        raise HTTPException(404, "Student not found")
    update_doc = {k: v for k, v in data.model_dump().items() if v is not None}
    if not update_doc:
        raise HTTPException(status_code=400, detail="No fields to update")
    if "phone" in update_doc:
        update_doc["phone"] = require_phone(update_doc["phone"])
    fee_changed = "monthly_fee" in update_doc and data.monthly_fee != student.get("monthly_fee")
    if fee_changed:
        if (student.get("fee_plan") or {}).get("type") == "EMI":
            raise HTTPException(400, "This student has a fixed owner-set EMI plan")
        update_doc["fee_plan"] = {"type": "MONTHLY", "monthly_fee": data.monthly_fee, "set_by": admin["user_id"]}
        await update_unpaid_monthly_fees(db, student, data.monthly_fee)
    res = await db.users.update_one(
        {"user_id": user_id, "role": "STUDENT"}, {"$set": update_doc}
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Student not found")
    if fee_changed and student.get("approval_status") == "APPROVED" and student.get("is_active"):
        student.update(update_doc)
        today = fee_today().isoformat()
        await ensure_student_fees(db, student, month=today[:7], due_date=today)
    return await db.users.find_one({"user_id": user_id}, {"_id": 0, "hashed_password": 0})
