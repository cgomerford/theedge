// src/components/pitch-shape/dash/PitcherReport.tsx
//
// The Pitcher report job of the four-job Pitch Shape Lab (mockup approved by George, 2026-12-10): one scroll per pitcher, written to work from or to share.
//   1. Arsenal: every pitch's average movement (pitcher's view), his arm-angle line, and movement against what his arm angle and speed usually give
//   2. Each pitch against BOTH comparison groups (ride & run; + speed & arm angle), raw and weighted, with thin groups flagged
//   3. Shape since 2024, by season
//   4. Peers on the chosen pitch: pitchers within 1.5 mph and 5 degrees of arm angle, coloured by how their results ran against their group
//   5. Why: the stored breakdown of the chosen pitch's gap (it adds up to the ride & run gap; said on the page)
//   6. Pitch pairs: an empty state until pitch-flight columns are stored
// A server component: plain SVG with a viewBox, no client code, nothing estimated. Descriptive only: what happened, never what comes next.
import Link from 'next/link'
import { C } from '@/components/team/ui'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import type { Board } from '@/lib/pitch-shape/results'
import MoreBelow from './MoreBelow'
import MovementCard from '@/components/pitching-lab/dashboard/MovementCard'
import type { PitcherReport as Report, ReportPitch } from '@/lib/pitch-shape/report'

/** the fit's minimum before his own runs saved are shown (pitches with a run result) */
const MIN_RESULT = 274
/** a pitch under this many pitches is greyed, as on the rest of the lab */
const THIN_PITCHES = 100
/** a matched group of fewer pitchers than this is flagged on the card */
const THIN_GROUP = 5
const LEVEL = 0.2
const BAR_FULL = 1.5

/** how many folded sections sit under the summary (keep in step with the Folds below) */
const FOLDS = 6
const nm = (t: string) => PITCH_NAMES[t] ?? t
const sg = (x: number | null | undefined, d = 2) => (x == null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(d)}`)
const f1 = (x: number | null | undefined) => (x == null ? '—' : x.toFixed(1))
const tone = (w: number | null) => (w == null ? 'lv' : w > LEVEL ? 'up' : w < -LEVEL ? 'dn' : 'lv')

export default function PitcherReport({ report, board, type, name, teamAbbr, peerHref }: {
  report: Report; board: Board | null; type: string; name: string; teamAbbr: string
  /** a pitcher's report address with __ID__ for his id */
  peerHref: string
}) {
  const { pitches, trail, season } = report
  if (!pitches.length) return <p className="pr-empty">The fit holds no {season} MLB pitches for {name} yet, so there is no report. Nothing is estimated in its place.</p>
  const main = pitches[0]
  const chosen = pitches.find(p => p.type === type) ?? main
  const slot = chosen.slot ?? main.slot
  return (
    <div className="pr" id="pr-report">
      <style>{PR_CSS}</style>
      <div className="pr-sum">
        <section className="pr-card pr-plotcard">
          <h3>Arsenal, {season}</h3>
          <p className="pr-q">The same movement plot as the Pitching Lab: his average for each pitch against the league range for his hand. Tap a pitch for detail.</p>
          <MovementCard playerId={report.pitcherId} season={season} />
        </section>
        <div className="pr-sumr">
        <div className="pr-kpis">
        <div><b>{report.total.toLocaleString()}</b><span>pitches in the fit, {season}</span></div>
        <div><b>{slot == null ? '—' : `${slot.toFixed(1)}°`}</b><span>arm angle ({nm(chosen.type).toLowerCase()})</span></div>
        <div><b>{Math.round((main.pitches / report.total) * 100)}%</b><span>{nm(main.type).toLowerCase()} share, his most used</span></div>
        <div><b>{pitches.filter(p => p.pitches >= THIN_PITCHES).length}</b><span>pitch types with {THIN_PITCHES}+ thrown</span></div>
      </div>

          <section className="pr-card pr-grow">
            <h3>Shapes and results</h3>
            <p className="pr-q">Each pitch&rsquo;s shape, then runs saved per 100 pitches and how that ran against each comparison group (weighted gap; + is better for him).</p>
            <div className="pr-scroll"><table className="pr-tbl">
              <thead><tr><th>Pitch</th><th>Share</th><th>mph</th><th>Ride</th><th>Run</th><th>Runs saved /100</th><th>vs ride &amp; run</th><th>vs + speed &amp; arm</th></tr></thead>
              <tbody>{pitches.map(p => {
                const thin = p.pitches < THIN_PITCHES
                const chip = (w: number | null) => (thin || w == null ? '—' : <span className={`pr-w ${tone(w)}`}>{sg(w)}</span>)
                return (
                  <tr key={p.type} className={thin ? 'thin' : undefined}>
                    <td><i className="pr-dot" style={{ background: pitchColor(p.type) }} /><b>{nm(p.type)}</b></td>
                    <td>{Math.round((p.pitches / report.total) * 100)}%</td><td>{f1(p.velo)}</td><td>{f1(p.ivb)}</td><td>{f1(p.hb)}</td>
                    <td>{thin ? '—' : sg(p.ownSaved)}</td><td>{chip(p.rideRun.weighted)}</td><td>{chip(p.matched.weighted)}</td>
                  </tr>)
              })}</tbody>
            </table></div>
            <p className="pr-foot">Pitches under {THIN_PITCHES} are greyed; runs saved need {MIN_RESULT}+ pitches with a result. Run is arm side positive.</p>
          </section>
        </div>
      </div>

      <div className="pr-more">
        <h2 className="pr-moreh">More on {name} <span>{FOLDS} sections below. Tap one to open it.</span></h2>

        <Fold title="Each pitch against its comparison groups" hint="His runs saved next to each group's, pitch by pitch.">
          <p className="pr-q">Runs saved per 100 pitches: his, then each group&rsquo;s. The bar is his weighted gap (gap × R); a full bar is ±{BAR_FULL} runs. + is better for him.</p>
          <div className="pr-cards">{pitches.filter(p => p.pitches >= THIN_PITCHES).map(p => <GroupCard key={p.type} p={p} />)}</div>
        </Fold>

        <Fold title="Movement against what his arm angle gives" hint="Ride and run versus the expected shape for his speed and arm angle.">
          <div className="pr-scroll"><table className="pr-tbl">
            <thead><tr><th>Pitch</th><th>n</th><th>Ride vs exp.</th><th>Run vs exp.</th></tr></thead>
            <tbody>{pitches.map(p => (
              <tr key={p.type} className={p.pitches < THIN_PITCHES ? 'thin' : undefined}>
                <td><i className="pr-dot" style={{ background: pitchColor(p.type) }} /><b>{nm(p.type)}</b></td><td>{p.pitches.toLocaleString()}</td>
                <td>{p.pitches < THIN_PITCHES ? '—' : sg(p.ivbVsExp, 1)}</td><td>{p.pitches < THIN_PITCHES ? '—' : sg(p.hbVsExp, 1)}</td>
              </tr>))}</tbody>
          </table></div>
          <p className="pr-foot">Expected movement: a fit of ride and run on arm angle and speed across every {report.hand === 'L' ? 'left' : 'right'}-hander&rsquo;s pitches of the type.</p>
        </Fold>

        <Fold title="Shape since 2024" hint="Season averages by pitch type.">
          <Trail trail={trail} />
        </Fold>

        <Fold title={`${nm(chosen.type)} peers: same speed and arm angle`} hint="Pitchers who throw it alike, coloured by how their results ran.">
          <Peers board={board} me={report.pitcherId} chosen={chosen} name={name} href={peerHref} />
        </Fold>

        <Fold title={`Why: ${nm(chosen.type).toLowerCase()}`} hint="The stored breakdown of his gap.">
          <Why p={chosen} />
        </Fold>

        <Fold title="Pitch pairs" hint="Empty until pitch-flight columns are stored.">
          <p className="pr-empty">How his pitches look alike out of the hand and split late (fastball and secondary separation, approach-angle gap) needs the pitch-flight columns (vx0, vy0, vz0, ax, ay, az), which are not stored yet. This section stays empty until they are.</p>
        </Fold>
      </div>
      <MoreBelow />
      <p className="pr-foot">Source: pitch_shape_pitch_fit and pitch_shape_pitcher, MLB {season}{teamAbbr ? `, ${name} (${teamAbbr})` : ''}. What happened, not what comes next.</p>
    </div>
  )
}

/** a closed section: the title and one-line hint stay visible as the cue; the body opens on tap (native details, no client code) */
function Fold({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <details className="pr-fold">
      <summary><span><b>{title}</b><small>{hint}</small></span><i aria-hidden>+</i></summary>
      <div className="pr-fb">{children}</div>
    </details>
  )
}

function Bar({ w }: { w: number | null }) {
  if (w == null) return <div className="pr-bar" />
  const pct = Math.min(Math.abs(w) / BAR_FULL, 1) * 50
  return <div className="pr-bar"><i className={tone(w)} style={w >= 0 ? { left: '50%', width: `${pct}%` } : { right: '50%', width: `${pct}%` }} /></div>
}

function GroupCard({ p }: { p: ReportPitch }) {
  const head = <><h4><i className="pr-dot" style={{ background: pitchColor(p.type) }} />{nm(p.type)}</h4><p className="pr-sub">{p.pitches.toLocaleString()} pitches · {f1(p.velo)} mph</p></>
  if (p.ownSaved == null) return <div className="pr-gc">{head}<p className="pr-empty">Fewer than {MIN_RESULT} pitches with a result, so his runs saved are not shown. Shape only.</p></div>
  const thin = p.matched.pitchers != null && p.matched.pitchers < THIN_GROUP
  return (
    <div className="pr-gc">
      {head}
      <div className="pr-line"><span>His runs saved per 100</span><b>{sg(p.ownSaved)}</b></div>
      <div className="pr-line"><span>Ride &amp; run group</span><span>{sg(p.rideRun.groupSaved)}</span></div>
      <Bar w={p.rideRun.weighted} />
      <div className="pr-line"><span className="pr-mute">gap {sg(p.rideRun.gap)} · weighted</span><span className={`pr-w ${tone(p.rideRun.weighted)}`}>{sg(p.rideRun.weighted)}</span></div>
      <div className="pr-line"><span>+ speed &amp; arm group {thin && <em className="pr-flag">group of {p.matched.pitchers} pitcher{p.matched.pitchers === 1 ? '' : 's'}</em>}</span><span>{sg(p.matched.groupSaved)}</span></div>
      <Bar w={p.matched.weighted} />
      <div className="pr-line"><span className="pr-mute">gap {sg(p.matched.gap)} · weighted</span><span className={`pr-w ${tone(p.matched.weighted)}`}>{sg(p.matched.weighted)}</span></div>
      <p className="pr-foot">R {p.R == null ? '—' : p.R.toFixed(2)} · matched group: {p.matched.pitchers ?? '—'} pitchers, {p.matched.pitches == null ? '—' : p.matched.pitches.toLocaleString()} pitches</p>
    </div>
  )
}

type Pt = { hb: number; ivb: number; c: string; r?: number; label?: string; faint?: boolean; ring?: boolean; href?: string; title?: string }
type Line = { c: string; pts: { hb: number; ivb: number }[] }
/** square movement plot, same inches on both axes; zoom fits the frame to the points, else the full +/-22 in frame */
function MovePlot({ pts, slot, zoom = false, lines = [] }: { pts: Pt[]; slot?: number | null; zoom?: boolean; lines?: Line[] }) {
  const S = 360, m = 30, side = S - 2 * m
  let cx = 0, cy = 0, L = 22
  if (zoom && pts.length) {
    const xs = pts.map(p => p.hb), ys = pts.map(p => p.ivb)
    cx = (Math.min(...xs) + Math.max(...xs)) / 2; cy = (Math.min(...ys) + Math.max(...ys)) / 2
    L = Math.max(4, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 2)
  }
  const X = (v: number) => m + ((v - cx + L) / (2 * L)) * side, Y = (v: number) => m + side - ((v - cy + L) / (2 * L)) * side
  const step = L > 12 ? 10 : L > 6 ? 4 : 2
  const ticks = (c: number) => { const t: number[] = []; for (let v = Math.ceil((c - L) / step) * step; v <= c + L; v += step) t.push(v); return t }
  const id = `pr-clip-${zoom ? 'z' : 'f'}-${pts.length}-${Math.round(cx * 10)}`
  return (
    <svg className="pr-plot" viewBox={`0 0 ${S} ${S}`} role="img" aria-label="Movement plot: ride up, arm-side run to the right, in inches">
      <defs><clipPath id={id}><rect x={m} y={m} width={side} height={side} /></clipPath></defs>
      <rect x={m} y={m} width={side} height={side} fill="none" stroke={C.line} />
      {ticks(cx).map(t => <g key={`x${t}`}><line x1={X(t)} x2={X(t)} y1={m} y2={m + side} stroke={C.line} /><text x={X(t)} y={m + side + 13} textAnchor="middle">{t}</text></g>)}
      {ticks(cy).map(t => <g key={`y${t}`}><line y1={Y(t)} y2={Y(t)} x1={m} x2={m + side} stroke={C.line} /><text x={m - 4} y={Y(t) + 3} textAnchor="end">{t}</text></g>)}
      {Math.abs(cx) < L && <line x1={X(0)} x2={X(0)} y1={m} y2={m + side} stroke={C.lineStrong} />}
      {Math.abs(cy) < L && <line y1={Y(0)} y2={Y(0)} x1={m} x2={m + side} stroke={C.lineStrong} />}
      {slot != null && <line clipPath={`url(#${id})`} x1={X(0)} y1={Y(0)} x2={X(80 * Math.cos((slot * Math.PI) / 180))} y2={Y(80 * Math.sin((slot * Math.PI) / 180))} stroke={C.mute} strokeWidth={1.2} strokeDasharray="5 4" />}
      {lines.map((l, i) => <polyline key={i} points={l.pts.map(p => `${X(p.hb)},${Y(p.ivb)}`).join(' ')} fill="none" stroke={l.c} strokeWidth={1.5} />)}
      {pts.map((p, i) => {
        const dot = <><circle cx={X(p.hb)} cy={Y(p.ivb)} r={p.r ?? 4} fill={p.c} opacity={p.faint ? 0.4 : 0.9} stroke={p.ring ? C.ink : 'none'} strokeWidth={p.ring ? 2 : 0} />{p.title && <title>{p.title}</title>}</>
        return p.href ? <a key={i} href={p.href}>{dot}</a> : <g key={i}>{dot}</g>
      })}
      {pts.filter(p => p.label).map((p, i) => <text key={`l${i}`} className="pr-lab" x={X(p.hb) + (p.r ?? 4) + 3} y={Y(p.ivb) + 4}>{p.label}</text>)}
      <text x={m + 4} y={m + 12}>↑ ride (IVB), in</text>
      <text x={m + side - 4} y={m + side - 5} textAnchor="end">arm side → run, in</text>
      {zoom && <text x={m + side} y={m - 6} textAnchor="end">zoomed: {(2 * L).toFixed(0)} in across</text>}
    </svg>
  )
}

function Trail({ trail }: { trail: Report['trail'] }) {
  const types = [...new Set(trail.filter(t => t.pitches >= THIN_PITCHES).map(t => t.type))]
  const seasons = [...new Set(trail.map(t => t.season))].sort()
  if (!types.length) return <p className="pr-empty">No season with {THIN_PITCHES}+ of any pitch on record.</p>
  const keep = trail.filter(t => types.includes(t.type) && t.pitches >= THIN_PITCHES && t.ivb != null && t.hb != null)
  const last = Math.max(...seasons)
  const pts: Pt[] = keep.map(t => ({ hb: t.hb as number, ivb: t.ivb as number, c: pitchColor(t.type), r: t.season === last ? 5 : 3.5, faint: t.season !== last, label: t.season === last ? nm(t.type) : '' }))
  const lines: Line[] = types.map(ty => ({ c: pitchColor(ty), pts: keep.filter(t => t.type === ty).sort((a, b) => a.season - b.season).map(t => ({ hb: t.hb as number, ivb: t.ivb as number })) })).filter(l => l.pts.length > 1)
  return (
    <>
      <p className="pr-q">Season averages, older seasons faint, {last} solid. Pitches with {THIN_PITCHES}+ thrown in a season.</p>
      <MovePlot pts={pts} zoom lines={lines} />
      <div className="pr-scroll"><table className="pr-tbl">
        <thead><tr><th>Pitch</th>{seasons.map(s => <th key={s}>{s}</th>)}</tr></thead>
        <tbody>{types.map(ty => (
          <tr key={ty}><td><i className="pr-dot" style={{ background: pitchColor(ty) }} /><b>{nm(ty)}</b></td>
            {seasons.map(s => { const t = trail.find(x => x.type === ty && x.season === s); return <td key={s}>{t && t.pitches >= THIN_PITCHES ? <>{f1(t.velo)} mph<small>{f1(t.ivb)} / {f1(t.hb)} in · {t.pitches.toLocaleString()}</small></> : t ? <span className="pr-mute">{t.pitches} thrown</span> : '—'}</td> })}
          </tr>))}</tbody>
      </table></div>
    </>
  )
}

function Peers({ board, me, chosen, name, href }: { board: Board | null; me: number; chosen: ReportPitch; name: string; href: string }) {
  const lc = nm(chosen.type).toLowerCase()
  const head = <h3>{nm(chosen.type)} peers: same speed and arm angle</h3>
  if (!board || chosen.velo == null || chosen.slot == null) return <section className="pr-card">{head}<p className="pr-empty">No {lc} board to compare against.</p></section>
  const peers = board.rows.filter(r => r.pitcherId !== me && r.velo != null && r.slot != null && Math.abs(r.velo - (chosen.velo as number)) <= 1.5 && Math.abs(r.slot - (chosen.slot as number)) <= 5)
  const scored = peers.filter(r => r.fit?.matched.weighted != null)
  const ahead = scored.filter(r => (r.fit?.matched.weighted ?? 0) > LEVEL)
  const avg = (k: 'ivb' | 'hb') => ahead.reduce((s, r) => s + r[k], 0) / (ahead.length || 1)
  const col = (w: number | null | undefined) => (tone(w ?? null) === 'up' ? 'var(--pr-up)' : tone(w ?? null) === 'dn' ? 'var(--pr-dn)' : C.stone)
  return (
    <section className="pr-card">
      {head}
      <p className="pr-q">
        {peers.length} {board.hand === 'L' ? 'left' : 'right'}-handers within 1.5 mph and 5° of him on the {lc}.
        {ahead.length >= 3 && chosen.ivb != null && chosen.hb != null ? <> The {ahead.length} whose results ran ahead of their matched group averaged {avg('ivb').toFixed(1)} in of ride and {avg('hb').toFixed(1)} in of run; his {lc} has {chosen.ivb.toFixed(1)} and {chosen.hb.toFixed(1)}.</> : null}
        {' '}What happened, not what would.
      </p>
      {peers.length ? (
        <>
          <MovePlot zoom pts={[...peers.map(r => ({ hb: r.hb, ivb: r.ivb, c: col(r.fit?.matched.weighted), r: 4.5, href: href.replace('__ID__', String(r.pitcherId)), title: `${r.name}: ${f1(r.ivb)} in ride, ${f1(r.hb)} in run, ${sg(r.fit?.matched.weighted)} weighted vs matched group` })),
            ...(chosen.ivb != null && chosen.hb != null ? [{ hb: chosen.hb, ivb: chosen.ivb, c: C.card, r: 6, ring: true, label: name.split(' ').slice(-1)[0] }] : [])]} />
          <div className="pr-key"><span><i style={{ background: 'var(--pr-up)' }} />results ahead of group</span><span><i style={{ background: 'var(--pr-dn)' }} />behind</span><span><i style={{ background: C.stone }} />within ±{LEVEL} or no result</span><span>ring = {name}</span></div>
        </>
      ) : <p className="pr-empty">No other pitcher on the {lc} board is that close in speed and arm angle.</p>}
    </section>
  )
}

const PARTS: [keyof NonNullable<ReportPitch['parts']>, string][] = [['veloSlot', 'Speed and arm angle'], ['aim', 'Where he aims'], ['scatter', 'How tightly he hits it'], ['usageCount', 'Usage by count'], ['platoon', 'Batter hands faced'], ['unexplained', 'Unexplained']]
function Why({ p }: { p: ReportPitch }) {
  const lc = nm(p.type).toLowerCase()
  if (!p.parts || p.rideRun.gap == null) return <section className="pr-card"><h3>Why: {lc}</h3><p className="pr-empty">No breakdown is stored for his {lc} (it needs {MIN_RESULT}+ pitches with a result).</p></section>
  const rows = PARTS.map(([k, l]) => [l, p.parts?.[k] ?? null] as const)
  const big = rows.filter(r => r[1] != null).sort((a, b) => Math.abs(b[1] as number) - Math.abs(a[1] as number))[0]
  const max = Math.max(0.3, ...rows.map(r => Math.abs(r[1] ?? 0)), Math.abs(p.rideRun.gap))
  return (
    <section className="pr-card">
      <h3>Why: {lc}</h3>
      <p className="pr-q">The parts sum to <b>{sg(p.rideRun.gap)}</b> runs per 100: his gap against the ride &amp; run group. Against the + speed &amp; arm group his gap is {sg(p.matched.gap)}; the breakdown is not yet built for that group. {big ? <>Largest part: {big[0].toLowerCase()} ({sg(big[1])}).</> : null}</p>
      <div className="pr-why">
        {[...rows, ['Gap', p.rideRun.gap] as const].map(([l, v]) => (
          <div key={l} className={l === 'Gap' ? 'tot' : undefined}><span>{l}</span>
            <div className="pr-wbar">{v != null && <i className={l === 'Gap' ? 'tot' : v >= 0 ? 'up' : 'dn'} style={v >= 0 ? { left: '50%', width: `${(Math.abs(v) / max) * 50}%` } : { right: '50%', width: `${(Math.abs(v) / max) * 50}%` }} />}</div>
            <b>{sg(v)}</b></div>
        ))}
      </div>
      <p className="pr-foot">Unexplained includes deception, defence and chance. Command cannot be measured from public data: there is no catcher target.</p>
    </section>
  )
}

const PR_CSS = `
.pr{--pr-up:${C.orange};--pr-upT:${C.orangeText};--pr-upTint:${C.orangeTint};--pr-dn:${C.blue};--pr-dnT:${C.blueText};--pr-dnTint:${C.blueTint};display:grid;gap:16px}
html[data-psd-theme="dark"] .pr{--pr-up:#F2604A;--pr-upT:#FF9A8A;--pr-upTint:#3A2129}
.pr-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.pr-kpis>div{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:12px 16px}
.pr-kpis b{display:block;font-size:28px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums}
.pr-kpis span{font-size:12px;color:${C.mute}}
.pr-sum{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:stretch}
.pr-plotcard{display:flex;flex-direction:column}.pr-plotcard .pr-plot{margin:auto;max-width:560px}
.pr-sumr{display:flex;flex-direction:column;gap:16px;min-width:0}.pr-grow{flex:1}
.pr-more{display:grid;gap:8px}
.pr-moreh{margin:16px 0 0;font-size:18px;font-weight:800;color:${C.ink}}.pr-moreh span{display:block;font-size:13px;font-weight:400;color:${C.mute};margin-top:2px}
.pr-fold{background:${C.card};border:1px solid ${C.line};border-radius:6px;min-width:0}
.pr-fold>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:56px;padding:8px 16px}
.pr-fold>summary::-webkit-details-marker{display:none}
.pr-fold>summary b{display:block;font-size:16px;font-weight:800;color:${C.ink}}.pr-fold>summary small{display:block;font-size:13px;color:${C.mute}}
.pr-fold>summary i{font-style:normal;font-size:22px;font-weight:800;color:${C.orangeText};width:44px;text-align:center;flex:none}
.pr-fold[open]>summary i{transform:rotate(45deg)}
.pr-fold>summary:focus-visible{outline:2px solid ${C.orange};outline-offset:-2px}
.pr-fb{padding:0 16px 16px;display:grid;gap:12px}
.pr-fb .pr-card{border:0;padding:0}.pr-fb .pr-card>h3{display:none}
.pr-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}
.pr-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px;min-width:0}
.pr-card h3{margin:0 0 4px;font-size:18px;font-weight:800;color:${C.ink}}
.pr-q{margin:0 0 12px;font-size:14px;line-height:1.5;color:${C.body}}
.pr-foot{font-size:12px;color:${C.faint};margin:8px 0 0}
.pr-mute{color:${C.faint}}
.pr-empty{padding:12px 16px;border:1px dashed ${C.lineStrong};border-radius:6px;color:${C.mute};font-size:14px;line-height:1.5;margin:0}
.pr-plot{display:block;width:100%;max-width:460px;margin:0 auto}
.pr-plot text{font-size:10px;fill:${C.mute}}
.pr-plot text.pr-lab{font-size:11px;font-weight:800;fill:${C.ink}}
.pr-plot a:focus-visible circle{stroke:${C.orange};stroke-width:3}
.pr-scroll{overflow-x:auto}
.pr-tbl{border-collapse:collapse;width:100%;font-size:13.5px;font-variant-numeric:tabular-nums}
.pr-tbl th{font-size:12px;color:${C.mute};font-weight:700;text-align:right;padding:8px;border-bottom:1px solid ${C.lineStrong};white-space:nowrap}
.pr-tbl td{padding:8px;border-bottom:1px solid ${C.line};text-align:right;white-space:nowrap;color:${C.ink}}
.pr-tbl td small{display:block;font-size:11.5px;color:${C.faint}}
.pr-tbl th:first-child,.pr-tbl td:first-child{text-align:left;position:sticky;left:0;background:${C.card}}
.pr-tbl tr.thin td{opacity:.5}
.pr-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}
.pr-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}
.pr-gc{border:1px solid ${C.line};border-radius:6px;padding:12px}
.pr-gc h4{margin:0;font-size:16px;font-weight:800;color:${C.ink}}
.pr-sub{margin:0 0 8px;font-size:12px;color:${C.mute}}
.pr-line{display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:13.5px;color:${C.body};margin:4px 0;font-variant-numeric:tabular-nums}
.pr-line b{color:${C.ink}}
.pr-bar{position:relative;height:16px;background:${C.sand};border-radius:3px;margin:4px 0}
.pr-bar::after{content:"";position:absolute;left:50%;top:-2px;bottom:-2px;width:1px;background:${C.ink}}
.pr-bar i{position:absolute;top:0;bottom:0;border-radius:2px}
.pr-bar i.up,.pr-wbar i.up{background:var(--pr-up)}.pr-bar i.dn,.pr-wbar i.dn{background:var(--pr-dn)}.pr-bar i.lv{background:${C.stone}}
.pr-w{display:inline-block;min-width:54px;padding:2px 6px;border-radius:4px;font-weight:800;text-align:right}
.pr-w.up{background:var(--pr-upTint);color:var(--pr-upT)}.pr-w.dn{background:var(--pr-dnTint);color:var(--pr-dnT)}.pr-w.lv{background:${C.sand};color:${C.body}}
.pr-flag{font-style:normal;font-size:11.5px;font-weight:700;padding:1px 6px;border-radius:4px;background:${C.blueTint};color:${C.blueText};margin-left:4px}
.pr-key{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:${C.mute};margin-top:8px}
.pr-key i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px;vertical-align:-1px}
.pr-why>div{display:grid;grid-template-columns:180px minmax(0,1fr) 56px;gap:12px;align-items:center;font-size:13.5px;color:${C.body};padding:4px 0}
.pr-why>div.tot{font-weight:800;color:${C.ink};border-top:1px solid ${C.line};margin-top:4px;padding-top:8px}
.pr-why b{text-align:right;color:${C.ink};font-variant-numeric:tabular-nums}
.pr-wbar{position:relative;height:14px}.pr-wbar::after{content:"";position:absolute;left:50%;top:-3px;bottom:-3px;width:1px;background:${C.lineStrong}}
.pr-wbar i{position:absolute;top:0;bottom:0;border-radius:2px}.pr-wbar i.tot{background:${C.ink}}
@media (max-width:900px){.pr-sum{grid-template-columns:minmax(0,1fr)}.pr-two{grid-template-columns:minmax(0,1fr)}.pr-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.pr-why>div{grid-template-columns:120px minmax(0,1fr) 52px}}
`
