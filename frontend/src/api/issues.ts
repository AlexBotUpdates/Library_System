import api from './axios'

export interface Issue {
  id: number
  customer_id: number
  customer_name?: string
  customer_email?: string
  customer_phone?: string
  copy_id: number
  copy_barcode: string
  copy_condition: string
  book_id: number
  book_title: string
  book_isbn?: string
  book_language?: string
  book_cover_url?: string
  branch_id: number
  branch_name: string
  issued_at: string
  due_at: string
  returned_at?: string | null
  status: 'ACTIVE' | 'RETURNED' | 'OVERDUE' | 'CANCELLED'
  is_overdue: boolean
  accrued_fine: string
  overdue_days: number
  created_at: string
  updated_at: string
  return_transactions?: Array<{
    id: number
    status: string
    dropboxId?: number
    initiatedAt: string
    depositedAt?: string
    completedAt?: string
  }>
  fines?: Array<{
    id: number
    amount: string
    status: string
    reason: string
    assessedAt?: string
  }>
}

export interface BorrowPayload {
  bookId?: number
  copyId?: number
  branchId?: number
  customerId?: number
  days?: number
}

export interface IssueListParams {
  customerId?: number
  status?: string
  bookId?: number
  branchId?: number
  isOverdue?: boolean | string
  limit?: number
  offset?: number
}

export async function borrowBook(payload: BorrowPayload): Promise<Issue> {
  const res = await api.post('/issues', payload)
  return res.data.data
}

export async function renewIssue(issueId: number, extensionDays: number = 14): Promise<Issue> {
  const res = await api.post(`/issues/${issueId}/renew`, { extensionDays })
  return res.data.data
}

export async function fetchIssues(params: IssueListParams = {}): Promise<{
  items: Issue[]
  pagination: { total: number; limit: number; offset: number; page: number; totalPages: number }
}> {
  const res = await api.get('/issues', { params })
  return res.data.data
}

export async function fetchIssueById(id: number): Promise<Issue> {
  const res = await api.get(`/issues/${id}`)
  return res.data.data
}
