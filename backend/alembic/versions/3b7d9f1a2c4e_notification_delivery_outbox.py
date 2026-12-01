"""notification_deliveries outbox table

Revision ID: 3b7d9f1a2c4e
Revises: 2a4c8e9f1b0d
Create Date: 2026-12-01 01:08:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = '3b7d9f1a2c4e'
down_revision: Union[str, Sequence[str], None] = '2a4c8e9f1b0d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'notification_deliveries',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('alert_id', sa.Integer(), nullable=False),
        sa.Column('channel', sa.String(length=20), nullable=False),
        sa.Column('recipient_user_id', sa.Integer(), nullable=True),
        sa.Column('subscription_id', sa.Integer(), nullable=True),
        sa.Column('delivery_key', sa.String(length=120), nullable=False),
        sa.Column('delivery_status', sa.String(length=20), server_default='pending', nullable=False),
        sa.Column('attempts', sa.Integer(), server_default='0', nullable=False),
        sa.Column('next_retry_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('last_error', sa.String(length=255), nullable=True),
        sa.Column('sent_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['alert_id'], ['alerts.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['recipient_user_id'], ['users.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['subscription_id'], ['push_subscriptions.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('delivery_key'),
    )
    op.create_index(op.f('ix_notification_deliveries_alert_id'), 'notification_deliveries', ['alert_id'], unique=False)
    op.create_index(op.f('ix_notification_deliveries_delivery_status'), 'notification_deliveries', ['delivery_status'], unique=False)
    op.create_index(op.f('ix_notification_deliveries_next_retry_at'), 'notification_deliveries', ['next_retry_at'], unique=False)
    op.create_index(op.f('ix_notification_deliveries_recipient_user_id'), 'notification_deliveries', ['recipient_user_id'], unique=False)
    op.create_index(op.f('ix_notification_deliveries_subscription_id'), 'notification_deliveries', ['subscription_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_notification_deliveries_subscription_id'), table_name='notification_deliveries')
    op.drop_index(op.f('ix_notification_deliveries_recipient_user_id'), table_name='notification_deliveries')
    op.drop_index(op.f('ix_notification_deliveries_next_retry_at'), table_name='notification_deliveries')
    op.drop_index(op.f('ix_notification_deliveries_delivery_status'), table_name='notification_deliveries')
    op.drop_index(op.f('ix_notification_deliveries_alert_id'), table_name='notification_deliveries')
    op.drop_table('notification_deliveries')
