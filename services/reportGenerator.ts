import { ReconciliationStatus } from "../types";

export const generateDiscrepancyReport = (
  reconciliationData: ReconciliationStatus[],
  paletteCount: number
): string => {
  const issues = reconciliationData.filter(r => r.status !== 'MATCH');

  if (issues.length === 0) {
    return "Aucune anomalie détectée. La réception est conforme à la facture.";
  }

  const missingItems = issues.filter(r => r.status === 'MISSING' || r.status === 'PARTIAL');
  const extraItems = issues.filter(r => r.status === 'EXTRA');

  let report = "RAPPORT DE RÉCEPTION — RÉSERVES ET ÉCARTS\n";
  report += "=".repeat(50) + "\n\n";

  report += `Nombre de palettes/colis traités : ${paletteCount}\n`;
  report += `Nombre de références en écart : ${issues.length}\n\n`;

  report += `Statut global : ${issues.length === 0 ? "CONFORME" : "NON CONFORME — AVEC RÉSERVES"}\n\n`;

  report += "-".repeat(50) + "\n";
  report += "DÉTAIL DES ÉCARTS\n";
  report += "-".repeat(50) + "\n\n";

  if (missingItems.length > 0) {
    report += "MANQUANTS :\n";
    missingItems.forEach(issue => {
      const orderInfo = issue.item.orderNumber ? `[Ordre: ${issue.item.orderNumber}] ` : '';
      const missingQty = issue.item.expectedQuantity - issue.scannedQuantity;
      report += `  - ${orderInfo}${issue.item.code} (${issue.item.designation})\n`;
      report += `    Attendu: ${issue.item.expectedQuantity} | Reçu: ${issue.scannedQuantity} | Manquant: ${missingQty}\n`;
    });
    report += "\n";
  }

  if (extraItems.length > 0) {
    report += "SURPLUS :\n";
    extraItems.forEach(issue => {
      const orderInfo = issue.item.orderNumber ? `[Ordre: ${issue.item.orderNumber}] ` : '';
      report += `  - ${orderInfo}${issue.item.code} (${issue.item.designation})\n`;
      report += `    Attendu: ${issue.item.expectedQuantity} | Reçu: ${issue.scannedQuantity} | Surplus: +${issue.diff}\n`;
    });
    report += "\n";
  }

  report += "-".repeat(50) + "\n";
  report += "DEMANDE DE RÉGULARISATION\n";
  report += "-".repeat(50) + "\n\n";

  if (missingItems.length > 0) {
    report += `Nous vous prions de bien vouloir procéder à l'expédition complémentaire des ${missingItems.length} référence(s) manquante(s) listées ci-dessus.\n`;
    report += "À défaut, une note de crédit sera demandée.\n\n";
  }

  if (extraItems.length > 0) {
    report += `Concernant les ${extraItems.length} référence(s) en surplus, merci de nous confirmer s'il s'agit d'un envoi volontaire ou d'une erreur de préparation.\n`;
    report += "Une note de crédit ou un bon de retour sera émis selon votre réponse.\n\n";
  }

  report += "Dans l'attente de votre retour, nous vous prions d'agréer nos salutations distinguées.\n";

  return report;
};
