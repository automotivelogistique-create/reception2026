from fastapi import APIRouter, Depends
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import Session as SessionModel, InvoiceItem, ScannedItem
from schemas import DashboardStats
from uuid import UUID
from auth import require_right

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/stats", response_model=DashboardStats)
async def get_dashboard_stats(db: AsyncSession = Depends(get_db), current_user=Depends(require_right("view_dashboard"))):
    sessions_result = await db.execute(
        select(SessionModel).order_by(SessionModel.created_at.desc())
    )
    sessions = sessions_result.scalars().all()

    total = len(sessions)
    completed = sum(1 for s in sessions if s.status == "COMPLETED")

    # Bulk fetch all invoice items and scans
    session_ids = [s.id for s in sessions]
    items_all = []
    scans_all = []
    if session_ids:
        items_result = await db.execute(
            select(InvoiceItem).where(InvoiceItem.session_id.in_(session_ids))
        )
        items_all = items_result.scalars().all()

        scans_result = await db.execute(
            select(ScannedItem).where(ScannedItem.session_id.in_(session_ids))
        )
        scans_all = scans_result.scalars().all()

    # Build per-session scan map
    scan_map_by_session = {}
    for scan in scans_all:
        key = f"{scan.code}|{scan.order_number or 'DEFAULT'}"
        if scan.session_id not in scan_map_by_session:
            scan_map_by_session[scan.session_id] = {}
        scan_map_by_session[scan.session_id][key] = scan_map_by_session[scan.session_id].get(key, 0) + scan.quantity

    # Build per-session item totals and anomaly counts
    items_by_session = {}
    for item in items_all:
        if item.session_id not in items_by_session:
            items_by_session[item.session_id] = []
        items_by_session[item.session_id].append(item)

    totals_by_session = {}
    anomaly_counts = {}
    for session_id in session_ids:
        session_items = items_by_session.get(session_id, [])
        session_scans = scan_map_by_session.get(session_id, {})
        total_expected = sum(item.expected_qty for item in session_items)
        total_scanned = sum(scan_map_by_session.get(session_id, {}).get(
            f"{item.code}|{item.order_number or 'DEFAULT'}", 0
        ) for item in session_items)
        anomalies = 0
        for item in session_items:
            key = f"{item.code}|{item.order_number or 'DEFAULT'}"
            scanned_qty = session_scans.get(key, 0)
            if scanned_qty != item.expected_qty:
                anomalies += 1
        totals_by_session[session_id] = {
            "total_expected": total_expected,
            "total_scanned": total_scanned,
        }
        anomaly_counts[session_id] = anomalies

    total_anomalies = sum(anomaly_counts.values())

    status_counts = {}
    for s in sessions:
        status_counts[s.status] = status_counts.get(s.status, 0) + 1

    recent = sessions[:10]
    recent_list = []
    sessions_summary = []

    for s in sessions:
        sid = s.id
        totals = totals_by_session.get(sid, {"total_expected": 0, "total_scanned": 0})
        summary_entry = {
            "id": str(sid),
            "reference": s.reference,
            "third_party": s.third_party_name,
            "status": s.status,
            "type": s.type,
            "created_at": s.created_at.isoformat() if s.created_at else "",
            "total_expected_qty": float(totals["total_expected"]),
            "total_scanned_qty": float(totals["total_scanned"]),
            "anomaly_count": anomaly_counts.get(sid, 0),
        }
        sessions_summary.append(summary_entry)
        if len(recent_list) < 10:
            recent_list.append(summary_entry)

    return DashboardStats(
        total_sessions=total,
        completed_sessions=completed,
        total_anomalies=total_anomalies,
        sessions_by_status=status_counts,
        recent_sessions=recent_list,
        sessions_summary=sessions_summary,
    )
