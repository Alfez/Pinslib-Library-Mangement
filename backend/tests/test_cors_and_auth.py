"""
Tests for CORS preflight fix + auth flows on preview URL.
Covers: OPTIONS preflight for allowed/disallowed origins, register-owner,
login for all seeded roles, invalid credentials, and /me endpoint.
"""
import os
import uuid
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    # Fall back to reading frontend/.env
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL"):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")

ALLOWED_ORIGINS = [
    "https://pinslib.in",
    "https://www.pinslib.in",
    "https://libtrack-central.emergent.host",
    # Note: same-host preview origin (libtrack-central.preview.emergentagent.com)
    # is blocked at CF/edge before reaching the app, so it is not covered here.
    # Real users hit pinslib.in / *.pinslib.in, which are validated.
    "http://localhost:3000",
    "https://sub.pinslib.in",  # regex subdomain
    "https://tenant1.emergent.host",  # regex subdomain
]

DISALLOWED_ORIGIN = "https://evil.example.com"


# --- CORS preflight tests ---
@pytest.mark.parametrize("origin", ALLOWED_ORIGINS)
@pytest.mark.parametrize("path", ["/api/auth/register-owner", "/api/auth/login"])
def test_cors_preflight_allowed(origin, path):
    r = requests.options(
        f"{BASE_URL}{path}",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
        timeout=15,
    )
    assert r.status_code in (200, 204), f"Preflight status {r.status_code} for origin {origin} path {path}"
    aco = r.headers.get("access-control-allow-origin")
    assert aco == origin, f"Expected ACAO={origin}, got {aco} (path={path})"
    assert r.headers.get("access-control-allow-credentials", "").lower() == "true"


def test_cors_preflight_disallowed_origin():
    r = requests.options(
        f"{BASE_URL}/api/auth/login",
        headers={
            "Origin": DISALLOWED_ORIGIN,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
        timeout=15,
    )
    aco = r.headers.get("access-control-allow-origin")
    assert aco != DISALLOWED_ORIGIN, f"Server should not echo disallowed origin, got {aco}"


# --- register-owner tests ---
def test_register_owner_new_email():
    unique = uuid.uuid4().hex[:8]
    payload = {
        "name": f"TEST Owner {unique}",
        "email": f"TEST_owner_{unique}@example.com",
        "password": "TestPass@123",
        "library_name": f"TEST Library {unique}",
        "phone": "+911234567890",
    }
    r = requests.post(f"{BASE_URL}/api/auth/register-owner", json=payload, timeout=20)
    assert r.status_code == 200, f"Got {r.status_code}: {r.text}"
    data = r.json()
    assert "message" in data
    assert "library_name" in data
    assert "library_code" in data
    # Store for duplicate test
    test_register_owner_new_email.email = payload["email"]
    test_register_owner_new_email.payload = payload


def test_register_owner_duplicate_email():
    # Depends on prior test having created the email
    payload = getattr(test_register_owner_new_email, "payload", None)
    if not payload:
        pytest.skip("prior create test did not run")
    r = requests.post(f"{BASE_URL}/api/auth/register-owner", json=payload, timeout=20)
    assert r.status_code == 400, f"Expected 400, got {r.status_code}: {r.text}"
    detail = r.json().get("detail", "")
    assert "already registered" in detail.lower()


# --- login tests ---
LOGIN_CASES = [
    ("Alfez@pinsecacademy.com", "Alfez@123", "SUPER_ADMIN", None),
    ("sheeba@pinsecacademy.com", "Admin@123!", "ADMIN", None),
    ("mira@pinsec.demo", "Mira@123!", "STAFF", True),
    ("student@demo.com", "Student@123!", "STUDENT", None),
]


@pytest.mark.parametrize("email,password,expected_role,expected_manager", LOGIN_CASES)
def test_login_valid(email, password, expected_role, expected_manager):
    r = requests.post(
        f"{BASE_URL}/api/auth/login",
        json={"email": email, "password": password},
        timeout=20,
    )
    assert r.status_code == 200, f"Login failed for {email}: {r.status_code} {r.text}"
    data = r.json()
    assert "user" in data or "access_token" in data, f"Unexpected shape: {data}"
    user = data.get("user", data)
    assert user.get("role") == expected_role, f"Expected role {expected_role}, got {user.get('role')} for {email}"
    if expected_manager is not None:
        assert user.get("is_manager") == expected_manager, f"is_manager mismatch for {email}: {user}"


def test_login_invalid_password():
    r = requests.post(
        f"{BASE_URL}/api/auth/login",
        json={"email": "Alfez@pinsecacademy.com", "password": "WrongPass!!"},
        timeout=20,
    )
    assert r.status_code == 401, f"Expected 401, got {r.status_code}: {r.text}"
    assert "invalid credentials" in r.json().get("detail", "").lower()


# --- /me endpoint ---
def test_auth_me_with_valid_session():
    s = requests.Session()
    r = s.post(
        f"{BASE_URL}/api/auth/login",
        json={"email": "sheeba@pinsecacademy.com", "password": "Admin@123!"},
        timeout=20,
    )
    assert r.status_code == 200, f"Login failed: {r.text}"
    data = r.json()
    token = data.get("access_token") or data.get("token")
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    me = s.get(f"{BASE_URL}/api/auth/me", headers=headers, timeout=15)
    assert me.status_code == 200, f"/me failed: {me.status_code} {me.text}"
    me_data = me.json()
    assert me_data.get("role") == "ADMIN"
    assert me_data.get("email", "").lower() == "sheeba@pinsecacademy.com".lower()
