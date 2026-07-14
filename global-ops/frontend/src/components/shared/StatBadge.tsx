const variantStyles: Record<string, string> = {
  primary: 'bg-secondary-container text-on-secondary-container',
  success: 'bg-tertiary-fixed text-on-tertiary-fixed-variant',
  warning: 'bg-amber-100 text-amber-800',
  danger: 'bg-error-container text-on-error-container',
  default: 'bg-surface-variant text-on-surface-variant',
}

interface StatBadgeProps {
  label: string
  variant?: 'primary' | 'success' | 'warning' | 'danger' | 'default'
}

export default function StatBadge({ label, variant = 'default' }: StatBadgeProps) {
  return (
    <span className={`inline-block rounded-lg px-sm py-xs text-[10px] font-bold uppercase tracking-tighter ${variantStyles[variant] || variantStyles.default}`}>
      {label}
    </span>
  )
}
