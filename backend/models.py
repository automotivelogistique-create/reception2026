from datetime import datetime
from sqlalchemy import Column, String, Integer, Float, DateTime, Boolean, ForeignKey, Text, JSON, Enum as SAEnum
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship, declarative_base
import uuid
import enum

Base = declarative_base()


class RoleEnum(str, enum.Enum):
    Administrateur = "Administrateur"
    Superviseur = "Superviseur"
    Magasinier = "Magasinier"
    Portail = "Portail"


class AppModeEnum(str, enum.Enum):
    RECEPTION = "RECEPTION"
    DELIVERY = "DELIVERY"


class SessionStatusEnum(str, enum.Enum):
    DRAFT = "DRAFT"
    VERIFIED = "VERIFIED"
    COMPLETED = "COMPLETED"
    BLOCKED = "BLOCKED"


class ScanSourceEnum(str, enum.Enum):
    SCAN = "SCAN"
    QC_MANUAL = "QC_MANUAL"
    MANUAL = "MANUAL"
    CORRECTION = "CORRECTION"


class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    username = Column(String(100), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(SAEnum(RoleEnum), nullable=False, default=RoleEnum.Magasinier)
    created_at = Column(DateTime, default=datetime.utcnow)

    sessions = relationship("Session", back_populates="creator")


class Supplier(Base):
    __tablename__ = "suppliers"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(String(50), unique=True, nullable=False, index=True)
    name = Column(String(200), nullable=False)
    contact = Column(String(200))
    address = Column(Text)
    email = Column(String(200))
    phone = Column(String(50))
    created_at = Column(DateTime, default=datetime.utcnow)


class Client(Base):
    __tablename__ = "clients"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(String(50), unique=True, nullable=False, index=True)
    name = Column(String(200), nullable=False)
    contact = Column(String(200))
    address = Column(Text)
    email = Column(String(200))
    phone = Column(String(50))
    created_at = Column(DateTime, default=datetime.utcnow)


class Article(Base):
    __tablename__ = "articles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(String(100), unique=True, nullable=False, index=True)
    designation = Column(String(300))
    unit = Column(String(20), default="unite")
    weight = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow)


class Session(Base):
    __tablename__ = "sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    type = Column(SAEnum(AppModeEnum), nullable=False)
    reference = Column(String(50), unique=True, nullable=False, index=True)
    external_document_ref = Column(String(100))
    third_party_id = Column(UUID(as_uuid=True), nullable=True)
    third_party_name = Column(String(200), nullable=False)
    third_party_type = Column(String(20))
    status = Column(SAEnum(SessionStatusEnum), nullable=False, default=SessionStatusEnum.DRAFT)
    palette_count = Column(Integer, default=0)
    created_by = Column(UUID(as_uuid=True), ForeignKey("users.id"))
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    creator = relationship("User", back_populates="sessions")
    invoice_items = relationship("InvoiceItem", back_populates="session", cascade="all, delete-orphan")
    scanned_items = relationship("ScannedItem", back_populates="session", cascade="all, delete-orphan")


class InvoiceItem(Base):
    __tablename__ = "invoice_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(UUID(as_uuid=True), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    order_number = Column(String(100))
    code = Column(String(100), nullable=False, index=True)
    designation = Column(String(300))
    expected_qty = Column(Float, nullable=False, default=0)
    unit_price = Column(Float, default=0.0)
    location = Column(String(100))
    colis = Column(String(100))
    created_at = Column(DateTime, default=datetime.utcnow)

    session = relationship("Session", back_populates="invoice_items")

    __table_args__ = (
        # Composite index for fast reconciliation lookups
    )


class ScannedItem(Base):
    __tablename__ = "scanned_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(UUID(as_uuid=True), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    code = Column(String(100), nullable=False, index=True)
    order_number = Column(String(100))
    quantity = Column(Float, nullable=False, default=0)  # Quantité totale scannée/reçue
    designation = Column(String(300))
    location = Column(String(100))
    palette_id = Column(String(100))
    source = Column(SAEnum(ScanSourceEnum), default=ScanSourceEnum.SCAN)
    operator = Column(String(100))
    scanned_at = Column(DateTime, default=datetime.utcnow)
    qc_required = Column(Boolean, default=False)
    qc_status = Column(String(20), nullable=True)  # pending, approved, rejected
    qc_checked_by = Column(String(100), nullable=True)
    qc_checked_at = Column(DateTime, nullable=True)
    non_conformity_type = Column(String(100), nullable=True)
    decision_type = Column(String(100), nullable=True)  # Retour fournisseur, Tri, Rebut, Dérogation
    rejected_quantity = Column(Float, nullable=True)  # Quantité non-conforme (legacy - gardé pour compat)
    # Nouveaux champs pour le contrôle qualité détaillé
    conforming_quantity = Column(Float, nullable=True)  # Quantité conforme validée par contrôleur qualité
    non_conforming_quantity = Column(Float, nullable=True)  # Quantité non-conforme détaillée
    qc_procedure = Column(JSONB, nullable=True)  # Procédure de contrôle qualité (liste de vérifications, statuts)
    qc_released = Column(Boolean, default=False)  # True si libéré après validation QC
    qc_released_at = Column(DateTime, nullable=True)
    qc_released_by = Column(String(100), nullable=True)

    session = relationship("Session", back_populates="scanned_items")


class QualityRedList(Base):
    __tablename__ = "quality_red_list"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    article_code = Column(String(100), unique=True, nullable=False, index=True)
    designation = Column(String(255))
    reason = Column(Text, nullable=False)
    success_counter = Column(Integer, default=0)
    criteria = Column(JSONB, nullable=True, default=None)
    status = Column(String(20), default="ACTIVE")
    created_at = Column(DateTime, default=datetime.utcnow)


class SystemConfig(Base):
    __tablename__ = "system_config"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    key = Column(String(100), unique=True, nullable=False, index=True)
    value = Column(JSONB, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class CustomKpi(Base):
    __tablename__ = "custom_kpis"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String(200), nullable=False)
    formula = Column(Text, nullable=False)
    widget_config = Column(JSONB)
    created_at = Column(DateTime, default=datetime.utcnow)


class RoleRight(Base):
    __tablename__ = "role_rights"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    feature_id = Column(String(100), unique=True, nullable=False, index=True)
    feature_name = Column(String(200), nullable=False)
    roles = Column(JSONB, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
