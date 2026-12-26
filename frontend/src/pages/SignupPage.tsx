import { ArrowLeft, UserPlus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { ErrorAlert } from '../components/ui/ErrorAlert'
import { Spinner } from '../components/ui/Spinner'
import { PasswordInput } from '../features/auth/PasswordInput'
import { validateSignupForm, type SignupFieldErrors } from '../features/auth/validation'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useAuthStore } from '../stores/authStore'

export function SignupPage() {
  useDocumentTitle('Create account')
  const navigate = useNavigate()

  const signup = useAuthStore((s) => s.signup)
  const isSubmitting = useAuthStore((s) => s.isSubmitting)
  const serverError = useAuthStore((s) => s.error)
  const clearError = useAuthStore((s) => s.clearError)
  const authStatus = useAuthStore((s) => s.status)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<SignupFieldErrors>({})

  useEffect(() => {
    clearError()
  }, [clearError])

  useEffect(() => {
    if (authStatus === 'authenticated') {
      navigate('/', { replace: true })
    }
  }, [authStatus, navigate])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    clearError()

    const errors = validateSignupForm(name, email, password, confirmPassword)
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    const ok = await signup({ name, email, password })
    if (ok) {
      navigate('/', { replace: true })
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
          <h1 className="text-xl font-bold tracking-tight text-[var(--text)]">Create your fan account</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Join for free to predict overs, climb the match leaderboard, and chat live. Public viewing requires no account.
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-4">
          {serverError && (
            <ErrorAlert
              title={serverError.toLowerCase().includes('already') ? 'Email already registered' : 'Sign-up failed'}
            >
              {serverError}
              {serverError.toLowerCase().includes('already') && (
                <div className="mt-1.5">
                  <Link to="/login" className="font-semibold underline">
                    Log in with this email instead
                  </Link>
                </div>
              )}
            </ErrorAlert>
          )}

          <div className="space-y-1.5">
            <label htmlFor="signup-name" className="block text-sm font-medium text-[var(--text)]">
              Full name
            </label>
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              maxLength={100}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }))
              }}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? 'signup-name-error' : undefined}
              placeholder="Indra Sharma"
              className={`w-full min-h-[44px] rounded-lg border bg-[var(--surface)] px-3.5 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] transition-colors ${
                fieldErrors.name
                  ? 'border-[var(--danger)]'
                  : 'border-[var(--border)] hover:border-[var(--border-strong)]'
              }`}
            />
            {fieldErrors.name && (
              <p id="signup-name-error" role="alert" className="text-xs font-medium text-[var(--danger)]">
                {fieldErrors.name}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-email" className="block text-sm font-medium text-[var(--text)]">
              Email address
            </label>
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              maxLength={254}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }))
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'signup-email-error' : undefined}
              placeholder="you@example.com"
              className={`w-full min-h-[44px] rounded-lg border bg-[var(--surface)] px-3.5 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] transition-colors ${
                fieldErrors.email
                  ? 'border-[var(--danger)]'
                  : 'border-[var(--border)] hover:border-[var(--border-strong)]'
              }`}
            />
            {fieldErrors.email && (
              <p id="signup-email-error" role="alert" className="text-xs font-medium text-[var(--danger)]">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <PasswordInput
            id="signup-password"
            label="Password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }))
            }}
            error={fieldErrors.password}
            helperText="At least 8 characters (up to 72 bytes)."
            placeholder="Create a password"
          />

          <PasswordInput
            id="signup-confirm-password"
            label="Confirm password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value)
              if (fieldErrors.confirmPassword) {
                setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }))
              }
            }}
            error={fieldErrors.confirmPassword}
            placeholder="Re-enter your password"
          />

          <Button type="submit" variant="primary" disabled={isSubmitting} className="w-full">
            {isSubmitting ? (
              <Spinner size={16} label="Creating account…" />
            ) : (
              <>
                <UserPlus size={16} aria-hidden />
                Create account
              </>
            )}
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-[var(--text-muted)]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[var(--accent-text)] hover:underline">
            Log in
          </Link>
        </p>
      </section>
    </div>
  )
}
