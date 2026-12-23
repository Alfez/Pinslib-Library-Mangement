from fastapi import APIRouter, HTTPException, Depends
from typing import Optional
from datetime import datetime, timezone
from core.database import get_db
from core.auth import get_current_user, get_current_admin
from models.seat import Seat, SeatBase
from pydantic import BaseModel

router = APIRouter(redirect_slashes=False)


class SeatAssign(BaseModel):
    assigned_user_id: Optional[str] = None
    status: Optional[str] = None


class SeatBulkAdd(BaseModel):
    count: int
    shift: str
    zone: str = "Main Hall"
    prefix: str = "A"


def _require_library_id(user: dict) -> str:
    library_id = user.get("library_id")
    if not library_id:
        raise HTTPException(status_code=400, detail="No library associated with this account")
    return library_id


def _seat_sort_key(seat: dict):
    number = seat.get("seat_number", "A-0")
    prefix, sep, tail = number.rpartition("-")
    if sep and tail.isdigit():
        return (prefix, int(tail))
    return (number, 0)


@router.get("")
@router.get("/")
async def get_seats(shift: Optional[str] = None, user: dict = Depends(get_current_user)):
    db = get_db()
    lib = _require_library_id(user)
    query = {"library_id": lib}
    if shift:
        query["shift"] = shift
    seats = await db.seats.find(query, {"_id": 0}).to_list(1000)

    user_ids = list({s["assigned_user_id"] for s in seats if s.get("assigned_user_id")})
    users_by_id = {}
    if user_ids:
        users = await db.users.find(
            {"user_id": {"$in": user_ids}, "library_id": lib},
            {"_id": 0, "user_id": 1, "name": 1},
        ).to_list(len(user_ids))
        users_by_id = {u["user_id"]: u.get("name") for u in users}

    for seat in seats:
        uid = seat.get("assigned_user_id")
        seat["assigned_user_name"] = users_by_id.get(uid) if uid else None
    seats.sort(key=_seat_sort_key)
    return seats


@router.post("")
@router.post("/")
async def create_seat(seat_in: SeatBase, admin: dict = Depends(get_current_admin)):
    db = get_db()
    lib = _require_library_id(admin)
    dup = await db.seats.find_one(
        {"library_id": lib, "shift": seat_in.shift, "seat_number": seat_in.seat_number}
    )
    if dup:
        raise HTTPException(
            status_code=400,
            detail=f"Seat {seat_in.seat_number} already exists in {seat_in.shift}",
        )

    seat = Seat(**seat_in.model_dump())
    doc = seat.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    doc["updated_at"] = doc["updated_at"].isoformat()
    doc["library_id"] = lib
    doc["is_permanent"] = bool(doc.get("assigned_user_id"))
    doc["assigned_for_date"] = None

    await db.seats.insert_one(doc)
    return_doc = {**doc}
    return_doc.pop("_id", None)
    return return_doc


@router.post("/bulk")
async def bulk_add_seats(data: SeatBulkAdd, admin: dict = Depends(get_current_admin)):
    db = get_db()
    lib = _require_library_id(admin)
    if data.count < 1 or data.count > 200:
        raise HTTPException(status_code=400, detail="Count must be between 1 and 200")

    existing = await db.seats.find(
        {"library_id": lib, "shift": data.shift}, {"_id": 0, "seat_number": 1}
    ).to_list(1000)
    used = set()
    for s in existing:
        prefix, sep, tail = s["seat_number"].rpartition("-")
        if sep and prefix == data.prefix and tail.isdigit():
            used.add(int(tail))

    docs = []
    next_num = 1
    for _ in range(data.count):
        while next_num in used:
            next_num += 1
        used.add(next_num)
        seat = Seat(seat_number=f"{data.prefix}-{next_num}", zone=data.zone, shift=data.shift)
        doc = seat.model_dump()
        doc["created_at"] = doc["created_at"].isoformat()
        doc["updated_at"] = doc["updated_at"].isoformat()
        doc["library_id"] = lib
        doc["is_permanent"] = False
        doc["assigned_for_date"] = None
        docs.append(doc)

    await db.seats.insert_many(docs)
    for d in docs:
        d.pop("_id", None)
    return {"created": len(docs), "seats": docs}


@router.put("/{seat_id}")
async def assign_seat(seat_id: str, assign_data: SeatAssign, admin: dict = Depends(get_current_admin)):
    """Owner-only: permanently lock a seat to a student, or explicitly release/reassign it."""
    db = get_db()
    lib = _require_library_id(admin)
    seat = await db.seats.find_one({"seat_id": seat_id, "library_id": lib})
    if not seat:
        raise HTTPException(status_code=404, detail="Seat not found")

    now_iso = datetime.now(timezone.utc).isoformat()
    if assign_data.assigned_user_id:
        student = await db.users.find_one(
            {"user_id": assign_data.assigned_user_id, "library_id": lib}
        )
        if not student:
            raise HTTPException(status_code=404, detail="Student not found in your library")
        other = await db.seats.find_one(
            {
                "library_id": lib,
                "assigned_user_id": assign_data.assigned_user_id,
                "seat_id": {"$ne": seat_id},
            }
        )
        if other:
            raise HTTPException(status_code=400, detail=f"Student already holds seat {other['seat_number']}")
        new_status = "OCCUPIED"
        is_permanent = True
    else:
        new_status = "VACANT" if assign_data.status in (None, "OCCUPIED", "VACANT", "AVAILABLE") else assign_data.status
        is_permanent = False

    update_data = {
        "assigned_user_id": assign_data.assigned_user_id,
        "status": new_status,
        "is_permanent": is_permanent,
        "assigned_for_date": None,
        "updated_at": now_iso,
    }

    await db.seats.update_one({"seat_id": seat_id, "library_id": lib}, {"$set": update_data})
    return await db.seats.find_one({"seat_id": seat_id, "library_id": lib}, {"_id": 0})


@router.delete("/{seat_id}")
async def delete_seat(seat_id: str, admin: dict = Depends(get_current_admin)):
    db = get_db()
    lib = _require_library_id(admin)
    seat = await db.seats.find_one({"seat_id": seat_id, "library_id": lib})
    if not seat:
        raise HTTPException(status_code=404, detail="Seat not found")
    if seat.get("assigned_user_id") or seat.get("status") == "OCCUPIED":
        raise HTTPException(status_code=400, detail="Cannot remove an allotted/occupied seat")
    await db.seats.delete_one({"seat_id": seat_id, "library_id": lib})
    return {"message": "Seat removed"}