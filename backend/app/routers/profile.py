"""Stub routers — implemented fully in Phase 5-7."""
from fastapi import APIRouter

router = APIRouter()

@router.get("/me")
async def get_profile():
    return {"message": "Profile endpoint — Phase 5"}
