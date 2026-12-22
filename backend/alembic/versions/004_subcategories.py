"""Add optional parent categories."""
from alembic import op
import sqlalchemy as sa

revision = "004"
down_revision = "003"
branch_labels = None
depends_on = None

def upgrade():
    with op.batch_alter_table("categories") as batch:
        batch.add_column(sa.Column("parent_id", sa.Integer, sa.ForeignKey("categories.id", name="fk_categories_parent_id_categories"), nullable=True))

def downgrade():
    with op.batch_alter_table("categories") as batch:
        batch.drop_column("parent_id")
