import { Link } from 'react-router'

export function EmmaNotice() {
  return (
    <p className="panel">
      Эмма — ИИ-собеседница. Ваши сообщения и история этого диалога отправляются в DeepSeek через
      OpenRouter для ответов и исправлений.{' '}
      <Link to="/privacy" target="_blank" rel="noopener noreferrer">
        Политика обработки персональных данных
      </Link>
    </p>
  )
}
