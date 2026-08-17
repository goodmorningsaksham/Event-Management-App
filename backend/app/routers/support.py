from fastapi import APIRouter
router = APIRouter()

@router.post("")
async def submit_support():
    return {"message": "Support — Phase 5"}
