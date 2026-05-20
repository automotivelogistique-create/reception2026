"""initial schema

Revision ID: 001
Revises: 
Create Date: 2026-05-20
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, JSONB

revision: str = "001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE TYPE role_enum AS ENUM ('Administrateur', 'Superviseur', 'Magasinier', 'Portail')")
    op.execute("CREATE TYPE app_mode_enum AS ENUM ('RECEPTION', 'DELIVERY')")
    op.execute("CREATE TYPE session_status_enum AS ENUM ('DRAFT', 'VERIFIED', 'COMPLETED', 'BLOCKED')")
    op.execute("CREATE TYPE scan_source_enum AS ENUM ('SCAN', 'MANUAL', 'CORRECTION')")

    op.create_table(
        "users",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("username", sa.String(100), unique=True, nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("role", sa.Enum("Administrateur", "Superviseur", "Magasinier", "Portail", name="role_enum"), nullable=False, server_default="Magasinier"),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
    )
    op.create_index("ix_users_username", "users", ["username"])

    op.create_table(
        "suppliers",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("code", sa.String(50), unique=True, nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("contact", sa.String(200)),
        sa.Column("address", sa.Text),
        sa.Column("email", sa.String(200)),
        sa.Column("phone", sa.String(50)),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
    )
    op.create_index("ix_suppliers_code", "suppliers", ["code"])

    op.create_table(
        "clients",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("code", sa.String(50), unique=True, nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("contact", sa.String(200)),
        sa.Column("address", sa.Text),
        sa.Column("email", sa.String(200)),
        sa.Column("phone", sa.String(50)),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
    )
    op.create_index("ix_clients_code", "clients", ["code"])

    op.create_table(
        "articles",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("code", sa.String(100), unique=True, nullable=False),
        sa.Column("designation", sa.String(300)),
        sa.Column("unit", sa.String(20), server_default="unite"),
        sa.Column("weight", sa.Float, server_default="0.0"),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
    )
    op.create_index("ix_articles_code", "articles", ["code"])

    op.create_table(
        "sessions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("type", sa.Enum("RECEPTION", "DELIVERY", name="app_mode_enum"), nullable=False),
        sa.Column("reference", sa.String(50), unique=True, nullable=False),
        sa.Column("external_document_ref", sa.String(100)),
        sa.Column("third_party_id", UUID(as_uuid=True)),
        sa.Column("third_party_name", sa.String(200), nullable=False),
        sa.Column("third_party_type", sa.String(20)),
        sa.Column("status", sa.Enum("DRAFT", "VERIFIED", "COMPLETED", "BLOCKED", name="session_status_enum"), nullable=False, server_default="DRAFT"),
        sa.Column("palette_count", sa.Integer, server_default="0"),
        sa.Column("created_by", UUID(as_uuid=True), sa.ForeignKey("users.id")),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime, server_default=sa.func.now()),
    )
    op.create_index("ix_sessions_reference", "sessions", ["reference"])
    op.create_index("ix_sessions_created_by", "sessions", ["created_by"])

    op.create_table(
        "invoice_items",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("session_id", UUID(as_uuid=True), sa.ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("order_number", sa.String(100)),
        sa.Column("code", sa.String(100), nullable=False),
        sa.Column("designation", sa.String(300)),
        sa.Column("expected_qty", sa.Float, nullable=False, server_default="0"),
        sa.Column("unit_price", sa.Float, server_default="0.0"),
        sa.Column("location", sa.String(100)),
        sa.Column("colis", sa.String(100)),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
    )
    op.create_index("ix_invoice_items_session_id", "invoice_items", ["session_id"])
    op.create_index("ix_invoice_items_code", "invoice_items", ["code"])

    op.create_table(
        "scanned_items",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("session_id", UUID(as_uuid=True), sa.ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("code", sa.String(100), nullable=False),
        sa.Column("order_number", sa.String(100)),
        sa.Column("quantity", sa.Float, nullable=False, server_default="0"),
        sa.Column("designation", sa.String(300)),
        sa.Column("location", sa.String(100)),
        sa.Column("palette_id", sa.String(100)),
        sa.Column("source", sa.Enum("SCAN", "MANUAL", "CORRECTION", name="scan_source_enum"), server_default="SCAN"),
        sa.Column("operator", sa.String(100)),
        sa.Column("scanned_at", sa.DateTime, server_default=sa.func.now()),
    )
    op.create_index("ix_scanned_items_session_id", "scanned_items", ["session_id"])
    op.create_index("ix_scanned_items_code", "scanned_items", ["code"])

    op.create_table(
        "system_config",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("key", sa.String(100), unique=True, nullable=False),
        sa.Column("value", JSONB, nullable=False),
        sa.Column("updated_at", sa.DateTime, server_default=sa.func.now()),
    )
    op.create_index("ix_system_config_key", "system_config", ["key"])

    op.create_table(
        "custom_kpis",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("formula", sa.Text, nullable=False),
        sa.Column("widget_config", JSONB),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("custom_kpis")
    op.drop_table("system_config")
    op.drop_table("scanned_items")
    op.drop_table("invoice_items")
    op.drop_table("sessions")
    op.drop_table("articles")
    op.drop_table("clients")
    op.drop_table("suppliers")
    op.drop_table("users")
    op.execute("DROP TYPE scan_source_enum")
    op.execute("DROP TYPE session_status_enum")
    op.execute("DROP TYPE app_mode_enum")
    op.execute("DROP TYPE role_enum")
