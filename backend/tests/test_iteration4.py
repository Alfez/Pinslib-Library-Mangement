"""Iteration 4 - Bibliotheca Pro new-feature backend regression.

Covers:
- Attendance /check-in once-per-day with auto seat assignment
- Attendance /mark via library QR code, one-per-day enforcement
- GET /api/attendance/today (seat_number + shift)
- POST /api/attendance/{id}/change-seat (vacant OK, occupied 400)
- Owner remove -> student rejoin via /register (rejoined=true, PENDING)
- Owner /reinstate for LEFT/REMOVED students; 400 for ACTIVE
- DELETE /api/books/{book_id} (allowed vacant, 400 when copies issued)
"""
import os
import uuid
import pytest
import requests
from datetime import datetime, timezone

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "sheeba@pinsecacademy.com"
ADMIN_PASS = "Admin@123!"
STU_EMAIL = "student@demo.com"
STU_PASS = "Student@123!"
LIBRARY_CODE = "PINSEC-4821"


def _login(email, password):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    tok = r.json().get("session_token")
    if tok and "session_token" not in s.cookies.get_dict():
        s.cookies.set("session_token", tok)
    return s, r.json()["user"]


def _clear_today_attendance(admin, user_id):
    """Wipe today's attendance record for the student (and release any locked seat)."""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    records = admin.get(f"{API}/attendance/today").json()
    for r in records:
        if r.get("user_id") == user_id and r.get("date") == today:
            # release the seat first
            if r.get("seat_id"):
                # no direct release endpoint - we PUT the seat to VACANT via seats API
                admin.put(f"{API}/seats/{r['seat_id']}", json={
                    "status": "VACANT", "assigned_user_id": None
                })
    # Also purge the DB entry directly through admin DB? We don't have that endpoint,
    # so we mutate via a raw HTTP admin-only helper if available; otherwise skip and
    # rely on tests being run once per UTC day.
    # As a workaround: call an internal endpoint if defined.


@pytest.fixture(scope="module")
def admin_client():
    s, _ = _login(ADMIN_EMAIL, ADMIN_PASS)
    return s


@pytest.fixture(scope="module")
def student_client():
    s, u = _login(STU_EMAIL, STU_PASS)
    return s, u


@pytest.fixture(scope="module", autouse=True)
def reset_attendance(admin_client, student_client):
    """Best-effort: delete today's attendance record for student@demo directly in Mongo."""
    from pymongo import MongoClient
    import os as _os
    with open("/app/backend/.env") as f:
        env = dict(l.strip().split("=", 1) for l in f if "=" in l and not l.startswith("#"))
    mongo_url = env.get("MONGO_URL", "").strip('"')
    db_name = env.get("DB_NAME", "").strip('"')
    client = MongoClient(mongo_url)
    db = client[db_name]
    _, stu = student_client
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    # release any seat locked to this student
    db.seats.update_many({"assigned_user_id": stu["user_id"]},
                         {"$set": {"status": "VACANT", "assigned_user_id": None,
                                   "assigned_for_date": None}})
    db.attendance.delete_many({"user_id": stu["user_id"], "date": today})
    yield


# ---------------- Attendance ----------------
class TestAttendanceCheckIn:
    def test_check_in_once_returns_seat(self, student_client):
        s, stu = student_client
        r = s.post(f"{API}/attendance/check-in", json={"method": "MANUAL"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body.get("seat_id"), f"expected seat_id in response, got {body}"
        assert body.get("seat_number"), f"expected seat_number, got {body}"
        assert body.get("date") == datetime.now(timezone.utc).strftime("%Y-%m-%d")

    def test_check_in_second_time_400(self, student_client):
        s, _ = student_client
        r = s.post(f"{API}/attendance/check-in", json={"method": "MANUAL"})
        assert r.status_code == 400, r.text
        assert "already marked" in r.json().get("detail", "").lower()

    def test_today_lists_seat_and_shift(self, admin_client, student_client):
        _, stu = student_client
        r = admin_client.get(f"{API}/attendance/today")
        assert r.status_code == 200, r.text
        recs = r.json()
        mine = [x for x in recs if x.get("user_id") == stu["user_id"]]
        assert mine, "student's record not in today's list"
        m = mine[0]
        assert m.get("seat_number"), f"seat_number missing: {m}"
        assert "shift" in m


class TestAttendanceChangeSeat:
    def test_change_seat_to_vacant(self, admin_client, student_client):
        _, stu = student_client
        recs = admin_client.get(f"{API}/attendance/today").json()
        mine = next(x for x in recs if x.get("user_id") == stu["user_id"])
        att_id = mine["attendance_id"]
        old_seat_id = mine.get("seat_id")

        seats = admin_client.get(f"{API}/seats/").json()
        vacant = next(
            (s for s in seats
             if s.get("status") == "VACANT" and s.get("shift") == mine.get("shift")
             and s["seat_id"] != old_seat_id),
            None,
        )
        if not vacant:
            vacant = next(
                (s for s in seats if s.get("status") == "VACANT" and s["seat_id"] != old_seat_id),
                None,
            )
        if not vacant:
            pytest.skip("no vacant seat to move to")

        r = admin_client.post(f"{API}/attendance/{att_id}/change-seat",
                              json={"seat_id": vacant["seat_id"]})
        assert r.status_code == 200, r.text
        assert r.json().get("seat_number") == vacant["seat_number"]

        # verify new seat OCCUPIED, old seat VACANT
        after = admin_client.get(f"{API}/seats/").json()
        new_seat = next(s for s in after if s["seat_id"] == vacant["seat_id"])
        assert new_seat["status"] == "OCCUPIED"
        assert new_seat["assigned_user_id"] == stu["user_id"]
        if old_seat_id:
            old = next(s for s in after if s["seat_id"] == old_seat_id)
            assert old["status"] == "VACANT"
            assert old.get("assigned_user_id") in (None, "")

    def test_change_seat_to_occupied_by_other_400(self, admin_client, student_client):
        _, stu = student_client
        recs = admin_client.get(f"{API}/attendance/today").json()
        mine = next(x for x in recs if x.get("user_id") == stu["user_id"])
        att_id = mine["attendance_id"]

        seats = admin_client.get(f"{API}/seats/").json()
        # occupied seat owned by someone else
        other = next(
            (s for s in seats
             if s.get("status") == "OCCUPIED"
             and s.get("assigned_user_id")
             and s.get("assigned_user_id") != stu["user_id"]),
            None,
        )
        if not other:
            pytest.skip("no occupied-by-other seat available")
        r = admin_client.post(f"{API}/attendance/{att_id}/change-seat",
                              json={"seat_id": other["seat_id"]})
        assert r.status_code == 400, r.text
        assert "occupied" in r.json().get("detail", "").lower()


class TestAttendanceMarkQR:
    def test_mark_via_qr_enforces_one_per_day(self, admin_client, student_client):
        # student has already checked in above -> mark via QR should now 400
        s, _ = student_client
        code = admin_client.get(f"{API}/attendance/library-qr").json()["code"]
        r = s.post(f"{API}/attendance/mark", json={"code": code})
        assert r.status_code == 400
        assert "already" in r.json().get("detail", "").lower()


# ---------------- Rejoin + Reinstate ----------------
class TestRejoinFlow:
    tmp_email = None
    tmp_user_id = None

    def test_setup_register_and_approve(self, admin_client):
        email = f"TEST_rejoin_{uuid.uuid4().hex[:6]}@demo.test"
        r = requests.post(f"{API}/auth/register", json={
            "email": email, "password": "Pass@1234", "name": "TEST Rejoin",
            "phone": "9111000000", "library_code": LIBRARY_CODE
        })
        assert r.status_code == 200, r.text
        uid = r.json()["user_id"]
        # approve so we can then remove
        ra = admin_client.post(f"{API}/students/{uid}/approve",
                               json={"shift": "Morning", "monthly_fee": 400})
        assert ra.status_code == 200
        TestRejoinFlow.tmp_email = email
        TestRejoinFlow.tmp_user_id = uid

    def test_remove_and_rejoin(self, admin_client):
        assert TestRejoinFlow.tmp_user_id
        r = admin_client.post(f"{API}/students/{TestRejoinFlow.tmp_user_id}/remove")
        assert r.status_code == 200, r.text

        # rejoin with same email + library code
        rr = requests.post(f"{API}/auth/register", json={
            "email": TestRejoinFlow.tmp_email, "password": "Pass@1234",
            "name": "TEST Rejoin V2", "phone": "9111000000",
            "library_code": LIBRARY_CODE
        })
        assert rr.status_code == 200, rr.text
        body = rr.json()
        assert body.get("rejoined") is True
        assert body.get("approval_status") == "PENDING"
        assert body["user_id"] == TestRejoinFlow.tmp_user_id

    def test_reinstate_active_returns_400(self, admin_client, student_client):
        _, stu = student_client
        # student@demo.com is APPROVED
        r = admin_client.post(f"{API}/students/{stu['user_id']}/reinstate")
        assert r.status_code == 400
        assert "active" in r.json().get("detail", "").lower()

    def test_reinstate_removed_student(self, admin_client):
        # create + approve + remove a fresh student, then reinstate
        email = f"TEST_reinst_{uuid.uuid4().hex[:6]}@demo.test"
        rr = requests.post(f"{API}/auth/register", json={
            "email": email, "password": "Pass@1234", "name": "TEST Reinst",
            "phone": "9111222333", "library_code": LIBRARY_CODE
        })
        assert rr.status_code == 200, rr.text
        uid = rr.json()["user_id"]
        admin_client.post(f"{API}/students/{uid}/approve",
                          json={"shift": "Morning", "monthly_fee": 400})
        admin_client.post(f"{API}/students/{uid}/remove")

        rein = admin_client.post(f"{API}/students/{uid}/reinstate")
        assert rein.status_code == 200, rein.text

        # verify status is PENDING
        det = admin_client.get(f"{API}/students/{uid}").json()
        assert det["approval_status"] == "PENDING"


# ---------------- Book delete ----------------
class TestBookDelete:
    def test_delete_book_with_no_issues(self, admin_client):
        # create a book, then delete it
        r = admin_client.post(f"{API}/books/", json={
            "title": f"TEST_DELETE_{uuid.uuid4().hex[:6]}",
            "author": "T", "isbn": None, "category": "GENERAL", "total_copies": 1
        })
        assert r.status_code == 200, r.text
        bid = r.json()["book_id"]
        rd = admin_client.delete(f"{API}/books/{bid}")
        assert rd.status_code == 200, rd.text
        # verify not in list
        after = admin_client.get(f"{API}/books/").json()
        assert not any(b["book_id"] == bid for b in after)

    def test_delete_book_with_active_issue_400(self, admin_client, student_client):
        _, stu = student_client
        # create a book with 1 copy
        r = admin_client.post(f"{API}/books/", json={
            "title": f"TEST_ISSUED_{uuid.uuid4().hex[:6]}",
            "author": "T", "isbn": None, "category": "GENERAL", "total_copies": 1
        })
        assert r.status_code == 200, r.text
        bid = r.json()["book_id"]

        # issue to student
        ri = admin_client.post(f"{API}/books/issue", json={
            "book_id": bid, "user_id": stu["user_id"], "days": 7
        })
        assert ri.status_code == 200, ri.text
        issue_id = ri.json()["issue_id"]

        # delete refused
        rd = admin_client.delete(f"{API}/books/{bid}")
        assert rd.status_code == 400
        assert "issued" in rd.json().get("detail", "").lower()

        # return + delete for cleanup
        admin_client.post(f"{API}/books/return/{issue_id}")
        admin_client.delete(f"{API}/books/{bid}")
