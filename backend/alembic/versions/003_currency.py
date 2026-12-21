"""Add per-user display currency."""
from alembic import op
import sqlalchemy as sa

revision = "003"
down_revision = "002"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("users", sa.Column("currency", sa.String(3), nullable=False, server_default="USD"))

def downgrade():
    op.drop_column("users", "currency")
