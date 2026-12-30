'use client'

// src/components/lab-profile/ParkMap.tsx
//
// The real ballpark: Google's photorealistic 3D map (Maps JavaScript API, 3D Maps) with his balls in play drawn over it.
// Google draws its own credit on the map; nothing is saved, traced or measured from the imagery.
// Home plate and the field's direction come from open data (scripts/build_park_anchors.py) and are approximate.
// Needs NEXT_PUBLIC_GOOGLE_MAPS_KEY. A browser key is public by design: restrict it by site in Google Cloud.
import { useEffect, useRef, useState } from 'react'
import { C_HEX } from '@/components/team/ui'
import { wallAt } from '@/lib/lab-profile/park-walls'
import ANCHORS from '@/lib/lab-profile/park-anchors.json'
import type { Flight, Park } from './ParkScene'

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY
export const HAS_MAP_KEY = !!KEY
type Anchor = { lat: number; lon: number; heading: number; source: string }
const FT = 0.3048, M_PER_DEG = 111_320

/* eslint-disable @typescript-eslint/no-explicit-any -- Google's script has no bundled types */
let loading: Promise<any> | null = null
function maps3d(): Promise<any> {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = `https://maps.googleapis.com/maps/api/js?key=${KEY}&loading=async&libraries=maps3d&callback=__x9maps`
    ;(window as any).__x9maps = () => (window as any).google.maps.importLibrary('maps3d').then(resolve, reject)
    s.onerror = () => { loading = null; s.remove(); reject(new Error('Google Maps did not load')) }
    document.head.appendChild(s)
  })
  return loading
}

/** A point `x` feet toward the first-base side and `y` feet toward center from home, `up` feet off the ground. */
function geo(a: Anchor, x: number, y: number, up = 0) {
  const h = (a.heading * Math.PI) / 180
  const east = (y * Math.sin(h) + x * Math.cos(h)) * FT, north = (y * Math.cos(h) - x * Math.sin(h)) * FT
  return { lat: a.lat + north / M_PER_DEG, lng: a.lon + east / (M_PER_DEG * Math.cos((a.lat * Math.PI) / 180)), altitude: up * FT }
}

const VIEWS = { home: ['Behind home', 0, 68, 330], side: ['From the side', -90, 66, 360], top: ['Above', 0, 0, 420], field: ['From center field', 180, 70, 330] } as const
type View = keyof typeof VIEWS

export default function ParkMap({ park, balls }: { park: Park; balls: Flight[] }) {
  const host = useRef<HTMLDivElement>(null)
  const map = useRef<any>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [view, setView] = useState<View>('home'), [wall, setWall] = useState(true)
  // local development only: feet to move the anchor, and degrees to turn it, while lining a park up
  const [nudge, setNudge] = useState({ x: 0, y: 0, turn: 0 })
  const base = (ANCHORS as Record<string, Anchor>)[String(park.teamId)]

  useEffect(() => {
    let gone = false
    ;(window as any).gm_authFailure = () => setState('failed')
    maps3d().then(lib => {
      if (gone || !host.current) return
      const el = new lib.Map3DElement({ mode: 'SATELLITE', center: { lat: base.lat, lng: base.lon, altitude: 0 }, range: 330, tilt: 68, heading: base.heading, gestureHandling: 'COOPERATIVE' })
      el.addEventListener('gmp-error', () => setState('failed'))
      el.style.cssText = 'display:block;width:100%;height:100%'
      host.current.appendChild(el)
      map.current = { el, lib }
      setState('ready')
    }).catch(e => { console.error('[ParkMap]', e); setState('failed') })
    return () => { gone = true; map.current?.el.remove(); map.current = null }
    // the map is made once; moving between parks only moves the camera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const anchor = base && { ...base, ...(() => { const p = geo(base, nudge.x, nudge.y); return { lat: p.lat, lon: p.lng } })(), heading: base.heading + nudge.turn }

  useEffect(() => { setNudge({ x: 0, y: 0, turn: 0 }) }, [park.teamId])

  useEffect(() => {
    const m = map.current
    if (!m || state !== 'ready' || !anchor) return
    const [, turn, tilt, range] = VIEWS[view], mid = geo(anchor, 0, 190)
    m.el.center = mid; m.el.heading = (anchor.heading + turn + 360) % 360; m.el.tilt = tilt; m.el.range = range
  }, [state, view, anchor?.lat, anchor?.lon, anchor?.heading]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current
    if (!m || state !== 'ready' || !anchor) return
    const { Polyline3DElement } = m.lib, drawn: any[] = []
    const add = (path: object[], color: string, width: number) => {
      const l = new Polyline3DElement({ path, strokeColor: color, strokeWidth: width, altitudeMode: 'RELATIVE_TO_GROUND', drawsOccludedSegments: false })
      m.el.append(l); drawn.push(l)
    }
    for (const b of balls) {
      if (b.dim) continue
      const d = Math.hypot(b.x, b.y), apex = b.ground || b.angle == null || b.angle <= 0 ? 0 : (d * Math.tan((Math.min(60, b.angle) * Math.PI) / 180)) / 4
      add(Array.from({ length: 17 }, (_, i) => { const t = i / 16; return geo(anchor, b.x * t, b.y * t, 3 + 4 * apex * t * (1 - t)) }), b.hit ? C_HEX.orange : C_HEX.card, b.hit ? 3 : 1.5)
    }
    if (wall) add((park.fence as [number, number][]).map(([x, y]) => geo(anchor, x, y, wallAt(park.teamId, (Math.atan2(x, y) * 180) / Math.PI))), C_HEX.yellow, 6)
    return () => drawn.forEach(l => l.remove())
  }, [state, balls, wall, park, anchor?.lat, anchor?.lon, anchor?.heading]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!base) return <p className="ov-empty">{park.name} has no map position yet.</p>
  const step = (k: 'x' | 'y' | 'turn', v: number) => setNudge(n => ({ ...n, [k]: n[k] + v }))
  return (
    <div>
      <div className="st-togs"><div className="ov-seg" role="group" aria-label="Camera">{(Object.keys(VIEWS) as View[]).map(k => <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>{VIEWS[k][0]}</button>)}</div>
        <div className="ov-seg" role="group" aria-label="Fence line"><button type="button" aria-pressed={wall} onClick={() => setWall(!wall)}>Fence line {wall ? 'on' : 'off'}</button></div></div>
      {state === 'failed' && <p className="ov-empty">Google’s map did not load. Check the key, its site restriction and billing.</p>}
      {state === 'loading' && <p className="ov-empty">Loading the real park…</p>}
      <div ref={host} className="st-park" style={state === 'failed' ? { display: 'none' } : undefined} />
      {process.env.NODE_ENV === 'development' && state === 'ready' && (
        <div className="st-togs"><div className="ov-seg" role="group" aria-label="Line up (local only)">
          {([['←', 'x', -10], ['→', 'x', 10], ['↑', 'y', 10], ['↓', 'y', -10], ['⟲', 'turn', -2], ['⟳', 'turn', 2]] as const).map(([l, k, v]) => <button key={l} type="button" onClick={() => step(k, v)}>{l}</button>)}
        </div><span className="ov-src">Line up (local only): {anchor.lat.toFixed(6)}, {anchor.lon.toFixed(6)}, heading {anchor.heading}</span></div>
      )}
      <p className="ov-src">Imagery from Google. Ball positions are laid over it from home plate and field direction taken from open data ({base.source === 'aerial' ? 'aerial photo' : base.source === 'field' ? 'mapped field' : 'rough for this park'}), so expect some offset.</p>
    </div>
  )
}
