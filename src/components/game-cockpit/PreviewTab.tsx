// src/components/game-cockpit/PreviewTab.tsx
// Server component that gathers all structured game facts in parallel and renders
// the 8-section Editorial Game Preview + Footer.

import { getBullpenRecent, type BullpenRow, type LineupRow, type StarterBlock, type TeamLineup } from '@/lib/game-cockpit'
import { getPitcherTabData, ipText, type PitcherTabData } from '@/lib/game-tabs/pitchers'
import { getParkHitSummary, getParkIndex } from '@/lib/park-index'
import { FASTBALLS, getPitcherShape, getSeqDetail, type Detail as SeqDetail, type PitcherShape } from '@/lib/sequencing-lab/data'
import { pitchLabel } from '@/lib/lab/pitch-meta'
import { getVenueInfo } from '@/lib/venues'
import { MLB_TEAMS } from '@/lib/teams'
import { getCurrentSubscriber } from '@/lib/auth'
import { getFollowState } from '@/lib/follows'
import { isProViewer } from '@/lib/require-pro'
import { formatThrough } from '@/components/data/ThroughDate'
import { cockpitData, type CockpitCtx } from './GameTabs'
import EditorialGamePreviewClient, {
  type BullpenRelieverChip,
  type CountCell,
  type EditorialGamePreviewData,
  type HotColdChip,
  type KeyMatchupItem,
  type PitcherCountCardData,
  type PreviewLineupSide,
  type PreviewPitcherSide,
} from './EditorialGamePreviewClient'
import type { TunnelPitcher } from './PitchTunnelSimulator'
import type { ParkProfileData } from './ParkSprayCard'

const BREAKING_CODES = new Set(['SL', 'ST', 'CU', 'KC', 'SV', 'CS'])
const TWO_STRIKE_COUNTS = ['0-2', '1-2', '2-2', '3-2']

function fmt3(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return v.toFixed(3).replace(/^0/, '')
}

function buildSeasonLine(s: StarterBlock, ex: PitcherTabData | null): string {
  const parts: string[] = []
  if (s.wins != null && s.losses != null) parts.push(`${s.wins}-${s.losses}`)
  if (s.era != null) parts.push(`${s.era.toFixed(2)} ERA`)
  if (s.ip) parts.push(`${s.ip} IP`)
  if (ex?.line?.k != null) parts.push(`${ex.line.k} K`)
  if (ex?.line?.whip != null) parts.push(`${ex.line.whip.toFixed(2)} WHIP`)
  if (s.xwoba != null) parts.push(`${fmt3(s.xwoba)} xwOBA`)
  return parts.length > 0 ? parts.join(' · ') : 'Season line pending'
}

function buildPostseasonLine(ex: PitcherTabData | null): string | null {
  if (!ex?.post || ex.post.g <= 0) return null
  const era = ex.post.outs > 0 ? ((ex.post.er * 27) / ex.post.outs).toFixed(2) : '—'
  return `${ex.post.g} G · ${ipText(ex.post.outs)} IP · ${era} ERA · ${ex.post.k} K`
}

function topCountCell(
  cells: Record<string, { code: string; name: string; pct: number; n: number; zoneLabel?: string | null }[]> | undefined,
  ct: string
): CountCell | null {
  const list = cells?.[ct]
  if (!list || list.length === 0) return null
  const totalN = list.reduce((sum, p) => sum + p.n, 0)
  const sorted = [...list].sort((a, b) => b.pct - a.pct)
  const top = sorted[0]
  if (!top) return null
  return {
    code: top.code,
    pct: top.pct,
    n: totalN > 0 ? totalN : top.n,
    pitches: sorted.slice(0, 4).map(p => ({
      code: p.code,
      pct: p.pct,
      n: p.n,
      zoneLabel: p.zoneLabel ?? null,
    })),
  }
}

function aggregateAfterGroup(
  transitions: Record<string, { total: number; next: { code: string; pct: number; n: number }[] }> | undefined,
  fromSet: Set<string>
): { code: string; pct: number; n: number }[] {
  if (!transitions) return []
  const nextCounts = new Map<string, number>()
  let total = 0
  for (const [fromCode, tr] of Object.entries(transitions)) {
    if (!fromSet.has(fromCode)) continue
    for (const nx of tr.next) {
      nextCounts.set(nx.code, (nextCounts.get(nx.code) ?? 0) + nx.n)
      total += nx.n
    }
  }
  if (total === 0) return []
  return [...nextCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([code, count]) => ({ code, pct: (count / total) * 100, n: count }))
}

function buildCountCard(
  s: StarterBlock,
  abbr: string,
  seq: SeqDetail | null
): PitcherCountCardData {
  const countsRhb: Record<string, CountCell | null> = {}
  const countsLhb: Record<string, CountCell | null> = {}
  const allCounts = ['0-0', '0-1', '0-2', '1-0', '1-1', '1-2', '2-0', '2-1', '2-2', '3-0', '3-1', '3-2']

  for (const ct of allCounts) {
    countsRhb[ct] = topCountCell(seq?.counts.vs_rhb, ct) ?? topCountCell(seq?.counts.all, ct)
    countsLhb[ct] = topCountCell(seq?.counts.vs_lhb, ct) ?? topCountCell(seq?.counts.all, ct)
  }

  const fbRhbRaw = aggregateAfterGroup(seq?.transitions.vs_rhb, FASTBALLS)
  const fbLhbRaw = aggregateAfterGroup(seq?.transitions.vs_lhb, FASTBALLS)
  const brRhbRaw = aggregateAfterGroup(seq?.transitions.vs_rhb, BREAKING_CODES)
  const brLhbRaw = aggregateAfterGroup(seq?.transitions.vs_lhb, BREAKING_CODES)
  const fbAll = aggregateAfterGroup(seq?.transitions.all, FASTBALLS)
  const brAll = aggregateAfterGroup(seq?.transitions.all, BREAKING_CODES)

  const afterFbRhb = fbRhbRaw.length > 0 ? fbRhbRaw : fbAll
  const afterFbLhb = fbLhbRaw.length > 0 ? fbLhbRaw : fbAll
  const afterBrRhb = brRhbRaw.length > 0 ? brRhbRaw : brAll
  const afterBrLhb = brLhbRaw.length > 0 ? brLhbRaw : brAll

  const callouts: string[] = []
  const c00R = countsRhb['0-0']
  if (c00R && c00R.n >= 15) {
    callouts.push(`Opens 0-0 vs RHB with a ${pitchLabel(c00R.code).toLowerCase()} ${Math.round(c00R.pct)}% of the time (n = ${c00R.n}).`)
  }
  const c12L = countsLhb['1-2']
  if (c12L && c12L.n >= 10) {
    callouts.push(`Ahead 1-2 vs LHB, turns to the ${pitchLabel(c12L.code).toLowerCase()} ${Math.round(c12L.pct)}% of the time (n = ${c12L.n}).`)
  }
  const topAfterFb = afterFbRhb[0]
  if (topAfterFb && topAfterFb.n >= 20) {
    callouts.push(`After a fastball to right-handers, the next pitch is a ${pitchLabel(topAfterFb.code).toLowerCase()} ${Math.round(topAfterFb.pct)}% of the time (n = ${topAfterFb.n}).`)
  }

  return {
    id: s.id,
    name: s.name ?? 'Probable pitcher TBD',
    abbr,
    hand: s.hand,
    counts: { vs_rhb: countsRhb, vs_lhb: countsLhb },
    afterFastball: { vs_rhb: afterFbRhb, vs_lhb: afterFbLhb },
    afterBreaking: { vs_rhb: afterBrRhb, vs_lhb: afterBrLhb },
    callouts: callouts.slice(0, 3),
  }
}

function buildTunnelPitcher(
  s: StarterBlock,
  abbr: string,
  ex: PitcherTabData | null,
  shape: PitcherShape
): TunnelPitcher {
  const byArsenal = new Map((ex?.arsenal ?? []).map(a => [a.code, a]))
  const pitches = s.mix.slice(0, 6).map(m => {
    const a = byArsenal.get(m.code)
    const sh = shape[m.code]
    const sp = s.spin[m.code]
    return {
      code: m.code,
      name: pitchLabel(m.code),
      usagePct: m.usagePct,
      velo: m.velo ?? a?.mph ?? sh?.velo ?? null,
      ivb: a?.ivb ?? sh?.ivb ?? sp?.ivb ?? null,
      hb: a?.hb ?? sh?.hb ?? sp?.hb ?? null,
      rpm: a?.spin ?? sh?.rpm ?? sp?.rpm ?? null,
      whiffPct: m.whiffPct,
      pitches: m.pitches,
    }
  })

  return {
    id: s.id,
    name: s.name ?? 'Probable pitcher TBD',
    abbr,
    hand: s.hand,
    pitches,
  }
}

function buildHowHeWorks(s: StarterBlock, ex: PitcherTabData | null, seq: SeqDetail | null): string[] {
  const lines: string[] = []
  const c00 = topCountCell(seq?.counts.all, '0-0')
  if (c00 && c00.n >= 15) {
    lines.push(`Opens ${Math.round(c00.pct)}% of plate appearances with a ${pitchLabel(c00.code).toLowerCase()} (n = ${c00.n}).`)
  } else if (s.mix[0]?.usagePct != null) {
    lines.push(`Primary weapon is the ${pitchLabel(s.mix[0].code).toLowerCase()} at ${s.mix[0].usagePct.toFixed(0)}% usage (${s.mix[0].pitches} pitches).`)
  }

  const c20 = topCountCell(seq?.counts.all, '2-0')
  if (c20 && c20.n >= 10) {
    lines.push(`Behind 2-0, goes to the ${pitchLabel(c20.code).toLowerCase()} ${Math.round(c20.pct)}% of the time (n = ${c20.n}).`)
  } else {
    let twoN = 0
    const twoMap = new Map<string, number>()
    for (const ct of TWO_STRIKE_COUNTS) {
      for (const p of seq?.counts.all?.[ct] ?? []) {
        twoMap.set(p.code, (twoMap.get(p.code) ?? 0) + p.n)
        twoN += p.n
      }
    }
    const topTwo = [...twoMap.entries()].sort((a, b) => b[1] - a[1])[0]
    if (topTwo && twoN >= 15) {
      lines.push(`With two strikes, turns to the ${pitchLabel(topTwo[0]).toLowerCase()} ${Math.round((topTwo[1] / twoN) * 100)}% of the time (n = ${twoN}).`)
    }
  }

  const recentOutings = (ex?.recent ?? []).filter(r => r.gs).slice(0, 3)
  if (recentOutings.length > 0) {
    const pitches = recentOutings.map(r => r.pit).filter((v): v is number => v != null)
    const avgP = pitches.length > 0 ? Math.round(pitches.reduce((a, b) => a + b, 0) / pitches.length) : null
    const ips = recentOutings.map(r => r.ip).join(', ')
    lines.push(
      `Last ${recentOutings.length} outings: ${ips} IP${avgP != null ? ` (averaging ${avgP} pitches)` : ''}.`
    )
  } else if (s.xwoba != null && s.xwobaPct != null) {
    lines.push(`Allows a ${fmt3(s.xwoba)} xwOBA (${s.xwobaPct}th percentile among pitchers with 30+ IP).`)
  }

  return lines.slice(0, 3)
}

function buildTtoSummary(ex: PitcherTabData | null): string | null {
  if (!ex?.tto || ex.tto.length < 3) return null
  const first = ex.tto[0]
  const third = ex.tto[2]
  if (first?.woba == null || third?.woba == null) return null
  return `Contact by time through the order: ${fmt3(first.woba)} wOBA the 1st time (n = ${first.pa ?? 0}) vs ${fmt3(third.woba)} the 3rd time (n = ${third.pa ?? 0}).`
}

function buildPitcherSide(
  s: StarterBlock,
  teamName: string,
  abbr: string,
  teamId: number,
  ex: PitcherTabData | null,
  seq: SeqDetail | null,
  follow: { following: boolean; atLimit: boolean }
): PreviewPitcherSide {
  const recentWorkload = s.lastStart
    ? `${formatThrough(s.lastStart.date) ?? s.lastStart.date ?? ''}${s.lastStart.opponent ? ` vs ${s.lastStart.opponent}` : ''}: ${s.lastStart.ip} IP, ${s.lastStart.h} H, ${s.lastStart.r} R, ${s.lastStart.k} K${s.lastStart.pitches != null ? `, ${s.lastStart.pitches} pitches` : ''}.`
    : null

  const ttoPoints = (ex?.tto ?? []).slice(0, 3).map((t, i) => ({
    label: i === 0 ? '1st' : i === 1 ? '2nd' : '3rd',
    woba: t.woba,
    pa: t.pa,
  }))

  const recentPitches = (ex?.recent ?? [])
    .filter(r => r.gs && r.pit != null && r.pit > 0)
    .slice(0, 5)
    .reverse()
    .map(r => ({ date: r.date, ip: r.ip, pitches: r.pit as number }))

  return {
    id: s.id,
    name: s.name ?? 'Probable pitcher TBD',
    teamName,
    abbr,
    teamId,
    hand: s.hand,
    seasonLine: buildSeasonLine(s, ex),
    postseasonLine: buildPostseasonLine(ex),
    xwoba: s.xwoba,
    xwobaPct: s.xwobaPct,
    ttoPoints,
    recentPitches,
    topPitches: s.mix.slice(0, 4).map(m => ({
      code: m.code,
      usagePct: m.usagePct,
      velo: m.velo,
      whiffPct: m.whiffPct,
      pitches: m.pitches,
    })),
    recentWorkload,
    howHeWorks: buildHowHeWorks(s, ex, seq),
    ttoSummary: buildTtoSummary(ex),
    following: follow.following,
    atLimit: follow.atLimit,
  }
}

function buildHotCold(lineup: TeamLineup, isPostseason: boolean): HotColdChip[] {
  const eligible = lineup.rows.filter(r => r.contact != null || r.ops != null)
  if (eligible.length === 0) return []

  const score = (r: LineupRow) => r.contact?.xwoba ?? (r.ops != null ? r.ops / 2.2 : 0.310)
  const sorted = [...eligible].sort((a, b) => score(b) - score(a))
  const hot = sorted.slice(0, 2)
  const cold = sorted.slice(-2).reverse().filter(c => !hot.some(h => h.id === c.id))
  const windowLabel = isPostseason ? 'Postseason / Contact' : 'Contact profile'

  const toChip = (r: LineupRow, isHot: boolean): HotColdChip => ({
    id: r.id,
    name: r.name,
    windowLabel,
    recentLine: r.contact ? `${fmt3(r.contact.xwoba)} xwOBA (${r.contact.pa} PA)` : `${fmt3(r.ops)} OPS`,
    seasonLine: r.ops != null ? `${fmt3(r.ops)} season OPS${r.pa ? ` (${r.pa} PA)` : ''}` : 'Season OPS pending',
    hot: isHot,
  })

  return [...hot.map(r => toChip(r, true)), ...cold.map(r => toChip(r, false))]
}

function buildKeyMatchup(
  lineup: TeamLineup,
  hitterTeamAbbr: string,
  oppStarter: StarterBlock,
  pitcherTeamAbbr: string,
  oppSeq: SeqDetail | null
): KeyMatchupItem | null {
  const topPitch = oppStarter.mix[0]
  if (!topPitch || !oppStarter.name) return null

  type Candidate = {
    row: LineupRow
    split: { code: string; xwoba: number | null; pa: number; whiff?: number | null }
    exposureScore: number
  }

  const candidates: Candidate[] = []
  for (const row of lineup.rows) {
    const split = row.vsPitch.find(p => p.code === topPitch.code && p.pa >= 12)
    if (!split) continue
    const whiffPart = split.whiff != null ? split.whiff : 22
    const xwPart = split.xwoba != null ? (0.400 - split.xwoba) * 100 : 0
    candidates.push({ row, split, exposureScore: whiffPart + xwPart })
  }

  candidates.sort((a, b) => b.exposureScore - a.exposureScore)
  const pick = candidates[0]
  if (!pick) return null

  const pitchName = pitchLabel(topPitch.code).toLowerCase()
  const handWord = oppStarter.hand === 'L' ? 'left-handed' : oppStarter.hand === 'R' ? 'right-handed' : 'opposing'
  const c12 = topCountCell(
    pick.row.hand === 'L' ? oppSeq?.counts.vs_lhb : oppSeq?.counts.vs_rhb,
    '1-2'
  )

  const headline =
    pick.split.whiff != null && pick.split.whiff >= 28
      ? `${pick.row.name} vs ${oppStarter.name}'s ${pitchName} (${pick.split.whiff.toFixed(0)}% whiff)`
      : `${pick.row.name} vs ${oppStarter.name}'s ${pitchName} (${fmt3(pick.split.xwoba)} xwOBA)`

  const parts: string[] = []
  if (pick.split.whiff != null) {
    parts.push(`${pick.row.name} whiffs on ${pick.split.whiff.toFixed(0)}% of swings against ${handWord} ${pitchName}s`)
  } else {
    parts.push(`${pick.row.name} holds a ${fmt3(pick.split.xwoba)} xwOBA against ${handWord} ${pitchName}s`)
  }
  parts[0] += ` (${pick.split.pa} PA${pick.split.xwoba != null && pick.split.whiff != null ? `, ${fmt3(pick.split.xwoba)} xwOBA` : ''}).`

  if (c12 && c12.n >= 10) {
    parts.push(
      `${oppStarter.name} throws ${pick.row.hand === 'L' ? 'lefties' : 'righties'} a ${pitchLabel(c12.code).toLowerCase()} ${Math.round(c12.pct)}% of the time at 1-2 (n = ${c12.n}).`
    )
  } else if (topPitch.usagePct != null) {
    parts.push(
      `${oppStarter.name} throws the ${pitchName} ${topPitch.usagePct.toFixed(0)}% of the time overall${topPitch.whiffPct != null ? ` (${topPitch.whiffPct.toFixed(0)}% whiff)` : ''}.`
    )
  }

  return {
    hitterId: pick.row.id,
    hitterName: pick.row.name,
    hitterTeamAbbr,
    hitterHand: pick.row.hand,
    pitcherId: oppStarter.id,
    pitcherName: oppStarter.name,
    pitcherTeamAbbr,
    pitchCode: topPitch.code,
    headline,
    detail: parts.join(' '),
    hitterWhiffPct: pick.split.whiff ?? null,
    hitterXwoba: pick.split.xwoba ?? null,
    hitterPa: pick.split.pa,
    pitcherUsagePct: topPitch.usagePct ?? null,
    pitcherWhiffPct: topPitch.whiffPct ?? null,
    pitcherVelo: topPitch.velo ?? null,
  }
}

function buildBullpenChips(rows: BullpenRow[], dates: string[]): BullpenRelieverChip[] {
  const yesterday = dates[dates.length - 1] ?? ''
  const twoDaysAgo = dates[dates.length - 2] ?? ''

  return rows.slice(0, 8).map(r => {
    const threwYesterday = Boolean(yesterday && (r.byDate[yesterday] ?? 0) > 0)
    const threwTwoDaysAgo = Boolean(twoDaysAgo && (r.byDate[twoDaysAgo] ?? 0) > 0)
    const status: BullpenRelieverChip['status'] =
      threwYesterday && threwTwoDaysAgo
        ? 'Back-to-back'
        : threwYesterday
          ? 'Used yesterday'
          : 'Rested'
    return {
      id: r.id,
      name: r.name,
      pitches3d: r.total,
      status,
    }
  })
}

export async function PreviewTab({
  ctx,
  slug = '',
  seriesLabel,
  timeLabel = '',
  dateLabel = '',
  awayRecord = null,
  homeRecord = null,
  roofNote = null,
}: {
  ctx: CockpitCtx
  slug?: string
  seriesLabel: string | null
  timeLabel?: string
  dateLabel?: string
  awayRecord?: string | null
  homeRecord?: string | null
  roofNote?: string | null
}) {
  const [d, bpA, bpH, park, parkHits, exA, exH, seqA, seqH, shapeA, shapeH, sub] = await Promise.all([
    cockpitData(ctx),
    getBullpenRecent(ctx.away.id, ctx.away.pitcherId ? [ctx.away.pitcherId] : [], ctx.gameDate, 3),
    getBullpenRecent(ctx.home.id, ctx.home.pitcherId ? [ctx.home.pitcherId] : [], ctx.gameDate, 3),
    getParkIndex(ctx.venueId),
    getParkHitSummary(ctx.venueId),
    getPitcherTabData(ctx.away.pitcherId, ctx.away.pitcherName, ctx.away.abbr, ctx.season, false),
    getPitcherTabData(ctx.home.pitcherId, ctx.home.pitcherName, ctx.home.abbr, ctx.season, false),
    ctx.away.pitcherId ? getSeqDetail(ctx.away.pitcherId, ctx.season).catch(() => null) : Promise.resolve(null),
    ctx.home.pitcherId ? getSeqDetail(ctx.home.pitcherId, ctx.season).catch(() => null) : Promise.resolve(null),
    ctx.away.pitcherId ? getPitcherShape(ctx.away.pitcherId, ctx.season).catch(() => ({} as PitcherShape)) : Promise.resolve({} as PitcherShape),
    ctx.home.pitcherId ? getPitcherShape(ctx.home.pitcherId, ctx.season).catch(() => ({} as PitcherShape)) : Promise.resolve({} as PitcherShape),
    getCurrentSubscriber().catch(() => null),
  ])

  const noFollow = { following: false, atLimit: false }
  const [isPro, awayFollow, homeFollow, awayPitcherFollow, homePitcherFollow] = sub
    ? await Promise.all([
        isProViewer().catch(() => false),
        getFollowState(sub, 'team', String(ctx.away.id)).catch(() => noFollow),
        getFollowState(sub, 'team', String(ctx.home.id)).catch(() => noFollow),
        d.s.away.id ? getFollowState(sub, 'player', String(d.s.away.id)).catch(() => noFollow) : Promise.resolve(noFollow),
        d.s.home.id ? getFollowState(sub, 'player', String(d.s.home.id)).catch(() => noFollow) : Promise.resolve(noFollow),
      ])
    : [false, noFollow, noFollow, noFollow, noFollow]

  const { away, home, s } = d
  const isPostseason = Boolean(seriesLabel && !seriesLabel.toLowerCase().includes('regular'))
  const venueMeta = getVenueInfo(ctx.venueName)
  const resolvedRoofNote = roofNote ?? (venueMeta ? (venueMeta.indoor ? 'Dome / Retractable Roof' : `Open air · ${venueMeta.city}`) : null)

  // ── 2. The story in three lines (strictly structured facts) ───────────────
  const storyLines: string[] = []
  storyLines.push(
    seriesLabel
      ? `${ctx.away.name}${awayRecord ? ` (${awayRecord})` : ''} visit ${ctx.home.name}${homeRecord ? ` (${homeRecord})` : ''} in ${seriesLabel} at ${ctx.venueName}.`
      : `${ctx.away.name}${awayRecord ? ` (${awayRecord})` : ''} visit ${ctx.home.name}${homeRecord ? ` (${homeRecord})` : ''} at ${ctx.venueName}.`
  )
  if (s.away.lastStart && s.away.name) {
    storyLines.push(
      `${s.away.name} enters off ${s.away.lastStart.ip} IP, ${s.away.lastStart.r} R, and ${s.away.lastStart.k} K${s.away.lastStart.opponent ? ` against ${s.away.lastStart.opponent}` : ''}${s.away.lastStart.pitches != null ? ` (${s.away.lastStart.pitches} pitches)` : ''}.`
    )
  } else if (s.away.name) {
    storyLines.push(`${s.away.name} takes the mound for ${ctx.away.abbr} (${buildSeasonLine(s.away, exA)}).`)
  }
  if (s.home.lastStart && s.home.name) {
    storyLines.push(
      `${s.home.name} counters after going ${s.home.lastStart.ip} IP with ${s.home.lastStart.r} R and ${s.home.lastStart.k} K${s.home.lastStart.opponent ? ` against ${s.home.lastStart.opponent}` : ''}${s.home.lastStart.pitches != null ? ` (${s.home.lastStart.pitches} pitches)` : ''}.`
    )
  } else if (s.home.name) {
    storyLines.push(`${s.home.name} counters for ${ctx.home.abbr} (${buildSeasonLine(s.home, exH)}).`)
  }

  // ── 3. Where it will be won or lost (3 keys with hard numbers) ────────────
  const threeKeys: EditorialGamePreviewData['threeKeys'] = []
  const homeLefties = home.rows.filter(r => r.hand === 'L' || r.hand === 'S').length
  const awayLefties = away.rows.filter(r => r.hand === 'L' || r.hand === 'S').length

  if (s.away.name && s.away.mix[0]) {
    const p0 = s.away.mix[0]
    threeKeys.push({
      num: 1,
      text: `${s.away.name}'s ${pitchLabel(p0.code).toLowerCase()} (${p0.usagePct != null ? `${p0.usagePct.toFixed(0)}% usage` : `${p0.pitches} pitches`}${p0.whiffPct != null ? `, ${p0.whiffPct.toFixed(0)}% whiff` : ''}) against ${ctx.home.abbr}'s lineup (${homeLefties} left/switch bats).`,
      anchor: '#pitching-matchup',
      anchorLabel: 'Pitcher breakdown',
    })
  } else {
    threeKeys.push({
      num: 1,
      text: `${ctx.away.abbr}'s pitching plan against ${ctx.home.abbr}'s ${homeLefties} left-handed and switch hitters.`,
      anchor: '#pitching-matchup',
      anchorLabel: 'Pitcher breakdown',
    })
  }

  if (s.home.name && s.home.mix[0]) {
    const p0 = s.home.mix[0]
    threeKeys.push({
      num: 2,
      text: `${s.home.name}'s ${pitchLabel(p0.code).toLowerCase()} (${p0.velo != null ? `${p0.velo.toFixed(1)} mph` : `${p0.pitches} pitches`}${p0.whiffPct != null ? `, ${p0.whiffPct.toFixed(0)}% whiff` : ''}) against ${ctx.away.abbr}'s bats (${awayLefties} left/switch bats).`,
      anchor: '#count-card',
      anchorLabel: 'Count card',
    })
  } else {
    threeKeys.push({
      num: 2,
      text: `${ctx.home.abbr}'s count-by-count sequencing against ${ctx.away.abbr}'s batting order.`,
      anchor: '#count-card',
      anchorLabel: 'Count card',
    })
  }

  const ttoA = exA.tto?.[0]?.woba != null && exA.tto?.[2]?.woba != null ? { name: s.away.name ?? ctx.away.abbr, first: exA.tto[0].woba, third: exA.tto[2].woba } : null
  const ttoH = exH.tto?.[0]?.woba != null && exH.tto?.[2]?.woba != null ? { name: s.home.name ?? ctx.home.abbr, first: exH.tto[0].woba, third: exH.tto[2].woba } : null
  const ttoKey = ttoH && (!ttoA || (ttoH.third - ttoH.first) >= (ttoA.third - ttoA.first)) ? ttoH : ttoA

  if (ttoKey) {
    threeKeys.push({
      num: 3,
      text: `The third time through: contact against ${ttoKey.name} shifts from ${fmt3(ttoKey.first)} wOBA the first time to ${fmt3(ttoKey.third)} the third time.`,
      anchor: '#pitching-matchup',
      anchorLabel: 'Times through order',
    })
  } else {
    const heavyA = bpA.rows[0]
    const heavyH = bpH.rows[0]
    const heaviest = heavyA && (!heavyH || heavyA.total >= heavyH.total) ? { abbr: ctx.away.abbr, row: heavyA } : heavyH ? { abbr: ctx.home.abbr, row: heavyH } : null
    threeKeys.push({
      num: 3,
      text: heaviest
        ? `Bullpen workload over the last 3 days: ${heaviest.abbr}'s ${heaviest.row.name} leads all relievers with ${heaviest.row.total} pitches.`
        : `Late-inning relief depth and ${ctx.venueName} park environment.`,
      anchor: '#bullpens',
      anchorLabel: 'Bullpens & park',
    })
  }

  // ── 7. Key matchups ───────────────────────────────────────────────────────
  const keyMatchups: KeyMatchupItem[] = [
    buildKeyMatchup(away, ctx.away.abbr, s.home, ctx.home.abbr, seqH),
    buildKeyMatchup(home, ctx.home.abbr, s.away, ctx.away.abbr, seqA),
  ].filter((m): m is KeyMatchupItem => m !== null)

  // ── 8. Park factor in one line ────────────────────────────────────────────
  let parkSummary = `${ctx.venueName} park index is pending multi-season sample calibration (100 = MLB average).`
  if (park) {
    const hrNote = parkHits?.kinds.hr
      ? ` and ranks #${parkHits.kinds.hr.rank} of ${parkHits.kinds.hr.of} parks in home runs per game (${parkHits.kinds.hr.perGame.toFixed(2)} HR/G)`
      : ''
    parkSummary = `${ctx.venueName} plays at ${Math.round(park.index)} for runs${hrNote} (100 = MLB average, ${park.seasons}).`
  }

  const dataThrough = s.away.throughDate ?? s.home.throughDate ?? away.splitsThrough ?? home.splitsThrough ?? null
  const homeTeamMeta = MLB_TEAMS.find(t => t.id === ctx.home.id) ?? null

  // ── Full Lineups & H2H ────────────────────────────────────────────────────
  const toLineupSide = (
    teamId: number,
    teamAbbr: string,
    teamName: string,
    lineup: TeamLineup,
    oppStarter: StarterBlock
  ): PreviewLineupSide => ({
    teamId,
    teamAbbr,
    teamName,
    confirmed: lineup.source === 'confirmed',
    oppPitcherName: oppStarter.name ?? 'Probable pitcher TBD',
    oppHand: oppStarter.hand,
    rows: lineup.rows.map(r => ({
      id: r.id,
      order: r.order,
      name: r.name,
      pos: r.pos,
      hand: r.hand,
      ops: r.ops,
      xwoba: r.contact?.xwoba ?? null,
      vsHandOps: r.vsHand?.ops ?? null,
      vsHandPa: r.vsHand?.pa ?? 0,
      h2h: r.h2h,
    })),
  })

  const awayLineup = toLineupSide(ctx.away.id, ctx.away.abbr, ctx.away.name, away, s.home)
  const homeLineup = toLineupSide(ctx.home.id, ctx.home.abbr, ctx.home.name, home, s.away)

  // ── Section Narrative Leads (Structured Facts Only) ───────────────────────
  const awayBpTotal = bpA.rows.reduce((sum, r) => sum + r.total, 0)
  const homeBpTotal = bpH.rows.reduce((sum, r) => sum + r.total, 0)
  const awayTopBat = [...away.rows].sort((a, b) => (b.contact?.xwoba ?? b.ops ?? 0) - (a.contact?.xwoba ?? a.ops ?? 0))[0]
  const homeTopBat = [...home.rows].sort((a, b) => (b.contact?.xwoba ?? b.ops ?? 0) - (a.contact?.xwoba ?? a.ops ?? 0))[0]

  const sectionStories = {
    pitching:
      s.away.name && s.home.name
        ? `${s.away.name} (${s.away.era != null ? `${s.away.era.toFixed(2)} ERA` : 'season line pending'}${s.away.xwoba != null ? `, ${fmt3(s.away.xwoba)} xwOBA allowed` : ''}) faces ${s.home.name} (${s.home.era != null ? `${s.home.era.toFixed(2)} ERA` : 'season line pending'}${s.home.xwoba != null ? `, ${fmt3(s.home.xwoba)} xwOBA allowed` : ''}). Compare their top four pitches, recent innings workload, and third-time-through contact below.`
        : `Side-by-side breakdown of both probable pitchers' season lines, top four pitches, recent workload, and sequencing habits.`,
    countCard: `Every count shifts the pitcher's pitch selection. Switch between vs RHB and vs LHB, or toggle after a fastball and after a breaking ball, to see how each arm builds plate appearances.`,
    lineups:
      awayTopBat && homeTopBat
        ? `${ctx.away.abbr} brings ${awayLefties} left-handed or switch bats against ${s.home.name ?? ctx.home.abbr} (led by ${awayTopBat.name}${awayTopBat.ops != null ? `, ${fmt3(awayTopBat.ops)} OPS` : ''}), while ${ctx.home.abbr} counters with ${homeLefties} left/switch hitters (led by ${homeTopBat.name}${homeTopBat.ops != null ? `, ${fmt3(homeTopBat.ops)} OPS` : ''}).`
        : `Full batting orders for both clubs with season OPS, expected contact (xwOBA), platoon splits, and career head-to-head lines against tonight's opposing probable pitcher.`,
    bullpens: `Over the last three days, ${ctx.away.abbr} relievers have thrown ${awayBpTotal} pitches (${bpA.rows.length} arms used) compared to ${homeBpTotal} pitches for ${ctx.home.abbr} (${bpH.rows.length} arms used). ${parkSummary}`,
  }

  const parkProfile: ParkProfileData = {
    venueName: ctx.venueName,
    roofNote: resolvedRoofNote,
    parkSummary,
    index: park?.index ?? null,
    seasons: park?.seasons ?? parkHits?.seasons ?? null,
    games: parkHits?.games ?? park?.homeGames ?? null,
    direction: parkHits?.direction ?? null,
    kinds: parkHits
      ? {
          single: parkHits.kinds.single,
          double: parkHits.kinds.double,
          triple: parkHits.kinds.triple,
          hr: parkHits.kinds.hr,
        }
      : null,
  }

  const previewData: EditorialGamePreviewData = {
    slug,
    gamePk: ctx.gamePk,
    homeSlug: homeTeamMeta?.slug ?? null,
    homePrimaryColor: homeTeamMeta?.primary_color ?? '#FF5722',
    parkIndexNumber: park?.index ?? null,
    viewer: { signedIn: Boolean(sub), isPro },
    awayFollow,
    homeFollow,
    away: { id: ctx.away.id, abbr: ctx.away.abbr, name: ctx.away.name, record: awayRecord },
    home: { id: ctx.home.id, abbr: ctx.home.abbr, name: ctx.home.name, record: homeRecord },
    seriesLabel,
    seriesState: null,
    timeLabel,
    dateLabel,
    venueName: ctx.venueName,
    roofNote: resolvedRoofNote,
    lineupsConfirmed: away.source === 'confirmed' && home.source === 'confirmed',
    probablesConfirmed: Boolean(s.away.id && s.home.id),
    storyLines,
    sectionStories,
    threeKeys,
    awayPitcher: buildPitcherSide(s.away, ctx.away.name, ctx.away.abbr, ctx.away.id, exA, seqA, awayPitcherFollow),
    homePitcher: buildPitcherSide(s.home, ctx.home.name, ctx.home.abbr, ctx.home.id, exH, seqH, homePitcherFollow),
    awayTunnel: buildTunnelPitcher(s.away, ctx.away.abbr, exA, shapeA),
    homeTunnel: buildTunnelPitcher(s.home, ctx.home.abbr, exH, shapeH),
    awayCountCard: buildCountCard(s.away, ctx.away.abbr, seqA),
    homeCountCard: buildCountCard(s.home, ctx.home.abbr, seqH),
    awayLineup,
    homeLineup,
    awayHotCold: buildHotCold(away, isPostseason),
    homeHotCold: buildHotCold(home, isPostseason),
    keyMatchups,
    awayBullpen: buildBullpenChips(bpA.rows, bpA.dates),
    homeBullpen: buildBullpenChips(bpH.rows, bpH.dates),
    parkProfile,
    parkSummary,
    dataThrough: formatThrough(dataThrough) ?? dataThrough,
  }

  return <EditorialGamePreviewClient data={previewData} />
}

export default PreviewTab
