import * as React from 'react'
import { cn } from '../../lib/utils'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive'
  size?: 'default' | 'sm' | 'lg' | 'icon'
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', ...props }, ref) => {
    const variantStyles = {
      default: 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200 active:bg-neutral-300 font-medium',
      secondary: 'bg-neutral-800 text-neutral-100 hover:bg-neutral-700 active:bg-neutral-600',
      outline: 'border border-neutral-800 bg-transparent text-neutral-200 hover:bg-neutral-900 hover:text-neutral-100',
      ghost: 'bg-transparent text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100',
      destructive: 'bg-neutral-900 border border-neutral-700 text-neutral-100 hover:bg-neutral-800',
    }

    const sizeStyles = {
      default: 'h-9 px-4 py-2 text-sm',
      sm: 'h-8 px-3 text-xs',
      lg: 'h-10 px-6 text-sm',
      icon: 'h-9 w-9 p-0 inline-flex items-center justify-center',
    }

    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400 disabled:pointer-events-none disabled:opacity-40 select-none whitespace-nowrap cursor-pointer',
          variantStyles[variant],
          sizeStyles[size],
          className
        )}
        {...props}
      />
    )
  }
)
Button.displayName = 'Button'
