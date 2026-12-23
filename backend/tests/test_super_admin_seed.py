"""
Tests for the on_startup _ensure_super_admin auto-seed in /app/backend/server.py

NOTE: This module restarts the backend via `supervisorctl restart backend`.
Run with `-n 0` (serial) so it does NOT run concurrently with other test
modules that hit the same backend, otherwise those other modules will see
transient 502 Bad Gateway from Cloudflare while the backend is restarting.

Example:
    pytest backend/tests/test_super_admin_seed.py -n 0 -v

Covers:
- Fresh-DB scenario: delete super admin, restart backend, user is recreated
  with role=SUPER_ADMIN + valid bcrypt hash, and login succeeds.
- Idempotency: hashed_password before and after restart is identical when
  user already exists (no overwrite).
- Existing-user login: wrong password -> 401, correct -> 200, /me returns
  role=SUPER_ADMIN via session cookie or bearer token.
"""
import os
import subprocess
import time
import asyncio
import requests
import pytest
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path("/app/backend/.env"))

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL"):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")

SUPER_ADMIN_EMAIL = "Alfez@pinsecacademy.com"
SUPER_ADMIN_PASSWORD = "Alfez@123"


def _restart_backend_and_wait():
    """Restart backend via supervisorctl and wait for health endpoint."""
    subprocess.run(
        ["sudo", "supervisorctl", "restart", "backend"],
        check=True,
        capture_output=True,
    )
    # Wait up to 30s for health
    deadline = time.time() + 30
    last_err = None
    while time.time() < deadline:
        try:
            r = requests.get(f"{BASE_URL}/api/health", timeout=3)
            if r.status_code == 200:
                # small extra buffer for startup event to finish
                time.sleep(1.0)
                return
        except Exception as e:
            last_err = e
        time.sleep(0.5)
    raise RuntimeError(f"Backend did not come up: {last_err}")


async def _get_super_admin_doc():
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]
    try:
        return await db.users.find_one({"email": SUPER_ADMIN_EMAIL})
    finally:
        client.close()


async def _delete_super_admin():
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]
    try:
        await db.users.delete_many({"email": SUPER_ADMIN_EMAIL})
    finally:
        client.close()


def _run_async(coro):
    return asyncio.get_event_loop().run_until_complete(coro) if False else asyncio.run(coro)


# --- Fresh-DB scenario: delete -> restart -> auto-seed ---
def test_fresh_db_recreates_super_admin():
    _run_async(_delete_super_admin())
    # Confirm gone
    doc = _run_async(_get_super_admin_doc())
    assert doc is None, "Failed to delete super admin before restart"

    _restart_backend_and_wait()

    doc = _run_async(_get_super_admin_doc())
    assert doc is not None, "Super admin was NOT auto-seeded on startup"
    assert doc.get("role") == "SUPER_ADMIN", f"Expected role SUPER_ADMIN, got {doc.get('role')}"
    hp = doc.get("hashed_password", "")
    assert hp.startswith("$2b$") or hp.startswith("$2a$") or hp.startswith("$2y$"), (
        f"hashed_password is not a valid bcrypt hash: {hp[:10]}..."
    )
    assert doc.get("is_active") is True
    assert doc.get("email") == SUPER_ADMIN_EMAIL

    # And login works
    r = requests.post(
        f"{BASE_URL}/api/auth/login",
        json={"email": SUPER_ADMIN_EMAIL, "password": SUPER_ADMIN_PASSWORD},
        timeout=20,
    )
    assert r.status_code == 200, f"Login after auto-seed failed: {r.status_code} {r.text}"
    data = r.json()
    user = data.get("user", data)
    assert user.get("role") == "SUPER_ADMIN", f"Unexpected role: {user}"


# --- Idempotency: two restarts must not overwrite / duplicate ---
def test_idempotent_no_overwrite_on_restart():
    # Ensure user exists first
    doc_before = _run_async(_get_super_admin_doc())
    assert doc_before is not None, "Prior test should have created the super admin"
    hp_before = doc_before["hashed_password"]
    uid_before = doc_before.get("user_id")

    # Restart twice
    _restart_backend_and_wait()
    _restart_backend_and_wait()

    doc_after = _run_async(_get_super_admin_doc())
    assert doc_after is not None
    assert doc_after["hashed_password"] == hp_before, (
        "hashed_password was overwritten across restarts (should be idempotent)"
    )
    assert doc_after.get("user_id") == uid_before, "user_id changed across restarts"

    # No duplicates
    async def _count():
        client = AsyncIOMotorClient(MONGO_URL)
        db = client[DB_NAME]
        try:
            return await db.users.count_documents({"email": SUPER_ADMIN_EMAIL})
        finally:
            client.close()
    count = _run_async(_count())
    assert count == 1, f"Expected exactly 1 super admin doc, found {count}"


# --- Login: wrong pw 401, correct pw 200, /me returns SUPER_ADMIN ---
def test_login_invalid_then_valid_and_me():
    # Wrong password
    r = requests.post(
        f"{BASE_URL}/api/auth/login",
        json={"email": SUPER_ADMIN_EMAIL, "password": "WrongPass!!"},
        timeout=20,
    )
    assert r.status_code == 401, f"Expected 401, got {r.status_code}: {r.text}"
    assert "invalid credentials" in r.json().get("detail", "").lower()

    # Correct password
    s = requests.Session()
    r = s.post(
        f"{BASE_URL}/api/auth/login",
        json={"email": SUPER_ADMIN_EMAIL, "password": SUPER_ADMIN_PASSWORD},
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
    md = me.json()
    assert md.get("role") == "SUPER_ADMIN", f"Expected SUPER_ADMIN, got {md.get('role')}"
    assert md.get("email", "") == SUPER_ADMIN_EMAIL
