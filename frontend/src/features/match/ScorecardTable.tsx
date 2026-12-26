import { ClipboardList } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '../../components/ui/EmptyState'
import type { ApiInningsCard, Participant } from '../../types/match'
import { mapBattingStrikeRate } from './mappers'
import { formatRate } from './matchUtils'

interface ScorecardTableProps {
  inningsCards: ApiInningsCard[]
  striker?: Participant | null
  bowler?: Participant | null
}

export function ScorecardTable({ inningsCards, striker = null, bowler = null }: ScorecardTableProps) {
  const [selectedInnings, setSelectedInnings] = useState<number>(1)

  const currentInnings =
    inningsCards.find((s) => s.innings === selectedInnings) ?? null

  return (
    <section aria-label="Match scorecard" className="surface-card rounded-2xl overflow-hidden">
      {/* Innings selector tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3 sm:px-5">
        <div role="tablist" aria-label="Select innings" className="flex items-center gap-1.5">
          {[1, 2].map((num) => {
            const inn = inningsCards.find((s) => s.innings === num)
            const active = selectedInnings === num
            return (
              <button
                key={num}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSelectedInnings(num)}
                className={`min-h-[40px] rounded-lg px-3.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                  active
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {inn ? `${inn.battingTeam.shortCode} · ${inn.runs}/${inn.wickets}` : `Innings ${num}`}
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
                : 'Batting and bowling tables populate once the first delivery is recorded.'
            }
          />
        ) : (
          <>
            {/* Innings Summary Bar */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/70 px-4 py-2.5 text-xs tabular-nums">
              <span>
                <span className="text-[var(--text-subtle)]">Status:</span>{' '}
                <strong className="text-[var(--text)]">
                  {currentInnings.status === 'RUNNING'
                    ? 'In progress'
                    : currentInnings.status === 'COMPLETED'
                      ? 'Completed'
                      : 'Abandoned'}
                </strong>
              </span>
              <span>
                <span className="text-[var(--text-subtle)]">CRR:</span>{' '}
                <strong className="text-[var(--text)]">{formatRate(currentInnings.currentRunRate)}</strong>
              </span>
              {currentInnings.target !== null && (
                <span>
                  <span className="text-[var(--text-subtle)]">Target:</span>{' '}
                  <strong className="text-[var(--text)]">{currentInnings.target}</strong>
                </span>
              )}
              {currentInnings.remainingRuns !== null && (
                <span>
                  <span className="text-[var(--text-subtle)]">Remaining:</span>{' '}
                  <strong className="text-[var(--text)]">
                    {currentInnings.remainingRuns} off {currentInnings.remainingBalls} balls
                  </strong>
                </span>
              )}
              <span>
                <span className="text-[var(--text-subtle)]">Extras:</span>{' '}
                <strong className="text-[var(--text)]">{currentInnings.extras}</strong>
              </span>
            </div>

            {/* Batting Table */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-subtle)]">
                Batting — {currentInnings.battingTeam.name} ({currentInnings.battingTeam.shortCode})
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
                    {currentInnings.batting.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-[var(--text-subtle)]">
                          No batting entries recorded.
                        </td>
                      </tr>
                    ) : (
                      currentInnings.batting.map((entry) => {
                        const isOnStrike =
                          currentInnings.status === 'RUNNING' && striker?.id === entry.player.id
                        return (
                          <tr key={entry.player.id} className="bg-[var(--surface)]">
                            <td className="px-3.5 py-2.5">
                              <p className="font-semibold text-[var(--text)]">
                                {entry.player.name}
                                {isOnStrike && (
                                  <span className="ml-1 text-[var(--accent-text)] font-bold">*</span>
                                )}
                              </p>
                              <p className="text-[11px] text-[var(--text-subtle)]">
                                {entry.out ? 'out' : 'not out'}
                              </p>
                            </td>
                            <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-[var(--text)]">
                              {entry.runs}
                            </td>
                            <td className="px-2.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                              {entry.balls}
                            </td>
                            <td className="px-2.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                              {entry.fours}
                            </td>
                            <td className="px-2.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                              {entry.sixes}
                            </td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                              {mapBattingStrikeRate(entry.runs, entry.balls)}
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Bowling Table */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-subtle)]">
                Bowling — {currentInnings.bowlingTeam.name} ({currentInnings.bowlingTeam.shortCode})
              </h3>
              <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                <table className="w-full min-w-[460px] text-left text-xs sm:text-sm">
                  <thead className="bg-[var(--surface-muted)] text-[11px] uppercase tracking-wider text-[var(--text-subtle)]">
                    <tr>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">Player</th>
                      <th scope="col" className="px-2.5 py-2.5 font-semibold text-right">O</th>
                      <th scope="col" className="px-2.5 py-2.5 font-semibold text-right">R</th>
                      <th scope="col" className="px-2.5 py-2.5 font-semibold text-right">W</th>
                      <th scope="col" className="px-2.5 py-2.5 font-semibold text-right">Wd</th>
                      <th scope="col" className="px-2.5 py-2.5 font-semibold text-right">Nb</th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold text-right">Econ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {currentInnings.bowling.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-6 text-center text-[var(--text-subtle)]">
                          No bowling entries recorded.
                        </td>
                      </tr>
                    ) : (
                      currentInnings.bowling.map((entry) => {
                        const isCurrent =
                          currentInnings.status === 'RUNNING' && bowler?.id === entry.player.id
                        return (
                          <tr key={entry.player.id} className="bg-[var(--surface)]">
                            <td className="px-3.5 py-2.5 font-semibold text-[var(--text)]">
                              {entry.player.name}
                              {isCurrent && (
                                <span
                                  className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent-text)] align-middle"
                                  title="Current bowler"
                                />
                              )}
                            </td>
                            <td className="px-2.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                              {entry.overs}
                            </td>
                            <td className="px-2.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                              {entry.runs}
                            </td>
                            <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-[var(--text)]">
                              {entry.wickets}
                            </td>
                            <td className="px-2.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                              {entry.wides}
                            </td>
                            <td className="px-2.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                              {entry.noBalls}
                            </td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                              {formatRate(entry.economy)}
                            </td>
                          </tr>
                        )
                      })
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
