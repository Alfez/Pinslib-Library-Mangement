from fastapi import Request, HTTPException, Depends
from core.database import get_db
from datetime import datetime, timezone


async def get_current_user(request: Request) -> dict:
    session_token = request.cookies.get("session_token")
    if not session_token:
        # Fallback to Authorization header
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            session_token = auth_header.split(" ")[1]

    if not session_token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    db = get_db()
    session_doc = await db.user_sessions.find_one({"session_token": session_token})

    if not session_doc:
        raise HTTPException(status_code=401, detail="Invalid session")

    expires_at = session_doc.get("expires_at")
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at < datetime.now(timezone.utc):
        await db.user_sessions.delete_one({"session_token": session_token})
        raise HTTPException(status_code=401, detail="Session expired")

    user_id = session_doc.get("user_id")
    user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0})

    if not user_doc:
        raise HTTPException(status_code=401, detail="User not found")

    if user_doc.get("status") == "SUSPENDED" and user_doc.get("role") == "STUDENT":
        user_doc["suspended"] = True

    return user_doc


async def get_current_admin(request: Request, user: dict = Depends(get_current_user)):
    """Library owner. When platform-suspended, read-only access is allowed but writes are blocked."""
    if user.get("role") not in ("ADMIN", "SUPER_ADMIN"):
        raise HTTPException(status_code=403, detail="Not authorized")

    if user.get("role") == "ADMIN":
        db = get_db()
        library = await db.libraries.find_one({"library_id": user.get("library_id")})
        if library and library.get("status") == "SUSPENDED":
            user["_library_suspended"] = True
            if request.method.upper() in ("POST", "PUT", "PATCH", "DELETE"):
                path = request.url.path
                if not path.startswith("/api/owner/queries") and not path.startswith("/api/owner/subscription"):
                    raise HTTPException(status_code=402, detail="ACCOUNT_SUSPENDED")
    return user


async def get_admin_or_manager(request: Request, user: dict = Depends(get_current_user)):
    """Library owner OR a staff member with role='Manager'. Both scoped to same library."""
    role = user.get("role")
    if role == "SUPER_ADMIN":
        return user
    if role == "ADMIN":
        return await get_current_admin(request, user)
    if role == "STAFF":
        db = get_db()
        staff = await db.staff.find_one({"user_id": user.get("user_id")})
        if not staff or not staff.get("is_active", True):
            raise HTTPException(status_code=403, detail="Not authorized")
        if (staff.get("role") or "").lower() != "manager":
            raise HTTPException(status_code=403, detail="Manager access required")
        library = await db.libraries.find_one({"library_id": staff["library_id"]})
        if library and library.get("status") == "SUSPENDED" and request.method.upper() in ("POST", "PUT", "PATCH", "DELETE"):
            raise HTTPException(status_code=402, detail="ACCOUNT_SUSPENDED")
        user["staff"] = staff
        user["library_id"] = staff["library_id"]
        return user
    raise HTTPException(status_code=403, detail="Not authorized")


async def get_current_staff(user: dict = Depends(get_current_user)):
    """Any authenticated staff member (self endpoints)."""
    if user.get("role") != "STAFF":
        raise HTTPException(status_code=403, detail="Staff only")
    db = get_db()
    staff = await db.staff.find_one({"user_id": user.get("user_id")})
    if not staff or not staff.get("is_active", True):
        raise HTTPException(status_code=403, detail="Staff account inactive")
    user["staff"] = staff
    user["library_id"] = staff["library_id"]
    return user


async def get_super_admin(user: dict = Depends(get_current_user)):
    if user.get("role") != "SUPER_ADMIN":
        raise HTTPException(status_code=403, detail="Platform access only")
    return user


async def get_active_student(user: dict = Depends(get_current_user)):
    if user.get("role") == "STUDENT":
        if user.get("status") == "SUSPENDED":
            raise HTTPException(status_code=403, detail="Your membership is suspended by the platform")
        if user.get("approval_status") != "APPROVED":
            raise HTTPException(status_code=403, detail="Your profile is awaiting owner approval")
    return user


def library_scope(user: dict) -> dict:
    """Mongo filter restricting documents to the caller's library."""
    return {"library_id": user.get("library_id")}
