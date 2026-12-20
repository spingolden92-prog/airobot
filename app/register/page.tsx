'use client'

import Link from 'next/link'
import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useT } from '@/lib/i18n/provider'

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  )
}

function RegisterForm() {
  const router = useRouter()
  const params = useSearchParams()
  const { t, err } = useT()
  const fromLink = params.get('ref') ?? ''
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [refCode, setRefCode] = useState(fromLink)
  const [error, setError] = useState('')
  const [info, setInfo] = useState(false)
  const [shortPw, setShortPw] = useState(false)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setInfo(false)
    setShortPw(false)
    if (password.length < 8) {
      setShortPw(true)
      return
    }
    setLoading(true)
    const { data, error } = await createClient().auth.signUp({
      email,
      password,
      options: { data: { ref_code: refCode.trim() || null } },
    })
    setLoading(false)
    if (error) {
      setError(error.message)
      return
    }
    if (data.session) {
      router.push('/dashboard')
      router.refresh()
    } else {
      setInfo(true)
    }
  }

  return (
    <main className="mx-auto flex max-w-md justify-center px-4 py-14">
      <form onSubmit={handleSubmit} className="glass w-full space-y-4 p-8">
        <h1 className="text-2xl font-extrabold">{t('reg_title')}</h1>
        <p className="text-sm text-[var(--muted)]">{t('reg_sub')}</p>
        <p className="text-sm font-semibold text-[var(--brand)]">🎁 {t('reg_trial')}</p>
        <input className="input" type="email" placeholder={t('email')} value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="input" type="password" placeholder={t('reg_password_ph')} value={password} onChange={(e) => setPassword(e.target.value)} required />
        <input className="input" placeholder={t('reg_ref_ph')} value={refCode} onChange={(e) => setRefCode(e.target.value)} readOnly={Boolean(fromLink)} />
        {shortPw && <p className="text-sm font-medium text-[var(--bad)]">{t('reg_pw_short')}</p>}
        {error && <p className="text-sm font-medium text-[var(--bad)]">{err(error)}</p>}
        {info && <p className="text-sm font-medium text-[var(--ok)]">{t('reg_info')}</p>}
        <button className="btn w-full" disabled={loading}>{loading ? t('reg_loading') : t('reg_btn')}</button>
        <p className="text-center text-sm text-[var(--muted)]">
          {t('reg_have_account')} <Link href="/login" className="font-semibold text-[var(--brand)]">{t('nav_login')}</Link>
        </p>
      </form>
    </main>
  )
}
