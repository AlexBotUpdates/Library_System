import api from './axios'

export interface SummaryMetrics {
  inventory: {
    totalBooks: number
    totalCopies: number
    availableCopies: number
    issuedCopies: number
    maintenanceCopies: number
  }
  operations: {
    activeIssues: number
    overdueIssues: number
    pendingReturns: number
    totalActiveCustomers: number
    activeDropboxes: number
    activeBranches: number
  }
  financials: {
    totalUnpaidFines: string
    totalRevenueCollected: string
    dailyFineRateInr: string
  }
  generatedAt: string
}

export interface OverdueItem {
  issue_id: number
  customer_id: number
  customer_name: string
  customer_email: string
  customer_phone: string
  book_title: string
  copy_barcode: string
  branch_name: string
  issued_at: string
  due_at: string
  overdue_days: number
  estimated_fine: string
}

export interface FinancialReportData {
  summary: {
    total_assessed: string
    total_collected: string
    total_waived: string
    total_outstanding: string
  }
  paymentMethodsBreakdown: Array<{
    method: string
    count: number
    total_amount: string
  }>
  generatedAt: string
}

export interface BranchCountItem {
  branch_id: number
  branch_name: string
  city: string
  total_copies: number
  available_copies: number
  total_dropboxes: number
  active_issues: number
}

export async function fetchSummaryMetrics(): Promise<SummaryMetrics> {
  const res = await api.get('/reports/summary')
  return res.data.data
}

export async function fetchOverdueReport(): Promise<{ overdueCount: number; items: OverdueItem[] }> {
  const res = await api.get('/reports/overdue')
  return res.data.data
}

export async function fetchFinancialReport(): Promise<FinancialReportData> {
  const res = await api.get('/reports/financials')
  return res.data.data
}

export async function fetchBranchCounts(): Promise<{ branches: BranchCountItem[] }> {
  const res = await api.get('/reports/branches')
  return res.data.data
}
