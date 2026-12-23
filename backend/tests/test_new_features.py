"""Backend tests for the new Bibliotheca Pro features (iteration 4).

Covers:
- Dashboard live stats (admin + student)
- Seat bulk add / assign / delete (incl. occupied refusal + duplicate holder)
- Students CRUD (create/detail/update/deactivate + auto LIB-XXXX)
- Fees generate-invoices (idempotent), mark paid
- Attendance QR token, /scan (invalid/expired), /desk-scan (valid/invalid)
- Notifications listing + mark all read
- Cron endpoints auth (401 no header, 401 wrong secret, 200 correct) + reminder idempotency
"""
import os
import time
import uuid
import secrets as pysecrets
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://libtrack-central.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"
CRON_SECRET = None  # loaded from backend/.env at import time

# read secret from backend/.env
try:
    with open("/app/backend/.env") as f:
        for line in f:
            if line.startswith("WEBHOOK_CRON_SECRET="):
                CRON_SECRET = line.split("=", 1)[1].strip().strip('"')
                break
except Exception:
    pass

ADMIN_EMAIL = "sheeba@pinsecacademy.com"
ADMIN_PASS = "Admin@123!"
STU_EMAIL = "student@demo.com"
STU_PASS = "Student@123!"


def _login(email, password):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    tok = r.json().get("session_token")
    if tok and "session_token" not in s.cookies.get_dict():
        s.cookies.set("session_token", tok)
    return s, r.json()["user"]


@pytest.fixture(scope="module")
def admin_client():
    s, u = _login(ADMIN_EMAIL, ADMIN_PASS)
    return s


@pytest.fixture(scope="module")
def student_client():
    s, u = _login(STU_EMAIL, STU_PASS)
    return s, u


# ---------------- Dashboard ----------------
class TestDashboard:
    def test_admin_stats_live(self, admin_client):
        r = admin_client.get(f"{API}/dashboard/admin-stats")
        assert r.status_code == 200, r.text
        d = r.json()
        for key in ("total_students", "total_seats", "occupied_seats",
                    "occupancy_percent", "dues_amount", "books_issued_today",
                    "books_overdue", "present_today"):
            assert key in d, f"missing {key}"
        assert isinstance(d["total_students"], int)
        assert d["total_seats"] >= 0
        # sanity - should not be the mock "84" unless coincidental
        assert d["total_seats"] >= 1

    def test_student_dashboard(self, student_client):
        s, _ = student_client
        r = s.get(f"{API}/dashboard/student")
        assert r.status_code == 200, r.text
        d = r.json()
        assert "profile" in d and "fees" in d and "issued_books" in d
        assert d["profile"]["email"] == STU_EMAIL
        assert isinstance(d["fees"], list)


# ---------------- Seats ----------------
class TestSeats:
    def test_bulk_add_and_delete(self, admin_client):
        prefix = f"T{uuid.uuid4().hex[:3].upper()}"
        r = admin_client.post(f"{API}/seats/bulk", json={
            "count": 2, "shift": "Morning", "zone": "Test Zone", "prefix": prefix
        })
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["created"] == 2
        seat_ids = [s["seat_id"] for s in data["seats"]]

        # delete vacant seat (should succeed)
        r2 = admin_client.delete(f"{API}/seats/{seat_ids[0]}")
        assert r2.status_code == 200, r2.text

        # cleanup second
        admin_client.delete(f"{API}/seats/{seat_ids[1]}")

    def test_delete_occupied_refused(self, admin_client):
        seats = admin_client.get(f"{API}/seats/").json()
        occ = next((s for s in seats if s.get("status") == "OCCUPIED"), None)
        if not occ:
            pytest.skip("no occupied seat to test refusal")
        r = admin_client.delete(f"{API}/seats/{occ['seat_id']}")
        assert r.status_code == 400
        assert "occupied" in r.json().get("detail", "").lower()

    def test_assign_duplicate_holder_refused(self, admin_client):
        # find student who already holds a seat
        seats = admin_client.get(f"{API}/seats/").json()
        holder = next((s for s in seats if s.get("assigned_user_id")), None)
        vacant = next((s for s in seats if s.get("status") == "VACANT"), None)
        if not holder or not vacant:
            pytest.skip("need one occupied + one vacant seat")
        r = admin_client.put(f"{API}/seats/{vacant['seat_id']}", json={
            "assigned_user_id": holder["assigned_user_id"], "status": "OCCUPIED"
        })
        assert r.status_code == 400
        assert "already holds" in r.json().get("detail", "").lower()


# ---------------- Students ----------------
class TestStudents:
    created_id = None

    def test_create_student_auto_number(self, admin_client):
        payload = {
            "email": f"TEST_{uuid.uuid4().hex[:6]}@demo.test",
            "name": "TEST Student New",
            "password": "TestPass@123",
            "phone": "9990000000",
            "shift": "Morning",
            "monthly_fee": 500.0,
        }
        r = admin_client.post(f"{API}/students/", json=payload)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["email"] == payload["email"]
        assert body["role"] == "STUDENT"
        assert body.get("student_number", "").startswith("LIB-")
        TestStudents.created_id = body["user_id"]

    def test_student_detail(self, admin_client):
        assert TestStudents.created_id
        r = admin_client.get(f"{API}/students/{TestStudents.created_id}/detail")
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["student"]["user_id"] == TestStudents.created_id
        assert "fees" in d and "issued_books" in d and "total_paid" in d

    def test_update_student(self, admin_client):
        assert TestStudents.created_id
        r = admin_client.put(f"{API}/students/{TestStudents.created_id}", json={
            "phone": "9998887777", "monthly_fee": 750.0, "shift": "Evening"
        })
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["phone"] == "9998887777"
        assert d["monthly_fee"] == 750.0
        assert d["shift"] == "Evening"

    def test_deactivate_student(self, admin_client):
        assert TestStudents.created_id
        r = admin_client.delete(f"{API}/students/{TestStudents.created_id}")
        assert r.status_code == 200, r.text
        # verify is_active false
        r2 = admin_client.get(f"{API}/students/{TestStudents.created_id}")
        assert r2.status_code == 200
        assert r2.json()["is_active"] is False


# ---------------- Fees ----------------
class TestFees:
    def test_generate_invoices_idempotent(self, admin_client):
        month = "2027-01"  # future month unlikely to have invoices
        r1 = admin_client.post(f"{API}/fees/generate-invoices", json={"month": month, "due_day": 5})
        assert r1.status_code == 200, r1.text
        first = r1.json()["created"]
        r2 = admin_client.post(f"{API}/fees/generate-invoices", json={"month": month, "due_day": 5})
        assert r2.status_code == 200
        # second run should create 0 (idempotent)
        assert r2.json()["created"] == 0
        assert first >= 0

    def test_mark_paid(self, admin_client):
        fees = admin_client.get(f"{API}/fees/").json()
        pending = next((f for f in fees if f.get("status") == "PENDING"), None)
        if not pending:
            pytest.skip("no pending fee")
        r = admin_client.post(f"{API}/fees/{pending['fee_id']}/pay",
                              json={"payment_method": "CASH"})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["status"] == "PAID"
        assert d.get("receipt_number", "").startswith("REC-")


# ---------------- Attendance: permanent library QR + desk scan ----------------
class TestAttendancePermanentQR:
    def test_library_qr_admin(self, admin_client):
        r = admin_client.get(f"{API}/attendance/library-qr")
        assert r.status_code == 200, r.text
        d = r.json()
        assert isinstance(d.get("code"), str) and len(d["code"]) > 5

    def test_library_qr_student_forbidden(self, student_client):
        s, _ = student_client
        r = s.get(f"{API}/attendance/library-qr")
        assert r.status_code in (401, 403)

    def test_verify_code_valid(self, admin_client):
        code = admin_client.get(f"{API}/attendance/library-qr").json()["code"]
        r = requests.get(f"{API}/attendance/verify-code/{code}")
        assert r.status_code == 200
        assert r.json()["valid"] is True

    def test_verify_code_invalid(self):
        r = requests.get(f"{API}/attendance/verify-code/bogus-code-xyz")
        assert r.status_code == 200
        assert r.json()["valid"] is False

    def test_mark_wrong_code(self, student_client):
        s, _ = student_client
        r = s.post(f"{API}/attendance/mark", json={"code": "bogus-code-xyz"})
        assert r.status_code == 400

    def test_mark_toggles_attendance(self, admin_client, student_client):
        s, _ = student_client
        code = admin_client.get(f"{API}/attendance/library-qr").json()["code"]
        r1 = s.post(f"{API}/attendance/mark", json={"code": code})
        assert r1.status_code == 200, r1.text
        action1 = r1.json()["action"]
        assert action1 in ("CHECK_IN", "CHECK_OUT")
        r2 = s.post(f"{API}/attendance/mark", json={"code": code})
        assert r2.status_code == 200
        assert r2.json()["action"] != action1

    def test_regenerate_invalidates_old_code(self, admin_client, student_client):
        s, _ = student_client
        old = admin_client.get(f"{API}/attendance/library-qr").json()["code"]
        new = admin_client.post(f"{API}/attendance/library-qr/regenerate").json()["code"]
        assert new != old
        # old code no longer works
        r = s.post(f"{API}/attendance/mark", json={"code": old})
        assert r.status_code == 400
        # new code works (toggle back to leave clean state)
        rn = s.post(f"{API}/attendance/mark", json={"code": new})
        assert rn.status_code == 200

    def test_desk_scan_invalid_prefix(self, admin_client):
        r = admin_client.post(f"{API}/attendance/desk-scan", json={"payload": "BIBLIO:LIB:whatever"})
        assert r.status_code == 400

    def test_desk_scan_unknown_student(self, admin_client):
        r = admin_client.post(f"{API}/attendance/desk-scan", json={"payload": "BIBLIO:STU:doesnotexist-xyz"})
        assert r.status_code == 404

    def test_desk_scan_toggles_attendance(self, admin_client, student_client):
        _, stu_user = student_client
        payload = f"BIBLIO:STU:{stu_user['user_id']}"
        r1 = admin_client.post(f"{API}/attendance/desk-scan", json={"payload": payload})
        assert r1.status_code == 200, r1.text
        action1 = r1.json()["action"]
        assert action1 in ("CHECK_IN", "CHECK_OUT")
        r2 = admin_client.post(f"{API}/attendance/desk-scan", json={"payload": payload})
        assert r2.status_code == 200
        assert r2.json()["action"] != action1


# ---------------- Registration + approval flow ----------------
class TestApprovalFlow:
    def test_register_pending_and_approve(self, admin_client):
        email = f"TEST_pending_{uuid.uuid4().hex[:6]}@demo.test"
        # self-register
        r = requests.post(f"{API}/auth/register", json={
            "email": email, "password": "Pass@1234", "name": "TEST Pending Reg",
            "phone": "9111111111", "library_code": "PINSEC-4821"
        })
        assert r.status_code == 200, r.text
        new_user_id = r.json()["user_id"]

        # login as new pending user
        login = requests.post(f"{API}/auth/login", json={"email": email, "password": "Pass@1234"})
        assert login.status_code == 200
        tok = login.json()["session_token"]
        pending_sess = requests.Session()
        pending_sess.cookies.set("session_token", tok)

        # PENDING student cannot mark attendance via library-qr
        code = admin_client.get(f"{API}/attendance/library-qr").json()["code"]
        r_mark = pending_sess.post(f"{API}/attendance/mark", json={"code": code})
        assert r_mark.status_code == 403

        # admin sees the pending user in /students/pending
        pend = admin_client.get(f"{API}/students/pending").json()
        assert any(p["user_id"] == new_user_id for p in pend)

        # approve
        r_ap = admin_client.post(f"{API}/students/{new_user_id}/approve",
                                 json={"shift": "Morning", "monthly_fee": 400})
        assert r_ap.status_code == 200, r_ap.text
        assert r_ap.json()["approval_status"] == "APPROVED"
        assert r_ap.json().get("student_number", "").startswith("LIB-")

        # after approval, can mark attendance
        r_mark2 = pending_sess.post(f"{API}/attendance/mark", json={"code": code})
        assert r_mark2.status_code == 200, r_mark2.text

        # cleanup: deactivate
        admin_client.delete(f"{API}/students/{new_user_id}")


# ---------------- Book issue with lending days ----------------
class TestBookIssueDays:
    def test_issue_with_days_and_return(self, admin_client, student_client):
        _, stu = student_client
        books = admin_client.get(f"{API}/books/").json()
        avail = next((b for b in books if b.get("available_copies", 0) > 0), None)
        if not avail:
            pytest.skip("no book with available copies")
        # avoid duplicate active issue for same student+book
        existing = admin_client.get(f"{API}/books/issues").json()
        if any(i for i in existing if i["book_id"] == avail["book_id"]
               and i["user_id"] == stu["user_id"] and i["status"] == "ISSUED"):
            pytest.skip("student already holds this book")

        before = avail["available_copies"]
        r = admin_client.post(f"{API}/books/issue", json={
            "book_id": avail["book_id"], "user_id": stu["user_id"], "days": 30
        })
        assert r.status_code == 200, r.text
        issue = r.json()
        assert issue["status"] == "ISSUED"
        # due date is ~30 days out
        from datetime import datetime as dt
        due = dt.fromisoformat(issue["due_date"])
        issued = dt.fromisoformat(issue["issued_at"])
        assert 29 <= (due - issued).days <= 30

        # available copies decremented
        after_book = next(b for b in admin_client.get(f"{API}/books/").json()
                          if b["book_id"] == avail["book_id"])
        assert after_book["available_copies"] == before - 1

        # return
        rr = admin_client.post(f"{API}/books/return/{issue['issue_id']}")
        assert rr.status_code == 200
        after_ret = next(b for b in admin_client.get(f"{API}/books/").json()
                         if b["book_id"] == avail["book_id"])
        assert after_ret["available_copies"] == before


# ---------------- Notifications ----------------
class TestNotifications:
    def test_list_and_mark_all_read(self, student_client):
        s, _ = student_client
        r = s.get(f"{API}/notifications")
        assert r.status_code == 200, r.text
        d = r.json()
        assert "notifications" in d and "unread_count" in d
        r2 = s.post(f"{API}/notifications/read-all")
        assert r2.status_code == 200
        # unread should be 0 now
        r3 = s.get(f"{API}/notifications")
        assert r3.json()["unread_count"] == 0


# ---------------- Cron ----------------
class TestCronAuth:
    def test_shift_cleanup_no_auth(self):
        r = requests.post(f"{API}/cron/shift-cleanup")
        assert r.status_code == 401

    def test_shift_cleanup_wrong_secret(self):
        r = requests.post(f"{API}/cron/shift-cleanup",
                          headers={"Authorization": "Bearer WRONG"})
        assert r.status_code == 401

    def test_shift_cleanup_valid(self):
        assert CRON_SECRET, "WEBHOOK_CRON_SECRET not loaded"
        r = requests.post(f"{API}/cron/shift-cleanup",
                          headers={"Authorization": f"Bearer {CRON_SECRET}",
                                   "X-Webhook-Id": f"test-{uuid.uuid4().hex[:8]}"})
        assert r.status_code == 200, r.text
        assert "run_id" in r.json()

    def test_fee_reminders_no_auth(self):
        r = requests.post(f"{API}/cron/fee-reminders")
        assert r.status_code == 401

    def test_fee_reminders_wrong_secret(self):
        r = requests.post(f"{API}/cron/fee-reminders",
                          headers={"Authorization": "Bearer WRONG"})
        assert r.status_code == 401

    def test_fee_reminders_valid_and_idempotent(self, student_client):
        assert CRON_SECRET
        s, stu_user = student_client
        run_id = f"test-fr-{uuid.uuid4().hex[:8]}"
        headers = {"Authorization": f"Bearer {CRON_SECRET}", "X-Webhook-Id": run_id}
        r1 = requests.post(f"{API}/cron/fee-reminders", headers=headers)
        assert r1.status_code == 200, r1.text
        # allow background task
        time.sleep(2)
        n1 = s.get(f"{API}/notifications").json()
        fee_reminders_1 = [n for n in n1["notifications"] if n.get("type") == "FEE_REMINDER"]

        # rerun with SAME run_id -> should short-circuit
        r2 = requests.post(f"{API}/cron/fee-reminders", headers=headers)
        assert r2.status_code == 200
        time.sleep(2)
        n2 = s.get(f"{API}/notifications").json()
        fee_reminders_2 = [n for n in n2["notifications"] if n.get("type") == "FEE_REMINDER"]
        # idempotent: count should not increase
        assert len(fee_reminders_2) == len(fee_reminders_1)

        # rerun with NEW run_id: per-fee dedup by ref_id should still prevent duplicates
        r3 = requests.post(f"{API}/cron/fee-reminders",
                           headers={"Authorization": f"Bearer {CRON_SECRET}",
                                    "X-Webhook-Id": f"test-fr-{uuid.uuid4().hex[:8]}"})
        assert r3.status_code == 200
        time.sleep(2)
        n3 = s.get(f"{API}/notifications").json()
        fee_reminders_3 = [n for n in n3["notifications"] if n.get("type") == "FEE_REMINDER"]
        assert len(fee_reminders_3) == len(fee_reminders_1)
