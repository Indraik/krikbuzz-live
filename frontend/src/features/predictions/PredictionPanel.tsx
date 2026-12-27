import {
  Ban,
  CheckCircle2,
  Clock,
  Lock,
  LogIn,
  Target,
  UserPlus,
  XCircle,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { ErrorAlert } from '../../components/ui/ErrorAlert'
import { Spinner } from '../../components/ui/Spinner'
import { usePwaStore } from '../../stores/pwaStore'
import {
  PREDICTION_BUCKETS,
  type MyPredictionsResponse,
  type PredictionBucket,
  type PredictionHistoryItem,
  type PredictionUiState,
} from '../../types/prediction'
import {
  derivePredictionOutcome,
  formatPredictionPoints,
  getBucketRangeLabel,
} from './mappers'

interface PredictionPanelProps {
  data: MyPredictionsResponse | null
  isAuthenticated: boolean
  loading?: boolean
  submitting?: boolean
  unavailable?: boolean
  error?: string | null
  conflictMessage?: string | null
  onSubmit?: (
    innings: number,
    over: number,
    bucket: PredictionBucket,
  ) => Promise<boolean> | boolean | void
  onRetry?: () => void
  isPreview?: boolean
  compact?: boolean
  showHistory?: boolean
}

function resolveUiState(params: {
  loading: boolean
  unavailable: boolean
  isAuthenticated: boolean
  data: MyPredictionsResponse | null
  selectedBucket: PredictionBucket | null
}): PredictionUiState {
  const { loading, unavailable, isAuthenticated, data, selectedBucket } = params
  if (!isAuthenticated) return 'unauthenticated'
  if (unavailable) return 'unavailable'
  if (loading && !data) return 'loading'
  if (!data) return 'no_over'

  if (data.currentPrediction) {
    const outcome = derivePredictionOutcome(data.currentPrediction)
    if (outcome === 'CORRECT') return 'correct'
    if (outcome === 'ADJACENT') return 'adjacent'
    if (outcome === 'INCORRECT') return 'incorrect'
    if (outcome === 'VOID') return 'void'
    return 'locked'
  }

  if (!data.canPredict || data.eligibleOver === null || data.innings === null) {
    return 'no_over'
  }

  return selectedBucket ? 'selected' : 'open'
}

function HistoryRow({ item }: { item: PredictionHistoryItem }) {
  const outcome = derivePredictionOutcome(item)
  const badgeVariant =
    outcome === 'CORRECT'
      ? 'emerald'
      : outcome === 'ADJACENT'
        ? 'info'
        : outcome === 'INCORRECT'
          ? 'danger'
          : outcome === 'VOID'
            ? 'neutral'
            : 'warning'

  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-xs">
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-[var(--text)] tabular-nums">
            Inn {item.innings} · Over {item.over}
          </span>
          <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-semibold text-[var(--text-muted)] tabular-nums">
            Pick: {item.bucket}
          </span>
        </div>
        {item.status === 'SCORED' && item.actualRuns !== null && (
          <p className="text-[11px] text-[var(--text-subtle)] tabular-nums">
            Actual: {item.actualRuns} runs{item.actualBucket ? ` (${item.actualBucket})` : ''}
          </p>
        )}
        {item.status === 'VOID' && (
          <p className="text-[11px] text-[var(--text-subtle)]">Over did not complete (voided)</p>
        )}
      </div>

      <Badge variant={badgeVariant} className="tabular-nums shrink-0">
        {formatPredictionPoints(item)}
      </Badge>
    </li>
  )
}

export function PredictionPanel({
  data,
  isAuthenticated,
  loading = false,
  submitting = false,
  unavailable = false,
  error = null,
  conflictMessage = null,
  onSubmit,
  onRetry,
  isPreview = false,
  compact = false,
  showHistory = false,
}: PredictionPanelProps) {
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket | null>(null)
  const isOnline = usePwaStore((s) => s.isOnline)

  const state = resolveUiState({ loading, unavailable, isAuthenticated, data, selectedBucket })
  const activeBucket = data?.currentPrediction?.bucket ?? selectedBucket
  const isInteractive = isOnline && (state === 'open' || state === 'selected') && !submitting

  const headingOver = data?.currentPrediction?.over ?? data?.eligibleOver ?? null
  const headingInnings = data?.currentPrediction?.innings ?? data?.innings ?? null

  const handleConfirm = async () => {
    if (!isInteractive || !selectedBucket || !data || data.innings === null || data.eligibleOver === null) {
      return
    }
    if (!onSubmit) return
    const ok = await onSubmit(data.innings, data.eligibleOver, selectedBucket)
    if (ok) {
      setSelectedBucket(null)
    }
  }

  const stateBadge = (() => {
    switch (state) {
      case 'loading':
        return <Badge variant="neutral">Loading</Badge>
      case 'correct':
        return <Badge variant="emerald">Correct · +10</Badge>
      case 'adjacent':
        return <Badge variant="info">Adjacent · +3</Badge>
      case 'incorrect':
        return <Badge variant="danger">Incorrect · +0</Badge>
      case 'void':
        return <Badge variant="neutral">Void</Badge>
      case 'locked':
        return (
          <Badge variant="warning">
            <Lock size={11} aria-hidden />
            Locked
          </Badge>
        )
      case 'open':
      case 'selected':
        return <Badge variant="emerald">Open</Badge>
      case 'no_over':
        return <Badge variant="neutral">Closed</Badge>
      case 'unauthenticated':
        return <Badge variant="neutral">Sign in required</Badge>
      case 'unavailable':
        return <Badge variant="neutral">Coming soon</Badge>
    }
  })()

  const historyItems = data?.history ?? []
  const visibleHistory = compact ? historyItems.slice(0, 3) : historyItems

  return (
    <section
      aria-label="Over prediction panel"
      className="surface-card rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
            <Target size={16} className="text-[var(--accent-text)] shrink-0" aria-hidden />
            <span>{headingOver !== null ? `Predict Over ${headingOver}` : 'Predict this over'}</span>
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {headingInnings !== null && headingOver !== null
              ? `Innings ${headingInnings} · Over ${headingOver} total runs`
              : 'Pick runs scored in the next eligible over'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {isAuthenticated && data !== null && (
            <Badge variant="emerald" className="tabular-nums">
              {data.totalPoints} pts
            </Badge>
          )}
          {stateBadge}
        </div>
      </div>

      {/* Three exact bucket cards: 0-5, 6-10, 11+ */}
      <div
        role="radiogroup"
        aria-label="Predicted runs bucket for this over"
        className="grid grid-cols-3 gap-2"
      >
        {PREDICTION_BUCKETS.map((bucket) => {
          const isChosen = activeBucket === bucket
          const bucketStyle = (() => {
            if (!isChosen) {
              return isInteractive
                ? 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]'
                : 'border-[var(--border)] bg-[var(--surface-muted)]/60 text-[var(--text-subtle)]'
            }
            if (state === 'correct') {
              return 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent)]'
            }
            if (state === 'adjacent') {
              return 'border-[var(--info)] bg-[var(--info-soft)] text-[var(--info)] ring-1 ring-[var(--info)]'
            }
            if (state === 'incorrect') {
              return 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)] ring-1 ring-[var(--danger)]'
            }
            if (state === 'locked') {
              return 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)] ring-1 ring-[var(--warning-border)]'
            }
            if (state === 'void') {
              return 'border-[var(--border-strong)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
            }
            return 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent)]'
          })()

          return (
            <button
              key={bucket}
              type="button"
              role="radio"
              aria-checked={isChosen}
              aria-label={getBucketRangeLabel(bucket)}
              disabled={!isInteractive}
              onClick={() => isInteractive && setSelectedBucket(bucket)}
              className={`min-h-[60px] rounded-xl border px-2 py-2.5 text-center transition-colors flex flex-col items-center justify-center gap-0.5 tabular-nums ${
                isInteractive ? 'cursor-pointer' : 'cursor-not-allowed'
              } ${bucketStyle}`}
            >
              <span className="text-base font-extrabold leading-tight">{bucket}</span>
              <span className="text-[10px] font-medium uppercase tracking-wider opacity-80">
                runs
              </span>
            </button>
          )
        })}
      </div>

      {conflictMessage && (
        <ErrorAlert variant="warning" title="Prediction could not be saved">
          {conflictMessage}
        </ErrorAlert>
      )}

      {error && (
        <ErrorAlert title="Prediction error">
          <div className="space-y-2">
            <p>{error}</p>
            {onRetry && (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                Retry
              </Button>
            )}
          </div>
        </ErrorAlert>
      )}

      {/* State-specific content */}
      {state === 'loading' && (
        <div className="flex items-center justify-center py-3 text-[var(--text-muted)]">
          <Spinner size={16} label="Checking prediction eligibility…" />
        </div>
      )}

      {state === 'unauthenticated' && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 space-y-2.5">
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Sign in to predict overs, earn points, and appear on the live leaderboard.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/login"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              <LogIn size={14} aria-hidden />
              Log in
            </Link>
            <Link
              to="/signup"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-hover)]"
            >
              <UserPlus size={14} aria-hidden />
              Sign up
            </Link>
          </div>
        </div>
      )}

      {state === 'unavailable' && (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-muted)]/60 px-3.5 py-3 text-xs leading-relaxed text-[var(--text-muted)]">
          <p className="font-semibold text-[var(--text)]">Predictions coming soon</p>
          <p className="mt-0.5">
            Live over predictions are not open for this match right now. Check back shortly.
          </p>
        </div>
      )}

      {state === 'no_over' && (
        <EmptyState
          compact
          icon={Clock}
          title="No over open right now"
          description="A new prediction window opens automatically before the next eligible over."
        />
      )}

      {(state === 'open' || state === 'selected') && (
        <div className="space-y-2">
          <Button
            type="button"
            variant="primary"
            disabled={!isOnline || !selectedBucket || submitting}
            onClick={() => void handleConfirm()}
            className="w-full"
          >
            {!isOnline ? (
              'Offline — predictions paused'
            ) : submitting ? (
              <Spinner size={16} label="Confirming prediction…" />
            ) : selectedBucket ? (
              `Confirm prediction: ${selectedBucket} runs${isPreview ? ' (preview)' : ''}`
            ) : (
              'Select a bucket to confirm'
            )}
          </Button>
          <p className="text-[11px] text-[var(--text-subtle)] text-center tabular-nums">
            {!isOnline
              ? 'Predictions are not queued offline.'
              : 'Exact bucket: +10 · Adjacent: +3 · Miss: +0'}
          </p>
        </div>
      )}

      {state === 'locked' && data?.currentPrediction && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3.5 py-2.5 text-xs text-[var(--warning)]"
        >
          <Lock size={15} className="mt-0.5 shrink-0" aria-hidden />
          <p>
            Prediction locked on <strong>{data.currentPrediction.bucket} runs</strong>. Status:{' '}
            <strong>PENDING</strong> — settles automatically when Over {data.currentPrediction.over} completes.
          </p>
        </div>
      )}

      {state === 'correct' && data?.currentPrediction && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs text-[var(--accent-text)]"
        >
          <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden />
          <p>
            Correct pick on <strong>{data.currentPrediction.bucket} runs</strong>
            {data.currentPrediction.actualRuns !== null
              ? ` (actual: ${data.currentPrediction.actualRuns} runs)`
              : ''}
            . Awarded <strong>+10 points</strong>.
          </p>
        </div>
      )}

      {state === 'adjacent' && data?.currentPrediction && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[var(--info-border)] bg-[var(--info-soft)] px-3.5 py-2.5 text-xs text-[var(--info)]"
        >
          <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden />
          <p>
            Adjacent pick on <strong>{data.currentPrediction.bucket} runs</strong>
            {data.currentPrediction.actualRuns !== null
              ? ` (actual: ${data.currentPrediction.actualRuns} runs)`
              : ''}
            . Awarded <strong>+3 points</strong>.
          </p>
        </div>
      )}

      {state === 'incorrect' && data?.currentPrediction && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]"
        >
          <XCircle size={15} className="mt-0.5 shrink-0" aria-hidden />
          <p>
            Missed on <strong>{data.currentPrediction.bucket} runs</strong>
            {data.currentPrediction.actualRuns !== null
              ? ` (actual: ${data.currentPrediction.actualRuns} runs)`
              : ''}
            . Awarded <strong>+0 points</strong>.
          </p>
        </div>
      )}

      {state === 'void' && data?.currentPrediction && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]"
        >
          <Ban size={15} className="mt-0.5 shrink-0" aria-hidden />
          <p>
            Prediction for Over {data.currentPrediction.over} ({data.currentPrediction.bucket} runs) is{' '}
            <strong>VOID</strong>.
          </p>
        </div>
      )}

      {/* Prediction History */}
      {showHistory && isAuthenticated && !unavailable && (
        <div className="space-y-2 border-t border-[var(--border)] pt-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-subtle)]">
              Prediction history
            </h3>
            {historyItems.length > 0 && (
              <span className="text-[11px] tabular-nums text-[var(--text-subtle)]">
                {historyItems.length} {historyItems.length === 1 ? 'entry' : 'entries'}
              </span>
            )}
          </div>
          {visibleHistory.length === 0 ? (
            <p className="text-xs text-[var(--text-subtle)]">
              Your submitted and settled over predictions will appear here.
            </p>
          ) : (
            <ul className="space-y-2">
              {visibleHistory.map((item) => (
                <HistoryRow key={item.id} item={item} />
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
