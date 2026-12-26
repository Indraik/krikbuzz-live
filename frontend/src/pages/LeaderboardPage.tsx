import { Trophy } from 'lucide-react'
import { LeaderboardPanel } from '../features/leaderboard/LeaderboardPanel'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useDevPreviewStore } from '../stores/devPreviewStore'

export function LeaderboardPage() {
  useDocumentTitle('Leaderboard')
  const previewEnabled = useDevPreviewStore((s) => s.enabled)
  const previewData = useDevPreviewStore((s) => s.data)
  const isPreview = import.meta.env.DEV && previewEnabled && previewData !== null

  return (
    <div className="space-y-5">
      <header className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-text)]">
            <Trophy size={18} aria-hidden />
          </span>
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--text)]">
              Leaderboard
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              Points are aggregated directly from settled predictions: 10 pts exact, 3 pts adjacent, 0 pts miss.
            </p>
          </div>
        </div>
      </header>

      <LeaderboardPanel entries={isPreview ? previewData.leaderboard : []} />
    </div>
  )
}
