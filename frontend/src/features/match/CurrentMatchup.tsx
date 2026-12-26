import { CircleDot, Users } from 'lucide-react'
import { EmptyState } from '../../components/ui/EmptyState'
import type { BatterSnapshot, BowlerSnapshot } from '../../types/match'
import { formatRate, formatStrikeRate } from './matchUtils'

interface CurrentMatchupProps {
  batters: BatterSnapshot[]
  bowler: BowlerSnapshot | null
}

export function CurrentMatchup({ batters, bowler }: CurrentMatchupProps) {
  const hasData = batters.length > 0 || bowler !== null

  return (
    <section aria-label="Current batters and bowler" className="surface-card rounded-2xl p-4 sm:p-5">
      <h2 className="text-sm font-bold text-[var(--text)] mb-3 flex items-center gap-2">
        <Users size={16} className="text-[var(--accent-text)]" aria-hidden />
        At the crease
      </h2>

      {!hasData ? (
        <EmptyState
          compact
          icon={CircleDot}
          title="No active matchup"
          description="Current batters and bowler statistics appear once an innings is underway."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {/* Current Batters */}
          <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--surface-muted)] text-[var(--text-subtle)] uppercase tracking-wider">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">Batter</th>
                  <th scope="col" className="px-2 py-2 font-semibold text-right">R</th>
                  <th scope="col" className="px-2 py-2 font-semibold text-right">B</th>
                  <th scope="col" className="px-2 py-2 font-semibold text-right">4s</th>
                  <th scope="col" className="px-2 py-2 font-semibold text-right">6s</th>
                  <th scope="col" className="px-3 py-2 font-semibold text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {batters.map((batter) => (
                  <tr key={batter.playerId} className="bg-[var(--surface)]">
                    <td className="px-3 py-2.5 font-semibold text-[var(--text)] whitespace-nowrap">
                      <span>{batter.name}</span>
                      {batter.isOnStrike && (
                        <span
                          className="ml-1 text-[var(--accent-text)] font-bold"
                          title="On strike"
                          aria-label="on strike"
                        >
                          *
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-right font-bold tabular-nums text-[var(--text)]">
                      {batter.runs}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                      {batter.balls}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                      {batter.fours}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                      {batter.sixes}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                      {formatStrikeRate(batter.strikeRate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Current Bowler */}
          <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--surface-muted)] text-[var(--text-subtle)] uppercase tracking-wider">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">Bowler</th>
                  <th scope="col" className="px-2 py-2 font-semibold text-right">O</th>
                  <th scope="col" className="px-2 py-2 font-semibold text-right">M</th>
                  <th scope="col" className="px-2 py-2 font-semibold text-right">R</th>
                  <th scope="col" className="px-2 py-2 font-semibold text-right">W</th>
                  <th scope="col" className="px-3 py-2 font-semibold text-right">Econ</th>
                </tr>
              </thead>
              <tbody>
                {bowler ? (
                  <tr className="bg-[var(--surface)]">
                    <td className="px-3 py-2.5 font-semibold text-[var(--text)] whitespace-nowrap">
                      {bowler.name}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                      {bowler.overs}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                      {bowler.maidens}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                      {bowler.runs}
                    </td>
                    <td className="px-2 py-2.5 text-right font-bold tabular-nums text-[var(--text)]">
                      {bowler.wickets}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                      {formatRate(bowler.economy)}
                    </td>
                  </tr>
                ) : (
                  <tr className="bg-[var(--surface)]">
                    <td colSpan={6} className="px-3 py-4 text-center text-[var(--text-subtle)]">
                      No active bowler
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  )
}
