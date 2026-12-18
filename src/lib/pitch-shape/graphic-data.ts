import 'server-only'
// src/lib/pitch-shape/graphic-data.ts
//
// Everything one pitch-shape graphic needs for one pitcher's pitch, gathered on the server and handed to the three graphics (vs the league, why, what if) and to the article card as plain
// data. It uses the same reads as the Pitch Shape Lab (board row, the factor breakdown, the 0.1 inch league cells, the league bins), so a graphic can never disagree with the page.
// Descriptive only: "what pitches shaped like this have produced", never a forecast. Returns null when a piece is missing, and says so per piece (why: null) so a card can leave it out.

import { getLeagueBins, getMovementCells, getPitcherPoints, getPitchViewMonths, getShapeLabData, type MovementCellsPayload } from './data'
import { getShapeBoard, type BoardRow } from './results'
import { getPitcherReport } from './report'
import { getWhy } from './diagnosis'
import { buildWhy, type Status } from './build-why'
import { PITCH_NAMES, indexBins, lookup, type Hand, type PitchViewMonth, type Shape } from './model'
import { makeGrid } from '@/components/pitch-shape/heatGrid'
import { resultsVsShape } from './results-math'
import { distOf } from './league-dist'
import type { Dist } from '@/lib/similar-pitchers/types'

/** a/b/c are the numbers behind his/shape/league (c null when there is no league figure); band is the stat's own noise band, used to scale the paired dots on the X card */
export type GLine = { id: 'saved' | 'woba' | 'xwoba' | 'whiff'; label: string; his: string; shape: string; league: string; tone: 'good' | 'bad' | 'level'; thin: boolean; a: number; b: number; c: number | null; band: number }
export type GWhyRow = { id: string; label: string; status: Status; number: string; text: string }
export type WhatIfRow = { label: string; before: string; after: string; diff: string; better: boolean | null }
export type WhatIf = { changes: { label: string; from: number; to: number; unit: string; digits: number }[]; before: Shape; after: Shape; rows: WhatIfRow[]; swingsBefore: number; swingsAfter: number; lead: string | null }
export type GReleaseSpot = { code: string; x: number; z: number; arm: number | null; ext: number | null; n: number }
export type GMonthPoint = { month: number; label: string; n: number; velo: number; ivb: number; hb: number }
export type GSlotDelta = {
  ivbVsExp: number | null; hbVsExp: number | null
  R: number | null
  ext: number | null
  approachDeg: number | null
  approachKind: 'VAA' | 'HAA'
  leagueAvgArm: number | null
}
export type ShapeGraphicData = {
  pitcherId: number; name: string; team: string; hand: Hand; season: number
  pitchType: string; pitchName: string
  pitches: { pitchType: string; pitchName: string; n: number }[]
  shape: Shape; sdHb: number; sdIvb: number
  score: number | null; shapeWord: string | null; verdict: 'ahead' | 'behind' | 'level' | null; gap: number | null; small: boolean
  ownPitches: number; ownSwings: number
  lines: GLine[]
  leagueWhiff: number | null
  why: { lead: string | null; rows: GWhyRow[] } | null
  map: { payload: MovementCellsPayload; leagueRate: number; points: [number, number][]; avg: { hb: number; ivb: number } } | null
  /** his velocity, ride, run and arm angle, and where each sits among the league's pitchers of this type on the board (null when he is not on it) */
  physical: { velo: number | null; ivb: number; hb: number; slot: number | null; nLeague: number; dist: Partial<Record<'velo' | 'ivb' | 'hb' | 'arm', Dist>> } | null
  /** catcher's-view release spots across his pitches (primary pitch first), for ReleaseFigure */
  release: GReleaseSpot[] | null
  /** slot-adjusted movement deltas, extension, approach angle (VAA/HAA) and reliability weight R */
  slotDelta: GSlotDelta | null
  /** month-by-month speed & break for this pitch type + league averages for reference lines */
  trends: { months: GMonthPoint[]; leagueVelo: number | null; leagueIvb: number | null; leagueHb: number | null } | null
  whatIf: WhatIf | null
}

const MONTH_ABBR = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const HAA_TYPES = new Set(['SL', 'ST', 'SV', 'CU', 'KC', 'CS'])

function weightedAvg(rows: PitchViewMonth[], get: (m: PitchViewMonth) => number | null): number | null {
  let w = 0, s = 0
  for (const r of rows) {
    const v = get(r)
    if (v == null || !Number.isFinite(v) || r.n <= 0) continue
    s += v * r.n; w += r.n
  }
  return w > 0 ? s / w : null
}

/** Statcast approach angle at front of home plate (y = 17/12 ft) from initial velocity + acceleration at y0 = 50 ft. */
function approachAngles(rows: PitchViewMonth[]): { vaa: number | null; haa: number | null } {
  const vx0 = weightedAvg(rows, r => r.vx0), vy0 = weightedAvg(rows, r => r.vy0), vz0 = weightedAvg(rows, r => r.vz0)
  const ax = weightedAvg(rows, r => r.ax), ay = weightedAvg(rows, r => r.ay), az = weightedAvg(rows, r => r.az)
  if (vx0 == null || vy0 == null || vz0 == null || ax == null || ay == null || az == null) return { vaa: null, haa: null }
  const dy = 50 - 17 / 12
  const disc = vy0 * vy0 - 2 * ay * dy
  if (disc <= 0 || Math.abs(ay) < 1e-6) return { vaa: null, haa: null }
  const t = (-vy0 - Math.sqrt(disc)) / ay
  const vyf = vy0 + ay * t, vzf = vz0 + az * t, vxf = vx0 + ax * t
  if (vyf >= 0) return { vaa: null, haa: null }
  const vaa = (Math.atan2(vzf, -vyf) * 180) / Math.PI
  const haa = (Math.atan2(vxf, -vyf) * 180) / Math.PI
  return { vaa: Number.isFinite(vaa) ? vaa : null, haa: Number.isFinite(haa) ? haa : null }
}

const f1 = (v: number | null) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`)
const w3 = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
const sg = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`
const wordFor = (score: number | null) => (score == null ? null : score >= 67 ? 'Strong shape' : score <= 33 ? 'Weak shape' : 'Average shape')

const BANDS = { saved: 0.4, woba: 0.03, xwoba: 0.03, whiff: 0.03 } as const
function toneOf(id: GLine['id'], own: number, shape: number, thin: boolean): GLine['tone'] {
  if (thin) return 'level'
  const up = id === 'saved' || id === 'whiff'
  const z = ((up ? 1 : -1) * (own - shape)) / BANDS[id]
  return z > 1 ? 'good' : z < -1 ? 'bad' : 'level'
}

function linesFor(row: BoardRow, league: { woba: number | null; xwoba: number | null; whiff: number | null } | null): GLine[] {
  const own = row.ownRaw, shape = row.shapeRaw
  const thinAll = row.own.saved == null && !row.small
  const mk = (id: GLine['id'], label: string, o: number | null, s: number | null, l: number | null, fmt: (v: number | null) => string, thin = thinAll): GLine | null =>
    o == null || s == null ? null : { id, label, his: fmt(o), shape: fmt(s), league: fmt(l), tone: toneOf(id, o, s, thin), thin, a: o, b: s, c: l, band: BANDS[id] }
  return [
    mk('saved', 'Runs saved per 100', own.saved, shape.saved, 0, v => (v == null ? '—' : sg(v))),
    mk('woba', 'wOBA against', own.woba, shape.woba, league?.woba ?? null, w3),
    mk('xwoba', 'xwOBA against', own.xwoba, shape.xwoba, league?.xwoba ?? null, w3),
    mk('whiff', 'Whiffs per swing', own.whiff, shape.whiff, league?.whiff ?? null, f1),
  ].filter((x): x is GLine => !!x)
}

export async function getShapeGraphicData(pitcherId: number, wantType: string | null, deltas: Partial<Shape> | null = null): Promise<ShapeGraphicData | null> {
  const d = await getShapeLabData(pitcherId)
  if (!d || d.pitches.length === 0) return null
  const pitch = d.pitches.find(p => p.pitchType === wantType) ?? d.pitches[0]
  const type = pitch.pitchType, lc = (PITCH_NAMES[type] ?? type).toLowerCase()
  const cur = pitch.current

  const [board, bins, cells, points] = await Promise.all([
    getShapeBoard(type, d.hand), getLeagueBins(type, d.hand),
    getMovementCells(type, d.hand, cur.hb, cur.ivb, Math.min(7, Math.max(4, Math.ceil(Math.max(cur.sdHb, cur.sdIvb) * 2)))),
    getPitcherPoints(type, d.hand, d.season, pitcherId),
  ])
  // Separate Promise.all block (CLAUDE.md §4): monthly release/trends + slot-expected fit report
  const [monthsByType, report] = await Promise.all([
    getPitchViewMonths(pitcherId, d.season),
    getPitcherReport(pitcherId, d.season),
  ])
  const row = board?.rows.find(r => r.pitcherId === pitcherId) ?? null
  const fitPitch = report?.pitches.find(p => p.type === type) ?? null

  let leagueRate: number | null = null
  if (cells) { const g = makeGrid(cells, 'latest'); leagueRate = g.swings > 0 ? g.whiffs / g.swings : null }
  const leagueWhiff = board?.league.whiff ?? leagueRate

  // his line against the shape and the league (the Lab's own comparison)
  let lines: GLine[] = []
  let verdict: ShapeGraphicData['verdict'] = null, gap: number | null = null
  if (row) {
    lines = linesFor(row, board ? { woba: board.league.woba, xwoba: board.league.xwoba, whiff: leagueWhiff } : null)
    const cmp = resultsVsShape(row.small ? row.ownRaw.saved : row.own.saved, row.shape.saved)
    verdict = cmp?.verdict ?? null; gap = cmp?.gap ?? null
  }

  // why: the factor breakdown in a ±1 in window of his average shape
  let why: ShapeGraphicData['why'] = null
  if (row) {
    const w = await getWhy(pitcherId, d.season, type, 1, 1)
    if (w && !('needsSql' in w)) {
      const built = buildWhy(row, lc, w, bins, undefined)
      why = { lead: built.lead, rows: built.rows.map(r => ({ id: r.id, label: r.label, status: r.status, number: r.number, text: r.text })) }
    }
  }

  // what if: the same lookup the Lab's dial-in uses, before and after the changes
  let whatIf: WhatIf | null = null
  const slot = row?.slot ?? null, velo = row?.velo ?? null
  if (deltas && bins.length && velo != null && slot != null) {
    const before: Shape = { velo, ivb: cur.ivb, hb: cur.hb, slot }
    const after: Shape = { velo: before.velo + (deltas.velo ?? 0), ivb: before.ivb + (deltas.ivb ?? 0), hb: before.hb + (deltas.hb ?? 0), slot: before.slot + (deltas.slot ?? 0) }
    const index = indexBins(bins)
    const A = lookup(index, before), B = lookup(index, after)
    const defs: { k: keyof Shape; label: string; unit: string; digits: number }[] = [
      { k: 'velo', label: 'Velocity', unit: 'mph', digits: 1 }, { k: 'ivb', label: 'Ride', unit: 'in', digits: 1 }, { k: 'hb', label: 'Run', unit: 'in', digits: 1 }, { k: 'slot', label: 'Arm angle', unit: '°', digits: 0 },
    ]
    const changes = defs.filter(x => Math.abs(after[x.k] - before[x.k]) >= (x.k === 'slot' ? 1 : 0.05)).map(x => ({ label: x.label, from: before[x.k], to: after[x.k], unit: x.unit, digits: x.digits }))
    const mk = (label: string, a: number | null, b: number | null, pts: boolean, upGood: boolean): WhatIfRow => {
      const diff = a == null || b == null ? null : pts ? (b - a) * 100 : b - a
      return { label, before: pts ? f1(a) : w3(a), after: pts ? f1(b) : w3(b), diff: diff == null ? 'not enough pitches' : pts ? `${sg(diff, 1)} pts` : sg(diff, 3).replace('0.', '.'), better: diff == null || Math.abs(diff) < (pts ? 0.05 : 0.0005) ? null : upGood ? diff > 0 : diff < 0 }
    }
    const rows = [mk('Whiffs per swing', A.whiff.value, B.whiff.value, true, true), mk('Called + swinging strikes per pitch', A.csw.value, B.csw.value, true, true), mk('Ground balls per batted ball', A.gb.value, B.gb.value, true, true), mk('Damage on contact (xwOBAcon)', A.xwobaCon.value, B.xwobaCon.value, false, false)]
    const w = A.whiff.value != null && B.whiff.value != null ? (B.whiff.value - A.whiff.value) * 100 : null
    const phrase = changes.map(c => `${c.label.toLowerCase()} ${c.to >= c.from ? '+' : '−'}${Math.abs(c.to - c.from).toFixed(c.digits)} ${c.unit}`).join(', ')
    const lead = changes.length === 0 ? null : w == null ? `League ${lc}s shaped like his with these changes (${phrase}) are too few to read a whiff rate.`
      : `League ${d.hand === 'L' ? 'left' : 'right'}-handed ${lc}s shaped like his current pitch have produced ${f1(A.whiff.value)} whiffs per swing. Shaped like it with these changes (${phrase}), they have produced ${f1(B.whiff.value)}, ${sg(w, 1)} points.`
    whatIf = { changes, before, after, rows, swingsBefore: A.swings, swingsAfter: B.swings, lead }
  }

  // Release spots for ReleaseFigure (primary pitch first, plus up to 3 secondary pitches from pitch_shape_monthly)
  const slotByCode = new Map(d.pitches.map(p => [p.pitchType, p.current.slot]))
  const mkRelease = (code: string, list: PitchViewMonth[] | undefined): GReleaseSpot | null => {
    if (!list?.length) return null
    const x = weightedAvg(list, r => r.releaseX), z = weightedAvg(list, r => r.releaseZ)
    if (x == null || z == null) return null
    const n = list.reduce((s, r) => s + r.n, 0)
    return { code, x, z, arm: code === type ? (slot ?? slotByCode.get(code) ?? null) : (slotByCode.get(code) ?? null), ext: weightedAvg(list, r => r.extension), n }
  }
  const primaryRel = mkRelease(type, monthsByType[type])
  const otherRels = Object.entries(monthsByType)
    .filter(([code]) => code !== type)
    .map(([code, list]) => mkRelease(code, list))
    .filter((x): x is GReleaseSpot => !!x && x.n >= 20)
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
  const release: GReleaseSpot[] | null = primaryRel ? [primaryRel, ...otherRels] : null

  // Slot-adjusted movement deltas, extension, approach angle (VAA/HAA) and reliability weight R
  const primaryMonths = monthsByType[type] ?? []
  const angs = approachAngles(primaryMonths)
  const approachKind: 'VAA' | 'HAA' = HAA_TYPES.has(type) ? 'HAA' : 'VAA'
  const approachDeg = approachKind === 'HAA' ? angs.haa : angs.vaa
  const armVals = (board?.rows ?? []).map(r => r.slot).filter((v): v is number => v != null && Number.isFinite(v))
  const leagueAvgArm = armVals.length ? armVals.reduce((a, b) => a + b, 0) / armVals.length : null
  const slotDelta: GSlotDelta | null = (fitPitch || primaryRel || approachDeg != null) ? {
    ivbVsExp: fitPitch?.ivbVsExp ?? null,
    hbVsExp: fitPitch?.hbVsExp ?? null,
    R: fitPitch?.R ?? row?.fit?.R ?? null,
    ext: primaryRel?.ext ?? null,
    approachDeg,
    approachKind,
    leagueAvgArm,
  } : null

  // Monthly trends (at least 2 months with 5+ pitches)
  const trendMonths: GMonthPoint[] = primaryMonths
    .filter(m => m.n >= 5 && m.month >= 3 && m.month <= 10)
    .sort((a, b) => a.month - b.month)
    .map(m => ({ month: m.month, label: MONTH_ABBR[m.month] ?? String(m.month), n: m.n, velo: m.speed, ivb: m.ivb, hb: m.hb }))
  const avgOf = (vals: (number | null)[]) => {
    const f = vals.filter((v): v is number => v != null && Number.isFinite(v))
    return f.length ? f.reduce((a, b) => a + b, 0) / f.length : null
  }
  const trends = trendMonths.length >= 2 ? {
    months: trendMonths,
    leagueVelo: avgOf((board?.rows ?? []).map(r => r.velo)),
    leagueIvb: avgOf((board?.rows ?? []).map(r => r.ivb)),
    leagueHb: avgOf((board?.rows ?? []).map(r => r.hb)),
  } : null

  return {
    pitcherId, name: d.name, team: d.teamAbbr, hand: d.hand, season: d.season, pitchType: type, pitchName: PITCH_NAMES[type] ?? type,
    pitches: d.pitches.map(p => ({ pitchType: p.pitchType, pitchName: PITCH_NAMES[p.pitchType] ?? p.pitchType, n: p.current.n })),
    shape: { velo: velo ?? 0, ivb: cur.ivb, hb: cur.hb, slot: slot ?? 0 }, sdHb: cur.sdHb, sdIvb: cur.sdIvb,
    score: row?.score ?? null, shapeWord: wordFor(row?.score ?? null), verdict, gap, small: row?.small ?? false,
    ownPitches: row?.ownRaw.n.rv ?? 0, ownSwings: row?.ownRaw.n.swings ?? 0,
    lines, leagueWhiff, why,
    map: cells && leagueRate != null ? { payload: cells, leagueRate, points: points.length ? points : pitch.points.map(p => [p.hb, p.ivb] as [number, number]), avg: { hb: cur.hb, ivb: cur.ivb } } : null,
    physical: row && board ? {
      velo: row.velo, ivb: row.ivb, hb: row.hb, slot: row.slot, nLeague: board.rows.length,
      dist: Object.fromEntries(([['velo', row.velo, (r: BoardRow) => r.velo], ['ivb', row.ivb, (r: BoardRow) => r.ivb], ['hb', row.hb, (r: BoardRow) => r.hb], ['arm', row.slot, (r: BoardRow) => r.slot]] as const).flatMap(([k, v, get]) => { const dd = distOf(board.rows.map(get), v); return dd ? [[k, dd]] : [] })),
    } : null,
    release,
    slotDelta,
    trends,
    whatIf,
  }
}
