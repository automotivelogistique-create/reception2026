from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from database import get_db
from models import QualityRedList
from schemas import QualityRedListCreate, QualityRedListOut, QualityRedListUpdateCriteria
from auth import get_current_user, require_right

router = APIRouter(prefix="/api/quality", tags=["quality"])


@router.get("/red-list", response_model=list[QualityRedListOut])
async def list_red_list(db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    result = await db.execute(select(QualityRedList).order_by(QualityRedList.created_at.desc()))
    return result.scalars().all()


@router.post("/red-list", response_model=QualityRedListOut, status_code=status.HTTP_201_CREATED)
async def add_to_red_list(data: QualityRedListCreate, db: AsyncSession = Depends(get_db), user=Depends(require_right("manage_quality_red_list"))):
    existing = await db.execute(select(QualityRedList).where(QualityRedList.article_code == data.article_code))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Article deja dans la liste rouge")

    entry = QualityRedList(
        article_code=data.article_code,
        designation=data.designation,
        reason=data.reason,
        criteria=data.criteria,
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return entry


@router.put("/red-list/{entry_id}/criteria", response_model=QualityRedListOut)
async def update_red_list_criteria(entry_id: UUID, data: QualityRedListUpdateCriteria, db: AsyncSession = Depends(get_db), user=Depends(require_right("manage_quality_red_list"))):
    result = await db.execute(select(QualityRedList).where(QualityRedList.id == entry_id))
    entry = result.scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=404, detail="Entree non trouvee")
    entry.criteria = data.criteria
    await db.commit()
    await db.refresh(entry)
    return entry


@router.put("/red-list/{entry_id}/close", response_model=QualityRedListOut)
async def close_red_list_entry(entry_id: UUID, db: AsyncSession = Depends(get_db), user=Depends(require_right("manage_quality_red_list"))):
    result = await db.execute(select(QualityRedList).where(QualityRedList.id == entry_id))
    entry = result.scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=404, detail="Entree non trouvee")
    entry.status = "CLOSED"
    await db.commit()
    await db.refresh(entry)
    return entry


@router.put("/red-list/{entry_id}/reset-counter", response_model=QualityRedListOut)
async def reset_red_list_counter(entry_id: UUID, db: AsyncSession = Depends(get_db), user=Depends(require_right("manage_quality_red_list"))):
    result = await db.execute(select(QualityRedList).where(QualityRedList.id == entry_id))
    entry = result.scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=404, detail="Entree non trouvee")
    entry.success_counter = 0
    await db.commit()
    await db.refresh(entry)
    return entry


@router.delete("/red-list/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_from_red_list(entry_id: UUID, db: AsyncSession = Depends(get_db), user=Depends(require_right("manage_quality_red_list"))):
    result = await db.execute(select(QualityRedList).where(QualityRedList.id == entry_id))
    entry = result.scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=404, detail="Entree non trouvee")
    await db.delete(entry)
    await db.commit()
