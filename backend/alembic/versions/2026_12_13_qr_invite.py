"""One active QR invitation per grocery list."""
from alembic import op
import sqlalchemy as sa

revision = "2026_12_13_qr_invite"
down_revision = "2026_12_13_reset_security"


def upgrade():
    op.add_column("grocery_list", sa.Column("invite_digest", sa.String(64)))
    op.add_column("grocery_list", sa.Column("invite_expires", sa.DateTime(timezone=True)))
    op.create_index("uq_list_invite_digest", "grocery_list", ["invite_digest"], unique=True)


def downgrade():
    op.drop_index("uq_list_invite_digest", table_name="grocery_list")
    op.drop_column("grocery_list", "invite_expires")
    op.drop_column("grocery_list", "invite_digest")
