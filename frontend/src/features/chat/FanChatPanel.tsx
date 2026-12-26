import { MessageCircle, Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { ErrorAlert } from '../../components/ui/ErrorAlert'
import type { ChatErrorKind, ChatMessageItem } from '../../types/chat'
import { formatShortTime } from '../match/matchUtils'

const MAX_CHAT_LENGTH = 500

interface FanChatPanelProps {
  messages: ChatMessageItem[]
  isAuthenticated: boolean
  isAvailable: boolean
  errorKind?: ChatErrorKind
  errorMessage?: string | null
  onSend?: (body: string) => void | Promise<void>
}

export function FanChatPanel({
  messages,
  isAuthenticated,
  isAvailable,
  errorKind = 'none',
  errorMessage = null,
  onSend,
}: FanChatPanelProps) {
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)

  const trimmed = draft.trim()
  const remaining = MAX_CHAT_LENGTH - draft.length
  const canType = isAuthenticated && isAvailable && !sending
  const canSubmit = canType && trimmed.length > 0 && draft.length <= MAX_CHAT_LENGTH && Boolean(onSend)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!canSubmit || !onSend) return
    setSending(true)
    try {
      await onSend(trimmed)
      setDraft('')
    } finally {
      setSending(false)
    }
  }

  return (
    <section
      aria-label="Live fan chat"
      className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
          <MessageCircle size={16} className="text-[var(--accent-text)]" aria-hidden />
          Fan chat
        </h2>
        <Badge variant={isAvailable ? 'emerald' : 'neutral'}>
          {isAvailable ? 'Moderated' : 'Pending'}
        </Badge>
      </div>

      {/* Message list */}
      <div
        role="log"
        aria-live="polite"
        aria-label="Chat messages"
        className="max-h-72 min-h-[160px] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3 space-y-2.5"
      >
        {messages.length === 0 ? (
          <EmptyState
            compact
            icon={MessageCircle}
            title="No messages yet"
            description="Moderated fan chat opens once POST /api/matches/{id}/chat and WebSocket chat relay are active."
          />
        ) : (
          messages.map((msg) => (
            <article
              key={msg.id}
              className="rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-2 space-y-0.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text)]">{msg.userName}</span>
                <time
                  dateTime={msg.createdAt}
                  className="text-[11px] tabular-nums text-[var(--text-subtle)]"
                >
                  {formatShortTime(msg.createdAt)}
                </time>
              </div>
              <p className="text-xs sm:text-sm text-[var(--text)] leading-relaxed break-words">
                {msg.body}
              </p>
            </article>
          ))
        )}
      </div>

      {/* Moderation / rate-limit / network states */}
      {errorKind === 'moderation' && (
        <ErrorAlert variant="warning" title="Message blocked by moderation">
          {errorMessage ?? 'Please keep discussion respectful and free of prohibited content.'}
        </ErrorAlert>
      )}
      {errorKind === 'rate_limit' && (
        <ErrorAlert variant="warning" title="Slow down">
          {errorMessage ?? 'You have reached the chat rate limit. Wait a few seconds before sending again.'}
        </ErrorAlert>
      )}
      {(errorKind === 'network' || errorKind === 'unavailable' || errorKind === 'auth') && errorMessage && (
        <ErrorAlert>{errorMessage}</ErrorAlert>
      )}

      {/* Composer */}
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2">
        <label htmlFor="fan-chat-input" className="sr-only">
          Write a fan chat message
        </label>
        <div className="flex gap-2">
          <input
            id="fan-chat-input"
            type="text"
            value={draft}
            maxLength={MAX_CHAT_LENGTH}
            disabled={!canType}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              !isAvailable
                ? 'Chat endpoint not active yet'
                : !isAuthenticated
                  ? 'Log in to join the conversation'
                  : 'Say something about the match…'
            }
            className="min-w-0 flex-1 min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] disabled:bg-[var(--surface-muted)] disabled:cursor-not-allowed"
          />
          <Button
            type="submit"
            variant="primary"
            disabled={!canSubmit}
            aria-label="Send chat message"
            className="shrink-0"
          >
            <Send size={16} aria-hidden />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-subtle)]">
          <span>
            {!isAuthenticated ? (
              <>
                <Link to="/login" className="font-semibold text-[var(--accent-text)] hover:underline">
                  Log in
                </Link>{' '}
                to post. Messages are moderated before delivery.
              </>
            ) : !isAvailable ? (
              'Messaging disabled until the backend chat API is available.'
            ) : (
              'Be respectful. Max 500 characters per message.'
            )}
          </span>
          <span
            className={`tabular-nums font-medium ${
              remaining < 50 ? 'text-[var(--warning)]' : ''
            }`}
          >
            {draft.length}/{MAX_CHAT_LENGTH}
          </span>
        </div>
      </form>
    </section>
  )
}
