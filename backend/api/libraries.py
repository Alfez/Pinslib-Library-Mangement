from fastapi import APIRouter, HTTPException, Depends, UploadFile, File
from typing import Optional
from pydantic import BaseModel
from core.database import get_db
from core.auth import get_current_user, get_current_admin
from core.storage import put_object, APP_NAME
import uuid

router = APIRouter(redirect_slashes=False)

ALLOWED_IMAGE_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


class LibraryUpdate(BaseModel):
    name: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    country: Optional[str] = None
    pincode: Optional[str] = None
    phone: Optional[str] = None
    contact_email: Optional[str] = None
    description: Optional[str] = None
    opens_at: Optional[str] = None
    closes_at: Optional[str] = None
    maps_link: Optional[str] = None
    fees: Optional[dict] = None
    facilities: Optional[list] = None
    is_listed: Optional[bool] = None


@router.get("/my")
async def my_library(user: dict = Depends(get_current_user)):
    db = get_db()
    library = await db.libraries.find_one({"library_id": user.get("library_id")}, {"_id": 0})
    if not library:
        raise HTTPException(status_code=404, detail="No library linked to this account")
    return library


@router.get("/public/{code}")
async def library_by_code(code: str):
    """Public lookup used during student registration."""
    db = get_db()
    library = await db.libraries.find_one({"code": code.strip().upper()}, {"_id": 0})
    if not library:
        return {"valid": False}
    return {
        "valid": True,
        "library_id": library["library_id"],
        "name": library["name"],
        "code": library["code"],
        "status": library["status"],
    }


@router.put("/my")
async def update_my_library(data: LibraryUpdate, admin: dict = Depends(get_current_admin)):
    db = get_db()
    update_doc = {k: v for k, v in data.model_dump().items() if v is not None}
    if not update_doc:
        raise HTTPException(status_code=400, detail="No fields to update")

    if update_doc.get("is_listed"):
        current = await db.libraries.find_one({"library_id": admin.get("library_id")}) or {}
        merged = {**current, **update_doc}
        missing = [f for f in ("city", "state", "country", "address", "phone") if not merged.get(f)]
        if missing:
            raise HTTPException(
                status_code=400,
                detail=f"Complete these fields before listing publicly: {', '.join(missing)}",
            )

    await db.libraries.update_one({"library_id": admin.get("library_id")}, {"$set": update_doc})
    return await db.libraries.find_one({"library_id": admin.get("library_id")}, {"_id": 0})


@router.post("/my/logo")
async def upload_library_logo(file: UploadFile = File(...), admin: dict = Depends(get_current_admin)):
    ext = ALLOWED_IMAGE_TYPES.get(file.content_type)
    if not ext:
        raise HTTPException(status_code=400, detail="Only JPEG, PNG or WebP images are allowed")

    data = await file.read()
    if len(data) > 2 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Logo must be under 2 MB")

    library_id = admin.get("library_id")
    path = f"{APP_NAME}/libraries/{library_id}/logo_{uuid.uuid4().hex}.{ext}"
    try:
        result = put_object(path, data, file.content_type)
    except Exception:
        raise HTTPException(status_code=502, detail="Logo upload failed, please retry")

    db = get_db()
    await db.libraries.update_one({"library_id": library_id}, {"$set": {"logo_path": result["path"]}})
    return {"logo_path": result["path"]}


@router.delete("/my/logo")
async def remove_library_logo(admin: dict = Depends(get_current_admin)):
    db = get_db()
    await db.libraries.update_one(
        {"library_id": admin.get("library_id")}, {"$set": {"logo_path": None}}
    )
    return {"message": "Logo removed"}


@router.post("/my/photos")
async def upload_library_photo(file: UploadFile = File(...), admin: dict = Depends(get_current_admin)):
    ext = ALLOWED_IMAGE_TYPES.get(file.content_type)
    if not ext:
        raise HTTPException(status_code=400, detail="Only JPEG, PNG or WebP images are allowed")

    data = await file.read()
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image must be under 5 MB")

    library_id = admin.get("library_id")
    path = f"{APP_NAME}/libraries/{library_id}/{uuid.uuid4().hex}.{ext}"
    try:
        result = put_object(path, data, file.content_type)
    except Exception:
        raise HTTPException(status_code=502, detail="Image upload failed, please retry")

    photo = {
        "photo_id": f"photo_{uuid.uuid4().hex[:12]}",
        "path": result["path"],
        "caption": file.filename,
    }
    db = get_db()
    await db.libraries.update_one({"library_id": library_id}, {"$push": {"photos": photo}})
    return photo


@router.delete("/my/photos/{photo_id}")
async def delete_library_photo(photo_id: str, admin: dict = Depends(get_current_admin)):
    db = get_db()
    res = await db.libraries.update_one(
        {"library_id": admin.get("library_id")}, {"$pull": {"photos": {"photo_id": photo_id}}}
    )
    if res.modified_count == 0:
        raise HTTPException(status_code=404, detail="Photo not found")
    return {"message": "Photo removed"}
