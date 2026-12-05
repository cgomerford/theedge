import { NextResponse } from 'next/server'
import { log } from '@/lib/log'
import { publicJson } from '@/lib/cache-headers'
import { withSavantCache } from '@/lib/savant-cache'

function parseCSVLine(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      inQuotes = !inQuotes
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  cells.push(current.trim())
  return cells
}

type SprayBall = { x: number; y: number; events: string; bb_type: string }

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const playerId = searchParams.get('playerId') ?? ''
  const rawSeason = searchParams.get('season') ?? new Date().getFullYear().toString()

  if (!/^\d{5,7}$/.test(playerId)) return NextResponse.json({ error: 'valid playerId required' }, { status: 400 })
  if (!/^\d{4}$/.test(rawSeason)) return NextResponse.json({ error: 'valid season required' }, { status: 400 })

  const url = [
    'https://baseballsavant.mlb.com/statcast_search/csv',
    `?player_id=${playerId}&player_type=batter&season=${rawSeason}&type=batter&game_type=R&csv=true`,
  ].join('')

  try {
    const balls = await withSavantCache<SprayBall[]>(`spray-chart:v1:${playerId}:${rawSeason}`, 21600, async () => {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TheEdge/1.0)', 'Accept': 'text/csv,*/*' },
        cache: 'no-store',
        signal: AbortSignal.timeout(25000),
      })
      if (!res.ok) return []

      const text  = await res.text()
      const lines = text.trim().split('\n')
      if (lines.length < 2) return []

      const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase())
      const hcxIdx  = headers.indexOf('hc_x')
      const hcyIdx  = headers.indexOf('hc_y')
      const evtIdx  = headers.indexOf('events')
      const bbIdx   = headers.indexOf('bb_type')

      log.debug('spray-chart', `hcx=${hcxIdx} hcy=${hcyIdx} evt=${evtIdx} bb=${bbIdx}`)

      if (hcxIdx === -1 || hcyIdx === -1) return []

      const parsed: SprayBall[] = []

      for (let i = 1; i < lines.length; i++) {
        const cells   = parseCSVLine(lines[i])
        const bb_type = cells[bbIdx] ?? ''
        if (!bb_type || bb_type === 'null') continue
        const hc_x = parseFloat(cells[hcxIdx])
        const hc_y = parseFloat(cells[hcyIdx])
        if (isNaN(hc_x) || isNaN(hc_y) || hc_x === 0) continue
        parsed.push({ x: hc_x, y: hc_y, events: cells[evtIdx] ?? '', bb_type })
      }

      log.debug('spray-chart', `${parsed.length} balls parsed for player ${playerId}`)
      return parsed
    })

    return publicJson({ balls }, 21600)
  } catch (err) {
    log.error('spray-chart', 'spray-chart failed', err)
    return NextResponse.json({ balls: [] })
  }
}