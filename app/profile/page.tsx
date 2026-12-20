'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { money } from '@/lib/format'
import { useT } from '@/lib/i18n/provider'

type Run = { id: string; status: string; reward: number | null; is_trial: boolean; started_at: string }
type Stats = { runs: number; earned: number; deposited: number; withdrawn: number; invited: number }

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="glass glass-hover p-4">
      <p className="text-xs text-[var(--muted)]">{label}</p>
      <p className={`mt-1 font-extrabold tabular-nums ${strong ? 'text-gradient text-2xl' : 'text-xl'}`}>{value}</p>
    </div>
  )
}

export default function ProfilePage() {
  const router = useRouter()
  const { t, locale } = useT()
  const [ready, setReady] = useState(false)
  const [email, setEmail] = useState('')
  const [since, setSince] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [balance, setBalance] = useState(0)
  const [code, setCode] = useState('')
  const [runs, setRuns] = useState<Run[]>([])
  const [stats, setStats] = useState<Stats>({ runs: 0, earned: 0, deposited: 0, withdrawn: 0, invited: 0 })
  const [copied, setCopied] = useState(false)
  const [password, setPassword] = useState('')
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pwBusy, setPwBusy] = useState(false)

  useEffect(() => {
    async function load() {
      const supabase = createClient()
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) {
        router.replace('/login')
        return
      }
      const id = auth.user.id
      const [p, r, d, w, ref] = await Promise.all([
        supabase.from('profiles').select('email, role, balance, trial_balance, trial_ends_at, created_at, ref_code').eq('id', id).single(),
        supabase.from('robot_runs').select('id, status, reward, is_trial, started_at').eq('user_id', id).order('started_at', { ascending: false }).limit(1000),
        supabase.from('deposits').select('amount').eq('user_id', id).eq('status', 'approved'),
        supabase.from('withdrawals').select('amount').eq('user_id', id).eq('status', 'approved'),
        supabase.rpc('my_referrals'),
      ])
      const trialLive = p.data?.trial_ends_at ? Date.parse(p.data.trial_ends_at) > Date.now() : false
      setEmail(p.data?.email ?? auth.user.email ?? '')
      setSince(p.data?.created_at ?? auth.user.created_at ?? null)
      setIsAdmin(p.data?.role === 'admin')
      setBalance(Number(p.data?.balance ?? 0) + (trialLive ? Number(p.data?.trial_balance ?? 0) : 0))
      setCode(p.data?.ref_code ?? '')
      const all = (r.data as Run[]) ?? []
      const done = all.filter((x) => x.status === 'completed')
      setRuns(all.slice(0, 5))
      setStats({
        runs: done.length,
        // il credito di prova scade, quindi non conta nel guadagno
        earned: done.filter((x) => !x.is_trial).reduce((s, x) => s + Number(x.reward ?? 0), 0),
        deposited: (d.data ?? []).reduce((s, x) => s + Number(x.amount), 0),
        withdrawn: (w.data ?? []).reduce((s, x) => s + Number(x.amount), 0),
        invited: ((ref.data as unknown[]) ?? []).length,
      })
      setReady(true)
    }
    load()
  }, [router])

  async function copyLink() {
    await navigator.clipboard.writeText(`${window.location.origin}/register?ref=${code}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    setPwMsg(null)
    if (password.length < 8) return setPwMsg({ ok: false, text: t('reg_pw_short') })
    setPwBusy(true)
    const { error } = await createClient().auth.updateUser({ password })
    setPwBusy(false)
    if (error) return setPwMsg({ ok: false, text: t('prof_pw_error') })
    setPassword('')
    setPwMsg({ ok: true, text: t('prof_pw_saved') })
  }

  async function logout() {
    await createClient().auth.signOut()
    router.push('/')
    router.refresh()
  }

  if (!ready) return <main className="p-8 text-center">{t('loading')}</main>

  return (
    <main className="stagger mx-auto max-w-2xl space-y-6 px-4 py-8">
      <section className="glass glass-hover flex items-center gap-4 p-6">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[var(--brand)] to-[var(--brand2)] text-2xl font-extrabold text-[#03101c] shadow-lg">
          {email.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0">
          <h1 className="text-sm font-semibold text-[var(--muted)]">{t('prof_title')}</h1>
          <p className="truncate text-lg font-extrabold">{email}</p>
          <p className="text-xs text-[var(--muted)]">
            {since && t('prof_since', { date: new Date(since).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) })}
            {isAdmin && <span className="ml-2 rounded-full bg-[var(--panel2)] px-2 py-0.5 font-bold text-[var(--brand)]">{t('prof_admin')}</span>}
          </p>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Stat strong label={t('dash_balance')} value={money(balance, locale)} />
        </div>
        <Stat label={t('prof_runs')} value={String(stats.runs)} />
        <Stat label={t('prof_earned')} value={money(stats.earned, locale)} />
        <Stat label={t('prof_deposited')} value={money(stats.deposited, locale)} />
        <Stat label={t('prof_withdrawn')} value={money(stats.withdrawn, locale)} />
        <div className="col-span-2">
          <Stat label={t('prof_invited')} value={String(stats.invited)} />
        </div>
      </section>

      <section className="glass glass-hover p-5">
        <h2 className="mb-2 font-bold">{t('prof_last_runs')}</h2>
        {runs.map((r, i) => (
          <p key={r.id} style={{ animationDelay: `${i * 70}ms` }} className="row-in flex items-center justify-between border-t border-[var(--line)] py-2 text-sm">
            <span>
              {new Date(r.started_at).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              {r.is_trial && <span className="ml-2 rounded-full bg-[var(--panel2)] px-2 py-0.5 text-xs font-bold text-[var(--brand)]">{t('prof_run_trial')}</span>}
            </span>
            {r.status === 'running' ? (
              <b className="text-[var(--brand)]">{t('prof_run_running')}</b>
            ) : (
              <b className="text-[var(--ok)]">+{money(Number(r.reward ?? 0), locale)}</b>
            )}
          </p>
        ))}
        {runs.length === 0 && <p className="text-sm text-[var(--muted)]">{t('prof_no_runs')}</p>}
      </section>

      <section className="glass glass-hover p-5">
        <p className="text-sm text-[var(--muted)]">{t('ref_code')} <b className="text-[var(--ink)]">{code}</b></p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <button className="btn-ghost" onClick={copyLink} disabled={!code}>{copied ? t('copied') : t('ref_copy')}</button>
          <Link href="/referral" className="btn-ghost">{t('prof_see_invites')}</Link>
        </div>
      </section>

      <form onSubmit={changePassword} className="glass glass-hover space-y-3 p-5">
        <h2 className="font-bold">{t('prof_security')}</h2>
        <input className="input" type="password" autoComplete="new-password" placeholder={t('prof_new_pw_ph')} value={password} onChange={(e) => setPassword(e.target.value)} />
        {pwMsg && <p className={`text-sm font-medium ${pwMsg.ok ? 'text-[var(--ok)]' : 'text-[var(--bad)]'}`}>{pwMsg.text}</p>}
        <button className="btn w-full" disabled={pwBusy || !password}>{t('prof_change_pw')}</button>
      </form>

      <button onClick={logout} className="btn-ghost w-full">{t('nav_logout')}</button>
    </main>
  )
}
