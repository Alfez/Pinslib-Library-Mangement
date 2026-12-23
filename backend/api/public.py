from fastapi import APIRouter, HTTPException, Response
import os
import re
from typing import Optional
from urllib.parse import quote
from xml.sax.saxutils import escape
from core.database import get_db
from core.storage import get_object

router = APIRouter(redirect_slashes=False)

PUBLIC_FIELDS = {
    "_id": 0,
    "library_id": 1,
    "name": 1,
    "code": 1,
    "city": 1,
    "state": 1,
    "country": 1,
    "pincode": 1,
    "address": 1,
    "phone": 1,
    "contact_email": 1,
    "description": 1,
    "opens_at": 1,
    "closes_at": 1,
    "fees": 1,
    "facilities": 1,
    "maps_link": 1,
    "photos": 1,
    "logo_path": 1,
}


async def _seat_summary(library_id: str):
    db = get_db()
    total = await db.seats.count_documents({"library_id": library_id})
    occupied = await db.seats.count_documents({"library_id": library_id, "status": "OCCUPIED"})
    by_shift = {}
    for shift in ("Morning", "Evening", "Full Day"):
        s_total = await db.seats.count_documents({"library_id": library_id, "shift": shift})
        s_occ = await db.seats.count_documents(
            {"library_id": library_id, "shift": shift, "status": "OCCUPIED"}
        )
        by_shift[shift] = {"total": s_total, "available": s_total - s_occ}
    return {"total_seats": total, "available_seats": total - occupied, "by_shift": by_shift}


async def _rating_summary(library_id: str):
    db = get_db()
    cursor = db.reviews.aggregate([
        {"$match": {"library_id": library_id}},
        {"$group": {"_id": None, "avg": {"$avg": "$rating"}, "count": {"$sum": 1}}},
    ])
    rows = await cursor.to_list(1)
    if not rows:
        return {"average": None, "count": 0}
    return {"average": round(rows[0]["avg"], 1), "count": rows[0]["count"]}


@router.get("/libraries")
async def list_public_libraries(
    q: Optional[str] = None,
    city: Optional[str] = None,
    state: Optional[str] = None,
    country: Optional[str] = None,
):
    db = get_db()
    query: dict = {"is_listed": True, "status": "ACTIVE", "verification_status": "VERIFIED"}
    for field, value in (("city", city), ("state", state), ("country", country)):
        if value and value.strip():
            query[field] = {"$regex": f"^{value.strip()}$", "$options": "i"}
    if q and q.strip():
        rx = {"$regex": q.strip(), "$options": "i"}
        query["$or"] = [
            {"name": rx}, {"city": rx}, {"state": rx}, {"country": rx},
            {"address": rx}, {"description": rx}, {"code": rx},
        ]

    libs = await db.libraries.find(query, PUBLIC_FIELDS).sort("name", 1).to_list(200)
    for lib in libs:
        lib["seats"] = await _seat_summary(lib["library_id"])
        lib["rating"] = await _rating_summary(lib["library_id"])
    libs.sort(key=lambda x: -(x["rating"]["average"] or 0))
    return libs


@router.get("/locations")
async def public_locations():
    db = get_db()
    query = {"is_listed": True, "status": "ACTIVE", "verification_status": "VERIFIED"}
    return {
        "cities": sorted([c for c in await db.libraries.distinct("city", query) if c]),
        "states": sorted([s for s in await db.libraries.distinct("state", query) if s]),
        "countries": sorted([c for c in await db.libraries.distinct("country", query) if c]),
    }


@router.get("/libraries/photo/{path:path}")
async def public_photo(path: str):
    db = get_db()
    lib = await db.libraries.find_one({"$or": [{"photos.path": path}, {"logo_path": path}]})
    if not lib:
        raise HTTPException(status_code=404, detail="Image not found")
    data, content_type = get_object(path)
    return Response(content=data, media_type=content_type, headers={"Cache-Control": "public, max-age=86400"})


@router.get("/libraries/{code}")
async def public_library_detail(code: str):
    db = get_db()
    lib = await db.libraries.find_one(
        {"code": code.strip().upper(), "is_listed": True, "status": "ACTIVE",
         "verification_status": "VERIFIED"}, PUBLIC_FIELDS
    )
    if not lib:
        raise HTTPException(status_code=404, detail="This library is not listed publicly")
    lib["seats"] = await _seat_summary(lib["library_id"])
    lib["rating"] = await _rating_summary(lib["library_id"])
    return lib


STATIC_PAGES = (("/", "daily", "1.0"), ("/library-management-software", "weekly", "0.9"),
                ("/study-libraries", "weekly", "0.9"), ("/login", "monthly", "0.5"),
                ("/privacy-policy", "yearly", "0.3"), ("/terms-and-conditions", "yearly", "0.3"))

INDIAN_STATES = (
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
    "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
    "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
    "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh",
    "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
)


def _state_slug(name: str) -> str:
    return re.sub(r"(^-|-$)", "", re.sub(r"[^a-z0-9]+", "-", name.lower().replace("&", "and")))


@router.get("/sitemap.xml")
async def sitemap():
    base = os.environ["PUBLIC_SITE_URL"].rstrip("/")
    db = get_db()
    query = {"is_listed": True, "status": "ACTIVE", "verification_status": "VERIFIED"}
    codes = [lib["code"] for lib in await db.libraries.find(query, {"_id": 0, "code": 1}).to_list(5000) if lib.get("code")]
    entries = [(path, freq, prio) for path, freq, prio in STATIC_PAGES]
    entries += [(f"/study-libraries/{_state_slug(s)}", "weekly", "0.7") for s in INDIAN_STATES]
    entries += [(f"/library/{quote(code)}", "weekly", "0.8") for code in sorted(codes)]
    urls = "".join(
        f"<url><loc>{escape(base + path)}</loc><changefreq>{freq}</changefreq><priority>{prio}</priority></url>"
        for path, freq, prio in entries
    )
    xml = f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>'
    return Response(content=xml, media_type="application/xml", headers={"Cache-Control": "public, max-age=3600"})


@router.get("/libraries/{code}/reviews")
async def public_library_reviews(code: str):
    db = get_db()
    lib = await db.libraries.find_one(
        {"code": code.strip().upper(), "is_listed": True, "verification_status": "VERIFIED"}
    )
    if not lib:
        raise HTTPException(status_code=404, detail="This library is not listed publicly")
    return await db.reviews.find(
        {"library_id": lib["library_id"]}, {"_id": 0, "user_id": 0}
    ).sort("created_at", -1).to_list(200)
