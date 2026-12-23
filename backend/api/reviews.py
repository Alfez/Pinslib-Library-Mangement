from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from datetime import datetime, timezone
from core.database import get_db
from core.auth import get_current_user, get_current_admin
import uuid

router = APIRouter(redirect_slashes=False)


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = ""


class ReplyIn(BaseModel):
    reply: str


@router.get("/my")
async def my_review(user: dict = Depends(get_current_user)):
    db = get_db()
    review = await db.reviews.find_one(
        {"library_id": user.get("library_id"), "user_id": user.get("user_id")}, {"_id": 0}
    )
    return review or {}


@router.post("")
@router.post("/")
async def submit_review(data: ReviewIn, user: dict = Depends(get_current_user)):
    db = get_db()
    if user.get("role") != "STUDENT":
        raise HTTPException(status_code=403, detail="Only students can review their library")
    if user.get("approval_status") != "APPROVED":
        raise HTTPException(status_code=403, detail="You can review once your membership is approved")

    library_id = user.get("library_id")
    now = datetime.now(timezone.utc).isoformat()
    existing = await db.reviews.find_one({"library_id": library_id, "user_id": user.get("user_id")})
    if existing:
        await db.reviews.update_one(
            {"review_id": existing["review_id"]},
            {"$set": {"rating": data.rating, "comment": data.comment.strip(), "updated_at": now}},
        )
        return await db.reviews.find_one({"review_id": existing["review_id"]}, {"_id": 0})

    doc = {
        "review_id": f"review_{uuid.uuid4().hex[:12]}",
        "library_id": library_id,
        "user_id": user.get("user_id"),
        "user_name": user.get("name"),
        "rating": data.rating,
        "comment": data.comment.strip(),
        "owner_reply": None,
        "replied_at": None,
        "created_at": now,
        "updated_at": now,
    }
    await db.reviews.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.get("/library")
async def library_reviews(admin: dict = Depends(get_current_admin)):
    db = get_db()
    return await db.reviews.find({"library_id": admin.get("library_id")}, {"_id": 0}).sort("created_at", -1).to_list(500)


@router.post("/{review_id}/reply")
async def reply_to_review(review_id: str, data: ReplyIn, admin: dict = Depends(get_current_admin)):
    db = get_db()
    review = await db.reviews.find_one({"review_id": review_id, "library_id": admin.get("library_id")})
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    await db.reviews.update_one(
        {"review_id": review_id},
        {"$set": {"owner_reply": data.reply.strip(), "replied_at": datetime.now(timezone.utc).isoformat()}},
    )
    return await db.reviews.find_one({"review_id": review_id}, {"_id": 0})
