import { ArrowLeft, Compass } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

export function NotFoundPage() {
  useDocumentTitle('Page not found')

  return (
    <div className="mx-auto max-w-md py-12 text-center">
      <div className="surface-card rounded-2xl p-8 space-y-4">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--text-muted)]">
          <Compass size={22} aria-hidden />
        </span>
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-[var(--text)]">Page not found</h1>
          <p className="text-sm text-[var(--text-muted)]">
            That route does not exist in Krikbuzz Live.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)]"
        >
          <ArrowLeft size={16} aria-hidden />
          Return to Live Match
        </Link>
      </div>
    </div>
  )
}
