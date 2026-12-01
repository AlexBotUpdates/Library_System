import * as React from 'react'
import { cn } from '../../lib/utils'
import { X } from 'lucide-react'

interface DialogContextValue {
  titleId: string
}

const DialogContext = React.createContext<DialogContextValue | null>(null)

export interface DialogProps {
  open: boolean
  onClose: () => void
  children: React.ReactNode
  className?: string
  titleId?: string
  ariaLabel?: string
  closeOnOutsideClick?: boolean
}

function isOutsideDialog(
  e: React.PointerEvent<HTMLDialogElement>,
  dialog: HTMLDialogElement
): boolean {
  const rect = dialog.getBoundingClientRect()
  return (
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom
  )
}

export function Dialog({
  open,
  onClose,
  children,
  className,
  titleId,
  ariaLabel,
  closeOnOutsideClick = true,
}: DialogProps) {
  const dialogRef = React.useRef<HTMLDialogElement>(null)
  const closingFromEffectRef = React.useRef(false)
  const pressedOutsideRef = React.useRef(false)
  const generatedTitleId = React.useId()
  const resolvedTitleId = titleId ?? generatedTitleId

  React.useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open) {
      if (!dialog.open) {
        dialog.showModal()
      }
    } else if (dialog.open) {
      closingFromEffectRef.current = true
      dialog.close()
    }
  }, [open])

  React.useEffect(() => {
    const dialog = dialogRef.current
    return () => {
      if (dialog?.open) {
        closingFromEffectRef.current = true
        dialog.close()
      }
    }
  }, [])

  function handleDialogClose() {
    if (closingFromEffectRef.current) {
      closingFromEffectRef.current = false
      return
    }
    onClose()
  }

  function handleCancel(e: React.SyntheticEvent<HTMLDialogElement>) {
    if (!closeOnOutsideClick) {
      e.preventDefault()
      onClose()
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current
    if (!dialog || !closeOnOutsideClick) {
      pressedOutsideRef.current = false
      return
    }
    pressedOutsideRef.current = isOutsideDialog(e, dialog)
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current
    if (!dialog || !dialog.open || !closeOnOutsideClick) {
      pressedOutsideRef.current = false
      return
    }
    const releasedOutside = isOutsideDialog(e, dialog)
    if (
      pressedOutsideRef.current &&
      releasedOutside &&
      !('closedBy' in HTMLDialogElement.prototype)
    ) {
      dialog.close()
    }
    pressedOutsideRef.current = false
  }

  const closedByProps = {
    closedby: closeOnOutsideClick ? 'any' : 'closerequest',
  } as React.HTMLAttributes<HTMLDialogElement>

  return (
    <DialogContext.Provider value={{ titleId: resolvedTitleId }}>
      <dialog
        ref={dialogRef}
        aria-labelledby={ariaLabel ? undefined : resolvedTitleId}
        aria-label={ariaLabel}
        onClose={handleDialogClose}
        onCancel={handleCancel}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        {...closedByProps}
        className={cn(
          'm-auto w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-md border border-neutral-800 bg-[#09090b] p-6 text-neutral-100 backdrop:bg-black/80',
          className
        )}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-sm p-1 text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400 cursor-pointer"
          aria-label="Close dialog"
          title="Close dialog"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        {children}
      </dialog>
    </DialogContext.Provider>
  )
}

export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col space-y-1.5 text-left mb-4', className)} {...props} />
}

export interface DialogTitleProps extends React.HTMLAttributes<HTMLHeadingElement> {
  as?: 'h1' | 'h2' | 'h3'
}

export function DialogTitle({
  className,
  id,
  as: Heading = 'h1',
  ...props
}: DialogTitleProps) {
  const ctx = React.useContext(DialogContext)
  return (
    <Heading
      id={id ?? ctx?.titleId}
      className={cn(
        'text-base font-semibold leading-none tracking-tight text-neutral-100 pr-6',
        className
      )}
      {...props}
    />
  )
}

export function DialogDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-xs text-neutral-400', className)} {...props} />
}

export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center justify-end gap-2 mt-6 pt-4 border-t border-neutral-800',
        className
      )}
      {...props}
    />
  )
}
