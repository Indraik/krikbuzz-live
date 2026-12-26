import { AlertCircle, AlertTriangle, Info } from 'lucide-react'
import type { ReactNode } from 'react'

type AlertVariant = 'error' | 'warning' | 'info'

interface ErrorAlertProps {
  title?: string
  children: ReactNode
  variant?: AlertVariant
  id?: string
  className?: string
}

const config: Record<AlertVariant, { icon: typeof AlertCircle; styles: string; role: 'alert' | 'status' }> = {
  error: {
    icon: AlertCircle,
    styles: 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]',
    role: 'alert',
  },
  warning: {
    icon: AlertTriangle,
    styles: 'bg-[var(--warning-soft)] border-[var(--warning-border)] text-[var(--warning)]',
    role: 'status',
  },
  info: {
    icon: Info,
    styles: 'bg-[var(--info-soft)] border-[var(--info-border)] text-[var(--info)]',
    role: 'status',
  },
}

export function ErrorAlert({
  title,
  children,
  variant = 'error',
  id,
  className = '',
}: ErrorAlertProps) {
  const { icon: Icon, styles, role } = config[variant]
  return (
    <div
      id={id}
      role={role}
      aria-live={role === 'alert' ? 'assertive' : 'polite'}
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm ${styles} ${className}`}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 leading-relaxed">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  )
}
