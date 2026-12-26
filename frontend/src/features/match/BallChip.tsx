import type { BallEvent } from '../../types/match'
import { formatBallLabel, getBallToneClass } from './matchUtils'

interface BallChipProps {
  ball: BallEvent
  size?: 'sm' | 'md'
}

export function BallChip({ ball, size = 'md' }: BallChipProps) {
  const label = formatBallLabel(ball)
  const tone = getBallToneClass(ball)
  const sizeClass =
    size === 'sm'
      ? 'h-7 min-w-7 px-1.5 text-[11px]'
      : 'h-8 min-w-8 px-2 text-xs'

  const accessibleDesc = ball.wicketType
    ? `Wicket (${ball.wicketType.toLowerCase().replace('_', ' ')})`
    : ball.extraType
      ? `${ball.extraType.toLowerCase().replace('_', ' ')}, ${ball.totalRuns} runs`
      : `${ball.runsOffBat} ${ball.runsOffBat === 1 ? 'run' : 'runs'}`

  return (
    <span
      title={`Over ${ball.overNumber}.${ball.deliveryNumber}: ${accessibleDesc}`}
      aria-label={`Over ${ball.overNumber}.${ball.deliveryNumber}, ${accessibleDesc}`}
      className={`inline-flex items-center justify-center rounded-full border font-bold tabular-nums shrink-0 leading-none ${sizeClass} ${tone}`}
    >
      {label}
    </span>
  )
}
