import { useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Ban, ArrowRight } from 'lucide-react'

export default function OrderCancelledPage() {
  const navigate = useNavigate()

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 py-12">
      <div className="w-full max-w-md rounded-md border border-neutral-800 bg-[#09090b] p-8 text-center space-y-6">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-md border border-neutral-800 bg-neutral-900/60">
          <Ban className="h-6 w-6 text-neutral-300" />
        </div>

        <div>
          <h1 className="text-lg font-semibold tracking-tight text-neutral-100">Payment Cancelled</h1>
          <p className="mt-1.5 text-xs text-neutral-400 leading-relaxed">
            The payment transaction was cancelled. No charges were made to your account.
          </p>
        </div>

        <div className="rounded-md border border-neutral-800 bg-neutral-900/60 p-3 text-left text-xs text-neutral-400 leading-relaxed">
          You can settle outstanding fines at any time from your member dashboard or in person at any library circulation desk.
        </div>

        <div className="pt-2">
          <Button
            id="cancelled-dashboard-btn"
            onClick={() => navigate('/dashboard', { replace: true })}
            className="w-full text-xs gap-1.5"
          >
            <span>Back to Dashboard</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
