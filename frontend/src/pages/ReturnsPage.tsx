import { useState, useEffect, useCallback } from 'react'
import Navbar from '../components/Navbar'
import DropboxReturnModal from '../components/DropboxReturnModal'
import { fetchReturns, ReturnTransaction } from '../api/returns'
import { fetchIssues, Issue } from '../api/issues'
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
import { Inbox, AlertCircle, RefreshCw } from 'lucide-react'

export default function ReturnsPage() {
  const [returns, setReturns] = useState<ReturnTransaction[]>([])
  const [activeIssues, setActiveIssues] = useState<Issue[]>([])
  const [selectedIssueId, setSelectedIssueId] = useState<string>('')
  const [returnModalIssue, setReturnModalIssue] = useState<Issue | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [retRes, issRes, delRes] = await Promise.all([
        fetchReturns({ limit: 100 }),
        fetchIssues({ limit: 100 }),
        fetchDeliveries({ limit: 100 }),
      ])
      setReturns(retRes.items || [])
      const activeDeliveryIssueIds = new Set(
        (delRes.items || [])
          .filter((d) => d.status !== 'CANCELLED' && d.status !== 'DELIVERED')
          .map((d) => d.issue_id)
      )
      const eligible = (issRes.items || []).filter(
        (i) => (i.status === 'ACTIVE' || i.status === 'OVERDUE') && !activeDeliveryIssueIds.has(i.id)
      )
      setActiveIssues(eligible)
      setSelectedIssueId(eligible.length > 0 ? String(eligible[0].id) : '')
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load return history.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  function handleLaunchReturn() {
    const target = activeIssues.find((i) => String(i.id) === selectedIssueId)
    if (target) {
      setReturnModalIssue(target)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-neutral-100">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-neutral-100">
              Returns &amp; Smart Dropbox History
            </h1>
            <p className="text-xs text-neutral-400 mt-1">
              Track dropbox deposits, branch inspections, and verification timestamps.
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

        <div className="mt-6 rounded-md border border-neutral-800 bg-[#09090b] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-neutral-100">Initiate Smart Dropbox Return</h2>
            <p className="text-xs text-neutral-400">
              Select an active loan to generate a dropbox deposit voucher code.
            </p>
          </div>
          {activeIssues.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select active loan to return"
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
              <Button type="button" size="sm" onClick={handleLaunchReturn} className="text-xs">
                Launch Return Modal
              </Button>
            </div>
          ) : (
            <span className="font-mono text-xs text-neutral-500">No active loans to return</span>
          )}
        </div>

        <div className="mt-6 rounded-md border border-neutral-800 bg-[#09090b]">
          {loading ? (
            <div className="p-8 text-center text-xs font-mono text-neutral-400">Loading return history...</div>
          ) : returns.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Inbox className="h-5 w-5 text-neutral-500 mx-auto" aria-hidden="true" />
              <p className="text-xs text-neutral-400">No return or dropbox transactions recorded yet.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Return ID</TableHead>
                  <TableHead>Book &amp; Barcode</TableHead>
                  <TableHead>Dropbox / Branch Node</TableHead>
                  <TableHead>Initiated</TableHead>
                  <TableHead>Deposited</TableHead>
                  <TableHead>Completed</TableHead>
                  <TableHead>Verification Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {returns.map((ret) => (
                  <TableRow key={ret.id}>
                    <TableCell className="font-mono text-xs text-neutral-400 tabular-nums">
                      #RT-{ret.id}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-neutral-100">{ret.book_title || `Issue #${ret.issue_id}`}</div>
                      <span className="font-mono text-[11px] text-neutral-400">{ret.copy_barcode || '—'}</span>
                    </TableCell>
                    <TableCell className="text-xs text-neutral-300">
                      {ret.dropbox_label || (ret.dropbox_id ? `Dropbox #${ret.dropbox_id}` : 'Branch Desk')}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-neutral-400 tabular-nums">
                      {new Date(ret.initiated_at).toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-neutral-300 tabular-nums">
                      {ret.deposited_at ? new Date(ret.deposited_at).toLocaleString('en-IN') : '—'}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-neutral-400 tabular-nums">
                      {ret.completed_at ? new Date(ret.completed_at).toLocaleString('en-IN') : '—'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={ret.status === 'RETURN_COMPLETED' ? 'secondary' : 'outline'}>
                        {ret.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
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
          onSuccess={loadData}
        />
      )}
    </div>
  )
}
