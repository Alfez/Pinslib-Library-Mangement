import re
from fastapi import HTTPException


def require_phone(value: str | None) -> str:
    """Return a cleaned Indian/international mobile number or raise 400."""
    cleaned = re.sub(r"[^\d+]", "", (value or "").strip())
    digits = re.sub(r"\D", "", cleaned)
    if len(digits) == 10 and digits[0] in "6789":
        return f"+91 {digits}"
    if len(digits) == 12 and digits.startswith("91") and digits[2] in "6789":
        return f"+91 {digits[2:]}"
    if cleaned.startswith("+") and 11 <= len(digits) <= 15:
        return cleaned
    raise HTTPException(status_code=400, detail="Enter a valid 10-digit mobile number")
