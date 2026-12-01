import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { payFine, simulateConfirmPayment, Fine, SimulateConfirmResult } from '../api/fines'
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from './ui/Dialog'
import { Button } from './ui/Button'
import { Input } from './ui/Input'
import { Badge } from './ui/Badge'
import { QrCode, CreditCard, Banknote, FlaskConical, AlertCircle, Clock, Loader2, CheckCircle2 } from 'lucide-react'

type PaymentMethod = 'UPI' | 'CARD' | 'CASH' | 'SIMULATED'

interface Props {
  fine: Fine
  onClose: () => void
}

const SESSION_SECONDS = 5 * 60

const METHOD_OPTIONS: { id: PaymentMethod; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'UPI', label: 'UPI / QR', icon: QrCode },
  { id: 'CARD', label: 'Card', icon: CreditCard },
  { id: 'CASH', label: 'Cash Desk', icon: Banknote },
  { id: 'SIMULATED', label: 'Simulate', icon: FlaskConical },
]

const QR_CELLS: [number, number][] = [
  [30, 0], [40, 0], [30, 10], [40, 10], [30, 20],
  [0, 30], [20, 30], [30, 30], [50, 30], [70, 30],
  [10, 40], [30, 40], [40, 40], [60, 40],
  [0, 50], [20, 50], [40, 50], [50, 50], [70, 50],
  [30, 60], [50, 60], [60, 60],
  [30, 70], [40, 70], [70, 70],
]

const GATEWAY_ROUTE_MAP: Record<string, string> = {
  COMPLETED: '/order-success',
  SUCCESS: '/order-success',
  PAID: '/order-success',
  FAILED: '/order-failed',
  DECLINED: '/order-failed',
  REJECTED: '/order-failed',
  FLAGGED: '/order-suspicious',
  SUSPICIOUS: '/order-suspicious',
  REVIEW: '/order-suspicious',
  EXPIRED: '/order-expired',
  TIMEOUT: '/order-expired',
  CANCELLED: '/order-cancelled',
  VOIDED: '/order-cancelled',
}

function resolveOutcomeRoute(gStatus: string): string {
  return GATEWAY_ROUTE_MAP[gStatus.toUpperCase()] ?? '/order-success'
}

function resolveHttpErrorRoute(status?: number): string | null {
  if (status === 409) return '/order-cancelled'
  if (status === 403) return '/order-suspicious'
  if (status === 422) return '/order-failed'
  return null
}

export default function CheckoutModal({ fine, onClose }: Props) {
  const navigate = useNavigate()

  const [method, setMethod] = useState<PaymentMethod>('UPI')
  const [reference, setReference] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<SimulateConfirmResult['receipt'] | null>(null)
  const [timeLeft, setTimeLeft] = useState(SESSION_SECONDS)
  const [expired, setExpired] = useState(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const [cardNumber, setCardNumber] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [cardCvv, setCardCvv] = useState('')

  useEffect(() => {
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!)
          setExpired(true)
          setTimeout(() => navigate('/order-expired', { replace: true }), 1200)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timerRef.current!)
  }, [navigate])

  const handlePay = useCallback(async () => {
    if (expired || loading) return
    setError(null)
    setLoading(true)
    try {
      if (method === 'UPI' || method === 'SIMULATED') {
        const result = await simulateConfirmPayment({
          fineId: fine.id,
          method: 'SIMULATED_UPI',
          reference: reference.trim() || undefined,
        })
        setReceipt(result.receipt)
        return
      }

      if (method === 'CARD') {
        const result = await simulateConfirmPayment({
          fineId: fine.id,
          method: 'SIMULATED_CARD',
        })
        setReceipt(result.receipt)
        return
      }

      const result = await payFine(fine.id, {
        method: 'CASH',
        reference: reference.trim() || undefined,
      })
      const gStatus: string =
        (result as any).gatewaySimulation?.status ??
        (result as any).paymentTransaction?.status ??
        (result as any).settledFine?.status ??
        'COMPLETED'

      navigate(resolveOutcomeRoute(gStatus), { replace: true })
    } catch (err: any) {
      if (method === 'CASH') {
        const httpRoute = resolveHttpErrorRoute(err.response?.status)
        if (httpRoute) {
          navigate(httpRoute, { replace: true })
          return
        }
      }
      const msg: string =
        err.response?.data?.error ??
        err.response?.data?.message ??
        err.message ??
        'Payment could not be processed. Please try again.'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }, [expired, fine.id, loading, method, navigate, reference])

  const amountFloat = parseFloat(fine.amount)
  const safeAmount = isNaN(amountFloat) ? 0 : amountFloat
  const formattedAmount = safeAmount.toFixed(2)
  const depositFloat = fine.deposit_amount !== undefined ? parseFloat(String(fine.deposit_amount)) : NaN
  const hasDeposit = !isNaN(depositFloat) && depositFloat > 0
  const totalFloat = hasDeposit ? safeAmount + depositFloat : safeAmount
  const formattedTotal = totalFloat.toFixed(2)

  const minutes = Math.floor(timeLeft / 60)
  const seconds = timeLeft % 60
  const timeDisplay = `${minutes}:${seconds.toString().padStart(2, '0')}`

  return (
    <Dialog open={true} onClose={onClose} className="max-w-md">
      <DialogHeader>
        <div className="flex items-center justify-between mb-1">
          <Badge variant="outline" className="text-[10px]">Fine #{fine.id}</Badge>
          <div className="flex items-center gap-1 text-[11px] font-mono text-neutral-400">
            <Clock className="h-3 w-3" />
            <span>{timeDisplay}</span>
          </div>
        </div>
        <DialogTitle>Settlement Checkout</DialogTitle>
        <DialogDescription>
          {fine.book_title || `Issue #${fine.issue_id}`} &bull; {fine.reason}
        </DialogDescription>
      </DialogHeader>

      <div className="rounded-md border border-neutral-800 bg-neutral-950 p-3.5 mb-4 space-y-2 text-xs">
        <div className="flex justify-between">
          <span className="text-neutral-400">Fine ID</span>
          <span className="font-mono text-neutral-200">#F-{fine.id}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-neutral-400 shrink-0">Book</span>
          <span className="text-neutral-200 text-right truncate">{fine.book_title || `Issue #${fine.issue_id}`}</span>
        </div>
        {fine.days_overdue !== undefined && (
          <div className="flex justify-between">
            <span className="text-neutral-400">Days overdue</span>
            <span className="font-mono tabular-nums text-neutral-200">{fine.days_overdue}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-neutral-400">Amount</span>
          <span className="font-mono tabular-nums text-neutral-100">₹{formattedAmount}</span>
        </div>
        {hasDeposit && (
          <div className="flex justify-between">
            <span className="text-neutral-400">Security deposit</span>
            <span className="font-mono tabular-nums text-neutral-100">₹{depositFloat.toFixed(2)}</span>
          </div>
        )}
        <div className="flex justify-between border-t border-neutral-800 pt-2 font-semibold text-neutral-100">
          <span>Total</span>
          <span className="font-mono tabular-nums">₹{formattedTotal}</span>
        </div>
      </div>

      {receipt ? (
        <div className="space-y-3 rounded-md border border-neutral-800 bg-[#09090b] p-4">
          <div className="flex items-center gap-2 text-xs text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            <span>Payment confirmed</span>
          </div>
          <div className="space-y-1 text-xs font-mono">
            <div className="flex justify-between"><span className="text-neutral-400">Receipt</span><span>#{receipt.id}</span></div>
            <div className="flex justify-between"><span className="text-neutral-400">Amount</span><span>₹{receipt.amount}</span></div>
            <div className="flex justify-between"><span className="text-neutral-400">Method</span><span>{receipt.method}</span></div>
            <div className="flex justify-between"><span className="text-neutral-400">Time</span><span>{new Date(receipt.timestamp).toLocaleString('en-IN')}</span></div>
          </div>
          <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
        </div>
      ) : (
        <>
          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-md border border-neutral-800 bg-neutral-900/80 p-2.5 text-xs text-neutral-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-neutral-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-neutral-400">Payment Channel</label>
              <div className="grid grid-cols-4 gap-1.5">
                {METHOD_OPTIONS.map((opt) => {
                  const Icon = opt.icon
                  const isSelected = method === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMethod(opt.id)}
                      className={`flex flex-col items-center justify-center gap-1 rounded-md border p-2 text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-neutral-400 bg-neutral-800 text-neutral-100 font-medium'
                          : 'border-neutral-800 bg-[#09090b] text-neutral-400 hover:border-neutral-700 hover:text-neutral-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="text-[11px]">{opt.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {method === 'UPI' && (
              <div className="rounded-md border border-neutral-800 bg-[#09090b] p-3 text-xs space-y-2">
                <span className="text-neutral-400 block">Scan with any UPI app (GPay, PhonePe, Paytm):</span>
                <div className="py-1">
                  <svg width="80" height="80" viewBox="0 0 80 80" className="mx-auto">
                    <rect width="80" height="80" fill="#09090b" rx="4" />
                    {QR_CELLS.map(([x, y]) => (
                      <rect key={`${x}-${y}`} x={x + 1} y={y + 1} width="8" height="8" fill="#e5e5e5" rx="1" />
                    ))}
                    <rect x="1" y="1" width="22" height="22" fill="none" stroke="#e5e5e5" strokeWidth="2" />
                    <rect x="4" y="4" width="16" height="16" fill="#e5e5e5" />
                    <rect x="57" y="1" width="22" height="22" fill="none" stroke="#e5e5e5" strokeWidth="2" />
                    <rect x="60" y="4" width="16" height="16" fill="#e5e5e5" />
                    <rect x="1" y="57" width="22" height="22" fill="none" stroke="#e5e5e5" strokeWidth="2" />
                    <rect x="4" y="60" width="16" height="16" fill="#e5e5e5" />
                  </svg>
                </div>
                <div className="space-y-1 pt-1">
                  <label className="text-[11px] text-neutral-400">Transaction UTR / Reference (optional)</label>
                  <Input
                    type="text"
                    placeholder="e.g. 329182749182"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            )}

            {method === 'CARD' && (
              <div className="space-y-2 rounded-md border border-neutral-800 bg-[#09090b] p-3 text-xs">
                <div className="space-y-1">
                  <label className="text-[11px] text-neutral-400">Card Number</label>
                  <Input
                    type="text"
                    placeholder="4000 0000 0000 0000"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] text-neutral-400">Expiry MM/YY</label>
                    <Input
                      type="text"
                      placeholder="12/28"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-neutral-400">CVV</label>
                    <Input
                      type="password"
                      placeholder="•••"
                      maxLength={4}
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {method === 'CASH' && (
              <div className="rounded-md border border-neutral-800 bg-[#09090b] p-3 text-xs text-neutral-400 leading-relaxed">
                Please present Reference <span className="font-mono text-neutral-200">#F-{fine.id}</span> to the staff cashier at any library circulation desk.
              </div>
            )}

            {method === 'SIMULATED' && (
              <div className="rounded-md border border-neutral-800 bg-[#09090b] p-3 text-xs text-neutral-400 leading-relaxed">
                Developer testing channel. Clicking settle confirms fine clearance instantly through simulated gateway callbacks.
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" type="button" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button onClick={handlePay} disabled={loading || expired}>
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{loading ? 'Processing...' : `Pay ₹${formattedTotal}`}</span>
            </Button>
          </DialogFooter>
        </>
      )}
    </Dialog>
  )
}
