from sqlalchemy import select

from app.modules.learning.models import Exercise, Topic
from app.modules.users.models import User
from app.seed import load_course, seed


async def make_admin(db):
    user = await db.scalar(select(User).where(User.email == "learner@example.com"))
    user.is_admin = True
    await db.commit()


async def test_only_admin_can_manage_course(client, auth_headers):
    topic = {"title": "Travel", "theory": "Text", "position": 20, "cefr_level": "A1"}
    task = {"prompt": "Translate Hello", "type": "translate", "correct": ["Привет"]}
    for method, url, data in (
        ("GET", "/admin/topics/1", None),
        ("POST", "/admin/topics", topic),
        ("PUT", "/admin/topics/1", topic),
        ("POST", "/admin/topics/1/exercises", task),
        ("PUT", "/admin/exercises/1", task),
    ):
        assert (await client.request(method, url, json=data)).status_code == 401
        assert (
            await client.request(method, url, json=data, headers=auth_headers)
        ).status_code == 403
    result = await client.post(
        "/auth/register",
        json={
            "email": "new@example.com",
            "password": "simple-demo",
            "display_name": "Test",
            "is_admin": True,
        },
    )
    assert result.status_code == 201 and not result.json()["is_admin"]


async def test_course_editor_publishes_changes(client, auth_headers, db):
    await make_admin(db)
    topic = {"title": "Travel", "theory": "First lesson", "position": 1, "cefr_level": "A2"}
    response = await client.post("/admin/topics", headers=auth_headers, json=topic)
    assert response.status_code == 201
    url = f"/admin/topics/{response.json()['id']}"
    assert (await client.post("/admin/topics", headers=auth_headers, json=topic)).status_code == 409
    task = {
        "prompt": "Choose the noun",
        "type": "multiple_choice",
        "options": ["cat", "run"],
        "correct": ["cat"],
    }
    assert (
        await client.post(
            url + "/exercises", headers=auth_headers, json={**task, "correct": ["other"]}
        )
    ).status_code == 422
    response = await client.post(url + "/exercises", headers=auth_headers, json=task)
    assert response.status_code == 201
    eid = response.json()["id"]
    public_url = url.removeprefix("/admin")
    assert (
        "correct" not in (await client.get(public_url, headers=auth_headers)).json()["exercises"][0]
    )
    for kind in ("translate", "fill_gap", "word_order"):
        payload = {
            "type": kind,
            "prompt": "Make a greeting",
            "correct": ["Hello there"],
            "explanation": "A friendly greeting.",
        }
        assert (
            await client.put(f"/admin/exercises/{eid}", headers=auth_headers, json=payload)
        ).status_code == 200
        lesson = (await client.get(public_url, headers=auth_headers)).json()
        ex = lesson["exercises"][0]
        assert ex["type"] == kind and ex["options"] is None
        if kind == "word_order":
            assert sorted(ex["words"]) == ["Hello", "there"]
        attempt = await client.post(
            f"/exercises/{eid}/attempts", headers=auth_headers, json={"answer": "hello there"}
        )
        assert (
            attempt.json()["is_correct"] and attempt.json()["explanation"] == payload["explanation"]
        )
    assert (
        await client.put(url, headers=auth_headers, json={**topic, "title": "New travel"})
    ).status_code == 200
    assert (await client.get(public_url, headers=auth_headers)).json()["title"] == "New travel"


async def test_edited_seed_content_survives_reload(client, auth_headers, db):
    await make_admin(db)
    course = load_course()
    course.topics = course.topics[:1]
    course.error_types = [et for et in course.error_types if et.topic == course.topics[0].title]
    await seed(db, course)
    tid = await db.scalar(select(Topic.id))
    admin = (await client.get(f"/admin/topics/{tid}", headers=auth_headers)).json()
    topic = {k: admin[k] for k in ("title", "position", "cefr_level", "theory")}
    edited = {**topic, "title": "Renamed", "theory": "Edited theory"}
    assert (
        await client.put(f"/admin/topics/{tid}", headers=auth_headers, json=edited)
    ).status_code == 200
    ex = admin["exercises"][0]
    eid = ex.pop("id")
    ex.update(prompt="New prompt", type="translate", correct=["Edited"], options=None)
    assert (
        await client.put(f"/admin/exercises/{eid}", headers=auth_headers, json=ex)
    ).status_code == 200
    await seed(db, course)
    result = (await client.get(f"/admin/topics/{tid}", headers=auth_headers)).json()
    assert result["title"] == "Renamed" and result["theory"] == "Edited theory"
    assert result["exercises"][0] == {**ex, "id": eid}
    assert len((await db.scalars(select(Topic.id))).all()) == 1
    assert len((await db.scalars(select(Exercise.id))).all()) == len(course.topics[0].exercises)
