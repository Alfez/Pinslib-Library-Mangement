from fastapi import APIRouter, HTTPException, Depends
from typing import Optional
from datetime import datetime, timezone
from pydantic import BaseModel
from core.database import get_db
from core.auth import get_current_user, get_current_admin
from models.message import MessageThread, Message, Complaint
from models.notification import Notification

router = APIRouter(redirect_slashes=False)


class ThreadCreate(BaseModel):
    subject: str
    body: str


class ReplyCreate(BaseModel):
    body: str


class ComplaintCreate(BaseModel):
    student_id: str
    description: str
    category: str = "GENERAL"
    severity: str = "LOW"


class ComplaintResolve(BaseModel):
    resolution: str


async def _notify(db, user_id: str, title: str, message: str, ref_id: Optional[str] = None):
    notif = Notification(user_id=user_id, title=title, message=message, type="INFO", ref_id=ref_id)
    doc = notif.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.notifications.insert_one(doc)


async def _insert_message(db, thread_id: str, sender: dict, body: str):
    msg = Message(thread_id=thread_id, sender_id=sender["user_id"], sender_role=sender["role"], body=body)
    doc = msg.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.messages.insert_one(doc)
    await db.message_threads.update_one(
        {"thread_id": thread_id},
        {"$set": {"last_message_at": datetime.now(timezone.utc).isoformat(), "status": "OPEN"}},
    )
    doc.pop("_id", None)
    return doc


@router.get("/threads")
async def list_threads(user: dict = Depends(get_current_user)):
    db = get_db()
    query = {"library_id": user.get("library_id")}
    if user.get("role") == "STUDENT":
        query["student_id"] = user["user_id"]

    threads = await db.message_threads.find(query, {"_id": 0}).sort("last_message_at", -1).to_list(300)
    for t in threads:
        student = await db.users.find_one({"user_id": t["student_id"]})
        t["student_name"] = student.get("name") if student else "Unknown"
        t["student_number"] = student.get("student_number") if student else None
        t["message_count"] = await db.messages.count_documents({"thread_id": t["thread_id"]})
        last = await db.messages.find({"thread_id": t["thread_id"]}, {"_id": 0}).sort("created_at", -1).to_list(1)
        t["last_message"] = last[0]["body"] if last else ""
        t["last_sender_role"] = last[0]["sender_role"] if last else None
    return threads


@router.post("/threads")
async def create_thread(data: ThreadCreate, user: dict = Depends(get_current_user)):
    db = get_db()
    if user.get("role") != "STUDENT":
        raise HTTPException(status_code=403, detail="Only students can raise an issue")

    thread = MessageThread(
        library_id=user.get("library_id"), student_id=user["user_id"], subject=data.subject
    )
    doc = thread.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    doc["last_message_at"] = doc["last_message_at"].isoformat()
    await db.message_threads.insert_one(doc)
    await _insert_message(db, thread.thread_id, user, data.body)

    library = await db.libraries.find_one({"library_id": user.get("library_id")})
    if library:
        await _notify(db, library["owner_user_id"], "New student message",
                      f"{user.get('name')}: {data.subject}", thread.thread_id)

    doc.pop("_id", None)
    return doc


@router.get("/threads/{thread_id}")
async def get_thread(thread_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    thread = await db.message_threads.find_one({"thread_id": thread_id}, {"_id": 0})
    if not thread or thread["library_id"] != user.get("library_id"):
        raise HTTPException(status_code=404, detail="Thread not found")
    if user.get("role") == "STUDENT" and thread["student_id"] != user["user_id"]:
        raise HTTPException(status_code=403, detail="Not your thread")

    messages = await db.messages.find({"thread_id": thread_id}, {"_id": 0}).sort("created_at", 1).to_list(500)
    student = await db.users.find_one({"user_id": thread["student_id"]})
    thread["student_name"] = student.get("name") if student else "Unknown"
    return {"thread": thread, "messages": messages}


@router.post("/threads/{thread_id}/reply")
async def reply_thread(thread_id: str, data: ReplyCreate, user: dict = Depends(get_current_user)):
    db = get_db()
    thread = await db.message_threads.find_one({"thread_id": thread_id})
    if not thread or thread["library_id"] != user.get("library_id"):
        raise HTTPException(status_code=404, detail="Thread not found")
    if user.get("role") == "STUDENT" and thread["student_id"] != user["user_id"]:
        raise HTTPException(status_code=403, detail="Not your thread")

    msg = await _insert_message(db, thread_id, user, data.body)

    if user.get("role") == "STUDENT":
        library = await db.libraries.find_one({"library_id": thread["library_id"]})
        if library:
            await _notify(db, library["owner_user_id"], "New reply from student",
                          f"{user.get('name')} replied on '{thread['subject']}'", thread_id)
    else:
        await _notify(db, thread["student_id"], "Reply from the library owner",
                      f"Owner replied on '{thread['subject']}'", thread_id)
    return msg


@router.post("/threads/{thread_id}/resolve")
async def resolve_thread(thread_id: str, admin: dict = Depends(get_current_admin)):
    db = get_db()
    res = await db.message_threads.update_one(
        {"thread_id": thread_id, "library_id": admin.get("library_id")},
        {"$set": {"status": "RESOLVED"}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Thread not found")
    return {"message": "Thread resolved"}


@router.get("/complaints")
async def list_complaints(user: dict = Depends(get_current_user)):
    db = get_db()
    query = {"library_id": user.get("library_id")}
    if user.get("role") == "STUDENT":
        query["student_id"] = user["user_id"]

    complaints = await db.complaints.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)
    for c in complaints:
        student = await db.users.find_one({"user_id": c["student_id"]})
        c["student_name"] = student.get("name") if student else "Unknown"
        c["student_number"] = student.get("student_number") if student else None
    return complaints


@router.post("/complaints")
async def create_complaint(data: ComplaintCreate, admin: dict = Depends(get_current_admin)):
    db = get_db()
    student = await db.users.find_one(
        {"user_id": data.student_id, "library_id": admin.get("library_id"), "role": "STUDENT"}
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found in your library")

    complaint = Complaint(
        library_id=admin.get("library_id"),
        student_id=data.student_id,
        raised_by=admin["user_id"],
        category=data.category,
        severity=data.severity,
        description=data.description,
    )
    doc = complaint.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.complaints.insert_one(doc)

    await _notify(db, data.student_id, "Complaint logged against you",
                  f"[{data.severity}] {data.description}", complaint.complaint_id)

    doc.pop("_id", None)
    return doc


@router.post("/complaints/{complaint_id}/resolve")
async def resolve_complaint(complaint_id: str, data: ComplaintResolve, admin: dict = Depends(get_current_admin)):
    db = get_db()
    res = await db.complaints.update_one(
        {"complaint_id": complaint_id, "library_id": admin.get("library_id")},
        {"$set": {"status": "RESOLVED", "resolution": data.resolution}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Complaint not found")
    return {"message": "Complaint resolved"}
