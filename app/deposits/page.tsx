'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { money, STATUS_STYLE } from '@/lib/format'
import { useT } from '@/lib/i18n/provider'
import type { Key } from '@/lib/i18n/dictionaries'

type Method = { id: string; label: string; address: string; note: string | null }
type Deposit = { id: string; amount: number; reference: string | null; method_label: string | null; status: string; admin_note: string | null; created_at: string }

export default function Deposits() {
  const router = useRouter()
  const { t, err, locale } = useT()
  const [ready, setReady] = useState(false)
  const [list, setList] = useState<Deposit[]>([])
  const [methods, setMethods] = useState<Method[]>([])
  const [copied, setCopied] = useState('')
  const [amount, setAmount] = useState('')
  const [reference, setReference] = useState('')
  const [method, setMethod] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const supabase = createClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) return router.push('/login')
    const [d, m] = await Promise.all([
      supabase.from('deposits').select('*').eq('user_id', auth.user.id).order('created_at', { ascending: false }),
      supabase.from('deposit_methods').select('id, label, address, note').eq('active', true).order('created_at'),
    ])
    if (d.error || m.error) setNotice((d.error || m.error)!.message)
    setList(d.data ?? [])
    setMethods(m.data ?? [])
    setReady(true)
  }, [router])

  useEffect(() => {
    load()
    const timer = setInterval(load, 15000)
    return () => clearInterval(timer)
  }, [load])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const value = Number(amount.replace(',', '.'))
    if (!Number.isFinite(value) || value <= 0) return setNotice(t('err_invalid_amount'))
    if (!method) return setNotice(t('dep_choose_method'))
    setBusy(true)
    const { error } = await createClient().rpc('request_deposit', { p_amount: value, p_reference: reference, p_method: method })
    setBusy(false)
    if (error) return setNotice(error.message)
    setNotice(t('dep_sent'))
    setAmount('')
    setReference('')
    setMethod('')
    load()
  }

  async function copy(m: Method) {
    try {
      await navigator.clipboard.writeText(m.address)
      setCopied(m.id)
      setTimeout(() => setCopied(''), 1800)
    } catch {}
  }

  async function cancel(id: string) {
    if (!window.confirm(t('dep_cancel_confirm'))) return
    const { error } = await createClient().rpc('cancel_deposit', { p_id: id })
    setNotice(error ? error.message : t('dep_cancelled'))
    load()
  }

  if (!ready) return <main className="p-8 text-center">{t('loading')}</main>

  return (
    <main className="stagger mx-auto max-w-2xl space-y-6 px-4 py-8">
      <section className="glass space-y-3 p-6">
        <h2 className="text-xl font-extrabold">{t('dep_where')}</h2>
        {methods.map((m) => (
          <div key={m.id} className="rounded-xl bg-[var(--panel2)] p-3 text-sm">
            <b>{m.label}</b>
            <p className="break-all">{m.address}</p>
            {m.note && <p className="text-xs text-[var(--muted)]">{m.note}</p>}
            <button type="button" className="btn-ghost mt-2 !px-3 !py-1 text-xs" onClick={() => copy(m)}>{copied === m.id ? t('copied') : t('dep_copy')}</button>
          </div>
        ))}
        {methods.length === 0 && <p className="text-sm text-[var(--muted)]">{t('dep_no_address')}</p>}
      </section>

      <form onSubmit={submit} className="glass space-y-3 p-6">
        <h1 className="text-2xl font-extrabold">{t('dep_title')}</h1>
        <p className="text-sm text-[var(--muted)]">{t('dep_help')}</p>
        <select className="input" required value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="">{t('dep_method_ph')}</option>
          {methods.map((m) => <option key={m.id} value={m.label}>{m.label}</option>)}
        </select>
        <input className="input" inputMode="decimal" placeholder={t('dep_amount_ph')} required value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input className="input" placeholder={t('dep_hash_ph')} required minLength={8} maxLength={200} value={reference} onChange={(e) => setReference(e.target.value)} />
        <button className="btn w-full" disabled={busy || methods.length === 0}>{t('dep_submit')}</button>
      </form>

      {notice && <p className="glass p-3 text-center text-sm">{err(notice)}</p>}

      <section className="glass p-5">
        <h2 className="mb-2 font-bold">{t('dep_your')}</h2>
        {list.map((d) => (
          <div key={d.id} className="border-t border-[var(--line)] py-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <b className="tabular-nums">{money(Number(d.amount), locale)}</b>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[d.status]}`}>{t(('st_' + d.status) as Key)}</span>
            </div>
            <p className="text-xs text-[var(--muted)]">
              {new Date(d.created_at).toLocaleString(locale)}{d.method_label && ` · ${d.method_label}`}{d.reference && ` · ${d.reference}`}
            </p>
            {d.admin_note && <p className="mt-1 text-xs">{t('note')} {d.admin_note}</p>}
            {d.status === 'pending' && (
              <button className="btn-ghost mt-2 !px-3 !py-1 text-xs" onClick={() => cancel(d.id)}>{t('cancel')}</button>
            )}
          </div>
        ))}
        {list.length === 0 && <p className="text-sm text-[var(--muted)]">{t('dep_none')}</p>}
      </section>
    </main>
  )
}
