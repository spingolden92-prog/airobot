'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useT } from '@/lib/i18n/provider'

export default function LoginPage() {
  const router = useRouter()
  const { t } = useT()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(false)
    setLoading(true)
    const { error } = await createClient().auth.signInWithPassword({ email, password })
    setLoading(false)
    if (error) {
      setError(true)
      return
    }
    router.push('/dashboard')
    router.refresh()
  }

  return (
    <main className="mx-auto flex max-w-md justify-center px-4 py-14">
      <form onSubmit={handleSubmit} className="glass w-full space-y-4 p-8">
        <h1 className="text-2xl font-extrabold">{t('login_title')}</h1>
        <p className="text-sm text-[var(--muted)]">{t('login_sub')}</p>
        <input className="input" type="email" placeholder={t('email')} value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="input" type="password" placeholder={t('password')} value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="text-sm font-medium text-[var(--bad)]">{t('login_error')}</p>}
        <button className="btn w-full" disabled={loading}>{loading ? t('login_loading') : t('login_btn')}</button>
        <p className="text-center text-sm text-[var(--muted)]">
          {t('login_no_account')} <Link href="/register" className="font-semibold text-[var(--brand)]">{t('nav_register')}</Link>
        </p>
      </form>
    </main>
  )
}
