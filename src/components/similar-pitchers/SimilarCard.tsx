// src/components/similar-pitchers/SimilarCard.tsx
//
// The Similar pitchers card as a picture for X: one pitcher and his five nearest comps. Plain data in, a fixed 1080 x 1350 pixel card out (overflow hidden so it exports at exactly that size), the same look as the graphics
// studio: cream paper, Red Hat Display only via the CSS variable, the x9Lab wordmark, one orange accent, and the fixed footer and handle (src/lib/graphics/constants.ts) that nothing can edit away.
// Headshots arrive as data URIs (`images`, fetched through /api/image-proxy) so the export never hits a cross-origin block; a missing one is left out, never replaced. Describes pitches already thrown; nothing looks forward.

import { FOOTER_TEXT, GT, HANDLE, SIZES, X9_MARK_URL } from '@/lib/graphics/constants'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import MovementMap, { type MapComp } from './MovementMap'
import { LEVEL_LABEL, type Level } from '@/lib/milb-shape/levels'
import type { CompsData, Delivery } from '@/lib/similar-pitchers/types'

export const COMP_COLORS = ['#FF5722', '#2F6DB5', '#1D9E75', '#7A4FB0', '#8A8275']
const SANS = 'var(--font-redhat), system-ui, sans-serif'
const close = (g: number) => Math.round(100 * Math.exp(-g / 1.2))
const f1 = (v: number | null | undefined, d = 1) => (v == null ? '—' : v.toFixed(d))
const sg = (v: number | null | undefined) => (v == null ? '—' : `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`)

/** his delivery as labelled tiles; a measure the level does not track (null) is left out, never shown as zero */
export function deliveryTiles(d: Delivery): [string, string][] {
  const out: [string, string][] = []
  if (d.arm != null) out.push(['Arm angle', `${d.arm.toFixed(0)}°`])
  if (d.relz != null) out.push(['Release height', `${d.relz.toFixed(1)} ft`])
  if (d.relx != null) out.push(['Release side', `${Math.abs(d.relx).toFixed(1)} ft`])
  if (d.ext != null) out.push(['Extension', `${d.ext.toFixed(1)} ft`])
  return out
}

export function Bars({ g, w = 150, inline = false }: { g: { delivery: number; shape: number; location: number; mix: number }; w?: number; inline?: boolean }) {
  const items: [string, number][] = [['Delivery', g.delivery], ['Shape', g.shape], ['Location', g.location], ['Mix', g.mix]]
  return (
    <div style={inline ? { display: 'flex', gap: 14, flexWrap: 'wrap' } : { display: 'grid', gap: 3 }}>
      {items.map(([l, v]) => (
        <div key={l} style={{ display: 'grid', gridTemplateColumns: inline ? 'auto auto' : '66px 1fr', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 800, color: GT.muted, letterSpacing: '.04em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
          <span>{l}</span><div style={{ height: 7, width: w, background: '#E7E2D8', borderRadius: 4 }}><div style={{ width: `${close(v)}%`, height: '100%', background: GT.ink, borderRadius: 4 }} /></div>
        </div>
      ))}
    </div>
  )
}

export default function SimilarCard({ data, images, count = 5 }: { data: CompsData; images: Record<number, string>; count?: number }) {
  const { w, h } = SIZES.portrait
  const t = data.target, comps = data.comps.slice(0, count)
  const best = comps[0]
  const mapComps: MapComp[] = comps.map((c, i) => ({ color: COMP_COLORS[i % COMP_COLORS.length], label: c.name ?? '—', emphasis: i === 0, pitches: c.lines.filter(l => l.theirs && l.theirs.hb != null && l.theirs.ivb != null).map(l => ({ type: l.type, hb: l.theirs!.hb as number, ivb: l.theirs!.ivb as number })) }))
  const tp = t.pitches.filter(p => p.hb != null && p.ivb != null).map(p => ({ type: p.type, hb: p.hb as number, ivb: p.ivb as number, usage: p.usage ?? undefined }))
  const last = (t.name ?? 'He').split(' ').slice(-1)[0]
  return (
    <div style={{ width: w, height: h, overflow: 'hidden', background: GT.paper, color: GT.ink, fontFamily: SANS, padding: '44px 48px 28px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={X9_MARK_URL} alt="x9Lab" style={{ height: 44, width: 'auto' }} />
        <div style={{ fontSize: 15, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: GT.muted }}>Pitcher comps · {data.partial ? `${LEVEL_LABEL[data.level as Level] ?? data.level} ` : ''}{data.season}</div>
      </div>
      <div style={{ display: 'flex', gap: 22, alignItems: 'center', margin: '22px 0 6px' }}>
        {images[t.id] && /* eslint-disable-next-line @next/next/no-img-element */ <img src={images[t.id]} alt="" width={104} height={104} style={{ borderRadius: 10, objectFit: 'cover', background: GT.panel }} />}
        <div>
          <div style={{ fontSize: data.partial ? 50 : 58, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.04 }}>{data.partial ? `Which MLB pitchers throw like ${last}?` : `Who throws like ${last}?`}</div>
          <div style={{ fontSize: 22, color: GT.muted, marginTop: 6 }}>{t.name} · {t.hand === 'L' ? 'LHP' : 'RHP'} · {t.team ?? ''}{data.partial ? ` · ${LEVEL_LABEL[data.level as Level] ?? data.level}` : ''} · {t.nPitches.toLocaleString('en-US')} pitches</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, margin: '10px 0 14px', flexWrap: 'wrap' }}>
        {deliveryTiles(t.delivery).map(([k, v]) => (
          <div key={k} style={{ background: GT.panel, borderRadius: 10, padding: '8px 16px' }}><div style={{ fontSize: 24, fontWeight: 800 }}>{v}</div><div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: GT.muted }}>{k}</div></div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '500px 1fr', gap: 24, alignItems: 'start' }}>
        <div>
          <MovementMap target={tp} comps={mapComps} px={500} label={`${t.name}'s pitches and his comps' matching pitches on a ride and run map`} />
          <div style={{ fontSize: 12, color: GT.muted, marginTop: 4, lineHeight: 1.35 }}>Filled: his pitches, sized by how often he throws them. Rings: each comp’s same pitch.</div>
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          {comps.map((c, i) => (
            <div key={c.id} style={{ display: 'grid', gridTemplateColumns: '30px 56px 1fr auto', gap: 12, alignItems: 'center', background: '#fff', border: `1px solid ${GT.hair}`, borderLeft: `6px solid ${COMP_COLORS[i % COMP_COLORS.length]}`, borderRadius: 10, padding: '8px 12px' }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: GT.muted }}>{c.rank}</div>
              {images[c.id] ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={images[c.id]} alt="" width={56} height={56} style={{ borderRadius: 8, objectFit: 'cover', background: GT.panel }} /> : <div style={{ width: 56, height: 56, borderRadius: 8, background: GT.panel }} />}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</div>
                <div style={{ fontSize: 13, color: GT.muted, marginBottom: 4 }}>{c.team ?? ''} · arm angle {f1(c.delivery.arm, 0)}°</div>
                <Bars g={c.groups} w={96} />
              </div>
              <div style={{ textAlign: 'right' }}><div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1, color: i === 0 ? '#B83A0E' : GT.ink }}>{Math.round(c.score)}</div><div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', color: GT.muted }}>SIMILARITY</div></div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ marginTop: 16, background: '#fff', border: `1px solid ${GT.hair}`, borderRadius: 10, padding: '12px 16px' }}>
        <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: '#B83A0E', marginBottom: 6 }}>Pitch by pitch: who throws each one like him</div>
        <div style={{ display: 'grid', gap: 0 }}>
          {t.pitches.slice(0, 5).map(p => {
            const c = p.grid?.comps[0]
            return (
              <div key={p.type} style={{ display: 'grid', gridTemplateColumns: '150px 190px 1fr', gap: 12, alignItems: 'center', padding: '7px 0', borderTop: `1px solid ${GT.hair}` }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 18, fontWeight: 800 }}><i style={{ width: 13, height: 13, borderRadius: 7, background: pitchColor(p.type), display: 'inline-block', border: `1.5px solid ${GT.ink}` }} />{pitchLabel(p.type)}</div>
                <div style={{ fontSize: 14, color: GT.muted, lineHeight: 1.25 }}><b style={{ color: GT.ink }}>{f1(p.velo)} mph</b><br />ride {sg(p.ivb)} · run {sg(p.hb)} in</div>
                {c ? (
                  <div style={{ fontSize: 14, lineHeight: 1.25 }}>
                    <div style={{ fontSize: 18, fontWeight: 800 }}>Most like {c.name} <span style={{ color: GT.muted, fontWeight: 600, fontSize: 14 }}>{c.team ?? ''}</span> <span style={{ color: '#B83A0E' }}>{Math.round(c.score)}</span></div>
                    <div style={{ color: GT.muted }}>{f1(c.card.velo)} mph · ride {sg(c.card.ivb)} · run {sg(c.card.hb)}{p.grid && p.grid.comps.length > 1 ? ` · also ${p.grid.comps.slice(1, 3).map(x => x.name?.split(' ').slice(-1)[0]).join(', ')}` : ''}</div>
                  </div>
                ) : <div style={{ fontSize: 15, color: GT.muted }}>No pitcher is inside tolerance on every measure</div>}
              </div>
            )
          })}
        </div>
      </div>
      <div style={{ marginTop: 'auto', paddingTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20 }}>
        <div style={{ fontSize: 12, color: GT.muted, lineHeight: 1.4, maxWidth: 760 }}>{data.partial ? 'MLB pitchers of the same hand with 500+ pitches, compared on arm angle, how often each pitch is thrown, and each pitch’s speed, ride, run and zone rate. This level does not track release point, extension, spin or where the pitch crosses the plate, so they are left out.' : 'Same-hand pitchers with 500+ pitches, compared on arm angle, release point, extension, how often each pitch is thrown, and each pitch’s speed, shape, spin and where it crosses the plate.'} Each pitch is compared only with the same pitch type from same-hand pitchers (150+ thrown), and the closest is shown. Whiffs and results are not counted. Similarity is a ranking aid, not a percentage. {FOOTER_TEXT}</div>
        <div style={{ fontSize: 17, fontWeight: 800, color: GT.ink }}>{HANDLE}</div>
      </div>
    </div>
  )
}
