"""Backend API tests for Bibliotheca Pro."""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://libtrack-central.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "sheeba@pinsecacademy.com"
ADMIN_PASS = "Admin@123!"
STU_EMAIL = "student@demo.com"
STU_PASS = "Student@123!"


@pytest.fixture(scope="session")
def admin_session():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASS})
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text}"
    # If server didn't set cookie on session (samesite=none), set Authorization/cookie manually
    token = r.json().get("session_token")
    if token and "session_token" not in s.cookies.get_dict():
        s.cookies.set("session_token", token)
    return s


@pytest.fixture(scope="session")
def student_session():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": STU_EMAIL, "password": STU_PASS})
    assert r.status_code == 200, f"student login failed: {r.status_code} {r.text}"
    token = r.json().get("session_token")
    if token and "session_token" not in s.cookies.get_dict():
        s.cookies.set("session_token", token)
    return s


# --- Health ---
def test_health():
    r = requests.get(f"{API}/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


# --- Auth ---
def test_admin_login():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASS})
    assert r.status_code == 200
    body = r.json()
    assert body["user"]["email"] == ADMIN_EMAIL
    assert body["user"].get("role") == "ADMIN"


def test_student_login():
    r = requests.post(f"{API}/auth/login", json={"email": STU_EMAIL, "password": STU_PASS})
    assert r.status_code == 200
    assert r.json()["user"]["role"] == "STUDENT"


def test_invalid_login():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"})
    assert r.status_code == 401


def test_me_admin(admin_session):
    r = admin_session.get(f"{API}/auth/me")
    assert r.status_code == 200, r.text
    assert r.json()["email"] == ADMIN_EMAIL


def test_me_unauth():
    r = requests.get(f"{API}/auth/me")
    assert r.status_code in (401, 403)


# --- Seats ---
def test_get_seats(admin_session):
    r = admin_session.get(f"{API}/seats/")
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list)


def test_assign_seat_flow(admin_session):
    r = admin_session.get(f"{API}/seats/")
    seats = r.json()
    if not seats:
        pytest.skip("no seats seeded")
    seat = seats[0]
    # get a student
    stud = admin_session.get(f"{API}/students/").json()
    if not stud:
        pytest.skip("no students")
    r2 = admin_session.put(f"{API}/seats/{seat['seat_id']}", json={
        "assigned_user_id": stud[0]["user_id"], "status": "OCCUPIED"
    })
    assert r2.status_code == 200, r2.text
    assert r2.json()["assigned_user_id"] == stud[0]["user_id"]


# --- Students ---
def test_get_students(admin_session):
    r = admin_session.get(f"{API}/students/")
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_students_unauth_forbidden(student_session):
    r = student_session.get(f"{API}/students/")
    assert r.status_code in (401, 403)


# --- Books ---
def test_get_books(admin_session):
    r = admin_session.get(f"{API}/books/")
    assert r.status_code == 200


def test_get_book_issues_student(student_session):
    r = student_session.get(f"{API}/books/issues")
    assert r.status_code == 200
    assert isinstance(r.json(), list)


# --- Fees ---
def test_get_fees_admin(admin_session):
    r = admin_session.get(f"{API}/fees/")
    assert r.status_code == 200


def test_get_fees_student(student_session):
    r = student_session.get(f"{API}/fees/")
    assert r.status_code == 200


# --- Attendance ---
def test_attendance_today_admin(admin_session):
    r = admin_session.get(f"{API}/attendance/today")
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_student_check_in_out(student_session):
    # try check-in
    r = student_session.post(f"{API}/attendance/check-in", json={"method": "MANUAL"})
    # if already checked in, that's fine
    assert r.status_code in (200, 400), r.text
    # check-out
    r2 = student_session.post(f"{API}/attendance/check-out", json={"method": "MANUAL"})
    assert r2.status_code in (200, 400), r2.text


# --- Profile Update ---
def test_update_profile_admin(admin_session):
    new_name = "Sheeba Admin Test"
    r = admin_session.put(f"{API}/auth/profile", json={"name": new_name, "picture": "https://example.com/a.png"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["name"] == new_name
    assert body["picture"] == "https://example.com/a.png"
    # verify persistence via /me
    r2 = admin_session.get(f"{API}/auth/me")
    assert r2.status_code == 200
    assert r2.json()["name"] == new_name
    # restore
    admin_session.put(f"{API}/auth/profile", json={"name": "Sheeba", "picture": None})


def test_update_profile_student(student_session):
    r = student_session.put(f"{API}/auth/profile", json={"name": "Demo Student Updated", "picture": None})
    assert r.status_code == 200, r.text
    assert r.json()["name"] == "Demo Student Updated"
    student_session.put(f"{API}/auth/profile", json={"name": "Demo Student", "picture": None})


def test_update_profile_unauth():
    r = requests.put(f"{API}/auth/profile", json={"name": "X"})
    assert r.status_code in (401, 403)


# --- Cron (now requires Bearer secret) ---
def test_cron_shift_cleanup_requires_auth():
    r = requests.post(f"{API}/cron/shift-cleanup")
    assert r.status_code == 401

