'use client'

// Chat di assistenza flottante (in basso a destra, su ogni pagina).
// Usa il sistema ticket esistente: ogni utente ha una chat aperta ("Chat assistenza")
// e i messaggi arrivano in tempo reale (Supabase Realtime) senza ricaricare la pagina.
// L'admin risponde dalla pagina Ticket.

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useT } from '@/lib/i18n/provider'

type Msg = { id: string; ticket_id: string; from_admin: boolean; body: string; created_at: string }

const SUBJECT = 'Chat assistenza'

// testa con cuffia e microfono, stile call center
function Headset({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden>
      <path d="M6 30c0-5.6 4.5-9 10-9s10 3.4 10 9" fill="currentColor" opacity=".9" />
      <circle cx="16" cy="13.5" r="5.6" fill="currentColor" />
      <path d="M8.2 14.5a7.8 7.8 0 0 1 15.6 0" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="5.6" y="13" width="3.4" height="6" rx="1.7" fill="currentColor" />
      <rect x="23" y="13" width="3.4" height="6" rx="1.7" fill="currentColor" />
      <path d="M24.7 19c0 3.2-2.3 4.6-5.4 4.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="18.6" cy="23.6" r="1.7" fill="currentColor" />
    </svg>
  )
}

export default function SupportChat() {
  const { t, err } = useT()
  const [me, setMe] = useState<string | null | undefined>(undefined) // undefined = in caricamento
  const [isAdmin, setIsAdmin] = useState(false)
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Msg[]>([])
  const [unread, setUnread] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const openRef = useRef(false)
  const ticketRef = useRef<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const loadMessages = useCallback(async (id: string) => {
    const { data } = await createClient().from('ticket_messages').select('*').eq('ticket_id', id).order('created_at')
    setMessages((data as Msg[]) ?? [])
  }, [])

  const markRead = useCallback(async (id: string) => {
    await createClient().rpc('read_ticket', { p_ticket_id: id })
    setUnread(false)
    window.dispatchEvent(new Event('tickets-read'))
  }, [])

  // utente connesso?
  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setMe(session?.user.id ?? null))
    return () => sub.subscription.unsubscribe()
  }, [])

  // ruolo + chat aperta dell'utente
  useEffect(() => {
    if (!me) {
      ticketRef.current = null
      return
    }
    let stop = false
    const supabase = createClient()
    ;(async () => {
      const { data: profile } = await supabase.from('profiles').select('role').eq('id', me).single()
      if (stop) return
      if (profile?.role === 'admin') return setIsAdmin(true)
      setIsAdmin(false)
      const { data } = await supabase
        .from('tickets')
        .select('id, user_unread')
        .eq('user_id', me)
        .eq('subject', SUBJECT)
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(1)
      const row = data?.[0]
      if (stop) return
      ticketRef.current = row?.id ?? null
      setUnread(Boolean(row?.user_unread))
      if (row) loadMessages(row.id)
    })()
    return () => {
      stop = true
    }
  }, [me, loadMessages])

  // messaggi in tempo reale
  useEffect(() => {
    if (!me || isAdmin) return
    const supabase = createClient()
    const channel = supabase
      .channel('support-chat-' + me)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ticket_messages' }, (payload) => {
        const m = payload.new as Msg
        if (m.ticket_id !== ticketRef.current) return
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]))
        if (m.from_admin) {
          if (openRef.current) markRead(m.ticket_id)
          else setUnread(true)
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, (payload) => {
        const row = payload.new as { id?: string; status?: string; subject?: string; user_unread?: boolean }
        if (!row?.id || row.subject !== SUBJECT || row.id !== ticketRef.current) return
        if (row.status === 'closed') {
          // chat chiusa dall'assistenza: la prossima domanda ne apre una nuova
          ticketRef.current = null
          setMessages([])
          setUnread(false)
        }
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [me, isAdmin, markRead])

  // apertura pannello: segna come letto
  useEffect(() => {
    openRef.current = open
    if (open && ticketRef.current && unread) markRead(ticketRef.current)
  }, [open, unread, markRead])

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [messages, open])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body || busy) return
    setBusy(true)
    setError('')
    const supabase = createClient()
    let id = ticketRef.current
    if (id) {
      const { error: replyError } = await supabase.rpc('reply_ticket', { p_ticket_id: id, p_body: body })
      if (replyError) {
        if (/chiuso|non trovato/i.test(replyError.message)) id = null
        else {
          setBusy(false)
          return setError(replyError.message)
        }
      }
    }
    if (!id) {
      const { data, error: createError } = await supabase.rpc('create_ticket', { p_subject: SUBJECT, p_body: body })
      if (createError) {
        setBusy(false)
        return setError(createError.message)
      }
      id = data as string
      ticketRef.current = id
    }
    setText('')
    await loadMessages(id)
    setBusy(false)
  }

  // durante il caricamento non mostriamo nulla; l'admin ha la sua casella di chat
  if (me === undefined) return null
  if (isAdmin) return <AdminChat />

  return (
    <>
      <style>{`
        @keyframes chat-ring { 0% { transform: scale(1); opacity: .5 } 100% { transform: scale(1.7); opacity: 0 } }
        @keyframes chat-in { from { opacity: 0; transform: translateY(10px) scale(.98) } to { opacity: 1; transform: none } }
        .chat-ring { animation: chat-ring 2.4s ease-out infinite }
        .chat-in { animation: chat-in .25s ease-out }
        @media (prefers-reduced-motion: reduce) { .chat-ring, .chat-in { animation: none } }
      `}</style>

      {open && (
        <div
          className="chat-in fixed bottom-48 right-4 z-40 sm:bottom-24 flex h-[min(32rem,70vh)] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-[var(--line)] bg-[var(--panel)]/95 shadow-2xl backdrop-blur-xl"
          role="dialog"
          aria-label={t('chat_title')}
        >
          <div className="flex items-center gap-3 bg-gradient-to-br from-[var(--brand)] to-[var(--brand2)] px-4 py-3 text-[#03101c]">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/15">
              <Headset className="h-7 w-7" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold leading-tight">{t('chat_title')}</p>
              <p className="truncate text-xs text-white/85">{t('chat_sub')}</p>
            </div>
            <button onClick={() => setOpen(false)} aria-label={t('chat_close')} className="rounded-full p-1.5 text-xl leading-none hover:bg-black/15">
              ×
            </button>
          </div>

          {me === null ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
              <p className="text-sm text-[var(--muted)]">{t('chat_login')}</p>
              <Link href="/login" className="btn !px-5 !py-2" onClick={() => setOpen(false)}>
                {t('nav_login')}
              </Link>
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
                {messages.length === 0 && <p className="px-2 py-6 text-center text-sm text-[var(--muted)]">{t('chat_empty')}</p>}
                {messages.map((m) => (
                  <div key={m.id} className={`flex ${m.from_admin ? 'justify-start' : 'justify-end'}`}>
                    <div
                      className={`max-w-[82%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${
                        m.from_admin ? 'rounded-bl-md bg-[var(--panel2)]' : 'rounded-br-md bg-gradient-to-br from-[var(--brand)] to-[var(--brand2)] text-[#03101c]'
                      }`}
                    >
                      {m.body}
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>
              {error && <p className="px-4 pb-1 text-xs text-[var(--bad)]">{err(error)}</p>}
              <form onSubmit={send} className="flex gap-2 border-t border-[var(--line)] p-3">
                <input
                  className="input !py-2 text-sm"
                  placeholder={t('chat_ph')}
                  maxLength={2000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
                <button className="btn !px-4 !py-2 text-sm" disabled={busy || !text.trim()}>
                  {t('chat_send')}
                </button>
              </form>
            </>
          )}
        </div>
      )}

      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? t('chat_close') : t('chat_open')}
        className="fixed bottom-28 right-4 z-40 sm:bottom-5 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[var(--brand)] to-[var(--brand2)] text-[#03101c] shadow-xl transition hover:scale-105"
      >
        {!open && <span className="chat-ring absolute inset-0 rounded-full bg-[var(--brand)]" aria-hidden />}
        <Headset className="relative h-8 w-8" />
        {unread && !open && <span className="absolute -right-0.5 -top-0.5 h-4 w-4 rounded-full border-2 border-[var(--line)] bg-red-600" />}
      </button>
    </>
  )
}

// ---------------- lato admin: elenco chat dei clienti + risposte in tempo reale ----------------
type TicketRow = { id: string; user_id: string; subject: string; admin_unread: boolean; updated_at: string }

function AdminChat() {
  const { t, err, locale } = useT()
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<TicketRow[]>([])
  const [emails, setEmails] = useState<Record<string, string>>({})
  const [current, setCurrent] = useState<string | null>(null)
  const [messages, setMessages] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const currentRef = useRef<string | null>(null)
  const openRef = useRef(false)
  const endRef = useRef<HTMLDivElement>(null)

  const loadList = useCallback(async () => {
    const supabase = createClient()
    const { data } = await supabase
      .from('tickets')
      .select('id, user_id, subject, admin_unread, updated_at')
      .eq('subject', SUBJECT)
      .eq('status', 'open')
      .order('updated_at', { ascending: false })
      .limit(30)
    const rows = (data as TicketRow[]) ?? []
    setList(rows)
    const ids = Array.from(new Set(rows.map((r) => r.user_id)))
    if (ids.length) {
      const { data: profiles } = await supabase.from('profiles').select('id, email').in('id', ids)
      setEmails(Object.fromEntries((profiles ?? []).map((p) => [p.id as string, p.email as string])))
    }
  }, [])

  const loadMessages = useCallback(async (id: string) => {
    const { data } = await createClient().from('ticket_messages').select('*').eq('ticket_id', id).order('created_at')
    setMessages((data as Msg[]) ?? [])
  }, [])

  const markRead = useCallback(
    async (id: string) => {
      await createClient().rpc('read_ticket', { p_ticket_id: id })
      window.dispatchEvent(new Event('tickets-read'))
      loadList()
    },
    [loadList],
  )

  async function openTicket(id: string) {
    currentRef.current = id
    setCurrent(id)
    setError('')
    await loadMessages(id)
    markRead(id)
  }

  function back() {
    currentRef.current = null
    setCurrent(null)
    setMessages([])
  }

  // elenco iniziale + tempo reale
  useEffect(() => {
    let stop = false
    const supabase = createClient()
    ;(async () => {
      await Promise.resolve()
      if (!stop) loadList()
    })()
    const channel = supabase
      .channel('admin-support-chat')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ticket_messages' }, (payload) => {
        const m = payload.new as Msg
        if (m.ticket_id === currentRef.current) {
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]))
          if (!m.from_admin && openRef.current) markRead(m.ticket_id)
        }
        loadList()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, () => loadList())
      .subscribe()
    return () => {
      stop = true
      supabase.removeChannel(channel)
    }
  }, [loadList, markRead])

  useEffect(() => {
    openRef.current = open
  }, [open])

  useEffect(() => {
    if (open && current) endRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [messages, open, current])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body || busy || !current) return
    setBusy(true)
    setError('')
    const { error: replyError } = await createClient().rpc('reply_ticket', { p_ticket_id: current, p_body: body })
    if (replyError) setError(replyError.message)
    else {
      setText('')
      await loadMessages(current)
    }
    setBusy(false)
  }

  async function resolve() {
    if (!current) return
    const { error: closeError } = await createClient().rpc('close_ticket', { p_ticket_id: current })
    if (closeError) return setError(closeError.message)
    back()
    loadList()
  }

  const unreadCount = list.filter((r) => r.admin_unread).length
  const who = (id: string) => emails[list.find((r) => r.id === id)?.user_id ?? ''] ?? '…'

  return (
    <>
      <style>{`
        @keyframes chat-ring { 0% { transform: scale(1); opacity: .5 } 100% { transform: scale(1.7); opacity: 0 } }
        @keyframes chat-in { from { opacity: 0; transform: translateY(10px) scale(.98) } to { opacity: 1; transform: none } }
        .chat-ring { animation: chat-ring 2.4s ease-out infinite }
        .chat-in { animation: chat-in .25s ease-out }
        @media (prefers-reduced-motion: reduce) { .chat-ring, .chat-in { animation: none } }
      `}</style>

      {open && (
        <div
          className="chat-in fixed bottom-48 right-4 z-40 sm:bottom-24 flex h-[min(32rem,70vh)] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-[var(--line)] bg-[var(--panel)]/95 shadow-2xl backdrop-blur-xl"
          role="dialog"
          aria-label={t('chat_admin_title')}
        >
          <div className="flex items-center gap-3 bg-gradient-to-br from-[var(--brand)] to-[var(--brand2)] px-4 py-3 text-[#03101c]">
            {current ? (
              <button onClick={back} aria-label={t('chat_admin_back')} className="rounded-full px-2 py-1 text-lg leading-none hover:bg-black/15">
                ←
              </button>
            ) : (
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/15">
                <Headset className="h-7 w-7" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold leading-tight">{current ? who(current) : t('chat_admin_title')}</p>
              <p className="truncate text-xs text-white/85">{current ? '' : `${list.length}`}</p>
            </div>
            {current && (
              <button onClick={resolve} className="rounded-full bg-black/15 px-3 py-1 text-xs font-semibold hover:bg-black/25">
                {t('chat_admin_resolve')}
              </button>
            )}
            <button onClick={() => setOpen(false)} aria-label={t('chat_close')} className="rounded-full p-1.5 text-xl leading-none hover:bg-black/15">
              ×
            </button>
          </div>

          {current ? (
            <>
              <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
                {messages.map((m) => (
                  <div key={m.id} className={`flex ${m.from_admin ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[82%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${
                        m.from_admin ? 'rounded-br-md bg-gradient-to-br from-[var(--brand)] to-[var(--brand2)] text-[#03101c]' : 'rounded-bl-md bg-[var(--panel2)]'
                      }`}
                    >
                      {m.body}
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>
              {error && <p className="px-4 pb-1 text-xs text-[var(--bad)]">{err(error)}</p>}
              <form onSubmit={send} className="flex gap-2 border-t border-[var(--line)] p-3">
                <input className="input !py-2 text-sm" placeholder={t('chat_ph')} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
                <button className="btn !px-4 !py-2 text-sm" disabled={busy || !text.trim()}>
                  {t('chat_send')}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto">
                {list.length === 0 && <p className="px-4 py-8 text-center text-sm text-[var(--muted)]">{t('chat_admin_empty')}</p>}
                {list.map((r) => (
                  <button key={r.id} onClick={() => openTicket(r.id)} className="flex w-full items-center gap-3 border-b border-[var(--line)] px-4 py-3 text-left hover:bg-[var(--panel2)]">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${r.admin_unread ? 'bg-red-600' : 'bg-transparent'}`} />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-sm ${r.admin_unread ? 'font-bold' : 'font-medium'}`}>{emails[r.user_id] ?? '…'}</span>
                      <span className="block text-xs text-[var(--muted)]">{new Date(r.updated_at).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                    </span>
                  </button>
                ))}
              </div>
              <Link href="/tickets" onClick={() => setOpen(false)} className="border-t border-[var(--line)] px-4 py-3 text-center text-sm font-semibold text-[var(--brand)] hover:bg-[var(--panel2)]">
                {t('chat_admin_all')}
              </Link>
            </>
          )}
        </div>
      )}

      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? t('chat_close') : t('chat_admin_title')}
        className="fixed bottom-28 right-4 z-40 sm:bottom-5 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[var(--brand)] to-[var(--brand2)] text-[#03101c] shadow-xl transition hover:scale-105"
      >
        {!open && <span className="chat-ring absolute inset-0 rounded-full bg-[var(--brand)]" aria-hidden />}
        <Headset className="relative h-8 w-8" />
        {unreadCount > 0 && !open && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[var(--line)] bg-red-600 px-1 text-[10px] font-bold">{unreadCount}</span>
        )}
      </button>
    </>
  )
}
