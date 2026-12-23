from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware
from dotenv import load_dotenv
from pathlib import Path
import os
import logging
from core.database import get_db

from api import auth, seats, students, attendance, books, fees, cron, dashboard, notifications, libraries, platform_admin, messages, public, reviews, staff, owner_billing, platform_billing, ledger, mocktests
from core.mocktest_payments import ensure_payment_indexes

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

app = FastAPI(title="Pinslib API")

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)

# Enable ProxyHeadersMiddleware so FastAPI knows it's behind HTTPS
app.add_middleware(ProxyHeadersMiddleware, trusted_hosts="*")

# Parse CORS origins from env (comma-separated list)
cors_origins_str = os.environ.get('CORS_ORIGINS', 'http://localhost:3000')
cors_origins = [origin.strip() for origin in cors_origins_str.split(',') if origin.strip()]

# Always include the known production + preview + local origins so a mis-set
# CORS_ORIGINS secret cannot break production. Preflights from any of these
# hosts will be accepted even if the deployment secret is stale.
_default_origins = [
    "http://localhost:3000",
    "https://pinslib.in",
    "https://www.pinslib.in",
]
for o in _default_origins:
    if o not in cors_origins:
        cors_origins.append(o)

# Dynamically inject the frontend URL from /app/frontend/.env if available
try:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL"):
                val = line.split("=", 1)[1].strip()
                if val and val not in cors_origins:
                    cors_origins.append(val)
except Exception as e:
    logging.warning(f"Could not read frontend .env: {e}")

# Regex covers all emergent-host and preview domains, so any tenant subdomain
# is accepted without needing a per-app secret update.
_allow_origin_regex = (
    r"^https://([a-zA-Z0-9-]+\.)?(pinslib\.in|emergent\.host|preview\.emergentagent\.com)$"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=_allow_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
# Set redirect_slashes=False for routers so it doesn't cause trailing slash redirects
app.include_router(seats.router, prefix="/api/seats", tags=["seats"])
app.include_router(students.router, prefix="/api/students", tags=["students"])
app.include_router(attendance.router, prefix="/api/attendance", tags=["attendance"])
app.include_router(books.router, prefix="/api/books", tags=["books"])
app.include_router(fees.router, prefix="/api/fees", tags=["fees"])
app.include_router(cron.router, prefix="/api/cron", tags=["cron"])
app.include_router(dashboard.router, prefix="/api/dashboard", tags=["dashboard"])
app.include_router(notifications.router, prefix="/api/notifications", tags=["notifications"])
app.include_router(libraries.router, prefix="/api/libraries", tags=["libraries"])
app.include_router(platform_billing.router, prefix="/api/platform", tags=["platform-billing"])
app.include_router(platform_admin.router, prefix="/api/platform", tags=["platform"])
app.include_router(messages.router, prefix="/api/support", tags=["support"])
app.include_router(public.router, prefix="/api/public", tags=["public"])
app.include_router(reviews.router, prefix="/api/reviews", tags=["reviews"])
app.include_router(staff.router, prefix="/api/staff", tags=["staff"])
app.include_router(owner_billing.router, prefix="/api/owner", tags=["owner-billing"])
app.include_router(ledger.router, prefix="/api/ledger", tags=["ledger"])
app.include_router(mocktests.router, prefix="/api/mocktests", tags=["mocktests"])

SUPER_ADMIN_EMAIL = "Alfez@pinsecacademy.com"
SUPER_ADMIN_PASSWORD = "Alfez@123"


async def _ensure_super_admin():
    """Idempotently create the platform super admin so a fresh production DB
    always has a working /platform login. Safe to run on every startup."""
    from passlib.context import CryptContext
    from datetime import datetime, timezone
    import uuid

    db = get_db()
    if await db.users.find_one({"email": SUPER_ADMIN_EMAIL}):
        return
    pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
    await db.users.insert_one({
        "user_id": f"user_{uuid.uuid4().hex[:12]}",
        "email": SUPER_ADMIN_EMAIL,
        "name": "Platform Control",
        "role": "SUPER_ADMIN",
        "hashed_password": pwd_context.hash(SUPER_ADMIN_PASSWORD),
        "is_active": True,
        "status": "ACTIVE",
        "approval_status": "APPROVED",
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    logging.info(f"Super admin seeded: {SUPER_ADMIN_EMAIL}")


@app.on_event("startup")
async def startup_event():
    get_db()
    logging.info("Database connection established.")
    await ensure_payment_indexes(get_db())
    await get_db().login_events.create_index([("at", -1)])
    await get_db().fees.create_index("fee_id", unique=True, partialFilterExpression={"fee_id": {"$type": "string"}})
    try:
        await _ensure_super_admin()
    except Exception as e:
        logging.error(f"Super admin seed failed: {e}")

@app.get("/api/health")
async def health_check():
    return {"status": "ok"}
