import { Calendar, Radio } from 'lucide-react'
import { ConnectionBadge } from '../../components/ConnectionBadge'
import { Badge } from '../../components/ui/Badge'
import type { ApiMatchSummary, MatchFormat } from '../../types/match'
import { mapMatchTitle, mapStatusBadgeLabel } from './mappers'

interface MatchHeaderProps {
  match: ApiMatchSummary | null
  format?: MatchFormat
  oversPerInnings?: number
  result?: string | null
  isPreview?: boolean
}

export function MatchHeader({
  match,
  format = 'T20',
  oversPerInnings = 20,
  result = null,
  isPreview = false,
}: MatchHeaderProps) {
  const statusBadge = match ? (
    match.status === 'RUNNING' ? (
      <Badge variant="danger">
        <span className="h-2 w-2 rounded-full bg-current motion-safe:animate-pulse" aria-hidden />
        {mapStatusBadgeLabel(match.status)}
      </Badge>
    ) : match.status === 'COMPLETED' ? (
      <Badge variant="emerald">{mapStatusBadgeLabel(match.status)}</Badge>
    ) : match.status === 'ABANDONED' ? (
      <Badge variant="warning">{mapStatusBadgeLabel(match.status)}</Badge>
    ) : (
      <Badge variant="info">
        <Calendar size={11} aria-hidden />
        {mapStatusBadgeLabel(match.status)}
      </Badge>
    )
  ) : (
    <Badge variant="neutral">
      <Radio size={11} aria-hidden />
      MATCH DEMO
    </Badge>
  )

  return (
    <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border)]">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {statusBadge}
          <Badge variant="neutral">{format}</Badge>
          <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
            {oversPerInnings} overs
          </span>
          {match && match.sessionId !== null && (
            <span className="text-xs text-[var(--text-subtle)] tabular-nums">
              Session #{match.sessionId}
            </span>
          )}
        </div>
        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--text)]">
          {match ? mapMatchTitle(match, format) : 'Krikbuzz Live Match Centre'}
        </h1>
        {result ? (
          <p className="text-xs font-semibold text-[var(--accent-text)]">{result}</p>
        ) : match ? (
          <p className="text-xs text-[var(--text-muted)] tabular-nums">
            {match.id} · Seq #{match.lastSeq} ·{' '}
            {match.status === 'NOT_STARTED'
              ? 'Waiting for the first delivery.'
              : `Innings ${match.innings} · ${match.legalBalls} legal balls`}
          </p>
        ) : (
          <p className="text-xs text-[var(--text-muted)]">
            Connecting to live match scorecard and delivery feed.
          </p>
        )}
      </div>

      <ConnectionBadge showRetry showLastUpdated isPreview={isPreview} />
    </div>
  )
}
