'use client'

// src/components/player-page/PlayerPitchShape.tsx
//
// The "Pitch shape" section of a pitcher's profile, for every level we hold: per level and season, each pitch he throws with its average speed, ride, run and arm angle. For a pitch thrown below MLB it
// names the MLB pitchers whose shape of the same pitch is closest and how far apart they are (ride, run, speed), so a minor leaguer's pitch reads as "shaped like Gausman's four-seam". Where we hold no
// shape for a level, or for him at all, it says so: nothing is estimated in its place. Shape only: it does not compare results across levels, because the hitters differ.
// Data: /api/mlb/pitch-shape/pitcher-levels (stored shape per level) and /api/mlb/pitch-shape/similar-mlb (the MLB board). Free viewers see four-seam and sweeper; the rest are counted as Pro.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { C } from '@/components/team/ui'
import BaseTrot from '@/components/BaseTrot'
import { LEVEL_LABEL, type Level } from '@/lib/milb-shape/levels'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import type { Repertoire } from '@/lib/pitch-shape/data'
import { log } from '@/lib/log'
import PlayerPhoto from '@/components/pitch-shape/PlayerPhoto'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import { TeamBadge } from '@/components/front-office/pitching/Avatar'
import { MLB_TEAMS } from '@/lib/teams'

type LevelRep = { level: Level; season: number | null; repertoire: Repertoire | null }
type Match = { pitcherId: number; name: string; teamAbbr: string; pitches: number; dIvb: number; dHb: number; dVelo: number; dSlot: number | null }
const signed = (v: number, u: string) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}${u}`
const cache = new Map<string, Match[] | null>()

function Similar({ type, hand, hb, ivb, velo, slot, exclude, limit = 3 }: { type: string; hand: 'R' | 'L'; hb: number; ivb: number; velo: number; slot: number | null; exclude?: number; limit?: number }) {
  const key = `${type}|${hand}|${hb.toFixed(1)}|${ivb.toFixed(1)}|${velo.toFixed(1)}|${slot?.toFixed(0) ?? ''}|${exclude ?? ''}`
  const [m, setM] = useState<Match[] | null | undefined>(cache.has(key) ? cache.get(key) : undefined)
  useEffect(() => {
    if (cache.has(key)) return
    let live = true
    fetch(`/api/mlb/pitch-shape/similar-mlb?type=${type}&hand=${hand}&hb=${hb}&ivb=${ivb}&velo=${velo}${slot != null ? `&slot=${slot}` : ''}${exclude ? `&exclude=${exclude}` : ''}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((j: { matches: Match[] }) => { cache.set(key, j.matches); if (live) setM(j.matches) })
      .catch(e => { log.error('PlayerPitchShape', 'similar-mlb failed', e instanceof Error ? e.message : String(e)); cache.set(key, null); if (live) setM(null) })
    return () => { live = false }
  }, [key, type, hand, hb, ivb, velo, slot])
  if (m === undefined) return <span style={{ color: C.mute }}>Finding MLB pitchers with a similar shape…</span>
  if (!m || m.length === 0) return <span style={{ color: C.mute }}>No MLB pitcher list is available for this pitch yet, so no comparison is shown.</span>
  return (
    <span>
      {m.slice(0, limit).map((x, i) => (
        <span key={x.pitcherId}>{i ? ' · ' : ''}<Link href={`/mlb/lab/pitch-shape?pitch=${type}&hand=${hand}&pitcher=${x.pitcherId}`} style={{ color: C.ink, fontWeight: 800 }}>{x.name}</Link> <span style={{ color: C.mute }}>({x.teamAbbr}; {signed(x.dIvb, ' ride')}, {signed(x.dHb, ' run')}, {signed(x.dVelo, ' mph')})</span></span>
      ))}
    </span>
  )
}

export default function PlayerPitchShape({ playerId, name, levelName }: { playerId: number; name: string; levelName: string }) {
  const [levels, setLevels] = useState<LevelRep[] | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    fetch(`/api/mlb/pitch-shape/pitcher-levels?id=${playerId}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((j: { levels: LevelRep[] }) => { if (live) setLevels(j.levels) })
      .catch(e => { log.error('PlayerPitchShape', 'pitcher-levels failed', e instanceof Error ? e.message : String(e)); if (live) setLevels(null) })
    return () => { live = false }
  }, [playerId])
  const note: React.CSSProperties = { fontSize: 13.5, color: '#5b5347', background: C.soft, borderRadius: 6, padding: '12px 14px', lineHeight: 1.5 }
  if (levels === undefined) return <BaseTrot what={`${name}'s pitch shape`} />
  if (levels === null) return <div style={note}>We couldn’t load his pitch shape just now. Nothing is estimated in its place.</div>
  if (levels.length === 0) return <div style={note}>We don’t have pitch shape for {name} at any level yet{levelName ? `, including ${levelName}` : ''}.</div>
  const th: React.CSSProperties = { fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute, fontWeight: 800, textAlign: 'right', padding: '6px 8px', borderBottom: `2px solid ${C.ink}`, whiteSpace: 'nowrap' }
  const td: React.CSSProperties = { padding: '8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
  return (
    <div style={{ display: 'grid', gap: 22 }}>
      {levels.map(l => {
        const rep = l.repertoire as Repertoire
        const minor = l.level !== 'mlb'
        return (
          <div key={l.level}>
            <h3 style={{ margin: '0 0 2px', fontSize: 16, fontWeight: 800 }}>{LEVEL_LABEL[l.level]}{l.season ? `, ${l.season}` : ''}</h3>
            <p style={{ margin: '0 0 8px', fontSize: 13, color: '#5b5347' }}>{rep.rows.length === 0 ? 'The pitches we hold shape for at this level are in Pro.' : `${rep.totalPitches.toLocaleString('en-US')} pitches counted.${minor ? ' Each pitch is set beside the MLB pitchers whose shape of it is closest: shape only, because hitters differ by level.' : ''}`}</p>
            {rep.rows.length > 0 && (
              <div style={{ overflowX: 'auto', background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, minWidth: 560 }}>
                  <thead><tr><th style={{ ...th, textAlign: 'left' }}>Pitch</th><th style={th}>Thrown</th><th style={th}>Speed</th><th style={th}>Ride</th><th style={th}>Run</th><th style={th}>Arm angle</th></tr></thead>
                  <tbody>{rep.rows.map(r => (
                    <tr key={r.pitchType} style={{ borderTop: `1px solid ${C.soft}`, verticalAlign: 'top' }}>
                      <td style={{ padding: '8px' }}>
                        <b>{PITCH_NAMES[r.pitchType] ?? r.pitchType}</b>
                        {minor && <div style={{ fontSize: 12.5, color: '#5b5347', marginTop: 3, whiteSpace: 'normal', maxWidth: 520 }}>Most like in MLB: <Similar type={r.pitchType} hand={rep.hand} hb={r.hb} ivb={r.ivb} velo={r.velo} slot={Number.isFinite(r.slot) ? r.slot : null} /></div>}
                      </td>
                      <td style={td}>{r.nPitches.toLocaleString('en-US')}</td>
                      <td style={td}>{r.velo.toFixed(1)} mph</td>
                      <td style={td}>{r.ivb.toFixed(1)} in</td>
                      <td style={td}>{Math.abs(r.hb).toFixed(1)} in {r.hb >= 0 ? 'arm' : 'glove'}</td>
                      <td style={td}>{Number.isFinite(r.slot) && r.slot != null ? `${Math.round(r.slot)}°` : <span style={{ color: C.faint }}>not recorded</span>}</td>
                    </tr>
                  ))}</tbody>
                </table>
                {rep.lockedTypes > 0 && <div style={{ fontSize: 12, color: '#6b6355', padding: '6px 8px' }}>+ {rep.lockedTypes} more pitch type{rep.lockedTypes === 1 ? '' : 's'} in Pro.</div>}
              </div>
            )}
          </div>
        )
      })}
      <div style={{ fontSize: 13 }}><Link href={`/mlb/lab/pitch-shape?pitcher=${playerId}`} style={{ color: C.orange, fontWeight: 800 }}>Open {name} in the Pitch Shape Lab →</Link></div>
    </div>
  )
}

/**
 * The Overview's one-liner: for each of his main pitches, the MLB pitcher whose shape of that pitch is closest and how far apart they are. For an MLB pitcher his own row is left out of the match. Shape only; it says
 * nothing about results. Reads the same two endpoints as the full section.
 */
export function PitcherLike({ playerId, name, levelKey }: { playerId: number; name: string; levelKey: string }) {
  const [levels, setLevels] = useState<LevelRep[] | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    fetch(`/api/mlb/pitch-shape/pitcher-levels?id=${playerId}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((j: { levels: LevelRep[] }) => { if (live) setLevels(j.levels) })
      .catch(e => { log.error('PitcherLike', 'pitcher-levels failed', e instanceof Error ? e.message : String(e)); if (live) setLevels(null) })
    return () => { live = false }
  }, [playerId])
  const note: React.CSSProperties = { fontSize: 13.5, color: '#5b5347', background: C.soft, borderRadius: 6, padding: '12px 14px', lineHeight: 1.5 }
  if (levels === undefined) return <div style={{ fontSize: 13, color: C.mute }}>Finding the MLB pitchers he is shaped like…</div>
  if (levels === null) return <div style={note}>We couldn’t load his pitch shape just now.</div>
  const l = levels.find(x => x.level === levelKey) ?? levels[0]
  if (!l || !l.repertoire || l.repertoire.rows.length === 0) return <div style={note}>We don’t have pitch shape for {name} at this level, so we can’t say which MLB pitcher he is like.</div>
  const rep = l.repertoire
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <SpinBallStyles />
      {rep.rows.slice(0, 5).map(r => (
        <div key={r.pitchType} style={{ display: 'grid', gridTemplateColumns: 'minmax(190px, 260px) minmax(0, 1fr)', gap: 16, alignItems: 'stretch', background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: 12 }} className="plk-row">
          <style>{'@media(max-width:760px){.plk-row{grid-template-columns:1fr !important}}'}</style>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <SpinBall code={r.pitchType} size={44} spin={{ rpm: 2400, ivb: r.ivb, hb: r.hb }} />
            <div>
              <div style={{ fontSize: 17, fontWeight: 800 }}>{PITCH_NAMES[r.pitchType] ?? r.pitchType}</div>
              <div style={{ fontSize: 12.5, color: '#5b5347', fontVariantNumeric: 'tabular-nums' }}>{r.velo.toFixed(1)} mph · {r.ivb.toFixed(1)} in ride · {Math.abs(r.hb).toFixed(1)} in {r.hb >= 0 ? 'arm' : 'glove'} side</div>
              <div style={{ fontSize: 11.5, color: C.mute }}>{r.nPitches.toLocaleString('en-US')} thrown{r.nPitches < 50 ? ' (small sample)' : ''}</div>
            </div>
          </div>
          <LikeCards type={r.pitchType} hand={rep.hand} hb={r.hb} ivb={r.ivb} velo={r.velo} slot={Number.isFinite(r.slot) ? r.slot : null} exclude={l.level === 'mlb' ? playerId : undefined} />
        </div>
      ))}
      <div style={{ fontSize: 12, color: C.mute }}>Closest MLB shapes by ride, run and speed ({LEVEL_LABEL[l.level]}{l.season ? `, ${l.season}` : ''}). The bar is how close: fuller means a closer match. Shape only: it says nothing about how each one got results.</div>
    </div>
  )
}

/** The closest MLB pitchers for one pitch, as cards: headshot, club badge, name, and the gaps in ride, run and speed, with a bar for how close the match is. */
function LikeCards({ type, hand, hb, ivb, velo, slot, exclude }: { type: string; hand: 'R' | 'L'; hb: number; ivb: number; velo: number; slot: number | null; exclude?: number }) {
  const key = `${type}|${hand}|${hb.toFixed(1)}|${ivb.toFixed(1)}|${velo.toFixed(1)}|${slot?.toFixed(0) ?? ''}|${exclude ?? ''}`
  const [m, setM] = useState<Match[] | null | undefined>(cache.has(key) ? cache.get(key) : undefined)
  useEffect(() => {
    if (cache.has(key)) return
    let live = true
    fetch(`/api/mlb/pitch-shape/similar-mlb?type=${type}&hand=${hand}&hb=${hb}&ivb=${ivb}&velo=${velo}${slot != null ? `&slot=${slot}` : ''}${exclude ? `&exclude=${exclude}` : ''}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((j: { matches: Match[] }) => { cache.set(key, j.matches); if (live) setM(j.matches) })
      .catch(e => { log.error('PlayerPitchShape', 'similar-mlb failed', e instanceof Error ? e.message : String(e)); cache.set(key, null); if (live) setM(null) })
    return () => { live = false }
  }, [key, type, hand, hb, ivb, velo, slot, exclude])
  if (m === undefined) return <div style={{ alignSelf: 'center', fontSize: 13, color: C.mute }}>Finding MLB pitchers with a similar shape…</div>
  if (!m || m.length === 0) return <div style={{ alignSelf: 'center', fontSize: 13, color: C.mute }}>No MLB pitcher list is available for this pitch yet, so no comparison is shown.</div>
  const chip = (v: number, u: string) => { const big = Math.abs(v) >= 2; return <span style={{ background: big ? '#FBE9E5' : C.soft, color: big ? '#A8391F' : '#3d382f', fontWeight: 700, fontSize: 11.5, borderRadius: 4, padding: '2px 7px', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{signed(v, u)}</span> }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
      {m.slice(0, 3).map((x, i) => {
        const club = MLB_TEAMS.find(t => t.abbrev === x.teamAbbr)
        const dist = Math.sqrt((x.dIvb / 2) ** 2 + (x.dHb / 2) ** 2 + (x.dVelo / 2) ** 2)
        const closeness = Math.max(0.06, 1 - dist / 3)
        return (
          <Link key={x.pitcherId} href={`/mlb/lab/pitch-shape?pitch=${type}&hand=${hand}&pitcher=${x.pitcherId}`} style={{ display: 'block', textDecoration: 'none', color: C.ink, background: i === 0 ? '#FFF3EC' : C.soft, border: i === 0 ? `1px solid ${C.orange}` : '1px solid transparent', borderRadius: 6, padding: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <PlayerPhoto id={x.pitcherId} size={52} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 14.5, lineHeight: 1.2 }}>{x.name}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#5b5347' }}>{club ? <TeamBadge id={club.id} size={16} disc={false} /> : null}{x.teamAbbr}{i === 0 ? ' · closest' : ''}</div>
              </div>
            </div>
            <div style={{ height: 6, background: '#fff', borderRadius: 3, margin: '8px 0 6px', overflow: 'hidden' }} aria-label={`Match closeness ${Math.round(closeness * 100)} out of 100`}><div style={{ width: `${closeness * 100}%`, height: '100%', background: i === 0 ? C.orange : '#8a8275' }} /></div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>{chip(x.dIvb, ' ride')}{chip(x.dHb, ' run')}{chip(x.dVelo, ' mph')}</div>
          </Link>
        )
      })}
    </div>
  )
}
