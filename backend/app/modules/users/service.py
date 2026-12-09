from base64 import b64encode

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import CefrLevel
from app.core.security import hash_password, verify_password
from app.modules.users.models import User
from app.modules.users.schemas import UserCreate, UserRead

# Хэш для проверки, когда пользователя нет: время ответа не выдаёт, зарегистрирован ли email.
_DUMMY_HASH = hash_password("dummy-password")


class EmailAlreadyRegisteredError(Exception):
    pass


async def create_user(session: AsyncSession, data: UserCreate) -> User:
    user = User(
        email=data.email.lower(),
        password_hash=hash_password(data.password),
        display_name=data.display_name,
    )
    session.add(user)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise EmailAlreadyRegisteredError from None
    await session.refresh(user)
    return user


async def authenticate(session: AsyncSession, email: str, password: str) -> User | None:
    user = await session.scalar(select(User).where(User.email == email.lower()))
    if user is None:
        verify_password(password, _DUMMY_HASH)
        return None
    return user if verify_password(password, user.password_hash) else None


async def get_user(session: AsyncSession, user_id: int) -> User | None:
    return await session.get(User, user_id)


async def set_level(
    session: AsyncSession, user_id: int, level: CefrLevel, *, commit: bool = True
) -> CefrLevel:
    user = await session.scalar(select(User).where(User.id == user_id).with_for_update())
    user.cefr_level = level
    if commit:
        await session.commit()
    return user.cefr_level


async def read_profile(session: AsyncSession, user: User) -> UserRead:
    # Other authenticated routes only need the identity, not the JPEG.
    await session.refresh(user, attribute_names=["avatar_data", "display_name"])
    profile = UserRead.model_validate(user)
    if user.avatar_data is not None:
        profile.avatar_url = "data:image/jpeg;base64," + b64encode(user.avatar_data).decode("ascii")
    return profile


async def update_profile(
    session: AsyncSession, user: User, display_name: str | None, avatar: bytes | None
) -> UserRead:
    if display_name is not None:
        user.display_name = display_name
    if avatar is not None:
        user.avatar_data = avatar
    await session.flush()
    profile = await read_profile(session, user)
    await session.commit()
    return profile
