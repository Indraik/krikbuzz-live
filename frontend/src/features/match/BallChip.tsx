import type { ApiBallEvent } from '../../types/match'
import { mapBallLabel } from './mappers'
import { getBallToneClass } from './matchUtils'

interface BallChipProps {
  ball: ApiBallEvent
  size?: 'sm' | 'md'
  isNew?: boolean
}

export function BallChip({ ball, size = 'md', isNew = false }: BallChipProps) {
  const label = mapBallLabel(ball)
  const tone = getBallToneClass(ball)
  const sizeClass =
    size === 'sm' ? 'h-7 min-w-7 px-1.5 text-[11px]' : 'h-8 min-w-8 px-2 text-xs'

  const accessibleDesc = ball.wicket
    ? `Wicket${ball.wicketType ? ` (${ball.wicketType.toLowerCase().replace('_', ' ')})` : ''}`
    : ball.extraType !== 'NONE'
      ? `${ball.extraType.toLowerCase().replace('_', ' ')}, ${ball.extras} extras`
      : `${ball.runs} ${ball.runs === 1 ? 'run' : 'runs'}`

  return (
    <span
      title={`Over ${ball.over}.${ball.deliveryNumber}: ${accessibleDesc}`}
      aria-label={`Over ${ball.over}.${ball.deliveryNumber}, ${accessibleDesc}`}
      className={`inline-flex items-center justify-center rounded-full border font-bold tabular-nums shrink-0 leading-none ${sizeClass} ${tone} ${
        isNew ? 'animate-delivery-in' : ''
      }`}
    >
      {label}
    </span>
  )
}
