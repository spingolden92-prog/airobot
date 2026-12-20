import { useId } from 'react'

// Emblema AIRobot: testa di robot con visore neon, anello a segmenti che ruota e antenna con nodo viola.
export function LogoMark({ className = 'h-10 w-10' }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  const gb = `gb${id}`
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <linearGradient id={gb} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#19f0ff" />
          <stop offset="1" stopColor="#a855ff" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill="#19f0ff" opacity=".07" />
      <circle className="logo-ring" cx="50" cy="50" r="44" fill="none" stroke={`url(#${gb})`} strokeWidth="3.5" strokeDasharray="9 4.2" />
      <path d="M50 29V19" stroke="#a855ff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="50" cy="16.5" r="4" fill="#a855ff" />
      <rect x="21" y="46" width="6" height="12" rx="2.5" fill={`url(#${gb})`} />
      <rect x="73" y="46" width="6" height="12" rx="2.5" fill={`url(#${gb})`} />
      <rect x="28" y="29" width="44" height="42" rx="13" fill="#0b1330" stroke={`url(#${gb})`} strokeWidth="3" />
      <rect x="34" y="40" width="32" height="15" rx="7.5" fill="#03101c" />
      <g className="logo-visor">
        <circle cx="43" cy="47.5" r="3.6" fill="#19f0ff" />
        <circle cx="57" cy="47.5" r="3.6" fill="#19f0ff" />
      </g>
      <path d="M43 63h14" stroke="#8fa3c8" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

export default function Logo() {
  return (
    <>
      <LogoMark className="h-10 w-10 shrink-0 drop-shadow-[0_0_10px_rgba(25,240,255,.55)]" />
      <span className="font-display text-lg font-bold tracking-[0.06em] text-[var(--ink)] sm:text-xl">
        <span className="text-[var(--brand)] [text-shadow:0_0_14px_rgba(25,240,255,.7)]">AI</span>Robot
      </span>
    </>
  )
}
