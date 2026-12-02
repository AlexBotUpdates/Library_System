import { useState, useEffect, useCallback } from 'react'
import Navbar from '../components/Navbar'
import CheckoutModal from '../components/CheckoutModal'
import {
  fetchFines,
  fetchFinancialSummary,
  Fine,
  CustomerFinancialSummary,
} from '../api/fines'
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
import { CircleDollarSign, AlertCircle, RefreshCw } from 'lucide-react'

export default function FinesPage() {
  const [fines, setFines] = useState<Fine[]>([])
  const [summary, setSummary] = useState<CustomerFinancialSummary | null>(null)
  const [checkoutFine, setCheckoutFine] = useState<Fine | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadFines = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [finesRes, sumRes] = await Promise.all([
        fetchFines({ limit: 100 }),
        fetchFinancialSummary(),
      ])
      setFines(finesRes.items || [])
      setSummary(sumRes)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load fine assessments.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadFines()
  }, [loadFines])

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-neutral-100">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-neutral-100">
              Fines &amp; Payment Ledger
            </h1>
            <p className="text-xs text-neutral-400 mt-1">
              Complete assessment history, payment receipts, and balance settlement.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={loadFines} className="text-xs gap-1.5 self-start sm:self-auto">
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

        {summary && (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
              <div className="text-xs text-neutral-400 uppercase tracking-wider">Unpaid Balance</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-neutral-100 tabular-nums">
                ₹{Number(summary.totalUnpaid).toFixed(2)}
              </div>
              <p className="mt-1 text-[11px] text-neutral-500 font-mono">
                {summary.unpaidCount} unpaid assessment{summary.unpaidCount === 1 ? '' : 's'}
              </p>
            </div>
            <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
              <div className="text-xs text-neutral-400 uppercase tracking-wider">Total Paid</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-neutral-100 tabular-nums">
                ₹{Number(summary.totalPaid).toFixed(2)}
              </div>
              <p className="mt-1 text-[11px] text-neutral-500 font-mono">Settled receipts</p>
            </div>
            <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4">
              <div className="text-xs text-neutral-400 uppercase tracking-wider">Total Assessed</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-neutral-100 tabular-nums">
                ₹{Number(summary.totalAssessed).toFixed(2)}
              </div>
              <p className="mt-1 text-[11px] text-neutral-500 font-mono">
                {summary.isBlockedFromBorrowing ? 'Borrowing restricted' : 'Account in good standing'}
              </p>
            </div>
          </div>
        )}

        <div className="mt-6 rounded-md border border-neutral-800 bg-[#09090b]">
          {loading ? (
            <div className="p-8 text-center text-xs font-mono text-neutral-400">Loading fine ledger...</div>
          ) : fines.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <CircleDollarSign className="h-5 w-5 text-neutral-500 mx-auto" aria-hidden="true" />
              <p className="text-xs text-neutral-400">No fine assessments on record.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fine ID</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Assessed</TableHead>
                  <TableHead>Amount (INR)</TableHead>
                  <TableHead>Receipt Ref</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fines.map((fine) => (
                  <TableRow key={fine.id}>
                    <TableCell className="font-mono text-xs text-neutral-400 tabular-nums">
                      #F-{fine.id}
                    </TableCell>
                    <TableCell className="font-medium text-neutral-100">
                      <div>{fine.book_title || `Issue #${fine.issue_id}`}</div>
                      {fine.copy_barcode && (
                        <span className="font-mono text-[11px] text-neutral-400">{fine.copy_barcode}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-neutral-400">{fine.reason}</TableCell>
                    <TableCell className="font-mono text-xs text-neutral-400 tabular-nums">
                      {new Date(fine.assessed_at).toLocaleDateString('en-IN')}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium text-neutral-100 tabular-nums">
                      ₹{Number(fine.amount).toFixed(2)}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-neutral-400">
                      {fine.payment_reference
                        ? `${fine.payment_reference}${fine.payment_method ? ` (${fine.payment_method})` : ''}`
                        : '—'}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={fine.status === 'UNPAID' ? 'border-rose-900/60 text-rose-300' : undefined}
                      >
                        {fine.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {fine.status === 'UNPAID' ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setCheckoutFine(fine)}
                          className="h-7 text-xs border border-neutral-800"
                        >
                          Pay Fine
                        </Button>
                      ) : (
                        <span className="font-mono text-xs text-neutral-500">Settled</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </main>

      {checkoutFine && (
        <CheckoutModal
          fine={checkoutFine}
          onClose={() => {
            setCheckoutFine(null)
            loadFines()
          }}
        />
      )}
    </div>
  )
}
