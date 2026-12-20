'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type Method = { id: string; label: string; address: string; note: string | null; active: boolean }
const field = 'w-full rounded-xl border border-[var(--line)] bg-[var(--panel2)] px-3 py-2'
const empty = { id: null as string | null, label: '', address: '', note: '', active: true }

export default function Methods() {
  const [list, setList] = useState<Method[] | null>(null)
  const [form, setForm] = useState(empty)
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await createClient().from('deposit_methods').select('*').order('created_at')
    if (error) setNotice(error.message)
    setList(data ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const { error } = await createClient().rpc('admin_save_deposit_method', {
      p_id: form.id, p_label: form.label, p_address: form.address, p_note: form.note, p_active: form.active,
    })
    setNotice(error ? error.message : 'Salvato')
    if (!error) setForm(empty)
    load()
  }

  async function remove(m: Method) {
    if (!window.confirm(`Eliminare "${m.label}"?`)) return
    const { error } = await createClient().rpc('admin_delete_deposit_method', { p_id: m.id })
    setNotice(error ? error.message : 'Eliminato')
    load()
  }

  async function toggle(m: Method) {
    const { error } = await createClient().rpc('admin_save_deposit_method', {
      p_id: m.id, p_label: m.label, p_address: m.address, p_note: m.note, p_active: !m.active,
    })
    if (error) setNotice(error.message)
    load()
  }

  if (!list) return <p className="text-center">Caricamento…</p>

  return (
    <section className="space-y-4">
      <form onSubmit={save} className="glass space-y-3 p-4">
        <h2 className="font-bold">{form.id ? 'Modifica metodo' : 'Nuovo indirizzo di deposito (crypto)'}</h2>
        <input className={field} placeholder="Crypto e rete (es. USDT TRC20, BTC, ETH ERC20)" required maxLength={60} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
        <input className={field} placeholder="Indirizzo wallet" required maxLength={300} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        <input className={field} placeholder="Nota per l'utente (opzionale, es. memo/tag richiesto)" maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Visibile agli utenti</label>
        <div className="flex gap-2">
          <button className="btn !px-4 !py-2">Salva</button>
          {form.id && <button type="button" className="btn-ghost" onClick={() => setForm(empty)}>Annulla modifica</button>}
        </div>
      </form>
      {notice && <p className="glass p-3 text-center text-sm">{notice}</p>}
      {list.map((m) => (
        <article key={m.id} className="glass space-y-1 p-4 text-sm">
          <p className="font-bold">{m.label} {!m.active && <span className="text-[var(--muted)]">· nascosto</span>}</p>
          <p className="break-all">{m.address}</p>
          {m.note && <p className="text-xs text-[var(--muted)]">{m.note}</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            <button className="btn-ghost !px-3 !py-1 text-xs" onClick={() => setForm({ id: m.id, label: m.label, address: m.address, note: m.note ?? '', active: m.active })}>Modifica</button>
            <button className="btn-ghost !px-3 !py-1 text-xs" onClick={() => toggle(m)}>{m.active ? 'Nascondi' : 'Mostra'}</button>
            <button className="btn-ghost !px-3 !py-1 text-xs" onClick={() => remove(m)}>Elimina</button>
          </div>
        </article>
      ))}
      {list.length === 0 && <p className="text-center text-[var(--muted)]">Nessun indirizzo configurato.</p>}
    </section>
  )
}
