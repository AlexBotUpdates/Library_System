import api from './axios'

export interface Category {
  id: number
  name: string
  description: string | null
}

export async function fetchCategories(): Promise<Category[]> {
  const res = await api.get('/categories')
  return res.data.data
}

export async function createCategory(data: {
  name: string
  description?: string
}): Promise<Category> {
  const res = await api.post('/categories', data)
  return res.data.data
}
