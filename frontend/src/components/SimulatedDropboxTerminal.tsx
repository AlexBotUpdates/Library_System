import { useState, FormEvent } from 'react'
import { verifyDropboxDeposit, VerifyDepositResponse } from '../api/returns'
import { Button } from './ui/Button'
import { Input } from './ui/Input'
import { Badge } from './ui/Badge'
import { Inbox, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react'

interface Props {
  onDepositVerified?: () => void
}

export default function SimulatedDropboxTerminal({ onDepositVerified }: Props) {
  const [returnCode, setReturnCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<VerifyDepositResponse | null>(null)

  async function handleVerify(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setResult(null)
    setLoading(true)

    try {
      const res = await verifyDropboxDeposit(returnCode.trim().toUpperCase())
      setResult(res)
      setReturnCode('')
      if (onDepositVerified) onDepositVerified()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Deposit verification failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rounded-md border border-neutral-800 bg-[#09090b] p-4 text-left">
      <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-4">
        <div className="flex items-center gap-2">
          <Inbox className="h-4 w-4 text-neutral-400" />
          <h3 className="text-sm font-semibold text-neutral-100">Smart Dropbox Simulator</h3>
        </div>
        <Badge variant="outline" className="text-[10px]">
          Slot Sensor
        </Badge>
      </div>

      <p className="text-xs text-neutral-400 mb-4 leading-relaxed">
        Enter your 6-character return voucher token to simulate physical drop-off at an autonomous terminal. This halts late penalty accrual immediately.
      </p>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-md border border-neutral-800 bg-neutral-900/80 px-3 py-2 text-xs text-neutral-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-neutral-400" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="mb-4 rounded-md border border-neutral-800 bg-neutral-900/80 p-3 text-xs space-y-1.5">
          <div className="flex items-center gap-2 font-medium text-neutral-100">
            <CheckCircle2 className="h-4 w-4 text-neutral-300" />
            <span>{result.message}</span>
          </div>
          <div className="text-neutral-400 font-mono text-[11px] pt-1 border-t border-neutral-800">
            Timestamp: {new Date(result.depositedAt).toLocaleString()}
          </div>
          {result.fine && (
            <div className="text-neutral-300 text-xs font-mono">
              Late fine assessed: ₹{result.fine.amount} ({result.fine.reason})
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleVerify} className="flex gap-2">
        <Input
          type="text"
          placeholder="ENTER TOKEN (E.G. 9B4F2A)"
          value={returnCode}
          onChange={(e) => setReturnCode(e.target.value.toUpperCase())}
          maxLength={12}
          className="font-mono text-xs tracking-wider"
          required
        />
        <Button
          type="submit"
          disabled={loading || !returnCode.trim()}
          size="sm"
          className="h-9 px-4 text-xs whitespace-nowrap"
        >
          <span>{loading ? 'Verifying...' : 'Simulate Deposit'}</span>
          <ArrowRight className="h-3 w-3" />
        </Button>
      </form>
    </div>
  )
}
