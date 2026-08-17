from fastapi import APIRouter
router = APIRouter()

@router.get("/overview")
async def overview():
    return {"message": "Analytics — Phase 7"}
