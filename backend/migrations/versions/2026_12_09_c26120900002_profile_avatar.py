"""Store the user's optional profile picture."""

import sqlalchemy as sa
from alembic import op

revision = "c26120900002"
down_revision = "c26120900001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("avatar_data", sa.LargeBinary(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "avatar_data")
