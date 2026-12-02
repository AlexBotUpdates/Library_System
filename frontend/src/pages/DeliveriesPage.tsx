import { useState, useEffect, useCallback } from 'react'
import Navbar from '../components/Navbar'
import { fetchDeliveries, requestDelivery, Delivery } from '../api/deliveries'
import { fetchIssues, Issue } from '../api/issues'
import { fetchReturns } from '../api/returns'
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
import { Truck, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react'

export default function DeliveriesPage() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([])
  const [activeIssues, setActiveIssues] = useState<Issue[]>([])
  const [selectedIssueId, setSelectedIssueId] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [delRes, issRes, retRes] = await Promise.all([
        fetchDeliveries({ limit: 100 }),
        fetchIssues({ limit: 100 }),
        fetchReturns({ limit: 100 }),
      ])
      const delItems = delRes.items || []
      setDeliveries(delItems)
      const dispatchedIds = new Set(
        delItems.filter((d) => d.status !== 'CANCELLED').map((d) => d.issue_id)
      )
      const activeReturnIds = new Set(
        (retRes.items || [])
          .filter((r) => r.status !== 'RETURN_COMPLETED' && r.status !== 'CANCELLED')
          .map((r) => r.issue_id)
      )
      const eligible = (issRes.items || []).filter(
        (i) =>
          (i.status === 'ACTIVE' || i.status === 'OVERDUE') &&
          !dispatchedIds.has(i.id) &&
          !activeReturnIds.has(i.id)
      )
      setActiveIssues(eligible)
      setSelectedIssueId(eligible.length > 0 ? String(eligible[0].id) : '')
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load courier deliveries.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleRequestCourier() {
    if (!selectedIssueId) return
    setError(null)
    setSuccess(null)
    setSubmitting(true)
    try {
      await requestDelivery({ issueId: Number(selectedIssueId) })
      setSuccess('Courier dispatch scheduled for your selected loan.')
      await loadData()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to schedule courier delivery.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-neutral-100">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-neutral-100">
              Courier Deliveries
            </h1>
            <p className="text-xs text-neutral-400 mt-1">
              Track book dispatches and request courier pickup or delivery for active loans.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={loadData} className="text-xs gap-1.5 self-start sm:self-auto">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-md border border-rose-900/60 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-md border border-neutral-800 bg-neutral-900 px-4 py-3 text-xs text-neutral-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <span>{success}</span>
          </div>
        )}

        <div className="mt-6 rounded-md border border-neutral-800 bg-[#09090b] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-neutral-100">Request Courier Dispatch</h2>
            <p className="text-xs text-neutral-400">
              Schedule doorstep delivery for an active loan without an existing dispatch.
            </p>
          </div>
          {activeIssues.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select loan for courier dispatch"
                className="h-8 rounded-md border border-neutral-800 bg-[#09090b] px-3 text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                value={selectedIssueId}
                onChange={(e) => setSelectedIssueId(e.target.value)}
              >
                {activeIssues.map((i) => (
                  <option key={i.id} value={String(i.id)}>
                    {i.book_title} ({i.copy_barcode})
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                disabled={submitting || !selectedIssueId}
                onClick={handleRequestCourier}
                className="text-xs"
              >
                {submitting ? 'Scheduling...' : 'Request Courier'}
              </Button>
            </div>
          ) : (
            <span className="font-mono text-xs text-neutral-500">All active loans dispatched or none active</span>
          )}
        </div>

        <div className="mt-6 rounded-md border border-neutral-800 bg-[#09090b]">
          {loading ? (
            <div className="p-8 text-center text-xs font-mono text-neutral-400">Loading deliveries...</div>
          ) : deliveries.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Truck className="h-5 w-5 text-neutral-500 mx-auto" aria-hidden="true" />
              <p className="text-xs text-neutral-400">No courier deliveries scheduled yet.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tracking Ref</TableHead>
                  <TableHead>Book Title</TableHead>
                  <TableHead>Destination Address</TableHead>
                  <TableHead>Dispatch Date</TableHead>
                  <TableHead>Delivered</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deliveries.map((del) => {
                  const addressParts = [
                    del.delivery_street,
                    del.delivery_city,
                    del.delivery_state,
                    del.delivery_postal_code,
                  ].filter(Boolean)
                  return (
                    <TableRow key={del.id}>
                      <TableCell className="font-mono text-xs text-neutral-300 tabular-nums">
                        #DEL-{del.id}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-neutral-100">{del.book_title}</div>
                        <span className="font-mono text-[11px] text-neutral-400">{del.copy_barcode}</span>
                      </TableCell>
                      <TableCell className="text-xs text-neutral-300">
                        {addressParts.length > 0 ? addressParts.join(', ') : del.branch_name}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-neutral-400 tabular-nums">
                        {del.dispatched_at
                          ? new Date(del.dispatched_at).toLocaleDateString('en-IN')
                          : new Date(del.created_at).toLocaleDateString('en-IN')}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-neutral-400 tabular-nums">
                        {del.delivered_at ? new Date(del.delivered_at).toLocaleDateString('en-IN') : '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={del.status === 'DELIVERED' ? 'secondary' : 'outline'}>
                          {del.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </main>
    </div>
  )
}
