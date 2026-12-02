from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.responses import JSONResponse
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from uuid import UUID

from datetime import datetime
from database import get_db
from models import Session as SessionModel, InvoiceItem, ScannedItem, QualityRedList
from schemas import SessionCreate, SessionUpdate, SessionOut, SessionListOut, SessionDetail, InvoiceItemOut, ScannedItemOut, InvoiceItemCreate, InvoiceItemUpdate, ScannedItemCreate, QcDecision
from auth import get_current_user, require_right
from models import User
from routes.events import get_event_bus, EventBus

router = APIRouter(prefix="/api/sessions", tags=["sessions"])

# ── In-memory idempotency store (TTL 30 s, survives only within one process lifetime) ──────────────
_idempotency_store: dict[str, tuple[int, dict, float]] = {}  # key → (status, body, epoch_ts)
_IDEMPOTENCY_TTL_SECS = 30


def _get_idem_key(request: Request) -> str | None:
    return request.headers.get("Idempotency-Key")


async def _maybe_cache_idempotent(key: str | None, status_code: int, body: dict) -> None:
    """Store a response under the given idempotency key for deduplication."""
    if not key:
        return
    now = datetime.utcnow().timestamp()
    _idempotency_store[key] = (status_code, body, now)
    # Prune expired entries
    expired = [k for k, (_, _, ts) in _idempotency_store.items()
               if now - ts > _IDEMPOTENCY_TTL_SECS]
    for k in expired:
        del _idempotency_store[k]


@router.get("/", response_model=list[SessionListOut])
async def list_sessions(db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    result = await db.execute(
        select(SessionModel).order_by(SessionModel.created_at.desc())
    )
    sessions = result.scalars().all()

    # Compute totals for each session
    session_ids = [s.id for s in sessions]
    if session_ids:
        # Bulk fetch invoice item totals
        items_result = await db.execute(
            select(InvoiceItem.session_id, func.sum(InvoiceItem.expected_qty).label("total_expected"))
            .where(InvoiceItem.session_id.in_(session_ids))
            .group_by(InvoiceItem.session_id)
        )
        items_totals = {row.session_id: row.total_expected for row in items_result}

        # Bulk fetch scan totals
        scans_result = await db.execute(
            select(ScannedItem.session_id, func.sum(ScannedItem.quantity).label("total_scanned"))
            .where(ScannedItem.session_id.in_(session_ids))
            .group_by(ScannedItem.session_id)
        )
        scans_totals = {row.session_id: row.total_scanned for row in scans_result}

        # Bulk fetch per-item scan counts for anomaly detection
        items_all = await db.execute(
            select(InvoiceItem).where(InvoiceItem.session_id.in_(session_ids))
        )
        items_all_list = items_all.scalars().all()

        scans_all = await db.execute(
            select(ScannedItem).where(ScannedItem.session_id.in_(session_ids))
        )
        scans_all_list = scans_all.scalars().all()

        # Build scan map per session: (code, order_number) -> total qty
        scan_map_by_session = {}
        for scan in scans_all_list:
            key = f"{scan.code}|{scan.order_number or 'DEFAULT'}"
            if scan.session_id not in scan_map_by_session:
                scan_map_by_session[scan.session_id] = {}
            scan_map_by_session[scan.session_id][key] = scan_map_by_session[scan.session_id].get(key, 0) + scan.quantity

        anomaly_counts = {}
        for item in items_all_list:
            key = f"{item.code}|{item.order_number or 'DEFAULT'}"
            session_scan_map = scan_map_by_session.get(item.session_id, {})
            scanned_qty = session_scan_map.get(key, 0)
            if scanned_qty != item.expected_qty:
                anomaly_counts[item.session_id] = anomaly_counts.get(item.session_id, 0) + 1

        # Attach computed fields
        result_list = []
        for s in sessions:
            result_list.append({
                **{c.name: getattr(s, c.name) for c in s.__table__.columns},
                "total_expected_qty": float(items_totals.get(s.id, 0)),
                "total_scanned_qty": float(scans_totals.get(s.id, 0)),
                "anomaly_count": anomaly_counts.get(s.id, 0),
            })
        return result_list
    return sessions


@router.get("/{session_id}", response_model=SessionDetail)
async def get_session(session_id: UUID, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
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
async def create_session(data: SessionCreate, db: AsyncSession = Depends(get_db), user=Depends(require_right("create_session")), bus: EventBus = Depends(get_event_bus)):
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
    await bus.publish("sessions_changed", {"session_id": str(session.id)})
    return session


@router.put("/{session_id}", response_model=SessionOut)
async def update_session(session_id: UUID, data: SessionUpdate, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("change_session_status")), bus: EventBus = Depends(get_event_bus)):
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
    await bus.publish("sessions_changed", {"session_id": str(session_id)})
    return session


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(session_id: UUID, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("delete_session")), bus: EventBus = Depends(get_event_bus)):
    result = await db.execute(select(SessionModel).where(SessionModel.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session non trouvee")
    await db.delete(session)
    await db.commit()
    await bus.publish("sessions_changed", {"session_id": str(session_id)})


@router.post("/{session_id}/items", response_model=InvoiceItemOut, status_code=status.HTTP_201_CREATED)
async def add_invoice_item(session_id: UUID, data: InvoiceItemCreate, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("import_invoice")), bus: EventBus = Depends(get_event_bus)):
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
    await bus.publish("sessions_changed", {"session_id": str(session_id)})
    return item


@router.put("/{session_id}/items", response_model=InvoiceItemOut)
async def update_invoice_item(session_id: UUID, data: InvoiceItemUpdate, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("modifier_quantites_lignes")), bus: EventBus = Depends(get_event_bus)):
    result = await db.execute(
        select(InvoiceItem)
        .where(
            InvoiceItem.session_id == session_id,
            InvoiceItem.code == data.code,
            InvoiceItem.order_number == data.order_number,
        )
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Article non trouve dans la session")

    item.expected_qty = data.expected_qty
    await db.commit()
    await db.refresh(item)
    await bus.publish("sessions_changed", {"session_id": str(session_id)})
    return item


@router.post("/{session_id}/scans", response_model=ScannedItemOut, status_code=status.HTTP_201_CREATED)
async def add_scan(request: Request, session_id: UUID, data: ScannedItemCreate, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("scan_articles")), bus: EventBus = Depends(get_event_bus)):
    # Idempotency check
    idem_key = _get_idem_key(request)
    if idem_key:
        entry = _idempotency_store.get(idem_key)
        if entry is not None:
            status_code, cached_body, _ = entry
            return JSONResponse(content=cached_body, status_code=status_code)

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
        qc_required=data.qc_required or False,
        qc_status=data.qc_status,
        conforming_quantity=data.conforming_quantity,
        non_conforming_quantity=data.non_conforming_quantity,
        qc_procedure=data.qc_procedure,
        qc_released=data.qc_released or False,
        qc_checked_by=data.qc_checked_by,
    )
    await db.commit()
    await db.refresh(scan)
    await bus.publish("session_scanned", {"session_id": str(session_id)})
    resp = scan
    if idem_key:
        _idempotency_store[idem_key] = (201, dict(resp.__dict__), datetime.utcnow().timestamp())
    return resp


@router.put("/{session_id}/scans/{scan_id}/qc", response_model=ScannedItemOut)
async def update_scan_qc(request: Request, session_id: UUID, scan_id: UUID, data: QcDecision, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("manage_quality_red_list")), bus: EventBus = Depends(get_event_bus)):
    # Idempotency check
    idem_key = _get_idem_key(request)
    if idem_key:
        entry = _idempotency_store.get(idem_key)
        if entry is not None:
            status_code, cached_body, _ = entry
            return JSONResponse(content=cached_body, status_code=status_code)

    result = await db.execute(
        select(ScannedItem).where(ScannedItem.id == scan_id, ScannedItem.session_id == session_id)
    )
    scan = result.scalar_one_or_none()
    if not scan:
        raise HTTPException(status_code=404, detail="Scan non trouve")

    scan.qc_status = data.qc_status
    scan.qc_checked_by = data.qc_checked_by
    scan.qc_checked_at = datetime.utcnow()
    scan.non_conformity_type = data.non_conformity_type
    scan.decision_type = data.decision_type
    scan.rejected_quantity = data.rejected_quantity
    # Nouveaux champs pour le contrôle qualité détaillé
    scan.conforming_quantity = data.conforming_quantity
    scan.non_conforming_quantity = data.non_conforming_quantity
    scan.qc_procedure = data.qc_procedure

    # Libération automatique si demandée et approuvée
    if data.qc_release and data.qc_status == "approved":
        scan.qc_released = True
        scan.qc_released_at = datetime.utcnow()
        scan.qc_released_by = data.qc_checked_by

    if data.qc_status == "approved":
        # Si approuvé, la quantité conforme = quantité scannée (sauf si spécifié autrement)
        if scan.conforming_quantity is None:
            scan.conforming_quantity = scan.quantity
        scan.non_conforming_quantity = 0
        
        red_list_result = await db.execute(
            select(QualityRedList).where(QualityRedList.article_code == scan.code)
        )
        red_entry = red_list_result.scalar_one_or_none()
        if red_entry:
            red_entry.success_counter += 1
    elif data.qc_status == "rejected":
        # Si rejeté, on a les quantités détaillées fournies par le contrôleur
        # conforming_quantity + non_conforming_quantity = quantity (total scanné)
        # Si non fourni, on considère tout comme non conforme
        if scan.conforming_quantity is None:
            scan.conforming_quantity = 0
        if scan.non_conforming_quantity is None:
            scan.non_conforming_quantity = scan.quantity
        
        red_list_result = await db.execute(
            select(QualityRedList).where(QualityRedList.article_code == scan.code)
        )
        red_entry = red_list_result.scalar_one_or_none()
        if red_entry:
            red_entry.success_counter = 0

    await db.commit()
    await db.refresh(scan)
    await bus.publish("sessions_changed", {"session_id": str(session_id)})
    if idem_key:
        _idempotency_store[idem_key] = (200, dict(scan.__dict__), datetime.utcnow().timestamp())
    return scan


@router.get("/{session_id}/stats")
async def get_session_stats(session_id: UUID, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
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
