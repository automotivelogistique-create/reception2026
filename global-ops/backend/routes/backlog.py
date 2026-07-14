from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import BacklogItem
from schemas import BacklogCreate, BacklogOut, BacklogStats
from auth_jwt import get_current_user_optional
from datetime import datetime

router = APIRouter(prefix="/api/backlog", tags=["backlog"])

@router.get("/", response_model=list[BacklogOut])
def list_backlog(status: str = "", priority: str = "", db: Session = Depends(get_db)):
    query = db.query(BacklogItem)
    if status:
        query = query.filter(BacklogItem.status == status)
    if priority:
        query = query.filter(BacklogItem.priority == priority)
    return query.order_by(BacklogItem.created_at.desc()).all()

@router.post("/", response_model=BacklogOut)
def create_backlog(data: BacklogCreate, db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    item = BacklogItem(**data.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item

@router.put("/{item_id}", response_model=BacklogOut)
def update_backlog(item_id: int, data: BacklogCreate, db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    item = db.query(BacklogItem).filter(BacklogItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Élément non trouvé")
    for key, val in data.model_dump(exclude_unset=True).items():
        setattr(item, key, val)
    db.commit()
    db.refresh(item)
    return item

@router.delete("/{item_id}")
def delete_backlog(item_id: int, db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    item = db.query(BacklogItem).filter(BacklogItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Élément non trouvé")
    db.delete(item)
    db.commit()
    return {"detail": "Supprimé"}

@router.get("/stats", response_model=BacklogStats)
def backlog_stats(db: Session = Depends(get_db)):
    items = db.query(BacklogItem).all()
    total = sum(i.ordered_qty for i in items)
    planned = sum(i.planned_qty for i in items)
    coverage = (planned / total * 100) if total > 0 else 0
    critical = sum(1 for i in items if i.priority == "Critical")
    return BacklogStats(
        total_backlog=total,
        planning_coverage_pct=round(coverage, 1),
        critical_priority=critical,
        avg_lead_time_days=4.2
    )
