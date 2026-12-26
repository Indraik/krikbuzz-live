import { FileText, Sparkles } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Spinner } from '../../components/ui/Spinner'
import type { ApiInningsSummary } from '../../types/ask'
import { isAiGeneratedSource } from './mappers'

interface InningsSummaryCardProps {
  innings: number
  summary: ApiInningsSummary | null
  loading?: boolean
  unavailable?: boolean
  compact?: boolean
}

export function InningsSummaryCard({
  innings,
  summary,
  loading = false,
  unavailable = false,
  compact = false,
}: InningsSummaryCardProps) {
  if (loading && !summary) {
    return (
      <section
        aria-label={`Innings ${innings} summary`}
        className="surface-card rounded-2xl p-4 sm:p-5 flex items-center gap-2 text-[var(--text-muted)]"
      >
        <Spinner size={16} label={`Loading Innings ${innings} summary…`} />
      </section>
    )
  }

  if (!summary) {
    if (unavailable) {
      return (
        <section
          aria-label={`Innings ${innings} summary`}
          className="surface-muted rounded-2xl px-4 py-3 text-xs text-[var(--text-muted)] flex items-center gap-2"
        >
          <FileText size={14} className="shrink-0" aria-hidden />
          <span>Innings {innings} summary is not available yet.</span>
        </section>
      )
    }
    return null
  }

  const isAi = isAiGeneratedSource(summary.source)

  return (
    <section
      aria-label={`Innings ${innings} summary`}
      className={`surface-card rounded-2xl ${compact ? 'p-4' : 'p-4 sm:p-5'} space-y-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
          {isAi ? (
            <Sparkles size={15} className="text-[var(--accent-text)] shrink-0" aria-hidden />
          ) : (
            <FileText size={15} className="text-[var(--text-muted)] shrink-0" aria-hidden />
          )}
          Innings {summary.innings} Summary
        </h3>
        {isAi && <Badge variant="emerald">AI Summary</Badge>}
      </div>

      <p className="text-xs sm:text-sm leading-relaxed text-[var(--text)]">
        {summary.summary}
      </p>

      {summary.highlights.length > 0 && (
        <div className="space-y-1.5 border-t border-[var(--border)] pt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
            Key highlights
          </p>
          <ul className="space-y-1.5">
            {summary.highlights.slice(0, 3).map((point, idx) => (
              <li key={`${summary.innings}-hl-${idx}`} className="flex items-start gap-2 text-xs text-[var(--text-muted)] leading-relaxed">
                <span
                  aria-hidden
                  className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-text)] shrink-0"
                />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
