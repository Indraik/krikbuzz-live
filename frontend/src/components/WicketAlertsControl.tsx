import { Bell, BellOff, BellRing, LogIn } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from './ui/Badge'
import { Button } from './ui/Button'
import { Spinner } from './ui/Spinner'
import { useNotificationStore } from '../stores/notificationStore'

interface WicketAlertsPanelContentProps {
  onNavigate?: () => void
}

export function WicketAlertsPanelContent({ onNavigate }: WicketAlertsPanelContentProps) {
  const state = useNotificationStore((s) => s.state)
  const message = useNotificationStore((s) => s.message)
  const busy = useNotificationStore((s) => s.busy)
  const enableAlerts = useNotificationStore((s) => s.enableAlerts)
  const disableAlerts = useNotificationStore((s) => s.disableAlerts)

  const badge = (() => {
    switch (state) {
      case 'enabled':
        return <Badge variant="emerald">Enabled</Badge>
      case 'subscribing':
        return <Badge variant="info">Subscribing</Badge>
      case 'denied':
        return <Badge variant="danger">Blocked</Badge>
      case 'unavailable':
        return <Badge variant="neutral">Unavailable</Badge>
      case 'unsupported':
      case 'insecure':
        return <Badge variant="neutral">Unsupported</Badge>
      case 'unauthenticated':
        return <Badge variant="neutral">Sign in</Badge>
      default:
        return <Badge variant="neutral">Off</Badge>
    }
  })()

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-[var(--text)] flex items-center gap-1.5">
            <BellRing size={15} className="text-[var(--accent-text)] shrink-0" aria-hidden />
            Wicket Alerts
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Get instant push alerts when a wicket falls.
          </p>
        </div>
        {badge}
      </div>

      {message && (
        <p role="status" className="text-xs leading-relaxed text-[var(--text-muted)]">
          {message}
        </p>
      )}

      {state === 'unsupported' && (
        <p className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--text-muted)]">
          This browser does not support Web Push notifications. Live match updates still work normally.
        </p>
      )}

      {state === 'insecure' && (
        <p className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--text-muted)]">
          Push notifications require HTTPS (or localhost).
        </p>
      )}

      {state === 'denied' && (
        <p className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
          Notifications are blocked for this site. Open your browser site settings and set{' '}
          <strong>Notifications</strong> to <strong>Allow</strong>, then refresh.
        </p>
      )}

      {state === 'unauthenticated' && (
        <Link
          to="/login"
          onClick={onNavigate}
          className="inline-flex w-full min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
        >
          <LogIn size={14} aria-hidden />
          Log in to enable alerts
        </Link>
      )}

      {(state === 'idle' || state === 'unavailable' || state === 'error') && (
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={busy}
          onClick={() => void enableAlerts()}
          className="w-full min-h-[40px]"
        >
          <Bell size={14} aria-hidden />
          Enable wicket alerts
        </Button>
      )}

      {state === 'subscribing' && (
        <Button type="button" variant="secondary" size="sm" disabled className="w-full min-h-[40px]">
          <Spinner size={14} label="Enabling alerts…" />
        </Button>
      )}

      {state === 'enabled' && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => void disableAlerts()}
          className="w-full min-h-[40px]"
        >
          <BellOff size={14} aria-hidden />
          Disable wicket alerts
        </Button>
      )}
    </div>
  )
}

export function WicketAlertsBell() {
  const state = useNotificationStore((s) => s.state)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const handleClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleClick)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  const isEnabled = state === 'enabled'
  const Icon = isEnabled ? BellRing : state === 'denied' ? BellOff : Bell

  return (
    <div ref={ref} className="relative hidden sm:block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={isEnabled ? 'Wicket alerts enabled — manage' : 'Wicket alerts settings'}
        className={`relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
          isEnabled
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)] hover:border-[var(--border-strong)]'
        }`}
      >
        <Icon size={18} aria-hidden />
        {isEnabled && (
          <span
            aria-hidden
            className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[var(--accent-text)]"
          />
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="region"
          aria-label="Wicket alert settings"
          className="absolute right-0 mt-2 w-72 rounded-xl surface-card p-4 shadow-lg z-40"
        >
          <WicketAlertsPanelContent onNavigate={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}
