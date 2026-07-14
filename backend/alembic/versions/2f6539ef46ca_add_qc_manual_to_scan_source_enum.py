"""add QC_MANUAL to scan_source_enum

Revision ID: 2f6539ef46ca
Revises: 565e4b836655
Create Date: 2026-07-14 11:43:26.305272
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = '2f6539ef46ca'
down_revision: Union[str, None] = '565e4b836655'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE scansourceenum ADD VALUE 'QC_MANUAL'")


def downgrade() -> None:
    op.execute("ALTER TYPE scansourceenum RENAME TO scansourceenum_old")
    op.execute("CREATE TYPE scansourceenum AS ENUM ('SCAN', 'MANUAL', 'CORRECTION')")
    op.execute("ALTER TABLE scanned_items ALTER COLUMN source TYPE scansourceenum USING source::text::scansourceenum")
    op.execute("DROP TYPE scansourceenum_old")
