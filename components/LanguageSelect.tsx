'use client'

import { useEffect, useRef, useState } from 'react'
import { LANGS } from '@/lib/i18n/dictionaries'
import { useT } from '@/lib/i18n/provider'

// Selettore lingua compatto: pulsante piccolo (globo + sigla) e menu a tendina
// ancorato a destra, così non esce mai dallo schermo.
export default function LanguageSelect() {
  const { lang, setLang, t } = useT()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-label={t('language')}
        title={t('language')}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="btn-ghost cursor-pointer gap-1 !px-3 !py-2 text-sm uppercase"
      >
        <span aria-hidden>🌐</span>
        {lang}
        <svg viewBox="0 0 12 12" className={`h-2.5 w-2.5 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={t('language')}
          className="lang-menu absolute right-0 top-full z-50 mt-2 w-40 max-w-[calc(100vw-1.5rem)] space-y-0.5 rounded-2xl border border-[var(--line)] bg-[var(--panel)]/95 p-1.5 shadow-[0_18px_40px_-12px_rgba(25,240,255,.3)] backdrop-blur-xl"
        >
          {LANGS.map((l) => (
            <li key={l.code} role="option" aria-selected={l.code === lang}>
              <button
                type="button"
                onClick={() => {
                  setLang(l.code)
                  setOpen(false)
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-semibold transition ${
                  l.code === lang ? 'bg-gradient-to-br from-[var(--brand)] to-[var(--brand2)] text-[#03101c]' : 'text-[var(--ink)] hover:bg-[var(--panel2)]'
                }`}
              >
                {l.label}
                {l.code === lang && <span aria-hidden>✓</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
