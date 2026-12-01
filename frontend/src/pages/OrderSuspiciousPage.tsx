import { useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { ShieldAlert, MapPin, Home } from 'lucide-react'

export default function OrderSuspiciousPage() {
  const navigate = useNavigate()

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 py-12">
      <div className="w-full max-w-md rounded-md border border-neutral-800 bg-[#09090b] p-8 text-center space-y-6">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-md border border-neutral-800 bg-neutral-900/60">
          <ShieldAlert className="h-6 w-6 text-neutral-300" />
        </div>

        <div>
          <h1 className="text-lg font-semibold tracking-tight text-neutral-100">Transaction Under Review</h1>
          <p className="mt-1.5 text-xs text-neutral-400 leading-relaxed">
            The security layer has placed this transaction on administrative hold for verification.
          </p>
        </div>

        <div className="rounded-md border border-neutral-800 bg-neutral-900/60 p-4 text-left text-xs text-neutral-400 leading-relaxed space-y-2">
          <span className="font-semibold text-neutral-200 block">Verification Protocol:</span>
          <ul className="list-disc pl-4 space-y-1 text-neutral-400">
            <li>Administrative review completes within 24 operational hours.</li>
            <li>Your registered email will receive confirmation once settled.</li>
            <li>For expedited release, visit your local library desk with identification.</li>
          </ul>
        </div>

        <div className="flex gap-2 pt-2">
          <Button
            id="suspicious-contact-btn"
            onClick={() => navigate('/branches')}
            className="flex-1 text-xs gap-1.5"
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>Find Branch</span>
          </Button>
          <Button
            id="suspicious-dashboard-btn"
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
