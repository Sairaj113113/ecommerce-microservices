from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from .database import get_db

router = APIRouter(tags=["health"])

@router.get("/health")
def liveness():
    return {"service": "product-service", "status": "healthy"}

@router.get("/ready")
def readiness(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Database is not ready") from exc
    return {"service": "product-service", "status": "ready", "database": "connected"}
