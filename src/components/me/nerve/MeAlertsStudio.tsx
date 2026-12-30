'use client'

// src/components/me/nerve/MeAlertsStudio.tsx
//
// Inline Alerts & Watch Rules Studio inside My x9Lab:
//   - Live 14-day fired alert inbox (velocity drops, pitch-shape shifts, IL/injury & roster moves, process flags)
//   - Inline Watch Rule builder + one-click presets wired directly to /api/me/watch-rules
//   - Active rules table with instant toggle, delete, and email frequency controls
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { C } from '@/components/team/ui'
import { dateShort } from '@/components/me/ui'
import {
  PITCH_OPTIONS,
  SCOPE_LABEL,
  SIGNALS,
  SIGNAL_BY_ID,
  STARTER_RULES,
  readsAs,
  roleOfPosition,
  ruleSentence,
  signalsForRole,
  type EmailFrequency,
  type WatchDelivery,
  type WatchRuleInput,
  type WatchScope,
  type WatchSignal,
} from '@/lib/watch-catalog'
import type { MeWatchAlert } from '@/components/me/v2/DashboardV2'
import type { Cockpit } from '@/lib/gm/cockpit'
import type { FeedRow } from '@/lib/follows/feed'

type Rule = {
  id: string
  scope: WatchScope
  playerId: number | null
  playerName: string | null
  signal: WatchSignal
  pitchType: string | null
  param: number | null
  delivery: WatchDelivery
  source: 'user' | 'starter'
  active: boolean
  firedLast30: number
}

type InboxFilter = 'all' | 'pitch' | 'roster' | 'process'

const FIELD_STYLE = {
  minHeight: 44,
  border: `1px solid ${C.lineStrong}`,
  borderRadius: 8,
  background: '#FFFFFF',
  padding: '0 12px',
  fontSize: 13.5,
  fontFamily: 'inherit',
  color: C.ink,
  width: '100%',
} as const

const LABEL_STYLE = {
  display: 'block',
  fontSize: 10.5,
  fontWeight: 800,
  letterSpacing: '.12em',
  textTransform: 'uppercase' as const,
  color: C.mute,
  marginBottom: 5,
}

export default function MeAlertsStudio({
  isPro,
  watchAlerts,
  flags,
  feed,
  prefillPlayer,
  onClearPrefill,
}: {
  isPro: boolean
  watchAlerts: MeWatchAlert[]
  flags: Cockpit['flags']
  feed: FeedRow[]
  prefillPlayer: { id: number; name: string; isPitcher: boolean } | null
  onClearPrefill: () => void
}) {
  const [rules, setRules] = useState<Rule[]>([])
  const [email, setEmail] = useState<EmailFrequency>('daily')
  const [loadingRules, setLoadingRules] = useState(true)
  const [busy, setBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>('all')

  const firstFree = (sc: WatchScope) =>
    SIGNALS.find(s => s.scopes.includes(sc) && (isPro || !s.pro))?.id ?? 'roster_move'

  const prefillRole = prefillPlayer ? (prefillPlayer.isPitcher ? 'pitcher' : 'hitter') : null
  const prefillSignal =
    prefillRole
      ? (signalsForRole(prefillRole).find(s => s.scopes.includes('player') && (isPro || !s.pro))?.id ?? 'roster_move')
      : isPro
        ? 'shape_drift'
        : 'speed_drop'

  const [scope, setScope] = useState<WatchScope>(prefillPlayer ? 'player' : 'any_follow')
  const [who, setWho] = useState<{ id: number; name: string; role: 'pitcher' | 'hitter' | 'two-way' | null } | null>(
    prefillPlayer ? { id: prefillPlayer.id, name: prefillPlayer.name, role: prefillRole } : null,
  )
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<{ id: number; name: string; pos: string; role: 'pitcher' | 'hitter' | 'two-way' | null }[]>([])
  const [signal, setSignal] = useState<WatchSignal>(prefillSignal)
  const [pitch, setPitch] = useState('')
  const [param, setParam] = useState<number | null>(null)
  const [delivery, setDelivery] = useState<WatchDelivery>('bell_email')

  // Load live rules from /api/me/watch-rules
  useEffect(() => {
    let off = false
    fetch('/api/me/watch-rules')
      .then(r => (r.ok ? r.json() : null))
      .then((json: { rules?: Rule[]; email?: EmailFrequency } | null) => {
        if (off || !json) return
        if (Array.isArray(json.rules)) setRules(json.rules)
        if (json.email) setEmail(json.email)
      })
      .catch(() => {})
      .finally(() => {
        if (!off) setLoadingRules(false)
      })
    return () => {
      off = true
    }
  }, [])

  // Player search for 'One player' scope
  useEffect(() => {
    const t = q.trim()
    if (scope !== 'player' || t.length < 2 || who) return
    let off = false
    const timer = setTimeout(() => {
      fetch(`/api/lab/search?q=${encodeURIComponent(t)}`)
        .then(r => r.json())
        .then((j: { people?: { id: number; fullName: string; primaryPosition?: { abbreviation?: string; code?: string } }[] }) => {
          if (!off) {
            setHits(
              (j.people ?? []).slice(0, 6).map(p => ({
                id: p.id,
                name: p.fullName,
                pos: p.primaryPosition?.abbreviation ?? '',
                role: roleOfPosition(p.primaryPosition),
              })),
            )
          }
        })
        .catch(() => {
          if (!off) setHits([])
        })
    }, 200)
    return () => {
      off = true
      clearTimeout(timer)
    }
  }, [q, scope, who])

  const def = SIGNAL_BY_ID[signal]
  const signalsHere = useMemo(
    () => (scope === 'player' && who ? signalsForRole(who.role) : SIGNALS).filter(s => s.scopes.includes(scope)),
    [scope, who],
  )
  const draft: WatchRuleInput = {
    scope,
    playerId: scope === 'player' ? who?.id ?? null : null,
    playerName: scope === 'player' ? who?.name ?? null : null,
    signal,
    pitchType: def.pitchable && pitch ? pitch : null,
    param: def.param ? (param ?? def.param.def) : null,
    delivery,
  }

  async function apiCall(url: string, method: string, body?: unknown) {
    setBusy(true)
    setStatusMsg(null)
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
      if (!res.ok) {
        setStatusMsg(res.status === 403 ? 'That signal is part of Pro.' : typeof json.error === 'string' ? json.error : 'Could not save rule.')
      }
      return { ok: res.ok, json }
    } catch {
      setStatusMsg('Could not reach the server. Try again.')
      return { ok: false, json: {} }
    } finally {
      setBusy(false)
    }
  }

  async function addRule(input: WatchRuleInput, source: 'user' | 'starter') {
    const r = await apiCall('/api/me/watch-rules', 'POST', { ...input, source })
    if (r.ok && r.json.rule) {
      setRules(prev => [...prev, r.json.rule as Rule])
      setStatusMsg('Alert rule saved and active.')
      if (prefillPlayer) onClearPrefill()
    }
  }

  async function toggleRule(rule: Rule) {
    const r = await apiCall(`/api/me/watch-rules/${rule.id}`, 'PATCH', { active: !rule.active })
    if (r.ok && r.json.rule) {
      setRules(prev => prev.map(x => (x.id === rule.id ? { ...(r.json.rule as Rule), firedLast30: x.firedLast30 } : x)))
    }
  }

  async function removeRule(id: string) {
    const r = await apiCall(`/api/me/watch-rules/${id}`, 'DELETE')
    if (r.ok) setRules(prev => prev.filter(x => x.id !== id))
  }

  async function updateEmail(next: EmailFrequency) {
    const r = await apiCall('/api/me/watch-rules/settings', 'PATCH', { email: next })
    if (r.ok) {
      setEmail(next)
      setStatusMsg(`Email delivery updated to ${next}.`)
    }
  }

  const hasStarter = (s: { scope: WatchScope; signal: WatchSignal }) =>
    rules.some(r => r.scope === s.scope && r.signal === s.signal)

  const inboxItems = useMemo(() => {
    const list: { id: string; category: 'pitch' | 'roster' | 'process'; title: string; detail: string; date: string | null; href: string | null; urgent: boolean }[] = []
    for (const a of watchAlerts) {
      const isRoster = a.signal === 'roster_move'
      list.push({
        id: a.id,
        category: isRoster ? 'roster' : 'pitch',
        title: a.title,
        detail: a.detail,
        date: a.date,
        href: a.href,
        urgent: a.tone === 'warn',
      })
    }
    for (const f of flags) {
      const isRoster = f.id.startsWith('tx-')
      list.push({
        id: f.id,
        category: isRoster ? 'roster' : 'process',
        title: f.title,
        detail: f.detail,
        date: f.date ?? null,
        href: null,
        urgent: f.tone === 'warn',
      })
    }
    for (let i = 0; i < feed.length; i++) {
      const row = feed[i]
      if (/injured|il|call|option|activat|recalled|selected|trade|dfa/i.test(row.text)) {
        list.push({
          id: `wire-${row.date}-${i}`,
          category: 'roster',
          title: `${row.who}: ${row.text.replace(/^[^:]+:\s*/, '')}`,
          detail: 'MLB transaction wire',
          date: row.date,
          href: null,
          urgent: /injured|il|dfa|option/i.test(row.text),
        })
      }
    }
    return list.filter(item => (inboxFilter === 'all' ? true : item.category === inboxFilter))
  }, [watchAlerts, flags, feed, inboxFilter])

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {/* 1. Inline Watch Rule Builder */}
      <section id="alerts-builder" className="mn-card" aria-label="Create alert rule">
        <div className="mn-card-head">
          <div>
            <p className="mn-kick">Alert &amp; watch rule builder</p>
            <h2>Tell me when a tracked player changes</h2>
            <p className="mn-subtext">
              Trigger bell or email alerts on velocity drops, pitch movement shifts, new pitches, IL stints, minor league call-ups, and roster moves.
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <label htmlFor="mn-email-freq" style={{ fontSize: 12, fontWeight: 700, color: C.mute }}>
              Email digest:
            </label>
            <select
              id="mn-email-freq"
              value={email}
              disabled={busy}
              onChange={e => updateEmail(e.target.value as EmailFrequency)}
              style={{ ...FIELD_STYLE, width: 'auto', minHeight: 38, fontSize: 12.5, fontWeight: 700 }}
            >
              <option value="daily">Daily digest</option>
              <option value="weekly">Weekly digest</option>
              <option value="off">Bell only (email off)</option>
            </select>
          </div>
        </div>

        {statusMsg && (
          <div
            role="status"
            style={{
              padding: '10px 14px',
              marginBottom: 14,
              borderRadius: 8,
              border: `1px solid ${C.orangeBorder}`,
              background: C.orangeTint,
              color: C.ink,
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            {statusMsg}
          </div>
        )}

        <form
          className="mn-rule-form"
          onSubmit={async e => {
            e.preventDefault()
            if (scope === 'player' && !who) {
              setStatusMsg('Search and select a player first.')
              return
            }
            await addRule(draft, 'user')
          }}
        >
          <div>
            <label style={LABEL_STYLE} htmlFor="mn-wr-who">Who</label>
            <select
              id="mn-wr-who"
              style={FIELD_STYLE}
              value={scope}
              onChange={e => {
                const s = e.target.value as WatchScope
                setScope(s)
                if (s !== 'player') {
                  setWho(null)
                  setQ('')
                  onClearPrefill()
                }
                if (!SIGNAL_BY_ID[signal].scopes.includes(s) || (!isPro && SIGNAL_BY_ID[signal].pro)) {
                  setSignal(firstFree(s))
                }
                setParam(null)
              }}
            >
              {(Object.keys(SCOPE_LABEL) as Exclude<WatchScope, 'player'>[]).map(k => (
                <option key={k} value={k}>
                  {SCOPE_LABEL[k]}
                </option>
              ))}
              <option value="player">One specific player...</option>
            </select>
          </div>

          <div>
            <label style={LABEL_STYLE} htmlFor="mn-wr-what">Signal</label>
            <select
              id="mn-wr-what"
              style={FIELD_STYLE}
              value={signal}
              onChange={e => {
                setSignal(e.target.value as WatchSignal)
                setParam(null)
                setPitch('')
              }}
            >
              {([
                ['pitcher', 'Pitchers'],
                ['hitter', 'Hitters'],
                ['both', 'Pitchers and hitters'],
              ] as const).map(([role, title]) => {
                const group = signalsHere.filter(x => x.role === role)
                return group.length === 0 ? null : (
                  <optgroup key={role} label={title}>
                    {group.map(x => (
                      <option key={x.id} value={x.id} disabled={x.pro && !isPro}>
                        {x.label}
                        {x.pro && !isPro ? ' (Pro)' : ''}
                      </option>
                    ))}
                  </optgroup>
                )
              })}
            </select>
          </div>

          <div>
            <label style={LABEL_STYLE} htmlFor="mn-wr-pitch">Pitch</label>
            <select
              id="mn-wr-pitch"
              style={FIELD_STYLE}
              value={def.pitchable ? pitch : ''}
              disabled={!def.pitchable}
              onChange={e => setPitch(e.target.value)}
            >
              <option value="">Any pitch</option>
              {PITCH_OPTIONS.map(p => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={LABEL_STYLE} htmlFor="mn-wr-by">Threshold</label>
            {def.param ? (
              <input
                id="mn-wr-by"
                type="number"
                inputMode="decimal"
                style={FIELD_STYLE}
                min={def.param.min}
                max={def.param.max}
                step={def.param.step}
                value={param ?? def.param.def}
                onChange={e => setParam(e.target.value === '' ? null : Number(e.target.value))}
              />
            ) : (
              <div style={{ ...FIELD_STYLE, display: 'flex', alignItems: 'center', background: C.soft, color: C.body }}>{def.by}</div>
            )}
          </div>

          <div>
            <label style={LABEL_STYLE} htmlFor="mn-wr-to">Delivery</label>
            <select id="mn-wr-to" style={FIELD_STYLE} value={delivery} onChange={e => setDelivery(e.target.value as WatchDelivery)}>
              <option value="bell_email">Bell and email</option>
              <option value="bell">Bell only</option>
            </select>
          </div>

          <button type="submit" disabled={busy || (def.pro && !isPro)} className="mn-btn pri" style={{ minHeight: 44 }}>
            Save alert rule
          </button>
        </form>

        {scope === 'player' && (
          <div style={{ marginTop: 12, position: 'relative', maxWidth: 460 }}>
            <label style={LABEL_STYLE} htmlFor="mn-wr-player">Player</label>
            {who ? (
              <div style={{ ...FIELD_STYLE, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <b>{who.name}</b>
                <button
                  type="button"
                  onClick={() => {
                    setWho(null)
                    setQ('')
                    onClearPrefill()
                  }}
                  style={{ background: 'none', border: 0, color: C.orangeText, fontWeight: 700, cursor: 'pointer', fontSize: 12.5 }}
                >
                  Change
                </button>
              </div>
            ) : (
              <>
                <input
                  id="mn-wr-player"
                  type="search"
                  value={q}
                  onChange={e => {
                    const v = e.target.value
                    setQ(v)
                    if (v.trim().length < 2) setHits([])
                  }}
                  placeholder="Type any MLB or MiLB player name..."
                  style={FIELD_STYLE}
                />
                {hits.length > 0 && (
                  <div className="mn-qtrack-dd">
                    {hits.map(h => (
                      <button
                        key={h.id}
                        type="button"
                        className="mn-qtrack-row"
                        style={{ width: '100%', background: '#FFFFFF', border: 0, cursor: 'pointer', textAlign: 'left', font: 'inherit' }}
                        onClick={() => {
                          setWho({ id: h.id, name: h.name, role: h.role })
                          setHits([])
                          setQ('')
                        }}
                      >
                        <span>
                          <b style={{ color: C.ink }}>{h.name}</b>{' '}
                          <span style={{ color: C.mute, fontSize: 12 }}>{h.pos}</span>
                        </span>
                        <span style={{ color: C.orangeText, fontWeight: 700, fontSize: 12 }}>Select</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <p style={{ margin: '10px 0 0', fontSize: 12.5, color: C.body }}>
          <b>Reads as:</b> {readsAs(draft)}
        </p>

        {/* One-click starter rules */}
        <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.line}` }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.blueText, marginBottom: 8 }}>
            Quick-add recommended monitors
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            {STARTER_RULES.map(st => {
              const sDef = SIGNAL_BY_ID[st.rule.signal]
              const locked = sDef.pro && !isPro
              const exists = hasStarter(st.rule)
              return (
                <div
                  key={st.id}
                  style={{
                    border: `1px solid ${C.line}`,
                    borderRadius: 8,
                    padding: '10px 12px',
                    background: C.soft,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>{st.title}</div>
                    <div style={{ fontSize: 12, color: C.mute, marginTop: 2 }}>{st.blurb}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || locked || exists}
                    onClick={() => addRule(st.rule, 'starter')}
                    className="mn-btn"
                    style={{ minHeight: 36, fontSize: 12, justifyContent: 'center', opacity: locked || exists ? 0.55 : 1 }}
                  >
                    {exists ? 'Active on desk' : locked ? 'Pro signal' : '+ Add monitor'}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 2. Fired Alerts Inbox + Active Rules side-by-side */}
      <div className="mn-two">
        <section id="alerts-inbox" className="mn-card" aria-label="Fired alerts inbox">
          <div className="mn-card-head">
            <div>
              <p className="mn-kick">Live alert inbox (14 days)</p>
              <h2>Fired alerts &amp; wire triggers ({inboxItems.length})</h2>
            </div>
            <div className="mn-seg" role="group" aria-label="Filter alert inbox">
              <button type="button" aria-pressed={inboxFilter === 'all'} onClick={() => setInboxFilter('all')}>
                All
              </button>
              <button type="button" aria-pressed={inboxFilter === 'pitch'} onClick={() => setInboxFilter('pitch')}>
                Pitch &amp; velo
              </button>
              <button type="button" aria-pressed={inboxFilter === 'roster'} onClick={() => setInboxFilter('roster')}>
                IL &amp; roster
              </button>
              <button type="button" aria-pressed={inboxFilter === 'process'} onClick={() => setInboxFilter('process')}>
                Process
              </button>
            </div>
          </div>

          {inboxItems.length === 0 ? (
            <div style={{ padding: '16px 14px', borderRadius: 8, border: `1px solid ${C.line}`, background: C.soft, fontSize: 13, color: C.body }}>
              No alerts fired for this filter in the last 14 days. Active Watch Rules evaluate automatically after every MLB game and transaction feed sync.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {inboxItems.slice(0, 14).map(item => {
                const body = (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                      <b style={{ fontSize: 13.5, color: item.urgent ? C.orangeText : C.ink }}>{item.title}</b>
                      {item.date && <span style={{ fontSize: 11.5, color: C.mute, flexShrink: 0 }}>{dateShort(item.date)}</span>}
                    </div>
                    <div style={{ fontSize: 12, color: C.body, marginTop: 2 }}>{item.detail}</div>
                  </>
                )
                return item.href ? (
                  <Link
                    key={item.id}
                    href={item.href}
                    style={{
                      display: 'block',
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: `1px solid ${item.urgent ? C.orangeBorder : C.line}`,
                      background: item.urgent ? C.orangeTint : '#FFFFFF',
                      textDecoration: 'none',
                    }}
                  >
                    {body}
                  </Link>
                ) : (
                  <div
                    key={item.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: `1px solid ${item.urgent ? C.orangeBorder : C.line}`,
                      background: item.urgent ? C.orangeTint : '#FFFFFF',
                    }}
                  >
                    {body}
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <section id="active-rules" className="mn-card" aria-label="Your active watch rules">
          <div className="mn-card-head">
            <div>
              <p className="mn-kick blu">Configured rules</p>
              <h2>Active monitors ({rules.filter(r => r.active).length} / {rules.length})</h2>
            </div>
            <Link href="/me/rules" className="mn-link" style={{ minHeight: 36 }}>
              Full rules page →
            </Link>
          </div>

          {loadingRules ? (
            <p className="mn-subtext">Loading your Watch Rules...</p>
          ) : rules.length === 0 ? (
            <p className="mn-subtext">
              No rules saved yet. Add a recommended monitor above or build a custom rule for any pitcher or hitter.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {rules.map(r => {
                const sent = ruleSentence(r)
                return (
                <div
                  key={r.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: `1px solid ${C.line}`,
                    background: r.active ? '#FFFFFF' : C.soft,
                    opacity: r.active ? 1 : 0.65,
                    display: 'grid',
                    gap: 6,
                  }}
                >
                  <div style={{ fontSize: 13.5, color: C.ink }}>
                    <b>{sent.who}:</b> {sent.what}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 12, color: C.mute }}>
                    <span>
                      {r.delivery === 'bell_email' ? 'Bell + email' : 'Bell only'} · Fired {r.firedLast30}x in 30d
                    </span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleRule(r)}
                        style={{ background: 'none', border: 0, color: r.active ? C.blueText : C.orangeText, fontWeight: 700, cursor: 'pointer', minHeight: 32, padding: '0 4px' }}
                      >
                        {r.active ? 'Pause' : 'Resume'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => removeRule(r.id)}
                        style={{ background: 'none', border: 0, color: C.mute, fontWeight: 600, cursor: 'pointer', minHeight: 32, padding: '0 4px' }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
