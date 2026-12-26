import { Eye, X } from 'lucide-react'
import { isDevPreviewAllowed, useDevPreviewStore } from '../stores/devPreviewStore'

/**
 * Only renders when explicitly enabled in development (`VITE_ENABLE_DEV_PREVIEW=true`).
 */
export function PreviewBanner() {
  const enabled = useDevPreviewStore((s) => s.enabled)
  const disablePreview = useDevPreviewStore((s) => s.disablePreview)

  if (!isDevPreviewAllowed || !enabled) {
    return null
  }

  return (
    <div
      role="region"
      aria-label="Development preview notice"
      className="border-b border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)]"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
        <div className="flex items-center gap-2 font-medium">
          <Eye size={14} className="shrink-0" aria-hidden />
          <span>
            <strong className="font-bold">Preview Mode:</strong> Showing sample UI data only.
          </span>
        </div>
        <button
          type="button"
          onClick={disablePreview}
          className="inline-flex items-center gap-1 rounded-md border border-[var(--warning-border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer"
        >
          <X size={12} aria-hidden />
          Exit preview
        </button>
      </div>
    </div>
  )
}
