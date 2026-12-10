import { Link } from 'react-router'
import { request } from '../api/client'
import { Markdown } from '../components/Markdown'
import { APP_NAME } from '../config'
import { useApi } from '../hooks/useApi'

const loadPolicy = () => request<string>('/privacy')

export function PrivacyPage() {
  const { data, error, reload } = useApi(loadPolicy)
  return (
    <main className="page stack">
      <Link to="/" className="brand">
        {APP_NAME}
      </Link>
      <h1>Политика обработки персональных данных</h1>
      {error ? (
        <div className="stack">
          <p role="alert">{error}</p>
          <button type="button" className="button-ghost" onClick={reload}>
            Попробовать снова
          </button>
        </div>
      ) : data ? (
        <article className="panel privacy-policy">
          <Markdown>{data}</Markdown>
        </article>
      ) : (
        <p className="muted" role="status">
          Загружаем политику…
        </p>
      )}
    </main>
  )
}
