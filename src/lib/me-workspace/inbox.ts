// src/lib/me-workspace/inbox.ts
//
// Builds the Unified Signal Triage Inbox for My x9Lab v3 from rows the /me page already loads.
// Pure (no fetching), unit-tested. Replaces the old "Things you should notice" + "Since you were
// last here" pair, which showed the same flags twice.
//
// Rules (CLAUDE.md §10.4–10.5):
//   - every signal card carries SignalEvidencePacket(s); the takeaway is written from their numbers
//   - process gate: form swings on results stats (OPS, AVG, SLG, OBP, ERA, WHIP over ~15 games) never
//     become cards; they are counted in a footnote instead
//   - contact-gap cards need 75+ PA (≈50 balls in play; PA-based until BIP is stored) or 20+ IP
//   - co-occurring shape changes from one outing become ONE Outing Incident card
//   - offseason: in-season signals older than 21 days are auto-archived and badged "Stale"

import { buildPacket, maxSeverity, type MetricKey, type Severity, type SignalEvidencePacket } from './evidence'
import type { SeasonalMode } from './types'

export type InboxEntity = { type: 'player' | 'team'; id: string; name: string }

export type InboxSignal = {
  kind: 'signal'
  id: string
  family: 'pitch_shape' | 'velocity' | 'contact_gap' | 'watch_rule'
  fromRule: boolean
  entity: InboxEntity
  outingDate: string | null
  date: string | null
  title: string
  takeaway: string
  /** Directional readout: "Four-seam: −1.6 mph · −2.1" IVB · −3° arm angle" */
  readout: string | null
  badge: string | null
  packets: SignalEvidencePacket[]
  severity: Severity
  incident: boolean
  pitchType: string | null
  href: string | null
  stale: boolean
  /** Set when the source stored no numbers (shown honestly instead of a made-up packet). */
  noMath: string | null
}

export type InboxWire = {
  kind: 'wire'
  id: string
  tag: string
  entity: InboxEntity
  title: string
  detail: string
  date: string | null
  href: string | null
  stale: boolean
}

export type InboxItem = InboxSignal | InboxWire

export type InboxBuild = { items: InboxItem[]; hiddenFormSwings: number }

// ── input shapes (structural, so this file imports nothing server-side) ──
type Pair = { game: number | null; season: number | null; delta: number | null; flagged: boolean }
export type ShapeIn = {
  pitcherId: number
  name: string
  gameDate: string
  pitches: number
  rows: { pitchType: string; name: string; nGame: number; nSeason: number; thin: boolean; velo: Pair; ivb: Pair; hb: Pair; slot: Pair }[]
  href: string | null
}
export type AlertIn = {
  id: string
  playerId: number
  who: string
  signal: string
  title: string
  detail: string
  date: string
  href: string
  pitchType: string | null
  baseline: number | null
  recent: number | null
  nRecent: number | null
}
export type FlagIn = {
  id: string
  playerId: number | null
  player: string
  title: string
  detail: string
  date: string | null
  evidence?: { metric: 'woba_gap' | 'era_gap'; observed: number; prior: number; n: number } | null
  href: string | null
}
export type WireIn = { id: string; who: string; kind: 'team' | 'player'; text: string; date: string | null; href: string | null; tag: string }

const SHAPE_METRICS = ['velo', 'ivb', 'hb', 'slot'] as const satisfies readonly MetricKey[]
const MINUS = '−'
const sgn = (v: number, d: number) => `${v > 0 ? '+' : v < 0 ? MINUS : ''}${Math.abs(v).toFixed(d)}`
const dShort = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** "−1.6 mph", "−2.1\" IVB", "−3° arm angle" */
export function readoutPart(p: SignalEvidencePacket): string {
  const m = p.metric
  if (m.key === 'velo') return `${sgn(p.rawDelta, 1)} mph`
  if (m.key === 'slot') return `${sgn(p.rawDelta, 0)}° arm angle`
  return `${sgn(p.rawDelta, m.digits)}${m.unit} ${m.short}`
}

function phrase(p: SignalEvidencePacket): string {
  const a = Math.abs(p.rawDelta)
  const down = p.rawDelta < 0
  switch (p.metric.key) {
    case 'velo': return `${a.toFixed(1)} mph ${down ? 'slower' : 'faster'}`
    case 'ivb': return `${a.toFixed(1)}" ${down ? 'less' : 'more'} rise`
    case 'hb': return `${a.toFixed(1)}" ${down ? 'less' : 'more'} arm-side run`
    case 'slot': return `an arm angle ${a.toFixed(0)}° ${down ? 'lower' : 'higher'}`
    default: return `${sgn(p.rawDelta, p.metric.digits)} ${p.metric.short}`
  }
}

function shapeSignals(shapes: ShapeIn[], alerts: AlertIn[]): { items: InboxSignal[]; usedAlertIds: Set<string> } {
  const used = new Set<string>()
  const items: InboxSignal[] = []
  for (const s of shapes) {
    const byPitch: { name: string; code: string; packets: SignalEvidencePacket[] }[] = []
    for (const r of s.rows) {
      if (r.thin) continue
      const packets: SignalEvidencePacket[] = []
      for (const k of SHAPE_METRICS) {
        const pr = r[k]
        if (!pr.flagged || pr.game == null || pr.season == null) continue
        packets.push(
          buildPacket({
            id: `${s.pitcherId}-${s.gameDate}-${r.pitchType}-${k}`,
            metric: k,
            pitchType: r.pitchType,
            pitchName: r.name,
            observed: pr.game,
            prior: pr.season,
            priorLabel: `Season mean (${r.nSeason} pitches)`,
            n: r.nGame,
            timestamp: s.gameDate,
            source: 'pitch_events (outing) vs pitch_shape_pitcher (season)',
          })
        )
      }
      if (packets.length) byPitch.push({ name: r.name, code: r.pitchType, packets })
    }
    // A fired speed_drop rule for the same pitcher and day joins this incident instead of its own card.
    const ruleHits = alerts.filter(a => a.playerId === s.pitcherId && a.date === s.gameDate && (a.signal === 'speed_drop' || a.signal === 'shape_drift'))
    ruleHits.forEach(a => used.add(a.id))
    if (!byPitch.length) continue
    const packets = byPitch.flatMap(b => b.packets)
    const readout = byPitch.map(b => `${b.name}: ${b.packets.map(readoutPart).join(' · ')}`).join(' / ')
    const takeaway = `${s.name}’s ${byPitch.map(b => `${b.name.toLowerCase()} was ${b.packets.map(phrase).join(', ')}`).join('; ')} against his season on ${dShort(s.gameDate)}.`
    items.push({
      kind: 'signal',
      id: `shape-${s.pitcherId}-${s.gameDate}`,
      family: 'pitch_shape',
      fromRule: ruleHits.length > 0,
      entity: { type: 'player', id: String(s.pitcherId), name: s.name },
      outingDate: s.gameDate,
      date: s.gameDate,
      title: packets.length > 1 ? `${s.name}: outing incident · ${packets.length} changes` : `${s.name}: ${byPitch[0].name} moved`,
      takeaway,
      readout,
      badge: null,
      packets,
      severity: maxSeverity(packets.map(p => p.severity)),
      incident: packets.length > 1,
      pitchType: byPitch.length === 1 ? byPitch[0].code : null,
      href: s.href,
      stale: false,
      noMath: null,
    })
  }
  return { items, usedAlertIds: used }
}

function alertSignals(alerts: AlertIn[], used: Set<string>): { items: InboxSignal[]; wire: InboxWire[] } {
  const items: InboxSignal[] = []
  const wire: InboxWire[] = []
  for (const a of alerts) {
    if (used.has(a.id)) continue
    if (a.signal === 'roster_move') {
      wire.push({ kind: 'wire', id: a.id, tag: 'Watch rule · roster', entity: { type: 'player', id: String(a.playerId), name: a.who }, title: a.title, detail: a.detail, date: a.date, href: a.href, stale: false })
      continue
    }
    const canMath = a.signal === 'speed_drop' && a.recent != null && a.baseline != null && a.nRecent != null && a.nRecent > 0
    const packets = canMath
      ? [
          buildPacket({
            id: `${a.id}-velo`,
            metric: 'velo',
            pitchType: a.pitchType,
            observed: a.recent!,
            prior: a.baseline!,
            priorLabel: 'Season mean (watch rule baseline)',
            n: a.nRecent!,
            timestamp: a.date,
            source: 'watch_alerts (nightly compute_watch_alerts.py)',
          }),
        ]
      : []
    items.push({
      kind: 'signal',
      id: a.id,
      family: 'watch_rule',
      fromRule: true,
      entity: { type: 'player', id: String(a.playerId), name: a.who },
      outingDate: a.date,
      date: a.date,
      title: a.title,
      takeaway: canMath ? `${a.who}’s fastball was ${phrase(packets[0])} than his season in the outing on ${dShort(a.date)}.` : a.title,
      readout: canMath ? `Fastball: ${readoutPart(packets[0])}` : null,
      badge: null,
      packets,
      severity: packets.length ? packets[0].severity : 'routine',
      incident: false,
      pitchType: a.pitchType,
      href: a.href,
      stale: false,
      noMath: canMath ? null : 'This rule stored no numbers for the outing, so there is no math to show.',
    })
  }
  return { items, wire }
}

function gapSignals(flags: FlagIn[]): InboxSignal[] {
  const out: InboxSignal[] = []
  for (const f of flags) {
    if (!f.id.startsWith('luck-') || !f.evidence || f.playerId == null) continue
    const e = f.evidence
    const gateOk = e.metric === 'woba_gap' ? e.n >= 75 : e.n >= 20
    if (!gateOk) continue
    const p = buildPacket({
      id: `${f.id}-gap`,
      metric: e.metric,
      observed: e.observed,
      prior: e.prior,
      priorLabel: 'No gap (results = contact quality)',
      n: e.n,
      timestamp: f.date ?? '',
      source: 'league_player_stats (season)',
    })
    // Hitter: wOBA below xwOBA = results trail contact. Pitcher: ERA above xERA = results trail contact.
    const trails = e.metric === 'woba_gap' ? e.observed < 0 : e.observed > 0
    out.push({
      kind: 'signal',
      id: f.id,
      family: 'contact_gap',
      fromRule: false,
      entity: { type: 'player', id: String(f.playerId), name: f.player },
      outingDate: null,
      date: f.date,
      title: f.title,
      takeaway:
        e.metric === 'woba_gap'
          ? `${f.player}’s results ${trails ? 'trail' : 'run ahead of'} his contact quality by ${Math.abs(e.observed).toFixed(3)} wOBA over ${e.n} PA; weighted for sample, the gap is ${Math.abs(p.thetaHat).toFixed(3)}.`
          : `${f.player}’s ERA is ${Math.abs(e.observed).toFixed(2)} ${trails ? 'above' : 'below'} his xERA over ${e.n} IP; weighted for sample, the gap is ${Math.abs(p.thetaHat).toFixed(2)}.`,
      readout: `${p.metric.short}: ${sgn(e.observed, p.metric.digits)} (sample-weighted ${sgn(p.thetaHat, p.metric.digits)})`,
      badge: trails ? 'Results trail contact' : 'Results ahead of contact',
      packets: [p],
      severity: p.severity,
      incident: false,
      pitchType: null,
      href: f.href,
      stale: false,
      noMath: null,
    })
  }
  return out
}

const SEV_RANK: Record<Severity, number> = { critical: 0, analytical: 1, routine: 2 }

export function buildInbox(input: {
  mode: SeasonalMode
  today: string
  shapes: ShapeIn[]
  alerts: AlertIn[]
  flags: FlagIn[]
  wire: WireIn[]
}): InboxBuild {
  const { items: shapeItems, usedAlertIds } = shapeSignals(input.shapes, input.alerts)
  const { items: alertItems, wire: ruleWire } = alertSignals(input.alerts, usedAlertIds)
  const gaps = gapSignals(input.flags)
  const hiddenFormSwings = input.flags.filter(f => f.id.startsWith('sig-')).length
  const seenWire = new Set<string>()
  const wire: InboxWire[] = [
    ...ruleWire,
    ...input.wire
      .filter(w => (seenWire.has(`${w.date}|${w.who}|${w.text}`) ? false : (seenWire.add(`${w.date}|${w.who}|${w.text}`), true)))
      .map(w => ({ kind: 'wire' as const, id: w.id, tag: w.tag, entity: { type: w.kind, id: w.who, name: w.who }, title: w.text, detail: w.who, date: w.date, href: w.href, stale: false })),
  ]
  const signals = [...shapeItems, ...alertItems, ...gaps]
  const stale = (d: string | null) => input.mode === 'offseason_lockout' && d != null && daysBetween(d, input.today) > 21
  for (const s of signals) s.stale = s.family !== 'contact_gap' && stale(s.date)
  signals.sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity] || (b.date ?? '').localeCompare(a.date ?? ''))
  wire.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
  return { items: [...signals, ...wire], hiddenFormSwings }
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

/** Which tab an item belongs to (Unread is computed from the seen store on the client). */
export function inTab(item: InboxItem, tab: 'unread' | 'rules' | 'wire' | 'archived', state: { seen: Set<string>; archived: Set<string> }): boolean {
  const archived = state.archived.has(item.id) || item.stale
  if (tab === 'archived') return archived
  if (archived) return false
  if (tab === 'unread') return !state.seen.has(item.id)
  if (tab === 'rules') return item.kind === 'signal' && item.fromRule
  return item.kind === 'wire'
}
