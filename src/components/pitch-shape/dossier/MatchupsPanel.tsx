'use client'
// src/components/pitch-shape/dossier/MatchupsPanel.tsx
//
// Front-office Team Lineup & Shape-Specific Attack Workbench:
//   - Dial in ANY of the 30 MLB teams against BOTH All [Hand]HP [Pitch] AND pitches strictly
//     within +-1.0" / +-1.5" / +-2.0" of THIS pitcher's movement shape.
//   - Spotlights the opposing team's Top of Order (Top 3 hitters) vs THIS exact shape and where they are susceptible.
//   - Connects HOW the pitch leaves his hand (Rel Z, Rel X, Extension, Arm Slot, VAA, HAA, +-SD scatter)
//     to the selected batter's 17-zone attack map (toggleable between All [Pitch] and Exact Shape +-tol").
//   - Individual InfoTip (i) button on every KPI card, chart, and table.

import { useMemo, useState } from 'react'
import PlayerPhoto from '@/components/lab-profile/PlayerPhoto'
import { TeamBadge } from '@/components/front-office/pitching/Avatar'
import { C, C_HEX } from '@/components/team/ui'
import { heatRgbAt } from '@/components/pitch-shape/heatGrid'
import { MLB_TEAMS } from '@/lib/teams'
import { lineupMatchupAction } from '@/app/mlb/lab/pitch-shape/actions'
import { INNER, LAYOUT, ZONES17, type Zone17 } from '@/lib/pitching-lab/zones17'
import type { BatterZoneCell, LineupBatterMatchup, LineupMatchupPayload } from '@/lib/pitch-shape/matchups'
import type { BatterShapeSlice, ShapeTolKey } from '@/lib/pitch-shape/shape-pool'
import type { ShapeDossierData } from '@/lib/pitch-shape/dossier'
import InfoTip from './InfoTip'
import { f1, f2, f3, int0, pct1, SHAPE_TOLS, signed } from './fmt'

const toneCls = (v: number | null | undefined, thresh = 0.005) =>
  v == null ? 'sd-neu' : v > thresh ? 'sd-pos' : v < -thresh ? 'sd-neg' : 'sd-neu'

const RING_LABELS: Partial<Record<Zone17, string>> = {
  ut: 'Up-3B', u: 'Above', uf: 'Up-1B',
  t: '3B Side', f: '1B Side',
  dt: 'Low-3B', d: 'Below', df: 'Low-1B',
}

/** Determine which 17-zone cells THIS pitch shape naturally attacks based on IVB, HB, hand, and pitch_shape_locations. */
function shapeTargetZones(data: ShapeDossierData): { zones: Set<Zone17>; label: string; laneNote: string } {
  const ivb = data.shapeMetrics.find(m => m.key === 'ivb')?.value ?? 10
  const hb = data.shapeMetrics.find(m => m.key === 'hb')?.value ?? 0
  const vaa = data.approach.vaa
  const ext = data.approach.ext
  const relZ = data.approach.relZ
  const slot = data.shapeMetrics.find(m => m.key === 'slot')?.value ?? null
  const loc = data.loc
  const upperBias = loc ? loc.upper >= loc.lower : ivb >= 13
  const rhp = data.hand === 'R'

  const extTag = ext != null && ext >= 6.5 ? `long ${f2(ext)}' extension (shortens reaction time)` : ext != null ? `${f2(ext)}' extension` : 'release'
  const vaaTag = vaa != null ? `${f1(vaa)}° VAA` : null
  const relTag = relZ != null ? `${f2(relZ)}' release height` : null
  const slotTag = slot != null ? `${Math.round(slot)}° arm slot` : null

  if (['FF', 'FC'].includes(data.type) && (ivb >= 14 || upperBias)) {
    const flat = vaa != null && vaa > -4.8
    return {
      zones: new Set<Zone17>(['z1', 'z2', 'z3', 'u']),
      label: `Upper Third + Above Zone (ride ${signed(ivb, 1, '"')})`,
      laneNote: `${[relTag, slotTag, extTag, vaaTag].filter(Boolean).join(' · ')}. ${flat ? 'Flatter approach angle lets this ride play above the bat plane' : 'Ride holds plane through the top rail'}: attack high-in and above the letters rather than middle-down.`,
    }
  }
  if (['SL', 'ST', 'SV'].includes(data.type) || hb <= -5) {
    return rhp
      ? {
          zones: new Set<Zone17>(['z6', 'z9', 'f', 'df', 'd']),
          label: `Low / Glove-Side Sweep (HB ${signed(hb, 1, '"')})`,
          laneNote: `${[relTag, slotTag, extTag, vaaTag].filter(Boolean).join(' · ')}. Glove-side break runs away from RHH and back-foots LHH: aim for the outer half and finish off the 1B edge or below the knee.`,
        }
      : {
          zones: new Set<Zone17>(['z4', 'z7', 't', 'dt', 'd']),
          label: `Low / Glove-Side Sweep (HB ${signed(hb, 1, '"')})`,
          laneNote: `${[relTag, slotTag, extTag, vaaTag].filter(Boolean).join(' · ')}. Glove-side break runs away from LHH and back-foots RHH: aim for the outer half and finish off the 3B edge or below the knee.`,
        }
  }
  if (['CH', 'FS', 'CU', 'KC'].includes(data.type) || ivb < 5) {
    return {
      zones: new Set<Zone17>(['z7', 'z8', 'z9', 'd', 'dt', 'df']),
      label: `Lower Third + Below Zone (IVB ${signed(ivb, 1, '"')})`,
      laneNote: `${[relTag, slotTag, extTag, vaaTag].filter(Boolean).join(' · ')}. Steep late depth tunnels off the fastball release point before diving under the barrel: bury at the bottom rail and shadow below the knees.`,
    }
  }
  return rhp
    ? {
        zones: new Set<Zone17>(['z4', 'z7', 'z8', 't', 'd']),
        label: `Low / Arm-Side Run (HB ${signed(hb, 1, '"')})`,
        laneNote: `${[relTag, slotTag, extTag, vaaTag].filter(Boolean).join(' · ')}. Heavy arm-side run bores onto RHH hands and runs off the 3B corner to LHH: target low-in to RHH for weak ground contact and low-away shadow to LHH.`,
      }
    : {
        zones: new Set<Zone17>(['z6', 'z8', 'z9', 'f', 'd']),
        label: `Low / Arm-Side Run (HB ${signed(hb, 1, '"')})`,
        laneNote: `${[relTag, slotTag, extTag, vaaTag].filter(Boolean).join(' · ')}. Heavy arm-side run bores onto LHH hands and runs off the 1B corner to RHH: target low-in to LHH and low-away shadow to RHH.`,
      }
}

function targetZoneScore(zones: BatterZoneCell[], targets: Set<Zone17>): { xwoba: number | null; whiff: number | null; n: number } {
  let n = 0, sw = 0, wh = 0, pa = 0, xwS = 0
  for (const z of zones) {
    if (!targets.has(z.zone)) continue
    n += z.n
    sw += z.swings
    if (z.whiff != null) wh += z.whiff * z.swings
    pa += z.pa
    if (z.xwoba != null) xwS += z.xwoba * z.pa
  }
  return {
    n,
    whiff: sw >= 3 ? wh / sw : null,
    xwoba: pa >= 2 ? xwS / pa : null,
  }
}

function BatterZoneMap({
  batter,
  shapeSlice,
  data,
  mode,
  source,
  tolLabel,
  targetZones,
  targetLabel,
  laneNote,
}: {
  batter: LineupBatterMatchup
  shapeSlice: BatterShapeSlice | null
  data: ShapeDossierData
  mode: 'xwoba' | 'whiff'
  source: 'all' | 'shape'
  tolLabel: string
  targetZones: Set<Zone17>
  targetLabel: string
  laneNote: string
}) {
  const activeZones = source === 'shape' && shapeSlice ? shapeSlice.zones : batter.zones
  const byZ = new Map<Zone17, BatterZoneCell>(activeZones.map(z => [z.zone, z]))
  const tzScore = targetZoneScore(activeZones, targetZones)

  const cellStyle = (z: BatterZoneCell | undefined) => {
    if (!z) return undefined
    const v = mode === 'xwoba' ? z.xwoba : z.whiff
    if (v == null) return undefined
    const pos =
      mode === 'xwoba'
        ? Math.max(0, Math.min(1, 0.5 + (0.33 - v) / 0.34))
        : Math.max(0, Math.min(1, 0.5 + (v - 0.24) / 0.36))
    const rgb = heatRgbAt(pos, false)
    const strong = Math.abs(pos - 0.5) > 0.3
    return { background: `rgb(${rgb.join(',')})`, color: strong ? C_HEX.card : C_HEX.ink }
  }

  const cellVal = (z: BatterZoneCell | undefined) => {
    if (!z) return '–'
    return mode === 'xwoba' ? f3(z.xwoba) : pct1(z.whiff)
  }

  const slot = data.shapeMetrics.find(m => m.key === 'slot')?.value ?? null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <PlayerPhoto id={batter.id} name={batter.name} size={42} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: C.ink }}>{batter.name}</div>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
            Bats {batter.bats} · {batter.archetype} ·{' '}
            {source === 'shape'
              ? `vs ${tolLabel} Shape (n=${int0(shapeSlice?.n ?? 0)})`
              : `vs All ${data.hand}HP ${data.typeName} (n=${int0(batter.handN)})`}
          </div>
        </div>
      </div>

      {/* How the pitch leaves his hand -> Attack Plan box */}
      <div className="sd-attackbox">
        <div className="ah">
          <span>How {data.name.split(' ').slice(-1)[0]}&apos;s Pitch Leaves His Hand · Attack Plan</span>
          <InfoTip
            title="Release Geometry & Shape-to-Batter Attack Plan"
            what="Connects this pitcher's physical release point, extension, arm angle, vertical/horizontal approach angles (VAA/HAA), and movement scatter to where this batter is susceptible."
            how="Attacking a hitter is not just throwing to a static cold zone: a flat-VAA, high-extension fastball plays up above the zone, whereas a steep, low-release pitch plays down."
            why="Shows scouts both the physical delivery lane (how the ball enters the zone) and how this specific batter performed against pitches inside +-1.0/1.5/2.0 in of that exact shape."
          />
        </div>
        <div className="am">
          <span>Rel Z <b>{data.approach.relZ != null ? `${f2(data.approach.relZ)}'` : '–'}</b></span>
          <span>Rel Side <b>{data.approach.relX != null ? signed(data.approach.relX, 2, "'") : '–'}</b></span>
          <span>Ext <b>{data.approach.ext != null ? `${f2(data.approach.ext)}'` : '–'}</b></span>
          <span>Slot <b>{slot != null ? `${Math.round(slot)}°` : '–'}</b></span>
          <span>VAA <b>{data.approach.vaa != null ? `${f1(data.approach.vaa)}°` : '–'}</b></span>
          {data.spread.sdIvb != null && data.spread.sdHb != null && (
            <span>Scatter <b>±{f1(data.spread.sdIvb)}" / ±{f1(data.spread.sdHb)}"</b></span>
          )}
        </div>
        <div className="ap">{laneNote}</div>
        {shapeSlice && (
          <div className="am" style={{ paddingTop: 4, borderTop: `1px solid ${C.line}` }}>
            <span>
              {batter.name.split(' ').slice(-1)[0]} vs {tolLabel} Exact Shape: <b>{f3(shapeSlice.xwoba)} xwOBA</b> · <b>{pct1(shapeSlice.whiff)} Whiff</b> · <b>{pct1(shapeSlice.csw)} CSW</b> (n={int0(shapeSlice.n)}, {int0(shapeSlice.pa)} PA)
            </span>
          </div>
        )}
      </div>

      {/* Full 17-Zone 5x5 Catcher's View Grid (9 Inner + 8 Outer Ring) */}
      <div className="sd-z17" role="grid" aria-label={`${batter.name} 17-zone attack map`}>
        {ZONES17.map(zId => {
          const pos = LAYOUT[zId]
          const z = byZ.get(zId)
          const isInner = (INNER as readonly string[]).includes(zId)
          const isTarget = targetZones.has(zId)
          return (
            <div
              key={zId}
              className={`sd-z17-cell${isInner ? ' inner' : ''}${isTarget ? ' target' : ''}`}
              style={{
                gridColumn: `${pos.c + 1} / span ${pos.w}`,
                gridRow: `${pos.r + 1} / span ${pos.h}`,
                ...cellStyle(z),
              }}
              title={`${zId}: n=${z?.n ?? 0}, swings=${z?.swings ?? 0}, PA=${z?.pa ?? 0}`}
            >
              {!isInner && <span className="zl">{RING_LABELS[zId]}</span>}
              <b>{cellVal(z)}</b>
              <small>n={z?.n ?? 0}</small>
            </div>
          )
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 600, color: C.mute, maxWidth: 340, margin: '0 auto', width: '100%' }}>
        <span>← 3B Side</span>
        <span style={{ color: C.orangeText }}>Dashed = Natural Shape Lane</span>
        <span>1B Side →</span>
      </div>

      <div className="sd-readout">
        <span>Shape Lane ({targetLabel.split('(')[0].trim()}) <b>{f3(tzScore.xwoba)} xwOBA · {pct1(tzScore.whiff)} Whiff</b> (n={tzScore.n})</span>
        <span>Best Attack <b>{(source === 'shape' ? shapeSlice?.bestAttackZone : batter.bestAttackZone) ?? batter.bestAttackZone ?? '–'}</b></span>
        <span>Danger <b>{(source === 'shape' ? shapeSlice?.dangerZone : batter.dangerZone) ?? batter.dangerZone ?? '–'}</b></span>
      </div>
    </div>
  )
}

export default function MatchupsPanel({
  data,
  initialMatchup,
}: {
  data: ShapeDossierData
  initialMatchup: LineupMatchupPayload | null
}) {
  const [team, setTeam] = useState<string>(initialMatchup?.team ?? (data.club.abbr === 'PHI' ? 'LAD' : 'PHI'))
  const [tol, setTol] = useState<ShapeTolKey>(initialMatchup?.shapeOverlay?.tol ?? '1.5')
  const [matchup, setMatchup] = useState<LineupMatchupPayload | null>(initialMatchup)
  const [loading, setLoading] = useState(false)
  const [zoneMode, setZoneMode] = useState<'xwoba' | 'whiff'>('xwoba')
  const [zoneSource, setZoneSource] = useState<'all' | 'shape'>('all')
  const [selectedId, setSelectedId] = useState<number | null>(() => initialMatchup?.batters[0]?.id ?? null)

  const teams = MLB_TEAMS.filter(t => t.abbrev !== data.club.abbr)
  const shapeTarget = useMemo(() => shapeTargetZones(data), [data])
  const myIvb = data.shapeMetrics.find(m => m.key === 'ivb')?.value ?? 10
  const myHb = data.shapeMetrics.find(m => m.key === 'hb')?.value ?? 0
  const tolLabel = SHAPE_TOLS.find(t => t.key === tol)?.label ?? '±1.5"'

  async function loadTeam(abbr: string, nextTol: ShapeTolKey) {
    setTeam(abbr)
    setTol(nextTol)
    setLoading(true)
    try {
      const next = await lineupMatchupAction(abbr, data.type, data.hand, data.season, {
        ivb: myIvb,
        hb: myHb,
        tol: nextTol,
      })
      setMatchup(next)
      if (abbr !== team) setSelectedId(next?.batters[0]?.id ?? null)
    } finally {
      setLoading(false)
    }
  }

  const batters = matchup?.batters ?? []
  const activeBatter = batters.find(b => b.id === selectedId) ?? batters[0] ?? null
  const sum = matchup?.teamSummary
  const lg = matchup?.leagueAvg
  const ov = matchup?.shapeOverlay ?? null
  const top3 = ov?.topOrder ?? null
  const activeSlice = activeBatter && ov ? ov.byBatter[activeBatter.id] ?? null : null

  const dangerBat = [...batters].filter(b => b.pa >= 20 && b.xwoba != null).sort((a, b) => b.xwoba! - a.xwoba!)[0] ?? null
  const targetBat = [...batters].filter(b => b.pa >= 20 && b.whiff != null).sort((a, b) => b.whiff! - a.whiff!)[0] ?? null

  // Quadrant SVG plot bounds (X = Whiff%, Y = xwOBA)
  const W = 440, H = 300, ml = 46, mr = 18, mt = 18, mb = 36
  const xMin = 0.04, xMax = 0.48
  const yMin = 0.16, yMax = 0.52
  const X = (v: number) => ml + (Math.max(0, Math.min(1, (v - xMin) / (xMax - xMin)))) * (W - ml - mr)
  const Y = (v: number) => mt + (1 - Math.max(0, Math.min(1, (v - yMin) / (yMax - yMin)))) * (H - mt - mb)
  const lgX = X(lg?.whiff ?? 0.22)
  const lgY = Y(lg?.xwoba ?? 0.33)

  return (
    <div className="sd-stack">
      {/* 1. 30-Team Opponent Dial-In Bar + Shape Variance Selector */}
      <section className="sd-card">
        <div className="sd-ch">
          <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
            Dial In Opposing Team · {team} vs {tolLabel} {data.typeName} Shape
            <InfoTip
              align="left"
              title="Team Lineup vs Exact Shape Matchup"
              what="Filters real MLB pitch logs from peers throwing within +-1.0 in, +-1.5 in, or +-2.0 in of THIS pitcher's Ride and Run, then isolates every pitch seen by the selected team's hitters (and specifically their Top 3 bats)."
              how="Because pitch shape naturally scatters +-1.5 to +-2.5 inches pitch-to-pitch, +-1.5 in captures the real movement cloud this lineup faces. Full-season splits against all RHP/LHP pitches of this type are always shown alongside as a large-sample anchor."
              why="Answers a scout's real advance-scouting question: how does this team's top of the order actually hit THIS exact shape, and which zones should this delivery attack?"
            />
          </h3>
          <div className="sd-seg" role="group" aria-label="Shape variance window">
            {SHAPE_TOLS.map(t => (
              <button key={t.key} type="button" aria-pressed={tol === t.key} onClick={() => void loadTeam(team, t.key)}>
                {t.label} Shape
              </button>
            ))}
          </div>
        </div>

        <div className="sd-teamstrip" role="group" aria-label="Select MLB team lineup">
          {teams.map(t => (
            <button
              key={t.abbrev}
              type="button"
              className="sd-tbtn"
              aria-pressed={team === t.abbrev}
              onClick={() => void loadTeam(t.abbrev, tol)}
            >
              <TeamBadge id={t.id} size={16} disc={false} />
              <span>{t.abbrev}</span>
            </button>
          ))}
        </div>

        <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
          {loading
            ? `Loading ${team} vs ${tolLabel} shape...`
            : `${team} · ${batters.length} primary hitters · ${ov ? `${int0(ov.teamSummary.n)} pitches within ${tolLabel} of ${f1(ov.ivb)}"/${f1(ov.hb)}" (${ov.peersUsed} MLB peers)` : 'Shape pool unavailable'}`}
        </div>

        {/* 5-Second Team & Top-of-Order Shape Verdict Strip (EVERY card has its own InfoTip) */}
        {sum && (
          <div className="sd-verdict-grid">
            <div className="sd-vcard">
              <div className="kh">
                <span className="k">{team} vs {tolLabel} Shape</span>
                <InfoTip
                  align="left"
                  title={`${team} Lineup vs Exact ${tolLabel} Shape`}
                  what={`Actual xwOBA and Whiff% posted by ${team}'s primary hitters specifically against MLB pitches within ${tolLabel} of his Ride and Run.`}
                  how="Bottom anchor shows their full-season line against ALL pitches of this type for sample-size stability."
                  why="Reveals whether this lineup handles his specific movement profile better or worse than generic pitch-type averages."
                />
              </div>
              <div className="v" style={{ color: ov?.teamSummary.xwoba != null && lg?.xwoba != null ? (ov.teamSummary.xwoba < lg.xwoba - 0.015 ? C.goodText : ov.teamSummary.xwoba > lg.xwoba + 0.015 ? C.badText : C.ink) : C.ink }}>
                {ov?.teamSummary.xwoba != null ? `${f3(ov.teamSummary.xwoba)} xwOBA` : f3(sum.xwoba)}
              </div>
              <div className="s">
                {ov
                  ? `Whiff ${pct1(ov.teamSummary.whiff)} · CSW ${pct1(ov.teamSummary.csw)} · n=${int0(ov.teamSummary.n)} (${int0(ov.teamSummary.pa)} PA)`
                  : `All ${data.typeName}: ${f3(sum.xwoba)}`}
              </div>
              <div className="pair">
                <span>All {data.typeName} ({int0(sum.pa)} PA)</span>
                <b>{f3(sum.xwoba)} xw · {pct1(sum.whiff)} W</b>
              </div>
            </div>

            <div className="sd-vcard">
              <div className="kh">
                <span className="k">{team} Top 3 vs {tolLabel} Shape</span>
                <InfoTip
                  title={`${team} Top of Order vs Exact Shape`}
                  what={`Isolates ${team}'s top 3 high-volume hitters (${top3?.names.join(', ') ?? 'Top 3'}) strictly against MLB pitches within ${tolLabel} of his shape, plus the zone where they whiff most.`}
                  how="Filters the cached MLB shape-variance pitch pool to these 3 batters and aggregates their plate locations onto the 17-zone grid."
                  why="Shows immediately how the heart of the opposing lineup handles this exact shape and where they are susceptible."
                />
              </div>
              <div className="v" style={{ color: top3?.xwoba != null && lg?.xwoba != null ? (top3.xwoba < lg.xwoba - 0.015 ? C.goodText : top3.xwoba > lg.xwoba + 0.015 ? C.badText : C.ink) : C.ink }}>
                {top3?.xwoba != null ? `${f3(top3.xwoba)} xwOBA` : 'Thin n'}
              </div>
              <div className="s">
                {top3
                  ? `Whiff ${pct1(top3.whiff)} · n=${int0(top3.n)} (${int0(top3.pa)} PA) · ${top3.names.map(n => n.split(' ').slice(-1)[0]).join(', ')}`
                  : 'No top-order shape sample'}
              </div>
              <div className="pair">
                <span>Susceptible</span>
                <b style={{ color: C.goodText }}>{top3?.bestAttackZone ?? 'Widen to ±2.0"'}</b>
              </div>
            </div>

            <div className="sd-vcard">
              <div className="kh">
                <span className="k">Best Target Bat</span>
                <InfoTip
                  title="Best Target Bat in Lineup"
                  what={`Highest Whiff% batter on ${team} (minimum 20 PA) against ${data.typeName}, along with his highest-whiff attack zone.`}
                  how="Ranked by full-season pitch-type Whiff% with zone susceptibility from batter_zone17."
                  why="Identifies the hitter most likely to expand or swing through this pitch."
                />
              </div>
              <div className="v" style={{ fontSize: 18, color: C.goodText }}>{targetBat?.name ?? '–'}</div>
              <div className="s">
                {targetBat ? `${pct1(targetBat.whiff)} Whiff · ${f3(targetBat.xwoba)} xwOBA · ${targetBat.bestAttackZone ?? targetBat.archetype}` : '–'}
              </div>
              {targetBat && ov?.byBatter[targetBat.id] && (
                <div className="pair">
                  <span>vs {tolLabel} Shape</span>
                  <b>{f3(ov.byBatter[targetBat.id].xwoba)} xw · n={ov.byBatter[targetBat.id].n}</b>
                </div>
              )}
            </div>

            <div className="sd-vcard">
              <div className="kh">
                <span className="k">Biggest Threat Bat</span>
                <InfoTip
                  title="Biggest Threat Bat in Lineup"
                  what={`Highest xwOBA batter on ${team} (minimum 20 PA) against ${data.typeName}, plus the exact zone where he does his loudest damage.`}
                  how="Ranked by full-season xwOBA against this pitch type with danger zone from batter_zone17."
                  why="Flags the hitter who punishes mistakes in his hot zone so you know where NOT to miss."
                />
              </div>
              <div className="v" style={{ fontSize: 18, color: C.badText }}>{dangerBat?.name ?? '–'}</div>
              <div className="s">
                {dangerBat ? `${f3(dangerBat.xwoba)} xwOBA · ${pct1(dangerBat.whiff)} Whiff · ${dangerBat.dangerZone ?? dangerBat.archetype}` : '–'}
              </div>
              {dangerBat && ov?.byBatter[dangerBat.id] && (
                <div className="pair">
                  <span>vs {tolLabel} Shape</span>
                  <b>{f3(ov.byBatter[dangerBat.id].xwoba)} xw · n={ov.byBatter[dangerBat.id].n}</b>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 2. Hitter Archetype Vulnerability Profile */}
      {matchup && matchup.archetypes.length > 0 && (
        <section className="sd-card">
          <div className="sd-ch">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Hitter Profile Matchup · MLB vs {data.typeName}
              <InfoTip
                align="left"
                title="How Hitter Profiles Are Grouped"
                what="Groups every MLB hitter (PA >= 10) into four swing and contact profiles to show which type of bat this pitch beats or struggles against."
                how="Pull-Air Power: >=22% pull-air + >=8% barrel. High-Whiff Power: >=28% whiff + >=8% barrel. Contact / Low-K: <=16% K% + <=19% whiff. Ground-Ball: >=48% GB%. Pitcher Favored = group xwOBA >= .008 below MLB pitch avg."
                why="High-ride fastballs typically beat uppercut Pull-Air Power hitters up in the zone, while sinkers suppress Ground-Ball hitters and struggle against flat-swing Contact hitters."
              />
            </h3>
            <span className="sub">vs MLB avg {f3(lg?.xwoba)} xwOBA · {pct1(lg?.whiff)} Whiff%</span>
          </div>
          <div className="sd-verdict-grid">
            {matchup.archetypes.map(a => {
              const pitcherFav = a.dXwoba != null ? -a.dXwoba : 0
              const col = pitcherFav > 0.008 ? C.goodText : pitcherFav < -0.008 ? C.badText : C.body
              const tag = pitcherFav > 0.008 ? 'PITCHER FAVORED' : pitcherFav < -0.008 ? 'HITTER FAVORED' : 'EVEN'
              return (
                <div key={a.key} className="sd-vcard">
                  <div className="k">{a.label} ({a.batters} bats)</div>
                  <div className="v">{f3(a.xwoba)} <span className="u">xwOBA</span></div>
                  <div className="s">
                    Whiff <b>{pct1(a.whiff)}</b> · HH <b>{pct1(a.hardHit)}</b> · <b style={{ color: col }}>{tag}</b>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* 3. Interactive Matchup Quadrant Plot + Selected Batter Release Attack Plan & 17-Zone Heatmap */}
      <div className="sd-hero-grid">
        <section className="sd-card">
          <div className="sd-ch">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              {team} Matchup Quadrant · Tap Batter
              <InfoTip
                align="left"
                title="Reading the Matchup Quadrant"
                what="Maps every hitter in the selected lineup by their Whiff% (horizontal) and xwOBA (vertical) against this pitch type, split at MLB average crosshairs."
                how="Bottom-right (green) = hitters who swing and miss AND make weak contact (Attack). Top-left (red) = low whiff + high xwOBA (Danger). Top-right = Boom/Bust power hitters. Bottom-left = Contact/Weak."
                why={`Ties directly to this pitcher's ${data.typeName} (${f1(myIvb)}" IVB / ${f1(myHb)}" HB): tap any dot to load his release-based attack plan and 17-zone vulnerability map.`}
              />
            </h3>
            <span className="sub">Bottom-right = Attack · Top-left = Danger</span>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={`${team} lineup matchup quadrant plot`}>
            <rect x={lgX} y={lgY} width={W - mr - lgX} height={H - mb - lgY} fill="rgba(19,121,89,0.08)" />
            <rect x={ml} y={mt} width={lgX - ml} height={lgY - mt} fill="rgba(184,58,14,0.08)" />

            <line x1={ml} x2={W - mr} y1={lgY} y2={lgY} stroke={C.stone} strokeDasharray="4 4" />
            <line x1={lgX} x2={lgX} y1={mt} y2={H - mb} stroke={C.stone} strokeDasharray="4 4" />
            <rect x={ml} y={mt} width={W - ml - mr} height={H - mt - mb} fill="none" stroke={C.lineStrong} />

            <text x={ml + 6} y={mt + 13} fontSize="9.5" fontWeight="800" fill={C.badText}>DANGER · LOW WHIFF / HIGH xwOBA</text>
            <text x={W - mr - 6} y={H - mb - 6} textAnchor="end" fontSize="9.5" fontWeight="800" fill={C.goodText}>ATTACK · HIGH WHIFF / LOW xwOBA</text>
            <text x={W - mr - 6} y={mt + 13} textAnchor="end" fontSize="9" fontWeight="700" fill={C.mute}>BOOM / BUST</text>
            <text x={ml + 6} y={H - mb - 6} fontSize="9" fontWeight="700" fill={C.mute}>CONTACT / WEAK</text>

            {[0.1, 0.2, 0.3, 0.4].map(t => (
              <text key={t} x={X(t)} y={H - mb + 14} textAnchor="middle" fontSize="9.5" fill={C.mute}>{Math.round(t * 100)}%</text>
            ))}
            {[0.2, 0.3, 0.4, 0.5].map(t => (
              <text key={t} x={ml - 6} y={Y(t) + 3.5} textAnchor="end" fontSize="9.5" fill={C.mute}>{f3(t)}</text>
            ))}

            {batters
              .filter(b => b.whiff != null && b.xwoba != null)
              .map(b => {
                const bx = X(b.whiff!)
                const by = Y(b.xwoba!)
                const isSel = activeBatter?.id === b.id
                const danger = b.xwoba! > (lg?.xwoba ?? 0.33) + 0.025
                const good = b.xwoba! < (lg?.xwoba ?? 0.33) - 0.02 || b.whiff! > (lg?.whiff ?? 0.22) + 0.05
                const fill = danger ? C.bad : good ? C.good : C.orange
                return (
                  <g key={b.id} style={{ cursor: 'pointer' }} onClick={() => setSelectedId(b.id)}>
                    <circle cx={bx} cy={by} r={isSel ? 8.5 : 6} fill={fill} stroke={isSel ? C.ink : '#fff'} strokeWidth={isSel ? 2.5 : 1.5} opacity={0.92} />
                    <text x={bx} y={by - (isSel ? 11 : 8.5)} textAnchor="middle" fontSize={isSel ? '10.5' : '9.5'} fontWeight={isSel ? '800' : '700'} fill={C.ink}>
                      {b.name.split(' ').slice(-1)[0]}
                    </text>
                  </g>
                )
              })}

            <text x={(ml + W - mr) / 2} y={H - 6} textAnchor="middle" fontSize="10" fontWeight="700" fill={C.mute}>
              Batter Whiff% vs {data.typeName} →
            </text>
            <text transform={`translate(12 ${(mt + H - mb) / 2}) rotate(-90)`} textAnchor="middle" fontSize="10" fontWeight="700" fill={C.mute}>
              Batter xwOBA vs {data.typeName} ↑
            </text>
          </svg>
        </section>

        <section className="sd-card">
          <div className="sd-ch">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Batter 17-Zone Attack Map · Catcher&apos;s View
              <InfoTip
                title="17-Zone Attack Map & Exact Shape Filter"
                what="Shows the selected hitter's results across all 9 strike-zone cells plus all 8 surrounding chase/shadow regions."
                how="Switch between 'All Pitch' (full-season batter_zone17 sample) and 'Exact Shape' (only pitches within +-1.0/1.5/2.0 in of this pitcher's movement). Red = pitcher advantage, Blue = hitter advantage, Dashed orange = natural lane for this delivery."
                why="Combines how the ball leaves his hand with where the hitter is actually vulnerable to that movement profile."
              />
            </h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <div className="sd-seg">
                <button type="button" aria-pressed={zoneSource === 'all'} onClick={() => setZoneSource('all')}>
                  All {data.type}
                </button>
                <button type="button" aria-pressed={zoneSource === 'shape'} onClick={() => setZoneSource('shape')}>
                  {tolLabel} Shape
                </button>
              </div>
              <div className="sd-seg">
                <button type="button" aria-pressed={zoneMode === 'xwoba'} onClick={() => setZoneMode('xwoba')}>xwOBA</button>
                <button type="button" aria-pressed={zoneMode === 'whiff'} onClick={() => setZoneMode('whiff')}>Whiff%</button>
              </div>
            </div>
          </div>
          {activeBatter ? (
            <BatterZoneMap
              batter={activeBatter}
              shapeSlice={activeSlice}
              data={data}
              mode={zoneMode}
              source={zoneSource}
              tolLabel={tolLabel}
              targetZones={shapeTarget.zones}
              targetLabel={shapeTarget.label}
              laneNote={shapeTarget.laneNote}
            />
          ) : (
            <div style={{ fontSize: 12.5, color: C.mute }}>Select a batter to view 17-zone splits.</div>
          )}
        </section>
      </div>

      {/* 4. Full Lineup Matchup Table (with Exact +-tol" Shape column + Shape Lane column) */}
      <section className="sd-card flush">
        <div className="sd-ch pad">
          <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
            {team} Hitters vs {tolLabel} Shape &amp; All {data.typeName} ({data.season})
            <InfoTip
              align="left"
              title="Lineup Matchup Table Columns"
              what="Compares each hitter's results strictly against pitches within +-1.0/1.5/2.0 in of THIS pitcher's movement right next to his full-season line vs all pitches of this type."
              how="vs Shape column displays xwOBA and Whiff% strictly on matching-shape pitches (with pitch count n). Target Zone xwOBA scores only the dashed-orange cells where this shape naturally lives."
              why="Tap any row to open that hitter's release attack plan and 17-zone heatmap."
            />
          </h3>
          <span className="sub">Click any row to load his attack plan · Natural Lane = {shapeTarget.label}</span>
        </div>
        <div className="sd-scroll">
          <table className="sd-tbl">
            <thead>
              <tr>
                <th>Batter</th>
                <th>Bats</th>
                <th>Profile</th>
                <th>vs {tolLabel} Shape</th>
                <th>All {data.type} PA</th>
                <th>All Whiff%</th>
                <th>All xwOBA</th>
                <th>Shape Lane xwOBA</th>
                <th>Best Attack Zone</th>
                <th>Danger Zone</th>
              </tr>
            </thead>
            <tbody>
              {batters.map(b => {
                const tz = targetZoneScore(b.zones, shapeTarget.zones)
                const sl = ov?.byBatter[b.id] ?? null
                return (
                  <tr
                    key={b.id}
                    className={activeBatter?.id === b.id ? 'active' : b.pa < 20 ? 'thin' : undefined}
                    onClick={() => setSelectedId(b.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <span className="sd-person">
                        <PlayerPhoto id={b.id} name={b.name} size={28} />
                        <span><b>{b.name}</b></span>
                      </span>
                    </td>
                    <td>{b.bats}</td>
                    <td style={{ textAlign: 'left', fontSize: 11.5, color: C.body }}>{b.archetype}</td>
                    <td className={toneCls(sl?.xwoba != null && lg?.xwoba != null ? lg.xwoba - sl.xwoba : null, 0.025)}>
                      <b>{sl && sl.n > 0 ? `${f3(sl.xwoba)} / ${pct1(sl.whiff)}` : '–'}</b>
                      <span className="sd-num-sm">{sl ? `n=${int0(sl.n)} (${int0(sl.pa)} PA)` : 'no sample'}</span>
                    </td>
                    <td>{int0(b.pa)}</td>
                    <td className={toneCls(b.whiff != null && lg?.whiff != null ? b.whiff - lg.whiff : null, 0.02)}>{pct1(b.whiff)}</td>
                    <td className={toneCls(b.xwoba != null && lg?.xwoba != null ? lg.xwoba - b.xwoba : null, 0.015)}><b>{f3(b.xwoba)}</b></td>
                    <td className={toneCls(tz.xwoba != null && lg?.xwoba != null ? lg.xwoba - tz.xwoba : null, 0.015)}>
                      <b>{f3(tz.xwoba)}</b>
                      <span className="sd-num-sm">{tz.n > 0 ? `n=${tz.n}` : '–'}</span>
                    </td>
                    <td style={{ textAlign: 'left', fontSize: 11.5, color: C.goodText, fontWeight: 700 }}>{b.bestAttackZone ?? '–'}</td>
                    <td style={{ textAlign: 'left', fontSize: 11.5, color: C.badText, fontWeight: 700 }}>{b.dangerZone ?? '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
