import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import Navbar from '../components/Navbar'
import DropboxReturnModal from '../components/DropboxReturnModal'
import CheckoutModal from '../components/CheckoutModal'
import SimulatedDropboxTerminal from '../components/SimulatedDropboxTerminal'
import SimulatedCourierTracker from '../components/SimulatedCourierTracker'
import { fetchIssues, renewIssue, Issue } from '../api/issues'
import { fetchFines, payAllFines, Fine } from '../api/fines'
import { fetchDeliveries, requestDelivery, Delivery } from '../api/deliveries'
import { Button } from '../components/ui/Button'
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
  BookOpen,
  Clock,
  CircleDollarSign,
  Truck,
  CheckCircle2,
  AlertCircle,
  RotateCw,
  CornerDownRight,
  Send,
} from 'lucide-react'

export default function DashboardPage() {
  const { user } = useAuth()

  const [issues, setIssues] = useState<Issue[]>([])
  const [fines, setFines] = useState<Fine[]>([])
  const [deliveries, setDeliveries] = useState<Delivery[]>([])
  const [loading, setLoading] = useState(true)

  const [returnModalIssue, setReturnModalIssue] = useState<Issue | null>(null)
  const [checkoutFine, setCheckoutFine] = useState<Fine | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)

  const loadDashboardData = useCallback(async () => {
    try {
      const [issuesRes, finesRes, delRes] = await Promise.all([
        fetchIssues({ limit: 50 }),
        fetchFines({ status: 'UNPAID' }),
        fetchDeliveries({ limit: 20 }),
      ])
      setIssues(issuesRes.items || [])
      setFines(finesRes.items || [])
      setDeliveries(delRes.items || [])
    } catch (err: any) {
      console.error('Failed to load customer dashboard data:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboardData()
  }, [loadDashboardData])

  async function handleRenew(issueId: number) {
    setActionError(null)
    setActionSuccess(null)
    try {
      const updated = await renewIssue(issueId, 14)
      setActionSuccess(`Renewed "${updated.book_title}". New due date: ${new Date(updated.due_at).toLocaleDateString()}`)
      loadDashboardData()
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Failed to renew book.')
    }
  }

  async function handleRequestDelivery(issueId: number) {
    setActionError(null)
    setActionSuccess(null)
    try {
      await requestDelivery({ issueId, notes: 'Customer requested courier delivery' })
      setActionSuccess('Courier delivery request logged successfully.')
      loadDashboardData()
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Failed to request courier delivery.')
    }
  }

  async function handlePayAllFines() {
    if (!window.confirm(`Confirm atomic settlement of all ${fines.length} outstanding fines totaling ₹${totalFinesDue.toFixed(2)}?`)) {
      return
    }
    setActionError(null)
    setActionSuccess(null)
    try {
      const res = await payAllFines({ method: 'SIMULATED' })
      setActionSuccess(`Batch payment confirmed: ${res.finesSettledCount} fines settled (Total: ₹${res.totalAmountSettled}).`)
      loadDashboardData()
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Failed to settle all fines.')
    }
  }

  const activeIssues = issues.filter((i) => i.status === 'ACTIVE' || i.status === 'OVERDUE')
  const overdueCount = activeIssues.filter((i) => i.is_overdue).length
  const totalFinesDue = fines.reduce((acc, f) => acc + parseFloat(f.amount || '0'), 0)
  const activeDeliveryIssueIds = new Set(
    deliveries
      .filter((d) => d.status !== 'CANCELLED' && d.status !== 'DELIVERED')
      .map((d) => d.issue_id)
  )

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-neutral-100">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-neutral-100">Customer Dashboard</h1>
            <p className="text-xs text-neutral-400 mt-0.5">
              Signed in as <span className="text-neutral-200">{user?.fullName || user?.email}</span> &bull; Customer ID: #{user?.customerId || 'N/A'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-neutral-800 text-neutral-300">
              Active Member
            </Badge>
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
              <span className="text-xs font-medium text-neutral-400 uppercase tracking-wider">Active Loans</span>
              <BookOpen className="h-4 w-4 text-neutral-500" />
            </div>
            <div className="mt-2 text-2xl font-semibold font-mono tracking-tight text-neutral-100">
              {activeIssues.length}
            </div>
            <p className="mt-1 text-[11px] text-neutral-500">Currently borrowed books</p>
          </div>

          <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-400 uppercase tracking-wider">Overdue</span>
              <Clock className="h-4 w-4 text-neutral-500" />
            </div>
            <div className={`mt-2 text-2xl font-semibold font-mono tracking-tight ${overdueCount > 0 ? 'text-neutral-100 font-bold' : 'text-neutral-100'}`}>
              {overdueCount}
            </div>
            <p className="mt-1 text-[11px] text-neutral-500">Items past due date</p>
          </div>

          <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-400 uppercase tracking-wider">Outstanding Fines</span>
              <CircleDollarSign className="h-4 w-4 text-neutral-500" />
            </div>
            <div className="mt-2 text-2xl font-semibold font-mono tracking-tight text-neutral-100">
              ₹{totalFinesDue.toFixed(2)}
            </div>
            <p className="mt-1 text-[11px] text-neutral-500">{fines.length} pending assessment{fines.length !== 1 ? 's' : ''}</p>
          </div>

          <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-400 uppercase tracking-wider">Deliveries</span>
              <Truck className="h-4 w-4 text-neutral-500" />
            </div>
            <div className="mt-2 text-2xl font-semibold font-mono tracking-tight text-neutral-100">
              {deliveries.length}
            </div>
            <p className="mt-1 text-[11px] text-neutral-500">Active courier parcels</p>
          </div>
        </div>

        <div className="mt-8 rounded-md border border-neutral-800 bg-[#09090b]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-800 p-4">
            <div>
              <h2 className="text-sm font-semibold text-neutral-100">Current Borrowings</h2>
              <p className="text-xs text-neutral-400">Review due dates, initiate drop-off returns, or request courier dispatch.</p>
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-neutral-400">Loading borrowings...</div>
          ) : activeIssues.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-400">
              No active borrowings found. Browse the catalogue to borrow books.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Book Title</TableHead>
                  <TableHead>Barcode</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Borrowed</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeIssues.map((issue) => (
                  <TableRow key={issue.id}>
                    <TableCell className="font-medium text-neutral-100">
                      <div>{issue.book_title}</div>
                      {issue.accrued_fine && parseFloat(issue.accrued_fine) > 0 && (
                        <span className="text-[11px] text-neutral-400">
                          Accrued late fine: ₹{issue.accrued_fine} ({issue.overdue_days}d)
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-neutral-400">{issue.copy_barcode}</TableCell>
                    <TableCell className="text-xs text-neutral-300">{issue.branch_name}</TableCell>
                    <TableCell className="text-xs text-neutral-400">{new Date(issue.issued_at).toLocaleDateString()}</TableCell>
                    <TableCell className={`text-xs font-mono ${issue.is_overdue ? 'text-neutral-100 font-semibold' : 'text-neutral-400'}`}>
                      {new Date(issue.due_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <Badge variant={issue.is_overdue ? 'default' : 'secondary'}>
                        {issue.is_overdue ? 'Overdue' : 'Active'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRenew(issue.id)}
                          className="h-7 text-xs border-neutral-800"
                        >
                          <RotateCw className="h-3 w-3" />
                          <span>Renew</span>
                        </Button>
                        {activeDeliveryIssueIds.has(issue.id) ? (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled
                            className="h-7 text-xs border-neutral-800 text-neutral-400"
                          >
                            In Courier
                          </Button>
                        ) : (
                          <Button
                            variant="default"
                            size="sm"
                            onClick={() => setReturnModalIssue(issue)}
                            className="h-7 text-xs"
                          >
                            <CornerDownRight className="h-3 w-3" />
                            <span>Return</span>
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={activeDeliveryIssueIds.has(issue.id)}
                          onClick={() => handleRequestDelivery(issue.id)}
                          className="h-7 text-xs"
                        >
                          <Send className="h-3 w-3" />
                          <span>Courier</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <SimulatedDropboxTerminal onDepositVerified={loadDashboardData} />
          </div>

          <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-4">
              <div>
                <h3 className="text-sm font-semibold text-neutral-100">Active Courier Deliveries</h3>
                <p className="text-xs text-neutral-400">Live parcel state telemetry</p>
              </div>
              <Badge variant="outline" className="text-[10px]">
                Courier API
              </Badge>
            </div>

            {deliveries.length === 0 ? (
              <div className="py-8 text-center text-xs text-neutral-500">
                No active courier deliveries in transit.
              </div>
            ) : (
              <div className="space-y-3">
                {deliveries.map((del) => (
                  <SimulatedCourierTracker
                    key={del.id}
                    delivery={del}
                    isLibrarian={false}
                    onStatusChanged={loadDashboardData}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {fines.length > 0 && (
          <div className="mt-8 rounded-md border border-neutral-800 bg-[#09090b]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 p-4">
              <div>
                <h3 className="text-sm font-semibold text-neutral-100">Outstanding Fines ({fines.length})</h3>
                <p className="text-xs text-neutral-400">
                  Total Balance: <span className="font-mono font-medium text-neutral-200">₹{totalFinesDue.toFixed(2)}</span>
                </p>
              </div>
              <Button
                size="sm"
                onClick={handlePayAllFines}
                className="text-xs"
              >
                Settle All (₹{totalFinesDue.toFixed(2)})
              </Button>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Assessed</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fines.map((fine) => (
                  <TableRow key={fine.id}>
                    <TableCell className="font-medium text-neutral-200">
                      {fine.book_title || `Issue #${fine.issue_id}`}
                    </TableCell>
                    <TableCell className="text-xs text-neutral-400">{fine.reason}</TableCell>
                    <TableCell className="text-xs text-neutral-400">{new Date(fine.assessed_at).toLocaleDateString()}</TableCell>
                    <TableCell className="font-mono text-xs text-neutral-100">₹{fine.amount}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{fine.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setCheckoutFine(fine)}
                        className="h-7 text-xs border border-neutral-800"
                      >
                        Pay ₹{fine.amount}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </main>

      {returnModalIssue && (
        <DropboxReturnModal
          issueId={returnModalIssue.id}
          bookTitle={returnModalIssue.book_title}
          onClose={() => setReturnModalIssue(null)}
          onSuccess={loadDashboardData}
        />
      )}

      {checkoutFine && (
        <CheckoutModal
          fine={checkoutFine}
          onClose={() => {
            setCheckoutFine(null)
            loadDashboardData()
          }}
        />
      )}
    </div>
  )
}
