// Icone a tratto sottile (stroke = colore del testo), pensate per il tema neon.
const paths: Record<string, React.ReactNode> = {
  home: <><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v9h13v-9" /><path d="M10 19v-5h4v5" /></>,
  deposit: <><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M12 9v6" /><path d="m9.2 12.2 2.8 2.8 2.8-2.8" /></>,
  withdraw: <><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M12 15V9" /><path d="m9.2 11.8 2.8-2.8 2.8 2.8" /></>,
  gift: <><rect x="4" y="9" width="16" height="11" rx="2" /><path d="M3 9h18v3H3z" /><path d="M12 9v11" /><path d="M12 9c-1.5-4-5.5-4-5.5-1.5S10 9 12 9Zm0 0c1.5-4 5.5-4 5.5-1.5S14 9 12 9Z" /></>,
  chat: <><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5Z" /><path d="M8.5 9.5h7M8.5 12h4" /></>,
  user: <><circle cx="12" cy="8.5" r="3.7" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></>,
  admin: <><path d="M12 3 4.5 6v5.5c0 4.5 3 7.7 7.5 9.5 4.5-1.8 7.5-5 7.5-9.5V6Z" /><path d="m9 12 2.2 2.2L15.5 10" /></>,
  signup: <><circle cx="9.5" cy="8.5" r="3.5" /><path d="M3 20a6.5 6.5 0 0 1 12 0" /><path d="M18 8v6M15 11h6" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="9.5" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /><path d="M12 14.5v2" /></>,
  timer: <><circle cx="12" cy="13.5" r="7.5" /><path d="M12 9.5v4l2.6 1.6" /><path d="M9.5 3.5h5" /></>,
  core: <><circle cx="12" cy="12" r="3.2" /><path d="M12 2.5v3.3M12 18.2v3.3M2.5 12h3.3M18.2 12h3.3M5.3 5.3l2.3 2.3M16.4 16.4l2.3 2.3M18.7 5.3l-2.3 2.3M7.6 16.4l-2.3 2.3" /></>,
}

export default function Icon({ name, className }: { name: keyof typeof paths | string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
      className={className ?? 'h-[1.2em] w-[1.2em]'} aria-hidden>
      {paths[name]}
    </svg>
  )
}
