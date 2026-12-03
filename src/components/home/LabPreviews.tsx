// src/components/home/LabPreviews.tsx
//
// Small, real copies of the labs for the homepages. Each card is one stored row for one player the page already
// loaded (the strikeout leader, or the home-run leader): a face, one number, the sample, and the same picture the
// lab draws. A missing row leaves the card out. Nothing here is drawn when the table is empty.
//
// Reads, and only these, each for that one player:
//   getPitcherHotZones(id, year)   pitcher_hot_zones
//   getSeqDetail(id, year)         pitcher_pitch_sequencing + pitcher_count_tendency
//   getBatterHotZones(id)          batter_hot_zones, for the calendar year that table is written with
// The homepage stacks the zone card and the still 0-0 mix in the column beside the account.
// Not called from here: getSeqBoard, getSeqEvents, getPitcherShape, getPitchViewMonths, leagueSpin,
// getShapeLabData, Savant CSVs, the finder API.

import type { ReactNode } from 'react'
import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import ZoneGrid from '@/components/pitching-lab/ZoneGrid'
import SmallSample from '@/components/data/SmallSample'
import XMark from '@/components/XMark'
import { getBatterHotZones, getPitcherHotZones, ZONE_LABELS, colorForBatterMetric, type ZoneCell } from '@/lib/hot-zones'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { labPath } from '@/lib/player-slug'
import { getSeqDetail } from '@/lib/sequencing-lab/data'
import LatestArticles from '@/components/home/LatestArticles'

const INK = '#1A1A1A'
const MUTED = '#5b5347'
const LINE = '#e7e2d8'
const ORANGE = '#FF5722'
const SMALL_N = 30
const CORE = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

export type PreviewPlayer = { id: number; name: string; team: string }

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}
const cap = (s: string) => (s ? s.slice(0, 1).toUpperCase() + s.slice(1) : s)
const teamOf = (team: string) => {
  const t = team.trim()
  return t && t !== '—' && t !== '-' ? t : null
}
const fmtXw = (n: number) => {
  const s = n.toFixed(3)
  return s.startsWith('0') ? s.slice(1) : s
}
const commas = (n: number) => n.toLocaleString('en-US')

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

function Card({ kicker, title, href, cta, children }: { kicker: string; title: string; href: string; cta: string; children: ReactNode }) {
  return (
    <article style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, overflow: 'hidden', minWidth: 0 }}>
      <div aria-hidden="true" style={{ height: 5, background: ORANGE }} />
      <div style={{ padding: '14px 16px 16px', display: 'grid', gap: 10 }}>
        <div>
          <p style={{ margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: ORANGE }}>{kicker}</p>
          <h3 style={{ margin: '2px 0 0', fontSize: 22, fontWeight: 800, letterSpacing: '-0.01em' }}>
            <Link href={href} style={{ color: INK, textDecoration: 'none' }}>{title}</Link>
          </h3>
        </div>
        {children}
        <Link href={href} style={{ fontWeight: 800, fontSize: 14, color: INK, textDecoration: 'underline', textUnderlineOffset: 3 }}>
          {cta} <span style={{ color: ORANGE }}>→</span>
        </Link>
      </div>
    </article>
  )
}

function Face({ id, name, team, href }: { id: number; name: string; team: string | null; href: string }) {
  return (
    <Link href={href} style={{ display: 'flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none', minWidth: 0 }}>
      <Headshot id={id} name={name} size={48} />
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontWeight: 800, fontSize: 16 }}>{name}</span>
        {team && <span style={{ display: 'block', fontSize: 13, color: MUTED }}>{team}</span>}
      </span>
    </Link>
  )
}

function goToSpot(zones: Record<string, ZoneCell>, label: string | null): { name: string; usage: number | null } | null {
  const named = label ? Object.entries(ZONE_LABELS).find(([, v]) => v === label)?.[0] : undefined
  const key = named ?? CORE.slice().sort((a, b) => (num(zones[b]?.usage_pct) ?? -1) - (num(zones[a]?.usage_pct) ?? -1))[0]
  const name = (key && ZONE_LABELS[key]) || label
  if (!name) return null
  return { name, usage: key ? num(zones[key]?.usage_pct) : null }
}

function PitcherZoneCard({ player, year, zones, total, label }: { player: PreviewPlayer; year: number; zones: Record<string, ZoneCell>; total: number; label: string | null }) {
  const spot = goToSpot(zones, label)
  if (!spot) return null
  const href = labPath('pitching', player.id, player.name)
  const team = teamOf(player.team)
  return (
    <Card kicker={`${year} · Pitching Lab`} title="Where he throws" href={href} cta="Open the Pitching Lab">
      <div className="lp-split">
        <div style={{ minWidth: 0, display: 'grid', gap: 8, alignContent: 'start' }}>
          <Face id={player.id} name={player.name} team={team} href={href} />
          <div>
            <div style={{ fontSize: 44, fontWeight: 800, lineHeight: 0.95, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
              {spot.usage != null ? `${spot.usage.toFixed(1)}%` : cap(spot.name)}
            </div>
            <p style={{ margin: '6px 0 0', fontSize: 15, fontWeight: 700, lineHeight: 1.35 }}>
              {spot.usage != null ? `${cap(spot.name)}. His most-used spot inside the strike zone, as a share of every pitch.` : 'Inside the strike zone, this is the spot he uses most.'}
            </p>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: MUTED, fontVariantNumeric: 'tabular-nums' }}>{commas(total)} pitches</p>
          </div>
        </div>
        <Link href={href} aria-label={`${player.name} pitch usage by zone, catcher's view`} style={{ justifySelf: 'center' }}>
          <ZoneGrid zones={zones} metric="usage_pct" view="catcher" size={44} minSample={SMALL_N} />
        </Link>
      </div>
      <p style={{ margin: 0, fontSize: 13, color: MUTED, lineHeight: 1.4 }}>
        Catcher&apos;s view. Darker orange is a spot he uses more. A faded square is under {SMALL_N} pitches. The name above is his most-used spot inside the zone. The squares around it are chase pitches.
      </p>
    </Card>
  )
}

type MixPitch = { code: string; name: string; pct: number; n: number }

function FirstPitchCard({ player, year, pitches }: { player: PreviewPlayer; year: number; pitches: MixPitch[] }) {
  const raw = pitches.filter(p => p.pct > 0 && p.n > 0)
  const sumPct = raw.reduce((s, p) => s + p.pct, 0)
  // Stored shares are 0–100. A sum near 1 means the row was saved as a fraction.
  const scale = sumPct > 0 && sumPct <= 1.5 ? 100 : 1
  const shown = raw.map(p => ({ ...p, pct: p.pct * scale })).sort((a, b) => b.pct - a.pct)
  const total = shown.reduce((s, p) => s + p.n, 0)
  const top = shown[0]
  if (!top || total <= 0) return null
  const named = shown.filter(p => p.pct >= 5)
  const href = `/mlb/lab/sequencing?pitcher=${player.id}`
  const team = teamOf(player.team)
  return (
    <Card kicker={`${year} · Sequencing Lab`} title="What he throws first" href={href} cta="Open the Sequencing Lab">
      <div className="lp-split">
        <div style={{ minWidth: 0, display: 'grid', gap: 8, alignContent: 'start' }}>
          <Face id={player.id} name={player.name} team={team} href={href} />
          <div>
            <div style={{ fontSize: 44, fontWeight: 800, lineHeight: 0.95, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>{top.pct.toFixed(1)}%</div>
            <p style={{ margin: '6px 0 0', fontSize: 15, fontWeight: 700, lineHeight: 1.35 }}>{pitchLabel(top.code)} on 0-0.</p>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: MUTED, fontVariantNumeric: 'tabular-nums' }}>
              {commas(total)} pitches on 0-0{total < SMALL_N ? <> · <SmallSample n={total} /></> : null}
            </p>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div aria-hidden="true" style={{ display: 'flex', height: 18, overflow: 'hidden', background: '#efeae0' }}>
            {shown.map(p => <span key={p.code} style={{ width: `${p.pct}%`, background: pitchColor(p.code) }} />)}
          </div>
          <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
            {named.map(p => (
              <li key={p.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
                <span aria-hidden="true" style={{ width: 10, height: 10, background: pitchColor(p.code), display: 'inline-block' }} />
                {p.code} {pitchLabel(p.code)} <span style={{ fontVariantNumeric: 'tabular-nums', color: MUTED, fontWeight: 600 }}>{p.pct.toFixed(0)}%</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p style={{ margin: 0, fontSize: 13, color: MUTED, lineHeight: 1.4 }}>The bar is the mix on 0-0. The colour is the pitch, and the name is written beside it.</p>
    </Card>
  )
}

/** Strikeout leader: zone card and the still 0-0 mix, stacked in the column beside the account. */
async function loadHomeLabs(pitcher: PreviewPlayer | null, year: number): Promise<ReactNode> {
  if (!pitcher || pitcher.id <= 0) return null
  const [zonesR, seqR] = await Promise.allSettled([
    getPitcherHotZones(pitcher.id, year),
    getSeqDetail(pitcher.id, year),
  ])
  const fail = (name: string, r: PromiseSettledResult<unknown>) => {
    if (r.status === 'rejected') console.error(`[HomeLabPreviews] ${name}:`, r.reason instanceof Error ? r.reason.message : r.reason)
  }
  fail('zones', zonesR)
  fail('sequence', seqR)
  const zonesRow = zonesR.status === 'fulfilled' ? zonesR.value : {}
  const seq = seqR.status === 'fulfilled' ? seqR.value : null

  const all = zonesRow.all
  const zones = coerceZones(all?.zones)
  const total = num(all?.total_pitches) ?? 0
  const zoneCard = all && total > 0 && Object.keys(zones).length > 0
    ? <PitcherZoneCard player={pitcher} year={year} zones={zones} total={total} label={all.go_to_zone_label} />
    : null

  const rawMix = (seq?.counts.all['0-0'] ?? []).flatMap(p => {
    const pct = num(p.pct)
    const n = num(p.n)
    if (pct == null || n == null || !p.code) return []
    return [{ code: p.code, name: p.name || pitchLabel(p.code), pct, n }]
  })
  const sequence = rawMix.length > 0 ? <FirstPitchCard player={pitcher} year={year} pitches={rawMix} /> : null
  if (!zoneCard && !sequence) return null

  return (
    <section aria-label="Lab previews" style={{ margin: 0 }}>
      <style>{`
        .lp-stack{display:grid;gap:12px}
        .lp-split{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(220px,0.9fr);gap:16px 22px;align-items:center}
        @media (max-width:720px){.lp-split{grid-template-columns:minmax(0,1fr)}}
      `}</style>
      <p style={{ margin: '4px 0 6px', fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: ORANGE }}>The labs</p>
      <h2 style={{ margin: '0 0 4px', fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ color: ORANGE, display: 'inline-flex' }}><XMark /></span>
        See the tool on a real pitcher
      </h2>
      <p style={{ margin: '0 0 12px', fontSize: 15, color: MUTED, maxWidth: 640 }}>
        {pitcher.name} leads the league in strikeouts. The pictures are his, from the labs. The sample sits next to the number.
      </p>
      <div className="lp-stack">
        {zoneCard}
        {sequence}
      </div>
    </section>
  )
}

function hotSpot(zones: Record<string, ZoneCell>, label: string | null): { key: string; name: string; xw: number | null } | null {
  const named = label ? Object.entries(ZONE_LABELS).find(([, v]) => v === label)?.[0] : undefined
  const ranked = CORE.slice().sort((a, b) => (num(zones[b]?.xwoba) ?? -1) - (num(zones[a]?.xwoba) ?? -1))
  const key = named ?? ranked.find(k => (num(zones[k]?.pitches) ?? 0) >= SMALL_N)
  if (!key) return null
  const name = ZONE_LABELS[key] || label
  if (!name) return null
  return { key, name, xw: num(zones[key]?.xwoba) }
}

/**
 * Homepage lead. The zone picture and the still 0-0 mix sit beside the account panel.
 * The story follows them. When neither lab row exists, the story takes the top spot
 * so the column is not a hole.
 */
export async function HomeLead({ pitcher, year }: { pitcher: PreviewPlayer | null; year: number }) {
  const intro = await loadHomeLabs(pitcher, year)
  return (
    <>
      {intro && <div className="hm-preview">{intro}</div>}
      <div className={intro ? 'hm-story' : 'hm-story hm-story-up'}>
        <LatestArticles layout="board" part="lead" />
      </div>
    </>
  )
}

/** Home-run leader: his 3×3 hot zone. Null when that hitter has no stored row. */
export async function BatterLabPreview({ batter, year }: { batter: PreviewPlayer | null; year: number }) {
  if (!batter || batter.id <= 0) return null
  // getBatterHotZones reads the calendar year the weekly job writes. A label from another year would pair the wrong row.
  if (year !== new Date().getFullYear()) return null
  let rows: Awaited<ReturnType<typeof getBatterHotZones>> = {}
  try {
    rows = await getBatterHotZones(batter.id)
  } catch (e) {
    console.error('[BatterLabPreview] failed:', e instanceof Error ? e.message : e)
    return null
  }
  const all = rows.all
  const zones = coerceZones(all?.zones)
  const pa = num(all?.total_pa) ?? 0
  const spot = all ? hotSpot(zones, all.hot_zone_label) : null
  if (!all || pa <= 0 || !spot) return null
  const href = labPath('batting', batter.id, batter.name)
  const team = teamOf(batter.team)
  return (
    <section aria-label="Batting lab preview" style={{ margin: '18px 0 8px' }}>
      <style>{`
        .lp-split{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(220px,0.9fr);gap:16px 22px;align-items:center}
        .lp-z9{display:grid;grid-template-columns:repeat(3,46px);gap:4px}
        .lp-z9 span{width:46px;height:46px;border-radius:4px;display:block}
        @media (max-width:720px){.lp-split{grid-template-columns:minmax(0,1fr)}}
      `}</style>
      <Card kicker={`${year} · Batting Lab`} title="Where he does damage" href={href} cta="Open the Batting Lab">
        <div className="lp-split">
          <div style={{ minWidth: 0, display: 'grid', gap: 8, alignContent: 'start' }}>
            <Face id={batter.id} name={batter.name} team={team} href={href} />
            <div>
              <div style={{ fontSize: 44, fontWeight: 800, lineHeight: 0.95, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
                {spot.xw != null ? fmtXw(spot.xw) : cap(spot.name)}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 15, fontWeight: 700, lineHeight: 1.35 }}>
                {spot.xw != null ? `xwOBA in the ${spot.name}.` : `His hot zone is the ${spot.name}.`}
              </p>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: MUTED }}>{batter.name} leads the league in home runs.</p>
              <p style={{ margin: '2px 0 0', fontSize: 13, color: MUTED, fontVariantNumeric: 'tabular-nums' }}>{commas(pa)} plate appearances</p>
            </div>
          </div>
          <div>
            <Link href={href} aria-label={`${batter.name} xwOBA by zone, catcher's view`} style={{ display: 'inline-block' }}>
              <div className="lp-z9" aria-hidden="true">
                {CORE.map(z => {
                  const pitches = num(zones[z]?.pitches) ?? 0
                  const xw = num(zones[z]?.xwoba)
                  const show = pitches >= SMALL_N && xw != null
                  // An empty square is not the same colour as "near average". Average uses the lab's pale square.
                  return <span key={z} className={show ? colorForBatterMetric(xw, 'xwoba') : undefined} style={show ? undefined : { background: '#FAF8F3', boxShadow: 'inset 0 0 0 1px #e7e2d8' }} />
                })}
              </div>
            </Link>
            <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'flex', flexWrap: 'wrap', gap: '4px 10px' }}>
              <li style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: MUTED }}>
                <span aria-hidden="true" className="bg-blue-300" style={{ width: 10, height: 10, display: 'inline-block' }} /> Lower xwOBA
              </li>
              <li style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: MUTED }}>
                <span aria-hidden="true" className="bg-stone-200" style={{ width: 10, height: 10, display: 'inline-block' }} /> Near average
              </li>
              <li style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: MUTED }}>
                <span aria-hidden="true" className="bg-red-500" style={{ width: 10, height: 10, display: 'inline-block' }} /> Higher xwOBA
              </li>
            </ul>
          </div>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: MUTED, lineHeight: 1.4 }}>
          The nine squares are the strike zone, from the catcher&apos;s view. Blue is a lower xwOBA, red is higher, and a pale square is near average. An empty square is under {SMALL_N} pitches.
        </p>
      </Card>
    </section>
  )
}
