import { Activity, ClipboardList, MessageCircle, Sparkles, Target } from 'lucide-react'
import { useState } from 'react'
import { DEFAULT_MATCH_ID } from '../api/match'
import { AskMatchPanel } from '../features/ask/AskMatchPanel'
import { InningsSummaryCard } from '../features/ask/InningsSummaryCard'
import { FanChatPanel } from '../features/chat/FanChatPanel'
import { LeaderboardPanel } from '../features/leaderboard/LeaderboardPanel'
import { BallByBallFeed } from '../features/match/BallByBallFeed'
import { CurrentMatchup } from '../features/match/CurrentMatchup'
import { MatchScoreboard } from '../features/match/MatchScoreboard'
import { ScorecardTable } from '../features/match/ScorecardTable'
import { PredictionPanel } from '../features/predictions/PredictionPanel'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useAiStore } from '../stores/aiStore'
import { useAuthStore } from '../stores/authStore'
import { useChatStore } from '../stores/chatStore'
import { isDevPreviewAllowed, useDevPreviewStore } from '../stores/devPreviewStore'
import { useLeaderboardStore } from '../stores/leaderboardStore'
import { useMatchStore } from '../stores/matchStore'
import { usePredictionStore } from '../stores/predictionStore'

type MobileTab = 'live' | 'scorecard' | 'predictions' | 'chat' | 'ask'

const MOBILE_TABS: { id: MobileTab; label: string; icon: typeof Activity }[] = [
  { id: 'live', label: 'Live', icon: Activity },
  { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
  { id: 'predictions', label: 'Predict', icon: Target },
  { id: 'chat', label: 'Chat', icon: MessageCircle },
  { id: 'ask', label: 'Ask AI', icon: Sparkles },
]

export function MatchCentrePage() {
  useDocumentTitle('Live Match')
  const [activeTab, setActiveTab] = useState<MobileTab>('live')

  const authStatus = useAuthStore((s) => s.status)
  const user = useAuthStore((s) => s.user)
  const isAuthenticated = authStatus === 'authenticated'

  const sync = useMatchStore((s) => s.sync)
  const initialLoading = useMatchStore((s) => s.initialLoading)
  const error = useMatchStore((s) => s.error)
  const retry = useMatchStore((s) => s.retry)
  const flash = useMatchStore((s) => s.flash)
  const flashKey = useMatchStore((s) => s.flashKey)
  const liveAnnouncement = useMatchStore((s) => s.liveAnnouncement)

  const predData = usePredictionStore((s) => s.data)
  const predLoading = usePredictionStore((s) => s.loading)
  const predSubmitting = usePredictionStore((s) => s.submitting)
  const predUnavailable = usePredictionStore((s) => s.unavailable)
  const predError = usePredictionStore((s) => s.error)
  const predConflict = usePredictionStore((s) => s.conflictMessage)
  const loadMyPredictions = usePredictionStore((s) => s.loadMyPredictions)
  const submitPred = usePredictionStore((s) => s.submit)

  const lbData = useLeaderboardStore((s) => s.data)
  const lbLoading = useLeaderboardStore((s) => s.loading)
  const lbError = useLeaderboardStore((s) => s.error)
  const lbUnavailable = useLeaderboardStore((s) => s.unavailable)
  const loadLeaderboard = useLeaderboardStore((s) => s.loadLeaderboard)

  const chatMessages = useChatStore((s) => s.messages)
  const chatLoading = useChatStore((s) => s.loading)
  const chatSending = useChatStore((s) => s.sending)
  const chatUnavailable = useChatStore((s) => s.unavailable)
  const chatErrorKind = useChatStore((s) => s.errorKind)
  const chatErrorMessage = useChatStore((s) => s.errorMessage)
  const chatRetryUntilMs = useChatStore((s) => s.retryUntilMs)
  const loadChatHistory = useChatStore((s) => s.loadHistory)
  const sendChatMessage = useChatStore((s) => s.sendMessage)

  const commentaryByKey = useAiStore((s) => s.commentary.byKey)
  const summaries = useAiStore((s) => s.summaries)
  const summaryLoading = useAiStore((s) => s.summaryLoading)
  const askMessages = useAiStore((s) => s.askMessages)
  const askLoading = useAiStore((s) => s.askLoading)
  const askUnavailable = useAiStore((s) => s.askUnavailable)
  const askError = useAiStore((s) => s.askError)
  const lastFailedQuestion = useAiStore((s) => s.lastFailedQuestion)
  const askQuestion = useAiStore((s) => s.ask)
  const retryLastQuestion = useAiStore((s) => s.retryLastQuestion)
  const clearAsk = useAiStore((s) => s.clearConversation)

  const previewEnabled = useDevPreviewStore((s) => s.enabled)
  const previewData = useDevPreviewStore((s) => s.data)
  const selectPreviewBucket = useDevPreviewStore((s) => s.selectPreviewBucket)

  const isPreview = isDevPreviewAllowed && previewEnabled && previewData !== null
  const scorecard = isPreview ? previewData.scorecard : sync.scorecard
  const match = isPreview ? previewData.scorecard.match : sync.match
  const recentBalls = isPreview ? previewData.scorecard.lastSix : sync.recentBalls
  const feedBalls = isPreview ? previewData.scorecard.lastSix : sync.feedBalls
  const leaderboard = isPreview ? previewData.leaderboard : lbData.entries
  const activeChatMessages = isPreview ? previewData.chatMessages : chatMessages
  const predictionData = isPreview ? previewData.predictions : predData

  const predictionElement = (compact: boolean) => (
    <PredictionPanel
      data={predictionData}
      isAuthenticated={isPreview ? true : isAuthenticated}
      loading={!isPreview && predLoading}
      submitting={!isPreview && predSubmitting}
      unavailable={!isPreview && predUnavailable}
      error={!isPreview ? predError : null}
      conflictMessage={!isPreview ? predConflict : null}
      isPreview={isPreview}
      compact={compact}
      onRetry={() => void loadMyPredictions(DEFAULT_MATCH_ID)}
      onSubmit={
        isPreview
          ? (_innings, _over, bucket) => {
              selectPreviewBucket(bucket)
              return true
            }
          : (innings, over, bucket) => submitPred(DEFAULT_MATCH_ID, innings, over, bucket)
      }
    />
  )

  const leaderboardElement = (
    <LeaderboardPanel
      entries={leaderboard}
      currentUserId={isPreview ? 13 : user?.id ?? null}
      loading={!isPreview && lbLoading}
      error={!isPreview ? lbError : null}
      unavailable={!isPreview && lbUnavailable}
      source={isPreview ? 'none' : lbData.source}
      onRetry={() => void loadLeaderboard(DEFAULT_MATCH_ID)}
      compact
      limit={5}
    />
  )

  const innings1Summary = isPreview ? previewData.summary ?? null : summaries[1] ?? null

  const askElement = (
    <AskMatchPanel
      innings={match?.innings ?? 1}
      messages={isPreview ? previewData.askMessages ?? [] : askMessages}
      isAuthenticated={isPreview ? true : isAuthenticated}
      loading={!isPreview && askLoading}
      unavailable={!isPreview && askUnavailable}
      error={!isPreview ? askError : null}
      canRetry={!isPreview && Boolean(lastFailedQuestion)}
      onAsk={isPreview ? undefined : (q) => askQuestion(DEFAULT_MATCH_ID, q)}
      onRetry={isPreview ? undefined : () => retryLastQuestion(DEFAULT_MATCH_ID)}
      onClear={isPreview ? undefined : clearAsk}
    />
  )

  const chatElement = (
    <FanChatPanel
      messages={activeChatMessages}
      currentUserId={isPreview ? 13 : user?.id ?? null}
      isAuthenticated={isPreview ? true : isAuthenticated}
      loading={!isPreview && chatLoading}
      sending={!isPreview && chatSending}
      unavailable={!isPreview && chatUnavailable}
      errorKind={!isPreview ? chatErrorKind : 'none'}
      errorMessage={!isPreview ? chatErrorMessage : null}
      retryUntilMs={!isPreview ? chatRetryUntilMs : null}
      onRetry={() => void loadChatHistory(DEFAULT_MATCH_ID)}
      onSend={
        isPreview
          ? undefined
          : (text) => sendChatMessage(DEFAULT_MATCH_ID, text)
      }
    />
  )

  return (
    <div className="space-y-4 lg:space-y-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5 items-start">
        {/* Main Column */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          <MatchScoreboard
            match={match}
            scorecard={scorecard}
            recentBalls={recentBalls}
            loading={!isPreview && initialLoading}
            error={!isPreview ? error : null}
            onRetry={() => void retry()}
            flash={isPreview ? null : flash}
            flashKey={flashKey}
            liveAnnouncement={isPreview ? '' : liveAnnouncement}
            isPreview={isPreview}
          />

          {/* Mobile Tab Bar */}
          <div
            role="tablist"
            aria-label="Match sections"
            className="flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
          >
            {MOBILE_TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id
              return (
                <button
                  key={id}
                  id={`tab-${id}`}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  aria-controls={`panel-${id}`}
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Icon size={15} aria-hidden />
                  {label}
                </button>
              )
            })}
          </div>

          {/* Mobile Active Tab Panel */}
          <div className="lg:hidden space-y-4">
            {activeTab === 'live' && (
              <div id="panel-live" role="tabpanel" aria-labelledby="tab-live" className="space-y-4">
                <CurrentMatchup scorecard={scorecard} />
                {innings1Summary && (
                  <InningsSummaryCard
                    innings={1}
                    summary={innings1Summary}
                    loading={!isPreview && Boolean(summaryLoading[1])}
                    compact
                  />
                )}
                <BallByBallFeed
                  balls={feedBalls}
                  commentaryByKey={isPreview ? {} : commentaryByKey}
                  latestSeq={match?.lastSeq}
                />
              </div>
            )}
            {activeTab === 'scorecard' && (
              <div id="panel-scorecard" role="tabpanel" aria-labelledby="tab-scorecard">
                <ScorecardTable
                  inningsCards={scorecard?.innings ?? []}
                  striker={scorecard?.striker ?? null}
                  bowler={scorecard?.bowler ?? null}
                />
              </div>
            )}
            {activeTab === 'predictions' && (
              <div
                id="panel-predictions"
                role="tabpanel"
                aria-labelledby="tab-predictions"
                className="space-y-4"
              >
                {predictionElement(false)}
                {leaderboardElement}
              </div>
            )}
            {activeTab === 'chat' && (
              <div id="panel-chat" role="tabpanel" aria-labelledby="tab-chat">
                {chatElement}
              </div>
            )}
            {activeTab === 'ask' && (
              <div id="panel-ask" role="tabpanel" aria-labelledby="tab-ask">
                {askElement}
              </div>
            )}
          </div>

          {/* Desktop Main Feed */}
          <div className="hidden lg:block space-y-4">
            <CurrentMatchup scorecard={scorecard} />
            {innings1Summary && (
              <InningsSummaryCard
                innings={1}
                summary={innings1Summary}
                loading={!isPreview && Boolean(summaryLoading[1])}
                compact
              />
            )}
            <BallByBallFeed
              balls={feedBalls}
              commentaryByKey={isPreview ? {} : commentaryByKey}
              latestSeq={match?.lastSeq}
            />
          </div>
        </div>

        {/* Desktop Interactive Sidebar */}
        <aside
          aria-label="Predictions, standings, chat and AI"
          className="hidden lg:flex lg:col-span-4 flex-col gap-4 min-w-0"
        >
          {predictionElement(true)}
          {leaderboardElement}
          {chatElement}
          {askElement}
        </aside>
      </div>
    </div>
  )
}
