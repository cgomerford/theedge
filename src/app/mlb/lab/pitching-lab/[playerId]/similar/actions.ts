'use server'

// src/app/mlb/lab/pitching-lab/[playerId]/similar/actions.ts
//
// Headshots for the Similar pitchers PNG, as data URIs, so the export never hits a cross-origin block. Pro only (the export is Pro): a free reader gets {} and no work is done. Only MLB's own image host is fetched, for
// at most six player ids; a photo that cannot be fetched is simply missing from the result, never replaced.

import { isProViewer } from '@/lib/require-pro'
import { espnHeadshotUrl } from '@/lib/espn-headshot'
import { headshotUrl } from '@/lib/mlb-assets'
import { log } from '@/lib/log'
import { getMovementCells, type MovementCellsPayload } from '@/lib/pitch-shape/data'
import type { Hand } from '@/lib/pitch-shape/model'

export async function similarExportImages(ids: number[]): Promise<Record<number, string>> {
  const allowed = (await isProViewer()) || process.env.NODE_ENV === 'development'
  if (!allowed) return {}
  const out: Record<number, string> = {}
  await Promise.all(ids.filter(i => Number.isInteger(i) && i > 0).slice(0, 12).map(async id => {
    const candidates = [espnHeadshotUrl(id), headshotUrl(id, 240)].filter((u): u is string => Boolean(u))
    for (const url of candidates) {
      try {
        const res = await fetch(url)
        if (!res.ok) continue
        const ct = res.headers.get('content-type') ?? 'image/png'
        if (!ct.startsWith('image/')) continue
        out[id] = `data:${ct};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`
        return
      } catch (e) {
        log.error('similarExportImages', 'fetch failed for ' + id + ': ' + (e instanceof Error ? e.message : String(e)))
      }
    }
  }))
  return out
}

/**
 * The MLB league movement map (the Pitch Shape Lab's whiff map) around each of his pitches, for the trade-reaction card. Pro only, like the export: a free reader gets {} and nothing is loaded. MLB maps for every level,
 * because his comps are MLB pitchers and the card places his pitch among MLB pitches of the same type. At most six pitch types; a type with no map is simply missing.
 */
export async function similarShapeMaps(hand: 'R' | 'L', pitches: { type: string; hb: number; ivb: number }[]): Promise<Record<string, MovementCellsPayload>> {
  if (!(await isProViewer())) return {}
  const out: Record<string, MovementCellsPayload> = {}
  await Promise.all(pitches.filter(p => /^[A-Z]{2}$/.test(p.type) && Number.isFinite(p.hb) && Number.isFinite(p.ivb)).slice(0, 6).map(async p => {
    try {
      const m = await getMovementCells(p.type, hand as Hand, p.hb, p.ivb, 7)
      if (m) out[p.type] = m
    } catch (e) { log.error('similarShapeMaps', 'map failed for ' + p.type + ': ' + (e instanceof Error ? e.message : String(e))) }
  }))
  return out
}
