import { useCallback, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { getAdminTopic, type AdminTopic } from '../api/admin'
import { listTopics } from '../api/learning'
import { TopicForm, ExerciseForm } from '../components/admin/CourseForms'
import { exerciseTypes, plural } from '../format'
import { useApi } from '../hooks/useApi'
import '../admin.css'

function taskCount(count: number) {
  return `${count} ${plural(count, 'задание', 'задания', 'заданий')}`
}

export function AdminCoursePage() {
  const { data: topics, error } = useApi(listTopics)
  return (
    <div className="stack-lg">
      <div className="admin-heading">
        <h1>Управление курсом</h1>
        <Link className="button-primary" to="/admin/topics/new">
          + Новая тема
        </Link>
      </div>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : !topics ? (
        <p>Загружаем темы…</p>
      ) : (
        <section className="stack">
          <h2>
            Темы курса <span className="admin-count">{topics.length}</span>
          </h2>
          {topics.length ? (
            <ol className="panel admin-list">
              {topics.map((t) => (
                <li key={t.id}>
                  <Link to={`/admin/topics/${t.id}`}>
                    <span className="admin-number">{t.position}</span>
                    <span className="admin-item">
                      <strong>{t.title}</strong>
                      <small>
                        {t.cefr_level} · {taskCount(t.exercises_total)}
                      </small>
                    </span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">В курсе пока нет тем.</p>
          )}
        </section>
      )}
    </div>
  )
}

export function NewTopicPage() {
  const navigate = useNavigate()
  const { data: topics, error } = useApi(listTopics)
  return (
    <div className="stack">
      <Link to="/admin" className="back-link">
        ← Темы курса
      </Link>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : !topics ? (
        <p>Загружаем темы…</p>
      ) : (
        <TopicForm
          initial={{
            title: '',
            theory: '',
            cefr_level: 'A1',
            position: (topics.at(-1)?.position ?? 0) + 1,
          }}
          onSaved={(id) =>
            navigate(`/admin/topics/${id}`, { replace: true, state: { created: true } })
          }
          cancel={() => navigate('/admin')}
        />
      )}
    </div>
  )
}

export function AdminTopicPage() {
  const id = Number(useParams().topicId)
  return <TopicLoader key={id} id={id} />
}

function TopicLoader({ id }: { id: number }) {
  const load = useCallback(() => getAdminTopic(id), [id])
  const { data, error, setData } = useApi(load)
  if (error)
    return (
      <div className="stack">
        <Link to="/admin">← Темы курса</Link>
        <p className="alert" role="alert">
          {error}
        </p>
      </div>
    )
  if (!data) return <p>Загружаем тему…</p>
  return <TopicEditor topic={data} update={setData} />
}

function TopicEditor({
  topic,
  update,
}: {
  topic: AdminTopic
  update: (topic: AdminTopic) => void
}) {
  const location = useLocation()
  const [editing, setEditing] = useState<'topic' | 'new' | number | null>(null)
  const [notice, setNotice] = useState(location.state?.created ? 'Тема создана.' : '')
  function open(editor: typeof editing) {
    setNotice('')
    setEditing(editor)
  }
  function saved(message: string) {
    setEditing(null)
    setNotice(message)
  }
  const selected = topic.exercises.find((ex) => ex.id === editing)
  return (
    <div className="stack-lg">
      <Link to="/admin" className="back-link">
        ← Темы курса
      </Link>
      <header className="stack">
        <p className="eyebrow">
          Тема {topic.position} · {topic.cefr_level}
        </p>
        <h1>{topic.title}</h1>
        <div className="row admin-actions">
          {editing === null && (
            <button className="button-ghost" onClick={() => open('topic')}>
              Изменить тему
            </button>
          )}
          <Link to={`/topics/${topic.id}`}>Открыть урок →</Link>
        </div>
      </header>
      {notice && (
        <p className="admin-notice" role="status">
          {notice}
        </p>
      )}
      {editing === 'topic' ? (
        <TopicForm
          id={topic.id}
          initial={topic}
          cancel={() => open(null)}
          onSaved={(_, fields) => {
            update({ ...topic, ...fields })
            saved('Тема сохранена.')
          }}
        />
      ) : editing !== null ? (
        <ExerciseForm
          key={editing}
          topic={topic}
          exercise={selected}
          cancel={() => open(null)}
          onSaved={(ex) => {
            update({
              ...topic,
              exercises: selected
                ? topic.exercises.map((prev) => (prev.id === ex.id ? ex : prev))
                : [...topic.exercises, ex],
            })
            saved(selected ? 'Задание сохранено.' : 'Задание добавлено.')
          }}
        />
      ) : (
        <section className="stack">
          <div className="admin-heading">
            <h2>
              Задания <span className="admin-count">{topic.exercises.length}</span>
            </h2>
            <button className="button-primary" onClick={() => open('new')}>
              + Добавить задание
            </button>
          </div>
          {topic.exercises.length ? (
            <ol className="panel admin-list">
              {topic.exercises.map((ex, i) => (
                <li key={ex.id}>
                  <button type="button" onClick={() => open(ex.id)}>
                    <span className="admin-number">{i + 1}</span>
                    <span className="admin-item">
                      <strong>{ex.prompt}</strong>
                      <small>{exerciseTypes[ex.type]}</small>
                    </span>
                    <span aria-hidden="true">→</span>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="panel muted">В этой теме пока нет заданий.</p>
          )}
        </section>
      )}
    </div>
  )
}
