import type { ButtonHTMLAttributes } from 'react'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger'
  loading?: boolean
}

const VARIANTS = {
  primary: 'bg-forest-900 text-cream hover:bg-forest-800',
  secondary: 'border-2 border-forest-900 bg-white text-forest-900 hover:bg-forest-50',
  danger: 'border-2 border-danger-700 bg-white text-danger-700 hover:bg-danger-50',
}

/** While `loading`, the button is disabled, so a double click cannot submit a form twice. */
export function Button({
  variant = 'primary',
  loading = false,
  disabled,
  children,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`w-full rounded-xl px-5 py-3 font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${className}`}
      {...props}
    >
      {loading ? 'Please wait...' : children}
    </button>
  )
}
