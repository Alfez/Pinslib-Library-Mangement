from fastapi import APIRouter, HTTPException, Depends
from typing import Optional
from datetime import datetime, timezone, timedelta, date
from core.database import get_db
from core.auth import get_current_user, get_current_admin, get_active_student
from models.attendance import Attendance
from pydantic import BaseModel
import secrets
import uuid
import calendar
import re

router = APIRouter(redirect_slashes=False)

# India Standard Time (UTC+05:30, no DST) — no external tzdata required
IST = timezone(timedelta(hours=5, minutes=30))
_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_ISO_MONTH_RE = re.compile(r"^\d{4}-\d{2}$")


class CheckInRequest(BaseModel):
    method: str = "MANUAL"
    user_id: Optional[str] = None


class ScanRequest(BaseModel):
    payload: str


class MarkRequest(BaseModel):
    code: str


class ChangeSeatRequest(BaseModel):
    seat_id: str


class LeaveRequest(BaseModel):
    from_date: Optional[str] = None
    to_date: Optional[str] = None
    reason: str = ""


def _now_ist() -> datetime:
    return datetime.now(IST)


def _today() -> str:
    return _now_ist().strftime("%Y-%m-%d")


def _parse_iso_date(value: str, label: str = "Date") -> date:
    if not value or not _ISO_DATE_RE.match(value):
        raise HTTPException(status_code=400, detail=f"{label} must be in YYYY-MM-DD format")
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid {label.lower()}: {value}")


def _parse_iso_month(value: str) -> tuple[int, int]:
    if not value or not _ISO_MONTH_RE.match(value):
        raise HTTPException(status_code=400, detail="Month must be in YYYY-MM format")
    year, mon = int(value[:4]), int(value[5:7])
    if mon < 1 or mon > 12:
        raise HTTPException(status_code=400, detail=f"Invalid month: {value}")
    return year, mon


def _require_library_id(user: dict) -> str:
    library_id = user.get("library_id")
    if not library_id:
        raise HTTPException(status_code=400, detail="No library associated with this account")
    return library_id


async def _attendance_code(db, library_id: str) -> str:
    library = await db.libraries.find_one({"library_id": library_id})
    if not library:
        raise HTTPException(status_code=404, detail="Library not found")
    if not library.get("attendance_code"):
        code = secrets.token_urlsafe(9)
        await db.libraries.update_one(
            {"library_id": library_id},
            {"$set": {"attendance_code": code, "updated_at": datetime.now(timezone.utc).isoformat()}},
        )
        return code
    return library["attendance_code"]


async def _get_allotted_seat(db, student: dict) -> Optional[dict]:
    """Return the seat permanently allotted to this student by the library owner.

    Auto-allotment is disabled: if the owner has not allotted a seat yet,
    this returns None and leaves all vacant seats untouched.
    """
    library_id = student.get("library_id")
    if not library_id:
        return None
    return await db.seats.find_one(
        {"library_id": library_id, "assigned_user_id": student["user_id"]},
        {"_id": 0},
    )


async def _check_out(db, record: dict) -> dict:
    """Mark attendance CHECKED_OUT without releasing the student's permanent seat."""
    now = datetime.now(timezone.utc)
    await db.attendance.update_one(
        {"attendance_id": record["attendance_id"], "library_id": record.get("library_id")},
        {"$set": {"check_out_time": now.isoformat(), "status": "CHECKED_OUT"}},
    )
    updated = await db.attendance.find_one(
        {"attendance_id": record["attendance_id"], "library_id": record.get("library_id")},
        {"_id": 0},
    )
    return {
        "action": "CHECK_OUT",
        "record": updated,
        "seat_number": record.get("seat_number"),
        "seat_assigned": False,
        "seat_locked": bool(record.get("seat_id")),
    }


async def _mark_attendance(db, student: dict, method: str) -> dict:
    """First scan checks in using the student's permanent seat (no auto-allotment).
    Second scan checks out while keeping the allotted seat permanently locked.
    """
    date_str = _today()
    user_id = student["user_id"]
    library_id = student.get("library_id")

    existing = await db.attendance.find_one(
        {"user_id": user_id, "library_id": library_id, "date": date_str}
    )
    if existing:
        if existing.get("status") == "CHECKED_OUT":
            raise HTTPException(status_code=400, detail="You have already checked out for today")
        if existing.get("status") == "ABSENT":
            raise HTTPException(status_code=400, detail="The owner marked you absent today. Please visit the desk.")
        return await _check_out(db, existing)

    on_leave = await db.leaves.find_one(
        {
            "user_id": user_id,
            "library_id": library_id,
            "from_date": {"$lte": date_str},
            "to_date": {"$gte": date_str},
        }
    )
    if on_leave:
        raise HTTPException(status_code=400, detail="You are on leave today. Cancel your leave to mark attendance.")

    # Use only the owner-allotted permanent seat — never auto-assign a vacant seat
    seat = await _get_allotted_seat(db, student)

    att = Attendance(user_id=user_id, date=date_str, method=method)
    doc = att.model_dump()
    doc["check_in_time"] = doc["check_in_time"].isoformat()
    doc["library_id"] = library_id
    doc["seat_id"] = seat["seat_id"] if seat else None
    doc["seat_number"] = seat["seat_number"] if seat else None

    await db.attendance.insert_one(doc)
    doc.pop("_id", None)
    return {
        "action": "CHECK_IN",
        "record": doc,
        "seat_number": doc.get("seat_number"),
        "seat_assigned": seat is not None,
        "seat_locked": seat is not None,
    }


@router.post("/check-in")
async def check_in(req: CheckInRequest, user: dict = Depends(get_active_student)):
    db = get_db()
    target = user
    if req.user_id and user.get("role") == "ADMIN":
        lib = _require_library_id(user)
        target = await db.users.find_one({"user_id": req.user_id, "library_id": lib})
        if not target:
            raise HTTPException(status_code=404, detail="Student not found")

    result = await _mark_attendance(db, target, req.method)
    return result["record"] | {"seat_number": result.get("seat_number")}


@router.get("/library-qr")
async def get_library_qr(admin: dict = Depends(get_current_admin)):
    """Permanent entrance code for this library. Print once, paste at the door."""
    db = get_db()
    return {"code": await _attendance_code(db, _require_library_id(admin))}


@router.post("/library-qr/regenerate")
async def regenerate_library_qr(admin: dict = Depends(get_current_admin)):
    db = get_db()
    lib = _require_library_id(admin)
    code = secrets.token_urlsafe(9)
    res = await db.libraries.update_one(
        {"library_id": lib},
        {"$set": {"attendance_code": code, "updated_at": datetime.now(timezone.utc).isoformat()}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Library not found")
    return {"code": code}


@router.get("/verify-code/{code}")
async def verify_code(code: str):
    """Public: confirms a scanned entrance code and returns the library it belongs to."""
    db = get_db()
    library = await db.libraries.find_one({"attendance_code": code}, {"_id": 0})
    if not library:
        return {"valid": False}
    return {
        "valid": True,
        "library_id": library["library_id"],
        "library_name": library["name"],
        "library_code": library["code"],
    }


@router.post("/mark")
async def mark_via_library_qr(req: MarkRequest, user: dict = Depends(get_active_student)):
    db = get_db()
    library = await db.libraries.find_one({"attendance_code": req.code})
    if not library:
        raise HTTPException(status_code=400, detail="This QR code is no longer valid")
    if library["library_id"] != user.get("library_id"):
        raise HTTPException(status_code=403, detail="This QR belongs to a different library")

    return await _mark_attendance(db, user, "QR")


@router.post("/desk-scan")
async def desk_scan(req: ScanRequest, admin: dict = Depends(get_current_admin)):
    """Admin scans a student's personal ID QR at the desk to check them in."""
    db = get_db()
    lib = _require_library_id(admin)
    if not req.payload.startswith("BIBLIO:STU:"):
        raise HTTPException(status_code=400, detail="This is not a valid student ID QR code")

    user_id = req.payload.replace("BIBLIO:STU:", "", 1)
    student = await db.users.find_one(
        {"user_id": user_id, "role": "STUDENT", "library_id": lib}
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found in your library")
    if student.get("approval_status") != "APPROVED":
        raise HTTPException(status_code=400, detail="Student is awaiting approval")
    if student.get("status") == "SUSPENDED":
        raise HTTPException(status_code=400, detail="This student is suspended by the platform")

    result = await _mark_attendance(db, student, "QR")
    result["student_name"] = student.get("name")
    result["student_number"] = student.get("student_number")
    return result


@router.post("/{attendance_id}/change-seat")
async def change_attendance_seat(
    attendance_id: str,
    req: ChangeSeatRequest,
    admin: dict = Depends(get_current_admin),
):
    """Owner-only: permanently move/allot a student's locked seat to a new seat."""
    db = get_db()
    lib = _require_library_id(admin)

    record = await db.attendance.find_one({"attendance_id": attendance_id, "library_id": lib})
    if not record:
        raise HTTPException(status_code=404, detail="Attendance record not found")

    new_seat = await db.seats.find_one({"seat_id": req.seat_id, "library_id": lib})
    if not new_seat:
        raise HTTPException(status_code=404, detail="Seat not found")

    student_id = record["user_id"]
    now_iso = datetime.now(timezone.utc).isoformat()

    # Atomically claim & permanently lock the new seat FIRST
    # so the student never loses their old seat if the new seat is taken.
    claim = await db.seats.update_one(
        {
            "seat_id": req.seat_id,
            "library_id": lib,
            "$or": [
                {"assigned_user_id": None},
                {"assigned_user_id": student_id},
            ],
        },
        {
            "$set": {
                "status": "OCCUPIED",
                "assigned_user_id": student_id,
                "is_permanent": True,
                "assigned_for_date": None,
                "updated_at": now_iso,
            }
        },
    )
    if claim.matched_count == 0:
        raise HTTPException(status_code=400, detail=f"Seat {new_seat['seat_number']} is already occupied")

    # Release any other seat(s) previously locked to this student in this library
    await db.seats.update_many(
        {"library_id": lib, "assigned_user_id": student_id, "seat_id": {"$ne": req.seat_id}},
        {
            "$set": {
                "status": "VACANT",
                "assigned_user_id": None,
                "is_permanent": False,
                "assigned_for_date": None,
                "updated_at": now_iso,
            }
        },
    )

    # Sync today's non-absent attendance record (keep historical/absent records intact)
    if record.get("date") == _today() and record.get("status") != "ABSENT":
        await db.attendance.update_one(
            {"attendance_id": attendance_id, "library_id": lib},
            {"$set": {"seat_id": req.seat_id, "seat_number": new_seat["seat_number"]}},
        )

    return {
        "message": f"Permanent seat updated to {new_seat['seat_number']}",
        "seat_number": new_seat["seat_number"],
        "is_permanent": True,
    }


@router.get("/calendar")
async def attendance_calendar(
    month: Optional[str] = None,
    user_id: Optional[str] = None,
    user: dict = Depends(get_current_user),
):
    """Month view of a student's attendance: present, checked-out, absent and leave days."""
    db = get_db()
    month = month or _today()[:7]
    year, mon = _parse_iso_month(month)

    target_id = user["user_id"]
    if user_id and user.get("role") == "ADMIN":
        lib = _require_library_id(user)
        student = await db.users.find_one(
            {"user_id": user_id, "role": "STUDENT", "library_id": lib}
        )
        if not student:
            raise HTTPException(status_code=404, detail="Student not found")
        target_id = user_id

    records = await db.attendance.find(
        {"user_id": target_id, "date": {"$regex": f"^{re.escape(month)}"}},
        {"_id": 0},
    ).to_list(40)
    leaves = await db.leaves.find({"user_id": target_id}, {"_id": 0}).to_list(200)

    days = {}
    for rec in records:
        days[rec["date"]] = {
            "status": rec.get("status", "PRESENT"),
            "check_in_time": rec.get("check_in_time"),
            "check_out_time": rec.get("check_out_time"),
            "seat_number": rec.get("seat_number"),
        }

    days_in_month = calendar.monthrange(year, mon)[1]
    for d in range(1, days_in_month + 1):
        date_str = f"{month}-{d:02d}"
        if date_str in days:
            continue
        leave = next((lv for lv in leaves if lv["from_date"] <= date_str <= lv["to_date"]), None)
        if leave:
            days[date_str] = {"status": "ON_LEAVE", "reason": leave.get("reason")}

    summary = {
        "present": sum(1 for v in days.values() if v["status"] in ("PRESENT", "CHECKED_OUT")),
        "absent": sum(1 for v in days.values() if v["status"] == "ABSENT"),
        "on_leave": sum(1 for v in days.values() if v["status"] == "ON_LEAVE"),
        "days_in_month": days_in_month,
    }
    return {"month": month, "days_in_month": days_in_month, "days": days, "summary": summary}


@router.get("/today")
async def get_today_attendance(admin: dict = Depends(get_current_admin)):
    db = get_db()
    lib = _require_library_id(admin)
    date_str = _today()
    records = await db.attendance.find(
        {"date": date_str, "library_id": lib}, {"_id": 0}
    ).sort("check_in_time", -1).to_list(1000)

    user_ids = list({rec["user_id"] for rec in records if rec.get("user_id")})
    users_by_id = {}
    if user_ids:
        users = await db.users.find(
            {"user_id": {"$in": user_ids}, "library_id": lib},
            {"_id": 0, "hashed_password": 0},
        ).to_list(len(user_ids))
        users_by_id = {u["user_id"]: u for u in users}

    for rec in records:
        u = users_by_id.get(rec["user_id"])
        if u:
            rec["user_name"] = u.get("name")
            rec["user_email"] = u.get("email")
            rec["student_number"] = u.get("student_number")
            rec["shift"] = u.get("shift")

    return records


@router.post("/check-out")
async def check_out_self(user: dict = Depends(get_active_student)):
    db = get_db()
    lib = user.get("library_id")
    record = await db.attendance.find_one(
        {"user_id": user["user_id"], "library_id": lib, "date": _today()}
    )
    if not record:
        raise HTTPException(status_code=400, detail="You have not checked in today")
    if record.get("status") == "ABSENT":
        raise HTTPException(status_code=400, detail="You are marked absent today and cannot check out")
    if record.get("status") == "CHECKED_OUT":
        raise HTTPException(status_code=400, detail="You have already checked out for today")
    result = await _check_out(db, record)
    return result["record"]


@router.post("/leave")
async def apply_leave(req: LeaveRequest, user: dict = Depends(get_current_user)):
    db = get_db()
    if user.get("role") != "STUDENT":
        raise HTTPException(status_code=403, detail="Only students can apply for leave")

    today = _today()
    from_date = req.from_date or today
    to_date = req.to_date or from_date
    _parse_iso_date(from_date, "Start date")
    _parse_iso_date(to_date, "End date")
    if to_date < from_date:
        raise HTTPException(status_code=400, detail="End date cannot be before the start date")

    lib = user.get("library_id")
    if from_date <= today <= to_date:
        attended = await db.attendance.find_one(
            {"user_id": user["user_id"], "library_id": lib, "date": today, "status": {"$ne": "ABSENT"}}
        )
        if attended:
            raise HTTPException(status_code=400, detail="You already marked attendance today")

    doc = {
        "leave_id": f"leave_{uuid.uuid4().hex[:12]}",
        "user_id": user["user_id"],
        "library_id": lib,
        "from_date": from_date,
        "to_date": to_date,
        "reason": req.reason.strip(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.leaves.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.get("/leave/my")
async def my_leaves(user: dict = Depends(get_current_user)):
    db = get_db()
    return await db.leaves.find(
        {"user_id": user["user_id"]}, {"_id": 0}
    ).sort("from_date", -1).to_list(100)


@router.delete("/leave/{leave_id}")
async def cancel_leave(leave_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    query = {"leave_id": leave_id}
    if user.get("role") == "STUDENT":
        query["user_id"] = user["user_id"]
    else:
        query["library_id"] = _require_library_id(user)
    res = await db.leaves.delete_one(query)
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Leave record not found")
    return {"message": "Leave cancelled"}


@router.get("/register")
async def day_register(admin: dict = Depends(get_current_admin)):
    """Owner day-register: every approved student with today's status and permanent seat."""
    db = get_db()
    lib = _require_library_id(admin)
    today = _today()

    students = await db.users.find(
        {"role": "STUDENT", "library_id": lib, "approval_status": "APPROVED", "is_active": True},
        {"_id": 0, "hashed_password": 0},
    ).sort("name", 1).to_list(2000)

    records = {
        r["user_id"]: r
        for r in await db.attendance.find({"library_id": lib, "date": today}, {"_id": 0}).to_list(2000)
    }
    leaves = {
        lv["user_id"]: lv
        for lv in await db.leaves.find(
            {"library_id": lib, "from_date": {"$lte": today}, "to_date": {"$gte": today}},
            {"_id": 0},
        ).to_list(2000)
    }
    permanent_seats = {
        st["assigned_user_id"]: st
        for st in await db.seats.find(
            {"library_id": lib, "assigned_user_id": {"$ne": None}},
            {"_id": 0},
        ).to_list(2000)
    }

    rows = []
    for s in students:
        rec = records.get(s["user_id"])
        leave = leaves.get(s["user_id"])
        perm_seat = permanent_seats.get(s["user_id"])
        if rec and rec.get("status") == "PRESENT":
            status = "PRESENT"
        elif rec and rec.get("status") == "CHECKED_OUT":
            status = "CHECKED_OUT"
        elif rec and rec.get("status") == "ABSENT":
            status = "ABSENT"
        elif leave:
            status = "ON_LEAVE"
        else:
            status = "NOT_MARKED"

        rows.append({
            "user_id": s["user_id"],
            "name": s.get("name"),
            "student_number": s.get("student_number"),
            "shift": s.get("shift"),
            "status": status,
            "attendance_id": rec.get("attendance_id") if rec else None,
            "seat_id": perm_seat.get("seat_id") if perm_seat else (rec.get("seat_id") if rec else None),
            "seat_number": perm_seat.get("seat_number") if perm_seat else (rec.get("seat_number") if rec else None),
            "seat_locked": perm_seat is not None,
            "check_in_time": rec.get("check_in_time") if rec else None,
            "check_out_time": rec.get("check_out_time") if rec else None,
            "method": rec.get("method") if rec else None,
            "leave": leave,
        })

    counts = {
        "total": len(rows),
        "present": sum(1 for r in rows if r["status"] == "PRESENT"),
        "checked_out": sum(1 for r in rows if r["status"] == "CHECKED_OUT"),
        "on_leave": sum(1 for r in rows if r["status"] == "ON_LEAVE"),
        "absent": sum(1 for r in rows if r["status"] == "ABSENT"),
        "not_marked": sum(1 for r in rows if r["status"] == "NOT_MARKED"),
    }
    return {"date": today, "counts": counts, "students": rows}


async def _trim_today_from_leaves(db, user_id: str, library_id: str, today: str):
    """Remove only today from overlapping leave ranges without deleting future/past leave days."""
    today_dt = date.fromisoformat(today)
    yesterday = (today_dt - timedelta(days=1)).isoformat()
    tomorrow = (today_dt + timedelta(days=1)).isoformat()

    overlapping = await db.leaves.find(
        {
            "user_id": user_id,
            "library_id": library_id,
            "from_date": {"$lte": today},
            "to_date": {"$gte": today},
        }
    ).to_list(100)

    for lv in overlapping:
        f_date, t_date = lv["from_date"], lv["to_date"]
        if f_date == today and t_date == today:
            await db.leaves.delete_one({"leave_id": lv["leave_id"], "library_id": library_id})
        elif f_date == today:
            await db.leaves.update_one(
                {"leave_id": lv["leave_id"], "library_id": library_id},
                {"$set": {"from_date": tomorrow}},
            )
        elif t_date == today:
            await db.leaves.update_one(
                {"leave_id": lv["leave_id"], "library_id": library_id},
                {"$set": {"to_date": yesterday}},
            )
        else:
            await db.leaves.update_one(
                {"leave_id": lv["leave_id"], "library_id": library_id},
                {"$set": {"to_date": yesterday}},
            )
            await db.leaves.insert_one({
                "leave_id": f"leave_{uuid.uuid4().hex[:12]}",
                "user_id": user_id,
                "library_id": library_id,
                "from_date": tomorrow,
                "to_date": t_date,
                "reason": lv.get("reason", ""),
                "created_at": datetime.now(timezone.utc).isoformat(),
            })


@router.post("/mark-present/{user_id}")
async def owner_mark_present(user_id: str, admin: dict = Depends(get_current_admin)):
    db = get_db()
    lib = _require_library_id(admin)
    student = await db.users.find_one({"user_id": user_id, "role": "STUDENT", "library_id": lib})
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    if not student.get("is_active", True) or student.get("approval_status") != "APPROVED":
        raise HTTPException(status_code=400, detail="Only active, approved students can be marked present")

    today = _today()
    await _trim_today_from_leaves(db, user_id, lib, today)

    existing = await db.attendance.find_one({"user_id": user_id, "library_id": lib, "date": today})
    if existing and existing.get("status") in ("PRESENT", "CHECKED_OUT"):
        raise HTTPException(status_code=400, detail="This student is already marked for today")
    if existing:
        await db.attendance.delete_one({"attendance_id": existing["attendance_id"], "library_id": lib})

    result = await _mark_attendance(db, student, "MANUAL")
    return {"message": f"{student.get('name')} marked present", "seat_number": result.get("seat_number")}


@router.post("/mark-absent/{user_id}")
async def owner_mark_absent(user_id: str, admin: dict = Depends(get_current_admin)):
    """Mark a student absent today without releasing their permanently allotted seat."""
    db = get_db()
    lib = _require_library_id(admin)
    student = await db.users.find_one({"user_id": user_id, "role": "STUDENT", "library_id": lib})
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    today = _today()
    existing = await db.attendance.find_one({"user_id": user_id, "library_id": lib, "date": today})
    if existing:
        await db.attendance.update_one(
            {"attendance_id": existing["attendance_id"], "library_id": lib},
            {"$set": {"status": "ABSENT", "seat_id": None, "seat_number": None,
                      "check_out_time": None, "method": "MANUAL"}},
        )
    else:
        att = Attendance(user_id=user_id, date=today, method="MANUAL", status="ABSENT")
        doc = att.model_dump()
        doc["check_in_time"] = doc["check_in_time"].isoformat()
        doc["library_id"] = lib
        doc["seat_id"] = None
        doc["seat_number"] = None
        await db.attendance.insert_one(doc)

    return {"message": f"{student.get('name')} marked absent"}


@router.post("/mark-leave/{user_id}")
async def owner_mark_leave(user_id: str, req: LeaveRequest, admin: dict = Depends(get_current_admin)):
    """Mark a student on leave without releasing their permanently allotted seat."""
    db = get_db()
    lib = _require_library_id(admin)
    student = await db.users.find_one({"user_id": user_id, "role": "STUDENT", "library_id": lib})
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    today = _today()
    from_date = req.from_date or today
    to_date = req.to_date or from_date
    _parse_iso_date(from_date, "Start date")
    _parse_iso_date(to_date, "End date")
    if to_date < from_date:
        raise HTTPException(status_code=400, detail="End date cannot be before the start date")

    if from_date <= today <= to_date:
        existing = await db.attendance.find_one({"user_id": user_id, "library_id": lib, "date": today})
        if existing:
            await db.attendance.delete_one({"attendance_id": existing["attendance_id"], "library_id": lib})

    doc = {
        "leave_id": f"leave_{uuid.uuid4().hex[:12]}",
        "user_id": user_id,
        "library_id": lib,
        "from_date": from_date,
        "to_date": to_date,
        "reason": req.reason.strip() or "Marked by owner",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.leaves.insert_one(doc)
    doc.pop("_id", None)
    return {"message": f"{student.get('name')} marked on leave"}


@router.post("/check-out/{attendance_id}")
async def owner_check_out(attendance_id: str, admin: dict = Depends(get_current_admin)):
    db = get_db()
    lib = _require_library_id(admin)
    record = await db.attendance.find_one({"attendance_id": attendance_id, "library_id": lib})
    if not record:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    if record.get("status") == "ABSENT":
        raise HTTPException(status_code=400, detail="Cannot check out an absent record")
    if record.get("status") == "CHECKED_OUT":
        raise HTTPException(status_code=400, detail="Already checked out")
    await _check_out(db, record)
    return {"message": "Checked out"}