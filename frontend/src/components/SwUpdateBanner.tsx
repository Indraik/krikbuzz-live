import { RefreshCw, X } from 'lucide-react'
import { usePwaStore } from '../stores/pwaStore'

export function SwUpdateBanner() {
  const updateAvailable = usePwaStore((s) => s.updateAvailable)
  const updateDismissed = usePwaStore((s) => s.updateDismissed)
  const applyUpdate = usePwaStore((s) => s.applyUpdate)
  const dismissUpdate = usePwaStore((s) => s.dismissUpdate)

  if (!updateAvailable || updateDismissed) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
        <p className="font-semibold">A new version of Krikbuzz Live is available.</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={applyUpdate}
            className="inline-flex min-h-[30px] items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            <RefreshCw size={12} aria-hidden />
            Refresh app
          </button>
          <button
            type="button"
            onClick={dismissUpdate}
            aria-label="Dismiss update notification"
            className="inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded-md hover:bg-[var(--surface)]/50 cursor-pointer"
          >
            <X size={14} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  )
}
