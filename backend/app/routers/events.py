from fastapi import APIRouter
router = APIRouter()

@router.get("")
async def list_events():
    return {"message": "Events listing — Phase 5"}
