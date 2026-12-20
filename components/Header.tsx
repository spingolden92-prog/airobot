'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useT } from '@/lib/i18n/provider'
import LanguageSelect from '@/components/LanguageSelect'
import Logo from '@/components/Logo'
import Icon from '@/components/Icons'

// pillola per schermi grandi (menu in alto)
function Pill({ href, icon, active, index, badge, children }: { href: string; icon: React.ReactNode; active: boolean; index: number; badge?: number; children: React.ReactNode }) {
  return (
    <Link href={href} style={{ animationDelay: `${index * 60}ms` }} className={`btn-ghost pill nav-in ${active ? 'pill-active' : ''}`}>
      <span aria-hidden className="inline-flex">{icon}</span>
      {children}
      {badge ? <span className="badge-pulse rounded-full bg-red-600 px-2 text-xs font-bold text-white">{badge}</span> : null}
    </Link>
  )
}

// voce della barra in basso (telefono): icona in alto, testo sotto
function Tab({ href, icon, active, badge, children }: { href: string; icon: React.ReactNode; active: boolean; badge?: number; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={active ? 'page' : undefined} className={`tab ${active ? 'tab-active' : ''}`}>
      <span className="tab-icon" aria-hidden>{icon}</span>
      <span className="max-w-full truncate px-0.5">{children}</span>
      {badge ? <span className="badge-pulse absolute right-[calc(50%-1.6rem)] top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{badge}</span> : null}
    </Link>
  )
}

export default function Header() {
  const router = useRouter()
  const pathname = usePathname()
  const { t } = useT()
  const [logged, setLogged] = useState<boolean | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [userId, setUserId] = useState<string>()
  const [initial, setInitial] = useState('')
  const [unread, setUnread] = useState(0)
  const on = (href: string) => pathname === href || pathname.startsWith(href + '/')

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => {
      setLogged(Boolean(data.user))
      setUserId(data.user?.id)
      setInitial((data.user?.email ?? '').charAt(0).toUpperCase())
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setLogged(Boolean(session))
      setUserId(session?.user.id)
      setInitial((session?.user.email ?? '').charAt(0).toUpperCase())
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  // segna l'ultimo accesso: all'apertura, quando si torna sulla scheda e ogni 2 minuti
  useEffect(() => {
    if (!userId) return
    const supabase = createClient()
    const ping = () => {
      if (document.visibilityState === 'visible') supabase.rpc('touch_last_seen').then(() => {}, () => {})
    }
    ping()
    const timer = setInterval(ping, 120000)
    document.addEventListener('visibilitychange', ping)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', ping)
    }
  }, [userId])

  useEffect(() => {
    const supabase = createClient()
    async function check() {
      if (!userId) {
        setIsAdmin(false)
        setUnread(0)
        return
      }
      const { data } = await supabase.from('profiles').select('role, is_blocked').eq('id', userId).single()
      if (data?.is_blocked) {
        await supabase.auth.signOut()
        window.alert(t('suspended'))
        router.push('/')
        return
      }
      const admin = data?.role === 'admin'
      setIsAdmin(admin)
      const query = supabase.from('tickets').select('id', { count: 'exact', head: true })
      const { count } = await (admin
        ? query.eq('admin_unread', true)
        : query.eq('user_id', userId).eq('user_unread', true))
      setUnread(count ?? 0)
    }
    check()
    const timer = setInterval(check, 10000)
    window.addEventListener('tickets-read', check)
    const live = userId
      ? supabase.channel('header-tickets').on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, () => check()).subscribe()
      : null
    return () => {
      if (live) supabase.removeChannel(live)
      clearInterval(timer)
      window.removeEventListener('tickets-read', check)
    }
  }, [userId, pathname, router, t])

  useEffect(() => {
    if (logged && pathname === '/') router.replace('/dashboard')
  }, [logged, pathname, router])

  useEffect(() => {
    if (logged === null) return
    try {
      let visitor = localStorage.getItem('visitor')
      if (!visitor) {
        visitor = crypto.randomUUID()
        localStorage.setItem('visitor', visitor)
      }
      createClient().rpc('log_visit', { p_visitor: visitor }).then()
    } catch {}
  }, [logged, userId])

  async function logout() {
    await createClient().auth.signOut()
    router.push('/')
    router.refresh()
  }

  return (
    <>
      <header className="sticky top-0 z-20 px-3 pt-2 sm:px-4 sm:pt-3">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-2 gap-y-2 rounded-[1.75rem] border border-[var(--line)] bg-[var(--panel)]/85 p-2 shadow-[0_10px_30px_-12px_rgba(25,240,255,.3)] backdrop-blur-xl sm:flex-nowrap sm:rounded-full sm:py-2 sm:pl-3 sm:pr-3">
          <Link href={logged ? "/dashboard" : "/"} aria-label="AIRobot" className="flex min-w-0 shrink items-center gap-2">
            <Logo />
          </Link>
          <nav className="flex shrink-0 items-center gap-1.5 text-sm sm:gap-2 max-sm:contents">
            {logged ? (
              <>
                {/* schermi grandi: tutte le voci in alto; telefono: stanno nella barra in basso */}
                <div className="hidden items-center gap-2 sm:flex">
                  <Pill href="/dashboard" icon={<Icon name="home" />} active={on('/dashboard')} index={0}>{t('nav_home')}</Pill>
                  <Pill href="/deposits" icon={<Icon name="deposit" />} active={on('/deposits')} index={1}>{t('nav_deposits')}</Pill>
                  <Pill href="/withdrawals" icon={<Icon name="withdraw" />} active={on('/withdrawals')} index={2}>{t('nav_withdrawals')}</Pill>
                  <Pill href="/referral" icon={<Icon name="gift" />} active={on('/referral')} index={3}>{t('nav_invites')}</Pill>
                  <Pill href="/tickets" icon={<Icon name="chat" />} active={on('/tickets')} index={4} badge={unread}>{t('nav_tickets')}</Pill>
                  <Pill href="/profile" icon={<Icon name="user" />} active={on('/profile')} index={5}>{t('nav_profile')}</Pill>
                  {isAdmin && <Pill href="/admin" icon={<Icon name="admin" />} active={on('/admin')} index={6}>{t('nav_admin')}</Pill>}
                </div>
                {/* telefono: avatar che porta al profilo (lì c'è anche Esci); schermi grandi: pulsante Esci */}
                <Link href="/profile" aria-label={t('nav_profile')} className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[var(--brand)] to-[var(--brand2)] text-sm font-extrabold text-[#03101c] shadow-lg max-sm:ml-auto sm:hidden ${on('/profile') ? 'ring-2 ring-[var(--brand)] ring-offset-2' : ''}`}>{initial || <Icon name="user" />}</Link>
                <button onClick={logout} className="btn-ghost pill hidden !px-3.5 !py-2 sm:inline-flex">{t('nav_logout')}</button>
              </>
            ) : logged === false ? (
              // telefono: seconda riga a tutta larghezza con i due pulsanti affiancati
              <div className="order-3 grid w-full grid-cols-2 gap-2 sm:order-none sm:flex sm:w-auto sm:items-center">
                <Link href="/login" className="btn-ghost pill nav-in !px-3.5 !py-2.5 sm:!py-2">{t('nav_login')}</Link>
                <Link href="/register" style={{ animationDelay: '60ms' }} className="btn nav-in whitespace-nowrap !px-3.5 !py-2.5 text-sm sm:!py-2">{t('nav_register')}</Link>
              </div>
            ) : null}
            <LanguageSelect />
          </nav>
        </div>
      </header>

      {logged && (
        <nav className="tabbar sm:hidden" aria-label="Menu">
          <Tab href="/dashboard" icon={<Icon name="home" />} active={on('/dashboard')}>{t('nav_home')}</Tab>
          <Tab href="/deposits" icon={<Icon name="deposit" />} active={on('/deposits')}>{t('nav_deposits')}</Tab>
          <Tab href="/withdrawals" icon={<Icon name="withdraw" />} active={on('/withdrawals')}>{t('nav_withdrawals')}</Tab>
          <Tab href="/referral" icon={<Icon name="gift" />} active={on('/referral')}>{t('nav_invites')}</Tab>
          <Tab href="/tickets" icon={<Icon name="chat" />} active={on('/tickets')} badge={unread}>{t('nav_tickets')}</Tab>
          {isAdmin && <Tab href="/admin" icon={<Icon name="admin" />} active={on('/admin')}>{t('nav_admin')}</Tab>}
        </nav>
      )}
    </>
  )
}
