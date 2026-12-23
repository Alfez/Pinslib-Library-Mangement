from fastapi import APIRouter, HTTPException, Depends
from datetime import datetime, timezone
from typing import Optional
from pydantic import BaseModel
from core.database import get_db
from core.student_fees import fee_due, fee_paid
from core.auth import get_current_admin, get_admin_or_manager
from models.ledger import LedgerEntry, INCOME_CATEGORIES, EXPENSE_CATEGORIES
from models.notification import Notification

router = APIRouter(redirect_slashes=False)


class EntryCreate(BaseModel):
    kind: str  # INCOME or EXPENSE
    amount: float
    category: str
    note: Optional[str] = None
    entry_date: str  # YYYY-MM-DD


class EntryUpdate(BaseModel):
    kind: Optional[str] = None
    amount: Optional[float] = None
    category: Optional[str] = None
    note: Optional[str] = None
    entry_date: Optional[str] = None


def _is_manager(user: dict) -> bool:
    return user.get("role") == "STAFF" and (user.get("staff", {}).get("role", "").lower() == "manager")


async def _notify(db, user_id: str, title: str, message: str, ref_id: Optional[str] = None):
    if not user_id:
        return
    notif = Notification(user_id=user_id, title=title, message=message, type="INFO", ref_id=ref_id)
    d = notif.model_dump()
    d["created_at"] = d["created_at"].isoformat()
    await db.notifications.insert_one(d)


@router.get("/receivables")
async def receivables(user: dict = Depends(get_admin_or_manager)):
    db = get_db()
    fees = await db.fees.find(
        {"library_id": user.get("library_id"), "status": {"$in": ["PENDING", "PARTIAL"]}}, {"_id": 0}
    ).sort("due_date", 1).to_list(2000)
    by_user: dict = {}
    for f in fees:
        uid = f["user_id"]
        row = by_user.setdefault(uid, {"user_id": uid, "amount": 0.0, "months": [], "oldest_due": None})
        row["amount"] += fee_due(f)
        row["months"].append({"month": f.get("month"), "amount": fee_due(f), "due_date": f.get("due_date"), "fee_id": f.get("fee_id")})
        if not row["oldest_due"] or (f.get("due_date") and f["due_date"] < row["oldest_due"]):
            row["oldest_due"] = f.get("due_date")

    result = []
    total = 0.0
    for row in by_user.values():
        u = await db.users.find_one({"user_id": row["user_id"]}, {"_id": 0, "hashed_password": 0}) or {}
        row["name"] = u.get("name") or "Student"
        row["email"] = u.get("email")
        row["phone"] = u.get("phone")
        row["student_number"] = u.get("student_number")
        row["amount"] = round(row["amount"], 2)
        row["months"].sort(key=lambda x: x.get("month") or "")
        total += row["amount"]
        result.append(row)
    result.sort(key=lambda x: -x["amount"])
    return {"total": round(total, 2), "count": len(result), "debtors": result}


@router.post("/receivables/{user_id}/remind")
async def remind_receivable(user_id: str, admin: dict = Depends(get_admin_or_manager)):
    db = get_db()
    fees = await db.fees.find(
        {"library_id": admin.get("library_id"), "user_id": user_id, "status": {"$in": ["PENDING", "PARTIAL"]}}, {"_id": 0}
    ).to_list(200)
    if not fees:
        raise HTTPException(status_code=404, detail="This student has no pending dues")
    total = round(sum(fee_due(f) for f in fees), 2)
    months = ", ".join(sorted(set(f.get("month") for f in fees)))
    library = await db.libraries.find_one({"library_id": admin.get("library_id")}) or {}
    lib_name = library.get("name") or "your library"
    await _notify(
        db, user_id,
        "Fee payment reminder",
        f"Friendly reminder from {lib_name}: Rs {total:.0f} pending for {months}. Please pay at your earliest convenience.",
    )
    return {"message": "Reminder sent", "amount": total, "months": months}


@router.get("/categories")
async def categories(user: dict = Depends(get_admin_or_manager)):
    return {"income": INCOME_CATEGORIES, "expense": EXPENSE_CATEGORIES}


@router.get("")
async def list_entries(
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    kind: Optional[str] = None,
    user: dict = Depends(get_admin_or_manager),
):
    db = get_db()
    q = {"library_id": user.get("library_id")}
    if kind and kind in ("INCOME", "EXPENSE"):
        q["kind"] = kind
    if date_from or date_to:
        q["entry_date"] = {}
        if date_from:
            q["entry_date"]["$gte"] = date_from
        if date_to:
            q["entry_date"]["$lte"] = date_to
    rows = await db.ledger.find(q, {"_id": 0}).sort("entry_date", -1).to_list(2000)
    return rows


@router.post("")
async def create_entry(data: EntryCreate, user: dict = Depends(get_admin_or_manager)):
    if data.kind not in ("INCOME", "EXPENSE"):
        raise HTTPException(status_code=400, detail="kind must be INCOME or EXPENSE")
    if data.amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be positive")

    db = get_db()
    manager = _is_manager(user)
    entry = LedgerEntry(
        library_id=user.get("library_id"),
        kind=data.kind,
        amount=round(data.amount, 2),
        category=data.category.strip() or "Miscellaneous",
        note=(data.note or "").strip() or None,
        entry_date=data.entry_date,
        status="PENDING" if manager else "ACTIVE",
        created_by=user["user_id"],
        created_by_name=user.get("name") or user.get("staff", {}).get("name"),
        created_by_role="MANAGER" if manager else "ADMIN",
    )
    if not manager:
        entry.approved_by = user["user_id"]
        entry.approved_at = datetime.now(timezone.utc).isoformat()

    doc = entry.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.ledger.insert_one(doc)
    doc.pop("_id", None)

    if manager:
        library = await db.libraries.find_one({"library_id": user.get("library_id")})
        if library:
            await _notify(
                db, library["owner_user_id"],
                "New ledger entry needs approval",
                f"{doc['created_by_name']} added {data.kind.lower()} · Rs {data.amount:.0f} · {data.category}",
                entry.entry_id,
            )
    return doc


async def _revert_linked_fee(db, entry: dict):
    """If this ledger entry was auto-booked from a fee payment, roll the fee back to PENDING so accounts receivable stays accurate."""
    if entry.get("source") != "FEE" or not entry.get("source_id"):
        return
    fee = await db.fees.find_one({"fee_id": entry["source_id"], "library_id": entry["library_id"]})
    if not fee:
        return
    # Ensure no other active ledger entry is still tied to this fee
    other = await db.ledger.find_one({
        "source": "FEE", "source_id": entry["source_id"],
        "entry_id": {"$ne": entry["entry_id"]}, "status": "ACTIVE",
    })
    if other:
        return
    await db.fees.update_one(
        {"fee_id": entry["source_id"]},
        {"$set": {"status": "PENDING"}, "$unset": {"paid_at": "", "payment_method": "", "receipt_number": ""}},
    )


@router.put("/{entry_id}")
async def update_entry(entry_id: str, data: EntryUpdate, user: dict = Depends(get_admin_or_manager)):
    db = get_db()
    entry = await db.ledger.find_one({"entry_id": entry_id, "library_id": user.get("library_id")})
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")

    manager = _is_manager(user)
    if manager:
        # Manager can only edit their own PENDING entries
        if entry["status"] != "PENDING" or entry["created_by"] != user["user_id"]:
            raise HTTPException(status_code=403, detail="Only pending entries you created can be edited")

    update = {k: v for k, v in data.model_dump(exclude_none=True).items()}
    if not update:
        raise HTTPException(status_code=400, detail="No changes")
    if "amount" in update and update["amount"] <= 0:
        raise HTTPException(status_code=400, detail="Amount must be positive")
    if "kind" in update and update["kind"] not in ("INCOME", "EXPENSE"):
        raise HTTPException(status_code=400, detail="kind must be INCOME or EXPENSE")

    await db.ledger.update_one({"entry_id": entry_id}, {"$set": update})
    return {"message": "Entry updated"}


@router.delete("/{entry_id}")
async def delete_entry(entry_id: str, user: dict = Depends(get_admin_or_manager)):
    db = get_db()
    entry = await db.ledger.find_one({"entry_id": entry_id, "library_id": user.get("library_id")})
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")

    manager = _is_manager(user)
    # Manager: only delete own PENDING entry. Owner: any entry.
    if manager and (entry["status"] != "PENDING" or entry["created_by"] != user["user_id"]):
        raise HTTPException(status_code=403, detail="Only the library owner can delete active entries")

    await db.ledger.delete_one({"entry_id": entry_id})
    await _revert_linked_fee(db, entry)
    return {"message": "Entry removed"}


@router.post("/{entry_id}/approve")
async def approve_entry(entry_id: str, admin: dict = Depends(get_current_admin)):
    """Owner clicks 'Okay' — pending entry becomes active."""
    if admin.get("role") != "ADMIN":
        raise HTTPException(status_code=403, detail="Only the library owner can approve entries")
    db = get_db()
    entry = await db.ledger.find_one({"entry_id": entry_id, "library_id": admin.get("library_id")})
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")
    if entry["status"] != "PENDING":
        raise HTTPException(status_code=400, detail="Entry is not pending")
    await db.ledger.update_one(
        {"entry_id": entry_id},
        {"$set": {"status": "ACTIVE", "approved_by": admin["user_id"],
                   "approved_at": datetime.now(timezone.utc).isoformat()}},
    )
    return {"message": "Entry approved"}


@router.post("/{entry_id}/undo")
async def undo_entry(entry_id: str, admin: dict = Depends(get_current_admin)):
    """Owner clicks 'Undo' — pending entry is removed."""
    if admin.get("role") != "ADMIN":
        raise HTTPException(status_code=403, detail="Only the library owner can undo entries")
    db = get_db()
    entry = await db.ledger.find_one({"entry_id": entry_id, "library_id": admin.get("library_id")})
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")
    if entry["status"] != "PENDING":
        raise HTTPException(status_code=400, detail="Entry is not pending; use delete instead")
    await db.ledger.delete_one({"entry_id": entry_id})
    await _revert_linked_fee(db, entry)
    return {"message": "Entry undone"}


def _period_key(entry_date: str, period: str) -> str:
    """Group key: monthly=YYYY-MM, quarterly=YYYY-Qn, yearly=YYYY."""
    y, m = entry_date[:4], int(entry_date[5:7])
    if period == "yearly":
        return y
    if period == "quarterly":
        q = (m - 1) // 3 + 1
        return f"{y}-Q{q}"
    return f"{y}-{m:02d}"


@router.get("/balance-sheet")
async def balance_sheet(
    period: str = "monthly",  # monthly | quarterly | yearly
    year: Optional[int] = None,
    include_pending: bool = False,
    user: dict = Depends(get_admin_or_manager),
):
    if period not in ("monthly", "quarterly", "yearly"):
        raise HTTPException(status_code=400, detail="Invalid period")

    db = get_db()
    q = {"library_id": user.get("library_id")}
    if not include_pending:
        q["status"] = "ACTIVE"
    if year:
        q["entry_date"] = {"$gte": f"{year}-01-01", "$lte": f"{year}-12-31"}

    rows = await db.ledger.find(q, {"_id": 0}).to_list(5000)

    buckets: dict = {}
    income_categories: dict = {}
    expense_categories: dict = {}
    total_income = 0.0
    total_expense = 0.0
    pending_income = 0.0
    pending_expense = 0.0

    for r in rows:
        key = _period_key(r["entry_date"], period)
        if key not in buckets:
            buckets[key] = {"period": key, "income": 0.0, "expense": 0.0, "net": 0.0}
        amt = float(r["amount"])
        if r["kind"] == "INCOME":
            buckets[key]["income"] += amt
            if r["status"] == "ACTIVE":
                total_income += amt
                income_categories[r["category"]] = income_categories.get(r["category"], 0.0) + amt
            else:
                pending_income += amt
        else:
            buckets[key]["expense"] += amt
            if r["status"] == "ACTIVE":
                total_expense += amt
                expense_categories[r["category"]] = expense_categories.get(r["category"], 0.0) + amt
            else:
                pending_expense += amt
        buckets[key]["net"] = round(buckets[key]["income"] - buckets[key]["expense"], 2)

    periods = sorted(buckets.values(), key=lambda x: x["period"])
    for p in periods:
        p["income"] = round(p["income"], 2)
        p["expense"] = round(p["expense"], 2)

    pending_count = sum(1 for r in rows if r["status"] == "PENDING")

    # Accounts receivable is an "as of now" figure — all pending fees for this library,
    # not filtered by the balance sheet year (a fee for a future month is still money owed today).
    dues = await db.fees.find(
        {"library_id": user.get("library_id"), "status": {"$in": ["PENDING", "PARTIAL"]}},
        {"_id": 0, "amount": 1, "amount_paid": 1, "status": 1, "user_id": 1},
    ).to_list(5000)
    accounts_receivable = round(sum(fee_due(f) for f in dues), 2)
    receivable_students = len({f.get("user_id") for f in dues})

    return {
        "period": period,
        "year": year,
        "periods": periods,
        "totals": {
            "income": round(total_income, 2),
            "expense": round(total_expense, 2),
            "net": round(total_income - total_expense, 2),
        },
        "pending": {
            "count": pending_count,
            "income": round(pending_income, 2),
            "expense": round(pending_expense, 2),
        },
        "accounts_receivable": {
            "amount": accounts_receivable,
            "students": receivable_students,
        },
        "income_categories": [
            {"category": k, "amount": round(v, 2)}
            for k, v in sorted(income_categories.items(), key=lambda x: -x[1])
        ],
        "expense_categories": [
            {"category": k, "amount": round(v, 2)}
            for k, v in sorted(expense_categories.items(), key=lambda x: -x[1])
        ],
    }
