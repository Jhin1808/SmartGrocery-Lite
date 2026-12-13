"""Revoke pre-migration reset links and persist recovery limits."""
from alembic import op
import sqlalchemy as sa

revision = "2026_12_13_reset_security"
down_revision = "2026_10_30_everyday"


def upgrade():
    op.add_column("user", sa.Column("session_version", sa.Integer(), nullable=False, server_default="0"))
    op.create_table(
        "reset_rate_limit",
        sa.Column("key", sa.String(64), primary_key=True),
        sa.Column("expires", sa.Integer(), nullable=False, index=True),
        sa.Column("count", sa.Integer(), nullable=False),
    )
    if op.get_bind().dialect.name == "postgresql":
        op.execute("ALTER TABLE reset_rate_limit ENABLE ROW LEVEL SECURITY")
        op.execute("REVOKE ALL ON reset_rate_limit FROM PUBLIC, anon, authenticated")
    op.execute("UPDATE password_reset_code SET used_at = CURRENT_TIMESTAMP WHERE used_at IS NULL")


def downgrade():
    op.drop_table("reset_rate_limit")
    op.drop_column("user", "session_version")
