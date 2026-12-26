import { ChevronRight, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../../components/ui/EmptyState'
import type { LeaderboardEntry } from '../../types/leaderboard'

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[]
  compact?: boolean
  limit?: number
}

export function LeaderboardPanel({ entries, compact = false, limit }: LeaderboardPanelProps) {
  const rows = limit ? entries.slice(0, limit) : entries

  return (
    <section
      aria-label="Prediction leaderboard"
      className="surface-card rounded-2xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
          <Trophy size={16} className="text-[var(--accent-text)]" aria-hidden />
          {compact ? 'Leaderboard' : 'Match prediction standings'}
        </h2>
        {compact && (
          <Link
            to="/leaderboard"
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--accent-text)] hover:underline"
          >
            Full table
            <ChevronRight size={14} aria-hidden />
          </Link>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          compact={compact}
          icon={Trophy}
          title="No standings yet"
          description="Rankings are summed from settled over predictions via GET /api/matches/{id}/leaderboard."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[var(--surface-muted)] text-[11px] uppercase tracking-wider text-[var(--text-subtle)]">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold w-12">#</th>
                <th scope="col" className="px-2 py-2 font-semibold">Fan</th>
                {!compact && (
                  <>
                    <th scope="col" className="px-2 py-2 font-semibold text-right">Exact</th>
                    <th scope="col" className="px-2 py-2 font-semibold text-right">Picks</th>
                  </>
                )}
                <th scope="col" className="px-3 py-2 font-semibold text-right">Pts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {rows.map((entry) => (
                <tr
                  key={entry.userId}
                  className={
                    entry.isCurrentUser
                      ? 'bg-[var(--accent-soft)]'
                      : 'bg-[var(--surface)]'
                  }
                >
                  <td className="px-3 py-2.5 font-bold tabular-nums text-[var(--text-muted)]">
                    {entry.rank}
                  </td>
                  <td className="px-2 py-2.5 font-semibold text-[var(--text)]">
                    <span className="truncate block max-w-[160px] sm:max-w-none">
                      {entry.userName}
                      {entry.isCurrentUser && (
                        <span className="ml-1.5 text-[10px] font-bold uppercase text-[var(--accent-text)]">
                          You
                        </span>
                      )}
                    </span>
                  </td>
                  {!compact && (
                    <>
                      <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                        {entry.correctCount}
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                        {entry.predictionsCount}
                      </td>
                    </>
                  )}
                  <td className="px-3 py-2.5 text-right font-extrabold tabular-nums text-[var(--text)]">
                    {entry.points}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
