// src/components/similar-pitchers/SimilarPitchCard.tsx
//
// One pitch as a picture for X: "Rodón's slider is like..." with his pitch and the five pitchers whose SAME pitch is nearest it (inside the speed, ride and run window). Plain data in, a fixed 1080 x 1350 pixel card out
// (overflow hidden so it exports at exactly that size), the same look as the other cards: cream paper, Red Hat Display via the CSS variable, the x9Lab wordmark, one orange accent and the fixed footer and handle.
// Headshots arrive as data URIs (`images`); a missing one is left out, never replaced. Describes pitches already thrown; nothing looks forward.

import { FOOTER_TEXT, GT, HANDLE, SIZES, X9_MARK_URL } from '@/lib/graphics/constants'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import MovementMap, { type MapComp } from './MovementMap'
import { COMP_COLORS } from './SimilarCard'
import { LEVEL_LABEL, type Level } from '@/lib/milb-shape/levels'
import { COMPONENT_ORDER, COMPONENTS, inside, insideCount, matchKeys } from '@/lib/similar-pitchers/grid'
import type { CompsData, GridComp, TargetPitch } from '@/lib/similar-pitchers/types'

const SANS = 'var(--font-redhat), system-ui, sans-serif'
const f1 = (v: number | null | undefined, d = 1) => (v == null ? '—' : v.toFixed(d))
const sg = (v: number | null | undefined) => (v == null ? '—' : `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`)
const pc = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v * 100)}%`)

/** `comps` are the pitchers shown on the page at slider setting `mult` (the card says so); the strip beside each is the 12 measures, green when inside tolerance */
export default function SimilarPitchCard({ data, pitch, comps: shown, mult, images }: { data: CompsData; pitch: TargetPitch; comps: GridComp[]; mult: number; images: Record<number, string> }) {
  const { w, h } = SIZES.portrait
  const t = data.target
  const comps = shown.slice(0, 5)
  const g = pitch.grid
  const last = (t.name ?? 'He').split(' ').slice(-1)[0]
  const name = pitchLabel(pitch.type).toLowerCase()
  const mapComps: MapComp[] = comps.map((c, i) => ({ color: COMP_COLORS[i % COMP_COLORS.length], label: c.name ?? '—', emphasis: i === 0, pitches: c.card.hb != null && c.card.ivb != null ? [{ type: pitch.type, hb: c.card.hb, ivb: c.card.ivb }] : [] }))
  const tiles: [string, string][] = ([['Speed', `${f1(pitch.velo)} mph`], ['Ride', `${sg(pitch.ivb)} in`], ['Run', `${sg(pitch.hb)} in`], ['Spin', pitch.spin == null ? '' : `${f1(pitch.spin, 0)} rpm`], ['Arm angle', pitch.arm == null ? '' : `${f1(pitch.arm, 0)}°`], ['Thrown', pc(pitch.usage)]] as [string, string][]).filter(([, v]) => v !== '')
  const th: React.CSSProperties = { textAlign: 'right', fontSize: 11, letterSpacing: '.1em', textTransform: 'uppercase', color: GT.muted, padding: '3px 8px', fontWeight: 800 }
  const td: React.CSSProperties = { textAlign: 'right', padding: '6px 8px', fontSize: 15, borderTop: `1px solid ${GT.hair}` }
  return (
    <div style={{ width: w, height: h, overflow: 'hidden', background: GT.paper, color: GT.ink, fontFamily: SANS, padding: '44px 48px 28px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={X9_MARK_URL} alt="x9Lab" style={{ height: 44, width: 'auto' }} />
        <div style={{ fontSize: 15, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: GT.muted }}>Pitch comps · {data.partial ? `${LEVEL_LABEL[data.level as Level] ?? data.level} ` : ''}{data.season}</div>
      </div>
      <div style={{ display: 'flex', gap: 22, alignItems: 'center', margin: '22px 0 6px' }}>
        {images[t.id] && /* eslint-disable-next-line @next/next/no-img-element */ <img src={images[t.id]} alt="" width={104} height={104} style={{ borderRadius: 10, objectFit: 'cover', background: GT.panel }} />}
        <div>
          <div style={{ fontSize: 54, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.03 }}>{last}’s <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}><i style={{ width: 30, height: 30, borderRadius: 15, background: pitchColor(pitch.type), border: `3px solid ${GT.ink}`, display: 'inline-block' }} />{name}</span> is like…</div>
          <div style={{ fontSize: 22, color: GT.muted, marginTop: 6 }}>{t.name} · {t.hand === 'L' ? 'LHP' : 'RHP'} · {t.team ?? ''} · {pitch.n.toLocaleString('en-US')} {name}s thrown</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, margin: '10px 0 14px', flexWrap: 'wrap' }}>
        {tiles.map(([k, v]) => <div key={k} style={{ background: GT.panel, borderRadius: 10, padding: '8px 16px' }}><div style={{ fontSize: 24, fontWeight: 800 }}>{v}</div><div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: GT.muted }}>{k}</div></div>)}
      </div>
      {comps.length === 0 ? (
        <div style={{ background: '#fff', border: `1px solid ${GT.hair}`, borderRadius: 10, padding: '30px 24px', fontSize: 24, color: GT.muted, lineHeight: 1.4 }}>No pitcher throws a {name} inside the tolerance on every measure at this setting, so there is no close match to show. Nothing is stretched to find one.</div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '500px 1fr', gap: 24, alignItems: 'start' }}>
            <div>
              <MovementMap target={[{ type: pitch.type, hb: pitch.hb as number, ivb: pitch.ivb as number, usage: pitch.usage ?? undefined }]} comps={mapComps} px={500} minRange={8} label={`His ${name} and the same pitch of his nearest comps on a ride and run map`} />
              <div style={{ fontSize: 12, color: GT.muted, marginTop: 4, lineHeight: 1.35 }}>Filled: his {name}. Rings: each comp’s, in the colour of its row. Ride up, run toward the arm side, in inches; zoomed in.</div>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {comps.map((c, i) => (
                <div key={c.id} style={{ display: 'grid', gridTemplateColumns: '28px 56px 1fr auto', gap: 12, alignItems: 'center', background: '#fff', border: `1px solid ${GT.hair}`, borderLeft: `6px solid ${COMP_COLORS[i % COMP_COLORS.length]}`, borderRadius: 10, padding: '8px 12px' }}>
                  <div style={{ fontSize: 22, fontWeight: 800, color: GT.muted }}>{i + 1}</div>
                  {images[c.id] ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={images[c.id]} alt="" width={56} height={56} style={{ borderRadius: 8, objectFit: 'cover', background: GT.panel }} /> : <div style={{ width: 56, height: 56, borderRadius: 8, background: GT.panel }} />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</div>
                    <div style={{ fontSize: 13.5, color: GT.muted, lineHeight: 1.3 }}>{c.team ?? ''} · {f1(c.card.velo)} mph · ride {sg(c.card.ivb)} · run {sg(c.card.hb)} in</div>
                    {g && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12,1fr)', gap: 3, marginTop: 5, width: 230 }}>{COMPONENT_ORDER.map(k => { const r = g.avail.includes(k) ? inside(pitch, c.card, k, g.tol, mult) : null; return <i key={k} title={COMPONENTS[k].label} style={{ height: 10, borderRadius: 2, background: r == null ? '#E7E2D8' : r ? '#1D9E75' : '#D6D2C8', display: 'block' }} /> })}</div>}
                  </div>
                  <div style={{ textAlign: 'right' }}><div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1, color: i === 0 ? '#B83A0E' : GT.ink }}>{g ? `${insideCount(pitch, c.card, g, mult).n}/${matchKeys(g).length}` : Math.round(c.score)}</div><div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', color: GT.muted }}>MEASURES</div></div>
                </div>
              ))}
            </div>
          </div>
          <div style={{ marginTop: 16, background: '#fff', border: `1px solid ${GT.hair}`, borderRadius: 10, padding: '10px 14px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={{ ...th, textAlign: 'left' }}>Pitcher</th>{['Speed', 'Ride', 'Run', 'Spin', 'Arm angle', 'Release', 'Height'].map(x => <th key={x} style={th}>{x}</th>)}</tr></thead>
              <tbody>
                <tr style={{ background: GT.panel }}><td style={{ ...td, textAlign: 'left', fontWeight: 800 }}>{t.name} (his)</td><td style={td}>{f1(pitch.velo)}</td><td style={td}>{sg(pitch.ivb)}</td><td style={td}>{sg(pitch.hb)}</td><td style={td}>{f1(pitch.spin, 0)}</td><td style={td}>{f1(pitch.arm, 0)}°</td><td style={td}>{f1(pitch.relz)} ft</td><td style={td}>{f1(pitch.pz, 1)} ft</td></tr>
                {comps.map((c, i) => <tr key={c.id}><td style={{ ...td, textAlign: 'left', fontWeight: 800 }}><i style={{ width: 11, height: 11, borderRadius: 6, border: `3px solid ${COMP_COLORS[i % COMP_COLORS.length]}`, display: 'inline-block', marginRight: 8 }} />{c.name}</td><td style={td}>{f1(c.card.velo)}</td><td style={td}>{sg(c.card.ivb)}</td><td style={td}>{sg(c.card.hb)}</td><td style={td}>{f1(c.card.spin, 0)}</td><td style={td}>{f1(c.card.arm, 0)}°</td><td style={td}>{f1(c.card.relz)} ft</td><td style={td}>{f1(c.card.pz, 1)} ft</td></tr>)}
              </tbody>
            </table>
          </div>
        </>
      )}
      <div style={{ marginTop: 'auto', paddingTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20 }}>
        <div style={{ fontSize: 12, color: GT.muted, lineHeight: 1.4, maxWidth: 780 }}>{data.partial ? 'MLB pitchers' : 'Same-hand pitchers'} with 150+ of this pitch type, inside tolerance on every measure the level tracks (setting x{mult}: speed ± {f1((g?.tol.velo ?? 1) * mult)} mph, ride and run ± {f1((g?.tol.ivb ?? 2) * mult)} in, arm angle ± {f1((g?.tol.arm ?? 4) * mult, 0)}°, release height ± {f1((g?.tol.relz ?? 0.25) * mult, 2)} ft, and more). Green strips: measures inside. Whiffs and results are not counted. {FOOTER_TEXT}</div>
        <div style={{ fontSize: 17, fontWeight: 800, color: GT.ink }}>{HANDLE}</div>
      </div>
    </div>
  )
}
