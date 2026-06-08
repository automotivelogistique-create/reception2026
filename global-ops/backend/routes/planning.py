from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import PlanningItem
from schemas import PlanningCreate, PlanningOut, PlanningStats
from auth_jwt import get_current_user_optional

router = APIRouter(prefix="/api/planning", tags=["planning"])

@router.get("/", response_model=list[PlanningOut])
def list_planning(week: int = 0, year: int = 0, db: Session = Depends(get_db)):
    from datetime import datetime
    query = db.query(PlanningItem)
    if week:
        query = query.filter(PlanningItem.week_number == week)
    if year:
        query = query.filter(PlanningItem.year == year)
    if not week and not year:
        today = datetime.utcnow()
        iso_cal = today.isocalendar()
        query = query.filter(PlanningItem.week_number == iso_cal[1], PlanningItem.year == iso_cal[0])
    return query.order_by(PlanningItem.sku).all()

@router.post("/", response_model=PlanningOut)
def create_planning(data: PlanningCreate, db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    item = PlanningItem(**data.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item

@router.put("/{item_id}", response_model=PlanningOut)
def update_planning(item_id: int, data: PlanningCreate, db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    item = db.query(PlanningItem).filter(PlanningItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Élément non trouvé")
    for key, val in data.model_dump(exclude_unset=True).items():
        setattr(item, key, val)
    db.commit()
    db.refresh(item)
    return item

@router.get("/stats", response_model=PlanningStats)
def planning_stats(db: Session = Depends(get_db)):
    from datetime import datetime
    today = datetime.utcnow()
    iso = today.isocalendar()
    items = db.query(PlanningItem).filter(
        PlanningItem.week_number == iso[1],
        PlanningItem.year == iso[0]
    ).all()
    total_articles = len(items)
    total_units = sum(i.planned_qty for i in items)
    target_units = sum(i.target_qty for i in items)
    capacity = (total_units / target_units * 100) if target_units > 0 else 0
    completed = sum(1 for i in items if i.status == "Completed")
    in_prod = sum(1 for i in items if i.status == "In Production")
    delayed = sum(1 for i in items if i.status == "Delayed")
    return PlanningStats(
        total_articles=total_articles,
        total_units=total_units,
        capacity_used_pct=round(capacity, 1),
        completed=completed,
        in_production=in_prod,
        delayed=delayed
    )
