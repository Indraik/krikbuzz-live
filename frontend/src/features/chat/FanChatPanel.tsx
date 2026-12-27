import { ArrowDown, LogIn, MessageCircle, RefreshCw, Send, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { ErrorAlert } from '../../components/ui/ErrorAlert'
import { Spinner } from '../../components/ui/Spinner'
import { usePwaStore } from '../../stores/pwaStore'
import { getUserInitials } from '../leaderboard/mappers'
import { formatClockMinute } from '../match/matchUtils'
import {
  MAX_CHAT_LENGTH,
  type ApiChatMessage,
  type ChatErrorKind,
} from '../../types/chat'
import { computeRateLimitRemaining } from './mappers'

interface FanChatPanelProps {
  messages: ApiChatMessage[]
  currentUserId?: number | null
  isAuthenticated: boolean
  loading?: boolean
  sending?: boolean
  unavailable?: boolean
  errorKind?: ChatErrorKind
  errorMessage?: string | null
  retryUntilMs?: number | null
  onSend?: (text: string) => Promise<{ ok: boolean; preserveDraft: boolean }> | void
  onRetry?: () => void
}

const NEAR_BOTTOM_PX = 64

export function FanChatPanel({
  messages,
  currentUserId = null,
  isAuthenticated,
  loading = false,
  sending = false,
  unavailable = false,
  errorKind = 'none',
  errorMessage = null,
  retryUntilMs = null,
  onSend,
  onRetry,
}: FanChatPanelProps) {
  const [draft, setDraft] = useState('')
  const [cooldownSec, setCooldownSec] = useState(() => computeRateLimitRemaining(retryUntilMs))
  const [isNearBottom, setIsNearBottom] = useState(true)
  const [unseenCount, setUnseenCount] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const prevCountRef = useRef(messages.length)

  // Live 1-second countdown when rate-limited (HTTP 429).
  useEffect(() => {
    const sync = () => setCooldownSec(computeRateLimitRemaining(retryUntilMs))
    sync()
    if (!retryUntilMs || retryUntilMs <= Date.now()) return
    const timer = window.setInterval(() => {
      const remaining = computeRateLimitRemaining(retryUntilMs)
      setCooldownSec(remaining)
      if (remaining <= 0) {
        window.clearInterval(timer)
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [retryUntilMs])

  const scrollToLatest = useCallback((smooth = true) => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    })
    setIsNearBottom(true)
    setUnseenCount(0)
  }, [])

  // Only auto-scroll when the user is already reading near the latest messages.
  useEffect(() => {
    const added = messages.length - prevCountRef.current
    prevCountRef.current = messages.length
    if (added <= 0) return

    const lastMsg = messages[messages.length - 1]
    const isOwnMessage = currentUserId !== null && lastMsg?.userId === currentUserId

    if (isNearBottom || isOwnMessage) {
      scrollToLatest(false)
    } else {
      setUnseenCount((prev) => prev + added)
    }
  }, [messages, currentUserId, isNearBottom, scrollToLatest])

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight
    const near = distance <= NEAR_BOTTOM_PX
    setIsNearBottom(near)
    if (near && unseenCount > 0) {
      setUnseenCount(0)
    }
  }

  const isOnline = usePwaStore((s) => s.isOnline)
  const remainingChars = MAX_CHAT_LENGTH - draft.length
  const isRateLimited = cooldownSec > 0
  const canType = isOnline && isAuthenticated && !unavailable && !sending
  const canSubmit =
    canType &&
    !isRateLimited &&
    draft.trim().length > 0 &&
    draft.length <= MAX_CHAT_LENGTH &&
    Boolean(onSend)

  const submitDraft = async () => {
    if (!canSubmit || !onSend) return
    const textToSend = draft
    const res = await onSend(textToSend)
    if (!res || !res.preserveDraft) {
      setDraft('')
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void submitDraft()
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
        <Badge variant={!unavailable ? 'emerald' : 'neutral'}>
          {!unavailable ? 'Live' : 'Coming soon'}
        </Badge>
      </div>

      {/* Message List with Scroll-to-Latest Pill */}
      <div className="relative">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          role="log"
          aria-live="polite"
          aria-label="Fan chat messages"
          className="max-h-80 min-h-[180px] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3 space-y-2.5"
        >
          {loading && messages.length === 0 ? (
            <div className="flex h-36 items-center justify-center text-[var(--text-muted)]">
              <Spinner size={16} label="Loading messages…" />
            </div>
          ) : messages.length === 0 ? (
            <EmptyState
              compact
              icon={MessageCircle}
              title={unavailable ? 'Chat opens soon' : 'No messages yet'}
              description={
                unavailable
                  ? 'Live moderated fan chat will be available here shortly.'
                  : 'Be the first to share a reaction to the match.'
              }
            />
          ) : (
            messages.map((msg) => {
              const isSelf = currentUserId !== null && msg.userId === currentUserId
              return (
                <article
                  key={msg.id}
                  className={`rounded-xl border px-3 py-2.5 space-y-1 ${
                    isSelf
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border)] bg-[var(--surface)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                          isSelf
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                            : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                        }`}
                      >
                        {getUserInitials(msg.name)}
                      </span>
                      <span className="text-xs font-bold text-[var(--text)] truncate">
                        {msg.name}
                        {isSelf && (
                          <span className="ml-1 text-[10px] font-bold uppercase text-[var(--accent-text)]">
                            You
                          </span>
                        )}
                      </span>
                    </div>
                    <time
                      dateTime={msg.createdAt}
                      className="text-[11px] tabular-nums text-[var(--text-subtle)] shrink-0"
                    >
                      {formatClockMinute(msg.createdAt)}
                    </time>
                  </div>
                  {/* Plain text rendering only — never dangerouslySetInnerHTML */}
                  <p className="text-xs sm:text-sm text-[var(--text)] leading-relaxed whitespace-pre-wrap break-words pl-8">
                    {msg.text}
                  </p>
                </article>
              )
            })
          )}
        </div>

        {(!isNearBottom || unseenCount > 0) && messages.length > 0 && (
          <button
            type="button"
            onClick={() => scrollToLatest(true)}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-[var(--accent-text)] shadow-md hover:bg-[var(--accent-soft)] cursor-pointer whitespace-nowrap"
          >
            <ArrowDown size={13} aria-hidden />
            {unseenCount > 0 ? `${unseenCount} new ${unseenCount === 1 ? 'message' : 'messages'}` : 'Latest'}
          </button>
        )}
      </div>

      {/* Contextual Error / Moderation / Rate-Limit States */}
      {errorKind === 'validation' && errorMessage && (
        <ErrorAlert variant="warning">{errorMessage}</ErrorAlert>
      )}
      {errorKind === 'moderation' && (
        <ErrorAlert variant="warning" title="Message not posted">
          {errorMessage ?? 'Please keep discussion respectful and follow community guidelines.'}
        </ErrorAlert>
      )}
      {errorKind === 'rate_limit' && (
        <ErrorAlert variant="warning" title="Sending too fast">
          <span className="tabular-nums">
            {isRateLimited
              ? `Please wait ${cooldownSec}s before sending another message.`
              : errorMessage ?? 'You can send messages again now.'}
          </span>
        </ErrorAlert>
      )}
      {errorKind === 'auth' && (
        <ErrorAlert variant="info">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{errorMessage ?? 'Please sign in to send chat messages.'}</span>
            <Link to="/login" className="font-semibold underline">
              Log in
            </Link>
          </div>
        </ErrorAlert>
      )}
      {(errorKind === 'unavailable' || errorKind === 'network') && errorMessage && (
        <ErrorAlert>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{errorMessage}</span>
            {onRetry && (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                <RefreshCw size={13} aria-hidden />
                Retry
              </Button>
            )}
          </div>
        </ErrorAlert>
      )}

      {/* Composer */}
      {!isAuthenticated ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-3">
          <p className="text-xs text-[var(--text-muted)]">
            Sign in to join the conversation. Everyone can read messages.
          </p>
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              <LogIn size={14} aria-hidden />
              Log in
            </Link>
            <Link
              to="/signup"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-hover)]"
            >
              <UserPlus size={14} aria-hidden />
              Sign up
            </Link>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submitDraft()
          }}
          className="space-y-2"
        >
          <label htmlFor="fan-chat-input" className="sr-only">
            Write a fan chat message
          </label>
          <div className="flex items-end gap-2">
            <textarea
              id="fan-chat-input"
              rows={2}
              value={draft}
              maxLength={MAX_CHAT_LENGTH}
              disabled={!canType}
              onKeyDown={handleKeyDown}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                !isOnline
                  ? 'Offline — chat unavailable'
                  : unavailable
                    ? 'Fan chat is coming soon'
                    : isRateLimited
                      ? `Wait ${cooldownSec}s to send…`
                      : 'Share a reaction… (Enter to send)'
              }
              className="min-w-0 flex-1 resize-none rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] disabled:bg-[var(--surface-muted)] disabled:cursor-not-allowed"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={!canSubmit}
              aria-label={sending ? 'Sending message' : 'Send chat message'}
              className="shrink-0 min-h-[44px]"
            >
              {sending ? <Spinner size={16} /> : <Send size={16} aria-hidden />}
              <span className="hidden sm:inline">
                {sending ? 'Sending' : isRateLimited ? `${cooldownSec}s` : 'Send'}
              </span>
            </Button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-subtle)]">
            <span>
              {!isOnline
                ? 'Messages cannot be sent offline and are not queued.'
                : unavailable
                  ? 'Chat will open shortly.'
                  : 'Messages are moderated before appearing.'}
            </span>
            <span
              className={`tabular-nums font-medium ${
                remainingChars < 50 ? 'text-[var(--warning)]' : ''
              }`}
            >
              {draft.length}/{MAX_CHAT_LENGTH}
            </span>
          </div>
        </form>
      )}
    </section>
  )
}
