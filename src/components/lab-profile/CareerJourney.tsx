'use client'

// src/components/lab-profile/CareerJourney.tsx: his career played through on a map of North America, with a timeline to jump to any chapter.
// The view follows the route and pulls in where the clubs are close together. Data: src/lib/lab-profile/journey.ts.
// Satellite picture: USGS The National Map (US government, public domain, no key), loaded as map tiles by the viewer's browser.

import { useEffect, useMemo, useRef, useState } from 'react'
import { C, C_HEX } from '@/components/team/ui'
import { teamLogoUrl } from '@/lib/mlb'
import { ChartTips } from '@/components/league-landscape/interactive'
import type { Chapter } from '@/lib/lab-profile/journey'

const W = 1000, H = 560
const OVER = 720, CARD = 332   // map width from which the details sit on the map, and the room they take
// Web Mercator, so the satellite tiles and the clubs line up: the whole world is a square WORLD units wide.
const WORLD = 4096
const px = (lng: number) => ((lng + 180) / 360) * WORLD
const py = (lat: number) => (0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) * WORLD
const TILES = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile'

/** The tiles covering a view at one zoom level. */
function tiles(cam: Cam, h: number, z: number) {
  const n = 2 ** z, size = WORLD / n, out: { key: string; href: string; x: number; y: number; size: number }[] = []
  for (let tx = Math.max(0, Math.floor((cam.x - cam.w / 2) / size)); tx <= Math.min(n - 1, Math.floor((cam.x + cam.w / 2) / size)); tx++)
    for (let ty = Math.max(0, Math.floor((cam.y - h / 2) / size)); ty <= Math.min(n - 1, Math.floor((cam.y + h / 2) / size)); ty++)
      out.push({ key: `${z}/${ty}/${tx}`, href: `${TILES}/${z}/${ty}/${tx}`, x: tx * size, y: ty * size, size })
  return out
}

type Cam = { x: number; y: number; w: number }
type Stop = { i: number; x: number; y: number; teamId: number; name: string }

function frame(pts: { x: number; y: number }[], min: number, boxW: number, H: number): Cam {
  const covered = boxW >= OVER ? CARD : 0, W = boxW - covered
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const w = Math.max(min, (x1 - x0) * 1.3, ((y1 - y0) * 1.5 * W) / H)
  return { x: (x0 + x1) / 2 - (covered / 2) * (w / W), y: (y0 + y1) / 2, w: (w * boxW) / W }
}

export default function CareerJourney({ chapters }: { chapters: Chapter[] }) {
  const [at, setAt] = useState(chapters.length - 1)
  const [playing, setPlaying] = useState(false)
  const [whole, setWhole] = useState(true)
  const listRef = useRef<HTMLOListElement>(null)
  // the drawing is laid out in real screen pixels, so marks and names are the same size on a phone as on a desktop
  const svgRef = useRef<SVGSVGElement>(null)
  const [box, setBox] = useState({ w: W, h: H })
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => { if (e.contentRect.width) setBox({ w: e.contentRect.width, h: e.contentRect.height }) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const stops = useMemo<Stop[]>(() => chapters.flatMap((c, i) => c.kind === 'club' && c.place && c.teamId ? [{ i, x: px(c.place.lng), y: py(c.place.lat), teamId: c.teamId, name: c.place.name }] : []), [chapters])
  const seen = stops.filter(s => s.i <= at)
  const here = seen.at(-1) ?? null
  const all = useMemo(() => frame(stops.length ? stops : [{ x: px(-96), y: py(38) }], 300, box.w, box.h), [stops, box])
  const target = whole || !here ? all : frame(seen.slice(-2), 60, box.w, box.h)

  // ease the view toward the target
  const [cam, setCam] = useState<Cam>(all)
  const camRef = useRef(cam)
  useEffect(() => {
    const from = camRef.current, t0 = performance.now()
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const step = (t: number) => {
      const k = still ? 1 : Math.min(1, (t - t0) / 900), e = 1 - (1 - k) ** 3
      const c = { x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, w: from.w + (target.w - from.w) * e }
      camRef.current = c; setCam(c)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target.x, target.y, target.w])

  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => { if (at >= chapters.length - 1) { setPlaying(false); setWhole(true) } else setAt(at + 1) }, 1900)
    return () => clearTimeout(t)
  }, [playing, at, chapters.length])

  // keep the current chapter in view inside the timeline, without moving the page
  useEffect(() => {
    const list = listRef.current, el = list?.children[at] as HTMLElement | undefined
    if (list && el) list.scrollTo({ top: el.offsetTop - list.clientHeight / 2 + el.clientHeight / 2, behavior: 'smooth' })
  }, [at])

  const play = () => { if (playing) return setPlaying(false); if (at >= chapters.length - 1) setAt(0); setWhole(false); setPlaying(true) }
  const jump = (i: number) => { setPlaying(false); setWhole(false); setAt(i) }

  const s = cam.w / box.w        // map units per screen pixel
  const h = (cam.w * box.h) / box.w
  const legs = seen.slice(1).map((b, n) => ({ a: seen[n], b, key: b.i }))
  // one marker per ground: the latest club there is drawn on top
  const marks = new Map<string, Stop>()
  for (const st of seen) marks.set(`${st.x.toFixed(1)},${st.y.toFixed(1)}`, st)
  const c = chapters[at]
  // the hover card: a stint's numbers in three lines, or the dates of a spell on the injured list
  const tip = (x: Chapter) => {
    if (x.stats) {
      const v = Object.fromEntries(x.stats)
      return [`${x.title} · ${x.statsFor}`, [`${v.G} games${v.GS ? ` (${v.GS} starts)` : ''}`, v['W–L']].filter(Boolean).join(' · '), [v.IP && `${v.IP} IP`, v.ERA && `${v.ERA} ERA`, v.WHIP && `${v.WHIP} WHIP`].filter(Boolean).join(' · '), [v.K && `${v.K} K`, v.BB && `${v.BB} BB`, v.HR && `${v.HR} HR`].filter(Boolean).join(' · ')].filter(Boolean).join('\n')
    }
    if (x.facts) return [x.title, ...x.facts.map(([k, val]) => `${k}: ${val}`)].join('\n')
    return undefined
  }
  const z = Math.max(3, Math.min(12, Math.round(Math.log2(WORLD / (256 * s)))))

  return (
    <ChartTips>
    <div className="cj">
      <style>{CSS}</style>
      <div className="cj-map">
        <div className="cj-stage">
        <svg ref={svgRef} viewBox={`${cam.x - cam.w / 2} ${cam.y - h / 2} ${cam.w} ${h}`} width="100%" role="img" aria-label={`Map of his clubs: ${[...new Set(stops.map(t => t.name))].join(', ')}`}>
          {/* a coarse layer underneath, so nothing is blank while the sharper tiles arrive */}
          {[...new Set([Math.max(3, z - 3), z])].flatMap(level => tiles(cam, h, level)).map(t => <image key={t.key} href={t.href} x={t.x} y={t.y} width={t.size + s} height={t.size + s} preserveAspectRatio="none" />)}
          {legs.map(({ a, b, key }) => {
            const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy)
            if (len < 0.5) return null
            const bend = Math.min(len * 0.22, 60 * s), mx = (a.x + b.x) / 2 + (-dy / len) * bend, my = (a.y + b.y) / 2 + (dx / len) * bend
            const now = key === here?.i
            return <path key={key} d={`M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`} fill="none" stroke={now ? C.orange : C_HEX.card} strokeOpacity={now ? 1 : 0.75} strokeWidth={(now ? 3.5 : 2) * s} strokeLinecap="round" className={now ? 'cj-leg' : undefined} pathLength={1} />
          })}
          {[...marks.values()].sort((a, b) => Number(a.i === here?.i) - Number(b.i === here?.i)).map(st => {
            const on = st.i === here?.i, r = (on ? 27 : 18) * s
            return (
              <g key={st.i} onClick={() => jump(st.i)} style={{ cursor: 'pointer' }} data-tip={tip(chapters[st.i])}>
                <circle cx={st.x} cy={st.y} r={r} fill={C_HEX.card} stroke={on ? C.orange : C.lineStrong} strokeWidth={(on ? 3 : 1.5) * s} />
                <image href={teamLogoUrl(st.teamId)} x={st.x - r * 0.72} y={st.y - r * 0.72} width={r * 1.44} height={r * 1.44} />
                {on && <text x={st.x} y={st.y + r + 17 * s} textAnchor={st.x > cam.x + cam.w * 0.3 ? 'end' : st.x < cam.x - cam.w * 0.3 ? 'start' : 'middle'} fontSize={15 * s} fontWeight={800} fill={C.ink} paintOrder="stroke" stroke={C.cream} strokeWidth={5 * s} strokeLinejoin="round">{st.name}</text>}
              </g>
            )
          })}
        </svg>
        <div className="cj-now" aria-live="polite">
          <p>{[c.kind === 'home' ? 'Hometown' : c.season, c.level].filter(Boolean).join(' · ')}</p>
          <h3>{c.title}</h3>
          <div>{c.detail}</div>
          {c.stats && <><div className="cj-for">{c.statsFor}</div><dl className="cj-stats">{c.stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></>}
          {c.facts && <>
            <dl className="cj-stats wide">{c.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            <ul className="cj-log">{c.log?.map((e, n) => <li key={n}><b>{new Date(`${e.date}T00:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</b> {e.text}</li>)}</ul>
            <p className="cj-note">The log does not say what the injury was. Clubs often take a player off the list after the season ends, so that date is not the day he pitched again.</p>
          </>}
        </div>
        </div>
        <p className="cj-credit">Imagery: USGS The National Map</p>
        <div className="cj-bar">
          <button type="button" className="cj-play" onClick={play}>{playing ? 'Pause' : 'Play his career'}</button>
          <button type="button" onClick={() => jump(Math.max(0, at - 1))} disabled={at === 0} aria-label="Previous chapter">←</button>
          <button type="button" onClick={() => jump(Math.min(chapters.length - 1, at + 1))} disabled={at === chapters.length - 1} aria-label="Next chapter">→</button>
          <button type="button" aria-pressed={whole} onClick={() => setWhole(true)}>Whole map</button>
          <span>{at + 1} of {chapters.length}</span>
        </div>
      </div>
      <ol className="cj-list" ref={listRef}>
        {chapters.map((x, i) => (
          <li key={i}>
            <button type="button" onClick={() => jump(i)} aria-current={i === at ? 'step' : undefined} className={x.kind} data-tip={tip(x)}>
              <span className="cj-ic">{x.kind === 'club' && x.teamId
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={teamLogoUrl(x.teamId)} alt="" width={26} height={26} />
                : <i />}</span>
              <span><b>{x.title}</b><small>{x.kind === 'home' ? 'Hometown' : x.date && x.kind !== 'draft' ? new Date(`${x.date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : x.season}{x.level && x.kind === 'club' ? ` · ${x.level}` : ''}</small></span>
            </button>
          </li>
        ))}
      </ol>
    </div>
    </ChartTips>
  )
}

const CSS = `
.cj{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:12px;align-items:stretch}
.cj-map{min-width:0;display:flex;flex-direction:column;background:${C.card};border:1px solid ${C.line};border-radius:6px;overflow:hidden}
.cj-credit{margin:0;padding:4px 12px 0;font-size:10px;color:${C.faint};text-align:right}
.cj-map svg{display:block;background:${C.sand};aspect-ratio:${W}/${H}}
.cj-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px;border-top:1px solid ${C.line}}
.cj-bar button{min-height:44px;min-width:44px;padding:0 14px;border-radius:6px;border:1px solid ${C.lineStrong};background:${C.card};color:${C.ink};font:inherit;font-size:13px;font-weight:700;cursor:pointer}
.cj-bar button:disabled{opacity:.4;cursor:default}
.cj-bar button[aria-pressed=true]{background:${C.orangeTint};color:${C.orangeText};border-color:${C.orangeBorder}}
.cj-bar .cj-play{background:${C.orange};border-color:${C.orange};color:${C.card};min-width:148px}
.cj-bar span{margin-left:auto;font-size:12px;color:${C.mute};font-variant-numeric:tabular-nums}
.cj-now{padding:12px 16px 16px;border-top:1px solid ${C.line};min-height:112px;font-size:13px;color:${C.body};font-variant-numeric:tabular-nums}
.cj-now>p{margin:0 0 4px;font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orange}}
.cj-now h3{margin:0 0 4px;font-size:22px;font-weight:800;color:${C.ink}}
.cj-stage{position:relative;container-type:inline-size}
@container (min-width:${OVER}px){
.cj-stage .cj-now{position:absolute;left:12px;top:12px;width:${CARD - 24}px;max-height:calc(100% - 24px);overflow-y:auto;box-sizing:border-box;background:${C.card};border:1px solid ${C.line};border-radius:6px;min-height:0;padding:12px}
.cj-stage .cj-now h3{font-size:18px}
.cj-stage .cj-stats{grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
.cj-stage .cj-stats.wide{grid-template-columns:repeat(2,minmax(0,1fr))}
.cj-stage .cj-stats div{padding:6px}.cj-stage .cj-stats dd{font-size:14px}
}
.cj-for{margin-top:12px;font-size:12px;font-weight:600;color:${C.mute}}
.cj-stats{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:8px;margin:8px 0 0}
.cj-stats.wide{grid-template-columns:repeat(auto-fill,minmax(132px,1fr))}
.cj-stats div{background:${C.sand};border-radius:6px;padding:8px}
.cj-stats dt{font-size:11px;font-weight:600;color:${C.mute}}.cj-stats dd{margin:2px 0 0;font-size:16px;font-weight:800;color:${C.ink}}
.cj-log{list-style:none;margin:12px 0 0;padding:0;font-size:12px}
.cj-log li{padding:6px 8px;border-radius:6px}.cj-log li:nth-child(even){background:${C.soft}}.cj-log b{color:${C.ink};margin-right:6px}
.cj-now>p.cj-note{margin:8px 0 0;font-size:11px;font-weight:400;letter-spacing:0;text-transform:none;color:${C.faint}}
.cj-list{position:relative;list-style:none;margin:0;padding:4px;background:${C.card};border:1px solid ${C.line};border-radius:6px;overflow-y:auto;height:0;min-height:100%;display:flex;flex-direction:column}
.cj-list li{flex:1 0 auto;display:flex}
.cj-list button{display:flex;gap:10px;align-items:center;width:100%;min-height:52px;padding:6px 8px;border:0;border-radius:6px;background:none;text-align:left;font:inherit;cursor:pointer;color:${C.ink}}
.cj-list li:nth-child(even) button{background:${C.soft}}
.cj-list button[aria-current]{background:${C.orangeTint};box-shadow:inset 3px 0 0 ${C.orange}}
.cj-list b{display:block;font-size:13px;line-height:1.25}
.cj-list small{display:block;font-size:11px;color:${C.mute}}
.cj-ic{width:28px;flex:none;display:flex;justify-content:center}
.cj-ic i{width:10px;height:10px;border-radius:50%;background:${C.stone}}
.cj-list .injury .cj-ic i{background:${C.bad};border-radius:2px}
.cj-list .trade .cj-ic i{background:${C.blue}}
.cj-leg{stroke-dasharray:1;animation:cj-draw .9s ease both}
@keyframes cj-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@media(prefers-reduced-motion:reduce){.cj-leg{animation:none}}
@media(max-width:899px){.cj-list li{flex:none}.cj{grid-template-columns:minmax(0,1fr)}.cj-map svg{aspect-ratio:4/5}.cj-list{height:auto;min-height:0;max-height:340px}.cj-bar span{width:100%}}
`
