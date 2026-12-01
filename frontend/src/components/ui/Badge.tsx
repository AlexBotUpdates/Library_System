import * as React from 'react'
import { cn } from '../../lib/utils'

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'secondary' | 'outline' | 'muted'
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  const variantStyles = {
    default: 'border-neutral-700 bg-neutral-800 text-neutral-200',
    secondary: 'border-neutral-800 bg-neutral-900 text-neutral-300',
    outline: 'border-neutral-800 text-neutral-400 bg-transparent',
    muted: 'border-transparent bg-neutral-900/60 text-neutral-400',
  }

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-medium transition-colors select-none',
        variantStyles[variant],
        className
      )}
      {...props}
    />
  )
}
