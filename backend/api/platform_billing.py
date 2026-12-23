from fastapi import APIRouter, HTTPException, Depends
from datetime import datetime, timezone
from typing import Optional
from pydantic import BaseModel
from core.database import get_db
from core.auth import get_super_admin
from models.notification import Notification
from models.subscription import (
    Subscription, SubscriptionPayment, OwnerQueryMessage, DEFAULT_MONTHLY_FEE,
)

router = APIRouter(redirect_slashes=False)


async def _notify(db, user_id: str, title: str, message: str, ref_id: Optional[str] = None):
    notif = Notification(user_id=user_id, title=title, message=message, type="INFO", ref_id=ref_id)
    doc = notif.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.notifications.insert_one(doc)


class VerifyRequest(BaseModel):
    action: str  # "verify" or "reject"
    note: Optional[str] = None


class SubscriptionUpdate(BaseModel):
    monthly_amount: Optional[float] = None
    next_due_date: Optional[str] = None
    status: Optional[str] = None


class PaymentRecord(BaseModel):
    amount: float
    period_month: str  # YYYY-MM
    method: str = "MANUAL"
    note: Optional[str] = None


class QueryReply(BaseModel):
    body: str


async def _ensure_subscription(db, library_id: str) -> dict:
    sub = await db.subscriptions.find_one({"library_id": library_id}, {"_id": 0})
    if sub:
        return sub
    sub_obj = Subscription(library_id=library_id)
    doc = sub_obj.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.subscriptions.insert_one(doc)
    doc.pop("_id", None)
    return doc


# ================== VERIFICATION ==================
@router.post("/libraries/{library_id}/verify")
async def verify_library(library_id: str, req: VerifyRequest, admin: dict = Depends(get_super_admin)):
    if req.action not in ("verify", "reject", "reset"):
        raise HTTPException(status_code=400, detail="Invalid action")
    db = get_db()
    library = await db.libraries.find_one({"library_id": library_id})
    if not library:
        raise HTTPException(status_code=404, detail="Library not found")

    status_map = {"verify": "VERIFIED", "reject": "REJECTED", "reset": "UNVERIFIED"}
    new_status = status_map[req.action]
    now = datetime.now(timezone.utc).isoformat()
    update = {"verification_status": new_status, "verification_note": req.note}
    if new_status == "VERIFIED":
        update["verified_at"] = now
    else:
        update["verified_at"] = None

    await db.libraries.update_one({"library_id": library_id}, {"$set": update})

    titles = {
        "VERIFIED": "Library verified",
        "REJECTED": "Verification declined",
        "UNVERIFIED": "Verification reset",
    }
    messages = {
        "VERIFIED": "Your library is now verified and will show up in public search.",
        "REJECTED": req.note or "Your verification was declined. Please contact platform support.",
        "UNVERIFIED": "Your verification status was reset by platform admin.",
    }
    await _notify(db, library["owner_user_id"], titles[new_status], messages[new_status])
    return {"library_id": library_id, "verification_status": new_status}


# ================== SUBSCRIPTIONS ==================
@router.get("/subscriptions")
async def list_subscriptions(admin: dict = Depends(get_super_admin)):
    db = get_db()
    libraries = await db.libraries.find({}, {"_id": 0}).to_list(500)
    result = []
    total_collected = 0.0
    total_due = 0.0
    for lib in libraries:
        sub = await _ensure_subscription(db, lib["library_id"])
        payments = await db.subscription_payments.find(
            {"library_id": lib["library_id"]}, {"_id": 0}
        ).sort("created_at", -1).to_list(50)
        paid_total = sum(p.get("amount", 0) for p in payments)
        total_collected += paid_total
        if sub.get("status") in ("DUE", "OVERDUE", "TRIAL"):
            total_due += sub.get("monthly_amount", DEFAULT_MONTHLY_FEE)
        owner = await db.users.find_one(
            {"user_id": lib["owner_user_id"]}, {"_id": 0, "hashed_password": 0}
        )
        result.append({
            "library_id": lib["library_id"],
            "library_name": lib["name"],
            "library_code": lib["code"],
            "status": lib.get("status", "ACTIVE"),
            "verification_status": lib.get("verification_status", "UNVERIFIED"),
            "owner_name": owner.get("name") if owner else None,
            "owner_email": owner.get("email") if owner else None,
            "subscription": sub,
            "payment_count": len(payments),
            "last_payment": payments[0] if payments else None,
            "total_collected": round(paid_total, 2),
        })
    return {
        "libraries": result,
        "total_collected": round(total_collected, 2),
        "total_due": round(total_due, 2),
        "default_monthly_fee": DEFAULT_MONTHLY_FEE,
    }


@router.put("/libraries/{library_id}/subscription")
async def update_subscription(library_id: str, data: SubscriptionUpdate, admin: dict = Depends(get_super_admin)):
    db = get_db()
    await _ensure_subscription(db, library_id)
    update = {k: v for k, v in data.model_dump(exclude_none=True).items()}
    if not update:
        raise HTTPException(status_code=400, detail="No changes")
    res = await db.subscriptions.update_one({"library_id": library_id}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Subscription not found")
    return await db.subscriptions.find_one({"library_id": library_id}, {"_id": 0})


@router.post("/libraries/{library_id}/subscription/record-payment")
async def record_payment(library_id: str, data: PaymentRecord, admin: dict = Depends(get_super_admin)):
    db = get_db()
    library = await db.libraries.find_one({"library_id": library_id})
    if not library:
        raise HTTPException(status_code=404, detail="Library not found")
    await _ensure_subscription(db, library_id)

    payment = SubscriptionPayment(
        library_id=library_id, amount=data.amount, period_month=data.period_month,
        method=data.method, note=data.note, recorded_by=admin["user_id"],
    )
    p_doc = payment.model_dump()
    p_doc["created_at"] = p_doc["created_at"].isoformat()
    await db.subscription_payments.insert_one(p_doc)

    # Update subscription: mark ACTIVE, set last_paid_at, bump next_due_date to next month
    year, mon = int(data.period_month[:4]), int(data.period_month[5:7])
    next_year = year + (1 if mon == 12 else 0)
    next_mon = 1 if mon == 12 else mon + 1
    next_due = f"{next_year:04d}-{next_mon:02d}-05"
    await db.subscriptions.update_one(
        {"library_id": library_id},
        {"$set": {
            "status": "ACTIVE",
            "last_paid_at": p_doc["created_at"],
            "next_due_date": next_due,
        }},
    )
    await _notify(
        db, library["owner_user_id"], "Payment recorded",
        f"Rs {data.amount:.0f} received for {data.period_month}. Next due: {next_due}.",
    )
    p_doc.pop("_id", None)
    return p_doc


# ================== OWNER QUERIES (super admin side) ==================
@router.get("/queries")
async def list_queries(admin: dict = Depends(get_super_admin)):
    db = get_db()
    threads = await db.owner_queries.find({}, {"_id": 0}).sort("last_message_at", -1).to_list(500)
    for t in threads:
        library = await db.libraries.find_one({"library_id": t["library_id"]})
        owner = await db.users.find_one({"user_id": t["owner_user_id"]})
        t["library_name"] = library.get("name") if library else "—"
        t["owner_name"] = owner.get("name") if owner else "—"
        t["owner_email"] = owner.get("email") if owner else None
        count = await db.owner_query_messages.count_documents({"query_id": t["query_id"]})
        t["message_count"] = count
        last = await db.owner_query_messages.find(
            {"query_id": t["query_id"]}, {"_id": 0}
        ).sort("created_at", -1).to_list(1)
        t["last_message"] = last[0]["body"] if last else ""
        t["last_sender_role"] = last[0]["sender_role"] if last else None
    return threads


@router.get("/queries/{query_id}")
async def get_query_detail(query_id: str, admin: dict = Depends(get_super_admin)):
    db = get_db()
    thread = await db.owner_queries.find_one({"query_id": query_id}, {"_id": 0})
    if not thread:
        raise HTTPException(status_code=404, detail="Query not found")
    library = await db.libraries.find_one({"library_id": thread["library_id"]})
    owner = await db.users.find_one({"user_id": thread["owner_user_id"]})
    thread["library_name"] = library.get("name") if library else "—"
    thread["owner_name"] = owner.get("name") if owner else "—"
    messages = await db.owner_query_messages.find(
        {"query_id": query_id}, {"_id": 0}
    ).sort("created_at", 1).to_list(500)
    return {"thread": thread, "messages": messages}


@router.post("/queries/{query_id}/reply")
async def platform_reply_query(query_id: str, data: QueryReply, admin: dict = Depends(get_super_admin)):
    db = get_db()
    thread = await db.owner_queries.find_one({"query_id": query_id})
    if not thread:
        raise HTTPException(status_code=404, detail="Query not found")
    msg = OwnerQueryMessage(
        query_id=query_id, sender_role="SUPER_ADMIN", sender_id=admin["user_id"], body=data.body,
    )
    m_doc = msg.model_dump()
    m_doc["created_at"] = m_doc["created_at"].isoformat()
    await db.owner_query_messages.insert_one(m_doc)
    await db.owner_queries.update_one(
        {"query_id": query_id},
        {"$set": {"status": "ANSWERED", "last_message_at": m_doc["created_at"]}},
    )
    await _notify(
        db, thread["owner_user_id"], "Platform replied on your query",
        f"Reply on '{thread['subject']}'", query_id,
    )
    m_doc.pop("_id", None)
    return m_doc


@router.post("/queries/{query_id}/close")
async def close_query(query_id: str, admin: dict = Depends(get_super_admin)):
    db = get_db()
    res = await db.owner_queries.update_one({"query_id": query_id}, {"$set": {"status": "CLOSED"}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Query not found")
    return {"message": "Query closed"}
