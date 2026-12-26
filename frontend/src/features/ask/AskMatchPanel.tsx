import { Mic, Send, Sparkles } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { ErrorAlert } from '../../components/ui/ErrorAlert'
import type { AskAnswer } from '../../types/ask'

const SUGGESTED_QUESTIONS = [
  'What is the current run rate and required rate?',
  'Who scored the most runs in this match so far?',
  'Summarize the last 3 overs based on recorded balls.',
  'Which bowler has the best economy rate right now?',
] as const

interface AskMatchPanelProps {
  isAuthenticated: boolean
  isAvailable: boolean
  answer?: AskAnswer | null
  error?: string | null
  onAsk?: (question: string) => void | Promise<void>
  loading?: boolean
}

export function AskMatchPanel({
  isAuthenticated,
  isAvailable,
  answer = null,
  error = null,
  onAsk,
  loading = false,
}: AskMatchPanelProps) {
  const [question, setQuestion] = useState('')
  const [voiceNote, setVoiceNote] = useState(false)

  const canInteract = isAuthenticated && isAvailable && !loading
  const canSubmit = canInteract && question.trim().length > 0 && Boolean(onAsk)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!canSubmit || !onAsk) return
    await onAsk(question.trim())
  }

  return (
    <section
      aria-label="Ask the Match AI"
      className="surface-card rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
            <Sparkles size={16} className="text-[var(--accent-text)]" aria-hidden />
            Ask the Match
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Grounded Q&amp;A strictly backed by recorded match facts. Never invents stats.
          </p>
        </div>
        <Badge variant={isAvailable ? 'emerald' : 'neutral'}>
          {isAvailable ? 'Grounded AI' : 'Pending API'}
        </Badge>
      </div>

      {/* Suggested questions */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
          Suggested questions
        </p>
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_QUESTIONS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setQuestion(item)}
              className="rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-left text-xs font-medium text-[var(--text-muted)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] transition-colors cursor-pointer"
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {/* Input form with honest mic placeholder */}
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
        <label htmlFor="ask-match-input" className="block text-xs font-semibold text-[var(--text)]">
          Your question
        </label>
        <div className="flex gap-2">
          <input
            id="ask-match-input"
            type="text"
            value={question}
            maxLength={300}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about scores, partnerships, overs, or wickets…"
            className="min-w-0 flex-1 min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] hover:border-[var(--border-strong)]"
          />
          <Button
            type="button"
            variant="secondary"
            size="icon"
            aria-label="Voice input (coming soon)"
            title="Voice input is not available yet"
            onClick={() => setVoiceNote((prev) => !prev)}
          >
            <Mic size={18} aria-hidden />
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!canSubmit}
            className="shrink-0"
          >
            <Send size={16} aria-hidden />
            <span className="hidden sm:inline">{loading ? 'Asking…' : 'Ask'}</span>
          </Button>
        </div>

        {voiceNote && (
          <p role="status" className="text-xs text-[var(--text-muted)]">
            Voice questions are planned for a later phase and are currently disabled.
          </p>
        )}

        {!isAvailable && (
          <p className="text-xs text-[var(--text-muted)]">
            Ask AI is disabled until <code className="text-[11px]">POST /api/matches/{'{id}'}/ask</code> is implemented. No fabricated AI answers are generated on the frontend.
          </p>
        )}

        {isAvailable && !isAuthenticated && (
          <p className="text-xs text-[var(--text-muted)]">
            Please{' '}
            <Link to="/login" className="font-semibold text-[var(--accent-text)] hover:underline">
              log in
            </Link>{' '}
            to ask grounded questions about this match.
          </p>
        )}
      </form>

      {error && <ErrorAlert>{error}</ErrorAlert>}

      {/* Response panel */}
      {answer ? (
        <div
          role="region"
          aria-label="AI match answer"
          className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--accent-text)]">{answer.question}</p>
            <Badge variant="emerald">
              {answer.source === 'FALLBACK' ? 'Fallback' : 'Grounded'}
              {answer.asOfSeq !== null ? ` · Seq #${answer.asOfSeq}` : ''}
            </Badge>
          </div>
          <p className="text-sm leading-relaxed text-[var(--text)]">{answer.answer}</p>
          {answer.evidence.length > 0 && (
            <div className="border-t border-[var(--border)] pt-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)] mb-1">
                Cited match facts
              </p>
              <ul className="list-disc pl-4 space-y-0.5 text-xs text-[var(--text-muted)]">
                {answer.evidence.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          compact
          icon={Sparkles}
          title="No AI answer yet"
          description="Responses will cite recorded ball sequences and state explicitly when match data is missing."
        />
      )}
    </section>
  )
}
