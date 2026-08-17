from fastapi import APIRouter
router = APIRouter()

@router.get("")
async def list_admin_events():
    return {"message": "Admin events — Phase 7"}
