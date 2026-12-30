'use client'

// src/components/lab-profile/SimilarBoard.tsx
//
// Calm, low-text Pitching Lab Similar Pitchers board matching the new Career / H2H aesthetic:
//   - White hairline cards (1px solid #E7E2D8), minimal copy, crisp tabular numbers
//   - Fluid H2H-style ESPN headshot network map (Orbit / Archetype / Pillar + Pitch shape / Result profile)
//   - Animated 8-axis DNA Spider Wheel (K%, Whiff%, Chase%, GB%, Control, Soft contact, Velo, Slot)
//   - Traced pitcher arm-slot overlay (PITCHER_TRACE) + Movement map + clean pitch table
//   - Owner / Pro live-previewable 1080x1350 PNG export studio with embedded ESPN headshots.

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toPng } from 'html-to-image'
import { C, SANS } from '@/components/team/ui'
import { espnHeadshotUrl } from '@/lib/espn-headshot'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { LEVEL_LABEL, type Level } from '@/lib/milb-shape/levels'
import { MLB_TEAMS } from '@/lib/teams'
import { GT } from '@/lib/graphics/constants'
import { buildCaption } from '@/lib/similar-pitchers/caption'
import {
  COMPONENTS,
  COMPONENT_ORDER,
  defaultMult,
  inside,
  insideCount,
  mkey,
  visibleComps,
} from '@/lib/similar-pitchers/grid'
import type { Comp, CompsData, GridComp } from '@/lib/similar-pitchers/types'
import type { FeaturedMilbPitcher } from '@/lib/similar-pitchers/data'
import type { SimilarProfilesBundle } from '@/lib/similar-pitchers/profiles'
import { similarExportImages } from '@/app/mlb/lab/pitching-lab/[playerId]/similar/actions'
import MovementMap, { type MapComp } from '@/components/similar-pitchers/MovementMap'
import { COMP_COLORS } from '@/components/similar-pitchers/SimilarCard'
import GridCells from '@/components/similar-pitchers/GridCells'
import LockedRows from '@/components/similar-pitchers/LockedRows'
import SimilarFluidMap, { type FluidCompNode } from './SimilarFluidMap'
import SimilarMatchBreakdown from './SimilarMatchBreakdown'
import SimilarSpiderWheel from './SimilarSpiderWheel'
import TracedArmSlot from './TracedArmSlot'
import { SimilarBlueprintGraphic, SinglePitchTwinGraphic } from './SimilarBlueprintGraphic'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'

const COMP_BLUE = '#2F6DB5'
const MATCH_BG = '#EAF6F0'
const MATCH_FG = '#0F5B45'
const f1 = (v: number | null | undefined) => (v == null ? '–' : v.toFixed(1))
const sg = (v: number | null | undefined) => (v == null ? '–' : `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`)
const pct = (v: number | null | undefined) => (v == null ? '–' : `${Math.round(v * 100)}%`)
const lastOf = (name: string | null | undefined) => (name ?? '').split(' ').slice(-1)[0] || 'Pitcher'

function dominantPillar(g: Comp['groups']): FluidCompNode['pillar'] {
  const arr: [FluidCompNode['pillar'], number][] = [
    ['Shape', g.shape],
    ['Delivery', g.delivery],
    ['Mix', g.mix],
    ['Location', g.location],
  ]
  arr.sort((a, b) => a[1] - b[1])
  return arr[0][0]
}

const CSS = `
.sb{font-family:${SANS};font-variant-numeric:tabular-nums;color:${C.ink};display:grid;gap:16px}
.sb *{box-sizing:border-box}
.sb-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:18px;min-width:0}
.sb-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.sb-h{margin:0;font-size:18px;font-weight:800;letter-spacing:-.01em;color:${C.ink}}
.sb-sub{font-size:12px;color:${C.mute};margin:2px 0 0}
.sb-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.sb-sel{min-height:40px;border:1px solid ${C.lineStrong};border-radius:6px;padding:0 10px;background:${C.card};font:inherit;font-size:13px;font-weight:700;color:${C.ink};cursor:pointer}
.sb-btn{min-height:40px;padding:0 14px;border-radius:6px;border:1px solid ${C.lineStrong};background:${C.card};font:inherit;font-size:13px;font-weight:700;color:${C.ink};cursor:pointer;display:inline-flex;align-items:center;gap:6px;text-decoration:none}
.sb-btn:hover{background:${C.sand}}
.sb-btn.primary{background:${C.orange};border-color:${C.orange};color:#FFFFFF}
.sb-btn.primary:hover{background:#E04314}
.sb-btn[aria-pressed=true]{background:${C.orangeTint};border-color:${C.orange};color:${C.orangeText}}
.sb-input{min-height:40px;border:1px solid ${C.lineStrong};border-radius:6px;padding:0 10px;background:${C.card};font:inherit;font-size:13.5px;font-weight:700;color:${C.ink}}
.sb-stage{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:20px;align-items:start}
.sb-phys{display:grid;grid-template-columns:280px 320px minmax(0,1fr);gap:18px;align-items:start}
.sb-tbl-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
.sb-tbl{border-collapse:collapse;width:100%;font-size:13px}
.sb-tbl th{text-align:right;font-size:11px;font-weight:700;color:${C.mute};padding:6px 8px;border-bottom:1px solid ${C.line};white-space:nowrap}
.sb-tbl td{text-align:right;padding:9px 8px;border-top:1px solid ${C.soft};white-space:nowrap}
.sb-tbl th:first-child,.sb-tbl td:first-child{text-align:left;position:sticky;left:0;background:${C.card};z-index:1}
.sb-tbl .o{color:${C.orangeText};font-weight:800}
.sb-tbl .b{color:${COMP_BLUE};font-weight:700}
.sb-export{display:grid;grid-template-columns:minmax(0,360px) minmax(0,1fr);gap:20px;align-items:start}
.sb-prev-wrap{background:${C.cream};border:1px solid ${C.line};border-radius:6px;padding:12px;display:flex;justify-content:center}
.sb-prev-box{width:100%;max-width:432px;aspect-ratio:4/5;overflow:hidden;border:1px solid ${C.lineStrong};border-radius:4px;background:${GT.paper}}
.sb-milb{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px}
.sb-milb a{display:flex;align-items:center;gap:10px;padding:8px 10px;background:${C.cream};border:1px solid ${C.line};border-radius:6px;text-decoration:none;color:${C.ink}}
.sb-milb a:hover{border-color:${C.orange}}
.sb-foot{font-size:11px;color:${C.faint};margin:12px 0 0;line-height:1.45}
@media(max-width:1280px){.sb-phys{grid-template-columns:260px minmax(0,1fr)}.sb-phys>:last-child{grid-column:1/-1}}
@media(max-width:1040px){.sb-stage,.sb-export,.sb-phys{grid-template-columns:minmax(0,1fr)}}
`

export default function SimilarBoard({
  data,
  profiles,
  isPro,
  canExport,
  featuredMilb,
}: {
  data: CompsData
  profiles: SimilarProfilesBundle
  isPro: boolean
  canExport: boolean
  featuredMilb: FeaturedMilbPitcher[]
}) {
  const router = useRouter()
  const t = data.target
  const targetLast = lastOf(t.name)
  const levelLabel = data.partial ? (LEVEL_LABEL[data.level as Level] ?? data.level.toUpperCase()) : 'MLB'
  const canOutcomeLens = !data.partial && profiles.outcomeComps.length > 0

  const [lens, setLens] = useState<'shape' | 'outcome'>('shape')
  const [selectedId, setSelectedId] = useState<number>(data.comps[0]?.id ?? 0)
  const [showTuner, setShowTuner] = useState(false)
  const [pt, setPt] = useState(t.pitches[0]?.type ?? '')
  const [pickedMult, setPickedMult] = useState<Record<string, number>>({})

  // Export Studio state
  const [exportMode, setExportMode] = useState<'blueprint' | 'pitch'>('blueprint')
  const [club, setClub] = useState('')
  const [headline, setHeadline] = useState(
    data.comps[0]?.name ? `${targetLast} vs ${lastOf(data.comps[0].name)}` : `${targetLast}: MLB comp`,
  )
  const [exportImgs, setExportImgs] = useState<Record<number, string> | null>(null)
  const [busy, setBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const exportRef = useRef<HTMLDivElement>(null)

  const fluidNodes: FluidCompNode[] = useMemo(() => {
    if (lens === 'outcome' && canOutcomeLens) {
      return profiles.outcomeComps.map(oc => ({
        id: oc.id,
        rank: oc.rank,
        name: oc.name,
        team: oc.team,
        score: oc.score,
        archetype: oc.archetype,
        pillar: 'Shape',
        profile: oc.profile,
      }))
    }
    return data.comps.map(c => {
      const prof = profiles.byId[c.id] ?? null
      return {
        id: c.id,
        rank: c.rank,
        name: c.name ?? `Pitcher ${c.id}`,
        team: c.team,
        score: c.score,
        archetype: prof?.archetype ?? 'Balanced',
        pillar: dominantPillar(c.groups),
        profile: prof,
      }
    })
  }, [lens, canOutcomeLens, profiles, data.comps])

  const activeNode = fluidNodes.find(n => n.id === selectedId) ?? fluidNodes[0] ?? null
  const activeShapeComp = activeNode ? data.comps.find(c => c.id === activeNode.id) ?? null : null
  const activeProfile = activeNode ? activeNode.profile ?? profiles.byId[activeNode.id] ?? null : null
  const targetProfile = profiles.target

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!fluidNodes.length) return null
    const top5 = fluidNodes.slice(0, 5)
    const best = top5[0]
    const mainPitch = t.pitches[0]
    return {
      tabKey: 'similar',
      tabLabel: 'Similar Pitchers',
      headline: `Closest MLB ${lens === 'outcome' ? 'result-profile' : 'pitch-shape & delivery'} comps.`,
      season: data.season,
      sampleNote: `Matched across pitch movement, delivery slot, velocity & mix · ${data.season} MLB`,
      kpis: [
        { label: 'Closest Comp', value: best.name.split(' ').slice(-1)[0], sub: `${best.team ?? 'MLB'} · ${Math.round(best.score)}% match`, accent: 'blue' },
        { label: 'Match Pillar', value: best.pillar, sub: best.archetype },
        { label: 'Primary Velo', value: mainPitch?.velo != null ? `${mainPitch.velo.toFixed(1)} mph` : '–', sub: mainPitch ? pitchLabel(mainPitch.type) : undefined },
        { label: 'Comps Pool', value: `${fluidNodes.length} arms`, sub: lens === 'outcome' ? 'Outcome lens' : 'Shape lens' },
      ],
      visual: {
        kind: 'bars',
        title: `Top 5 MLB comps (${lens === 'outcome' ? 'Result profile' : 'Shape & delivery'})`,
        subtitle: 'Overall similarity score (0 to 100) and closest shared pillar',
        rows: top5.map(n => ({
          label: n.name,
          sub: `${n.team ?? 'MLB'} · ${n.pillar}`,
          valueText: `${Math.round(n.score)}%`,
          detail: n.archetype,
          fill: Math.max(0.1, Math.min(1, n.score / 100)),
          color: n.id === best.id ? '#1D4ED8' : '#3B82F6',
        })),
      },
      highlights: [
        { label: 'Top match', value: `${best.name} (${Math.round(best.score)}%)`, tone: 'blue' },
        { label: 'Target archetype', value: targetProfile?.archetype ?? 'Balanced' },
        { label: 'Primary pitch shape', value: mainPitch?.ivb != null && mainPitch?.hb != null ? `${mainPitch.ivb.toFixed(1)}" IVB / ${mainPitch.hb.toFixed(1)}" HB` : '–' },
      ],
    }
  }, [fluidNodes, lens, data.season, t.pitches, targetProfile])
  useTabShareCard(shareSpec)

  const tp = t.pitches.find(p => p.type === pt) ?? t.pitches[0]
  const grid = tp?.grid ?? null
  const mult = grid ? pickedMult[tp.type] ?? defaultMult(grid) : 1
  const shownGridComps: GridComp[] = useMemo(
    () => (grid ? (isPro ? visibleComps(grid, mult, 10) : grid.comps.slice(0, 1)) : []),
    [grid, isPro, mult],
  )
  const multsByPitch = useMemo(
    () => Object.fromEntries(t.pitches.map(p => [p.type, p.grid ? pickedMult[p.type] ?? defaultMult(p.grid) : 1])),
    [t.pitches, pickedMult],
  )

  // Live preview images using ESPN headshots
  const previewImages = useMemo(() => {
    const ids = new Set<number>([
      t.id,
      ...(activeNode ? [activeNode.id] : []),
      ...fluidNodes.slice(0, 6).map(n => n.id),
      ...shownGridComps.slice(0, 5).map(c => c.id),
    ])
    const out: Record<number, string> = {}
    for (const pid of ids) {
      const espn = espnHeadshotUrl(pid)
      if (espn) out[pid] = espn
    }
    return out
  }, [t.id, activeNode, fluidNodes, shownGridComps])

  if (!activeNode) {
    return (
      <div className="sb">
        <style>{CSS}</style>
        <div className="sb-card">
          <h2 className="sb-h">Similar pitchers</h2>
          <p className="sb-sub">Requires 300+ tracked pitches and 60% arsenal overlap with an MLB arm.</p>
        </div>
      </div>
    )
  }

  function handleSelectNode(id: number) {
    setSelectedId(id)
    const found = fluidNodes.find(n => n.id === id)
    if (found) setHeadline(`${targetLast} vs ${lastOf(found.name)}`)
  }

  function handleChangeLens(nextLens: 'shape' | 'outcome') {
    setLens(nextLens)
    const first = nextLens === 'outcome' ? profiles.outcomeComps[0] : data.comps[0]
    if (first) {
      setSelectedId(first.id)
      setHeadline(`${targetLast} vs ${lastOf(first.name)}`)
    }
  }

  const mapTarget = t.pitches
    .filter(p => p.hb != null && p.ivb != null)
    .map(p => ({ type: p.type, hb: p.hb as number, ivb: p.ivb as number, usage: p.usage ?? undefined }))
  const mapComp: MapComp[] = activeShapeComp
    ? [
        {
          color: COMP_BLUE,
          label: activeShapeComp.name ?? 'Comp',
          emphasis: true,
          pitches: activeShapeComp.lines
            .filter(l => l.theirs && l.theirs.hb != null && l.theirs.ivb != null)
            .map(l => ({ type: l.type, hb: l.theirs!.hb as number, ivb: l.theirs!.ivb as number })),
        },
      ]
    : []

  const activeArm = activeShapeComp?.delivery.arm ?? activeProfile?.raw.slot ?? null
  const nextComps = fluidNodes.filter(n => n.id !== activeNode.id).slice(0, 3)

  async function downloadPng() {
    if (!canExport || busy) return
    setBusy(true)
    setStatusMsg('')
    try {
      const ids =
        exportMode === 'pitch'
          ? [t.id, ...shownGridComps.slice(0, 5).map(c => c.id)]
          : [t.id, activeNode.id, ...nextComps.map(c => c.id)]
      const dataUris = await similarExportImages(Array.from(new Set(ids)))
      setExportImgs(dataUris)
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(null))))
      const node = exportRef.current
      if (!node) throw new Error('export canvas not ready')
      const url = await toPng(node, {
        pixelRatio: 2,
        width: 1080,
        height: 1350,
        backgroundColor: GT.paper,
        cacheBust: true,
      })
      const a = document.createElement('a')
      const safeT = (t.name ?? 'pitcher').toLowerCase().replace(/[^a-z0-9]+/g, '-')
      const safeC = activeNode.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      a.href = url
      a.download =
        exportMode === 'pitch' && tp
          ? `${safeT}-${tp.type.toLowerCase()}-twins-${data.season}.png`
          : `${safeT}-vs-${safeC}-${data.season}.png`
      a.click()
      setStatusMsg('Saved PNG (2160 × 2700).')
    } catch (e) {
      console.error('[SimilarBoard] PNG export failed:', e instanceof Error ? e.message : e)
      setStatusMsg('Export failed. Try again.')
    } finally {
      setBusy(false)
      setExportImgs(null)
    }
  }

  async function copyPostText() {
    try {
      await navigator.clipboard.writeText(buildCaption(data, multsByPitch, window.location.origin))
      setStatusMsg('Caption copied.')
    } catch {
      setStatusMsg('Could not copy.')
    }
  }

  const activeEspn = espnHeadshotUrl(activeNode.id)

  return (
    <div className="sb">
      <style>{CSS}</style>

      {/* 1. Fluid Similarity Map + Animated Spider Wheel */}
      <section className="sb-card">
        <div className="sb-head">
          <div>
            <h2 className="sb-h">
              {data.partial ? `${levelLabel} to MLB comps` : 'Similar pitchers'}
            </h2>
            <p className="sb-sub">
              {t.name} ({levelLabel}, {t.nPitches.toLocaleString('en-US')} pitches) · {data.season}
            </p>
          </div>
          <div className="sb-row">
            {data.levels.length > 1 && (
              <select
                className="sb-sel"
                aria-label="Level"
                value={data.level}
                onChange={e => router.push(`?level=${e.target.value}`)}
              >
                {data.levels.map(lv => (
                  <option key={lv} value={lv}>
                    {lv === 'mlb' ? 'MLB' : LEVEL_LABEL[lv as Level] ?? lv.toUpperCase()}
                  </option>
                ))}
              </select>
            )}
            {data.seasons.length > 1 && (
              <select
                className="sb-sel"
                aria-label="Season"
                value={data.season}
                onChange={e => router.push(`?level=${data.level}&season=${e.target.value}`)}
              >
                {data.seasons.map(yr => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            )}
            {canExport && (
              <a href="#export-studio" className="sb-btn primary">
                Export PNG ↓
              </a>
            )}
          </div>
        </div>

        <div className="sb-stage">
          <SimilarFluidMap
            subjectId={t.id}
            subjectName={t.name ?? 'Pitcher'}
            subjectSub={data.partial ? levelLabel : 'MLB'}
            nodes={fluidNodes}
            selectedId={activeNode.id}
            onSelect={handleSelectNode}
            lens={lens}
            canOutcomeLens={canOutcomeLens}
            onChangeLens={handleChangeLens}
          />

          <div style={{ display: 'grid', gap: 14 }}>
            {/* Active Comp Compact Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingBottom: 12, borderBottom: `1px solid ${C.line}` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <span style={{ width: 46, height: 46, borderRadius: '50%', overflow: 'hidden', border: `3px solid ${COMP_BLUE}`, background: C.sand, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                  <b style={{ fontSize: 13 }}>{activeNode.name.split(' ').map(w => w[0]).slice(0, 2).join('')}</b>
                  {activeEspn && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={activeEspn}
                      alt=""
                      width={46}
                      height={46}
                      onError={e => { e.currentTarget.style.display = 'none' }}
                      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top', background: C.card }}
                    />
                  )}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color: C.ink, lineHeight: 1.15 }}>
                    #{activeNode.rank} {activeNode.name}
                  </div>
                  <div style={{ fontSize: 12, color: C.mute, marginTop: 2 }}>
                    {activeNode.team ?? 'MLB'} · {activeNode.archetype} · Match {Math.round(activeNode.score)}
                  </div>
                </div>
              </div>
              <Link href={`/mlb/lab/pitching-lab/${activeNode.id}`} className="sb-btn">
                Lab ↗
              </Link>
            </div>

            <SimilarSpiderWheel
              target={targetProfile}
              comp={activeProfile}
              targetName={t.name ?? 'Target'}
              compName={activeNode.name}
            />

            {!isPro && <LockedRows count={data.hidden} what="MLB comps" />}
          </div>
        </div>
      </section>

      {/* 2. Match Breakdown + Ranked Match Board */}
      <SimilarMatchBreakdown
        data={data}
        lens={lens}
        nodes={fluidNodes}
        activeNode={activeNode}
        activeShapeComp={activeShapeComp}
        targetProfile={targetProfile}
        activeProfile={activeProfile}
        profilesById={profiles.byId}
        isPro={isPro}
        onSelect={handleSelectNode}
      />

      {/* 3. Traced Arm Slot + Movement Overlay + Minimal Pitch Table */}
      <section className="sb-card">
        <div className="sb-head">
          <div>
            <h3 className="sb-h">Arm slot, movement and pitches</h3>
            <p className="sb-sub">
              {t.name} (orange) vs {activeNode.name} (blue)
            </p>
          </div>
          {t.pitches.length > 0 && (
            <button type="button" className="sb-btn" aria-pressed={showTuner} onClick={() => setShowTuner(v => !v)}>
              {showTuner ? 'Hide pitch tolerance tuner' : 'Tune single-pitch tolerance'}
            </button>
          )}
        </div>

        <div className="sb-phys">
          <div>
            <TracedArmSlot
              hand={t.hand}
              hisArm={t.delivery.arm}
              hisLabel={targetLast}
              compArm={activeArm}
              compLabel={lastOf(activeNode.name)}
              w={276}
              h={206}
            />
          </div>

          <div>
            <MovementMap
              target={mapTarget}
              comps={mapComp}
              px={316}
              label={`${t.name ?? 'Target'} and ${activeNode.name} movement`}
            />
          </div>

          <div className="sb-tbl-wrap">
            <table className="sb-tbl">
              <thead>
                <tr>
                  <th>Pitch</th>
                  <th>Match</th>
                  <th>Mix</th>
                  <th>Speed</th>
                  <th>Ride</th>
                  <th>Run</th>
                  <th>Zone</th>
                  <th>Whiff</th>
                </tr>
              </thead>
              <tbody>
                {(activeShapeComp ? activeShapeComp.lines : t.pitches.map(p => ({ type: p.type, usage: p.usage ?? 0, theirUsage: null, d: null, theirs: null, mine: p }))).map(l => {
                  const m = l.mine
                  const c = l.theirs
                  const pMatch = l.d != null ? Math.round(100 * Math.exp(-l.d / 1.2)) : null
                  return (
                    <tr key={l.type}>
                      <td style={{ fontWeight: 800 }}>
                        <i style={{ width: 9, height: 9, borderRadius: 2, background: pitchColor(l.type), display: 'inline-block', marginRight: 7 }} />
                        {pitchLabel(l.type)}
                      </td>
                      <td style={{ fontWeight: 800, color: pMatch != null && pMatch >= 80 ? MATCH_FG : C.ink }}>
                        {pMatch != null ? pMatch : '–'}
                      </td>
                      <td>
                        <span className="o">{pct(l.usage)}</span>
                        {c && <span className="b"> / {pct(l.theirUsage)}</span>}
                      </td>
                      <td>
                        <span className="o">{f1(m.velo)}</span>
                        {c && <span className="b"> / {f1(c.velo)}</span>}
                      </td>
                      <td>
                        <span className="o">{sg(m.ivb)}</span>
                        {c && <span className="b"> / {sg(c.ivb)}</span>}
                      </td>
                      <td>
                        <span className="o">{sg(m.hb)}</span>
                        {c && <span className="b"> / {sg(c.hb)}</span>}
                      </td>
                      <td>
                        <span className="o">{pct(m.zone)}</span>
                        {c && <span className="b"> / {pct(c.zone)}</span>}
                      </td>
                      <td style={{ color: C.mute }}>
                        {pct(m.whiff)}
                        {c ? ` / ${pct(c.whiff)}` : ''}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="sb-foot">
              {data.partial
                ? `${levelLabel} tracks arm angle, mix, speed, ride, run and zone rate; release point, extension, spin and plate coordinates are left out.`
                : 'Same-hand MLB pitchers (500+ pitches). Orange = target, blue = comp. Whiff% is results context.'}
            </p>
          </div>
        </div>

        {/* Collapsible 12-measure pitch tolerance tuner */}
        {showTuner && tp && grid && (
          <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.line}` }}>
            <div className="sb-row" style={{ marginBottom: 10 }}>
              {t.pitches.map(p => (
                <button
                  key={p.type}
                  type="button"
                  className="sb-btn"
                  aria-pressed={p.type === tp.type}
                  onClick={() => setPt(p.type)}
                >
                  <i style={{ width: 8, height: 8, borderRadius: 2, background: pitchColor(p.type), display: 'inline-block' }} />
                  {pitchLabel(p.type)} {pct(p.usage)}
                </button>
              ))}
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: C.mute }}>Tolerance</span>
                <input
                  type="range"
                  aria-label="Tolerance"
                  min={0}
                  max={grid.mults.length - 1}
                  step={1}
                  value={Math.max(0, grid.mults.indexOf(mult))}
                  onChange={e => setPickedMult(prev => ({ ...prev, [tp.type]: grid.mults[Number(e.target.value)] }))}
                  style={{ accentColor: C.orange, width: 160 }}
                />
                <b style={{ fontSize: 15 }}>×{mult}</b>
              </div>
            </div>

            <GridCells pitch={tp} grid={grid} mult={mult} comp={null} />

            {shownGridComps.length > 0 && (
              <div className="sb-tbl-wrap" style={{ marginTop: 10 }}>
                <table className="sb-tbl" style={{ minWidth: 920 }}>
                  <thead>
                    <tr>
                      <th>Pitcher</th>
                      <th>Inside</th>
                      {COMPONENT_ORDER.map(k => (
                        <th key={k}>{COMPONENTS[k].label}</th>
                      ))}
                      <th>Whiff</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownGridComps.map((c, idx) => {
                      const ic = insideCount(tp, c.card, grid, mult)
                      return (
                        <tr key={c.id}>
                          <td style={{ fontWeight: 800 }}>
                            <i style={{ width: 8, height: 8, borderRadius: 4, background: COMP_COLORS[idx % COMP_COLORS.length], display: 'inline-block', marginRight: 6 }} />
                            {c.name} <span style={{ fontWeight: 600, color: C.mute }}>{c.team ?? ''}</span>
                          </td>
                          <td style={{ fontWeight: 800, color: c.pass <= mult + 1e-9 ? MATCH_FG : C.mute }}>
                            {c.pass <= mult + 1e-9 ? `${ic.n}/${ic.of}` : `×${c.pass.toFixed(1)}`}
                          </td>
                          {COMPONENT_ORDER.map(k => {
                            const v = c.card[k]
                            const ok = grid.avail.includes(k) ? inside(tp, c.card, k, grid.tol, mult) : null
                            return (
                              <td key={k} style={{ background: ok ? MATCH_BG : undefined, color: ok === false ? C.mute : undefined }}>
                                {v == null ? '–' : COMPONENTS[k].fmt(v)}
                              </td>
                            )
                          })}
                          <td style={{ color: C.mute }}>{pct(c.card.whiff)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {!isPro && (
              <LockedRows
                count={Math.max(0, (grid.all[mkey(mult)] ?? 0) - (shownGridComps[0] && shownGridComps[0].pass <= mult + 1e-9 ? 1 : 0))}
                what="pitch twins"
              />
            )}
          </div>
        )}
      </section>

      {/* 3. Owner / Pro Export Studio (Live Preview + 2x Retina PNG) */}
      {canExport && (
        <section className="sb-card" id="export-studio">
          <div className="sb-head">
            <div>
              <h3 className="sb-h">Export PNG</h3>
              <p className="sb-sub">1080 × 1350 · ESPN headshots · Spider wheel · Traced arm slot</p>
            </div>
            {statusMsg && <span role="status" style={{ fontSize: 12.5, fontWeight: 700, color: MATCH_FG }}>{statusMsg}</span>}
          </div>

          <div className="sb-export">
            <div style={{ display: 'grid', gap: 10 }}>
              <div className="sb-row">
                <button type="button" className="sb-btn" aria-pressed={exportMode === 'blueprint'} onClick={() => setExportMode('blueprint')}>
                  Comp blueprint
                </button>
                <button type="button" className="sb-btn" aria-pressed={exportMode === 'pitch'} onClick={() => setExportMode('pitch')} disabled={!tp}>
                  Single pitch
                </button>
              </div>

              {exportMode === 'blueprint' && (
                <>
                  <input
                    className="sb-input"
                    aria-label="Graphic headline"
                    value={headline}
                    onChange={e => setHeadline(e.target.value.slice(0, 52))}
                  />
                  <select className="sb-sel" aria-label="Club accent" value={club} onChange={e => setClub(e.target.value)}>
                    <option value="">Default club bar ({t.team ?? 'x9Lab'})</option>
                    {[...MLB_TEAMS].sort((a, b) => a.name.localeCompare(b.name)).map(tm => (
                      <option key={tm.abbrev} value={tm.abbrev}>{tm.name}</option>
                    ))}
                  </select>
                </>
              )}

              <div className="sb-row" style={{ marginTop: 4 }}>
                <button type="button" className="sb-btn primary" onClick={downloadPng} disabled={busy}>
                  {busy ? 'Rendering…' : 'Download PNG (2×)'}
                </button>
                <button type="button" className="sb-btn" onClick={copyPostText}>
                  Copy text
                </button>
              </div>
            </div>

            <div className="sb-prev-wrap">
              <div className="sb-prev-box">
                <div style={{ width: 1080, height: 1350, transform: 'scale(0.4)', transformOrigin: 'top left', pointerEvents: 'none' }}>
                  {exportMode === 'pitch' && tp ? (
                    <SinglePitchTwinGraphic data={data} pitch={tp} comps={shownGridComps} mult={mult} images={previewImages} />
                  ) : (
                    <SimilarBlueprintGraphic
                      data={data}
                      comp={{
                        id: activeNode.id,
                        rank: activeNode.rank,
                        name: activeNode.name,
                        team: activeNode.team,
                        score: activeNode.score,
                        arm: activeArm,
                        lines: activeShapeComp?.lines ?? null,
                      }}
                      targetProfile={targetProfile}
                      compProfile={activeProfile}
                      images={previewImages}
                      headline={headline}
                      club={club || null}
                      lensLabel={lens === 'outcome' ? 'Result Profile Comp' : 'Pitch Shape Comp'}
                      nextComps={nextComps}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4. MiLB Quick-Jump */}
      {featuredMilb.length > 0 && (
        <section className="sb-card">
          <div className="sb-head">
            <h3 className="sb-h">MiLB to MLB prospects</h3>
          </div>
          <div className="sb-milb">
            {featuredMilb.map(p => {
              const pic = espnHeadshotUrl(p.id)
              return (
                <Link key={`${p.level}-${p.id}`} href={`/mlb/lab/pitching-lab/${p.id}/similar?level=${p.level}`}>
                  <span style={{ width: 38, height: 38, borderRadius: '50%', overflow: 'hidden', border: `2px solid ${C.orange}`, background: C.sand, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', position: 'relative', fontSize: 12, fontWeight: 800 }}>
                    {p.name.split(' ').map(w => w[0]).slice(0, 2).join('')}
                    {pic && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={pic} alt="" width={38} height={38} onError={e => { e.currentTarget.style.display = 'none' }} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top', background: C.card }} />
                    )}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                    <div style={{ fontSize: 11.5, color: C.mute }}>
                      {LEVEL_LABEL[p.level as Level] ?? p.level.toUpperCase()}
                      {p.topCompName ? ` · ${lastOf(p.topCompName)}` : ''}
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      {/* Off-screen 1080 x 1350 capture node */}
      {exportImgs && (
        <div aria-hidden style={{ position: 'fixed', left: -20000, top: 0, pointerEvents: 'none' }}>
          <div ref={exportRef}>
            {exportMode === 'pitch' && tp ? (
              <SinglePitchTwinGraphic data={data} pitch={tp} comps={shownGridComps} mult={mult} images={exportImgs} />
            ) : (
              <SimilarBlueprintGraphic
                data={data}
                comp={{
                  id: activeNode.id,
                  rank: activeNode.rank,
                  name: activeNode.name,
                  team: activeNode.team,
                  score: activeNode.score,
                  arm: activeArm,
                  lines: activeShapeComp?.lines ?? null,
                }}
                targetProfile={targetProfile}
                compProfile={activeProfile}
                images={exportImgs}
                headline={headline}
                club={club || null}
                lensLabel={lens === 'outcome' ? 'Result Profile Comp' : 'Pitch Shape Comp'}
                nextComps={nextComps}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
