'use client'

// src/components/defense-lab/SatelliteAlignerBar.tsx
//
// Interactive Manual Ballpark Satellite Aligner:
//   - Fine & coarse pan (ft), rotation (deg), and zoom scale controls
//   - Keyboard shortcuts while open: Arrows (2ft), Shift+Arrows (10ft), [ / ] (0.5 deg), Shift+[ / ] (2 deg)
//   - Direct Save to src/lib/lab-profile/park-anchors.json (in local dev) + Copy JSON + "Next unaligned park" stepper.

import { useEffect, useState } from 'react'
import { C } from '@/components/team/ui'
import PARKS from '@/lib/lab-profile/parks.json'
import {
  getAllParkAnchors,
  isIndoorPark,
  setLiveParkAnchor,
  type ParkAnchor,
} from '@/lib/lab-profile/park-satellite'

const BLUE_PRIMARY = C.orange
const BLUE_TINT = C.orangeTint
const BLUE_INK = C.orangeText

export type AnchorNudge = {
  dxFt: number
  dyFt: number
  dHeading: number
  scaleMult: number
}

export const ZERO_NUDGE: AnchorNudge = { dxFt: 0, dyFt: 0, dHeading: 0, scaleMult: 1 }

export default function SatelliteAlignerBar({
  parkTeamId,
  parkName,
  resolvedAnchor,
  nudge,
  onChangeNudge,
  onResetNudge,
  onSelectPark,
  dimOverlay,
  onToggleDimOverlay,
}: {
  parkTeamId: number
  parkName: string
  resolvedAnchor: ParkAnchor
  nudge: AnchorNudge
  onChangeNudge: (updater: (prev: AnchorNudge) => AnchorNudge) => void
  onResetNudge: () => void
  onSelectPark?: (teamId: number) => void
  dimOverlay?: boolean
  onToggleDimOverlay?: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const allAnchors = getAllParkAnchors()
  const outdoorParks = PARKS.filter(p => !isIndoorPark(p.teamId))
  const manualCount = outdoorParks.filter(p => {
    const src = allAnchors[String(p.teamId)]?.source
    return src === 'manual' || src === 'traced'
  }).length
  const nextUnaligned = outdoorParks.find(p => {
    const src = allAnchors[String(p.teamId)]?.source
    return p.teamId !== parkTeamId && src !== 'manual' && src !== 'traced'
  })

  // Keyboard shortcuts while the manual aligner is open
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      const stepFt = e.shiftKey ? 10 : 2
      const stepDeg = e.shiftKey ? 2 : 0.5
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        onChangeNudge(prev => ({ ...prev, dxFt: prev.dxFt - stepFt }))
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        onChangeNudge(prev => ({ ...prev, dxFt: prev.dxFt + stepFt }))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        onChangeNudge(prev => ({ ...prev, dyFt: prev.dyFt + stepFt }))
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        onChangeNudge(prev => ({ ...prev, dyFt: prev.dyFt - stepFt }))
      } else if (e.key === '[') {
        e.preventDefault()
        onChangeNudge(prev => ({ ...prev, dHeading: Math.round((prev.dHeading - stepDeg) * 100) / 100 }))
      } else if (e.key === ']') {
        e.preventDefault()
        onChangeNudge(prev => ({ ...prev, dHeading: Math.round((prev.dHeading + stepDeg) * 100) / 100 }))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onChangeNudge])

  const handleSave = async () => {
    setSaving(true)
    setStatus(null)
    setError(null)
    try {
      const res = await fetch('/api/dev/park-anchors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamId: parkTeamId,
          lat: resolvedAnchor.lat,
          lon: resolvedAnchor.lon,
          heading: resolvedAnchor.heading,
          scale: resolvedAnchor.scale ?? 1,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; anchor?: ParkAnchor; error?: string }
      if (!res.ok || !json.ok || !json.anchor) {
        setError(json.error ?? 'Save is only available in local dev. Use Copy JSON instead.')
      } else {
        setLiveParkAnchor(parkTeamId, json.anchor)
        onResetNudge()
        setStatus(`Saved ${parkName} to park-anchors.json`)
      }
    } catch {
      setError('Could not reach dev save endpoint. Use Copy JSON.')
    } finally {
      setSaving(false)
    }
  }

  const handleCopyJson = async () => {
    const snippet = `"${parkTeamId}": ${JSON.stringify({
      lat: resolvedAnchor.lat,
      lon: resolvedAnchor.lon,
      heading: resolvedAnchor.heading,
      ...(resolvedAnchor.scale && resolvedAnchor.scale !== 1 ? { scale: resolvedAnchor.scale } : {}),
      source: 'manual',
    })}`
    try {
      await navigator.clipboard.writeText(snippet)
      setStatus('Copied anchor JSON to clipboard')
      setError(null)
    } catch {
      setError('Clipboard blocked; check coordinates below')
    }
  }

  const btnStyle = {
    minHeight: 32,
    padding: '0 8px',
    borderRadius: 6,
    border: `1px solid ${C.lineStrong}`,
    background: '#FFFFFF',
    color: C.ink,
    fontWeight: 700,
    fontSize: 11.5,
    cursor: 'pointer',
    fontFamily: 'inherit',
  } as const

  const isDirty = nudge.dxFt !== 0 || nudge.dyFt !== 0 || nudge.dHeading !== 0 || Math.abs(nudge.scaleMult - 1) > 0.0005

  return (
    <div
      style={{
        display: 'grid',
        gap: 10,
        padding: '12px 14px',
        background: C.soft,
        border: `1px solid ${C.orangeBorder}`,
        borderRadius: 8,
        fontSize: 12,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div>
          <b style={{ color: BLUE_INK }}>Manual Satellite Aligner · {parkName}</b>
          <span style={{ color: C.mute, marginLeft: 8, fontSize: 11.5 }}>
            Drag directly on the map or use Arrow keys (Shift = 10ft) &amp; [ / ] to rotate
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 800,
              padding: '3px 8px',
              borderRadius: 99,
              background: BLUE_TINT,
              color: BLUE_INK,
            }}
          >
            {manualCount} / {outdoorParks.length} outdoor parks aligned
          </span>
          {onToggleDimOverlay && (
            <button
              type="button"
              aria-pressed={dimOverlay}
              onClick={onToggleDimOverlay}
              style={{
                ...btnStyle,
                borderColor: dimOverlay ? BLUE_PRIMARY : C.lineStrong,
                background: dimOverlay ? BLUE_TINT : '#FFFFFF',
                color: dimOverlay ? BLUE_INK : C.ink,
              }}
            >
              {dimOverlay ? 'Overlay dimmed' : 'Dim overlay'}
            </button>
          )}
        </div>
      </div>

      {/* Pan, Rotate, and Scale Controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        {/* Pan */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 800, fontSize: 11, color: C.mute, textTransform: 'uppercase' }}>Pan</span>
          <button type="button" style={btnStyle} onClick={() => onChangeNudge(p => ({ ...p, dxFt: p.dxFt - 5 }))}>← 5ft</button>
          <button type="button" style={btnStyle} onClick={() => onChangeNudge(p => ({ ...p, dxFt: p.dxFt - 1 }))}>← 1</button>
          <button type="button" style={btnStyle} onClick={() => onChangeNudge(p => ({ ...p, dxFt: p.dxFt + 1 }))}>1 →</button>
          <button type="button" style={btnStyle} onClick={() => onChangeNudge(p => ({ ...p, dxFt: p.dxFt + 5 }))}>5ft →</button>
          <button type="button" style={btnStyle} onClick={() => onChangeNudge(p => ({ ...p, dyFt: p.dyFt + 5 }))}>↑ 5ft</button>
          <button type="button" style={btnStyle} onClick={() => onChangeNudge(p => ({ ...p, dyFt: p.dyFt + 1 }))}>↑ 1</button>
          <button type="button" style={btnStyle} onClick={() => onChangeNudge(p => ({ ...p, dyFt: p.dyFt - 1 }))}>↓ 1</button>
          <button type="button" style={btnStyle} onClick={() => onChangeNudge(p => ({ ...p, dyFt: p.dyFt - 5 }))}>↓ 5ft</button>
        </div>

        {/* Rotate */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 800, fontSize: 11, color: C.mute, textTransform: 'uppercase' }}>Rotate</span>
          <button type="button" style={btnStyle} onClick={() => onChangeNudge(p => ({ ...p, dHeading: Math.round((p.dHeading - 2) * 100) / 100 }))}>-2°</button>
          <button type="button" style={btnStyle} onClick={() => onChangeNudge(p => ({ ...p, dHeading: Math.round((p.dHeading - 0.25) * 100) / 100 }))}>-0.25°</button>
          <button type="button" style={btnStyle} onClick={() => onChangeNudge(p => ({ ...p, dHeading: Math.round((p.dHeading + 0.25) * 100) / 100 }))}>+0.25°</button>
          <button type="button" style={btnStyle} onClick={() => onChangeNudge(p => ({ ...p, dHeading: Math.round((p.dHeading + 2) * 100) / 100 }))}>+2°</button>
        </div>

        {/* Scale */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontWeight: 800, fontSize: 11, color: C.mute, textTransform: 'uppercase' }}>Scale</span>
          <input
            type="range"
            min={0.9}
            max={1.12}
            step={0.005}
            value={resolvedAnchor.scale ?? 1}
            onChange={e => {
              const targetScale = Number(e.target.value)
              const baseScale = (resolvedAnchor.scale ?? 1) / (nudge.scaleMult || 1)
              onChangeNudge(p => ({ ...p, scaleMult: targetScale / (baseScale || 1) }))
            }}
            style={{ width: 92, accentColor: BLUE_PRIMARY }}
          />
          <span style={{ fontWeight: 700, minWidth: 38 }}>{(resolvedAnchor.scale ?? 1).toFixed(3)}x</span>
        </div>
      </div>

      {/* Save & Coordinate Footer */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 6, borderTop: `1px solid ${C.line}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            style={{
              ...btnStyle,
              minHeight: 36,
              padding: '0 12px',
              background: BLUE_PRIMARY,
              borderColor: BLUE_PRIMARY,
              color: '#FFFFFF',
              opacity: saving ? 0.65 : 1,
            }}
          >
            {saving ? 'Saving...' : 'Save to park-anchors.json'}
          </button>
          <button type="button" onClick={handleCopyJson} style={{ ...btnStyle, minHeight: 36, padding: '0 10px' }}>
            Copy JSON
          </button>
          <button
            type="button"
            disabled={!isDirty}
            onClick={onResetNudge}
            style={{ ...btnStyle, minHeight: 36, padding: '0 10px', opacity: isDirty ? 1 : 0.45 }}
          >
            Reset
          </button>
          {onSelectPark && nextUnaligned && (
            <button
              type="button"
              onClick={() => {
                onResetNudge()
                onSelectPark(nextUnaligned.teamId)
                setStatus(null)
                setError(null)
              }}
              style={{ ...btnStyle, minHeight: 36, padding: '0 10px', borderColor: BLUE_PRIMARY, color: BLUE_INK }}
            >
              Next unaligned ({nextUnaligned.name}) →
            </button>
          )}
        </div>

        <div style={{ fontSize: 11, color: C.mute }}>
          lat {resolvedAnchor.lat.toFixed(6)} · lon {resolvedAnchor.lon.toFixed(6)} · hdg {resolvedAnchor.heading.toFixed(2)}° · src {resolvedAnchor.source}
        </div>
      </div>

      {status && <div style={{ fontSize: 12, fontWeight: 700, color: '#15803D' }}>{status}</div>}
      {error && <div style={{ fontSize: 12, fontWeight: 700, color: '#DC2626' }}>{error}</div>}
    </div>
  )
}
