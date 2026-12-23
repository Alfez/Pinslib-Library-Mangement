"""One-time migration: create the platform super admin, the first library, and backfill library_id."""
import sys
import asyncio
import os
import secrets
from pathlib import Path

sys.path.append(str(Path(__file__).parent.parent))

from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext
from datetime import datetime, timezone
import uuid

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

SUPER_ADMIN_EMAIL = "Alfez@pinsecacademy.com"
SUPER_ADMIN_PASSWORD = "Alfez@123"
OWNER_EMAIL = "sheeba@pinsecacademy.com"


async def migrate():
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    now = datetime.now(timezone.utc).isoformat()

    # Platform super admin
    if not await db.users.find_one({"email": SUPER_ADMIN_EMAIL}):
        await db.users.insert_one({
            "user_id": f"user_{uuid.uuid4().hex[:12]}",
            "email": SUPER_ADMIN_EMAIL,
            "name": "Platform Control",
            "role": "SUPER_ADMIN",
            "hashed_password": pwd_context.hash(SUPER_ADMIN_PASSWORD),
            "is_active": True,
            "status": "ACTIVE",
            "approval_status": "APPROVED",
            "created_at": now,
        })
        print("Super admin created.")

    owner = await db.users.find_one({"email": OWNER_EMAIL})
    if not owner:
        print("Owner account missing, run seed.py first.")
        return

    library = await db.libraries.find_one({"owner_user_id": owner["user_id"]})
    if not library:
        library = {
            "library_id": f"lib_{uuid.uuid4().hex[:12]}",
            "name": "Pinsec Academy Library",
            "code": "PINSEC-4821",
            "owner_user_id": owner["user_id"],
            "status": "ACTIVE",
            "attendance_code": secrets.token_urlsafe(9),
            "address": None,
            "created_at": now,
        }
        await db.libraries.insert_one(library)
        print(f"Library created: {library['name']} ({library['code']})")

    lib_id = library["library_id"]

    # Link every existing user (except the super admin) to this library
    r = await db.users.update_many(
        {"role": {"$in": ["ADMIN", "STUDENT"]}, "library_id": {"$in": [None]}},
        {"$set": {"library_id": lib_id, "library_code": library["code"]}},
    )
    r2 = await db.users.update_many(
        {"role": {"$in": ["ADMIN", "STUDENT"]}, "library_id": {"$exists": False}},
        {"$set": {"library_id": lib_id, "library_code": library["code"]}},
    )
    print(f"Users linked to library: {r.modified_count + r2.modified_count}")

    await db.users.update_many({"status": {"$exists": False}}, {"$set": {"status": "ACTIVE"}})

    for coll in ["seats", "books", "book_issues", "fees", "attendance"]:
        res = await db[coll].update_many({"library_id": {"$exists": False}}, {"$set": {"library_id": lib_id}})
        print(f"{coll}: {res.modified_count} docs scoped")

    print("Migration complete.")
    print(f"SUPER ADMIN -> {SUPER_ADMIN_EMAIL} / {SUPER_ADMIN_PASSWORD}")
    print(f"LIBRARY CODE -> {library['code']}")


if __name__ == "__main__":
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parent.parent / ".env")
    asyncio.run(migrate())
