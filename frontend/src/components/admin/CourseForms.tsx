import { useState, type FormEvent, type ReactNode } from 'react'
import { ApiError } from '../../api/client'
import {
  saveExercise,
  saveTopic,
  type AdminExercise,
  type AdminTopic,
  type TopicFields,
} from '../../api/admin'
import type { ExerciseType } from '../../api/learning'
import { exerciseTypes } from '../../format'

function EditorForm({
  children,
  submit,
  cancel,
  label,
}: {
  children: ReactNode
  submit: () => Promise<void>
  cancel: () => void
  label: string
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await submit()
    } catch (err) {
      const field = err instanceof ApiError && Object.values(err.fieldErrors)[0]
      setError(
        field
          ? field.replace(/^Value error, /, '')
          : err instanceof Error
            ? err.message
            : 'Не удалось сохранить',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="panel admin-form" onSubmit={handleSubmit}>
      <fieldset disabled={busy}>
        <legend>{label}</legend>
        {children}
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        <div className="row">
          <button className="button-primary" type="submit">
            {busy ? 'Сохраняем…' : 'Сохранить'}
          </button>
          <button className="button-ghost" type="button" onClick={cancel}>
            Отмена
          </button>
        </div>
      </fieldset>
    </form>
  )
}

export function TopicForm({
  initial,
  id,
  onSaved,
  cancel,
}: {
  initial: TopicFields
  id?: number
  onSaved: (id: number, data: TopicFields) => void
  cancel: () => void
}) {
  const [title, setTitle] = useState(initial.title)
  const [level, setLevel] = useState(initial.cefr_level)
  const [position, setPosition] = useState(String(initial.position))
  const [theory, setTheory] = useState(initial.theory)
  async function submit() {
    const data = {
      title: title.trim(),
      theory: theory.trim(),
      cefr_level: level,
      position: Number(position),
    }
    const result = await saveTopic(data, id)
    onSaved(result.id, data)
  }
  return (
    <EditorForm submit={submit} cancel={cancel} label={id ? 'Настройки темы' : 'Новая тема'}>
      <label>
        Название темы
        <input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="admin-pair">
        <label>
          Уровень
          <select value={level} onChange={(e) => setLevel(e.target.value)}>
            {['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Номер в курсе
          <input
            required
            type="number"
            min={1}
            max={2147483647}
            value={position}
            onChange={(e) => setPosition(e.target.value)}
          />
        </label>
      </div>
      <label>
        Теория урока <span className="muted">Можно использовать Markdown</span>
        <textarea
          rows={9}
          required
          maxLength={100000}
          value={theory}
          onChange={(e) => setTheory(e.target.value)}
        />
      </label>
    </EditorForm>
  )
}

type Choice = { key: number; text: string; correct: boolean }

export function ExerciseForm({
  topic,
  exercise,
  onSaved,
  cancel,
}: {
  topic: AdminTopic
  exercise?: AdminExercise
  onSaved: (data: AdminExercise) => void
  cancel: () => void
}) {
  const [type, setType] = useState<ExerciseType>(exercise?.type ?? 'multiple_choice')
  const [prompt, setPrompt] = useState(exercise?.prompt ?? '')
  const [explanation, setExplanation] = useState(exercise?.explanation ?? '')
  const [skill, setSkill] = useState(exercise?.error_type_id?.toString() ?? '')
  const [answers, setAnswers] = useState(exercise?.correct.join('\n') ?? '')
  const [choices, setChoices] = useState<Choice[]>(() =>
    (exercise?.options ?? ['', '']).map((text, key) => ({
      text,
      key,
      correct: exercise?.correct.includes(text) ?? key === 0,
    })),
  )
  function changeChoice(key: number, patch: Partial<Choice>) {
    setChoices((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }
  async function submit() {
    const options = type === 'multiple_choice' ? choices.map((c) => c.text.trim()) : null
    const correct = options
      ? choices.filter((c) => c.correct).map((c) => c.text.trim())
      : answers
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
    if (!correct.length) throw new Error('Укажите хотя бы один правильный ответ.')
    if (options?.some((v) => !v)) throw new Error('Заполните все варианты ответа.')
    const data = {
      type,
      prompt: prompt.trim(),
      explanation: explanation.trim() || null,
      error_type_id: skill ? Number(skill) : null,
      options,
      correct,
    }
    const result = await saveExercise(topic.id, data, exercise?.id)
    onSaved({ ...data, id: result.id })
  }
  return (
    <EditorForm
      submit={submit}
      cancel={cancel}
      label={exercise ? 'Редактирование задания' : 'Новое задание'}
    >
      <div className="admin-pair">
        <label>
          Тип задания
          <select value={type} onChange={(e) => setType(e.target.value as ExerciseType)}>
            {Object.entries(exerciseTypes).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Навык для учёта ошибок
          <select value={skill} onChange={(e) => setSkill(e.target.value)}>
            <option value="">Не указан</option>
            {topic.skills.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Формулировка задания
        <textarea
          rows={2}
          required
          maxLength={3000}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
      </label>
      {type === 'multiple_choice' ? (
        <div className="admin-choices">
          <strong>Варианты ответа</strong>
          <p className="muted">Отметьте галочкой правильные варианты.</p>
          {choices.map((row, i) => (
            <div className="admin-choice" key={row.key}>
              <input
                type="checkbox"
                aria-label={`Вариант ${i + 1} правильный`}
                checked={row.correct}
                onChange={(e) => changeChoice(row.key, { correct: e.target.checked })}
              />
              <input
                required
                maxLength={500}
                aria-label={`Текст варианта ${i + 1}`}
                value={row.text}
                onChange={(e) => changeChoice(row.key, { text: e.target.value })}
              />
              <button
                type="button"
                className="button-ghost"
                disabled={choices.length <= 2}
                aria-label={`Убрать вариант ${i + 1}`}
                onClick={() => setChoices((rows) => rows.filter((c) => c.key !== row.key))}
              >
                ×
              </button>
            </div>
          ))}
          <button
            className="button-link"
            type="button"
            disabled={choices.length >= 50}
            onClick={() =>
              setChoices((rows) => [
                ...rows,
                { key: Math.max(...rows.map((r) => r.key)) + 1, text: '', correct: false },
              ])
            }
          >
            + Добавить вариант
          </button>
        </div>
      ) : (
        <label>
          Правильные ответы
          <span className="muted">
            {type === 'word_order'
              ? 'Из первой строки будут составлены карточки слов. Другие допустимые ответы пишите с новой строки.'
              : 'Каждый допустимый ответ пишите с новой строки.'}
          </span>
          <textarea
            required
            rows={3}
            value={answers}
            onChange={(e) => setAnswers(e.target.value)}
          />
        </label>
      )}
      <label>
        Пояснение после ответа
        <textarea
          rows={2}
          maxLength={3000}
          value={explanation}
          onChange={(e) => setExplanation(e.target.value)}
        />
      </label>
    </EditorForm>
  )
}
