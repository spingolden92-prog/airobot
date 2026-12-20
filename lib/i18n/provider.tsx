'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { DB_ERRORS, LANGS, LOCALES, dictionaries, type Key, type Lang } from './dictionaries'

const STORAGE_KEY = 'lang'

type Vars = Record<string, string | number>
type Ctx = {
  lang: Lang
  locale: string
  setLang: (l: Lang) => void
  t: (key: Key, vars?: Vars) => string
  /** Traduce i messaggi di errore italiani del database; gli altri testi restano invariati. */
  err: (message: string) => string
}

const LanguageContext = createContext<Ctx | null>(null)

const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.code === v)

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('it')

  // All'apertura: scelta salvata, altrimenti lingua del browser, altrimenti italiano
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (isLang(saved)) return setLangState(saved)
      const browser = navigator.language.slice(0, 2).toLowerCase()
      if (isLang(browser)) setLangState(browser)
    } catch {}
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    try {
      localStorage.setItem(STORAGE_KEY, l)
    } catch {}
  }, [])

  const value = useMemo<Ctx>(() => {
    const dict = dictionaries[lang]
    const t = (key: Key, vars?: Vars) => {
      let text: string = dict[key] ?? key
      if (vars) for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, String(v))
      return text
    }
    const err = (message: string) => {
      const key = DB_ERRORS[message.trim()]
      return key ? t(key) : message
    }
    return { lang, locale: LOCALES[lang], setLang, t, err }
  }, [lang, setLang])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useT() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useT va usato dentro LanguageProvider')
  return ctx
}
