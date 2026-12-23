import sys
import asyncio
import os
import random
from pathlib import Path

sys.path.append(str(Path(__file__).parent.parent))

from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext
from datetime import datetime, timezone, timedelta
import uuid

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

FIRST = ["Aarav", "Diya", "Vivaan", "Ananya", "Ishaan", "Meera", "Kabir", "Sara", "Reyansh", "Aisha",
         "Arjun", "Kavya", "Advik", "Riya", "Rudra", "Naina", "Aryan", "Tanya", "Dhruv", "Isha",
         "Nikhil", "Pooja", "Rohan", "Sneha", "Manav", "Anjali", "Yash", "Priya", "Karan", "Neha"]
LAST = ["Sharma", "Verma", "Gupta", "Patel", "Singh", "Nair", "Iyer", "Khan", "Reddy", "Joshi"]

BOOKS = [
    ("Clean Code", "Robert C. Martin", "Computer Science"),
    ("Atomic Habits", "James Clear", "Self-Help"),
    ("Indian Polity", "M. Laxmikanth", "Civil Services"),
    ("Modern History of India", "Bipan Chandra", "History"),
    ("Quantitative Aptitude", "R.S. Aggarwal", "Competitive Exams"),
    ("Objective General English", "S.P. Bakshi", "Language"),
    ("Concepts of Physics Vol 1", "H.C. Verma", "Physics"),
    ("Organic Chemistry", "Morrison & Boyd", "Chemistry"),
    ("Higher Algebra", "Hall & Knight", "Mathematics"),
    ("Indian Economy", "Ramesh Singh", "Economics"),
    ("Sapiens", "Yuval Noah Harari", "History"),
    ("Deep Work", "Cal Newport", "Productivity"),
    ("Thinking Fast and Slow", "Daniel Kahneman", "Psychology"),
    ("The Pragmatic Programmer", "Hunt & Thomas", "Computer Science"),
    ("Wings of Fire", "A.P.J. Abdul Kalam", "Biography"),
    ("Environment and Ecology", "Majid Husain", "Civil Services"),
    ("General Studies Manual", "TMH", "Competitive Exams"),
    ("Fundamentals of Physics", "Halliday & Resnick", "Physics"),
    ("Let Us C", "Yashavant Kanetkar", "Computer Science"),
    ("The Almanack of Naval Ravikant", "Eric Jorgenson", "Self-Help"),
]

SHIFTS = ["Morning", "Evening", "Full Day"]
SEAT_PLAN = [("A", "Quiet Cabin", "Morning", 16), ("B", "Main Hall", "Evening", 14), ("C", "Reading Lounge", "Full Day", 10)]


async def seed_data(reset: bool = False):
    mongo_url = os.environ['MONGO_URL']
    db_name = os.environ['DB_NAME']
    client = AsyncIOMotorClient(mongo_url)
    db = client[db_name]

    print("Seeding database...")

    if reset:
        for coll in ["seats", "books", "book_issues", "fees", "attendance", "notifications", "qr_tokens"]:
            await db[coll].delete_many({})
        await db.users.delete_many({"role": "STUDENT", "email": {"$ne": "student@demo.com"}})
        print("Cleared demo collections.")

    # Admin / owner
    admin_email = "sheeba@pinsecacademy.com"
    if not await db.users.find_one({"email": admin_email}):
        await db.users.insert_one({
            "user_id": f"user_{uuid.uuid4().hex[:12]}",
            "email": admin_email,
            "name": "Sheeba Admin",
            "role": "ADMIN",
            "hashed_password": pwd_context.hash("Admin@123!"),
            "is_active": True,
            "approval_status": "APPROVED",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        print("Admin user created.")

    # Auto-verify seeded library so directory works out-of-the-box
    await db.libraries.update_many(
        {"verification_status": {"$exists": False}},
        {"$set": {"verification_status": "VERIFIED",
                   "verified_at": datetime.now(timezone.utc).isoformat()}},
    )

    # Ensure subscriptions exist
    async for lib in db.libraries.find({}, {"library_id": 1, "_id": 0}):
        if not await db.subscriptions.find_one({"library_id": lib["library_id"]}):
            await db.subscriptions.insert_one({
                "subscription_id": f"sub_{uuid.uuid4().hex[:12]}",
                "library_id": lib["library_id"],
                "monthly_amount": 249.0,
                "status": "TRIAL",
                "next_due_date": None,
                "last_paid_at": None,
                "created_at": datetime.now(timezone.utc).isoformat(),
            })

    # Demo student
    demo = await db.users.find_one({"email": "student@demo.com"})
    if not demo:
        demo_id = f"user_{uuid.uuid4().hex[:12]}"
        await db.users.insert_one({
            "user_id": demo_id,
            "email": "student@demo.com",
            "name": "Demo Student",
            "role": "STUDENT",
            "hashed_password": pwd_context.hash("Student@123!"),
            "phone": "+91 98100 00001",
            "student_number": "LIB-1001",
            "shift": "Morning",
            "monthly_fee": 1200.0,
            "is_active": True,
            "approval_status": "APPROVED",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        demo = await db.users.find_one({"user_id": demo_id})
    else:
        await db.users.update_one({"user_id": demo["user_id"]}, {"$set": {
            "phone": demo.get("phone") or "+91 98100 00001",
            "student_number": demo.get("student_number") or "LIB-1001",
            "shift": demo.get("shift") or "Morning",
            "monthly_fee": demo.get("monthly_fee") or 1200.0,
        }})

    # Students
    student_count = await db.users.count_documents({"role": "STUDENT"})
    if student_count < 25:
        random.seed(7)
        docs = []
        for i in range(29):
            name = f"{FIRST[i % len(FIRST)]} {LAST[i % len(LAST)]}"
            docs.append({
                "user_id": f"user_{uuid.uuid4().hex[:12]}",
                "email": f"{FIRST[i % len(FIRST)].lower()}.{LAST[i % len(LAST)].lower()}{i}@student.demo",
                "name": name,
                "role": "STUDENT",
                "hashed_password": pwd_context.hash("Student@123!"),
                "phone": f"+91 9{random.randint(100000000, 999999999)}",
                "student_number": f"LIB-{1002 + i}",
                "shift": SHIFTS[i % 3],
                "monthly_fee": float(random.choice([800, 1000, 1200, 1500])),
                "is_active": True,
                "approval_status": "APPROVED",
                "created_at": (datetime.now(timezone.utc) - timedelta(days=random.randint(5, 200))).isoformat(),
            })
        await db.users.insert_many(docs)
        print(f"Seeded {len(docs)} students.")

    students = await db.users.find({"role": "STUDENT", "is_active": True}, {"_id": 0}).to_list(500)

    # Seats
    if await db.seats.count_documents({}) < 20:
        await db.seats.delete_many({})
        seats = []
        for prefix, zone, shift, count in SEAT_PLAN:
            for i in range(1, count + 1):
                seats.append({
                    "seat_id": f"seat_{uuid.uuid4().hex[:12]}",
                    "seat_number": f"{prefix}-{i}",
                    "zone": zone,
                    "shift": shift,
                    "status": "VACANT",
                    "assigned_user_id": None,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                })
        await db.seats.insert_many(seats)

        # Assign roughly 70% of seats to students of the matching shift
        all_seats = await db.seats.find({}, {"_id": 0}).to_list(500)
        pool = {s: [st for st in students if st.get("shift") == s] for s in SHIFTS}
        used = set()
        for seat in all_seats:
            candidates = [st for st in pool[seat["shift"]] if st["user_id"] not in used]
            if candidates and random.random() < 0.72:
                chosen = candidates[0]
                used.add(chosen["user_id"])
                await db.seats.update_one(
                    {"seat_id": seat["seat_id"]},
                    {"$set": {"status": "OCCUPIED", "assigned_user_id": chosen["user_id"]}},
                )
        print(f"Seeded {len(seats)} seats with assignments.")

    # Books
    if await db.books.count_documents({}) < 15:
        await db.books.delete_many({})
        books = []
        for title, author, category in BOOKS:
            total = random.randint(1, 4)
            books.append({
                "book_id": f"book_{uuid.uuid4().hex[:12]}",
                "title": title,
                "author": author,
                "category": category,
                "total_copies": total,
                "available_copies": total,
                "created_at": datetime.now(timezone.utc).isoformat(),
            })
        await db.books.insert_many(books)
        print(f"Seeded {len(books)} books.")

    # Book issues (a few active, incl. one for the demo student)
    if await db.book_issues.count_documents({}) == 0:
        books = await db.books.find({}, {"_id": 0}).to_list(100)
        targets = [demo] + random.sample(students, min(6, len(students)))
        for idx, st in enumerate(targets):
            book = books[idx % len(books)]
            issued_at = datetime.now(timezone.utc) - timedelta(days=random.randint(0, 10))
            await db.book_issues.insert_one({
                "issue_id": f"issue_{uuid.uuid4().hex[:12]}",
                "book_id": book["book_id"],
                "user_id": st["user_id"],
                "issued_at": issued_at.isoformat(),
                "due_date": (issued_at + timedelta(days=14)).isoformat(),
                "returned_at": None,
                "status": "ISSUED",
            })
            await db.books.update_one({"book_id": book["book_id"]}, {"$inc": {"available_copies": -1}})
        print("Seeded book issues.")

    # Fees for the last 3 months
    if await db.fees.count_documents({}) < 20:
        await db.fees.delete_many({})
        now = datetime.now(timezone.utc)
        months = []
        for back in range(2, -1, -1):
            m = (now.replace(day=1) - timedelta(days=back * 30)).strftime("%Y-%m")
            if m not in months:
                months.append(m)
        fees = []
        for st in students:
            amount = float(st.get("monthly_fee") or 1000)
            for i, month in enumerate(months):
                is_current = i == len(months) - 1
                paid = not is_current or random.random() < 0.55
                doc = {
                    "fee_id": f"fee_{uuid.uuid4().hex[:12]}",
                    "user_id": st["user_id"],
                    "amount": amount,
                    "month": month,
                    "due_date": f"{month}-05",
                    "status": "PAID" if paid else "PENDING",
                    "payment_method": "CASH" if paid else None,
                    "paid_at": f"{month}-04T10:00:00+00:00" if paid else None,
                    "receipt_number": f"REC-{uuid.uuid4().hex[:6].upper()}" if paid else None,
                    "created_at": f"{month}-01T00:00:00+00:00",
                }
                fees.append(doc)
        await db.fees.insert_many(fees)
        print(f"Seeded {len(fees)} fee records.")

    # Attendance for today + history
    if await db.attendance.count_documents({}) < 20:
        records = []
        for day_back in range(0, 7):
            day = datetime.now(timezone.utc) - timedelta(days=day_back)
            date_str = day.strftime("%Y-%m-%d")
            attendees = random.sample(students, min(len(students), random.randint(8, 18)))
            for st in attendees:
                check_in = day.replace(hour=random.randint(7, 11), minute=random.randint(0, 59))
                closed = day_back > 0 or random.random() < 0.5
                records.append({
                    "attendance_id": f"att_{uuid.uuid4().hex[:12]}",
                    "user_id": st["user_id"],
                    "date": date_str,
                    "check_in_time": check_in.isoformat(),
                    "check_out_time": (check_in + timedelta(hours=random.randint(2, 6))).isoformat() if closed else None,
                    "method": random.choice(["QR", "MANUAL"]),
                    "status": "PRESENT",
                })
        await db.attendance.insert_many(records)
        print(f"Seeded {len(records)} attendance records.")

    print("Seeding complete.")


if __name__ == "__main__":
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parent.parent / '.env')
    asyncio.run(seed_data(reset="--reset" in sys.argv))
