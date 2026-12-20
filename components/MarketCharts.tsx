'use client'

import { useEffect, useState } from 'react'
import { useT } from '@/lib/i18n/provider'

type Series = { id: string; name: string; symbol: string; unit: 'usd' | 'pts'; price: number; change: number; points: number[] }
type Data = { crypto: Series[]; stocks: Series[] }

function Sparkline({ points, up, id }: { points: number[]; up: boolean; id: string }) {
  const W = 120
  const H = 44
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  const xy = points.map((p, i) => [(i / (points.length - 1)) * W, H - 4 - ((p - min) / span) * (H - 10)] as const)
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const area = `${line} L${W} ${H} L0 ${H} Z`
  const color = up ? '#3dffb0' : '#ff4d8d'
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-16 w-full" aria-hidden>
      <defs>
        <linearGradient id={`area-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#area-${id})`} style={{ animation: 'mk-fade 1.4s ease-out .5s backwards' }} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        pathLength={1}
        strokeDasharray={1}
        style={{ animation: 'mk-draw 1.8s ease-out forwards', strokeDashoffset: 1 }}
      />
    </svg>
  )
}

export default function MarketCharts({ className = 'mt-16' }: { className?: string }) {
  const { t, locale } = useT()
  const [data, setData] = useState<Data | null | undefined>(undefined) // undefined = carico, null = errore
  const [tab, setTab] = useState<'crypto' | 'stocks'>('crypto')

  useEffect(() => {
    let stop = false
    fetch('/api/markets')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: Data) => !stop && setData(d))
      .catch(() => !stop && setData(null))
    return () => {
      stop = true
    }
  }, [])

  if (data === null || (data && !data.crypto.length && !data.stocks.length)) return null

  const hasBoth = Boolean(data?.crypto.length && data?.stocks.length)
  const active = data ? (tab === 'stocks' && data.stocks.length ? 'stocks' : data.crypto.length ? 'crypto' : 'stocks') : tab
  const list = data ? data[active] : []

  const fmt = (s: Series) =>
    s.unit === 'usd'
      ? new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', maximumFractionDigits: s.price < 10 ? 4 : 2 }).format(s.price)
      : new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(s.price)

  return (
    <section className={className}>
      <style>{`
        @keyframes mk-draw { to { stroke-dashoffset: 0 } }
        @keyframes mk-fade { from { opacity: 0 } to { opacity: 1 } }
        @media (prefers-reduced-motion: reduce) { .mk-card * { animation: none !important; stroke-dashoffset: 0 !important } }
      `}</style>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold">📈 {t('mk_title')}</h2>
          <p className="text-sm text-[var(--muted)]">{t('mk_sub')}</p>
        </div>
        {hasBoth && (
          <div className="glass flex gap-1 !rounded-full p-1 text-sm font-semibold">
            {(['crypto', 'stocks'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`rounded-full px-4 py-1.5 transition ${active === k ? 'bg-gradient-to-br from-[var(--brand)] to-[var(--brand2)] text-[#03101c] shadow' : 'text-[var(--muted)] hover:text-[var(--ink)]'}`}
              >
                {t(k === 'crypto' ? 'mk_crypto' : 'mk_stocks')}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {data === undefined
          ? [0, 1, 2].map((i) => <div key={i} className="skeleton h-44 rounded-3xl" />)
          : list.map((s) => (
              <div key={`${active}-${s.id}`} className="mk-card glass glass-hover p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold">{s.name}</p>
                    <p className="text-xs text-[var(--muted)]">{s.unit === 'usd' ? s.symbol : t('mk_index')}</p>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${s.change >= 0 ? 'bg-[rgba(61,255,176,.12)] text-[var(--ok)]' : 'bg-[rgba(255,77,141,.14)] text-[var(--bad)]'}`}>
                    {s.change >= 0 ? '▲' : '▼'} {Math.abs(s.change).toFixed(2)}%
                  </span>
                </div>
                <p className="mt-2 text-2xl font-extrabold tabular-nums">{fmt(s)}</p>
                <Sparkline points={s.points} up={s.change >= 0} id={`${active}-${s.id}`} />
              </div>
            ))}
      </div>
      <p className="mt-3 text-xs text-[var(--muted)]">{t('mk_note')}</p>
    </section>
  )
}
