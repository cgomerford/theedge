// src/lib/lab-profile/park-satellite.ts
//
// Shared ballpark satellite anchor math & live cross-tab alignment store.
// Used by both Team Defense and Satellite Send or Hold so any manual alignment
// saved to park-anchors.json immediately keeps every ballpark map in sync.

import ANCHORS_JSON from '@/lib/lab-profile/park-anchors.json'

export type ParkAnchor = {
  lat: number
  lon: number
  heading: number
  scale?: number
  source: string
}

export const SAT_ZOOM = 18
const FT_TO_M = 0.3048
const M_PER_DEG = 111_320

/** Indoor / closed-roof MLB stadiums where satellite tiles show a roof instead of the field.
 *  109 Chase Field (AZ), 139 Tropicana Field (TB), 140 Globe Life Field (TEX),
 *  141 Rogers Centre (TOR), 146 loanDepot park (MIA), 158 American Family Field (MIL). */
export const INDOOR_PARK_IDS = new Set<number>([109, 139, 140, 141, 146, 158])

export function isIndoorPark(teamId: number): boolean {
  return INDOOR_PARK_IDS.has(teamId)
}

const LIVE_OVERRIDES = new Map<string, ParkAnchor>()
const EVENT_NAME = 'x9-park-anchors-updated'

export function getParkAnchor(teamId: number): ParkAnchor | null {
  const key = String(teamId)
  const hit = LIVE_OVERRIDES.get(key)
  if (hit) return hit
  const base = (ANCHORS_JSON as Record<string, ParkAnchor>)[key]
  return base ?? null
}

export function getAllParkAnchors(): Record<string, ParkAnchor> {
  const base: Record<string, ParkAnchor> = { ...(ANCHORS_JSON as Record<string, ParkAnchor>) }
  for (const [k, v] of LIVE_OVERRIDES.entries()) {
    base[k] = v
  }
  return base
}

export function setLiveParkAnchor(teamId: number, anchor: ParkAnchor) {
  LIVE_OVERRIDES.set(String(teamId), anchor)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { teamId, anchor } }))
  }
}

export function subscribeParkAnchors(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = () => cb()
  window.addEventListener(EVENT_NAME, handler)
  return () => window.removeEventListener(EVENT_NAME, handler)
}

/** Web Mercator world pixel coordinate (at zoom z) for (lat, lon). */
export function mercatorPx(lat: number, lon: number, z: number = SAT_ZOOM): [number, number] {
  const worldSize = 256 * Math.pow(2, z)
  const rad = (lat * Math.PI) / 180
  const x = ((lon + 180) / 360) * worldSize
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * worldSize
  return [x, y]
}

/** Move (xFt toward 1B, yFt toward CF) from home plate anchor in WGS84. */
export function offsetLatLon(a: ParkAnchor, xFt: number, yFt: number): { lat: number; lon: number } {
  const h = (a.heading * Math.PI) / 180
  const east = (yFt * Math.sin(h) + xFt * Math.cos(h)) * FT_TO_M
  const north = (yFt * Math.cos(h) - xFt * Math.sin(h)) * FT_TO_M
  return {
    lat: a.lat + north / M_PER_DEG,
    lon: a.lon + east / (M_PER_DEG * Math.cos((a.lat * Math.PI) / 180)),
  }
}

/** Apply a field-frame nudge (dxFt right, dyFt up toward CF, dHeading deg, scaleMult) to produce a new ParkAnchor. */
export function applyAnchorNudge(
  base: ParkAnchor,
  nudge: { dxFt: number; dyFt: number; dHeading: number; scaleMult: number },
): ParkAnchor {
  // Moving the satellite image RIGHT by +dxFt means home plate sits further LEFT (-dxFt) on the ground.
  const shifted =
    nudge.dxFt !== 0 || nudge.dyFt !== 0
      ? offsetLatLon(base, -nudge.dxFt, -nudge.dyFt)
      : { lat: base.lat, lon: base.lon }
  const heading = ((base.heading + nudge.dHeading) % 360 + 360) % 360
  const rawScale = (base.scale ?? 1) * nudge.scaleMult
  const scale = Math.round(Math.max(0.85, Math.min(1.18, rawScale)) * 1000) / 1000
  return {
    lat: Math.round(shifted.lat * 1e7) / 1e7,
    lon: Math.round(shifted.lon * 1e7) / 1e7,
    heading: Math.round(heading * 100) / 100,
    ...(scale !== 1 ? { scale } : {}),
    source: base.source,
  }
}

/** Build an aligned Esri World Imagery satellite tile grid centered on the ballpark field. */
export function buildSatelliteTiles(anchor: ParkAnchor, svgPxPerFt: number, z: number = SAT_ZOOM) {
  const [homePxX, homePxY] = mercatorPx(anchor.lat, anchor.lon, z)
  const center = offsetLatLon(anchor, 0, 210)
  const [midPxX, midPxY] = mercatorPx(center.lat, center.lon, z)
  const startTx = Math.round(midPxX / 256) - 2
  const startTy = Math.round(midPxY / 256) - 2
  const metersPerTilePx = (156543.03392 * Math.cos((anchor.lat * Math.PI) / 180)) / Math.pow(2, z)
  const feetPerTilePx = metersPerTilePx / FT_TO_M
  const tileScale = feetPerTilePx * svgPxPerFt * (anchor.scale ?? 1)

  const tiles: { key: string; localX: number; localY: number; url: string }[] = []
  for (let dy = 0; dy < 4; dy++) {
    for (let dx = -1; dx < 5; dx++) {
      const tx = startTx + dx
      const ty = startTy + dy
      tiles.push({
        key: `${z}/${ty}/${tx}`,
        localX: tx * 256 - homePxX,
        localY: ty * 256 - homePxY,
        url: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`,
      })
    }
  }
  return { tileScale, tiles }
}
