import api from './axios'

export interface Fine {
  id: number
  issue_id: number
  customer_id: number
  customer_name?: string
  book_title?: string
  copy_barcode?: string
  amount: string
  currency: string
  reason: string
  status: 'UNPAID' | 'PAID' | 'WAIVED'
  assessed_at: string
  updated_at: string
  payment_id?: number | null
  payment_method?: string | null
  payment_date?: string | null
  payment_reference?: string | null
  days_overdue?: number
  deposit_amount?: string | number
}

export interface Payment {
  id: number
  fine_id: number
  customer_id: number
  customer_name?: string
  amount: string
  currency: string
  method: 'CASH' | 'UPI' | 'CARD' | 'SIMULATED'
  reference?: string | null
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED'
  paid_at: string
  created_at: string
}

export interface CustomerFinancialSummary {
  customerId: number
  totalAssessed: string
  totalUnpaid: string
  totalPaid: string
  totalWaived: string
  unpaidCount: number
  currency: string
  isBlockedFromBorrowing: boolean
}

export async function fetchFines(params: {
  status?: string
  customerId?: number
  limit?: number
  offset?: number
} = {}): Promise<{
  items: Fine[]
  pagination: any
}> {
  const res = await api.get('/fines', { params })
  return res.data.data
}

export async function fetchFinancialSummary(): Promise<CustomerFinancialSummary> {
  const res = await api.get('/fines/summary')
  return res.data.data
}

export async function payFine(
  fineId: number,
  payload: {
    amount?: number
    method?: 'CASH' | 'UPI' | 'CARD' | 'SIMULATED'
    reference?: string
  } = {}
): Promise<{
  success: boolean
  settledFine: Fine
  paymentTransaction: Payment
  gatewaySimulation: any
}> {
  const res = await api.post(`/fines/${fineId}/pay`, payload)
  return res.data.data
}

export async function payAllFines(payload: {
  method?: 'CASH' | 'UPI' | 'CARD' | 'SIMULATED'
  reference?: string
} = {}): Promise<{
  success: boolean
  finesSettledCount: number
  totalAmountSettled: string
  currency: string
  payments: Payment[]
}> {
  const res = await api.post('/fines/pay-all', payload)
  return res.data.data
}

export async function waiveFine(fineId: number, reason: string): Promise<Fine> {
  const res = await api.post(`/fines/${fineId}/waive`, { reason })
  return res.data.data
}

export async function fetchPayments(params: {
  limit?: number
  offset?: number
} = {}): Promise<{
  items: Payment[]
  pagination: any
}> {
  const res = await api.get('/payments', { params })
  return res.data.data
}

export interface SimulateConfirmPayload {
  fineId: number
  method: 'SIMULATED_UPI' | 'SIMULATED_CARD'
  reference?: string
}

export interface SimulateConfirmResult {
  payment: Record<string, unknown>
  fine: { id: number; status: string; amount: string }
  receipt: { id: number; amount: string; method: string; timestamp: string }
}

export async function simulateConfirmPayment(
  payload: SimulateConfirmPayload
): Promise<SimulateConfirmResult> {
  const res = await api.post('/payments/simulate-confirm', payload)
  return res.data.data
}
