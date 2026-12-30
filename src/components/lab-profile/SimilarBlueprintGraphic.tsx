'use client'

// src/components/lab-profile/SimilarBlueprintGraphic.tsx
//
// Upgraded 1080 x 1350 (4:5 portrait) PNG graphic for Pitching Lab Similar Pitchers.
// Visual-first, minimal text:
//   - Circular ESPN headshots (embedded base64 data URIs on download; direct ESPN URLs on preview)
//   - 8-Axis Spider Wheel comparing Target (orange) vs MLB Comp (cobalt) on K%, Whiff%, Chase%,
//     GB%, Control, Soft Contact, Velo, and Arm Slot
//   - Traced Pitcher Arm-Slot Overlay (PITCHER_TRACE)
//   - Arsenal Movement Overlay (IVB vs HB) + dual pitch-mix strip
//   - Compact pitch table + Next 3 MLB comps with ESPN faces.
// Zero hooks inside exported graphics so live preview and 2x retina PNG match pixel-for-pixel.

import { FOOTER_TEXT, GT, HANDLE, SIZES, X9_MARK_URL } from '@/lib/graphics/constants'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { LEVEL_LABEL, type Level } from '@/lib/milb-shape/levels'
import { teamTheme } from '@/components/similar-pitchers/SimilarTradeCard'
import MovementMap, { type MapComp } from '@/components/similar-pitchers/MovementMap'
import { COMP_COLORS } from '@/components/similar-pitchers/SimilarCard'
import { COMPONENTS, COMPONENT_ORDER, SHORT, inside } from '@/lib/similar-pitchers/grid'
import { PctBar } from '@/components/similar-pitchers/TradeGraphics'
import type { Comp, CompsData, GridComp, TargetPitch } from '@/lib/similar-pitchers/types'
import type { SpiderProfile } from '@/lib/similar-pitchers/profiles'
import TracedArmSlot from './TracedArmSlot'
import { SPIDER_AXES, SpiderWheelSvg } from './SimilarSpiderWheel'

const SANS = 'var(--font-redhat), system-ui, sans-serif'
const ORANGE = '#FF5722'
const ORANGE_TEXT = '#C83B0E'
const COMP_BLUE = '#2F6DB5'
const MATCH_BG = '#EAF6F0'
const MATCH_FG = '#0F5B45'
const lastOf = (name: string | null | undefined) => (name ?? '').split(' ').slice(-1)[0] || 'Pitcher'
const f1 = (v: number | null | undefined) => (v == null ? '–' : v.toFixed(1))
const sg = (v: number | null | undefined) => (v == null ? '–' : `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`)
const pct = (v: number | null | undefined) => (v == null ? '–' : `${Math.round(v * 100)}%`)

function initials(name: string | null | undefined): string {
  const parts = (name ?? 'x9').trim().split(/\s+/)
  return parts.length >= 2 ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase() : (name ?? 'x9').slice(0, 2).toUpperCase()
}

function RoundFace({
  id,
  name,
  images,
  size,
  ring,
}: {
  id: number
  name: string | null
  images: Record<number, string>
  size: number
  ring: string
}) {
  const src = images[id]
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        overflow: 'hidden',
        background: GT.panel,
        border: `5px solid ${ring}`,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
      }}
    >
      <span style={{ fontSize: Math.round(size * 0.32), fontWeight: 800, color: GT.ink }}>{initials(name)}</span>
      {src && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'top',
            background: '#FFFFFF',
          }}
        />
      )}
    </div>
  )
}

function SimilarityRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)))
  const r = 46
  const circ = 2 * Math.PI * r
  const offset = circ * (1 - clamped / 100)
  return (
    <div style={{ position: 'relative', width: 112, height: 112, margin: '0 auto' }}>
      <svg width={112} height={112} viewBox="0 0 112 112" aria-hidden>
        <circle cx={56} cy={56} r={r} fill="#FFFFFF" stroke="#E7E2D8" strokeWidth={9} />
        <circle
          cx={56}
          cy={56}
          r={r}
          fill="none"
          stroke={ORANGE}
          strokeWidth={9}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          transform="rotate(-90 56 56)"
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontSize: 36, fontWeight: 800, lineHeight: 1, color: ORANGE_TEXT }}>{clamped}</div>
        <div style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '0.1em', color: GT.muted, marginTop: 2 }}>MATCH</div>
      </div>
    </div>
  )
}

export function SimilarBlueprintGraphic({
  data,
  comp,
  targetProfile,
  compProfile,
  images,
  headline,
  club,
  lensLabel,
  nextComps,
}: {
  data: CompsData
  comp: {
    id: number
    rank: number
    name: string | null
    team: string | null
    score: number
    arm: number | null
    lines: Comp['lines'] | null
  }
  targetProfile: SpiderProfile | null
  compProfile: SpiderProfile | null
  images: Record<number, string>
  headline: string
  club?: string | null
  lensLabel: string
  nextComps: { id: number; rank: number; name: string; team: string | null; score: number }[]
}) {
  const { w, h } = SIZES.portrait
  const t = data.target
  const theme = teamTheme(club || t.team)
  const levelLabel = data.partial ? (LEVEL_LABEL[data.level as Level] ?? data.level.toUpperCase()) : 'MLB'

  const targetVals = SPIDER_AXES.map(a => targetProfile?.pct[a.key] ?? null)
  const compVals = SPIDER_AXES.map(a => compProfile?.pct[a.key] ?? null)

  const topPitches = [...t.pitches].sort((a, b) => (b.usage ?? 0) - (a.usage ?? 0)).slice(0, 4)
  const mapTarget = t.pitches
    .filter(p => p.hb != null && p.ivb != null)
    .map(p => ({ type: p.type, hb: p.hb as number, ivb: p.ivb as number, usage: p.usage ?? undefined }))
  const mapComp: MapComp[] = comp.lines
    ? [
        {
          color: COMP_BLUE,
          label: comp.name ?? 'Comp',
          emphasis: true,
          pitches: comp.lines
            .filter(l => l.theirs && l.theirs.hb != null && l.theirs.ivb != null)
            .map(l => ({ type: l.type, hb: l.theirs!.hb as number, ivb: l.theirs!.ivb as number })),
        },
      ]
    : []

  const keyStats: [string, string, string][] = [
    ['K%', targetProfile?.raw.k != null ? `${targetProfile.raw.k.toFixed(1)}%` : '–', compProfile?.raw.k != null ? `${compProfile.raw.k.toFixed(1)}%` : '–'],
    ['BB%', targetProfile?.raw.bb != null ? `${targetProfile.raw.bb.toFixed(1)}%` : '–', compProfile?.raw.bb != null ? `${compProfile.raw.bb.toFixed(1)}%` : '–'],
    ['GB%', targetProfile?.raw.gb != null ? `${targetProfile.raw.gb.toFixed(0)}%` : '–', compProfile?.raw.gb != null ? `${compProfile.raw.gb.toFixed(0)}%` : '–'],
    ['Whiff%', targetProfile?.raw.whiff != null ? `${targetProfile.raw.whiff.toFixed(1)}%` : '–', compProfile?.raw.whiff != null ? `${compProfile.raw.whiff.toFixed(1)}%` : '–'],
    ['Velo', targetProfile?.raw.velo != null ? `${targetProfile.raw.velo.toFixed(1)}` : '–', compProfile?.raw.velo != null ? `${compProfile.raw.velo.toFixed(1)}` : '–'],
    ['Slot', t.delivery.arm != null ? `${Math.round(t.delivery.arm)}°` : '–', comp.arm != null ? `${Math.round(comp.arm)}°` : '–'],
  ]

  return (
    <div
      style={{
        width: w,
        height: h,
        overflow: 'hidden',
        background: GT.paper,
        color: GT.ink,
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={{ height: 8, background: theme.bg, flexShrink: 0 }} />

      {/* Clean Editorial Header */}
      <div style={{ background: '#FFFFFF', borderBottom: `1px solid ${GT.hair}`, padding: '20px 44px 18px', flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 14, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
            {data.partial ? `${levelLabel} -> MLB Comp` : lensLabel} · {data.season}
          </span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={X9_MARK_URL} alt="x9Lab" style={{ height: 30, width: 'auto' }} />
        </div>
        <div style={{ fontSize: headline.length > 34 ? 44 : 50, fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.04, marginTop: 8 }}>
          {headline}
        </div>
      </div>

      {/* Main Content */}
      <div style={{ padding: '16px 44px 0', display: 'flex', flexDirection: 'column', gap: 14, flex: 1, minHeight: 0 }}>
        {/* 1. Face-to-Face Strip */}
        <div style={{ background: '#FFFFFF', border: `1px solid ${GT.hair}`, borderRadius: 8, padding: '16px 22px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 136px 1fr', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
              <RoundFace id={t.id} name={t.name} images={images} size={116} ring={ORANGE} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: ORANGE_TEXT }}>
                  {levelLabel} · {targetProfile?.archetype ?? 'Pitcher'}
                </div>
                <div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.05, marginTop: 2 }}>{t.name}</div>
                <div style={{ fontSize: 15, color: GT.muted, marginTop: 3 }}>
                  {t.hand === 'L' ? 'LHP' : 'RHP'} · {t.team ?? levelLabel}
                </div>
              </div>
            </div>

            <SimilarityRing score={comp.score} />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', textAlign: 'right', gap: 16, minWidth: 0 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: COMP_BLUE }}>
                  #{comp.rank} MLB · {compProfile?.archetype ?? 'Comp'}
                </div>
                <div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.05, marginTop: 2, color: COMP_BLUE }}>{comp.name}</div>
                <div style={{ fontSize: 15, color: GT.muted, marginTop: 3 }}>
                  {t.hand === 'L' ? 'LHP' : 'RHP'} · {comp.team ?? 'MLB'}
                </div>
              </div>
              <RoundFace id={comp.id} name={comp.name} images={images} size={116} ring={COMP_BLUE} />
            </div>
          </div>

          {/* 6-Tile Outcome & Physical Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8, marginTop: 14, paddingTop: 12, borderTop: `1px solid ${GT.hair}` }}>
            {keyStats.map(([lbl, a, b]) => (
              <div key={lbl} style={{ background: GT.paper, border: `1px solid ${GT.hair}`, borderRadius: 6, padding: '7px 10px', textAlign: 'center' }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: GT.muted, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{lbl}</div>
                <div style={{ fontSize: 18, fontWeight: 800, marginTop: 2 }}>
                  <span style={{ color: ORANGE_TEXT }}>{a}</span>
                  <span style={{ color: GT.muted, fontSize: 13, fontWeight: 600 }}> / </span>
                  <span style={{ color: COMP_BLUE }}>{b}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 2. Center Visual Stage: 8-Axis Spider Wheel + Traced Arm Slot + Movement */}
        <div style={{ display: 'grid', gridTemplateColumns: '464px 1fr', gap: 14, alignItems: 'stretch' }}>
          {/* Left: 8-Axis Spider Wheel */}
          <div style={{ background: '#FFFFFF', border: `1px solid ${GT.hair}`, borderRadius: 8, padding: '14px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <div style={{ fontSize: 16, fontWeight: 800 }}>Profile wheel</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: GT.muted }}>
                <b style={{ color: ORANGE_TEXT }}>{lastOf(t.name)}</b> vs <b style={{ color: COMP_BLUE }}>{lastOf(comp.name)}</b>
              </div>
            </div>
            <SpiderWheelSvg targetVals={targetVals} compVals={compVals} size={420} targetLabel={lastOf(t.name)} compLabel={lastOf(comp.name)} />
            <div style={{ fontSize: 11.5, color: GT.muted, textAlign: 'center' }}>MLB percentiles · dashed ring = 50th</div>
          </div>

          {/* Right: Traced Arm Slot + Movement Overlay */}
          <div style={{ display: 'grid', gridTemplateRows: 'auto 1fr', gap: 14 }}>
            <div style={{ background: '#FFFFFF', border: `1px solid ${GT.hair}`, borderRadius: 8, padding: '12px 16px', display: 'grid', gridTemplateColumns: '236px 1fr', gap: 14, alignItems: 'center' }}>
              <TracedArmSlot
                hand={t.hand}
                hisArm={t.delivery.arm}
                hisLabel={lastOf(t.name)}
                compArm={comp.arm}
                compLabel={lastOf(comp.name)}
                w={236}
                h={174}
              />
              <div>
                <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>Also similar</div>
                <div style={{ display: 'grid', gap: 7 }}>
                  {nextComps.slice(0, 3).map(nc => (
                    <div key={nc.id} style={{ display: 'flex', alignItems: 'center', gap: 8, background: GT.paper, border: `1px solid ${GT.hair}`, borderRadius: 6, padding: '5px 8px' }}>
                      <RoundFace id={nc.id} name={nc.name} images={images} size={36} ring={COMP_BLUE} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14.5, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{nc.name}</div>
                        <div style={{ fontSize: 11.5, color: GT.muted }}>{nc.team ?? 'MLB'}</div>
                      </div>
                      <b style={{ fontSize: 17, color: COMP_BLUE }}>{Math.round(nc.score)}</b>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ background: '#FFFFFF', border: `1px solid ${GT.hair}`, borderRadius: 8, padding: '12px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
                <span style={{ fontSize: 15, fontWeight: 800 }}>Movement map</span>
                <span style={{ fontSize: 11.5, color: GT.muted }}>Filled: {lastOf(t.name)} · Rings: {lastOf(comp.name)}</span>
              </div>
              <MovementMap target={mapTarget} comps={mapComp} px={280} label="Movement overlay" />
            </div>
          </div>
        </div>

        {/* 3. Minimal Pitch Comparison Table */}
        <div style={{ background: '#FFFFFF', border: `1px solid ${GT.hair}`, borderRadius: 8, padding: '12px 18px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr 1fr 1fr 1fr 110px', gap: 8, fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: GT.muted, paddingBottom: 6, borderBottom: `1px solid ${GT.hair}` }}>
            <span>Pitch</span>
            <span style={{ textAlign: 'right' }}>Mix</span>
            <span style={{ textAlign: 'right' }}>Speed</span>
            <span style={{ textAlign: 'right' }}>Ride</span>
            <span style={{ textAlign: 'right' }}>Run</span>
            <span style={{ textAlign: 'right' }}>MLB Whiff</span>
          </div>
          {topPitches.map(p => {
            const line = comp.lines?.find(x => x.type === p.type)
            const c = line?.theirs ?? null
            return (
              <div key={p.type} style={{ display: 'grid', gridTemplateColumns: '180px 1fr 1fr 1fr 1fr 110px', gap: 8, alignItems: 'center', padding: '7px 0', borderTop: `1px solid ${GT.hair}`, fontSize: 16 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 800 }}>
                  <i style={{ width: 10, height: 10, borderRadius: 2, background: pitchColor(p.type), display: 'inline-block' }} />
                  {pitchLabel(p.type)}
                </span>
                <span style={{ textAlign: 'right' }}><b style={{ color: ORANGE_TEXT }}>{pct(p.usage)}</b> <span style={{ color: GT.muted }}>/</span> <b style={{ color: COMP_BLUE }}>{c ? pct(line?.theirUsage) : '–'}</b></span>
                <span style={{ textAlign: 'right' }}><b style={{ color: ORANGE_TEXT }}>{f1(p.velo)}</b> <span style={{ color: GT.muted }}>/</span> <b style={{ color: COMP_BLUE }}>{c ? f1(c.velo) : '–'}</b></span>
                <span style={{ textAlign: 'right' }}><b style={{ color: ORANGE_TEXT }}>{sg(p.ivb)}&quot;</b> <span style={{ color: GT.muted }}>/</span> <b style={{ color: COMP_BLUE }}>{c ? `${sg(c.ivb)}"` : '–'}</b></span>
                <span style={{ textAlign: 'right' }}><b style={{ color: ORANGE_TEXT }}>{sg(p.hb)}&quot;</b> <span style={{ color: GT.muted }}>/</span> <b style={{ color: COMP_BLUE }}>{c ? `${sg(c.hb)}"` : '–'}</b></span>
                <span style={{ textAlign: 'right', fontWeight: 800, color: GT.ink }}>{c ? pct(c.whiff) : '–'}</span>
              </div>
            )
          })}
        </div>

        {/* Footer */}
        <div style={{ marginTop: 'auto', padding: '6px 0 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20 }}>
          <div style={{ fontSize: 11.5, color: GT.muted, lineHeight: 1.35, maxWidth: 820 }}>
            Statcast {data.season}. {data.partial ? `${levelLabel} physics matched against MLB (500+ pitches). ` : 'Same-season MLB physics and outcome percentiles. '}
            {FOOTER_TEXT}
          </div>
          <div style={{ fontSize: 18, fontWeight: 800, color: GT.ink }}>{HANDLE}</div>
        </div>
      </div>
    </div>
  )
}

export function SinglePitchTwinGraphic({
  data,
  pitch,
  comps,
  mult,
  images,
}: {
  data: CompsData
  pitch: TargetPitch
  comps: GridComp[]
  mult: number
  images: Record<number, string>
}) {
  const { w, h } = SIZES.portrait
  const t = data.target
  const g = pitch.grid
  const top5 = comps.slice(0, 5)
  const levelLabel = data.partial ? (LEVEL_LABEL[data.level as Level] ?? data.level.toUpperCase()) : 'MLB'
  const availCols = COMPONENT_ORDER.filter(k => g?.avail.includes(k)).slice(0, 8)
  const mapComps: MapComp[] = top5.map((c, i) => ({
    color: COMP_COLORS[i % COMP_COLORS.length],
    label: c.name ?? 'Comp',
    emphasis: i === 0,
    pitches: c.card.hb != null && c.card.ivb != null ? [{ type: pitch.type, hb: c.card.hb, ivb: c.card.ivb }] : [],
  }))

  return (
    <div style={{ width: w, height: h, overflow: 'hidden', background: GT.paper, color: GT.ink, fontFamily: SANS, fontVariantNumeric: 'tabular-nums', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
      <div style={{ height: 8, background: pitchColor(pitch.type), flexShrink: 0 }} />
      <div style={{ background: '#FFFFFF', borderBottom: `1px solid ${GT.hair}`, padding: '20px 44px 18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 14, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
            Single-Pitch MLB Twins · {levelLabel} · {data.season}
          </span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={X9_MARK_URL} alt="x9Lab" style={{ height: 30, width: 'auto' }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: 12 }}>
          <RoundFace id={t.id} name={t.name} images={images} size={96} ring={pitchColor(pitch.type)} />
          <div>
            <div style={{ fontSize: 46, fontWeight: 800, lineHeight: 1.04 }}>{t.name}: {pitchLabel(pitch.type)}</div>
            <div style={{ fontSize: 18, color: GT.muted, marginTop: 4 }}>
              {f1(pitch.velo)} mph · {sg(pitch.ivb)} in ride · {sg(pitch.hb)} in run · {pct(pitch.usage)} mix
            </div>
          </div>
        </div>
      </div>

      <div style={{ padding: '16px 44px 0', display: 'flex', flexDirection: 'column', gap: 14, flex: 1, minHeight: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '440px 1fr', gap: 16 }}>
          <div style={{ background: '#FFFFFF', border: `1px solid ${GT.hair}`, borderRadius: 8, padding: 14 }}>
            <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 6 }}>Movement cluster</div>
            {pitch.hb != null && pitch.ivb != null && (
              <MovementMap target={[{ type: pitch.type, hb: pitch.hb, ivb: pitch.ivb, usage: pitch.usage ?? undefined }]} comps={mapComps} px={410} minRange={8} label="Cluster" />
            )}
          </div>
          <div style={{ background: '#FFFFFF', border: `1px solid ${GT.hair}`, borderRadius: 8, padding: 16 }}>
            <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 10 }}>MLB percentiles ({g?.pool ?? 0} arms)</div>
            <div style={{ display: 'grid', gap: 10 }}>
              {availCols.map(k => (
                <div key={k} style={{ display: 'grid', gridTemplateColumns: '108px 92px 1fr 46px', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: GT.muted }}>{COMPONENTS[k].label}</span>
                  <b style={{ fontSize: 15.5, textAlign: 'right' }}>{pitch[k] == null ? '–' : SHORT[k](pitch[k] as number)}</b>
                  <PctBar k={k} his={pitch[k]} comp={top5[0]?.card[k] ?? null} dist={g?.dist[k]} color={pitchColor(pitch.type)} w={200} />
                  <span style={{ fontSize: 13, fontWeight: 800, color: ORANGE_TEXT, textAlign: 'right' }}>{g?.dist[k] ? `${Math.round(g.dist[k]!.pct)}th` : '–'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div style={{ background: '#FFFFFF', border: `1px solid ${GT.hair}`, borderRadius: 8, padding: '12px 18px' }}>
          <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>Closest MLB twins</div>
          <div style={{ display: 'grid', gap: 6 }}>
            {top5.map((c, idx) => (
              <div key={c.id} style={{ display: 'grid', gridTemplateColumns: '28px 46px 1fr 96px 96px 96px 96px 82px', alignItems: 'center', gap: 8, padding: '7px 10px', background: idx === 0 ? '#FFF5EF' : GT.paper, border: `1px solid ${idx === 0 ? ORANGE : GT.hair}`, borderRadius: 6 }}>
                <b style={{ color: GT.muted }}>#{idx + 1}</b>
                <RoundFace id={c.id} name={c.name} images={images} size={42} ring={COMP_COLORS[idx % COMP_COLORS.length]} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 17, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</div>
                  <div style={{ fontSize: 12.5, color: GT.muted }}>{c.team ?? 'MLB'} · ×{c.pass.toFixed(1)}</div>
                </div>
                {(['velo', 'ivb', 'hb', 'arm'] as const).map(k => {
                  const ok = g ? inside(pitch, c.card, k, g.tol, mult) : null
                  return (
                    <div key={k} style={{ textAlign: 'right', background: ok ? MATCH_BG : undefined, borderRadius: 4, padding: '3px 6px' }}>
                      <div style={{ fontSize: 9.5, fontWeight: 800, color: GT.muted, textTransform: 'uppercase' }}>{COMPONENTS[k].label}</div>
                      <b style={{ fontSize: 14.5, color: ok ? MATCH_FG : GT.ink }}>{c.card[k] == null ? '–' : SHORT[k](c.card[k] as number)}</b>
                    </div>
                  )
                })}
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 9.5, fontWeight: 800, color: GT.muted, textTransform: 'uppercase' }}>Whiff</div>
                  <b style={{ fontSize: 14.5 }}>{pct(c.card.whiff)}</b>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ marginTop: 'auto', padding: '6px 0 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20 }}>
          <div style={{ fontSize: 11.5, color: GT.muted }}>{data.season} Statcast · tolerance ×{mult}. {FOOTER_TEXT}</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: GT.ink }}>{HANDLE}</div>
        </div>
      </div>
    </div>
  )
}
