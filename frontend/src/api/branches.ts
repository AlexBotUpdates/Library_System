import api from './axios'

export interface BranchAddress {
  id: number
  street: string
  city: string
  state: string
  postalCode: string
  country: string
}

export interface LibraryBranch {
  id: number
  name: string
  phone?: string | null
  email?: string | null
  lat?: number | null
  lng?: number | null
  is_active: boolean
  address: BranchAddress
  distance_km?: number | null
  active_dropboxes?: number
  total_copies?: number
  available_copies?: number
  dropboxes?: Array<{
    id: number
    label: string
    lat?: number | null
    lng?: number | null
    is_active: boolean
  }>
  created_at: string
  updated_at: string
}

export interface BranchListParams {
  lat?: number
  lng?: number
  radiusKm?: number
  search?: string
  city?: string
  isActive?: boolean | string
  limit?: number
  offset?: number
}

export interface CreateBranchPayload {
  name: string
  phone?: string | null
  email?: string | null
  lat?: number | null
  lng?: number | null
  street: string
  city: string
  state: string
  postalCode: string
  country?: string
}

export async function fetchBranches(params: BranchListParams = {}): Promise<{
  items: LibraryBranch[]
  userLocation?: { lat: number; lng: number } | null
  pagination: any
}> {
  const res = await api.get('/branches', { params })
  return res.data.data
}

export async function fetchBranchById(id: number, coords?: { lat?: number; lng?: number }): Promise<LibraryBranch> {
  const res = await api.get(`/branches/${id}`, { params: coords })
  return res.data.data
}

export async function createBranch(payload: CreateBranchPayload): Promise<LibraryBranch> {
  const res = await api.post('/branches', payload)
  return res.data.data
}

export async function updateBranch(id: number, payload: Partial<CreateBranchPayload>): Promise<LibraryBranch> {
  const res = await api.patch(`/branches/${id}`, payload)
  return res.data.data
}

export async function deactivateBranch(id: number): Promise<{ id: number; is_active: boolean }> {
  const res = await api.delete(`/branches/${id}`)
  return res.data.data
}
