from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from database import get_db
from models import Session as SessionModel, InvoiceItem, ScannedItem
from schemas import ReportResponse
from auth import require_right

router = APIRouter(prefix="/api/reports", tags=["reports"])

def generate_filtered_report(issues: list, report_type: str) -> str:
    if not issues:
        return f"Aucune {report_type} detectee."

    lines = []
    lines.append(f"  RAPPORT DE {report_type.upper()}  ")
    lines.append("=" * 60)
    lines.append(f"Nombre de references {report_type.lower()} : {len(issues)}")
    lines.append("")

    lines.append(f"-" * 60)
    lines.append(f"DETAIL DES {report_type.upper()}")
    lines.append(f"-" * 60)
    lines.append("")

    for issue in issues:
        order_info = f"[Ordre: {issue['order_number']}] " if issue["order_number"] else ""
        if issue["status"] == "EXTRA":
            surplus_qty = issue["scanned"] - issue["expected"]
            lines.append(f"  - {order_info}{issue['code']} ({issue['designation']})")
            lines.append(f"    Attendu: {issue['expected']} | Recu: {issue['scanned']} | Surplus: +{surplus_qty}")
        else:
            missing_qty = issue["expected"] - issue["scanned"]
            lines.append(f"  - {order_info}{issue['code']} ({issue['designation']})")
            lines.append(f"    Attendu: {issue['expected']} | Recu: {issue['scanned']} | Manquant: {missing_qty}")
        lines.append("")

    lines.append(f"-" * 60)
    lines.append(f"ACTIONS RECOMMANDEES POUR {report_type.upper()}")
    lines.append(f"-" * 60)
    lines.append("")

    if issue["status"] == "EXTRA":
        lines.append(f"Pour les {len(issues)} reference(s) en surplus, merci de confirmer s'il s'agit d'un envoi volontaire ou d'une erreur de preparation.")
        lines.append("Une note de credit ou un bon de retour sera emis selon votre reponse.")
    else:
        lines.append(f"Nous vous prions de bien vouloir proceder a l'expedition complementaire des {len(issues)} reference(s) manquante(s) listees ci-dessus.")
        lines.append("A defaut, une note de credit sera demandee.")
    lines.append("")

    lines.append("Dans l'attente de votre retour, nous vous prions d'agreer nos salutations distinguees.")
    return "\n".join(lines)

@router.get("/{session_id}", response_model=ReportResponse)
async def generate_report(session_id: UUID, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("generate_report"))):
    result = await db.execute(select(SessionModel).where(SessionModel.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session non trouvee")

    items_result = await db.execute(select(InvoiceItem).where(InvoiceItem.session_id == session_id))
    items = items_result.scalars().all()

    scans_result = await db.execute(select(ScannedItem).where(ScannedItem.session_id == session_id))
    scans = scans_result.scalars().all()

    report = generate_report_text(items, scans, session.palette_count)
    return ReportResponse(report=report)

@router.get("/{session_id}/surplus", response_model=ReportResponse)
async def generate_surplus_report(session_id: UUID, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("generate_report"))):
    result = await db.execute(select(SessionModel).where(SessionModel.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session non trouvee")

    items_result = await db.execute(select(InvoiceItem).where(InvoiceItem.session_id == session_id))
    items = items_result.scalars().all()

    scans_result = await db.execute(select(ScannedItem).where(ScannedItem.session_id == session_id))
    scans = scans_result.scalars().all()

    surplus_issues = []
    for item in items:
        key = f"{item.code}|{item.order_number or 'DEFAULT'}"
        scanned_qty = next((s.quantity for s in scans if f"{s.code}|{s.order_number or 'DEFAULT'}" == key), 0)

        if scanned_qty > item.expected_qty:
            surplus_issues.append({
                "code": item.code,
                "designation": item.designation or "",
                "expected": item.expected_qty,
                "scanned": scanned_qty,
                "diff": scanned_qty - item.expected_qty,
                "order_number": item.order_number,
                "status": "EXTRA",
            })

    surplus_report = generate_filtered_report(surplus_issues, "SURPLUS")
    return ReportResponse(report=surplus_report)

@router.get("/{session_id}/missing", response_model=ReportResponse)
async def generate_missing_report(session_id: UUID, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("generate_report"))):
    result = await db.execute(select(SessionModel).where(SessionModel.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session non trouvee")

    items_result = await db.execute(select(InvoiceItem).where(InvoiceItem.session_id == session_id))
    items = items_result.scalars().all()

    scans_result = await db.execute(select(ScannedItem).where(ScannedItem.session_id == session_id))
    scans = scans_result.scalars().all()

    missing_issues = []
    for item in items:
        key = f"{item.code}|{item.order_number or 'DEFAULT'}"
        scanned_qty = next((s.quantity for s in scans if f"{s.code}|{s.order_number or 'DEFAULT'}" == key), 0)

        if scanned_qty < item.expected_qty:
            missing_issues.append({
                "code": item.code,
                "designation": item.designation or "",
                "expected": item.expected_qty,
                "scanned": scanned_qty,
                "diff": scanned_qty - item.expected_qty,
                "order_number": item.order_number,
                "status": "MISSING",
            })

    missing_report = generate_filtered_report(missing_issues, "MANQUANTS")
    return ReportResponse(report=missing_report)

@router.get("/{session_id}/partial", response_model=ReportResponse)
async def generate_partial_report(session_id: UUID, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("generate_report"))):
    result = await db.execute(select(SessionModel).where(SessionModel.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session non trouvee")

    items_result = await db.execute(select(InvoiceItem).where(InvoiceItem.session_id == session_id))
    items = items_result.scalars().all()

    scans_result = await db.execute(select(ScannedItem).where(ScannedItem.session_id == session_id))
    scans = scans_result.scalars().all()

    partial_issues = []
    for item in items:
        key = f"{item.code}|{item.order_number or 'DEFAULT'}"
        scanned_qty = next((s.quantity for s in scans if f"{s.code}|{s.order_number or 'DEFAULT'}" == key), 0)

        if scanned_qty > 0 and scanned_qty < item.expected_qty:
            partial_issues.append({
                "code": item.code,
                "designation": item.designation or "",
                "expected": item.expected_qty,
                "scanned": scanned_qty,
                "diff": scanned_qty - item.expected_qty,
                "order_number": item.order_number,
                "status": "PARTIAL",
            })

    partial_report = generate_filtered_report(partial_issues, "PARTIELS")
    return ReportResponse(report=partial_report)
