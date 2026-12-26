import { MatchHeader } from '../features/match/MatchHeader'
import { ScorecardTable } from '../features/match/ScorecardTable'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { isDevPreviewAllowed, useDevPreviewStore } from '../stores/devPreviewStore'
import { useMatchStore } from '../stores/matchStore'

export function ScorecardPage() {
  useDocumentTitle('Scorecard')
  const sync = useMatchStore((s) => s.sync)
  const previewEnabled = useDevPreviewStore((s) => s.enabled)
  const previewData = useDevPreviewStore((s) => s.data)

  const isPreview = isDevPreviewAllowed && previewEnabled && previewData !== null
  const scorecard = isPreview ? previewData.scorecard : sync.scorecard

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
      <ScorecardTable
        inningsCards={scorecard?.innings ?? []}
        striker={scorecard?.striker ?? null}
        bowler={scorecard?.bowler ?? null}
      />
    </div>
  )
}
