import {
  Activity,
  ClipboardList,
  Eye,
  LogIn,
  LogOut,
  Menu,
  Sparkles,
  Target,
  Trophy,
  UserPlus,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { BrandLogo } from '../components/BrandLogo'
import { ConnectionBadge } from '../components/ConnectionBadge'
import { InstallAppButton } from '../components/InstallAppButton'
import { OfflineBanner } from '../components/OfflineBanner'
import { PreviewBanner } from '../components/PreviewBanner'
import { SkipLink } from '../components/SkipLink'
import { SwUpdateBanner } from '../components/SwUpdateBanner'
import { ThemeToggle } from '../components/ThemeToggle'
import {
  WicketAlertsBell,
  WicketAlertsPanelContent,
} from '../components/WicketAlertsControl'
import { Modal } from '../components/ui/Modal'
import { UserMenu } from '../features/auth/UserMenu'
import { useAuthStore } from '../stores/authStore'
import { isDevPreviewAllowed, useDevPreviewStore } from '../stores/devPreviewStore'
import { useNotificationStore } from '../stores/notificationStore'

const DESKTOP_NAV_ITEMS = [
  { to: '/', label: 'Live Match', icon: Activity, end: true },
  { to: '/scorecard', label: 'Scorecard', icon: ClipboardList },
  { to: '/predictions', label: 'Predictions', icon: Target },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/ask', label: 'Ask AI', icon: Sparkles },
] as const

const MOBILE_PRIMARY_NAV = [
  { to: '/', label: 'Live', icon: Activity, end: true },
  { to: '/scorecard', label: 'Scorecard', icon: ClipboardList },
  { to: '/predictions', label: 'Predict', icon: Target },
] as const

interface AppLayoutProps {
  children: ReactNode
}

export function AppLayout({ children }: AppLayoutProps) {
  const user = useAuthStore((s) => s.user)
  const authStatus = useAuthStore((s) => s.status)
  const logout = useAuthStore((s) => s.logout)
  const sessionNotice = useAuthStore((s) => s.sessionNotice)
  const clearSessionNotice = useAuthStore((s) => s.clearSessionNotice)

  const previewEnabled = useDevPreviewStore((s) => s.enabled)
  const previewLoading = useDevPreviewStore((s) => s.loading)
  const enablePreview = useDevPreviewStore((s) => s.enablePreview)
  const disablePreview = useDevPreviewStore((s) => s.disablePreview)
  const cleanupAlertsOnLogout = useNotificationStore((s) => s.cleanupOnLogout)

  const [moreOpen, setMoreOpen] = useState(false)

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <SkipLink />

      {/* Compact Sticky Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-6 min-w-0">
            <BrandLogo />

            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
              {DESKTOP_NAV_ITEMS.map(({ to, label, icon: Icon, ...rest }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={'end' in rest ? rest.end : false}
                  className={({ isActive }) =>
                    `inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
                    }`
                  }
                >
                  <Icon size={16} aria-hidden />
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden xl:flex items-center mr-1">
              <ConnectionBadge isPreview={isDevPreviewAllowed && previewEnabled} />
            </div>

            <WicketAlertsBell />
            <ThemeToggle />

            {authStatus === 'authenticated' && user ? (
              <UserMenu />
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/login"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-muted)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap"
                >
                  <LogIn size={16} aria-hidden />
                  <span>Log in</span>
                </Link>
                <Link
                  to="/signup"
                  className="hidden sm:inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap"
                >
                  <UserPlus size={16} aria-hidden />
                  <span>Sign up</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <SwUpdateBanner />
      <OfflineBanner />
      <PreviewBanner />

      {sessionNotice && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)]"
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 text-xs sm:px-6">
            <p className="font-medium">{sessionNotice}</p>
            <button
              type="button"
              onClick={clearSessionNotice}
              className="rounded px-2 py-1 text-xs font-semibold hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-7xl flex-1 px-4 pt-4 pb-24 sm:px-6 sm:pt-5 lg:pb-10 outline-none"
      >
        {children}
      </main>

      {/* Subtle Desktop Footer */}
      <footer className="hidden lg:block border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-4 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-[var(--text)]">Krikbuzz Live</span>
            <span>Real-time cricket match centre · India AI Open</span>
          </div>
          <div className="flex items-center gap-3">
            {isDevPreviewAllowed && (
              <button
                type="button"
                disabled={previewLoading}
                onClick={() => (previewEnabled ? disablePreview() : void enablePreview())}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                <Eye size={13} aria-hidden />
                {previewEnabled ? 'Exit preview' : 'Preview mode'}
              </button>
            )}
            <InstallAppButton compact />
            <ConnectionBadge showRetry isPreview={isDevPreviewAllowed && previewEnabled} />
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] lg:hidden pb-safe"
      >
        <div className="grid grid-cols-4 h-16">
          {MOBILE_PRIMARY_NAV.map(({ to, label, icon: Icon, ...rest }) => (
            <NavLink
              key={to}
              to={to}
              end={'end' in rest ? rest.end : false}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors min-h-[44px] ${
                  isActive
                    ? 'text-[var(--accent-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-7 w-12 items-center justify-center rounded-full ${
                      isActive ? 'bg-[var(--accent-soft)]' : ''
                    }`}
                  >
                    <Icon size={18} aria-hidden />
                  </span>
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer min-h-[44px]"
          >
            <span className="flex h-7 w-12 items-center justify-center rounded-full">
              <Menu size={18} aria-hidden />
            </span>
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Menu Sheet */}
      <Modal
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="More destinations"
        description="Jump to standings, AI match Q&A, account settings, and status."
        position="bottom"
      >
        <div className="space-y-4">
          <div className="grid gap-1.5">
            <Link
              to="/leaderboard"
              onClick={() => setMoreOpen(false)}
              className="flex min-h-[48px] items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-sm font-semibold text-[var(--text)] hover:border-[var(--border-strong)]"
            >
              <Trophy size={18} className="text-[var(--accent-text)]" aria-hidden />
              Leaderboard
            </Link>
            <Link
              to="/ask"
              onClick={() => setMoreOpen(false)}
              className="flex min-h-[48px] items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-sm font-semibold text-[var(--text)] hover:border-[var(--border-strong)]"
            >
              <Sparkles size={18} className="text-[var(--accent-text)]" aria-hidden />
              Ask AI
            </Link>
          </div>

          <div className="border-t border-[var(--border)] pt-3 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              Account
            </p>
            {authStatus === 'authenticated' && user ? (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 space-y-2">
                <div>
                  <p className="text-sm font-bold text-[var(--text)]">{user.name}</p>
                  <p className="text-xs text-[var(--text-muted)]">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false)
                    void cleanupAlertsOnLogout().finally(() => logout())
                  }}
                  className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] text-sm font-semibold text-[var(--danger)] cursor-pointer"
                >
                  <LogOut size={16} aria-hidden />
                  Sign out
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/login"
                  onClick={() => setMoreOpen(false)}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-[var(--text)]"
                >
                  <LogIn size={16} aria-hidden />
                  Log in
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMoreOpen(false)}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[var(--accent)] text-sm font-semibold text-white"
                >
                  <UserPlus size={16} aria-hidden />
                  Sign up
                </Link>
              </div>
            )}
          </div>

          <div className="border-t border-[var(--border)] pt-3">
            <WicketAlertsPanelContent onNavigate={() => setMoreOpen(false)} />
          </div>

          <div className="border-t border-[var(--border)] pt-3 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              Status &amp; preferences
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <ConnectionBadge showRetry isPreview={isDevPreviewAllowed && previewEnabled} />
              <ThemeToggle showLabel />
            </div>
            <InstallAppButton showMobileHint />
            {isDevPreviewAllowed && (
              <button
                type="button"
                disabled={previewLoading}
                onClick={() => {
                  if (previewEnabled) {
                    disablePreview()
                  } else {
                    void enablePreview()
                  }
                  setMoreOpen(false)
                }}
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)] text-xs font-semibold text-[var(--warning)] cursor-pointer"
              >
                <Eye size={15} aria-hidden />
                {previewEnabled ? 'Exit preview mode' : 'Enter preview mode'}
              </button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  )
}
