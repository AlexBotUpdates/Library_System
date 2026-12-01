import { useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { XCircle, RotateCcw, Home } from 'lucide-react'

export default function OrderFailedPage() {
  const navigate = useNavigate()

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 py-12">
      <div className="w-full max-w-md rounded-md border border-neutral-800 bg-[#09090b] p-8 text-center space-y-6">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-md border border-neutral-800 bg-neutral-900/60">
          <XCircle className="h-6 w-6 text-neutral-300" />
        </div>

        <div>
          <h1 className="text-lg font-semibold tracking-tight text-neutral-100">Payment Unsuccessful</h1>
          <p className="mt-1.5 text-xs text-neutral-400 leading-relaxed">
            Your payment could not be processed. No funds were debited from your account.
          </p>
        </div>

        <div className="rounded-md border border-neutral-800 bg-neutral-900/60 p-3 text-left text-xs text-neutral-400 leading-relaxed">
          Common reasons include insufficient funds, invalid card credentials, or an upstream bank gateway decline. You can retry with an alternate method or settle at the branch counter.
        </div>

        <div className="flex gap-2 pt-2">
          <Button
            id="failed-retry-btn"
            onClick={() => navigate(-1)}
            className="flex-1 text-xs gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Try Again</span>
          </Button>
          <Button
            id="failed-dashboard-btn"
            variant="outline"
            onClick={() => navigate('/dashboard', { replace: true })}
            className="flex-1 text-xs gap-1.5 border-neutral-800"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Button>
        </div>
      </div>
    </div>
  )
}
