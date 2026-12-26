import { CheckCircle2, Clock, Lock, LogIn, Target, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ErrorAlert } from '../../components/ui/ErrorAlert'
import {
  PREDICTION_BUCKETS,
  type OverPrediction,
  type PredictionBucket,
  type PredictionUiState,
} from '../../types/prediction'

interface PredictionPanelProps {
  inningsNumber: 1 | 2 | null
  overNumber: number | null
  existingPrediction?: OverPrediction | null
  isAuthenticated: boolean
  isAvailable: boolean
  isPreview?: boolean
  forcedState?: PredictionUiState
  onSubmit?: (bucket: PredictionBucket) => void | Promise<void>
  submitting?: boolean
  error?: string | null
  compact?: boolean
}

function resolveUiState({
  forcedState,
  isAvailable,
  isAuthenticated,
  existingPrediction,
  selectedBucket,
}: {
  forcedState?: PredictionUiState
  isAvailable: boolean
  isAuthenticated: boolean
  existingPrediction?: OverPrediction | null
  selectedBucket: PredictionBucket | null
}): PredictionUiState {
  if (forcedState) return forcedState
  if (!isAvailable) return 'unavailable'
  if (!isAuthenticated) return 'unauthenticated'
  if (existingPrediction) {
    if (existingPrediction.outcome === 'CORRECT') return 'correct'
    if (existingPrediction.outcome === 'ADJACENT') return 'adjacent'
    if (existingPrediction.outcome === 'INCORRECT') return 'incorrect'
    return 'locked'
  }
  if (selectedBucket) return 'selected'
  return 'open'
}

export function PredictionPanel({
  inningsNumber,
  overNumber,
  existingPrediction = null,
  isAuthenticated,
  isAvailable,
  isPreview = false,
  forcedState,
  onSubmit,
  submitting = false,
  error = null,
  compact = false,
}: PredictionPanelProps) {
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket | null>(null)

  const state = resolveUiState({
    forcedState,
    isAvailable,
    isAuthenticated,
    existingPrediction,
    selectedBucket,
  })

  const activeBucket = existingPrediction?.bucket ?? selectedBucket
  const isInteractive = state === 'open' || state === 'selected'

  const handleSelect = (bucket: PredictionBucket) => {
    if (!isInteractive || submitting) return
    setSelectedBucket(bucket)
  }

  const handleConfirm = async () => {
    if (!selectedBucket || !onSubmit || submitting) return
    await onSubmit(selectedBucket)
  }

  const stateBadge = (() => {
    switch (state) {
      case 'correct':
        return <Badge variant="emerald">Correct · +10 pts</Badge>
      case 'adjacent':
        return <Badge variant="info">Adjacent · +3 pts</Badge>
      case 'incorrect':
        return <Badge variant="danger">Incorrect · 0 pts</Badge>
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
      case 'unauthenticated':
        return <Badge variant="neutral">Sign in required</Badge>
      case 'unavailable':
        return <Badge variant="neutral">Pending feed</Badge>
    }
  })()

  return (
    <section
      aria-label="Over prediction panel"
      className="surface-card rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
            <Target size={16} className="text-[var(--accent-text)]" aria-hidden />
            Predict this over
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {inningsNumber && overNumber
              ? `Innings ${inningsNumber} · Over ${overNumber} total runs`
              : 'Runs scored in the upcoming over'}
          </p>
        </div>
        {stateBadge}
      </div>

      {/* Exact 3 bucket choices: 0-5, 6-10, 11+ */}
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
            return 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent)]'
          })()

          return (
            <button
              key={bucket}
              type="button"
              role="radio"
              aria-checked={isChosen}
              disabled={!isInteractive || submitting}
              onClick={() => handleSelect(bucket)}
              className={`min-h-[56px] rounded-xl border px-2 py-2.5 text-center transition-colors flex flex-col items-center justify-center gap-0.5 tabular-nums ${
                isInteractive && !submitting ? 'cursor-pointer' : 'cursor-not-allowed'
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

      {error && <ErrorAlert>{error}</ErrorAlert>}

      {/* State-specific feedback */}
      {state === 'unavailable' && (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-muted)]/60 px-3.5 py-3 text-xs leading-relaxed text-[var(--text-muted)]">
          <p className="font-semibold text-[var(--text)]">Predictions open when the match is live</p>
          <p className="mt-0.5">
            Requires the backend prediction endpoint (<code className="text-[11px]">POST /api/matches/{'{id}'}/predictions</code>). No predictions are simulated.
          </p>
        </div>
      )}

      {state === 'unauthenticated' && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-3">
          <p className="text-xs text-[var(--text-muted)]">
            Log in to lock your over prediction and earn leaderboard points.
          </p>
          <Link
            to="/login"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            <LogIn size={14} aria-hidden />
            Log in
          </Link>
        </div>
      )}

      {(state === 'open' || state === 'selected') && (
        <div className="space-y-2">
          <Button
            type="button"
            variant="primary"
            disabled={!selectedBucket || submitting}
            onClick={() => void handleConfirm()}
            className="w-full"
          >
            {submitting
              ? 'Locking prediction…'
              : selectedBucket
                ? `Lock ${selectedBucket} runs${isPreview ? ' (preview)' : ''}`
                : 'Choose a run bucket'}
          </Button>
          {!compact && (
            <p className="text-[11px] text-[var(--text-subtle)] text-center">
              Exact match: 10 pts · Adjacent bucket: 3 pts · Miss: 0 pts
            </p>
          )}
        </div>
      )}

      {state === 'locked' && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3.5 py-2.5 text-xs text-[var(--warning)]"
        >
          <Clock size={15} className="mt-0.5 shrink-0" aria-hidden />
          <p>
            Locked on <strong>{activeBucket} runs</strong>. Result settles automatically when the over completes.
          </p>
        </div>
      )}

      {state === 'correct' && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs text-[var(--accent-text)]"
        >
          <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden />
          <p>
            Exact hit on <strong>{activeBucket} runs</strong>
            {existingPrediction?.actualRuns != null ? ` (actual: ${existingPrediction.actualRuns})` : ''}
            . Awarded <strong>10 points</strong>.
          </p>
        </div>
      )}

      {state === 'adjacent' && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[var(--info-border)] bg-[var(--info-soft)] px-3.5 py-2.5 text-xs text-[var(--info)]"
        >
          <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden />
          <p>
            Close call on <strong>{activeBucket} runs</strong>
            {existingPrediction?.actualRuns != null ? ` (actual: ${existingPrediction.actualRuns})` : ''}
            . Awarded <strong>3 points</strong>.
          </p>
        </div>
      )}

      {state === 'incorrect' && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]"
        >
          <XCircle size={15} className="mt-0.5 shrink-0" aria-hidden />
          <p>
            Predicted <strong>{activeBucket} runs</strong>
            {existingPrediction?.actualRuns != null ? ` (actual: ${existingPrediction.actualRuns})` : ''}
            . <strong>0 points</strong> this over.
          </p>
        </div>
      )}
    </section>
  )
}
