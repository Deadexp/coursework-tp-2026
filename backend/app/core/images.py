"""Decode private uploads into a bounded JPEG without source metadata."""

import io
import warnings

from fastapi import HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_UPLOAD = 5 * 1024 * 1024
MAX_PIXELS = 16_000_000


def normalize_image(data: bytes, *, avatar: bool = False) -> bytes:
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as source:
                if source.format not in ("JPEG", "PNG", "WEBP"):
                    raise ValueError("Unsupported image")
                if source.width * source.height > MAX_PIXELS:
                    raise ValueError("Image dimensions too large")
                source.load()
                image = ImageOps.exif_transpose(source).convert("RGBA")
                if avatar:
                    side = min(256, *image.size)
                    image = ImageOps.fit(image, (side, side), method=Image.Resampling.LANCZOS)
                else:
                    image.thumbnail((768, 768))
                background = Image.new("RGB", image.size, "white")
                background.paste(image, mask=image.getchannel("A"))
                output = io.BytesIO()
                background.save(output, format="JPEG", quality=85)
                return output.getvalue()
    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        Image.DecompressionBombWarning,
        Image.DecompressionBombError,
    ):
        raise HTTPException(422, "Нужна корректная картинка JPEG, PNG или WebP до 16 Мп.") from None
