import { MessageSquareText, Radio } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import type { BallEvent } from '../../types/match'
import { BallChip } from './BallChip'

interface BallByBallFeedProps {
  balls: BallEvent[]
}

export function BallByBallFeed({ balls }: BallByBallFeedProps) {
  const ordered = [...balls].sort((a, b) => b.seq - a.seq)

  return (
    <section aria-label="Ball-by-ball commentary" className="surface-card rounded-2xl p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
          <MessageSquareText size={16} className="text-[var(--accent-text)]" aria-hidden />
          Ball-by-ball commentary
        </h2>
        {ordered.length > 0 && (
          <Badge variant="neutral">{ordered.length} deliveries</Badge>
        )}
      </div>

      {ordered.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="No deliveries yet"
          description="Live commentary streams in sequence order as balls are recorded by the backend. Replay after reconnect uses /api/matches/{id}/balls?since={seq}."
        />
      ) : (
        <ol className="divide-y divide-[var(--border)]" aria-live="polite">
          {ordered.map((ball) => (
            <li key={ball.seq} className="flex items-start gap-3 py-3.5 first:pt-1 last:pb-1">
              <div className="flex flex-col items-center gap-1.5 w-11 shrink-0 pt-0.5">
                <span className="text-xs font-bold tabular-nums text-[var(--text-muted)]">
                  {ball.overNumber}.{ball.deliveryNumber}
                </span>
                <BallChip ball={ball} size="sm" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[var(--text-muted)]">
                    {ball.bowlerName} to {ball.batterName}
                  </p>
                  <div className="flex items-center gap-2">
                    {ball.commentarySource && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                        {ball.commentarySource === 'CACHED_AI' ? 'AI' : ball.commentarySource === 'GENERATED' ? 'AI' : 'Auto'}
                      </span>
                    )}
                    <span className="text-xs font-bold tabular-nums text-[var(--text)]">
                      {ball.scoreAfter}/{ball.wicketsAfter}
                    </span>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-[var(--text)]">{ball.commentary}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
