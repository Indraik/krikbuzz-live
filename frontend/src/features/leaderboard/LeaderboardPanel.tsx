import { ChevronRight, Medal, RefreshCw, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { ErrorAlert } from '../../components/ui/ErrorAlert'
import { Spinner } from '../../components/ui/Spinner'
import type { ApiLeaderboardEntry } from '../../types/leaderboard'
import { findCurrentUserEntry, getUserInitials } from './mappers'

interface LeaderboardPanelProps {
  entries: ApiLeaderboardEntry[]
  currentUserId?: number | null
  loading?: boolean
  error?: string | null
  unavailable?: boolean
  source?: 'none' | 'rest' | 'ws'
  onRetry?: () => void
  compact?: boolean
  limit?: number
}

function AvatarCircle({ name, rank }: { name: string; rank: number }) {
  const tone =
    rank === 1
      ? 'bg-amber-500/15 border-amber-500/50 text-amber-700 dark:text-amber-300'
      : rank === 2
        ? 'bg-slate-400/15 border-slate-400/50 text-slate-700 dark:text-slate-200'
        : rank === 3
          ? 'bg-orange-500/15 border-orange-500/50 text-orange-700 dark:text-orange-300'
          : 'bg-[var(--surface-muted)] border-[var(--border)] text-[var(--text-muted)]'

  return (
    <span
      aria-hidden
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${tone}`}
    >
      {getUserInitials(name)}
    </span>
  )
}

export function LeaderboardPanel({
  entries,
  currentUserId = null,
  loading = false,
  error = null,
  unavailable = false,
  source = 'none',
  onRetry,
  compact = false,
  limit,
}: LeaderboardPanelProps) {
  const rows = limit ? entries.slice(0, limit) : entries
  const topThree = !compact ? entries.slice(0, 3) : []
  const currentUserEntry = findCurrentUserEntry(entries, currentUserId)

  return (
    <section
      aria-label="Prediction leaderboard"
      className="surface-card rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
            <Trophy size={16} className="text-[var(--accent-text)]" aria-hidden />
            {compact ? 'Leaderboard' : 'Match prediction standings'}
          </h2>
          {source === 'ws' && !compact && <Badge variant="emerald">Live</Badge>}
        </div>

        {compact ? (
          <Link
            to="/leaderboard"
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--accent-text)] hover:underline"
          >
            Full table
            <ChevronRight size={14} aria-hidden />
          </Link>
        ) : (
          onRetry && (
            <Button variant="secondary" size="sm" onClick={onRetry} disabled={loading}>
              <RefreshCw size={13} aria-hidden />
              Refresh
            </Button>
          )
        )}
      </div>

      {/* Current user position summary */}
      {currentUserEntry && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-extrabold text-[var(--accent-text)] tabular-nums">
              #{currentUserEntry.rank}
            </span>
            <span className="font-semibold text-[var(--text)] truncate">
              Your position ({currentUserEntry.name})
            </span>
          </div>
          <span className="font-bold text-[var(--accent-text)] tabular-nums">
            {currentUserEntry.points} pts · {currentUserEntry.correctPredictions}/
            {currentUserEntry.totalPredictions} exact
          </span>
        </div>
      )}

      {loading && entries.length === 0 ? (
        <div className="flex items-center justify-center py-8 text-[var(--text-muted)]">
          <Spinner size={18} label="Loading leaderboard…" />
        </div>
      ) : error && entries.length === 0 ? (
        <ErrorAlert title="Unable to load leaderboard">
          <div className="space-y-2">
            <p>{error}</p>
            {onRetry && (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                Retry
              </Button>
            )}
          </div>
        </ErrorAlert>
      ) : unavailable && entries.length === 0 ? (
        <EmptyState
          compact={compact}
          icon={Trophy}
          title="Standings coming soon"
          description="The live leaderboard will appear here once predictions open for this match."
        />
      ) : rows.length === 0 ? (
        <EmptyState
          compact={compact}
          icon={Trophy}
          title="No standings yet"
          description="Rankings appear after the first over predictions settle."
        />
      ) : (
        <div className="space-y-4">
          {/* Top 3 highlight strip on full page */}
          {topThree.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {topThree.map((entry) => {
                const isYou = currentUserId !== null && entry.userId === currentUserId
                return (
                  <div
                    key={entry.userId}
                    className={`rounded-xl border p-3.5 flex items-center gap-3 ${
                      isYou
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border)] bg-[var(--surface-muted)]/60'
                    }`}
                  >
                    <AvatarCircle name={entry.name} rank={entry.rank} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Medal size={13} className="text-[var(--accent-text)] shrink-0" aria-hidden />
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-subtle)] tabular-nums">
                          Rank #{entry.rank}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-[var(--text)] truncate">
                        {entry.name}
                        {isYou && (
                          <span className="ml-1.5 text-[10px] font-bold uppercase text-[var(--accent-text)]">
                            You
                          </span>
                        )}
                      </p>
                      <p className="text-xs tabular-nums text-[var(--text-muted)]">
                        <strong className="text-[var(--text)]">{entry.points} pts</strong> ·{' '}
                        {entry.correctPredictions}/{entry.totalPredictions} exact
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Responsive ranked table */}
          <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[var(--surface-muted)] text-[11px] uppercase tracking-wider text-[var(--text-subtle)]">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold w-12">#</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Fan</th>
                  {!compact && (
                    <>
                      <th scope="col" className="px-2 py-2 font-semibold text-right">Correct</th>
                      <th scope="col" className="px-2 py-2 font-semibold text-right">Total</th>
                    </>
                  )}
                  <th scope="col" className="px-3 py-2 font-semibold text-right">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {rows.map((entry) => {
                  const isYou = currentUserId !== null && entry.userId === currentUserId
                  return (
                    <tr
                      key={entry.userId}
                      className={isYou ? 'bg-[var(--accent-soft)]' : 'bg-[var(--surface)]'}
                    >
                      <td className="px-3 py-2.5 font-bold tabular-nums text-[var(--text-muted)]">
                        {entry.rank}
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AvatarCircle name={entry.name} rank={entry.rank} />
                          <span className="font-semibold text-[var(--text)] truncate max-w-[140px] sm:max-w-none">
                            {entry.name}
                            {isYou && (
                              <span className="ml-1.5 text-[10px] font-bold uppercase text-[var(--accent-text)]">
                                You
                              </span>
                            )}
                          </span>
                        </div>
                      </td>
                      {!compact && (
                        <>
                          <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                            {entry.correctPredictions}
                          </td>
                          <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                            {entry.totalPredictions}
                          </td>
                        </>
                      )}
                      <td className="px-3 py-2.5 text-right font-extrabold tabular-nums text-[var(--text)]">
                        {entry.points}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  )
}
