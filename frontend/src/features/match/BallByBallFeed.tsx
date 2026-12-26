import { MessageSquareText, Radio, Sparkles } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import type { ApiBallEvent } from '../../types/match'
import { isAiGeneratedSource, makeCommentaryKey } from '../ask/mappers'
import { BallChip } from './BallChip'
import type { BallCommentaryEntry } from './commentarySync'
import { mapBallDescription } from './mappers'

interface BallByBallFeedProps {
  balls: ApiBallEvent[]
  commentaryByKey?: Record<string, BallCommentaryEntry>
  latestSeq?: number
}

export function BallByBallFeed({
  balls,
  commentaryByKey = {},
  latestSeq,
}: BallByBallFeedProps) {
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
          description="Ball-by-ball updates will appear here once play begins."
        />
      ) : (
        <ol className="divide-y divide-[var(--border)]">
          {ordered.map((ball) => {
            const isNewest = latestSeq === ball.seq
            const attached = commentaryByKey[makeCommentaryKey(ball.sessionId, ball.seq)]
            const displayText = attached ? attached.text : mapBallDescription(ball)
            // Only show AI badge for actual AI-generated/cached commentary — never for FALLBACK.
            const showAiTag = attached ? isAiGeneratedSource(attached.source) : false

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
                      {showAiTag && (
                        <span
                          title="AI commentary"
                          className="inline-flex items-center gap-1 rounded bg-[var(--accent-soft)] border border-[var(--accent-border)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-text)]"
                        >
                          <Sparkles size={9} aria-hidden />
                          AI
                        </span>
                      )}
                      <span className="text-xs font-bold text-[var(--text)]">
                        {ball.totalRuns}/{ball.totalWickets}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--text)]">
                    {displayText}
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
