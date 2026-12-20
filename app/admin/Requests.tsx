'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { money, STATUS_LABEL, STATUS_STYLE } from '@/lib/format'

type Kind = 'deposits' | 'withdrawals'
type Row = {
  id: string; user_id: string; amount: number; status: string; admin_note: string | null
  created_at: string; reference?: string | null; method_label?: string | null; destination?: string; network?: string | null
}

const CONFIG = {
  deposits: { rpc: 'admin_review_deposit', title: 'Depositi', detail: (r: Row) => [r.method_label, r.reference].filter(Boolean).join(' · '), approve: 'Approva e accredita' },
  withdrawals: { rpc: 'admin_review_withdrawal', title: 'Prelievi', detail: (r: Row) => [r.network, r.destination].filter(Boolean).join(' · '), approve: 'Segna come pagato' },
}

export default function Requests({ kind, emails, onChange }: { kind: Kind; emails: Record<string, string>; onChange: () => void }) {
  const cfg = CONFIG[kind]
  const [rows, setRows] = useState<Row[] | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [filter, setFilter] = useState<'pending' | 'all'>('pending')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await createClient().from(kind).select('*').order('created_at', { ascending: false })
    if (error) setNotice(error.message)
    setRows(data ?? [])
  }, [kind])

  useEffect(() => {
    load()
  }, [load])

  async function review(r: Row, approve: boolean) {
    const verb = approve ? cfg.approve.toLowerCase() : 'rifiutare'
    if (!window.confirm(`Confermi: ${verb} ${money(Number(r.amount))} di ${emails[r.user_id] ?? 'utente'}?`)) return
    const { error } = await createClient().rpc(cfg.rpc, { p_id: r.id, p_approve: approve, p_note: notes[r.id] ?? null })
    setNotice(error ? error.message : approve ? 'Approvato' : 'Rifiutato')
    load()
    onChange()
  }

  if (!rows) return <p className="text-center">Caricamento…</p>
  const shown = filter === 'pending' ? rows.filter((r) => r.status === 'pending') : rows

  return (
    <section className="space-y-3">
      <div className="flex gap-2">
        <button className={filter === 'pending' ? 'btn !px-4 !py-2' : 'btn-ghost'} onClick={() => setFilter('pending')}>
          In attesa ({rows.filter((r) => r.status === 'pending').length})
        </button>
        <button className={filter === 'all' ? 'btn !px-4 !py-2' : 'btn-ghost'} onClick={() => setFilter('all')}>Tutti ({rows.length})</button>
      </div>
      {notice && <p className="glass p-3 text-center text-sm">{notice}</p>}
      {shown.map((r) => (
        <article key={r.id} className="glass space-y-2 p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <b className="break-all">{emails[r.user_id] ?? 'utente'}</b>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[r.status]}`}>{STATUS_LABEL[r.status]}</span>
          </div>
          <p className="text-lg font-extrabold tabular-nums">{money(Number(r.amount))}</p>
          <p className="break-all text-xs text-[var(--muted)]">
            {new Date(r.created_at).toLocaleString('it-IT')}{cfg.detail(r) ? ` · ${cfg.detail(r)}` : ''}
          </p>
          {r.admin_note && <p className="text-xs">Nota: {r.admin_note}</p>}
          {r.status === 'pending' && (
            <div className="flex flex-wrap gap-2">
              <input className="min-w-40 flex-1 rounded-xl border border-[var(--line)] bg-[var(--panel2)] px-3 py-2" placeholder="Nota (opzionale)" maxLength={300}
                value={notes[r.id] ?? ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
              <button className="btn !px-4 !py-2" onClick={() => review(r, true)}>{cfg.approve}</button>
              <button className="btn-ghost" onClick={() => review(r, false)}>Rifiuta</button>
            </div>
          )}
        </article>
      ))}
      {shown.length === 0 && <p className="text-center text-[var(--muted)]">Nessuna richiesta.</p>}
    </section>
  )
}
