"""
Profile router — authenticated user profile retrieval and updates.
"""
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.db.connection import db_pool
from app.dependencies import CurrentUser, get_current_user_id

router = APIRouter()


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(None, min_length=2, max_length=100)
    student_id: str | None = Field(None, max_length=50)
    department: str | None = Field(None, max_length=100)
    year_of_study: int | None = Field(None, ge=1, le=6)
    bio: str | None = Field(None, max_length=500)
    phone: str | None = Field(None, max_length=20)
    avatar_url: str | None = Field(None, max_length=500)


@router.get("/me", summary="Get current user profile")
async def get_my_profile(current_user: CurrentUser):
    """
    Retrieve the authenticated user's complete profile.
    Requires valid JWT token.
    """
    return current_user


@router.patch("/me", summary="Update current user profile")
async def update_my_profile(
    body: ProfileUpdateRequest,
    current_user_id: Annotated[str, Depends(get_current_user_id)],
):
    """
    Update profile fields for the authenticated user.
    Server-side validation ensures only safe editable fields are updated.
    """
    updates = []
    params = []

    fields = [
        ("full_name", body.full_name),
        ("student_id", body.student_id),
        ("department", body.department),
        ("year_of_study", body.year_of_study),
        ("bio", body.bio),
        ("phone", body.phone),
        ("avatar_url", body.avatar_url),
    ]

    for field_name, value in fields:
        if value is not None:
            params.append(value)
            updates.append(f"{field_name} = ${len(params)}")

    if not updates:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No fields to update")

    params.append(uuid.UUID(current_user_id))
    query = f"""
        UPDATE public.profiles
        SET {', '.join(updates)}, updated_at = now()
        WHERE id = ${len(params)}
        RETURNING id, email, full_name, student_id, department, year_of_study, bio, phone, avatar_url, role, is_active, email_verified, updated_at
    """

    row = await db_pool.fetchrow(query, *params)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found")

    return dict(row)


@router.get("/{user_id}/public", summary="Get public profile summary")
async def get_public_profile(user_id: str):
    """
    Returns public user summary (name, department, year) without private fields (email, phone, student ID).
    Prevents unauthorized information disclosure.
    """
    try:
        user_uuid = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="User not found")

    row = await db_pool.fetchrow(
        """
        SELECT id, full_name, department, year_of_study, avatar_url, role, created_at
        FROM public.profiles
        WHERE id = $1 AND is_active = true
        """,
        user_uuid,
    )
    if not row:
        raise HTTPException(status_code=404, detail="User not found")

    return dict(row)
