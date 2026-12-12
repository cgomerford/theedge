'use client'

// src/components/sequencing-lab/AtBatBuilder.tsx
//
// Sequencing Lab → Build an at-bat (George, 2026-12-08). How a pitcher and catcher call an at-bat is a plan plus what the hitter shows, pitch
// by pitch, and each pitch sets up the next. This lets you walk one at-bat through the league: choose pitch 1 (type, where it crossed, what
// happened), see what the league threw next in exactly that spot, choose pitch 2, and so on. The pitches fly in on the zone as the at-bat
// builds, the matching real at-bats are listed with how they ended, and any of them opens on video.
//   Every rate is a count of real pitches from at-bats that began with the same pitches, the same pitcher hand and hitter side, so the
//   count is the same in all of them (count drives most of "what comes next"). It says what followed. It never says what should.
// Data: /api/mlb/seq-builder (league_pitch_seq in Cloud SQL), /api/mlb/pitch-video (a pitch's clip). Zones: src/lib/pitching-lab/zones17.ts.
// The optional `pitcher` prop narrows everything to one pitcher (the Pitching Lab's Sequencing tab).

import { useEffect, useMemo, useState } from 'react'
import { C } from '@/components/team/ui'
import { ChartTips } from '@/components/league-landscape/interactive'
import { labJson } from '@/lib/lab-log'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { LAYOUT, ZONES17, ZX, ZZ, zoneName, type Zone17 } from '@/lib/pitching-lab/zones17'
import type { BuilderResult, HitterGroup, MatchedAb, Res, Step } from '@/lib/sequencing-lab/builder'
import { DASH_CSS } from '@/components/pitching-lab/dashboard/dashStyles'
import { LZ_CSS } from '@/components/pitching-lab/dashboard/LocationDashboard'

const RES_LABEL: Record<Res, string> = { B: 'Ball', C: 'Called strike', W: 'Swinging strike', F: 'Foul', XH: 'In play, a hit', XO: 'In play, an out' }
const RES_SHORT: Record<string, string> = { B: 'B', C: 'CS', W: 'SW', F: 'F', XH: 'H', XO: 'O', O: '·' }
const RESES: Res[] = ['B', 'C', 'W', 'F', 'XH', 'XO']
const THIN = 30
export const GROUPS: { id: HitterGroup | null; label: string; tip: string }[] = [
  { id: null, label: 'All hitters', tip: 'Every hitter.' },
  { id: 'ops.hi', label: 'OPS .800+', tip: 'Hitters with an OPS of .800 or more this season (150+ plate appearances).' },
  { id: 'ops.lo', label: 'OPS under .800', tip: 'Hitters under .800 OPS this season (150+ plate appearances).' },
  { id: 'gb.hi', label: 'Ground-ball hitters', tip: 'Top third of hitters by ground-ball rate (100+ balls in play).' },
  { id: 'gb.lo', label: 'Fly-ball hitters', tip: 'Bottom third by ground-ball rate: they hit it in the air most.' },
  { id: 'pull.hi', label: 'Pull hitters', tip: 'Top third by share of balls in play hit to their pull side (past 15°).' },
  { id: 'pull.lo', label: 'All-fields hitters', tip: 'Bottom third by pull share: they use the whole field.' },
  { id: 'chase.hi', label: 'Chasers', tip: 'Top third by swings at pitches outside the strike zone (300+ such pitches).' },
  { id: 'chase.lo', label: 'Patient hitters', tip: 'Bottom third by chase rate.' },
]
const pct = (x: number | null | undefined, d = 0) => (x == null || !Number.isFinite(x) ? '–' : `${(x * 100).toFixed(d)}%`)
const rate3 = (x: number | null) => (x == null ? '–' : x.toFixed(3).replace(/^0/, ''))
const nice = (ev: string) => ev.replace(/_/g, ' ')

/** Where to draw a pitch that was chosen by zone only: the middle of the zone (outer ring: a little beyond the plate / the zone edge). */
export function zoneSpot(z: string | null): [number, number] {
  const cx = [ZX[0] - 0.35, (ZX[0] + ZX[1]) / 2, 0, (ZX[2] + ZX[3]) / 2, ZX[3] + 0.35]
  const cz = [ZZ[3] + 0.35, (ZZ[3] + ZZ[2]) / 2, (ZZ[2] + ZZ[1]) / 2, (ZZ[1] + ZZ[0]) / 2, ZZ[0] - 0.35]
  const g = z && (ZONES17 as readonly string[]).includes(z) ? LAYOUT[z as Zone17] : null
  if (!g) return [0, 2.5]
  const col = g.w === 3 ? 2 : g.c, row = g.h === 3 ? 2 : g.r
  return [cx[col], cz[row]]
}

type Props = { season: number; pitcher?: { id: number; name: string; throws: 'L' | 'R' } | null }

export default function AtBatBuilder({ season, pitcher = null }: Props) {
  const [throws, setThrows] = useState<'L' | 'R'>(pitcher?.throws ?? 'R')
  const [stand, setStand] = useState<'L' | 'R'>('R')
  const [chain, setChain] = useState<Step[]>([])
  const [pick, setPick] = useState<{ type: string | null; zone: string | null }>({ type: null, zone: null })
  const [data, setData] = useState<BuilderResult | null | 'error'>(null)
  const [replay, setReplay] = useState<MatchedAb | null>(null)
  const [group, setGroup] = useState<HitterGroup | null>(null)
  const [lg, setLg] = useState<BuilderResult | null>(null)   // the league in the same spot, beside one pitcher

  const key = chain.map(s => `${s.type}.${s.zone ?? '-'}.${s.res ?? '-'}`).join(',')
  useEffect(() => {
    let off = false
    const q = new URLSearchParams({ season: String(season), throws, stand, chain: key })
    if (group) q.set('group', group)
    const lq = new URLSearchParams(q)
    if (pitcher) q.set('pitcher', String(pitcher.id))
    setData(null)   // eslint-disable-line react-hooks/set-state-in-effect -- loading state for the new chain
    labJson<BuilderResult & { error?: string }>(`/api/mlb/seq-builder?${q}`).then(j => { if (!off) setData(j && !j.error ? j : 'error') }).catch(() => { if (!off) setData('error') })
    if (pitcher) labJson<BuilderResult & { error?: string }>(`/api/mlb/seq-builder?${lq}`).then(j => { if (!off) setLg(j && !j.error ? j : null) }).catch(() => { if (!off) setLg(null) })
    return () => { off = true }
  }, [season, throws, stand, key, pitcher, group])

  const reset = (c: Step[]) => { setChain(c); setPick({ type: null, zone: null }); setReplay(null) }
  const d = data && data !== 'error' ? data : null
  const over = chain.length > 0 && d != null && d.count == null
  const totalNext = d ? d.next.reduce((s, c) => s + c.n, 0) : 0
  const byType = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of d?.next ?? []) m.set(c.type, (m.get(c.type) ?? 0) + c.n)
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [d])
  const lgTot = lg ? lg.next.reduce((s, c) => s + c.n, 0) : 0
  const lgShare = (t: string) => (lg && lgTot ? lg.next.filter(c => c.type === t).reduce((s, c) => s + c.n, 0) / lgTot : null)
  const cellsFor = (t: string | null) => (d?.next ?? []).filter(c => t == null || c.type === t)
  const pickCells = (d?.next ?? []).filter(c => (pick.type == null || c.type === pick.type) && (pick.zone == null || c.zone === pick.zone))
  const pickN = pickCells.reduce((s, c) => s + c.n, 0)
  const pickRes = Object.fromEntries(RESES.map(r => [r, pickCells.reduce((s, c) => s + c.res[r], 0)])) as Record<Res, number>
  const top = [...(d?.next ?? [])].filter(c => c.zone).sort((a, b) => b.n - a.n).slice(0, 6)
  const countTxt = d?.count ? `${d.count.balls}-${d.count.strikes}` : chain.length === 0 ? '0-0' : null
  const spot = (s: Step) => zoneSpot(s.zone)
  const flown: { x: number; z: number; type: string; res: string | null; i: number }[] = replay
    ? replay.pitches.map((p, i) => ({ x: p.x ?? 0, z: p.z ?? 2.5, type: p.type, res: p.res, i }))
    : chain.map((s, i) => { const [x, z] = spot(s); return { x, z, type: s.type, res: s.res, i } })

  return (
    <div className="pd">
      <style>{DASH_CSS + LZ_CSS + AB_CSS}</style>
      <ChartTips>
        <section className="pd-card">
          <h2>{pitcher ? `Build an at-bat: ${pitcher.name}` : 'Build an at-bat'}</h2>
          <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> after this pitch, what {pitcher ? 'did he' : 'did pitchers'} throw next, and how did at-bats that went this way end?</p>
          <div className="ab-controls">
            {!pitcher && (
              <div className="pd-chips" role="group" aria-label="Pitcher hand">
                <button className="pd-chip" aria-pressed={throws === 'R'} onClick={() => { setThrows('R'); reset([]) }}>Right-handed pitcher</button>
                <button className="pd-chip" aria-pressed={throws === 'L'} onClick={() => { setThrows('L'); reset([]) }}>Left-handed pitcher</button>
              </div>
            )}
            <div className="pd-chips" role="group" aria-label="Hitter side">
              <button className="pd-chip" aria-pressed={stand === 'R'} onClick={() => { setStand('R'); reset([]) }}>Right-handed hitter</button>
              <button className="pd-chip" aria-pressed={stand === 'L'} onClick={() => { setStand('L'); reset([]) }}>Left-handed hitter</button>
            </div>
          </div>
          <div className="pd-chips ab-groups" role="group" aria-label="Hitters" style={{ marginTop: 8 }}>
            {GROUPS.map(g => <button key={g.label} className="pd-chip" aria-pressed={group === g.id} onClick={() => { setGroup(g.id); setReplay(null) }} data-tip={g.tip}>{g.label}</button>)}
          </div>
          <p className="pd-tip" style={{ marginBottom: 0 }}>{season} regular season{pitcher ? `, ${pitcher.name}’s pitches only` : ', every MLB pitch'}. Each step keeps only at-bats that began exactly like this one, so the count is the same in all of them.</p>
        </section>

        <div className="pd-cards">
          <section className="pd-card pd-wide">
            <h2>The at-bat so far</h2>
            <div className="ab-top">
              <FlyZone pitches={flown} throws={throws} stand={stand} keyId={replay ? `r${replay.gamePk}-${replay.ab}` : key} />
              <div>
                {replay && <p className="pd-tip" style={{ marginTop: 0 }}>Replaying a real at-bat: <b style={{ color: C.ink }}>{replay.pitcherName ?? 'Pitcher'} to {replay.batterName ?? 'hitter'}</b>, {replay.date}. <button className="pd-link" onClick={() => setReplay(null)}>Back to your at-bat</button></p>}
                <ol className="ab-steps">
                  {(replay ? replay.pitches.map(p => ({ type: p.type, zone: p.zone, res: p.res as Res, after: null as string | null, pn: p.pn })) : chain.map((s, i) => ({ ...s, after: countAfterTxt(chain.slice(0, i + 1)), pn: i + 1 }))).map((s, i) => (
                    <li key={i}>
                      <i className="ab-ball" style={{ background: pitchColor(s.type) }}>{i + 1}</i>
                      <span className="nm">{pitchLabel(s.type)}<span className="n">{s.zone ? zoneName(s.zone as Zone17, throws, stand) : 'any zone'} · {s.res ? RES_LABEL[s.res] ?? s.res : 'any result'}</span></span>
                      {s.after && <span className="ab-count">{s.after}</span>}
                      {replay && <a className="pd-link ab-watch" href={`/api/mlb/pitch-video?gamePk=${replay.gamePk}&ab=${replay.ab}&pn=${s.pn}`} target="_blank" rel="noopener noreferrer">Watch</a>}
                    </li>
                  ))}
                  {!replay && chain.length === 0 && <li className="ab-empty">No pitches yet. Choose the first pitch below.</li>}
                </ol>
                {!replay && chain.length > 0 && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="pd-chip" onClick={() => reset(chain.slice(0, -1))}>Take back pitch {chain.length}</button>
                    <button className="pd-chip" onClick={() => reset([])}>Clear the at-bat</button>
                  </div>
                )}
                {d && <p className="pd-tip">{d.matched.toLocaleString()} real at-bats began this way{d.matched < THIN ? ': a thin sample, read the rates with care' : ''}.</p>}
              </div>
            </div>
          </section>

          <section className="pd-card pd-wide">
            <h2>{chain.length === 0 ? 'Pitch 1: how at-bats open' : over ? 'The at-bat is over' : `Pitch ${chain.length + 1}: what came next`}</h2>
            <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> {chain.length === 0 ? `at 0-0, what is thrown first, and where?` : over ? 'the last pitch was put in play.' : `at ${countTxt}, after ${chain.length === 1 ? 'that pitch' : 'those pitches'}, what came next and where?`}</p>
            {data === null ? <div className="pd-empty">Reading the league…</div>
              : data === 'error' ? <div className="pd-empty">The at-bat table is not loaded for {season} yet, so there is nothing to show.</div>
              : over ? <div className="pd-empty">Take back the last pitch to try another way, or look at how these at-bats ended below.</div>
              : totalNext === 0 ? <div className="pd-empty">No at-bat went on past this point. Take back a pitch.</div>
              : <>
                <div className="lz-grp" style={{ paddingTop: 0 }}>1 · The pitch</div>
                <div className="ab-types">
                  {byType.filter(([t, n]) => n / totalNext >= 0.01 || pick.type === t).map(([t, n]) => (
                    <button key={t} className={`ab-type${pitcher ? ' cmp' : ''}`} aria-pressed={pick.type === t} onClick={() => setPick({ type: pick.type === t ? null : t, zone: null })} data-tip={`${pitchLabel(t)}: ${n} of ${totalNext} next pitches${pitcher && lgShare(t) != null ? `\nLeague in the same spot: ${pct(lgShare(t), 1)}` : ''}`}>
                      <i className="lz-dot" style={{ background: pitchColor(t) }} />
                      <span className="nm">{pitchLabel(t)}</span>
                      <span className="bar">
                        <span style={{ width: `${(n / totalNext) * 100}%`, background: pitchColor(t) }} />
                        {pitcher && lgShare(t) != null && <i className="lgt" style={{ left: `${(lgShare(t) ?? 0) * 100}%` }} />}
                      </span>
                      <span className="v">{pct(n / totalNext)}</span>
                      {pitcher && <span className="lgv">lg {pct(lgShare(t))}</span>}
                    </button>
                  ))}
                  {pitcher && <p className="pd-tip" style={{ margin: '4px 0 0' }}>Bar = {pitcher.name}; dark tick and “lg” = every MLB pitcher of his hand in the same spot.</p>}
                  {byType.some(([, n]) => n / totalNext < 0.01) && <p className="pd-tip" style={{ margin: '4px 0 0' }}>{byType.filter(([, n]) => n / totalNext < 0.01).length} rarer pitch types (under 1% each) not listed.</p>}
                </div>
                <div className="lz-grp">2 · Where it crossed{pick.type ? ` (${pitchLabel(pick.type)} only)` : ' (every pitch)'}</div>
                <div className="lz-map">
                  <NextMap cells={cellsFor(pick.type)} pickZone={pick.zone} onZone={z => setPick(p => ({ ...p, zone: p.zone === z ? null : z }))} throws={throws} stand={stand} />
                  <div className="lz-key">
                    <p style={{ marginTop: 0 }}>Most common next pitches:</p>
                    <ol className="ab-top6">
                      {top.map((c, i) => <li key={i}><i className="lz-dot" style={{ background: pitchColor(c.type) }} /> {pitchLabel(c.type)}, {zoneName(c.zone as Zone17, throws, stand).replace(' (outside)', '').toLowerCase()} <b>{pct(c.n / totalNext)}</b></li>)}
                    </ol>
                    <p className="pd-tip">Each zone shows its share of the next pitches{pick.type ? ` that were ${pitchLabel(pick.type).toLowerCase()}s` : ''}; darker = more. Tap a zone to choose it.</p>
                  </div>
                </div>
                <div className="lz-grp">3 · What happened{pick.type || pick.zone ? `: ${pick.type ? pitchLabel(pick.type) : 'any pitch'}, ${pick.zone ? zoneName(pick.zone as Zone17, throws, stand).toLowerCase() : 'any zone'} (${pickN} pitches)` : ''}</div>
                {pick.type == null ? <p className="pd-tip" style={{ marginTop: 0 }}>Choose a pitch above (and a zone if you like), then its result to put it in the at-bat.</p> : (
                  <div className="ab-res">
                    {RESES.map(r => (
                      <button key={r} className="ab-rbtn" disabled={pickRes[r] === 0} onClick={() => reset([...chain, { type: pick.type!, zone: pick.zone, res: r }])} data-tip={`${RES_LABEL[r]}: ${pickRes[r]} of ${pickN}`}>
                        <span className="nm">{RES_LABEL[r]}</span>
                        <span className="v">{pct(pickN ? pickRes[r] / pickN : null)}</span>
                        <span className="n">{pickRes[r]} pitches</span>
                      </button>
                    ))}
                  </div>
                )}
              </>}
          </section>

          <section className="pd-card">
            <h2>How these at-bats ended</h2>
            <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> when an at-bat {chain.length ? 'started this way' : 'started'}, how did it finish?</p>
            {d && d.outcomes.length ? (() => {
              const tot = d.outcomes.reduce((s, o) => s + o.n, 0), max = Math.max(...d.outcomes.map(o => o.n))
              return (
                <>
                  <div className="ab-kpis">
                    <div><b>{rate3(d.pa.den ? d.pa.woba / d.pa.den : null)}</b><span>wOBA</span></div>
                    <div><b>{rate3(d.pa.den ? d.pa.xwoba / d.pa.den : null)}</b><span>xwOBA</span></div>
                    <div><b>{tot.toLocaleString()}</b><span>plate appearances</span></div>
                  </div>
                  {d.outcomes.slice(0, 10).map(o => (
                    <div key={o.events} className="ab-orow"><span className="nm">{nice(o.events)}</span><span className="bar"><span style={{ width: `${(o.n / max) * 100}%` }} /></span><span className="v">{pct(o.n / tot, 1)}</span><span className="n">{o.n}</span></div>
                  ))}
                </>
              )
            })() : <div className="pd-empty">{data === null ? 'Reading…' : 'No finished at-bats here.'}</div>}
          </section>

          <section className="pd-card">
            <h2>Matching at-bats</h2>
            <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> which real at-bats went this way? Tap one to replay it, or watch it.</p>
            {d && d.abs.length ? (
              <ul className="ab-list">
                {d.abs.map(a => (
                  <li key={`${a.gamePk}-${a.ab}`} className={replay && replay.gamePk === a.gamePk && replay.ab === a.ab ? 'on' : undefined}>
                    <button className="ab-row" onClick={() => setReplay(a)}>
                      <span className="nm"><span>{a.pitcherName ? a.pitcherName.split(', ').reverse().join(' ') : 'Pitcher'} → {a.batterName ?? 'hitter'}</span><span className="n">{a.date} · {a.events ? nice(a.events) : 'no result'} · {a.pitches.length} pitches</span></span>
                      <span className="ab-dots">{a.pitches.map(p => <i key={p.pn} style={{ background: pitchColor(p.type) }} title={`${pitchLabel(p.type)} · ${p.res}`}>{RES_SHORT[p.res] ?? ''}</i>)}</span>
                    </button>
                    <a className="pd-link ab-watch" href={`/api/mlb/pitch-video?gamePk=${a.gamePk}&ab=${a.ab}&pn=${a.pitches[a.pitches.length - 1]?.pn ?? 1}`} target="_blank" rel="noopener noreferrer" aria-label="Watch the last pitch">Watch</a>
                  </li>
                ))}
              </ul>
            ) : <div className="pd-empty">{data === null ? 'Reading…' : 'No at-bats to show.'}</div>}
            <p className="pd-tip">The {d?.abs.length ?? 0} most recent of {d?.matched.toLocaleString() ?? 0}. Dots: each pitch in order, coloured by type (B ball, CS called strike, SW swinging strike, F foul, H hit, O out). Video: Baseball Savant’s clip of the pitch.</p>
          </section>
        </div>
        <p className="pd-src">Baseball Savant pitch-by-pitch data, every MLB regular-season pitch in thrown order (league_pitch_seq, loaded nightly). Zones: the Location Lab’s 17, catcher’s view. Rates are shares of real pitches; nothing is projected.</p>
      </ChartTips>
    </div>
  )
}

function countAfterTxt(c: Step[]): string | null {
  let b = 0, s = 0
  for (const st of c) {
    if (st.res === 'XH' || st.res === 'XO') return 'in play'
    if (st.res === 'B') b++
    else if (st.res === 'C' || st.res === 'W') s++
    else if (st.res === 'F' && s < 2) s++
  }
  if (b >= 4) return 'walk'
  if (s >= 3) return 'strikeout'
  return `${b}-${s}`
}

/* ------------------------------------------------------------------ the zone, with the pitches flying in */
export function FlyZone({ pitches, throws, stand, keyId, caption = true }: { pitches: { x: number; z: number; type: string; res: string | null; i: number }[]; throws: 'L' | 'R'; stand: 'L' | 'R'; keyId: string; caption?: boolean }) {
  // Catcher's view, feet: x −2.2 … 2.2, z 0.4 … 4.6.
  const W = 300, H = 300, sx = (x: number) => ((x + 2.2) / 4.4) * W, sz = (z: number) => H - ((z - 0.4) / 4.2) * H
  const armLeft = throws === 'R'
  const inside = armLeft === (stand === throws)   // left edge is inside to this hitter?
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: C.mute, maxWidth: W, margin: '0 auto 4px' }}><span>← {inside ? 'Inside' : 'Away'}</span><span>{inside ? 'Away' : 'Inside'} →</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W, display: 'block', margin: '0 auto', background: C.sand, borderRadius: 6 }} role="img" aria-label={`The at-bat's ${pitches.length} pitches, catcher's view`}>
        {[ZX[1], ZX[2]].map(x => <line key={x} x1={sx(x)} x2={sx(x)} y1={sz(ZZ[3])} y2={sz(ZZ[0])} stroke={C.lineStrong} />)}
        {[ZZ[1], ZZ[2]].map(z => <line key={z} x1={sx(ZX[0])} x2={sx(ZX[3])} y1={sz(z)} y2={sz(z)} stroke={C.lineStrong} />)}
        <rect x={sx(ZX[0])} y={sz(ZZ[3])} width={sx(ZX[3]) - sx(ZX[0])} height={sz(ZZ[0]) - sz(ZZ[3])} fill="none" stroke={C.ink} strokeWidth={2} />
        <rect x={sx(-0.71)} y={H - 10} width={sx(0.71) - sx(-0.71)} height={4} fill={C.card} stroke={C.lineStrong} />
        <g key={keyId}>
          {pitches.map((p, k) => {
            const last = k === pitches.length - 1
            const cx = sx(Math.max(-2.1, Math.min(2.1, p.x))), cy = sz(Math.max(0.5, Math.min(4.5, p.z)))
            return (
              <g key={k} className="ab-fly" style={{ animationDelay: `${k * 0.35}s`, ['--dx' as string]: `${W / 2 - cx}px`, ['--dy' as string]: `${H * 0.32 - cy}px` }}>
                <circle cx={cx} cy={cy} r={last ? 13 : 11} fill={pitchColor(p.type)} stroke={last ? C.ink : C.card} strokeWidth={last ? 2.5 : 2} />
                <text x={cx} y={cy + 4} textAnchor="middle" fontSize={11} fontWeight={800} fill={C.card} pointerEvents="none">{p.i + 1}</text>
              </g>
            )
          })}
        </g>
      </svg>
      {caption && <p className="pd-tip" style={{ textAlign: 'center', margin: '4px 0 0' }}>{pitches.length ? 'Numbered in the order thrown; the ring marks the latest. Chosen pitches are drawn in the middle of their zone; a replayed at-bat shows where each really crossed.' : 'The pitches appear here as you choose them.'}</p>}
    </div>
  )
}

/* ------------------------------------------------------------------ where the next pitch went */
export function NextMap({ cells, pickZone, onZone, throws, stand, blind = false, mark = null }: { cells: { zone: string | null; n: number }[]; pickZone: string | null; onZone: (z: string) => void; throws: 'L' | 'R'; stand: 'L' | 'R'; blind?: boolean; mark?: string | null }) {
  const tot = cells.reduce((s, c) => s + c.n, 0)
  const by = new Map<string, number>()
  for (const c of cells) if (c.zone) by.set(c.zone, (by.get(c.zone) ?? 0) + c.n)
  const max = Math.max(1, ...by.values())
  const CW = 70, RW = 54, GAP = 3
  const colX = [0, RW, RW + CW, RW + 2 * CW, RW + 3 * CW], colW = [RW, CW, CW, CW, RW], W = RW * 2 + CW * 3
  const armLeft = throws === 'R'
  const inside = armLeft === (stand === throws)
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: C.mute, maxWidth: W, margin: '0 auto 4px' }}><span>← {inside ? 'Inside' : 'Away'}</span><span>{inside ? 'Away' : 'Inside'} →</span></div>
      <svg viewBox={`-2 -2 ${W + 4} ${W + 4}`} width="100%" style={{ maxWidth: W + 4, display: 'block', margin: '0 auto' }} role="img" aria-label="Where the next pitch crossed, 17 zones">
        {ZONES17.map(z => {
          const g = LAYOUT[z], x = colX[g.c], y = colX[g.r], w = colW.slice(g.c, g.c + g.w).reduce((a, b) => a + b, 0), h = colW.slice(g.r, g.r + g.h).reduce((a, b) => a + b, 0)
          const n = blind ? 0 : by.get(z) ?? 0, op = n ? 0.08 + 0.8 * (n / max) : 0
          const on = pickZone === z, live = blind || n > 0
          return (
            <g key={z} onClick={() => live && onZone(z)} style={{ cursor: live ? 'pointer' : 'default' }} role="button" aria-pressed={on} aria-label={blind ? zoneName(z, throws, stand) : `${zoneName(z, throws, stand)}: ${n} pitches`} data-tip={blind ? zoneName(z, throws, stand) : `${zoneName(z, throws, stand)}\n${n} of ${tot} pitches (${pct(tot ? n / tot : null, 1)})`}>
              <rect x={x + GAP / 2} y={y + GAP / 2} width={w - GAP} height={h - GAP} rx={4} fill={on ? C.orangeTint : n ? `color-mix(in srgb, ${C.orange} ${Math.round(op * 100)}%, ${C.card})` : blind ? C.card : C.sand} stroke={on ? C.orange : mark === z ? C.ink : C.line} strokeWidth={on || mark === z ? 3 : 1} strokeDasharray={mark === z && !on ? '5 3' : undefined} />
              {!blind && <text x={x + w / 2} y={y + h / 2 + 2} textAnchor="middle" fontSize={14} fontWeight={800} fill={op > 0.6 && !on ? C.card : C.ink} pointerEvents="none" style={{ fontVariantNumeric: 'tabular-nums' }}>{n ? pct(n / tot) : ''}</text>}
              {!blind && <text x={x + w / 2} y={y + h / 2 + 15} textAnchor="middle" fontSize={10} fill={op > 0.6 && !on ? C.card : C.mute} pointerEvents="none" style={{ fontVariantNumeric: 'tabular-nums' }}>{n || ''}</text>}
              {on && <text x={x + w / 2} y={y + h / 2 + (blind ? 5 : -14)} textAnchor="middle" fontSize={blind ? 13 : 9} fontWeight={800} fill={C.orangeText} pointerEvents="none">{blind ? 'Here' : 'YOUR CALL'}</text>}
            </g>
          )
        })}
        <rect x={RW} y={RW} width={CW * 3} height={CW * 3} fill="none" stroke={C.ink} strokeWidth={2} rx={3} pointerEvents="none" />
      </svg>
    </div>
  )
}

export const AB_CSS = `
  .ab-controls{display:flex;flex-direction:column;gap:8px}
  .ab-top{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
  @media (min-width:760px){.ab-top{grid-template-columns:minmax(0,320px) minmax(0,1fr)}}
  .ab-steps{list-style:none;margin:0 0 12px;padding:0;display:flex;flex-direction:column}
  .ab-steps li{display:flex;align-items:center;gap:12px;padding:8px 0;border-top:1px solid ${C.line};font-size:13px}
  .ab-steps li:first-child{border-top:0}
  .ab-steps .nm{display:flex;flex-direction:column;font-weight:800;color:${C.ink};flex:1;min-width:0} .ab-steps .n{font-size:11px;font-weight:500;color:${C.mute}}
  .ab-empty{color:${C.mute}}
  .ab-ball{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:12px;color:${C.card};font-style:normal;font-size:11px;font-weight:800;flex-shrink:0}
  .ab-count{font-size:12px;font-weight:800;color:${C.ink};background:${C.sand};border-radius:6px;padding:4px 8px;font-variant-numeric:tabular-nums}
  .ab-watch{min-height:44px;display:inline-flex;align-items:center}
  .ab-types{display:flex;flex-direction:column;gap:4px;max-width:760px}
  .ab-type{all:unset;box-sizing:border-box;cursor:pointer;display:grid;grid-template-columns:12px minmax(0,160px) minmax(0,1fr) 48px;gap:8px;align-items:center;min-height:44px;padding:4px 8px;border:1px solid ${C.line};border-radius:6px;background:${C.card};font-size:13px}
  .ab-type:hover{background:${C.soft}} .ab-type[aria-pressed="true"]{border-color:${C.orange};background:${C.orangeTint}}
  .ab-type:focus-visible,.ab-rbtn:focus-visible,.ab-row:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
  .ab-type .nm{font-weight:800;color:${C.ink};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ab-type.cmp{grid-template-columns:12px minmax(0,160px) minmax(0,1fr) 48px 56px}
  .ab-type .lgv{text-align:right;font-size:11px;color:${C.mute};font-variant-numeric:tabular-nums}
  .ab-type .bar{position:relative} .ab-type .bar .lgt{position:absolute;top:-3px;bottom:-3px;width:2px;margin-left:-1px;background:${C.ink};border-radius:1px}
  .ab-groups{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;scroll-snap-type:x proximity} .ab-groups .pd-chip{white-space:nowrap;flex:0 0 auto;min-height:44px;scroll-snap-align:start}
  .ab-type .bar,.ab-orow .bar{height:8px;border-radius:4px;background:${C.sand};overflow:hidden} .ab-type .bar span,.ab-orow .bar span{display:block;height:100%;border-radius:4px}
  .ab-orow .bar span{background:${C.stone}}
  .ab-type .v{text-align:right;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums}
  .ab-top6{margin:0 0 8px;padding-left:18px;font-size:13px;color:${C.body};line-height:1.9} .ab-top6 b{color:${C.ink};font-variant-numeric:tabular-nums}
  .ab-res{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}
  .ab-rbtn{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;min-height:64px;padding:8px 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card}}
  .ab-rbtn:hover{border-color:${C.orange};background:${C.orangeTint}} .ab-rbtn:disabled{opacity:.4;cursor:default;background:${C.card};border-color:${C.line}}
  .ab-rbtn .nm{font-size:12px;font-weight:700;color:${C.body}} .ab-rbtn .v{font-size:22px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums} .ab-rbtn .n{font-size:10px;color:${C.faint}}
  .ab-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:12px}
  .ab-kpis div{display:flex;flex-direction:column;font-size:11px;color:${C.mute}} .ab-kpis b{font-size:24px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums}
  .ab-orow{display:grid;grid-template-columns:minmax(0,150px) minmax(0,1fr) 52px 44px;gap:8px;align-items:center;padding:4px 0;font-size:12px;color:${C.body}}
  .ab-orow .nm{font-weight:700;color:${C.ink};text-transform:capitalize} .ab-orow .v{text-align:right;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums} .ab-orow .n{text-align:right;color:${C.faint};font-variant-numeric:tabular-nums}
  .ab-list{list-style:none;margin:0;padding:0;max-height:560px;overflow-y:auto}
  .ab-list li{display:flex;align-items:center;gap:8px;border-top:1px solid ${C.line}}
  .ab-list li.on{background:${C.orangeTint}}
  .ab-row{all:unset;box-sizing:border-box;cursor:pointer;flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;min-height:52px;padding:8px 4px}
  .ab-row:hover{background:${C.soft}}
  .ab-row .nm{display:flex;flex-direction:column;font-size:13px;font-weight:800;color:${C.ink}} .ab-row .n{font-size:11px;font-weight:500;color:${C.mute};text-transform:capitalize}
  .ab-dots{display:flex;gap:3px;flex-wrap:wrap}
  .ab-dots i{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;border-radius:10px;font-style:normal;font-size:8px;font-weight:800;color:${C.card}}
  .ab-fly{animation:ab-fly .55s cubic-bezier(.3,.6,.4,1) both}
  @keyframes ab-fly{from{transform:translate(var(--dx),var(--dy)) scale(.25);opacity:.15}to{transform:none;opacity:1}}
  .ab-fly{transform-box:fill-box;transform-origin:center}
  @media (prefers-reduced-motion:reduce){.ab-fly{animation:none}}
`
