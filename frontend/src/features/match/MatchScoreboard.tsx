import { Activity, Eye } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { useDevPreviewStore } from '../../stores/devPreviewStore'
import type { MatchSummary, TeamInfo } from '../../types/match'
import { MatchHeader } from './MatchHeader'
import { RecentDeliveries } from './RecentDeliveries'
import { formatRate } from './matchUtils'

interface TeamBadgeProps {
  team: TeamInfo | null
  fallbackCode: string
  active?: boolean
}

function TeamBadge({ team, fallbackCode, active = false }: TeamBadgeProps) {
  const code = team?.shortName ?? fallbackCode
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
  match: MatchSummary | null
  isPreview?: boolean
}

export function MatchScoreboard({ match, isPreview = false }: MatchScoreboardProps) {
  const enablePreview = useDevPreviewStore((s) => s.enablePreview)
  const previewLoading = useDevPreviewStore((s) => s.loading)

  return (
    <section
      aria-label="Live scoreboard"
      className="surface-card rounded-2xl p-4 sm:p-6 space-y-5"
    >
      <MatchHeader match={match} isPreview={isPreview} />

      {!match ? (
        <div className="space-y-5">
          {/* Clean, honest structural scoreboard placeholder without fabricated numbers */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <div className="flex -space-x-2">
                <TeamBadge team={null} fallbackCode="TBA" />
                <TeamBadge team={null} fallbackCode="TBA" />
              </div>
              <div>
                <p className="text-base font-bold text-[var(--text)]">Awaiting live fixture feed</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Scores will appear automatically once{' '}
                  <code className="rounded bg-[var(--surface-muted)] px-1 py-0.5 text-[11px]">
                    GET /api/matches
                  </code>{' '}
                  and WebSocket{' '}
                  <code className="rounded bg-[var(--surface-muted)] px-1 py-0.5 text-[11px]">
                    /ws
                  </code>{' '}
                  go live.
                </p>
              </div>
            </div>

            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-4xl sm:text-5xl font-black tracking-tight text-[var(--text-subtle)]">
                — / —
              </span>
              <span className="text-sm font-medium text-[var(--text-subtle)]">(— ov)</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: 'CRR', value: '—' },
              { label: 'RRR', value: '—' },
              { label: 'Target', value: '—' },
              { label: 'Last Seq', value: '—' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                  {stat.label}
                </p>
                <p className="mt-0.5 text-base font-bold tabular-nums text-[var(--text-muted)]">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-4 py-3 text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              <Activity size={15} className="text-[var(--accent-text)] shrink-0" aria-hidden />
              <span>
                No fake scores are shown. Visitors can explore the full match centre layout without signing in.
              </span>
            </div>
            {import.meta.env.DEV && (
              <Button
                variant="secondary"
                size="sm"
                disabled={previewLoading}
                onClick={() => void enablePreview()}
              >
                <Eye size={14} aria-hidden />
                {previewLoading ? 'Loading…' : 'Preview UI (dev only)'}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Primary Score Row */}
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-3 min-w-0">
              {/* Batting team */}
              <div className="flex items-center gap-3 min-w-0">
                <TeamBadge team={match.battingTeam ?? match.teamA} fallbackCode={match.teamA.shortName} active />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-base sm:text-lg font-bold text-[var(--text)] truncate">
                      {match.battingTeam?.name ?? match.teamA.name}
                    </span>
                    <span
                      className="h-2 w-2 rounded-full bg-[var(--accent-text)] shrink-0"
                      title="Currently batting"
                      aria-label="Currently batting"
                    />
                  </div>
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    Innings {match.inningsNumber ?? 1} · Batting
                  </p>
                </div>
              </div>

              {/* Bowling / First innings team summary */}
              <div className="flex items-center gap-3 min-w-0">
                <TeamBadge team={match.bowlingTeam ?? match.teamB} fallbackCode={match.teamB.shortName} />
                <div className="min-w-0">
                  <span className="text-sm font-semibold text-[var(--text-muted)] truncate block">
                    {match.bowlingTeam?.name ?? match.teamB.name}
                  </span>
                  {match.firstInningsScore ? (
                    <p className="text-xs font-semibold tabular-nums text-[var(--text)]">
                      {match.firstInningsScore.runs}/{match.firstInningsScore.wickets}{' '}
                      <span className="font-normal text-[var(--text-muted)]">
                        ({match.firstInningsScore.overs} ov)
                      </span>
                    </p>
                  ) : (
                    <p className="text-xs text-[var(--text-subtle)]">Bowling</p>
                  )}
                </div>
              </div>
            </div>

            {/* Big tabular score */}
            <div className="flex flex-col md:items-end justify-center shrink-0">
              <div
                aria-label={`Score ${match.score} for ${match.wickets} in ${match.overs} overs`}
                className="flex items-baseline gap-2.5 tabular-nums"
              >
                <span className="text-5xl sm:text-6xl font-black tracking-tight text-[var(--text)] leading-none">
                  {match.score}/{match.wickets}
                </span>
                <span className="text-lg sm:text-xl font-semibold text-[var(--text-muted)]">
                  ({match.overs})
                </span>
              </div>
              {match.statusText && (
                <p className="mt-2 text-sm font-semibold text-[var(--accent-text)]">
                  {match.statusText}
                </p>
              )}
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
                Need
              </p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--text)]">
                {match.runsRequired !== null && match.ballsRemaining !== null
                  ? `${match.runsRequired} (${match.ballsRemaining}b)`
                  : '—'}
              </p>
            </div>
          </div>

          <RecentDeliveries balls={match.recentBalls} />
        </div>
      )}
    </section>
  )
}
