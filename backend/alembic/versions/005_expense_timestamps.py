"""Add expense audit timestamps."""
from alembic import op
import sqlalchemy as sa

revision = "005"
down_revision = "004"
branch_labels = None
depends_on = None

def upgrade():
    with op.batch_alter_table("expenses") as batch:
        batch.add_column(sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()))
        batch.add_column(sa.Column("modified_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()))

def downgrade():
    with op.batch_alter_table("expenses") as batch:
        batch.drop_column("modified_at")
        batch.drop_column("created_at")
