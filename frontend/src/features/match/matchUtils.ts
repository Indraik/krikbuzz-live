import type { BallEvent } from '../../types/match'

export function formatRate(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return value.toFixed(2)
}

export function formatStrikeRate(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return value.toFixed(1)
}

export function formatBallLabel(ball: BallEvent): string {
  if (ball.wicketType) return 'W'
  if (ball.extraType === 'WIDE') return ball.extraRuns > 1 ? `${ball.extraRuns}WD` : 'WD'
  if (ball.extraType === 'NO_BALL') return ball.runsOffBat > 0 ? `${ball.runsOffBat}+NB` : 'NB'
  if (ball.extraType === 'BYE') return `${ball.extraRuns}B`
  if (ball.extraType === 'LEG_BYE') return `${ball.extraRuns}LB`
  return ball.label || String(ball.runsOffBat)
}

export function getBallToneClass(ball: BallEvent): string {
  if (ball.wicketType) {
    return 'bg-red-600 text-white border-red-600 dark:bg-red-500/90 dark:border-red-400'
  }
  if (ball.runsOffBat === 6) {
    return 'bg-emerald-700 text-white border-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-400'
  }
  if (ball.runsOffBat === 4) {
    return 'bg-blue-700 text-white border-blue-700 dark:bg-blue-500/90 dark:text-white dark:border-blue-400'
  }
  if (ball.extraType === 'WIDE' || ball.extraType === 'NO_BALL') {
    return 'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning-border)]'
  }
  if (ball.totalRuns === 0) {
    return 'bg-[var(--surface-muted)] text-[var(--text-subtle)] border-[var(--border)]'
  }
  return 'bg-[var(--surface)] text-[var(--text)] border-[var(--border-strong)]'
}

export function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}
