// src/components/pitch-shape/ShapeExportPortrait.tsx
//
// The Pitch Shape Lab portrait X card, 4:5 (1080 x 1350), matching the v3 mockup:
//   - Header: Pitch Shape Lab kicker, x9Lab wordmark, Name's pitch (orange accent), verdict tag and 1-line read.
//   - Top hero split: League whiff heatmap (MapCanvas) on the left; Pitching Lab ReleaseFigure + release specs + 4 percentile MeasureTiles on the right.
//   - Middle band: 2x2 PairLine dumbbell dot-plots (Him vs His shape vs League) for Runs saved/100, wOBA, xwOBA and Whiffs/swing.
//   - Bottom split: Monthly Season Shape Trends (Velocity + Break from pitch_shape_monthly) on the left; Why the Line Lags His Shape (uniform 1px hairline rows) on the right.
//   - Fixed footer and handle (src/lib/graphics/constants.ts). Plain data in, no hooks, Red Hat Display only. Descriptive only, not a forecast.

import { FOOTER_TEXT, GT, HANDLE, OT } from '@/lib/graphics/constants'
import { C, SANS } from '@/components/team/ui'
import { ReleaseFigure } from '@/components/pitching-lab/dashboard/ArsenalCharts'
import { BreakArrow } from '@/components/similar-pitchers/TradeGraphics'
import { HEAT_COLORS } from './heatGrid'
import type { ReleaseSpot } from '@/lib/pitching-lab/arsenal'
import type { ExportData } from './ShapeExportCard'

const TONE = { good: '#137959', bad: '#9E3119', level: '#5B5347' } as const
const STATUS: Record<ExportData['factors'][number]['status'], { word: string; fg: string }> = {
  explains: { word: 'Part of the gap', fg: '#9E3119' },
  helps: { word: 'Helping him', fg: '#137959' },
  small: { word: 'Not the cause', fg: '#7B7266' },
  note: { word: 'Worth noting', fg: '#C83B0E' },
  unknown: { word: 'No read', fg: '#9A9083' },
}
const SWEEP_CODES = new Set(['SL', 'ST', 'SV', 'FC'])

const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10 > 3 ? 0 : n % 10]}`
const signed = (v: number, digits = 1) => `${v >= 0 ? '+' : '-'}${Math.abs(v).toFixed(digits)}`

const KICKER: React.CSSProperties = {
  fontSize: 13, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.orangeText,
}
const CARD: React.CSSProperties = {
  background: C.card, border: `1px solid ${C.lineStrong}`, borderRadius: 10, padding: '16px 18px', display: 'flex', flexDirection: 'column',
}

function PortraitMeasureTile({ label, value, unit, pct, delta, deltaMuted }: {
  label: string; value: string; unit: string; pct: number | null; delta?: string | null; deltaMuted?: boolean
}) {
  return (
    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
        <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.mute }}>{label}</span>
        {delta && <span style={{ fontSize: 11, fontWeight: deltaMuted ? 600 : 800, color: deltaMuted ? C.mute : C.orangeText, whiteSpace: 'nowrap' }}>{delta}</span>}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 3 }}>
        <b style={{ fontSize: 27, lineHeight: 1, letterSpacing: '-.02em', fontWeight: 900, color: C.ink, fontVariantNumeric: 'tabular-nums' }}>{value}</b>
        {unit && <span style={{ fontSize: 14, fontWeight: 700, color: C.body }}>{unit}</span>}
      </div>
      {pct != null && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 34px', gap: 8, alignItems: 'center', marginTop: 2 }}>
          <div style={{ position: 'relative', height: 8, borderRadius: 4, background: C.sand }}>
            <div style={{ width: `${Math.max(3, Math.min(100, pct))}%`, height: 8, borderRadius: 4, background: pct < 35 ? C.blue : C.orange }} />
            <div style={{ position: 'absolute', left: '50%', top: -3, width: 2, height: 14, background: C.stone, borderRadius: 1 }} />
          </div>
          <span style={{ fontSize: 13, fontWeight: 800, color: C.ink, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{ord(Math.round(pct))}</span>
        </div>
      )}
    </div>
  )
}

function PortraitPairLine({ s, W = 468 }: { s: ExportData['stats'][number]; W?: number }) {
  const a = s.a, b = s.b
  const rawDiff = a != null && b != null ? a - b : null
  const fmtDiff =
    rawDiff == null
      ? null
      : s.label.toLowerCase().includes('whiff')
        ? `${rawDiff >= 0 ? '+' : '-'}${Math.abs(rawDiff * 100).toFixed(1)} pts`
        : s.label.toLowerCase().includes('runs')
          ? `${rawDiff >= 0 ? '+' : '-'}${Math.abs(rawDiff).toFixed(2)}`
          : `${rawDiff >= 0 ? '+' : '-'}${Math.abs(rawDiff).toFixed(3).replace(/^0/, '')}`
  const head = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
      <span style={{ fontWeight: 800, fontSize: 15, color: C.ink }}>{s.label}</span>
      <span style={{ fontSize: 13.5, fontWeight: 600, color: C.mute, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        him <b style={{ fontWeight: 900, color: TONE[s.tone] }}>{s.his}</b> · shape <b style={{ fontWeight: 800, color: C.ink }}>{s.shape}</b>
        {fmtDiff && <b style={{ fontWeight: 800, color: TONE[s.tone], marginLeft: 5 }}>({fmtDiff})</b>}
      </span>
    </div>
  )
  if (a == null || b == null) return <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{head}</div>
  const mid = (a + b) / 2
  const half = Math.max(Math.abs(a - b) * 1.5, s.band * 2, s.c != null ? Math.abs(s.c - mid) * 1.15 : 0)
  const x = (v: number) => 14 + ((v - (mid - half)) / (2 * half)) * (W - 28)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {head}
      <svg width={W} height={22} viewBox={`0 0 ${W} 22`} role="img" aria-label={`${s.label}: him ${s.his}, his shape ${s.shape}`} style={{ display: 'block', width: '100%', height: 'auto' }}>
        <line x1={14} y1={11} x2={W - 14} y2={11} stroke={OT.border} strokeWidth={2} />
        <line x1={x(a)} y1={11} x2={x(b)} y2={11} stroke={s.tone === 'bad' ? C.bad : s.tone === 'good' ? C.good : C.stone} strokeWidth={6} strokeLinecap="round" strokeOpacity={0.55} />
        {s.c != null && <line x1={x(s.c)} y1={4} x2={x(s.c)} y2={18} stroke={C.stone} strokeWidth={3} />}
        <circle cx={x(b)} cy={11} r={7} fill={C.card} stroke={C.ink} strokeWidth={2.8} />
        <circle cx={x(a)} cy={11} r={7.5} fill={C.orange} stroke={C.card} strokeWidth={2} />
      </svg>
    </div>
  )
}

function TrendSparkline({ label, months, values, leagueAvg, unit }: {
  label: string; months: string[]; values: number[]; leagueAvg: number | null; unit: string
}) {
  const W = 384, H = 92, padL = 32, padR = 16, padT = 16, padB = 18
  const pw = W - padL - padR, ph = H - padT - padB
  const all = leagueAvg != null ? [...values, leagueAvg] : values
  const span = Math.max(Math.max(...all) - Math.min(...all), 0.6)
  const vMin = Math.min(...all) - span * 0.18
  const vMax = Math.max(...all) + span * 0.22
  const sx = (i: number) => padL + (values.length > 1 ? (i / (values.length - 1)) * pw : pw / 2)
  const sy = (v: number) => padT + ((vMax - v) / (vMax - vMin)) * ph
  const first = values[0], last = values[values.length - 1], diff = last - first
  const pts = values.map((v, i) => `${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join(' ')
  return (
    <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '9px 12px 6px', display: 'flex', flexDirection: 'column', gap: 3 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>{label}</span>
        <span style={{ fontSize: 12, fontWeight: 800, color: Math.abs(diff) < 0.15 ? C.mute : C.orangeText, fontVariantNumeric: 'tabular-nums' }}>
          {months[0]} {first.toFixed(1)}{unit} to {months[months.length - 1]} {last.toFixed(1)}{unit} ({signed(diff, 1)})
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }} role="img" aria-label={`${label} monthly trend`}>
        {leagueAvg != null && (
          <>
            <line x1={padL} y1={sy(leagueAvg)} x2={W - padR} y2={sy(leagueAvg)} stroke={C.stone} strokeWidth={1.2} strokeDasharray="4 3" />
            <text x={padL - 4} y={sy(leagueAvg) + 3} textAnchor="end" fontSize={9.5} fontWeight={700} fill={C.faint}>MLB</text>
          </>
        )}
        <polyline points={pts} fill="none" stroke={C.orange} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
        {values.map((v, i) => {
          const cx = sx(i), cy = sy(v), isEnd = i === 0 || i === values.length - 1
          return (
            <g key={`${months[i]}-${i}`}>
              <circle cx={cx} cy={cy} r={isEnd ? 4.2 : 2.8} fill={isEnd ? C.orange : C.card} stroke={C.orange} strokeWidth={2} />
              {isEnd && <text x={cx} y={cy - 8} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={C.ink}>{v.toFixed(1)}{unit}</text>}
              <text x={cx} y={H - 3} textAnchor="middle" fontSize={10} fontWeight={700} fill={C.mute}>{months[i]}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export default function ShapeExportPortrait({ d, map }: { d: ExportData; map: React.ReactNode | null }) {
  const pn = d.pitchName.toLowerCase()
  const code = pitchCodeOf(d.pitchName)
  const isSweep = SWEEP_CODES.has(code)
  const ph = d.physical
  const sd = d.slotDelta

  const verdictWord = d.verdict === 'ahead' ? 'Results ahead of his shape' : d.verdict === 'behind' ? 'Results behind his shape' : d.verdict === 'level' ? 'Results in line with his shape' : null
  const verdictCol = d.verdict === 'ahead' ? C.goodText : d.verdict === 'behind' ? C.badText : C.body
  const verdictBg = d.verdict === 'ahead' ? C.goodTint : d.verdict === 'behind' ? C.badTint : C.sand
  const verdictBorder = d.verdict === 'ahead' ? '#B9E2D2' : d.verdict === 'behind' ? '#F2CBC2' : C.lineStrong

  const stats = d.stats.slice(0, 4)
  const factors = d.factors
    .filter(f => f.status !== 'unknown')
    .sort((a, b) => (a.status === 'explains' ? 0 : a.status === 'note' ? 1 : a.status === 'helps' ? 2 : 3) - (b.status === 'explains' ? 0 : b.status === 'note' ? 1 : b.status === 'helps' ? 2 : 3))
    .slice(0, 3)

  const releaseSpots: ReleaseSpot[] = (d.release ?? []).map(r => ({
    code: r.code, n: r.n, x: r.x, z: r.z, arm: r.arm, ext: r.ext, pts: [],
  }))
  const primaryRel = releaseSpots[0] ?? null
  const armDeg = primaryRel?.arm ?? ph?.slot ?? null
  const armDiff = armDeg != null && sd?.leagueAvgArm != null ? Math.round(armDeg - sd.leagueAvgArm) : null
  const hasTrends = Boolean(d.trends && d.trends.months.length >= 2)

  // Key break trend: horizontal sweep magnitude for sweepers/sliders/cutters, induced vertical ride for fastballs/offspeed
  const trendMonths = d.trends?.months ?? []
  const breakTrend = isSweep
    ? { label: 'Horizontal Break (in)', values: trendMonths.map(m => Math.abs(m.hb)), leagueAvg: d.trends?.leagueHb != null ? Math.abs(d.trends.leagueHb) : null }
    : { label: 'Induced Vertical Break (in)', values: trendMonths.map(m => m.ivb), leagueAvg: d.trends?.leagueIvb ?? null }

  const slotBreakText = isSweep
    ? (sd?.hbVsExp != null ? `${signed(sd.hbVsExp)}" vs slot` : null)
    : (sd?.ivbVsExp != null ? `${signed(sd.ivbVsExp)}" vs slot` : null)

  return (
    <div data-graphic-root style={{ width: 1080, height: 1350, overflow: 'hidden', boxSizing: 'border-box', background: C.cream, color: C.ink, fontFamily: SANS, padding: '32px 38px 24px', display: 'flex', flexDirection: 'column', gap: 14, fontVariantNumeric: 'tabular-nums' }}>
      {/* Header (faithful to 16:9 Kyle Hart card DNA) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ ...KICKER, fontSize: 14 }}>Pitch Shape Lab · {d.hand === 'R' ? 'RHP' : 'LHP'} · {d.team} · {d.season}</span>
          <span style={{ fontWeight: 900, fontSize: 26, letterSpacing: '-.03em', color: C.ink }}>x9<span style={{ color: C.orange }}>Lab</span></span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16 }}>
          <div style={{ fontWeight: 900, fontSize: 56, lineHeight: 1.02, letterSpacing: '-.035em', color: C.ink }}>
            {d.name}&rsquo;s <span style={{ color: C.orange }}>{pn}</span>
          </div>
          {verdictWord && (
            <span style={{ fontSize: 15, fontWeight: 800, color: verdictCol, background: verdictBg, border: `1px solid ${verdictBorder}`, borderRadius: 6, padding: '6px 14px', whiteSpace: 'nowrap', alignSelf: 'center' }}>
              {verdictWord}
            </span>
          )}
        </div>
        {d.headline && (
          <div style={{ fontSize: 19, fontWeight: 500, lineHeight: 1.3, color: C.body, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {d.headline}
          </div>
        )}
      </div>

      {/* Hero Row: Iconic League Whiff Heatmap (Left) + Pitching Lab ReleaseFigure & MeasureTiles (Right) */}
      <div style={{ display: 'grid', gridTemplateColumns: '446px 1fr', gap: 14, alignItems: 'stretch', flexShrink: 0 }}>
        <div style={CARD}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
            <span style={KICKER}>{map ? `Where it sits among league ${pn}s` : `How his ${pn} moves`}</span>
            {d.ownPitches != null && d.ownPitches > 0 && (
              <span style={{ fontSize: 12.5, fontWeight: 700, color: C.mute }}>
                n={d.ownPitches.toLocaleString()}{sd?.R != null ? ` · R=${sd.R.toFixed(2)}` : ''}
              </span>
            )}
          </div>
          {map ? (
            <>
              <div>{map}</div>
              <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, fontWeight: 700, color: C.mute }}>
                  <span>Fewer whiffs</span>
                  <span style={{ flex: 1, height: 8, borderRadius: 4, border: `1px solid ${C.line}`, background: `linear-gradient(to right, ${HEAT_COLORS.join(', ')})` }} />
                  <span style={{ color: '#B2182B' }}>More whiffs</span>
                </div>
                <div style={{ fontSize: 11.5, fontWeight: 500, lineHeight: 1.35, color: C.body }}>
                  <b style={{ color: '#B2182B' }}>Deep red:</b> shapes where league hitters miss far more than average. <b style={{ color: '#2166AC' }}>Blue:</b> fewer misses. <b style={{ color: C.ink }}>Crosshair (+):</b> his average shape; dots are his pitches.
                </div>
              </div>
            </>
          ) : (
            <>
              <BreakArrow type={code} his={{ hb: ph?.hb ?? null, ivb: ph?.ivb ?? null }} w={176} h={176} scale={408 / 176} />
              <div style={{ fontSize: 12, fontWeight: 500, lineHeight: 1.35, color: C.body, marginTop: 8 }}>
                From where a spin-free pitch would be to where his {pn} ends up: up is ride, right is run toward his arm side, in inches.
              </div>
            </>
          )}
        </div>

        <div style={CARD}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
            <span style={KICKER}>Release angle &amp; shape vs {d.levelLabel}</span>
            {ph && <span style={{ fontSize: 12, fontWeight: 600, color: C.mute }}>{ph.nLeague} pitchers</span>}
          </div>

          {/* Pitching Lab ReleaseFigure + release summary */}
          <div style={{ display: 'grid', gridTemplateColumns: releaseSpots.length ? '264px 1fr' : '1fr', gap: 14, alignItems: 'center', paddingBottom: 12, borderBottom: `1px solid ${C.line}`, marginBottom: 12 }}>
            {releaseSpots.length > 0 && (
              <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '6px 8px 4px' }}>
                <ReleaseFigure spots={releaseSpots} throws={d.hand} sel={code} width={248} label names={{ [code]: d.pitchName }} />
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>Arm slot</span>
                <div style={{ fontSize: 23, fontWeight: 900, lineHeight: 1.05, color: C.ink }}>
                  {armDeg != null ? `${Math.round(armDeg)}°` : '—'}
                  {armDiff != null && <span style={{ fontSize: 13, fontWeight: 700, color: C.orangeText, marginLeft: 6 }}>{armDiff >= 0 ? `+${armDiff}°` : `${armDiff}°`} vs avg</span>}
                </div>
                {sd?.leagueAvgArm != null && <span style={{ fontSize: 12, color: C.body }}>{d.levelLabel} {pn} avg slot: {Math.round(sd.leagueAvgArm)}°</span>}
              </div>

              {(primaryRel || sd?.ext != null) && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>Release &amp; extension</span>
                  <div style={{ fontSize: 22, fontWeight: 900, lineHeight: 1.05, color: C.ink }}>
                    {primaryRel ? `${primaryRel.z.toFixed(1)} ft` : '—'}
                    {sd?.ext != null && <span style={{ fontSize: 13, fontWeight: 700, color: C.orangeText, marginLeft: 6 }}>{sd.ext.toFixed(1)} ft ext</span>}
                  </div>
                  <span style={{ fontSize: 12, color: C.body }}>Pitcher&apos;s view release height and stride extension</span>
                </div>
              )}

              {slotBreakText && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>Slot-adjusted break</span>
                  <div style={{ fontSize: 22, fontWeight: 900, lineHeight: 1.05, color: C.orangeText }}>{slotBreakText}</div>
                  <span style={{ fontSize: 12, color: C.body }}>Break relative to arm angle and velocity expectation</span>
                </div>
              )}
            </div>
          </div>

          {/* 4 Signature MeasureTiles */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 18px', flex: 1, alignContent: 'space-between' }}>
            <PortraitMeasureTile
              label="Velocity"
              value={ph?.velo == null ? '—' : ph.velo.toFixed(1)}
              unit="mph"
              pct={ph?.dist.velo?.pct ?? null}
              delta={d.trends?.leagueVelo != null && ph?.velo != null ? `${signed(ph.velo - d.trends.leagueVelo, 1)} vs lg` : null}
              deltaMuted={d.trends?.leagueVelo != null && ph?.velo != null && Math.abs(ph.velo - d.trends.leagueVelo) < 0.8}
            />
            <PortraitMeasureTile
              label="Ride (IVB)"
              value={ph ? `${ph.ivb < 0 ? '-' : '+'}${Math.abs(ph.ivb).toFixed(1)}` : '—'}
              unit="in"
              pct={ph?.dist.ivb?.pct ?? null}
              delta={sd?.ivbVsExp != null ? `${signed(sd.ivbVsExp)}" vs slot` : null}
              deltaMuted={sd?.ivbVsExp != null && Math.abs(sd.ivbVsExp) < 1}
            />
            <PortraitMeasureTile
              label="Run (HB)"
              value={ph ? `${ph.hb < 0 ? '-' : '+'}${Math.abs(ph.hb).toFixed(1)}` : '—'}
              unit="in"
              pct={ph?.dist.hb?.pct ?? null}
              delta={sd?.hbVsExp != null ? `${signed(sd.hbVsExp)}" vs slot` : null}
              deltaMuted={sd?.hbVsExp != null && Math.abs(sd.hbVsExp) < 1}
            />
            {sd?.approachDeg != null ? (
              <PortraitMeasureTile
                label={`Approach (${sd.approachKind})`}
                value={`${sd.approachDeg.toFixed(1)}°`}
                unit=""
                pct={null}
                delta={armDeg != null ? `${Math.round(armDeg)}° slot` : sd.approachKind === 'VAA' ? 'Vertical plane' : 'Horizontal plane'}
                deltaMuted
              />
            ) : (
              <PortraitMeasureTile
                label="Arm angle"
                value={armDeg == null ? '—' : `${Math.round(armDeg)}°`}
                unit=""
                pct={ph?.dist.arm?.pct ?? null}
              />
            )}
          </div>
        </div>
      </div>

      {/* Middle Card: Signature PairLine Dumbbell Dot-Plots (2x2 Grid) */}
      <div style={{ ...CARD, flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <span style={KICKER}>His results vs pitches shaped like his</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 13, fontWeight: 700, color: C.body }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ display: 'inline-block', width: 11, height: 11, borderRadius: 6, background: C.orange }} />Him</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ display: 'inline-block', width: 11, height: 11, borderRadius: 6, border: `2.5px solid ${C.ink}`, background: C.card }} />His shape</span>
            {stats.some(x => x.c != null) && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ display: 'inline-block', width: 3, height: 12, background: C.stone }} />League</span>}
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px 28px' }}>
          {stats.map(s => <PortraitPairLine key={s.label} s={s} W={468} />)}
        </div>
      </div>

      {/* Bottom Row: Season Shape Trends (Left) + Why the Line Lags His Shape (Right) */}
      <div style={{ display: 'grid', gridTemplateColumns: hasTrends ? '446px 1fr' : '1fr', gap: 14, flex: 1, minHeight: 0 }}>
        {hasTrends && (
          <div style={CARD}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
              <span style={KICKER}>Season shape trend</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: C.mute }}>{trendMonths[0].label} to {trendMonths[trendMonths.length - 1].label} · Monthly avg</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10, flex: 1 }}>
              <TrendSparkline
                label="Velocity (mph)"
                months={trendMonths.map(m => m.label)}
                values={trendMonths.map(m => m.velo)}
                leagueAvg={d.trends?.leagueVelo ?? null}
                unit=""
              />
              <TrendSparkline
                label={breakTrend.label}
                months={trendMonths.map(m => m.label)}
                values={breakTrend.values}
                leagueAvg={breakTrend.leagueAvg}
                unit='"'
              />
            </div>
          </div>
        )}

        <div style={CARD}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
            <span style={KICKER}>{d.verdict === 'behind' ? 'What is the reason?' : 'What is the reason?'}</span>
            {sd?.R != null && <span style={{ fontSize: 12, fontWeight: 600, color: C.mute }}>Reliability R = {sd.R.toFixed(2)}</span>}
          </div>
          {factors.length === 0 ? (
            <div style={{ fontSize: 15, color: C.mute }}>The factor breakdown loads with the pitcher&rsquo;s page.</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: hasTrends ? '1fr' : 'repeat(3, 1fr)', gap: 10, flex: 1, alignContent: 'space-between' }}>
              {factors.map(f => (
                <div key={f.label} style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ fontSize: 15, fontWeight: 800, color: C.ink }}>{f.label}</span>
                    <span style={{ fontSize: 13, fontWeight: 800, color: STATUS[f.status].fg, whiteSpace: 'nowrap' }}>{f.number || STATUS[f.status].word}</span>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 500, lineHeight: 1.32, color: C.body, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {f.text ? f.text : STATUS[f.status].word}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Fixed Footer */}
      <div style={{ marginTop: 'auto', borderTop: `2px solid ${C.ink}`, paddingTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16, flexShrink: 0 }}>
        <span style={{ fontSize: 14, fontWeight: 500, color: C.ink }}>{FOOTER_TEXT}</span>
        <span style={{ fontWeight: 900, fontSize: 21, color: GT.accent, whiteSpace: 'nowrap' }}>{HANDLE}</span>
      </div>
    </div>
  )
}

/** the pitch's code for the colour of the arrow, from the label the card carries (e.g. "Four-seam" -> FF); an unknown name gets the neutral colour */
export function pitchCodeOf(name: string): string {
  const m: Record<string, string> = { 'four-seam': 'FF', sinker: 'SI', cutter: 'FC', slider: 'SL', sweeper: 'ST', slurve: 'SV', curveball: 'CU', 'knuckle-curve': 'KC', 'slow curve': 'CS', changeup: 'CH', splitter: 'FS', forkball: 'FO' }
  return m[name.toLowerCase()] ?? 'UN'
}
