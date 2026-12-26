import { Sparkles } from 'lucide-react'
import { DEFAULT_MATCH_ID } from '../api/match'
import { AskMatchPanel } from '../features/ask/AskMatchPanel'
import { FanChatPanel } from '../features/chat/FanChatPanel'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useAuthStore } from '../stores/authStore'
import { useChatStore } from '../stores/chatStore'
import { isDevPreviewAllowed, useDevPreviewStore } from '../stores/devPreviewStore'

export function AskAiPage() {
  useDocumentTitle('Ask AI')
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated')
  const user = useAuthStore((s) => s.user)
  const chatMessages = useChatStore((s) => s.messages)
  const chatLoading = useChatStore((s) => s.loading)
  const chatSending = useChatStore((s) => s.sending)
  const chatUnavailable = useChatStore((s) => s.unavailable)
  const chatErrorKind = useChatStore((s) => s.errorKind)
  const chatErrorMessage = useChatStore((s) => s.errorMessage)
  const chatRetryUntilMs = useChatStore((s) => s.retryUntilMs)
  const loadChatHistory = useChatStore((s) => s.loadHistory)
  const sendChatMessage = useChatStore((s) => s.sendMessage)
  const previewEnabled = useDevPreviewStore((s) => s.enabled)
  const previewData = useDevPreviewStore((s) => s.data)
  const isPreview = isDevPreviewAllowed && previewEnabled && previewData !== null

  return (
    <div className="space-y-5">
      <header className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-text)]">
            <Sparkles size={18} aria-hidden />
          </span>
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--text)]">
              Ask the Match
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              Ask factual questions grounded strictly in official match records.
            </p>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7">
          <AskMatchPanel
            isAuthenticated={isAuthenticated}
            isAvailable={false}
            answer={isPreview ? previewData.sampleAsk : null}
          />
        </div>
        <div className="lg:col-span-5">
          <FanChatPanel
            messages={isPreview ? previewData.chatMessages : chatMessages}
            currentUserId={isPreview ? 13 : user?.id ?? null}
            isAuthenticated={isPreview ? true : isAuthenticated}
            loading={!isPreview && chatLoading}
            sending={!isPreview && chatSending}
            unavailable={!isPreview && chatUnavailable}
            errorKind={!isPreview ? chatErrorKind : 'none'}
            errorMessage={!isPreview ? chatErrorMessage : null}
            retryUntilMs={!isPreview ? chatRetryUntilMs : null}
            onRetry={() => void loadChatHistory(DEFAULT_MATCH_ID)}
            onSend={isPreview ? undefined : (text) => sendChatMessage(DEFAULT_MATCH_ID, text)}
          />
        </div>
      </div>
    </div>
  )
}
