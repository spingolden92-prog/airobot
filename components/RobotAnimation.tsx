'use client'

// Animazione "robot al lavoro": nucleo con visore che scansiona, due esagoni che
// ruotano in senso opposto, anelli di energia, satelliti in orbita, impulsi e
// scintille. Il colore vira a ogni fase. Rispetta prefers-reduced-motion.

function hexPoints(r: number) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 6
    return `${(50 + Math.cos(a) * r).toFixed(2)},${(50 + Math.sin(a) * r).toFixed(2)}`
  }).join(' ')
}

const SPARKS = [
  { x: 14, y: 30, d: 0 }, { x: 86, y: 38, d: 0.6 }, { x: 22, y: 78, d: 1.1 },
  { x: 80, y: 80, d: 1.7 }, { x: 50, y: 8, d: 0.9 }, { x: 50, y: 93, d: 1.4 },
]

export default function RobotAnimation({ phase }: { phase: number }) {
  return (
    <>
      <style>{`
        @keyframes bot-cw { to { transform: rotate(360deg) } }
        @keyframes bot-ccw { to { transform: rotate(-360deg) } }
        @keyframes bot-pulse { 0% { transform: scale(.35); opacity: .65 } 100% { transform: scale(1.25); opacity: 0 } }
        @keyframes bot-core { 50% { transform: scale(1.08); opacity: .9 } }
        @keyframes bot-spark { 0%,100% { transform: scale(0); opacity: 0 } 50% { transform: scale(1); opacity: 1 } }
        @keyframes bot-scan { 0%,100% { transform: translateX(-5px) } 50% { transform: translateX(5px) } }
        @keyframes bot-fade { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
        .bot-fade { animation: bot-fade .6s ease-out }
        @media (prefers-reduced-motion: reduce) {
          .bot * { animation: none !important }
          .bot-fade { animation: none }
        }
      `}</style>
      <svg viewBox="0 0 100 100" className="bot absolute inset-0 h-full w-full"
        style={{ filter: `hue-rotate(${phase * 14}deg) drop-shadow(0 0 6px rgba(25,240,255,.35))`, transition: 'filter 1.5s ease' }} aria-hidden>
        <defs>
          <linearGradient id="bot-g1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--brand)' }} />
            <stop offset="1" style={{ stopColor: 'var(--brand2)' }} />
          </linearGradient>
          <linearGradient id="bot-g2" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--brand2)' }} />
            <stop offset="1" style={{ stopColor: 'var(--brand)' }} />
          </linearGradient>
          <radialGradient id="bot-core">
            <stop offset="0" stopColor="#0b1330" />
            <stop offset="1" style={{ stopColor: 'var(--brand)', stopOpacity: 0.25 }} />
          </radialGradient>
        </defs>

        {/* impulsi che nascono dal nucleo */}
        {[0, 1, 2].map((i) => (
          <circle key={i} cx="50" cy="50" r="34" fill="none" stroke="url(#bot-g1)" strokeWidth="1.2"
            style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: `bot-pulse 3.6s ease-out ${i * 1.2}s infinite` }} />
        ))}

        {/* anello tratteggiato lento + archi di energia */}
        <circle cx="50" cy="50" r="44" fill="none" stroke="url(#bot-g2)" strokeWidth="0.8" strokeDasharray="1.5 3.5" opacity=".7"
          style={{ transformOrigin: '50px 50px', animation: 'bot-ccw 40s linear infinite' }} />
        <circle cx="50" cy="50" r="46" fill="none" stroke="url(#bot-g1)" strokeWidth="1.6" strokeLinecap="round"
          pathLength="100" strokeDasharray="16 84"
          style={{ transformOrigin: '50px 50px', animation: 'bot-cw 5s linear infinite' }} />
        <circle cx="50" cy="50" r="46" fill="none" stroke="url(#bot-g2)" strokeWidth="1.6" strokeLinecap="round"
          pathLength="100" strokeDasharray="9 91"
          style={{ transformOrigin: '50px 50px', animation: 'bot-ccw 8s linear infinite' }} />

        {/* esagoni che ruotano in senso opposto */}
        <polygon points={hexPoints(36)} fill="none" stroke="url(#bot-g1)" strokeWidth="1.4" strokeLinejoin="round"
          style={{ transformOrigin: '50px 50px', animation: 'bot-cw 18s linear infinite' }} />
        <polygon points={hexPoints(29)} fill="none" stroke="url(#bot-g2)" strokeWidth="1.1" strokeLinejoin="round" strokeDasharray="6 3"
          style={{ transformOrigin: '50px 50px', animation: 'bot-ccw 12s linear infinite' }} />

        {/* satelliti in orbita a velocità diverse */}
        {[
          { r: 40, s: 7, dir: 'cw', size: 1.8, from: 0 },
          { r: 33, s: 11, dir: 'ccw', size: 1.4, from: 120 },
          { r: 38, s: 16, dir: 'cw', size: 1.2, from: 240 },
        ].map((o, i) => (
          <g key={i} style={{ transformOrigin: '50px 50px', animation: `bot-${o.dir} ${o.s}s linear infinite` }}>
            <circle cx={50 + o.r * Math.cos((o.from * Math.PI) / 180)} cy={50 + o.r * Math.sin((o.from * Math.PI) / 180)}
              r={o.size} fill="url(#bot-g1)" />
          </g>
        ))}

        {/* nucleo: testa del robot con visore che scansiona */}
        <g style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: 'bot-core 2.2s ease-in-out infinite' }}>
          <circle cx="50" cy="50" r="19" fill="url(#bot-core)" stroke="url(#bot-g1)" strokeWidth="1.6" />
          <rect x="39" y="44" width="22" height="11" rx="5.5" fill="#03101c" />
          <g style={{ animation: 'bot-scan 2.4s ease-in-out infinite' }}>
            <circle cx="45.5" cy="49.5" r="2.4" fill="var(--brand)" />
            <circle cx="54.5" cy="49.5" r="2.4" fill="var(--brand)" />
          </g>
        </g>

        {/* scintille */}
        {SPARKS.map((s, i) => (
          <g key={i} transform={`translate(${s.x} ${s.y})`}>
            <path d="M0-3L.9-.9 3 0 .9.9 0 3-.9.9-3 0-.9-.9Z" fill="url(#bot-g1)"
              style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: `bot-spark 2.4s ease-in-out ${s.d}s infinite` }} />
          </g>
        ))}
      </svg>
    </>
  )
}
