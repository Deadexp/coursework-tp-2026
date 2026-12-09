"""Course editor role and stable identities for imported content."""

import sqlalchemy as sa
from alembic import op

revision = "c26120900001"
down_revision = "b26112400001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users", sa.Column("is_admin", sa.Boolean(), nullable=False, server_default=sa.false())
    )
    for table, field in (("topics", "title"), ("exercises", "prompt")):
        op.add_column(table, sa.Column(f"seed_{field}", sa.Text(), nullable=True))
        op.add_column(
            table,
            sa.Column("admin_edited", sa.Boolean(), nullable=False, server_default=sa.false()),
        )
        op.execute(f"UPDATE {table} SET seed_{field} = {field}")
    op.create_unique_constraint("uq_topics_seed_title", "topics", ["seed_title"])
    op.create_unique_constraint(
        "uq_exercises_topic_id_seed_prompt", "exercises", ["topic_id", "seed_prompt"]
    )


def downgrade() -> None:
    op.drop_constraint("uq_exercises_topic_id_seed_prompt", "exercises", type_="unique")
    op.drop_constraint("uq_topics_seed_title", "topics", type_="unique")
    for table, field in (("exercises", "prompt"), ("topics", "title")):
        op.drop_column(table, "admin_edited")
        op.drop_column(table, f"seed_{field}")
    op.drop_column("users", "is_admin")
