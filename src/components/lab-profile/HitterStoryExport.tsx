'use client'

// src/components/lab-profile/HitterStoryExport.tsx
//
// Batting Lab Overview Share Graphic studio (opened from "Share him" in ProfileHeader):
//   - Live scaled preview matching the exact exported PNG (4:5 Portrait 1080x1350 for X/IG feed,
//     or 9:16 Story 1080x1920 for IG/TikTok stories).
//   - 100% live numbers from the Overview (Production line, MLB 0-99 percentiles + luck gap,
//     traced HITTER_TRACE Swing Path, SprayPlot, ExitHist, and Pitches He Sees with live RV/100).
//   - Captures via html-to-image toBlob at native 1080px width; supports Download PNG, Copy Image, and mobile Web Share.

import { useEffect, useRef, useState } from 'react'
import { toBlob } from 'html-to-image'
import { C, SANS, headshot, percentileBand, teamLogo } from '@/components/team/ui'
import { HITTER_TRACE } from '@/components/batting-lab/hitterTrace'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import type { Ball, SeasonProfile } from '@/lib/lab-profile/data'
import type { SwingPath } from '@/lib/lab-profile/hitter-overview'
import { METRICS } from '@/lib/lab-profile/metrics'
import { RATE, type Group } from '@/lib/lab-profile/stats'
import { ordinal } from '@/lib/ordinal'
import { ExitHist, SprayPlot } from './SnapCharts'

export type HitterStorySubject = {
  id: number
  name: string
  age: number | null
  bats: 'L' | 'R'
  position: string | null
  teamId: number | null
  teamName: string | null
  teamColor: string | null
  teamText: string | null
}

type Format = 'portrait' | 'story'
const DIMS: Record<Format, { w: number; h: number; label: string; tag: string }> = {
  portrait: { w: 1080, h: 1350, label: '4:5 Post (1080×1350)', tag: 'post' },
  story: { w: 1080, h: 1920, label: '9:16 Story (1080×1920)', tag: 'story' },
}

const FIG_FILL = '#F3EEE6'
const FIG_INK = '#2B2722'
const CREASE_COL = '#B7AEA0'
const PITCH_COL = '#64748B'

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const f3 = (v: number | null | undefined) => (v == null ? '–' : (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0/, ''))
const p0 = (v: number | null | undefined) => (v == null ? '–' : `${Math.round(v * 100)}%`)
const int = (v: number | null | undefined) => (v == null ? '–' : Math.round(v).toLocaleString('en-US'))
const rad = (deg: number) => (deg * Math.PI) / 180

const TILE_KEYS = ['xwoba', 'brl', 'hh', 'batSpeed', 'bbPct', 'chase'] as const

const CSS = `
.hse{font-family:${SANS};font-variant-numeric:tabular-nums;color:${C.ink};display:grid;gap:14px}
.hse-top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:8px}
.hse-top h2{margin:0;font-size:20px;font-weight:800;letter-spacing:-.01em}
.hse-top p{margin:0;font-size:12.5px;color:${C.mute}}
.hse-grid{display:grid;grid-template-columns:minmax(0,370px) minmax(0,1fr);gap:18px;align-items:start}
.hse-frame{background:${C.cream};border:1px solid ${C.lineStrong};border-radius:6px;padding:10px;display:flex;justify-content:center}
.hse-stage{position:relative;width:348px;overflow:hidden;border-radius:4px;border:1px solid ${C.line};background:${C.cream}}
.hse-ctrl{display:grid;gap:12px}
.hse-seg{display:inline-flex;gap:2px;padding:3px;background:${C.sand};border-radius:6px;width:fit-content}
.hse-seg button{min-height:44px;padding:0 12px;border:1px solid transparent;border-radius:5px;background:none;font:inherit;font-size:12.5px;font-weight:700;color:${C.body};cursor:pointer}
.hse-seg button[aria-pressed=true]{background:${C.card};border-color:${C.lineStrong};color:${C.orangeText}}
.hse-acts{display:flex;flex-wrap:wrap;gap:8px}
.hse-btn{min-height:44px;padding:0 16px;border-radius:6px;border:1px solid ${C.lineStrong};background:${C.card};font:inherit;font-size:13px;font-weight:800;color:${C.ink};cursor:pointer}
.hse-btn.pri{background:${C.orange};border-color:${C.orange};color:#FFFFFF}
.hse-btn:disabled{opacity:.55;cursor:default}
.hse-note{margin:0;font-size:12px;color:${C.mute};line-height:1.45}
.hse-status{margin:0;font-size:12.5px;font-weight:700;color:${C.goodText}}
.hse-err{margin:0;font-size:12.5px;font-weight:700;color:${C.badText}}
@media(max-width:780px){.hse-grid{grid-template-columns:minmax(0,1fr)}.hse-stage{width:300px}}
`

export default function HitterStoryExport({
  isPro,
  s,
  seen,
  total,
  balls,
  path,
  rvByPitch,
  through,
  subject,
}: {
  isPro: boolean
  s: SeasonProfile
  seen: Group[]
  total: number
  balls: Ball[]
  path: SwingPath | null
  rvByPitch: Record<string, number | null>
  through: string | null
  subject: HitterStorySubject
}) {
  const [format, setFormat] = useState<Format>('portrait')
  const [busy, setBusy] = useState<'download' | 'copy' | null>(null)
  const [status, setStatus] = useState('')
  const [err, setErr] = useState('')
  const exportRef = useRef<HTMLDivElement>(null)
  const dims = DIMS[format]
  const file = `${slug(subject.name)}-${s.season}-batting-lab-${dims.tag}.png`

  useEffect(() => {
    if (!busy || !isPro) return
    let live = true
    const run = async () => {
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
      if (!live || !exportRef.current) {
        if (live) setBusy(null)
        return
      }
      try {
        const el = exportRef.current
        const body = el.querySelector<HTMLElement>('[data-story-body]')
        const inner = el.querySelector<HTMLElement>('[data-story-fit]')
        if (body && inner) {
          inner.style.transform = ''
          inner.style.width = ''
          const cs = getComputedStyle(body)
          const avail = body.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 2
          const need = inner.scrollHeight
          if (need > avail) {
            const f = avail / need
            inner.style.transformOrigin = 'top left'
            inner.style.transform = `scale(${f})`
            inner.style.width = `${100 / f}%`
          }
        }
        const blob = await toBlob(el, {
          width: dims.w,
          height: dims.h,
          pixelRatio: 1,
          backgroundColor: C.cream,
          cacheBust: true,
        })
        if (!blob) throw new Error('Empty capture')

        if (busy === 'copy') {
          if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
            if (live) setStatus('Copied PNG to clipboard.')
          } else {
            throw new Error('Clipboard image copy is not supported in this browser.')
          }
        } else {
          const f = new File([blob], file, { type: 'image/png' })
          if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [f] }) && /Mobi|Android/i.test(navigator.userAgent)) {
            await navigator.share({ files: [f], title: `${subject.name} · Batting Lab` }).catch(() => {})
          } else {
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = file
            a.click()
            setTimeout(() => URL.revokeObjectURL(url), 5000)
          }
          if (live) setStatus(`Downloaded ${file}`)
        }
      } catch (e) {
        if (live) setErr(e instanceof Error ? e.message : 'Could not render image. Try again.')
      } finally {
        if (live) setBusy(null)
      }
    }
    void run()
    return () => { live = false }
  }, [busy, isPro, dims.w, dims.h, file, subject.name])

  const previewW = 348
  const previewScale = previewW / dims.w
  const previewH = Math.round(dims.h * previewScale)

  return (
    <div className="hse">
      <style>{CSS}</style>
      <div className="hse-top">
        <h2>Share {subject.name}</h2>
        <p>Live snapshot of the Batting Lab Overview (ready for X, Instagram, or TikTok).</p>
      </div>

      {!isPro ? (
        <div style={{ padding: 18, border: `1px solid ${C.line}`, borderRadius: 6, background: C.cream }}>
          <p className="hse-note" style={{ marginBottom: 12 }}>
            Exporting high-resolution 1080px Batting Lab graphics (4:5 post and 9:16 story) is included with Pro.
          </p>
          <a className="hse-btn pri" href="/pricing" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>
            Included with Pro
          </a>
        </div>
      ) : (
        <div className="hse-grid">
          <div className="hse-frame">
            <div className="hse-stage" style={{ height: previewH }}>
              <div style={{ width: dims.w, height: dims.h, transform: `scale(${previewScale})`, transformOrigin: 'top left', pointerEvents: 'none' }}>
                <HitterSnapshotCanvas
                  format={format}
                  s={s}
                  seen={seen}
                  total={total}
                  balls={balls}
                  path={path}
                  rvByPitch={rvByPitch}
                  through={through}
                  subject={subject}
                />
              </div>
            </div>
          </div>

          <div className="hse-ctrl">
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                Format
              </div>
              <div className="hse-seg" role="group" aria-label="Graphic aspect ratio">
                {(['portrait', 'story'] as const).map(k => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={format === k}
                    onClick={() => { setFormat(k); setStatus(''); setErr('') }}
                  >
                    {DIMS[k].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="hse-acts">
              <button
                type="button"
                className="hse-btn pri"
                disabled={busy != null}
                onClick={() => { setErr(''); setStatus(''); setBusy('download') }}
              >
                {busy === 'download' ? 'Rendering PNG…' : `Download PNG (${dims.w}×${dims.h})`}
              </button>
              <button
                type="button"
                className="hse-btn"
                disabled={busy != null}
                onClick={() => { setErr(''); setStatus(''); setBusy('copy') }}
              >
                {busy === 'copy' ? 'Copying…' : 'Copy image'}
              </button>
            </div>

            {status && <p className="hse-status" role="status">{status}</p>}
            {err && <p className="hse-err" role="alert">{err}</p>}

            <p className="hse-note">
              Every figure matches the live Overview board: {s.season} production line, MLB percentiles ({s.poolN} hitters with 200+ PA), traced Hawk-Eye swing path, batted-ball spray, and pitch-type RV/100.
            </p>
          </div>
        </div>
      )}

      {busy && isPro && (
        <div aria-hidden style={{ position: 'fixed', left: -20000, top: 0, pointerEvents: 'none' }}>
          <div ref={exportRef}>
            <HitterSnapshotCanvas
              format={format}
              s={s}
              seen={seen}
              total={total}
              balls={balls}
              path={path}
              rvByPitch={rvByPitch}
              through={through}
              subject={subject}
            />
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ Static SVG traced swing panels for crisp capture */
function CardSideSwing({ path }: { path: SwingPath }) {
  const W = 450, H = 260, groundY = 228
  const trace = HITTER_TRACE.side
  const figSpan = trace.FOOT.y - trace.bbox.minY
  const sc = 166 / figSpan
  const hx = 190
  const hy = groundY - (trace.FOOT.y - trace.HANDS.y) * sc
  const tf = `translate(${hx.toFixed(2)} ${hy.toFixed(2)}) scale(${sc.toFixed(4)} ${sc.toFixed(4)}) translate(${-trace.HANDS.x} ${-trace.HANDS.y})`
  const cx = hx + 72, cy = hy + 9
  const meAng = Math.max(-18, Math.min(34, path.me.attack))
  const lgAng = Math.max(-18, Math.min(34, path.league.attack))

  const arc = (angDeg: number, lenFt: number) => {
    const a = rad(angDeg), k = Math.max(0.85, Math.min(1.15, lenFt / 7.2))
    const tx = Math.cos(a), ty = -Math.sin(a)
    const x0 = cx - 94 * k * tx - 10, y0 = cy - 94 * k * ty - 26
    const c1x = cx - 42 * k * tx, c1y = cy - 42 * k * ty + 9
    const c2x = cx + 48 * k * tx, c2y = cy + 48 * k * ty
    const x3 = cx + 92 * k * tx, y3 = cy + 92 * k * ty - 13
    return { d: `M${x0.toFixed(1)} ${y0.toFixed(1)} Q${c1x.toFixed(1)} ${c1y.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)} Q${c2x.toFixed(1)} ${c2y.toFixed(1)} ${x3.toFixed(1)} ${y3.toFixed(1)}`, x3, y3, tx, ty }
  }
  const meA = arc(meAng, path.me.length), lgA = arc(lgAng, path.league.length)
  const dx = cx - hx, dy = cy - hy, L = Math.hypot(dx, dy) || 1
  const ux = dx / L, uy = dy / L, nx = -uy, ny = ux
  const bx = cx + 14 * ux, by = cy + 14 * uy
  const batPoly = `${(hx + nx * 2).toFixed(1)},${(hy + ny * 2).toFixed(1)} ${(bx + nx * 5).toFixed(1)},${(by + ny * 5).toFixed(1)} ${(bx - nx * 5).toFixed(1)},${(by - ny * 5).toFixed(1)} ${(hx - nx * 2).toFixed(1)},${(hy - ny * 2).toFixed(1)}`
  const wR = 112
  const w5x = cx + wR * Math.cos(rad(5)), w5y = cy - wR * Math.sin(rad(5))
  const w20x = cx + wR * Math.cos(rad(20)), w20y = cy - wR * Math.sin(rad(20))
  const pStartX = W - 16, pStartY = cy - Math.tan(rad(6)) * (pStartX - cx)
  const aR = 62, aEx = cx + aR * Math.cos(rad(meAng)), aEy = cy - aR * Math.sin(rad(meAng))

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }}>
      <rect x={0} y={groundY} width={W} height={H - groundY} fill={C.sand} />
      <line x1={0} y1={groundY} x2={W} y2={groundY} stroke={C.lineStrong} />
      <rect x={cx - 30} y={groundY - 2} width={50} height={5} rx={1} fill={C.card} stroke={C.ink} />
      <rect x={cx - 30} y={78} width={50} height={92} fill={C.card} fillOpacity={0.55} stroke={C.line} strokeDasharray="3 3" />
      <path d={`M${cx} ${cy} L${w5x.toFixed(1)} ${w5y.toFixed(1)} A${wR} ${wR} 0 0 0 ${w20x.toFixed(1)} ${w20y.toFixed(1)} Z`} fill={C.orange} fillOpacity={0.1} />
      <line x1={cx - 14} y1={cy} x2={W - 14} y2={cy} stroke={C.lineStrong} strokeDasharray="3 3" />
      <line x1={pStartX} y1={pStartY} x2={cx + 12} y2={cy - 1} stroke={PITCH_COL} strokeWidth={1.5} strokeDasharray="4 3" />
      <polygon points={`${cx + 13},${cy - 1} ${cx + 23},${cy - 5} ${cx + 22},${cy + 2}`} fill={PITCH_COL} />
      <text x={pStartX} y={pStartY - 6} textAnchor="end" fontSize={11} fontWeight={700} fill={PITCH_COL}>Pitch (-6°)</text>
      <g transform={tf}>
        <path d={trace.body} fill={FIG_FILL} fillRule="evenodd" stroke={FIG_INK} strokeWidth={1.9 / sc} strokeLinejoin="round" />
        <path d={trace.creases} fill={CREASE_COL} fillOpacity={0.55} />
      </g>
      <path d={lgA.d} fill="none" stroke={C.stone} strokeWidth={2.4} strokeDasharray="5 4" strokeLinecap="round" />
      <path d={meA.d} fill="none" stroke={C.orange} strokeWidth={15} strokeOpacity={0.2} strokeLinecap="round" />
      <path d={meA.d} fill="none" stroke={C.orange} strokeWidth={3.5} strokeLinecap="round" />
      <polygon points={batPoly} fill={C.ink} fillOpacity={0.9} />
      <path d={`M${(cx + aR).toFixed(1)} ${cy} A${aR} ${aR} 0 0 ${meAng >= 0 ? 0 : 1} ${aEx.toFixed(1)} ${aEy.toFixed(1)}`} fill="none" stroke={C.orangeText} strokeWidth={2} />
      <circle cx={cx} cy={cy} r={7} fill="#FFFFFF" stroke={C.ink} strokeWidth={1.4} />
      <path d={`M${cx - 3.2} ${cy - 4.4} Q${cx - 0.5} ${cy} ${cx - 3.2} ${cy + 4.4}`} fill="none" stroke="#DC2626" strokeWidth={1.2} />
      <path d={`M${cx + 3.2} ${cy - 4.4} Q${cx + 0.5} ${cy} ${cx + 3.2} ${cy + 4.4}`} fill="none" stroke="#DC2626" strokeWidth={1.2} />
      <text x={16} y={24} fontSize={11.5} fontWeight={800} letterSpacing="0.06em" fill={C.mute}>ATTACK ANGLE</text>
      <text x={16} y={48} fontSize={22} fontWeight={800} fill={C.orangeText}>{path.me.attack.toFixed(1)}°</text>
      <text x={16} y={66} fontSize={12.5} fontWeight={700} fill={C.mute}>MLB avg {path.league.attack.toFixed(1)}°</text>
      <text x={W - 14} y={24} textAnchor="end" fontSize={12} fontWeight={700} fill={C.body}>
        {path.me.speed.toFixed(1)} mph · {path.me.length.toFixed(1)} ft
      </text>
    </svg>
  )
}

function CardCatcherSwing({ path, bats }: { path: SwingPath; bats: 'L' | 'R' }) {
  const W = 450, H = 260, groundY = 228
  const trace = HITTER_TRACE.catcher
  const szX = 186, szY = 78, szW = 78, szH = 92
  const cx = szX + szW / 2, cy = szY + szH * 0.54
  const isL = bats === 'L', dir = isL ? 1 : -1
  const figSpan = trace.FOOT.y - trace.bbox.minY
  const sc = 192 / figSpan
  const hx = cx + dir * 48
  const hy = groundY - (trace.FOOT.y - trace.HANDS.y) * sc + 3
  const tf = `translate(${hx.toFixed(2)} ${hy.toFixed(2)}) scale(${(isL ? -sc : sc).toFixed(4)} ${sc.toFixed(4)}) translate(${-trace.HANDS.x} ${-trace.HANDS.y})`

  const tiltRay = (deg: number, upL: number, dnL: number) => {
    const a = rad(Math.max(8, Math.min(62, deg)))
    return { x1: cx + dir * upL * Math.cos(a), y1: cy - upL * Math.sin(a), x2: cx - dir * dnL * Math.cos(a), y2: cy + dnL * Math.sin(a) }
  }
  const meR = tiltRay(path.me.tilt, 62, 66), lgR = tiltRay(path.league.tilt, 58, 62)
  const dx = meR.x2 - meR.x1, dy = meR.y2 - meR.y1, L = Math.hypot(dx, dy) || 1
  const nx = -dy / L, ny = dx / L
  const batPoly = `${(meR.x1 + nx * 2).toFixed(1)},${(meR.y1 + ny * 2).toFixed(1)} ${(meR.x2 + nx * 5).toFixed(1)},${(meR.y2 + ny * 5).toFixed(1)} ${(meR.x2 - nx * 5).toFixed(1)},${(meR.y2 - ny * 5).toFixed(1)} ${(meR.x1 - nx * 2).toFixed(1)},${(meR.y1 - ny * 2).toFixed(1)}`
  const aR = 46, aSx = cx + dir * aR, aEx = cx + dir * aR * Math.cos(rad(path.me.tilt)), aEy = cy - aR * Math.sin(rad(path.me.tilt))
  const tx = isL ? 16 : W - 16, ta = isL ? 'start' : 'end'

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }}>
      <rect x={0} y={groundY} width={W} height={H - groundY} fill={C.sand} />
      <line x1={0} y1={groundY} x2={W} y2={groundY} stroke={C.lineStrong} />
      <polygon points={`${szX + 4},${groundY - 1} ${szX + szW - 4},${groundY - 1} ${szX + szW},${groundY + 7} ${cx},${groundY + 14} ${szX},${groundY + 7}`} fill={C.card} stroke={C.ink} strokeWidth={1.2} />
      <rect x={szX} y={szY} width={szW} height={szH} fill={C.card} fillOpacity={0.75} stroke={C.ink} strokeWidth={1.4} />
      <line x1={szX + szW / 3} y1={szY} x2={szX + szW / 3} y2={szY + szH} stroke={C.line} />
      <line x1={szX + (szW * 2) / 3} y1={szY} x2={szX + (szW * 2) / 3} y2={szY + szH} stroke={C.line} />
      <line x1={szX} y1={szY + szH / 3} x2={szX + szW} y2={szY + szH / 3} stroke={C.line} />
      <line x1={szX} y1={szY + (szH * 2) / 3} x2={szX + szW} y2={szY + (szH * 2) / 3} stroke={C.line} />
      <g transform={tf}>
        <path d={trace.body} fill={FIG_FILL} fillRule="evenodd" stroke={FIG_INK} strokeWidth={1.9 / sc} strokeLinejoin="round" />
        <path d={trace.creases} fill={CREASE_COL} fillOpacity={0.55} />
      </g>
      <line x1={cx - 78} y1={cy} x2={cx + 78} y2={cy} stroke={C.lineStrong} strokeDasharray="3 3" />
      <line x1={lgR.x1} y1={lgR.y1} x2={lgR.x2} y2={lgR.y2} stroke={C.stone} strokeWidth={2.4} strokeDasharray="5 4" strokeLinecap="round" />
      <line x1={meR.x1} y1={meR.y1} x2={meR.x2} y2={meR.y2} stroke={C.orange} strokeWidth={15} strokeOpacity={0.2} strokeLinecap="round" />
      <polygon points={batPoly} fill={C.orange} />
      <path d={`M${aSx.toFixed(1)} ${cy} A${aR} ${aR} 0 0 ${dir === 1 ? 0 : 1} ${aEx.toFixed(1)} ${aEy.toFixed(1)}`} fill="none" stroke={C.orangeText} strokeWidth={2} />
      <circle cx={cx} cy={cy} r={6.5} fill="#FFFFFF" stroke={C.ink} strokeWidth={1.4} />
      <path d={`M${cx - 3} ${cy - 4.1} Q${cx - 0.4} ${cy} ${cx - 3} ${cy + 4.1}`} fill="none" stroke="#DC2626" strokeWidth={1.15} />
      <path d={`M${cx + 3} ${cy - 4.1} Q${cx + 0.4} ${cy} ${cx + 3} ${cy + 4.1}`} fill="none" stroke="#DC2626" strokeWidth={1.15} />
      <text x={tx} y={24} textAnchor={ta} fontSize={11.5} fontWeight={800} letterSpacing="0.06em" fill={C.mute}>SWING TILT</text>
      <text x={tx} y={48} textAnchor={ta} fontSize={22} fontWeight={800} fill={C.orangeText}>{path.me.tilt.toFixed(1)}°</text>
      <text x={tx} y={66} textAnchor={ta} fontSize={12.5} fontWeight={700} fill={C.mute}>MLB avg {path.league.tilt.toFixed(1)}°</text>
      <text x={tx} y={groundY - 12} textAnchor={ta} fontSize={11.5} fontWeight={700} fill={C.mute}>Bats {isL ? 'Left' : 'Right'}</text>
    </svg>
  )
}

/* ------------------------------------------------------------------ The 1080 x 1350 / 1080 x 1920 Share Canvas */
function HitterSnapshotCanvas({
  format,
  s,
  seen,
  total,
  balls,
  path,
  rvByPitch,
  through,
  subject,
}: {
  format: Format
  s: SeasonProfile
  seen: Group[]
  total: number
  balls: Ball[]
  path: SwingPath | null
  rvByPitch: Record<string, number | null>
  through: string | null
  subject: HitterStorySubject
}) {
  const { w: W, h: H } = DIMS[format]
  const isStory = format === 'story'
  const bg = subject.teamColor ?? C.ink
  const fg = subject.teamText ?? C.card
  const x = s.stats

  const tiles = TILE_KEYS.map(k => {
    const def = METRICS.hitting.find(m => m.key === k)
    const sw = s.swarms.find(z => z.key === k)
    return def && sw
      ? {
          key: k,
          label: def.label,
          value: sw.value != null ? def.fmt(sw.value) : '–',
          league: def.fmt(sw.median),
          pct: def.lowerBetter === null ? null : sw.pct,
        }
      : null
  }).filter((t): t is NonNullable<typeof t> => t != null)

  const woba = x.woba ?? null
  const xwoba = x.xwoba ?? null
  const luckGap = woba != null && xwoba != null ? woba - xwoba : null

  const topSeen = seen.slice(0, isStory ? 6 : 5)
  const mxSeen = Math.max(0.01, ...topSeen.map(p => p.a.n / Math.max(1, total)))

  const card: React.CSSProperties = {
    background: C.card,
    border: `1px solid ${C.line}`,
    borderRadius: 6,
    padding: isStory ? '18px 22px' : '14px 20px',
  }

  const head = (num: string, title: string, right?: string) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <span style={{ fontSize: 18, fontWeight: 800, color: C.orange }}>{num}</span>
        <span style={{ fontSize: 23, fontWeight: 800, letterSpacing: '-0.01em', color: C.ink }}>{title}</span>
      </div>
      {right && <span style={{ fontSize: 15, fontWeight: 600, color: C.mute }}>{right}</span>}
    </div>
  )

  return (
    <div style={{ width: W, height: H, background: C.cream, fontFamily: SANS, color: C.ink, fontVariantNumeric: 'tabular-nums', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Club-colored Hero Band */}
      <div style={{ background: bg, color: fg, padding: isStory ? '28px 40px 20px' : '22px 36px 16px', position: 'relative', flexShrink: 0 }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 10, background: C.orange }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- plain img needed for html-to-image capture */}
          <img
            src={headshot(subject.id, 240)}
            crossOrigin="anonymous"
            alt=""
            width={118}
            height={118}
            style={{ width: 118, height: 118, borderRadius: 6, objectFit: 'cover', background: C.sand, border: `3px solid ${fg}` }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', opacity: 0.85 }}>
              x9Lab · Batting Lab · {s.season} MLB
            </div>
            <div style={{ fontSize: subject.name.length > 18 ? 58 : 70, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.02, margin: '4px 0 6px' }}>
              {subject.name}
            </div>
            <div style={{ fontSize: 20, fontWeight: 600, opacity: 0.92 }}>
              {[subject.position, `Bats ${subject.bats === 'L' ? 'Left' : 'Right'}`, subject.age ? `Age ${subject.age}` : null, subject.teamName]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
          {subject.teamId && (
            <span style={{ background: C.card, borderRadius: 6, padding: 10, display: 'flex' }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- plain img needed for html-to-image capture */}
              <img src={teamLogo(subject.teamId)} crossOrigin="anonymous" alt="" width={84} height={84} style={{ width: 84, height: 84, objectFit: 'contain' }} />
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, marginTop: 14 }}>
          {[
            ['AVG', f3(x.avg)],
            ['OBP', f3(x.obp)],
            ['SLG', f3(x.slg)],
            ['OPS', f3(x.ops)],
            ['HR · PA', `${int(x.hr)} · ${int(x.pa)}`],
          ].map(([l, v]) => (
            <div key={l} style={{ borderTop: `2px solid ${fg}`, paddingTop: 6, opacity: 0.96 }}>
              <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', opacity: 0.8 }}>{l}</div>
              <div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.1 }}>{v}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div data-story-body style={{ padding: isStory ? '18px 40px' : '14px 36px', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <div data-story-fit style={{ display: 'flex', flexDirection: 'column', gap: isStory ? 16 : 12 }}>
          {/* 01 · Under the Hood Percentiles */}
          <div style={card}>
            {head(
              '01',
              'Under the hood',
              luckGap != null
                ? `wOBA ${f3(woba)} vs xwOBA ${f3(xwoba)} (${luckGap >= 0 ? '+' : '-'}${Math.abs(luckGap).toFixed(3).replace(/^0/, '')})`
                : `MLB percentiles vs ${s.poolN} qualified hitters`,
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 10 }}>
              {tiles.map(t => {
                const band = t.pct != null ? percentileBand(t.pct) : { bg: C.sand, fg: C.body, bar: C.stone }
                return (
                  <div key={t.key} style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6, padding: '10px 8px', textAlign: 'center' }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: C.mute, textTransform: 'uppercase', letterSpacing: '.04em' }}>{t.label}</div>
                    <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.15, marginTop: 4, color: C.ink }}>{t.value}</div>
                    <div style={{ margin: '6px 4px 4px', height: 6, background: C.sand, borderRadius: 3, overflow: 'hidden' }}>
                      <div style={{ width: `${Math.max(6, t.pct ?? 50)}%`, height: '100%', background: band.bar, borderRadius: 3 }} />
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: band.fg }}>{t.pct != null ? ordinal(t.pct) : '–'}</div>
                    <div style={{ fontSize: 11.5, color: C.faint }}>lg {t.league}</div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* 02 · Traced Swing Path + Spray Profile */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <div style={card}>
              {head('02', 'Swing path', path ? `${int(path.me.n)} swings` : undefined)}
              {path ? (
                <>
                  <CardSideSwing path={path} />
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 10 }}>
                    {[
                      ['Bat speed', `${path.me.speed.toFixed(1)}`, `lg ${path.league.speed.toFixed(1)}`],
                      ['Length', `${path.me.length.toFixed(1)} ft`, `lg ${path.league.length.toFixed(1)}`],
                      ['Attack', `${path.me.attack.toFixed(1)}°`, `lg ${path.league.attack.toFixed(1)}°`],
                      ['Tilt', `${path.me.tilt.toFixed(1)}°`, `lg ${path.league.tilt.toFixed(1)}°`],
                    ].map(([l, v, sub]) => (
                      <div key={l} style={{ borderTop: `1px solid ${C.line}`, paddingTop: 6 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: C.mute, textTransform: 'uppercase' }}>{l}</div>
                        <div style={{ fontSize: 18, fontWeight: 800, color: C.ink }}>{v}</div>
                        <div style={{ fontSize: 11, color: C.faint }}>{sub}</div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div style={{ padding: '48px 16px', textAlign: 'center', fontSize: 15, color: C.mute }}>Bat tracking sample under 50 swings</div>
              )}
            </div>

            <div style={card}>
              {head('03', 'Where he hits it', `${balls.length} BIP`)}
              {balls.length > 0 ? (
                <>
                  <svg width={450} height={284} viewBox="0 0 450 284" style={{ display: 'block', margin: '0 auto' }}>
                    <SprayPlot balls={balls} match={() => true} W={450} H={284} />
                  </svg>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 18, fontSize: 13, fontWeight: 700, color: C.body, marginTop: 4 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <i style={{ width: 10, height: 10, borderRadius: 2, background: C.orangeText, display: 'inline-block' }} />Home run
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <i style={{ width: 10, height: 10, borderRadius: 2, background: C.orange, display: 'inline-block' }} />Hit
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <i style={{ width: 10, height: 10, borderRadius: 2, background: C.stone, display: 'inline-block' }} />Out
                    </span>
                  </div>
                </>
              ) : (
                <div style={{ padding: '48px 16px', textAlign: 'center', fontSize: 15, color: C.mute }}>No balls in play stored</div>
              )}
            </div>
          </div>

          {/* 04 · Pitches He Sees */}
          <div style={card}>
            {head('04', 'Pitches he sees', `${int(total)} pitches tracked`)}
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 16 }}>
              <thead>
                <tr style={{ color: C.mute, fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '.06em' }}>
                  <th style={{ textAlign: 'left', padding: '0 0 8px' }}>Pitch</th>
                  <th style={{ textAlign: 'left', padding: '0 8px 8px', width: '36%' }}>Usage</th>
                  <th style={{ textAlign: 'right', padding: '0 8px 8px' }}>Seen</th>
                  <th style={{ textAlign: 'right', padding: '0 8px 8px' }}>xwOBA</th>
                  <th style={{ textAlign: 'right', padding: '0 8px 8px' }}>Whiff%</th>
                  <th style={{ textAlign: 'right', padding: '0 0 8px' }}>RV/100</th>
                </tr>
              </thead>
              <tbody>
                {topSeen.map(p => {
                  const rv = rvByPitch[p.key] ?? null
                  const share = p.a.n / Math.max(1, total)
                  return (
                    <tr key={p.key} style={{ borderTop: `1px solid ${C.line}` }}>
                      <td style={{ padding: '8px 0', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ width: 11, height: 11, borderRadius: 2, background: pitchColor(p.key), display: 'inline-block' }} />
                        {pitchLabel(p.key)}
                      </td>
                      <td style={{ padding: '8px' }}>
                        <div style={{ height: 12, background: C.sand, borderRadius: 3, overflow: 'hidden' }}>
                          <div style={{ width: `${(share / mxSeen) * 100}%`, height: '100%', background: pitchColor(p.key), borderRadius: 3 }} />
                        </div>
                      </td>
                      <td style={{ textAlign: 'right', padding: '8px', color: C.mute, fontWeight: 700 }}>{p0(share)}</td>
                      <td style={{ textAlign: 'right', padding: '8px', fontWeight: 800 }}>{f3(RATE.xwoba(p.a))}</td>
                      <td style={{ textAlign: 'right', padding: '8px', color: C.body }}>{p0(RATE.whiff(p.a))}</td>
                      <td style={{ textAlign: 'right', padding: '8px 0', fontWeight: 800, color: rv == null ? C.faint : rv > 0 ? C.goodText : rv < 0 ? C.badText : C.body }}>
                        {rv == null ? '–' : `${rv > 0 ? '+' : ''}${rv.toFixed(1)}`}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* 05 (9:16 Story only) · Catcher Tilt & Exit Velo Histogram */}
          {isStory && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div style={card}>
                {head('05', 'Swing tilt (Catcher view)')}
                {path ? (
                  <CardCatcherSwing path={path} bats={subject.bats} />
                ) : (
                  <div style={{ padding: '48px 16px', textAlign: 'center', fontSize: 15, color: C.mute }}>Bat tracking sample under 50 swings</div>
                )}
              </div>
              <div style={card}>
                {head('06', 'Exit velocity distribution', '95+ mph hard-hit in orange')}
                {balls.length > 0 ? (
                  <svg width={450} height={240} viewBox="0 0 450 240" style={{ display: 'block', margin: '10px auto 0' }}>
                    <ExitHist balls={balls} W={450} H={240} />
                  </svg>
                ) : (
                  <div style={{ padding: '48px 16px', textAlign: 'center', fontSize: 15, color: C.mute }}>No balls in play stored</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Branded Editorial Footer */}
      <div style={{ background: C.orangeTint, borderTop: `4px solid ${C.orange}`, padding: '14px 36px 18px', display: 'flex', justifyContent: 'space-between', flexShrink: 0, alignItems: 'flex-end', gap: 24 }}>
        <div>
          <div style={{ fontSize: 34, fontWeight: 800, lineHeight: 1 }}>
            x9<span style={{ color: C.orange }}>Lab</span>
          </div>
          <div style={{ fontSize: 16, color: C.orangeText, fontWeight: 700, marginTop: 2 }}>xlab9.com · Batting Lab</div>
        </div>
        <div style={{ fontSize: 14, color: C.body, lineHeight: 1.4, textAlign: 'right', maxWidth: 640 }}>
          Baseball Savant ({int(total)} tracked pitches) and MLB Stats API, {s.season} season{through ? ` through ${through}` : ''}. Percentiles rank him among {s.poolN} MLB hitters with 200+ PA.
        </div>
      </div>
    </div>
  )
}
