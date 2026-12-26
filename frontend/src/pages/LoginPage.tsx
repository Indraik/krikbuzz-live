import { ArrowLeft, LogIn } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { ErrorAlert } from '../components/ui/ErrorAlert'
import { Spinner } from '../components/ui/Spinner'
import { PasswordInput } from '../features/auth/PasswordInput'
import { validateLoginForm, type LoginFieldErrors } from '../features/auth/validation'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useAuthStore } from '../stores/authStore'

export function LoginPage() {
  useDocumentTitle('Log in')
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  const login = useAuthStore((s) => s.login)
  const isSubmitting = useAuthStore((s) => s.isSubmitting)
  const serverError = useAuthStore((s) => s.error)
  const clearError = useAuthStore((s) => s.clearError)
  const authStatus = useAuthStore((s) => s.status)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({})

  useEffect(() => {
    clearError()
  }, [clearError])

  useEffect(() => {
    if (authStatus === 'authenticated') {
      navigate(from, { replace: true })
    }
  }, [authStatus, from, navigate])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    clearError()

    const errors = validateLoginForm(email, password)
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    const ok = await login({ email, password })
    if (ok) {
      navigate(from, { replace: true })
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5 py-4 sm:py-8">
      <Link
        to="/"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
      >
        <ArrowLeft size={16} aria-hidden />
        Back to Match Centre
      </Link>

      <section className="surface-card rounded-2xl p-6 sm:p-7">
        <div className="space-y-1.5 pb-5 border-b border-[var(--border)]">
          <h1 className="text-xl font-bold tracking-tight text-[var(--text)]">Log in to Krikbuzz Live</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Sign in to submit over predictions, join fan chat, and ask the match.
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-4">
          {serverError && (
            <ErrorAlert title="Sign-in failed">
              {serverError}
            </ErrorAlert>
          )}

          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-sm font-medium text-[var(--text)]">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }))
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
              placeholder="you@example.com"
              className={`w-full min-h-[44px] rounded-lg border bg-[var(--surface)] px-3.5 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] transition-colors ${
                fieldErrors.email
                  ? 'border-[var(--danger)]'
                  : 'border-[var(--border)] hover:border-[var(--border-strong)]'
              }`}
            />
            {fieldErrors.email && (
              <p id="login-email-error" role="alert" className="text-xs font-medium text-[var(--danger)]">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <PasswordInput
            id="login-password"
            label="Password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }))
            }}
            error={fieldErrors.password}
            placeholder="Enter your password"
          />

          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting}
            className="w-full"
          >
            {isSubmitting ? (
              <Spinner size={16} label="Signing in…" />
            ) : (
              <>
                <LogIn size={16} aria-hidden />
                Log in
              </>
            )}
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-[var(--text-muted)]">
          New to Krikbuzz Live?{' '}
          <Link to="/signup" className="font-semibold text-[var(--accent-text)] hover:underline">
            Create a fan account
          </Link>
        </p>
      </section>
    </div>
  )
}
