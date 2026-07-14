from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from database import get_db
from models import Client
from schemas import ClientCreate, ClientOut
from auth import require_right, get_current_user

router = APIRouter(prefix="/api/clients", tags=["clients"])


@router.get("/", response_model=list[ClientOut])
async def list_clients(db: AsyncSession = Depends(get_db), current_user=Depends(get_current_user)):
    result = await db.execute(select(Client).order_by(Client.name))
    return result.scalars().all()


@router.post("/", response_model=ClientOut, status_code=201)
async def create_client(data: ClientCreate, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("manage_clients"))):
    client = Client(
        code=data.code,
        name=data.name,
        contact=data.contact,
        address=data.address,
        email=data.email,
        phone=data.phone,
    )
    db.add(client)
    await db.commit()
    await db.refresh(client)
    return client


@router.put("/{client_id}", response_model=ClientOut)
async def update_client(client_id: UUID, data: ClientCreate, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("manage_clients"))):
    result = await db.execute(select(Client).where(Client.id == client_id))
    client = result.scalar_one_or_none()
    if not client:
        raise HTTPException(status_code=404, detail="Client non trouve")

    client.code = data.code
    client.name = data.name
    client.contact = data.contact
    client.address = data.address
    client.email = data.email
    client.phone = data.phone

    await db.commit()
    await db.refresh(client)
    return client


@router.delete("/{client_id}", status_code=204)
async def delete_client(client_id: UUID, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("manage_clients"))):
    result = await db.execute(select(Client).where(Client.id == client_id))
    client = result.scalar_one_or_none()
    if not client:
        raise HTTPException(status_code=404, detail="Client non trouve")
    await db.delete(client)
    await db.commit()
