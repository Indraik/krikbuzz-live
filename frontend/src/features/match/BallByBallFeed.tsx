import { MessageSquareText, Radio } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import type { ApiBallEvent } from '../../types/match'
import { BallChip } from './BallChip'
import { mapBallDescription } from './mappers'

interface BallByBallFeedProps {
  balls: ApiBallEvent[]
  latestSeq?: number
}

export function BallByBallFeed({ balls, latestSeq }: BallByBallFeedProps) {
  const ordered = [...balls].sort((a, b) => b.seq - a.seq)

  return (
    <section aria-label="Ball-by-ball commentary" className="surface-card rounded-2xl p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
          <MessageSquareText size={16} className="text-[var(--accent-text)]" aria-hidden />
          Ball-by-ball feed
        </h2>
        {ordered.length > 0 && (
          <Badge variant="neutral">{ordered.length} recent</Badge>
        )}
      </div>

      {ordered.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="No deliveries yet"
          description="Deliveries appear in sequence order as balls are committed and broadcast over WebSocket."
        />
      ) : (
        <ol className="divide-y divide-[var(--border)]">
          {ordered.map((ball) => {
            const isNewest = latestSeq === ball.seq
            return (
              <li
                key={ball.seq}
                className={`flex items-start gap-3 py-3.5 first:pt-1 last:pb-1 ${
                  isNewest ? 'animate-delivery-in' : ''
                }`}
              >
                <div className="flex flex-col items-center gap-1.5 w-11 shrink-0 pt-0.5">
                  <span className="text-xs font-bold tabular-nums text-[var(--text-muted)]">
                    {ball.overs}
                  </span>
                  <BallChip ball={ball} size="sm" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--text-muted)]">
                      Inn {ball.innings} · {ball.bowler.name} to {ball.striker.name}
                    </p>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="text-[11px] text-[var(--text-subtle)]">
                        #{ball.seq}
                      </span>
                      <span className="text-xs font-bold text-[var(--text)]">
                        {ball.totalRuns}/{ball.totalWickets}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--text)]">
                    {mapBallDescription(ball)}
                  </p>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
