// src/components/pitch-shape/ShapeExportPortrait.tsx
//
// The Pitch Shape Lab pitcher card, 4:5 (1080 x 1350), as one picture that explains itself: a Shape Score dial; the pitch's movement drawn as an arrow beside the league whiff map with his spot on it; his speed, ride, run and arm
// angle as bars against every league pitcher of the same pitch (percentile); his results against what his shape has produced as paired bars; and the reasons as labelled strips. Plain data in, no hooks, so the PNG is exactly what the
// page previews. `map` is the page's canvas map (passed in so this file does not import the card that imports it). Red Hat Display via the CSS variable only; the fixed footer and handle. Describes what has happened with the
// sample behind it; not a forecast.

import { FOOTER_TEXT, GT, HANDLE } from '@/lib/graphics/constants'
import { SANS } from '@/components/team/ui'
import { BreakArrow, PctBar } from '@/components/similar-pitchers/TradeGraphics'
import { teamTheme } from '@/components/similar-pitchers/SimilarTradeCard'
import type { Dist } from '@/lib/similar-pitchers/types'
import type { ExportData } from './ShapeExportCard'

const ORANGE_TEXT = '#B83A0E'
const kick: React.CSSProperties = { fontSize: 14, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: ORANGE_TEXT }
const TONE = { good: '#13694F', bad: '#A8391F', level: '#5b5347' } as const
const STATUS: Record<ExportData['factors'][number]['status'], { word: string; bg: string; fg: string }> = {
  explains: { word: 'Part of the gap', bg: '#FBE6E1', fg: '#A8391F' }, helps: { word: 'Helping him', bg: '#E3F3EC', fg: '#13694F' },
  small: { word: 'Not the cause', bg: '#F1EEE6', fg: '#5b5347' }, note: { word: 'Worth noting', bg: '#FFF4CC', fg: '#7A5B00' }, unknown: { word: 'No read', bg: '#F1EEE6', fg: '#8a8275' },
}

/** the Shape Score on a 0 to 100 dial: a half circle that fills to the score, ticked every 25 */
export function ScoreGauge({ score, word }: { score: number | null; word: string | null }) {
  const W = 350, H = 200, cx = W / 2, cy = 165, R = 130
  const pt = (v: number, r = R) => { const a = Math.PI * (1 - v / 100); return { x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) } }
  const arc = (v0: number, v1: number, r = R) => { const a = pt(v0, r), b = pt(v1, r); return `M ${a.x} ${a.y} A ${r} ${r} 0 0 1 ${b.x} ${b.y}` }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={score == null ? 'No Shape Score' : `Shape Score ${score} out of 100`}>
      <path d={arc(0, 100)} fill="none" stroke="var(--x9-dk-E7E2D8, #E7E2D8)" strokeWidth={26} strokeLinecap="round" />
      {score != null && score > 0 && <path d={arc(0, Math.max(1, score))} fill="none" stroke={GT.accent} strokeWidth={26} strokeLinecap="round" />}
      {[0, 25, 50, 75, 100].map(v => { const a = pt(v, R + 24), b = pt(v, R - 22); return <line key={v} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--x9-card, #fff)" strokeWidth={3} strokeOpacity={v === 0 || v === 100 ? 0 : 1} /> })}
      {[0, 50, 100].map(v => { const t = pt(v, R + 30); return <text key={v} x={t.x} y={t.y + 5} textAnchor="middle" fontSize={14} fontWeight={800} fill={GT.muted}>{v}</text> })}
      <text x={cx} y={cy - 18} textAnchor="middle" fontSize={84} fontWeight={800} letterSpacing="-0.03em" fill={GT.ink}>{score ?? '—'}</text>
      <text x={cx} y={cy + 14} textAnchor="middle" fontSize={17} fontWeight={800} letterSpacing=".12em" fill={GT.muted}>SHAPE SCORE</text>
      {word && <text x={cx} y={H - 2} textAnchor="middle" fontSize={20} fontWeight={800} fill={ORANGE_TEXT}>{word}</text>}
    </svg>
  )
}

/** one result: his bar (coloured by whether it is good or bad for him) over the bar for what his shape has produced */
function PairBar({ s }: { s: ExportData['stats'][number] }) {
  const max = Math.max(Math.abs(s.a ?? 0), Math.abs(s.b ?? 0), 1e-9) * 1.2
  const bar = (v: number | null, c: string, text: string, bold: boolean) => (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 74px', gap: 8, alignItems: 'center' }}>
      <div style={{ height: 15, background: 'var(--x9-dk-EDE8DC, #EDE8DC)', borderRadius: 4, overflow: 'hidden' }}><div style={{ width: `${v == null ? 0 : Math.min(100, (Math.abs(v) / max) * 100)}%`, height: '100%', background: c, borderRadius: 4 }} /></div>
      <span style={{ fontSize: 17, fontWeight: bold ? 800 : 600, color: bold ? TONE[s.tone] : GT.muted, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{text}</span>
    </div>
  )
  return (
    <div style={{ marginBottom: 9 }}>
      <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 2 }}>{s.label}</div>
      {bar(s.a, TONE[s.tone], s.his, true)}
      <div style={{ height: 3 }} />
      {bar(s.b, '#B7B0A0', s.shape, false)}
    </div>
  )
}

export default function ShapeExportPortrait({ d, map }: { d: ExportData; map: React.ReactNode | null }) {
  const theme = teamTheme(d.team)
  const pn = d.pitchName.toLowerCase()
  const verdictWord = d.verdict === 'ahead' ? 'Outperforming his shape' : d.verdict === 'behind' ? 'Underperforming his shape' : d.verdict === 'level' ? 'In line with his shape' : null
  const verdictCol = d.verdict === 'ahead' ? '#13694F' : d.verdict === 'behind' ? '#A8391F' : '#5b5347'
  const verdictBg = d.verdict === 'ahead' ? '#E3F3EC' : d.verdict === 'behind' ? '#FBE6E1' : '#F1EEE6'
  const stats = d.stats.slice(0, 4)
  const factors = d.factors.filter(f => f.status !== 'unknown').sort((a, b) => (a.status === 'explains' ? 0 : a.status === 'note' ? 1 : a.status === 'helps' ? 2 : 3) - (b.status === 'explains' ? 0 : b.status === 'note' ? 1 : b.status === 'helps' ? 2 : 3)).slice(0, 6)
  const ph = d.physical
  const who = d.hand === 'L' ? 'lefties' : 'righties'
  const rows: { label: string; k: 'velo' | 'ivb' | 'hb' | 'arm'; v: number | null; text: string; dist: Dist | undefined; hi: string; lo: string }[] = ph ? [
    { label: 'Speed', k: 'velo', v: ph.velo, text: ph.velo == null ? '—' : `${ph.velo.toFixed(1)} mph`, dist: ph.dist.velo, hi: 'faster than', lo: 'slower than' },
    { label: 'Ride', k: 'ivb', v: ph.ivb, text: `${ph.ivb < 0 ? '−' : ''}${Math.abs(ph.ivb).toFixed(1)} in`, dist: ph.dist.ivb, hi: 'more ride than', lo: 'less ride than' },
    { label: 'Run', k: 'hb', v: ph.hb, text: `${ph.hb < 0 ? '−' : ''}${Math.abs(ph.hb).toFixed(1)} in`, dist: ph.dist.hb, hi: 'more arm-side run than', lo: 'less arm-side run than' },
    { label: 'Arm angle', k: 'arm', v: ph.slot, text: ph.slot == null ? '—' : `${Math.round(ph.slot)}°`, dist: ph.dist.arm, hi: 'higher slot than', lo: 'lower slot than' },
  ] : []
  return (
    <div data-graphic-root style={{ width: 1080, height: 1350, overflow: 'hidden', boxSizing: 'border-box', background: GT.paper, color: GT.ink, fontFamily: SANS, display: 'flex', flexDirection: 'column' }}>
      {/* header */}
      <div style={{ background: theme.bg, color: theme.fg, padding: '20px 46px 18px', flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 800, fontSize: 34, letterSpacing: '-.02em' }}>x9Lab</span>
          <span style={{ fontSize: 15, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', background: '#FDE047', color: GT.ink, padding: '4px 11px', borderRadius: 4 }}>Pitch Shape Lab · {d.hand === 'R' ? 'RHP' : 'LHP'} · {d.team} · {d.season}</span>
        </div>
        <div style={{ fontWeight: 900, fontSize: 70, lineHeight: 1, letterSpacing: '-.035em', margin: '10px 0 0' }}>{d.name} <span style={{ opacity: 0.85 }}>{pn}</span></div>
      </div>

      <div style={{ padding: '14px 46px 0', display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0 }}>
        {/* score + the read */}
        <div style={{ display: 'grid', gridTemplateColumns: '350px 1fr', gap: 20, alignItems: 'center' }}>
          <ScoreGauge score={d.score} word={d.shapeWord} />
          <div>
            {verdictWord && <div style={{ display: 'inline-block', background: verdictBg, color: verdictCol, fontWeight: 800, fontSize: 22, padding: '5px 14px', borderRadius: 6, marginBottom: 8 }}>{verdictWord}</div>}
            <div style={{ fontSize: 27, fontWeight: 700, lineHeight: 1.22 }}>{d.headline}</div>
          </div>
        </div>

        {/* the pitch: movement, league map, physical bars */}
        <div style={{ display: 'grid', gridTemplateColumns: '404px 1fr', gap: 24, alignItems: 'start' }}>
          <div>
            {map ? (
              <>
                <div style={{ ...kick, marginBottom: 4 }}>Where it sits among league {pn}s</div>
                {map}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 5, fontSize: 12.5, color: GT.muted }}>
                  <span>fewer whiffs</span><span style={{ flex: 1, maxWidth: 120, height: 8, borderRadius: 4, background: 'linear-gradient(90deg,#5C6B73,var(--x9-dk-EDE8DC, #EDE8DC),#D95D39)' }} /><span>more whiffs than average</span>
                </div>
                <div style={{ fontSize: 12.5, color: GT.muted, lineHeight: 1.3, marginTop: 2 }}>Ride up, run toward the arm side. Ringed dot: his average {pn}; small dots: each of his.</div>
              </>
            ) : (
              <>
                <div style={{ ...kick, marginBottom: 4 }}>How his {pn} moves</div>
                <BreakArrow type={pitchCodeOf(d.pitchName)} his={{ hb: ph?.hb ?? null, ivb: ph?.ivb ?? null }} w={176} h={176} scale={404 / 176} />
                <div style={{ fontSize: 13, color: GT.muted, lineHeight: 1.3, marginTop: 4 }}>From where a spin-free pitch would be to where his {pn} ends up: up is ride, right is run toward his arm side, in inches.</div>
              </>
            )}
          </div>
          <div>
            <div style={{ ...kick, marginBottom: 4 }}>What the pitch does</div>
            {map && <div style={{ display: 'grid', gridTemplateColumns: '196px 1fr', gap: 16, alignItems: 'center' }}>
              <BreakArrow type={pitchCodeOf(d.pitchName)} his={{ hb: ph?.hb ?? null, ivb: ph?.ivb ?? null }} w={176} h={176} scale={1.1} />
              <div style={{ fontSize: 14.5, lineHeight: 1.35, color: 'var(--x9-dk-3D382F, #3d382f)' }}>The arrow runs from where a spin-free pitch would be to where his {pn} ends up: up is ride, right is run toward his arm side.</div>
            </div>}
            <div style={{ marginTop: 10 }}>
              {rows.map(r => (
                <div key={r.label} style={{ display: 'grid', gridTemplateColumns: '86px 110px 1fr', gap: 8, alignItems: 'center', height: 44 }}>
                  <span style={{ fontSize: 17, fontWeight: 800 }}>{r.label}</span>
                  <PctBar k={r.k} his={r.v} comp={null} dist={r.dist} w={108} />
                  <span style={{ fontSize: 15, lineHeight: 1.15 }}><b style={{ fontSize: 19 }}>{r.text}</b>{r.dist ? <span style={{ color: GT.muted, fontSize: 12.5 }}> · {r.dist.pct >= 50 ? r.hi : r.lo} {Math.round(r.dist.pct >= 50 ? r.dist.pct : 100 - r.dist.pct)}% of {who}</span> : null}</span>
                </div>
              ))}
              <div style={{ fontSize: 11.5, color: GT.muted, marginTop: 2 }}>Bars run from the 2nd to the 98th percentile of {d.levelLabel} {pn}s{ph ? ` (${ph.nLeague} pitchers)` : ''}; the dot is him, the tick is the median.</div>
            </div>
          </div>
        </div>

        {/* results vs shape + reasons */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 26, alignItems: 'start' }}>
          <div>
            <div style={{ ...kick, marginBottom: 6 }}>His results, and what his shape has produced</div>
            {stats.map(s => <PairBar key={s.label} s={s} />)}
            <div style={{ display: 'flex', gap: 14, fontSize: 12.5, color: GT.muted }}><span><i style={{ display: 'inline-block', width: 12, height: 12, background: 'var(--x9-dk-13694F, #13694F)', borderRadius: 3, verticalAlign: -1 }} /> him (green is good for him, red is not)</span><span><i style={{ display: 'inline-block', width: 12, height: 12, background: '#B7B0A0', borderRadius: 3, verticalAlign: -1 }} /> his shape</span></div>
          </div>
          <div>
            <div style={{ ...kick, marginBottom: 6 }}>Why the results look this way</div>
            <div style={{ display: 'grid', gap: 7 }}>
              {factors.length === 0 ? <div style={{ fontSize: 15, color: GT.muted }}>The breakdown loads with the pitcher’s page.</div> : factors.map(f => (
                <div key={f.label} style={{ display: 'grid', gridTemplateColumns: '8px 1fr', background: STATUS[f.status].bg, borderRadius: 8, overflow: 'hidden' }}>
                  <i style={{ background: STATUS[f.status].fg, display: 'block' }} />
                  <div style={{ padding: '6px 12px' }}>
                    <div style={{ fontWeight: 800, fontSize: 17, color: STATUS[f.status].fg, lineHeight: 1.15 }}>{f.label}</div>
                    <div style={{ fontSize: 14, color: 'var(--x9-dk-3A352C, #3a352c)', lineHeight: 1.2 }}>{STATUS[f.status].word}{f.number ? ` · ${f.number}` : ''}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div style={{ marginTop: 'auto', borderTop: `2px solid ${GT.ink}`, padding: '7px 0 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16 }}>
          <span style={{ fontSize: 16, fontWeight: 500 }}>{FOOTER_TEXT}</span>
          <span style={{ fontWeight: 800, fontSize: 22, color: GT.accent, whiteSpace: 'nowrap' }}>{HANDLE}</span>
        </div>
      </div>
    </div>
  )
}

/** the pitch's code for the colour of the arrow, from the label the card carries (e.g. "Four-seam" -> FF); an unknown name gets the neutral colour */
export function pitchCodeOf(name: string): string {
  const m: Record<string, string> = { 'four-seam': 'FF', sinker: 'SI', cutter: 'FC', slider: 'SL', sweeper: 'ST', slurve: 'SV', curveball: 'CU', 'knuckle-curve': 'KC', 'slow curve': 'CS', changeup: 'CH', splitter: 'FS', forkball: 'FO' }
  return m[name.toLowerCase()] ?? 'UN'
}
