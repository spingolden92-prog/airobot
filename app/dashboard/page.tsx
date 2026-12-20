'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { money } from '@/lib/format'
import { useT } from '@/lib/i18n/provider'
import type { Key } from '@/lib/i18n/dictionaries'
import RobotAnimation from '@/components/RobotAnimation'
import Icon from '@/components/Icons'
import MarketCharts from '@/components/MarketCharts'

const DURATION = 300 // secondi: durata della corsa (5 minuti), deve coincidere con start_robot()
const PHASES = ['dash_phase_1', 'dash_phase_2', 'dash_phase_3', 'dash_phase_4', 'dash_phase_5'] as const

function countdown(ms: number, dayUnit: string) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const d = Math.floor(total / 86400)
  const hh = String(Math.floor((total % 86400) / 3600)).padStart(2, '0')
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0')
  const ss = String(total % 60).padStart(2, '0')
  return `${d}${dayUnit} ${hh}:${mm}:${ss}`
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

type Run = { id: string; status: string; ends_at: string; run_date: string; reward: number | null; is_trial: boolean }
type Move = { id: string; amount: number; type: string; created_at: string }

const MOVE_KEYS: Record<string, string> = {
  robot_start: 'mv_robot_start',
  robot_payout: 'mv_robot_payout',
  deposit: 'mv_deposit',
  withdrawal: 'mv_withdrawal',
  withdrawal_refund: 'mv_withdrawal_refund',
  referral_bonus: 'mv_referral_bonus',
}

function useCountUp(target: number) {
  const [value, setValue] = useState(target)
  const current = useRef(target)
  useEffect(() => {
    const from = current.current
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const p = Math.min((now - start) / 1200, 1)
      current.current = from + (target - from) * (1 - (1 - p) ** 3)
      setValue(current.current)
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target])
  return value
}

export default function Home() {
  const router = useRouter()
  const { t, err, locale } = useT()
  const [ready, setReady] = useState(false)
  const [balance, setBalance] = useState(0)
  const [run, setRun] = useState<Run | null>(null)
  const [moves, setMoves] = useState<Move[]>([])
  const [left, setLeft] = useState(0)
  const [reward, setReward] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [trial, setTrial] = useState(0)
  const [trialEnds, setTrialEnds] = useState<string | null>(null)
  const [rewardTrial, setRewardTrial] = useState(false)
  const [trialLive, setTrialLive] = useState(false)
  const [hasDeposited, setHasDeposited] = useState(false)
  const [trialLeft, setTrialLeft] = useState(0)
  const shown = useCountUp(balance + trial)

  const load = useCallback(async () => {
    const supabase = createClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) return router.push('/login')
    const id = auth.user.id
    const [p, r, m] = await Promise.all([
      supabase.from('profiles').select('balance, role, trial_balance, trial_ends_at, has_deposited').eq('id', id).single(),
      supabase.from('robot_runs').select('*').eq('user_id', id).order('started_at', { ascending: false }).limit(1),
      supabase.from('balance_transactions').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(5),
    ])
    const failed = p.error || r.error || m.error
    if (failed) setError(failed.message)
    setBalance(Number(p.data?.balance ?? 0))
    setIsAdmin(p.data?.role === 'admin')
    setHasDeposited(Boolean(p.data?.has_deposited))
    // credito di prova: conta solo finché la prova è attiva, poi torna a 0
    const ends = p.data?.trial_ends_at ?? null
    const live = ends !== null && Date.parse(ends) > Date.now()
    const tb = Number(p.data?.trial_balance ?? 0)
    setTrialEnds(ends)
    setTrialLive(live)
    setTrialLeft(live && ends ? Date.parse(ends) - Date.now() : 0)
    setTrial(live ? tb : 0)
    if (!live && tb > 0) await supabase.rpc('refresh_trial')
    const last: Run | null = r.data?.[0] ?? null
    setRun(last)
    if (last?.status === 'running') {
      setLeft(Math.min(DURATION, Math.max(0, Math.ceil((Date.parse(last.ends_at) - Date.now()) / 1000))))
    }
    setMoves(m.data ?? [])
    setReady(true)
  }, [router])

  useEffect(() => {
    load()
  }, [load])

  // conto alla rovescia dei 3 giorni di prova
  useEffect(() => {
    if (!trialLive || !trialEnds) return
    const timer = setInterval(() => {
      const ms = Date.parse(trialEnds) - Date.now()
      if (ms <= 0) {
        clearInterval(timer)
        load()
        return
      }
      setTrialLeft(ms)
    }, 1000)
    return () => clearInterval(timer)
  }, [trialLive, trialEnds, load])

  const running = run?.status === 'running'
  const trialOver = trialEnds !== null && !trialLive
  // il saldo vero (bonus invito compreso) si usa solo dopo aver depositato; la prova ha il suo credito
  const canStart = (balance > 0 && (hasDeposited || isAdmin)) || trial > 0
  const phase = Math.min(PHASES.length - 1, Math.floor(((DURATION - left) / DURATION) * PHASES.length))
  // gli admin non hanno il limite di una corsa al giorno
  const usedToday = !isAdmin && run?.run_date === new Date().toISOString().slice(0, 10)

  // Conto alla rovescia calcolato dall'orario di fine (resta preciso anche con la scheda in background)
  useEffect(() => {
    if (!running || !run) return
    let stop = false
    let completing = false
    let retryAt = 0
    const tick = async () => {
      const remaining = Math.min(DURATION, Math.max(0, Math.ceil((Date.parse(run.ends_at) - Date.now()) / 1000)))
      setLeft(remaining)
      if (remaining > 0 || completing || Date.now() < retryAt) return
      completing = true
      const { data, error } = await createClient().rpc('complete_robot', { p_run_id: run.id })
      if (stop) return
      if (error) {
        if (error.message.includes('non ha ancora finito')) {
          completing = false
          retryAt = Date.now() + 2000
          return
        }
        if (error.message.includes('già conclusa')) {
          // chiusa in automatico dal server (anche con l'app chiusa): ricarico saldo e premio
          const { data: done } = await createClient().from('robot_runs').select('reward').eq('id', run.id).single()
          if (done?.reward != null) {
            setReward(Number(done.reward))
            setRewardTrial(Boolean(run.is_trial))
          }
          clearInterval(timer)
          load()
          return
        }
        clearInterval(timer)
        return setError(error.message)
      }
      setReward(Number(data.reward))
      setRewardTrial(Boolean(run.is_trial))
      load()
    }
    const timer = setInterval(tick, 500)
    tick()
    return () => {
      stop = true
      clearInterval(timer)
    }
  }, [running, run, load])

  async function start() {
    setBusy(true)
    setError('')
    setReward(null)
    const { error } = await createClient().rpc('start_robot')
    if (error) setError(error.message)
    await load()
    setBusy(false)
  }

  if (!ready) return <main className="p-8 text-center">{t('loading')}</main>

  return (
    <>
    <main className="stagger mx-auto max-w-xl space-y-6 px-4 py-8 text-center">
      <style>{`
        @keyframes spin360 { to { transform: rotate(360deg) } }
        @keyframes rise { from { transform: translateY(0) scale(.6); opacity: 1 } to { transform: translateY(-160px) scale(1.4); opacity: 0 } }
        @keyframes pulseGlow { 50% { box-shadow: 0 0 40px var(--brand); transform: scale(1.04) } }
        @media (prefers-reduced-motion: reduce) { .anim { animation: none !important } }
      `}</style>

      <section className="glass glass-hover p-6">
        <p className="text-sm text-[var(--muted)]">{t('dash_balance')}</p>
        <p className="text-gradient text-gradient-anim text-5xl font-extrabold tabular-nums">{money(shown, locale)}</p>
        {trialLive && (
          <>
            <p className="mt-1 text-sm font-semibold text-[var(--brand)]">
              {balance > 0 ? t('dash_trial_of', { amount: money(trial, locale) }) : t('dash_trial_expiring')}
            </p>
            <p className="mt-1 text-xs font-medium tabular-nums text-[var(--muted)]">
              ⏳ {t('dash_trial_timer', { time: countdown(trialLeft, t('trial_day_unit')) })}
            </p>
          </>
        )}
      </section>

      <section className="glass glass-hover relative overflow-hidden p-6">
        <div className={`relative mx-auto h-56 w-56 ${!running && !usedToday && canStart ? 'ready-glow' : ''}`}>
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle cx="50" cy="50" r="45" fill="none" stroke="#1f2d5c" strokeWidth="7" />
            <circle cx="50" cy="50" r="45" fill="none" stroke="var(--brand)" strokeWidth="7" strokeLinecap="round"
              pathLength="100" strokeDasharray="100" strokeDashoffset={running ? (left / DURATION) * 100 : usedToday ? 0 : 100}
              style={{ transition: 'stroke-dashoffset 1s linear' }} />
          </svg>
          {running ? (
            <>
              <div className="absolute inset-3"><RobotAnimation phase={phase} /></div>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-sm font-extrabold tabular-nums">{clock(left)}</span>
              </div>
            </>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="anim text-[var(--brand)] drop-shadow-[0_0_14px_rgba(25,240,255,.8)]" style={{ animation: 'spin360 14s linear infinite' }}><Icon name="core" className="h-16 w-16" /></span>
              <span className="mt-2 text-lg font-bold">{usedToday ? t('dash_done') : t('dash_ready')}</span>
            </div>
          )}
        </div>
        {running && run?.is_trial && (
          <p className="mt-2 text-xs font-bold uppercase tracking-wide text-[var(--brand)]">{t('dash_trial_run')}</p>
        )}
        {running && (
          <p key={phase} className="bot-fade mt-3 text-sm font-semibold text-[var(--muted)]">{t(PHASES[phase])}</p>
        )}

        {reward !== null && (
          <>
            {['✦', '◆', '✧', '◆', '✦', '✧'].map((icon, i) => (
              <span key={i} aria-hidden className="anim pointer-events-none absolute bottom-16 text-2xl opacity-0"
                style={{ left: `${10 + i * 15}%`, animation: `rise 1.8s ease-out ${i * 0.15}s` }}>{icon}</span>
            ))}
            <p className="mt-4 text-xl font-bold text-[var(--ok)]">+{money(reward, locale)} {t(rewardTrial ? 'dash_trial_credits' : 'dash_credits')}</p>
          </>
        )}

        <button className="btn anim mt-5 w-full disabled:opacity-50" onClick={start}
          disabled={busy || running || usedToday || !canStart}
          style={!running && !usedToday && canStart ? { animation: 'pulseGlow 2s ease-in-out infinite' } : undefined}>
          {running ? t('dash_running') : usedToday ? t('dash_come_back') : t('dash_start')}
        </button>
        {error && <p className="mt-3 text-sm text-[var(--bad)]">{err(error)}</p>}
        {!running && !canStart && !isAdmin && (
          <div className="mt-4 space-y-2">
            <p className="text-sm font-semibold text-[var(--muted)]">{trialOver ? t('dash_trial_over_text') : t('dash_need_deposit')}</p>
            <Link href="/deposits" className="btn-ghost inline-flex">{t('dash_go_deposit')}</Link>
          </div>
        )}
      </section>

      {trialLive && (
        <section className="glass glass-hover p-5 text-left">
          <p className="text-sm text-[var(--muted)]">🎁 {t('dash_trial_title')}</p>
          <p className="text-3xl font-extrabold tabular-nums">{money(trial, locale)}</p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {t('dash_trial_note', { date: new Date(trialEnds as string).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}
          </p>
        </section>
      )}
      {trialOver && balance <= 0 && (
        <section className="glass glass-hover p-5 text-left">
          <p className="font-bold">{t('dash_trial_over_title')}</p>
        </section>
      )}

      <section className="glass glass-hover p-5 text-left">
        <h2 className="mb-2 font-bold">{t('dash_moves')}</h2>
        {moves.map((m, i) => (
          <p key={m.id} style={{ animationDelay: `${i * 70}ms` }} className="row-in flex justify-between border-t border-[var(--line)] py-2 text-sm">
            <span>{t((MOVE_KEYS[m.type] ?? 'mv_other') as Key)} · {new Date(m.created_at).toLocaleDateString(locale)}</span>
            <b className={m.amount < 0 ? '' : 'text-[var(--ok)]'}>{money(Number(m.amount), locale)}</b>
          </p>
        ))}
        {moves.length === 0 && <p className="text-sm text-[var(--muted)]">{t('dash_no_moves')}</p>}
      </section>
    </main>
    <div className="mx-auto max-w-5xl px-4 pb-16">
      <MarketCharts className="mt-2" />
    </div>
    </>
  )
}
