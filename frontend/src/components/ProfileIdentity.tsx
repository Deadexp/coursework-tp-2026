import { useEffect, useState, type FormEvent } from 'react'
import type { User } from '../api/auth'
import { useAuth } from '../auth/context'
import { TextField } from './TextField'

function Avatar({ name, src }: { name: string; src: string | null }) {
  const initials = name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join('')
    .toLocaleUpperCase()
  return src ? (
    <img className="profile-avatar" src={src} alt="Фото профиля" />
  ) : (
    <span className="profile-avatar profile-initials" aria-hidden="true">
      {initials || '•'}
    </span>
  )
}

function EditProfile({
  user,
  onSaved,
  onCancel,
}: {
  user: User
  onSaved: () => void
  onCancel: () => void
}) {
  const { saveProfile } = useAuth()
  const [name, setName] = useState(user.display_name)
  const [upload, setUpload] = useState<{ file: File; url: string } | null>(null)
  const [fileError, setFileError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [busy, setBusy] = useState(false)
  const trimmed = name.trim()
  const changed = trimmed !== user.display_name || upload !== null

  useEffect(() => {
    return () => {
      if (upload) URL.revokeObjectURL(upload.url)
    }
  }, [upload])

  function selectFile(selected: File | null) {
    let error = ''
    if (selected && selected.size > 5 * 1024 * 1024) error = 'Выберите файл не больше 5 МБ.'
    else if (selected?.type && !['image/jpeg', 'image/png', 'image/webp'].includes(selected.type))
      error = 'Выберите фотографию в формате JPEG, PNG или WebP.'
    setFileError(error)
    setSaveError('')
    setUpload(selected && !error ? { file: selected, url: URL.createObjectURL(selected) } : null)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!trimmed || !changed || fileError || busy) return
    setBusy(true)
    setSaveError('')
    try {
      await saveProfile(trimmed === user.display_name ? null : trimmed, upload?.file ?? null)
      onSaved()
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Не удалось сохранить профиль.')
      setBusy(false)
    }
  }

  return (
    <form className="profile-editor" onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>Редактирование профиля</legend>
        <div className="profile-photo-row">
          <Avatar name={trimmed} src={upload?.url ?? user.avatar_url} />
          <div className="profile-upload">
            <label htmlFor="profile-photo">Фотография профиля</label>
            <input
              id="profile-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-describedby="profile-photo-help"
              aria-invalid={Boolean(fileError)}
              onChange={(e) => selectFile(e.target.files?.[0] ?? null)}
            />
            <small id="profile-photo-help" className="muted">
              JPEG, PNG или WebP до 5 МБ и 16 Мп.
            </small>
          </div>
        </div>
        {fileError && (
          <p className="alert" role="alert">
            {fileError}
          </p>
        )}
        <TextField
          label="Имя"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={50}
          required
          autoComplete="nickname"
          error={trimmed ? undefined : 'Введите имя.'}
        />
        {saveError && (
          <p className="alert" role="alert">
            {saveError}
          </p>
        )}
        <div className="row">
          <button
            className="button-primary"
            disabled={busy || !changed || !trimmed || Boolean(fileError)}
          >
            {busy ? 'Сохраняем…' : 'Сохранить изменения'}
          </button>
          <button type="button" className="button-ghost" onClick={onCancel}>
            Отмена
          </button>
        </div>
      </fieldset>
    </form>
  )
}

export function ProfileIdentity({ user }: { user: User }) {
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  return (
    <section className="panel profile-identity" aria-label="Ваш профиль">
      <header className="profile-identity-head">
        <div className="profile-person">
          {!editing && <Avatar name={user.display_name} src={user.avatar_url} />}
          <div className="profile-person-text">
            <p className="eyebrow">Личный кабинет</p>
            <h1>{user.display_name}</h1>
            <p className="muted">
              {user.email} · Уровень <span className="badge">{user.cefr_level}</span>
            </p>
          </div>
        </div>
        {!editing && (
          <button
            className="button-ghost"
            onClick={() => {
              setNotice('')
              setEditing(true)
            }}
          >
            Редактировать профиль
          </button>
        )}
      </header>
      {editing && (
        <EditProfile
          user={user}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false)
            setNotice('Профиль сохранён.')
          }}
        />
      )}
      {notice && (
        <p className="profile-saved" role="status">
          {notice}
        </p>
      )}
    </section>
  )
}
