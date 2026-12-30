'use client'
// src/components/admin/video/VideoWorkspace.tsx
//
// MLB Video Room Pitch Overlay & Player Breakdown Workstation (/admin/video-analysis, `next dev` only).
// Built like a clubhouse video system (Hawk-Eye / BATS / Synergy / Pitching Ninja):
//   - Deep calibrated dark studio surround (zero glare around white baseballs)
//   - Top Command Bar: Layout (Overlay | Wipe | 2-Up | 4-Up Quad), Aspect (16:9 | 4:5 | 9:16), HUD/Zone toggles,
//     one-click "Bake 0ms Tunnel", and "Export Breakdown Clip"
//   - Center Cinema Stage + Visual Multi-Track Timeline (Release pin, 23.8ft Tunnel Decision line, Mitt pin, Ball keyframes)
//   - Tracked Ball Cutout (100% zero-artifact ball lens over solid Base A) + Ball Mask + Rubber/Plate Similarity Alignment
//   - Sub-Pixel Bright-Ball Auto-Snap + One-Click Auto-Track Forward assist
//   - Right 4-Tab Pro Inspector: Pitches (with Smart Auto-Pair Tunnel Suggestions) | Overlay & Align | Track & Draw | Studio & Export

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { gamePitches, pitchContext, recentGames, resolveClip, searchPitchers } from '@/app/admin/video-analysis/actions'
import type { PitchContext, PitchRow, PitcherHit } from '@/app/admin/video-analysis/types'
import { BAR_H, drawBrand, drawBubble, drawCards, ticker, type Brand, type CardKind, type Note } from './studio'
import {
  aspectCropGeometry,
  DEFAULT_CORRIDOR,
  DEFAULT_OVERLAY_SETTINGS,
  DEFAULT_TRANSFORM,
  DEFAULT_ZONE_BOX,
  drawVideoContained,
  findZoneToChaseTunnels,
  fitQuadraticBallFlight,
  OverlayCompositor,
  PITCH_COLORS,
  projectStatcastToStage,
  seekVideoExact,
  SLOT_COLORS,
  SLOT_IDS,
  solveSimilarityTransform,
  type AspectPreset,
  type BakedFrame,
  type BlendMode,
  type OverlayClip,
  type OverlaySettings,
  type PitchTelemetry,
  type SlotId,
  type StageLayout,
  type TrailPoint,
  type TunnelPairCandidate,
} from './overlayEngine'
import {
  aiFindReleaseFrame,
  analyzeFrameAi,
  autoAlignClipsAi,
  drawAiPoseOverlay,
  type DetectedPlayer,
  type FrameAiAnalysis,
} from './visionAi'
import { VIDEO_ROOM_CSS } from './videoRoomCss'

type Tool = 'pan' | 'track' | 'moveOverlay' | 'match' | 'corridor' | 'zonebox' | 'line' | 'arrow' | 'circle' | 'rect' | 'free' | 'angle' | 'text'
type InspectorTab = 'pitches' | 'overlay' | 'track' | 'studio'
type Pt = { x: number; y: number }
type Ann = { id: number; kind: 'line' | 'arrow' | 'circle' | 'rect' | 'free' | 'angle' | 'text'; pts: Pt[]; color: string; width: number; t: number; frameOnly: boolean; text?: string }

const TOOLS: [Tool, string, string][] = [
  ['pan', 'Pan', 'H'],
  ['track', 'Track Ball', 'P'],
  ['moveOverlay', 'Drag Clip', 'M'],
  ['match', 'Rubber+Plate', 'K'],
  ['corridor', 'Tunnel Box', 'X'],
  ['line', 'Line', 'L'],
  ['arrow', 'Arrow', 'A'],
  ['circle', 'Circle', 'C'],
  ['rect', 'Box', 'B'],
  ['free', 'Draw', 'D'],
  ['angle', 'Angle', 'G'],
  ['text', 'Text', 'T'],
]
const COLORS = ['#FF5722', '#FACC15', '#FFFFFF', '#38BDF8', '#34D399', '#C084FC']
const FPS_OPTS = [24, 30, 59.94, 60]
const BLEND_MODES: [BlendMode, string, string][] = [
  ['studioBall', 'Broadcast Ball (Clean)', 'Zero artifacts: perspective baseball + tapered comet tail over 100% untouched Base A'],
  ['pureBallMatte', 'Pure Ball Core (Real)', 'Extracts strictly the real white baseball pixels via local-ring matte (no halo)'],
  ['broadcastPin', 'Feathered Ball Pin', 'Feathered real-video lens around tracked ball + pins faster ball at plate'],
  ['ballMask', 'Auto Ball Mask (Beta)', 'AI player exclusion + blob filter inside Tunnel Box'],
  ['lighten', 'Lighten', 'Brightest pixel wins across full frame'],
  ['ghost', '50/50 Ghost', 'Classic equal opacity blend for windup mechanics'],
  ['diff', 'Align Diff', 'Aligned rubber and home plate turn black'],
]

const PITCH_DOT: Record<string, string> = { FF: '#FF5722', SI: '#F59E0B', FC: '#FB7185', SL: '#38BDF8', ST: '#60A5FA', SV: '#818CF8', CU: '#C084FC', KC: '#A78BFA', CH: '#34D399', FS: '#2DD4BF' }
const fmtT = (t: number, fps: number) => `${t.toFixed(3)}s · f${Math.round(t * fps)}`
const isInPlayDesc = (d: string | null) => Boolean(d && /hit_into_play/i.test(d))

function toTelemetry(p: PitchRow): PitchTelemetry {
  return {
    pitchType: p.pitch_type ?? '',
    velo: p.release_speed,
    spin: p.release_spin_rate,
    ivb: p.ivb,
    hb: p.hb,
    ext: p.extension,
    slot: p.arm_angle,
    relX: p.release_pos_x,
    relY: p.release_pos_y,
    relZ: p.release_pos_z,
    vx0: p.vx0,
    vy0: p.vy0,
    vz0: p.vz0,
    ax: p.ax,
    ay: p.ay,
    az: p.az,
    plateX: p.plate_x,
    plateZ: p.plate_z,
    szTop: p.sz_top,
    szBot: p.sz_bot,
    zone: p.zone,
    balls: p.balls,
    strikes: p.strikes,
    inning: p.inning,
    stand: p.stand,
    desc: p.description,
    throws: p.p_throws,
  }
}

export default function VideoWorkspace() {
  const wrap = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const stageCv = useRef<HTMLCanvasElement>(null)
  const vRefs = useRef<Record<SlotId, HTMLVideoElement | null>>({ A: null, B: null, C: null, D: null })
  const vS = useRef<HTMLVideoElement>(null)
  const vC = useRef<HTMLVideoElement>(null)
  const rec = useRef<HTMLCanvasElement>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const camStream = useRef<MediaStream | null>(null)
  const scrStream = useRef<MediaStream | null>(null)
  const composeStudioRef = useRef<() => void>(() => {})
  const compositorRef = useRef<OverlayCompositor | null>(null)

  // Clips & workspace state
  const [clips, setClips] = useState<OverlayClip[]>([])
  const [tab, setTab] = useState<InspectorTab>('pitches')
  const [editSlot, setEditSlot] = useState<SlotId>('B')
  const [soloSlot, setSoloSlot] = useState<SlotId | null>(null)
  const [layout, setLayout] = useState<StageLayout>('overlay')
  const [ovSet, setOvSet] = useState<OverlaySettings>(DEFAULT_OVERLAY_SETTINGS)
  const [link, setLink] = useState('')
  const [clipMsg, setClipMsg] = useState('')
  const [autoSnapBall, setAutoSnapBall] = useState(true)
  const [trackingBusy, setTrackingBusy] = useState(false)
  const [trackPct, setTrackPct] = useState<number | null>(null)
  const [trackArmedSlot, setTrackArmedSlot] = useState<SlotId | null>(null)
  const [mittAdjustSlot, setMittAdjustSlot] = useState<SlotId | null>(null)
  const [isolateWizard, setIsolateWizard] = useState<{ slot: SlotId; pts: TrailPoint[] } | null>(null)
  const [aiBusy, setAiBusy] = useState<string | null>(null)
  const [showAiPose, setShowAiPose] = useState(false)
  const [aiPlayers, setAiPlayers] = useState<DetectedPlayer[]>([])
  const liveAiMasksRef = useRef<Partial<Record<SlotId, FrameAiAnalysis>>>({})

  // Transport (59.94 fps native MLB broadcast rate)
  const [fps, setFps] = useState(59.94)
  const [rate, setRate] = useState(0.5)
  const [time, setTime] = useState(0)
  const [dur, setDur] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState<{ a: number | null; b: number | null }>({ a: null, b: null })

  // Baked zero-drift tunnel playback
  const [baked, setBaked] = useState<BakedFrame[] | null>(null)
  const [bakingPct, setBakingPct] = useState<number | null>(null)
  const [bakedIdx, setBakedIdx] = useState(0)
  const [autoRamp, setAutoRamp] = useState(true)
  const [exportingClip, setExportingClip] = useState(false)
  const [exportUrl, setExportUrl] = useState<{ url: string; name: string } | null>(null)
  const bakedClockRef = useRef({ lastMs: 0, accFrames: 0, freezeLeftMs: 0 })

  // Telestration & pointer interactions
  const [tool, setTool] = useState<Tool>('track')
  const [color, setColor] = useState(COLORS[0])
  const [lw, setLw] = useState(3)
  const [frameOnly, setFrameOnly] = useState(false)
  const [showAnns, setShowAnns] = useState(true)
  const [guides, setGuides] = useState(false)
  const [anns, setAnns] = useState<Ann[]>([])
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState<Pt>({ x: 0, y: 0 })
  const [textAt, setTextAt] = useState<{ p: Pt; v: string } | null>(null)
  const [notes, setNotes] = useState('')
  const [matchPts, setMatchPts] = useState<Pt[]>([])
  const dragOverlay = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null)
  const dragCorridor = useRef<{ p0: Pt } | null>(null)
  const dragZoneBox = useRef<{ p0: Pt } | null>(null)
  const dragWipe = useRef(false)
  const draft = useRef<Ann | null>(null)
  const dragPan = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  const idRef = useRef(1)
  const [, bump] = useState(0)

  // Pitch finder & Smart Auto-Pair
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<PitcherHit[]>([])
  const [pitcher, setPitcher] = useState<PitcherHit | null>(null)
  const [games, setGames] = useState<{ date: string; game_pk: number }[]>([])
  const [pitches, setPitches] = useState<PitchRow[]>([])
  const [mittOnly, setMittOnly] = useState(true)
  const [ptFilter, setPtFilter] = useState<string>('ALL')
  const [sel, setSel] = useState<PitchRow | null>(null)
  const [gameDate, setGameDate] = useState('')
  const [msg, setMsg] = useState('')

  // Recording Studio
  const [srcMode, setSrcMode] = useState<'clip' | 'screen'>('clip')
  const [showClip, setShowClip] = useState(true)
  const [cards, setCards] = useState<CardKind[]>(['location'])
  const [cardW, setCardW] = useState(520)
  const [side, setSide] = useState<'left' | 'right'>('left')
  const [note, setNote] = useState<Note>({ title: 'Breakdown', body: '' })
  const [brand, setBrand] = useState<Brand>({ border: true, bar: true, url: 'xlab9.com', cta: 'Sign up free' })
  const cfgLoaded = useRef(false)
  const mark = useRef<HTMLImageElement | null>(null)
  const [bubble, setBubble] = useState(true)
  const [camOn, setCamOn] = useState(false)
  const [scrOn, setScrOn] = useState(false)
  const [recOn, setRecOn] = useState(false)
  const [recSecs, setRecSecs] = useState(0)
  const [recUrl, setRecUrl] = useState<{ url: string; name: string } | null>(null)
  const [studioMsg, setStudioMsg] = useState('')
  const [ctxData, setCtxData] = useState<PitchContext | null>(null)
  const [ctxMsg, setCtxMsg] = useState('')

  const getCompositor = () => {
    if (!compositorRef.current) compositorRef.current = new OverlayCompositor()
    return compositorRef.current
  }

  const clipA = useMemo(() => clips.find(c => c.id === 'A') ?? null, [clips])
  const clipB = useMemo(() => clips.find(c => c.id === 'B') ?? null, [clips])
  const baseSlot: SlotId = ovSet.baseVideoSlot === 'B' && clipB ? 'B' : 'A'
  const baseClip = useMemo(() => clips.find(c => c.id === baseSlot) ?? clipA, [clips, baseSlot, clipA])
  const overlayClips = useMemo(() => clips.filter(c => c.id !== baseSlot), [clips, baseSlot])
  const activeVideo = (slot: SlotId) => vRefs.current[slot]
  const masterSlot: SlotId = soloSlot && clips.some(c => c.id === soloSlot) ? soloSlot : baseSlot

  const syncedTimeFor = useCallback(
    (c: OverlayClip, baseTime: number): number => {
      if (c.id === baseSlot) return baseTime
      const rBase = baseClip?.releaseTime
      const rC = c.releaseTime
      if (rBase != null && rC != null) return Math.max(0, baseTime + (rC - rBase))
      return Math.max(0, baseTime)
    },
    [baseSlot, baseClip?.releaseTime],
  )

  const needsSecondaryDecode = useCallback(
    (c: OverlayClip): boolean => {
      if (c.id === baseSlot || !c.enabled) return false
      if (ovSet.mode === 'studioBall' && c.trail.length >= 2) return false
      if (ovSet.mode === 'pureBallMatte' && c.trail.length >= 2 && getCompositor().hasTrackedSprites(c.id)) return false
      return true
    },
    [baseSlot, ovSet.mode],
  )

  useEffect(() => {
    const v = activeVideo(masterSlot)
    if (v && v.duration) {
      setDur(v.duration)
      setTime(v.currentTime)
    }
  }, [masterSlot])

  const clearBaked = useCallback(() => {
    setBaked(prev => {
      prev?.forEach(f => f.bitmap.close())
      return null
    })
    setBakedIdx(0)
  }, [])

  // ---- Clip CRUD ----
  const upsertClip = (
    slot: SlotId,
    patch: Omit<OverlayClip, 'id' | 'enabled' | 'transform' | 'trail' | 'releaseTime' | 'mittTime'>,
  ) => {
    clearBaked()
    getCompositor().clearRefFrames()
    getCompositor().clearTrackedSprites(slot)
    const aAlreadyTracked = clips.some(c => c.id === 'A' && c.trail.length >= 2)
    setClips(prev => {
      const old = prev.find(x => x.id === slot)
      if (old && !old.remote) URL.revokeObjectURL(old.url)
      const nextClip: OverlayClip = {
        id: slot,
        ...patch,
        enabled: true,
        releaseTime: null,
        mittTime: null,
        transform: { ...DEFAULT_TRANSFORM },
        trail: [],
      }
      return [...prev.filter(x => x.id !== slot), nextClip].sort((a, b) => SLOT_IDS.indexOf(a.id) - SLOT_IDS.indexOf(b.id))
    })
    if (slot === 'A') {
      try {
        const v = JSON.parse(localStorage.getItem(patch.key) ?? 'null') as { anns?: Ann[]; notes?: string } | null
        setAnns(v?.anns ?? [])
        setNotes(v?.notes ?? '')
        idRef.current = Math.max(1, ...(v?.anns ?? []).map(a => a.id + 1))
      } catch {
        setAnns([])
      }
      setPlaying(false)
      setTime(0)
      setSoloSlot(null)
      setOvSet(s => ({ ...s, baseVideoSlot: 'A' }))
      setTool('track')
      setTrackArmedSlot('A')
      setMittAdjustSlot(null)
      setClipMsg('Pitch A loaded! Scrub to Release (◀/▶) and click directly on the baseball to auto-track the full flight.')
    } else if (slot === 'B' && aAlreadyTracked) {
      // George's core workflow: Pitch A is already tracked -> Pitch B becomes the 100% HD base video and A's tracked ball flies right over it!
      setPlaying(false)
      setSoloSlot(null)
      setTrackArmedSlot(null)
      setMittAdjustSlot(null)
      setEditSlot('A')
      setOvSet(s => ({
        ...s,
        baseVideoSlot: 'B',
        mode: s.mode === 'studioBall' || s.mode === 'pureBallMatte' ? s.mode : 'studioBall',
      }))
      setClipMsg("Pitch B loaded as HD base! Scrub to B's Release and click Mark Rel (or AI Rel) to fly Pitch A's tracked ball over Pitch B.")
    } else {
      setEditSlot(slot)
    }
  }

  const removeClip = (slot: SlotId) => {
    clearBaked()
    getCompositor().clearRefFrames()
    getCompositor().clearTrackedSprites(slot)
    setClips(prev => {
      const old = prev.find(x => x.id === slot)
      if (old && !old.remote) URL.revokeObjectURL(old.url)
      return prev.filter(x => x.id !== slot)
    })
    if (soloSlot === slot) setSoloSlot(null)
    if (slot === 'B') setOvSet(s => ({ ...s, baseVideoSlot: 'A' }))
  }

  const updateClip = useCallback((slot: SlotId, fn: (c: OverlayClip) => OverlayClip) => {
    setClips(prev => prev.map(c => (c.id === slot ? fn(c) : c)))
  }, [])

  const loadLocal = (slot: SlotId, f: File | undefined | null) => {
    if (!f) return
    upsertClip(slot, {
      url: URL.createObjectURL(f),
      name: f.name,
      key: `x9.va.${f.name}.${f.size}`,
      label: f.name.replace(/\.[^.]+$/, '').slice(0, 22),
      color: SLOT_COLORS[slot],
      telemetry: null,
    })
  }

  const loadRemote = async (slot: SlotId, input: string, pitchRow?: PitchRow | null) => {
    setClipMsg(`Loading clip ${slot}...`)
    const r = await resolveClip(input)
    if (!r.ok) {
      setClipMsg(r.error)
      return
    }
    setClipMsg('')
    const pt = pitchRow?.pitch_type ?? undefined
    const pName = pt ? PITCH_NAMES[pt] ?? pt : ''
    const label = pName ? `${pName}${pitchRow?.release_speed != null ? ` ${pitchRow.release_speed.toFixed(0)}` : ''}` : `Pitch ${slot}`
    const col = (pt && PITCH_COLORS[pt]) || SLOT_COLORS[slot]
    upsertClip(slot, {
      url: r.data.mp4,
      name: r.data.label,
      key: `x9.va.remote.${r.data.mp4.slice(-40)}`,
      remote: true,
      label,
      color: col,
      telemetry: pitchRow ? toTelemetry(pitchRow) : null,
    })
  }

  const videoFailed = (slot: SlotId, remote?: boolean) =>
    setClipMsg(remote ? `Clip ${slot} could not stream from MLB server. Save locally from Savant and open.` : `Clip ${slot} failed to decode.`)

  useEffect(() => {
    if (!clipA) return
    try { localStorage.setItem(clipA.key, JSON.stringify({ anns, notes })) } catch { /* ignore */ }
  }, [anns, notes, clipA])

  // ---- Release & Mitt Markers ----
  const markReleaseFor = (slot: SlotId) => {
    const v = activeVideo(slot)
    if (!v) return
    clearBaked()
    getCompositor().clearRefFrames()
    const t = v.currentTime
    updateClip(slot, c => ({ ...c, releaseTime: t }))
    if (slot === 'B' && baseSlot === 'B' && clipA && clipA.trail.length >= 2) {
      setClipMsg(`Marked B release at ${fmtT(t, fps)}. Press Play or scrub to watch Pitch A's tracked ball overlay Pitch B!`)
    } else {
      setClipMsg(`Marked ${slot} release at ${fmtT(t, fps)}.`)
    }
  }

  const nudgeReleaseFrames = (slot: SlotId, deltaFrames: number) => {
    clearBaked()
    const dt = deltaFrames / fps
    updateClip(slot, c => {
      const cur = c.releaseTime ?? activeVideo(slot)?.currentTime ?? 0
      const nextR = Math.max(0, cur + dt)
      const vBase = activeVideo(baseSlot)
      const vS = activeVideo(slot)
      if (slot !== baseSlot && vBase && vS && baseClip?.releaseTime != null) {
        vS.currentTime = Math.max(0, vBase.currentTime + (nextR - baseClip.releaseTime))
      }
      return { ...c, releaseTime: nextR }
    })
  }

  const markMittOnBase = () => {
    const vBase = activeVideo(baseSlot)
    if (!vBase || !baseClip) return
    updateClip(baseSlot, c => ({ ...c, mittTime: vBase.currentTime }))
    setClipMsg(`Marked catcher's mitt freeze frame on ${baseSlot} at ${fmtT(vBase.currentTime, fps)}.`)
  }

  // ---- Transport ----
  const seek = useCallback(
    (t: number) => {
      if (baked && baked.length > 0) {
        setBakedIdx(Math.max(0, Math.min(baked.length - 1, Math.round(t))))
        return
      }
      const mVid = activeVideo(masterSlot)
      if (!mVid) return
      const c = Math.max(0, Math.min(mVid.duration || 0, t))
      mVid.currentTime = c
      if (masterSlot === baseSlot) {
        for (const cl of clips) {
          if (!needsSecondaryDecode(cl)) continue
          const v = activeVideo(cl.id)
          if (v) v.currentTime = syncedTimeFor(cl, c)
        }
      }
      setTime(c)
    },
    [baked, masterSlot, baseSlot, clips, syncedTimeFor, needsSecondaryDecode],
  )

  const toggle = useCallback(() => {
    if (baked && baked.length > 0) {
      bakedClockRef.current = { lastMs: performance.now(), accFrames: 0, freezeLeftMs: 0 }
      setPlaying(p => !p)
      return
    }
    const mVid = activeVideo(masterSlot)
    if (!mVid) return
    if (mVid.paused) {
      mVid.play().catch(() => {})
      if (masterSlot === baseSlot) {
        for (const cl of clips) {
          if (!needsSecondaryDecode(cl)) continue
          const v = activeVideo(cl.id)
          if (v) {
            v.currentTime = syncedTimeFor(cl, mVid.currentTime)
            v.play().catch(() => {})
          }
        }
      }
      setPlaying(true)
    } else {
      mVid.pause()
      SLOT_IDS.forEach(s => activeVideo(s)?.pause())
      setPlaying(false)
    }
  }, [baked, masterSlot, baseSlot, clips, syncedTimeFor, needsSecondaryDecode])

  const step = useCallback(
    (n: number) => {
      setPlaying(false)
      SLOT_IDS.forEach(s => activeVideo(s)?.pause())
      if (baked && baked.length > 0) {
        setBakedIdx(i => Math.max(0, Math.min(baked.length - 1, i + n)))
        return
      }
      const mVid = activeVideo(masterSlot)
      if (!mVid) return
      seek(mVid.currentTime + n / fps)
    },
    [baked, masterSlot, seek, fps],
  )

  useEffect(() => {
    SLOT_IDS.forEach(s => {
      const v = activeVideo(s)
      if (v) v.playbackRate = rate
    })
  }, [rate, clips])

  // ---- Auto-Track Forward Assist (extrapolates next frames via velocity + bright-ball snap) ----
  const autoTrackForward = async (slot: SlotId) => {
    const cl = clips.find(c => c.id === slot)
    const v = activeVideo(slot)
    if (!cl || !v || !v.videoWidth || cl.trail.length < 2) {
      setClipMsg(`Track at least 2 ball points on Clip ${slot} first (e.g. release + 3 frames later), then run Auto-Track.`)
      return
    }
    setTrackingBusy(true)
    setPlaying(false)
    SLOT_IDS.forEach(s => activeVideo(s)?.pause())
    try {
      const comp = getCompositor()
      const rC = cl.releaseTime ?? 0
      // Capture clean pre-release background if missing
      await seekVideoExact(v, Math.max(0.02, rC - 0.32))
      comp.captureRefFrame(slot, v, slot === 'A' ? DEFAULT_TRANSFORM : cl.transform, 960, 540)

      const pts = [...cl.trail].sort((a, b) => a.relSec - b.relSec)
      const maxRel = clipA?.mittTime != null && clipA?.releaseTime != null ? Math.min(0.65, clipA.mittTime - clipA.releaseTime) : 0.48
      const stepSec = 2 / fps // sample every 2 broadcast frames (~33ms) for ultra-smooth spline

      for (let guard = 0; guard < 18; guard++) {
        const pLast = pts[pts.length - 1]
        const pPrev = pts[pts.length - 2]
        if (pLast.relSec >= maxRel) break
        const dtPrev = Math.max(0.01, pLast.relSec - pPrev.relSec)
        const vx = (pLast.x - pPrev.x) / dtPrev
        const vy = (pLast.y - pPrev.y) / dtPrev
        const nextRel = Math.min(maxRel, pLast.relSec + stepSec)
        const predX = Math.max(0.05, Math.min(0.95, pLast.x + vx * (nextRel - pLast.relSec)))
        const predY = Math.max(0.05, Math.min(0.95, pLast.y + vy * (nextRel - pLast.relSec)))

        await seekVideoExact(v, Math.max(0, rC + nextRel))
        const snapped = comp.snapToBaseball(v, slot === 'A' ? undefined : cl.transform, predX, predY, slot)
        pts.push({ relSec: nextRel, x: snapped.x, y: snapped.y })
      }

      updateClip(slot, c => ({ ...c, trail: pts }))
      setClipMsg(`Auto-tracked ${pts.length} points on Clip ${slot}. Switch to "Tracked Ball Cutout" and Bake for 100% clean ball overlay.`)
    } finally {
      setTrackingBusy(false)
    }
  }

  // ---- AI Player Recognition, Auto-Alignment & Release Detection ----
  const runAiAlign = async (mode: 'field' | 'pitcher') => {
    const target = clips.find(c => c.id === editSlot && c.id !== baseSlot) ?? overlayClips[0]
    const vBase = activeVideo(baseSlot)
    const vOv = target ? activeVideo(target.id) : null
    if (!baseClip || !target || !vBase?.videoWidth || !vOv?.videoWidth) {
      setClipMsg('Load Pitch A and Pitch B first, then run AI Align.')
      return
    }
    setPlaying(false)
    SLOT_IDS.forEach(s => activeVideo(s)?.pause())
    setAiBusy(mode === 'pitcher' ? 'Recognizing pitcher pose & aligning...' : 'Registering static camera + player masks...')
    try {
      const tBase = baseClip.releaseTime ?? vBase.currentTime
      const tOv = target.releaseTime ?? syncedTimeFor(target, tBase)
      const hand = baseClip.telemetry?.throws === 'L' ? 'L' : 'R'
      const res = await autoAlignClipsAi(vBase, vOv, tBase, tOv, mode, hand)
      clearBaked()
      getCompositor().clearRefFrames()
      updateClip(target.id, c => ({ ...c, transform: res.transform }))
      setAiPlayers(res.playersA)
      if (res.playersA.length > 0) setShowAiPose(true)
      setClipMsg(
        `AI ${mode === 'pitcher' ? 'Pitcher Match' : 'Field Align'} complete (${res.playersA.length} players · shift ${res.fieldDxPx.toFixed(1)}px, ${res.fieldDyPx.toFixed(1)}px${res.pitcherResidualPx != null ? ` · pitcher Δ ${res.pitcherResidualPx.toFixed(1)}px` : ''}).`,
      )
    } finally {
      setAiBusy(null)
    }
  }

  const runAiFindRelease = async (slot: SlotId) => {
    const v = activeVideo(slot)
    const cl = clips.find(c => c.id === slot)
    if (!v?.videoWidth || !cl) return
    setPlaying(false)
    SLOT_IDS.forEach(s => activeVideo(s)?.pause())
    setAiBusy(`Scanning Clip ${slot} pose for release frame...`)
    try {
      const hand = cl.telemetry?.throws === 'L' ? 'L' : 'R'
      const relT = await aiFindReleaseFrame(v, fps, hand)
      if (relT == null) {
        setClipMsg(`AI could not locate pitcher pose on Clip ${slot}. Scrub manually and click Mark Rel.`)
      } else {
        clearBaked()
        getCompositor().clearRefFrames()
        updateClip(slot, c => ({ ...c, releaseTime: relT }))
        await seekVideoExact(v, relT)
        setTime(relT)
        setClipMsg(`AI locked Clip ${slot} release at ${fmtT(relT, fps)} (verify +-1f with arrow keys).`)
      }
    } finally {
      setAiBusy(null)
    }
  }

  const loadTunnelPair = async (pair: TunnelPairCandidate) => {
    if (!pair.setup.play_id || !pair.chase.play_id) return
    setClipMsg('Loading Zone → Chase tunnel pair (A = In-Zone Setup, B = Out-of-Zone Chase)...')
    await Promise.all([
      loadRemote('A', pair.setup.play_id, pair.setup),
      loadRemote('B', pair.chase.play_id, pair.chase),
    ])
    setTab('overlay')
    setClipMsg(
      `Loaded Zone → Chase pair: ${pair.setup.pitch_type} (${pair.setupTag}) + ${pair.chase.pitch_type} (${pair.chaseTag})${pair.tunnelSepIn != null ? ` · @23.8': ${pair.tunnelSepIn.toFixed(1)}" → Plate: ${pair.plateSepIn.toFixed(1)}"` : ''}. Click AI Rel + AI Align, then Bake.`,
    )
  }

  // ---- 1-Click Auto-Track from Release Click (George's Core Workflow!) ----
  const armReleaseTrack = (slot: SlotId) => {
    const cl = clips.find(c => c.id === slot)
    const v = activeVideo(slot)
    if (!cl || !v) {
      setClipMsg(`Load Pitch ${slot} first.`)
      return
    }
    clearBaked()
    setPlaying(false)
    SLOT_IDS.forEach(s => activeVideo(s)?.pause())
    setIsolateWizard(null)
    setMittAdjustSlot(null)
    setSoloSlot(clips.length > 1 ? slot : null)
    setTool('track')
    setTrackArmedSlot(slot)
    if (cl.releaseTime != null) {
      v.currentTime = cl.releaseTime
      setTime(cl.releaseTime)
    } else {
      setTime(v.currentTime)
    }
    setDur(v.duration || 0)
    setClipMsg(`Track Pitch ${slot}: Step to Release (◀/▶) and click directly on the baseball. System auto-tracks full flight.`)
  }

  const runReleaseAutoTrack = async (
    slot: SlotId,
    relT: number,
    releasePt: { x: number; y: number },
    mittHint?: { relSec: number; x: number; y: number } | null,
  ) => {
    const cl = clips.find(c => c.id === slot)
    const v = activeVideo(slot)
    if (!cl || !v || !v.videoWidth) return
    setPlaying(false)
    SLOT_IDS.forEach(s => activeVideo(s)?.pause())
    setTrackingBusy(true)
    setTrackPct(1)
    setTrackArmedSlot(null)
    setMittAdjustSlot(null)
    setClipMsg(`Auto-tracking Pitch ${slot} baseball across flight & caching real ball sprites...`)
    try {
      const comp = getCompositor()
      const res = await comp.trackBallFromRelease(v, slot, relT, releasePt, fps, {
        telemetry: cl.telemetry,
        zoneBox: ovSet.zoneBox,
        mittHint,
        onProgress: p => setTrackPct(p),
      })
      updateClip(slot, c => ({
        ...c,
        releaseTime: relT,
        mittTime: relT + res.mittRelSec,
        trail: res.trail,
      }))
      // Jump slightly past mid-flight so user immediately sees the full tracked path!
      const previewT = Math.min(v.duration || relT + 0.5, relT + res.mittRelSec * 0.72)
      await seekVideoExact(v, previewT)
      setTime(previewT)

      if (slot === 'A' && clips.some(c => c.id === 'B')) {
        setSoloSlot(null)
        setEditSlot('A')
        setOvSet(s => ({
          ...s,
          baseVideoSlot: 'B',
          mode: s.mode === 'studioBall' || s.mode === 'pureBallMatte' ? s.mode : 'studioBall',
        }))
        setClipMsg(
          `Tracked Pitch A (${res.detectedCount} ball detections, ${res.spriteCount} real sprites). Switched HD base to Pitch B, press Play or mark B Release!`,
        )
      } else if (slot === 'A') {
        setSoloSlot(null)
        setClipMsg(
          `Tracked Pitch A (${res.detectedCount} detections, ${res.spriteCount} real sprites). Now load Pitch B so Pitch A's tracked ball flies right over Pitch B!`,
        )
      } else {
        setSoloSlot(null)
        setClipMsg(`Tracked Pitch ${slot} (${res.detectedCount} detections, ${res.spriteCount} real sprites). Ready to play or Bake 0ms Tunnel!`)
      }
    } finally {
      setTrackingBusy(false)
      setTrackPct(null)
    }
  }

  // ---- Guided 3-Click Pitch Isolator (Release -> Mid-Flight -> Mitt -> Quadratic Physics Curve) ----
  const beginIsolateWizard = (slot: SlotId) => {
    const cl = clips.find(c => c.id === slot)
    const v = activeVideo(slot)
    if (!cl || !v) {
      setClipMsg(`Load Clip ${slot} first to isolate its baseball.`)
      return
    }
    clearBaked()
    setPlaying(false)
    SLOT_IDS.forEach(s => activeVideo(s)?.pause())
    setSoloSlot(slot)
    setEditSlot(slot)
    setTool('track')
    updateClip(slot, c => ({ ...c, trail: [] }))
    if (cl.releaseTime != null) {
      v.currentTime = cl.releaseTime
      setTime(cl.releaseTime)
    } else {
      setTime(v.currentTime)
    }
    setDur(v.duration || 0)
    setIsolateWizard({ slot, pts: [] })
    setClipMsg(`Isolate Clip ${slot} (1/3): Step to Release frame (◀/▶ keys) and click directly on the baseball.`)
  }

  // ---- 1-Click Statcast 3D Trajectory Projection (Zero Manual Ball Clicks) ----
  const runStatcastAutoProject = async () => {
    const withTel = clips.filter(c => c.telemetry?.plateX != null && c.telemetry?.plateZ != null)
    if (withTel.length === 0) {
      setClipMsg('Load pitches from the Pitch Finder first so Statcast 3D coordinates are available.')
      return
    }
    setPlaying(false)
    SLOT_IDS.forEach(s => activeVideo(s)?.pause())
    clearBaked()
    setSoloSlot(null)
    setIsolateWizard(null)

    let releasePt: { x: number; y: number } | null = null
    if (clipA?.trail[0]) {
      releasePt = { x: clipA.trail[0].x, y: clipA.trail[0].y }
    } else {
      const anyTracked = clips.find(c => c.trail.length > 0)
      if (anyTracked) releasePt = { x: anyTracked.trail[0].x, y: anyTracked.trail[0].y }
    }
    if (!releasePt) {
      const pAi = aiPlayers.find(p => p.role === 'pitcher' && p.throwWrist)
      if (pAi?.throwWrist) releasePt = pAi.throwWrist
    }
    if (!releasePt && clipA && activeVideo('A')?.videoWidth) {
      setAiBusy('Detecting pitcher release point...')
      try {
        const vA = activeVideo('A')!
        const aiCv = document.createElement('canvas')
        aiCv.width = 384; aiCv.height = 216
        const aiCtx = aiCv.getContext('2d')!
        await seekVideoExact(vA, clipA.releaseTime ?? vA.currentTime)
        drawVideoContained(aiCtx, vA, aiCv.width, aiCv.height)
        const hand = clipA.telemetry?.throws === 'L' ? 'L' : 'R'
        const res = await analyzeFrameAi(aiCv, hand)
        setAiPlayers(res.players)
        const pAi = res.players.find(p => p.role === 'pitcher' && p.throwWrist)
        if (pAi?.throwWrist) releasePt = pAi.throwWrist
      } finally {
        setAiBusy(null)
      }
    }
    const finalRel = releasePt ?? { x: 0.44, y: 0.42 }

    let mapped = 0
    setClips(prev =>
      prev.map(c => {
        if (!c.telemetry || c.telemetry.plateX == null || c.telemetry.plateZ == null) return c
        const curve = projectStatcastToStage(c.telemetry, finalRel, ovSet.zoneBox, fps)
        if (!curve) return c
        mapped++
        return { ...c, trail: curve }
      }),
    )
    setOvSet(s => ({ ...s, mode: 'studioBall', showZoneBox: true, showTrails: true, pinAtPlate: true }))
    setClipMsg(
      `Mapped Statcast 3D trajectories onto ${mapped} clip(s) in Broadcast Ball mode (zero artifacts). Align Zone Box over home plate if needed, then Bake 0ms Tunnel.`,
    )
  }

  // ---- Zero-Drift Frame-Exact Tunnel Baker (Pure Isolated Baseball over 100% Untouched Base Video) ----
  const bakeLockedTunnel = async () => {
    const vBase = activeVideo(baseSlot)
    if (!baseClip || !vBase?.videoWidth) {
      setClipMsg(`Load Base Clip ${baseSlot} first.`)
      return
    }
    const enabledOverlays = clips.filter(
      c => c.id !== baseSlot && c.enabled && (activeVideo(c.id)?.videoWidth || c.trail.length >= 2),
    )
    if (enabledOverlays.length === 0) {
      setClipMsg('Load both Pitch A and Pitch B to bake a tunnel.')
      return
    }
    const needsTrackWarn =
      (ovSet.mode === 'studioBall' || ovSet.mode === 'pureBallMatte') &&
      enabledOverlays.every(c => c.trail.length < 2)
    if (needsTrackWarn) {
      setClipMsg(`Track Clip ${enabledOverlays[0].id} first: click the baseball at Release so only the isolated baseball overlays Base ${baseSlot}.`)
      return
    }
    setPlaying(false)
    SLOT_IDS.forEach(s => activeVideo(s)?.pause())
    setSoloSlot(null)
    setIsolateWizard(null)
    setTrackArmedSlot(null)

    const rBase = baseClip.releaseTime ?? Math.max(0.45, vBase.currentTime)
    const mittRel = baseClip.mittTime != null && baseClip.mittTime > rBase + 0.15 ? Math.min(0.85, baseClip.mittTime - rBase) : 0.48
    const preSec = 0.35
    const postSec = mittRel + 0.04
    const totalFrames = Math.max(12, Math.min(90, Math.round((preSec + postSec) * fps)))
    const W = 1280, H = 720
    const off = document.createElement('canvas')
    off.width = W
    off.height = H
    const octx = off.getContext('2d')
    if (!octx) return

    const useAiMask =
      ovSet.mode === 'ballMask' ||
      (ovSet.mode === 'broadcastPin' && enabledOverlays.some(c => c.trail.length < 2))

    const aiCv = document.createElement('canvas')
    aiCv.width = 384
    aiCv.height = 216
    const aiCtx = aiCv.getContext('2d')!
    const hand = baseClip.telemetry?.throws === 'L' ? 'L' : 'R'

    const comp = getCompositor()
    comp.clearRefFrames()
    setBakingPct(1)
    setClipMsg(
      useAiMask
        ? 'Capturing clean backgrounds & running AI player-exclusion masks...'
        : `Baking 0ms-drift isolated baseball overlay over untouched HD Clip ${baseSlot}...`,
    )

    if (useAiMask) {
      for (const c of enabledOverlays) {
        const v = activeVideo(c.id)
        if (!v?.videoWidth) continue
        const rC = c.releaseTime ?? rBase
        await seekVideoExact(v, Math.max(0.02, rC - 0.32))
        comp.captureRefFrame(c.id, v, c.transform, W, H)
      }
    }

    const out: BakedFrame[] = []
    const lastMasks: Partial<Record<SlotId, FrameAiAnalysis>> = {}
    const autoDetectedTrails = new Map<SlotId, { relSec: number; x: number; y: number }[]>()

    for (let i = 0; i < totalFrames; i++) {
      const relSec = -preSec + i / fps
      const tBase = Math.max(0, rBase + relSec)
      const seeks: Promise<void>[] = [seekVideoExact(vBase, tBase)]
      for (const c of enabledOverlays) {
        if (!needsSecondaryDecode(c)) continue
        const vOv = activeVideo(c.id)
        if (!vOv?.videoWidth) continue
        const rC = c.releaseTime ?? rBase
        seeks.push(seekVideoExact(vOv, Math.max(0, rC + relSec)))
      }
      await Promise.all(seeks)

      if (useAiMask && (i % 2 === 0 || i === 0)) {
        for (const c of enabledOverlays) {
          const vOv = activeVideo(c.id)
          if (!vOv?.videoWidth) continue
          aiCtx.clearRect(0, 0, aiCv.width, aiCv.height)
          drawVideoContained(aiCtx, vOv, aiCv.width, aiCv.height, c.transform)
          lastMasks[c.id] = await analyzeFrameAi(aiCv, hand)
        }
        if (i === Math.floor(preSec * fps)) {
          aiCtx.clearRect(0, 0, aiCv.width, aiCv.height)
          drawVideoContained(aiCtx, vBase, aiCv.width, aiCv.height)
          const aiA = await analyzeFrameAi(aiCv, hand)
          setAiPlayers(aiA.players)
        }
      }

      const detected = comp.compose(octx, W, H, clips, vRefs.current, ovSet, relSec, {
        highResMask: true,
        skipDecor: true,
        aiMasks: useAiMask ? lastMasks : undefined,
      })
      if (useAiMask && relSec >= 0 && relSec <= mittRel) {
        for (const c of enabledOverlays) {
          const hit = detected[c.id]
          if (hit) {
            const arr = autoDetectedTrails.get(c.id) ?? []
            const prev = arr[arr.length - 1]
            if (!prev || Math.hypot(hit.x - prev.x, hit.y - prev.y) < 0.09) {
              arr.push({ relSec, x: hit.x, y: hit.y })
              autoDetectedTrails.set(c.id, arr)
            }
          }
        }
      }
      const bitmap = await createImageBitmap(off)
      out.push({ relSec, bitmap })
      setBakingPct(Math.round(((i + 1) / totalFrames) * 100))
    }

    if (autoDetectedTrails.size > 0) {
      setClips(prev =>
        prev.map(c => {
          if (c.id === baseSlot || c.trail.length >= 2) return c
          const auto = autoDetectedTrails.get(c.id)
          return auto && auto.length >= 3 ? { ...c, trail: auto } : c
        }),
      )
    }

    liveAiMasksRef.current = lastMasks
    setBaked(prev => {
      prev?.forEach(f => f.bitmap.close())
      return out
    })
    setBakedIdx(0)
    setBakingPct(null)
    bakedClockRef.current = { lastMs: performance.now(), accFrames: 0, freezeLeftMs: 0 }
    setPlaying(true)
    setClipMsg(
      useAiMask
        ? `Baked ${out.length} AI-masked frames (0ms drift).`
        : `Baked ${out.length} crisp zero-artifact frames (0ms drift, 100% solid Clip ${baseSlot}).`,
    )
  }

  // ---- Export Breakdown Clip (16:9 / 4:5 / 9:16 with Trails + Statcast HUD + Auto-Ramp + Mitt Freeze) ----
  const exportBakedVideo = async () => {
    if (!baked || baked.length === 0) return
    setExportingClip(true)
    setExportUrl(old => { if (old) URL.revokeObjectURL(old.url); return null })
    try {
      const srcW = baked[0].bitmap.width, srcH = baked[0].bitmap.height
      const geom = aspectCropGeometry(ovSet.aspect, srcW, srcH, ovSet.cropX)
      const cv = document.createElement('canvas')
      cv.width = geom.outW
      cv.height = geom.outH
      const ctx = cv.getContext('2d')
      if (!ctx) return

      const stream = cv.captureStream(30)
      const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m))
      const mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10_000_000 })
      const parts: Blob[] = []
      mr.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
      const done = new Promise<Blob>(resolve => { mr.onstop = () => resolve(new Blob(parts, { type: 'video/webm' })) })
      mr.start()

      const fam = getComputedStyle(document.body).fontFamily
      const comp = getCompositor()
      const isSplitCam = ovSet.aspect === '9:16-split'
      const topH = isSplitCam ? Math.round(geom.outH * 0.56) : geom.outH
      const drawExportFrame = (frame: BakedFrame) => {
        ctx.fillStyle = '#070A10'
        ctx.fillRect(0, 0, geom.outW, geom.outH)
        ctx.drawImage(frame.bitmap, geom.sx, geom.sy, geom.sw, geom.sh, 0, 0, geom.outW, topH)

        ctx.save()
        ctx.beginPath()
        ctx.rect(0, 0, geom.outW, topH)
        ctx.clip()
        const scaleX = geom.outW / geom.sw, scaleY = topH / geom.sh
        ctx.translate(-geom.sx * scaleX, -geom.sy * scaleY)
        comp.drawTrailsAndLabels(ctx, srcW * scaleX, srcH * scaleY, clips, ovSet, frame.relSec)
        ctx.restore()

        if (isSplitCam) {
          // Bottom 44%: live creator facecam (Jomboy vertical breakdown style!) or clean studio slate
          const camY = topH
          const camH = geom.outH - topH - (brand.bar ? BAR_H : 0)
          const camV = vC.current
          if (camOn && camV && camV.videoWidth) {
            const sc = Math.max(geom.outW / camV.videoWidth, camH / camV.videoHeight)
            const dw = camV.videoWidth * sc, dh = camV.videoHeight * sc
            ctx.save()
            ctx.beginPath(); ctx.rect(0, camY, geom.outW, camH); ctx.clip()
            ctx.drawImage(camV, (geom.outW - dw) / 2, camY + (camH - dh) / 2, dw, dh)
            ctx.restore()
          } else {
            ctx.fillStyle = '#111827'
            ctx.fillRect(0, camY, geom.outW, camH)
          }
          ctx.fillStyle = '#FF5722'
          ctx.fillRect(0, camY - 2, geom.outW, 4)
        } else {
          comp.drawTelemetryHud(ctx, geom.outW, brand.bar ? geom.outH - BAR_H : geom.outH, clips, pitcher?.name ?? null, ovSet, frame.relSec)
        }
        if (brand.bar) drawBrand(ctx, geom.outW, geom.outH, brand, mark.current, fam)
      }

      for (let cycle = 0; cycle < 2; cycle++) {
        for (let i = 0; i < baked.length; i++) {
          const f = baked[i]
          drawExportFrame(f)
          const holdMs = autoRamp ? (f.relSec < -0.02 ? 22 : f.relSec <= 0.44 ? 68 : 34) : Math.round(1000 / (fps * rate))
          await new Promise(r => setTimeout(r, holdMs))
        }
        const last = baked[baked.length - 1]
        for (let k = 0; k < 28; k++) {
          drawExportFrame(last)
          await new Promise(r => setTimeout(r, 50))
        }
      }

      mr.stop()
      const blob = await done
      const d = new Date(), z = (n: number) => String(n).padStart(2, '0')
      const name = `x9-breakdown-${ovSet.aspect.replace(':', 'x')}-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.webm`
      setExportUrl({ url: URL.createObjectURL(blob), name })
      setClipMsg(`Export ready: ${name}`)
    } finally {
      setExportingClip(false)
    }
  }

  // ---- Annotations drawer ----
  const drawAnns = (ctx: CanvasRenderingContext2D, w: number, h: number, k: number, list: Ann[], t: number) => {
    const half = 0.5 / fps + 0.002
    for (const a of list) {
      if (a.frameOnly && Math.abs(a.t - t) > half) continue
      ctx.strokeStyle = a.color
      ctx.fillStyle = a.color
      ctx.lineWidth = a.width * k
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      const P = a.pts.map(p => ({ x: p.x * w, y: p.y * h }))
      ctx.beginPath()
      if (a.kind === 'line' || a.kind === 'arrow') {
        if (P.length < 2) continue
        ctx.moveTo(P[0].x, P[0].y); ctx.lineTo(P[1].x, P[1].y); ctx.stroke()
        if (a.kind === 'arrow') {
          const ang = Math.atan2(P[1].y - P[0].y, P[1].x - P[0].x), s = 12 * k + a.width * k
          ctx.beginPath(); ctx.moveTo(P[1].x, P[1].y)
          ctx.lineTo(P[1].x - s * Math.cos(ang - 0.45), P[1].y - s * Math.sin(ang - 0.45))
          ctx.lineTo(P[1].x - s * Math.cos(ang + 0.45), P[1].y - s * Math.sin(ang + 0.45))
          ctx.closePath(); ctx.fill()
        }
      } else if (a.kind === 'circle') {
        if (P.length < 2) continue
        ctx.arc(P[0].x, P[0].y, Math.hypot(P[1].x - P[0].x, P[1].y - P[0].y), 0, Math.PI * 2); ctx.stroke()
      } else if (a.kind === 'rect') {
        if (P.length < 2) continue
        ctx.strokeRect(P[0].x, P[0].y, P[1].x - P[0].x, P[1].y - P[0].y)
      } else if (a.kind === 'free') {
        P.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke()
      } else if (a.kind === 'angle') {
        if (P.length >= 2) { ctx.moveTo(P[0].x, P[0].y); ctx.lineTo(P[1].x, P[1].y); if (P[2]) ctx.lineTo(P[2].x, P[2].y); ctx.stroke() }
        if (P.length === 3) {
          const a1 = Math.atan2(P[0].y - P[1].y, P[0].x - P[1].x), a2 = Math.atan2(P[2].y - P[1].y, P[2].x - P[1].x)
          let d = (Math.abs(a1 - a2) * 180) / Math.PI; if (d > 180) d = 360 - d
          ctx.font = `800 ${16 * k}px system-ui, sans-serif`; ctx.lineWidth = 4 * k; ctx.strokeStyle = '#000'
          ctx.strokeText(`${d.toFixed(1)}°`, P[1].x + 10 * k, P[1].y - 10 * k); ctx.fillText(`${d.toFixed(1)}°`, P[1].x + 10 * k, P[1].y - 10 * k)
        }
      } else if (a.kind === 'text' && a.text) {
        ctx.font = `800 ${18 * k}px system-ui, sans-serif`; ctx.lineWidth = 4 * k; ctx.strokeStyle = '#000'
        ctx.strokeText(a.text, P[0].x, P[0].y); ctx.fillText(a.text, P[0].x, P[0].y)
      }
    }
  }

  // ---- Main Unified Stage Paint Loop ----
  const paintStage = (targetCtx?: CanvasRenderingContext2D, outW?: number, outH?: number) => {
    const c = stageCv.current, w = wrap.current
    if (!c || !w) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const W = outW ?? Math.round(w.clientWidth * dpr)
    const H = outH ?? Math.round(w.clientHeight * dpr)
    if (!targetCtx && (c.width !== W || c.height !== H)) { c.width = W; c.height = H }
    const ctx = targetCtx ?? c.getContext('2d')
    if (!ctx) return

    ctx.fillStyle = '#05070D'
    ctx.fillRect(0, 0, W, H)
    const comp = getCompositor()
    const vBase = activeVideo(baseSlot)
    let curRelSec: number | null = baseClip?.releaseTime != null && vBase ? vBase.currentTime - baseClip.releaseTime : null

    if (baked && baked.length > 0) {
      const f = baked[Math.max(0, Math.min(baked.length - 1, bakedIdx))]
      curRelSec = f.relSec
      ctx.drawImage(f.bitmap, 0, 0, W, H)
      comp.drawTrailsAndLabels(ctx, W, H, clips, ovSet, f.relSec)
    } else if (soloSlot && clips.some(cl => cl.id === soloSlot)) {
      const v = activeVideo(soloSlot)
      const cl = clips.find(x => x.id === soloSlot)!
      if (v && v.videoWidth) {
        drawVideoContained(ctx, v, W, H)
        curRelSec = cl.releaseTime != null ? v.currentTime - cl.releaseTime : null
        comp.drawTrailsAndLabels(ctx, W, H, [cl], ovSet, curRelSec)
      }
    } else if (layout === 'wipe' && baseClip && overlayClips.length > 0 && vBase?.videoWidth) {
      // Interactive Wipe Split (Left = Base Video, Right = active overlay clip)
      const ovClip = clips.find(x => x.id === editSlot && x.id !== baseSlot) ?? overlayClips[0]
      const vB = activeVideo(ovClip.id)
      drawVideoContained(ctx, vBase, W, H)
      if (vB?.videoWidth) {
        const splitX = Math.round(ovSet.wipeX * W)
        ctx.save()
        ctx.beginPath()
        ctx.rect(splitX, 0, W - splitX, H)
        ctx.clip()
        drawVideoContained(ctx, vB, W, H, ovClip.transform)
        ctx.restore()
        ctx.save()
        ctx.strokeStyle = '#FF5722'
        ctx.lineWidth = 3
        ctx.beginPath(); ctx.moveTo(splitX, 0); ctx.lineTo(splitX, H); ctx.stroke()
        ctx.fillStyle = '#FF5722'
        ctx.beginPath(); ctx.arc(splitX, H / 2, 12, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = '#fff'
        ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
        ctx.fillText('↔', splitX, H / 2)
        ctx.restore()
      }
    } else if (layout === 'side' && clips.length >= 2) {
      const shown = clips.filter(x => x.enabled).slice(0, 2)
      shown.forEach((cl, idx) => {
        const v = activeVideo(cl.id)
        if (!v?.videoWidth) return
        const bw = W / shown.length
        ctx.save()
        ctx.translate(idx * bw, 0)
        drawVideoContained(ctx, v, bw, H)
        ctx.restore()
      })
    } else if (layout === 'quad' && clips.length >= 2) {
      // Synchronized 2x2 MLB Scouting Quad
      const shown = clips.slice(0, 4)
      const hw = W / 2, hh = H / 2
      shown.forEach((cl, idx) => {
        const v = activeVideo(cl.id)
        const gx = (idx % 2) * hw, gy = Math.floor(idx / 2) * hh
        ctx.save()
        ctx.translate(gx, gy)
        ctx.beginPath(); ctx.rect(0, 0, hw, hh); ctx.clip()
        if (v?.videoWidth) drawVideoContained(ctx, v, hw, hh)
        ctx.fillStyle = 'rgba(9,13,22,0.82)'
        ctx.fillRect(8, 8, 175, 24)
        ctx.fillStyle = cl.color
        ctx.fillRect(8, 8, 4, 24)
        ctx.fillStyle = '#fff'
        ctx.font = '800 12px system-ui, sans-serif'; ctx.textBaseline = 'middle'
        ctx.fillText(`${cl.id} · ${cl.label}`, 18, 20)
        ctx.restore()
      })
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(hw, 0); ctx.lineTo(hw, H); ctx.moveTo(0, hh); ctx.lineTo(W, hh); ctx.stroke()
    } else {
      comp.compose(ctx, W, H, clips, vRefs.current, ovSet, curRelSec, { aiMasks: liveAiMasksRef.current })
    }

    // Optional AI Player Recognition & Pitcher Skeleton HUD
    if (!targetCtx && showAiPose && aiPlayers.length > 0) {
      drawAiPoseOverlay(ctx, W, H, aiPlayers)
    }

    // Draw guided 3-Click Pitch Isolator anchor crosshairs
    if (!targetCtx && isolateWizard && isolateWizard.pts.length > 0) {
      const labels = ['1 · REL', '2 · MID', '3 · MITT']
      isolateWizard.pts.forEach((pt, idx) => {
        const px = pt.x * W, py = pt.y * H
        ctx.save()
        ctx.strokeStyle = '#FF5722'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(px, py, 9, 0, Math.PI * 2)
        ctx.moveTo(px - 14, py); ctx.lineTo(px + 14, py)
        ctx.moveTo(px, py - 14); ctx.lineTo(px, py + 14)
        ctx.stroke()
        ctx.fillStyle = '#FFFFFF'
        ctx.font = '800 11px system-ui, sans-serif'
        ctx.fillText(labels[idx] ?? String(idx + 1), px + 12, py - 8)
        ctx.restore()
      })
    }

    // Draw visual landmark pins while in 4-click Rubber+Plate Alignment mode
    if (!targetCtx && tool === 'match' && matchPts.length > 0) {
      const labels = ['A1', 'B1', 'A2', 'B2']
      matchPts.forEach((pt, idx) => {
        const px = pt.x * W, py = pt.y * H
        ctx.save()
        ctx.strokeStyle = idx % 2 === 0 ? '#FF5722' : '#38BDF8'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(px - 10, py); ctx.lineTo(px + 10, py)
        ctx.moveTo(px, py - 10); ctx.lineTo(px, py + 10)
        ctx.stroke()
        ctx.fillStyle = idx % 2 === 0 ? '#FF5722' : '#38BDF8'
        ctx.font = '800 11px system-ui, sans-serif'
        ctx.fillText(labels[idx], px + 8, py - 6)
        ctx.restore()
      })
    }

    if (showAnns) drawAnns(ctx, W, H, W / Math.max(1, w.clientWidth), draft.current ? [...anns, draft.current] : anns, vBase?.currentTime ?? 0)
    if (layout === 'overlay' || baked) {
      comp.drawTelemetryHud(ctx, W, H, clips, pitcher?.name ?? null, ovSet, curRelSec)
    }

    // Aspect crop framing mask (when 4:5 or 9:16 active)
    if (!targetCtx && ovSet.aspect !== '16:9') {
      const g = aspectCropGeometry(ovSet.aspect, W, H, ovSet.cropX)
      ctx.save()
      ctx.fillStyle = 'rgba(0,0,0,0.52)'
      ctx.fillRect(0, 0, g.sx, H)
      ctx.fillRect(g.sx + g.sw, 0, W - (g.sx + g.sw), H)
      ctx.strokeStyle = 'rgba(255, 87, 34, 0.9)'
      ctx.lineWidth = 2
      ctx.strokeRect(g.sx, 1, g.sw, H - 2)
      ctx.restore()
    }

    if (!targetCtx && guides) {
      ctx.save()
      ctx.strokeStyle = 'rgba(255,255,255,.38)'
      ctx.lineWidth = 1
      ctx.setLineDash([6, 6])
      ctx.beginPath()
      for (const f of [1 / 3, 1 / 2, 2 / 3]) {
        ctx.moveTo(W * f, 0); ctx.lineTo(W * f, H)
        ctx.moveTo(0, H * f); ctx.lineTo(W, H * f)
      }
      ctx.stroke()
      ctx.restore()
    }
  }

  // ---- Animation Loop ----
  useEffect(() => {
    let raf = 0
    const tick = (now: number) => {
      if (baked && baked.length > 0) {
        if (playing) {
          const clk = bakedClockRef.current
          const dtMs = clk.lastMs ? Math.min(100, now - clk.lastMs) : 16
          clk.lastMs = now
          if (clk.freezeLeftMs > 0) {
            clk.freezeLeftMs -= dtMs
            if (clk.freezeLeftMs <= 0) setBakedIdx(0)
          } else {
            const curFrame = baked[bakedIdx] ?? baked[0]
            const effRate = autoRamp ? (curFrame.relSec < -0.02 ? 0.72 : curFrame.relSec <= 0.44 ? 0.2 : 0.45) : rate
            clk.accFrames += (dtMs / 1000) * fps * effRate
            if (clk.accFrames >= 1) {
              const stepN = Math.floor(clk.accFrames)
              clk.accFrames -= stepN
              setBakedIdx(prev => {
                const next = prev + stepN
                if (next >= baked.length) {
                  clk.freezeLeftMs = autoRamp ? 1400 : 250
                  return baked.length - 1
                }
                return next
              })
            }
          }
        }
        paintStage()
        raf = requestAnimationFrame(tick)
        return
      }

      const mVid = activeVideo(masterSlot)
      if (mVid) {
        if (masterSlot === baseSlot) {
          if (loop.b != null && mVid.currentTime >= loop.b) {
            mVid.currentTime = loop.a ?? 0
            for (const cl of clips) {
              if (!needsSecondaryDecode(cl)) continue
              const v = activeVideo(cl.id)
              if (v) v.currentTime = syncedTimeFor(cl, loop.a ?? 0)
            }
          }
          if (!mVid.paused) {
            for (const cl of clips) {
              if (!needsSecondaryDecode(cl)) continue
              const v = activeVideo(cl.id)
              if (!v) continue
              const want = syncedTimeFor(cl, mVid.currentTime)
              if (Math.abs(v.currentTime - want) > 0.022) v.currentTime = want
            }
          }
        }
        setTime(mVid.currentTime)
      }
      paintStage()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baked, bakedIdx, playing, autoRamp, rate, fps, masterSlot, baseSlot, clips, ovSet, layout, soloSlot, loop, anns, showAnns, guides, zoom, color, lw, matchPts, isolateWizard, trackArmedSlot, mittAdjustSlot, tool, pitcher, showAiPose, aiPlayers])

  // ---- Stage Pointer Events ----
  const norm = (e: React.PointerEvent): Pt => {
    const r = inner.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
  }

  const down = (e: React.PointerEvent) => {
    if (!clipA && !soloSlot) return
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    const p = norm(e)

    if (layout === 'wipe' && !baked) {
      dragWipe.current = true
      setOvSet(s => ({ ...s, wipeX: Math.max(0.05, Math.min(0.95, p.x)) }))
      return
    }
    if (tool === 'pan') { dragPan.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; return }
    if (tool === 'moveOverlay') {
      const target = clips.find(c => c.id === editSlot && c.id !== baseSlot) ?? overlayClips[0]
      if (target) dragOverlay.current = { x: e.clientX, y: e.clientY, tx: target.transform.x, ty: target.transform.y }
      return
    }
    if (tool === 'corridor') {
      dragCorridor.current = { p0: p }
      setOvSet(s => ({ ...s, showCorridor: true, corridor: { x: p.x, y: p.y, w: 0.02, h: 0.02 } }))
      return
    }
    if (tool === 'zonebox') {
      dragZoneBox.current = { p0: p }
      setOvSet(s => ({ ...s, showZoneBox: true, zoneBox: { x: p.x, y: p.y, w: 0.02, h: 0.02 } }))
      return
    }
    if (tool === 'track') {
      // 1-Click Release Auto-Tracker: user clicks the ball at Release -> system auto-tracks full flight & caches ball sprites!
      if (trackArmedSlot) {
        const slot = trackArmedSlot
        const target = clips.find(c => c.id === slot)
        const v = activeVideo(slot)
        if (!target || !v) return
        const finalPt = autoSnapBall ? getCompositor().snapToBaseball(v, slot === baseSlot ? undefined : target.transform, p.x, p.y, slot) : p
        void runReleaseAutoTrack(slot, v.currentTime, finalPt)
        return
      }

      // 1-Click Mitt Endpoint Refinement: refits exact parabola through Release + auto-tracked flight + clicked Mitt!
      if (mittAdjustSlot) {
        const slot = mittAdjustSlot
        const target = clips.find(c => c.id === slot)
        const v = activeVideo(slot)
        if (!target || !v || target.releaseTime == null || target.trail.length === 0) {
          setMittAdjustSlot(null)
          return
        }
        const finalPt = autoSnapBall ? getCompositor().snapToBaseball(v, slot === baseSlot ? undefined : target.transform, p.x, p.y, slot) : p
        const mittRel = Math.max(0.18, v.currentTime - target.releaseTime)
        const relPt = { x: target.trail[0].x, y: target.trail[0].y }
        void runReleaseAutoTrack(slot, target.releaseTime, relPt, { relSec: mittRel, x: finalPt.x, y: finalPt.y })
        return
      }

      // Guided 3-Click Pitch Isolator (Release -> Mid-Flight -> Mitt -> Quadratic Physics Fit)
      if (isolateWizard) {
        const slot = isolateWizard.slot
        const target = clips.find(c => c.id === slot)
        const v = activeVideo(slot)
        if (!target || !v) return
        const finalPt = autoSnapBall ? getCompositor().snapToBaseball(v, slot === 'A' ? undefined : target.transform, p.x, p.y, slot) : p
        const stepIdx = isolateWizard.pts.length

        if (stepIdx === 0) {
          // Click 1: Release frame
          const relT = v.currentTime
          const pt0: TrailPoint = { relSec: 0, x: finalPt.x, y: finalPt.y }
          updateClip(slot, c => ({ ...c, releaseTime: relT, trail: [pt0] }))
          const nextT = Math.min(v.duration || relT + 1, relT + 10 / fps)
          v.currentTime = nextT
          setTime(nextT)
          setIsolateWizard({ slot, pts: [pt0] })
          setClipMsg(`Isolate Clip ${slot} (2/3): Stepped +10f forward. Click the baseball mid-flight (use ◀/▶ if needed).`)
        } else if (stepIdx === 1) {
          // Click 2: Mid-Flight
          const rC = target.releaseTime ?? 0
          const relSec = Math.max(0.03, v.currentTime - rC)
          const pt1: TrailPoint = { relSec, x: finalPt.x, y: finalPt.y }
          const nextPts = [isolateWizard.pts[0], pt1]
          updateClip(slot, c => ({ ...c, trail: nextPts }))
          const nextT = Math.min(v.duration || v.currentTime + 1, v.currentTime + 14 / fps)
          v.currentTime = nextT
          setTime(nextT)
          setIsolateWizard({ slot, pts: nextPts })
          setClipMsg(`Isolate Clip ${slot} (3/3): Stepped +14f forward. Click the baseball at Catcher's Mitt.`)
        } else {
          // Click 3: Catcher's Mitt -> Fit exact 60fps quadratic parabola!
          const rC = target.releaseTime ?? 0
          const prevRel = isolateWizard.pts[1]?.relSec ?? 0.12
          const relSec = Math.max(prevRel + 0.03, v.currentTime - rC)
          const pt2: TrailPoint = { relSec, x: finalPt.x, y: finalPt.y }
          const smoothCurve = fitQuadraticBallFlight([isolateWizard.pts[0], isolateWizard.pts[1], pt2], fps)
          const mittT = v.currentTime
          updateClip(slot, c => ({
            ...c,
            trail: smoothCurve,
            mittTime: slot === 'A' ? mittT : c.mittTime,
          }))
          setIsolateWizard(null)
          setSoloSlot(null)
          setOvSet(s => ({
            ...s,
            mode: s.mode === 'studioBall' || s.mode === 'pureBallMatte' || s.mode === 'broadcastPin' ? s.mode : 'studioBall',
          }))
          const vA = activeVideo('A')
          if (vA) {
            const syncT = clipA?.releaseTime ?? vA.currentTime
            vA.currentTime = syncT
            setDur(vA.duration || 0)
            setTime(syncT)
          }
          setClipMsg(`Isolated Clip ${slot} (${smoothCurve.length} smooth 60fps frames, zero artifacts). Click Bake 0ms Tunnel!`)
        }
        return
      }

      const slot = soloSlot ?? (clips.some(c => c.id === editSlot) ? editSlot : 'A')
      const target = clips.find(c => c.id === slot)
      const v = activeVideo(slot)
      if (!target || !v) return
      const relSec = baked && baked[bakedIdx] ? baked[bakedIdx].relSec : target.releaseTime != null ? v.currentTime - target.releaseTime : v.currentTime
      const finalPt = autoSnapBall && !baked ? getCompositor().snapToBaseball(v, slot === 'A' ? undefined : target.transform, p.x, p.y, slot) : p
      updateClip(slot, c => ({
        ...c,
        trail: [...c.trail.filter(pt => Math.abs(pt.relSec - relSec) > 0.008), { relSec, x: finalPt.x, y: finalPt.y }].sort((a, b) => a.relSec - b.relSec),
      }))
      setClipMsg(`Pinned Clip ${slot} ball (${autoSnapBall ? 'auto-snapped' : 'manual'}) at ${relSec >= 0 ? '+' : ''}${Math.round(relSec * 1000)}ms.`)
      return
    }
    if (tool === 'match') {
      const target = clips.find(c => c.id === editSlot && c.id !== 'A')
      if (!target) { setClipMsg('Load an overlay clip (B, C, or D) first.'); return }
      setMatchPts(m => {
        const next = [...m, p]
        if (next.length < 4) return next
        const w = wrap.current
        if (w) {
          const solved = solveSimilarityTransform(target.transform, next[0], next[1], next[2], next[3], w.clientWidth, w.clientHeight)
          if (!solved) setClipMsg('Use landmarks further apart: Pitching Rubber and Home Plate corner.')
          else {
            clearBaked()
            getCompositor().clearRefFrames()
            updateClip(target.id, c => ({ ...c, transform: solved }))
            setOvSet(s => ({ ...s, mode: 'studioBall' }))
            setClipMsg(`Aligned Clip ${target.id} (scale ${(solved.s * 100).toFixed(1)}%, rot ${((solved.rot * 180) / Math.PI).toFixed(2)}°).`)
          }
        }
        return []
      })
      return
    }

    const base = { id: idRef.current, color, width: lw, t: activeVideo('A')?.currentTime ?? 0, frameOnly }
    if (tool === 'text') { setTextAt({ p, v: '' }); return }
    if (tool === 'angle') {
      if (draft.current && draft.current.kind === 'angle') {
        const d = draft.current
        d.pts = [...d.pts.slice(0, d.pts.length - 1), p]
        if (d.pts.length === 3) { setAnns(a => [...a, { ...d }]); idRef.current++; draft.current = null }
        else d.pts = [...d.pts, p]
        bump(n => n + 1)
        return
      }
      draft.current = { ...base, kind: 'angle', pts: [p, p] }
      bump(n => n + 1)
      return
    }
    draft.current = { ...base, kind: tool, pts: tool === 'free' ? [p] : [p, p] }
  }

  const move = (e: React.PointerEvent) => {
    if (dragWipe.current) {
      const p = norm(e)
      setOvSet(s => ({ ...s, wipeX: Math.max(0.05, Math.min(0.95, p.x)) }))
      return
    }
    if (dragOverlay.current) {
      const r = inner.current!.getBoundingClientRect(), d = dragOverlay.current
      updateClip(editSlot, c => ({ ...c, transform: { ...c.transform, x: d.tx + (e.clientX - d.x) / r.width, y: d.ty + (e.clientY - d.y) / r.height } }))
      return
    }
    if (dragCorridor.current) {
      const p = norm(e), p0 = dragCorridor.current.p0
      const x = Math.max(0, Math.min(p0.x, p.x)), y = Math.max(0, Math.min(p0.y, p.y))
      setOvSet(s => ({ ...s, corridor: { x, y, w: Math.max(0.06, Math.min(1 - x, Math.abs(p.x - p0.x))), h: Math.max(0.08, Math.min(1 - y, Math.abs(p.y - p0.y))) } }))
      return
    }
    if (dragZoneBox.current) {
      const p = norm(e), p0 = dragZoneBox.current.p0
      const x = Math.max(0, Math.min(p0.x, p.x)), y = Math.max(0, Math.min(p0.y, p.y))
      setOvSet(s => ({ ...s, zoneBox: { x, y, w: Math.max(0.03, Math.min(1 - x, Math.abs(p.x - p0.x))), h: Math.max(0.04, Math.min(1 - y, Math.abs(p.y - p0.y))) } }))
      return
    }
    if (dragPan.current) { setPan({ x: dragPan.current.px + e.clientX - dragPan.current.x, y: dragPan.current.py + e.clientY - dragPan.current.y }); return }
    const d = draft.current
    if (!d) return
    const p = norm(e)
    if (d.kind === 'free') d.pts = [...d.pts, p]
    else if (d.kind === 'angle') d.pts = [...d.pts.slice(0, d.pts.length - 1), p]
    else d.pts = [d.pts[0], p]
  }

  const up = () => {
    dragPan.current = null
    dragOverlay.current = null
    dragCorridor.current = null
    dragZoneBox.current = null
    dragWipe.current = false
    const d = draft.current
    if (!d || d.kind === 'angle') return
    draft.current = null
    const moved = d.kind === 'free' ? d.pts.length > 2 : Math.hypot(d.pts[1].x - d.pts[0].x, d.pts[1].y - d.pts[0].y) > 0.004
    if (moved) { setAnns(a => [...a, d]); idRef.current++ }
  }

  const wheel = (e: React.WheelEvent) => {
    if (!wrap.current) return
    const r = wrap.current.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top
    const nz = Math.max(1, Math.min(6, zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)))
    setPan(p => (nz === 1 ? { x: 0, y: 0 } : { x: cx - (cx - p.x) * (nz / zoom), y: cy - (cy - p.y) * (nz / zoom) }))
    setZoom(nz)
  }

  const addText = () => {
    if (textAt && textAt.v.trim()) setAnns(a => [...a, { id: idRef.current++, kind: 'text', pts: [textAt.p], color, width: lw, t: activeVideo('A')?.currentTime ?? 0, frameOnly, text: textAt.v.trim() }])
    setTextAt(null)
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return
      if (e.code === 'Space') { e.preventDefault(); toggle() }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); step(e.shiftKey ? -10 : -1) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(e.shiftKey ? 10 : 1) }
      else if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); setAnns(a => a.slice(0, -1)) }
      else if (!e.metaKey && !e.ctrlKey) {
        const f = TOOLS.find(x => x[2].toLowerCase() === e.key.toLowerCase())
        if (f) setTool(f[0])
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [toggle, step])

  const savePng = () => {
    if (!clipA && !baked) return
    const W = 1920, H = 1080
    const c = document.createElement('canvas')
    c.width = W; c.height = H
    const ctx = c.getContext('2d')
    if (!ctx) return
    paintStage(ctx, W, H)
    try { c.toDataURL() } catch { setClipMsg('Cannot export PNG from cross-origin stream; open a local clip.'); return }
    c.toBlob(bl => {
      if (!bl) return
      const u = URL.createObjectURL(bl), l = document.createElement('a')
      l.href = u; l.download = `x9-frame-f${Math.round(time * fps)}.png`; l.click()
      setTimeout(() => URL.revokeObjectURL(u), 2000)
    }, 'image/png')
  }

  // ---- Pitch Finder & Smart Auto-Pair Tunneling Suggestions ----
  const find = async () => { setMsg(''); const r = await searchPitchers(q); if (r.ok) setHits(r.data); else setMsg(r.error) }
  const openPitcher = async (p: PitcherHit) => { setPitcher(p); setHits([]); setPitches([]); setSel(null); const r = await recentGames(p.id); if (r.ok) setGames(r.data); else setMsg(r.error) }
  const openGame = async (pk: number, date: string) => { if (!pitcher) return; setSel(null); setPtFilter('ALL'); setGameDate(date); const r = await gamePitches(pitcher.id, pk); if (r.ok) setPitches(r.data); else setMsg(r.error) }

  const pitchTypesInGame = useMemo(() => Array.from(new Set(pitches.map(p => p.pitch_type).filter((x): x is string => Boolean(x)))), [pitches])
  const filteredPitches = useMemo(
    () => pitches.filter(p => (!mittOnly || !isInPlayDesc(p.description)) && (ptFilter === 'ALL' || p.pitch_type === ptFilter)),
    [pitches, mittOnly, ptFilter],
  )

  /** Zone -> Chase Tunnel Sequence Finder: Pitch 1 in zone (took/froze) + Pitch 2 out of zone (chased) with tightest 23.8' tunnel! */
  const zoneChaseTunnels = useMemo(() => findZoneToChaseTunnels(pitches), [pitches])

  /** Fallback general pairs vs Base A when no Zone->Chase pair matched */
  const autoPairs = useMemo(() => {
    const baseTel = clipA?.telemetry
    if (!baseTel || pitches.length === 0) return []
    return pitches
      .filter(p => p.play_id && p.pitch_type && p.pitch_type !== baseTel.pitchType && !isInPlayDesc(p.description))
      .map(p => {
        const sameInning = p.inning != null && baseTel.inning != null && p.inning === baseTel.inning ? 4 : 0
        const sameStand = p.stand != null && baseTel.stand != null && p.stand === baseTel.stand ? 3 : 0
        const sep =
          p.plate_x != null && p.plate_z != null && baseTel.plateX != null && baseTel.plateZ != null
            ? Math.hypot((p.plate_x - baseTel.plateX) * 12, (p.plate_z - baseTel.plateZ) * 12)
            : 0
        const whiffBonus = p.description && /swinging_strike/i.test(p.description) ? 3 : 0
        return { p, sep, score: sameInning + sameStand + whiffBonus + Math.min(5, sep / 5) }
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
  }, [clipA?.telemetry, pitches])

  // ---- Recording Studio ----
  const composeStudioFrame = () => {
    const c = rec.current, w = wrap.current
    if (!c || !w) return
    const W = 1920, H = 1080
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
    const ctx = c.getContext('2d')
    if (!ctx) return
    const fam = getComputedStyle(document.body).fontFamily, k = W / Math.max(1, w.clientWidth)
    ctx.fillStyle = '#090D16'; ctx.fillRect(0, 0, W, H)
    const barH = brand.bar ? BAR_H : 0, sh = (H - barH) / H
    ctx.save(); ctx.translate((W - W * sh) / 2, 0); ctx.scale(sh, sh); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip()
    ctx.save(); ctx.translate(pan.x * k, pan.y * k); ctx.scale(zoom, zoom)
    const sc = vS.current
    if (srcMode === 'screen') {
      if (sc?.videoWidth) { const f = Math.min(W / sc.videoWidth, H / sc.videoHeight); ctx.drawImage(sc, (W - sc.videoWidth * f) / 2, (H - sc.videoHeight * f) / 2, sc.videoWidth * f, sc.videoHeight * f) }
    } else if (showClip) {
      paintStage(ctx, W, H)
    }
    ctx.restore(); ctx.restore()
    const faceTop = H - barH - 256, faceOn = bubble && camOn && vC.current
    drawCards(ctx, W, 24, cardW, (faceOn && side === 'left' ? faceTop - 16 : H - barH - 24) - 24, side, cards, ctxData, `${sel?.pitch_type ? (PITCH_NAMES[sel.pitch_type] ?? sel.pitch_type) : 'Pitch'}${pitcher ? ` · ${pitcher.name}` : ''}`, sel, fam, note)
    if (faceOn) drawBubble(ctx, vC.current!, 44, faceTop, 220)
    drawBrand(ctx, W, H, brand, mark.current, fam)
  }
  composeStudioRef.current = composeStudioFrame

  useEffect(() => {
    const m = new Image(); m.src = '/brand/x9labs-mark.png'; mark.current = m
    try {
      const v = JSON.parse(localStorage.getItem('x9.va.studio') ?? 'null') as { cards?: CardKind[]; cardW?: number; side?: 'left' | 'right'; note?: Note; brand?: Brand } | null
      if (v) { if (v.cards) setCards(v.cards); if (v.cardW) setCardW(v.cardW); if (v.side) setSide(v.side); if (v.note) setNote(v.note); if (v.brand) setBrand(v.brand) }
    } catch { /* ignore */ }
    cfgLoaded.current = true
  }, [])
  useEffect(() => { if (!cfgLoaded.current) return; try { localStorage.setItem('x9.va.studio', JSON.stringify({ cards, cardW, side, note, brand })) } catch { /* ignore */ } }, [cards, cardW, side, note, brand])
  useEffect(() => { if (tab !== 'studio' && !recOn) return; return ticker(() => composeStudioRef.current(), 33) }, [tab, recOn])
  useEffect(() => { if (!recOn) return; const id = window.setInterval(() => setRecSecs(n => n + 1), 1000); return () => window.clearInterval(id) }, [recOn])
  useEffect(() => () => { recorder.current?.state === 'recording' && recorder.current.stop(); camStream.current?.getTracks().forEach(t => t.stop()); scrStream.current?.getTracks().forEach(t => t.stop()) }, [])
  useEffect(() => {
    if (!sel?.pitch_type || !pitcher || !gameDate) { setCtxData(null); return }
    let live = true; setCtxMsg('Loading pitch data...')
    pitchContext(pitcher.id, sel.pitch_type, gameDate, sel.game_pk).then(r => { if (!live) return; if (r.ok) { setCtxData(r.data); setCtxMsg('') } else { setCtxData(null); setCtxMsg(r.error) } })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.pitch_type, sel?.game_pk, pitcher?.id, gameDate])

  const openCam = async () => {
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 720 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } })
      camStream.current = st
      if (vC.current) { vC.current.srcObject = st; await vC.current.play().catch(() => {}) }
      setCamOn(true); setStudioMsg('')
    } catch { setStudioMsg('Camera/mic blocked in browser.') }
  }
  const stopCam = () => { camStream.current?.getTracks().forEach(t => t.stop()); camStream.current = null; if (vC.current) vC.current.srcObject = null; setCamOn(false) }
  const stopScreen = () => { scrStream.current?.getTracks().forEach(t => t.stop()); scrStream.current = null; if (vS.current) vS.current.srcObject = null; setScrOn(false); setSrcMode('clip') }
  const openScreen = async () => {
    try {
      const st = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false })
      scrStream.current = st; st.getVideoTracks()[0]?.addEventListener('ended', stopScreen)
      if (vS.current) { vS.current.srcObject = st; await vS.current.play().catch(() => {}) }
      setScrOn(true); setSrcMode('screen'); setStudioMsg('')
    } catch { setStudioMsg('Screen share cancelled.') }
  }
  const beginRec = () => {
    const c = rec.current; if (!c || typeof MediaRecorder === 'undefined') { setStudioMsg('Browser cannot record.'); return }
    const out = c.captureStream(30); camStream.current?.getAudioTracks().forEach(t => out.addTrack(t))
    const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m))
    const mr = new MediaRecorder(out, { mimeType: mime, videoBitsPerSecond: 8_000_000 })
    chunks.current = []
    mr.ondataavailable = e => { if (e.data.size) chunks.current.push(e.data) }
    mr.onstop = () => {
      const d = new Date(), z = (n: number) => String(n).padStart(2, '0')
      setRecUrl(old => { if (old) URL.revokeObjectURL(old.url); return { url: URL.createObjectURL(new Blob(chunks.current, { type: 'video/webm' })), name: `x9-studio-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.webm` } })
      setRecOn(false)
    }
    mr.start(1000); recorder.current = mr; setRecUrl(null); setRecSecs(0); setRecOn(true)
  }
  const stopRec = () => { if (recorder.current?.state === 'recording') recorder.current.stop() }

  // Timeline percentage helpers
  const tlMax = baked && baked.length > 1 ? baked.length - 1 : Math.max(0.01, dur)
  const tlCur = baked && baked.length > 0 ? bakedIdx : Math.min(time, tlMax)
  const pctOfTime = (sec: number) => {
    if (baked && baked.length > 1) {
      const lo = baked[0].relSec, hi = baked[baked.length - 1].relSec
      return Math.max(0, Math.min(100, ((sec - lo) / Math.max(0.01, hi - lo)) * 100))
    }
    return Math.max(0, Math.min(100, (sec / tlMax) * 100))
  }
  const activeRelTime = baked && baked[bakedIdx] ? baked[bakedIdx].relSec : baseClip?.releaseTime != null ? time - baseClip.releaseTime : null
  const editTarget = clips.find(c => c.id === editSlot && c.id !== baseSlot) ?? overlayClips[0] ?? null
  const trackTarget = soloSlot ?? (clips.some(c => c.id === editSlot) ? editSlot : baseSlot)

  const scrubTimeline = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
    setPlaying(false)
    SLOT_IDS.forEach(s => activeVideo(s)?.pause())
    seek(frac * tlMax)
  }

  return (
    <div className="vr-root">
      <style>{VIDEO_ROOM_CSS}</style>

      {/* Hidden source video decoders */}
      {SLOT_IDS.map(slot => {
        const cl = clips.find(c => c.id === slot)
        return (
          <video
            key={slot}
            ref={el => { vRefs.current[slot] = el }}
            src={cl?.url}
            crossOrigin={cl?.remote ? 'anonymous' : undefined}
            muted
            playsInline
            preload="auto"
            onLoadedMetadata={e => { if (slot === masterSlot) setDur(e.currentTarget.duration) }}
            onEnded={() => { if (slot === masterSlot) setPlaying(false) }}
            onError={() => { if (cl) videoFailed(slot, cl.remote) }}
            style={{ position: 'fixed', width: 2, height: 2, opacity: 0, pointerEvents: 'none' }}
          />
        )
      })}
      <video ref={vS} muted playsInline style={{ position: 'fixed', width: 2, height: 2, opacity: 0, pointerEvents: 'none' }} />
      <video ref={vC} muted playsInline style={{ position: 'fixed', width: 2, height: 2, opacity: 0, pointerEvents: 'none' }} />

      {/* 1. Top MLB Video Room Command Bar */}
      <header className="vr-topbar">
        <div className="vr-brand">
          <a href="/admin">← Admin</a>
          <span style={{ color: '#334668' }}>|</span>
          <span><span className="accent">X9LAB</span> VIDEO ROOM</span>
          {pitcher && <span className="vr-sub">· {pitcher.name}{gameDate ? ` (${gameDate})` : ''}</span>}
        </div>

        <div className="vr-topgroup">
          <div className="vr-seg" role="group" aria-label="Stage layout">
            {([['overlay', 'Overlay'], ['wipe', 'Wipe'], ['side', '2-Up'], ['quad', '4-Up Quad']] as [StageLayout, string][]).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={layout === k} onClick={() => { clearBaked(); setLayout(k) }}>
                {l}
              </button>
            ))}
          </div>

          <div className="vr-seg" role="group" aria-label="Frame aspect">
            {([['16:9', '16:9'], ['4:5', '4:5'], ['9:16', '9:16'], ['9:16-split', 'Split-Cam']] as [AspectPreset, string][]).map(([a, lbl]) => (
              <button key={a} type="button" aria-pressed={ovSet.aspect === a} onClick={() => setOvSet(s => ({ ...s, aspect: a }))}>
                {lbl}
              </button>
            ))}
          </div>

          <button type="button" className={`vr-btn${showAiPose ? ' on' : ''}`} onClick={() => setShowAiPose(v => !v)}>
            AI Pose
          </button>
          <button type="button" className={`vr-btn${ovSet.showHud ? ' on' : ''}`} onClick={() => setOvSet(s => ({ ...s, showHud: !s.showHud }))}>
            HUD
          </button>
          <button type="button" className={`vr-btn${ovSet.showZonePip ? ' on' : ''}`} onClick={() => setOvSet(s => ({ ...s, showZonePip: !s.showZonePip }))}>
            Zone PiP
          </button>
          {overlayClips.length > 0 && (
            <>
              <button
                type="button"
                className={`vr-btn${isolateWizard ? ' primary' : ' on'}`}
                onClick={() => beginIsolateWizard(editTarget?.id ?? 'B')}
              >
                Isolate {editTarget?.id ?? 'B'} (3-Click)
              </button>
              <button
                type="button"
                className="vr-btn on"
                disabled={aiBusy != null || !clips.some(c => c.telemetry?.plateX != null)}
                onClick={() => void runStatcastAutoProject()}
              >
                Statcast Auto-Map
              </button>
              <button type="button" className="vr-btn" disabled={aiBusy != null} onClick={() => void runAiAlign('pitcher')}>
                {aiBusy ? 'AI...' : 'AI Align'}
              </button>
            </>
          )}

          <button
            type="button"
            className="vr-btn primary"
            disabled={bakingPct != null || overlayClips.length === 0}
            onClick={() => void bakeLockedTunnel()}
          >
            {bakingPct != null ? `Baking ${bakingPct}%` : baked ? 'Re-Bake 0ms Tunnel' : 'Bake 0ms Tunnel'}
          </button>
          {baked && (
            <button type="button" className="vr-btn on" disabled={exportingClip} onClick={() => void exportBakedVideo()}>
              {exportingClip ? 'Exporting...' : `Export ${ovSet.aspect}`}
            </button>
          )}
          {exportUrl && (
            <a href={exportUrl.url} download={exportUrl.name} className="vr-btn primary">
              Download
            </a>
          )}
        </div>
      </header>

      {/* 2. Main 2-Column Studio Body */}
      <div className="vr-body">
        {/* CENTER: Guided 3-Step Workflow + Cinema Stage + Multi-Track Timeline + Loaded Pitch Cards */}
        <section className="vr-center">
          {/* Guided 3-Step Flow: 1. Load Pitch A -> 2. Click Ball at Release (Auto-Track) -> 3. Load Pitch B & Overlay A's Ball on Top */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
              padding: '7px 10px',
              background: '#0E1420',
              border: '1px solid #24324B',
              borderRadius: 6,
              fontSize: 12,
            }}
          >
            <div className="vr-row" style={{ gap: 10 }}>
              <span style={{ color: clipA ? '#34D399' : '#F8FAFC', fontWeight: 700 }}>
                1. {clipA ? `Pitch A: ${clipA.label}` : 'Load Pitch A'}
              </span>
              <span style={{ color: '#334668' }}>→</span>
              {clipA && clipA.trail.length >= 2 ? (
                <span className="vr-row" style={{ gap: 6 }}>
                  <span style={{ color: '#34D399', fontWeight: 700 }}>2. A Tracked ({clipA.trail.length}f)</span>
                  <button
                    type="button"
                    className={`vr-btn${mittAdjustSlot === 'A' ? ' primary' : ''}`}
                    style={{ minHeight: 24, padding: '0 7px' }}
                    disabled={trackingBusy}
                    onClick={() => {
                      clearBaked()
                      setPlaying(false)
                      setSoloSlot(clipB ? 'A' : null)
                      setTool('track')
                      setTrackArmedSlot(null)
                      setMittAdjustSlot('A')
                      const vA = activeVideo('A')
                      if (vA && clipA.mittTime != null) { vA.currentTime = clipA.mittTime; setTime(clipA.mittTime) }
                      setClipMsg('Refine Mitt on A: Step to Catcher Mitt frame and click the baseball once to refit curve + sprites.')
                    }}
                  >
                    Refine Mitt
                  </button>
                  <button type="button" className="vr-btn" style={{ minHeight: 24, padding: '0 7px' }} disabled={trackingBusy} onClick={() => armReleaseTrack('A')}>
                    Re-Track A
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className={`vr-btn${trackArmedSlot === 'A' ? ' primary' : clipA ? ' primary' : ''}`}
                  style={{ minHeight: 26, padding: '0 10px' }}
                  disabled={!clipA || trackingBusy}
                  onClick={() => armReleaseTrack('A')}
                >
                  {trackingBusy && trackPct != null ? `Tracking A ${trackPct}%...` : '2. Click Ball at Release (Auto-Track A)'}
                </button>
              )}
              <span style={{ color: '#334668' }}>→</span>
              {clipB ? (
                <span className="vr-row" style={{ gap: 6 }}>
                  <span style={{ color: clipB.releaseTime != null ? '#34D399' : '#FF8A65', fontWeight: 700 }}>
                    3. {baseSlot === 'B' ? 'A Ball over B Video' : 'B Ball over A Video'}
                  </span>
                  <button
                    type="button"
                    className={`vr-btn${clipB.releaseTime != null ? ' on' : ' primary'}`}
                    style={{ minHeight: 24, padding: '0 8px' }}
                    onClick={() => markReleaseFor('B')}
                  >
                    {clipB.releaseTime != null ? `B Rel ${clipB.releaseTime.toFixed(2)}s` : 'Mark B Rel'}
                  </button>
                  <button type="button" className="vr-btn" style={{ minHeight: 24, padding: '0 7px' }} disabled={aiBusy != null} onClick={() => void runAiFindRelease('B')}>
                    AI Rel B
                  </button>
                </span>
              ) : (
                <span style={{ color: clipA && clipA.trail.length >= 2 ? '#FF8A65' : '#8B9BB4', fontWeight: 600 }}>
                  3. Load Pitch B to overlay A&apos;s tracked ball on top
                </span>
              )}
            </div>

            {clipB && (
              <div className="vr-row" style={{ gap: 6 }}>
                <div className="vr-seg" role="group" aria-label="Ball visual style">
                  <button type="button" aria-pressed={ovSet.mode === 'studioBall'} onClick={() => { clearBaked(); setOvSet(s => ({ ...s, mode: 'studioBall' })) }}>
                    Studio Ball
                  </button>
                  <button type="button" aria-pressed={ovSet.mode === 'pureBallMatte'} onClick={() => { clearBaked(); setOvSet(s => ({ ...s, mode: 'pureBallMatte' })) }}>
                    Real Ball Core
                  </button>
                </div>
                <button
                  type="button"
                  className="vr-btn"
                  style={{ minHeight: 24, padding: '0 8px' }}
                  onClick={() => {
                    clearBaked()
                    setSoloSlot(null)
                    setOvSet(s => ({ ...s, baseVideoSlot: baseSlot === 'B' ? 'A' : 'B' }))
                    setEditSlot(baseSlot === 'B' ? 'B' : 'A')
                  }}
                >
                  Base: Clip {baseSlot} ⇄
                </button>
              </div>
            )}
          </div>

          {(aiBusy || clipMsg) && <div className="vr-msg">{aiBusy ?? clipMsg}</div>}

          <div
            ref={wrap}
            className="vr-stage"
            onWheel={wheel}
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); loadLocal(clipA ? 'B' : 'A', e.dataTransfer.files?.[0]) }}
          >
            {clips.length === 0 && (
              <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#8B9BB4', fontSize: 13.5, textAlign: 'center', padding: 24 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: '#F8FAFC', marginBottom: 6 }}>X9LAB MLB Video Room</div>
                  Search a pitcher on the right to load 2–4 same-game pitches (`mitt` finish), or open local `.mp4`/`.mov` files.
                  <br />
                  Mark Release on each clip, align Rubber + Home Plate, then click <b>Bake 0ms Tunnel</b>.
                </div>
              </div>
            )}
            <div ref={inner} style={{ position: 'absolute', inset: 0, transformOrigin: '0 0', transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
              <canvas
                ref={stageCv}
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={up}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  cursor: layout === 'wipe' ? 'ew-resize' : tool === 'pan' || tool === 'moveOverlay' ? 'grab' : 'crosshair',
                }}
              />
              {textAt && (
                <input
                  autoFocus
                  value={textAt.v}
                  onChange={e => setTextAt({ ...textAt, v: e.target.value })}
                  onKeyDown={e => { if (e.key === 'Enter') addText(); if (e.key === 'Escape') setTextAt(null) }}
                  onBlur={addText}
                  placeholder="Type label, Enter"
                  style={{ position: 'absolute', left: `${textAt.p.x * 100}%`, top: `${textAt.p.y * 100}%`, transform: 'translateY(-100%)', padding: '4px 8px', fontSize: 13, borderRadius: 4, border: '1px solid #FF5722', background: '#090D16', color: '#fff' }}
                />
              )}
            </div>

            <div className="vr-stage-hud">
              {trackArmedSlot && (
                <>
                  <span className="vr-tag orange">
                    AUTO-TRACK CLIP {trackArmedSlot} · Step to Release (◀/▶) &amp; click directly on the baseball
                  </span>
                  <button type="button" className="vr-btn" style={{ minHeight: 24, pointerEvents: 'auto' }} onClick={() => setTrackArmedSlot(null)}>
                    Cancel
                  </button>
                </>
              )}
              {mittAdjustSlot && (
                <>
                  <span className="vr-tag orange">
                    REFINE MITT CLIP {mittAdjustSlot} · Step to Catcher&apos;s Mitt &amp; click the baseball once
                  </span>
                  <button type="button" className="vr-btn" style={{ minHeight: 24, pointerEvents: 'auto' }} onClick={() => setMittAdjustSlot(null)}>
                    Cancel
                  </button>
                </>
              )}
              {trackPct != null && (
                <span className="vr-tag orange">TRACKING BASEBALL &amp; CACHING SPRITES · {trackPct}%</span>
              )}
              {isolateWizard && (
                <>
                  <span className="vr-tag orange">
                    {isolateWizard.pts.length === 0
                      ? `ISOLATE CLIP ${isolateWizard.slot} · 1/3: Step to Release (◀/▶) & click the baseball`
                      : isolateWizard.pts.length === 1
                        ? `ISOLATE CLIP ${isolateWizard.slot} · 2/3: Click the baseball mid-flight`
                        : `ISOLATE CLIP ${isolateWizard.slot} · 3/3: Click the baseball at Catcher's Mitt`}
                  </span>
                  <button
                    type="button"
                    className="vr-btn"
                    style={{ minHeight: 24, pointerEvents: 'auto' }}
                    onClick={() => { setIsolateWizard(null); setSoloSlot(null) }}
                  >
                    Cancel
                  </button>
                </>
              )}
              {baked && (
                <span className="vr-tag orange">
                  0ms TUNNEL · f{bakedIdx + 1}/{baked.length} · {(baked[bakedIdx]?.relSec ?? 0) >= 0 ? `+${Math.round((baked[bakedIdx]?.relSec ?? 0) * 1000)}ms` : `${Math.round((baked[bakedIdx]?.relSec ?? 0) * 1000)}ms`}
                </span>
              )}
              {soloSlot && !baked && !isolateWizard && (
                <span className="vr-tag orange">SOLO CLIP {soloSlot} · Step to release &amp; click Mark Rel</span>
              )}
              {tool === 'match' && editTarget && (
                <span className="vr-tag orange">
                  {[
                    '1/4 · Click Pitching Rubber on Base A',
                    `2/4 · Click Pitching Rubber on Clip ${editTarget.id}`,
                    '3/4 · Click Home Plate corner on Base A',
                    `4/4 · Click Home Plate corner on Clip ${editTarget.id}`,
                  ][matchPts.length]}
                </span>
              )}
              {layout === 'wipe' && !baked && <span className="vr-tag">WIPE SPLIT · Drag left/right across pitcher</span>}
            </div>
          </div>

          {/* Visual Multi-Track Pro Timeline & Transport Deck */}
          <div className="vr-timeline">
            <div
              className="vr-rail"
              onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); scrubTimeline(e) }}
              onPointerMove={e => { if (e.buttons === 1) scrubTimeline(e) }}
              role="slider"
              aria-label="Video timeline"
              aria-valuemin={0}
              aria-valuemax={Math.round(tlMax * 1000)}
              aria-valuenow={Math.round(tlCur * 1000)}
              tabIndex={0}
            >
              <div className="vr-rail-fill" style={{ width: `${(tlCur / tlMax) * 100}%` }} />
              {/* Release Pin */}
              {(baked || baseClip?.releaseTime != null) && (
                <div className="vr-pin" style={{ left: `${pctOfTime(baked ? 0 : baseClip!.releaseTime!)}%`, background: '#34D399' }}>
                  <span style={{ color: '#34D399' }}>REL</span>
                </div>
              )}
              {/* 23.8 ft Tunnel Decision Point (~175ms post-release) */}
              {(baked || baseClip?.releaseTime != null) && (
                <div className="vr-pin" style={{ left: `${pctOfTime(baked ? 0.175 : baseClip!.releaseTime! + 0.175)}%`, background: '#FACC15' }}>
                  <span style={{ color: '#FACC15' }}>23.8&apos;</span>
                </div>
              )}
              {/* Mitt Pin */}
              {(baked || baseClip?.mittTime != null) && (
                <div className="vr-pin" style={{ left: `${pctOfTime(baked ? baked[baked.length - 1].relSec - 0.04 : baseClip!.mittTime!)}%`, background: '#F87171' }}>
                  <span style={{ color: '#F87171' }}>MITT</span>
                </div>
              )}
              {/* Tracked Ball Keyframe Diamonds */}
              {clips.flatMap(cl =>
                cl.trail.map((pt, i) => (
                  <span
                    key={`${cl.id}-${i}`}
                    className="vr-kdot"
                    style={{
                      left: `${pctOfTime(baked ? pt.relSec : (baseClip?.releaseTime ?? 0) + pt.relSec)}%`,
                      background: cl.color,
                    }}
                  />
                )),
              )}
              <div className="vr-rail-head" style={{ left: `${(tlCur / tlMax) * 100}%` }} />
            </div>

            <div className="vr-deck">
              <div className="vr-row">
                <button type="button" className={`vr-btn${playing ? ' primary' : ''}`} onClick={toggle} disabled={clips.length === 0 && !baked}>
                  {playing ? 'Pause' : 'Play'}
                </button>
                <button type="button" className="vr-btn" onClick={() => step(-10)}>−10f</button>
                <button type="button" className="vr-btn" onClick={() => step(-1)}>◀ 1f</button>
                <button type="button" className="vr-btn" onClick={() => step(1)}>1f ▶</button>
                <button type="button" className="vr-btn" onClick={() => step(10)}>+10f</button>
                <span className="vr-timecode">
                  {baked
                    ? `f${bakedIdx + 1}/${baked.length}`
                    : `${fmtT(time, fps)}`}
                </span>
                {activeRelTime != null && (
                  <span className="vr-sub">
                    ({activeRelTime >= 0 ? `+${Math.round(activeRelTime * 1000)}ms` : `${Math.round(activeRelTime * 1000)}ms`} vs rel)
                  </span>
                )}
              </div>

              <div className="vr-row">
                <div className="vr-seg">
                  {[0.1, 0.25, 0.5, 1].map(r => (
                    <button key={r} type="button" aria-pressed={rate === r} onClick={() => setRate(r)}>{r}×</button>
                  ))}
                </div>
                <div className="vr-seg">
                  {FPS_OPTS.map(f => (
                    <button key={f} type="button" aria-pressed={fps === f} onClick={() => setFps(f)}>{f}</button>
                  ))}
                </div>
                {baked && (
                  <>
                    <button type="button" className={`vr-btn${autoRamp ? ' on' : ''}`} onClick={() => setAutoRamp(v => !v)}>
                      Auto Slow-Mo + Freeze
                    </button>
                    <button type="button" className="vr-btn" onClick={clearBaked}>Exit Baked</button>
                  </>
                )}
                <button type="button" className="vr-btn" onClick={savePng} disabled={!clipA && !baked}>PNG</button>
                <button type="button" className="vr-btn" onClick={() => wrap.current?.requestFullscreen?.()}>Full</button>
              </div>
            </div>
          </div>

          {/* Loaded Clip Deck Strip (Quick Release Lock, Solo, Label, Sync Nudge) */}
          {clips.length > 0 && (
            <div className="vr-clips">
              {clips.map(cl => {
                const isSolo = soloSlot === cl.id
                const isBase = cl.id === baseSlot
                const isEdit = editSlot === cl.id && !isBase
                const relDiffF = !isBase && cl.releaseTime != null && baseClip?.releaseTime != null ? Math.round((cl.releaseTime - baseClip.releaseTime) * fps) : null
                return (
                  <div key={cl.id} className={`vr-clip${isSolo ? ' solo' : isEdit ? ' active' : ''}`}>
                    <div className="vr-clip-top">
                      <span className="vr-swatch" style={{ background: cl.color }} />
                      <b style={{ fontSize: 12 }}>{isBase ? `${cl.id} · HD BASE` : `${cl.id} · BALL OVERLAY`}</b>
                      <input
                        className="vr-input"
                        style={{ flex: 1 }}
                        value={cl.label}
                        onChange={e => updateClip(cl.id, x => ({ ...x, label: e.target.value }))}
                        aria-label={`Pitch label ${cl.id}`}
                      />
                      <button type="button" className="vr-btn" style={{ minHeight: 26, padding: '0 7px' }} onClick={() => removeClip(cl.id)} aria-label={`Remove ${cl.id}`}>×</button>
                    </div>
                    <div className="vr-row">
                      <button
                        type="button"
                        className={`vr-btn${isSolo ? ' on' : ''}`}
                        style={{ minHeight: 26, padding: '0 8px' }}
                        onClick={() => {
                          clearBaked(); setPlaying(false); SLOT_IDS.forEach(s => activeVideo(s)?.pause())
                          setSoloSlot(isSolo ? null : cl.id)
                          const v = activeVideo(isSolo ? baseSlot : cl.id)
                          if (v) {
                            setDur(v.duration || 0); setTime(v.currentTime)
                            if (isSolo) {
                              for (const o of clips) {
                                if (!needsSecondaryDecode(o)) continue
                                const vo = activeVideo(o.id)
                                if (vo) vo.currentTime = syncedTimeFor(o, v.currentTime)
                              }
                            }
                          }
                        }}
                      >
                        {isSolo ? 'Exit Solo' : 'Solo'}
                      </button>
                      <button type="button" className={`vr-btn${cl.releaseTime != null ? ' on' : ''}`} style={{ minHeight: 26, padding: '0 8px' }} onClick={() => markReleaseFor(cl.id)}>
                        {cl.releaseTime != null ? `Rel ${cl.releaseTime.toFixed(2)}s` : 'Mark Rel'}
                      </button>
                      <button type="button" className="vr-btn" style={{ minHeight: 26, padding: '0 7px' }} disabled={aiBusy != null} onClick={() => void runAiFindRelease(cl.id)}>
                        AI Rel
                      </button>
                      <button
                        type="button"
                        className={`vr-btn${trackArmedSlot === cl.id ? ' primary' : cl.trail.length >= 3 ? ' on' : ''}`}
                        style={{ minHeight: 26, padding: '0 8px' }}
                        disabled={trackingBusy}
                        onClick={() => armReleaseTrack(cl.id)}
                      >
                        {cl.trail.length >= 3 ? 'Re-Track' : 'Auto-Track'}
                      </button>
                      <button
                        type="button"
                        className={`vr-btn${isolateWizard?.slot === cl.id ? ' primary' : ''}`}
                        style={{ minHeight: 26, padding: '0 7px' }}
                        onClick={() => beginIsolateWizard(cl.id)}
                      >
                        3-Click
                      </button>
                      {isBase && (
                        <button type="button" className={`vr-btn${cl.mittTime != null ? ' on' : ''}`} style={{ minHeight: 26, padding: '0 8px' }} onClick={markMittOnBase}>
                          {cl.mittTime != null ? `Mitt ${cl.mittTime.toFixed(2)}s` : 'Mark Mitt'}
                        </button>
                      )}
                      {!isBase && (
                        <>
                          <button type="button" className="vr-btn" style={{ minHeight: 26, padding: '0 6px' }} onClick={() => nudgeReleaseFrames(cl.id, -1)}>−1f</button>
                          <button type="button" className="vr-btn" style={{ minHeight: 26, padding: '0 6px' }} onClick={() => nudgeReleaseFrames(cl.id, 1)}>+1f</button>
                          <button type="button" className={`vr-btn${cl.enabled ? ' on' : ''}`} style={{ minHeight: 26, padding: '0 7px' }} onClick={() => { clearBaked(); updateClip(cl.id, x => ({ ...x, enabled: !x.enabled })) }}>
                            {cl.enabled ? 'On' : 'Off'}
                          </button>
                          <button type="button" className={`vr-btn${isEdit ? ' on' : ''}`} style={{ minHeight: 26, padding: '0 7px' }} onClick={() => { setEditSlot(cl.id); setTab('overlay') }}>
                            Align
                          </button>
                        </>
                      )}
                    </div>
                    <div className="vr-sub">
                      {cl.telemetry
                        ? `${cl.telemetry.ivb != null ? `IVB ${cl.telemetry.ivb > 0 ? '+' : ''}${cl.telemetry.ivb}"` : ''} · ${cl.telemetry.hb != null ? `HB ${cl.telemetry.hb > 0 ? '+' : ''}${cl.telemetry.hb}"` : ''} · ${cl.telemetry.spin ? `${Math.round(cl.telemetry.spin)} rpm` : ''}`
                        : cl.name}
                      {relDiffF != null ? ` · sync ${relDiffF > 0 ? `+${relDiffF}` : relDiffF}f` : ''}
                      {cl.trail.length > 0 ? ` · ${cl.trail.length} ball pts` : ''}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* RIGHT: 4-Tab Pro MLB Video Room Inspector */}
        <aside className="vr-side">
          <div className="vr-tabs" role="tablist">
            {([['pitches', 'Pitches'], ['overlay', 'Overlay'], ['track', 'Track & Draw'], ['studio', 'Studio']] as [InspectorTab, string][]).map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
                {l}
              </button>
            ))}
          </div>

          <div className="vr-pane">
            {/* TAB 1: PITCH FINDER + SMART AUTO-PAIR */}
            {tab === 'pitches' && (
              <>
                <div className="vr-sec">
                  <div className="vr-sech"><span>Load Local Files or Savant Link</span></div>
                  <div className="vr-row">
                    {SLOT_IDS.map(slot => (
                      <label key={slot} className="vr-btn" style={{ minHeight: 28 }}>
                        <span className="vr-swatch" style={{ background: SLOT_COLORS[slot] }} />
                        Open {slot}
                        <input type="file" accept="video/*" hidden onChange={e => loadLocal(slot, e.target.files?.[0])} />
                      </label>
                    ))}
                  </div>
                  <div className="vr-row">
                    <input
                      className="vr-input"
                      style={{ flex: 1 }}
                      value={link}
                      onChange={e => setLink(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') void loadRemote(clipA ? 'B' : 'A', link) }}
                      placeholder="Savant link, playId, or .mp4"
                    />
                    {(['A', 'B', 'C', 'D'] as SlotId[]).map(s => (
                      <button key={s} type="button" className="vr-btn" style={{ minHeight: 28, padding: '0 7px' }} onClick={() => void loadRemote(s, link)}>{s}</button>
                    ))}
                  </div>
                </div>

                <div className="vr-sec">
                  <div className="vr-sech"><span>Find Pitcher &amp; Game</span></div>
                  <div className="vr-row">
                    <input className="vr-input" style={{ flex: 1 }} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void find() }} placeholder="Pitcher name..." />
                    <button type="button" className="vr-btn primary" onClick={() => void find()}>Search</button>
                  </div>
                  {hits.length > 0 && (
                    <div className="vr-list" style={{ maxHeight: 160 }}>
                      {hits.map(h => (
                        <button key={h.id} type="button" className="vr-prow" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }} onClick={() => void openPitcher(h)}>
                          <b>{h.name}</b>
                          <span className="vr-sub">{h.pos ?? ''}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {msg && <div className="vr-msg">{msg}</div>}
                  {pitcher && games.length > 0 && (
                    <div className="vr-row">
                      {games.map(g => (
                        <button key={g.game_pk} type="button" className={`vr-btn${gameDate === g.date ? ' on' : ''}`} style={{ minHeight: 26, padding: '0 7px' }} onClick={() => void openGame(g.game_pk, g.date)}>
                          {g.date.slice(5)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Zone -> Chase Tunnel Finder (In-Zone Take -> Out-of-Zone Chase Whiff!) */}
                {zoneChaseTunnels.length > 0 && (
                  <div className="vr-sec" style={{ borderColor: '#FF5722' }}>
                    <div className="vr-sech">
                      <span style={{ color: '#FF8A65' }}>Top Tunnels · Zone Take → Chase</span>
                      <span>{zoneChaseTunnels.length} found</span>
                    </div>
                    {zoneChaseTunnels.map((t, idx) => (
                      <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '6px 0', borderTop: idx > 0 ? '1px solid #24324B' : undefined }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 11.5 }}>
                          <span>
                            <span className="vr-swatch" style={{ background: PITCH_DOT[t.setup.pitch_type ?? ''] ?? '#94A3B8', marginRight: 5 }} />
                            <b>{t.setup.pitch_type}</b> {t.setup.release_speed?.toFixed(0)} →{' '}
                            <span className="vr-swatch" style={{ background: PITCH_DOT[t.chase.pitch_type ?? ''] ?? '#94A3B8', marginRight: 5 }} />
                            <b>{t.chase.pitch_type}</b> {t.chase.release_speed?.toFixed(0)}
                          </span>
                          <button type="button" className="vr-btn primary" style={{ minHeight: 24, padding: '0 8px' }} onClick={() => void loadTunnelPair(t)}>
                            Load A+B
                          </button>
                        </div>
                        <div className="vr-sub" style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                          <span>
                            {t.backToBack ? 'Back-to-back' : t.sameAtBat ? 'Same AB' : `i${t.setup.inning}→i${t.chase.inning}`} · {t.setupTag} → {t.chaseTag}
                          </span>
                          <b style={{ color: '#F8FAFC' }}>
                            {t.tunnelSepIn != null ? `@23.8': ${t.tunnelSepIn.toFixed(1)}" → ` : ''}Plate: {t.plateSepIn.toFixed(1)}&quot;
                          </b>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Fallback general tunnel suggestions vs Base A */}
                {autoPairs.length > 0 && zoneChaseTunnels.length === 0 && (
                  <div className="vr-sec" style={{ borderColor: '#FF5722' }}>
                    <div className="vr-sech">
                      <span style={{ color: '#FF8A65' }}>Best Tunnel Pairs vs Base A</span>
                      <span>same game · mitt</span>
                    </div>
                    {autoPairs.map(({ p, sep }) => (
                      <div key={`${p.at_bat_number}-${p.pitch_number}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 11.5 }}>
                        <span>
                          <span className="vr-swatch" style={{ background: PITCH_DOT[p.pitch_type ?? ''] ?? '#94A3B8', marginRight: 6 }} />
                          <b>{p.pitch_type}</b> {p.release_speed?.toFixed(1)} · i{p.inning} · sep <b>{sep.toFixed(1)}&quot;</b>
                        </span>
                        <div className="vr-row">
                          {(['B', 'C', 'D'] as SlotId[]).map(s => (
                            <button key={s} type="button" className="vr-btn" style={{ minHeight: 24, padding: '0 6px' }} onClick={() => void loadRemote(s, p.play_id!, p)}>
                              → {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {pitches.length > 0 && (
                  <div className="vr-sec">
                    <div className="vr-sech">
                      <span>Game Pitches ({filteredPitches.length})</span>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                        <input type="checkbox" checked={mittOnly} onChange={e => setMittOnly(e.target.checked)} /> Mitt only
                      </label>
                    </div>
                    <div className="vr-row">
                      <button type="button" className={`vr-btn${ptFilter === 'ALL' ? ' on' : ''}`} style={{ minHeight: 24, padding: '0 7px' }} onClick={() => setPtFilter('ALL')}>All</button>
                      {pitchTypesInGame.map(pt => (
                        <button key={pt} type="button" className={`vr-btn${ptFilter === pt ? ' on' : ''}`} style={{ minHeight: 24, padding: '0 7px' }} onClick={() => setPtFilter(pt)}>
                          <span className="vr-swatch" style={{ background: PITCH_DOT[pt] ?? '#94A3B8', width: 7, height: 7 }} />
                          {pt}
                        </button>
                      ))}
                    </div>
                    <div className="vr-list">
                      {filteredPitches.map(p => {
                        const on = sel?.at_bat_number === p.at_bat_number && sel?.pitch_number === p.pitch_number
                        const inPlay = isInPlayDesc(p.description)
                        return (
                          <button key={`${p.at_bat_number}-${p.pitch_number}`} type="button" className={`vr-prow${on ? ' on' : ''}`} onClick={() => setSel(p)}>
                            <span className="vr-sub">i{p.inning ?? '–'}</span>
                            <b style={{ color: PITCH_DOT[p.pitch_type ?? ''] ?? '#fff' }}>{p.pitch_type}</b>
                            <span>{p.release_speed?.toFixed(1)} · {p.balls}-{p.strikes} · <span className="vr-sub">{(p.description ?? '').replace(/_/g, ' ')}</span></span>
                            <span style={{ fontSize: 10, fontWeight: 800, color: inPlay ? '#F87171' : '#34D399' }}>{inPlay ? 'pan' : 'mitt'}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {sel && (
                  <div className="vr-sec">
                    <div className="vr-sech">
                      <span style={{ color: '#F8FAFC' }}>{PITCH_NAMES[sel.pitch_type ?? ''] ?? sel.pitch_type} · {sel.release_speed?.toFixed(1)} mph</span>
                      <span>{sel.balls}-{sel.strikes} · vs {sel.stand}HB</span>
                    </div>
                    <div className="vr-kpi">
                      <div><span>Ride (IVB)</span><b>{sel.ivb != null ? `${sel.ivb}"` : '–'}</b></div>
                      <div><span>Run (HB)</span><b>{sel.hb != null ? `${sel.hb}"` : '–'}</b></div>
                      <div><span>Spin</span><b>{sel.release_spin_rate ?? '–'}</b></div>
                      <div><span>Ext</span><b>{sel.extension != null ? `${sel.extension}'` : '–'}</b></div>
                      <div><span>Slot</span><b>{sel.arm_angle != null ? `${sel.arm_angle}°` : '–'}</b></div>
                      <div><span>Camera</span><b style={{ color: isInPlayDesc(sel.description) ? '#F87171' : '#34D399' }}>{isInPlayDesc(sel.description) ? 'Pans' : 'Static'}</b></div>
                    </div>
                    <div className="vr-row">
                      {sel.play_id && SLOT_IDS.map(slot => (
                        <button key={slot} type="button" className="vr-btn primary" style={{ minHeight: 28 }} onClick={() => void loadRemote(slot, sel.play_id!, sel)}>
                          Load → {slot}
                        </button>
                      ))}
                      {sel.play_id && (
                        <a href={`https://baseballsavant.mlb.com/sporty-videos?playId=${encodeURIComponent(sel.play_id)}`} target="_blank" rel="noopener noreferrer" className="vr-btn" style={{ minHeight: 28 }}>
                          Savant ↗
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* TAB 2: OVERLAY BLEND & RUBBER+PLATE ALIGNMENT */}
            {tab === 'overlay' && (
              <>
                <div className="vr-sec" style={{ borderColor: '#FF5722' }}>
                  <div className="vr-sech">
                    <span style={{ color: '#FF8A65' }}>Zero-Artifact Pitch Isolator</span>
                    <span>Base A stays 100% HD</span>
                  </div>
                  <div className="vr-row">
                    {clips.map(c => (
                      <button
                        key={c.id}
                        type="button"
                        className={`vr-btn${c.id !== 'A' ? ' primary' : ''}`}
                        style={{ minHeight: 28 }}
                        onClick={() => beginIsolateWizard(c.id)}
                      >
                        <span className="vr-swatch" style={{ background: c.color }} />
                        Isolate {c.id} (3-Click)
                      </button>
                    ))}
                  </div>
                  <div className="vr-row">
                    <button
                      type="button"
                      className="vr-btn on"
                      disabled={aiBusy != null || !clips.some(c => c.telemetry?.plateX != null)}
                      onClick={() => void runStatcastAutoProject()}
                    >
                      Auto-Map All from Statcast 3D
                    </button>
                  </div>
                  <div className="vr-sub">
                    3 clicks per pitch (Release, Mid-Flight, Mitt) fits a smooth 60fps flight arc so ONLY the baseball renders over untouched Base A. Or use Statcast 3D Auto-Map for instant zero-click trajectories.
                  </div>
                </div>

                <div className="vr-sec">
                  <div className="vr-sech"><span>Compositing Mode</span></div>
                  <div style={{ display: 'grid', gap: 5 }}>
                    {BLEND_MODES.map(([m, lbl, desc]) => (
                      <button
                        key={m}
                        type="button"
                        className={`vr-btn${ovSet.mode === m ? ' on' : ''}`}
                        style={{ justifyContent: 'space-between', minHeight: 38, padding: '6px 10px', textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}
                        onClick={() => { clearBaked(); setOvSet(s => ({ ...s, mode: m })) }}
                      >
                        <span>{lbl}</span>
                        <span style={{ fontSize: 10.5, fontWeight: 500, color: '#8B9BB4', whiteSpace: 'normal' }}>{desc}</span>
                      </button>
                    ))}
                  </div>

                  {(ovSet.mode === 'pureBallMatte' || ovSet.mode === 'broadcastPin') && (
                    <label className="vr-sub">
                      Ball Lens Radius ({ovSet.cutoutRadius}px)
                      <input className="vr-range" type="range" min={8} max={28} value={ovSet.cutoutRadius} onChange={e => { clearBaked(); setOvSet(s => ({ ...s, cutoutRadius: Number(e.target.value) })) }} style={{ width: '100%' }} />
                    </label>
                  )}
                  <div className="vr-row">
                    <label className="vr-sub"><input type="checkbox" checked={ovSet.pinAtPlate} onChange={e => { clearBaked(); setOvSet(s => ({ ...s, pinAtPlate: e.target.checked })) }} /> Pin Faster Ball at Plate</label>
                    <label className="vr-sub"><input type="checkbox" checked={ovSet.showZoneBox} onChange={e => setOvSet(s => ({ ...s, showZoneBox: e.target.checked }))} /> Zone Box</label>
                    <button type="button" className={`vr-btn${tool === 'zonebox' ? ' on' : ''}`} style={{ minHeight: 24 }} onClick={() => setTool('zonebox')}>Draw Zone</button>
                    <button type="button" className="vr-btn" style={{ minHeight: 24 }} onClick={() => setOvSet(s => ({ ...s, zoneBox: DEFAULT_ZONE_BOX }))}>Reset</button>
                  </div>
                  <div className="vr-row">
                    <span className="vr-sub">Ball Labels</span>
                    <button type="button" className={`vr-btn${ovSet.labelStyle === 'velo' ? ' on' : ''}`} style={{ minHeight: 24 }} onClick={() => setOvSet(s => ({ ...s, labelStyle: 'velo' }))}>Clean Velo (96 / 83)</button>
                    <button type="button" className={`vr-btn${ovSet.labelStyle === 'full' ? ' on' : ''}`} style={{ minHeight: 24 }} onClick={() => setOvSet(s => ({ ...s, labelStyle: 'full' }))}>Full Badge</button>
                  </div>
                  {ovSet.mode === 'ballMask' && (
                    <label className="vr-sub">
                      Mask Cleanliness ({ovSet.sensitivity})
                      <input className="vr-range" type="range" min={10} max={85} value={ovSet.sensitivity} onChange={e => { clearBaked(); setOvSet(s => ({ ...s, sensitivity: Number(e.target.value) })) }} style={{ width: '100%' }} />
                    </label>
                  )}
                  {(ovSet.mode === 'ghost' || ovSet.mode === 'lighten') && (
                    <label className="vr-sub">
                      Overlay Opacity ({ovSet.opacity}%)
                      <input className="vr-range" type="range" min={10} max={100} value={ovSet.opacity} onChange={e => { clearBaked(); setOvSet(s => ({ ...s, opacity: Number(e.target.value) })) }} style={{ width: '100%' }} />
                    </label>
                  )}
                  <div className="vr-row">
                    <label className="vr-sub"><input type="checkbox" checked={ovSet.ballTint} onChange={e => { clearBaked(); setOvSet(s => ({ ...s, ballTint: e.target.checked })) }} /> Ball Ring</label>
                    <label className="vr-sub"><input type="checkbox" checked={ovSet.showCorridor} onChange={e => setOvSet(s => ({ ...s, showCorridor: e.target.checked }))} /> Tunnel Box</label>
                    <button type="button" className={`vr-btn${tool === 'corridor' ? ' on' : ''}`} style={{ minHeight: 26 }} onClick={() => setTool('corridor')}>Draw Box</button>
                    <button type="button" className="vr-btn" style={{ minHeight: 26 }} onClick={() => setOvSet(s => ({ ...s, corridor: DEFAULT_CORRIDOR }))}>Reset Box</button>
                  </div>
                </div>

                {editTarget ? (
                  <div className="vr-sec">
                    <div className="vr-sech">
                      <span>Static Landmark Align · Clip {editTarget.id}</span>
                      <div className="vr-row">
                        {overlayClips.map(c => (
                          <button key={c.id} type="button" className={`vr-btn${editTarget.id === c.id ? ' on' : ''}`} style={{ minHeight: 22, padding: '0 6px' }} onClick={() => setEditSlot(c.id)}>
                            {c.id}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="vr-row">
                      <button type="button" className="vr-btn primary" disabled={aiBusy != null} onClick={() => void runAiAlign('pitcher')}>
                        AI Match Pitcher
                      </button>
                      <button type="button" className="vr-btn on" disabled={aiBusy != null} onClick={() => void runAiAlign('field')}>
                        AI Align Field
                      </button>
                      <button type="button" className={`vr-btn${tool === 'match' ? ' primary' : ''}`} onClick={() => { setTool('match'); setMatchPts([]); setOvSet(s => ({ ...s, mode: 'diff' })) }}>
                        Manual 4-Click
                      </button>
                      <button type="button" className={`vr-btn${tool === 'moveOverlay' ? ' on' : ''}`} onClick={() => setTool('moveOverlay')}>
                        Drag {editTarget.id}
                      </button>
                      <button type="button" className="vr-btn" onClick={() => { clearBaked(); updateClip(editTarget.id, c => ({ ...c, transform: { ...DEFAULT_TRANSFORM } })) }}>
                        Reset
                      </button>
                    </div>
                    <div className="vr-row">
                      <span className="vr-sub">Move</span>
                      {([['←', -1, 0], ['→', 1, 0], ['↑', 0, -1], ['↓', 0, 1]] as [string, number, number][]).map(([l, dx, dy]) => (
                        <button key={l} type="button" className="vr-btn" style={{ minHeight: 26, padding: '0 8px' }} onClick={() => { clearBaked(); updateClip(editTarget.id, c => ({ ...c, transform: { ...c.transform, x: c.transform.x + dx * 0.0025, y: c.transform.y + dy * 0.0025 } })) }}>
                          {l}
                        </button>
                      ))}
                    </div>
                    <div className="vr-row">
                      <span className="vr-sub">Scale</span>
                      <button type="button" className="vr-btn" style={{ minHeight: 26 }} onClick={() => { clearBaked(); updateClip(editTarget.id, c => ({ ...c, transform: { ...c.transform, s: c.transform.s / 1.004 } })) }}>−</button>
                      <b style={{ fontSize: 12 }}>{(editTarget.transform.s * 100).toFixed(1)}%</b>
                      <button type="button" className="vr-btn" style={{ minHeight: 26 }} onClick={() => { clearBaked(); updateClip(editTarget.id, c => ({ ...c, transform: { ...c.transform, s: c.transform.s * 1.004 } })) }}>+</button>
                      <span className="vr-sub" style={{ marginLeft: 6 }}>Rot</span>
                      <button type="button" className="vr-btn" style={{ minHeight: 26 }} onClick={() => { clearBaked(); updateClip(editTarget.id, c => ({ ...c, transform: { ...c.transform, rot: c.transform.rot - (0.12 * Math.PI) / 180 } })) }}>↺</button>
                      <b style={{ fontSize: 12 }}>{((editTarget.transform.rot * 180) / Math.PI).toFixed(2)}°</b>
                      <button type="button" className="vr-btn" style={{ minHeight: 26 }} onClick={() => { clearBaked(); updateClip(editTarget.id, c => ({ ...c, transform: { ...c.transform, rot: c.transform.rot + (0.12 * Math.PI) / 180 } })) }}>↻</button>
                    </div>
                    <div className="vr-sub">Tip: Use Broadcast Ball (Clean) or Pure Ball Core (Real) with 3-Click Isolate or Statcast Auto-Map so Base A stays 100% artifact-free.</div>
                  </div>
                ) : (
                  <div className="vr-sec"><div className="vr-sub">Load Clip B, C, or D to enable alignment controls.</div></div>
                )}
              </>
            )}

            {/* TAB 3: BALL TRACKER & TELESTRATOR */}
            {tab === 'track' && (
              <>
                <div className="vr-sec">
                  <div className="vr-sech">
                    <span>Click-to-Track Ball &amp; Trails</span>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <input type="checkbox" checked={autoSnapBall} onChange={e => setAutoSnapBall(e.target.checked)} /> Auto-Snap
                    </label>
                  </div>
                  <div className="vr-row">
                    <button type="button" className={`vr-btn${tool === 'track' ? ' primary' : ''}`} onClick={() => setTool('track')}>
                      Track Ball Tool (P)
                    </button>
                    {clips.map(c => (
                      <button key={c.id} type="button" className={`vr-btn${trackTarget === c.id ? ' on' : ''}`} style={{ minHeight: 28 }} onClick={() => { setEditSlot(c.id); if (soloSlot) setSoloSlot(c.id) }}>
                        <span className="vr-swatch" style={{ background: c.color }} /> {c.id} ({c.trail.length})
                      </button>
                    ))}
                  </div>
                  <div className="vr-row">
                    <button type="button" className="vr-btn primary" onClick={() => beginIsolateWizard(trackTarget)}>
                      Isolate {trackTarget} (3-Click Wizard)
                    </button>
                    <button
                      type="button"
                      className="vr-btn on"
                      disabled={aiBusy != null || !clips.some(c => c.telemetry?.plateX != null)}
                      onClick={() => void runStatcastAutoProject()}
                    >
                      Statcast Auto-Map
                    </button>
                    <button
                      type="button"
                      className="vr-btn"
                      disabled={trackingBusy || (clips.find(c => c.id === trackTarget)?.trail.length ?? 0) < 2}
                      onClick={() => void autoTrackForward(trackTarget)}
                    >
                      {trackingBusy ? 'Tracking...' : `Auto-Track ${trackTarget}`}
                    </button>
                    <button type="button" className="vr-btn" onClick={() => updateClip(trackTarget, c => ({ ...c, trail: c.trail.slice(0, -1) }))}>Undo Pt</button>
                    <button type="button" className="vr-btn" onClick={() => updateClip(trackTarget, c => ({ ...c, trail: [] }))}>Clear {trackTarget}</button>
                  </div>
                  <div className="vr-row">
                    <label className="vr-sub"><input type="checkbox" checked={ovSet.showTrails} onChange={e => setOvSet(s => ({ ...s, showTrails: e.target.checked }))} /> Broadcast Comet Tail</label>
                    <label className="vr-sub"><input type="checkbox" checked={ovSet.showLabels} onChange={e => setOvSet(s => ({ ...s, showLabels: e.target.checked }))} /> Velo / Mitt Tags</label>
                  </div>
                  <div className="vr-sub">Fastest path: Click Isolate (3-Click Wizard) for Release, Mid-Flight, and Mitt to fit a smooth 60fps quadratic curve with zero background bleed.</div>
                </div>

                <div className="vr-sec">
                  <div className="vr-sech"><span>Telestrator Tools</span></div>
                  <div className="vr-row">
                    {TOOLS.map(([k, l, key]) => (
                      <button key={k} type="button" className={`vr-btn${tool === k ? ' on' : ''}`} style={{ minHeight: 28 }} onClick={() => setTool(k)}>
                        {l} <span style={{ opacity: 0.55 }}>{key}</span>
                      </button>
                    ))}
                  </div>
                  <div className="vr-row">
                    {COLORS.map(c => (
                      <button key={c} type="button" aria-label={`Color ${c}`} onClick={() => setColor(c)} style={{ width: 22, height: 22, borderRadius: 11, background: c, border: color === c ? '3px solid #fff' : '1px solid #334668', cursor: 'pointer' }} />
                    ))}
                    <input className="vr-range" type="range" min={1} max={10} value={lw} onChange={e => setLw(Number(e.target.value))} style={{ width: 70 }} />
                  </div>
                  <div className="vr-row">
                    <label className="vr-sub"><input type="checkbox" checked={frameOnly} onChange={e => setFrameOnly(e.target.checked)} /> This frame</label>
                    <label className="vr-sub"><input type="checkbox" checked={guides} onChange={e => setGuides(e.target.checked)} /> Guides</label>
                    <button type="button" className={`vr-btn${showAnns ? ' on' : ''}`} style={{ minHeight: 26 }} onClick={() => setShowAnns(s => !s)}>{showAnns ? 'Visible' : 'Hidden'}</button>
                    <button type="button" className="vr-btn" style={{ minHeight: 26 }} onClick={() => setAnns(a => a.slice(0, -1))}>Undo</button>
                    <button type="button" className="vr-btn" style={{ minHeight: 26 }} onClick={() => setAnns([])}>Clear</button>
                  </div>
                  <div className="vr-row">
                    <span className="vr-sub">Zoom {zoom.toFixed(1)}×</span>
                    <button type="button" className="vr-btn" style={{ minHeight: 26 }} onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }) }}>Reset Zoom</button>
                  </div>
                </div>
              </>
            )}

            {/* TAB 4: EXPORT, RECORDING STUDIO & NOTES */}
            {tab === 'studio' && (
              <>
                <div className="vr-sec">
                  <div className="vr-sech"><span>Crop &amp; Breakdown Export</span></div>
                  <div className="vr-row">
                    {([['16:9', '16:9'], ['4:5', '4:5'], ['9:16', '9:16'], ['9:16-split', '9:16 Split-Cam']] as [AspectPreset, string][]).map(([a, lbl]) => (
                      <button key={a} type="button" className={`vr-btn${ovSet.aspect === a ? ' on' : ''}`} onClick={() => setOvSet(s => ({ ...s, aspect: a }))}>{lbl}</button>
                    ))}
                  </div>
                  {ovSet.aspect !== '16:9' && (
                    <label className="vr-sub">
                      Horizontal Crop Center ({Math.round(ovSet.cropX * 100)}%)
                      <input className="vr-range" type="range" min={15} max={85} value={Math.round(ovSet.cropX * 100)} onChange={e => setOvSet(s => ({ ...s, cropX: Number(e.target.value) / 100 }))} style={{ width: '100%' }} />
                    </label>
                  )}
                  <div className="vr-row">
                    <button type="button" className="vr-btn primary" disabled={!baked || exportingClip} onClick={() => void exportBakedVideo()}>
                      {exportingClip ? 'Exporting...' : `Export ${ovSet.aspect} Breakdown`}
                    </button>
                    {exportUrl && <a href={exportUrl.url} download={exportUrl.name} className="vr-btn on">Download</a>}
                  </div>
                </div>

                <div className="vr-sec">
                  <div className="vr-sech">
                    <span>Voiceover Recording Studio</span>
                    {recOn && <span style={{ color: '#F87171' }}>REC {Math.floor(recSecs / 60)}:{String(recSecs % 60).padStart(2, '0')}</span>}
                  </div>
                  <canvas ref={rec} width={1920} height={1080} style={{ width: '100%', aspectRatio: '16 / 9', background: '#000', borderRadius: 4, display: 'block', border: '1px solid #24324B' }} />
                  <div className="vr-row">
                    <button type="button" className={`vr-btn${camOn ? ' on' : ''}`} onClick={camOn ? stopCam : openCam}>{camOn ? 'Cam & Mic On' : 'Cam & Mic'}</button>
                    <label className="vr-sub"><input type="checkbox" checked={bubble} onChange={e => setBubble(e.target.checked)} /> Face</label>
                    <button type="button" className={`vr-btn${srcMode === 'clip' ? ' on' : ''}`} onClick={() => setSrcMode('clip')}>Stage</button>
                    <button type="button" className={`vr-btn${srcMode === 'screen' ? ' on' : ''}`} onClick={() => (scrOn ? setSrcMode('screen') : openScreen())}>{scrOn ? 'Screen' : 'Share Screen'}</button>
                    {scrOn && <button type="button" className="vr-btn" onClick={stopScreen}>Stop</button>}
                  </div>
                  <div className="vr-row">
                    {([['location', 'Loc'], ['counts', 'Counts'], ['game', 'Game'], ['note', 'Note']] as [CardKind, string][]).map(([k, l]) => {
                      const on = cards.includes(k)
                      return <button key={k} type="button" className={`vr-btn${on ? ' on' : ''}`} style={{ minHeight: 26 }} onClick={() => setCards(c => (c.includes(k) ? c.filter(x => x !== k) : [...c, k]))}>{l}</button>
                    })}
                    <button type="button" className="vr-btn" style={{ minHeight: 26 }} onClick={() => setSide(s => (s === 'left' ? 'right' : 'left'))}>Side: {side}</button>
                    <button type="button" className="vr-btn" style={{ minHeight: 26 }} onClick={() => setCardW(w => (w === 420 ? 520 : w === 520 ? 640 : 420))}>W:{cardW}</button>
                  </div>
                  <div className="vr-row">
                    <label className="vr-sub"><input type="checkbox" checked={brand.border} onChange={e => setBrand(b => ({ ...b, border: e.target.checked }))} /> Border</label>
                    <label className="vr-sub"><input type="checkbox" checked={brand.bar} onChange={e => setBrand(b => ({ ...b, bar: e.target.checked }))} /> Bar</label>
                    <label className="vr-sub"><input type="checkbox" checked={showClip} onChange={e => setShowClip(e.target.checked)} /> MLB Clip</label>
                  </div>
                  {cards.includes('note') && (
                    <textarea className="vr-input" rows={3} value={note.body} onChange={e => setNote(n => ({ ...n, body: e.target.value }))} placeholder="On-screen note card text..." />
                  )}
                  <div className="vr-row">
                    {recOn
                      ? <button type="button" className="vr-btn danger" onClick={stopRec}>Stop Rec</button>
                      : <button type="button" className="vr-btn primary" onClick={beginRec}>Record Studio</button>}
                    {!recOn && recUrl && <a href={recUrl.url} download={recUrl.name} className="vr-btn on">Download</a>}
                  </div>
                  {ctxMsg && <div className="vr-sub">{ctxMsg}</div>}
                  {studioMsg && <div className="vr-msg">{studioMsg}</div>}
                </div>

                <div className="vr-sec">
                  <div className="vr-sech"><span>Breakdown Notes</span></div>
                  <textarea className="vr-input" rows={4} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Release slot, tunnel break separation, glove side..." />
                </div>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
