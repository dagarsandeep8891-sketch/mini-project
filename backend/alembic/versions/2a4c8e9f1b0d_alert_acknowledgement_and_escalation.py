"""alert acknowledgement and escalation fields

Revision ID: 2a4c8e9f1b0d
Revises: 1e2b3853530f
Create Date: 2026-12-01 00:50:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = '2a4c8e9f1b0d'
down_revision: Union[str, Sequence[str], None] = '1e2b3853530f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('alerts', sa.Column('acknowledged_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('alerts', sa.Column('acknowledged_by_user_id', sa.Integer(), nullable=True))
    op.add_column('alerts', sa.Column('escalated_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('alerts', sa.Column('escalation_status', sa.String(length=20), server_default='pending', nullable=False))
    op.create_index(op.f('ix_alerts_acknowledged_by_user_id'), 'alerts', ['acknowledged_by_user_id'], unique=False)
    op.create_foreign_key(
        'fk_alerts_acknowledged_by_user_id',
        'alerts',
        'users',
        ['acknowledged_by_user_id'],
        ['id'],
        ondelete='SET NULL',
    )


def downgrade() -> None:
    op.drop_constraint('fk_alerts_acknowledged_by_user_id', 'alerts', type_='foreignkey')
    op.drop_index(op.f('ix_alerts_acknowledged_by_user_id'), table_name='alerts')
    op.drop_column('alerts', 'escalation_status')
    op.drop_column('alerts', 'escalated_at')
    op.drop_column('alerts', 'acknowledged_by_user_id')
    op.drop_column('alerts', 'acknowledged_at')
