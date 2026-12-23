"""Owner-agreed student fees; no library-wide or sample amount fallbacks."""
from calendar import monthrange
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo
from decimal import Decimal
import uuid
from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError
from models.fee import Fee


def fee_today(now=None):
    """Student fee dates use the library app's Indian accounting calendar."""
    return (now or datetime.now(timezone.utc)).astimezone(ZoneInfo('Asia/Kolkata')).date()



def fee_paid(fee):
    value = fee.get("amount_paid")
    return round(float(value if value is not None else fee.get("amount", 0) if fee.get("status") == "PAID" else 0), 2)


def fee_due(fee):
    return max(0, round(float(fee.get("amount", 0)) - fee_paid(fee), 2))


def fee_view(fee):
    fee["amount_paid"] = fee_paid(fee)
    fee["balance_due"] = fee_due(fee)
    if not fee.get("payments") and fee["amount_paid"] > 0:
        fee["payments"] = [{"payment_id": fee.get("receipt_number") or fee["fee_id"],
                            "amount": fee["amount_paid"], "paid_at": fee.get("paid_at"),
                            "receipt_number": fee.get("receipt_number"), "payment_method": fee.get("payment_method"),
                            "balance_after": fee["balance_due"]}]
    return fee



def build_fee_plan(terms, owner_id):
    if terms.payment_plan == "MONTHLY":
        return {"type": "MONTHLY", "monthly_fee": terms.monthly_fee, "set_by": owner_id}
    first = terms.first_due_date
    cents = int(Decimal(str(terms.total_fee)) * 100)
    regular = cents // terms.installment_count
    schedule = []
    for index in range(terms.installment_count):
        year, month_zero = divmod(first.year * 12 + first.month - 1 + index, 12)
        due = date(year, month_zero + 1, min(first.day, monthrange(year, month_zero + 1)[1]))
        amount = regular if index < terms.installment_count - 1 else cents - regular * index
        schedule.append({"number": index + 1, "amount": amount / 100, "due_date": due.isoformat(), "month": due.strftime("%Y-%m")})
    return {"type": "EMI", "plan_id": f"plan_{uuid.uuid4().hex[:12]}", "total_fee": terms.total_fee,
            "installment_count": terms.installment_count, "first_due_date": first.isoformat(),
            "set_by": owner_id, "schedule": schedule}


async def check_plan_conflicts(db, student, plan):
    if plan["type"] != "EMI":
        return
    existing = await db.fees.find_one({"library_id": student["library_id"], "user_id": student["user_id"],
                                       "month": {"$in": [row["month"] for row in plan["schedule"]]}})
    if existing:
        raise HTTPException(409, "Fee records already exist within these EMI dates. Choose a first due date after those records.")


async def ensure_student_fees(db, student, month=None, due_date=None):
    """Persist agreed amounts once; EMI never creates an additional monthly bill."""
    plan = student.get("fee_plan") or {"type": "MONTHLY"}
    scope = {"library_id": student["library_id"], "user_id": student["user_id"]}
    if plan["type"] == "EMI":
        rows = [row for row in plan["schedule"] if month is None or row["month"] == month]
    else:
        amount = student.get("monthly_fee")
        if amount is None or amount <= 0:
            return 0
        month = month or student["joining_date"][:7]
        if student.get("joining_date") and month < student["joining_date"][:7]:
            return 0
        rows = [{"month": month, "amount": amount, "due_date": due_date or student.get("joining_date")}]
    created = 0
    for row in rows:
        if plan["type"] == "MONTHLY":
            existing = await db.fees.find_one({**scope, "month": row["month"]})
            if existing:
                continue
        fee = Fee(**scope, amount=row["amount"], month=row["month"], due_date=row["due_date"], billing_type=plan["type"])
        if plan["type"] == "EMI":
            fee.fee_id = f"{plan['plan_id']}_{row['number']}"
            fee.plan_id = plan["plan_id"]
            fee.installment_number = row["number"]
            fee.installment_count = plan["installment_count"]
            fee.plan_total = plan["total_fee"]
        else:
            fee.fee_id = f"monthly_{student['user_id']}_{row['month']}"
        try:
            result = await db.fees.update_one({**scope, "fee_id": fee.fee_id}, {"$setOnInsert": fee.model_dump(mode="json")}, upsert=True)
        except DuplicateKeyError:
            continue  # a concurrent request inserted the same deterministic fee_id
        created += int(result.upserted_id is not None)
    return created


async def update_unpaid_monthly_fees(db, student, amount):
    """Explicit owner corrections update unpaid regular bills, never paid/manual/EMI history."""
    query = {"library_id": student["library_id"], "user_id": student["user_id"],
             "status": {"$in": ["PENDING", "PARTIAL"]}, "billing_type": {"$ne": "EMI"},
             "record_type": {"$nin": ["RECEIPT", "ADVANCE"]}}
    if await db.fees.find_one({**query, "$expr": {"$gt": [{"$ifNull": ["$amount_paid", 0]}, amount]}}):
        raise HTTPException(400, "The agreed fee cannot be lower than payments already received")
    await db.fees.update_many(query, [{"$set": {"amount": amount, "billing_type": "MONTHLY",
        "status": {"$cond": [{"$gte": [{"$ifNull": ["$amount_paid", 0]}, amount]},
                             "PAID" if amount > 0 else "PENDING",
                             {"$cond": [{"$gt": [{"$ifNull": ["$amount_paid", 0]}, 0]}, "PARTIAL", "PENDING"]}]}}}])
