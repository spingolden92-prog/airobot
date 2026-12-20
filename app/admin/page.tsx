'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import Requests from './Requests'
import Methods from './Methods'

type User = { id: string; email: string; role: string; balance: number; is_blocked: boolean; trial_balance: number | null; trial_ends_at: string | null; last_seen_at: string | null }
type RunInfo = { count: number; last: string; running: boolean; endsAt: string | null }
type Filter = 'all' | 'started' | 'never' | 'trial'
type Visits = { totale: number; oggi: number; registrati: number; non_registrati: number }

export default function Admin() {
  const router = useRouter()
  const [users, setUsers] = useState<User[] | null>(null)
  const [visits, setVisits] = useState<Visits | null>(null)
  const [runs, setRuns] = useState(0)
  const [runInfo, setRunInfo] = useState<Record<string, RunInfo>>({})
  const [filter, setFilter] = useState<Filter>('all')
  const [now, setNow] = useState(0)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState<'users' | 'deposits' | 'withdrawals' | 'methods'>('users')
  const [pending, setPending] = useState({ deposits: 0, withdrawals: 0 })

  const load = useCallback(async () => {
    const supabase = createClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) return router.push('/login')
    const { data: me } = await supabase.from('profiles').select('role').eq('id', auth.user.id).single()
    if (me?.role !== 'admin') return router.push('/dashboard')
    const [u, v, r, pd, pw, ru] = await Promise.all([
      supabase.from('profiles').select('id, email, role, balance, is_blocked, trial_balance, trial_ends_at, last_seen_at').order('created_at', { ascending: false }),
      supabase.rpc('admin_visit_stats'),
      supabase.from('robot_runs').select('id', { count: 'exact', head: true }),
      supabase.from('deposits').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('withdrawals').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('robot_runs').select('user_id, status, started_at, ends_at').order('started_at', { ascending: false }).limit(5000),
    ])
    // per ogni utente: quanti giri ha fatto, quando l'ultimo, se ce n'è uno in corso
    const info: Record<string, RunInfo> = {}
    for (const x of (ru.data ?? []) as { user_id: string; status: string; started_at: string; ends_at: string | null }[]) {
      const cur = info[x.user_id] ?? (info[x.user_id] = { count: 0, last: x.started_at, running: false, endsAt: null })
      cur.count += 1
      if (x.status === 'running') {
        cur.running = true
        cur.endsAt = x.ends_at
      }
    }
    setRunInfo(info)
    setNow(Date.now())
    const failed = u.error || v.error || r.error
    if (failed) setNotice(failed.message)
    setUsers(u.data ?? [])
    setVisits(v.data)
    setRuns(r.count ?? 0)
    setPending({ deposits: pd.count ?? 0, withdrawals: pw.count ?? 0 })
  }, [router])

  useEffect(() => {
    load()
  }, [load])

  // finché qualcuno ha il robot in corso: conto alla rovescia al secondo e lista aggiornata ogni 15 secondi
  const anyRunning = Object.values(runInfo).some((i) => i.running)
  useEffect(() => {
    if (!anyRunning) return
    const tick = setInterval(() => setNow(Date.now()), 1000)
    const refresh = setInterval(() => load(), 15000)
    return () => {
      clearInterval(tick)
      clearInterval(refresh)
    }
  }, [anyRunning, load])

  async function saveBalance(u: User) {
    const value = Number((drafts[u.id] ?? '').replace(',', '.'))
    if (!drafts[u.id]?.trim() || !Number.isFinite(value) || value < 0) return setNotice('Saldo non valido')
    if (!window.confirm(`Impostare il saldo di ${u.email} a ${value}?`)) return
    const { error } = await createClient().rpc('admin_set_balance', { p_user: u.id, p_balance: value })
    setNotice(error ? error.message : 'Saldo aggiornato')
    setDrafts(({ [u.id]: _, ...rest }) => rest)
    load()
  }

  async function toggleBlock(u: User) {
    if (!window.confirm(`${u.is_blocked ? 'Riattivare' : 'Bannare'} ${u.email}?`)) return
    const { error } = await createClient().rpc('admin_set_blocked', { p_user: u.id, p_blocked: !u.is_blocked })
    setNotice(error ? error.message : 'Fatto')
    load()
  }

  if (!users) return <main className="p-8 text-center">Caricamento…</main>

  const emails = Object.fromEntries(users.map((u) => [u.id, u.email]))
  const fmt = (n: number) => n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  // il credito di prova conta solo finché la prova è attiva
  const trialOf = (u: User) => (u.trial_ends_at && Date.parse(u.trial_ends_at) > now ? Number(u.trial_balance ?? 0) : null)
  const started = users.filter((u) => runInfo[u.id]).length
  const inTrial = users.filter((u) => trialOf(u) !== null).length
  const shownUsers = users.filter((u) => {
    if (!u.email?.toLowerCase().includes(search.toLowerCase())) return false
    if (filter === 'started') return Boolean(runInfo[u.id])
    if (filter === 'never') return !runInfo[u.id]
    if (filter === 'trial') return trialOf(u) !== null
    return true
  })

  const stats = [
    ['Iscritti', users.length],
    ['Corse', runs],
    ['Hanno avviato il robot', started],
    ['In prova', inTrial],
    ['Crediti in saldo', users.reduce((sum, u) => sum + Number(u.balance), 0).toLocaleString('it-IT')],
    ['Visite totali', visits?.totale ?? 0],
    ['Visite oggi', visits?.oggi ?? 0],
    ['Visitatori registrati', visits?.registrati ?? 0],
    ['Visitatori non registrati', visits?.non_registrati ?? 0],
  ]

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <h1 className="text-2xl font-extrabold">Pannello admin</h1>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="glass p-4">
            <p className="text-xs text-[var(--muted)]">{label}</p>
            <p className="text-2xl font-extrabold">{value}</p>
          </div>
        ))}
      </section>
      <nav className="flex flex-wrap gap-2">
        {([['users', 'Utenti', 0], ['deposits', 'Depositi', pending.deposits], ['withdrawals', 'Prelievi', pending.withdrawals], ['methods', 'Indirizzi', 0]] as const).map(([key, label, n]) => (
          <button key={key} className={tab === key ? 'btn !px-4 !py-2' : 'btn-ghost'} onClick={() => setTab(key)}>
            {label}
            {n > 0 && <span className="ml-1 rounded-full bg-red-600 px-2 text-xs font-bold text-white">{n}</span>}
          </button>
        ))}
      </nav>
      {tab === 'methods' && <Methods />}
      {(tab === 'deposits' || tab === 'withdrawals') && <Requests key={tab} kind={tab} emails={emails} onChange={load} />}
      {tab === 'users' && notice && <p className="glass p-3 text-center text-sm">{notice}</p>}
      {tab === 'users' && <input className="w-full rounded-xl border border-[var(--line)] bg-[var(--panel2)] px-3 py-2" placeholder="Cerca email" value={search} onChange={(e) => setSearch(e.target.value)} />}
      {tab === 'users' && (
        <div className="flex flex-wrap gap-2">
          {([['all', 'Tutti'], ['started', 'Hanno avviato'], ['never', 'Mai avviato'], ['trial', 'In prova']] as const).map(([key, label]) => (
            <button key={key} className={filter === key ? 'btn !px-3 !py-1.5 text-sm' : 'btn-ghost !px-3 !py-1.5 text-sm'} onClick={() => setFilter(key)}>{label}</button>
          ))}
        </div>
      )}
      {tab === 'users' && shownUsers.map((u) => {
        const info = runInfo[u.id]
        const trial = trialOf(u)
        return (
        <article key={u.id} className="glass space-y-2 p-4">
          <p className="break-all font-bold">
            {u.email} {u.role === 'admin' && '· admin'} {u.is_blocked && <span className="text-[var(--bad)]">· bannato</span>}
          </p>
          <p className="text-sm">
            Saldo: {fmt(Number(u.balance))}
            {trial !== null && (
              <>
                {' '}· 🎁 Prova: {fmt(trial)} · <b>Totale: {fmt(Number(u.balance) + trial)}</b>
              </>
            )}
          </p>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            {info ? (
              <span className="rounded-full bg-[rgba(61,255,176,.12)] px-2.5 py-0.5 text-xs font-bold text-[var(--ok)]">
                🤖 Ha avviato il robot · {info.count} {info.count === 1 ? 'giro' : 'giri'}
              </span>
            ) : (
              <span className="rounded-full bg-[var(--panel2)] px-2.5 py-0.5 text-xs font-bold text-[var(--muted)]">⚪ Mai avviato</span>
            )}
            {info?.running && (() => {
              const left = info.endsAt ? Math.max(0, Math.ceil((Date.parse(info.endsAt) - now) / 1000)) : 0
              return (
                <span className="rounded-full bg-[var(--panel2)] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[var(--brand)]">
                  {left > 0 ? `⏱ in corso · mancano ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '⏱ tempo finito · in attesa di accredito'}
                </span>
              )
            })()}
            {info && <span className="text-xs text-[var(--muted)]">ultimo: {new Date(info.last).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
            {trial !== null && u.trial_ends_at && (
              <span className="text-xs text-[var(--muted)]">prova fino al {new Date(u.trial_ends_at).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
            )}
          </p>
          <p className="text-xs text-[var(--muted)]">
            🕒 Ultimo accesso: {u.last_seen_at
              ? new Date(u.last_seen_at).toLocaleString('it-IT', { timeZone: 'Europe/Rome', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
              : 'mai (prima dell\'aggiornamento)'}
          </p>
          <div className="flex flex-wrap gap-2">
            <input className="w-32 rounded-xl border border-[var(--line)] bg-[var(--panel2)] px-3 py-2" inputMode="decimal" placeholder="Nuovo saldo"
              value={drafts[u.id] ?? ''} onChange={(e) => setDrafts({ ...drafts, [u.id]: e.target.value })} />
            <button className="btn-ghost" onClick={() => saveBalance(u)}>Salva</button>
            {u.role !== 'admin' && (
              <button className="btn-ghost" onClick={() => toggleBlock(u)}>{u.is_blocked ? 'Riattiva' : 'Banna'}</button>
            )}
          </div>
        </article>
        )
      })}
    </main>
  )
}
