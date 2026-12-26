import { AlertTriangle, LoaderCircle, Radio, RefreshCw, WifiOff } from 'lucide-react'
import { formatShortTime } from '../features/match/matchUtils'
import { useMatchStore } from '../stores/matchStore'

interface ConnectionBadgeProps {
  showRetry?: boolean
  isPreview?: boolean
  showLastUpdated?: boolean
}

export function ConnectionBadge({
  showRetry = false,
  isPreview = false,
  showLastUpdated = false,
}: ConnectionBadgeProps) {
  const connectionStatus = useMatchStore((s) => s.connectionStatus)
  const transport = useMatchStore((s) => s.connectionTransport)
  const lastUpdatedAt = useMatchStore((s) => s.sync.lastUpdatedAt)
  const retry = useMatchStore((s) => s.retry)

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

  const label = (() => {
    switch (connectionStatus) {
      case 'LIVE':
        return 'LIVE'
      case 'CONNECTING':
        return 'CONNECTING'
      case 'RECONNECTING':
        return transport === 'polling' ? 'RECONNECTING' : 'RECONNECTING'
      case 'OFFLINE':
        return 'OFFLINE'
      case 'ERROR':
        return 'ERROR'
    }
  })()

  const toneClass = (() => {
    switch (connectionStatus) {
      case 'LIVE':
        return 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
      case 'RECONNECTING':
        return 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)]'
      case 'OFFLINE':
      case 'ERROR':
        return 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
      case 'CONNECTING':
        return 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
    }
  })()

  const Icon = (() => {
    switch (connectionStatus) {
      case 'LIVE':
        return Radio
      case 'CONNECTING':
      case 'RECONNECTING':
        return LoaderCircle
      case 'OFFLINE':
        return WifiOff
      case 'ERROR':
        return AlertTriangle
    }
  })()

  const isDisconnectedOrError =
    connectionStatus === 'OFFLINE' ||
    connectionStatus === 'ERROR' ||
    connectionStatus === 'RECONNECTING'

  const showTimestamp = showLastUpdated && lastUpdatedAt && isDisconnectedOrError
  const tooltip =
    connectionStatus === 'RECONNECTING' && transport === 'polling'
      ? 'Reconnecting live updates (checking periodically in the meantime)'
      : undefined

  return (
    <div className="inline-flex items-center gap-2 flex-wrap">
      <span
        role="status"
        aria-live="polite"
        title={tooltip}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-wide whitespace-nowrap ${toneClass}`}
      >
        <Icon
          size={12}
          aria-hidden
          className={
            connectionStatus === 'CONNECTING' || connectionStatus === 'RECONNECTING'
              ? 'motion-safe:animate-spin shrink-0'
              : 'shrink-0'
          }
        />
        <span>{label}</span>
      </span>

      {showTimestamp && (
        <span className="text-[11px] tabular-nums text-[var(--text-subtle)] whitespace-nowrap">
          Last update {formatShortTime(lastUpdatedAt)}
        </span>
      )}

      {showRetry && isDisconnectedOrError && (
        <button
          type="button"
          onClick={() => void retry()}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
          aria-label="Retry live match connection"
        >
          <RefreshCw size={12} aria-hidden />
          Retry
        </button>
      )}
    </div>
  )
}
