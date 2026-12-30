'use client'

// src/components/me/nerve/MeTradeSimulator.tsx
//
// Interactive GM Trade & Swap Simulator inside My x9Lab V2:
// Select 1-3 players departing vs 1-3 players arriving to compute live Before vs After
// 6-Pillar Franchise Skill Bars, Squad OVR delta, and a transparent "Show math" table
// of every player's exact MLB percentile inputs and PA/BF samples. Saves directly to
// your Cloud SQL Analysis Notebook in one click.
import { useMemo, useState } from 'react'
import { Headshot } from '@/components/home/Logo'
import { C, SANS } from '@/components/team/ui'
import { labPath } from '@/lib/player-slug'
import { createAnalysisNote } from '@/lib/me-notes-api.server-fetch-allowed'
import type { SquadMember } from '@/lib/gm/cockpit'
import type { FollowedPlayer } from '@/lib/follows/me-data'

const PILLARS: { key: string; label: string; role: 'batter' | 'pitcher'; matchKeys: string[] }[] = [
  { key: 'hit_res', label: 'Hitting results', role: 'batter', matchKeys: ['xwoba', 'xba', 'xslg'] },
  { key: 'power', label: 'Power & barrels', role: 'batter', matchKeys: ['brl_percent', 'exit_velocity', 'hard_hit_percent', 'max_ev'] },
  { key: 'disc', label: 'Plate discipline', role: 'batter', matchKeys: ['bb_percent', 'chase_percent', 'k_percent', 'whiff_percent'] },
  { key: 'run_prev', label: 'Run prevention', role: 'pitcher', matchKeys: ['xera', 'xwoba', 'xba', 'xslg'] },
  { key: 'k_stuff', label: 'Whiffs & strikeout', role: 'pitcher', matchKeys: ['k_percent', 'whiff_percent', 'chase_percent'] },
  { key: 'velo_stuff', label: 'Velocity & spin', role: 'pitcher', matchKeys: ['fb_velocity', 'fb_spin', 'curve_spin'] },
]

function computePillars(list: SquadMember[]) {
  return PILLARS.map(pillar => {
    const vals: number[] = []
    for (const m of list) {
      if ((pillar.role === 'pitcher') !== m.isPitcher) continue
      const hits = m.pct.filter(r => pillar.matchKeys.includes(r.key)).map(r => r.pct)
      if (hits.length > 0) vals.push(hits.reduce((a, b) => a + b, 0) / hits.length)
    }
    return {
      key: pillar.key,
      label: pillar.label,
      avg: vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null,
      n: vals.length,
    }
  })
}

function avgRating(list: SquadMember[]): number | null {
  const vals = list
    .map(m => m.rating ?? (m.pct.length > 0 ? Math.round(m.pct.reduce((a, r) => a + r.pct, 0) / m.pct.length) : null))
    .filter((v): v is number => v != null)
  if (vals.length === 0) return null
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)
}

export default function MeTradeSimulator({
  members,
  players,
}: {
  members: SquadMember[]
  players: FollowedPlayer[]
}) {
  const [outIds, setOutIds] = useState<number[]>(members[0] ? [members[0].id] : [])
  const [inIds, setInIds] = useState<number[]>(members[1] ? [members[1].id] : [])
  const [showMath, setShowMath] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)

  const playerById = useMemo(() => new Map(players.map(p => [p.id, p])), [players])

  const toggleSide = (side: 'out' | 'in', id: number) => {
    setSavedMsg(null)
    if (side === 'out') {
      setInIds(prev => prev.filter(x => x !== id))
      setOutIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : prev.length >= 3 ? [...prev.slice(1), id] : [...prev, id]))
    } else {
      setOutIds(prev => prev.filter(x => x !== id))
      setInIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : prev.length >= 3 ? [...prev.slice(1), id] : [...prev, id]))
    }
  }

  const outMembers = useMemo(() => outIds.map(id => members.find(m => m.id === id)).filter((m): m is SquadMember => Boolean(m)), [outIds, members])
  const inMembers = useMemo(() => inIds.map(id => members.find(m => m.id === id)).filter((m): m is SquadMember => Boolean(m)), [inIds, members])

  const beforePillars = useMemo(() => computePillars(outMembers), [outMembers])
  const afterPillars = useMemo(() => computePillars(inMembers), [inMembers])

  const outAvg = useMemo(() => avgRating(outMembers), [outMembers])
  const inAvg = useMemo(() => avgRating(inMembers), [inMembers])
  const netDelta = outAvg != null && inAvg != null ? inAvg - outAvg : null

  const saveTradeNote = async () => {
    if (outMembers.length === 0 || inMembers.length === 0) return
    setSaving(true)
    setSavedMsg(null)
    const headline = `GM Swap: ${outMembers.map(m => m.name).join(' + ')} for ${inMembers.map(m => m.name).join(' + ')}`
    const bodyLines = [
      `Side A (${outAvg != null ? `${outAvg}th avg` : 'unrated'}): ${outMembers.map(m => `${m.name} (${m.tiles.slice(0, 2).map(t => `${t.l} ${t.v}`).join(', ')})`).join('; ')}`,
      `Side B (${inAvg != null ? `${inAvg}th avg` : 'unrated'}): ${inMembers.map(m => `${m.name} (${m.tiles.slice(0, 2).map(t => `${t.l} ${t.v}`).join(', ')})`).join('; ')}`,
      netDelta != null ? `Net Statcast skill delta (Side B vs Side A): ${netDelta >= 0 ? '+' : '−'}${Math.abs(netDelta)} percentile pts` : 'Sample note: one or more players still building MLB percentile samples.',
    ]
    const allInvolved = [...outMembers, ...inMembers]
    const res = await createAnalysisNote({
      title: headline.slice(0, 140),
      body: bodyLines.join('\n'),
      playerName: inMembers[0].name,
      playerId: inMembers[0].id,
      quotes: allInvolved.slice(0, 6).map(m => ({
        kind: 'x9lab' as const,
        label: `${m.name} · ${m.isPitcher ? 'Pitching Lab' : 'Batting Lab'}`,
        sub: 'x9Lab · GM Trade Simulator',
        href: m.isPitcher ? labPath('pitching', m.id, m.name) : labPath('batting', m.id, m.name),
        playerId: m.id,
      })),
    })
    setSavedMsg(res.note ? 'Saved trade breakdown to Analysis Notebook.' : res.error ?? 'Could not save right now.')
    setSaving(false)
  }

  return (
    <section id="trade-sim" className="mn-card" aria-label="GM Trade and Swap Simulator">
      <div className="mn-card-head">
        <div>
          <p className="mn-kick">GM trade &amp; swap simulator</p>
          <h2>Evaluate a roster swap before you move</h2>
          <p className="mn-subtext">
            Weigh up to 3 players on Side A against up to 3 players on Side B across all 6 MLB Statcast skill pillars with full sample transparency.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <button type="button" className="mn-btn" style={{ minHeight: 38, fontSize: 12 }} onClick={() => setShowMath(v => !v)}>
            {showMath ? 'Hide math ▴' : 'Show math ▾'}
          </button>
          <button
            type="button"
            disabled={saving || outMembers.length === 0 || inMembers.length === 0}
            onClick={saveTradeNote}
            className="mn-btn pri"
            style={{ minHeight: 38, fontSize: 12 }}
          >
            {saving ? 'Saving…' : 'Save to notebook'}
          </button>
        </div>
      </div>

      {savedMsg && <div style={{ fontSize: 12.5, fontWeight: 700, color: C.goodText, marginBottom: 10 }}>{savedMsg}</div>}

      {members.length < 2 ? (
        <p className="mn-subtext">Follow at least two players to test side-by-side roster swaps and skill pillar deltas here.</p>
      ) : (
        <div style={{ display: 'grid', gap: 16 }}>
          {/* Side A vs Side B Picker */}
          <div className="mn-two-eq">
            {/* Side A */}
            <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 12, background: C.cream }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                <b style={{ fontSize: 14, color: C.ink }}>Side A · Departing ({outMembers.length}/3)</b>
                <span style={{ fontSize: 13, fontWeight: 800, color: C.body }}>{outAvg != null ? `${outAvg}th avg` : 'Pending'}</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {members.map(m => {
                  const on = outIds.includes(m.id)
                  return (
                    <button
                      key={`a-${m.id}`}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleSide('out', m.id)}
                      style={{
                        minHeight: 36,
                        padding: '0 9px',
                        borderRadius: 5,
                        border: `1px solid ${on ? C.ink : C.lineStrong}`,
                        background: on ? C.ink : C.card,
                        color: on ? '#FFFFFF' : C.ink,
                        fontFamily: SANS,
                        fontSize: 12,
                        fontWeight: on ? 800 : 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Headshot id={m.id} name={m.name} size={20} />
                      <span>{m.name.split(' ').slice(-1)[0]}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Side B */}
            <div style={{ border: `1px solid ${C.orangeBorder}`, borderRadius: 6, padding: 12, background: C.orangeTint }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                <b style={{ fontSize: 14, color: C.ink }}>Side B · Arriving ({inMembers.length}/3)</b>
                <span style={{ fontSize: 13, fontWeight: 800, color: C.orangeText }}>{inAvg != null ? `${inAvg}th avg` : 'Pending'}</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {members.map(m => {
                  const on = inIds.includes(m.id)
                  return (
                    <button
                      key={`b-${m.id}`}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleSide('in', m.id)}
                      style={{
                        minHeight: 36,
                        padding: '0 9px',
                        borderRadius: 5,
                        border: `1px solid ${on ? C.orange : C.lineStrong}`,
                        background: on ? C.orange : C.card,
                        color: on ? '#FFFFFF' : C.ink,
                        fontFamily: SANS,
                        fontSize: 12,
                        fontWeight: on ? 800 : 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Headshot id={m.id} name={m.name} size={20} />
                      <span>{m.name.split(' ').slice(-1)[0]}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* 6-Pillar Delta Comparison Strip */}
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 14, background: C.card }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <b style={{ fontSize: 14.5, color: C.ink }}>6-Pillar Skill Delta (Side B vs Side A)</b>
              <span style={{ fontSize: 14, fontWeight: 800, color: netDelta == null ? C.mute : netDelta >= 0 ? C.goodText : C.blueText }}>
                {netDelta == null
                  ? 'Select qualified MLB players on both sides'
                  : `Net skill shift: ${netDelta >= 0 ? '+' : '−'}${Math.abs(netDelta)} pct pts`}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
              {PILLARS.map((pl, idx) => {
                const a = beforePillars[idx]?.avg
                const b = afterPillars[idx]?.avg
                const diff = a != null && b != null ? b - a : null
                return (
                  <div key={pl.key} style={{ display: 'grid', gap: 5 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span style={{ fontWeight: 700, color: C.body }}>{pl.label}</span>
                      <b style={{ color: diff == null ? C.faint : diff > 0 ? C.goodText : diff < 0 ? C.blueText : C.mute }}>
                        {diff != null ? `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(diff)}` : '–'}
                      </b>
                    </div>
                    <div style={{ display: 'grid', gap: 3 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '16px minmax(0,1fr) 26px', gap: 6, alignItems: 'center', fontSize: 11 }}>
                        <span style={{ color: C.mute, fontWeight: 700 }}>A</span>
                        <span style={{ height: 6, borderRadius: 3, background: C.sand, overflow: 'hidden' }}>
                          {a != null && <span style={{ display: 'block', height: '100%', width: `${a}%`, background: C.ink }} />}
                        </span>
                        <span style={{ textAlign: 'right', color: C.ink, fontWeight: 700 }}>{a ?? '–'}</span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '16px minmax(0,1fr) 26px', gap: 6, alignItems: 'center', fontSize: 11 }}>
                        <span style={{ color: C.orangeText, fontWeight: 800 }}>B</span>
                        <span style={{ height: 6, borderRadius: 3, background: C.sand, overflow: 'hidden' }}>
                          {b != null && <span style={{ display: 'block', height: '100%', width: `${b}%`, background: C.orange }} />}
                        </span>
                        <span style={{ textAlign: 'right', color: C.orangeText, fontWeight: 800 }}>{b ?? '–'}</span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Transparent Show Math Table */}
          {showMath && (
            <div className="mn-tw" style={{ border: `1px solid ${C.lineStrong}`, borderRadius: 6, padding: 12, background: C.cream }}>
              <table className="mn-tbl">
                <thead>
                  <tr>
                    <th>Player</th>
                    <th style={{ textAlign: 'left' }}>Side</th>
                    <th>Skill avg</th>
                    <th>Sample</th>
                    <th style={{ textAlign: 'left' }}>Top verified percentiles</th>
                  </tr>
                </thead>
                <tbody>
                  {[...outMembers.map(m => ({ m, side: 'A (Out)' })), ...inMembers.map(m => ({ m, side: 'B (In)' }))].map(({ m, side }) => {
                    const p = playerById.get(m.id)
                    return (
                      <tr key={`${side}-${m.id}`}>
                        <td>
                          <b>{m.name}</b>
                        </td>
                        <td style={{ textAlign: 'left', fontWeight: 800, color: side.startsWith('B') ? C.orangeText : C.ink }}>{side}</td>
                        <td style={{ fontWeight: 800 }}>{m.rating ?? '–'}</td>
                        <td style={{ color: C.mute }}>{p?.seasonN ?? 0} {m.isPitcher ? 'BF' : 'PA'}</td>
                        <td style={{ textAlign: 'left', fontSize: 12, color: C.body }}>
                          {m.pct.slice(0, 3).map(r => `${r.label} ${r.pct}`).join(' · ') || 'Below MLB sample minimum'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
