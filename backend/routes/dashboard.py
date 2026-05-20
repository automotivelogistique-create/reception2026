from fastapi import APIRouter, Depends
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import Session as SessionModel, InvoiceItem, ScannedItem
from schemas import DashboardStats

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/stats", response_model=DashboardStats)
async def get_dashboard_stats(db: AsyncSession = Depends(get_db)):
    sessions_result = await db.execute(select(SessionModel))
    sessions = sessions_result.scalars().all()

    total = len(sessions)
    completed = sum(1 for s in sessions if s.status == "COMPLETED")

    anomalies = 0
    for session in sessions:
        items_result = await db.execute(select(InvoiceItem).where(InvoiceItem.session_id == session.id))
        items = items_result.scalars().all()
        scans_result = await db.execute(select(ScannedItem).where(ScannedItem.session_id == session.id))
        scans = scans_result.scalars().all()

        scan_map = {}
        for s in scans:
            key = f"{s.code}|{s.order_number or 'DEFAULT'}"
            scan_map[key] = scan_map.get(key, 0) + s.quantity

        for item in items:
            key = f"{item.code}|{item.order_number or 'DEFAULT'}"
            scanned_qty = scan_map.get(key, 0)
            if scanned_qty != item.expected_qty:
                anomalies += 1

    status_counts = {}
    for s in sessions:
        status_counts[s.status] = status_counts.get(s.status, 0) + 1

    recent = sorted(sessions, key=lambda s: s.created_at, reverse=True)[:10]
    recent_list = [
        {
            "id": str(s.id),
            "reference": s.reference,
            "third_party": s.third_party_name,
            "status": s.status,
            "type": s.type,
            "created_at": s.created_at.isoformat() if s.created_at else "",
        }
        for s in recent
    ]

    return DashboardStats(
        total_sessions=total,
        completed_sessions=completed,
        total_anomalies=anomalies,
        sessions_by_status=status_counts,
        recent_sessions=recent_list,
    )
