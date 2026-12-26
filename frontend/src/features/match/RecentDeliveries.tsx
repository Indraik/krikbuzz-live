import type { ApiBallEvent } from '../../types/match'
import { BallChip } from './BallChip'

interface RecentDeliveriesProps {
  balls: ApiBallEvent[]
  latestSeq?: number
}

export function RecentDeliveries({ balls, latestSeq }: RecentDeliveriesProps) {
  const recent = balls.slice(-6)

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:gap-3">
      <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)] shrink-0">
        Last 6 balls
      </span>
      {recent.length === 0 ? (
        <span className="text-xs text-[var(--text-subtle)]">No deliveries recorded yet.</span>
      ) : (
        <div
          role="list"
          aria-label="Recent deliveries"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
        >
          {recent.map((ball) => (
            <div key={ball.seq} role="listitem">
              <BallChip ball={ball} isNew={latestSeq === ball.seq} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
