'use client'
// src/lib/lab-profile/hitter-game-pdf.ts
//
// Pure-vector Apple-editorial jsPDF Scouting Dossier engine for Batting Lab.
//   - True 1:1 portrait strike zone rectangle (17 in wide x 24 in tall, unified pt/ft scale)
//   - Plain baseball language throughout (zero cryptic "L1AB6.1" or "23 pit" labels)
//   - Answers game-by-game & season questions: how he swung, what he sat on, which pitches he
//     swung at, made contact with, foul-tipped, whiffed on, in which locations & after which sequences.

import { jsPDF } from 'jspdf'
import type { HitterSequencingData, HitterSeqPitch, SituationalRow } from './hitter-sequencing'
import type { HitterBattedPayload } from './hitter-batted'
import type { HitterUmpireAudit } from './hitter-umpires'

type RGB = [number, number, number]
const INK: RGB = [29, 29, 31]
const BODY: RGB = [74, 74, 79]
const MUTE: RGB = [110, 110, 115]
const LINE: RGB = [232, 232, 237]
const SOFT: RGB = [248, 248, 250]
const ORANGE: RGB = [232, 98, 44]
const ORANGE_TINT: RGB = [254, 244, 239]
const BLUE: RGB = [43, 108, 176]
const BLUE_TINT: RGB = [241, 246, 252]
const GOOD: RGB = [21, 128, 61]
const AMBER: RGB = [180, 83, 9]

const PW = 612
const PH = 792
const M = 40
const CW = PW - M * 2

const f3 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '-' : (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0/, ''))
const f1 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '-' : v.toFixed(1))
const fp = (v: number | null | undefined, d = 0) => (v == null || !Number.isFinite(v) ? '-' : `${(v * 100).toFixed(d)}%`)
const safe = (s: string) => s.replace(/—/g, '-').replace(/–/g, '-').replace(/[^\x20-\x7E]/g, '')

/** Plain-English catcher-view pitch location relative to the hitter's hand. */
export function readableLocation(p: HitterSeqPitch): string {
  if (p.plateX == null || p.plateZ == null) return 'Unknown'
  const top = p.szTop ?? 3.5
  const bot = p.szBot ?? 1.5
  const h = Math.max(0.8, top - bot)
  const nz = (p.plateZ - bot) / h
  // Catcher view: +plateX is 1B side (inside to LHB, away to RHB)
  const insideX = p.stand === 'L' ? p.plateX : -p.plateX
  const vert = nz > 1.05 ? 'Above' : nz > 0.67 ? 'High' : nz >= 0.33 ? 'Mid' : nz >= -0.05 ? 'Low' : 'Below'
  const horiz = insideX > 0.78 ? 'Way In' : insideX > 0.24 ? 'In' : insideX >= -0.24 ? 'Mid' : insideX >= -0.78 ? 'Away' : 'Way Away'
  if (vert === 'Mid' && horiz === 'Mid') return 'Heart'
  return `${vert}-${horiz}`
}

export function readableCall(p: HitterSeqPitch): string {
  const d = p.description
  if (d === 'hit_into_play') return p.ev != null ? `In play (${f1(p.ev)} EV)` : 'In play'
  if (d === 'foul_tip' || d === 'bunt_foul_tip') return 'Foul tip'
  if (d === 'foul' || d === 'foul_bunt') return 'Foul'
  if (d === 'swinging_strike' || d === 'swinging_strike_blocked') return 'Swing & Whiff'
  if (d === 'called_strike') return 'Called strike'
  if (d === 'ball' || d === 'blocked_ball') return 'Ball'
  return d.replace(/_/g, ' ')
}

function drawAbbreviationKeyStrip(doc: jsPDF, y: number): number {
  const boxH = 44
  doc.setFillColor(...SOFT)
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.4)
  doc.roundedRect(M, y, CW, boxH, 4, 4, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.8)
  doc.setTextColor(...ORANGE)
  doc.text('ABBREVIATIONS & METRICS KEY', M + 8, y + 11)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.4)
  doc.setTextColor(...BODY)
  doc.text(
    'EV = Exit Velo (mph) · BatSpd = Bat Speed (mph) · AtkAng = Attack Angle (deg) · wOBA/xwOBA/sxwOBA = Actual/Expected/Swing xwOBA · Sw%/Z-Sw%/Chs%/Whf% = Swing/Zone/Chase/Whiff%',
    M + 8,
    y + 23,
  )
  doc.text(
    'BIP = Balls in Play · F/Tip = Fouls/Foul Tips · RV/100 = Run Value per 100 pitches · MLB Pitch Codes: FF 4-Seam · SI Sinker · FC Cutter · SL Slider · ST Sweeper · CU Curve · CH Change · FS Splitter',
    M + 8,
    y + 34,
  )
  return y + boxH + 8
}

export type GameApproachSummary = {
  pitches: number
  swings: number
  swingPct: number | null
  zSwings: number
  zPitches: number
  zSwingPct: number | null
  chases: number
  outPitches: number
  chasePct: number | null
  contacts: number // hit_into_play + foul + foul_tip
  contactPct: number | null
  bips: number
  fouls: number
  foulTips: number
  whiffs: number
  whiffPct: number | null
  calledStrikes: number
  earlyPitchSwings: number
  sittingOnSummary: string
  byPitch: {
    code: string
    name: string
    seen: number
    swings: number
    bips: number
    fouls: number
    foulTips: number
    whiffs: number
    calledK: number
    avgEv: number | null
    batSpeed: number | null
    topLoc: string
  }[]
  sequences: {
    prevPitch: string
    prevLoc: string
    nextPitch: string
    nextLoc: string
    count: string
    action: string
    result: string
  }[]
}

export function summarizeGameApproach(pitches: HitterSeqPitch[]): GameApproachSummary {
  let swings = 0, zSwings = 0, zPitches = 0, chases = 0, outPitches = 0
  let bips = 0, fouls = 0, foulTips = 0, whiffs = 0, calledStrikes = 0, earlyPitchSwings = 0

  const pitchMap = new Map<string, {
    code: string; name: string; seen: number; swings: number; bips: number; fouls: number; foulTips: number; whiffs: number; calledK: number
    evSum: number; evN: number; bsSum: number; bsN: number; locs: Map<string, number>
  }>()

  for (const p of pitches) {
    if (p.inZone) { zPitches += 1; if (p.isSwing) zSwings += 1 }
    else { outPitches += 1; if (p.isSwing) chases += 1 }
    if (p.isSwing) swings += 1
    if (p.isBip) bips += 1
    if (p.description === 'foul' || p.description === 'foul_bunt') fouls += 1
    if (p.description === 'foul_tip' || p.description === 'bunt_foul_tip') foulTips += 1
    if (p.isWhiff) whiffs += 1
    if (p.isCalledStrike) calledStrikes += 1
    if ((p.balls === 0 && p.strikes === 0) || (p.balls > p.strikes)) {
      if (p.isSwing) earlyPitchSwings += 1
    }

    const r = pitchMap.get(p.pitchType) ?? {
      code: p.pitchType, name: p.pitchName, seen: 0, swings: 0, bips: 0, fouls: 0, foulTips: 0, whiffs: 0, calledK: 0,
      evSum: 0, evN: 0, bsSum: 0, bsN: 0, locs: new Map(),
    }
    r.seen += 1
    if (p.isSwing) r.swings += 1
    if (p.isBip) r.bips += 1
    if (p.description === 'foul' || p.description === 'foul_bunt') r.fouls += 1
    if (p.description === 'foul_tip' || p.description === 'bunt_foul_tip') r.foulTips += 1
    if (p.isWhiff) r.whiffs += 1
    if (p.isCalledStrike) r.calledK += 1
    if (p.isBip && p.ev != null) { r.evSum += p.ev; r.evN += 1 }
    if (p.batSpeed != null) { r.bsSum += p.batSpeed; r.bsN += 1 }
    const loc = readableLocation(p)
    r.locs.set(loc, (r.locs.get(loc) ?? 0) + 1)
    pitchMap.set(p.pitchType, r)
  }

  const byPitch = [...pitchMap.values()]
    .sort((a, b) => b.seen - a.seen)
    .map(r => {
      const topLoc = [...r.locs.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '-'
      return {
        code: r.code,
        name: r.name,
        seen: r.seen,
        swings: r.swings,
        bips: r.bips,
        fouls: r.fouls,
        foulTips: r.foulTips,
        whiffs: r.whiffs,
        calledK: r.calledK,
        avgEv: r.evN > 0 ? r.evSum / r.evN : null,
        batSpeed: r.bsN > 0 ? r.bsSum / r.bsN : null,
        topLoc,
      }
    })

  // Derive plain-English "What he appeared to sit on / attack"
  const attacked = [...byPitch].filter(x => x.swings > 0).sort((a, b) => b.swings / b.seen - a.swings / a.seen || b.swings - a.swings)[0]
  const takenMost = [...byPitch].filter(x => x.seen >= 2 && x.swings / x.seen <= 0.35).sort((a, b) => b.seen - a.seen)[0]
  const sittingBits: string[] = []
  if (attacked) {
    sittingBits.push(`Most aggressive on ${attacked.name} (${attacked.swings}/${attacked.seen} swung, mainly ${attacked.topLoc}${attacked.avgEv ? `, ${f1(attacked.avgEv)} mph EV` : ''})`)
  }
  if (takenMost && takenMost.code !== attacked?.code) {
    sittingBits.push(`laid off ${takenMost.name} (${takenMost.swings}/${takenMost.seen} swung)`)
  }
  if (earlyPitchSwings > 0) {
    sittingBits.push(`${earlyPitchSwings} ahead/first-pitch swings`)
  }
  const sittingOnSummary = sittingBits.length > 0 ? `${sittingBits.join('; ')}.` : 'Balanced take-and-swing distribution across pitches.'

  // Extract notable 2-pitch sequences inside the game (every swing, foul tip, whiff, or BIP preceded by a pitch in same AB)
  const sequences: GameApproachSummary['sequences'] = []
  for (let i = 1; i < pitches.length; i++) {
    const prev = pitches[i - 1]
    const cur = pitches[i]
    if (prev.gamePk !== cur.gamePk || prev.atBatNumber !== cur.atBatNumber) continue
    if (!cur.isSwing && !cur.result) continue
    sequences.push({
      prevPitch: prev.pitchName,
      prevLoc: readableLocation(prev),
      nextPitch: cur.pitchName,
      nextLoc: readableLocation(cur),
      count: `${cur.balls}-${cur.strikes}`,
      action: readableCall(cur),
      result: cur.result ? cur.result.replace(/_/g, ' ') : '-',
    })
  }

  const contacts = bips + fouls + foulTips
  return {
    pitches: pitches.length,
    swings,
    swingPct: pitches.length > 0 ? swings / pitches.length : null,
    zSwings,
    zPitches,
    zSwingPct: zPitches > 0 ? zSwings / zPitches : null,
    chases,
    outPitches,
    chasePct: outPitches > 0 ? chases / outPitches : null,
    contacts,
    contactPct: swings > 0 ? contacts / swings : null,
    bips,
    fouls,
    foulTips,
    whiffs,
    whiffPct: swings > 0 ? whiffs / swings : null,
    calledStrikes,
    earlyPitchSwings,
    sittingOnSummary,
    byPitch,
    sequences,
  }
}

function drawHeader(doc: jsPDF, kicker: string, title: string, pageNum: number, playerName: string, season: number) {
  doc.setFillColor(...ORANGE)
  doc.rect(0, 0, PW, 3, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(...ORANGE)
  doc.text(safe(kicker.toUpperCase()), M, 28)
  doc.setFontSize(17)
  doc.setTextColor(...INK)
  doc.text(safe(title), M, 46)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...MUTE)
  doc.text(safe(`x9Lab Batting Dossier · ${playerName} (${season}) · Page ${pageNum}`), PW - M, 28, { align: 'right' })
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.6)
  doc.line(M, 56, PW - M, 56)
}

function drawFooter(doc: jsPDF) {
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.5)
  doc.line(M, PH - 34, PW - M, PH - 34)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(...MUTE)
  doc.text('Source: Baseball Savant Statcast, MLB Stats API & x9Lab Cloud SQL. Descriptive analytics only.', M, PH - 20)
  doc.text('xlab9.com', PW - M, PH - 20, { align: 'right' })
}

function drawKpiRow(doc: jsPDF, y: number, items: { label: string; value: string; sub?: string; accent?: RGB }[]) {
  const gap = 8
  const w = (CW - gap * (items.length - 1)) / items.length
  const h = 50
  items.forEach((it, i) => {
    const x = M + i * (w + gap)
    doc.setFillColor(...SOFT)
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.6)
    doc.roundedRect(x, y, w, h, 4, 4, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.2)
    doc.setTextColor(...MUTE)
    doc.text(safe(it.label.toUpperCase()), x + 8, y + 14)
    doc.setFontSize(15)
    doc.setTextColor(...(it.accent ?? INK))
    doc.text(safe(it.value), x + 8, y + 31)
    if (it.sub) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.8)
      doc.setTextColor(...BODY)
      doc.text(safe(it.sub), x + 8, y + 43)
    }
  })
  return y + h + 12
}

function drawTable(
  doc: jsPDF,
  y: number,
  headers: string[],
  rows: string[][],
  colWidths: number[],
  alignRightFrom = 1,
): number {
  const rowH = 15.5
  doc.setFillColor(...SOFT)
  doc.rect(M, y, CW, 17, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.2)
  doc.setTextColor(...MUTE)
  let cx = M
  headers.forEach((h, i) => {
    const right = i >= alignRightFrom
    doc.text(safe(h), right ? cx + colWidths[i] - 4 : cx + 4, y + 11.5, { align: right ? 'right' : 'left' })
    cx += colWidths[i]
  })
  y += 17
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.6)
  doc.line(M, y, PW - M, y)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.8)
  for (let r = 0; r < rows.length; r++) {
    if (y > PH - 54) break
    if (r % 2 === 1) {
      doc.setFillColor(252, 252, 253)
      doc.rect(M, y, CW, rowH, 'F')
    }
    cx = M
    rows[r].forEach((cell, i) => {
      const right = i >= alignRightFrom
      doc.setTextColor(...(i === 0 ? INK : BODY))
      doc.setFont('helvetica', i === 0 ? 'bold' : 'normal')
      doc.text(safe(cell), right ? cx + colWidths[i] - 4 : cx + 4, y + 11, { align: right ? 'right' : 'left' })
      cx += colWidths[i]
    })
    y += rowH
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.35)
    doc.line(M, y, PW - M, y)
  }
  return y + 10
}

/**
 * True 1:1 physical aspect ratio portrait strike zone in PDF points.
 * Rulebook zone: 17 in (1.417 ft) wide x 24 in (2.00 ft) tall -> upright portrait rectangle (ratio 0.71).
 * Uses identical ptPerFt on BOTH axes so the strike zone is NEVER squished into a square.
 */
function drawStrikeZonePlot(doc: jsPDF, x: number, y: number, w: number, h: number, pitches: HitterSeqPitch[], title: string) {
  doc.setFillColor(...SOFT)
  doc.setDrawColor(...LINE)
  doc.roundedRect(x, y, w, h, 4, 4, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(...INK)
  doc.text(safe(title), x + 8, y + 14)

  const innerW = w - 24
  const innerH = h - 46
  const valid = pitches.filter((p): p is HitterSeqPitch & { plateX: number; plateZ: number } => p.plateX != null && p.plateZ != null)
  let halfX = 1.75
  let minZ = 0.45
  let maxZ = 4.2
  for (const p of valid) {
    const ax = Math.min(4.0, Math.abs(p.plateX))
    if (ax + 0.25 > halfX) halfX = ax + 0.25
    const pz = Math.max(-0.8, Math.min(5.6, p.plateZ))
    if (pz - 0.25 < minZ) minZ = pz - 0.25
    if (pz + 0.25 > maxZ) maxZ = pz + 0.25
  }
  const plateTopZ = Math.min(0.1, minZ - 0.1)
  const viewMinZ = plateTopZ - 0.42
  // Uniform physical scale: identical horizontal and vertical pt/ft sized to hold 100% of pitches
  const ptPerFt = Math.min(innerW / (halfX * 2), innerH / (maxZ - viewMinZ))
  const cx = x + w / 2
  const topPad = y + 20 + (innerH - (maxZ - viewMinZ) * ptPerFt) / 2
  const sx = (pxFt: number) => cx + pxFt * ptPerFt
  const sy = (pzFt: number) => topPad + (maxZ - pzFt) * ptPerFt

  // Rulebook portrait rectangle: -0.708..+0.708 ft wide (17 in), 1.5..3.5 ft tall (24 in)
  const zx1 = sx(-0.708)
  const zx2 = sx(0.708)
  const zy1 = sy(3.5)
  const zy2 = sy(1.5)
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(...INK)
  doc.setLineWidth(1.1)
  doc.rect(zx1, zy1, zx2 - zx1, zy2 - zy1, 'FD')

  // Inner 3x3 grid
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.45)
  for (let i = 1; i <= 2; i++) {
    doc.line(zx1 + ((zx2 - zx1) * i) / 3, zy1, zx1 + ((zx2 - zx1) * i) / 3, zy2)
    doc.line(zx1, zy1 + ((zy2 - zy1) * i) / 3, zx2, zy1 + ((zy2 - zy1) * i) / 3)
  }

  // Aligned 17-inch home plate below all pitches
  const pyPlate = sy(plateTopZ)
  doc.setFillColor(232, 232, 237)
  doc.setDrawColor(...MUTE)
  doc.setLineWidth(0.6)
  doc.lines(
    [
      [zx2 - zx1, 0],
      [0, 5],
      [-(zx2 - zx1) / 2, 5],
      [-(zx2 - zx1) / 2, -5],
      [0, -5],
    ],
    zx1,
    pyPlate,
    [1, 1],
    'FD',
    true,
  )

  const dotR = valid.length > 500 ? 1.5 : 2.1
  for (const p of valid) {
    const px = sx(p.plateX)
    const py = sy(p.plateZ)
    if (p.isBip) doc.setFillColor(...ORANGE)
    else if (p.description === 'foul_tip' || p.description === 'bunt_foul_tip') doc.setFillColor(...AMBER)
    else if (p.isWhiff) doc.setFillColor(...BLUE)
    else if (p.isCalledStrike) doc.setFillColor(...INK)
    else doc.setFillColor(180, 180, 188)
    doc.circle(px, py, p.isBip ? dotR + 0.6 : dotR, 'F')
  }

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.5)
  doc.setTextColor(...MUTE)
  doc.text('Orange: In play · Amber: Foul tip · Blue: Whiff · Black: Called K (1:1 Catcher view)', x + 8, y + h - 6)
}

function buildSituationalRows(rows: SituationalRow[]): string[][] {
  return rows.map(r => [
    r.label,
    String(r.pitches),
    String(r.reached),
    String(r.pa),
    fp(r.swingPct),
    fp(r.chasePct),
    fp(r.whiffPct),
    f3(r.woba),
    f3(r.xwoba),
    r.batSpeed != null ? f1(r.batSpeed) : '-',
    r.attackAngle != null ? `${f1(r.attackAngle)}d` : '-',
  ])
}

function generateSeasonDoc(
  data: HitterSequencingData,
  batted: HitterBattedPayload | null,
  umpires: HitterUmpireAudit | null,
  includeGames: boolean,
): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const p = data.profile
  let page = 1

  // ── PAGE 1: COVER, EXECUTIVE PRODUCTION & PERCENTILE SPECTRUM ──
  drawHeader(doc, `Chapter 1 · ${data.season} Hitter Scouting Dossier`, `${data.name} (${data.teamAbbrev ?? 'MLB'} · ${data.position ?? 'H'} · Bats ${data.bats})`, page, data.name, data.season)
  let y = 68

  const seasonApp = summarizeGameApproach(data.pitches)
  y = drawKpiRow(doc, y, [
    { label: 'wRC+ / WAR', value: `${p.wrcPlus != null ? Math.round(p.wrcPlus) : '-'}`, sub: `WAR ${f1(p.war)} · wRAA ${f1(p.wRaa)}`, accent: ORANGE },
    { label: 'Slash / OPS', value: f3(p.ops), sub: `${f3(p.avg)} / ${f3(p.obp)} / ${f3(p.slg)} (${p.pa} PA)` },
    { label: 'wOBA vs xwOBA', value: f3(p.xwoba), sub: `wOBA ${f3(p.woba)} · sxwOBA ${f3(p.sxwoba)}`, accent: BLUE },
    { label: 'Plate Discipline', value: fp(seasonApp.swingPct), sub: `Z-Sw ${fp(seasonApp.zSwingPct)} · Chs ${fp(seasonApp.chasePct)} · Ct ${fp(seasonApp.contactPct)}` },
    { label: 'Contact & Speed', value: `${f1(p.batSpeed)} mph`, sub: `EV ${f1(p.ev)} · ${seasonApp.foulTips} foul tips` },
  ])

  const wobaGap = p.woba != null && p.xwoba != null ? p.woba - p.xwoba : null
  const baGap = p.avg != null && p.xba != null ? p.avg - p.xba : null
  const slgGap = p.slg != null && p.xslg != null ? p.slg - p.xslg : null
  doc.setFillColor(...ORANGE_TINT)
  doc.setDrawColor(...ORANGE)
  doc.setLineWidth(0.6)
  doc.roundedRect(M, y, CW, 42, 4, 4, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.2)
  doc.setTextColor(...ORANGE)
  doc.text('SKILL VS RESULTS GAP & APPROACH READ', M + 10, y + 14)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...INK)
  doc.text(
    safe(
      `wOBA-xwOBA ${wobaGap != null ? (wobaGap >= 0 ? '+' : '') + wobaGap.toFixed(3) : '-'} | BA-xBA ${baGap != null ? (baGap >= 0 ? '+' : '') + baGap.toFixed(3) : '-'} | SLG-xSLG ${slgGap != null ? (slgGap >= 0 ? '+' : '') + slgGap.toFixed(3) : '-'} | Barrel ${fp(p.barrelPct, 1)} | Sprint ${f1(p.sprintSpeed)} ft/s`,
    ),
    M + 10,
    y + 30,
  )
  y += 54

  // MLB Percentiles Horizontal Bars
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(...INK)
  doc.text('MLB Percentile Profile (0-99 vs 200+ PA pool)', M, y)
  y += 12
  const half = Math.ceil(p.percentiles.length / 2)
  const colW = (CW - 18) / 2
  p.percentiles.forEach((item, idx) => {
    const col = idx < half ? 0 : 1
    const row = idx < half ? idx : idx - half
    const bx = M + col * (colW + 18)
    const by = y + row * 21
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...BODY)
    doc.text(safe(item.label), bx, by + 10)
    doc.setFont('helvetica', 'normal')
    doc.text(safe(item.value), bx + 68, by + 10, { align: 'right' })
    const barX = bx + 76
    const barW = colW - 104
    doc.setFillColor(...LINE)
    doc.roundedRect(barX, by + 4, barW, 7, 2, 2, 'F')
    const barColor: RGB = item.pct >= 75 ? ORANGE : item.pct <= 25 ? BLUE : MUTE
    doc.setFillColor(...barColor)
    doc.roundedRect(barX, by + 4, Math.max(4, (barW * item.pct) / 100), 7, 2, 2, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...barColor)
    doc.text(String(item.pct), bx + colW, by + 10, { align: 'right' })
  })
  y += half * 21 + 14

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(...INK)
  doc.text('Pitch-Type Attack, Contact, Foul Tips & Vulnerability', M, y)
  y += 8
  const splitRows = data.pitchSplits.slice(0, 8).map(r => [
    r.pitchName || r.pitchType,
    String(r.pa),
    r.usage != null ? `${r.usage.toFixed(1)}%` : '-',
    f3(r.woba),
    f3(r.estWoba),
    r.whiffPct != null ? `${r.whiffPct.toFixed(0)}%` : '-',
    r.hardHitPct != null ? `${r.hardHitPct.toFixed(0)}%` : '-',
    r.rv100 != null ? `${r.rv100 >= 0 ? '+' : ''}${r.rv100.toFixed(1)}` : '-',
  ])
  if (splitRows.length > 0) {
    y = drawTable(doc, y, ['Pitch', 'PA', 'Use%', 'wOBA', 'xwOBA', 'Whiff%', 'Hard%', 'RV/100'], splitRows, [118, 44, 54, 62, 62, 62, 62, 68])
  }
  if (y + 46 <= PH - 36) {
    drawAbbreviationKeyStrip(doc, y)
  }
  drawFooter(doc)

  // ── PAGE 2: SITUATIONAL ARCHITECTURE ──
  doc.addPage()
  page += 1
  drawHeader(doc, 'Chapter 2 · Situational & Mechanics Architecture', 'Count-by-Count, Runners, Outs, Leverage & Swing Mechanics', page, data.name, data.season)
  y = 68

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(...INK)
  doc.text('All 12 Counts (with Bat Speed & Attack Angle Adaptation)', M, y)
  y += 6
  const sitCols = [84, 34, 46, 40, 44, 44, 44, 48, 48, 48, 52]
  y = drawTable(doc, y, ['Count', 'Pit', 'Reached', 'Ended', 'Sw%', 'Chs%', 'Whf%', 'wOBA', 'xwOBA', 'BatSpd', 'AtkAng'], buildSituationalRows(data.byCount), sitCols)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(...INK)
  doc.text('Base-Runner States, RISP, Outs & Score Leverage', M, y + 4)
  y += 10
  const stateRows = [
    ...data.byBaseState.slice(0, 6),
    ...data.byOuts,
    ...data.byLeverage.slice(0, 3),
  ]
  drawTable(doc, y, ['Situation', 'Pit', 'Reached', 'Ended', 'Sw%', 'Chs%', 'Whf%', 'wOBA', 'xwOBA', 'BatSpd', 'AtkAng'], buildSituationalRows(stateRows), sitCols)
  drawFooter(doc)

  // ── PAGE 3: DEFENSE, BALLPARKS & UMPIRE AUDIT (WITH 1:1 PORTRAIT STRIKE ZONE) ──
  doc.addPage()
  page += 1
  drawHeader(doc, 'Chapter 3 · Defense, Ballparks & Umpire Audit', 'Infield Setup, Gap Hitting, 30-Park HR & Missed Walks', page, data.name, data.season)
  y = 68

  if (batted) {
    doc.setFillColor(...BLUE_TINT)
    doc.setDrawColor(...BLUE)
    doc.setLineWidth(0.6)
    doc.roundedRect(M, y, CW, 54, 4, 4, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.2)
    doc.setTextColor(...BLUE)
    doc.text(`DEFENSIVE ALIGNMENT RECOMMENDATION (${batted.recommendation.sampleN} BIP)`, M + 10, y + 14)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...INK)
    doc.text(safe(`Infield: ${batted.recommendation.infieldSet} - ${batted.recommendation.infieldReason}`), M + 10, y + 27)
    doc.text(safe(`Outfield: ${batted.recommendation.outfieldSet} - ${batted.recommendation.outfieldReason}`), M + 10, y + 39)
    doc.text(safe(`Gaps: ${batted.recommendation.gapNote}`), M + 10, y + 50)
    y += 64

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor(...INK)
    doc.text('5-Lane Air & Gap Hitting Breakdown (vs MLB Baseline)', M, y)
    y += 6
    y = drawTable(
      doc,
      y,
      ['Outfield Lane', 'BIP', 'Share', 'MLB', 'Hits', 'XBH', 'HR', 'AVG', 'xwOBA'],
      batted.airLanes.map(l => [l.label, String(l.n), fp(l.share), fp(l.lgShare), String(l.hits), String(l.xbh), String(l.hr), f3(l.avg), f3(l.xwoba)]),
      [142, 42, 50, 50, 44, 44, 40, 58, 62],
    )
  }

  if (umpires) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor(...INK)
    doc.text('Umpire Calls, Walks He Should Have Got & ABS Challenges', M, y + 2)
    y += 10
    y = drawKpiRow(doc, y, [
      { label: 'Outside Called K', value: String(umpires.outsideCalledStrikes), sub: `${umpires.outsideClearMisses} >= 1.0 in out`, accent: ORANGE },
      { label: 'Missed Walks (3-Ball)', value: String(umpires.missedWalksTotal), sub: `${umpires.missedWalksCostOut} turned into outs`, accent: ORANGE },
      { label: 'Robbed Strikeouts', value: String(umpires.robbedStrikeouts), sub: '2-strike calls outside', accent: BLUE },
      { label: 'Gifted Balls Inside', value: String(umpires.giftedBallsInside), sub: `Net favor: ${umpires.netFavor >= 0 ? '+' : ''}${umpires.netFavor}`, accent: umpires.netFavor >= 0 ? GOOD : ORANGE },
      { label: 'ABS Challenges', value: `${umpires.absSummary.overturned}/${umpires.absSummary.total}`, sub: `Batter won ${umpires.absSummary.batterWon}/${umpires.absSummary.batterChallenges}` },
    ])

    // Tall 1:1 portrait strike zone box (210 wide x 230 tall)
    drawStrikeZonePlot(doc, M, y, 210, 230, data.pitches, 'Season Pitch Locations (1:1 Zone)')
    if (umpires.missedWalkLog.length > 0) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      doc.setTextColor(...INK)
      doc.text('Worst Missed Walks & 2-Strike Ring-Ups', M + 224, y + 12)
      let ly = y + 28
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.6)
      for (const m of umpires.missedWalkLog.slice(0, 12)) {
        doc.setTextColor(...(m.kind === 'missed_walk' ? ORANGE : BLUE))
        doc.text(
          safe(`${m.gameDate ?? ''} · ${m.balls}-${m.strikes} (${m.pitchType ?? ''}) · +${m.edgeIn.toFixed(1)}" out -> ${m.paOutcome ?? 'PA'}`),
          M + 224,
          ly,
        )
        ly += 16
      }
    }
  }
  drawFooter(doc)

  // ── PAGE 4+: GAME-BY-GAME INDEX ──
  if (includeGames && data.games.length > 0) {
    doc.addPage()
    page += 1
    drawHeader(doc, 'Chapter 4 · Game-by-Game Log', `Every ${data.season} Appearance (${data.games.length} Games)`, page, data.name, data.season)
    y = 68
    const gameRows = data.games.slice(0, 34).map(g => [
      g.gameDate,
      g.opp,
      `${g.hits}-${g.ab}`,
      String(g.hr),
      `${g.bb}/${g.k}`,
      g.pitches > 0 ? `${Math.round((100 * g.swings) / g.pitches)}%` : '-',
      g.outOfZone > 0 ? `${Math.round((100 * g.chases) / g.outOfZone)}%` : '-',
      g.avgEv != null ? f1(g.avgEv) : '-',
      f3(g.xwoba),
      g.batSpeed != null ? f1(g.batSpeed) : '-',
    ])
    drawTable(doc, y, ['Date', 'Opp', 'H-AB', 'HR', 'BB/K', 'Sw%', 'Chs%', 'AvgEV', 'xwOBA', 'BatSpd'], gameRows, [74, 46, 48, 34, 48, 48, 48, 56, 64, 66])
    drawFooter(doc)
  }

  return doc
}

export function downloadHitterSeasonPdf(data: HitterSequencingData, batted: HitterBattedPayload | null, umpires: HitterUmpireAudit | null) {
  const doc = generateSeasonDoc(data, batted, umpires, true)
  const slug = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  doc.save(`x9lab-batting-dossier-${slug}-${data.season}.pdf`)
}

export function downloadHitterSeasonSummaryPdf(data: HitterSequencingData, batted: HitterBattedPayload | null, umpires: HitterUmpireAudit | null) {
  const doc = generateSeasonDoc(data, batted, umpires, false)
  const slug = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  doc.save(`x9lab-batting-summary-${slug}-${data.season}.pdf`)
}

export function downloadHitterGamePdf(data: HitterSequencingData, gamePk: number) {
  const game = data.games.find(g => g.gamePk === gamePk)
  const pitches = data.pitches.filter(p => p.gamePk === gamePk)
  if (!game || pitches.length === 0) return

  const app = summarizeGameApproach(pitches)
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })

  // ── PAGE 1: GAME SCOUTING BRIEF, WHAT HE SAT ON, 1:1 PORTRAIT STRIKE ZONE & PITCH BREAKDOWN ──
  drawHeader(doc, 'Single-Game Hitter Scouting Report', `${data.name} vs ${game.opp} · ${game.gameDate}`, 1, data.name, data.season)
  let y = 68

  y = drawKpiRow(doc, y, [
    { label: 'Game Results', value: `${game.hits}-${game.ab}`, sub: `${game.hr} HR · ${game.doubles} 2B · ${game.bb} BB · ${game.k} K`, accent: ORANGE },
    { label: 'Swing & Contact', value: fp(app.swingPct), sub: `Z-Sw ${fp(app.zSwingPct)} · Chase ${fp(app.chasePct)} · Contact ${fp(app.contactPct)}`, accent: BLUE },
    { label: 'Fouls, Tips & Whiffs', value: `${app.foulTips} tip / ${app.whiffs} whf`, sub: `${app.bips} in play · ${app.fouls} fouls · ${app.calledStrikes} called K` },
    { label: 'Swing Speed & EV', value: game.batSpeed != null ? `${f1(game.batSpeed)} mph` : '-', sub: `Avg EV ${f1(game.avgEv)} · xwOBA ${f3(game.xwoba)}` },
  ])

  // "What He Appeared To Sit On" Readout Box
  doc.setFillColor(...ORANGE_TINT)
  doc.setDrawColor(...ORANGE)
  doc.setLineWidth(0.6)
  doc.roundedRect(M, y, CW, 42, 4, 4, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(...ORANGE)
  doc.text('APPROACH & WHAT HE APPEARED TO SIT ON', M + 10, y + 14)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.2)
  doc.setTextColor(...INK)
  doc.text(safe(app.sittingOnSummary), M + 10, y + 30, { maxWidth: CW - 20 })
  y += 52

  // Left: True 1:1 Portrait Strike Zone (210 x 232 pt) | Right: Pitch-by-Pitch Decision Breakdown
  drawStrikeZonePlot(doc, M, y, 210, 232, pitches, `All ${pitches.length} Pitches Seen (1:1 Portrait Zone)`)

  const rx = M + 222
  const rw = CW - 222
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...INK)
  doc.text('What He Swung At, Hit & Foul-Tipped (By Pitch)', rx, y + 12)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.setTextColor(...BLUE)
  doc.textWithLink(`Verify play-by-play on MLB Gameday ->`, rx, y + 24, { url: `https://www.mlb.com/gameday/${gamePk}` })

  // Compact pitch breakdown table next to strike zone
  let ty = y + 34
  const pCols = [72, 26, 34, 30, 34, 32, 36, 46]
  const pHeads = ['Pitch', 'See', 'Sw', 'BIP', 'F/Tip', 'Whf', 'EV', 'Top Loc']
  doc.setFillColor(...SOFT)
  doc.rect(rx, ty, rw, 15, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.8)
  doc.setTextColor(...MUTE)
  let cx = rx
  pHeads.forEach((h, i) => {
    doc.text(h, i >= 1 && i <= 6 ? cx + pCols[i] - 2 : cx + 3, ty + 10, { align: i >= 1 && i <= 6 ? 'right' : 'left' })
    cx += pCols[i]
  })
  ty += 15
  doc.setFontSize(7.2)
  for (const bp of app.byPitch.slice(0, 10)) {
    cx = rx
    const vals = [bp.name.slice(0, 11), String(bp.seen), String(bp.swings), String(bp.bips), `${bp.fouls}/${bp.foulTips}`, String(bp.whiffs), bp.avgEv ? f1(bp.avgEv) : '-', bp.topLoc.slice(0, 9)]
    vals.forEach((v, i) => {
      doc.setFont('helvetica', i === 0 ? 'bold' : 'normal')
      doc.setTextColor(...(i === 0 ? INK : BODY))
      doc.text(safe(v), i >= 1 && i <= 6 ? cx + pCols[i] - 2 : cx + 3, ty + 10.5, { align: i >= 1 && i <= 6 ? 'right' : 'left' })
      cx += pCols[i]
    })
    ty += 15
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.35)
    doc.line(rx, ty, rx + rw, ty)
  }

  y += 244

  // Notable In-Game Sequences (After Pitch A in Loc -> Pitch B in Loc)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(...INK)
  doc.text('Swings, Contact, Foul Tips & Whiffs After Sequences (Pitch A -> Pitch B)', M, y)
  y += 7
  const seqRows = app.sequences.slice(0, 10).map(s => [
    s.count,
    `${s.prevPitch} (${s.prevLoc})`,
    `${s.nextPitch} (${s.nextLoc})`,
    s.action,
    s.result,
  ])
  if (seqRows.length > 0) {
    drawTable(doc, y, ['Count', 'Previous Pitch & Spot', 'Next Pitch & Spot', 'Swing / Contact', 'PA Result'], seqRows, [40, 152, 152, 104, 84], 99)
  }
  drawFooter(doc)

  // ── PAGE 2: CLEAN PLATE-APPEARANCE-BY-PLATE-APPEARANCE GAME LOG ──
  doc.addPage()
  drawHeader(doc, 'Single-Game Plate Appearance Log', `${data.name} vs ${game.opp} · ${game.gameDate}`, 2, data.name, data.season)
  y = 68
  y = drawAbbreviationKeyStrip(doc, y)

  // Number plate appearances 1..N instead of cryptic "I1 AB6.1"
  const abOrder = [...new Set(pitches.map(pt => pt.atBatNumber))]
  const paIndex = new Map(abOrder.map((ab, idx) => [ab, idx + 1]))

  const logRows = pitches.slice(0, 36).map(pt => [
    `Inn ${pt.inning} · PA ${paIndex.get(pt.atBatNumber) ?? 1} · P${pt.pitchNumber}`,
    `${pt.balls}-${pt.strikes}`,
    pt.pitchName,
    pt.velo != null ? `${f1(pt.velo)}` : '-',
    readableLocation(pt),
    readableCall(pt),
    pt.batSpeed != null ? `${f1(pt.batSpeed)}` : '-',
    pt.attackAngle != null ? `${f1(pt.attackAngle)}d` : '-',
    pt.result ? pt.result.replace(/_/g, ' ').slice(0, 16) : '-',
  ])
  drawTable(
    doc,
    y,
    ['Plate Appearance', 'Cnt', 'Pitch', 'MPH', 'Location', 'Swing / Contact', 'BatSpd', 'AtkAng', 'Outcome'],
    logRows,
    [94, 30, 68, 36, 68, 92, 42, 38, 64],
    3,
  )
  drawFooter(doc)

  const slug = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  doc.save(`x9lab-hitter-game-${slug}-${game.gameDate}.pdf`)
}
