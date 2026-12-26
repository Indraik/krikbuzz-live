import { InningsSummaryCard } from '../features/ask/InningsSummaryCard'
import { MatchHeader } from '../features/match/MatchHeader'
import { ScorecardTable } from '../features/match/ScorecardTable'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useAiStore } from '../stores/aiStore'
import { isDevPreviewAllowed, useDevPreviewStore } from '../stores/devPreviewStore'
import { useMatchStore } from '../stores/matchStore'

export function ScorecardPage() {
  useDocumentTitle('Scorecard')
  const sync = useMatchStore((s) => s.sync)
  const summaries = useAiStore((s) => s.summaries)
  const summaryLoading = useAiStore((s) => s.summaryLoading)
  const summaryUnavailable = useAiStore((s) => s.summaryUnavailable)
  const previewEnabled = useDevPreviewStore((s) => s.enabled)
  const previewData = useDevPreviewStore((s) => s.data)

  const isPreview = isDevPreviewAllowed && previewEnabled && previewData !== null
  const scorecard = isPreview ? previewData.scorecard : sync.scorecard

  const inn1Summary = isPreview ? previewData.summary ?? null : summaries[1] ?? null
  const inn2Summary = isPreview ? null : summaries[2] ?? null

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <MatchHeader
          match={scorecard?.match ?? null}
          format={scorecard?.format ?? 'T20'}
          oversPerInnings={scorecard?.oversPerInnings ?? 20}
          result={scorecard?.result ?? null}
          isPreview={isPreview}
        />
      </div>

      {(inn1Summary || Boolean(summaryLoading[1]) || Boolean(summaryUnavailable[1])) && (
        <InningsSummaryCard
          innings={1}
          summary={inn1Summary}
          loading={!isPreview && Boolean(summaryLoading[1])}
          unavailable={!isPreview && Boolean(summaryUnavailable[1])}
        />
      )}

      {(inn2Summary || Boolean(summaryLoading[2])) && (
        <InningsSummaryCard
          innings={2}
          summary={inn2Summary}
          loading={!isPreview && Boolean(summaryLoading[2])}
        />
      )}

      <ScorecardTable
        inningsCards={scorecard?.innings ?? []}
        striker={scorecard?.striker ?? null}
        bowler={scorecard?.bowler ?? null}
      />
    </div>
  )
}
