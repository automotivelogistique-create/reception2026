export interface InvoiceItem {
  code: string; // Code Câble
  designation: string;
  expectedQuantity: number;
  location?: string;
  colis?: string;
  orderNumber?: string; // Numéro d'Ordre (Critical for matching)
}

export interface ScannedItem {
  id: string;
  code: string;
  designation?: string;
  quantity: number;
  location: string;
  paletteId: string; // Palier / Palette en cours
  orderNumber?: string; // Parsed from barcode (Code;Order;Qty)
  timestamp: Date;
  source: 'SCAN' | 'MANUAL' | 'CORRECTION' | 'QC_MANUAL';
  operator: string;
  requiresQC?: boolean;
  qcStatus?: 'pending' | 'approved' | 'rejected';
  qcCheckedBy?: string;
  qcCheckedAt?: string;
  nonConformityType?: string;
  decisionType?: string;
  rejectedQuantity?: number;
  // Nouveaux champs pour le contrôle qualité détaillé
  conformingQuantity?: number;  // Quantité conforme validée par contrôleur qualité
  nonConformingQuantity?: number;  // Quantité non-conforme détaillée
  // Procédure de contrôle qualité intégrée
  qcProcedure?: QcProcedure;
  qcReleased?: boolean;
  qcReleasedAt?: string;
  qcReleasedBy?: string;
}

// Procédure de contrôle qualité
export interface QcProcedure {
  checks: QcProcedureCheck[];
  startedAt?: string;
  completedAt?: string;
  remarks?: string;
}

export interface QcProcedureCheck {
  id: string;
  label: string;
  category: 'VISUAL' | 'DIMENSIONAL' | 'DOCUMENT' | 'PACKAGING' | 'FIFO' | 'OTHER';
  status: 'pass' | 'fail' | 'pending';
  remarks?: string;
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface QcDefectCriterion {
  id: string;
  typeDefaut: string;
  description: string;
  isBlocking: boolean;
}

export interface QualityRedListEntry {
  id: string;
  article_code: string;
  designation: string | null;
  reason: string;
  success_counter: number;
  criteria: QcDefectCriterion[];
  status: 'ACTIVE' | 'CLOSED';
  created_at: string;
}

export interface ReconciliationStatus {
  item: InvoiceItem;
  scannedQuantity: number;
  status: 'MATCH' | 'MISSING' | 'PARTIAL' | 'EXTRA';
  diff: number;
  details: ScannedItem[];
}

export type DecisionGD = 'A_RELAMER' | 'ACCEPTE_SUR_QTE' | 'REGULARISER_PROCHAIN' | 'A_REBUTER' | 'ATTENTE_VERIFICATION';

export interface ReliquatLineDecision {
  decision: DecisionGD | '';
  note: string;
  verified: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
}

export type AppMode = 'RECEPTION' | 'DELIVERY' | 'PREPARATION' | 'QUALITY';

export interface Client {
  id: string;
  name: string;
  address: string;
  phone: string;
  email?: string;
}

export interface Supplier {
  id: string;
  name: string;
  address: string;
  phone: string;
  email?: string;
}

export interface Article {
  code: string;
  weight: number; // Weight per unit (kg)
}

export interface SystemConfig {
  receptionPrefix: string;
  receptionCounter: number;
  deliveryPrefix?: string;
  deliveryCounter?: number;
  kpiVisibility?: {
    progression: boolean;
    anomalies: boolean;
    speed: boolean;
    efficiency: boolean;
  };
  customKpis?: {
    id: string;
    name: string;
    type: string;
    formula: string;
    isVisible: boolean;
  }[];
  widgets?: WidgetConfig[];
}

export interface WidgetConfig {
  id: string;
  title: string;
  dimension: string; // e.g., 'date', 'supplier', 'category'
  metric: string; // e.g., 'quantity', 'lines', 'anomalies', or custom KPI ID
  chartType: 'bar' | 'line' | 'pie' | 'scorecard';
  sortOrder: 'asc' | 'desc';
  sortBy: 'value' | 'dimension';
  limit?: number;
}

export interface SessionMetadata {
  id: string;
  reference: string;
  externalDocumentRef?: string;
  thirdParty: string; // Name of Supplier or Client
  clientDetails?: Client; // Full object if available
  date: string;
  status: 'DRAFT' | 'VERIFIED' | 'COMPLETED' | 'BLOCKED';
  mode: AppMode;
  totalExpectedQty?: number;
  totalScannedQty?: number;
  anomalyCount?: number;
  // Persistence
  items: InvoiceItem[];
  scannedItems: ScannedItem[];
}

export enum Tab {
  RECEIPT = 'RECEIPT',
  DASHBOARD = 'DASHBOARD',
  REPORT = 'REPORT',
  QUALITY = 'QUALITY',
  CONFIGURATION = 'CONFIGURATION'
}

export interface UserConfig {
  id: string;
  username: string;
  role: string;
  password?: string;
}

export type Role = 'Administrateur' | 'Superviseur' | 'Magasinier' | 'Portail';

export interface FeatureRight {
  id: string;
  name: string;
  roles: Record<Role, boolean>;
}

export const DEFAULT_RIGHTS: FeatureRight[] = [
  { id: 'create_session', name: 'Créer une session (Réception/Livraison)', roles: { Administrateur: true, Superviseur: true, Magasinier: true, Portail: false } },
  { id: 'import_invoice', name: 'Importer des lignes de facture', roles: { Administrateur: true, Superviseur: true, Magasinier: true, Portail: false } },
  { id: 'scan_articles', name: 'Scanner des articles', roles: { Administrateur: true, Superviseur: true, Magasinier: true, Portail: false } },
  { id: 'modifier_quantites_lignes', name: 'Modifier quantités / lignes', roles: { Administrateur: true, Superviseur: true, Magasinier: true, Portail: false } },
  { id: 'change_session_status', name: 'Changer statut session (Draft→Verified→Completed)', roles: { Administrateur: true, Superviseur: true, Magasinier: true, Portail: false } },
  { id: 'block_session', name: 'Bloquer / Débloquer une session', roles: { Administrateur: true, Superviseur: true, Magasinier: false, Portail: false } },
  { id: 'delete_session', name: 'Supprimer une session', roles: { Administrateur: true, Superviseur: true, Magasinier: false, Portail: false } },
  { id: 'manage_articles', name: 'Gérer les articles (CRUD)', roles: { Administrateur: true, Superviseur: true, Magasinier: false, Portail: false } },
  { id: 'manage_clients', name: 'Gérer les clients', roles: { Administrateur: true, Superviseur: true, Magasinier: false, Portail: false } },
  { id: 'manage_suppliers', name: 'Gérer les fournisseurs', roles: { Administrateur: true, Superviseur: true, Magasinier: false, Portail: false } },
  { id: 'view_dashboard', name: 'Voir Dashboard & KPIs', roles: { Administrateur: true, Superviseur: true, Magasinier: true, Portail: false } },
  { id: 'generate_report', name: 'Générer rapport de réception', roles: { Administrateur: true, Superviseur: true, Magasinier: true, Portail: false } },
  { id: 'exporter_donnees_pdf_excel', name: 'Exporter données (PDF/Excel)', roles: { Administrateur: true, Superviseur: true, Magasinier: false, Portail: false } },
  { id: 'system_config', name: 'Configurer paramètres système', roles: { Administrateur: true, Superviseur: false, Magasinier: false, Portail: false } },
  { id: 'manage_kpis', name: 'Gérer KPIs personnalisés', roles: { Administrateur: true, Superviseur: true, Magasinier: false, Portail: false } },
  { id: 'view_stats', name: 'Voir statistiques sessions', roles: { Administrateur: true, Superviseur: true, Magasinier: true, Portail: false } },
  { id: 'manage_users', name: 'Gérer les utilisateurs', roles: { Administrateur: true, Superviseur: false, Magasinier: false, Portail: false } },
  { id: 'access_settings', name: 'Accès Paramètres & Droits', roles: { Administrateur: true, Superviseur: false, Magasinier: false, Portail: false } },
  { id: 'generate_reliquat_report', name: 'Générer rapport reliquats fournisseur', roles: { Administrateur: true, Superviseur: true, Magasinier: true, Portail: false } },
  { id: 'edit_reliquat_notes', name: 'Saisir décision GD et notes', roles: { Administrateur: true, Superviseur: true, Magasinier: false, Portail: false } },
  { id: 'verify_reliquat_magasin', name: 'Valider vérification magasin', roles: { Administrateur: true, Superviseur: true, Magasinier: true, Portail: false } },
  { id: 'export_reliquat_excel', name: 'Exporter rapport litige Excel', roles: { Administrateur: true, Superviseur: true, Magasinier: false, Portail: false } },
  { id: 'finalize_reliquat_report', name: 'Finaliser / verrouiller rapport', roles: { Administrateur: true, Superviseur: true, Magasinier: false, Portail: false } },
  { id: 'manage_quality_red_list', name: 'Gérer la liste rouge qualité', roles: { Administrateur: true, Superviseur: true, Magasinier: false, Portail: false } },
];
