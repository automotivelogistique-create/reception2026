from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from uuid import UUID

from database import get_db
from models import Session as SessionModel, InvoiceItem, ScannedItem
from schemas import SessionCreate, SessionUpdate, SessionOut, SessionDetail, InvoiceItemOut, ScannedItemOut, InvoiceItemCreate, ScannedItemCreate
from auth import get_current_user_optional
from models import User

router = APIRouter(prefix="/api/sessions", tags=["sessions"])


@router.get("/", response_model=list[SessionOut])
async def list_sessions(db: AsyncSession = Depends(get_db), user=Depends(get_current_user_optional)):
    result = await db.execute(
        select(SessionModel).order_by(SessionModel.created_at.desc())
    )
    sessions = result.scalars().all()
    return sessions


@router.get("/{session_id}", response_model=SessionDetail)
async def get_session(session_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(SessionModel)
        .options(selectinload(SessionModel.invoice_items), selectinload(SessionModel.scanned_items))
        .where(SessionModel.id == session_id)
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session non trouvee")
    return session


@router.post("/", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
async def create_session(data: SessionCreate, db: AsyncSession = Depends(get_db), user=Depends(get_current_user_optional)):
    session = SessionModel(
        type=data.type,
        reference=data.reference,
        external_document_ref=data.external_document_ref,
        third_party_name=data.third_party_name,
        third_party_id=UUID(data.third_party_id) if data.third_party_id else None,
        third_party_type=data.third_party_type,
        created_by=user.id if user else None,
    )
    db.add(session)
    await db.flush()

    for item_data in data.invoice_items:
        item = InvoiceItem(
            session_id=session.id,
            order_number=item_data.order_number,
            code=item_data.code,
            designation=item_data.designation,
            expected_qty=item_data.expected_qty,
            unit_price=item_data.unit_price,
            location=item_data.location,
            colis=item_data.colis,
        )
        db.add(item)

    await db.commit()
    await db.refresh(session)
    return session


@router.put("/{session_id}", response_model=SessionOut)
async def update_session(session_id: UUID, data: SessionUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SessionModel).where(SessionModel.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session non trouvee")

    if data.status is not None:
        session.status = data.status
    if data.palette_count is not None:
        session.palette_count = data.palette_count

    await db.commit()
    await db.refresh(session)
    return session


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(session_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SessionModel).where(SessionModel.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session non trouvee")
    await db.delete(session)
    await db.commit()


@router.post("/{session_id}/items", response_model=InvoiceItemOut, status_code=status.HTTP_201_CREATED)
async def add_invoice_item(session_id: UUID, data: InvoiceItemCreate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SessionModel).where(SessionModel.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session non trouvee")

    item = InvoiceItem(
        session_id=session_id,
        order_number=data.order_number,
        code=data.code,
        designation=data.designation,
        expected_qty=data.expected_qty,
        unit_price=data.unit_price,
        location=data.location,
        colis=data.colis,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return item


@router.post("/{session_id}/scans", response_model=ScannedItemOut, status_code=status.HTTP_201_CREATED)
async def add_scan(session_id: UUID, data: ScannedItemCreate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SessionModel).where(SessionModel.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session non trouvee")

    scan = ScannedItem(
        session_id=session_id,
        code=data.code,
        order_number=data.order_number,
        quantity=data.quantity,
        designation=data.designation,
        location=data.location,
        palette_id=data.palette_id,
        source=data.source,
        operator=data.operator,
    )
    db.add(scan)
    await db.commit()
    await db.refresh(scan)
    return scan


@router.get("/{session_id}/stats")
async def get_session_stats(session_id: UUID, db: AsyncSession = Depends(get_db)):
    items_result = await db.execute(select(InvoiceItem).where(InvoiceItem.session_id == session_id))
    items = items_result.scalars().all()

    scans_result = await db.execute(select(ScannedItem).where(ScannedItem.session_id == session_id))
    scans = scans_result.scalars().all()

    total_expected = sum(i.expected_qty for i in items)
    total_scanned = sum(s.quantity for s in scans)
    unique_palettes = len(set(s.palette_id for s in scans if s.palette_id))

    return {
        "total_expected": total_expected,
        "total_scanned": total_scanned,
        "unique_palettes": unique_palettes,
        "invoice_lines": len(items),
        "scan_count": len(scans),
    }
