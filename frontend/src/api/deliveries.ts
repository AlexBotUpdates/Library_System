import api from './axios'

export interface Delivery {
  id: number
  issue_id: number
  customer_id: number
  customer_name?: string
  customer_phone?: string
  delivery_street?: string
  delivery_city?: string
  delivery_state?: string
  delivery_postal_code?: string
  book_title: string
  copy_barcode: string
  branch_id: number
  branch_name: string
  status: 'PENDING' | 'PREPARING' | 'DISPATCHED' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED'
  notes?: string | null
  estimated_at?: string | null
  dispatched_at?: string | null
  delivered_at?: string | null
  cancelled_at?: string | null
  created_at: string
  updated_at: string
  integration_mode?: string
}

export interface CreateDeliveryPayload {
  issueId: number
  branchId?: number
  notes?: string
  estimatedAt?: string
}

export async function fetchDeliveries(params: {
  status?: string
  branchId?: number
  customerId?: number
  limit?: number
  offset?: number
} = {}): Promise<{
  items: Delivery[]
  pagination: any
}> {
  const res = await api.get('/deliveries', { params })
  return res.data.data
}

export async function fetchDeliveryById(id: number): Promise<Delivery> {
  const res = await api.get(`/deliveries/${id}`)
  return res.data.data
}

export async function requestDelivery(payload: CreateDeliveryPayload): Promise<Delivery> {
  const res = await api.post('/deliveries', payload)
  return res.data.data
}

export async function updateDeliveryStatus(
  id: number,
  status: 'PENDING' | 'PREPARING' | 'DISPATCHED' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED',
  notes?: string
): Promise<Delivery> {
  const res = await api.patch(`/deliveries/${id}/status`, { status, notes })
  return res.data.data
}
