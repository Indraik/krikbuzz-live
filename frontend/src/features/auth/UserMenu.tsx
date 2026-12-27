import { ChevronDown, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useAuthStore } from '../../stores/authStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { Badge } from '../../components/ui/Badge'

export function UserMenu() {
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const cleanupAlertsOnLogout = useNotificationStore((s) => s.cleanupOnLogout)
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  if (!user) return null

  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'U'

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="menu"
        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-muted)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
      >
        <span
          aria-hidden
          className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs font-bold text-[var(--accent-text)] shrink-0"
        >
          {initials}
        </span>
        <span className="hidden sm:inline max-w-[120px] truncate">{user.name}</span>
        <ChevronDown
          size={15}
          aria-hidden
          className={`hidden sm:inline text-[var(--text-muted)] transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 mt-2 w-64 rounded-xl surface-card p-2 shadow-lg z-40"
        >
          <div className="px-3 py-2.5 border-b border-[var(--border)]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-[var(--text)] truncate">{user.name}</p>
              <Badge variant={user.role === 'ADMIN' ? 'info' : 'emerald'}>
                {user.role === 'ADMIN' ? (
                  <>
                    <ShieldCheck size={11} aria-hidden />
                    Admin
                  </>
                ) : (
                  <>
                    <UserIcon size={11} aria-hidden />
                    Fan
                  </>
                )}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)] truncate">{user.email}</p>
          </div>
          <div className="pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                void cleanupAlertsOnLogout().finally(() => logout())
              }}
              className="flex w-full min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors cursor-pointer"
            >
              <LogOut size={16} aria-hidden />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
