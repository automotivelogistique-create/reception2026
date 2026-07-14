from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from database import get_db
from models import User
from schemas import LoginRequest, LoginResponse
from auth_jwt import verify_password, get_password_hash, create_access_token

router = APIRouter(prefix="/api/auth", tags=["auth"])

@router.post("/login", response_model=LoginResponse)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == req.username).first()
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Identifiants invalides")
    token = create_access_token({"sub": user.username})
    return LoginResponse(token=token, user={"id": user.id, "username": user.username, "role": user.role})

@router.post("/seed")
def seed_data(db: Session = Depends(get_db)):
    from seed import seed_all
    seed_all(db)
    return {"message": "Seed data created"}
