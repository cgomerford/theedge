'use client'
// src/components/signup/FollowRulesDialog.tsx
//
// Shown right after someone follows a PLAYER (approved mockup "Pitch Shape Lab: Shape & Command", page 2): "Follow X. He joins your squad on My x9Lab. Choose what is worth telling you about."
// Each ticked line becomes a watchlist rule about that one player (scope 'player'), saved through /api/me/watch-rules; the email choice goes to /api/me/watch-rules/settings. Skipping saves nothing.
// `isPro` is a required prop (the button gets it from the server or from /api/me/follow-state, never a default). Pro lines are shown with a PRO badge and cannot be ticked without Pro; the API refuses them anyway.
// Roster moves are the one signal that works all year, so it is on by default for everyone (in the offseason it is the whole point of following someone).
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { SIGNAL_BY_ID, signalsForRole, type EmailFrequency, type WatchSignal } from '@/lib/watch-catalog'

// Which rules are offered comes from his role (signalsForRole): hitters get hitter rules, pitchers get pitch rules, both get roster moves. Titles and notes here; the order follows the catalogue.
const TEXT: Record<WatchSignal, { title: string; note: string }> = {
  roster_move: { title: 'Roster moves', note: 'Injured list, call-up, option, trade, signing.' },
  shape_drift: { title: 'A pitch drifts off its shape', note: 'Past his season avg line, on 15 or more of that pitch.' },
  location: { title: 'Location goes looser or tighter', note: 'Typical miss moves past his usual range in an outing.' },
  new_pitch: { title: 'A new pitch, or a pitch dropped', note: 'A pitch type goes above 5% or below 2% of his mix.' },
  speed_drop: { title: 'Fastball speed down 1.5 mph or more', note: 'On his main fastball, over an outing.' },
  start_summary: { title: 'Every outing, summed up', note: 'His line, shape and location next to his season, after each outing.' },
  spray_shift: { title: 'His spray moves', note: 'Pull rate and spray angle move past his season avg line.' },
  contact_change: { title: 'His contact quality moves', note: 'Hard-hit and barrel rate move past his season avg line.' },
  shape_grade: { title: 'Grades against MLB', note: 'A prospect’s pitch grades 75 or higher against MLB.' },
  first_tracked: { title: 'First tracked outing', note: 'His first outing in a Statcast park.' },
}
const OFFERED: WatchSignal[] = ['roster_move', 'shape_drift', 'location', 'new_pitch', 'speed_drop', 'start_summary', 'spray_shift', 'contact_change']
const ROLE_NAME = { pitcher: 'pitcher', hitter: 'hitter', 'two-way': 'two-way player' } as const

export default function FollowRulesDialog({ playerId, playerName, isPro, onClose }: { playerId: number; playerName: string; isPro: boolean; onClose: () => void }) {
  const [role, setRole] = useState<'pitcher' | 'hitter' | 'two-way' | null | 'loading'>('loading')
  const [on, setOn] = useState<Set<WatchSignal>>(() => new Set<WatchSignal>(['roster_move']))
  const [email, setEmail] = useState<EmailFrequency>('off')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)
  // His role decides which rules fit. Pro members start with the main role rule ticked as well as roster moves.
  useEffect(() => {
    let off = false
    fetch(`/api/me/watch-rules/role?playerId=${playerId}`, { cache: 'no-store' }).then(r => r.json()).then((j: { role?: 'pitcher' | 'hitter' | 'two-way' | null }) => {
      if (off) return
      const r = j.role ?? null
      setRole(r)
      if (isPro && r) setOn(new Set<WatchSignal>(r === 'hitter' ? ['roster_move', 'spray_shift'] : ['roster_move', 'shape_drift']))
    }).catch(() => { if (!off) setRole(null) })
    return () => { off = true }
  }, [playerId, isPro])
  useEffect(() => {
    setMounted(true)
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  async function save() {
    setBusy(true); setErr(null)
    try {
      for (const signal of Array.from(on)) {
        const def = SIGNAL_BY_ID[signal]
        const res = await fetch('/api/me/watch-rules', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scope: 'player', playerId, playerName, signal, pitchType: null, param: def.param ? def.param.def : null, delivery: email === 'off' ? 'bell' : 'bell_email', source: 'starter' }) })
        if (!res.ok) { const j = await res.json().catch(() => ({})) as { error?: string }; setErr(j.error ?? 'Could not save a rule. Try again.'); setBusy(false); return }
      }
      if (email !== 'off') await fetch('/api/me/watch-rules/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
      onClose()
    } catch { setErr('Could not reach the server. Try again.'); setBusy(false) }
  }

  if (!mounted) return null
  const offered = role === 'loading' ? [] : signalsForRole(role).filter(d => OFFERED.includes(d.id))
  const line = '#e7e2d8'
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(26,26,26,.45)', display: 'grid', placeItems: 'center', padding: 16, overflowY: 'auto' }} onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-labelledby="frd-h" style={{ background: '#fff', color: '#1A1A1A', borderRadius: 6, width: 'min(560px, 100%)', fontFamily: 'var(--font-redhat), system-ui, sans-serif', boxShadow: '0 12px 40px rgba(0,0,0,.25)' }}>
        <div style={{ padding: '22px 26px 16px', borderBottom: `1px solid ${line}` }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#B83A0E' }}>Follow</div>
          <h2 id="frd-h" style={{ margin: '4px 0 6px', fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1 }}>Follow {playerName}</h2>
          <p style={{ margin: 0, fontSize: 14.5, color: '#5b5347' }}>He joins your squad on My x9Lab. Choose what is worth telling you about{role && role !== 'loading' ? ` for a ${ROLE_NAME[role]}` : ''}.</p>
        </div>
        <div style={{ padding: '14px 26px 4px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: '#5b5347', marginBottom: 4 }}>Tell me when</div>
          {role === 'loading' && <p style={{ margin: '10px 0', fontSize: 14, color: '#5b5347' }}>Checking his position…</p>}
          {role === null && <p style={{ margin: '10px 0', fontSize: 13.5, color: '#5b5347' }}>We could not read his position just now, so only roster moves are offered.</p>}
          {offered.map(def => {
            const o = { signal: def.id, ...TEXT[def.id] }
            const locked = def.pro && !isPro
            return (
              <label key={o.signal} style={{ display: 'grid', gridTemplateColumns: '24px minmax(0,1fr) auto', gap: 12, alignItems: 'start', padding: '11px 0', borderBottom: `1px solid #f1eee6`, cursor: locked ? 'default' : 'pointer', opacity: locked ? 0.7 : 1 }}>
                <input type="checkbox" checked={on.has(o.signal)} disabled={locked || busy} style={{ width: 20, height: 20, accentColor: '#B83A0E', marginTop: 2 }}
                  onChange={e => setOn(prev => { const n = new Set(prev); if (e.target.checked) n.add(o.signal); else n.delete(o.signal); return n })} />
                <span><b style={{ fontSize: 15 }}>{o.title}</b><br /><span style={{ fontSize: 13, color: '#5b5347' }}>{o.note}</span></span>
                <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', borderRadius: 4, padding: '3px 7px', background: def.pro ? '#FDE047' : '#efece6' }}>{def.pro ? 'PRO' : 'FREE'}</span>
              </label>
            )
          })}
          {!isPro && <p style={{ margin: '10px 0 0', fontSize: 13, color: '#5b5347' }}>Shape, location and spray signals are part of <Link href="/pricing" style={{ color: '#B83A0E', fontWeight: 800 }}>Pro</Link>.</p>}
        </div>
        <div style={{ padding: '14px 26px 0' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: '#5b5347', marginBottom: 6 }}>Where</div>
          <p style={{ margin: '0 0 10px', fontSize: 14 }}>Always in your bell and on My x9Lab.</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <b style={{ fontSize: 14 }}>Email:</b>
            {(['off', 'daily', 'weekly'] as EmailFrequency[]).map(f => (
              <button key={f} type="button" aria-pressed={email === f} onClick={() => setEmail(f)} disabled={busy}
                style={{ height: 36, padding: '0 14px', borderRadius: 6, border: `1px solid ${email === f ? '#1A1A1A' : line}`, background: email === f ? '#1A1A1A' : '#fff', color: email === f ? '#fff' : '#1A1A1A', fontSize: 13.5, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' }}>{f === 'off' ? 'Off' : f === 'daily' ? 'Daily' : 'Weekly'}</button>
            ))}
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 12.5, color: '#8a8275' }}>Your email choice is saved; emails are not switched on yet.</p>
        </div>
        {err && <p role="alert" style={{ margin: '10px 26px 0', fontSize: 13.5, color: '#8a2f1d', fontWeight: 700 }}>{err}</p>}
        <div style={{ display: 'flex', gap: 10, padding: '16px 26px 22px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" onClick={save} disabled={busy || on.size === 0 || role === 'loading'} style={{ height: 42, padding: '0 20px', borderRadius: 6, border: '1px solid #E8622C', background: '#E8622C', color: '#fff', fontSize: 14.5, fontWeight: 800, fontFamily: 'inherit', cursor: busy ? 'wait' : 'pointer', opacity: on.size === 0 ? 0.6 : 1 }}>{busy ? 'Saving' : `Save ${on.size} rule${on.size === 1 ? '' : 's'}`}</button>
          <button type="button" onClick={onClose} disabled={busy} style={{ height: 42, padding: '0 16px', borderRadius: 6, border: `1px solid ${line}`, background: '#fff', fontSize: 14, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' }}>Skip for now</button>
          <Link href="/me/rules" style={{ marginLeft: 'auto', fontSize: 13.5, fontWeight: 800, color: '#B83A0E' }}>All rules →</Link>
        </div>
      </div>
    </div>,
    document.body,
  )
}
