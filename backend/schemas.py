from datetime import datetime
from typing import Optional
from uuid import UUID
from pydantic import BaseModel, Field


# --- Auth ---
class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    token: str
    refresh_token: str
    user: dict


class RefreshRequest(BaseModel):
    refresh_token: str


class RefreshResponse(BaseModel):
    access_token: str
    refresh_token: str
    user: dict


# --- User ---
class UserCreate(BaseModel):
    username: str
    password: str
    role: str


class UserOut(BaseModel):
    id: UUID
    username: str
    role: str
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Supplier ---
class SupplierCreate(BaseModel):
    code: str
    name: str
    contact: Optional[str] = None
    address: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None


class SupplierOut(BaseModel):
    id: UUID
    code: str
    name: str
    contact: Optional[str]
    address: Optional[str]
    email: Optional[str]
    phone: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Client ---
class ClientCreate(BaseModel):
    code: str
    name: str
    contact: Optional[str] = None
    address: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None


class ClientOut(BaseModel):
    id: UUID
    code: str
    name: str
    contact: Optional[str]
    address: Optional[str]
    email: Optional[str]
    phone: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Article ---
class ArticleCreate(BaseModel):
    code: str
    designation: Optional[str] = None
    unit: Optional[str] = "unite"
    weight: Optional[float] = 0.0


class ArticleOut(BaseModel):
    id: UUID
    code: str
    designation: Optional[str]
    unit: Optional[str]
    weight: Optional[float]
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Invoice Item ---
class InvoiceItemCreate(BaseModel):
    order_number: Optional[str] = None
    code: str
    designation: Optional[str] = None
    expected_qty: float
    unit_price: Optional[float] = 0.0
    location: Optional[str] = None
    colis: Optional[str] = None


class InvoiceItemUpdate(BaseModel):
    code: str
    order_number: Optional[str] = None
    expected_qty: float


class InvoiceItemOut(BaseModel):
    id: UUID
    session_id: UUID
    order_number: Optional[str]
    code: str
    designation: Optional[str]
    expected_qty: float
    unit_price: Optional[float]
    location: Optional[str]
    colis: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Scanned Item ---
class ScannedItemCreate(BaseModel):
    code: str
    order_number: Optional[str] = None
    quantity: float
    designation: Optional[str] = None
    location: Optional[str] = None
    palette_id: Optional[str] = None
    source: Optional[str] = "SCAN"
    operator: Optional[str] = None
    qc_required: Optional[bool] = None
    qc_status: Optional[str] = None
    conforming_quantity: Optional[float] = None
    non_conforming_quantity: Optional[float] = None
    qc_procedure: Optional[dict] = None
    qc_released: Optional[bool] = None
    qc_checked_by: Optional[str] = None


class ScannedItemOut(BaseModel):
    id: UUID
    session_id: UUID
    code: str
    order_number: Optional[str]
    quantity: float
    designation: Optional[str]
    location: Optional[str]
    palette_id: Optional[str]
    source: Optional[str]
    operator: Optional[str]
    scanned_at: datetime
    qc_required: Optional[bool] = False
    qc_status: Optional[str] = None
    qc_checked_by: Optional[str] = None
    qc_checked_at: Optional[datetime] = None
    non_conformity_type: Optional[str] = None
    decision_type: Optional[str] = None
    rejected_quantity: Optional[float] = None
    # Nouveaux champs pour le contrôle qualité détaillé
    conforming_quantity: Optional[float] = None
    non_conforming_quantity: Optional[float] = None
    qc_procedure: Optional[dict] = None
    qc_released: Optional[bool] = False
    qc_released_at: Optional[datetime] = None
    qc_released_by: Optional[str] = None

    model_config = {"from_attributes": True}


# --- Session ---
class SessionCreate(BaseModel):
    type: str
    reference: str
    external_document_ref: Optional[str] = None
    third_party_name: str
    third_party_id: Optional[str] = None
    third_party_type: Optional[str] = None
    invoice_items: list[InvoiceItemCreate] = []


class SessionUpdate(BaseModel):
    status: Optional[str] = None
    palette_count: Optional[int] = None


class SessionOut(BaseModel):
    id: UUID
    type: str
    reference: str
    external_document_ref: Optional[str]
    third_party_name: str
    third_party_id: Optional[UUID]
    third_party_type: Optional[str]
    status: str
    palette_count: int
    created_by: Optional[UUID]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class SessionListOut(SessionOut):
    total_expected_qty: float = 0
    total_scanned_qty: float = 0
    anomaly_count: int = 0


class SessionDetail(SessionListOut):
    invoice_items: list[InvoiceItemOut] = []
    scanned_items: list[ScannedItemOut] = []


# --- System Config ---
class SystemConfigCreate(BaseModel):
    key: str
    value: dict


class SystemConfigOut(BaseModel):
    id: UUID
    key: str
    value: dict
    updated_at: datetime

    model_config = {"from_attributes": True}


class SystemConfigBulk(BaseModel):
    config: dict


# --- Custom KPI ---
class CustomKpiCreate(BaseModel):
    name: str
    formula: str
    widget_config: Optional[dict] = None


class CustomKpiOut(BaseModel):
    id: UUID
    name: str
    formula: str
    widget_config: Optional[dict]
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Role Rights ---
class RightFeature(BaseModel):
    id: str
    name: str
    roles: dict


class RightsBulk(BaseModel):
    rights: list[RightFeature]


# --- Dashboard ---
class DashboardStats(BaseModel):
    total_sessions: int
    completed_sessions: int
    total_anomalies: int
    sessions_by_status: dict
    recent_sessions: list[dict]
    sessions_summary: list[dict] = []


# --- Quality Red List ---
class QualityRedListCreate(BaseModel):
    article_code: str
    designation: Optional[str] = None
    reason: str
    criteria: Optional[list] = None


class QualityRedListUpdate(BaseModel):
    reason: str


class QualityRedListUpdateCriteria(BaseModel):
    criteria: list


class QualityRedListOut(BaseModel):
    id: UUID
    article_code: str
    designation: Optional[str]
    reason: str
    success_counter: int
    criteria: Optional[list] = None
    status: str = "ACTIVE"
    created_at: datetime

    model_config = {"from_attributes": True}


# --- QC Decision ---
class QcDecision(BaseModel):
    qc_status: str  # "approved" | "rejected"
    qc_checked_by: str
    non_conformity_type: Optional[str] = None
    decision_type: Optional[str] = None
    rejected_quantity: Optional[float] = None
    # Nouveaux champs pour le contrôle qualité détaillé
    conforming_quantity: Optional[float] = None  # Quantité conforme validée par contrôleur qualité
    non_conforming_quantity: Optional[float] = None  # Quantité non-conforme détaillée
    qc_procedure: Optional[dict] = None  # Procédure QC complète (liste de vérifications)
    qc_release: Optional[bool] = False  # Demande de libération après validation


# --- Report ---
class ReportResponse(BaseModel):
    report: str
