import { describe, expect, it } from 'vitest'
import { parseSlicers, SLICER_DEFAULTS, writeSlicers } from './url-state'

describe('url-state', () => {
  it('empty URL gives defaults (Scout Brief, 15 games)', () => {
    expect(parseSlicers(new URLSearchParams(''))).toEqual(SLICER_DEFAULTS)
  })

  it('round-trips every slicer and keeps unrelated params', () => {
    const s = {
      entityScope: 'club:phillies',
      rollingWindow: '30g' as const,
      splitFilter: 'vsL' as const,
      explainMode: 'pro' as const,
      previewMode: 'trade_deadline' as const,
      activeSelection: { entityType: 'player' as const, entityId: '554430', signalId: 'speed_drop', pitchType: 'FF', outingDate: '2026-08-01' },
    }
    const url = writeSlicers(new URLSearchParams('v=3'), s)
    expect(url.get('v')).toBe('3')
    expect(parseSlicers(url)).toEqual(s)
  })

  it('leaves defaults out of the URL', () => {
    expect(writeSlicers(new URLSearchParams('v=3'), SLICER_DEFAULTS).toString()).toBe('v=3')
  })

  it('rejects junk values', () => {
    const p = parseSlicers(new URLSearchParams('scope=<script>&win=99g&split=x&view=dark&preview=lockout&sel=bad'))
    expect(p).toEqual(SLICER_DEFAULTS)
  })

  it('selection with empty parts', () => {
    expect(parseSlicers(new URLSearchParams('sel=team.143.-.-.-')).activeSelection).toEqual({
      entityType: 'team', entityId: '143', signalId: null, pitchType: null, outingDate: null,
    })
  })
})
