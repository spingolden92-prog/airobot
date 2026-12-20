'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { money, STATUS_STYLE } from '@/lib/format'
import { useT } from '@/lib/i18n/provider'
import type { Key } from '@/lib/i18n/dictionaries'

type Withdrawal = { id: string; amount: number; destination: string; network: string | null; status: string; admin_note: string | null; created_at: string }

export default function Withdrawals() {
  const router = useRouter()
  const { t, err, locale } = useT()
  const [ready, setReady] = useState(false)
  const [balance, setBalance] = useState(0)
  const [canWithdraw, setCanWithdraw] = useState(true)
  const [list, setList] = useState<Withdrawal[]>([])
  const [amount, setAmount] = useState('')
  const [destination, setDestination] = useState('')
  const [network, setNetwork] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const supabase = createClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) return router.push('/login')
    const [p, w] = await Promise.all([
      supabase.from('profiles').select('balance, has_deposited, role').eq('id', auth.user.id).single(),
      supabase.from('withdrawals').select('*').eq('user_id', auth.user.id).order('created_at', { ascending: false }),
    ])
    if (p.error || w.error) setNotice((p.error || w.error)!.message)
    setBalance(Number(p.data?.balance ?? 0))
    // senza deposito non si può prelevare (gli admin sono esenti)
    setCanWithdraw(Boolean(p.data?.has_deposited) || p.data?.role === 'admin')
    setList(w.data ?? [])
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
    if (value > balance) return setNotice(t('err_insufficient'))
    setBusy(true)
    const { error } = await createClient().rpc('request_withdrawal', { p_amount: value, p_destination: destination, p_network: network })
    setBusy(false)
    if (error) return setNotice(error.message)
    setNotice(t('wd_sent'))
    setAmount('')
    setDestination('')
    setNetwork('')
    load()
  }

  async function cancel(id: string) {
    if (!window.confirm(t('wd_cancel_confirm'))) return
    const { error } = await createClient().rpc('cancel_withdrawal', { p_id: id })
    setNotice(error ? error.message : t('wd_cancelled'))
    load()
  }

  if (!ready) return <main className="p-8 text-center">{t('loading')}</main>

  return (
    <main className="stagger mx-auto max-w-2xl space-y-6 px-4 py-8">
      <form onSubmit={submit} className="glass space-y-3 p-6">
        <h1 className="text-2xl font-extrabold">{t('wd_title')}</h1>
        <p className="text-sm text-[var(--muted)]">{t('wd_available')} <b>{money(balance, locale)}</b></p>
        <input className="input" inputMode="decimal" placeholder={t('wd_amount_ph')} required value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input className="input" placeholder={t('wd_network_ph')} required maxLength={60} value={network} onChange={(e) => setNetwork(e.target.value)} />
        <input className="input" placeholder={t('wd_address_ph')} required maxLength={200} value={destination} onChange={(e) => setDestination(e.target.value)} />
        <p className="text-xs text-[var(--muted)]">{t('wd_warning')}</p>
        {!canWithdraw && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-[var(--bad)]">{t('err_wd_need_deposit')}</p>
            <Link href="/deposits" className="btn-ghost inline-flex">{t('dash_go_deposit')}</Link>
          </div>
        )}
        <button className="btn w-full" disabled={busy || balance <= 0 || !canWithdraw}>{t('wd_submit')}</button>
      </form>

      {notice && <p className="glass p-3 text-center text-sm">{err(notice)}</p>}

      <section className="glass p-5">
        <h2 className="mb-2 font-bold">{t('wd_your')}</h2>
        {list.map((w) => (
          <div key={w.id} className="border-t border-[var(--line)] py-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <b className="tabular-nums">{money(Number(w.amount), locale)}</b>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[w.status]}`}>{t(('st_' + w.status) as Key)}</span>
            </div>
            <p className="break-all text-xs text-[var(--muted)]">
              {new Date(w.created_at).toLocaleString(locale)}{w.network && ` · ${w.network}`} · {w.destination}
            </p>
            {w.admin_note && <p className="mt-1 text-xs">{t('note')} {w.admin_note}</p>}
            {w.status === 'pending' && (
              <button className="btn-ghost mt-2 !px-3 !py-1 text-xs" onClick={() => cancel(w.id)}>{t('cancel')}</button>
            )}
          </div>
        ))}
        {list.length === 0 && <p className="text-sm text-[var(--muted)]">{t('wd_none')}</p>}
      </section>
    </main>
  )
}
