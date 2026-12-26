import type { ApiBallEvent } from '../../types/match'

export function formatRate(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return value.toFixed(2)
}

export function getBallToneClass(ball: ApiBallEvent): string {
  if (ball.wicket) {
    return 'bg-red-600 text-white border-red-600 dark:bg-red-500/90 dark:border-red-400'
  }
  if (ball.runs === 6) {
    return 'bg-emerald-700 text-white border-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-400'
  }
  if (ball.runs === 4) {
    return 'bg-blue-700 text-white border-blue-700 dark:bg-blue-500/90 dark:text-white dark:border-blue-400'
  }
  if (ball.extraType === 'WIDE' || ball.extraType === 'NO_BALL') {
    return 'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning-border)]'
  }
  if (ball.runs === 0 && ball.extras === 0) {
    return 'bg-[var(--surface-muted)] text-[var(--text-subtle)] border-[var(--border)]'
  }
  return 'bg-[var(--surface)] text-[var(--text)] border-[var(--border-strong)]'
}

export function formatShortTime(iso: string | null): string {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    return ''
  }
}

export function formatClockMinute(iso: string | null): string {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}
