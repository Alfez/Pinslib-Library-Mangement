from fastapi import APIRouter, HTTPException, Depends
from typing import Optional
from datetime import datetime, timezone
import calendar
import uuid
from pydantic import BaseModel
from passlib.context import CryptContext
from core.database import get_db
from core.auth import get_current_admin, get_admin_or_manager, get_current_staff, get_current_user
from models.staff import Staff, StaffAttendance
from models.notification import Notification

router = APIRouter(redirect_slashes=False)
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


class StaffCreate(BaseModel):
    name: str
    phone: Optional[str] = None
    email: str
    password: str
    role: str = "Staff"
    wage: Optional[float] = None


class StaffUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None
    role: Optional[str] = None
    wage: Optional[float] = None
    is_active: Optional[bool] = None


class ScanRequest(BaseModel):
    code: str


class LeaveRequest(BaseModel):
    from_date: str
    to_date: str
    reason: Optional[str] = ""


class LeaveDecide(BaseModel):
    note: Optional[str] = ""


def _today() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


async def _log_activity(db, staff: dict, action: str, meta: Optional[dict] = None):
    doc = {
        "activity_id": f"act_{uuid.uuid4().hex[:12]}",
        "staff_id": staff["staff_id"],
        "library_id": staff["library_id"],
        "staff_name": staff.get("name"),
        "staff_role": staff.get("role"),
        "action": action,
        "meta": meta or {},
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.staff_activities.insert_one(doc)


async def _notify(db, user_id: Optional[str], title: str, message: str, ref_id: Optional[str] = None):
    if not user_id:
        return
    notif = Notification(user_id=user_id, title=title, message=message, type="INFO", ref_id=ref_id)
    d = notif.model_dump()
    d["created_at"] = d["created_at"].isoformat()
    await db.notifications.insert_one(d)


@router.get("")
async def list_staff(admin: dict = Depends(get_admin_or_manager)):
    db = get_db()
    rows = await db.staff.find(
        {"library_id": admin.get("library_id")}, {"_id": 0}
    ).sort("created_at", -1).to_list(500)
    today = _today()
    for row in rows:
        rec = await db.staff_attendance.find_one(
            {"staff_id": row["staff_id"], "date": today}, {"_id": 0}
        )
        row["today"] = rec
    return rows


@router.post("")
async def add_staff(data: StaffCreate, admin: dict = Depends(get_current_admin)):
    """Only the library owner can create staff (with login credentials)."""
    if admin.get("role") != "ADMIN":
        raise HTTPException(status_code=403, detail="Only the library owner can add staff")
    db = get_db()
    email = data.email.strip().lower()
    if not email or not data.password:
        raise HTTPException(status_code=400, detail="Email and password are required")
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="This email is already registered")

    user_id = f"user_{uuid.uuid4().hex[:12]}"
    user_doc = {
        "user_id": user_id,
        "email": email,
        "name": data.name,
        "role": "STAFF",
        "phone": data.phone,
        "library_id": admin.get("library_id"),
        "hashed_password": pwd_context.hash(data.password),
        "is_active": True,
        "approval_status": "APPROVED",
        "status": "ACTIVE",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)

    staff = Staff(
        library_id=admin.get("library_id"),
        name=data.name, phone=data.phone, email=email,
        user_id=user_id, role=data.role, wage=data.wage,
    )
    doc = staff.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.staff.insert_one(doc)
    doc.pop("_id", None)
    await _log_activity(db, doc, "STAFF_ADDED", {"by": admin["user_id"], "role": data.role})
    return doc


@router.get("/leaves/mine")
async def my_leaves(user: dict = Depends(get_current_staff)):
    db = get_db()
    staff = user["staff"]
    rows = await db.staff_leaves.find(
        {"staff_id": staff["staff_id"]}, {"_id": 0}
    ).sort("created_at", -1).to_list(200)
    return rows


@router.post("/leaves/mine")
async def apply_leave(req: LeaveRequest, user: dict = Depends(get_current_staff)):
    db = get_db()
    staff = user["staff"]
    if req.to_date < req.from_date:
        raise HTTPException(status_code=400, detail="End date cannot be before the start date")
    doc = {
        "leave_id": f"sleave_{uuid.uuid4().hex[:12]}",
        "staff_id": staff["staff_id"],
        "library_id": staff["library_id"],
        "staff_name": staff.get("name"),
        "from_date": req.from_date,
        "to_date": req.to_date,
        "reason": (req.reason or "").strip(),
        "status": "PENDING",
        "decided_by": None,
        "decided_at": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.staff_leaves.insert_one(doc)
    await _log_activity(db, staff, "LEAVE_REQUESTED",
                        {"from": req.from_date, "to": req.to_date, "reason": doc["reason"]})
    library = await db.libraries.find_one({"library_id": staff["library_id"]})
    if library:
        await _notify(db, library["owner_user_id"], "Staff leave request",
                      f"{staff.get('name')} requested leave {req.from_date} → {req.to_date}",
                      doc["leave_id"])
    doc.pop("_id", None)
    return doc


@router.get("/leaves")
async def all_leaves(admin: dict = Depends(get_admin_or_manager)):
    db = get_db()
    rows = await db.staff_leaves.find(
        {"library_id": admin.get("library_id")}, {"_id": 0}
    ).sort("created_at", -1).to_list(500)
    return rows


@router.post("/leaves/{leave_id}/{action}")
async def decide_leave(leave_id: str, action: str, req: LeaveDecide,
                      admin: dict = Depends(get_admin_or_manager)):
    if action not in ("approve", "reject"):
        raise HTTPException(status_code=400, detail="Invalid action")
    db = get_db()
    leave = await db.staff_leaves.find_one(
        {"leave_id": leave_id, "library_id": admin.get("library_id")}
    )
    if not leave:
        raise HTTPException(status_code=404, detail="Leave not found")
    if leave.get("status") != "PENDING":
        raise HTTPException(status_code=400, detail="Leave already decided")

    new_status = "APPROVED" if action == "approve" else "REJECTED"
    now = datetime.now(timezone.utc).isoformat()
    await db.staff_leaves.update_one(
        {"leave_id": leave_id},
        {"$set": {"status": new_status, "decided_by": admin["user_id"],
                   "decided_at": now, "decision_note": (req.note or "").strip()}},
    )
    staff = await db.staff.find_one({"staff_id": leave["staff_id"]})
    if staff:
        await _log_activity(db, staff, f"LEAVE_{new_status}",
                            {"leave_id": leave_id, "by": admin["user_id"],
                             "from": leave["from_date"], "to": leave["to_date"]})
        if staff.get("user_id"):
            await _notify(db, staff["user_id"],
                          f"Leave {new_status.lower()}",
                          f"{leave['from_date']} → {leave['to_date']}: {new_status}",
                          leave_id)
    return {"leave_id": leave_id, "status": new_status}


@router.get("/activities")
async def list_activities(
    staff_id: Optional[str] = None, limit: int = 200,
    admin: dict = Depends(get_admin_or_manager),
):
    db = get_db()
    q = {"library_id": admin.get("library_id")}
    if staff_id:
        q["staff_id"] = staff_id
    rows = await db.staff_activities.find(q, {"_id": 0}).sort("created_at", -1).to_list(min(limit, 500))
    return rows


# ---- Staff self endpoints (must come before /{staff_id}) ----
@router.get("/me/profile")
async def staff_me(user: dict = Depends(get_current_staff)):
    db = get_db()
    staff = user["staff"]
    library = await db.libraries.find_one({"library_id": staff["library_id"]}, {"_id": 0})
    today = _today()
    today_rec = await db.staff_attendance.find_one(
        {"staff_id": staff["staff_id"], "date": today}, {"_id": 0}
    )
    return {"staff": {k: v for k, v in staff.items() if k != "_id"},
            "library": library, "today": today_rec,
            "is_manager": (staff.get("role") or "").lower() == "manager"}


@router.post("/me/check-in")
async def staff_self_check_in(user: dict = Depends(get_current_staff)):
    db = get_db()
    return await _mark_staff_attendance(db, user["staff"], "SELF")


@router.post("/me/check-out")
async def staff_self_check_out(user: dict = Depends(get_current_staff)):
    db = get_db()
    today = _today()
    rec = await db.staff_attendance.find_one({"staff_id": user["staff"]["staff_id"], "date": today})
    if not rec:
        raise HTTPException(status_code=400, detail="You have not checked in today")
    if rec.get("status") == "CHECKED_OUT":
        raise HTTPException(status_code=400, detail="Already checked out")
    now = datetime.now(timezone.utc).isoformat()
    await db.staff_attendance.update_one(
        {"attendance_id": rec["attendance_id"]},
        {"$set": {"check_out_time": now, "status": "CHECKED_OUT"}},
    )
    await _log_activity(db, user["staff"], "CHECK_OUT", {"method": "SELF", "time": now})
    return {"message": "Checked out"}


@router.get("/me/log")
async def staff_self_log(month: Optional[str] = None, user: dict = Depends(get_current_staff)):
    db = get_db()
    staff_id = user["staff"]["staff_id"]
    month = month or datetime.now(timezone.utc).strftime("%Y-%m")
    records = await db.staff_attendance.find(
        {"staff_id": staff_id, "date": {"$regex": f"^{month}"}}, {"_id": 0}
    ).sort("date", 1).to_list(40)
    year, mon = int(month[:4]), int(month[5:7])
    days_in_month = calendar.monthrange(year, mon)[1]
    present_days = sum(1 for r in records if r.get("status") in ("PRESENT", "CHECKED_OUT"))
    absent_days = sum(1 for r in records if r.get("status") == "ABSENT")
    return {
        "month": month, "days_in_month": days_in_month, "records": records,
        "summary": {"present": present_days, "absent": absent_days, "days_in_month": days_in_month},
    }


@router.get("/{staff_id}")
async def get_staff(staff_id: str, admin: dict = Depends(get_admin_or_manager)):
    db = get_db()
    row = await db.staff.find_one(
        {"staff_id": staff_id, "library_id": admin.get("library_id")}, {"_id": 0}
    )
    if not row:
        raise HTTPException(status_code=404, detail="Staff not found")
    return row


@router.put("/{staff_id}")
async def update_staff(staff_id: str, data: StaffUpdate, admin: dict = Depends(get_admin_or_manager)):
    db = get_db()
    staff = await db.staff.find_one(
        {"staff_id": staff_id, "library_id": admin.get("library_id")}
    )
    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")

    update = {k: v for k, v in data.model_dump(exclude_none=True).items()}
    password = update.pop("password", None)

    # only owner can change role/is_active
    if admin.get("role") != "ADMIN":
        update.pop("role", None)
        update.pop("is_active", None)

    if update:
        await db.staff.update_one(
            {"staff_id": staff_id, "library_id": admin.get("library_id")}, {"$set": update}
        )
    # sync linked user
    if staff.get("user_id"):
        user_update = {}
        for k in ("name", "phone", "email"):
            if k in update:
                user_update[k] = update[k]
        if update.get("is_active") is False:
            user_update["status"] = "SUSPENDED"
        if update.get("is_active") is True:
            user_update["status"] = "ACTIVE"
        if password:
            user_update["hashed_password"] = pwd_context.hash(password)
        if user_update:
            await db.users.update_one({"user_id": staff["user_id"]}, {"$set": user_update})

    await _log_activity(db, staff, "STAFF_UPDATED", {"by": admin["user_id"], "fields": list(update.keys())})
    return {"message": "Staff updated"}


@router.delete("/{staff_id}")
async def delete_staff(staff_id: str, admin: dict = Depends(get_current_admin)):
    if admin.get("role") != "ADMIN":
        raise HTTPException(status_code=403, detail="Only the library owner can remove staff")
    db = get_db()
    staff = await db.staff.find_one(
        {"staff_id": staff_id, "library_id": admin.get("library_id")}
    )
    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")
    await db.staff.delete_one({"staff_id": staff_id})
    await db.staff_attendance.delete_many({"staff_id": staff_id})
    if staff.get("user_id"):
        await db.users.delete_one({"user_id": staff["user_id"]})
        await db.user_sessions.delete_many({"user_id": staff["user_id"]})
    await _log_activity(db, staff, "STAFF_REMOVED", {"by": admin["user_id"]})
    return {"message": "Staff removed"}


async def _mark_staff_attendance(db, staff: dict, method: str) -> dict:
    today = _today()
    existing = await db.staff_attendance.find_one({"staff_id": staff["staff_id"], "date": today})
    now_iso = datetime.now(timezone.utc).isoformat()
    if existing:
        if existing.get("status") == "CHECKED_OUT":
            raise HTTPException(status_code=400, detail="Already checked out for today")
        await db.staff_attendance.update_one(
            {"attendance_id": existing["attendance_id"]},
            {"$set": {"check_out_time": now_iso, "status": "CHECKED_OUT"}},
        )
        updated = await db.staff_attendance.find_one(
            {"attendance_id": existing["attendance_id"]}, {"_id": 0}
        )
        await _log_activity(db, staff, "CHECK_OUT",
                            {"method": method, "time": now_iso, "check_in": existing.get("check_in_time")})
        return {"action": "CHECK_OUT", "record": updated}

    att = StaffAttendance(
        staff_id=staff["staff_id"], library_id=staff["library_id"],
        date=today, check_in_time=now_iso, method=method, status="PRESENT",
    )
    doc = att.model_dump()
    await db.staff_attendance.insert_one(doc)
    doc.pop("_id", None)
    await _log_activity(db, staff, "CHECK_IN", {"method": method, "time": now_iso})
    return {"action": "CHECK_IN", "record": doc}


@router.post("/{staff_id}/check-in")
async def owner_check_in(staff_id: str, admin: dict = Depends(get_admin_or_manager)):
    db = get_db()
    staff = await db.staff.find_one(
        {"staff_id": staff_id, "library_id": admin.get("library_id")}
    )
    if not staff or not staff.get("is_active", True):
        raise HTTPException(status_code=404, detail="Staff not found")
    return await _mark_staff_attendance(db, staff, "MANUAL")


@router.post("/{staff_id}/check-out")
async def owner_check_out(staff_id: str, admin: dict = Depends(get_admin_or_manager)):
    db = get_db()
    today = _today()
    rec = await db.staff_attendance.find_one({"staff_id": staff_id, "date": today})
    if not rec:
        raise HTTPException(status_code=400, detail="Staff has not checked in today")
    if rec.get("status") == "CHECKED_OUT":
        raise HTTPException(status_code=400, detail="Already checked out")
    now = datetime.now(timezone.utc).isoformat()
    await db.staff_attendance.update_one(
        {"attendance_id": rec["attendance_id"]},
        {"$set": {"check_out_time": now, "status": "CHECKED_OUT"}},
    )
    staff = await db.staff.find_one({"staff_id": staff_id})
    if staff:
        await _log_activity(db, staff, "CHECK_OUT",
                            {"method": "MANUAL", "time": now, "by": admin["user_id"]})
    return {"message": "Checked out"}


@router.post("/{staff_id}/mark-absent")
async def mark_absent(staff_id: str, admin: dict = Depends(get_admin_or_manager)):
    db = get_db()
    staff = await db.staff.find_one(
        {"staff_id": staff_id, "library_id": admin.get("library_id")}
    )
    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")
    today = _today()
    existing = await db.staff_attendance.find_one({"staff_id": staff_id, "date": today})
    if existing:
        await db.staff_attendance.update_one(
            {"attendance_id": existing["attendance_id"]},
            {"$set": {"status": "ABSENT", "check_out_time": None}},
        )
    else:
        att = StaffAttendance(
            staff_id=staff_id, library_id=admin.get("library_id"),
            date=today, check_in_time=datetime.now(timezone.utc).isoformat(),
            method="MANUAL", status="ABSENT",
        )
        await db.staff_attendance.insert_one(att.model_dump())
    await _log_activity(db, staff, "MARKED_ABSENT", {"by": admin["user_id"]})
    return {"message": f"{staff.get('name')} marked absent"}


@router.get("/attendance/today")
async def staff_day_register(admin: dict = Depends(get_admin_or_manager)):
    db = get_db()
    lib = admin.get("library_id")
    today = _today()
    staff = await db.staff.find(
        {"library_id": lib, "is_active": True}, {"_id": 0}
    ).sort("name", 1).to_list(500)
    records = {
        r["staff_id"]: r
        for r in await db.staff_attendance.find(
            {"library_id": lib, "date": today}, {"_id": 0}
        ).to_list(500)
    }
    rows = []
    for s in staff:
        rec = records.get(s["staff_id"])
        rows.append({
            **s,
            "status": rec.get("status") if rec else "NOT_MARKED",
            "check_in_time": rec.get("check_in_time") if rec else None,
            "check_out_time": rec.get("check_out_time") if rec else None,
            "method": rec.get("method") if rec else None,
            "attendance_id": rec.get("attendance_id") if rec else None,
        })
    counts = {
        "total": len(rows),
        "present": sum(1 for r in rows if r["status"] == "PRESENT"),
        "checked_out": sum(1 for r in rows if r["status"] == "CHECKED_OUT"),
        "absent": sum(1 for r in rows if r["status"] == "ABSENT"),
        "not_marked": sum(1 for r in rows if r["status"] == "NOT_MARKED"),
    }
    return {"date": today, "counts": counts, "staff": rows}


@router.get("/{staff_id}/log")
async def staff_log(
    staff_id: str, month: Optional[str] = None,
    admin: dict = Depends(get_admin_or_manager),
):
    db = get_db()
    staff = await db.staff.find_one(
        {"staff_id": staff_id, "library_id": admin.get("library_id")}, {"_id": 0}
    )
    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")

    month = month or datetime.now(timezone.utc).strftime("%Y-%m")
    records = await db.staff_attendance.find(
        {"staff_id": staff_id, "date": {"$regex": f"^{month}"}}, {"_id": 0}
    ).sort("date", 1).to_list(40)

    year, mon = int(month[:4]), int(month[5:7])
    days_in_month = calendar.monthrange(year, mon)[1]
    by_date = {r["date"]: r for r in records}

    present_days = sum(1 for r in records if r.get("status") in ("PRESENT", "CHECKED_OUT"))
    absent_days = sum(1 for r in records if r.get("status") == "ABSENT")
    summary = {"present": present_days, "absent": absent_days, "days_in_month": days_in_month}

    wage = float(staff.get("wage") or 0)
    per_day_rate = round(wage / days_in_month, 2) if wage > 0 else 0.0
    deduction = round(per_day_rate * absent_days, 2)
    net_pay = round(max(wage - deduction, 0), 2)
    payslip_no = f"PSL-{month.replace('-', '')}-{staff_id[-6:].upper()}"
    library = await db.libraries.find_one({"library_id": staff["library_id"]}, {"_id": 0})
    payroll = {
        "payslip_number": payslip_no, "month": month,
        "month_label": datetime(year, mon, 1).strftime("%B %Y"),
        "days_in_month": days_in_month, "present_days": present_days,
        "absent_days": absent_days, "gross_wage": round(wage, 2),
        "per_day_rate": per_day_rate, "deduction": deduction, "net_pay": net_pay,
        "library_name": (library or {}).get("name"),
        "library_code": (library or {}).get("code"),
        "library_phone": (library or {}).get("phone"),
        "library_city": (library or {}).get("city"),
        "library_logo_path": (library or {}).get("logo_path"),
    }
    return {
        "staff": staff, "month": month, "days_in_month": days_in_month,
        "records": records, "days": by_date, "summary": summary, "payroll": payroll,
    }


# ---- Public QR scan ----
@router.post("/scan")
async def staff_scan(req: ScanRequest):
    db = get_db()
    code = req.code.strip()
    if code.startswith("BIBLIO:STAFF:"):
        code = code.replace("BIBLIO:STAFF:", "", 1)
    staff = await db.staff.find_one({"staff_code": code})
    if not staff or not staff.get("is_active", True):
        raise HTTPException(status_code=404, detail="Invalid or inactive staff QR")
    library = await db.libraries.find_one({"library_id": staff["library_id"]}, {"_id": 0})
    if library and library.get("status") == "SUSPENDED":
        raise HTTPException(status_code=402, detail="Library is currently suspended")
    result = await _mark_staff_attendance(db, staff, "QR")
    result["staff_name"] = staff.get("name")
    result["staff_role"] = staff.get("role")
    result["library_name"] = library.get("name") if library else None
    return result


@router.get("/scan/{code}")
async def staff_scan_lookup(code: str):
    db = get_db()
    if code.startswith("BIBLIO:STAFF:"):
        code = code.replace("BIBLIO:STAFF:", "", 1)
    staff = await db.staff.find_one({"staff_code": code}, {"_id": 0})
    if not staff:
        return {"valid": False}
    library = await db.libraries.find_one({"library_id": staff["library_id"]}, {"_id": 0})
    today = _today()
    today_rec = await db.staff_attendance.find_one(
        {"staff_id": staff["staff_id"], "date": today}, {"_id": 0}
    )
    return {
        "valid": True, "staff_name": staff.get("name"),
        "staff_role": staff.get("role"),
        "library_name": library.get("name") if library else None,
        "today": today_rec,
    }
