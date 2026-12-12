'use client'

// src/components/pitch-shape/dash/ShapeBoard.tsx
//
// The Board job of the four-job Pitch Shape Lab (George approved the mockup "Pitch Shape Lab: four-job mockup", 2026-12-10). One question: whose results ran ahead of or
// behind what pitches with their shape produced? Every number is shown against BOTH comparison groups, labelled (George: "show both"): pitches with the same ride and run
// (+/-1 in), and the same also matched on speed and arm angle. Each gap is shown raw and weighted (raw x R, R = how much of the gap his sample can show, from the fit).
// The scatter puts one comparison on each axis, so the pitchers they disagree on stand out. MLB only: the minor-league boards have no matched group yet.
// No Shape Score and no fantasy columns (George, 2026-12-10). Descriptive: what happened, never what comes next.
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { C } from '@/components/team/ui'
import type { Board } from '@/lib/pitch-shape/results'
import { MATCHED_LEVEL_RUNS } from '@/lib/pitch-shape/results-math'

/** under this weight the sample shows little of the gap: the row and dot are faded (the approved mockup's rule) */
const THIN_R = 0.3
const LEVEL = MATCHED_LEVEL_RUNS
const PAGE = 25

type Cat = 'ahead' | 'behind' | 'split'
type Row = {
  id: number; name: string; team: string; n: number; velo: number | null; slot: number | null; ivb: number; hb: number
  own: number; rr: number; rrW: number; m: number; mW: number; R: number; groupPitchers: number | null; groupPitches: number | null; cat: Cat
}

const sg = (x: number | null | undefined, d = 2) => (x == null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(d)}`)
const tone = (w: number) => (w > LEVEL ? 'up' : w < -LEVEL ? 'dn' : 'lv')

export default function ShapeBoard({ board, lc, pitcherHref }: { board: Board; lc: string; /** a pitcher's address with __ID__ for his id */ pitcherHref: string }) {
  const rows = useMemo<Row[]>(() => board.rows.flatMap(r => {
    const f = r.fit
    if (!f || f.R == null || f.ownSaved == null || f.rideRun.gap == null || f.matched.gap == null || f.rideRun.weighted == null || f.matched.weighted == null) return []
    const rr = f.rideRun.gap, m = f.matched.gap
    const cat: Cat = rr > 0 && m > 0 ? 'ahead' : rr < 0 && m < 0 ? 'behind' : 'split'
    return [{ id: r.pitcherId, name: r.name, team: r.teamAbbr, n: r.pitches, velo: r.velo, slot: r.slot, ivb: r.ivb, hb: r.hb, own: f.ownSaved, rr, rrW: f.rideRun.weighted, m, mW: f.matched.weighted, R: f.R, groupPitchers: f.matched.pitchers, groupPitches: f.matched.pitches, cat }]
  }), [board])
  const [filt, setFilt] = useState<'all' | Cat>('all')
  const [sort, setSort] = useState<'mW' | 'rrW' | 'n'>('mW')
  const [all, setAll] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const count = (c: Cat) => rows.filter(r => r.cat === c).length
  const shown = useMemo(() => rows.filter(r => filt === 'all' || r.cat === filt).sort((a, b) => (sort === 'n' ? b.n - a.n : b[sort] - a[sort])), [rows, filt, sort])
  const href = (id: number) => pitcherHref.replace('__ID__', String(id))

  if (!rows.length) return <p className="sb-empty">No {lc} on this board has a result against both comparison groups yet (a pitcher needs 274 pitches with a run result).</p>

  const copy = async () => {
    const head = 'player_name,team,n_pitches,release_speed,arm_angle,ivb_in,hb_in,runs_saved_100,gap_ride_run,gap_ride_run_weighted,gap_matched,gap_matched_weighted,R,matched_group_pitchers'
    const q = (s: string) => `"${s.replace(/"/g, '""')}"`
    const csv = [head, ...rows.map(r => [q(r.name), r.team, r.n, r.velo ?? '', r.slot ?? '', r.ivb, r.hb, r.own, r.rr, r.rrW.toFixed(3), r.m, r.mW.toFixed(3), r.R, r.groupPitchers ?? ''].join(','))].join('\n')
    try { await navigator.clipboard.writeText(csv); setMsg(`Copied ${rows.length} rows`) } catch { setMsg('The browser blocked the copy') }
    setTimeout(() => setMsg(null), 2600)
  }

  return (
    <div className="sb">
      <style>{SB_CSS}</style>
      <div className="sb-top">
        <section className="sb-card">
          <h3>Do the two comparisons agree?</h3>
          <p className="sb-q">One dot per pitcher, his weighted gap against each group. Up and right: ahead of both. Tap a dot for his page.</p>
          <Agree rows={rows} href={href} />
          <div className="sb-key"><span><i className="up" />ahead on both</span><span><i className="dn" />behind on both</span><span><i className="lv" />the comparisons disagree</span><span>bigger dot = more pitches · faded: R under {THIN_R}</span></div>
        </section>
        <section className="sb-card">
          <h3>{count('split')} of {rows.length} {lc}s flip between ahead and behind, depending on the comparison</h3>
          <p className="sb-q"><b>His runs saved</b>: what his {lc} did per 100 pitches. Each comparison is his number minus the group&rsquo;s, then that gap times <b>R</b>, how much of it his sample can show.</p>
          <p className="sb-q"><b>Ride &amp; run</b>: every league {lc} within ±1 in of his ride and run, 2024 on. <b>+ speed &amp; arm angle</b>: the same, also within about 1.5 mph and 5° of his arm angle, widened in fixed steps when too few pitches.</p>
          <p className="sb-q">Orange: better than the group by more than {LEVEL} runs (weighted). Blue: worse. Grey: within ±{LEVEL}.</p>
          <div className="sb-row"><button type="button" className="sb-btn" onClick={copy}>Copy CSV</button><span className="sb-foot" role="status">{msg ?? 'Columns: player_name, release_speed, arm_angle, ivb_in, hb_in, both gaps and R.'}</span></div>
        </section>
      </div>
      <section className="sb-card">
        <div className="sb-row" role="group" aria-label="Filter the board">
          {([['all', `All ${rows.length}`], ['ahead', `Ahead on both (${count('ahead')})`], ['behind', `Behind on both (${count('behind')})`], ['split', `They disagree (${count('split')})`]] as const).map(([k, l]) =>
            <button key={k} type="button" className="sb-chip" aria-pressed={filt === k} onClick={() => { setFilt(k); setAll(false) }}>{l}</button>)}
          <label className="sb-sort">Sort <select value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="mW">+ speed &amp; arm, weighted</option><option value="rrW">ride &amp; run, weighted</option><option value="n">pitches</option></select></label>
        </div>
        <div className="sb-scroll">
          <table className="sb-tbl">
            <thead><tr><th>Pitcher</th><th>Pitches</th><th>mph</th><th>Arm</th><th>Ride / run, in</th><th>His runs saved</th><th>vs ride &amp; run<small>gap · weighted</small></th><th>vs + speed &amp; arm<small>gap · weighted</small></th><th>R</th><th>Group<small>pitchers</small></th></tr></thead>
            <tbody>
              {(all ? shown : shown.slice(0, PAGE)).map(r => (
                <tr key={r.id} className={r.R < THIN_R ? 'thin' : undefined}>
                  <td><Link href={href(r.id)}><b>{r.name}</b></Link><small>{r.team}</small></td>
                  <td>{r.n.toLocaleString()}</td><td>{r.velo == null ? '—' : r.velo.toFixed(1)}</td><td>{r.slot == null ? '—' : `${r.slot.toFixed(0)}°`}</td>
                  <td>{r.ivb.toFixed(1)} / {r.hb.toFixed(1)}</td><td>{sg(r.own)}</td>
                  <td><span className="sb-pair"><i>{sg(r.rr)}</i><span className={`sb-w ${tone(r.rrW)}`}>{sg(r.rrW)}</span></span></td>
                  <td><span className="sb-pair"><i>{sg(r.m)}</i><span className={`sb-w ${tone(r.mW)}`}>{sg(r.mW)}</span></span></td>
                  <td>{r.R.toFixed(2)}</td><td>{r.groupPitchers ?? '—'}<small>{r.groupPitches == null ? '' : `${r.groupPitches.toLocaleString()} pitches`}</small></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="sb-row">{!all && shown.length > PAGE && <button type="button" className="sb-chip" onClick={() => setAll(true)}>Show all {shown.length}</button>}<span className="sb-foot">{all || shown.length <= PAGE ? shown.length : PAGE} of {shown.length} shown</span></div>
        <p className="sb-foot">Source: pitch_shape_pitch_fit, MLB {board.season}, {board.hand === 'L' ? 'left' : 'right'}-handed {lc}s with a result (274+ pitches with a run result). Runs saved per 100 pitches, + is better for the pitcher. What happened, not what comes next.</p>
      </section>
    </div>
  )
}

/** the agreement scatter: weighted gap vs ride & run across, vs + speed & arm angle up; drawn at real pixel size */
function Agree({ rows, href }: { rows: Row[]; href: (id: number) => string }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [tip, setTip] = useState<Row | null>(null)
  useEffect(() => {
    const el = box.current; if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const { w: W, h: H } = size, m = { l: 44, r: 12, t: 12, b: 40 }
  const lim = Math.max(0.5, ...rows.map(r => Math.max(Math.abs(r.rrW), Math.abs(r.mW)))) * 1.08
  const X = (v: number) => m.l + ((v + lim) / (2 * lim)) * (W - m.l - m.r)
  const Y = (v: number) => H - m.b - ((v + lim) / (2 * lim)) * (H - m.t - m.b)
  const ticks = [-1, -0.5, 0, 0.5, 1].filter(t => Math.abs(t) <= lim)
  return (
    <div className="sb-fig" ref={box} onPointerLeave={() => setTip(null)}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label="Scatter of each pitcher's weighted gap against the two comparison groups">
          <line x1={X(-lim)} y1={Y(-lim)} x2={X(lim)} y2={Y(lim)} stroke={C.lineStrong} strokeDasharray="4 4" />
          <line x1={X(0)} x2={X(0)} y1={m.t} y2={H - m.b} stroke={C.lineStrong} /><line y1={Y(0)} y2={Y(0)} x1={m.l} x2={W - m.r} stroke={C.lineStrong} />
          {W > 480 && ticks.map(t => <g key={t}><text x={X(t)} y={H - m.b + 14} textAnchor="middle">{sg(t, 1)}</text><text x={m.l - 6} y={Y(t) + 4} textAnchor="end">{sg(t, 1)}</text></g>)}
          <text x={(m.l + W - m.r) / 2} y={H - 6} textAnchor="middle">vs ride &amp; run, weighted runs per 100 →</text>
          <text transform={`translate(12 ${(m.t + H - m.b) / 2}) rotate(-90)`} textAnchor="middle">vs + speed &amp; arm angle →</text>
          <text x={W - m.r - 4} y={m.t + 12} textAnchor="end">ahead on both</text><text x={m.l + 4} y={H - m.b - 6}>behind on both</text>
          {rows.map(r => (
            <a key={r.id} href={href(r.id)} onPointerEnter={() => setTip(r)} onFocus={() => setTip(r)} aria-label={`${r.name}: ${sg(r.rrW)} against ride and run, ${sg(r.mW)} against speed and arm angle`}>
              <circle className={`sb-dot ${r.cat === 'ahead' ? 'up' : r.cat === 'behind' ? 'dn' : 'lv'}`} cx={X(r.rrW)} cy={Y(r.mW)} r={3 + Math.sqrt(r.n) / 10} opacity={r.R < THIN_R ? 0.35 : 0.85} />
            </a>
          ))}
        </svg>
      )}
      {tip && W > 0 && (
        <div className="sb-tip" style={{ left: Math.min(X(tip.rrW) + 12, W - 236), top: Math.max(Y(tip.mW) - 48, 0) }}>
          <b>{tip.name}</b> {tip.team} · {tip.n.toLocaleString()} pitches<br />
          His runs saved {sg(tip.own)} per 100<br />
          vs ride &amp; run {sg(tip.rr)} → weighted {sg(tip.rrW)}<br />
          vs + speed &amp; arm {sg(tip.m)} → weighted {sg(tip.mW)}<br />
          R {tip.R.toFixed(2)}
        </div>
      )}
    </div>
  )
}

const SB_CSS = `
.sb{--up:${C.orange};--upT:${C.orangeText};--upTint:${C.orangeTint};--dn:${C.blue};--dnT:${C.blueText};--dnTint:${C.blueTint};--lv:${C.stone}}
html[data-psd-theme="dark"] .sb{--up:#F2604A;--upT:#FF9A8A;--upTint:#3A2129}
.sb-top{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:16px;margin-bottom:16px}
.sb-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px}
.sb-card h3{margin:0 0 4px;font-size:18px;font-weight:800;color:${C.ink};text-wrap:balance}
.sb-q{margin:0 0 12px;font-size:14px;line-height:1.5;color:${C.body}}
.sb-foot{font-size:12px;color:${C.faint};margin:8px 0 0}
.sb-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
.sb-chip,.sb-btn,.sb-sort select{min-height:40px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:13px;font-weight:700;color:${C.ink};cursor:pointer}
.sb-chip[aria-pressed="true"]{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText}}
.sb-btn{background:${C.orange};border-color:${C.orange};color:${C.onOrange}}
.sb-chip:focus-visible,.sb-btn:focus-visible,.sb-sort select:focus-visible,.sb a:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.sb-sort{margin-left:auto;font-size:12px;color:${C.mute};display:flex;gap:6px;align-items:center}
.sb-fig{position:relative;height:clamp(300px,32vw,400px)}
.sb-fig svg text{font-size:11px;fill:${C.mute}}
.sb-dot.up{fill:var(--up)}.sb-dot.dn{fill:var(--dn)}.sb-dot.lv{fill:var(--lv)}
.sb-tip{position:absolute;pointer-events:none;background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px;padding:8px 10px;font-size:12.5px;line-height:1.5;color:${C.body};width:224px;z-index:3}
.sb-tip b{color:${C.ink};font-size:14px}
.sb-key{display:flex;flex-wrap:wrap;gap:14px;font-size:12px;color:${C.mute};margin-top:8px}
.sb-key i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px;vertical-align:-1px}.sb-key i.up{background:var(--up)}.sb-key i.dn{background:var(--dn)}.sb-key i.lv{background:var(--lv)}
.sb-scroll{overflow-x:auto}
.sb-tbl{border-collapse:collapse;width:100%;font-size:13.5px;font-variant-numeric:tabular-nums}
.sb-tbl th{font-size:12px;color:${C.mute};font-weight:700;text-align:right;padding:8px 10px;border-bottom:1px solid ${C.lineStrong};white-space:nowrap;vertical-align:bottom}
.sb-tbl th small,.sb-tbl td small{display:block;font-size:11.5px;font-weight:500;color:${C.faint}}
.sb-tbl td{padding:7px 10px;border-bottom:1px solid ${C.line};text-align:right;white-space:nowrap;color:${C.ink}}
.sb-tbl th:first-child,.sb-tbl td:first-child{text-align:left;position:sticky;left:0;background:${C.card};z-index:1}
.sb-tbl td a{color:${C.ink};text-decoration:none}.sb-tbl td a:hover b{text-decoration:underline}
.sb-tbl tr.thin td{opacity:.55}
.sb-pair{display:inline-flex;gap:6px;align-items:baseline}.sb-pair i{font-style:normal;font-size:12px;color:${C.faint}}
.sb-w{display:inline-block;min-width:54px;padding:2px 6px;border-radius:4px;font-weight:800;text-align:right}
.sb-w.up{background:var(--upTint);color:var(--upT)}.sb-w.dn{background:var(--dnTint);color:var(--dnT)}.sb-w.lv{background:${C.sand};color:${C.body}}
.sb-empty{padding:16px;border:1px dashed ${C.lineStrong};border-radius:6px;color:${C.mute}}
@media (max-width:900px){.sb-top{grid-template-columns:minmax(0,1fr)}.sb-sort{margin-left:0}.sb-chip,.sb-btn,.sb-sort select{min-height:44px}}
`
