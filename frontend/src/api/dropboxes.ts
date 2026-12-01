import api from './axios'

export interface Dropbox {
  id: number
  branch_id: number
  branch_name?: string
  label: string
  lat?: number | null
  lng?: number | null
  is_active: boolean
  distance_km?: number | null
  created_at: string
}

export interface DropboxListParams {
  lat?: number
  lng?: number
  radiusKm?: number
  branchId?: number
  isActive?: boolean | string
  limit?: number
  offset?: number
}

export interface CreateDropboxPayload {
  branchId: number
  label: string
  lat?: number | null
  lng?: number | null
}

export async function fetchDropboxes(params: DropboxListParams = {}): Promise<{
  items: Dropbox[]
  userLocation?: { lat: number; lng: number } | null
  pagination: any
}> {
  const res = await api.get('/dropboxes', { params })
  return res.data.data
}

export async function fetchDropboxById(id: number, coords?: { lat?: number; lng?: number }): Promise<Dropbox> {
  const res = await api.get(`/dropboxes/${id}`, { params: coords })
  return res.data.data
}

export async function createDropbox(payload: CreateDropboxPayload): Promise<Dropbox> {
  const res = await api.post('/dropboxes', payload)
  return res.data.data
}

export async function updateDropbox(id: number, payload: Partial<CreateDropboxPayload>): Promise<Dropbox> {
  const res = await api.patch(`/dropboxes/${id}`, payload)
  return res.data.data
}

export async function deactivateDropbox(id: number): Promise<{ id: number; is_active: boolean }> {
  const res = await api.delete(`/dropboxes/${id}`)
  return res.data.data
}
