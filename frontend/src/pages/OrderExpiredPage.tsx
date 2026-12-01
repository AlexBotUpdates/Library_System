import { useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Timer, ArrowRight } from 'lucide-react'

export default function OrderExpiredPage() {
  const navigate = useNavigate()

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 py-12">
      <div className="w-full max-w-md rounded-md border border-neutral-800 bg-[#09090b] p-8 text-center space-y-6">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-md border border-neutral-800 bg-neutral-900/60">
          <Timer className="h-6 w-6 text-neutral-300" />
        </div>

        <div>
          <h1 className="text-lg font-semibold tracking-tight text-neutral-100">Session Expired</h1>
          <p className="mt-1.5 text-xs text-neutral-400 leading-relaxed">
            The checkout session timed out after 5 minutes of inactivity. No transaction was completed.
          </p>
        </div>

        <div className="rounded-md border border-neutral-800 bg-neutral-900/60 p-3 text-left text-xs text-neutral-400 leading-relaxed">
          For payment safety and rate-limiting integrity, payment windows expire automatically. Your outstanding fine ledger balance remains unchanged.
        </div>

        <div className="pt-2">
          <Button
            id="expired-retry-btn"
            onClick={() => navigate('/dashboard', { replace: true })}
            className="w-full text-xs gap-1.5"
          >
            <span>Return to Dashboard</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
