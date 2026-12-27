import { WifiOff } from 'lucide-react'
import { formatShortTime } from '../features/match/matchUtils'
import { useMatchStore } from '../stores/matchStore'
import { usePwaStore } from '../stores/pwaStore'

export function OfflineBanner() {
  const isOnline = usePwaStore((s) => s.isOnline)
  const connectionStatus = useMatchStore((s) => s.connectionStatus)
  const hasSnapshot = useMatchStore((s) => s.sync.hasSnapshot)
  const lastUpdatedAt = useMatchStore((s) => s.sync.lastUpdatedAt)
  const isCached = useMatchStore((s) => s.isOfflineSnapshot)

  const showOffline = !isOnline || connectionStatus === 'OFFLINE'
  if (!showOffline) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)]"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
        <div className="flex items-center gap-2 font-semibold">
          <WifiOff size={14} className="shrink-0" aria-hidden />
          <span>
            {hasSnapshot || isCached
              ? "You're offline. Showing the last saved score."
              : "You're offline. Connect once to save the scorecard for offline viewing."}
          </span>
        </div>
        {lastUpdatedAt && (
          <span className="tabular-nums opacity-90 whitespace-nowrap">
            Last updated {formatShortTime(lastUpdatedAt)}
          </span>
        )}
      </div>
    </div>
  )
}
