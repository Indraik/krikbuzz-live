import {
  LogIn,
  Mic,
  MicOff,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ErrorAlert } from '../../components/ui/ErrorAlert'
import { Spinner } from '../../components/ui/Spinner'
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition'
import { usePwaStore } from '../../stores/pwaStore'
import type { AskMessage } from '../../types/ask'
import { getSuggestedQuestions } from './mappers'

interface AskMatchPanelProps {
  innings?: number
  messages: AskMessage[]
  isAuthenticated: boolean
  loading?: boolean
  unavailable?: boolean
  error?: string | null
  canRetry?: boolean
  onAsk?: (question: string) => Promise<boolean> | boolean | void
  onRetry?: () => Promise<boolean> | void
  onClear?: () => void
}

export function AskMatchPanel({
  innings = 1,
  messages,
  isAuthenticated,
  loading = false,
  unavailable = false,
  error = null,
  canRetry = false,
  onAsk,
  onRetry,
  onClear,
}: AskMatchPanelProps) {
  const [question, setQuestion] = useState('')
  const [voiceUnsupportedNote, setVoiceUnsupportedNote] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)

  const handleRecognized = useCallback((text: string) => {
    setQuestion(text)
  }, [])

  const speech = useSpeechRecognition(handleRecognized)

  useEffect(() => {
    if (listRef.current && messages.length > 0) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [messages.length, loading])

  const isOnline = usePwaStore((s) => s.isOnline)
  const suggestions = getSuggestedQuestions(innings)
  const canSubmit = isOnline && isAuthenticated && !loading && question.trim().length > 0 && Boolean(onAsk)

  const submitQuestion = async (raw: string) => {
    if (!onAsk || loading) return
    if (speech.listening) speech.stopListening()
    const ok = await onAsk(raw)
    if (ok !== false) {
      setQuestion('')
      speech.clearTranscript()
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!canSubmit) return
    void submitQuestion(question)
  }

  const handleMicClick = () => {
    setVoiceUnsupportedNote(false)
    if (!speech.supported) {
      setVoiceUnsupportedNote(true)
      return
    }
    if (speech.listening) {
      speech.stopListening()
    } else {
      speech.startListening()
    }
  }

  return (
    <section
      aria-label="Ask the Match"
      className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
            <Sparkles size={16} className="text-[var(--accent-text)] shrink-0" aria-hidden />
            Ask the Match
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Ask factual questions grounded strictly in official match records.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {messages.length > 0 && onClear && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Clear conversation"
              title="Clear conversation"
              className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              <Trash2 size={14} aria-hidden />
            </button>
          )}
          <Badge variant={unavailable ? 'neutral' : 'emerald'}>
            {unavailable ? 'Coming soon' : 'Match Q&A'}
          </Badge>
        </div>
      </div>

      {/* Suggested Question Chips (chase question shown only in 2nd innings) */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
          Suggested questions
        </p>
        <div className="flex flex-wrap gap-1.5">
          {suggestions.map((item) => (
            <button
              key={item}
              type="button"
              disabled={!isOnline || !isAuthenticated || loading}
              onClick={() => {
                setQuestion(item)
                if (isAuthenticated && !loading && onAsk) {
                  void submitQuestion(item)
                }
              }}
              className="rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-left text-xs font-medium text-[var(--text-muted)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation History */}
      {(messages.length > 0 || loading) && (
        <div
          ref={listRef}
          role="log"
          aria-live="polite"
          aria-label="Match Q&A conversation"
          className="max-h-72 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3 space-y-2.5"
        >
          {messages.map((msg) => {
            const isUser = msg.role === 'user'
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words ${
                    isUser
                      ? 'bg-[var(--accent)] text-white rounded-br-sm'
                      : 'surface-card text-[var(--text)] rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            )
          })}

          {loading && (
            <div className="flex justify-start">
              <div className="surface-card rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-[var(--text-muted)]">
                <Spinner size={14} label="Checking match facts…" />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Error & Retry */}
      {error && (
        <ErrorAlert variant={unavailable ? 'info' : 'warning'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            {canRetry && onRetry && !unavailable && (
              <Button variant="secondary" size="sm" onClick={() => void onRetry()}>
                <RefreshCw size={13} aria-hidden />
                Retry
              </Button>
            )}
          </div>
        </ErrorAlert>
      )}

      {/* Voice status messages */}
      {speech.listening && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--accent-text)]"
        >
          <span className="flex items-center gap-2 font-semibold">
            <span className="h-2 w-2 rounded-full bg-current motion-safe:animate-pulse" aria-hidden />
            Listening… speak your question
          </span>
          <button
            type="button"
            onClick={speech.stopListening}
            className="font-bold underline cursor-pointer"
          >
            Stop
          </button>
        </div>
      )}

      {speech.transcript && !speech.listening && (
        <p role="status" className="text-[11px] text-[var(--text-muted)]">
          Recognized text ready in the box below — review or edit before sending.
        </p>
      )}

      {(speech.error || voiceUnsupportedNote) && (
        <p role="alert" className="text-xs text-[var(--warning)]">
          {speech.error ?? 'Voice input is not supported in this browser. Please type your question.'}
        </p>
      )}

      {/* Composer or Guest Login CTA */}
      {!isAuthenticated ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-3">
          <p className="text-xs text-[var(--text-muted)]">
            Sign in to ask questions about this match.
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
        <form onSubmit={handleSubmit} className="space-y-1.5">
          <label htmlFor="ask-match-input" className="sr-only">
            Ask a question about the match
          </label>
          <div className="flex gap-2">
            <input
              id="ask-match-input"
              type="text"
              value={question}
              maxLength={500}
              disabled={!isOnline || loading}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                !isOnline
                  ? 'Offline — reconnect to ask questions'
                  : 'Ask about scores, batters, bowlers, or overs…'
              }
              className="min-w-0 flex-1 min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] hover:border-[var(--border-strong)] disabled:bg-[var(--surface-muted)]"
            />
            <Button
              type="button"
              variant={speech.listening ? 'danger' : 'secondary'}
              size="icon"
              aria-label={speech.listening ? 'Stop voice recording' : 'Ask using voice'}
              aria-pressed={speech.listening}
              title={
                speech.supported
                  ? speech.listening
                    ? 'Stop recording'
                    : 'Speak your question'
                  : 'Voice input not supported in this browser'
              }
              disabled={loading}
              onClick={handleMicClick}
            >
              {speech.listening ? <MicOff size={18} aria-hidden /> : <Mic size={18} aria-hidden />}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!canSubmit}
              aria-label="Send question"
              className="shrink-0"
            >
              {loading ? <Spinner size={16} /> : <Send size={16} aria-hidden />}
              <span className="hidden sm:inline">Ask</span>
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}
