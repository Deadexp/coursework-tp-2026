from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.security import OAuth2PasswordRequestForm
from starlette.concurrency import run_in_threadpool

from app.core.db import SessionDep
from app.core.images import MAX_UPLOAD, normalize_image
from app.core.security import create_access_token
from app.modules.users import service
from app.modules.users.deps import CurrentUser
from app.modules.users.models import User
from app.modules.users.schemas import Token, UserCreate, UserRead

router = APIRouter()


@router.post(
    "/auth/register",
    tags=["auth"],
    status_code=status.HTTP_201_CREATED,
    response_model=UserRead,
)
async def register(data: UserCreate, session: SessionDep) -> User:
    try:
        return await service.create_user(session, data)
    except service.EmailAlreadyRegisteredError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered") from None


@router.post("/auth/login", tags=["auth"])
async def login(
    form: Annotated[OAuth2PasswordRequestForm, Depends()], session: SessionDep
) -> Token:
    """Форма OAuth2: в поле `username` передаётся email. Так работает кнопка Authorize в Swagger."""
    user = await service.authenticate(session, form.username, form.password)
    if user is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return Token(access_token=create_access_token(user.id))


@router.get("/users/me", tags=["users"], response_model=UserRead)
async def read_me(user: CurrentUser, session: SessionDep) -> UserRead:
    return await service.read_profile(session, user)


@router.patch("/users/me", tags=["users"])
async def edit_me(
    user: CurrentUser,
    session: SessionDep,
    display_name: Annotated[str | None, Form()] = None,
    avatar: Annotated[UploadFile | None, File()] = None,
) -> UserRead:
    if display_name is None and avatar is None:
        raise HTTPException(422, "Выберите фотографию или введите имя.")
    if display_name is not None:
        display_name = display_name.strip()
        if not 1 <= len(display_name) <= 50:
            raise HTTPException(422, "Имя должно содержать от 1 до 50 символов.")

    image = None
    if avatar is not None:
        data = await avatar.read(MAX_UPLOAD + 1)
        if len(data) > MAX_UPLOAD:
            raise HTTPException(413, "Фотография должна быть не больше 5 МБ.")
        image = await run_in_threadpool(normalize_image, data, avatar=True)
    return await service.update_profile(session, user, display_name, image)
