import { CircleDot, Users } from 'lucide-react'
import { EmptyState } from '../../components/ui/EmptyState'
import type { ApiScorecardResponse } from '../../types/match'
import { mapBattingStrikeRate } from './mappers'
import { formatRate } from './matchUtils'

interface CurrentMatchupProps {
  scorecard: ApiScorecardResponse | null
}

export function CurrentMatchup({ scorecard }: CurrentMatchupProps) {
  const currentCard =
    scorecard && scorecard.match.innings > 0
      ? scorecard.innings.find((card) => card.innings === scorecard.match.innings) ?? null
      : null

  const activeBatters = [
    scorecard?.striker ? { participant: scorecard.striker, isOnStrike: true } : null,
    scorecard?.nonStriker ? { participant: scorecard.nonStriker, isOnStrike: false } : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null)

  const activeBowler = scorecard?.bowler ?? null
  const bowlerRow =
    activeBowler && currentCard
      ? currentCard.bowling.find((b) => b.player.id === activeBowler.id) ?? null
      : null

  const hasData = activeBatters.length > 0 || activeBowler !== null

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
          description={
            scorecard?.match.status === 'COMPLETED'
              ? 'This match session has completed.'
              : 'Current batters and bowler figures appear while an innings is in progress.'
          }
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
                {activeBatters.map(({ participant, isOnStrike }) => {
                  const row = currentCard?.batting.find((b) => b.player.id === participant.id)
                  const runs = row?.runs ?? 0
                  const balls = row?.balls ?? 0
                  return (
                    <tr key={participant.id} className="bg-[var(--surface)]">
                      <td className="px-3 py-2.5 font-semibold text-[var(--text)] whitespace-nowrap">
                        <span>{participant.name}</span>
                        {isOnStrike && (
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
                        {runs}
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                        {balls}
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                        {row?.fours ?? 0}
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                        {row?.sixes ?? 0}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                        {mapBattingStrikeRate(runs, balls)}
                      </td>
                    </tr>
                  )
                })}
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
                  <th scope="col" className="px-2 py-2 font-semibold text-right">R</th>
                  <th scope="col" className="px-2 py-2 font-semibold text-right">W</th>
                  <th scope="col" className="px-2 py-2 font-semibold text-right">Wd</th>
                  <th scope="col" className="px-2 py-2 font-semibold text-right">Nb</th>
                  <th scope="col" className="px-3 py-2 font-semibold text-right">Econ</th>
                </tr>
              </thead>
              <tbody>
                {activeBowler ? (
                  <tr className="bg-[var(--surface)]">
                    <td className="px-3 py-2.5 font-semibold text-[var(--text)] whitespace-nowrap">
                      {activeBowler.name}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                      {bowlerRow?.overs ?? '0.0'}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                      {bowlerRow?.runs ?? 0}
                    </td>
                    <td className="px-2 py-2.5 text-right font-bold tabular-nums text-[var(--text)]">
                      {bowlerRow?.wickets ?? 0}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                      {bowlerRow?.wides ?? 0}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                      {bowlerRow?.noBalls ?? 0}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                      {formatRate(bowlerRow?.economy ?? 0)}
                    </td>
                  </tr>
                ) : (
                  <tr className="bg-[var(--surface)]">
                    <td colSpan={7} className="px-3 py-4 text-center text-[var(--text-subtle)]">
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
