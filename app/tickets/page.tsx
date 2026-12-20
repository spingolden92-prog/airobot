'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useT } from '@/lib/i18n/provider'

type Ticket = { id: string; user_id: string; subject: string; status: string; user_unread: boolean; admin_unread: boolean }
type Message = { id: string; from_admin: boolean; body: string; created_at: string }
type User = { id: string; email: string }

const field = 'w-full rounded-xl border border-[var(--line)] bg-[var(--panel2)] px-3 py-2'

export default function Tickets() {
  const router = useRouter()
  const { t: tr, err, locale } = useT()
  const [me, setMe] = useState<string>()
  const [isAdmin, setIsAdmin] = useState(false)
  const [users, setUsers] = useState<User[]>([])
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [open, setOpen] = useState<string>()
  const [messages, setMessages] = useState<Message[]>([])
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [reply, setReply] = useState('')
  const [all, setAll] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const supabase = createClient()
    const { data, error } = await supabase.from('tickets').select('*').order('updated_at', { ascending: false })
    if (error) setNotice(error.message)
    else setTickets(data)
  }, [])

  const loadMessages = useCallback(async (id: string) => {
    const supabase = createClient()
    const { data } = await supabase.from('ticket_messages').select('*').eq('ticket_id', id).order('created_at')
    setMessages(data ?? [])
    await supabase.rpc('read_ticket', { p_ticket_id: id })
    window.dispatchEvent(new Event('tickets-read'))
  }, [])

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return router.push('/login')
      setMe(data.user.id)
      const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).single()
      if (profile?.role === 'admin') {
        setIsAdmin(true)
        const { data: list } = await supabase.from('profiles').select('id, email').neq('id', data.user.id).order('email')
        setUsers(list ?? [])
      }
    })
  }, [router])

  useEffect(() => {
    const refresh = async () => {
      if (open) await loadMessages(open)
      await load()
    }
    refresh()
    const timer = setInterval(refresh, 10000)
    return () => clearInterval(timer)
  }, [open, load, loadMessages])

  // aggiornamento istantaneo quando arriva un messaggio (la chat dell'assistenza passa da qui)
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('tickets-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ticket_messages' }, async () => {
        if (open) await loadMessages(open)
        load()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, () => load())
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [open, load, loadMessages])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (isAdmin && !all && picked.length === 0) return setNotice(tr('tk_pick_one'))
    if (isAdmin && all && !window.confirm(tr('tk_confirm_all', { n: users.length }))) return
    setBusy(true)
    const supabase = createClient()
    const { data, error } = isAdmin
      ? await supabase.rpc('send_to_users', { p_subject: subject, p_body: body, p_user_ids: all ? null : picked })
      : await supabase.rpc('create_ticket', { p_subject: subject, p_body: body })
    setBusy(false)
    if (error) return setNotice(error.message)
    setNotice(isAdmin ? tr('tk_sent_n', { n: String(data) }) : tr('tk_sent'))
    setSubject('')
    setBody('')
    setPicked([])
    setAll(false)
    load()
  }

  async function sendReply(e: React.FormEvent, id: string) {
    e.preventDefault()
    setBusy(true)
    const { error } = await createClient().rpc('reply_ticket', { p_ticket_id: id, p_body: reply })
    setBusy(false)
    if (error) return setNotice(error.message)
    setReply('')
    await loadMessages(id)
    load()
  }

  async function close(id: string) {
    const { error } = await createClient().rpc('close_ticket', { p_ticket_id: id })
    if (error) return setNotice(error.message)
    load()
  }

  if (!me) return <main className="p-8 text-center">{tr('loading')}</main>

  const email = (id: string) => users.find((u) => u.id === id)?.email ?? tr('tk_user_fallback')

  return (
    <main className="stagger mx-auto max-w-3xl space-y-6 px-4 py-8">
      <form onSubmit={send} className="glass space-y-3 p-5">
        <h1 className="text-2xl font-extrabold">{isAdmin ? tr('tk_write_users') : tr('tk_open')}</h1>
        {isAdmin && (
          <div className="space-y-2 text-sm">
            <label className="flex gap-2 font-semibold">
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
              {tr('tk_all', { n: users.length })}
            </label>
            {!all && (
              <div className="max-h-40 overflow-y-auto rounded-xl bg-[var(--panel2)] p-3">
                {users.map((u) => (
                  <label key={u.id} className="flex gap-2 py-1">
                    <input
                      type="checkbox"
                      checked={picked.includes(u.id)}
                      onChange={(e) => setPicked(e.target.checked ? [...picked, u.id] : picked.filter((x) => x !== u.id))}
                    />
                    {u.email}
                  </label>
                ))}
                {users.length === 0 && <p>{tr('tk_no_others')}</p>}
              </div>
            )}
          </div>
        )}
        <input className={field} placeholder={tr('tk_subject')} required maxLength={120} value={subject} onChange={(e) => setSubject(e.target.value)} />
        <textarea className={field} placeholder={tr('tk_message')} required maxLength={2000} rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
        <button className="btn" disabled={busy}>{tr('tk_send')}</button>
      </form>

      {notice && <p className="glass p-3 text-center text-sm">{err(notice)}</p>}

      <section className="space-y-3">
        {tickets.map((t) => {
          const unread = isAdmin ? t.admin_unread : t.user_unread
          return (
            <article key={t.id} className="glass p-4">
              <button className="w-full text-left" onClick={() => { setOpen(open === t.id ? undefined : t.id); setMessages([]); setReply('') }}>
                <span className="font-bold">{unread && '🔴 '}{t.subject}</span>
                <span className="block text-xs text-[var(--muted)]">
                  {isAdmin && `${email(t.user_id)} · `}{t.status === 'open' ? tr('tk_status_open') : tr('tk_status_closed')}
                </span>
              </button>
              {open === t.id && (
                <div className="mt-3 space-y-2">
                  {messages.map((m) => (
                    <div key={m.id} className={`rounded-xl p-3 text-sm ${m.from_admin ? 'bg-[var(--panel2)]' : 'bg-[var(--panel2)]'}`}>
                      <b>{m.from_admin ? tr('tk_support') : isAdmin ? tr('tk_role_user') : tr('tk_you')}</b>
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      <small className="text-[var(--muted)]">{new Date(m.created_at).toLocaleString(locale)}</small>
                    </div>
                  ))}
                  {t.status === 'open' && (
                    <form onSubmit={(e) => sendReply(e, t.id)} className="space-y-2">
                      <textarea className={field} placeholder={tr('tk_reply')} required maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} />
                      <div className="flex gap-2">
                        <button className="btn" disabled={busy}>{tr('tk_reply')}</button>
                        <button type="button" className="btn-ghost" onClick={() => close(t.id)}>{tr('tk_close')}</button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </article>
          )
        })}
        {tickets.length === 0 && <p className="text-center text-[var(--muted)]">{tr('tk_none')}</p>}
      </section>
    </main>
  )
}
