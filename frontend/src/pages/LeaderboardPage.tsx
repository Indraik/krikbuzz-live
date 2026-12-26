import { Trophy } from 'lucide-react'
import { DEFAULT_MATCH_ID } from '../api/match'
import { LeaderboardPanel } from '../features/leaderboard/LeaderboardPanel'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useAuthStore } from '../stores/authStore'
import { isDevPreviewAllowed, useDevPreviewStore } from '../stores/devPreviewStore'
import { useLeaderboardStore } from '../stores/leaderboardStore'

export function LeaderboardPage() {
  useDocumentTitle('Leaderboard')
  const user = useAuthStore((s) => s.user)

  const lbData = useLeaderboardStore((s) => s.data)
  const lbLoading = useLeaderboardStore((s) => s.loading)
  const lbError = useLeaderboardStore((s) => s.error)
  const lbUnavailable = useLeaderboardStore((s) => s.unavailable)
  const loadLeaderboard = useLeaderboardStore((s) => s.loadLeaderboard)

  const previewEnabled = useDevPreviewStore((s) => s.enabled)
  const previewData = useDevPreviewStore((s) => s.data)
  const isPreview = isDevPreviewAllowed && previewEnabled && previewData !== null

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
              Standings aggregate settled predictions: +10 exact, +3 adjacent, +0 miss.
            </p>
          </div>
        </div>
      </header>

      <LeaderboardPanel
        entries={isPreview ? previewData.leaderboard : lbData.entries}
        currentUserId={isPreview ? 13 : user?.id ?? null}
        loading={!isPreview && lbLoading}
        error={!isPreview ? lbError : null}
        unavailable={!isPreview && lbUnavailable}
        source={isPreview ? 'none' : lbData.source}
        onRetry={() => void loadLeaderboard(DEFAULT_MATCH_ID)}
      />
    </div>
  )
}
