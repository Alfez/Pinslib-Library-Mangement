from fastapi import APIRouter, Depends
from datetime import datetime, timezone
from core.database import get_db
from core.student_fees import fee_due, fee_paid, fee_view
from core.auth import get_current_user, get_current_admin

router = APIRouter(redirect_slashes=False)


@router.get("/admin-stats")
async def admin_stats(admin: dict = Depends(get_current_admin)):
    db = get_db()
    lib = admin.get("library_id")
    now = datetime.now(timezone.utc)
    today = now.strftime("%Y-%m-%d")
    month = now.strftime("%Y-%m")

    total_students = await db.users.count_documents(
        {"role": "STUDENT", "is_active": True, "approval_status": "APPROVED", "library_id": lib}
    )
    new_this_month = await db.users.count_documents(
        {"role": "STUDENT", "library_id": lib, "created_at": {"$regex": f"^{month}"}}
    )

    total_seats = await db.seats.count_documents({"library_id": lib})
    occupied_seats = await db.seats.count_documents({"library_id": lib, "status": "OCCUPIED"})
    morning_total = await db.seats.count_documents({"library_id": lib, "shift": "Morning"})
    morning_occupied = await db.seats.count_documents(
        {"library_id": lib, "shift": "Morning", "status": "OCCUPIED"}
    )

    pending_fees = await db.fees.find({"library_id": lib, "status": {"$in": ["PENDING", "PARTIAL"]}}, {"_id": 0}).to_list(5000)
    dues_amount = sum(fee_due(f) for f in pending_fees)
    dues_students = len({f["user_id"] for f in pending_fees})

    collected = await db.fees.find(
        {"library_id": lib, "status": {"$in": ["PAID", "PARTIAL"]}, "month": month}, {"_id": 0}
    ).to_list(5000)
    collected_amount = sum(fee_paid(f) for f in collected)

    issued_today = await db.book_issues.count_documents(
        {"library_id": lib, "issued_at": {"$regex": f"^{today}"}}
    )
    overdue = await db.book_issues.count_documents(
        {"library_id": lib, "status": "ISSUED", "due_date": {"$lt": now.isoformat()}}
    )
    present_today = await db.attendance.count_documents(
        {"library_id": lib, "date": today, "status": {"$in": ["PRESENT", "CHECKED_OUT"]}}
    )
    on_leave_today = await db.leaves.count_documents(
        {"library_id": lib, "from_date": {"$lte": today}, "to_date": {"$gte": today}}
    )
    open_threads = await db.message_threads.count_documents({"library_id": lib, "status": "OPEN"})
    open_complaints = await db.complaints.count_documents({"library_id": lib, "status": "OPEN"})
    pending_approvals = await db.users.count_documents(
        {"library_id": lib, "role": "STUDENT", "approval_status": "PENDING"}
    )

    return {
        "total_students": total_students,
        "new_students_this_month": new_this_month,
        "total_seats": total_seats,
        "occupied_seats": occupied_seats,
        "occupancy_percent": round((occupied_seats / total_seats) * 100) if total_seats else 0,
        "morning_occupancy_percent": round((morning_occupied / morning_total) * 100) if morning_total else 0,
        "dues_amount": round(dues_amount, 2),
        "dues_students": dues_students,
        "collected_this_month": round(collected_amount, 2),
        "books_issued_today": issued_today,
        "books_overdue": overdue,
        "present_today": present_today,
        "on_leave_today": on_leave_today,
        "open_threads": open_threads,
        "open_complaints": open_complaints,
        "pending_approvals": pending_approvals,
    }


@router.get("/student")
async def student_overview(user: dict = Depends(get_current_user)):
    db = get_db()
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    user_id = user["user_id"]

    library = await db.libraries.find_one({"library_id": user.get("library_id")}, {"_id": 0})
    todays_attendance = await db.attendance.find_one(
        {"user_id": user_id, "date": today}, {"_id": 0}
    )
    seat = None
    if todays_attendance and todays_attendance.get("seat_id"):
        seat = await db.seats.find_one({"seat_id": todays_attendance["seat_id"]}, {"_id": 0})
    fees = await db.fees.find({"user_id": user_id, "library_id": user.get("library_id")}, {"_id": 0}).sort("month", -1).to_list(100)
    issues = await db.book_issues.find(
        {"user_id": user_id, "status": "ISSUED"}, {"_id": 0}
    ).to_list(100)
    for iss in issues:
        book = await db.books.find_one({"book_id": iss["book_id"]})
        iss["book_title"] = book.get("title") if book else "Unknown"
        iss["book_author"] = book.get("author") if book else ""

    open_session = await db.attendance.find_one(
        {"user_id": user_id, "date": today}, {"_id": 0}
    )
    attendance_days = await db.attendance.count_documents({"user_id": user_id})
    complaints = await db.complaints.find({"student_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(50)
    leaves = await db.leaves.find({"user_id": user_id}, {"_id": 0}).sort("from_date", -1).to_list(50)
    leave_today = next((lv for lv in leaves if lv["from_date"] <= today <= lv["to_date"]), None)

    paid = [f for f in fees if f.get("status") == "PAID"]
    pending = [f for f in fees if f.get("status") != "PAID"]

    return {
        "profile": {
            "user_id": user_id,
            "name": user.get("name"),
            "email": user.get("email"),
            "phone": user.get("phone"),
            "student_number": user.get("student_number"),
            "shift": user.get("shift"),
            "monthly_fee": user.get("monthly_fee"),
            "fee_plan": user.get("fee_plan"),
            "picture": user.get("picture"),
            "approval_status": user.get("approval_status"),
            "status": user.get("status", "ACTIVE"),
        },
        "library": library,
        "seat": seat,
        "fees": [fee_view(f) for f in fees],
        "fees_paid_count": len(paid),
        "fees_pending_count": len(pending),
        "pending_amount": round(sum(f.get("amount", 0) for f in pending), 2),
        "issued_books": issues,
        "complaints": complaints,
        "is_checked_in": bool(open_session) and open_session.get("status") == "PRESENT",
        "today_status": (open_session or {}).get("status") if open_session else ("ON_LEAVE" if leave_today else "NOT_MARKED"),
        "leaves": leaves,
        "leave_today": leave_today,
        "current_session": open_session,
        "attendance_days": attendance_days,
        "can_leave": not any(f.get("amount", 0) > 0 for f in pending) and len(issues) == 0,
    }
