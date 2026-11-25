from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import User, RoleEnum
from schemas import LoginRequest, LoginResponse, RefreshRequest, RefreshResponse
from auth import verify_password, get_password_hash, create_access_token, create_refresh_token, decode_token, get_current_user

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=LoginResponse)
async def login(request: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(User).where(func.lower(User.username) == request.username.strip().lower())
    )
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Identifiants invalides")

    if not verify_password(request.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Identifiants invalides")

    token = create_access_token(data={"sub": user.username, "role": user.role})
    refresh_token = create_refresh_token(data={"sub": user.username})
    return LoginResponse(
        token=token,
        refresh_token=refresh_token,
        user={
            "id": str(user.id),
            "username": user.username,
            "role": user.role.value if hasattr(user.role, 'value') else user.role,
        }
    )


@router.post("/refresh", response_model=RefreshResponse)
async def refresh_token(request: RefreshRequest, db: AsyncSession = Depends(get_db)):
    payload = decode_token(request.refresh_token)
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token invalide ou expiré")

    username = payload.get("sub")
    if not username:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token invalide")

    result = await db.execute(select(User).where(func.lower(User.username) == username.lower()))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Utilisateur introuvable")

    access_token = create_access_token(data={"sub": user.username, "role": user.role})
    new_refresh_token = create_refresh_token(data={"sub": user.username})

    return RefreshResponse(
        access_token=access_token,
        refresh_token=new_refresh_token,
        user={
            "id": str(user.id),
            "username": user.username,
            "role": user.role.value if hasattr(user.role, 'value') else user.role,
        }
    )


@router.post("/seed")
async def seed_default_users(db: AsyncSession = Depends(get_db), current_user=Depends(get_current_user)):
    if current_user.role != RoleEnum.Administrateur:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Reserve aux administrateurs")
    result = await db.execute(select(User))
    existing = result.scalars().all()
    if existing:
        return {"message": "Users already exist", "count": len(existing)}

    default_users = [
        {"username": "Magasinier", "password": "1234", "role": "Magasinier"},
        {"username": "Superviseur", "password": "1234", "role": "Superviseur"},
        {"username": "Admin", "password": "admin", "role": "Administrateur"},
    ]

    for u in default_users:
        new_user = User(
            username=u["username"],
            password_hash=get_password_hash(u["password"]),
            role=u["role"],
        )
        db.add(new_user)

    await db.commit()
    return {"message": "Default users created", "count": len(default_users)}
