'use client'

// src/components/field-running/TheRaceClient.tsx
//
// Interactive "The Race" (V11): runner and ball on one clock.
//   - Single-Play Mode: clip-read timestamps (fielded, thrown, ball at base, foot on base) +
//     interactive fielder spot on the diamond + Savant 90-ft splits scaled to foot-down time.
//     Pre-loaded with Trea Turner's Aug 6, 2026 infield single (+0.09 s ahead).
//   - Steal Mode: season-average matchup clock (pitcher delivery + pitch flight + catcher pop
//     + tag vs runner lead + jump + sprint curve), clearly labelled as averages, not one play.

import { useEffect, useMemo, useRef, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import {
  FIRST_BASE_FT,
  SECOND_BASE_FT,
  THIRD_BASE_FT,
  TREA_TURNER_AUG_6_2026,
  ballPointAt,
  computePlayRace,
  computeStealRace,
  runnerPointAt,
  stealRunnerDistAt,
  type PlayRaceInput,
  type StealRaceInput,
} from '@/lib/field-running/the-race'
import type { CatcherOption, RunnerOption } from '@/lib/field-running/data'

type RaceMode = 'play' | 'steal'

const FIELDER_PRESETS: { label: string; x: number; y: number }[] = [
  { label: 'Deep SS (Turner clip)', x: -52.6, y: 117.9 },
  { label: 'Standard SS', x: -34, y: 138 },
  { label: '3B line', x: -64, y: 98 },
  { label: '2B hole', x: 34, y: 138 },
  { label: 'Slow roller P', x: -12, y: 72 },
]

export default function TheRaceClient({
  runners,
  catchers,
  sourceNote,
}: {
  runners: RunnerOption[]
  catchers: CatcherOption[]
  sourceNote: string
}) {
  const [mode, setMode] = useState<RaceMode>('play')
  const [play, setPlay] = useState<PlayRaceInput>(TREA_TURNER_AUG_6_2026)
  const [steal, setSteal] = useState<StealRaceInput>({
    runnerName: runners[0]?.name ?? 'Trea Turner',
    sprintSpeedFps: runners[0]?.sprintSpeed ?? 29.9,
    primaryLeadFt: runners[0]?.primaryLeadFt ?? 12.2,
    jumpSec: 0.10,
    pitcherName: 'MLB Average RHP',
    deliveryToReleaseSec: 0.88,
    pitchVeloMph: 94.0,
    pitchExtensionFt: 6.4,
    catcherName: catchers[0]?.name ?? 'MLB 2026 Average Catcher',
    catcherPop2bSec: catchers[0]?.pop2b ?? 1.96,
    catcherExchangeSec: catchers[0]?.exchange ?? 0.70,
    tagSec: 0.12,
  })

  const [clockSec, setClockSec] = useState<number>(TREA_TURNER_AUG_6_2026.footDownSec)
  const [playing, setPlaying] = useState<boolean>(false)
  const rafRef = useRef<number | null>(null)

  const playRes = useMemo(() => computePlayRace(play), [play])
  const stealRes = useMemo(() => computeStealRace(steal), [steal])
  const maxClock = mode === 'play' ? playRes.totalClockSec : stealRes.totalClockSec

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      setClockSec(prev => {
        const next = prev + dt
        if (next >= maxClock) {
          setPlaying(false)
          return maxClock
        }
        return next
      })
      rafRef.current = requestAnimationFrame(step)
    }
    rafRef.current = requestAnimationFrame(step)
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
    }
  }, [playing, maxClock])

  // Diamond SVG coordinate system: viewBox 0..520 x 0..420, home at (260, 365), scale 2.15 px/ft
  const toSvg = (xFt: number, yFt: number): [number, number] => [260 + xFt * 2.15, 365 - yFt * 2.15]
  const fromSvg = (sx: number, sy: number): [number, number] => [
    Math.round(((sx - 260) / 2.15) * 10) / 10,
    Math.round(((365 - sy) / 2.15) * 10) / 10,
  ]

  const curRunnerPlay = runnerPointAt(playRes.scaledSplits, clockSec)
  const curBallPlay = ballPointAt(play, clockSec)
  const [rxPlay, ryPlay] = toSvg(curRunnerPlay.x, curRunnerPlay.y)
  const [bxPlay, byPlay] = toSvg(curBallPlay.x, curBallPlay.y)
  const [fxSvg, fySvg] = toSvg(play.fielderX, play.fielderY)

  // Steal positions: 1B (63.64, 63.64) -> 2B (0, 127.28)
  const stealDist = stealRunnerDistAt(steal, clockSec)
  const stealFrac = Math.min(1, stealDist / 90)
  const [rxSteal, rySteal] = toSvg(
    FIRST_BASE_FT.x + (SECOND_BASE_FT.x - FIRST_BASE_FT.x) * stealFrac,
    FIRST_BASE_FT.y + (SECOND_BASE_FT.y - FIRST_BASE_FT.y) * stealFrac,
  )

  const stealBallPos = useMemo(() => {
    const tRel = steal.deliveryToReleaseSec
    const tCatch = tRel + stealRes.pitchFlightSec
    const tThrowStart = tCatch + steal.catcherExchangeSec
    const t2b = tCatch + steal.catcherPop2bSec
    if (clockSec < tRel) return toSvg(0, 60.5)
    if (clockSec < tCatch) {
      const u = (clockSec - tRel) / Math.max(0.05, stealRes.pitchFlightSec)
      return toSvg(0, 60.5 * (1 - u))
    }
    if (clockSec < tThrowStart) return toSvg(0, -4)
    if (clockSec < t2b) {
      const u = (clockSec - tThrowStart) / Math.max(0.05, stealRes.catcherThrowSec)
      return toSvg(0, -4 + (SECOND_BASE_FT.y + 4) * u)
    }
    return toSvg(SECOND_BASE_FT.x, SECOND_BASE_FT.y)
  }, [clockSec, steal, stealRes])

  const onDiamondClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (mode !== 'play') return
    const rect = e.currentTarget.getBoundingClientRect()
    const sx = ((e.clientX - rect.left) / rect.width) * 520
    const sy = ((e.clientY - rect.top) / rect.height) * 420
    const [nx, ny] = fromSvg(sx, sy)
    if (ny >= 25 && ny <= 180 && Math.abs(nx) <= 115) {
      setPlay(prev => ({ ...prev, fielderX: nx, fielderY: ny }))
    }
  }

  const [hx, hy] = toSvg(0, 0)
  const [b1x, b1y] = toSvg(FIRST_BASE_FT.x, FIRST_BASE_FT.y)
  const [b2x, b2y] = toSvg(SECOND_BASE_FT.x, SECOND_BASE_FT.y)
  const [b3x, b3y] = toSvg(THIRD_BASE_FT.x, THIRD_BASE_FT.y)
  const [mx, my] = toSvg(0, 60.5)

  const runnerBarPct =
    mode === 'play'
      ? Math.min(100, (Math.min(clockSec, play.footDownSec) / maxClock) * 100)
      : Math.min(100, (Math.min(clockSec, stealRes.runnerTotalSec) / maxClock) * 100)
  const ballBarPct =
    mode === 'play'
      ? Math.min(100, (Math.min(clockSec, play.ballThereSec) / maxClock) * 100)
      : Math.min(100, (Math.min(clockSec, stealRes.defenseTotalSec) / maxClock) * 100)

  const fieldStyle = {
    minHeight: 40,
    padding: '0 10px',
    borderRadius: 6,
    border: `1px solid ${C.lineStrong}`,
    background: '#FFFFFF',
    fontFamily: 'inherit',
    fontSize: 13.5,
    fontWeight: 700,
    color: C.ink,
    width: '100%',
  } as const

  return (
    <div style={{ display: 'grid', gap: 18, fontFamily: SANS, fontVariantNumeric: 'tabular-nums', color: C.ink }}>
      {/* Header Card */}
      <section style={{ border: `1px solid ${C.line}`, borderTop: `2px solid ${C.orange}`, borderRadius: 8, padding: 20, background: 'linear-gradient(98deg, color-mix(in srgb, #E8622C 5%, #FFFFFF) 0%, #FFFFFF 52%, color-mix(in srgb, #2B6CB0 5%, #FFFFFF) 100%)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>
              Field &amp; Running Lab · The Race (V11)
            </div>
            <h1 style={{ margin: '4px 0 6px', fontSize: 'clamp(26px, 3.2vw, 38px)', fontWeight: 800, letterSpacing: '-.025em', lineHeight: 1.06 }}>
              Runner and ball on one clock
            </h1>
            <p style={{ margin: 0, fontSize: 13.5, color: C.body, maxWidth: 740 }}>
              Who gets there first, and by how much? Fill in clip timestamps for a single play (video studio ready), or compare a season-average stolen base matchup.
            </p>
          </div>

          <div style={{ display: 'inline-flex', gap: 4, padding: 3, background: C.sand, border: `1px solid ${C.line}`, borderRadius: 8 }}>
            <button
              type="button"
              aria-pressed={mode === 'play'}
              onClick={() => { setMode('play'); setPlaying(false); setClockSec(play.footDownSec) }}
              style={{
                minHeight: 42,
                padding: '0 14px',
                border: 0,
                borderRadius: 6,
                background: mode === 'play' ? '#FFFFFF' : 'transparent',
                outline: mode === 'play' ? `1px solid ${C.lineStrong}` : 'none',
                fontFamily: 'inherit',
                fontSize: 13,
                fontWeight: mode === 'play' ? 800 : 600,
                cursor: 'pointer',
              }}
            >
              Single Play (From Clip)
            </button>
            <button
              type="button"
              aria-pressed={mode === 'steal'}
              onClick={() => { setMode('steal'); setPlaying(false); setClockSec(stealRes.runnerTotalSec) }}
              style={{
                minHeight: 42,
                padding: '0 14px',
                border: 0,
                borderRadius: 6,
                background: mode === 'steal' ? '#FFFFFF' : 'transparent',
                outline: mode === 'steal' ? `1px solid ${C.lineStrong}` : 'none',
                fontFamily: 'inherit',
                fontSize: 13,
                fontWeight: mode === 'steal' ? 800 : 600,
                cursor: 'pointer',
              }}
            >
              Steal Race (Season Averages)
            </button>
          </div>
        </div>
      </section>

      {/* Main Workspace: Inputs Left + Visual & Dual Clock Bars Right */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(290px, 390px) minmax(0, 1fr)', gap: 18, alignItems: 'start' }}>
        {/* LEFT CONTROLS */}
        <section style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 16, background: '#FFFFFF', display: 'grid', gap: 12 }}>
          {mode === 'play' ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <b style={{ fontSize: 15 }}>Clip Timestamps (seconds)</b>
                <button
                  type="button"
                  onClick={() => { setPlay(TREA_TURNER_AUG_6_2026); setPlaying(false); setClockSec(4.14) }}
                  style={{ background: 'none', border: 0, color: C.orangeText, fontWeight: 800, fontSize: 12, cursor: 'pointer' }}
                >
                  Load Turner Aug 6 preset
                </button>
              </div>
              <p style={{ margin: 0, fontSize: 12, color: C.mute }}>
                Public Statcast does not publish fielder throw times. Read the 4 timestamps off your clip and click the diamond to set the fielder&apos;s spot.
              </p>

              <div>
                <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute, marginBottom: 4 }}>
                  Runner (90-ft splits scaled to foot-down)
                </label>
                <select
                  value={play.runnerId ?? 607208}
                  onChange={e => {
                    const r = runners.find(x => x.id === Number(e.target.value))
                    if (r) setPlay(prev => ({ ...prev, runnerId: r.id, runnerName: r.name, sprintSpeedFps: r.sprintSpeed, splits90: r.splits90 }))
                  }}
                  style={fieldStyle}
                >
                  {runners.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.team}) · {r.sprintSpeed.toFixed(1)} ft/s
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute, marginBottom: 4 }}>Ball fielded (s)</label>
                  <input type="number" step="0.01" value={play.fieldedSec} onChange={e => setPlay(p => ({ ...p, fieldedSec: Number(e.target.value) || 0 }))} style={fieldStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute, marginBottom: 4 }}>Ball thrown (s)</label>
                  <input type="number" step="0.01" value={play.thrownSec} onChange={e => setPlay(p => ({ ...p, thrownSec: Number(e.target.value) || 0 }))} style={fieldStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.orangeText, marginBottom: 4 }}>Foot on 1B (s)</label>
                  <input type="number" step="0.01" value={play.footDownSec} onChange={e => setPlay(p => ({ ...p, footDownSec: Number(e.target.value) || 0 }))} style={fieldStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.blueText, marginBottom: 4 }}>Ball at 1B (s)</label>
                  <input type="number" step="0.01" value={play.ballThereSec} onChange={e => setPlay(p => ({ ...p, ballThereSec: Number(e.target.value) || 0 }))} style={fieldStyle} />
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                  Fielder spot ({play.fielderX} ft X, {play.fielderY} ft Y · Throw {playRes.throwDistanceFt} ft)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {FIELDER_PRESETS.map(fp => (
                    <button
                      key={fp.label}
                      type="button"
                      onClick={() => setPlay(p => ({ ...p, fielderX: fp.x, fielderY: fp.y }))}
                      style={{
                        minHeight: 34,
                        padding: '0 9px',
                        borderRadius: 6,
                        border: `1px solid ${C.lineStrong}`,
                        background: Math.hypot(play.fielderX - fp.x, play.fielderY - fp.y) < 3 ? C.orangeTint : '#FFFFFF',
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                      }}
                    >
                      {fp.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 10, fontSize: 12.5, color: C.body, display: 'grid', gap: 4 }}>
                <div>Exchange time: <b>{playRes.exchangeSec.toFixed(2)} s</b> · Throw flight: <b>{playRes.throwFlightSec.toFixed(2)} s</b></div>
                <div>Implied arm velo: <b>{playRes.estThrowMph.toFixed(1)} mph</b> (drag-adjusted over {playRes.throwDistanceFt} ft)</div>
                <div>Runner at fielding: <b>{playRes.runnerDistAtFieldedFt} ft</b> · at release: <b>{playRes.runnerDistAtThrownFt} ft</b></div>
              </div>
            </>
          ) : (
            <>
              <div style={{ padding: '8px 10px', borderRadius: 6, border: `1px solid ${C.blue}`, background: 'color-mix(in srgb, #2B6CB0 7%, #FFFFFF)', fontSize: 12, fontWeight: 700, color: C.blueText }}>
                Season averages, not one play. Pitcher delivery time is adjustable because Statcast does not publish delivery to plate.
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.orangeText, marginBottom: 4 }}>Runner (Sprint &amp; Lead)</label>
                <select
                  value={runners.find(r => r.name === steal.runnerName)?.id ?? runners[0]?.id}
                  onChange={e => {
                    const r = runners.find(x => x.id === Number(e.target.value))
                    if (r) setSteal(s => ({ ...s, runnerName: r.name, sprintSpeedFps: r.sprintSpeed, primaryLeadFt: r.primaryLeadFt }))
                  }}
                  style={fieldStyle}
                >
                  {runners.map(r => (
                    <option key={r.id} value={r.id}>{r.name} ({r.team}) · {r.sprintSpeed.toFixed(1)} ft/s</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.blueText, marginBottom: 4 }}>Catcher (Season Avg Pop Time to 2B)</label>
                <select
                  value={catchers.find(c => c.name === steal.catcherName)?.name ?? catchers[0]?.name}
                  onChange={e => {
                    const c = catchers.find(x => x.name === e.target.value)
                    if (c) setSteal(s => ({ ...s, catcherName: c.name, catcherPop2bSec: c.pop2b, catcherExchangeSec: c.exchange }))
                  }}
                  style={fieldStyle}
                >
                  {catchers.map(c => (
                    <option key={c.name} value={c.name}>{c.name} ({c.team}) · {c.pop2b.toFixed(2)}s pop</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute, marginBottom: 4 }}>Primary Lead (ft)</label>
                  <input type="number" step="0.2" value={steal.primaryLeadFt} onChange={e => setSteal(s => ({ ...s, primaryLeadFt: Number(e.target.value) || 10 }))} style={fieldStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute, marginBottom: 4 }}>Jump Delay (s)</label>
                  <input type="number" step="0.02" value={steal.jumpSec} onChange={e => setSteal(s => ({ ...s, jumpSec: Number(e.target.value) || 0 }))} style={fieldStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute, marginBottom: 4 }}>Pitcher Move-&gt;Rel (s)</label>
                  <input type="number" step="0.02" value={steal.deliveryToReleaseSec} onChange={e => setSteal(s => ({ ...s, deliveryToReleaseSec: Number(e.target.value) || 0.7 }))} style={fieldStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute, marginBottom: 4 }}>Pitch Velo (mph)</label>
                  <input type="number" step="1" value={steal.pitchVeloMph} onChange={e => setSteal(s => ({ ...s, pitchVeloMph: Number(e.target.value) || 80 }))} style={fieldStyle} />
                </div>
              </div>

              <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 10, fontSize: 12.5, color: C.body, display: 'grid', gap: 4 }}>
                <div>Runner: Jump {steal.jumpSec.toFixed(2)}s + Sprint {stealRes.runnerSprintSec.toFixed(2)}s ({stealRes.effectiveSprintDistFt} ft) = <b>{stealRes.runnerTotalSec.toFixed(2)} s</b></div>
                <div>Defense: Delivery {steal.deliveryToReleaseSec.toFixed(2)}s + Pitch {stealRes.pitchFlightSec.toFixed(2)}s + Pop {steal.catcherPop2bSec.toFixed(2)}s + Tag {steal.tagSec.toFixed(2)}s = <b>{stealRes.defenseTotalSec.toFixed(2)} s</b></div>
              </div>
            </>
          )}
        </section>

        {/* RIGHT: RESULT BANNER + FIELD STAGE + SYNCHRONIZED DUAL CLOCK BARS */}
        <section style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 18, background: '#FFFFFF', display: 'grid', gap: 14 }}>
          {/* Result Headline */}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, paddingBottom: 12, borderBottom: `1px solid ${C.line}` }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: mode === 'play' ? C.orangeText : C.blueText }}>
                {mode === 'play' ? `${play.runnerName} · ${play.playTitle} (${play.playDate})` : `Season averages, not one play · ${steal.runnerName} vs ${steal.catcherName}`}
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-.02em', marginTop: 2 }}>
                {mode === 'play' ? (
                  playRes.winner === 'runner' ? (
                    <span style={{ color: C.orangeText }}>{play.runnerName} ahead by {playRes.marginSec.toFixed(2)} seconds</span>
                  ) : playRes.winner === 'ball' ? (
                    <span style={{ color: C.blueText }}>Ball arrives first by {Math.abs(playRes.marginSec).toFixed(2)} seconds</span>
                  ) : (
                    <span>Dead tie (0.00 seconds)</span>
                  )
                ) : stealRes.winner === 'runner' ? (
                  <span style={{ color: C.orangeText }}>Safe by {stealRes.marginSec.toFixed(2)} seconds (avg)</span>
                ) : (
                  <span style={{ color: C.blueText }}>Out by {Math.abs(stealRes.marginSec).toFixed(2)} seconds (avg)</span>
                )}
              </div>
              {mode === 'play' && (
                <div style={{ fontSize: 12.5, color: C.mute, marginTop: 2 }}>
                  Margin: <b>{playRes.marginSec >= 0 ? '+' : ''}{playRes.marginSec.toFixed(2)} s</b> ({playRes.precisionNote} · range {playRes.uncertaintyLow.toFixed(2)}s to {playRes.uncertaintyHigh.toFixed(2)}s)
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => {
                  if (clockSec >= maxClock - 0.02) setClockSec(0)
                  setPlaying(p => !p)
                }}
                style={{ minHeight: 42, padding: '0 16px', borderRadius: 8, border: `1px solid ${C.orange}`, background: C.orange, color: '#FFFFFF', fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                {playing ? 'Pause' : 'Play race'}
              </button>
              <button
                type="button"
                onClick={() => { setPlaying(false); setClockSec(mode === 'play' ? play.footDownSec : stealRes.runnerTotalSec) }}
                style={{ minHeight: 42, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.lineStrong}`, background: '#FFFFFF', color: C.ink, fontWeight: 700, fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                At finish
              </button>
            </div>
          </div>

          {/* Diamond SVG Stage */}
          <svg
            viewBox="0 0 520 420"
            width="100%"
            onClick={onDiamondClick}
            style={{ maxHeight: 380, borderRadius: 8, border: `1px solid ${C.line}`, background: '#F5F7F5', cursor: mode === 'play' ? 'crosshair' : 'default' }}
            role="img"
            aria-label="Runner and ball on baseball diamond"
          >
            {/* Outfield grass sector */}
            <path d={`M ${hx} ${hy} L ${hx - 235} ${hy - 235} A 330 330 0 0 1 ${hx + 235} ${hy - 235} Z`} fill="#E4EFE7" />
            {/* Infield dirt diamond */}
            <polygon points={`${hx},${hy + 12} ${b1x + 28},${b1y - 10} ${b2x},${b2y - 34} ${b3x - 28},${b3y - 10}`} fill="#EFE3D3" stroke="#DAC5AA" strokeWidth={1.5} />
            {/* Inner grass */}
            <polygon points={`${hx},${hy - 20} ${b1x - 16},${b1y} ${b2x},${b2y + 18} ${b3x + 16},${b3y}`} fill="#E4EFE7" />
            {/* Basepaths */}
            <polyline points={`${hx},${hy} ${b1x},${b1y} ${b2x},${b2y} ${b3x},${b3y} ${hx},${hy}`} fill="none" stroke="#FFFFFF" strokeWidth={2.5} />
            {/* Bases & mound */}
            <circle cx={mx} cy={my} r={8} fill="#DFCBB2" stroke="#C6AD8F" strokeWidth={1.2} />
            {[[b1x, b1y], [b2x, b2y], [b3x, b3y]].map(([bx, by], i) => (
              <rect key={i} x={bx - 5} y={by - 5} width={10} height={10} transform={`rotate(45 ${bx} ${by})`} fill="#FFFFFF" stroke={C.ink} strokeWidth={1.2} />
            ))}
            <polygon points={`${hx - 5},${hy - 3} ${hx + 5},${hy - 3} ${hx + 5},${hy + 2} ${hx},${hy + 6} ${hx - 5},${hy + 2}`} fill="#FFFFFF" stroke={C.ink} strokeWidth={1.2} />

            {mode === 'play' ? (
              <>
                {/* Ball path Home -> Fielder -> 1B */}
                <line x1={hx} y1={hy} x2={fxSvg} y2={fySvg} stroke="#2B6CB0" strokeWidth={2} strokeDasharray="5 4" opacity={0.6} />
                <line x1={fxSvg} y1={fySvg} x2={b1x} y2={b1y} stroke="#2B6CB0" strokeWidth={2.5} opacity={0.85} />
                {/* Fielder marker */}
                <circle cx={fxSvg} cy={fySvg} r={7} fill="#FFFFFF" stroke="#2B6CB0" strokeWidth={2.2} />
                <text x={fxSvg} y={fySvg - 12} textAnchor="middle" fontSize={11} fontWeight={800} fill="#1E4E8C">Fielder</text>

                {/* Runner active path */}
                <line x1={hx} y1={hy} x2={rxPlay} y2={ryPlay} stroke="#E8622C" strokeWidth={4} strokeLinecap="round" />
                <circle cx={rxPlay} cy={ryPlay} r={9} fill="#E8622C" stroke="#FFFFFF" strokeWidth={2.2} />
                <text x={rxPlay + 14} y={ryPlay + 4} fontSize={12} fontWeight={800} fill="#1D1D1F">
                  {play.runnerName.split(' ').slice(-1)[0]} ({curRunnerPlay.distFt.toFixed(0)} ft)
                </text>

                {/* Ball active dot */}
                <circle cx={bxPlay} cy={byPlay} r={7} fill="#2B6CB0" stroke="#FFFFFF" strokeWidth={2} />
              </>
            ) : (
              <>
                {/* Steal throw path P -> C -> 2B */}
                <line x1={mx} y1={my} x2={hx} y2={hy} stroke="#2B6CB0" strokeWidth={2} strokeDasharray="4 3" />
                <line x1={hx} y1={hy} x2={b2x} y2={b2y} stroke="#2B6CB0" strokeWidth={2.5} />
                {/* Runner 1B -> 2B */}
                <line x1={b1x} y1={b1y} x2={rxSteal} y2={rySteal} stroke="#E8622C" strokeWidth={4} strokeLinecap="round" />
                <circle cx={rxSteal} cy={rySteal} r={9} fill="#E8622C" stroke="#FFFFFF" strokeWidth={2.2} />
                <circle cx={stealBallPos[0]} cy={stealBallPos[1]} r={7} fill="#2B6CB0" stroke="#FFFFFF" strokeWidth={2} />
                <text x={260} y={24} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#1E4E8C">
                  SEASON AVERAGES · NOT ONE PLAY
                </text>
              </>
            )}

            {/* Live Clock Stamp on Field */}
            <rect x={14} y={14} width={118} height={36} rx={6} fill="#FFFFFF" stroke={C.lineStrong} />
            <text x={73} y={37} textAnchor="middle" fontSize={17} fontWeight={800} fill={C.ink}>
              {clockSec.toFixed(2)} s
            </text>
          </svg>

          {/* Scrub Slider */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: C.mute, minWidth: 46 }}>0.00 s</span>
            <input
              type="range"
              min={0}
              max={maxClock}
              step={0.01}
              value={clockSec}
              onChange={e => { setPlaying(false); setClockSec(Number(e.target.value)) }}
              aria-label="Scrub race clock"
              style={{ flex: 1, accentColor: '#E8622C', cursor: 'pointer' }}
            />
            <span style={{ fontSize: 12, fontWeight: 700, color: C.mute, minWidth: 46, textAlign: 'right' }}>{maxClock.toFixed(2)} s</span>
          </div>

          {/* TWO SYNCHRONIZED CLOCK BARS UNDERNEATH */}
          <div style={{ display: 'grid', gap: 12, paddingTop: 6 }}>
            {/* Bar 1: Runner */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
                <b style={{ color: C.orangeText }}>
                  Runner: {mode === 'play' ? play.runnerName : steal.runnerName}
                </b>
                <b>
                  {mode === 'play' ? `Foot down: ${play.footDownSec.toFixed(2)} s` : `Arrives 2B: ${stealRes.runnerTotalSec.toFixed(2)} s`}
                </b>
              </div>
              <div style={{ position: 'relative', height: 26, borderRadius: 6, background: C.sand, border: `1px solid ${C.line}`, overflow: 'hidden' }}>
                <div style={{ position: 'absolute', inset: '0 auto 0 0', width: `${runnerBarPct}%`, background: '#E8622C' }} />
                {/* Finish marker line */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: `${((mode === 'play' ? play.footDownSec : stealRes.runnerTotalSec) / maxClock) * 100}%`,
                    width: 2,
                    background: C.ink,
                  }}
                />
              </div>
            </div>

            {/* Bar 2: Ball / Defense */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
                <b style={{ color: C.blueText }}>
                  Ball: {mode === 'play' ? `Fielded ${play.fieldedSec.toFixed(2)}s · Thrown ${play.thrownSec.toFixed(2)}s` : `Move ${steal.deliveryToReleaseSec.toFixed(2)}s · Pitch ${stealRes.pitchFlightSec.toFixed(2)}s · Pop ${steal.catcherPop2bSec.toFixed(2)}s`}
                </b>
                <b>
                  {mode === 'play' ? `Ball at 1B: ${play.ballThereSec.toFixed(2)} s` : `Tag at 2B: ${stealRes.defenseTotalSec.toFixed(2)} s`}
                </b>
              </div>
              <div style={{ position: 'relative', height: 26, borderRadius: 6, background: C.sand, border: `1px solid ${C.line}`, overflow: 'hidden' }}>
                <div style={{ position: 'absolute', inset: '0 auto 0 0', width: `${ballBarPct}%`, background: '#2B6CB0' }} />
                {/* Phase divider ticks on Play mode */}
                {mode === 'play' && (
                  <>
                    <div title="Ball fielded" style={{ position: 'absolute', top: 0, bottom: 0, left: `${(play.fieldedSec / maxClock) * 100}%`, width: 2, background: '#FFFFFF' }} />
                    <div title="Ball thrown" style={{ position: 'absolute', top: 0, bottom: 0, left: `${(play.thrownSec / maxClock) * 100}%`, width: 2, background: '#FFFFFF' }} />
                  </>
                )}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: `${((mode === 'play' ? play.ballThereSec : stealRes.defenseTotalSec) / maxClock) * 100}%`,
                    width: 2,
                    background: C.ink,
                  }}
                />
              </div>
            </div>
          </div>

          <p style={{ margin: 0, fontSize: 11.5, color: C.mute }}>
            {sourceNote}. Single-play margin shown to 0.01 s ({playRes.precisionNote}). Steal mode reflects season-average rates, not a single play.
          </p>
        </section>
      </div>
    </div>
  )
}
