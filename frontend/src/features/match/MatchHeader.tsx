import { Calendar, MapPin, Radio } from 'lucide-react'
import { ConnectionBadge } from '../../components/ConnectionBadge'
import { Badge } from '../../components/ui/Badge'
import type { MatchSummary } from '../../types/match'

interface MatchHeaderProps {
  match: MatchSummary | null
  isPreview?: boolean
}

export function MatchHeader({ match, isPreview = false }: MatchHeaderProps) {
  const statusBadge = match ? (
    match.status === 'LIVE' ? (
      <Badge variant="danger">
        <span className="h-2 w-2 rounded-full bg-current motion-safe:animate-pulse" aria-hidden />
        LIVE
      </Badge>
    ) : match.status === 'COMPLETED' ? (
      <Badge variant="neutral">COMPLETED</Badge>
    ) : match.status === 'INNINGS_BREAK' ? (
      <Badge variant="warning">INNINGS BREAK</Badge>
    ) : (
      <Badge variant="info">
        <Calendar size={11} aria-hidden />
        {match.status.replace('_', ' ')}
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
          <Badge variant="neutral">{match?.format ?? 'T20'}</Badge>
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {match ? `${match.oversPerInnings} overs` : 'Match ID: demo'}
          </span>
        </div>
        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--text)]">
          {match ? match.title : 'Krikbuzz Live Match Centre'}
        </h1>
        <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <MapPin size={13} className="shrink-0" aria-hidden />
          <span className="truncate">
            {match
              ? match.venue
              : 'Live match stream and replay APIs are awaiting backend activation.'}
          </span>
        </p>
      </div>

      <ConnectionBadge showRetry isPreview={isPreview} />
    </div>
  )
}
