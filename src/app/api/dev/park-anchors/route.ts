// src/app/api/dev/park-anchors/route.ts
//
// Local development endpoint allowing manual ballpark satellite alignment
// adjustments to be saved directly back to src/lib/lab-profile/park-anchors.json.
// Strictly disabled in production (returns 403).

import { NextResponse } from 'next/server'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const ANCHORS_PATH = path.join(process.cwd(), 'src/lib/lab-profile/park-anchors.json')

type AnchorEntry = {
  lat: number
  lon: number
  heading: number
  scale?: number
  source: string
}

export async function POST(req: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ error: 'Only available in local development' }, { status: 403 })
  }

  let body: { teamId?: unknown; lat?: unknown; lon?: unknown; heading?: unknown; scale?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const teamId = Number(body.teamId)
  const lat = Number(body.lat)
  const lon = Number(body.lon)
  const heading = Number(body.heading)
  const scale = body.scale == null ? 1 : Number(body.scale)

  if (
    !Number.isInteger(teamId) ||
    teamId < 100 ||
    teamId > 200 ||
    !Number.isFinite(lat) ||
    lat < 18 ||
    lat > 60 ||
    !Number.isFinite(lon) ||
    lon < -140 ||
    lon > -60 ||
    !Number.isFinite(heading) ||
    !Number.isFinite(scale) ||
    scale < 0.8 ||
    scale > 1.25
  ) {
    return NextResponse.json({ error: 'Invalid coordinates or scale' }, { status: 400 })
  }

  try {
    const raw = await readFile(ANCHORS_PATH, 'utf8')
    const anchors = JSON.parse(raw) as Record<string, AnchorEntry>
    const normalizedHeading = Math.round((((heading % 360) + 360) % 360) * 100) / 100
    const normalizedScale = Math.round(scale * 1000) / 1000
    const nextEntry: AnchorEntry = {
      lat: Math.round(lat * 1e7) / 1e7,
      lon: Math.round(lon * 1e7) / 1e7,
      heading: normalizedHeading,
      ...(normalizedScale !== 1 ? { scale: normalizedScale } : {}),
      source: 'manual',
    }
    anchors[String(teamId)] = nextEntry
    await writeFile(ANCHORS_PATH, `${JSON.stringify(anchors, null, 2)}\n`, 'utf8')
    return NextResponse.json({ ok: true, teamId, anchor: nextEntry })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to write park-anchors.json' },
      { status: 500 },
    )
  }
}
