'use client'

// src/components/me/nerve/MeGeoMap.tsx
//
// Interactive Zoomable Geographic & Division Heatmap for My x9Lab:
// Plots every followed MLB and Minor League player and club on a real North America
// Web Mercator map (USGS public-domain satellite tiles, matching Pitching Lab CareerJourney)
// with smooth Zoom (+ / - / Reset / Focus club), wheel zoom, drag-to-pan, dynamic high-res
// satellite tiles (z=3..11), and screen-pixel-consistent markers so tight clusters never blur.
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { C, C_HEX, SANS } from '@/components/team/ui'
import { teamLogoUrl } from '@/lib/mlb'
import { labPath, playerPath } from '@/lib/player-slug'
import type { GeoClubCluster } from '@/lib/me-geo'

type ViewMode = 'physical' | 'divisions'
type MapLayer = 'satellite' | 'clean'
type Cam = { x: number; y: number; w: number }

const WORLD = 4096
const px = (lng: number) => ((lng + 180) / 360) * WORLD
const py = (lat: number) => (0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) * WORLD
const TILES = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile'

const DEFAULT_CAM: Cam = { x: px(-95.5), y: py(38.2), w: 740 }
const MIN_W = 14 // tight city / ballpark zoom
const MAX_W = 1100 // full North America zoom

function tilesFor(cam: Cam, h: number, z: number) {
  const n = 2 ** z
  const size = WORLD / n
  const out: { key: string; href: string; x: number; y: number; size: number }[] = []
  for (let tx = Math.max(0, Math.floor((cam.x - cam.w / 2) / size)); tx <= Math.min(n - 1, Math.floor((cam.x + cam.w / 2) / size)); tx++) {
    for (let ty = Math.max(0, Math.floor((cam.y - h / 2) / size)); ty <= Math.min(n - 1, Math.floor((cam.y + h / 2) / size)); ty++) {
      out.push({ key: `${z}/${ty}/${tx}`, href: `${TILES}/${z}/${ty}/${tx}`, x: tx * size, y: ty * size, size })
    }
  }
  return out
}

const DIVISIONS: { league: 'AL' | 'NL'; division: 'East' | 'Central' | 'West'; label: string }[] = [
  { league: 'AL', division: 'East', label: 'AL East' },
  { league: 'AL', division: 'Central', label: 'AL Central' },
  { league: 'AL', division: 'West', label: 'AL West' },
  { league: 'NL', division: 'East', label: 'NL East' },
  { league: 'NL', division: 'Central', label: 'NL Central' },
  { league: 'NL', division: 'West', label: 'NL West' },
]

export default function MeGeoMap({
  clusters,
  totalPlayers,
}: {
  clusters: GeoClubCluster[]
  totalPlayers: number
}) {
  const [mode, setMode] = useState<ViewMode>('physical')
  const [layer, setLayer] = useState<MapLayer>('satellite')
  const [levelFilter, setLevelFilter] = useState<'all' | 'MLB' | 'MiLB'>('all')
  const [selectedKey, setSelectedKey] = useState<string | null>(clusters[0]?.key ?? null)

  // Camera state with smooth easing + drag-to-pan + wheel zoom
  const [targetCam, setTargetCam] = useState<Cam>(DEFAULT_CAM)
  const [cam, setCam] = useState<Cam>(DEFAULT_CAM)
  const camRef = useRef<Cam>(DEFAULT_CAM)
  const svgRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<{ startX: number; startY: number; cam: Cam; moved: boolean } | null>(null)
  const [box, setBox] = useState({ w: 740, h: 420 })

  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width && entry.contentRect.height) {
        setBox({ w: entry.contentRect.width, h: entry.contentRect.height })
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [mode])

  useEffect(() => {
    const from = camRef.current
    const t0 = performance.now()
    const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const step = (t: number) => {
      const k = still ? 1 : Math.min(1, (t - t0) / 360)
      const e = 1 - (1 - k) ** 3
      const next: Cam = {
        x: from.x + (targetCam.x - from.x) * e,
        y: from.y + (targetCam.y - from.y) * e,
        w: from.w + (targetCam.w - from.w) * e,
      }
      camRef.current = next
      setCam(next)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [targetCam])

  const filtered = useMemo(
    () =>
      clusters.filter(c => {
        if (levelFilter === 'MLB') return c.level === 'MLB'
        if (levelFilter === 'MiLB') return c.level !== 'MLB'
        return true
      }),
    [clusters, levelFilter],
  )

  const active = filtered.find(c => c.key === selectedKey) ?? filtered[0] ?? null

  const zoomBy = (factor: number, anchor?: { x: number; y: number }) => {
    setTargetCam(prev => {
      const nextW = Math.max(MIN_W, Math.min(MAX_W, prev.w * factor))
      if (!anchor) return { ...prev, w: nextW }
      const ratio = nextW / prev.w
      return {
        x: anchor.x - (anchor.x - prev.x) * ratio,
        y: anchor.y - (anchor.y - prev.y) * ratio,
        w: nextW,
      }
    })
  }

  const focusClub = (c: GeoClubCluster) => {
    setSelectedKey(c.key)
    setTargetCam({ x: px(c.lng), y: py(c.lat), w: 95 })
  }

  const resetCam = () => setTargetCam(DEFAULT_CAM)

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest('[data-marker="1"]')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { startX: e.clientX, startY: e.clientY, cam: camRef.current, moved: false }
  }

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current
    if (!d) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true
    const scale = d.cam.w / Math.max(1, box.w)
    const next: Cam = {
      x: Math.max(200, Math.min(WORLD - 200, d.cam.x - dx * scale)),
      y: Math.max(200, Math.min(WORLD - 200, d.cam.y - dy * scale)),
      w: d.cam.w,
    }
    camRef.current = next
    setCam(next)
    setTargetCam(next)
  }

  const onPointerUp = () => {
    dragRef.current = null
  }

  const onWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault()
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return
    const relX = (e.clientX - rect.left) / rect.width - 0.5
    const relY = (e.clientY - rect.top) / rect.height - 0.5
    const h = (cam.w * box.h) / Math.max(1, box.w)
    const anchor = { x: cam.x + relX * cam.w, y: cam.y + relY * h }
    zoomBy(e.deltaY > 0 ? 1.25 : 0.78, anchor)
  }

  const s = cam.w / Math.max(1, box.w) // map units per screen pixel
  const h = (cam.w * box.h) / Math.max(1, box.w)
  const z = Math.max(3, Math.min(11, Math.round(Math.log2(WORLD / (256 * Math.max(0.01, s))))))
  const coarseTiles = useMemo(() => tilesFor(cam, h, Math.min(4, z)), [cam, h, z])
  const detailTiles = useMemo(() => (z > 4 ? tilesFor(cam, h, z) : []), [cam, h, z])

  const summary = useMemo(() => {
    let mlb = 0
    let milb = 0
    const states = new Set<string>()
    for (const c of clusters) {
      if (c.state) states.add(c.state)
      if (c.level === 'MLB') mlb += c.players.length
      else milb += c.players.length
    }
    return { parks: clusters.length, mlb, milb, states: states.size }
  }, [clusters])

  const markerFill = (c: GeoClubCluster) => {
    if (c.heatingCount > c.coolingCount) return C_HEX.good
    if (c.coolingCount > c.heatingCount) return C_HEX.blue
    if (c.level !== 'MLB') return '#B45309'
    return C_HEX.orange
  }

  const zoomPct = Math.round((DEFAULT_CAM.w / cam.w) * 100)

  return (
    <section id="geo-map" className="mn-card" aria-label="Geographic and division heatmap of followed players">
      <div className="mn-card-head">
        <div>
          <p className="mn-kick">Roster geography and division map</p>
          <h2>Where your follows play across baseball</h2>
          <p className="mn-subtext">
            {summary.parks > 0
              ? `${totalPlayers} followed players across ${summary.parks} ballparks in ${summary.states} states and provinces (${summary.mlb} MLB, ${summary.milb} MiLB).`
              : 'Follow players or clubs to plot their ballparks, divisions, and minor league affiliates.'}
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div className="mn-seg" role="group" aria-label="Map view mode">
            <button type="button" aria-pressed={mode === 'physical'} onClick={() => setMode('physical')}>
              Physical map
            </button>
            <button type="button" aria-pressed={mode === 'divisions'} onClick={() => setMode('divisions')}>
              Divisions and levels
            </button>
          </div>
          {mode === 'physical' && (
            <div className="mn-seg" role="group" aria-label="Level filter">
              {(['all', 'MLB', 'MiLB'] as const).map(lv => (
                <button key={lv} type="button" aria-pressed={levelFilter === lv} onClick={() => setLevelFilter(lv)}>
                  {lv === 'all' ? 'All levels' : lv}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {clusters.length === 0 ? (
        <p className="mn-subtext" style={{ padding: '16px 0' }}>
          No clubs or players mapped yet. Once you follow MLB or MiLB players, every ballpark and division concentration appears here.
        </p>
      ) : mode === 'physical' ? (
        <div className="mn-geo-split">
          <div style={{ position: 'relative', border: `1px solid ${C.lineStrong}`, borderRadius: 6, overflow: 'hidden', background: C.sand }}>
            {/* Map Zoom, Focus & Layer Controls */}
            <div style={{ position: 'absolute', top: 10, left: 10, zIndex: 3, display: 'flex', gap: 4 }}>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => zoomBy(0.62)}
                style={{
                  minWidth: 40,
                  minHeight: 40,
                  borderRadius: 6,
                  border: `1px solid ${C.lineStrong}`,
                  background: 'rgba(255,255,255,.94)',
                  color: C.ink,
                  fontFamily: SANS,
                  fontSize: 18,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                +
              </button>
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => zoomBy(1.55)}
                style={{
                  minWidth: 40,
                  minHeight: 40,
                  borderRadius: 6,
                  border: `1px solid ${C.lineStrong}`,
                  background: 'rgba(255,255,255,.94)',
                  color: C.ink,
                  fontFamily: SANS,
                  fontSize: 18,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                −
              </button>
              <button
                type="button"
                onClick={resetCam}
                style={{
                  minHeight: 40,
                  padding: '0 10px',
                  borderRadius: 6,
                  border: `1px solid ${C.lineStrong}`,
                  background: 'rgba(255,255,255,.94)',
                  color: C.ink,
                  fontFamily: SANS,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Reset ({zoomPct}%)
              </button>
              {active && (
                <button
                  type="button"
                  onClick={() => focusClub(active)}
                  style={{
                    minHeight: 40,
                    padding: '0 10px',
                    borderRadius: 6,
                    border: `1px solid ${C.orangeBorder}`,
                    background: 'rgba(255,244,239,.95)',
                    color: C.orangeText,
                    fontFamily: SANS,
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Zoom to {active.abbrev}
                </button>
              )}
            </div>

            <div style={{ position: 'absolute', top: 10, right: 10, zIndex: 3, display: 'flex', gap: 4 }}>
              <button
                type="button"
                onClick={() => setLayer(layer === 'satellite' ? 'clean' : 'satellite')}
                style={{
                  minHeight: 40,
                  padding: '0 10px',
                  borderRadius: 6,
                  border: `1px solid ${C.lineStrong}`,
                  background: 'rgba(255,255,255,.94)',
                  color: C.ink,
                  fontFamily: SANS,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {layer === 'satellite' ? 'Light map' : 'Satellite'}
              </button>
            </div>

            <svg
              ref={svgRef}
              viewBox={`${cam.x - cam.w / 2} ${cam.y - h / 2} ${cam.w} ${h}`}
              width="100%"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onWheel={onWheel}
              style={{
                display: 'block',
                height: 390,
                background: layer === 'satellite' ? '#243038' : C_HEX.sand,
                cursor: 'grab',
                touchAction: 'none',
              }}
              role="img"
              aria-label={`Zoomable map of ${filtered.length} followed ballparks across North America`}
            >
              {layer === 'satellite' ? (
                <>
                  {coarseTiles.map(t => (
                    <image key={`c-${t.key}`} href={t.href} x={t.x} y={t.y} width={t.size} height={t.size} preserveAspectRatio="none" />
                  ))}
                  {detailTiles.map(t => (
                    <image key={`d-${t.key}`} href={t.href} x={t.x} y={t.y} width={t.size} height={t.size} preserveAspectRatio="none" />
                  ))}
                  <rect
                    x={cam.x - cam.w / 2}
                    y={cam.y - h / 2}
                    width={cam.w}
                    height={h}
                    fill="rgba(250,248,243,0.14)"
                    pointerEvents="none"
                  />
                </>
              ) : (
                <>
                  {[-125, -120, -115, -110, -105, -100, -95, -90, -85, -80, -75, -70].map(lng => (
                    <line
                      key={lng}
                      x1={px(lng)}
                      y1={cam.y - h / 2}
                      x2={px(lng)}
                      y2={cam.y + h / 2}
                      stroke={C_HEX.lineStrong}
                      strokeWidth={s}
                    />
                  ))}
                  {[25, 30, 35, 40, 45, 50].map(lat => (
                    <line
                      key={lat}
                      x1={cam.x - cam.w / 2}
                      y1={py(lat)}
                      x2={cam.x + cam.w / 2}
                      y2={py(lat)}
                      stroke={C_HEX.lineStrong}
                      strokeWidth={s}
                    />
                  ))}
                </>
              )}

              {filtered.map(c => {
                const cx = px(c.lng)
                const cy = py(c.lat)
                const isSel = active?.key === c.key
                const count = Math.max(1, c.players.length)
                // Keep marker size consistent in real screen pixels regardless of zoom level
                const rPx = Math.min(20, 9 + Math.sqrt(count) * 3.6)
                const r = rPx * s
                const fill = markerFill(c)
                return (
                  <g
                    key={c.key}
                    data-marker="1"
                    transform={`translate(${cx.toFixed(2)}, ${cy.toFixed(2)})`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedKey(c.key)}
                    onDoubleClick={() => focusClub(c)}
                    role="button"
                    tabIndex={0}
                    aria-label={`${c.teamName}, ${c.city} ${c.state}, ${c.players.length} followed players`}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelectedKey(c.key)
                      }
                    }}
                  >
                    {isSel && <circle r={r + 5 * s} fill="none" stroke="#FFFFFF" strokeWidth={2.5 * s} />}
                    <circle r={r} fill={fill} fillOpacity="0.93" stroke="#FFFFFF" strokeWidth={(isSel ? 2.5 : 1.5) * s} />
                    <text
                      y={3.5 * s}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize={(rPx > 12 ? 10.5 : 9) * s}
                      fontWeight="800"
                      style={{ pointerEvents: 'none' }}
                    >
                      {c.players.length > 0 ? c.players.length : c.abbrev}
                    </text>
                    {cam.w < 240 && (
                      <text
                        y={r + 12 * s}
                        textAnchor="middle"
                        fill={layer === 'satellite' ? '#FFFFFF' : C_HEX.ink}
                        fontSize={10.5 * s}
                        fontWeight="800"
                        stroke={layer === 'satellite' ? 'rgba(0,0,0,0.65)' : 'none'}
                        strokeWidth={2.5 * s}
                        paintOrder="stroke"
                        style={{ pointerEvents: 'none' }}
                      >
                        {c.abbrev}
                      </text>
                    )}
                  </g>
                )
              })}
            </svg>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px 14px',
                padding: '8px 12px',
                background: C.card,
                borderTop: `1px solid ${C.line}`,
                fontSize: 11.5,
                color: C.body,
              }}
            >
              <span>
                <i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: C_HEX.orange, marginRight: 5 }} />
                MLB cluster
              </span>
              <span>
                <i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: '#B45309', marginRight: 5 }} />
                MiLB affiliate
              </span>
              <span>
                <i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: C_HEX.good, marginRight: 5 }} />
                Net heating
              </span>
              <span>
                <i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: C_HEX.blue, marginRight: 5 }} />
                Net cooling
              </span>
              <span style={{ marginLeft: 'auto', color: C.faint }}>Scroll or use +/− to zoom · drag to pan · double-click park to focus</span>
            </div>
          </div>

          {/* Selected Venue / Club Inspector */}
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, background: C.cream, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {active ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {active.level === 'MLB' && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={teamLogoUrl(active.teamId)} alt="" width={32} height={32} style={{ objectFit: 'contain' }} />
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 16, fontWeight: 800, color: C.ink, lineHeight: 1.15 }}>{active.teamName}</div>
                    <div style={{ fontSize: 12, color: C.mute }}>
                      {active.venue} · {[active.city, active.state].filter(Boolean).join(', ')}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: C.orangeText }}>{active.level}</div>
                    {active.record && <div style={{ fontSize: 11.5, color: C.body }}>{active.record}</div>}
                  </div>
                </div>

                <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 10, display: 'grid', gap: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>
                    Followed players here ({active.players.length})
                  </div>
                  {active.players.length === 0 ? (
                    <p className="mn-subtext">Followed club with no individually followed players on this roster yet.</p>
                  ) : (
                    active.players.map(pl => (
                      <div
                        key={pl.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '8px 10px',
                          background: C.card,
                          border: `1px solid ${C.line}`,
                          borderRadius: 6,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <Link
                            href={playerPath(pl.id, pl.name)}
                            style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, textDecoration: 'none', display: 'block' }}
                          >
                            {pl.name}
                          </Link>
                          <span style={{ fontSize: 11.5, color: C.mute }}>
                            {[pl.pos, pl.headlineStat].filter(Boolean).join(' · ')}
                          </span>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          {pl.signal && (
                            <div style={{ fontSize: 11, fontWeight: 800, color: pl.signal === 'heating' ? C.goodText : C.blueText }}>
                              {pl.signal === 'heating' ? 'Up' : 'Down'}
                            </div>
                          )}
                          <Link
                            href={pl.isPitcher ? labPath('pitching', pl.id, pl.name) : labPath('batting', pl.id, pl.name)}
                            style={{ fontSize: 11.5, fontWeight: 700, color: C.orangeText, textDecoration: 'none' }}
                          >
                            Open Lab
                          </Link>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {active.slug && (
                  <Link href={`/mlb/teams/${active.slug}`} className="mn-link" style={{ marginTop: 'auto', minHeight: 36 }}>
                    Open {active.teamName} desk →
                  </Link>
                )}
              </>
            ) : (
              <p className="mn-subtext">Select any ballpark marker on the map to inspect the players and club details there.</p>
            )}
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          <div className="mn-div-grid">
            {DIVISIONS.map(div => {
              const items = clusters.filter(c => c.league === div.league && c.division === div.division)
              const playerCount = items.reduce((sum, c) => sum + c.players.length, 0)
              const heatIntensity = totalPlayers > 0 ? Math.min(1, playerCount / Math.max(3, totalPlayers * 0.35)) : 0
              return (
                <div
                  key={div.label}
                  style={{
                    border: `1px solid ${playerCount > 0 ? C.orangeBorder : C.line}`,
                    background: heatIntensity > 0.45 ? C.orangeTint : C.cream,
                    borderRadius: 6,
                    padding: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                    <b style={{ fontSize: 13.5, color: C.ink }}>{div.label}</b>
                    <span style={{ fontSize: 12, fontWeight: 800, color: playerCount > 0 ? C.orangeText : C.mute }}>
                      {playerCount} {playerCount === 1 ? 'player' : 'players'}
                    </span>
                  </div>
                  {items.length === 0 ? (
                    <div style={{ fontSize: 12, color: C.faint }}>No follows in this division</div>
                  ) : (
                    <div style={{ display: 'grid', gap: 6 }}>
                      {items.map(c => (
                        <button
                          key={c.key}
                          type="button"
                          onClick={() => {
                            setMode('physical')
                            focusClub(c)
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            width: '100%',
                            minHeight: 40,
                            padding: '6px 8px',
                            border: `1px solid ${C.line}`,
                            borderRadius: 5,
                            background: C.card,
                            cursor: 'pointer',
                            font: 'inherit',
                            textAlign: 'left',
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 12.5, color: C.ink }}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={teamLogoUrl(c.teamId)} alt="" width={18} height={18} style={{ objectFit: 'contain' }} />
                            {c.abbrev}
                            {c.record && <span style={{ color: C.mute, fontWeight: 600 }}>{c.record}</span>}
                          </span>
                          <span style={{ fontSize: 12, fontWeight: 800, color: C.orangeText }}>
                            {c.players.length} {c.isFollowedTeam ? '· Club' : ''}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {clusters.some(c => c.level !== 'MLB') && (
            <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 12, background: C.cream }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                <b style={{ fontSize: 13.5, color: C.ink }}>Minor league affiliates</b>
                <span style={{ fontSize: 12, color: C.mute }}>AAA, AA, High-A, and Single-A follows</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {clusters
                  .filter(c => c.level !== 'MLB')
                  .map(c => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => {
                        setMode('physical')
                        focusClub(c)
                      }}
                      style={{
                        minHeight: 42,
                        padding: '6px 10px',
                        borderRadius: 6,
                        border: `1px solid ${C.lineStrong}`,
                        background: C.card,
                        color: C.ink,
                        font: 'inherit',
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {c.teamName} ({c.level}) · {c.players.length}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      <p className="mn-src">
        Ballpark coordinates from verified MLB and MiLB venue records. Satellite basemap: USGS The National Map (public domain).
      </p>
    </section>
  )
}
