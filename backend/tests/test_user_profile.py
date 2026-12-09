import base64
import io

from PIL import Image

from tests.test_auth import USER, login, register


def photo(color: str = "green") -> bytes:
    data = io.BytesIO()
    Image.new("RGB", (380, 300), color).save(data, format="PNG")
    return data.getvalue()


async def test_profile_changes_are_private_and_persist(client, auth_headers):
    path = "/users/me"
    original = (await client.get(path, headers=auth_headers)).json()
    assert original["avatar_url"] is None
    assert (await client.patch(path, data={"display_name": "Аня"})).status_code == 401
    result = await client.patch(
        path,
        headers=auth_headers,
        data={"display_name": "  Аня  ", "is_admin": "true"},
        files={"avatar": ("avatar.png", photo(), "image/png")},
    )
    assert result.status_code == 200
    user = result.json()
    assert (user["id"], user["email"], user["display_name"], user["is_admin"]) == (
        original["id"],
        original["email"],
        "Аня",
        False,
    )
    prefix, data = user["avatar_url"].split(",")
    assert prefix == "data:image/jpeg;base64"
    with Image.open(io.BytesIO(base64.b64decode(data))) as avatar:
        assert avatar.format == "JPEG" and avatar.size == (256, 256)
    renamed = await client.patch(path, headers=auth_headers, data={"display_name": "Анна"})
    assert renamed.json()["avatar_url"] == user["avatar_url"]
    changed = await client.patch(
        path, headers=auth_headers, files={"avatar": ("new.png", photo("blue"), "image/png")}
    )
    assert changed.json()["display_name"] == "Анна"
    assert changed.json()["avatar_url"] != user["avatar_url"]
    assert (await client.get(path, headers=auth_headers)).json() == changed.json()

    await register(client)
    token = (await login(client, USER["email"], USER["password"])).json()["access_token"]
    other = {"Authorization": f"Bearer {token}"}
    assert (await client.get(path, headers=other)).json()["avatar_url"] is None
    await client.patch(
        path, headers=other, data={"user_id": original["id"], "display_name": "Другой"}
    )
    assert (await client.get(path, headers=auth_headers)).json() == changed.json()


async def test_invalid_profile_edits_preserve_existing_data(client, auth_headers):
    path = "/users/me"
    original = (
        await client.patch(
            path, headers=auth_headers, files={"avatar": ("photo.png", photo(), "image/png")}
        )
    ).json()
    for name in ("    ", "я" * 51):
        assert (
            await client.patch(path, headers=auth_headers, data={"display_name": name})
        ).status_code == 422
    for payload, expected in [(b"<svg/>", 422), (b"x" * (5 * 1024 * 1024 + 1), 413)]:
        result = await client.patch(
            path,
            headers=auth_headers,
            data={"display_name": "Новое имя"},
            files={"avatar": ("photo.jpg", payload, "image/jpeg")},
        )
        assert result.status_code == expected
    assert (await client.get(path, headers=auth_headers)).json() == original
