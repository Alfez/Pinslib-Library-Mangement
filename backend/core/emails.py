"""Pinslib email sender — Emergent-managed Resend proxy.

Follows the Resend email playbook: hardcoded proxy URL, X-Email-Key header,
`from_name` on every send, and the structural G2/G3 guardrail gate.

The From address itself is managed by the platform; the display name is
`EMAIL_FROM_NAME` (Pinslib) and replies go to `EMAIL_REPLY_TO`.
"""
import asyncio
import ipaddress
import logging
import os
import re
from html import escape
from html.parser import HTMLParser
from urllib.parse import urlparse

import httpx

logger = logging.getLogger(__name__)

EMAIL_BASE_URL = "https://integrations.emergentagent.com"  # CONSTANT, do not read from env
EMAIL_KEY = os.environ.get("EMERGENT_EMAIL_KEY")
EMAIL_FROM_NAME = os.environ.get("EMAIL_FROM_NAME", "Pinslib")
EMAIL_REPLY_TO = os.environ.get("EMAIL_REPLY_TO") or "official@pinslib.in"

# ----------------------------------------------------------------------------
# Guardrail gate (copied verbatim from the Resend playbook)
# ----------------------------------------------------------------------------
_SHORTENERS = ("bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "goo.gl", "rebrand.ly")
_CRED_ASK = (
    "reply with your password", "reply with the code", "send your password", "cvv",
    "send us your password", "enter your password below", "confirm your card number",
    "your full card number", "seed phrase", "recovery phrase", "verify your card",
    "social security number", "confirm your bank details",
)
_HOSTISH = re.compile(r"\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})", re.I)


def _host_ok(host: str) -> bool:
    if not host or "xn--" in host:
        return False
    try:
        ipaddress.ip_address(host)
        return False
    except ValueError:
        pass
    return not any(host == s or host.endswith("." + s) for s in _SHORTENERS)


def _same_site(shown: str, real: str) -> bool:
    return shown == real or real.endswith("." + shown) or shown.endswith("." + real)


class _EmailScan(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags, self.urls, self.anchors = set(), [], []
        self._href, self._text = None, []

    def handle_starttag(self, tag, attrs):
        self.tags.add(tag.lower())
        self.urls += [v for k, v in attrs if k.lower() in ("href", "src") and v]
        if tag.lower() == "a":
            self._href = dict((k.lower(), v) for k, v in attrs).get("href")
            self._text = []

    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "a" and self._href is not None:
            self.anchors.append((self._href, "".join(self._text)))
            self._href, self._text = None, []


def _assert_safe_email(subject: str, html: str) -> None:
    scan = _EmailScan(); scan.feed(html)
    if scan.tags & {"form", "input", "textarea", "select"}:
        raise ValueError("No forms or input fields in email (G2)")
    body = f"{subject}\n{html}".lower()
    for p in _CRED_ASK:
        if p in body:
            raise ValueError(f"Email asks the recipient for credentials: {p!r} (G2)")
    for url in scan.urls:
        low = url.strip().lower()
        if low.startswith(("mailto:", "tel:", "cid:", "#")):
            continue
        if not low.startswith("https://"):
            raise ValueError(f"Email links/assets must be absolute https: {url!r} (G3)")
        host = urlparse(low).hostname or ""
        if not _host_ok(host) or urlparse(low).username is not None:
            raise ValueError(f"Shortened or bad URL: {url!r} (G3)")
    for href, text in scan.anchors:
        real = urlparse(href.strip().lower()).hostname or ""
        if not real:
            continue
        for m in _HOSTISH.finditer(text):
            if not _same_site(m.group(1).lower(), real):
                raise ValueError(f"Anchor text {m.group(1)!r} ≠ real link host {real!r} (G3)")


# ----------------------------------------------------------------------------
# Core sender
# ----------------------------------------------------------------------------
async def send_email(*, to: str, subject: str, html: str) -> str | None:
    """Send one transactional email. Returns provider id, or None if disabled."""
    if not EMAIL_KEY:
        logger.warning("EMERGENT_EMAIL_KEY not set; email to %s skipped", to)
        return None
    if not to:
        return None
    _assert_safe_email(subject, html)
    payload = {
        "to": [to],
        "subject": subject,
        "html": html,
        "from_name": EMAIL_FROM_NAME,
    }
    if EMAIL_REPLY_TO:
        payload["contact_email"] = EMAIL_REPLY_TO
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                f"{EMAIL_BASE_URL}/api/v1/email/send",
                headers={"X-Email-Key": EMAIL_KEY},
                json=payload,
            )
        resp.raise_for_status()
        return resp.json().get("id")
    except httpx.HTTPStatusError as e:
        try:
            code = e.response.json().get("code", "")
            msg = e.response.json().get("message", "")
        except ValueError:
            code, msg = "", e.response.text
        logger.warning("Email send refused (%s %s): %s", e.response.status_code, code, msg)
        return None
    except Exception as exc:  # noqa: BLE001 — never block the caller's flow
        logger.error("Email send error to %s: %s", to, exc)
        return None


def fire_and_forget(coro):
    """Schedule an email send without awaiting it so user flows stay snappy."""
    try:
        asyncio.get_running_loop().create_task(coro)
    except RuntimeError:
        # No loop in this context (unlikely in FastAPI) — run synchronously.
        asyncio.run(coro)


# ----------------------------------------------------------------------------
# Pinslib email templates
# ----------------------------------------------------------------------------
_WRAPPER_OPEN = (
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
    'style="background:#FBF9F5;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#1E1A15">'
    '<tr><td align="center"><table role="presentation" width="560" cellpadding="0" cellspacing="0" '
    'style="max-width:560px;background:#ffffff;border:1px solid #E7E2D7;border-radius:16px;padding:28px">'
    '<tr><td>'
    '<p style="margin:0 0 20px 0;font-size:14px;color:#C2410C;font-weight:700;letter-spacing:2px;text-transform:uppercase">PINSLIB</p>'
)
_WRAPPER_CLOSE = (
    '<p style="margin:28px 0 0 0;padding-top:16px;border-top:1px solid #E7E2D7;font-size:12px;color:#8C8373">'
    'You received this email from Pinslib because your library uses it to manage attendance, fees and messages. '
    'Reply to this email to reach the library at official@pinslib.in. Pinslib never asks for your password by email.'
    '</p></td></tr></table></td></tr></table>'
)


def _wrap(body_html: str) -> str:
    return _WRAPPER_OPEN + body_html + _WRAPPER_CLOSE


def _para(text: str) -> str:
    return f'<p style="margin:0 0 14px 0;font-size:15px;line-height:1.55">{text}</p>'


def _heading(text: str) -> str:
    return f'<h1 style="margin:0 0 16px 0;font-size:22px;font-weight:700">{text}</h1>'


# Templates --------------------------------------------------------------
def signup_received_html(name: str, library_name: str, library_code: str) -> str:
    return _wrap(
        _heading(f"Welcome, {escape(name)}")
        + _para(f"Thanks for registering with <strong>{escape(library_name)}</strong> on Pinslib.")
        + _para(f"Your request is waiting for the library owner's approval. You'll get another email as soon as you're approved and can start marking attendance.")
        + _para(f"Library code: <strong>{escape(library_code)}</strong>")
    )


def owner_added_html(name: str, library_name: str, student_number: str, email: str, temp_password: str) -> str:
    return _wrap(
        _heading(f"You're enrolled at {escape(library_name)}")
        + _para(f"Hi {escape(name)}, the library owner has added you to <strong>{escape(library_name)}</strong> on Pinslib.")
        + _para(f"Your student ID: <strong>{escape(student_number)}</strong>")
        + _para(f"Sign-in email: <strong>{escape(email)}</strong>")
        + _para(f"Temporary password: <strong>{escape(temp_password)}</strong>")
        + _para("Please sign in and change your password from your profile.")
    )


def approval_html(name: str, library_name: str, student_number: str, shift: str, monthly_fee: float) -> str:
    return _wrap(
        _heading("Your registration is approved")
        + _para(f"Hi {escape(name)}, the owner of <strong>{escape(library_name)}</strong> has approved your registration.")
        + _para(f"Student ID: <strong>{escape(student_number)}</strong>")
        + _para(f"Shift: <strong>{escape(shift)}</strong>")
        + _para(f"Monthly fee: <strong>Rs {monthly_fee:,.0f}</strong>")
        + _para("You can now mark attendance from the QR at the library entrance.")
    )


def removal_html(name: str, library_name: str) -> str:
    return _wrap(
        _heading(f"You've been removed from {escape(library_name)}")
        + _para(f"Hi {escape(name)}, your membership at <strong>{escape(library_name)}</strong> has been closed by the library owner.")
        + _para("If you believe this is a mistake, please reach out to the library directly.")
    )


def fee_reminder_html(name: str, library_name: str, pending_amount: float, fee_lines: list[dict]) -> str:
    rows = "".join(
        f'<tr><td style="padding:8px 10px;border-bottom:1px solid #F0EADD">{escape(str(f.get("month", "")))}</td>'
        f'<td style="padding:8px 10px;border-bottom:1px solid #F0EADD;text-align:right"><strong>Rs {float(f.get("amount", 0)):,.0f}</strong></td></tr>'
        for f in fee_lines
    )
    table = (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        'style="margin:4px 0 18px 0;border:1px solid #F0EADD;border-radius:10px;font-size:14px">'
        '<tr><th style="padding:10px;text-align:left;background:#FBF9F5;border-bottom:1px solid #F0EADD">Month</th>'
        '<th style="padding:10px;text-align:right;background:#FBF9F5;border-bottom:1px solid #F0EADD">Amount</th></tr>'
        f'{rows}</table>'
    )
    return _wrap(
        _heading("Pending fee reminder")
        + _para(f"Hi {escape(name)}, this is a friendly reminder from <strong>{escape(library_name)}</strong>.")
        + _para(f"Your total pending dues: <strong>Rs {pending_amount:,.0f}</strong>")
        + table
        + _para("Please clear the dues to avoid any disruption to your seat and attendance.")
    )
