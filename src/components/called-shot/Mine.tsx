'use client'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { shift } from '@/lib/called-shot/day'

type Days = Record<string, number>
/** Days played on this device. Signed-in players' days come from the server and win over these. */
const readCard = () => { try { return localStorage.getItem('calledshot.card3') || '' } catch { return '' } }
const onStorage = (f: () => void) => { addEventListener('storage', f); return () => removeEventListener('storage', f) }
function localDays(card: string): Days {
  try {
    const c = JSON.parse(card || '{}').days || {}, o: Days = {}
    for (const [k, d] of Object.entries(c) as [string, { p?: number[][]; pts?: number }][]) o[k] = d.p?.length ? d.p.flat().reduce((a, b) => a + b, 0) : d.pts || 0
    return o
  } catch { return {} }
}
/** The last seven days and the run of days in a row */
export function MyWeek({ days, streak, today, signedIn }: { days: Days; streak: number; today: string; signedIn: boolean }) {
  const card = useSyncExternalStore(onStorage, readCard, () => '') // empty on the server, so the first paint matches
  const all = useMemo<Days>(() => ({ ...localDays(card), ...days }), [card, days])
  let run = 0, d = today in all ? today : shift(today, -1); while (d in all) { run++; d = shift(d, -1) }
  const n = Math.max(run, streak); if (!Object.keys(all).length) return null
  return (
    <section className="cs-card" aria-label="Your week">
      <h3>{n > 1 ? `${n} days in a row` : 'Your week'}</h3>
      <ol className="cs-week">
        {[6, 5, 4, 3, 2, 1, 0].map(i => { const k = shift(today, -i), v = all[k]; return <li key={k} className={v != null ? 'on' : ''}><b>{v ?? '–'}</b><span>{i ? new Date(k + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }) : 'Today'}</span></li> })}
      </ol>
      {!signedIn && <p className="cs-note">Kept on this device. A free account keeps it everywhere.</p>}
    </section>
  )
}
/** "5h 19m" until the next ten, counted in the browser */
export function Countdown({ to }: { to: number }) {
  const [t, setT] = useState('')
  useEffect(() => { const f = () => { const m = Math.max(1, Math.round((to - Date.now()) / 6e4)); setT(m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`) }; f(); const i = setInterval(f, 30_000); return () => clearInterval(i) }, [to])
  return <>{t ? `A new ten in ${t}` : 'A new ten every day'}</>
}
