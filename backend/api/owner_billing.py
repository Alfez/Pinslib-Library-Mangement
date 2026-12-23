"""Subscription and owner query endpoints.

- Owner endpoints under /api/owner/... (own subscription + queries)
- Super admin endpoints under /api/platform/... are in platform_admin.py
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import Optional
from datetime import datetime, timezone
from pydantic import BaseModel
from core.database import get_db
from core.auth import get_current_user, get_current_admin
from models.subscription import (
    Subscription, SubscriptionPayment, OwnerQuery, OwnerQueryMessage,
    DEFAULT_MONTHLY_FEE,
)
from models.notification import Notification

router = APIRouter(redirect_slashes=False)


class QueryCreate(BaseModel):
    subject: str
    body: str


class QueryReply(BaseModel):
    body: str


async def _get_or_create_subscription(db, library_id: str) -> dict:
    sub = await db.subscriptions.find_one({"library_id": library_id}, {"_id": 0})
    if sub:
        return sub
    sub_obj = Subscription(library_id=library_id)
    doc = sub_obj.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.subscriptions.insert_one(doc)
    doc.pop("_id", None)
    return doc


async def _notify(db, user_id: str, title: str, message: str, ref_id: Optional[str] = None):
    notif = Notification(user_id=user_id, title=title, message=message, type="INFO", ref_id=ref_id)
    doc = notif.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.notifications.insert_one(doc)


# ============ OWNER SUBSCRIPTION ============
@router.get("/subscription")
async def my_subscription(admin: dict = Depends(get_current_admin)):
    db = get_db()
    sub = await _get_or_create_subscription(db, admin.get("library_id"))
    payments = await db.subscription_payments.find(
        {"library_id": admin.get("library_id")}, {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    library = await db.libraries.find_one({"library_id": admin.get("library_id")}, {"_id": 0})
    return {
        "subscription": sub,
        "payments": payments,
        "verification_status": (library or {}).get("verification_status", "UNVERIFIED"),
        "verification_note": (library or {}).get("verification_note"),
        "library_status": (library or {}).get("status", "ACTIVE"),
    }


# ============ OWNER QUERIES ============
@router.get("/queries")
async def list_my_queries(admin: dict = Depends(get_current_admin)):
    db = get_db()
    threads = await db.owner_queries.find(
        {"library_id": admin.get("library_id")}, {"_id": 0}
    ).sort("last_message_at", -1).to_list(200)
    for t in threads:
        count = await db.owner_query_messages.count_documents({"query_id": t["query_id"]})
        t["message_count"] = count
        last = await db.owner_query_messages.find(
            {"query_id": t["query_id"]}, {"_id": 0}
        ).sort("created_at", -1).to_list(1)
        t["last_message"] = last[0]["body"] if last else ""
        t["last_sender_role"] = last[0]["sender_role"] if last else None
    return threads


@router.post("/queries")
async def create_query(data: QueryCreate, admin: dict = Depends(get_current_admin)):
    db = get_db()
    if admin.get("role") != "ADMIN":
        raise HTTPException(status_code=403, detail="Only library owners can raise queries")
    query = OwnerQuery(
        library_id=admin.get("library_id"),
        owner_user_id=admin["user_id"],
        subject=data.subject,
    )
    doc = query.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    doc["last_message_at"] = doc["last_message_at"].isoformat()
    await db.owner_queries.insert_one(doc)

    msg = OwnerQueryMessage(
        query_id=query.query_id, sender_role="OWNER", sender_id=admin["user_id"], body=data.body,
    )
    m_doc = msg.model_dump()
    m_doc["created_at"] = m_doc["created_at"].isoformat()
    await db.owner_query_messages.insert_one(m_doc)

    # notify all super admins
    super_admins = await db.users.find({"role": "SUPER_ADMIN"}, {"user_id": 1}).to_list(20)
    for sa in super_admins:
        await _notify(db, sa["user_id"], "New owner query",
                      f"{admin.get('name')}: {data.subject}", query.query_id)
    doc.pop("_id", None)
    return doc


@router.get("/queries/{query_id}")
async def get_query(query_id: str, admin: dict = Depends(get_current_admin)):
    db = get_db()
    thread = await db.owner_queries.find_one(
        {"query_id": query_id, "library_id": admin.get("library_id")}, {"_id": 0}
    )
    if not thread:
        raise HTTPException(status_code=404, detail="Query not found")
    messages = await db.owner_query_messages.find(
        {"query_id": query_id}, {"_id": 0}
    ).sort("created_at", 1).to_list(500)
    return {"thread": thread, "messages": messages}


@router.post("/queries/{query_id}/reply")
async def reply_query(query_id: str, data: QueryReply, admin: dict = Depends(get_current_admin)):
    db = get_db()
    thread = await db.owner_queries.find_one(
        {"query_id": query_id, "library_id": admin.get("library_id")}
    )
    if not thread:
        raise HTTPException(status_code=404, detail="Query not found")
    msg = OwnerQueryMessage(
        query_id=query_id, sender_role="OWNER", sender_id=admin["user_id"], body=data.body,
    )
    m_doc = msg.model_dump()
    m_doc["created_at"] = m_doc["created_at"].isoformat()
    await db.owner_query_messages.insert_one(m_doc)
    await db.owner_queries.update_one(
        {"query_id": query_id},
        {"$set": {"status": "OPEN", "last_message_at": m_doc["created_at"]}},
    )
    super_admins = await db.users.find({"role": "SUPER_ADMIN"}, {"user_id": 1}).to_list(20)
    for sa in super_admins:
        await _notify(db, sa["user_id"], "Owner replied on a query",
                      f"{admin.get('name')} replied on '{thread['subject']}'", query_id)
    m_doc.pop("_id", None)
    return m_doc
