import { request } from './client'
import type { ExerciseType } from './learning'

export type TopicFields = { title: string; theory: string; cefr_level: string; position: number }
export type ExerciseFields = {
  type: ExerciseType
  prompt: string
  explanation: string | null
  error_type_id: number | null
  correct: string[]
  options: string[] | null
}
export type AdminExercise = ExerciseFields & { id: number }
export type AdminTopic = TopicFields & {
  id: number
  exercises: AdminExercise[]
  skills: { id: number; name: string }[]
}

export const getAdminTopic = (id: number) => request<AdminTopic>(`/admin/topics/${id}`)

function save(path: string, method: 'PUT' | 'POST', data: TopicFields | ExerciseFields) {
  return request<{ id: number }>(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}
export const saveTopic = (data: TopicFields, id?: number) =>
  id ? save(`/admin/topics/${id}`, 'PUT', data) : save('/admin/topics', 'POST', data)

export const saveExercise = (topicId: number, data: ExerciseFields, id?: number) =>
  id
    ? save(`/admin/exercises/${id}`, 'PUT', data)
    : save(`/admin/topics/${topicId}/exercises`, 'POST', data)
