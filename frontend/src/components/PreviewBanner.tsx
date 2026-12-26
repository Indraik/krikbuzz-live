import { Eye, X } from 'lucide-react'
import { useDevPreviewStore } from '../stores/devPreviewStore'

/**
 * Only renders during local development (`import.meta.env.DEV`) when a developer
 * explicitly opts into visual preview fixtures.
 */
export function PreviewBanner() {
  const enabled = useDevPreviewStore((s) => s.enabled)
  const disablePreview = useDevPreviewStore((s) => s.disablePreview)

  if (!import.meta.env.DEV || !enabled) {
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
            <strong className="font-bold">Development Preview Data:</strong>{' '}
            Showing illustrative fixture data for UI review only. Not a live backend feed.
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
