from fastapi import APIRouter, HTTPException, Depends
from typing import Optional
from datetime import datetime, timezone, timedelta
from core.database import get_db
from core.auth import get_current_user, get_current_admin
from models.book import Book, BookBase
from models.notification import Notification
from pydantic import BaseModel
import uuid

router = APIRouter(redirect_slashes=False)


class IssueRequest(BaseModel):
    book_id: str
    user_id: str
    days: Optional[int] = None
    due_date: Optional[str] = None


@router.get("")
@router.get("/")
async def get_books(user: dict = Depends(get_current_user)):
    db = get_db()
    return await db.books.find({"library_id": user.get("library_id")}, {"_id": 0}).to_list(1000)


@router.post("")
@router.post("/")
async def create_book(book_in: BookBase, admin: dict = Depends(get_current_admin)):
    db = get_db()
    book = Book(**book_in.model_dump())
    book.available_copies = book.total_copies
    doc = book.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    doc["library_id"] = admin.get("library_id")

    await db.books.insert_one(doc)
    return_doc = {**doc}
    return_doc.pop("_id", None)
    return return_doc


@router.get("/issues")
async def get_issues(user: dict = Depends(get_current_user)):
    db = get_db()
    query = {"library_id": user.get("library_id")}
    if user.get("role") == "STUDENT":
        query["user_id"] = user.get("user_id")

    issues = await db.book_issues.find(query, {"_id": 0}).sort("issued_at", -1).to_list(1000)

    now = datetime.now(timezone.utc)
    for iss in issues:
        b = await db.books.find_one({"book_id": iss["book_id"]})
        if b:
            iss["book_title"] = b.get("title")
            iss["book_author"] = b.get("author")
        u = await db.users.find_one({"user_id": iss["user_id"]})
        if u:
            iss["user_name"] = u.get("name")
            iss["student_number"] = u.get("student_number")
        due = datetime.fromisoformat(iss["due_date"])
        if due.tzinfo is None:
            due = due.replace(tzinfo=timezone.utc)
        iss["days_left"] = (due - now).days
        iss["is_overdue"] = iss.get("status") == "ISSUED" and due < now

    return issues


@router.post("/issue")
async def issue_book(req: IssueRequest, admin: dict = Depends(get_current_admin)):
    db = get_db()
    library_id = admin.get("library_id")
    book = await db.books.find_one({"book_id": req.book_id, "library_id": library_id})
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")
    if book.get("available_copies", 0) <= 0:
        raise HTTPException(status_code=400, detail="No copies available")

    student = await db.users.find_one(
        {"user_id": req.user_id, "role": "STUDENT", "library_id": library_id}
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    if student.get("approval_status") != "APPROVED":
        raise HTTPException(status_code=400, detail="Student is not approved yet")
    if student.get("status") == "SUSPENDED":
        raise HTTPException(status_code=400, detail="This student is suspended by the platform")

    already = await db.book_issues.find_one(
        {"book_id": req.book_id, "user_id": req.user_id, "status": "ISSUED"}
    )
    if already:
        raise HTTPException(status_code=400, detail="This student already holds a copy of this book")

    now = datetime.now(timezone.utc)
    if req.due_date:
        due = datetime.fromisoformat(f"{req.due_date}T23:59:00+00:00")
    else:
        due = now + timedelta(days=req.days or 14)

    doc = {
        "issue_id": f"issue_{uuid.uuid4().hex[:12]}",
        "library_id": library_id,
        "book_id": req.book_id,
        "user_id": req.user_id,
        "issued_at": now.isoformat(),
        "due_date": due.isoformat(),
        "returned_at": None,
        "status": "ISSUED",
    }
    await db.book_issues.insert_one(doc)
    await db.books.update_one({"book_id": req.book_id}, {"$inc": {"available_copies": -1}})

    notif = Notification(
        user_id=req.user_id,
        title="Book issued to you",
        message=f"'{book['title']}' is issued to you. Please return it by {due.strftime('%d %b %Y')}.",
        type="INFO",
        ref_id=doc["issue_id"],
    )
    ndoc = notif.model_dump()
    ndoc["created_at"] = ndoc["created_at"].isoformat()
    await db.notifications.insert_one(ndoc)

    doc.pop("_id", None)
    return doc


@router.delete("/{book_id}")
async def delete_book(book_id: str, admin: dict = Depends(get_current_admin)):
    db = get_db()
    book = await db.books.find_one({"book_id": book_id, "library_id": admin.get("library_id")})
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")

    active_issues = await db.book_issues.count_documents(
        {"book_id": book_id, "status": "ISSUED"}
    )
    if active_issues > 0:
        raise HTTPException(status_code=400, detail=f"Collect {active_issues} issued copy/copies before removing this book")

    await db.books.delete_one({"book_id": book_id})
    return {"message": f"'{book.get('title')}' removed from the catalogue"}


@router.post("/return/{issue_id}")
async def return_book(issue_id: str, admin: dict = Depends(get_current_admin)):
    db = get_db()
    issue = await db.book_issues.find_one({"issue_id": issue_id, "library_id": admin.get("library_id")})
    if not issue or issue.get("status") == "RETURNED":
        raise HTTPException(status_code=400, detail="Invalid issue record")

    await db.book_issues.update_one(
        {"issue_id": issue_id},
        {"$set": {"status": "RETURNED", "returned_at": datetime.now(timezone.utc).isoformat()}},
    )
    await db.books.update_one({"book_id": issue["book_id"]}, {"$inc": {"available_copies": 1}})

    return {"message": "Book returned successfully"}
