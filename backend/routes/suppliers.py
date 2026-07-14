from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from database import get_db
from models import Supplier
from schemas import SupplierCreate, SupplierOut
from auth import require_right, get_current_user

router = APIRouter(prefix="/api/suppliers", tags=["suppliers"])


@router.get("/", response_model=list[SupplierOut])
async def list_suppliers(db: AsyncSession = Depends(get_db), current_user=Depends(get_current_user)):
    result = await db.execute(select(Supplier).order_by(Supplier.name))
    return result.scalars().all()


@router.post("/", response_model=SupplierOut, status_code=201)
async def create_supplier(data: SupplierCreate, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("manage_suppliers"))):
    supplier = Supplier(
        code=data.code,
        name=data.name,
        contact=data.contact,
        address=data.address,
        email=data.email,
        phone=data.phone,
    )
    db.add(supplier)
    await db.commit()
    await db.refresh(supplier)
    return supplier


@router.put("/{supplier_id}", response_model=SupplierOut)
async def update_supplier(supplier_id: UUID, data: SupplierCreate, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("manage_suppliers"))):
    result = await db.execute(select(Supplier).where(Supplier.id == supplier_id))
    supplier = result.scalar_one_or_none()
    if not supplier:
        raise HTTPException(status_code=404, detail="Fournisseur non trouve")

    supplier.code = data.code
    supplier.name = data.name
    supplier.contact = data.contact
    supplier.address = data.address
    supplier.email = data.email
    supplier.phone = data.phone

    await db.commit()
    await db.refresh(supplier)
    return supplier


@router.delete("/{supplier_id}", status_code=204)
async def delete_supplier(supplier_id: UUID, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("manage_suppliers"))):
    result = await db.execute(select(Supplier).where(Supplier.id == supplier_id))
    supplier = result.scalar_one_or_none()
    if not supplier:
        raise HTTPException(status_code=404, detail="Fournisseur non trouve")
    await db.delete(supplier)
    await db.commit()
