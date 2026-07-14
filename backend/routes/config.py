from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from database import get_db
from models import SystemConfig, RoleRight
from schemas import SystemConfigOut, SystemConfigBulk, RightFeature, RightsBulk
from auth import get_current_user, require_right
from models import RoleEnum
from routes.events import get_event_bus, EventBus

router = APIRouter(prefix="/api/config", tags=["config"])


@router.get("/", response_model=dict)
async def get_config(db: AsyncSession = Depends(get_db), current_user=Depends(get_current_user)):
    result = await db.execute(select(SystemConfig))
    configs = result.scalars().all()
    return {c.key: c.value for c in configs}


@router.put("/", response_model=dict)
async def save_config(data: SystemConfigBulk, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("system_config")), bus: EventBus = Depends(get_event_bus)):
    for key, value in data.config.items():
        result = await db.execute(select(SystemConfig).where(SystemConfig.key == key))
        existing = result.scalar_one_or_none()
        if existing:
            existing.value = value
        else:
            new_config = SystemConfig(key=key, value=value)
            db.add(new_config)

    await db.commit()
    await bus.publish("config_changed")
    return data.config


@router.put("/counter", response_model=dict)
async def update_counter(data: SystemConfigBulk, db: AsyncSession = Depends(get_db), user=Depends(get_current_user), bus: EventBus = Depends(get_event_bus)):
    for key, value in data.config.items():
        result = await db.execute(select(SystemConfig).where(SystemConfig.key == key))
        existing = result.scalar_one_or_none()
        if existing:
            existing.value = value
        else:
            new_config = SystemConfig(key=key, value=value)
            db.add(new_config)
    await db.commit()
    await bus.publish("config_changed")
    return data.config


@router.get("/rights", response_model=list[RightFeature])
async def get_rights(db: AsyncSession = Depends(get_db), current_user=Depends(get_current_user)):
    result = await db.execute(select(RoleRight).order_by(RoleRight.feature_id))
    rights = result.scalars().all()
    return [RightFeature(id=r.feature_id, name=r.feature_name, roles=r.roles) for r in rights]


@router.put("/rights", response_model=list[RightFeature])
async def save_rights(data: RightsBulk, db: AsyncSession = Depends(get_db), current_user=Depends(get_current_user), bus: EventBus = Depends(get_event_bus)):
    import logging, traceback
    logger = logging.getLogger("uvicorn")
    logger.info(f"save_rights called by user {current_user.username} role={current_user.role}")
    if current_user.role != RoleEnum.Administrateur:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Reserve aux administrateurs")
    try:
        for right in data.rights:
            result = await db.execute(select(RoleRight).where(RoleRight.feature_id == right.id))
            existing = result.scalar_one_or_none()
            if existing:
                existing.feature_name = right.name
                existing.roles = right.roles
            else:
                rr = RoleRight(feature_id=right.id, feature_name=right.name, roles=right.roles)
                db.add(rr)
        await db.commit()
        await bus.publish("rights_changed")
        result = await db.execute(select(RoleRight).order_by(RoleRight.feature_id))
        rights = result.scalars().all()
        return [RightFeature(id=r.feature_id, name=r.feature_name, roles=r.roles) for r in rights]
    except Exception as e:
        logger.error(f"save_rights ERROR: {e}\n{traceback.format_exc()}")
        raise
