import { Download } from 'lucide-react'
import { usePwaStore } from '../stores/pwaStore'

interface InstallAppButtonProps {
  compact?: boolean
  showMobileHint?: boolean
}

export function InstallAppButton({ compact = false, showMobileHint = false }: InstallAppButtonProps) {
  const isInstalled = usePwaStore((s) => s.isInstalled)
  const installPrompt = usePwaStore((s) => s.installPrompt)
  const promptInstall = usePwaStore((s) => s.promptInstall)

  if (isInstalled) return null

  if (installPrompt) {
    return (
      <button
        type="button"
        onClick={() => void promptInstall()}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)] hover:opacity-90 cursor-pointer transition-opacity whitespace-nowrap ${
          compact ? 'min-h-[32px] px-2.5 py-1 text-xs' : 'min-h-[44px] w-full px-3.5 text-sm'
        }`}
      >
        <Download size={compact ? 13 : 16} aria-hidden />
        Install App
      </button>
    )
  }

  if (showMobileHint) {
    return (
      <p className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
        Install on your device: open your browser menu and tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
      </p>
    )
  }

  return null
}
