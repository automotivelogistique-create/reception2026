from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import ProductionLine
from schemas import ProductionLineCreate, ProductionLineOut
from auth_jwt import get_current_user_optional

router = APIRouter(prefix="/api/production-lines", tags=["production-lines"])

@router.get("/", response_model=list[ProductionLineOut])
def list_lines(db: Session = Depends(get_db)):
    return db.query(ProductionLine).order_by(ProductionLine.code).all()

@router.post("/", response_model=ProductionLineOut)
def create_line(data: ProductionLineCreate, db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    line = ProductionLine(**data.model_dump())
    db.add(line)
    db.commit()
    db.refresh(line)
    return line

@router.put("/{line_id}", response_model=ProductionLineOut)
def update_line(line_id: int, data: ProductionLineCreate, db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    line = db.query(ProductionLine).filter(ProductionLine.id == line_id).first()
    if not line:
        raise HTTPException(status_code=404, detail="Ligne non trouvée")
    for key, val in data.model_dump(exclude_unset=True).items():
        setattr(line, key, val)
    db.commit()
    db.refresh(line)
    return line
