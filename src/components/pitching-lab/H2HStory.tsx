'use client'

// src/components/pitching-lab/H2HStory.tsx
//
// The H2H "Play" story (George, 2026-12-23: "like a Spotify Wrapped"): full-screen cards, one beat at a time, while the map behind flies
// out and back in to the club being talked about. Beats: the whole picture, each season, then the club and the player met most.
// Every card is labels and numbers from the matchup rows the tab already has; no written commentary.

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { C } from '@/components/team/ui'
import { espnHeadshotUrl } from '@/lib/espn-headshot'
import { teamLogoUrl } from '@/lib/mlb'
import { BEAD, lineOf, type Bead, type H2HOpp } from './h2hShared'
import { MID, R0, S, SPAN, buildSlides, club, clubsOf, initials, rings, yearOf, type Slide } from './h2hStoryData'
import { downloadStoryVideo, type VideoShape } from './h2hVideo'

// how long each card stays on screen
const BEAT = 3600

function Dots({ beads, x, y, inner, from }: { beads: Bead[]; x: number; y: number; inner: number; from: number }) {
  const { at } = rings(beads.length, inner)
  return <>{beads.map((b, k) => <circle key={k} className="hs-out" cx={x + at[k].x} cy={y + at[k].y} r={3.6} fill={BEAD[b].color} stroke={C.card} strokeWidth={1} style={{ animationDelay: `${from + (k / Math.max(1, beads.length)) * 0.4}s` }} />)}</>
}

/** Branches grow out from the face; each carries its own plate appearances as dots. A face with no dotted branch keeps its own ring. */
function Burst({ slide, x, y }: { slide: Slide; x: number; y: number }) {
  const node = 19, centre = rings(slide.beads.length, 30).edge
  const foot = Math.max(node, ...slide.orbit.map(o => rings(o.beads.length, node).edge))
  const reach = Math.max(centre + foot + (slide.orbit.some(o => o.face) ? 38 : 14), (slide.orbit.length * (2 * foot + 8)) / (2 * Math.PI))
  return (
    <g>
      {slide.orbit.length > 0 && <circle className="hs-veil" cx={x} cy={y} r={reach + foot + 14} fill={C.cream} />}
      {slide.orbit.map((o, k) => {
        const a = -Math.PI / 2 + Math.PI / slide.orbit.length + (k / slide.orbit.length) * Math.PI * 2
        const ox = x + reach * Math.cos(a), oy = y + reach * Math.sin(a), delay = 0.4 + k * 0.06
        const edge = rings(o.beads.length, node).edge
        return (
          <g key={o.key}>
            <line className="hs-grow" x1={x} y1={y} x2={ox} y2={oy} pathLength={1} stroke={C.orange} strokeWidth={2} style={{ animationDelay: `${delay}s` }} />
            <g className="hs-out" style={{ animationDelay: `${delay}s` }}>
              <circle cx={ox} cy={oy} r={edge + 1} fill={C.cream} />
              {o.face ? <Face id={o.face.id} name={o.face.name} x={ox} y={oy} r={node} /> : (
                <>
                  <circle cx={ox} cy={oy} r={node} fill={C.card} stroke={C.orange} strokeWidth={2.5} />
                  <text x={ox} y={oy} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={C.ink}>{o.top}</text>
                  <text x={ox} y={oy + 9} textAnchor="middle" fontSize={7} fontWeight={700} fill={C.mute}>{o.sub}</text>
                </>
              )}
            </g>
            <Dots beads={o.beads} x={ox} y={oy} inner={node} from={delay + 0.15} />
            {o.face && <text className="hs-out" x={ox} y={oy + edge + 10} textAnchor="middle" fontSize={8.5} fontWeight={800} fill={C.ink} stroke={C.cream} strokeWidth={3} paintOrder="stroke" style={{ animationDelay: `${delay}s` }}>{o.top} · {o.sub}</text>}
          </g>
        )
      })}
      <Dots beads={slide.beads} x={x} y={y} inner={30} from={0.35} />
      {slide.hub && slide.club != null && (
        <g className="hs-out" style={{ animationDelay: '.35s' }}>
          <circle cx={x} cy={y} r={32} fill={C.card} stroke={C.orange} strokeWidth={3} />
          <image href={teamLogoUrl(slide.club)} x={x - 20} y={y - 20} width={40} height={40} />
        </g>
      )}
    </g>
  )
}

function Face({ id, name, x, y, r }: { id: number; name: string; x: number; y: number; r: number }) {
  const src = espnHeadshotUrl(id), clip = `hs-${id}-${Math.round(x)}`
  return (
    <g>
      <clipPath id={clip}><circle cx={x} cy={y} r={r - 2} /></clipPath>
      <circle cx={x} cy={y} r={r} fill={C.card} stroke={C.orange} strokeWidth={3} />
      <text x={x} y={y + r * 0.22} textAnchor="middle" fontSize={r * 0.6} fontWeight={800} fill={C.ink}>{initials(name)}</text>
      {src && (
        <g clipPath={`url(#${clip})`} onError={e => { (e.currentTarget as SVGGElement).style.display = 'none' }}>
          <circle cx={x} cy={y} r={r} fill={C.card} />
          <image href={src} x={x - r * 1.35} y={y - r} width={r * 2.7} height={r * 2} />
        </g>
      )}
    </g>
  )
}

export default function H2HStory({ opps, subjectId, subjectName, role, onClose }: {
  opps: H2HOpp[]; subjectId: number; subjectName: string; role: 'pitcher' | 'batter'; onClose: () => void
}) {
  const opp = role === 'pitcher' ? 'Hitter' : 'Pitcher'
  const years = useMemo(() => [...new Set(opps.flatMap(o => o.games.map(yearOf)))].sort((a, b) => a - b), [opps])
  const slides = useMemo(() => buildSlides(opps, years, opp), [opps, years, opp])
  const clubs = useMemo(() => clubsOf(opps), [opps])
  const [i, setI] = useState(0)
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [playing, setPlaying] = useState(!still)
  const [close, setClose] = useState(false)     // has the camera flown in for this beat yet
  const box = useRef<HTMLDivElement>(null)
  const slide = slides[Math.min(i, slides.length - 1)]
  const end = i >= slides.length - 1
  // the video is drawn and recorded in this browser; it takes about as long as it plays
  const [video, setVideo] = useState<{ done: number } | 'failed' | null>(null)
  const make = async (shape: VideoShape) => {
    setPlaying(false); setVideo({ done: 0 })
    try { await downloadStoryVideo({ opps, subjectId, subjectName, role, shape, onProgress: done => setVideo({ done }) }); setVideo(null) }
    catch (e) { console.error('[H2HStory] video failed:', e); setVideo('failed') }
  }
  const busy = video != null && video !== 'failed'
  const move = (by: number) => setI(v => Math.min(slides.length - 1, Math.max(0, v + by)))

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    box.current?.focus()
    return () => { document.body.style.overflow = overflow; before?.focus() }
  }, [])
  // each beat: out to the whole picture, then in on the club
  useEffect(() => {
    setClose(false)
    const t = setTimeout(() => setClose(true), still ? 0 : 420)
    return () => clearTimeout(t)
  }, [i, still])
  useEffect(() => {
    if (!playing || end) return
    const t = setTimeout(() => setI(v => v + 1), BEAT)
    return () => clearTimeout(t)
  }, [i, playing, end])

  const slot = (2 * Math.PI) / Math.max(1, clubs.length)
  const gap = years.length > 1 ? Math.min(40, SPAN / (years.length - 1)) : 0
  const ringAt = (y: number) => (years.length > 1 ? R0 + years.indexOf(y) * gap : R0 + SPAN / 2)
  const point = (ci: number, r: number) => { const a = -Math.PI / 2 + slot / 2 + ci * slot; return { x: MID + r * Math.cos(a), y: MID + r * Math.sin(a) } }
  const at = clubs.findIndex(c => c.id === slide.club)
  const focus = at >= 0 ? point(at, R0 + SPAN * 0.66) : null     // far enough out that the club's logo stays in frame
  const cam = close && focus ? { z: 2.3, x: focus.x, y: focus.y } : { z: 1, x: MID, y: MID }
  const most = Math.max(1, ...clubs.flatMap(c => years.map(y => lineOf(c.gs.filter(g => yearOf(g) === y)).pa)))

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="hs" ref={box} role="dialog" aria-modal="true" aria-label={`${subjectName}: head-to-head story`} tabIndex={-1}
      onKeyDown={e => {
        if (e.key === 'Escape') onClose()
        else if (e.key === 'ArrowRight') move(1)
        else if (e.key === 'ArrowLeft') move(-1)
        else if (e.key === ' ' && e.target === box.current) { e.preventDefault(); setPlaying(p => !p) }
      }}>
      <style>{CSS}</style>
      <div className="hs-bars" aria-hidden>
        {slides.map((_, k) => <i key={k}><b key={k === i ? `on-${i}` : 'off'} className={k < i || (k === i && (end || still)) ? 'done' : k === i ? 'on' : ''} style={{ animationPlayState: playing ? 'running' : 'paused' }} /></i>)}
      </div>
      <div className="hs-top">
        <b>{subjectName}</b>
        <div>
          <button type="button" onClick={() => move(-1)} disabled={i === 0} aria-label="Back">‹</button>
          <button type="button" onClick={() => { if (end) { setI(0); setPlaying(true) } else setPlaying(p => !p) }}>{end ? 'Replay' : playing ? 'Pause' : 'Play'}</button>
          <button type="button" onClick={() => move(1)} disabled={end} aria-label="Next">›</button>
          {busy ? <span role="status">Making video {Math.round(video.done * 100)}%. Keep this tab open.</span> : (
            <>
              <button type="button" onClick={() => make('4:5')}>MP4 for X</button>
              <button type="button" onClick={() => make('9:16')}>MP4 9:16</button>
              {video === 'failed' && <span role="status">The video could not be made in this browser.</span>}
            </>
          )}
          <button type="button" onClick={onClose}>Close</button>
        </div>
      </div>
      <div className="hs-body">
        <div className="hs-map" onClick={() => move(1)}>
          <svg viewBox={`0 0 ${S} ${S}`} aria-hidden>
            <g className="hs-cam" style={{ transform: `translate(${MID}px,${MID}px) scale(${cam.z}) translate(${-cam.x}px,${-cam.y}px)` }}>
              {years.map(y => <circle key={y} cx={MID} cy={MID} r={ringAt(y)} fill="none" stroke={slide.year === y ? C.orange : C.lineStrong} strokeWidth={slide.year === y ? 2.5 : 1} strokeDasharray={slide.year === y ? undefined : '2 5'} />)}
              {clubs.map((c, ci) => {
                const t = club(c.id)!, a = point(ci, 62), b = point(ci, R0 + SPAN + 14), l = point(ci, R0 + SPAN + 34), on = slide.club == null || slide.club === c.id
                return (
                  <g key={c.id} className="hs-fade" style={{ opacity: on ? 1 : 0.28 }}>
                    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={t.primary_color} strokeOpacity={slide.club === c.id ? 0.9 : 0.3} strokeWidth={slide.club === c.id ? 4 : 2} />
                    {years.map(y => {
                      const n = lineOf(c.gs.filter(g => yearOf(g) === y)).pa
                      if (!n) return null
                      const q = point(ci, ringAt(y)), lit = slide.year == null || slide.year === y
                      return <circle key={y} className="hs-fade" cx={q.x} cy={q.y} r={4 + 7 * Math.sqrt(n / most)} fill={lit ? C.orange : C.stone} opacity={lit ? 1 : 0.35} stroke={C.card} strokeWidth={2} />
                    })}
                    <image href={teamLogoUrl(c.id)} x={l.x - 14} y={l.y - 14} width={28} height={28} />
                  </g>
                )
              })}
              <Face id={subjectId} name={subjectName} x={MID} y={MID} r={52} />
              {close && focus && <Burst key={i} slide={slide} x={focus.x} y={focus.y} />}
              {close && focus && slide.person && !slide.hub && <g className="hs-pop"><Face id={slide.person.id} name={slide.person.name} x={focus.x} y={focus.y} r={30} /></g>}
            </g>
          </svg>
        </div>
        <div key={i} className={`hs-card${slide.orange ? ' on' : ''}`} aria-live="polite">
          <p className="hs-k">{slide.kicker}</p>
          <p className="hs-big">{slide.big}</p>
          <p className="hs-unit">{slide.unit}</p>
          {slide.most && (
            <div className="hs-who">
              <img src={teamLogoUrl(slide.most.club)} alt="" width={48} height={48} />
              <div><small>{slide.most.label}</small><b>{club(slide.most.club)!.short}</b><span>{slide.most.pa} of the {slide.most.of} plate appearances</span></div>
            </div>
          )}
          {slide.person && (
            <div className="hs-who">
              <svg viewBox="0 0 64 64" width={64} height={64} aria-hidden><Face id={slide.person.id} name={slide.person.name} x={32} y={32} r={30} /></svg>
              <div><small>{slide.personLabel ?? 'Met most'}</small><b>{slide.person.name}</b><span>{slide.person.line}</span></div>
            </div>
          )}
          <dl>{slide.stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {(slide.beads.length > 0 || slide.orbit.length > 0) && (
            <div className="hs-legend">
              {(slide.beads.length > 0 || slide.orbit.some(o => o.beads.length)) && <><span>Each dot = one plate appearance:</span>{[...new Set([...slide.beads, ...slide.orbit.flatMap(o => o.beads)])].map(b => <span key={b}><i style={{ background: BEAD[b].color }} />{BEAD[b].label}</span>)}</>}
              <span>{slide.orbitNote}</span>
            </div>
          )}
          <p className="hs-src">Regular season, Statcast data. Photos show a player’s current club, which may not be the one he played for then.</p>
        </div>
      </div>
    </div>,
    document.body,
  )
}

const CSS = `
.hs{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;gap:10px;padding:14px;background:${C.cream};color:${C.ink};font-variant-numeric:tabular-nums;outline:none}
.hs-bars{display:flex;gap:4px}.hs-bars i{flex:1;height:4px;background:${C.lineStrong};border-radius:6px;overflow:hidden}
.hs-bars b{display:block;height:100%;width:0;background:${C.orange}}.hs-bars b.done{width:100%}.hs-bars b.on{animation:hs-fill ${BEAT}ms linear forwards}
.hs-top{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.hs-top>b{font-size:16px;font-weight:800}.hs-top>div{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.hs-top span{font-size:12px;font-weight:600;color:${C.body}}
.hs button{font:inherit;font-size:13px;font-weight:700;min-height:44px;min-width:44px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};color:${C.ink};cursor:pointer}
.hs button:disabled{opacity:.4;cursor:default}.hs button:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.hs-body{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(320px,440px);gap:14px}
.hs-map{min-height:0;cursor:pointer;overflow:hidden;border-radius:6px}.hs-map svg{display:block;width:100%;height:100%}
.hs-cam{transition:transform .7s cubic-bezier(.65,0,.35,1)}.hs-fade{transition:opacity .6s}
.hs-pop{animation:hs-pop .4s .3s cubic-bezier(.22,1.6,.36,1) both;transform-box:fill-box;transform-origin:center}
.hs-card{align-self:center;max-height:100%;overflow:auto;padding:24px;border:1px solid ${C.line};border-radius:6px;background:${C.card}}
.hs-card>*{animation:hs-rise .35s cubic-bezier(.22,1,.36,1) both}
.hs-card>:nth-child(2){animation-delay:.05s}.hs-card>:nth-child(3){animation-delay:.1s}.hs-card>:nth-child(4){animation-delay:.15s}.hs-card>:nth-child(5){animation-delay:.2s}.hs-who+.hs-who{margin-top:8px}
.hs-card p{margin:0}
.hs-k{font-size:14px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText}}
.hs-big{font-size:clamp(64px,9vw,120px);font-weight:800;line-height:1;letter-spacing:-.03em;margin-top:8px!important}
.hs-unit{font-size:18px;font-weight:700}
.hs-who{display:flex;gap:12px;align-items:center;margin-top:20px;padding:12px;border-radius:6px;background:${C.card};color:${C.ink};border:1px solid ${C.line}}
.hs-who small{display:block;font-size:11px;font-weight:600;color:${C.mute}}.hs-who b{display:block;font-size:18px;font-weight:800}.hs-who span{font-size:12px;color:${C.body}}
.hs-card dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:20px 0 0}
.hs-card dl div{padding:10px;border-radius:6px;background:${C.sand};color:${C.ink}}
.hs-card dt{font-size:11px;font-weight:600;color:${C.mute}}.hs-card dd{margin:0;font-size:24px;font-weight:800}
.hs-legend{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:14px;padding:8px 10px;border-radius:6px;background:${C.card};color:${C.body};font-size:11px}
.hs-legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px}
.hs-veil{opacity:0;animation:hs-veil .35s .3s ease-out forwards}
@keyframes hs-veil{to{opacity:.92}}
.hs-out{animation:hs-pop .45s cubic-bezier(.22,1.5,.36,1) both;transform-box:fill-box;transform-origin:center}
.hs-grow{stroke-dasharray:1;animation:hs-grow .5s ease-out both}
@keyframes hs-grow{from{stroke-dashoffset:1;opacity:0}to{stroke-dashoffset:0;opacity:1}}
.hs-src{font-size:10px;margin-top:14px!important;color:${C.faint}}
.hs-card.on{background:${C.orange};border-color:${C.orange};color:${C.card}}.hs-card.on .hs-k,.hs-card.on .hs-src{color:${C.card}}
@media(max-width:800px){.hs{padding:10px}.hs-body{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,2fr) minmax(0,3fr)}
  .hs-card{align-self:stretch;padding:14px}.hs-big{font-size:56px}.hs-unit{font-size:14px}.hs-who{margin-top:10px}.hs-card dl{margin-top:10px}.hs-card dd{font-size:18px}}
@keyframes hs-fill{to{width:100%}}
@keyframes hs-rise{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
@keyframes hs-pop{from{opacity:0;transform:scale(.2)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.hs *{animation:none!important;transition:none!important}.hs .hs-veil{opacity:.92}}
`
