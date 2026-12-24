"""pch-models

Revision ID: 18bdf40d0a7c
Revises: 532ddf3936d5
Create Date: 2026-12-11 19:29:56.595424

"""
from alembic import op
import sqlalchemy as sa
import sqlmodel.sql.sqltypes
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision = '18bdf40d0a7c'
down_revision = '532ddf3936d5'
branch_labels = None
depends_on = None


payment_sub_status = postgresql.ENUM(
    "ACTIVE",
    "DONE",
    "RETURNED",
    "WAITING_FOR_CLIENT",
    "WAITING_FOR_STORE_CONFIRM",
    "CLIENT_NOT_FOUND",
    "EXCEEDED_SUM_LIMIT",
    "EXISTS_OTHER_OPEN_ORDER",
    "NOT_ENOUGH_MONEY_FOR_INIT_DEBIT",
    "REJECTED_BY_CLIENT",
    "PAY_PARTS_ARE_NOT_ACCEPTABLE",
    "FRAUD_REJECTED",
    "RESTRICTED_BY_RISKS",
    "CLIENT_PUSH_TIMEOUT",
    "REJECTED_BY_STORE",
    "FAIL",
    name="paymentsubstatus",
    create_type=False,
)


def upgrade():
    payment_sub_status.create(op.get_bind(), checkfirst=True)
    
    op.add_column("order", sa.Column("pch_order_id", sa.Uuid(), nullable=True))
    op.add_column("order", sa.Column("pch_sub_status", payment_sub_status, nullable=True))
    op.create_index(op.f("ix_order_pch_order_id"), "order", ["pch_order_id"], unique=True)


def downgrade():
    op.drop_index(op.f("ix_order_pch_order_id"), table_name="order")
    op.drop_column("order", "pch_sub_status")
    op.drop_column("order", "pch_order_id")

    payment_sub_status.drop(op.get_bind(), checkfirst=True)