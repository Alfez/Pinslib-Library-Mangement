# Iteration 11: mandatory mobile number + login tracking for super admin
import os
import uuid
import time
import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
SUPER = {"email": "Alfez@pinsecacademy.com", "password": "Alfez@123"}
OWNER = {"email": "sheeba@pinsecacademy.com", "password": "Admin@123!"}
STUDENT = {"email": "student@demo.com", "password": "Student@123!"}

_mongo = MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
_db = _mongo[os.environ.get("DB_NAME", "test_database")]

CREATED = {"users": [], "libraries": []}


def _login(creds):
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/login", json=creds)
    assert r.status_code == 200, r.text
    return s, r.json()["user"]


@pytest.fixture(scope="module")
def super_session():
    s, _ = _login(SUPER)
    return s


@pytest.fixture(scope="module")
def test_owner():
    """Create a TEST_ owner + library with a valid phone; cleaned up by id at end."""
    uid = uuid.uuid4().hex[:8]
    email = f"test_owner_{uid}@example.com"
    r = requests.post(f"{BASE_URL}/api/auth/register-owner", json={
        "name": f"TEST_Owner {uid}", "email": email, "password": "Test@123!",
        "library_name": f"TEST_Lib {uid}", "phone": "98765 43210"})
    assert r.status_code == 200, r.text
    code = r.json()["library_code"]
    u = _db.users.find_one({"email": email})
    CREATED["users"].append(u["user_id"])
    CREATED["libraries"].append(u["library_id"])
    yield {"email": email, "password": "Test@123!", "code": code, "user": u}
    # Cleanup by ids only
    ids = CREATED["users"]
    _db.login_events.delete_many({"user_id": {"$in": ids}})
    _db.user_sessions.delete_many({"user_id": {"$in": ids}})
    _db.notifications.delete_many({"user_id": {"$in": ids}})
    _db.seats.delete_many({"library_id": {"$in": CREATED["libraries"]}})
    _db.fees.delete_many({"user_id": {"$in": ids}})
    _db.users.delete_many({"user_id": {"$in": ids}})
    _db.libraries.delete_many({"library_id": {"$in": CREATED["libraries"]}})


# ---- Owner registration phone validation
class TestOwnerRegisterPhone:
    def test_missing_phone_422(self):
        r = requests.post(f"{BASE_URL}/api/auth/register-owner", json={
            "name": "TEST_x", "email": f"test_np_{uuid.uuid4().hex[:6]}@example.com",
            "password": "Test@123!", "library_name": "TEST_NoPhone"})
        assert r.status_code == 422

    def test_short_phone_400(self):
        r = requests.post(f"{BASE_URL}/api/auth/register-owner", json={
            "name": "TEST_x", "email": f"test_np_{uuid.uuid4().hex[:6]}@example.com",
            "password": "Test@123!", "library_name": "TEST_NoPhone", "phone": "123"})
        assert r.status_code == 400
        assert r.json()["detail"] == "Enter a valid 10-digit mobile number"

    def test_valid_phone_normalised(self, test_owner):
        assert test_owner["user"]["phone"] == "+91 9876543210"


# ---- Student self registration phone validation
class TestStudentRegisterPhone:
    @pytest.mark.parametrize("phone", ["", "123", "12345678901", "abcdefghij"])
    def test_invalid(self, phone, test_owner):
        r = requests.post(f"{BASE_URL}/api/auth/register", json={
            "name": "TEST_stu", "email": f"test_s_{uuid.uuid4().hex[:6]}@example.com",
            "password": "Test@123!", "phone": phone, "library_code": test_owner["code"]})
        assert r.status_code == 400, r.text
        assert "mobile" in r.json()["detail"]

    def test_missing_phone_field(self, test_owner):
        r = requests.post(f"{BASE_URL}/api/auth/register", json={
            "name": "TEST_stu", "email": f"test_s_{uuid.uuid4().hex[:6]}@example.com",
            "password": "Test@123!", "library_code": test_owner["code"]})
        assert r.status_code in (400, 422), r.text

    def test_valid_register(self, test_owner):
        email = f"test_s_{uuid.uuid4().hex[:6]}@example.com"
        r = requests.post(f"{BASE_URL}/api/auth/register", json={
            "name": "TEST_stu", "email": email, "password": "Test@123!",
            "phone": "+91-9123456789", "library_code": test_owner["code"]})
        assert r.status_code == 200, r.text
        CREATED["users"].append(r.json()["user_id"])
        assert r.json()["phone"] == "+91 9123456789"


# ---- Owner creates/updates student phone validation
class TestOwnerStudentCrudPhone:
    def test_create_invalid_and_valid(self, test_owner):
        s, _ = _login({"email": test_owner["email"], "password": test_owner["password"]})
        r = s.post(f"{BASE_URL}/api/students", json={
            "name": "TEST_added", "email": f"test_a_{uuid.uuid4().hex[:6]}@example.com",
            "password": "Test@123!", "phone": "123"})
        assert r.status_code == 400
        assert r.json()["detail"] == "Enter a valid 10-digit mobile number"
        r = s.post(f"{BASE_URL}/api/students", json={
            "name": "TEST_added", "email": f"test_a_{uuid.uuid4().hex[:6]}@example.com",
            "password": "Test@123!", "phone": "9000000001"})
        assert r.status_code == 200, r.text
        sid = r.json()["user_id"]
        CREATED["users"].append(sid)
        assert r.json()["phone"] == "+91 9000000001"
        r = s.put(f"{BASE_URL}/api/students/{sid}", json={"phone": "55"})
        assert r.status_code == 400
        r = s.put(f"{BASE_URL}/api/students/{sid}", json={"phone": "919000000002"})
        assert r.status_code == 200
        assert s.get(f"{BASE_URL}/api/students/{sid}").json()["phone"] == "+91 9000000002"


# ---- Login tracking
class TestLoginTracking:
    def test_login_updates_user_and_event(self, test_owner, super_session):
        before = _db.users.find_one({"user_id": test_owner["user"]["user_id"]})
        cnt_before = before.get("login_count", 0)
        ev_before = _db.login_events.count_documents({"user_id": before["user_id"]})
        s, u = _login({"email": test_owner["email"], "password": test_owner["password"]})
        after = _db.users.find_one({"user_id": before["user_id"]})
        assert after["login_count"] == cnt_before + 1
        assert after.get("last_login_at")
        assert u.get("last_login_at")
        assert _db.login_events.count_documents({"user_id": before["user_id"]}) == ev_before + 1

        events = super_session.get(f"{BASE_URL}/api/platform/logins").json()
        assert isinstance(events, list) and events
        ats = [e["at"] for e in events]
        assert ats == sorted(ats, reverse=True)
        mine = [e for e in events if e["user_id"] == before["user_id"]]
        assert mine
        e = mine[0]
        for k in ["name", "email", "phone", "role", "library_name", "library_code", "method", "ip", "user_agent", "at"]:
            assert k in e, k
        assert e["role"] == "ADMIN" and e["method"] == "password"
        assert e["phone"] == "+91 9876543210"
        assert e["library_code"] == test_owner["code"]
        assert "_id" not in e

    def test_failed_login_not_recorded(self, test_owner):
        uid = test_owner["user"]["user_id"]
        n = _db.login_events.count_documents({"user_id": uid})
        r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": test_owner["email"], "password": "wrong"})
        assert r.status_code == 401
        assert _db.login_events.count_documents({"user_id": uid}) == n

    def test_role_filter(self, super_session):
        for role in ["ADMIN", "STAFF", "STUDENT"]:
            ev = super_session.get(f"{BASE_URL}/api/platform/logins", params={"role": role}).json()
            assert all(e["role"] == role for e in ev)
        ev = super_session.get(f"{BASE_URL}/api/platform/logins").json()
        assert all(e["role"] != "SUPER_ADMIN" for e in ev)

    def test_logins_auth(self, test_owner):
        assert requests.get(f"{BASE_URL}/api/platform/logins").status_code in (401, 403)
        s, _ = _login({"email": test_owner["email"], "password": test_owner["password"]})
        assert s.get(f"{BASE_URL}/api/platform/logins").status_code in (401, 403)

    def test_overview_owner_fields(self, test_owner, super_session):
        _login({"email": test_owner["email"], "password": test_owner["password"]})
        data = super_session.get(f"{BASE_URL}/api/platform/overview").json()
        lib = next(l for l in data["libraries"] if l["code"] == test_owner["code"])
        assert lib.get("created_at")
        o = lib["owner"]
        assert o["phone"] == "+91 9876543210"
        assert o.get("last_login_at")
        assert o.get("login_count", 0) >= 1
        assert "hashed_password" not in o


# ---- PUT /api/auth/phone
class TestPhoneUpdate:
    def test_requires_auth(self):
        assert requests.put(f"{BASE_URL}/api/auth/phone", json={"phone": "9876543210"}).status_code == 401

    def test_invalid_and_valid(self, test_owner):
        s, _ = _login({"email": test_owner["email"], "password": test_owner["password"]})
        r = s.put(f"{BASE_URL}/api/auth/phone", json={"phone": "123"})
        assert r.status_code == 400
        r = s.put(f"{BASE_URL}/api/auth/phone", json={"phone": "8888888888"})
        assert r.status_code == 200 and r.json()["phone"] == "+91 8888888888"
        assert s.get(f"{BASE_URL}/api/auth/me").json()["phone"] == "+91 8888888888"
