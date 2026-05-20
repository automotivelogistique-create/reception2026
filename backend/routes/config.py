from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from database import get_db
from models import SystemConfig
from schemas import SystemConfigOut, SystemConfigBulk

router = APIRouter(prefix="/api/config", tags=["config"])


@router.get("/", response_model=dict)
async def get_config(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SystemConfig))
    configs = result.scalars().all()
    return {c.key: c.value for c in configs}


@router.put("/", response_model=dict)
async def save_config(data: SystemConfigBulk, db: AsyncSession = Depends(get_db)):
    for key, value in data.config.items():
        result = await db.execute(select(SystemConfig).where(SystemConfig.key == key))
        existing = result.scalar_one_or_none()
        if existing:
            existing.value = value
        else:
            new_config = SystemConfig(key=key, value=value)
            db.add(new_config)

    await db.commit()
    return data.config
