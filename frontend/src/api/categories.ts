import api from './axios'

export interface Category {
  id: number
  name: string
  description: string | null
  book_count?: number
}

export async function fetchCategories(): Promise<Category[]> {
  const res = await api.get('/categories')
  const payload = res.data
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.categories)) return payload.categories
  if (Array.isArray(payload?.data?.categories)) return payload.data.categories
  return []
}

export async function createCategory(data: {
  name: string
  description?: string
}): Promise<Category> {
  const res = await api.post('/categories', data)
  const payload = res.data
  return payload?.data ?? payload?.category ?? payload
}
