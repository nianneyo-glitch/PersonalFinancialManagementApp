"""Add users and ownership columns."""
from alembic import op
import sqlalchemy as sa

revision = "002"
down_revision = "001"
branch_labels = None
depends_on = None

def upgrade():
    op.create_table("users", sa.Column("id", sa.Integer, primary_key=True),
                    sa.Column("username", sa.String(50), nullable=False, unique=True),
                    sa.Column("password_hash", sa.String(255), nullable=False))
    for table in ("categories", "expenses", "budgets"):
        with op.batch_alter_table(table) as batch:
            batch.add_column(sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", name=f"fk_{table}_user_id_users"), nullable=True))

def downgrade():
    for table in ("categories", "expenses", "budgets"):
        with op.batch_alter_table(table) as batch:
            batch.drop_column("user_id")
    op.drop_table("users")
