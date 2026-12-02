import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import Navbar from '../components/Navbar'
import SimulatedCourierTracker from '../components/SimulatedCourierTracker'
import {
  fetchReturns,
  collectReturnFromDropbox,
  receiveReturnAtBranch,
  completeReturnInspection,
  directDeskReturn,
  ReturnTransaction,
} from '../api/returns'
import { fetchDeliveries, Delivery } from '../api/deliveries'
import { fetchFines, waiveFine, Fine } from '../api/fines'
import { fetchIssues, Issue } from '../api/issues'
import {
  fetchSummaryMetrics,
  fetchFinancialReport,
  fetchOverdueReport,
  SummaryMetrics,
  FinancialReportData,
  OverdueItem,
} from '../api/reports'
import { fetchCategories, createCategory, Category } from '../api/categories'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Badge } from '../components/ui/Badge'
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '../components/ui/Table'
import {
  Inbox,
  Search,
  Truck,
  CircleDollarSign,
  AlertCircle,
  CheckCircle2,
  RotateCw,
} from 'lucide-react'

type TabType = 'dropboxes' | 'couriers' | 'desk-returns' | 'fines' | 'reports' | 'categories'

export default function LibrarianDashboardPage() {
  const { user } = useAuth()

  const [activeTab, setActiveTab] = useState<TabType>('dropboxes')
  const [returns, setReturns] = useState<ReturnTransaction[]>([])
  const [deliveries, setDeliveries] = useState<Delivery[]>([])
  const [fines, setFines] = useState<Fine[]>([])
  const [issues, setIssues] = useState<Issue[]>([])
  const [loading, setLoading] = useState(true)

  const [reportMetrics, setReportMetrics] = useState<SummaryMetrics | null>(null)
  const [financialReport, setFinancialReport] = useState<FinancialReportData | null>(null)
  const [overdueReport, setOverdueReport] = useState<{ overdueCount: number; items: OverdueItem[] } | null>(null)
  const [loadingReports, setLoadingReports] = useState(false)

  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)

  const [deskIssueId, setDeskIssueId] = useState('')
  const [deskCondition, setDeskCondition] = useState<'NEW' | 'GOOD' | 'FAIR' | 'POOR' | 'DAMAGED'>('GOOD')

  const [categories, setCategories] = useState<Category[]>([])
  const [catName, setCatName] = useState('')
  const [catDescription, setCatDescription] = useState('')
  const [catError, setCatError] = useState<string | null>(null)
  const [catSuccess, setCatSuccess] = useState<string | null>(null)
  const [catLoading, setCatLoading] = useState(false)

  const loadReports = useCallback(async () => {
    setLoadingReports(true)
    try {
      const [metrics, fin, ov] = await Promise.all([
        fetchSummaryMetrics(),
        fetchFinancialReport(),
        fetchOverdueReport(),
      ])
      setReportMetrics(metrics)
      setFinancialReport(fin)
      setOverdueReport(ov)
    } catch (err) {
      console.error('Failed to load analytical reports:', err)
    } finally {
      setLoadingReports(false)
    }
  }, [])

  const loadData = useCallback(async () => {
    try {
      const [retRes, delRes, finesRes, issuesRes] = await Promise.all([
        fetchReturns({ limit: 50 }),
        fetchDeliveries({ limit: 50 }),
        fetchFines({ limit: 50 }),
        fetchIssues({ status: 'ACTIVE', limit: 50 }),
      ])
      setReturns(retRes.items || [])
      setDeliveries(delRes.items || [])
      setFines(finesRes.items || [])
      setIssues(issuesRes.items || [])
    } catch (err: any) {
      console.error('Failed to load librarian operations data:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  const loadCategories = useCallback(async () => {
    setCatLoading(true)
    try {
      const items = await fetchCategories()
      setCategories(items || [])
    } catch {
      setCatError('Failed to load categories.')
    } finally {
      setCatLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    loadCategories()
  }, [loadCategories])

  async function handleCollect(rtId: number) {
    setActionError(null)
    setActionSuccess(null)
    try {
      await collectReturnFromDropbox(rtId)
      setActionSuccess(`Return #${rtId} marked as COLLECTED from dropbox terminal.`)
      loadData()
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Failed to update collect status.')
    }
  }

  async function handleReceive(rtId: number) {
    setActionError(null)
    setActionSuccess(null)
    try {
      await receiveReturnAtBranch(rtId)
      setActionSuccess(`Return #${rtId} logged as RECEIVED_AT_BRANCH. Ready for physical inspection.`)
      loadData()
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Failed to update receive status.')
    }
  }

  async function handleCompleteInspection(rtId: number) {
    setActionError(null)
    setActionSuccess(null)
    try {
      await completeReturnInspection(rtId, 'GOOD', 'Standard staff return check verified')
      setActionSuccess(`Inspection completed. Physical asset restored to available inventory.`)
      loadData()
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Failed to complete physical copy inspection.')
    }
  }

  async function handleDirectReturn(e: React.FormEvent) {
    e.preventDefault()
    setActionError(null)
    setActionSuccess(null)
    try {
      await directDeskReturn(parseInt(deskIssueId, 10), deskCondition)
      setActionSuccess(`Desk return processed for Issue #${deskIssueId}. Copy condition set to ${deskCondition} and restored.`)
      setDeskIssueId('')
      loadData()
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Direct desk return failed.')
    }
  }

  async function handleWaiveFine(fineId: number) {
    const reason = prompt('Enter administrative reason for fine waiver:')
    if (!reason) return
    setActionError(null)
    setActionSuccess(null)
    try {
      await waiveFine(fineId, reason)
      setActionSuccess(`Fine #${fineId} waived successfully. Audit log updated.`)
      loadData()
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Failed to waive fine.')
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault()
    if (!catName.trim()) return
    setCatError(null)
    setCatSuccess(null)
    setCatLoading(true)
    try {
      const created = await createCategory({
        name: catName.trim(),
        description: catDescription.trim() || undefined,
      })
      setCatSuccess(`Category "${created.name}" created.`)
      setCatName('')
      setCatDescription('')
      await loadCategories()
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } }
      setCatError(apiErr.response?.data?.error || 'Failed to create category.')
    } finally {
      setCatLoading(false)
    }
  }

  const awaitingCollectionCount = returns.filter((r) => r.status === 'IN_DROPBOX').length
  const awaitingInspectionCount = returns.filter((r) => r.status === 'RECEIVED_AT_BRANCH' || r.status === 'COLLECTED').length
  const activeDeliveriesCount = deliveries.filter((d) => d.status !== 'DELIVERED' && d.status !== 'CANCELLED').length
  const unpaidFinesTotal = fines.filter((f) => f.status === 'UNPAID').reduce((sum, f) => sum + parseFloat(f.amount || '0'), 0)

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-neutral-100">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-neutral-100">Operations Console</h1>
            <p className="text-xs text-neutral-400 mt-0.5">
              Staff: <span className="text-neutral-200">{user?.fullName || user?.email}</span> &bull; Code: <span className="font-mono text-neutral-300">{user?.employeeCode || 'STAFF-01'}</span> &bull; Branch: {user?.branch?.name || 'Central Branch'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={loadData}
              disabled={loading}
              className="text-xs border-neutral-800"
            >
              <RotateCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
            </Button>
          </div>
        </div>

        {actionError && (
          <div className="mt-4 flex items-center gap-2 rounded-md border border-neutral-800 bg-neutral-900/80 px-4 py-3 text-xs text-neutral-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-neutral-400" />
            <span>{actionError}</span>
          </div>
        )}
        {actionSuccess && (
          <div className="mt-4 flex items-center gap-2 rounded-md border border-neutral-800 bg-neutral-900/80 px-4 py-3 text-xs text-neutral-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-neutral-300" />
            <span>{actionSuccess}</span>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-400 uppercase tracking-wider">In Dropbox</span>
              <Inbox className="h-4 w-4 text-neutral-500" />
            </div>
            <div className="mt-2 text-2xl font-semibold font-mono tracking-tight text-neutral-100">
              {awaitingCollectionCount}
            </div>
            <p className="mt-1 text-[11px] text-neutral-500">Awaiting collection</p>
          </div>

          <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-400 uppercase tracking-wider">Inspection Queue</span>
              <Search className="h-4 w-4 text-neutral-500" />
            </div>
            <div className="mt-2 text-2xl font-semibold font-mono tracking-tight text-neutral-100">
              {awaitingInspectionCount}
            </div>
            <p className="mt-1 text-[11px] text-neutral-500">At branch for check</p>
          </div>

          <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-400 uppercase tracking-wider">Courier Dispatches</span>
              <Truck className="h-4 w-4 text-neutral-500" />
            </div>
            <div className="mt-2 text-2xl font-semibold font-mono tracking-tight text-neutral-100">
              {activeDeliveriesCount}
            </div>
            <p className="mt-1 text-[11px] text-neutral-500">Active parcels</p>
          </div>

          <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-400 uppercase tracking-wider">Uncollected Fines</span>
              <CircleDollarSign className="h-4 w-4 text-neutral-500" />
            </div>
            <div className="mt-2 text-2xl font-semibold font-mono tracking-tight text-neutral-100">
              ₹{unpaidFinesTotal.toFixed(0)}
            </div>
            <p className="mt-1 text-[11px] text-neutral-500">Outstanding ledger balance</p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-1 border-b border-neutral-800 pb-2">
          <Button
            variant={activeTab === 'dropboxes' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab('dropboxes')}
            className="text-xs gap-1.5"
          >
            <span>Dropbox Lifecycle</span>
            <span className="text-[10px] text-neutral-400">({awaitingCollectionCount + awaitingInspectionCount})</span>
          </Button>

          <Button
            variant={activeTab === 'couriers' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab('couriers')}
            className="text-xs gap-1.5"
          >
            <span>Couriers</span>
            <span className="text-[10px] text-neutral-400">({activeDeliveriesCount})</span>
          </Button>

          <Button
            variant={activeTab === 'desk-returns' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab('desk-returns')}
            className="text-xs"
          >
            Desk Check-in & Loans
          </Button>

          <Button
            variant={activeTab === 'fines' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab('fines')}
            className="text-xs gap-1.5"
          >
            <span>Fines & Waivers</span>
            <span className="text-[10px] text-neutral-400">({fines.length})</span>
          </Button>

          <Button
            variant={activeTab === 'reports' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => {
              setActiveTab('reports')
              loadReports()
            }}
            className="text-xs"
          >
            Analytical Reports
          </Button>

          <Button
            variant={activeTab === 'categories' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab('categories')}
            className="text-xs gap-1.5"
          >
            <span>Categories</span>
            <span className="text-[10px] text-neutral-400">({categories.length})</span>
          </Button>
        </div>

        {activeTab === 'dropboxes' && (
          <div className="mt-6 rounded-md border border-neutral-800 bg-[#09090b]">
            <div className="flex items-center justify-between border-b border-neutral-800 p-4">
              <div>
                <h2 className="text-sm font-semibold text-neutral-100">Dropbox Operations Stream</h2>
                <p className="text-xs text-neutral-400">Collect items from terminals &rarr; Log branch arrival &rarr; Complete inspection to restore copy.</p>
              </div>
            </div>

            {loading ? (
              <div className="p-8 text-center text-xs text-neutral-400">Loading returns...</div>
            ) : returns.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-400">No return transactions recorded.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Return #</TableHead>
                    <TableHead>Book & Barcode</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Dropbox Terminal</TableHead>
                    <TableHead>Deposited At</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {returns.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs text-neutral-400">#{r.id}</TableCell>
                      <TableCell className="font-medium text-neutral-100">
                        <div>{r.book_title}</div>
                        <span className="font-mono text-[11px] text-neutral-400">{r.copy_barcode}</span>
                      </TableCell>
                      <TableCell className="text-xs text-neutral-300">{r.customer_name}</TableCell>
                      <TableCell className="text-xs text-neutral-400">{r.dropbox_label || 'Central Terminal'}</TableCell>
                      <TableCell className="font-mono text-xs text-neutral-300">
                        {r.deposited_at ? new Date(r.deposited_at).toLocaleString() : 'Pending deposit'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={r.status === 'RETURN_COMPLETED' ? 'default' : 'secondary'}>
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {r.status === 'IN_DROPBOX' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleCollect(r.id)}
                            className="h-7 text-xs border border-neutral-800"
                          >
                            Collect from Box
                          </Button>
                        )}
                        {r.status === 'COLLECTED' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleReceive(r.id)}
                            className="h-7 text-xs border border-neutral-800"
                          >
                            Log at Branch
                          </Button>
                        )}
                        {r.status === 'RECEIVED_AT_BRANCH' && (
                          <Button
                            variant="default"
                            size="sm"
                            onClick={() => handleCompleteInspection(r.id)}
                            className="h-7 text-xs"
                          >
                            Inspect & Restore
                          </Button>
                        )}
                        {r.status === 'RETURN_COMPLETED' && (
                          <span className="text-xs text-neutral-400">Restored</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        )}

        {activeTab === 'couriers' && (
          <div className="mt-6 rounded-md border border-neutral-800 bg-[#09090b] p-4">
            <div className="border-b border-neutral-800 pb-3 mb-4">
              <h2 className="text-sm font-semibold text-neutral-100">Courier Pipeline</h2>
              <p className="text-xs text-neutral-400">Update parcel dispatch progress and simulate transit events.</p>
            </div>

            {deliveries.length === 0 ? (
              <div className="py-8 text-center text-xs text-neutral-500">
                No active delivery orders pending dispatch.
              </div>
            ) : (
              <div className="space-y-3">
                {deliveries.map((del) => (
                  <SimulatedCourierTracker
                    key={del.id}
                    delivery={del}
                    isLibrarian={true}
                    onStatusChanged={loadData}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'desk-returns' && (
          <div className="mt-6 space-y-6">
            <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
              <h2 className="text-sm font-semibold text-neutral-100">In-Person Desk Check-in</h2>
              <p className="text-xs text-neutral-400 mb-4">Directly restore copies handed back at the front desk counter.</p>

              <form onSubmit={handleDirectReturn} className="flex flex-col sm:flex-row gap-3 items-end">
                <div className="w-full sm:w-64 space-y-1">
                  <label className="text-xs font-medium text-neutral-300">Issue ID *</label>
                  <Input
                    type="number"
                    placeholder="e.g. 1"
                    value={deskIssueId}
                    onChange={(e) => setDeskIssueId(e.target.value)}
                    required
                  />
                </div>

                <div className="w-full sm:w-64 space-y-1">
                  <label className="text-xs font-medium text-neutral-300">Copy Condition</label>
                  <select
                    className="flex h-9 w-full rounded-md border border-neutral-800 bg-[#09090b] px-3 py-1.5 text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                    value={deskCondition}
                    onChange={(e) => setDeskCondition(e.target.value as any)}
                  >
                    <option value="NEW">NEW - Flawless</option>
                    <option value="GOOD">GOOD - Minor Shelf Wear</option>
                    <option value="FAIR">FAIR - Intact Reading Copy</option>
                    <option value="POOR">POOR - Marked / Worn</option>
                    <option value="DAMAGED">DAMAGED - Needs Repair</option>
                  </select>
                </div>

                <Button type="submit" className="h-9 text-xs">
                  Check In & Restore
                </Button>
              </form>
            </div>

            <div className="rounded-md border border-neutral-800 bg-[#09090b]">
              <div className="border-b border-neutral-800 p-4">
                <h3 className="text-sm font-semibold text-neutral-100">Active Circulation Loans ({issues.length})</h3>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Issue #</TableHead>
                    <TableHead>Book Title</TableHead>
                    <TableHead>Barcode</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Issued</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {issues.map((issue) => (
                    <TableRow key={issue.id}>
                      <TableCell className="font-mono text-xs text-neutral-400">#{issue.id}</TableCell>
                      <TableCell className="font-medium text-neutral-100">{issue.book_title}</TableCell>
                      <TableCell className="font-mono text-xs text-neutral-400">{issue.copy_barcode}</TableCell>
                      <TableCell className="text-xs text-neutral-300">
                        {issue.customer_name} ({issue.customer_email})
                      </TableCell>
                      <TableCell className="text-xs text-neutral-400">{new Date(issue.issued_at).toLocaleDateString()}</TableCell>
                      <TableCell className={`text-xs font-mono ${issue.is_overdue ? 'text-neutral-100 font-semibold' : 'text-neutral-400'}`}>
                        {new Date(issue.due_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <Badge variant={issue.is_overdue ? 'default' : 'secondary'}>
                          {issue.is_overdue ? 'Overdue' : 'Active'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {activeTab === 'fines' && (
          <div className="mt-6 rounded-md border border-neutral-800 bg-[#09090b]">
            <div className="border-b border-neutral-800 p-4">
              <h2 className="text-sm font-semibold text-neutral-100">Fines & Staff Waivers</h2>
              <p className="text-xs text-neutral-400">Audit assessed penalties and process discretionary staff waivers.</p>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fine #</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Assessed</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fines.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="font-mono text-xs text-neutral-400">#{f.id}</TableCell>
                    <TableCell className="text-xs text-neutral-200">{f.customer_name}</TableCell>
                    <TableCell className="text-xs text-neutral-400">{f.reason}</TableCell>
                    <TableCell className="text-xs text-neutral-400">{new Date(f.assessed_at).toLocaleDateString()}</TableCell>
                    <TableCell className="font-mono text-xs text-neutral-100">₹{f.amount}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{f.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {f.status === 'UNPAID' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleWaiveFine(f.id)}
                          className="h-7 text-xs border border-neutral-800"
                        >
                          Waive Fine
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {activeTab === 'reports' && (
          <div className="mt-6 space-y-6">
            {loadingReports && !reportMetrics ? (
              <div className="rounded-md border border-neutral-800 p-8 text-center text-xs text-neutral-400">
                Loading database metrics...
              </div>
            ) : (
              <>
                {reportMetrics && (
                  <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
                    <h3 className="text-xs font-medium uppercase tracking-wider text-neutral-400 mb-3">Inventory Distribution</h3>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                      <div>
                        <span className="text-xs text-neutral-500">Catalog Titles</span>
                        <div className="text-xl font-mono font-semibold text-neutral-100">{reportMetrics.inventory.totalBooks}</div>
                      </div>
                      <div>
                        <span className="text-xs text-neutral-500">Total Physical Copies</span>
                        <div className="text-xl font-mono font-semibold text-neutral-100">{reportMetrics.inventory.totalCopies}</div>
                      </div>
                      <div>
                        <span className="text-xs text-neutral-500">Available on Shelf</span>
                        <div className="text-xl font-mono font-semibold text-neutral-100">{reportMetrics.inventory.availableCopies}</div>
                      </div>
                      <div>
                        <span className="text-xs text-neutral-500">In Maintenance</span>
                        <div className="text-xl font-mono font-semibold text-neutral-100">{reportMetrics.inventory.maintenanceCopies}</div>
                      </div>
                    </div>
                  </div>
                )}

                {financialReport && (
                  <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
                    <h3 className="text-xs font-medium uppercase tracking-wider text-neutral-400 mb-3">Financial Performance</h3>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                      <div>
                        <span className="text-xs text-neutral-500">Total Assessed</span>
                        <div className="text-xl font-mono font-semibold text-neutral-100">₹{financialReport.summary.total_assessed}</div>
                      </div>
                      <div>
                        <span className="text-xs text-neutral-500">Collected Revenue</span>
                        <div className="text-xl font-mono font-semibold text-neutral-100">₹{financialReport.summary.total_collected}</div>
                      </div>
                      <div>
                        <span className="text-xs text-neutral-500">Waived by Staff</span>
                        <div className="text-xl font-mono font-semibold text-neutral-100">₹{financialReport.summary.total_waived}</div>
                      </div>
                      <div>
                        <span className="text-xs text-neutral-500">Outstanding Unpaid</span>
                        <div className="text-xl font-mono font-semibold text-neutral-100">₹{financialReport.summary.total_outstanding}</div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-md border border-neutral-800 bg-[#09090b]">
                  <div className="border-b border-neutral-800 p-4">
                    <h3 className="text-sm font-semibold text-neutral-100">
                      Overdue Items ({overdueReport?.overdueCount || 0})
                    </h3>
                  </div>

                  {overdueReport?.items && overdueReport.items.length > 0 ? (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Issue #</TableHead>
                          <TableHead>Book Title</TableHead>
                          <TableHead>Barcode</TableHead>
                          <TableHead>Customer</TableHead>
                          <TableHead>Due Date</TableHead>
                          <TableHead>Days Overdue</TableHead>
                          <TableHead className="text-right">Est. Fine</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {overdueReport.items.map((item) => (
                          <TableRow key={item.issue_id}>
                            <TableCell className="font-mono text-xs text-neutral-400">#{item.issue_id}</TableCell>
                            <TableCell className="font-medium text-neutral-100">{item.book_title}</TableCell>
                            <TableCell className="font-mono text-xs text-neutral-400">{item.copy_barcode}</TableCell>
                            <TableCell className="text-xs text-neutral-300">{item.customer_name}</TableCell>
                            <TableCell className="text-xs text-neutral-400">{new Date(item.due_at).toLocaleDateString()}</TableCell>
                            <TableCell>
                              <Badge variant="outline">{item.overdue_days} days</Badge>
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs text-neutral-200">₹{item.estimated_fine}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : (
                    <div className="p-8 text-center text-xs text-neutral-500">
                      Zero loans currently overdue.
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'categories' && (
          <div className="mt-6 space-y-6">
            <div className="rounded-md border border-neutral-800 bg-neutral-950 p-4">
              <h2 className="text-sm font-semibold text-neutral-100">Create Category</h2>
              <p className="text-xs text-neutral-400 mb-4">Add a new catalogue category for book classification.</p>

              {catError && (
                <div className="mb-4 flex items-center gap-2 rounded-md border border-neutral-800 bg-neutral-900/80 px-3 py-2 text-xs font-mono text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>{catError}</span>
                </div>
              )}

              {catSuccess && (
                <div className="mb-4 flex items-center gap-2 rounded-md border border-neutral-800 bg-neutral-900/80 px-3 py-2 text-xs font-mono text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{catSuccess}</span>
                </div>
              )}

              <form onSubmit={handleCreateCategory} className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor="cat-name" className="text-xs font-medium text-neutral-300">
                    Name *
                  </label>
                  <Input
                    id="cat-name"
                    type="text"
                    placeholder="e.g. Distributed Systems"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    required
                    className="text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="cat-description" className="text-xs font-medium text-neutral-300">
                    Description
                  </label>
                  <textarea
                    id="cat-description"
                    rows={3}
                    placeholder="Optional category description..."
                    value={catDescription}
                    onChange={(e) => setCatDescription(e.target.value)}
                    className="flex w-full rounded-md border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs font-mono text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                  />
                </div>

                <Button type="submit" size="sm" disabled={catLoading} className="text-xs">
                  {catLoading ? 'Saving...' : 'Add Category'}
                </Button>
              </form>
            </div>

            <div className="rounded-md border border-neutral-800 bg-neutral-950">
              <div className="border-b border-neutral-800 p-4">
                <h3 className="text-sm font-semibold text-neutral-100">Existing Categories ({categories.length})</h3>
              </div>

              {catLoading && categories.length === 0 ? (
                <div className="p-8 text-center text-xs font-mono text-neutral-400">Loading categories...</div>
              ) : categories.length === 0 ? (
                <div className="p-8 text-center text-xs font-mono text-neutral-500">No categories found.</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs font-mono">Name</TableHead>
                      <TableHead className="text-xs font-mono">Description</TableHead>
                      <TableHead className="text-xs font-mono text-right">Books</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {categories.map((cat) => (
                      <TableRow key={cat.id}>
                        <TableCell className="text-xs font-mono font-medium text-neutral-100">{cat.name}</TableCell>
                        <TableCell className="text-xs font-mono text-neutral-400">
                          {cat.description || '—'}
                        </TableCell>
                        <TableCell className="text-xs font-mono tabular-nums text-right text-neutral-300">
                          {cat.book_count ?? 0}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
