import { LoaderCircle } from 'lucide-react'

interface SpinnerProps {
  size?: number
  label?: string
  className?: string
}

export function Spinner({ size = 18, label, className = '' }: SpinnerProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} role={label ? 'status' : undefined}>
      <LoaderCircle size={size} className="motion-safe:animate-spin shrink-0" aria-hidden />
      {label && <span className="text-sm">{label}</span>}
    </span>
  )
}
