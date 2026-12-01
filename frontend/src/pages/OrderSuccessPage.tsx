import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { CheckCircle2, ArrowRight } from 'lucide-react'

export default function OrderSuccessPage() {
  const navigate = useNavigate()

  useEffect(() => {
    const t = setTimeout(() => navigate('/dashboard', { replace: true }), 8000)
    return () => clearTimeout(t)
  }, [navigate])

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 py-12">
      <div className="w-full max-w-md rounded-md border border-neutral-800 bg-[#09090b] p-8 text-center space-y-6">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-md border border-neutral-800 bg-neutral-900/60">
          <CheckCircle2 className="h-6 w-6 text-neutral-200" />
        </div>

        <div>
          <h1 className="text-lg font-semibold tracking-tight text-neutral-100">Payment Confirmed</h1>
          <p className="mt-1.5 text-xs text-neutral-400 leading-relaxed">
            Your transaction has been processed and settled. The corresponding overdue penalties on your account have been cleared.
          </p>
        </div>

        <div className="rounded-md border border-neutral-800 bg-neutral-900/60 p-3 text-left space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-neutral-500">Status</span>
            <span className="font-mono text-neutral-200">SETTLED</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-neutral-500">Redirect</span>
            <span className="text-neutral-400">Auto-returning to dashboard in 8s</span>
          </div>
        </div>

        <div className="pt-2">
          <Button
            id="success-dashboard-btn"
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
