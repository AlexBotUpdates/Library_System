import api from './axios'

export interface ReturnTransaction {
  id: number
  issue_id: number
  dropbox_id?: number | null
  dropbox_label?: string | null
  customer_id: number
  customer_name?: string
  book_title?: string
  copy_barcode?: string
  status:
    | 'RETURN_REQUESTED'
    | 'DROPBOX_SELECTED'
    | 'AWAITING_DEPOSIT'
    | 'IN_DROPBOX'
    | 'COLLECTED'
    | 'RECEIVED_AT_BRANCH'
    | 'RETURN_COMPLETED'
    | 'CANCELLED'
  code_expires_at?: string
  initiated_at: string
  deposited_at?: string | null
  collected_at?: string | null
  received_at?: string | null
  completed_at?: string | null
  cancelled_at?: string | null
  created_at: string
  updated_at: string
}

export interface InitiateReturnResponse {
  returnTransaction: ReturnTransaction
  returnCode: string
  expiresAt: string
  instruction: string
}

export interface VerifyDepositResponse {
  success: boolean
  message: string
  depositedAt: string
  returnTransaction: ReturnTransaction
  fine?: {
    id: number
    amount: string
    reason: string
  } | null
}

export async function initiateReturn(issueId: number, dropboxId?: number): Promise<InitiateReturnResponse> {
  const res = await api.post('/returns', { issueId, dropboxId })
  return res.data.data
}

export async function verifyDropboxDeposit(returnCode: string, dropboxId?: number): Promise<VerifyDepositResponse> {
  const res = await api.post('/returns/verify-deposit', { returnCode, dropboxId })
  return res.data.data
}

export async function collectReturnFromDropbox(id: number): Promise<ReturnTransaction> {
  const res = await api.patch(`/returns/${id}/collect`)
  return res.data.data
}

export async function receiveReturnAtBranch(id: number): Promise<ReturnTransaction> {
  const res = await api.patch(`/returns/${id}/receive`)
  return res.data.data
}

export async function completeReturnInspection(
  id: number,
  copyCondition: 'NEW' | 'GOOD' | 'FAIR' | 'POOR' | 'DAMAGED' = 'GOOD',
  conditionNotes?: string
): Promise<{
  returnTransaction: ReturnTransaction
  fine?: any
  copyStatus: string
  copyCondition: string
}> {
  const res = await api.post(`/returns/${id}/complete`, { copyCondition, conditionNotes })
  return res.data.data
}

export async function directDeskReturn(
  issueId: number,
  copyCondition: 'NEW' | 'GOOD' | 'FAIR' | 'POOR' | 'DAMAGED' = 'GOOD'
): Promise<{
  issueId: number
  status: string
  returnedAt: string
  fine?: any
}> {
  const res = await api.post('/returns/direct', { issueId, copyCondition })
  return res.data.data
}

export async function fetchReturns(params: {
  status?: string
  customerId?: number
  limit?: number
  offset?: number
} = {}): Promise<{
  items: ReturnTransaction[]
  pagination: any
}> {
  const res = await api.get('/returns', { params })
  return res.data.data
}
