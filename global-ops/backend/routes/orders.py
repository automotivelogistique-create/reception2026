from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import Order
from schemas import OrderCreate, OrderOut, OrderStats
from auth_jwt import get_current_user_optional

router = APIRouter(prefix="/api/orders", tags=["orders"])

@router.get("/", response_model=list[OrderOut])
def list_orders(q: str = "", status: str = "", db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    query = db.query(Order)
    if q:
        query = query.filter(Order.reference.contains(q) | Order.article_code.contains(q) | Order.designation.contains(q))
    if status:
        query = query.filter(Order.status == status)
    return query.order_by(Order.created_at.desc()).all()

@router.post("/", response_model=OrderOut)
def create_order(data: OrderCreate, db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    order = Order(**data.model_dump())
    db.add(order)
    db.commit()
    db.refresh(order)
    return order

@router.put("/{order_id}", response_model=OrderOut)
def update_order(order_id: int, data: OrderCreate, db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Commande non trouvée")
    for key, val in data.model_dump(exclude_unset=True).items():
        setattr(order, key, val)
    db.commit()
    db.refresh(order)
    return order

@router.delete("/{order_id}")
def delete_order(order_id: int, db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Commande non trouvée")
    db.delete(order)
    db.commit()
    return {"detail": "Supprimé"}

@router.get("/stats", response_model=OrderStats)
def order_stats(db: Session = Depends(get_db)):
    total = db.query(Order).count()
    active = db.query(Order).filter(Order.status == "In Production").count()
    delayed = db.query(Order).filter(Order.status == "Delayed").count()
    completed = db.query(Order).filter(Order.status == "Completed").count()
    return OrderStats(total=total, active=active, delayed=delayed, completed=completed)
