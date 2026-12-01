import * as React from 'react'
import { Loader2, AlertTriangle } from 'lucide-react'
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from './Dialog'
import { Button } from './Button'

export interface ConfirmDialogProps {
  open: boolean
  onClose: () => void
  onConfirm: () => void | Promise<void>
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'default' | 'destructive'
  loading?: boolean
  details?: React.ReactNode
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'default',
  loading = false,
  details,
}: ConfirmDialogProps) {
  const cancelButtonRef = React.useRef<HTMLButtonElement>(null)
  const isDestructive = variant === 'destructive'

  React.useEffect(() => {
    if (open && isDestructive) {
      cancelButtonRef.current?.focus()
    }
  }, [open, isDestructive])

  function handleClose() {
    if (loading) return
    onClose()
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      closeOnOutsideClick={!loading}
      className="max-w-md"
    >
      <DialogHeader>
        <div className="flex items-start gap-2.5">
          {isDestructive && (
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-rose-900/60 bg-rose-950/40 text-rose-400">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
          )}
          <div className="space-y-1.5">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed text-neutral-400">
              {description}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      {details && (
        <div className="rounded-md border border-neutral-800 bg-neutral-950 p-3 text-xs text-neutral-300">
          {details}
        </div>
      )}

      <DialogFooter>
        <Button
          ref={cancelButtonRef}
          type="button"
          variant="outline"
          onClick={handleClose}
          disabled={loading}
          autoFocus={isDestructive}
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={isDestructive ? 'destructive' : 'default'}
          onClick={onConfirm}
          disabled={loading}
          className={
            isDestructive
              ? 'border-rose-800/80 bg-rose-950/60 text-rose-100 hover:bg-rose-900/70'
              : undefined
          }
        >
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          {confirmLabel}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}

