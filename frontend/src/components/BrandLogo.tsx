import { Link } from 'react-router-dom'

interface BrandLogoProps {
  compact?: boolean
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-2.5 shrink-0 rounded-lg py-1 pr-1 text-[var(--text)] no-underline hover:opacity-90 transition-opacity"
      aria-label="Krikbuzz Live — Home"
    >
      <img
        src="/favicon.svg"
        width={compact ? 28 : 30}
        height={compact ? 28 : 30}
        alt=""
        className="shrink-0"
      />
      <span className="flex items-baseline gap-1 font-extrabold tracking-tight text-lg leading-none">
        <span>Krikbuzz</span>
        <span className="text-[var(--accent-text)] font-black uppercase text-[11px] tracking-wider px-1.5 py-0.5 rounded bg-[var(--accent-soft)] border border-[var(--accent-border)]">
          Live
        </span>
      </span>
    </Link>
  )
}
