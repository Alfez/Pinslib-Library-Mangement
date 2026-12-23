import os
import secrets
import logging
from fastapi import APIRouter, Request, BackgroundTasks, HTTPException
from datetime import datetime, timezone, timedelta
from core.database import get_db
from core.student_fees import fee_due
from models.notification import Notification

# Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
router = APIRouter(redirect_slashes=False)


def _verify_cron_auth(request: Request):
    secret = os.environ.get("WEBHOOK_CRON_SECRET")
    if not secret:
        raise HTTPException(status_code=500, detail="Cron secret not configured")
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized")
    if not secrets.compare_digest(header.split(" ", 1)[1], secret):
        raise HTTPException(status_code=401, detail="Unauthorized")


async def _run_shift_cleanup(run_id: str):
    db = get_db()
    if await db.cron_runs.find_one({"run_id": run_id}):
        return
    await db.cron_runs.insert_one(
        {"run_id": run_id, "job": "shift-cleanup", "at": datetime.now(timezone.utc).isoformat()}
    )

    tz_offset = int(os.environ.get("LIBRARY_UTC_OFFSET_MINUTES", "330"))
    local_hour = (datetime.now(timezone.utc) + timedelta(minutes=tz_offset)).hour

    active_libs = [
        l["library_id"] for l in await db.libraries.find({"status": "ACTIVE"}, {"_id": 0}).to_list(500)
    ]

    shift_to_clear = None
    if 14 <= local_hour < 22:
        shift_to_clear = "Morning"
    elif local_hour >= 22 or local_hour < 6:
        # End of Full Day + Evening — release both so tomorrow's students find vacant seats
        shift_to_clear = ["Evening", "Full Day"]

    if not shift_to_clear:
        return

    shift_filter = {"$in": shift_to_clear} if isinstance(shift_to_clear, list) else shift_to_clear

    seats = await db.seats.find(
        {"shift": shift_filter, "status": "OCCUPIED", "library_id": {"$in": active_libs}}, {"_id": 0}
    ).to_list(1000)
    for seat in seats:
        if seat.get("assigned_user_id"):
            label = seat.get("shift", "session")
            notif = Notification(
                user_id=seat["assigned_user_id"],
                title="Session ended",
                message=f"Your {label} seat {seat['seat_number']} has been released.",
                type="SEAT",
                ref_id=seat["seat_id"],
            )
            doc = notif.model_dump()
            doc["created_at"] = doc["created_at"].isoformat()
            await db.notifications.insert_one(doc)

    await db.seats.update_many(
        {"shift": shift_filter, "status": "OCCUPIED", "library_id": {"$in": active_libs}},
        {"$set": {"status": "VACANT", "assigned_user_id": None,
                  "assigned_for_date": None,
                  "updated_at": datetime.now(timezone.utc).isoformat()}},
    )
    logging.info(f"Shift cleanup released {len(seats)} {shift_to_clear} seats")


async def _run_fee_reminders(run_id: str):
    db = get_db()
    if await db.cron_runs.find_one({"run_id": run_id}):
        return
    await db.cron_runs.insert_one(
        {"run_id": run_id, "job": "fee-reminders", "at": datetime.now(timezone.utc).isoformat()}
    )

    now = datetime.now(timezone.utc)
    horizon = (now + timedelta(days=3)).strftime("%Y-%m-%d")
    fees = await db.fees.find(
        {"status": {"$in": ["PENDING", "PARTIAL"]}, "due_date": {"$lte": horizon}}, {"_id": 0}
    ).to_list(2000)

    for fee in fees:
        already = await db.notifications.find_one(
            {"ref_id": fee["fee_id"], "type": "FEE_REMINDER"}
        )
        if already:
            continue
        notif = Notification(
            user_id=fee["user_id"],
            title="Fee due soon",
            message=f"Your library fee of Rs {fee_due(fee):.2f} for {fee['month']} is due on {fee['due_date']}. Please pay at the desk.",
            type="FEE_REMINDER",
            ref_id=fee["fee_id"],
        )
        doc = notif.model_dump()
        doc["created_at"] = doc["created_at"].isoformat()
        await db.notifications.insert_one(doc)
    logging.info(f"Fee reminders processed {len(fees)} pending fees")


@router.post("/shift-cleanup")
async def shift_cleanup(request: Request, background_tasks: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    _verify_cron_auth(request)
    try:
        body = await request.json()
    except Exception:
        body = {}
    run_id = request.headers.get("X-Webhook-Id") or body.get("run_id") or secrets.token_hex(8)
    background_tasks.add_task(_run_shift_cleanup, run_id)
    return {"message": "Shift cleanup accepted", "run_id": run_id}


@router.post("/fee-reminders")
async def fee_reminders(request: Request, background_tasks: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    _verify_cron_auth(request)
    try:
        body = await request.json()
    except Exception:
        body = {}
    run_id = request.headers.get("X-Webhook-Id") or body.get("run_id") or secrets.token_hex(8)
    background_tasks.add_task(_run_fee_reminders, run_id)
    return {"message": "Fee reminders accepted", "run_id": run_id}
