"""Cashfree hosted checkout. All success decisions are made server-side."""
import base64
import hashlib
import hmac
import json
import logging
import os
import re
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from core.auth import get_current_user
from core.database import get_db
from core.mocktest_payments import MocktestPaymentStore
from models.mocktest_payment import MocktestPayment

router = APIRouter(redirect_slashes=False)
logger = logging.getLogger(__name__)


def settings():
    names = ("CASHFREE_CLIENT_ID", "CASHFREE_CLIENT_SECRET", "CASHFREE_ENV", "CASHFREE_API_URL",
             "CASHFREE_API_VERSION", "CASHFREE_RETURN_URL", "CASHFREE_NOTIFY_URL", "MOCKTEST_URL")
    values = {name: os.environ.get(name) for name in names}
    if not all(values.values()):
        raise HTTPException(503, "Cashfree checkout is not configured yet. Please contact support; no payment has been taken.")
    if values["CASHFREE_ENV"] not in ("production", "sandbox"):
        raise HTTPException(503, "Invalid payment environment configuration")
    for name in ("CASHFREE_API_URL", "CASHFREE_RETURN_URL", "CASHFREE_NOTIFY_URL", "MOCKTEST_URL"):
        parsed = urlparse(values[name])
        if parsed.scheme != "https" or not parsed.netloc:
            raise HTTPException(503, "Payment URLs must use HTTPS")
    return values


async def payment_student(response: Response, user=Depends(get_current_user)):
    response.headers["Cache-Control"] = "no-store"
    if user.get("role") != "STUDENT" or not user.get("library_id"):
        logger.warning("Mocktest denied: role/scope for user %s", user.get("user_id"))
        raise HTTPException(403, "Student access only")
    if not user.get("is_active", True) or user.get("status") == "SUSPENDED":
        raise HTTPException(403, "Your student account is inactive. Please contact support.")
    return user


async def cashfree(method, path, *, payload=None, idempotency_key=None, allow_missing=False):
    config = settings()
    headers = {"x-client-id": config["CASHFREE_CLIENT_ID"], "x-client-secret": config["CASHFREE_CLIENT_SECRET"],
               "x-api-version": config["CASHFREE_API_VERSION"], "Content-Type": "application/json"}
    if idempotency_key:
        headers["x-idempotency-key"] = idempotency_key
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            result = await client.request(method, config["CASHFREE_API_URL"].rstrip("/") + path,
                                          headers=headers, json=payload)
        if result.status_code == 404 and allow_missing:
            return None
        if result.is_error:
            logger.warning("Cashfree request failed: HTTP %s", result.status_code)
            raise HTTPException(502, "Cashfree could not confirm this request. Please check payment status before retrying.")
        return result.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "Cashfree is temporarily unavailable. No access has been granted; please check again shortly.")


def exact_amount(value, expected_paise):
    try:
        return Decimal(str(value)) == Decimal(expected_paise) / 100
    except (InvalidOperation, ValueError, TypeError):
        return False


def validate_order(remote, local):
    if (remote.get("order_id") != local.order_id
            or not exact_amount(remote.get("order_amount"), local.amount_paise)
            or remote.get("order_currency") != local.currency
            or remote.get("customer_details", {}).get("customer_id") != local.user_id
            or (local.cf_order_id and str(remote.get("cf_order_id")) != local.cf_order_id)):
        logger.error("Cashfree order verification mismatch for %s", local.order_id)
        raise HTTPException(409, "Payment details could not be verified. Please contact support.")


async def reconcile(store, local):
    if local.status == "PAID":
        return local
    remote = await cashfree("GET", f"/orders/{local.order_id}", allow_missing=True)
    if remote is None:
        return local
    validate_order(remote, local)
    payments = await cashfree("GET", f"/orders/{local.order_id}/payments")
    if not isinstance(payments, list):
        raise HTTPException(502, "Cashfree returned an invalid payment status. Please check again.")
    successful = next((p for p in payments if p.get("payment_status") == "SUCCESS"
                       and str(p.get("cf_payment_id", ""))
                       and (not p.get("order_id") or p["order_id"] == local.order_id)
                       and p.get("payment_currency") == local.currency
                       and exact_amount(p.get("payment_amount"), local.amount_paise)), None)
    if remote.get("order_status") == "PAID" and successful:
        try:
            paid_at = datetime.fromisoformat((successful.get("payment_completion_time") or successful["payment_time"]).replace("Z", "+00:00"))
            if paid_at.tzinfo is None:
                raise ValueError("Missing payment timezone")
            paid_at = paid_at.astimezone(timezone.utc)
        except (KeyError, ValueError, AttributeError):
            raise HTTPException(502, "Payment time could not be verified. Please check again.")
        local = await store.update(local, {
            "status": "PAID", "cf_payment_id": str(successful["cf_payment_id"]),
            "cf_order_id": str(remote["cf_order_id"]), "last_payment_status": "SUCCESS",
            "paid_at": paid_at.isoformat(), "verified_at": datetime.now(timezone.utc).isoformat(),
        }, terminal=True, only_unpaid=True)
        logger.info("Mocktest payment verified: order=%s user=%s library=%s", local.order_id, local.user_id, local.library_id)
        return local
    if remote.get("order_status") == "PAID":
        # A paid order without a matching successful INR 19 payment is never enough.
        raise HTTPException(409, "Successful payment details could not be verified. Please check again or contact support.")
    latest = max(payments, key=lambda p: p.get("payment_time") or "", default={})
    status = remote.get("order_status")
    if status not in ("ACTIVE", "EXPIRED", "TERMINATED", "TERMINATION_REQUESTED"):
        raise HTTPException(502, "Payment is not confirmed. Please check again shortly.")
    return await store.update(local, {"status": status, "last_payment_status": latest.get("payment_status"),
                                     "cf_order_id": str(remote["cf_order_id"])},
                              terminal=status in ("EXPIRED", "TERMINATED"), only_unpaid=True)


def phone_number(user):
    phone = re.sub(r"[\s()+-]", "", user.get("phone") or "")
    if len(phone) == 12 and phone.startswith("91"):
        phone = phone[2:]
    if not re.fullmatch(r"[6-9]\d{9}", phone):
        raise HTTPException(422, "Please add a valid Indian mobile number in Edit Profile before paying.")
    return phone


@router.get("/subscription")
async def subscription(user=Depends(payment_student)):
    store = MocktestPaymentStore(get_db(), user)
    state = await store.subscription()
    pending = await store.open_order()
    state["pending_order_id"] = pending.order_id if pending else None
    return state


@router.post("/access")
async def access(user=Depends(payment_student)):
    state = await MocktestPaymentStore(get_db(), user).subscription()
    if not state["active"]:
        raise HTTPException(402, "A confirmed ₹19 payment is required for one month of mock-test access.")
    target = settings()["MOCKTEST_URL"]
    return {"redirect_url": target, "expires_at": state["expires_at"]}


@router.post("/orders")
async def create_order(user=Depends(payment_student)):
    config = settings()
    store = MocktestPaymentStore(get_db(), user)
    if (await store.subscription())["active"]:
        return {"active": True, "redirect_url": config["MOCKTEST_URL"]}
    phone = phone_number(user)
    local = await store.create()
    local = await reconcile(store, local)
    if local.status == "PAID":
        return {"active": True, "redirect_url": config["MOCKTEST_URL"]}
    if local.status in ("EXPIRED", "TERMINATED"):
        local = await store.create()
    if local.last_payment_status == "PENDING" or local.status == "TERMINATION_REQUESTED":
        return {"pending": True, "order_id": local.order_id}
    if not local.payment_session_id:
        remote = await cashfree("POST", "/orders", idempotency_key=local.idempotency_key, payload={
            "order_id": local.order_id, "order_amount": local.amount_paise / 100, "order_currency": local.currency,
            "order_expiry_time": local.expires_at.isoformat(),
            "customer_details": {"customer_id": local.user_id, "customer_name": user.get("name"),
                                 "customer_email": user.get("email"), "customer_phone": phone},
            "order_meta": {"return_url": config["CASHFREE_RETURN_URL"], "notify_url": config["CASHFREE_NOTIFY_URL"]},
            "order_note": "Pinslib mock tests: one calendar month, manual renewal",
        })
        validate_order(remote, local)
        if not remote.get("payment_session_id") or not remote.get("cf_order_id"):
            raise HTTPException(502, "Cashfree checkout could not be opened. Please try again.")
        local = await store.update(local, {"payment_session_id": remote["payment_session_id"],
                                          "cf_order_id": str(remote["cf_order_id"]), "status": "ACTIVE"}, only_unpaid=True)
    # A concurrent webhook may have paid this order while checkout was opening.
    if (await store.subscription())["active"]:
        return {"active": True, "redirect_url": config["MOCKTEST_URL"]}
    return {"order_id": local.order_id, "payment_session_id": local.payment_session_id, "mode": config["CASHFREE_ENV"]}


@router.post("/orders/{order_id}/verify")
async def verify_order(order_id: str, user=Depends(payment_student)):
    store = MocktestPaymentStore(get_db(), user)
    local = await reconcile(store, await store.get(order_id))
    state = await store.subscription()
    return {"order_id": local.order_id, "status": local.status,
            "payment_status": local.last_payment_status, "subscription": state}


def verify_signature(raw, signature, timestamp, secret):
    try:
        age = datetime.now(timezone.utc).timestamp() - int(timestamp) / 1000
    except (ValueError, TypeError):
        raise HTTPException(401, "Invalid webhook signature")
    if abs(age) > 300:
        raise HTTPException(401, "Expired webhook signature")
    expected = base64.b64encode(hmac.new(secret.encode(), timestamp.encode() + raw, hashlib.sha256).digest()).decode()
    if not hmac.compare_digest(expected, signature):
        raise HTTPException(401, "Invalid webhook signature")


@router.post("/cashfree/webhook")
async def webhook(request: Request):
    config = settings()
    raw = await request.body()
    verify_signature(raw, request.headers.get("x-webhook-signature", ""),
                     request.headers.get("x-webhook-timestamp", ""), config["CASHFREE_CLIENT_SECRET"])
    try:
        event = json.loads(raw)
        event_type = event["type"]
        order_id = event["data"]["order"]["order_id"]
    except (ValueError, KeyError, TypeError):
        raise HTTPException(400, "Invalid webhook payload")
    if event_type not in ("PAYMENT_SUCCESS_WEBHOOK", "PAYMENT_FAILED_WEBHOOK", "PAYMENT_USER_DROPPED_WEBHOOK"):
        return {"received": True}
    # Authenticated provider event: bootstrap the scoped machine principal from
    # our stored order, never from webhook-provided user/tenant identifiers.
    db = get_db()
    doc = await db.mocktest_payments.find_one({"order_id": order_id})
    if not doc:
        return {"received": True}
    local = MocktestPayment.from_mongo(doc)
    store = MocktestPaymentStore(db, {"user_id": local.user_id, "library_id": local.library_id})
    local = await reconcile(store, local)
    if event_type == "PAYMENT_SUCCESS_WEBHOOK" and local.status != "PAID":
        raise HTTPException(503, "Payment confirmation pending; retry webhook")
    return {"received": True}
