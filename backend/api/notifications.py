from fastapi import APIRouter, Depends, HTTPException
from core.database import get_db
from core.auth import get_current_user

router = APIRouter(redirect_slashes=False)


@router.get("")
@router.get("/")
async def list_notifications(user: dict = Depends(get_current_user)):
    db = get_db()
    items = await db.notifications.find(
        {"user_id": user["user_id"]}, {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    unread = await db.notifications.count_documents(
        {"user_id": user["user_id"], "is_read": False}
    )
    return {"notifications": items, "unread_count": unread}


@router.post("/{notification_id}/read")
async def mark_read(notification_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    res = await db.notifications.update_one(
        {"notification_id": notification_id, "user_id": user["user_id"]},
        {"$set": {"is_read": True}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"message": "Marked as read"}


@router.post("/read-all")
async def mark_all_read(user: dict = Depends(get_current_user)):
    db = get_db()
    await db.notifications.update_many(
        {"user_id": user["user_id"], "is_read": False}, {"$set": {"is_read": True}}
    )
    return {"message": "All marked as read"}
