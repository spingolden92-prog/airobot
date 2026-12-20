'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useT } from '@/lib/i18n/provider'

type Ref = { masked_email: string; joined_at: string; deposited: boolean }

export default function ReferralPage() {
  const router = useRouter()
  const { t, locale } = useT()
  const [code, setCode] = useState('')
  const [list, setList] = useState<Ref[]>([])
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    async function load() {
      const supabase = createClient()
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) {
        router.replace('/login')
        return
      }
      const [p, r] = await Promise.all([
        supabase.from('profiles').select('ref_code').eq('id', auth.user.id).single(),
        supabase.rpc('my_referrals'),
      ])
      if (p.data) setCode(p.data.ref_code)
      setList((r.data as Ref[]) ?? [])
    }
    load()
  }, [router])

  const link = typeof window !== 'undefined' && code ? `${window.location.origin}/register?ref=${code}` : ''

  async function copy() {
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <main className="stagger mx-auto max-w-2xl space-y-6 px-4 py-10">
      <section className="glass glass-hover p-8">
        <h1 className="text-2xl font-extrabold">{t('ref_title')}</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">{t('ref_sub')}</p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <input className="input" readOnly value={link} />
          <button className="btn shrink-0" onClick={copy} disabled={!link}>{copied ? t('copied') : t('ref_copy')}</button>
        </div>
        <p className="mt-3 text-xs text-[var(--muted)]">{t('ref_code')} <b>{code}</b></p>
      </section>

      <section className="glass glass-hover p-8">
        <h2 className="font-bold">{t('ref_invites', { n: list.length })}</h2>
        {list.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">{t('ref_none')}</p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--line)]">
            {list.map((r, i) => (
              <li key={i} className="flex justify-between py-2.5 text-sm">
                <span className="font-medium">{r.masked_email}</span>
                <span className="text-right text-[var(--muted)]">
                  {r.deposited ? <b className="text-[var(--ok)]">{t('ref_credited')}</b> : t('ref_waiting')}
                  <span className="block text-xs">{new Date(r.joined_at).toLocaleDateString(locale)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
