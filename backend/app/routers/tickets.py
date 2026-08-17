from fastapi import APIRouter
router = APIRouter()

@router.get("")
async def list_tickets():
    return {"message": "Tickets — Phase 6"}
