"""
Security utilities:
- College email domain validation (server-side, strict)
- HMAC-SHA256 signing for QR codes
- JWT verification (Supabase tokens)
- Password hashing (for internal use where applicable)
"""
import base64
import hashlib
import hmac
import json
import re
import secrets
import time
import uuid

import structlog
from jose import JWTError, jwt

from app.config import settings

log = structlog.get_logger(__name__)

# ── Email Validation ──────────────────────────────────────────────────────────

_EMAIL_REGEX = re.compile(r"^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$")


def validate_college_email(email: str) -> bool:
    """
    Server-side college email domain validation.

    Security notes:
    - Uses EXACT domain matching (not endswith) to prevent evil.university.ac.in attacks
    - Case-insensitive
    - Validates basic email structure first
    """
    if not email or not isinstance(email, str):
        return False

    email = email.strip().lower()

    if not _EMAIL_REGEX.match(email):
        return False

    if "@" not in email:
        return False

    _, domain = email.rsplit("@", 1)
    allowed = settings.allowed_email_domains_list

    # EXACT match only — no substring/suffix matching
    return domain in allowed


# ── QR Code Security ──────────────────────────────────────────────────────────

def _get_qr_secret(version: int) -> bytes:
    """
    Returns the signing secret for the given version.
    In production, support multiple versions for key rotation.
    """
    # In a real multi-version system, you would retrieve versioned keys
    # from a secure secrets manager. For now, the single key covers v1.
    if version != settings.QR_SECRET_VERSION:
        raise ValueError(f"Unsupported QR secret version: {version}")
    return settings.QR_SECRET_KEY.encode("utf-8")


def generate_qr_payload(
    ticket_id: str,
    booking_id: str,
    event_id: str,
    user_id: str,
    issued_at: int | None = None,
    expires_at: int | None = None,
) -> str:
    """
    Generate a cryptographically signed, opaque QR payload.

    Format: v{version}:{base64url(json_payload)}:{hmac_hex}

    The QR code embeds this string — NOT a raw ticket/booking ID.
    An attacker who intercepts the QR string cannot:
    - Forge a valid QR for a different ticket (no secret key)
    - Modify any field (HMAC covers the entire payload)
    - Reuse a scanned ticket (server checks status = 'confirmed')
    """
    version = settings.QR_SECRET_VERSION
    now = issued_at or int(time.time())

    payload = {
        "tid": ticket_id,
        "bid": booking_id,
        "eid": event_id,
        "uid": user_id,
        "iat": now,
        "exp": expires_at,
        "nonce": secrets.token_hex(8),  # Adds entropy; makes identical tickets differ
    }

    payload_json = json.dumps(payload, separators=(",", ":"), sort_keys=True)
    payload_b64 = base64.urlsafe_b64encode(payload_json.encode()).decode().rstrip("=")

    secret = _get_qr_secret(version)
    signature = hmac.new(secret, payload_b64.encode(), hashlib.sha256).hexdigest()

    return f"v{version}:{payload_b64}:{signature}"


def verify_qr_payload(qr_string: str) -> dict:
    """
    Verify and decode a QR payload.

    Raises ValueError with a safe message if verification fails.
    Never reveals WHY verification failed to the caller (prevents oracle attacks).
    """
    try:
        # FIX-05: Use maxsplit=2 to handle any colons that might appear in
        # future payload extensions, and to prevent format-confusion attacks.
        parts = qr_string.split(":", 2)
        if len(parts) != 3:
            raise ValueError("Invalid QR format")

        version_str, payload_b64, signature = parts

        # Basic sanity checks before expensive crypto operations
        if not payload_b64 or not signature:
            raise ValueError("Missing QR components")
        # SHA-256 hex digest is always 64 characters
        if len(signature) != 64:
            raise ValueError("Invalid signature length")

        if not version_str.startswith("v"):
            raise ValueError("Invalid QR version prefix")

        version = int(version_str[1:])
        secret = _get_qr_secret(version)

        # Constant-time HMAC comparison — prevents timing attacks
        expected_sig = hmac.new(secret, payload_b64.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected_sig, signature):
            raise ValueError("Invalid QR signature")

        # Add padding back for base64 decoding
        padding = 4 - len(payload_b64) % 4
        payload_json = base64.urlsafe_b64decode(payload_b64 + "=" * padding).decode()
        payload = json.loads(payload_json)

        # Check expiry
        exp = payload.get("exp")
        if exp and int(time.time()) > exp:
            raise ValueError("QR code has expired")

        return payload

    except (ValueError, KeyError, json.JSONDecodeError) as e:
        log.warning("QR verification failed", error=str(e))
        raise ValueError("Invalid or expired QR code") from e


# ── JWT Verification ──────────────────────────────────────────────────────────

def verify_supabase_jwt(token: str) -> dict:
    """
    Verify a Supabase-issued JWT and return the decoded claims.

    IMPORTANT: We DO NOT trust role claims from the JWT.
    We only use this to extract the user's UUID (sub claim).
    Role is always fetched from the database.
    """
    try:
        claims = jwt.decode(
            token,
            settings.SUPABASE_JWT_SECRET,
            algorithms=["HS256"],
            options={"verify_aud": False},
        )
        return claims
    except JWTError as e:
        log.warning("JWT verification failed", error=str(e))
        raise ValueError("Invalid or expired token") from e


# ── Utilities ─────────────────────────────────────────────────────────────────

def generate_ticket_number(sequence: int) -> str:
    """
    Generate a human-readable ticket number.
    Format: AST-YYYY-NNNNN (e.g. AST-2026-00342)
    """
    year = time.strftime("%Y")
    return f"AST-{year}-{sequence:05d}"


def generate_idempotency_key() -> str:
    return str(uuid.uuid4())
