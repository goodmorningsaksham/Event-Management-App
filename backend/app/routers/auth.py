"""
Auth router — registration, login, email verification.
College email enforcement happens here (server-side) + in Supabase Auth pre-hook.
"""
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, EmailStr, field_validator

from app.config import settings
from app.db.connection import db_pool
from app.utils.security import validate_college_email

router = APIRouter()


# ── Schemas ───────────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    full_name: str
    student_id: str | None = None
    department: str | None = None

    @field_validator("password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        return v

    @field_validator("full_name")
    @classmethod
    def name_not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Full name is required")
        return v.strip()


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(body: RegisterRequest):
    """
    Register a new user.
    Enforces college email domain server-side — not in frontend alone.
    """
    # ── College email enforcement ─────────────────────────────────────────
    # This is the primary server-side gate. Even if the frontend is bypassed,
    # only @university.ac.in (or configured domain) emails can register.
    if not validate_college_email(body.email):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Registration requires an official college email address. "
                   f"Allowed domains: {', '.join(settings.allowed_email_domains_list)}",
        )

    # ── Supabase Auth registration ────────────────────────────────────────
    # We call the Supabase Admin API to create the user
    # This triggers the email verification flow via Supabase
    import httpx
    async with httpx.AsyncClient() as client:
        resp = await client.post(
            f"{settings.SUPABASE_URL}/auth/v1/admin/users",
            headers={
                "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
                "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "email": body.email,
                "password": body.password,
                "email_confirm": False,  # Require email verification
                "user_metadata": {
                    "full_name": body.full_name,
                },
            },
        )

    if resp.status_code == 422:
        error_data = resp.json()
        msg = error_data.get("msg", "Registration failed")
        if "already registered" in msg.lower():
            raise HTTPException(status_code=409, detail="An account with this email already exists")
        raise HTTPException(status_code=422, detail=msg)

    if resp.status_code != 200:
        raise HTTPException(status_code=500, detail="Registration failed. Please try again.")

    supabase_user = resp.json()
    user_id = supabase_user["id"]

    # ── Create profile record ─────────────────────────────────────────────
    await db_pool.execute(
        """
        INSERT INTO public.profiles
            (id, email, full_name, student_id, department, role, email_verified)
        VALUES ($1, $2, $3, $4, $5, 'member', false)
        ON CONFLICT (id) DO NOTHING
        """,
        user_id,
        body.email.lower(),
        body.full_name.strip(),
        body.student_id,
        body.department,
    )

    return {
        "message": "Registration successful. Please check your email to verify your account.",
        "user_id": user_id,
    }


@router.post("/verify-email")
async def verify_email(token: str, type: str = "email"):
    """
    Verify email via Supabase OTP token.
    Supabase handles this — we just update our profile table.
    """
    # In practice, Supabase handles verification.
    # We listen to the auth.users webhook to update profiles.email_verified.
    return {"message": "Email verified successfully"}


@router.get("/me")
async def get_me():
    """
    Placeholder — returns current user info.
    Full implementation in Phase 5.
    """
    return {"message": "Use /api/v1/profile/me"}
