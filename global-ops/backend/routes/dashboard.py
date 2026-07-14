from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from database import get_db
from models import Order, ProductionLine, Article
from datetime import datetime, timedelta
from random import randint

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])

def _weekly_trend():
    days = ["LUN", "MAR", "MER", "JEU", "VEN", "SAM", "DIM"]
    return [{"day": d, "value": randint(800, 2000)} for d in days]

def _recent_activity():
    return [
        {"type": "completed", "message": "Commande #821 complétée par Ligne A.", "time_ago": "12 min"},
        {"type": "alert", "message": "Alerte Maintenance sur Ligne B (Vanne 4).", "time_ago": "45 min"},
        {"type": "stock", "message": "Stock réapprovisionné : Acier Galva 2mm.", "time_ago": "1h 20min"},
        {"type": "completed", "message": "Commande #819 expédiée vers Hub Lyon.", "time_ago": "2h"},
        {"type": "person", "message": "Nouvel Opérateur S. Martin assigné à Ligne C.", "time_ago": "3h"},
    ]

@router.get("/stats")
def dashboard_stats(db: Session = Depends(get_db)):
    active_orders = db.query(Order).filter(Order.status.in_(["In Production", "Delayed"])).count()
    delayed_items = db.query(Order).filter(Order.status == "Delayed").count()
    
    lines = db.query(ProductionLine).all()
    total_target = sum(l.target_units for l in lines)
    total_completed = sum(l.completed_units for l in lines)
    efficiency = round((total_completed / total_target * 100) if total_target > 0 else 0, 1)
    
    production_lines = [{
        "id": l.id, "code": l.code, "name": l.name, "supervisor": l.supervisor,
        "target_units": l.target_units, "completed_units": l.completed_units,
        "status": l.status,
        "progress_pct": round((l.completed_units / l.target_units * 100) if l.target_units > 0 else 0)
    } for l in lines]
    
    return {
        "active_orders": active_orders,
        "delayed_items": delayed_items,
        "global_efficiency": efficiency,
        "production_lines": production_lines,
        "weekly_trend": _weekly_trend(),
        "recent_activity": _recent_activity()
    }

@router.get("/trend")
def dashboard_trend():
    return _weekly_trend()

@router.get("/activity")
def recent_activity():
    return _recent_activity()
