import { Target } from 'lucide-react'
import { LeaderboardPanel } from '../features/leaderboard/LeaderboardPanel'
import { PredictionPanel } from '../features/predictions/PredictionPanel'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useAuthStore } from '../stores/authStore'
import { useDevPreviewStore } from '../stores/devPreviewStore'

export function PredictionsPage() {
  useDocumentTitle('Predictions')
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated')
  const previewEnabled = useDevPreviewStore((s) => s.enabled)
  const previewData = useDevPreviewStore((s) => s.data)
  const selectPreviewBucket = useDevPreviewStore((s) => s.selectPreviewBucket)
  const isPreview = import.meta.env.DEV && previewEnabled && previewData !== null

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
              Pick the run bucket before each over locks: 0–5, 6–10, or 11+.
            </p>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 space-y-4">
          <PredictionPanel
            inningsNumber={isPreview ? previewData.prediction.inningsNumber : null}
            overNumber={isPreview ? previewData.prediction.overNumber : null}
            existingPrediction={isPreview ? previewData.prediction.existing : null}
            isAuthenticated={isPreview ? true : isAuthenticated}
            isAvailable={isPreview}
            isPreview={isPreview}
            onSubmit={isPreview ? (bucket) => selectPreviewBucket(bucket) : undefined}
          />

          {/* In dev preview mode, demonstrate settled UI states clearly labelled as preview */}
          {isPreview && (
            <div className="space-y-3 pt-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--warning)]">
                Dev preview — settled prediction state examples
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {previewData.prediction.sampleHistory.map((item) => (
                  <PredictionPanel
                    key={`${item.inningsNumber}-${item.overNumber}`}
                    inningsNumber={item.inningsNumber}
                    overNumber={item.overNumber}
                    existingPrediction={item}
                    isAuthenticated
                    isAvailable
                    isPreview
                    compact
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <LeaderboardPanel entries={isPreview ? previewData.leaderboard : []} compact limit={5} />
        </div>
      </div>
    </div>
  )
}
