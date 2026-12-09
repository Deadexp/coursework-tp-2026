"""Private word illustrations shared by the website and verified Telegram account."""

import os
import re
from pathlib import Path

from fastapi import HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.core.images import MAX_UPLOAD, normalize_image
from app.modules.vocabulary.models import UserWord, Word


async def upload(session: AsyncSession, user_id: int, word_id: int, request: Request) -> None:
    row = await session.get(UserWord, (user_id, word_id))
    if row is None:
        raise HTTPException(404, "Слова нет в личном словаре.")
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > MAX_UPLOAD:
            raise HTTPException(413, "Картинка должна быть не больше 5 МБ.")
    row.image_data = await run_in_threadpool(normalize_image, bytes(data))
    await session.commit()


async def read(session: AsyncSession, user_id: int, word_id: int) -> tuple[bytes, str]:
    row = (
        await session.execute(
            select(UserWord, Word)
            .join(Word, Word.id == UserWord.word_id)
            .where(UserWord.user_id == user_id, UserWord.word_id == word_id)
        )
    ).first()
    if row is None:
        raise HTTPException(404, "Слова нет в личном словаре.")
    user_word, word = row
    if user_word.image_data:
        return user_word.image_data, "image/jpeg"
    if not word.image_url or not re.fullmatch(
        r"/images/vocabulary/[a-z0-9][a-z0-9-]*\.svg", word.image_url
    ):
        raise HTTPException(404, "У слова нет картинки.")
    directory = Path(
        os.getenv(
            "WORD_IMAGES_DIR",
            str(Path(__file__).resolve().parents[4] / "frontend/public/images/vocabulary"),
        )
    )
    path = directory / word.image_url.rsplit("/", 1)[-1]
    if not path.is_file():
        raise HTTPException(404, "Картинка не найдена.")
    # Only repository-owned SVGs are rendered; uploaded SVG/XML is never accepted.
    import cairosvg

    rendered = await run_in_threadpool(
        cairosvg.svg2png, url=str(path), output_width=384, output_height=384
    )
    return rendered, "image/png"
