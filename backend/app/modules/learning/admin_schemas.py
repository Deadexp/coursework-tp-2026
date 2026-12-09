from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.core.enums import CefrLevel, ExerciseType
from app.modules.learning.checking import normalize

Answer = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class TopicWrite(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(min_length=1, max_length=200)
    theory: str = Field(min_length=1, max_length=100_000)
    cefr_level: CefrLevel
    position: int = Field(ge=1, le=2_147_483_647)


class ExerciseWrite(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    type: ExerciseType
    prompt: str = Field(min_length=1, max_length=3000)
    explanation: str | None = Field(default=None, max_length=3000)
    error_type_id: int | None = Field(default=None, gt=0)
    correct: list[Answer] = Field(min_length=1, max_length=50)
    options: list[Answer] | None = Field(default=None, max_length=50)

    @model_validator(mode="after")
    def check_answers(self) -> "ExerciseWrite":
        if self.type == ExerciseType.MULTIPLE_CHOICE:
            if len(self.options or []) < 2:
                raise ValueError("Добавьте хотя бы два варианта ответа.")
            if not set(self.correct).issubset(self.options):
                raise ValueError("Каждый правильный ответ должен быть среди вариантов.")
        elif self.options:
            raise ValueError("Варианты ответа доступны только для заданий с выбором.")
        answers = self.options or self.correct
        normalized = {normalize(value) for value in answers}
        if "" in normalized or len(normalized) != len(answers):
            raise ValueError("Ответы должны быть непустыми и различаться при проверке.")
        return self


class Saved(BaseModel):
    id: int


class AdminExercise(BaseModel):
    id: int
    type: ExerciseType
    prompt: str
    explanation: str | None
    error_type_id: int | None
    correct: list[str]
    options: list[str] | None


class SkillOption(BaseModel):
    id: int
    name: str


class AdminTopic(BaseModel):
    id: int
    title: str
    theory: str
    cefr_level: CefrLevel
    position: int
    exercises: list[AdminExercise]
    skills: list[SkillOption]
