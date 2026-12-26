import { ClipboardList } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '../../components/ui/EmptyState'
import type { InningsScorecard } from '../../types/match'
import { formatRate, formatStrikeRate } from './matchUtils'

interface ScorecardTableProps {
  scorecards: InningsScorecard[]
}

export function ScorecardTable({ scorecards }: ScorecardTableProps) {
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(1)

  const currentInnings =
    scorecards.find((s) => s.inningsNumber === selectedInnings) ?? null

  return (
    <section aria-label="Match scorecard" className="surface-card rounded-2xl overflow-hidden">
      {/* Innings selector tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3 sm:px-5">
        <div role="tablist" aria-label="Select innings" className="flex items-center gap-1.5">
          {([1, 2] as const).map((num) => {
            const inn = scorecards.find((s) => s.inningsNumber === num)
            const active = selectedInnings === num
            return (
              <button
                key={num}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSelectedInnings(num)}
                className={`min-h-[40px] rounded-lg px-3.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {inn ? `${inn.battingTeam.shortName} · ${inn.runs}/${inn.wickets}` : `Innings ${num}`}
              </button>
            )
          })}
        </div>

        {currentInnings && (
          <p className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
            {currentInnings.battingTeam.name}: {currentInnings.runs}/{currentInnings.wickets} (
            {currentInnings.overs} ov) · Extras {currentInnings.extras}
          </p>
        )}
      </div>

      <div className="p-4 sm:p-5 space-y-6">
        {!currentInnings ? (
          <EmptyState
            icon={ClipboardList}
            title={`Innings ${selectedInnings} scorecard unavailable`}
            description={
              selectedInnings === 2
                ? 'Second innings batting and bowling figures appear once the chase begins.'
                : 'Detailed batting and bowling tables will populate when match data is served by the backend.'
            }
          />
        ) : (
          <>
            {/* Batting table */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-subtle)]">
                Batting — {currentInnings.battingTeam.name}
              </h3>
              <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                <table className="w-full min-w-[460px] text-left text-xs sm:text-sm">
                  <thead className="bg-[var(--surface-muted)] text-[11px] uppercase tracking-wider text-[var(--text-subtle)]">
                    <tr>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">Player</th>
                      <th scope="col" className="px-2.5 py-2.5 font-semibold text-right">R</th>
                      <th scope="col" className="px-2.5 py-2.5 font-semibold text-right">B</th>
                      <th scope="col" className="px-2.5 py-2.5 font-semibold text-right">4s</th>
                      <th scope="col" className="px-2.5 py-2.5 font-semibold text-right">6s</th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold text-right">SR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {currentInnings.batters.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-[var(--text-subtle)]">
                          No batting entries recorded.
                        </td>
                      </tr>
                    ) : (
                      currentInnings.batters.map((batter) => (
                        <tr key={batter.playerId} className="bg-[var(--surface)]">
                          <td className="px-3.5 py-2.5">
                            <p className="font-semibold text-[var(--text)]">
                              {batter.name}
                              {batter.isOnStrike && (
                                <span className="ml-1 text-[var(--accent-text)] font-bold">*</span>
                              )}
                            </p>
                            <p className="text-[11px] text-[var(--text-subtle)]">
                              {batter.battingStatus === 'OUT'
                                ? batter.dismissal ?? 'out'
                                : batter.battingStatus === 'NOT_OUT'
                                  ? 'not out'
                                  : 'yet to bat'}
                            </p>
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-[var(--text)]">
                            {batter.battingStatus === 'DID_NOT_BAT' ? '—' : batter.runs}
                          </td>
                          <td className="px-2.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                            {batter.battingStatus === 'DID_NOT_BAT' ? '—' : batter.balls}
                          </td>
                          <td className="px-2.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                            {batter.battingStatus === 'DID_NOT_BAT' ? '—' : batter.fours}
                          </td>
                          <td className="px-2.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                            {batter.battingStatus === 'DID_NOT_BAT' ? '—' : batter.sixes}
                          </td>
                          <td className="px-3.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                            {batter.battingStatus === 'DID_NOT_BAT'
                              ? '—'
                              : formatStrikeRate(batter.strikeRate)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Bowling table */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-subtle)]">
                Bowling — {currentInnings.bowlingTeam.name}
              </h3>
              <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                <table className="w-full min-w-[420px] text-left text-xs sm:text-sm">
                  <thead className="bg-[var(--surface-muted)] text-[11px] uppercase tracking-wider text-[var(--text-subtle)]">
                    <tr>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">Player</th>
                      <th scope="col" className="px-2.5 py-2.5 font-semibold text-right">O</th>
                      <th scope="col" className="px-2.5 py-2.5 font-semibold text-right">M</th>
                      <th scope="col" className="px-2.5 py-2.5 font-semibold text-right">R</th>
                      <th scope="col" className="px-2.5 py-2.5 font-semibold text-right">W</th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold text-right">Econ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {currentInnings.bowlers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-[var(--text-subtle)]">
                          No bowling entries recorded.
                        </td>
                      </tr>
                    ) : (
                      currentInnings.bowlers.map((bowler) => (
                        <tr key={bowler.playerId} className="bg-[var(--surface)]">
                          <td className="px-3.5 py-2.5 font-semibold text-[var(--text)]">
                            {bowler.name}
                            {bowler.isCurrent && (
                              <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent-text)] align-middle" />
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                            {bowler.overs}
                          </td>
                          <td className="px-2.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                            {bowler.maidens}
                          </td>
                          <td className="px-2.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                            {bowler.runs}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-[var(--text)]">
                            {bowler.wickets}
                          </td>
                          <td className="px-3.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                            {formatRate(bowler.economy)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
