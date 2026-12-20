// Bit di dati che salgono lentamente sullo sfondo, dietro ai contenuti.
const C = 'var(--brand)'
const V = 'var(--brand2)'
const ITEMS = [
  { e: '01', left: '6%', size: 20, dur: 19, delay: 0, c: C },
  { e: '◆', left: '17%', size: 14, dur: 24, delay: -8, c: V },
  { e: '10', left: '31%', size: 18, dur: 21, delay: -13, c: C },
  { e: '+', left: '48%', size: 20, dur: 26, delay: -4, c: V },
  { e: '110', left: '63%', size: 16, dur: 22, delay: -16, c: C },
  { e: '▲', left: '78%', size: 14, dur: 20, delay: -10, c: V },
  { e: '01', left: '91%', size: 18, dur: 25, delay: -2, c: C },
]

export default function FloatingBits() {
  return (
    <div aria-hidden className="coins pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {ITEMS.map((c, i) => (
        <span key={i} className="coin" style={{ left: c.left, fontSize: c.size, color: c.c, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` }}>
          {c.e}
        </span>
      ))}
    </div>
  )
}
