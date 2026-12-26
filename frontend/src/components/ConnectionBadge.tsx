import { Activity, LoaderCircle, RefreshCw, WifiOff } from 'lucide-react'
import { useHealthStore } from '../stores/matchStore'

interface ConnectionBadgeProps {
  showRetry?: boolean
  isPreview?: boolean
}

export function ConnectionBadge({ showRetry = false, isPreview = false }: ConnectionBadgeProps) {
  const healthStatus = useHealthStore((s) => s.healthStatus)
  const checkBackendHealth = useHealthStore((s) => s.checkBackendHealth)

  if (isPreview) {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--warning-border)] bg-[var(--warning-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--warning)] whitespace-nowrap"
      >
        <span className="h-2 w-2 rounded-full bg-current" aria-hidden />
        Preview data
      </span>
    )
  }

  const label =
    healthStatus === 'checking'
      ? 'Checking API…'
      : healthStatus === 'online'
        ? 'API connected · Feed pending'
        : 'Backend offline'

  const toneClass =
    healthStatus === 'online'
      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
      : healthStatus === 'offline'
        ? 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
        : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]'

  const Icon =
    healthStatus === 'checking'
      ? LoaderCircle
      : healthStatus === 'online'
        ? Activity
        : WifiOff

  return (
    <div className="inline-flex items-center gap-1.5 flex-wrap">
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${toneClass}`}
      >
        <Icon
          size={13}
          aria-hidden
          className={healthStatus === 'checking' ? 'motion-safe:animate-spin shrink-0' : 'shrink-0'}
        />
        <span>{label}</span>
      </span>
      {showRetry && healthStatus !== 'checking' && (
        <button
          type="button"
          onClick={() => void checkBackendHealth()}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
          aria-label="Recheck backend connection"
        >
          <RefreshCw size={12} aria-hidden />
          Retry
        </button>
      )}
    </div>
  )
}
