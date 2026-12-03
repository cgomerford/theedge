'use client'

import dynamic from 'next/dynamic'
import InstancesRow from '@/components/ask/AskInstances'
import { Fragment, useState } from 'react'
import type { Answer, LeadersAnswer, PlayerAnswer, Suggestion } from '@/lib/ask/execute'
import { GAME_TYPE_VALUES, GAME_TYPE_LABEL, BB_TYPE_VALUES, BB_TYPE_LABEL, RESULT_VALUES, RESULT_LABEL, LEVEL_VALUES, LEVEL_LABEL, PITCH_TYPES, isBattedBall, type AskSpec } from '@/lib/ask/spec'
import { SPLIT_FAMILIES, CURRENT_SEASON } from '@/lib/stats-query-catalog'

// The new "Ask the stats" page, step one: one box for a question in plain words, an answer, and a way to bring more stats into that answer.
//   1. The person types a phrase (or taps an example). POST /api/ask {question}: Claude reads it into a spec, the server answers it.
//   2. The answer shows "What we understood" as chips so the reading is never hidden, the numbers (headline tiles + a season table with the sample beside every number),
//      and "More stats": tapping one edits the spec and re-asks with POST /api/ask {spec} (no new reading, so it is instant and cheap).
//   2b. "Filters" (player's role, game type, seasons, situation, team or ballpark) edit the same spec the same way, so the person can change one thing
//      without retyping. They show for a failed answer too, because the fix is usually one filter.
//   3. A phrase that is ambiguous ("stats in Washington") answers the most likely reading and offers the others as "Did you mean". A phrase it cannot answer says why,
//      and gives one-click rewrites and a short "how to ask" guide, never a guess.
// All numbers come from the server; nothing is computed or invented here.

// Recharts is loaded only when someone opens the chart view, so the question box stays light.
const AskExpanded = dynamic(() => import('@/components/ask/AskExpanded'), { ssr: false })
const AskChart = dynamic(() => import('@/components/ask/AskChart'), { ssr: false, loading: () => <p style={{ color: '#8a8275', fontSize: 14 }}>Loading chart…</p> })

const INK = '#1A1A1A', ORANGE = '#FF5722', LINE = '#e7e2d8', MUTE = '#8a8275'
const EXAMPLES = [
  'Bryce Harper record at Nationals Park',
  'Bryce Harper vs Washington',
  'What are Bryce Harper’s stats in Washington',
  'Aaron Judge home runs in the World Series since 2022',
  'Gerrit Cole with runners in scoring position since 2022',
  'Shohei Ohtani OPS vs lefties in 2025',
]
const card: React.CSSProperties = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, padding: 18, minWidth: 0 }
const kicker: React.CSSProperties = { fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: ORANGE, margin: '0 0 8px' }
const chipStyle: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', border: `1px solid ${LINE}`, borderRadius: 6, background: '#fff', color: INK, fontSize: 13, fontWeight: 700, cursor: 'pointer', font: 'inherit' }

export default function AskBox({ isPro }: { isPro: boolean }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<Answer | null>(null)
  const [showAll, setShowAll] = useState(false)

  async function send(body: { question: string } | { spec: AskSpec }, echo?: string) {
    setBusy(true)
    if (echo) setText(echo)
    try {
      const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      setRes((await r.json()) as Answer)
    } catch {
      setRes({ ok: false, kind: 'unavailable', spec: {} as AskSpec, message: 'Could not reach the server. Check your connection and try again.', howToAsk: [], suggestions: [] })
    } finally { setBusy(false) }
  }
  const ask = (q: string) => { const t = q.trim(); if (t.length >= 2) { setShowAll(false); void send({ question: t }, t) } }
  const rerun = (spec: AskSpec) => { void send({ spec }) }
  const editStats = (stats: string[]) => { if (res) rerun({ ...res.spec, stats }) }
  const pickSuggestion = (s: Suggestion) => rerun(s.spec)
  const showFilters = !!res && (!!res.spec?.player || (res.ok && res.mode === 'leaders'))

  return (
    <div style={{ maxWidth: 1800, margin: '0 auto', padding: '28px 32px 80px' }}>
      <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: ORANGE }}>Ask the stats</div>
      <h1 style={{ margin: '4px 0 14px', fontSize: 'clamp(34px, 6vw, 56px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.02 }}>Ask about any player.</h1>

      <form onSubmit={e => { e.preventDefault(); ask(text) }} style={{ display: 'flex', gap: 10, maxWidth: 1000 }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Try: Bryce Harper vs Washington" aria-label="Your question" maxLength={400} autoFocus
          style={{ flex: 1, minWidth: 0, height: 52, padding: '0 16px', border: `1.5px solid ${INK}`, borderRadius: 6, background: '#fff', font: 'inherit', fontSize: 17 }} />
        <button type="submit" disabled={busy || text.trim().length < 2} style={{ height: 52, padding: '0 24px', border: 0, borderRadius: 6, background: INK, color: '#FAF8F3', fontWeight: 800, fontSize: 16, cursor: busy ? 'wait' : 'pointer', opacity: busy || text.trim().length < 2 ? 0.6 : 1 }}>
          {busy ? 'Asking…' : 'Ask'}
        </button>
      </form>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '12px 0 22px', maxWidth: 1000 }}>
        {!res && <span style={{ fontSize: 13, color: MUTE, alignSelf: 'center' }}>Examples:</span>}
        {EXAMPLES.slice(0, res ? 0 : EXAMPLES.length).map(e => <button key={e} type="button" onClick={() => ask(e)} style={chipStyle}>{e}</button>)}
      </div>

      {res && showFilters && <Filters spec={res.spec} busy={busy} onChange={rerun} />}
      {res && res.ok && res.mode === 'leaders' && <LeadersView res={res} editStats={editStats} busy={busy} askPlayer={name => rerun({ ...res.spec, player: name, order: null })} />}
      {res && res.ok && res.mode !== 'leaders' && <AnswerView isPro={isPro} res={res} showAll={showAll} setShowAll={setShowAll} editStats={editStats} pick={pickSuggestion} busy={busy} />}
      {res && !res.ok && (
        <section style={{ ...card, maxWidth: 1000 }} aria-live="polite">
          <p style={kicker}>{res.kind === 'unsupported' ? 'Not yet' : res.kind === 'nodata' ? 'No matching games' : res.kind === 'unavailable' ? 'Try again' : 'One more thing'}</p>
          <p style={{ margin: '0 0 12px', fontSize: 17, fontWeight: 700, lineHeight: 1.4 }}>{res.message}</p>
          {!!res.options?.length && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>{res.options.map(o => <button key={o.label} type="button" onClick={() => pickSuggestion(o)} style={chipStyle}>{o.label}</button>)}</div>}
          {!!res.suggestions.length && (<><p style={{ ...kicker, color: MUTE }}>Try instead</p><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>{res.suggestions.map(s => <button key={s.label} type="button" onClick={() => pickSuggestion(s)} style={chipStyle}>{s.label}</button>)}</div></>)}
          {!!res.howToAsk.length && (<><p style={{ ...kicker, color: MUTE }}>How to ask</p><ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: '#5b5347', lineHeight: 1.6 }}>{res.howToAsk.map(h => <li key={h}>{h}</li>)}</ul></>)}
        </section>
      )}
    </div>
  )
}

function AnswerView({ isPro, res, showAll, setShowAll, editStats, pick, busy }: { isPro: boolean; res: PlayerAnswer; showAll: boolean; setShowAll: (v: boolean) => void; editStats: (s: string[]) => void; pick: (s: Suggestion) => void; busy: boolean }) {
  const [view, setView] = useState<'table' | 'chart'>('table')
  const [expanded, setExpanded] = useState(false)
  const [openSeason, setOpenSeason] = useState<string | null>(null)
  const shown = res.columns.map(c => c.key)
  // The table as a CSV file, built from the same strings the page shows.
  const download = () => {
    const q = (v: string | null) => `"${(v ?? '').replace(/"/g, '""')}"`
    const lines = [['Season', ...res.columns.map(c => c.full), res.sampleLabel].map(q).join(','), ...[...res.rows, res.total].map(r => [r.label, ...r.values, r.sample == null ? '' : String(r.sample)].map(v => q(v)).join(','))]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
    a.download = `${res.subject.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-stats.csv`
    a.click(); URL.revokeObjectURL(a.href)
  }
  const more = showAll ? res.addable : res.addable.slice(0, 14)
  return (
    <div style={{ display: 'grid', gap: 14, maxWidth: 1200, opacity: busy ? 0.6 : 1 }} aria-live="polite">
      <section style={card}>
        <p style={kicker}>What we understood</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {res.chips.map(c => <span key={c.id + c.label} style={{ ...chipStyle, cursor: 'default', background: '#FAF8F3' }}>{c.label}</span>)}
        </div>
        {!!res.alternatives.length && (
          <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: MUTE }}>Did you mean:</span>
            {res.alternatives.map(a => <button key={a.label} type="button" onClick={() => pick(a)} style={chipStyle}>{a.label}</button>)}
          </div>
        )}
      </section>

      <section style={card}>
        <p style={kicker}>{res.subject.name} · {res.total.label === 'Total' ? 'all seasons shown' : res.total.label}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10, marginBottom: 6 }}>
          {res.columns.map((c, i) => (
            <div key={c.key} style={{ border: `1px solid ${LINE}`, borderRadius: 6, padding: '10px 12px', background: '#FAF8F3' }} title={c.full}>
              <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.01em', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>{res.total.values[i] ?? '—'}</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: MUTE, marginTop: 2 }}>{c.label}</div>
            </div>
          ))}
        </div>
        <p style={{ margin: '4px 0 12px', fontSize: 12, color: MUTE }}>Sample: {res.total.sample?.toLocaleString('en-US')} {res.sampleLabel}.{res.total.sample != null && res.total.sample < 100 ? ' Small sample, read with caution.' : ''}</p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '4px 0 12px', alignItems: 'center' }}>
          {(['table', 'chart'] as const).map(v => <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} style={{ ...chipStyle, background: view === v ? INK : '#fff', color: view === v ? '#FAF8F3' : INK }}>{v === 'table' ? 'Table' : 'Chart'}</button>)}
          <button type="button" onClick={() => setExpanded(true)} style={{ ...chipStyle, marginLeft: 'auto' }}>Expand</button>
          <button type="button" onClick={download} style={{ ...chipStyle, color: MUTE }}>Download CSV</button>
        </div>
        {view === 'chart' && <AskChart res={res} />}
        {view === 'table' && res.rows.length === 1 && (
          <div>
            <button type="button" onClick={() => setOpenSeason(openSeason ? null : res.rows[0].label)} aria-expanded={!!openSeason} style={chipStyle}>{openSeason ? '▾ Hide every instance' : `▸ Show every instance in ${res.rows[0].label}`}</button>
            {openSeason && <table style={{ width: '100%', borderCollapse: 'collapse' }}><tbody><InstancesRow spec={res.spec} playerId={res.subject.id} season={res.rows[0].label} colSpan={1} /></tbody></table>}
          </div>
        )}
        {view === 'table' && res.rows.length > 1 && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>
              <thead><tr style={{ borderBottom: `1px solid ${INK}`, color: MUTE, fontSize: 12 }}>
                <th style={{ textAlign: 'left', padding: '6px 8px 6px 0' }}>Season</th>
                {res.columns.map(c => (
                  <th key={c.key} style={{ textAlign: 'right', padding: 6 }}>
                    <span title={c.full}>{c.label}</span>{' '}
                    {shown.length > 1 && res.addable.length > 0 && <button type="button" onClick={() => editStats(shown.filter(k => k !== c.key))} aria-label={`Remove ${c.full}`} style={{ border: 0, background: 'none', color: MUTE, cursor: 'pointer', fontSize: 13, padding: 0 }}>×</button>}
                  </th>
                ))}
                <th style={{ textAlign: 'right', padding: '6px 0 6px 6px' }}>{res.sampleLabel}</th>
              </tr></thead>
              <tbody>
                {res.rows.map(r => (
                  <Fragment key={r.label}>
                  <tr style={{ borderTop: `1px solid ${LINE}` }}>
                    <td style={{ padding: '6px 8px 6px 0', fontWeight: 700 }}>
                      <button type="button" onClick={() => setOpenSeason(openSeason === r.label ? null : r.label)} aria-expanded={openSeason === r.label} title="Show every instance in this season" style={{ border: 0, background: 'none', font: 'inherit', fontWeight: 700, cursor: 'pointer', padding: 0, color: INK }}>{openSeason === r.label ? '▾' : '▸'} {r.label}</button>
                    </td>
                    {r.values.map((v, i) => <td key={i} style={{ textAlign: 'right', padding: 6 }}>{v ?? '—'}</td>)}
                    <td style={{ textAlign: 'right', padding: '6px 0 6px 6px', color: MUTE }}>{r.sample?.toLocaleString('en-US')}{r.sample != null && r.sample < 30 ? ' *' : ''}</td>
                  </tr>
                  {openSeason === r.label && <InstancesRow spec={res.spec} playerId={res.subject.id} season={r.label} colSpan={res.columns.length + 2} />}
                  </Fragment>
                ))}
                <tr style={{ borderTop: `2px solid ${INK}`, fontWeight: 800 }}>
                  <td style={{ padding: '8px 8px 6px 0' }}>{res.total.label}</td>
                  {res.total.values.map((v, i) => <td key={i} style={{ textAlign: 'right', padding: '8px 6px 6px' }}>{v ?? '—'}</td>)}
                  <td style={{ textAlign: 'right', padding: '8px 0 6px 6px' }}>{res.total.sample?.toLocaleString('en-US')}</td>
                </tr>
              </tbody>
            </table>
            <p style={{ margin: '6px 0 0', fontSize: 11, color: MUTE }}>Click a season to see every instance in it. * fewer than 30 {res.sampleLabel}. Rates are recalculated from the combined totals, not averaged across seasons.</p>
          </div>
        )}
      </section>

      {res.addable.length > 0 && <section style={card}>
        <p style={kicker}>More stats</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {more.map(m => <button key={m.key} type="button" title={m.full} onClick={() => editStats([...shown, m.key])} style={chipStyle}>+ {m.label}</button>)}
          {res.addable.length > 14 && <button type="button" onClick={() => setShowAll(!showAll)} style={{ ...chipStyle, color: MUTE }}>{showAll ? 'Fewer' : `All ${res.addable.length} stats`}</button>}
        </div>
      </section>}

      {expanded && <AskExpanded res={res} isPro={isPro} onClose={() => setExpanded(false)} />}
      {!!res.notes.length && <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: MUTE, lineHeight: 1.6 }}>{res.notes.map(n => <li key={n}>{n}</li>)}<li>Source: MLB Stats API.</li></ul>}
    </div>
  )
}

const fieldStyle: React.CSSProperties = { height: 38, padding: '0 8px', border: `1px solid ${LINE}`, borderRadius: 6, background: '#fff', font: 'inherit', fontSize: 14, fontWeight: 700, color: INK, width: '100%', minWidth: 0, boxSizing: 'border-box' }
const labelStyle: React.CSSProperties = { display: 'grid', gap: 4, fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: MUTE, minWidth: 0 }
const groupHead: React.CSSProperties = { fontSize: 12, fontWeight: 800, color: INK, margin: '14px 0 8px', paddingTop: 12, borderTop: `1px solid ${LINE}` }
const gridStyle: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12, alignItems: 'end' }
const YEARS = Array.from({ length: CURRENT_SEASON - 1900 }, (_, i) => CURRENT_SEASON - i)
const cap = (t: string) => t[0].toUpperCase() + t.slice(1)

// The filters under the question box, in four groups (who and when, the situation, the ball in play, the pitch). Each one edits a copy of the spec and re-runs it
// (no new reading). Free-text boxes (team or ballpark, opposing player) and number boxes apply when the person leaves the field or presses Enter, so typing does not
// fire a request per letter. The ball-in-play group is answered from our pitch table (2022 on), which has no team, ballpark or game type: the note says so.
function Filters({ spec, busy, onChange }: { spec: AskSpec; busy: boolean; onChange: (s: AskSpec) => void }) {
  const set = (patch: Partial<AskSpec>) => onChange({ ...spec, ...patch, clarify: null })
  const num = (v: string) => (v === '' ? null : Number(v))
  const sel = (v: string) => v || null
  // the three text boxes are uncontrolled (defaultValue + a key that changes when the spec does), so no state has to be copied from the spec in an effect
  const applyPlace = (v: string) => { const t = v.trim(); if (t !== (spec.place ?? '')) set(t ? { place: t, relation: spec.relation ?? 'vs' } : { place: null, relation: null }) }
  const applyWho = (v: string) => { const t = v.trim(); if (t !== (spec.player ?? '')) set({ player: t || null }) }
  const applyOpp = (v: string) => { const t = v.trim(); if (t !== (spec.opponent ?? '')) set({ opponent: t || null }) }
  const numInput = (label: string, key: 'ev_min' | 'ev_max' | 'la_min' | 'la_max' | 'velo_min' | 'velo_max' | 'inning_from' | 'inning_to' | 'balls' | 'strikes' | 'outs', min: number, max: number) => (
    <label style={labelStyle}>{label}
      <input style={fieldStyle} type="number" min={min} max={max} defaultValue={spec[key] ?? ''} key={`${key}${spec[key]}`} placeholder="Any"
        onBlur={e => { const v = num(e.target.value); if (v !== spec[key]) set({ [key]: v, stats: [] } as Partial<AskSpec>) }}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
    </label>
  )
  const dateInput = (label: string, key: 'date_from' | 'date_to') => (
    <label style={labelStyle}>{label}
      <input style={fieldStyle} type="date" value={spec[key] ?? ''} onChange={e => set({ [key]: sel(e.target.value), stats: [] } as Partial<AskSpec>)} />
    </label>
  )
  const rel = spec.relation ?? 'vs'
  const ballInPlay = isBattedBall(spec)
  return (
    <section style={{ ...card, maxWidth: 1200, marginBottom: 14, opacity: busy ? 0.6 : 1 }}>
      <p style={kicker}>Filters</p>
      <div style={gridStyle}>
        <label style={labelStyle}>Player (leave empty to rank everyone)
          <input defaultValue={spec.player ?? ''} key={`who${spec.player}`} onBlur={e => applyWho(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyWho(e.currentTarget.value) } }} placeholder="Bryce Harper" aria-label="Player" style={{ ...fieldStyle, fontWeight: 600 }} />
        </label>
        <label style={labelStyle}>Stats of
          <select style={fieldStyle} value={spec.role ?? ''} onChange={e => set({ role: sel(e.target.value) as AskSpec['role'], stats: [] })}>
            <option value="">His main role</option><option value="hitting">Hitting</option><option value="pitching">Pitching</option>
          </select>
        </label>
        <label style={labelStyle}>Level
          <select style={fieldStyle} value={spec.level ?? ''} onChange={e => set({ level: sel(e.target.value) as AskSpec['level'] })}>
            <option value="">Majors</option>{LEVEL_VALUES.map(l => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
          </select>
        </label>
        <label style={labelStyle}>From season
          <select style={fieldStyle} value={spec.from_season ?? ''} onChange={e => set({ from_season: num(e.target.value) })}>
            <option value="">Career</option>{YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <label style={labelStyle}>To season
          <select style={fieldStyle} value={spec.to_season ?? ''} onChange={e => set({ to_season: num(e.target.value) })}>
            <option value="">Latest</option>{YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        {dateInput('Game date from', 'date_from')}
        {dateInput('Game date to', 'date_to')}
        <label style={labelStyle}>Games
          <select style={fieldStyle} value={spec.game_type ?? ''} onChange={e => set({ game_type: sel(e.target.value) as AskSpec['game_type'] })}>
            <option value="">All games</option>{GAME_TYPE_VALUES.map(g => <option key={g} value={g}>{cap(GAME_TYPE_LABEL[g])}</option>)}
          </select>
        </label>
      </div>

      <p style={groupHead}>Who and where</p>
      <div style={gridStyle}>
        <label style={labelStyle}>Team or ballpark
          <span style={{ display: 'flex', gap: 6, minWidth: 0 }}>
            <select style={{ ...fieldStyle, width: 'auto', flex: '0 0 auto' }} value={rel} onChange={e => set({ relation: e.target.value as AskSpec['relation'] })} aria-label="How the team or ballpark relates">
              <option value="vs">Against</option><option value="at">At</option><option value="with">With</option>{rel === 'in' && <option value="in">In (any)</option>}
            </select>
            <input defaultValue={spec.place ?? ''} key={`place${spec.place}`} onBlur={e => applyPlace(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyPlace(e.currentTarget.value) } }}
              placeholder="Nationals, Coors Field" aria-label="Team or ballpark" style={{ ...fieldStyle, flex: 1, fontWeight: 600 }} />
          </span>
        </label>
        <label style={labelStyle}>{spec.role === 'pitching' ? 'Facing this batter' : 'Facing this pitcher'}
          <input defaultValue={spec.opponent ?? ''} key={`opp${spec.opponent}`} onBlur={e => applyOpp(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyOpp(e.currentTarget.value) } }}
            placeholder="Player name" aria-label="Opposing player" style={{ ...fieldStyle, fontWeight: 600 }} />
        </label>
      </div>

      <p style={groupHead}>Situation</p>
      <div style={gridStyle}>
        <label style={labelStyle}>Situation (runners, outs, count, inning, handedness, month)
          <select style={fieldStyle} value={spec.situation ?? ''} onChange={e => set({ situation: sel(e.target.value) })}>
            <option value="">Any situation</option>
            {SPLIT_FAMILIES.map(f => <optgroup key={f.key} label={f.label}>{f.splits.map(sp => <option key={sp.code} value={sp.code}>{sp.label}</option>)}</optgroup>)}
          </select>
        </label>
      </div>

      <p style={groupHead}>Ball in play and pitch detail (from our pitch data, 2022 on)</p>
      <div style={gridStyle}>
        {numInput('Exit velocity from (mph)', 'ev_min', 40, 125)}
        {numInput('Exit velocity to (mph)', 'ev_max', 40, 125)}
        {numInput('Launch angle from (°)', 'la_min', -90, 90)}
        {numInput('Launch angle to (°)', 'la_max', -90, 90)}
        <label style={labelStyle}>Batted ball
          <select style={fieldStyle} value={spec.bb_type ?? ''} onChange={e => set({ bb_type: sel(e.target.value) as AskSpec['bb_type'], stats: [] })}>
            <option value="">Any</option>{BB_TYPE_VALUES.map(b => <option key={b} value={b}>{cap(BB_TYPE_LABEL[b])}</option>)}
          </select>
        </label>
        <label style={labelStyle}>Result of the ball
          <select style={fieldStyle} value={spec.result ?? ''} onChange={e => set({ result: sel(e.target.value) as AskSpec['result'], stats: [] })}>
            <option value="">Any</option>{RESULT_VALUES.map(b => <option key={b} value={b}>{cap(RESULT_LABEL[b])}</option>)}
          </select>
        </label>
        <label style={labelStyle}>Pitch type
          <select style={fieldStyle} value={spec.pitch_type ?? ''} onChange={e => set({ pitch_type: sel(e.target.value), stats: [] })}>
            <option value="">Any</option>{Object.entries(PITCH_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {numInput('Pitch velocity from (mph)', 'velo_min', 40, 110)}
        {numInput('Pitch velocity to (mph)', 'velo_max', 40, 110)}
        <label style={labelStyle}>Pitch location
          <select style={fieldStyle} value={spec.zone ?? ''} onChange={e => set({ zone: sel(e.target.value), stats: [] })}>
            <option value="">Anywhere</option><option value="in_zone">In the strike zone</option><option value="out_zone">Out of the zone</option><option value="heart">Heart of the zone</option>
            <optgroup label="Strike zone cell (catcher’s view)">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map(z => <option key={z} value={String(z)}>Zone {z}{z === 1 ? ' (top left)' : z === 3 ? ' (top right)' : z === 7 ? ' (bottom left)' : z === 9 ? ' (bottom right)' : ''}</option>)}</optgroup>
            <optgroup label="Outside the zone"><option value="11">Zone 11 (up and left)</option><option value="12">Zone 12 (up and right)</option><option value="13">Zone 13 (down and left)</option><option value="14">Zone 14 (down and right)</option></optgroup>
          </select>
        </label>
        {numInput('Inning from', 'inning_from', 1, 20)}
        {numInput('Inning to', 'inning_to', 1, 20)}
        {numInput('Balls in the count', 'balls', 0, 3)}
        {numInput('Strikes in the count', 'strikes', 0, 2)}
        {numInput('Outs', 'outs', 0, 2)}
        <label style={labelStyle}>Batter side
          <select style={fieldStyle} value={spec.stand ?? ''} onChange={e => set({ stand: sel(e.target.value) as AskSpec['stand'], stats: [] })}><option value="">Either</option><option value="L">Left</option><option value="R">Right</option></select>
        </label>
        <label style={labelStyle}>Pitcher hand
          <select style={fieldStyle} value={spec.p_throws ?? ''} onChange={e => set({ p_throws: sel(e.target.value) as AskSpec['p_throws'], stats: [] })}><option value="">Either</option><option value="L">Left</option><option value="R">Right</option></select>
        </label>
      </div>
      {ballInPlay && <p style={{ margin: '12px 0 0', fontSize: 12.5, color: MUTE }}>Ball-in-play questions cannot be combined with a team, ballpark or game type yet: our pitch table does not record them.</p>}
    </section>
  )
}

// A league-wide ranking: one row per player, best first, with the sample beside each. A bar behind the first stat shows how the leaders compare. Clicking a name asks the same
// question about that player alone ("Aaron Judge in the World Series since 2022"). More stats adds a column, the same way as on a player answer.
function LeadersView({ res, editStats, busy, askPlayer }: { res: LeadersAnswer; editStats: (s: string[]) => void; busy: boolean; askPlayer: (name: string) => void }) {
  const shown = res.columns.map(c => c.key)
  const [showAll, setShowAll] = useState(false)
  const more = showAll ? res.addable : res.addable.slice(0, 14)
  const nums = res.rows.map(r => parseFloat((r.values[0] ?? '').replace(/,/g, ''))).map(v => (Number.isFinite(v) ? v : 0))
  const top = Math.max(...nums.map(Math.abs), 0.0001)
  return (
    <div style={{ display: 'grid', gap: 14, maxWidth: 1200, opacity: busy ? 0.6 : 1 }} aria-live="polite">
      <section style={card}>
        <p style={kicker}>What we understood</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{res.chips.map(c => <span key={c.id + c.label} style={{ ...chipStyle, cursor: 'default', background: '#FAF8F3' }}>{c.label}</span>)}</div>
      </section>
      <section style={card}>
        <p style={kicker}>Leaders · top {res.rows.length}</p>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>
            <thead><tr style={{ borderBottom: `1px solid ${INK}`, color: MUTE, fontSize: 12 }}>
              <th style={{ textAlign: 'right', padding: 6, width: 32 }}>#</th><th style={{ textAlign: 'left', padding: 6 }}>Player</th>
              {res.columns.map(c => <th key={c.key} style={{ textAlign: 'right', padding: 6 }} title={c.full}>{c.label}{' '}{shown.length > 1 && <button type="button" onClick={() => editStats(shown.filter(k => k !== c.key))} aria-label={`Remove ${c.full}`} style={{ border: 0, background: 'none', color: MUTE, cursor: 'pointer', fontSize: 13, padding: 0 }}>×</button>}</th>)}
              <th style={{ textAlign: 'right', padding: '6px 0 6px 6px' }}>{res.sampleLabel}</th>
            </tr></thead>
            <tbody>{res.rows.map((r, i) => (
              <tr key={r.playerId} style={{ borderTop: `1px solid ${LINE}` }}>
                <td style={{ textAlign: 'right', padding: 6, color: MUTE }}>{i + 1}</td>
                <td style={{ padding: 6, fontWeight: 700 }}><button type="button" onClick={() => askPlayer(r.label)} title={`Ask about ${r.label}`} style={{ border: 0, background: 'none', font: 'inherit', fontWeight: 700, cursor: 'pointer', padding: 0, color: INK, textDecoration: 'underline', textDecorationColor: LINE, textUnderlineOffset: 3 }}>{r.label}</button></td>
                {r.values.map((v, j) => (
                  <td key={j} style={{ textAlign: 'right', padding: 6, position: 'relative', fontWeight: j === 0 ? 800 : 500 }}>
                    {j === 0 && <span aria-hidden style={{ position: 'absolute', right: 0, top: 4, bottom: 4, width: `${Math.max(2, Math.round((Math.abs(nums[i]) / top) * 100))}%`, background: 'rgba(255,87,34,.14)', borderRadius: 3 }} />}
                    <span style={{ position: 'relative' }}>{v ?? '—'}</span>
                  </td>
                ))}
                <td style={{ textAlign: 'right', padding: '6px 0 6px 6px', color: MUTE }}>{r.sample?.toLocaleString('en-US')}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p style={{ margin: '6px 0 0', fontSize: 11, color: MUTE }}>Click a name to see that player on his own.</p>
      </section>
      {res.addable.length > 0 && <section style={card}>
        <p style={kicker}>More stats</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {more.map(m => <button key={m.key} type="button" title={m.full} onClick={() => editStats([...shown, m.key])} style={chipStyle}>+ {m.label}</button>)}
          {res.addable.length > 14 && <button type="button" onClick={() => setShowAll(!showAll)} style={{ ...chipStyle, color: MUTE }}>{showAll ? 'Fewer' : `All ${res.addable.length} stats`}</button>}
        </div>
      </section>}
      {!!res.notes.length && <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: MUTE, lineHeight: 1.6 }}>{res.notes.map(n => <li key={n}>{n}</li>)}</ul>}
    </div>
  )
}
