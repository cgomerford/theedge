// src/lib/pitch-shape/export-card.ts
//
// Turns one pitch's ShapeGraphicData (the same read the Pitch Shape Lab and the admin graphics use) into the data the X card draws. Pure, no fetching, so the card can never
// disagree with the page. Anything the read does not have stays empty; nothing is filled in. Descriptions of what has happened, not a forecast.
import type { ShapeGraphicData } from './graphic-data'
import type { ExportData } from '@/components/pitch-shape/ShapeExportCard'

const LABEL: Record<string, string> = { saved: 'Runs saved per 100', woba: 'wOBA', xwoba: 'xwOBA', whiff: 'Whiffs per swing' }
const firstSentence = (t: string) => t.split(/(?<=[.!?])\s+(?=[A-Z])/)[0]?.trim() ?? ''

export function toExportData(g: ShapeGraphicData): ExportData {
  const lc = g.pitchName.toLowerCase()
  const whiff = g.lines.find(l => l.id === 'whiff')
  // one plain sentence: the factor breakdown's own lead when it has one, else his whiff rate against his shape's
  const headline = g.why?.lead ? firstSentence(g.why.lead)
    : whiff && !whiff.thin ? `His ${lc}s get ${whiff.his} whiffs per swing, against ${whiff.shape} for pitches shaped like his.` : ''
  return {
    name: g.name, team: g.team, hand: g.hand, pitchName: g.pitchName, season: g.season, verdict: g.verdict, headline, levelLabel: 'MLB',
    ownPitches: g.ownPitches > 0 ? g.ownPitches : undefined,
    stats: g.lines.map(l => ({ label: LABEL[l.id] ?? l.label, his: l.his, shape: l.shape, a: l.a, b: l.b, c: l.c, band: l.band, tone: l.tone })),
    physical: g.physical ? { velo: g.physical.velo, ivb: g.physical.ivb, hb: g.physical.hb, slot: g.physical.slot, nLeague: g.physical.nLeague, dist: g.physical.dist } : undefined,
    factors: (g.why?.rows ?? []).map(r => ({ label: r.label, status: r.status, number: r.id === 'velo' || r.id === 'ext' || r.id === 'angle' || r.status === 'explains' || r.status === 'helps' ? r.number : '', text: r.text })),
    map: g.map ? { payload: g.map.payload, span: 'latest', leagueRate: g.map.leagueRate, points: g.map.points, avg: g.map.avg } : null,
    release: g.release,
    slotDelta: g.slotDelta,
    trends: g.trends,
  }
}
