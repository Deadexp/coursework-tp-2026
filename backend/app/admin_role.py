"""Manage the course editor role for an existing local account."""

import argparse
import asyncio

from sqlalchemy import update

from app.core.db import SessionLocal
from app.modules.users.models import User


async def set_role(email: str, enabled: bool) -> None:
    async with SessionLocal.begin() as session:
        name = await session.scalar(
            update(User)
            .where(User.email == email.strip().lower())
            .values(is_admin=enabled)
            .returning(User.display_name)
        )
        if name is None:
            raise SystemExit("Аккаунт с таким email не найден.")
    print(f"{name}: права администратора {'выданы' if enabled else 'сняты'}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("email")
    parser.add_argument("--revoke", action="store_true")
    args = parser.parse_args()
    asyncio.run(set_role(args.email, not args.revoke))
