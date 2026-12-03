// src/components/similar-pitchers/SimilarTradeCard.tsx
//
// The TRADE-REACTION card. It answers one question a reader has the minute a move happens, above all for a prospect nobody has seen: who does he throw like?
//   1. the answer      his photo, "throws like", his closest MLB comp's photo and name, the similarity, and the three plainest reasons (closest shared measures first)
//   2. also like       his next two comps
//   3. the evidence    his arm drawn at his arm angle over the comp's, where he lets go if the level tracks it, and the two pitch mixes as bars
//   4. pitch by pitch  each of his pitches against the SAME comp's same pitch (one story, one comparison): movement arrows over each other and speed, ride and run side by side
// A minor leaguer is matched only on what his level tracks (arm angle, mix, speed, ride, run, zone rate); the card says so. Header colours: the club chosen on the page (the new club after a trade), else his own MLB club, else ink.
// Fixed 1080 x 1350 (overflow hidden), Red Hat Display via the CSS variable only, the fixed footer and handle. Headshots arrive as data URIs; a missing one is left out. Plain data in, no hooks.
// Describes pitches already thrown; it does not grade the move or look forward.

import { FOOTER_TEXT, GT, HANDLE, SIZES, X9_MARK_URL } from '@/lib/graphics/constants'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { MLB_TEAMS } from '@/lib/teams'
import { LEVEL_LABEL, type Level } from '@/lib/milb-shape/levels'
import { reasons } from '@/lib/similar-pitchers/trade'
import { ArmSlot, BreakArrow, ReleaseView } from './TradeGraphics'
import { MapCanvas } from '@/components/pitch-shape/ShapeExportCard'
import { makeGrid } from '@/components/pitch-shape/heatGrid'
import type { MovementCellsPayload } from '@/lib/pitch-shape/data'
import type { CompsData } from '@/lib/similar-pitchers/types'

const SANS = 'var(--font-redhat), system-ui, sans-serif'
const ALIAS: Record<string, string> = { AZ: 'ARI', ATH: 'OAK', WSH: 'WSN', CWS: 'CHW', KC: 'KCR', SD: 'SDP', SF: 'SFG', TB: 'TBR' }
const lastName = (n: string | null) => (n ?? '').split(' ').slice(-1)[0]
const ORANGE_TEXT = '#B83A0E'
const COMP_BLUE = '#2F6DB5'
const kick: React.CSSProperties = { fontSize: 14, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: ORANGE_TEXT }
const sg = (v: number | null | undefined, d = 1) => (v == null ? '—' : `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}`)

/** a club's colours by abbreviation; an unknown one (a minor-league club) falls back to the house ink, never a guess */
export function teamTheme(abbr: string | null | undefined): { bg: string; fg: string; name: string | null } {
  const a = abbr ?? ''
  const t = MLB_TEAMS.find(x => x.abbrev === a || x.abbrev === ALIAS[a])
  return t ? { bg: t.primary_color, fg: t.text_on_primary, name: t.name } : { bg: GT.ink, fg: '#fff', name: null }
}

function Photo({ id, images, size, ring }: { id: number; images: Record<number, string>; size: number; ring?: string }) {
  return images[id]
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={images[id]} alt="" width={size} height={size} style={{ borderRadius: 14, objectFit: 'cover', background: GT.panel, border: ring ? `5px solid ${ring}` : undefined, flexShrink: 0, display: 'block' }} />
    : <div style={{ width: size, height: size, borderRadius: 14, background: '#E7E2D8', border: ring ? `5px solid ${ring}` : undefined, flexShrink: 0 }} />
}

/** a pitch mix as one bar; each segment is labelled only with what fits in it (full name, else the code, else nothing), so labels never run into each other */
function MixBar({ label, mix, color, width }: { label: string; mix: Record<string, number>; color: string; width: number }) {
  const items = Object.entries(mix).sort((a, b) => b[1] - a[1])
  const total = items.reduce((a, [, v]) => a + v, 0) || 1
  const fits = (text: string, px: number) => text.length * 8.4 + 14 <= px
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 3, color }}>{label}</div>
      <div style={{ display: 'flex', height: 34, borderRadius: 6, overflow: 'hidden', gap: 2, width }}>
        {items.map(([k, v]) => {
          const px = (v / total) * width, pct = `${Math.round(v * 100)}%`
          const text = fits(`${pitchLabel(k)} ${pct}`, px) ? `${pitchLabel(k)} ${pct}` : fits(`${k} ${pct}`, px) ? `${k} ${pct}` : fits(k, px) ? k : ''
          return <div key={k} style={{ flex: v, minWidth: 0, background: pitchColor(k), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13.5, fontWeight: 800, color: ['FS', 'CS', 'SC', 'SI', 'ST'].includes(k) ? GT.ink : '#fff', whiteSpace: 'nowrap', overflow: 'hidden' }}>{text}</div>
        })}
      </div>
    </div>
  )
}

export default function SimilarTradeCard({ data, images, tag, headline, club, maps }: { data: CompsData; images: Record<number, string>; tag: string; headline: string; club?: string | null; /** the MLB league whiff map around each of his pitches (Pitch Shape Lab), by pitch type; a missing one falls back to a movement arrow */ maps?: Record<string, MovementCellsPayload> }) {
  const { w, h } = SIZES.portrait
  const t = data.target
  const best = data.comps[0]
  const also = data.comps.slice(1, 3)
  const theme = teamTheme(club || t.team)
  const level = data.partial ? (LEVEL_LABEL[data.level as Level] ?? data.level) : 'MLB'
  const why = best ? reasons(data, best) : []
  const mine = [...t.pitches].sort((a, b) => (b.usage ?? 0) - (a.usage ?? 0)).slice(0, 4)
  return (
    <div style={{ width: w, height: h, overflow: 'hidden', background: GT.paper, color: GT.ink, fontFamily: SANS, boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
      {/* header */}
      <div style={{ background: theme.bg, color: theme.fg, padding: '18px 44px 16px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ background: '#FDE047', color: GT.ink, fontSize: 16, fontWeight: 800, letterSpacing: '.16em', textTransform: 'uppercase', padding: '4px 11px', borderRadius: 4 }}>{tag}</span>
          <span style={{ background: GT.paper, borderRadius: 6, padding: '3px 9px', display: 'inline-flex' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={X9_MARK_URL} alt="x9Lab" style={{ height: 26, width: 'auto' }} />
          </span>
          {club && theme.name && <span style={{ fontSize: 17, fontWeight: 800, opacity: 0.92 }}>to the {theme.name}</span>}
        </div>
        <div style={{ fontSize: headline.length > 32 ? 48 : 58, fontWeight: 800, letterSpacing: '-.025em', lineHeight: 1.02, marginTop: 10 }}>{headline}</div>
      </div>

      <div style={{ padding: '14px 44px 0', display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0 }}>
        {/* 1. the answer */}
        {best ? (
          <div style={{ background: '#fff', border: `1px solid ${GT.hair}`, borderRadius: 14, padding: '16px 20px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 150px 1fr', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <Photo id={t.id} images={images} size={130} ring="#FF5722" />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.02, letterSpacing: '-.01em' }}>{t.name}</div>
                  <div style={{ fontSize: 16, color: GT.muted, marginTop: 4, lineHeight: 1.3 }}>{t.hand === 'L' ? 'LHP' : 'RHP'} · {level} · {t.team ?? ''}<br />{t.nPitches.toLocaleString('en-US')} pitches, {data.season}</div>
                </div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 15, fontWeight: 800, letterSpacing: '.14em', color: GT.muted }}>THROWS LIKE</div>
                <svg width={150} height={34} viewBox="0 0 150 34" aria-hidden><path d="M 8 17 L 132 17" stroke={GT.ink} strokeWidth={5} strokeLinecap="round" /><path d="M 120 5 L 142 17 L 120 29 Z" fill={GT.ink} /></svg>
                <div style={{ fontSize: 44, fontWeight: 800, lineHeight: 1, color: ORANGE_TEXT }}>{Math.round(best.score)}</div>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', color: GT.muted }}>SIMILARITY / 100</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, justifyContent: 'flex-end', textAlign: 'right' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.02, letterSpacing: '-.01em', color: COMP_BLUE }}>{best.name}</div>
                  <div style={{ fontSize: 16, color: GT.muted, marginTop: 4, lineHeight: 1.3 }}>{t.hand === 'L' ? 'LHP' : 'RHP'} · MLB · {best.team ?? ''}<br />{best.nPitches.toLocaleString('en-US')} pitches, {data.season}</div>
                </div>
                <Photo id={best.id} images={images} size={130} ring={COMP_BLUE} />
              </div>
            </div>
            {why.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                {why.map(r => <span key={r} style={{ background: '#E3F3EC', color: '#0F5B45', fontWeight: 800, fontSize: 17, padding: '6px 12px', borderRadius: 6 }}>✓ {r}</span>)}
              </div>
            )}
          </div>
        ) : <div style={{ fontSize: 22, color: GT.muted }}>No MLB pitcher is close enough to name.</div>}

        {/* 2. also like */}
        {also.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: `auto repeat(${also.length}, 1fr)`, gap: 10, alignItems: 'center' }}>
            <div style={{ ...kick, width: 92 }}>Also throws like</div>
            {also.map(c => (
              <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: `1px solid ${GT.hair}`, borderRadius: 10, padding: '6px 10px' }}>
                <Photo id={c.id} images={images} size={46} />
                <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 19, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</div><div style={{ fontSize: 13.5, color: GT.muted }}>{c.team ?? ''}</div></div>
                <div style={{ fontSize: 26, fontWeight: 800 }}>{Math.round(c.score)}</div>
              </div>
            ))}
          </div>
        )}

        {/* 3. the evidence */}
        {best && (
          <div style={{ display: 'grid', gridTemplateColumns: t.delivery.relx != null ? '240px 270px 1fr' : '260px 1fr', gap: 18, alignItems: 'start' }}>
            <div>
              <div style={{ ...kick, fontSize: 13, marginBottom: 4 }}>Arm angle</div>
              <ArmSlot hand={t.hand} his={t.delivery} comp={{ arm: best.delivery.arm, label: lastName(best.name), color: COMP_BLUE }} w={250} h={190} scale={t.delivery.relx != null ? 0.96 : 1.04} />
            </div>
            {t.delivery.relx != null && (
              <div>
                <div style={{ ...kick, fontSize: 13, marginBottom: 4 }}>Where they let go</div>
                <ReleaseView hand={t.hand} his={t.delivery} comps={[{ ...best.delivery, label: lastName(best.name), color: COMP_BLUE }]} w={330} h={220} scale={0.82} />
              </div>
            )}
            <div>
              <div style={{ ...kick, fontSize: 13, marginBottom: 6 }}>How often each throws each pitch</div>
              <MixBar label={t.name ?? 'Him'} mix={t.mix} color={ORANGE_TEXT} width={t.delivery.relx != null ? 446 : 714} />
              <MixBar label={best.name ?? 'Comp'} mix={best.mix} color={COMP_BLUE} width={t.delivery.relx != null ? 446 : 714} />
            </div>
          </div>
        )}

        {/* 4. pitch by pitch against the same comp */}
        {best && (
          <div>
            <div style={{ ...kick, marginBottom: 6 }}>His pitches against {lastName(best.name)}’s</div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, mine.length)}, 1fr)`, gap: 10 }}>
              {mine.map(p => {
                const l = best.lines.find(x => x.type === p.type)
                const c = l?.theirs ?? null
                const row = (label: string, a: string, b: string) => (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 8, alignItems: 'baseline', borderTop: `1px solid ${GT.hair}`, padding: '3px 0' }}>
                    <span style={{ fontSize: 13, fontWeight: 800, color: GT.muted, textTransform: 'uppercase', letterSpacing: '.06em' }}>{label}</span>
                    <b style={{ fontSize: 19, color: ORANGE_TEXT, fontVariantNumeric: 'tabular-nums' }}>{a}</b>
                    <span style={{ fontSize: 17, color: COMP_BLUE, fontWeight: 700, fontVariantNumeric: 'tabular-nums', minWidth: 46, textAlign: 'right' }}>{b}</span>
                  </div>
                )
                return (
                  <div key={p.type} style={{ background: '#fff', border: `1px solid ${GT.hair}`, borderTop: `7px solid ${pitchColor(p.type)}`, borderRadius: 10, padding: '8px 12px 6px', minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <span style={{ fontSize: 21, fontWeight: 800 }}>{pitchLabel(p.type)}</span>
                      <span style={{ fontSize: 14, fontWeight: 800, color: GT.muted }}>{p.usage != null ? `${Math.round(p.usage * 100)}%` : ''}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'center', margin: '4px 0' }}>
                      {(() => {
                        const pay = maps?.[p.type]
                        if (pay && p.hb != null && p.ivb != null) {
                          const g = makeGrid(pay, 'all')
                          return <MapCanvas px={192} m={{ payload: pay, span: 'all', leagueRate: g.swings > 0 ? g.whiffs / g.swings : 0, points: [], avg: { hb: p.hb, ivb: p.ivb } }} marks={[...(c?.hb != null && c.ivb != null ? [{ hb: c.hb, ivb: c.ivb, color: COMP_BLUE }] : []), { hb: p.hb, ivb: p.ivb, color: '#FF5722' }]} markSize={2.2} />
                        }
                        return <BreakArrow type={p.type} his={p} comp={c ? { hb: c.hb, ivb: c.ivb, label: lastName(best.name), color: COMP_BLUE } : null} w={176} h={176} scale={1} />
                      })()}
                    </div>
                    {c ? (
                      <>
                        {row('Speed', sg(p.velo), sg(c.velo))}
                        {row('Ride', sg(p.ivb), sg(c.ivb))}
                        {row('Run', sg(p.hb), sg(c.hb))}
                      </>
                    ) : (
                      <div style={{ fontSize: 15, color: GT.muted, lineHeight: 1.3, padding: '6px 0' }}>{lastName(best.name)} does not throw one.</div>
                    )}
                    {p.grid?.comps[0] && (
                      <div style={{ borderTop: `2px solid ${GT.ink}`, marginTop: 4, paddingTop: 5, fontSize: 13, lineHeight: 1.25, color: GT.muted }}>
                        Closest single {pitchLabel(p.type).toLowerCase()} in MLB<br /><b style={{ fontSize: 16, color: GT.ink }}>{p.grid.comps[0].name}</b> <span style={{ fontSize: 12.5 }}>{p.grid.comps[0].team ?? ''}</span>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            <div style={{ display: 'flex', gap: 18, fontSize: 13.5, color: GT.muted, marginTop: 6 }}>
              <span><b style={{ color: ORANGE_TEXT }}>Orange ring</b>: {lastName(t.name)}</span><span><b style={{ color: COMP_BLUE }}>Blue ring</b>: {lastName(best.name)}</span>{maps && Object.keys(maps).length ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>Map: MLB pitches of that type, <span style={{ width: 70, height: 8, borderRadius: 4, background: 'linear-gradient(90deg,#5C6B73,#EDE8DC,#D95D39)', display: 'inline-block' }} /> fewer to more whiffs. Up is ride, right is run toward the arm side.</span> : <span>Speed in mph; ride and run in inches. Up is ride, right is toward the arm side.</span>}
            </div>
          </div>
        )}

        <div style={{ marginTop: 'auto', padding: '2px 0 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20 }}>
          <div style={{ fontSize: 11.5, color: GT.muted, lineHeight: 1.35, maxWidth: 820 }}>{data.partial ? `${level} tracks arm angle, pitch mix, speed, ride, run and zone rate, so the match uses those; release point, extension, spin and plate location are not tracked at that level. Compared with every MLB pitcher of the same hand (500+ pitches).` : 'Compared with every pitcher of the same hand (500+ pitches) on arm angle, release point, extension, pitch mix and each pitch’s speed, shape, spin and location.'} Results are not counted. Similarity is a ranking aid, not a percentage. {FOOTER_TEXT}</div>
          <div style={{ fontSize: 17, fontWeight: 800, color: GT.ink }}>{HANDLE}</div>
        </div>
      </div>
    </div>
  )
}
