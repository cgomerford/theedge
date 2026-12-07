import Link from 'next/link'
import ZoneGrid from '@/components/pitching-lab/ZoneGrid'
import { getLatestArticles } from '@/lib/articles'
import {
  colorForBatterMetric,
  getBatterHotZones,
  getPitcherHotZones,
  ZONE_LABELS,
  type ZoneCell,
} from '@/lib/hot-zones'
import { getSeqDetail } from '@/lib/sequencing-lab/data'
import { labPath } from '@/lib/player-slug'
import type { HomeStrip } from '@/lib/mlb-homepage'
import type { HubSnapshot } from '@/lib/mlb-hub/types'
import type { PreviewPlayer } from './LabPreviews'
import type { SeasonDoor } from './SeasonDoors'
import type {
  RedesignArticle,
  RedesignBatterPreview,
  RedesignPitcherPreview,
  RedesignSequencePreview,
} from './HomeRedesignClient'
import HomeSaasClient from './HomeSaasClient'

const SMALL_N = 30
const CORE = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

const cap = (s: string) => (s ? s.slice(0, 1).toUpperCase() + s.slice(1) : s)

const cleanTeam = (team: string | null | undefined): string | null => {
  const t = (team ?? '').trim()
  return t && t !== '—' && t !== '-' ? t : null
}

function coerceZones(raw: Record<string, ZoneCell> | null | undefined): Record<string, ZoneCell> {
  const out: Record<string, ZoneCell> = {}
  for (const [k, c] of Object.entries(raw ?? {})) {
    if (!c || typeof c !== 'object') continue
    out[k] = {
      ...c,
      usage_pct: num(c.usage_pct),
      pitches: num(c.pitches) ?? 0,
      swings: num(c.swings) ?? undefined,
      whiffs: num(c.whiffs) ?? undefined,
      ab: num(c.ab) ?? undefined,
      xwoba: num(c.xwoba),
    }
  }
  return out
}

function findPitcherSpot(zones: Record<string, ZoneCell>, label: string | null): { name: string; usage: number | null } | null {
  const named = label ? Object.entries(ZONE_LABELS).find(([, v]) => v === label)?.[0] : undefined
  const key =
    named ??
    CORE.slice().sort((a, b) => (num(zones[b]?.usage_pct) ?? -1) - (num(zones[a]?.usage_pct) ?? -1))[0]
  const name = (key && ZONE_LABELS[key]) || label
  if (!name) return null
  return { name: cap(name), usage: key ? num(zones[key]?.usage_pct) : null }
}

function findBatterSpot(zones: Record<string, ZoneCell>, label: string | null): { name: string; xwoba: number | null } | null {
  const named = label ? Object.entries(ZONE_LABELS).find(([, v]) => v === label)?.[0] : undefined
  const ranked = CORE.slice().sort((a, b) => (num(zones[b]?.xwoba) ?? -1) - (num(zones[a]?.xwoba) ?? -1))
  const key = named ?? ranked.find(k => (num(zones[k]?.pitches) ?? 0) >= SMALL_N)
  if (!key) return null
  const name = ZONE_LABELS[key] || label
  if (!name) return null
  return { name, xwoba: num(zones[key]?.xwoba) }
}

export default async function HomeRedesign({
  year,
  doors,
  strip,
  hubSnap,
  kLeader,
  hrLeader,
}: {
  year: number
  doors: SeasonDoor[]
  strip: HomeStrip | null
  hubSnap: HubSnapshot | null
  kLeader: PreviewPlayer | null
  hrLeader: PreviewPlayer | null
}) {
  const [articlesR, pitcherZonesR, seqR, batterZonesR] = await Promise.allSettled([
    getLatestArticles(5),
    kLeader && kLeader.id > 0 ? getPitcherHotZones(kLeader.id, year) : Promise.resolve({}),
    kLeader && kLeader.id > 0 ? getSeqDetail(kLeader.id, year) : Promise.resolve(null),
    hrLeader && hrLeader.id > 0 ? getBatterHotZones(hrLeader.id) : Promise.resolve({}),
  ])

  if (articlesR.status === 'rejected') {
    console.error('[HomeRedesign] articles failed:', articlesR.reason instanceof Error ? articlesR.reason.message : articlesR.reason)
  }
  if (pitcherZonesR.status === 'rejected') {
    console.error('[HomeRedesign] pitcherZones failed:', pitcherZonesR.reason instanceof Error ? pitcherZonesR.reason.message : pitcherZonesR.reason)
  }
  if (seqR.status === 'rejected') {
    console.error('[HomeRedesign] seq failed:', seqR.reason instanceof Error ? seqR.reason.message : seqR.reason)
  }
  if (batterZonesR.status === 'rejected') {
    console.error('[HomeRedesign] batterZones failed:', batterZonesR.reason instanceof Error ? batterZonesR.reason.message : batterZonesR.reason)
  }

  const rawArticles = articlesR.status === 'fulfilled' ? articlesR.value : []
  const articles: RedesignArticle[] = rawArticles.map(a => ({
    id: a.id,
    slug: a.slug,
    title: a.title,
    excerpt: a.excerpt,
    hero_image: a.hero_image,
    published_at: a.published_at,
    author: a.author,
  }))

  let pitcherPreview: RedesignPitcherPreview | null = null
  let pitcherZoneGridSlot: React.ReactNode = null
  if (kLeader && pitcherZonesR.status === 'fulfilled') {
    const all = (pitcherZonesR.value as Awaited<ReturnType<typeof getPitcherHotZones>>).all
    const zones = coerceZones(all?.zones)
    const total = num(all?.total_pitches) ?? 0
    const spot = all ? findPitcherSpot(zones, all.go_to_zone_label) : null
    if (all && total > 0 && Object.keys(zones).length > 0 && spot) {
      const href = labPath('pitching', kLeader.id, kLeader.name)
      pitcherPreview = {
        id: kLeader.id,
        name: kLeader.name,
        team: cleanTeam(kLeader.team),
        year,
        spotName: spot.name,
        spotUsage: spot.usage,
        totalPitches: total,
        href,
      }
      pitcherZoneGridSlot = (
        <Link href={href} aria-label={`${kLeader.name} pitch usage by zone, catcher's view`} style={{ display: 'inline-block' }}>
          <ZoneGrid zones={zones} metric="usage_pct" view="catcher" size={44} minSample={SMALL_N} />
        </Link>
      )
    }
  }

  let sequencePreview: RedesignSequencePreview | null = null
  if (kLeader && seqR.status === 'fulfilled' && seqR.value) {
    const rawMix = (seqR.value.counts.all['0-0'] ?? []).flatMap(p => {
      const pct = num(p.pct)
      const n = num(p.n)
      if (pct == null || n == null || !p.code) return []
      return [{ code: p.code, pct, n }]
    })
    const valid = rawMix.filter(p => p.pct > 0 && p.n > 0)
    const sumPct = valid.reduce((s, p) => s + p.pct, 0)
    const scale = sumPct > 0 && sumPct <= 1.5 ? 100 : 1
    const sorted = valid.map(p => ({ ...p, pct: p.pct * scale })).sort((a, b) => b.pct - a.pct)
    const total = sorted.reduce((s, p) => s + p.n, 0)
    if (sorted[0] && total > 0) {
      sequencePreview = {
        id: kLeader.id,
        name: kLeader.name,
        team: cleanTeam(kLeader.team),
        year,
        total,
        topCode: sorted[0].code,
        topPct: sorted[0].pct,
        pitches: sorted,
        href: `/mlb/lab/sequencing?pitcher=${kLeader.id}`,
      }
    }
  }

  let batterPreview: RedesignBatterPreview | null = null
  if (hrLeader && batterZonesR.status === 'fulfilled') {
    const all = (batterZonesR.value as Awaited<ReturnType<typeof getBatterHotZones>>).all
    const zones = coerceZones(all?.zones)
    const totalPa = num(all?.total_pa) ?? 0
    const spot = all ? findBatterSpot(zones, all.hot_zone_label) : null
    if (all && totalPa > 0 && spot) {
      const qualified = CORE
        .map(z => ({ key: z, pitches: num(zones[z]?.pitches) ?? 0, xw: num(zones[z]?.xwoba) }))
        .filter(c => c.pitches >= SMALL_N && c.xw != null)
        .sort((a, b) => (a.xw ?? 1) - (b.xw ?? 1))
      const cold = qualified[0] ?? null
      batterPreview = {
        id: hrLeader.id,
        name: hrLeader.name,
        team: cleanTeam(hrLeader.team),
        year,
        spotName: spot.name,
        spotXwoba: spot.xwoba,
        coldSpotName: cold ? (ZONE_LABELS[cold.key] ?? null) : null,
        coldSpotXwoba: cold?.xw ?? null,
        totalPa,
        cells: CORE.map(z => {
          const pitches = num(zones[z]?.pitches) ?? 0
          const xw = num(zones[z]?.xwoba)
          const show = pitches >= SMALL_N && xw != null
          return {
            key: z,
            className: show ? colorForBatterMetric(xw, 'xwoba') : null,
            xwoba: show ? xw : null,
            pitches,
          }
        }),
        href: labPath('batting', hrLeader.id, hrLeader.name),
      }
    }
  }

  const stripGames = strip && strip.games.some(g => g.state !== 'final') ? strip.games : []

  return (
    <HomeSaasClient
      year={year}
      seasonPhase={hubSnap?.season_phase ?? 'offseason'}
      doors={doors}
      stripGames={stripGames}
      stripNote={strip?.note ?? null}
      hubGames={hubSnap?.games ?? []}
      articles={articles}
      news={hubSnap?.news ?? []}
      leaders={hubSnap?.leaders ?? null}
      farm={hubSnap?.farm ?? { aaa: [], aa: [], pitches: [] }}
      keyDates={hubSnap?.key_dates ?? []}
      shapeSpotlight={hubSnap?.featured?.shapeSpotlight ?? null}
      pitcherPreview={pitcherPreview}
      pitcherZoneGridSlot={pitcherZoneGridSlot}
      sequencePreview={sequencePreview}
      batterPreview={batterPreview}
    />
  )
}
