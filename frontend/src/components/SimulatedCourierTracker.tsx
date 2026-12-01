import { useState } from 'react'
import { Delivery, updateDeliveryStatus } from '../api/deliveries'
import { Button } from './ui/Button'
import { Badge } from './ui/Badge'
import { Truck, AlertCircle, Check } from 'lucide-react'

interface Props {
  delivery: Delivery
  isLibrarian?: boolean
  onStatusChanged?: () => void
}

const MILESTONES = ['PENDING', 'PREPARING', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED'] as const

export default function SimulatedCourierTracker({ delivery, isLibrarian = false, onStatusChanged }: Props) {
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const currentIdx = MILESTONES.indexOf(delivery.status as any)

  async function handleAdvanceStatus(nextStatus: 'PENDING' | 'PREPARING' | 'DISPATCHED' | 'IN_TRANSIT' | 'DELIVERED') {
    setUpdating(true)
    setError(null)
    try {
      await updateDeliveryStatus(delivery.id, nextStatus, `Milestone advanced by staff to ${nextStatus}`)
      if (onStatusChanged) onStatusChanged()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update courier status.')
    } finally {
      setUpdating(false)
    }
  }

  return (
    <div className="rounded-md border border-neutral-800 bg-[#09090b] p-3 text-left space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-neutral-400">
            <Truck className="h-3.5 w-3.5 text-neutral-500" />
            <span>Parcel #{delivery.id}</span>
          </div>
          <h4 className="text-xs font-semibold text-neutral-100 mt-0.5">{delivery.book_title}</h4>
          <p className="text-[11px] text-neutral-500">
            Recipient: {delivery.customer_name} &bull; Destination: {delivery.delivery_city || 'Registered Address'}
          </p>
        </div>

        <Badge variant={delivery.status === 'DELIVERED' ? 'default' : 'secondary'} className="text-[10px]">
          {delivery.status}
        </Badge>
      </div>

      {error && (
        <div className="flex items-center gap-1.5 rounded border border-neutral-800 bg-neutral-900/80 p-2 text-xs text-neutral-300">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-5 gap-1.5 pt-1">
        {MILESTONES.map((m, idx) => {
          const isDone = currentIdx >= idx
          const isCurrent = currentIdx === idx

          return (
            <div key={m} className="flex flex-col items-center text-center">
              <div
                className={`flex h-5 w-full items-center justify-center rounded-sm text-[10px] font-mono transition-colors border ${
                  isCurrent
                    ? 'border-neutral-400 bg-neutral-200 text-neutral-900 font-semibold'
                    : isDone
                    ? 'border-neutral-700 bg-neutral-800 text-neutral-300'
                    : 'border-neutral-800 bg-neutral-950 text-neutral-600'
                }`}
              >
                {isDone && !isCurrent ? <Check className="h-2.5 w-2.5" /> : idx + 1}
              </div>
              <span className={`mt-1 text-[9px] truncate max-w-full ${isCurrent ? 'text-neutral-100 font-medium' : 'text-neutral-500'}`}>
                {m}
              </span>
            </div>
          )
        })}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-neutral-800/80 pt-2 text-[11px] text-neutral-500">
        <div>
          {delivery.dispatched_at && (
            <span>Dispatched: {new Date(delivery.dispatched_at).toLocaleDateString()}</span>
          )}
        </div>

        {isLibrarian && delivery.status !== 'DELIVERED' && delivery.status !== 'CANCELLED' && (
          <div>
            {delivery.status === 'PENDING' && (
              <Button
                variant="secondary"
                size="sm"
                disabled={updating}
                onClick={() => handleAdvanceStatus('PREPARING')}
                className="h-6 text-[11px] px-2 border border-neutral-800"
              >
                Mark Preparing
              </Button>
            )}
            {delivery.status === 'PREPARING' && (
              <Button
                variant="secondary"
                size="sm"
                disabled={updating}
                onClick={() => handleAdvanceStatus('DISPATCHED')}
                className="h-6 text-[11px] px-2 border border-neutral-800"
              >
                Mark Dispatched
              </Button>
            )}
            {delivery.status === 'DISPATCHED' && (
              <Button
                variant="secondary"
                size="sm"
                disabled={updating}
                onClick={() => handleAdvanceStatus('IN_TRANSIT')}
                className="h-6 text-[11px] px-2 border border-neutral-800"
              >
                Mark In Transit
              </Button>
            )}
            {delivery.status === 'IN_TRANSIT' && (
              <Button
                variant="default"
                size="sm"
                disabled={updating}
                onClick={() => handleAdvanceStatus('DELIVERED')}
                className="h-6 text-[11px] px-2"
              >
                Confirm Delivered
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
