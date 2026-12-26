import { MatchHeader } from '../features/match/MatchHeader'
import { ScorecardTable } from '../features/match/ScorecardTable'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useDevPreviewStore } from '../stores/devPreviewStore'

export function ScorecardPage() {
  useDocumentTitle('Scorecard')
  const previewEnabled = useDevPreviewStore((s) => s.enabled)
  const previewData = useDevPreviewStore((s) => s.data)
  const isPreview = import.meta.env.DEV && previewEnabled && previewData !== null

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <MatchHeader match={isPreview ? previewData.match : null} isPreview={isPreview} />
      </div>
      <ScorecardTable scorecards={isPreview ? previewData.scorecards : []} />
    </div>
  )
}
