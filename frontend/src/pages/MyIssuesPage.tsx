import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import DropboxReturnModal from '../components/DropboxReturnModal'
import { fetchIssues, renewIssue, Issue } from '../api/issues'
import { fetchDeliveries } from '../api/deliveries'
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
import { BookOpen, RotateCw, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react'

type FilterTab = 'ALL' | 'ACTIVE' | 'OVERDUE' | 'RETURNED'

export default function MyIssuesPage() {
  const [issues, setIssues] = useState<Issue[]>([])
  const [activeDeliveryIssueIds, setActiveDeliveryIssueIds] = useState<Set<number>>(new Set())
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<FilterTab>('ALL')
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const [renewingId, setRenewingId] = useState<number | null>(null)
  const [returnModalIssue, setReturnModalIssue] = useState<Issue | null>(null)

  const loadIssues = useCallback(async () => {
    setLoading(true)
    setActionError(null)
    try {
      const [res, delRes] = await Promise.all([
        fetchIssues({ limit: 100 }),
        fetchDeliveries({ limit: 100 }),
      ])
      setIssues(res.items || [])
      setActiveDeliveryIssueIds(
        new Set(
          (delRes.items || [])
            .filter((d) => d.status !== 'CANCELLED' && d.status !== 'DELIVERED')
            .map((d) => d.issue_id)
        )
      )
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Failed to load borrowing history.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadIssues()
  }, [loadIssues])

  async function handleRenew(issueId: number) {
    setActionError(null)
    setActionSuccess(null)
    setRenewingId(issueId)
    try {
      await renewIssue(issueId, 14)
      setActionSuccess('Loan renewed for 14 additional days.')
      await loadIssues()
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Failed to renew loan.')
    } finally {
      setRenewingId(null)
    }
  }

  const filteredIssues = issues.filter((issue) => {
    if (filter === 'ALL') return true
    if (filter === 'ACTIVE') return issue.status === 'ACTIVE'
    if (filter === 'OVERDUE') return issue.status === 'OVERDUE' || issue.is_overdue
    return issue.status === 'RETURNED'
  })

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-neutral-100">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-neutral-100">My Issues</h1>
            <p className="text-xs text-neutral-400 mt-1">
              Complete borrowing history across active, overdue, and returned loans.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadIssues} className="text-xs gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </Button>
            <Link
              to="/catalogue"
              className="inline-flex h-8 items-center rounded-md border border-neutral-800 bg-neutral-100 px-3 text-xs font-medium text-neutral-950 hover:bg-neutral-200 transition-colors"
            >
              Browse Catalogue
            </Link>
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-md border border-rose-900/60 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        )}

        {actionSuccess && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-md border border-neutral-800 bg-neutral-900 px-4 py-3 text-xs text-neutral-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <span>{actionSuccess}</span>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-2">
          {(['ALL', 'ACTIVE', 'OVERDUE', 'RETURNED'] as FilterTab[]).map((tab) => (
            <Button
              key={tab}
              type="button"
              variant={filter === tab ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setFilter(tab)}
              className="text-xs font-mono"
            >
              {tab}
            </Button>
          ))}
        </div>

        <div className="mt-4 rounded-md border border-neutral-800 bg-[#09090b]">
          {loading ? (
            <div className="p-8 text-center text-xs font-mono text-neutral-400">Loading borrowing history...</div>
          ) : filteredIssues.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <BookOpen className="h-5 w-5 text-neutral-500 mx-auto" aria-hidden="true" />
              <p className="text-xs text-neutral-400">No loan records found for this filter.</p>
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
                  <TableHead>Returned</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredIssues.map((issue) => {
                  const isActive = issue.status === 'ACTIVE' || issue.status === 'OVERDUE'
                  return (
                    <TableRow key={issue.id}>
                      <TableCell className="font-medium text-neutral-100">
                        <div>{issue.book_title}</div>
                        {parseFloat(issue.accrued_fine || '0') > 0 && (
                          <span className="font-mono text-[11px] text-rose-400 tabular-nums">
                            Accrued fine: ₹{issue.accrued_fine}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-neutral-400">{issue.copy_barcode}</TableCell>
                      <TableCell className="text-xs text-neutral-300">{issue.branch_name}</TableCell>
                      <TableCell className="font-mono text-xs text-neutral-400 tabular-nums">
                        {new Date(issue.issued_at).toLocaleDateString('en-IN')}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-neutral-300 tabular-nums">
                        {new Date(issue.due_at).toLocaleDateString('en-IN')}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-neutral-400 tabular-nums">
                        {issue.returned_at ? new Date(issue.returned_at).toLocaleDateString('en-IN') : '—'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            issue.status === 'OVERDUE' || issue.is_overdue
                              ? 'border-rose-900/60 text-rose-300'
                              : undefined
                          }
                        >
                          {issue.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {isActive ? (
                          <div className="inline-flex items-center gap-1.5">
                            {!issue.is_overdue && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={renewingId === issue.id}
                                onClick={() => handleRenew(issue.id)}
                                className="h-7 text-xs gap-1"
                              >
                                <RotateCw className="h-3 w-3" aria-hidden="true" />
                                <span>{renewingId === issue.id ? 'Renewing...' : 'Renew'}</span>
                              </Button>
                            )}
                            {activeDeliveryIssueIds.has(issue.id) ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled
                                className="h-7 text-xs border-neutral-800 text-neutral-400"
                              >
                                In Courier
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => setReturnModalIssue(issue)}
                                className="h-7 text-xs border border-neutral-800"
                              >
                                Return
                              </Button>
                            )}
                          </div>
                        ) : (
                          <span className="font-mono text-xs text-neutral-500">Closed</span>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </main>

      {returnModalIssue && (
        <DropboxReturnModal
          issueId={returnModalIssue.id}
          bookTitle={returnModalIssue.book_title}
          onClose={() => setReturnModalIssue(null)}
          onSuccess={loadIssues}
        />
      )}
    </div>
  )
}
