import { Sparkles } from 'lucide-react'
import { AskMatchPanel } from '../features/ask/AskMatchPanel'
import { FanChatPanel } from '../features/chat/FanChatPanel'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useAuthStore } from '../stores/authStore'
import { useDevPreviewStore } from '../stores/devPreviewStore'

export function AskAiPage() {
  useDocumentTitle('Ask AI')
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated')
  const previewEnabled = useDevPreviewStore((s) => s.enabled)
  const previewData = useDevPreviewStore((s) => s.data)
  const isPreview = import.meta.env.DEV && previewEnabled && previewData !== null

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
              Ask factual questions grounded strictly in PostgreSQL match records. Score updates never wait on AI.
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
            messages={isPreview ? previewData.chatMessages : []}
            isAuthenticated={isAuthenticated}
            isAvailable={false}
          />
        </div>
      </div>
    </div>
  )
}
