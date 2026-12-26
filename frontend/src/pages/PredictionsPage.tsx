import { Target } from 'lucide-react'
import { DEFAULT_MATCH_ID } from '../api/match'
import { LeaderboardPanel } from '../features/leaderboard/LeaderboardPanel'
import { PredictionPanel } from '../features/predictions/PredictionPanel'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useAuthStore } from '../stores/authStore'
import { isDevPreviewAllowed, useDevPreviewStore } from '../stores/devPreviewStore'
import { useLeaderboardStore } from '../stores/leaderboardStore'
import { usePredictionStore } from '../stores/predictionStore'

export function PredictionsPage() {
  useDocumentTitle('Predictions')
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated')
  const user = useAuthStore((s) => s.user)

  const predData = usePredictionStore((s) => s.data)
  const predLoading = usePredictionStore((s) => s.loading)
  const predSubmitting = usePredictionStore((s) => s.submitting)
  const predUnavailable = usePredictionStore((s) => s.unavailable)
  const predError = usePredictionStore((s) => s.error)
  const predConflict = usePredictionStore((s) => s.conflictMessage)
  const loadMyPredictions = usePredictionStore((s) => s.loadMyPredictions)
  const submitPred = usePredictionStore((s) => s.submit)

  const lbData = useLeaderboardStore((s) => s.data)
  const lbLoading = useLeaderboardStore((s) => s.loading)
  const lbError = useLeaderboardStore((s) => s.error)
  const lbUnavailable = useLeaderboardStore((s) => s.unavailable)
  const loadLeaderboard = useLeaderboardStore((s) => s.loadLeaderboard)

  const previewEnabled = useDevPreviewStore((s) => s.enabled)
  const previewData = useDevPreviewStore((s) => s.data)
  const selectPreviewBucket = useDevPreviewStore((s) => s.selectPreviewBucket)
  const isPreview = isDevPreviewAllowed && previewEnabled && previewData !== null

  return (
    <div className="space-y-5">
      <header className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-text)]">
            <Target size={18} aria-hidden />
          </span>
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--text)]">
              Over predictions
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              Pick the run bucket before each over locks: 0–5 (+10 exact), 6–10 (+3 adjacent), or 11+.
            </p>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 space-y-4">
          <PredictionPanel
            data={isPreview ? previewData.predictions : predData}
            isAuthenticated={isPreview ? true : isAuthenticated}
            loading={!isPreview && predLoading}
            submitting={!isPreview && predSubmitting}
            unavailable={!isPreview && predUnavailable}
            error={!isPreview ? predError : null}
            conflictMessage={!isPreview ? predConflict : null}
            isPreview={isPreview}
            showHistory
            onRetry={() => void loadMyPredictions(DEFAULT_MATCH_ID)}
            onSubmit={
              isPreview
                ? (_innings, _over, bucket) => {
                    selectPreviewBucket(bucket)
                    return true
                  }
                : (innings, over, bucket) => submitPred(DEFAULT_MATCH_ID, innings, over, bucket)
            }
          />
        </div>

        <div className="lg:col-span-5">
          <LeaderboardPanel
            entries={isPreview ? previewData.leaderboard : lbData.entries}
            currentUserId={isPreview ? 13 : user?.id ?? null}
            loading={!isPreview && lbLoading}
            error={!isPreview ? lbError : null}
            unavailable={!isPreview && lbUnavailable}
            source={isPreview ? 'none' : lbData.source}
            onRetry={() => void loadLeaderboard(DEFAULT_MATCH_ID)}
            compact
            limit={5}
          />
        </div>
      </div>
    </div>
  )
}
