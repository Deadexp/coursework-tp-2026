from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.db import SessionDep
from app.core.enums import ExerciseType
from app.modules.learning.admin_schemas import (
    AdminExercise,
    AdminTopic,
    ExerciseWrite,
    Saved,
    SkillOption,
    TopicWrite,
)
from app.modules.learning.models import ErrorType, Exercise, Topic
from app.modules.learning.service import answers_by_exercise, list_error_types, replace_answers
from app.modules.users.deps import CurrentUser


async def require_admin(user: CurrentUser) -> None:
    if not user.is_admin:
        raise HTTPException(403, "Требуются права администратора.")


router = APIRouter(
    prefix="/admin", tags=["course administration"], dependencies=[Depends(require_admin)]
)


@router.get("/topics/{topic_id}")
async def get_topic(topic_id: int, session: SessionDep) -> AdminTopic:
    topic = await session.get(Topic, topic_id)
    if topic is None:
        raise HTTPException(404, "Тема не найдена.")
    exercises = (
        await session.scalars(
            select(Exercise).where(Exercise.topic_id == topic_id).order_by(Exercise.id)
        )
    ).all()
    answers = await answers_by_exercise(session, [ex.id for ex in exercises])
    skills = await list_error_types(session)
    return AdminTopic(
        id=topic.id,
        title=topic.title,
        theory=topic.theory,
        cefr_level=topic.cefr_level,
        position=topic.position,
        exercises=[
            AdminExercise(
                id=ex.id,
                type=ex.type,
                prompt=ex.prompt,
                explanation=ex.explanation,
                error_type_id=ex.error_type_id,
                correct=[a.text for a in answers.get(ex.id, []) if a.is_correct],
                options=[a.text for a in answers.get(ex.id, [])]
                if ex.type == ExerciseType.MULTIPLE_CHOICE
                else None,
            )
            for ex in exercises
        ],
        skills=[SkillOption(id=skill.id, name=skill.name) for skill in skills],
    )


async def save_topic(session: SessionDep, topic: Topic, data: TopicWrite) -> Saved:
    topic.title = data.title
    topic.theory = data.theory
    topic.cefr_level = data.cefr_level
    topic.position = data.position
    topic.admin_edited = True
    session.add(topic)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(409, "Название или номер темы уже занят.") from None
    return Saved(id=topic.id)


@router.post("/topics", status_code=201)
async def create_topic(data: TopicWrite, session: SessionDep) -> Saved:
    return await save_topic(session, Topic(), data)


@router.put("/topics/{topic_id}")
async def edit_topic(topic_id: int, data: TopicWrite, session: SessionDep) -> Saved:
    topic = await session.get(Topic, topic_id, with_for_update=True)
    if topic is None:
        raise HTTPException(404, "Тема не найдена.")
    return await save_topic(session, topic, data)


async def save_exercise(session: SessionDep, exercise: Exercise, data: ExerciseWrite) -> Saved:
    if data.error_type_id is not None and await session.get(ErrorType, data.error_type_id) is None:
        raise HTTPException(422, "Выберите существующий навык.")
    exercise.type = data.type
    exercise.prompt = data.prompt
    exercise.explanation = data.explanation
    exercise.error_type_id = data.error_type_id
    exercise.admin_edited = True
    session.add(exercise)
    try:
        await session.flush()
        await replace_answers(session, exercise.id, data.correct, data.options)
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(409, "В теме уже есть задание с такой формулировкой.") from None
    return Saved(id=exercise.id)


@router.post("/topics/{topic_id}/exercises", status_code=201)
async def create_exercise(topic_id: int, data: ExerciseWrite, session: SessionDep) -> Saved:
    if await session.get(Topic, topic_id) is None:
        raise HTTPException(404, "Тема не найдена.")
    return await save_exercise(session, Exercise(topic_id=topic_id), data)


@router.put("/exercises/{exercise_id}")
async def edit_exercise(exercise_id: int, data: ExerciseWrite, session: SessionDep) -> Saved:
    exercise = await session.get(Exercise, exercise_id, with_for_update=True)
    if exercise is None:
        raise HTTPException(404, "Задание не найдено.")
    return await save_exercise(session, exercise, data)
