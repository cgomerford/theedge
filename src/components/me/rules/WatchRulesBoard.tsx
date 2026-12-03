'use client'
// src/components/me/rules/WatchRulesBoard.tsx
//
// The body of the watchlist rules page: new-rule sentence form, "Your rules" table (on/off, edit, remove, fired in the last 30 days), starter rules, how alerts are kept quiet, and an example email.
// `isPro` is a required prop (never defaulted). It only greys out Pro signals; the API refuses them for non-Pro accounts regardless. Rules are changed through /api/me/watch-rules.
// Layout is a <style> block with plain CSS @media (Tailwind responsive classes are unreliable under Turbopack). Fonts: Red Hat only, through the inherited family.
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { RUST, PEACH, PEACH_LINE, kicker } from '@/components/mlb-hub/style'
import {
  PITCH_OPTIONS, SCOPE_LABEL, SIGNALS, SIGNAL_BY_ID, STARTER_RULES, readsAs, roleOfPosition, ruleSentence, signalsForRole,
  type EmailFrequency, type WatchDelivery, type WatchRuleInput, type WatchScope, type WatchSignal,
} from '@/lib/watch-catalog'

type Rule = {
  id: string; scope: WatchScope; playerId: number | null; playerName: string | null; signal: WatchSignal; pitchType: string | null
  param: number | null; delivery: WatchDelivery; source: 'user' | 'starter'; active: boolean; firedLast30: number
}

const LINE = '#e7e2d8'
const MUTE = '#8a8275'
const card = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, padding: '20px 22px', minWidth: 0 } as const
const label = { display: 'block', fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: '#5b5347', marginBottom: 6 } as const
const field = { height: 42, border: `1px solid ${LINE}`, borderRadius: 6, background: '#fff', padding: '0 12px', fontSize: 14, fontFamily: 'inherit', color: '#1A1A1A', minWidth: 0 } as const
const btn = { height: 36, padding: '0 14px', border: `1px solid ${LINE}`, borderRadius: 6, background: '#fff', fontSize: 13.5, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer', color: '#1A1A1A' } as const

export default function WatchRulesBoard({ isPro, initialRules, initialEmail, loadFailed }: { isPro: boolean; initialRules: Rule[] | null; initialEmail: EmailFrequency; loadFailed: boolean }) {
  const [rules, setRules] = useState<Rule[]>(initialRules ?? [])
  const [email, setEmail] = useState<EmailFrequency>(initialEmail)
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)

  // New-rule form
  const firstFree = (scope: WatchScope) => SIGNALS.find(s => s.scopes.includes(scope) && (isPro || !s.pro))?.id ?? 'roster_move'
  const [scope, setScope] = useState<WatchScope>('any_follow')
  const [who, setWho] = useState<{ id: number; name: string; role: 'pitcher' | 'hitter' | 'two-way' | null } | null>(null)   // the player a 'One player' rule is about (he need not be followed)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<{ id: number; name: string; pos: string; role: 'pitcher' | 'hitter' | 'two-way' | null }[]>([])
  useEffect(() => {
    const t = q.trim()
    if (scope !== 'player' || t.length < 2 || who) { setHits([]); return }
    let off = false
    const h = setTimeout(() => {
      fetch(`/api/lab/search?q=${encodeURIComponent(t)}`).then(r => r.json()).then((j: { people?: { id: number; fullName: string; primaryPosition?: { abbreviation?: string; code?: string } }[] }) => { if (!off) setHits((j.people ?? []).slice(0, 6).map(p => ({ id: p.id, name: p.fullName, pos: p.primaryPosition?.abbreviation ?? '', role: roleOfPosition(p.primaryPosition) }))) }).catch(() => { if (!off) setHits([]) })
    }, 220)
    return () => { off = true; clearTimeout(h) }
  }, [q, scope, who])
  const [signal, setSignal] = useState<WatchSignal>(isPro ? 'shape_drift' : 'speed_drop')
  const [pitch, setPitch] = useState('')
  const [param, setParam] = useState<number | null>(null)
  const [delivery, setDelivery] = useState<WatchDelivery>('bell')
  const def = SIGNAL_BY_ID[signal]
  // Rules are role-specific. For one named player the list is his role's rules; otherwise every signal for the group, shown under Pitchers / Hitters / both.
  const signalsHere = useMemo(() => (scope === 'player' && who ? signalsForRole(who.role) : SIGNALS).filter(s => s.scopes.includes(scope)), [scope, who])
  const draft: WatchRuleInput = { scope, playerId: scope === 'player' ? who?.id ?? null : null, playerName: scope === 'player' ? who?.name ?? null : null, signal, pitchType: def.pitchable && pitch ? pitch : null, param: def.param ? (param ?? def.param.def) : null, delivery }

  async function call(url: string, method: string, body?: unknown): Promise<{ ok: boolean; json: Record<string, unknown> }> {
    setBusy(true); setMsg(null)
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
      const json = await res.json().catch(() => ({})) as Record<string, unknown>
      if (!res.ok) setMsg(res.status === 403 ? 'That signal is part of Pro.' : typeof json.error === 'string' ? json.error : 'Something went wrong. Try again.')
      return { ok: res.ok, json }
    } catch {
      setMsg('Could not reach the server. Try again.')
      return { ok: false, json: {} }
    } finally { setBusy(false) }
  }

  async function addRule(input: WatchRuleInput, source: 'user' | 'starter') {
    const r = await call('/api/me/watch-rules', 'POST', { ...input, source })
    if (r.ok) setRules(prev => [...prev, r.json.rule as Rule])
    return r.ok
  }
  async function patch(id: string, change: Record<string, unknown>) {
    const r = await call(`/api/me/watch-rules/${id}`, 'PATCH', change)
    if (r.ok) setRules(prev => prev.map(x => (x.id === id ? { ...(r.json.rule as Rule), firedLast30: x.firedLast30 } : x)))
  }
  async function remove(id: string) {
    const r = await call(`/api/me/watch-rules/${id}`, 'DELETE')
    if (r.ok) { setRules(prev => prev.filter(x => x.id !== id)); setEditing(null) }
  }
  async function chooseEmail(f: EmailFrequency) {
    const r = await call('/api/me/watch-rules/settings', 'PATCH', { email: f })
    if (r.ok) setEmail(f)
  }

  const where = (r: Rule) => (r.delivery === 'bell_email' ? (email === 'off' ? 'Bell · email off' : `Bell · ${email} email`) : 'Bell')
  const has = (s: { scope: WatchScope; signal: WatchSignal }) => rules.some(r => r.scope === s.scope && r.signal === s.signal)

  return (
    <div className="wr">
      <style>{`
.wr{display:grid;gap:18px}
.wr-form{display:grid;grid-template-columns:auto repeat(5,minmax(0,1fr)) auto;gap:12px;align-items:end}
.wr-grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:start}
.wr-starters{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.wr-row{display:grid;grid-template-columns:minmax(0,1fr) 190px 110px 150px;gap:12px;align-items:center;padding:14px 0;border-bottom:1px solid #f1eee6}
.wr-head{font-size:10.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#5b5347;border-bottom:2px solid #1A1A1A;padding:0 0 10px}
@media (max-width:1100px){.wr-form{grid-template-columns:repeat(2,minmax(0,1fr))}.wr-starters{grid-template-columns:repeat(2,minmax(0,1fr))}.wr-grid2{grid-template-columns:minmax(0,1fr)}}
@media (max-width:760px){.wr-row{grid-template-columns:minmax(0,1fr) auto}.wr-row .wr-hide{display:none}.wr-head{display:none}.wr-starters{grid-template-columns:minmax(0,1fr)}.wr-form{grid-template-columns:minmax(0,1fr)}}
`}</style>

      <div>
        <Link href="/me" style={{ fontSize: 13, fontWeight: 800, color: RUST, textDecoration: 'none' }}>← My x9Lab</Link>
        <p style={{ ...kicker, marginTop: 14 }}>My x9Lab · Watchlist rules</p>
        <h1 style={{ margin: '4px 0 6px', fontSize: 'clamp(32px, 5vw, 52px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.05 }}>Tell me when something changes</h1>
        <p style={{ margin: 0, fontSize: 15, color: '#5b5347', maxWidth: 1000 }}>Each rule is one sentence. Following someone gives you sensible rules to begin with; edit them here or write your own.</p>
      </div>

      {loadFailed && <div role="alert" style={{ ...card, borderColor: '#D4533B', color: '#8a2f1d', fontSize: 14 }}>We could not read your rules just now. Reload to try again; nothing has been changed.</div>}
      {msg && <div role="status" style={{ ...card, padding: '12px 16px', background: PEACH, borderColor: PEACH_LINE, fontSize: 14, fontWeight: 700 }}>{msg}</div>}

      {/* New rule */}
      <section aria-labelledby="wr-new" style={{ ...card, background: PEACH, borderColor: PEACH_LINE }}>
        <h2 id="wr-new" style={{ margin: '0 0 12px', fontSize: 20, fontWeight: 800 }}>New rule</h2>
        <form className="wr-form" onSubmit={async e => { e.preventDefault(); if (scope === 'player' && !who) { setMsg('Search for a player first.'); return } await addRule(draft, 'user') }}>
          <b style={{ fontSize: 16, alignSelf: 'center', paddingTop: 20 }}>Tell me when</b>
          <div>
            <label style={label} htmlFor="wr-who">Who</label>
            <select id="wr-who" style={{ ...field, width: '100%' }} value={scope} onChange={e => { const s = e.target.value as WatchScope; setScope(s); if (s !== 'player') { setWho(null); setQ('') }; if (!SIGNAL_BY_ID[signal].scopes.includes(s) || (!isPro && SIGNAL_BY_ID[signal].pro)) setSignal(firstFree(s)); setParam(null) }}>
              {(Object.keys(SCOPE_LABEL) as Exclude<WatchScope, 'player'>[]).map(k => <option key={k} value={k}>{SCOPE_LABEL[k]}</option>)}
              <option value="player">One player…</option>
            </select>
          </div>
          <div>
            <label style={label} htmlFor="wr-pitch">Pitch</label>
            <select id="wr-pitch" style={{ ...field, width: '100%' }} value={def.pitchable ? pitch : ''} disabled={!def.pitchable} onChange={e => setPitch(e.target.value)}>
              <option value="">Any pitch</option>
              {PITCH_OPTIONS.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label style={label} htmlFor="wr-what">Does what</label>
            <select id="wr-what" style={{ ...field, width: '100%' }} value={signal} onChange={e => { setSignal(e.target.value as WatchSignal); setParam(null); setPitch('') }}>
              {([['pitcher', 'Pitchers'], ['hitter', 'Hitters'], ['both', 'Pitchers and hitters']] as const).map(([role, title]) => {
                const group = signalsHere.filter(x => x.role === role)
                return group.length === 0 ? null : <optgroup key={role} label={title}>{group.map(x => <option key={x.id} value={x.id} disabled={x.pro && !isPro}>{x.label}{x.pro && !isPro ? ' (Pro)' : ''}</option>)}</optgroup>
              })}
            </select>
          </div>
          <div>
            <label style={label} htmlFor="wr-by">By</label>
            {def.param
              ? <input id="wr-by" type="number" inputMode="decimal" style={{ ...field, width: '100%' }} min={def.param.min} max={def.param.max} step={def.param.step} value={param ?? def.param.def} onChange={e => setParam(e.target.value === '' ? null : Number(e.target.value))} aria-label={`${def.param.label}: ${def.by}`} />
              : <div id="wr-by" style={{ ...field, width: '100%', display: 'flex', alignItems: 'center', background: '#f7f3ea', color: '#5b5347' }}>{def.by}</div>}
          </div>
          <div>
            <label style={label} htmlFor="wr-to">Send to</label>
            <select id="wr-to" style={{ ...field, width: '100%' }} value={delivery} onChange={e => setDelivery(e.target.value as WatchDelivery)}>
              <option value="bell">Bell only</option>
              <option value="bell_email">Bell and email</option>
            </select>
          </div>
          <button type="submit" disabled={busy || (def.pro && !isPro)} style={{ ...btn, height: 42, background: '#E8622C', borderColor: '#E8622C', color: '#fff', opacity: busy || (def.pro && !isPro) ? 0.6 : 1 }}>Save rule</button>
        </form>
        {scope === 'player' && (
          <div style={{ marginTop: 12, position: 'relative', maxWidth: 520 }}>
            <label style={label} htmlFor="wr-player">Player (anyone, you do not have to follow him)</label>
            {who
              ? <div style={{ ...field, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}><b>{who.name}</b><button type="button" style={{ ...btn, height: 28 }} onClick={() => { setWho(null); setQ('') }}>Change</button></div>
              : <input id="wr-player" type="search" autoComplete="off" placeholder="Search a player by name" style={{ ...field, width: '100%' }} value={q} onChange={e => setQ(e.target.value)} />}
            {!who && hits.length > 0 && (
              <ul role="listbox" style={{ position: 'absolute', zIndex: 5, left: 0, right: 0, margin: '4px 0 0', padding: 4, listStyle: 'none', background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, boxShadow: '0 8px 24px rgba(0,0,0,.12)' }}>
                {hits.map(h => <li key={h.id}><button type="button" role="option" aria-selected="false" onClick={() => { setWho({ id: h.id, name: h.name, role: h.role }); setQ(''); setHits([]); const ok = signalsForRole(h.role).some(x => x.id === signal && x.scopes.includes('player') && (isPro || !x.pro)); if (!ok) setSignal('roster_move'); setParam(null); setPitch('') }} style={{ width: '100%', textAlign: 'left', padding: '9px 10px', border: 0, background: 'transparent', fontFamily: 'inherit', fontSize: 14, cursor: 'pointer' }}><b>{h.name}</b> <span style={{ color: MUTE }}>{h.pos}</span></button></li>)}
              </ul>
            )}
          </div>
        )}
        <p style={{ margin: '12px 0 0', fontSize: 13, color: '#5b5347' }}>Reads as: “{readsAs(draft)}”</p>
        {!isPro && <p style={{ margin: '8px 0 0', fontSize: 13, color: '#5b5347' }}>Shape, location, spray, contact and prospect-grade rules are part of <Link href="/pricing" style={{ color: RUST, fontWeight: 800 }}>Pro</Link>. New pitch, fastball speed, first tracked outing and roster moves are free.</p>}
      </section>

      {/* Your rules */}
      <section aria-labelledby="wr-yours" style={card}>
        <h2 id="wr-yours" style={{ margin: '0 0 12px', fontSize: 20, fontWeight: 800 }}>Your rules</h2>
        {rules.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: '#5b5347' }}>{loadFailed ? 'Your rules could not be loaded.' : 'No rules yet. Write one above, or use a starter rule below.'}</p>
        ) : (
          <div>
            <div className="wr-row wr-head"><span>Rule</span><span className="wr-hide">Where</span><span className="wr-hide">Fired, last 30 days</span><span>On</span></div>
            {rules.map(r => {
              const { who, what } = ruleSentence(r)
              const d = SIGNAL_BY_ID[r.signal]
              return (
                <div key={r.id} style={{ borderBottom: '1px solid #f1eee6' }}>
                  <div className="wr-row" style={{ borderBottom: 'none' }}>
                    <span style={{ fontSize: 14.5, lineHeight: 1.4, opacity: r.active ? 1 : 0.55 }}><b>{who}</b>: {what}</span>
                    <span className="wr-hide" style={{ fontSize: 14 }}>{where(r)}</span>
                    <span className="wr-hide" style={{ fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>{r.firedLast30}</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                        <input type="checkbox" checked={r.active} disabled={busy || (d.pro && !isPro && !r.active)} onChange={e => patch(r.id, { active: e.target.checked })} style={{ width: 18, height: 18, accentColor: RUST }} aria-label={`${who}: ${what}, on`} />
                        {r.active ? 'On' : 'Off'}
                      </label>
                      <button type="button" style={btn} onClick={() => setEditing(editing === r.id ? null : r.id)} aria-expanded={editing === r.id}>{editing === r.id ? 'Done' : 'Edit'}</button>
                    </span>
                  </div>
                  {editing === r.id && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end', padding: '0 0 14px' }}>
                      <div>
                        <label style={label} htmlFor={`d-${r.id}`}>Send to</label>
                        <select id={`d-${r.id}`} style={field} value={r.delivery} onChange={e => patch(r.id, { delivery: e.target.value })}>
                          <option value="bell">Bell only</option>
                          <option value="bell_email">Bell and email</option>
                        </select>
                      </div>
                      {d.pitchable && (
                        <div>
                          <label style={label} htmlFor={`p-${r.id}`}>Pitch</label>
                          <select id={`p-${r.id}`} style={field} value={r.pitchType ?? ''} onChange={e => patch(r.id, { pitchType: e.target.value || null })}>
                            <option value="">Any pitch</option>
                            {PITCH_OPTIONS.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}
                          </select>
                        </div>
                      )}
                      {d.param && (
                        <div>
                          <label style={label} htmlFor={`n-${r.id}`}>{d.param.label}</label>
                          <input id={`n-${r.id}`} type="number" style={{ ...field, width: 100 }} min={d.param.min} max={d.param.max} step={d.param.step} defaultValue={r.param ?? d.param.def} onBlur={e => { const n = Number(e.target.value); if (Number.isFinite(n) && n !== r.param) patch(r.id, { param: n }) }} />
                        </div>
                      )}
                      <button type="button" style={{ ...btn, color: '#8a2f1d' }} onClick={() => remove(r.id)} disabled={busy}>Remove rule</button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 16 }}>
          <b style={{ fontSize: 14 }}>Email:</b>
          {(['off', 'daily', 'weekly'] as EmailFrequency[]).map(f => (
            <button key={f} type="button" disabled={busy} onClick={() => chooseEmail(f)} aria-pressed={email === f}
              style={{ ...btn, background: email === f ? '#1A1A1A' : '#fff', color: email === f ? '#fff' : '#1A1A1A', borderColor: email === f ? '#1A1A1A' : LINE }}>{f === 'off' ? 'Off' : f === 'daily' ? 'Daily' : 'Weekly'}</button>
          ))}
        </div>
        <p style={{ margin: '10px 0 0', fontSize: 12.5, color: MUTE }}>Every rule always lands in your bell and on My x9Lab. Your email choice is saved, but emails are not switched on yet. Counts and alerts begin once the nightly check is running.</p>
      </section>

      {/* Starter rules */}
      <section aria-labelledby="wr-starter">
        <h2 id="wr-starter" style={{ margin: '4px 0 10px', fontSize: 20, fontWeight: 800 }}>Starter rules</h2>
        <div className="wr-starters">
          {STARTER_RULES.map(s => {
            const d = SIGNAL_BY_ID[s.rule.signal]
            const locked = d.pro && !isPro
            const added = has(s.rule)
            return (
              <div key={s.id} style={{ ...card, padding: '16px 18px' }}>
                <b style={{ fontSize: 15 }}>{s.title}{d.pro && <span style={{ marginLeft: 8, fontSize: 10, fontWeight: 800, letterSpacing: '.08em', background: '#FDE047', borderRadius: 4, padding: '2px 6px' }}>PRO</span>}</b>
                <p style={{ margin: '6px 0 12px', fontSize: 13, color: '#5b5347', lineHeight: 1.45 }}>{s.blurb}</p>
                {locked
                  ? <Link href="/pricing" style={{ ...btn, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>See Pro</Link>
                  : <button type="button" style={btn} disabled={busy || added} onClick={() => addRule(s.rule, 'starter')}>{added ? 'In your rules' : 'Use this rule'}</button>}
              </div>
            )
          })}
        </div>
      </section>

      <div className="wr-grid2">
        <section aria-labelledby="wr-quiet" style={card}>
          <p style={kicker}>Keeping it quiet</p>
          <h2 id="wr-quiet" style={{ margin: '2px 0 10px', fontSize: 22, fontWeight: 800 }}>How we keep alerts meaningful</h2>
          <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 10, fontSize: 14, lineHeight: 1.5, color: '#3a352c' }}>
            <li><b>His own avg line.</b> A move counts only if it is bigger than his usual outing-to-outing swing on that pitch, not a league-wide number.</li>
            <li><b>Enough pitches.</b> 15 or more of the pitch type in the outing, or nothing is said.</li>
            <li><b>One note per outing.</b> Everything from one outing arrives as a single notification.</li>
            <li><b>Same signal, once.</b> A pitch that stays off its shape is not re-sent every outing; you hear when it comes back.</li>
            <li><b>Overnight.</b> Signals are worked out by the nightly data run, so they arrive the morning after.</li>
          </ul>
        </section>
        <section aria-labelledby="wr-mail" style={card}>
          <p style={kicker}>Email preview · weekly</p>
          <h2 id="wr-mail" style={{ margin: '2px 0 10px', fontSize: 22, fontWeight: 800 }}>What the round-up looks like</h2>
          <div style={{ border: `1px solid ${LINE}`, borderRadius: 6, overflow: 'hidden' }}>
            <div style={{ background: '#efece6', padding: '10px 14px', fontSize: 13 }}><b>From:</b> x9Lab<br /><b>Subject:</b> Your week: 2 pitches moved, 1 prospect tracked</div>
            <div style={{ padding: '14px 16px', fontSize: 13.5, lineHeight: 1.5, display: 'grid', gap: 8 }}>
              <b style={{ fontSize: 18 }}>Your x9Lab week</b>
              <span><b>Pitcher A</b> · cutter drifted off its shape in one of two starts, back to normal in the next. See both starts →</span>
              <span><b>Pitcher B</b> · sinker located tighter: typical miss down against his season. Open →</span>
              <span><b>Prospect C</b> · first tracked outing; shapes now on file. Open →</span>
              <span style={{ fontSize: 12, color: MUTE }}>Layout example with placeholder names, not your data. Sent because of your watchlist rules; change them or stop these emails in My x9Lab.</span>
            </div>
          </div>
        </section>
      </div>
      <p style={{ margin: 0, fontSize: 12, color: '#a89e8c' }}>Describes what changed, with the sample behind it. It is not a forecast. Source: Baseball Savant pitch data and MLB transactions.</p>
    </div>
  )
}
