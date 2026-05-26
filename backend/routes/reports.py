from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from database import get_db
from models import Session as SessionModel, InvoiceItem, ScannedItem
from schemas import ReportResponse
from auth import require_right

router = APIRouter(prefix="/api/reports", tags=["reports"])


def generate_report_text(invoice_items: list, scanned_items: list, palette_count: int) -> str:
    scan_map = {}
    for s in scanned_items:
        key = f"{s.code}|{s.order_number or 'DEFAULT'}"
        if key not in scan_map:
            scan_map[key] = {"scanned": 0, "designation": s.designation or "", "order_number": s.order_number}
        scan_map[key]["scanned"] += s.quantity

    issues = []
    for item in invoice_items:
        key = f"{item.code}|{item.order_number or 'DEFAULT'}"
        scanned_qty = scan_map.get(key, {}).get("scanned", 0)
        if scanned_qty != item.expected_qty:
            issues.append({
                "code": item.code,
                "designation": item.designation or "",
                "expected": item.expected_qty,
                "scanned": scanned_qty,
                "diff": scanned_qty - item.expected_qty,
                "order_number": item.order_number,
                "status": "EXTRA" if scanned_qty > item.expected_qty else ("PARTIAL" if scanned_qty > 0 else "MISSING"),
            })

    if not issues:
        return "Aucune anomalie detectee. La reception est conforme a la facture."

    missing = [i for i in issues if i["status"] in ("MISSING", "PARTIAL")]
    extra = [i for i in issues if i["status"] == "EXTRA"]

    report = "RAPPORT DE RECEPTION - RESERVES ET ECARTS\n"
    report += "=" * 50 + "\n\n"
    report += f"Nombre de palettes/colis traites : {palette_count}\n"
    report += f"Nombre de references en ecart : {len(issues)}\n\n"
    report += f"Statut global : {'CONFORME' if not issues else 'NON CONFORME - AVEC RESERVES'}\n\n"

    report += "-" * 50 + "\n"
    report += "DETAIL DES ECARTS\n"
    report += "-" * 50 + "\n\n"

    if missing:
        report += "MANQUANTS :\n"
        for issue in missing:
            order_info = f"[Ordre: {issue['order_number']}] " if issue["order_number"] else ""
            missing_qty = issue["expected"] - issue["scanned"]
            report += f"  - {order_info}{issue['code']} ({issue['designation']})\n"
            report += f"    Attendu: {issue['expected']} | Recu: {issue['scanned']} | Manquant: {missing_qty}\n"
        report += "\n"

    if extra:
        report += "SURPLUS :\n"
        for issue in extra:
            order_info = f"[Ordre: {issue['order_number']}] " if issue["order_number"] else ""
            report += f"  - {order_info}{issue['code']} ({issue['designation']})\n"
            report += f"    Attendu: {issue['expected']} | Recu: {issue['scanned']} | Surplus: +{issue['diff']}\n"
        report += "\n"

    report += "-" * 50 + "\n"
    report += "DEMANDE DE REGULARISATION\n"
    report += "-" * 50 + "\n\n"

    if missing:
        report += f"Nous vous prions de bien vouloir proceder a l'expedition complementaire des {len(missing)} reference(s) manquante(s) listees ci-dessus.\n"
        report += "A defaut, une note de credit sera demandee.\n\n"

    if extra:
        report += f"Concernant les {len(extra)} reference(s) en surplus, merci de nous confirmer s'il s'agit d'un envoi volontaire ou d'une erreur de preparation.\n"
        report += "Une note de credit ou un bon de retour sera emis selon votre reponse.\n\n"

    report += "Dans l'attente de votre retour, nous vous prions d'agreer nos salutations distinguees.\n"

    return report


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
