'use client'

import Link from 'next/link'
import { useT } from '@/lib/i18n/provider'
import Reveal from '@/components/Reveal'
import MarketCharts from '@/components/MarketCharts'
import Icon from '@/components/Icons'
import { LogoMark } from '@/components/Logo'

export default function Home() {
  const { t } = useT()
  const steps = [
    { icon: 'signup', title: t('step1_title'), text: t('step1_text') },
    { icon: 'lock', title: t('step2_title'), text: t('step2_text') },
    { icon: 'timer', title: t('step3_title'), text: t('step3_text') },
  ]

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 pt-12 sm:pt-20">
      <section className="grid items-center gap-10 md:grid-cols-2">
        <div>
          <span className="glass inline-block !rounded-full px-4 py-1.5 text-sm font-semibold text-[var(--brand)]">{t('home_badge')}</span>
          <h1 className="mt-5 text-4xl font-bold leading-tight sm:text-6xl">
            {t('home_h1_a')} <span className="text-gradient text-gradient-anim">{t('home_h1_b')}</span>.<br />{t('home_h1_c')}
          </h1>
          <p className="mt-5 max-w-md text-lg text-[var(--muted)]">
            {t('home_sub')}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/register" className="btn">{t('home_cta_register')}</Link>
            <Link href="/login" className="btn-ghost">{t('home_cta_login')}</Link>
          </div>
        </div>

        <div className="relative flex justify-center">
          <div className="float glass flex h-72 w-72 flex-col items-center justify-center text-center sm:h-80 sm:w-80">
            <LogoMark className="h-28 w-28 drop-shadow-[0_0_18px_rgba(25,240,255,.6)]" />
            <div className="font-display mt-3 text-5xl font-bold text-gradient">{t('home_card_rate')}</div>
            <div className="mt-1 text-sm font-semibold text-[var(--muted)]">{t('home_card_sub')}</div>
          </div>
        </div>
      </section>

      <MarketCharts />

      <Reveal className="mt-16">
      <section className="glass flex items-start gap-4 p-6">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--panel2)] text-[var(--brand)]"><Icon name="gift" className="h-6 w-6" /></div>
        <div>
          <h2 className="text-lg font-bold">{t('home_notice_title')}</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{t('home_notice_text')}</p>
        </div>
      </section>
      </Reveal>

      <section className="mt-10 grid gap-5 sm:grid-cols-3">
        {steps.map((s, i) => (
          <Reveal key={s.icon} delay={i * 120} className="h-full">
          <div className="glass glass-hover h-full p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--panel2)] text-[var(--brand)]"><Icon name={s.icon} className="h-6 w-6" /></div>
            <div className="mt-4 text-xs font-bold text-[var(--brand2)]">{t('step_label', { n: i + 1 })}</div>
            <h3 className="mt-1 text-lg font-bold">{s.title}</h3>
            <p className="mt-1 text-sm text-[var(--muted)]">{s.text}</p>
          </div>
          </Reveal>
        ))}
      </section>
    </main>
  )
}
