import { AlertTriangle, Eye, RefreshCw, Zap } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { useDevPreviewStore } from '../../stores/devPreviewStore'
import type {
  ApiBallEvent,
  ApiMatchSummary,
  ApiScorecardResponse,
  DeliveryFlashKind,
  TeamSide,
} from '../../types/match'
import { MatchHeader } from './MatchHeader'
import { RecentDeliveries } from './RecentDeliveries'
import { formatRate } from './matchUtils'

interface TeamBadgeProps {
  team: TeamSide | null
  fallbackCode: string
  active?: boolean
}

function TeamBadge({ team, fallbackCode, active = false }: TeamBadgeProps) {
  const code = team?.shortCode ?? fallbackCode
  return (
    <span
      aria-hidden
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-xs font-black tracking-tight ${
        active
          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-text)]'
          : 'bg-[var(--surface-muted)] border-[var(--border)] text-[var(--text)]'
      }`}
    >
      {code}
    </span>
  )
}

interface MatchScoreboardProps {
  match: ApiMatchSummary | null
  scorecard: ApiScorecardResponse | null
  recentBalls: ApiBallEvent[]
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  flash?: DeliveryFlashKind
  flashKey?: number
  liveAnnouncement?: string
  isPreview?: boolean
}

function ScoreboardSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading scoreboard">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-[var(--surface-muted)]" />
            <div className="space-y-1.5">
              <div className="h-4 w-32 rounded bg-[var(--surface-muted)]" />
              <div className="h-3 w-20 rounded bg-[var(--surface-muted)]" />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-[var(--surface-muted)]" />
            <div className="h-4 w-28 rounded bg-[var(--surface-muted)]" />
          </div>
        </div>
        <div className="h-14 w-44 rounded-lg bg-[var(--surface-muted)]" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-16 rounded-xl bg-[var(--surface-muted)]" />
        ))}
      </div>
    </div>
  )
}

export function MatchScoreboard({
  match,
  scorecard,
  recentBalls,
  loading = false,
  error = null,
  onRetry,
  flash = null,
  flashKey = 0,
  liveAnnouncement = '',
  isPreview = false,
}: MatchScoreboardProps) {
  const enablePreview = useDevPreviewStore((s) => s.enablePreview)
  const previewLoading = useDevPreviewStore((s) => s.loading)

  const currentCard =
    scorecard && match && match.innings > 0
      ? scorecard.innings.find((card) => card.innings === match.innings) ?? null
      : null

  const firstInningsCard =
    scorecard && match && match.innings === 2
      ? scorecard.innings.find((card) => card.innings === 1) ?? null
      : null

  const flashBanner = (() => {
    if (!flash) return null
    if (flash === 'wicket') {
      return { text: 'WICKET', className: 'bg-red-600 text-white' }
    }
    if (flash === 'six') {
      return { text: 'SIX', className: 'bg-emerald-600 text-white' }
    }
    if (flash === 'four') {
      return { text: 'FOUR', className: 'bg-blue-600 text-white' }
    }
    return null
  })()

  return (
    <section
      aria-label="Live scoreboard"
      className={`surface-card rounded-2xl p-4 sm:p-6 space-y-5 transition-colors ${
        flash === 'wicket'
          ? 'border-red-500/70'
          : flash === 'six'
            ? 'border-emerald-500/70'
            : flash === 'four'
              ? 'border-blue-500/70'
              : ''
      }`}
    >
      {/* Concise polite screen-reader announcement for latest ball only */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>

      <MatchHeader
        match={match}
        format={scorecard?.format ?? 'T20'}
        oversPerInnings={scorecard?.oversPerInnings ?? 20}
        result={scorecard?.result ?? null}
        isPreview={isPreview}
      />

      {loading && !match ? (
        <ScoreboardSkeleton />
      ) : error && !match ? (
        <div className="space-y-4">
          <div
            role="alert"
            className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] p-4 text-sm text-[var(--danger)]"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden />
              <div className="space-y-0.5">
                <p className="font-semibold">Unable to load live match data</p>
                <p className="text-xs opacity-90">{error}</p>
              </div>
            </div>
            {onRetry && (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                <RefreshCw size={14} aria-hidden />
                Retry
              </Button>
            )}
          </div>

          {import.meta.env.DEV && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-4 py-3 text-xs text-[var(--text-muted)]">
              <span>No fake scores are shown when the backend is unavailable.</span>
              <Button
                variant="secondary"
                size="sm"
                disabled={previewLoading}
                onClick={() => void enablePreview()}
              >
                <Eye size={14} aria-hidden />
                {previewLoading ? 'Loading…' : 'Preview UI (dev only)'}
              </Button>
            </div>
          )}
        </div>
      ) : !match ? null : (
        <div className="space-y-5">
          {/* Primary Score Row */}
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-3 min-w-0">
              {/* Batting / Team A */}
              <div className="flex items-center gap-3 min-w-0">
                <TeamBadge
                  team={match.battingTeam ?? match.teamA}
                  fallbackCode={match.teamA.shortCode}
                  active={match.status === 'RUNNING'}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-base sm:text-lg font-bold text-[var(--text)] truncate">
                      {match.battingTeam?.name ?? match.teamA.name}
                    </span>
                    {match.status === 'RUNNING' && (
                      <span
                        className="h-2 w-2 rounded-full bg-[var(--accent-text)] shrink-0"
                        title="Currently batting"
                        aria-label="Currently batting"
                      />
                    )}
                    {scorecard?.freeHit && match.status === 'RUNNING' && (
                      <Badge variant="warning">
                        <Zap size={10} aria-hidden />
                        FREE HIT
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    {match.status === 'NOT_STARTED'
                      ? 'Scheduled · Waiting to start'
                      : `Innings ${match.innings} · ${match.status === 'RUNNING' ? 'Batting' : 'Final'}`}
                  </p>
                </div>
              </div>

              {/* Bowling / Team B + First Innings Score if chase */}
              <div className="flex items-center gap-3 min-w-0">
                <TeamBadge
                  team={match.bowlingTeam ?? match.teamB}
                  fallbackCode={match.teamB.shortCode}
                />
                <div className="min-w-0">
                  <span className="text-sm font-semibold text-[var(--text-muted)] truncate block">
                    {match.bowlingTeam?.name ?? match.teamB.name}
                  </span>
                  {firstInningsCard ? (
                    <p className="text-xs font-semibold tabular-nums text-[var(--text)]">
                      {firstInningsCard.runs}/{firstInningsCard.wickets}{' '}
                      <span className="font-normal text-[var(--text-muted)]">
                        ({firstInningsCard.overs} ov)
                      </span>
                    </p>
                  ) : (
                    <p className="text-xs text-[var(--text-subtle)]">
                      {match.status === 'NOT_STARTED' ? 'Ready' : 'Bowling'}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Big Tabular Team Score */}
            <div className="flex flex-col md:items-end justify-center shrink-0">
              <div className="flex items-center gap-2.5">
                {flashBanner && (
                  <span
                    key={flashKey}
                    aria-hidden
                    className={`rounded-md px-2 py-1 text-xs font-black tracking-wider animate-delivery-in ${flashBanner.className}`}
                  >
                    {flashBanner.text}
                  </span>
                )}
                <div
                  key={`score-${flashKey}`}
                  aria-label={`Score ${match.runs} for ${match.wickets} in ${match.overs} overs`}
                  className={`flex items-baseline gap-2.5 tabular-nums ${
                    flash ? 'animate-score-pop' : ''
                  }`}
                >
                  <span className="text-5xl sm:text-6xl font-black tracking-tight text-[var(--text)] leading-none">
                    {match.runs}/{match.wickets}
                  </span>
                  <span className="text-lg sm:text-xl font-semibold text-[var(--text-muted)]">
                    ({match.overs})
                  </span>
                </div>
              </div>

              {scorecard?.result ? (
                <p className="mt-2 text-sm font-bold text-[var(--accent-text)]">
                  {scorecard.result}
                </p>
              ) : currentCard?.remainingRuns !== null &&
                currentCard?.remainingRuns !== undefined &&
                match.status === 'RUNNING' ? (
                <p className="mt-2 text-sm font-semibold text-[var(--accent-text)] tabular-nums">
                  Need {currentCard.remainingRuns}{' '}
                  {currentCard.remainingRuns === 1 ? 'run' : 'runs'} in{' '}
                  {currentCard.remainingBalls}{' '}
                  {currentCard.remainingBalls === 1 ? 'ball' : 'balls'}
                </p>
              ) : null}
            </div>
          </div>

          {/* Match Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                CRR
              </p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--text)]">
                {formatRate(match.currentRunRate)}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                RRR
              </p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--text)]">
                {formatRate(match.requiredRunRate)}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                Target
              </p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--text)]">
                {match.target ?? '—'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                {currentCard?.remainingRuns !== null && currentCard?.remainingRuns !== undefined
                  ? 'Remaining'
                  : 'Legal balls'}
              </p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--text)]">
                {currentCard?.remainingRuns !== null && currentCard?.remainingRuns !== undefined
                  ? `${currentCard.remainingRuns} (${currentCard.remainingBalls}b)`
                  : match.legalBalls}
              </p>
            </div>
          </div>

          <RecentDeliveries balls={recentBalls} latestSeq={match.lastSeq} />
        </div>
      )}
    </section>
  )
}
