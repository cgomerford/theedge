'use client'
// src/components/admin/video/VideoWorkspace.tsx
//
// The local video-analysis stage (/admin/video-analysis, `next dev` only). You load a clip from MLB's own link (the server only works out the video address; this browser plays it straight from MLB's
// server, crossorigin so frames stay readable) or open a file from YOUR computer (blob URL). Nothing is downloaded, uploaded or stored by this app. Over the video sits a canvas for your own drawing (line, arrow, circle, box, freehand, angle, text), with frame stepping, slow motion, A-B loop, zoom and pan, and a second clip you can
// overlay at an opacity or tile side by side, with a per-frame offset so two release points line up. The pitch panel looks up a pitcher's stored pitches (shape, location, Savant clip id) so the
// numbers sit beside the picture; "Watch on Savant" is a plain link to MLB's own page. Annotations and notes are kept in this browser's localStorage for the clip. "Save frame" writes a PNG of the
// stage to your downloads. The recording studio composes the stage, a left-hand data panel and a camera bubble into one canvas and records it to a file on this computer (nothing is uploaded); see studio.ts. Nothing here publishes or re-hosts video.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { gamePitches, pitchContext, recentGames, resolveClip, searchPitchers } from '@/app/admin/video-analysis/actions'
import type { PitchContext, PitchRow, PitcherHit } from '@/app/admin/video-analysis/types'
import { BAR_H, drawBrand, drawBubble, drawCards, ticker, type Brand, type CardKind, type Note } from './studio'

type Tool = 'pan' | 'moveB' | 'match' | 'line' | 'arrow' | 'circle' | 'rect' | 'free' | 'angle' | 'text'
type Pt = { x: number; y: number }                       // 0..1 of the stage, so drawings survive a resize
type Ann = { id: number; kind: Exclude<Tool, 'pan' | 'moveB' | 'match'>; pts: Pt[]; color: string; width: number; t: number; frameOnly: boolean; text?: string }
const TOOLS: [Tool, string, string][] = [['pan', 'Pan', 'H'], ['moveB', 'Move B', 'M'], ['match', 'Match B', 'K'], ['line', 'Line', 'L'], ['arrow', 'Arrow', 'A'], ['circle', 'Circle', 'C'], ['rect', 'Box', 'B'], ['free', 'Draw', 'D'], ['angle', 'Angle', 'G'], ['text', 'Text', 'T']]
const COLORS = ['#FF5722', '#FDE047', '#FFFFFF', '#1A1A1A', '#2DD4A0', '#5EA0FF']
const MONO_FPS = [24, 30, 60]
const btn = (on?: boolean): React.CSSProperties => ({ padding: '5px 11px', borderRadius: 6, border: `1px solid ${on ? '#1A1A1A' : '#e7e2d8'}`, background: on ? '#1A1A1A' : '#fff', color: on ? '#fff' : '#1A1A1A', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' })
const box: React.CSSProperties = { background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: 12 }
const small: React.CSSProperties = { fontSize: 11.5, color: '#8a8275' }
const PITCH_DOT: Record<string, string> = { FF: '#D4533B', SI: '#E8873A', FC: '#A0522D', SL: '#3F7CC4', ST: '#5E7A99', SV: '#5E7A99', CU: '#7B5EA7', KC: '#8E6BBF', CH: '#1D9E75', FS: '#2BA9A0' }
const fmtT = (t: number, fps: number) => `${t.toFixed(2)}s · f${Math.round(t * fps)}`

export default function VideoWorkspace() {
  const wrap = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const vA = useRef<HTMLVideoElement>(null)
  const vB = useRef<HTMLVideoElement>(null)
  const vS = useRef<HTMLVideoElement>(null)               // screen share (recording studio)
  const vC = useRef<HTMLVideoElement>(null)               // camera (recording studio)
  const rec = useRef<HTMLCanvasElement>(null)             // the 1920x1080 frame that is recorded
  const recorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const camStream = useRef<MediaStream | null>(null)
  const scrStream = useRef<MediaStream | null>(null)
  const compose = useRef<() => void>(() => {})
  const [clipA, setClipA] = useState<{ url: string; name: string; key: string; remote?: boolean } | null>(null)
  const [clipB, setClipB] = useState<{ url: string; name: string; remote?: boolean } | null>(null)
  const [link, setLink] = useState('')
  const [clipMsg, setClipMsg] = useState('')
  const [layout, setLayout] = useState<'overlay' | 'side'>('overlay')
  // Overlay opacity. Default: both clips carry EQUAL weight (clip B laid half over clip A) and one slider fades the pair together, so they always have the same opacity.
  // "Different per clip" unlocks an independent opacity for each.
  const [opacity, setOpacity] = useState(100)
  const [sep, setSep] = useState(false)
  const [opA, setOpA] = useState(100)
  const [opB, setOpB] = useState(50)
  const [offB, setOffB] = useState(0)                    // frames: B plays at A's time plus this
  const [fps, setFps] = useState(30)
  const [rate, setRate] = useState(1)
  const [time, setTime] = useState(0)
  const [dur, setDur] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState<{ a: number | null; b: number | null }>({ a: null, b: null })
  const [tool, setTool] = useState<Tool>('line')
  const [color, setColor] = useState(COLORS[0])
  const [lw, setLw] = useState(3)
  const [frameOnly, setFrameOnly] = useState(false)
  const [show, setShow] = useState(true)
  const [anns, setAnns] = useState<Ann[]>([])
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState<Pt>({ x: 0, y: 0 })
  const [textAt, setTextAt] = useState<{ p: Pt; v: string } | null>(null)
  const [notes, setNotes] = useState('')
  // Lining clip B up with clip A: B's position (fractions of the stage) and size, a difference view, and centre/thirds guides
  const [bt, setBt] = useState({ x: 0, y: 0, s: 1 })
  const [diff, setDiff] = useState(false)
  const [guides, setGuides] = useState(false)
  const [matchPts, setMatchPts] = useState<Pt[]>([])
  const dragB = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null)
  // Recording studio: what the recorded frame shows (clip or screen share), the left-hand data panel, the camera bubble, and the recording itself
  const [studio, setStudio] = useState(false)
  const [srcMode, setSrcMode] = useState<'clip' | 'screen'>('clip')
  const [showClip, setShowClip] = useState(true)
  // Studio layout the recorded frame uses (kept in this browser): which cards show and in what order, their size and side, a free-text card, and the x9Lab frame
  const [cards, setCards] = useState<CardKind[]>(['location'])
  const [cardW, setCardW] = useState(520)
  const [side, setSide] = useState<'left' | 'right'>('left')
  const [note, setNote] = useState<Note>({ title: 'What to watch', body: '' })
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
  const draft = useRef<Ann | null>(null)
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  const idRef = useRef(1)
  const [, bump] = useState(0)

  const ov = layout === 'overlay' && !!clipB
  const groupOp = ov && !sep ? opacity / 100 : 1
  const aOp = ov && sep ? opA / 100 : 1
  const bOp = !ov ? 1 : diff ? 1 : sep ? opB / 100 : 0.5

  // ---- clips (blob URLs: the file never leaves this computer) ----
  const loadA = (f: File | undefined | null) => {
    if (!f) return
    if (clipA && !clipA.remote) URL.revokeObjectURL(clipA.url)
    const key = `x9.va.${f.name}.${f.size}`
    setClipA({ url: URL.createObjectURL(f), name: f.name, key })
    try { const v = JSON.parse(localStorage.getItem(key) ?? 'null') as { anns?: Ann[]; notes?: string } | null; setAnns(v?.anns ?? []); setNotes(v?.notes ?? ''); idRef.current = Math.max(1, ...(v?.anns ?? []).map(a => a.id + 1)) } catch { setAnns([]) }
    setPlaying(false); setTime(0)
  }
  const loadB = (f: File | undefined | null) => { if (!f) return; if (clipB && !clipB.remote) URL.revokeObjectURL(clipB.url); setClipB({ url: URL.createObjectURL(f), name: f.name }) }
  // A clip straight from MLB's link: the server only works out the video address; this browser then plays it from MLB's own server (nothing is downloaded or stored by us).
  const loadRemote = async (which: 'A' | 'B', input: string) => {
    setClipMsg('Finding the clip…')
    const r = await resolveClip(input)
    if (!r.ok) { setClipMsg(r.error); return }
    setClipMsg('')
    if (which === 'A') {
      if (clipA && !clipA.remote) URL.revokeObjectURL(clipA.url)
      const key = `x9.va.remote.${r.data.mp4.slice(-40)}`
      setClipA({ url: r.data.mp4, name: r.data.label, key, remote: true })
      try { const v = JSON.parse(localStorage.getItem(key) ?? 'null') as { anns?: Ann[]; notes?: string } | null; setAnns(v?.anns ?? []); setNotes(v?.notes ?? ''); idRef.current = Math.max(1, ...(v?.anns ?? []).map(a => a.id + 1)) } catch { setAnns([]) }
      setPlaying(false); setTime(0)
    } else {
      if (clipB && !clipB.remote) URL.revokeObjectURL(clipB.url)
      setClipB({ url: r.data.mp4, name: r.data.label, remote: true })
    }
  }
  const videoFailed = (which: 'A' | 'B', remote?: boolean) => setClipMsg(remote ? `Clip ${which} would not play from MLB's server in this browser. Open the page on Savant and save the clip for your own use, then open the file.` : `Clip ${which} could not be played (unsupported file?).`)
  useEffect(() => { if (!clipA) return; try { localStorage.setItem(clipA.key, JSON.stringify({ anns, notes })) } catch { /* private window: it works, it just forgets */ } }, [anns, notes, clipA])

  // ---- transport ----
  const seek = useCallback((t: number) => {
    const a = vA.current; if (!a) return
    const c = Math.max(0, Math.min(a.duration || 0, t)); a.currentTime = c
    if (vB.current && clipB) vB.current.currentTime = Math.max(0, c + offB / fps)
    setTime(c)
  }, [clipB, offB, fps])
  const toggle = useCallback(() => {
    const a = vA.current; if (!a) return
    if (a.paused) { a.play(); vB.current?.play().catch(() => {}); setPlaying(true) } else { a.pause(); vB.current?.pause(); setPlaying(false) }
  }, [])
  const step = useCallback((n: number) => { const a = vA.current; if (!a) return; a.pause(); vB.current?.pause(); setPlaying(false); seek(a.currentTime + n / fps) }, [seek, fps])
  useEffect(() => { if (vA.current) vA.current.playbackRate = rate; if (vB.current) vB.current.playbackRate = rate }, [rate, clipA, clipB])
  useEffect(() => { if (vB.current && vA.current && clipB) vB.current.currentTime = Math.max(0, vA.current.currentTime + offB / fps) }, [offB, clipB, fps])

  // one animation loop: keeps the clock, the loop and clip B in step, and repaints the drawing
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const a = vA.current
      if (a) {
        if (loop.b != null && a.currentTime >= loop.b) { a.currentTime = loop.a ?? 0; if (vB.current) vB.current.currentTime = Math.max(0, (loop.a ?? 0) + offB / fps) }
        if (vB.current && clipB && !a.paused && Math.abs(vB.current.currentTime - (a.currentTime + offB / fps)) > 0.08) vB.current.currentTime = Math.max(0, a.currentTime + offB / fps)
        setTime(a.currentTime)
      }
      paint()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loop, clipB, offB, fps, anns, show, zoom, color, lw])

  // ---- drawing ----
  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number, k: number, list: Ann[], t: number) => {
    const half = 0.5 / fps + 0.002
    for (const a of list) {
      if (a.frameOnly && Math.abs(a.t - t) > half) continue
      ctx.strokeStyle = a.color; ctx.fillStyle = a.color; ctx.lineWidth = a.width * k; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
      const P = a.pts.map(p => ({ x: p.x * w, y: p.y * h }))
      ctx.beginPath()
      if (a.kind === 'line' || a.kind === 'arrow') {
        if (P.length < 2) continue
        ctx.moveTo(P[0].x, P[0].y); ctx.lineTo(P[1].x, P[1].y); ctx.stroke()
        if (a.kind === 'arrow') { const ang = Math.atan2(P[1].y - P[0].y, P[1].x - P[0].x), s = 12 * k + a.width * k; ctx.beginPath(); ctx.moveTo(P[1].x, P[1].y); ctx.lineTo(P[1].x - s * Math.cos(ang - 0.45), P[1].y - s * Math.sin(ang - 0.45)); ctx.lineTo(P[1].x - s * Math.cos(ang + 0.45), P[1].y - s * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill() }
      } else if (a.kind === 'circle') {
        if (P.length < 2) continue
        const r = Math.hypot(P[1].x - P[0].x, P[1].y - P[0].y); ctx.arc(P[0].x, P[0].y, r, 0, Math.PI * 2); ctx.stroke()
      } else if (a.kind === 'rect') {
        if (P.length < 2) continue
        ctx.strokeRect(P[0].x, P[0].y, P[1].x - P[0].x, P[1].y - P[0].y)
      } else if (a.kind === 'free') {
        P.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke()
      } else if (a.kind === 'angle') {
        if (P.length >= 2) { ctx.moveTo(P[0].x, P[0].y); ctx.lineTo(P[1].x, P[1].y); if (P[2]) ctx.lineTo(P[2].x, P[2].y); ctx.stroke() }
        if (P.length === 3) {
          const a1 = Math.atan2(P[0].y - P[1].y, P[0].x - P[1].x), a2 = Math.atan2(P[2].y - P[1].y, P[2].x - P[1].x)
          let d = Math.abs(a1 - a2) * 180 / Math.PI; if (d > 180) d = 360 - d
          ctx.font = `800 ${16 * k}px system-ui, sans-serif`; ctx.lineWidth = 4 * k; ctx.strokeStyle = '#000'; ctx.strokeText(`${d.toFixed(1)}°`, P[1].x + 10 * k, P[1].y - 10 * k); ctx.fillText(`${d.toFixed(1)}°`, P[1].x + 10 * k, P[1].y - 10 * k)
        }
      } else if (a.kind === 'text' && a.text) {
        ctx.font = `800 ${18 * k}px system-ui, sans-serif`; ctx.lineWidth = 4 * k; ctx.strokeStyle = '#000'; ctx.strokeText(a.text, P[0].x, P[0].y); ctx.fillText(a.text, P[0].x, P[0].y)
      }
    }
  }
  const paint = () => {
    const c = cv.current, w = wrap.current; if (!c || !w) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * Math.min(zoom, 3)
    const W = Math.round(w.clientWidth * dpr), H = Math.round(w.clientHeight * dpr)
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
    const ctx = c.getContext('2d'); if (!ctx) return
    ctx.clearRect(0, 0, W, H)
    if (guides) {
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1, W / Math.max(1, w.clientWidth)); ctx.setLineDash([6 * ctx.lineWidth, 6 * ctx.lineWidth])
      ctx.beginPath(); for (const f of [1 / 3, 1 / 2, 2 / 3]) { ctx.moveTo(W * f, 0); ctx.lineTo(W * f, H); ctx.moveTo(0, H * f); ctx.lineTo(W, H * f) } ctx.stroke(); ctx.setLineDash([])
    }
    if (!show) return
    draw(ctx, W, H, W / Math.max(1, w.clientWidth), draft.current ? [...anns, draft.current] : anns, vA.current?.currentTime ?? 0)
  }

  const norm = (e: React.PointerEvent): Pt => { const r = inner.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height } }
  const down = (e: React.PointerEvent) => {
    if (!clipA) return
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    if (tool === 'pan') { drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; return }
    if (tool === 'moveB') { if (clipB) dragB.current = { x: e.clientX, y: e.clientY, tx: bt.x, ty: bt.y }; return }
    if (tool === 'match') {
      if (!clipB) { setClipMsg('Load clip B first.'); return }
      const p = norm(e)
      setMatchPts(m => { const next = [...m, p]; if (next.length < 4) return next; applyMatch(next); return [] })
      return
    }
    const p = norm(e), base = { id: idRef.current, color, width: lw, t: vA.current?.currentTime ?? 0, frameOnly }
    if (tool === 'text') { setTextAt({ p, v: '' }); return }
    if (tool === 'angle') {
      if (draft.current && draft.current.kind === 'angle') { const d = draft.current; d.pts = [...d.pts.slice(0, d.pts.length - 1), p]; if (d.pts.length === 3) { setAnns(a => [...a, { ...d }]); idRef.current++; draft.current = null } else d.pts = [...d.pts, p]; bump(n => n + 1); return }
      draft.current = { ...base, kind: 'angle', pts: [p, p] }; bump(n => n + 1); return
    }
    draft.current = { ...base, kind: tool, pts: tool === 'free' ? [p] : [p, p] }
  }
  // Four clicks: landmark 1 on A, the same landmark on B, landmark 2 on A, the same on B. B is then scaled and moved so both landmarks land on A's (no rotation).
  const applyMatch = (pts: Pt[]) => {
    const w = wrap.current; if (!w) return
    const W = w.clientWidth, H = w.clientHeight, [A1, B1, A2, B2] = pts
    const dA = Math.hypot((A2.x - A1.x) * W, (A2.y - A1.y) * H), dB = Math.hypot((B2.x - B1.x) * W, (B2.y - B1.y) * H)
    if (dA < 8 || dB < 8) { setClipMsg('Use two landmarks that are further apart, such as the head and the back foot.'); return }
    const k = dA / dB
    setClipMsg('')
    setBt(b => ({ s: b.s * k, x: k * b.x + (A1.x - k * B1.x), y: k * b.y + (A1.y - k * B1.y) }))
  }
  const move = (e: React.PointerEvent) => {
    if (dragB.current) { const r = inner.current!.getBoundingClientRect(), d = dragB.current; setBt(b => ({ ...b, x: d.tx + (e.clientX - d.x) / r.width, y: d.ty + (e.clientY - d.y) / r.height })); return }
    if (drag.current) { setPan({ x: drag.current.px + e.clientX - drag.current.x, y: drag.current.py + e.clientY - drag.current.y }); return }
    const d = draft.current; if (!d) return
    const p = norm(e)
    if (d.kind === 'free') d.pts = [...d.pts, p]
    else if (d.kind === 'angle') d.pts = [...d.pts.slice(0, d.pts.length - 1), p]
    else d.pts = [d.pts[0], p]
  }
  const up = () => {
    drag.current = null; dragB.current = null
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
    setPan(p => (nz === 1 ? { x: 0, y: 0 } : { x: cx - (cx - p.x) * (nz / zoom), y: cy - (cy - p.y) * (nz / zoom) })); setZoom(nz)
  }
  const addText = () => { if (textAt && textAt.v.trim()) { setAnns(a => [...a, { id: idRef.current++, kind: 'text', pts: [textAt.p], color, width: lw, t: vA.current?.currentTime ?? 0, frameOnly, text: textAt.v.trim() }]) } setTextAt(null) }

  // ---- keys ----
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return
      if (e.code === 'Space') { e.preventDefault(); toggle() }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); step(e.shiftKey ? -10 : -1) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(e.shiftKey ? 10 : 1) }
      else if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); setAnns(a => a.slice(0, -1)) }
      else if (!e.metaKey && !e.ctrlKey) { const f = TOOLS.find(x => x[2].toLowerCase() === e.key.toLowerCase()); if (f) setTool(f[0]) }
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [toggle, step])

  // The clip(s) as the stage shows them (side by side, or A with B laid over it at its weight, position, size and difference setting), fitted into a W x H frame.
  const paintClips = (ctx: CanvasRenderingContext2D, W: number, H: number) => {
    const a = vA.current; if (!a || !a.videoWidth) return
    const fit = (v: HTMLVideoElement, x: number, y: number, bw: number, bh: number) => { const s = Math.min(bw / v.videoWidth, bh / v.videoHeight), dw = v.videoWidth * s, dh = v.videoHeight * s; ctx.drawImage(v, x + (bw - dw) / 2, y + (bh - dh) / 2, dw, dh) }
    const b = vB.current
    if (clipB && b && b.videoWidth && layout === 'side') { fit(a, 0, 0, W / 2, H); fit(b, W / 2, 0, W / 2, H) }
    else if (clipB && b && b.videoWidth) {
      // the pair is composed first (A, then B at its weight) and then laid on the stage at the group opacity, the same order the stage uses
      const off = document.createElement('canvas'); off.width = W; off.height = H
      const octx = off.getContext('2d'); if (!octx) return
      const fitOff = (v: HTMLVideoElement) => { const sc = Math.min(W / v.videoWidth, H / v.videoHeight), dw = v.videoWidth * sc, dh = v.videoHeight * sc; octx.drawImage(v, (W - dw) / 2, (H - dh) / 2, dw, dh) }
      octx.globalAlpha = aOp; fitOff(a)
      octx.save(); octx.translate(bt.x * W, bt.y * H); octx.scale(bt.s, bt.s); octx.globalAlpha = bOp; if (diff) octx.globalCompositeOperation = 'difference'; fitOff(b); octx.restore()
      ctx.globalAlpha = groupOp; ctx.drawImage(off, 0, 0); ctx.globalAlpha = 1
    } else fit(a, 0, 0, W, H)
  }
  // ---- export a PNG of the stage (clip frames + drawing), unzoomed ----
  const savePng = () => {
    const a = vA.current, w = wrap.current; if (!a || !w || !a.videoWidth) return
    const W = 1920, H = Math.round(W * (w.clientHeight / w.clientWidth))
    const c = document.createElement('canvas'); c.width = W; c.height = H
    const ctx = c.getContext('2d'); if (!ctx) return
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H)
    paintClips(ctx, W, H)
    draw(ctx, W, H, W / Math.max(1, w.clientWidth), anns, a.currentTime)
    try { c.toDataURL() } catch { setClipMsg('This frame cannot be saved from MLB\'s server. Use your screen capture, or open a local copy of the clip.'); return }
    c.toBlob(bl => { if (!bl) return; const u = URL.createObjectURL(bl), l = document.createElement('a'); l.href = u; l.download = `frame-${(clipA?.name ?? 'clip').replace(/\.[^.]+$/, '')}-f${Math.round(a.currentTime * fps)}.png`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000) }, 'image/png')
  }

  // ---- pitch panel ----
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<PitcherHit[]>([])
  const [pitcher, setPitcher] = useState<PitcherHit | null>(null)
  const [games, setGames] = useState<{ date: string; game_pk: number }[]>([])
  const [pitches, setPitches] = useState<PitchRow[]>([])
  const [sel, setSel] = useState<PitchRow | null>(null)
  const [gameDate, setGameDate] = useState('')
  const [msg, setMsg] = useState('')
  const find = async () => { setMsg(''); const r = await searchPitchers(q); if (r.ok) setHits(r.data); else setMsg(r.error) }
  const pick = async (p: PitcherHit) => { setPitcher(p); setHits([]); setPitches([]); setSel(null); const r = await recentGames(p.id); if (r.ok) setGames(r.data); else setMsg(r.error) }
  const openGame = async (pk: number, date: string) => { if (!pitcher) return; setSel(null); setGameDate(date); const r = await gamePitches(pitcher.id, pk); if (r.ok) setPitches(r.data); else setMsg(r.error) }
  const labelFrame = () => { if (!sel) return; const t = `${PITCH_NAMES[sel.pitch_type ?? ''] ?? sel.pitch_type} ${sel.release_speed?.toFixed(1)} mph · IVB ${sel.ivb} · HB ${sel.hb}`; setAnns(a => [...a, { id: idRef.current++, kind: 'text', pts: [{ x: 0.03, y: 0.07 + 0.06 * (a.filter(x => x.kind === 'text').length % 5) }], color, width: lw, t: vA.current?.currentTime ?? 0, frameOnly: false, text: t }]) }
  const zone = useMemo(() => (sel && sel.plate_x != null && sel.plate_z != null ? sel : null), [sel])

  // ---- recording studio ----
  const composeFrame = () => {
    const c = rec.current, w = wrap.current; if (!c || !w) return
    const W = 1920, H = 1080
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
    const ctx = c.getContext('2d'); if (!ctx) return
    const fam = getComputedStyle(document.body).fontFamily, k = W / Math.max(1, w.clientWidth)
    ctx.fillStyle = '#14110d'; ctx.fillRect(0, 0, W, H)
    const barH = brand.bar ? BAR_H : 0, sh = (H - barH) / H
    ctx.save(); ctx.translate((W - W * sh) / 2, 0); ctx.scale(sh, sh); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip()
    ctx.save(); ctx.translate(pan.x * k, pan.y * k); ctx.scale(zoom, zoom)
    const sc = vS.current
    if (srcMode === 'screen') { if (sc && sc.videoWidth) { const f = Math.min(W / sc.videoWidth, H / sc.videoHeight); ctx.drawImage(sc, (W - sc.videoWidth * f) / 2, (H - sc.videoHeight * f) / 2, sc.videoWidth * f, sc.videoHeight * f) } }
    else if (showClip) paintClips(ctx, W, H)
    if (show) draw(ctx, W, H, k, draft.current ? [...anns, draft.current] : anns, vA.current?.currentTime ?? 0)
    ctx.restore(); ctx.restore()
    const faceTop = H - barH - 256, faceOn = bubble && camOn && vC.current
    drawCards(ctx, W, 24, cardW, (faceOn && side === 'left' ? faceTop - 16 : H - barH - 24) - 24, side, cards, ctxData, `${sel?.pitch_type ? (PITCH_NAMES[sel.pitch_type] ?? sel.pitch_type) : 'Pitch'}${pitcher ? ` · ${pitcher.name}` : ''}`, sel, fam, note)
    if (faceOn) drawBubble(ctx, vC.current!, 44, faceTop, 220)
    drawBrand(ctx, W, H, brand, mark.current, fam)
  }
  compose.current = composeFrame
  useEffect(() => {
    const m = new Image(); m.src = '/brand/x9labs-mark.png'; mark.current = m
    try {
      const v = JSON.parse(localStorage.getItem('x9.va.studio') ?? 'null') as { cards?: CardKind[]; cardW?: number; side?: 'left' | 'right'; note?: Note; brand?: Brand } | null
      if (v) { if (v.cards) setCards(v.cards); if (v.cardW) setCardW(v.cardW); if (v.side) setSide(v.side); if (v.note) setNote(v.note); if (v.brand) setBrand(v.brand) }
    } catch { /* private window */ }
    cfgLoaded.current = true
  }, [])
  useEffect(() => { if (!cfgLoaded.current) return; try { localStorage.setItem('x9.va.studio', JSON.stringify({ cards, cardW, side, note, brand })) } catch { /* private window */ } }, [cards, cardW, side, note, brand])
  useEffect(() => { if (!studio && !recOn) return; return ticker(() => compose.current(), 33) }, [studio, recOn])
  useEffect(() => { if (!recOn) return; const id = window.setInterval(() => setRecSecs(n => n + 1), 1000); return () => window.clearInterval(id) }, [recOn])
  useEffect(() => () => { recorder.current?.state === 'recording' && recorder.current.stop(); camStream.current?.getTracks().forEach(t => t.stop()); scrStream.current?.getTracks().forEach(t => t.stop()) }, [])
  useEffect(() => {
    if (!sel?.pitch_type || !pitcher || !gameDate) { setCtxData(null); return }
    let live = true; setCtxMsg('Loading his numbers…')
    pitchContext(pitcher.id, sel.pitch_type, gameDate, sel.game_pk).then(r => { if (!live) return; if (r.ok) { setCtxData(r.data); setCtxMsg('') } else { setCtxData(null); setCtxMsg(r.error) } })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.pitch_type, sel?.game_pk, pitcher?.id, gameDate])
  const startCam = async () => {
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 720 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } })
      camStream.current = st; if (vC.current) { vC.current.srcObject = st; await vC.current.play().catch(() => {}) }
      setCamOn(true); setStudioMsg('')
    } catch { setStudioMsg('The camera or microphone was blocked. Allow both for localhost in the browser address bar, then try again.') }
  }
  const stopCam = () => { camStream.current?.getTracks().forEach(t => t.stop()); camStream.current = null; if (vC.current) vC.current.srcObject = null; setCamOn(false) }
  const stopScreen = () => { scrStream.current?.getTracks().forEach(t => t.stop()); scrStream.current = null; if (vS.current) vS.current.srcObject = null; setScrOn(false); setSrcMode('clip') }
  const startScreen = async () => {
    try {
      const st = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false })
      scrStream.current = st; st.getVideoTracks()[0]?.addEventListener('ended', stopScreen)
      if (vS.current) { vS.current.srcObject = st; await vS.current.play().catch(() => {}) }
      setScrOn(true); setSrcMode('screen'); setStudioMsg('')
    } catch { setStudioMsg('Screen sharing was cancelled or blocked.') }
  }
  const startRec = () => {
    const c = rec.current; if (!c || typeof MediaRecorder === 'undefined') { setStudioMsg('This browser cannot record.'); return }
    const out = c.captureStream(30)
    camStream.current?.getAudioTracks().forEach(t => out.addTrack(t))
    const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m))
    const mr = new MediaRecorder(out, { mimeType: mime, videoBitsPerSecond: 8_000_000 })
    chunks.current = []
    mr.ondataavailable = e => { if (e.data.size) chunks.current.push(e.data) }
    mr.onstop = () => {
      const d = new Date(), z = (n: number) => String(n).padStart(2, '0')
      setRecUrl(old => { if (old) URL.revokeObjectURL(old.url); return { url: URL.createObjectURL(new Blob(chunks.current, { type: 'video/webm' })), name: `x9-analysis-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.webm` } })
      setRecOn(false)
    }
    mr.start(1000); recorder.current = mr; setRecUrl(null); setRecSecs(0); setRecOn(true)
    setStudioMsg(camStream.current ? '' : 'Recording without a microphone: turn the camera and mic on first if you want your voice and face.')
  }
  const stopRec = () => { if (recorder.current?.state === 'recording') recorder.current.stop() }

  return (
    <div>
      <p style={{ margin: '0 0 12px', fontSize: 13.5, lineHeight: 1.5, color: '#5b5347', maxWidth: 1000 }}>
        <b>Personal analysis only.</b> Load a clip from MLB&apos;s link (it plays from MLB&apos;s own server into this browser) or open a file from your computer. Nothing is downloaded, uploaded or stored by this app. MLB&apos;s terms allow personal, non-commercial use of its clips and require written permission to reproduce, distribute or display them otherwise, so keep recordings of this screen for your own notes unless MLB has agreed to more.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 340px', gap: 14, alignItems: 'start' }} className="va-grid">
        <style>{`@media (max-width:1100px){.va-grid{grid-template-columns:minmax(0,1fr)!important}}`}</style>
        <div>
          {/* clip pickers */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 10, alignItems: 'center' }}>
            <label style={{ ...btn(), display: 'inline-block' }}>Open clip A…<input type="file" accept="video/*" hidden onChange={e => loadA(e.target.files?.[0])} /></label>
            <label style={{ ...btn(), display: 'inline-block' }}>Open clip B (overlay)…<input type="file" accept="video/*" hidden onChange={e => loadB(e.target.files?.[0])} /></label>
            {clipB && <><button type="button" style={btn(layout === 'overlay')} onClick={() => setLayout('overlay')}>Overlay</button><button type="button" style={btn(layout === 'side')} onClick={() => setLayout('side')}>Side by side</button></>}
            {clipB && layout === 'overlay' && !sep && <label style={small}>Opacity, both clips <input type="range" min={5} max={100} value={opacity} onChange={e => setOpacity(Number(e.target.value))} style={{ verticalAlign: 'middle' }} /> {opacity}%</label>}
            {clipB && layout === 'overlay' && sep && <><label style={small}>A <input type="range" min={0} max={100} value={opA} onChange={e => setOpA(Number(e.target.value))} style={{ verticalAlign: 'middle', width: 90 }} /> {opA}%</label><label style={small}>B <input type="range" min={0} max={100} value={opB} onChange={e => setOpB(Number(e.target.value))} style={{ verticalAlign: 'middle', width: 90 }} /> {opB}%</label></>}
            {clipB && layout === 'overlay' && <label style={small}><input type="checkbox" checked={sep} onChange={e => setSep(e.target.checked)} /> different per clip</label>}
            {clipB && <span style={small}>B offset <button type="button" style={btn()} onClick={() => setOffB(o => o - 1)}>−1f</button> <b>{offB > 0 ? `+${offB}` : offB}f</b> <button type="button" style={btn()} onClick={() => setOffB(o => o + 1)}>+1f</button></span>}
            {clipB && layout === 'overlay' && <label style={small}><input type="checkbox" checked={diff} onChange={e => setDiff(e.target.checked)} /> difference view</label>}
            <label style={small}><input type="checkbox" checked={guides} onChange={e => setGuides(e.target.checked)} /> guides</label>
            <span style={small}>{clipA ? `A: ${clipA.name}` : 'No clip loaded'}{clipB ? ` · B: ${clipB.name}` : ''}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10, alignItems: 'center' }}>
            <input value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') loadRemote('A', link) }} placeholder="Paste a Savant clip link, a play id, or a sporty-clips link" style={{ flex: '1 1 340px', minWidth: 0, border: '1px solid #e7e2d8', borderRadius: 6, padding: '6px 10px', fontSize: 14 }} />
            <button type="button" style={btn()} onClick={() => loadRemote('A', link)}>Load as A</button>
            <button type="button" style={btn()} onClick={() => loadRemote('B', link)}>Load as B (overlay)</button>
          </div>
          {clipB && layout === 'overlay' && (
            <div style={{ ...box, marginBottom: 10, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <b style={{ fontSize: 12.5 }}>Line B up with A</b>
              <span style={small}>timing</span>
              <button type="button" style={btn()} onClick={() => setOffB(o => o - 5)}>−5f</button><button type="button" style={btn()} onClick={() => setOffB(o => o - 1)}>−1f</button><b style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>{offB > 0 ? `+${offB}` : offB}f</b><button type="button" style={btn()} onClick={() => setOffB(o => o + 1)}>+1f</button><button type="button" style={btn()} onClick={() => setOffB(o => o + 5)}>+5f</button>
              <span style={small}>position</span>
              {([['←', -1, 0], ['→', 1, 0], ['↑', 0, -1], ['↓', 0, 1]] as [string, number, number][]).map(([l, dx, dy]) => <button key={l} type="button" style={btn()} onClick={() => setBt(b => ({ ...b, x: b.x + dx * 0.005, y: b.y + dy * 0.005 }))}>{l}</button>)}
              <span style={small}>size</span>
              <button type="button" style={btn()} onClick={() => setBt(b => ({ ...b, s: b.s / 1.01 }))}>−</button><b style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>{(bt.s * 100).toFixed(0)}%</b><button type="button" style={btn()} onClick={() => setBt(b => ({ ...b, s: b.s * 1.01 }))}>+</button>
              <button type="button" style={btn()} onClick={() => setBt({ x: 0, y: 0, s: 1 })}>Reset B</button>
              <button type="button" style={btn(tool === 'moveB')} onClick={() => setTool('moveB')}>Drag B</button>
              <button type="button" style={btn(tool === 'match')} onClick={() => { setTool('match'); setMatchPts([]) }}>Match B (4 clicks)</button>
              {tool === 'match' && <span style={{ fontSize: 12.5, fontWeight: 700, color: '#FF5722' }}>{['Click landmark 1 on A (e.g. the head)', 'Click the same landmark on B', 'Click landmark 2 on A (e.g. the back foot)', 'Click the same landmark on B'][matchPts.length]}</span>}
            </div>
          )}
          {clipMsg && <p style={{ margin: '0 0 10px', fontSize: 13, color: clipMsg === 'Finding the clip…' ? '#8a8275' : '#D4533B' }}>{clipMsg}</p>}

          <video ref={vS} muted playsInline style={{ position: 'fixed', width: 2, height: 2, opacity: 0, pointerEvents: 'none' }} />
          <video ref={vC} muted playsInline style={{ position: 'fixed', width: 2, height: 2, opacity: 0, pointerEvents: 'none' }} />
          {/* stage */}
          <div ref={wrap} onWheel={wheel} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); loadA(e.dataTransfer.files?.[0]) }}
            style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', background: '#000', borderRadius: 6, overflow: 'hidden', touchAction: 'none' }}>
            {!clipA && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#bdb6a6', fontSize: 15, textAlign: 'center', padding: 20 }}>Drag a clip file onto this stage, or use “Open clip A…”</div>}
            <div ref={inner} style={{ position: 'absolute', inset: 0, transformOrigin: '0 0', transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
              {clipA && (
                <div style={{ position: 'absolute', inset: 0, opacity: groupOp, isolation: 'isolate' }}>
                  <video ref={vA} src={clipA.url} crossOrigin={clipA.remote ? 'anonymous' : undefined} onError={() => videoFailed('A', clipA.remote)} muted playsInline onLoadedMetadata={e => setDur(e.currentTarget.duration)} onEnded={() => setPlaying(false)}
                    style={{ position: 'absolute', top: 0, left: 0, width: clipB && layout === 'side' ? '50%' : '100%', height: '100%', objectFit: 'contain', opacity: aOp }} />
                  {clipB && <video ref={vB} src={clipB.url} crossOrigin={clipB.remote ? 'anonymous' : undefined} onError={() => videoFailed('B', clipB.remote)} muted playsInline style={{ position: 'absolute', top: 0, left: layout === 'side' ? '50%' : 0, width: layout === 'side' ? '50%' : '100%', height: '100%', objectFit: 'contain', opacity: bOp, transformOrigin: '0 0', transform: ov ? `translate(${bt.x * 100}%, ${bt.y * 100}%) scale(${bt.s})` : undefined, mixBlendMode: ov && diff ? 'difference' : undefined }} />}
                </div>
              )}
              <canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', cursor: tool === 'pan' || tool === 'moveB' ? 'grab' : 'crosshair' }} />
              {textAt && <input autoFocus value={textAt.v} onChange={e => setTextAt({ ...textAt, v: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') addText(); if (e.key === 'Escape') setTextAt(null) }} onBlur={addText}
                placeholder="Type, then Enter" style={{ position: 'absolute', left: `${textAt.p.x * 100}%`, top: `${textAt.p.y * 100}%`, transform: 'translateY(-100%)', padding: '3px 8px', fontSize: 14, borderRadius: 4, border: '1px solid #FF5722' }} />}
            </div>
          </div>

          {/* transport */}
          <div style={{ ...box, marginTop: 10, display: 'grid', gap: 10 }}>
            <input type="range" min={0} max={dur || 1} step={0.001} value={Math.min(time, dur || 1)} onChange={e => seek(Number(e.target.value))} disabled={!clipA} style={{ width: '100%' }} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button type="button" style={btn(playing)} onClick={toggle} disabled={!clipA}>{playing ? 'Pause' : 'Play'} <span style={{ opacity: 0.6 }}>space</span></button>
              <button type="button" style={btn()} onClick={() => step(-10)}>−10f</button><button type="button" style={btn()} onClick={() => step(-1)}>◀ 1f</button><button type="button" style={btn()} onClick={() => step(1)}>1f ▶</button><button type="button" style={btn()} onClick={() => step(10)}>+10f</button>
              <span style={{ fontVariantNumeric: 'tabular-nums', fontSize: 13, fontWeight: 700 }}>{fmtT(time, fps)} / {dur.toFixed(2)}s</span>
              <span style={small}>fps</span>{MONO_FPS.map(f => <button key={f} type="button" style={btn(fps === f)} onClick={() => setFps(f)}>{f}</button>)}
              <span style={small}>speed</span>{[0.1, 0.25, 0.5, 1].map(r => <button key={r} type="button" style={btn(rate === r)} onClick={() => setRate(r)}>{r}×</button>)}
              <button type="button" style={btn(loop.a != null)} onClick={() => setLoop(l => ({ ...l, a: vA.current?.currentTime ?? 0 }))}>Loop A{loop.a != null ? ` ${loop.a.toFixed(2)}` : ''}</button>
              <button type="button" style={btn(loop.b != null)} onClick={() => setLoop(l => ({ ...l, b: vA.current?.currentTime ?? 0 }))}>Loop B{loop.b != null ? ` ${loop.b.toFixed(2)}` : ''}</button>
              <button type="button" style={btn()} onClick={() => setLoop({ a: null, b: null })}>Clear loop</button>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {TOOLS.map(([k, l, key]) => <button key={k} type="button" style={btn(tool === k)} onClick={() => setTool(k)}>{l} <span style={{ opacity: 0.5 }}>{key}</span></button>)}
              <span style={{ display: 'inline-flex', gap: 4, marginLeft: 6 }}>{COLORS.map(c => <button key={c} type="button" aria-label={`Colour ${c}`} onClick={() => setColor(c)} style={{ width: 22, height: 22, borderRadius: 11, background: c, border: color === c ? '3px solid #FF5722' : '1px solid #bdb6a6', cursor: 'pointer' }} />)}</span>
              <label style={small}>width <input type="range" min={1} max={10} value={lw} onChange={e => setLw(Number(e.target.value))} style={{ verticalAlign: 'middle', width: 70 }} /></label>
              <label style={small}><input type="checkbox" checked={frameOnly} onChange={e => setFrameOnly(e.target.checked)} /> this frame only</label>
              <button type="button" style={btn(show)} onClick={() => setShow(s => !s)}>{show ? 'Drawing on' : 'Drawing off'}</button>
              <button type="button" style={btn()} onClick={() => setAnns(a => a.slice(0, -1))}>Undo ⌘Z</button>
              <button type="button" style={btn()} onClick={() => setAnns(a => a.filter(x => Math.abs(x.t - (vA.current?.currentTime ?? 0)) > 0.5 / fps + 0.002))}>Clear this frame</button>
              <button type="button" style={btn()} onClick={() => { if (anns.length === 0 || window.confirm('Clear every drawing on this clip?')) setAnns([]) }}>Clear all</button>
              <span style={small}>zoom {zoom.toFixed(1)}× (scroll) <button type="button" style={btn()} onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }) }}>Reset</button></span>
              <button type="button" style={btn()} onClick={savePng} disabled={!clipA}>Save frame (PNG)</button>
              <button type="button" style={btn()} onClick={() => wrap.current?.requestFullscreen?.()}>Fullscreen stage</button>
            </div>
          </div>
          {/* recording studio */}
          <div style={{ ...box, marginTop: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <b style={{ fontSize: 13 }}>Recording studio</b>
              <button type="button" style={btn(studio)} onClick={() => setStudio(v => !v)}>{studio ? 'Hide' : 'Open'}</button>
              {recOn && <span style={{ fontSize: 13, fontWeight: 800, color: '#D4533B', fontVariantNumeric: 'tabular-nums' }}>● REC {Math.floor(recSecs / 60)}:{String(recSecs % 60).padStart(2, '0')}</span>}
              <span style={small}>Records this stage, the data panel and your camera into one video file on this computer. Nothing is uploaded.</span>
            </div>
            {studio && (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 14, marginTop: 10, alignItems: 'start' }}>
                <div>
                  <canvas ref={rec} width={1920} height={1080} style={{ width: '100%', aspectRatio: '16 / 9', background: '#000', borderRadius: 6, display: 'block' }} />
                  <div style={{ ...small, marginTop: 4 }}>This is exactly what gets recorded. <button type="button" style={btn()} onClick={() => rec.current?.requestFullscreen?.()}>Full screen preview</button></div>
                </div>
                <div style={{ display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={small}>You</span>
                    <button type="button" style={btn(camOn)} onClick={camOn ? stopCam : startCam}>{camOn ? 'Camera and mic on' : 'Turn on camera and mic'}</button>
                    <label style={small}><input type="checkbox" checked={bubble} onChange={e => setBubble(e.target.checked)} /> show my face (bottom left)</label>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={small}>Stage shows</span>
                    <button type="button" style={btn(srcMode === 'clip')} onClick={() => setSrcMode('clip')}>Clip and drawings</button>
                    <button type="button" style={btn(srcMode === 'screen')} onClick={() => (scrOn ? setSrcMode('screen') : startScreen())}>{scrOn ? 'Screen share' : 'Share a screen or window…'}</button>
                    {scrOn && <button type="button" style={btn()} onClick={stopScreen}>Stop sharing</button>}
                    {srcMode === 'clip' && <label style={small}><input type="checkbox" checked={showClip} onChange={e => setShowClip(e.target.checked)} /> include the MLB clip in the recording</label>}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={small}>Cards (click to turn on or off; they stack in the order you turn them on)</span>
                    {([['location', 'Where he throws it'], ['counts', 'By count'], ['game', 'This game vs season'], ['note', 'Text card']] as [CardKind, string][]).map(([k, l]) => { const i = cards.indexOf(k); return <button key={k} type="button" style={btn(i >= 0)} onClick={() => setCards(c => (c.includes(k) ? c.filter(x => x !== k) : [...c, k]))}>{i >= 0 ? `${i + 1} · ` : ''}{l}</button> })}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={small}>Card size</span>{([[420, 'Small'], [520, 'Medium'], [640, 'Large']] as [number, string][]).map(([w, l]) => <button key={w} type="button" style={btn(cardW === w)} onClick={() => setCardW(w)}>{l}</button>)}
                    <span style={small}>Side</span>{(['left', 'right'] as const).map(v => <button key={v} type="button" style={btn(side === v)} onClick={() => setSide(v)}>{v === 'left' ? 'Left' : 'Right'}</button>)}
                    {cards.length > 1 && <button type="button" style={btn()} onClick={() => setCards(c => [...c.slice(1), c[0]])}>Rotate order</button>}
                  </div>
                  {cards.includes('note') && (
                    <div style={{ display: 'grid', gap: 6 }}>
                      <input value={note.title} onChange={e => setNote(n => ({ ...n, title: e.target.value }))} placeholder="Card title" maxLength={40} style={{ border: '1px solid #e7e2d8', borderRadius: 6, padding: '6px 9px', fontSize: 14 }} />
                      <textarea value={note.body} onChange={e => setNote(n => ({ ...n, body: e.target.value }))} rows={4} maxLength={400} placeholder="Text for the card. A new line starts a new paragraph." style={{ border: '1px solid #e7e2d8', borderRadius: 6, padding: 8, fontSize: 14, fontFamily: 'inherit' }} />
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={small}>x9Lab frame</span>
                    <label style={small}><input type="checkbox" checked={brand.border} onChange={e => setBrand(b => ({ ...b, border: e.target.checked }))} /> orange border</label>
                    <label style={small}><input type="checkbox" checked={brand.bar} onChange={e => setBrand(b => ({ ...b, bar: e.target.checked }))} /> bottom bar</label>
                    {brand.bar && <><input value={brand.url} onChange={e => setBrand(b => ({ ...b, url: e.target.value }))} maxLength={40} aria-label="Address on the bar" style={{ width: 130, border: '1px solid #e7e2d8', borderRadius: 6, padding: '5px 8px', fontSize: 13.5 }} /><input value={brand.cta} onChange={e => setBrand(b => ({ ...b, cta: e.target.value }))} maxLength={36} placeholder="Button text" aria-label="Button text on the bar" style={{ width: 190, border: '1px solid #e7e2d8', borderRadius: 6, padding: '5px 8px', fontSize: 13.5 }} /></>}
                  </div>
                  <div style={small}>{ctxMsg || (ctxData ? `${ctxData.nType} ${PITCH_NAMES[ctxData.pitchType] ?? ctxData.pitchType} pitches, ${ctxData.season} through ${ctxData.date.slice(5)}.` : 'Click a pitch dot or a row in “Find a pitch” to fill the left panel.')}</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    {recOn ? <button type="button" style={{ ...btn(true), background: '#D4533B', borderColor: '#D4533B' }} onClick={stopRec}>■ Stop recording</button> : <button type="button" style={{ ...btn(true), background: '#FF5722', borderColor: '#FF5722' }} onClick={startRec}>● Record</button>}
                    {!recOn && recUrl && <a href={recUrl.url} download={recUrl.name} style={{ ...btn(), textDecoration: 'none', color: '#FF5722', borderColor: '#FF5722' }}>Download {recUrl.name}</a>}
                  </div>
                  {studioMsg && <p style={{ margin: 0, fontSize: 12.5, color: '#D4533B' }}>{studioMsg}</p>}
                  <p style={{ ...small, margin: 0 }}>Tip: to record the pitch-shape page, open it in its own browser window and choose that window when sharing. Keep this window visible. Turn off “include the MLB clip” for a version you plan to publish: MLB&apos;s terms do not allow publishing their footage without permission.</p>
                </div>
              </div>
            )}
            {recUrl && !recOn && <video src={recUrl.url} controls style={{ width: '100%', marginTop: 10, borderRadius: 6, background: '#000' }} />}
          </div>
          <div style={{ ...box, marginTop: 10 }}>
            <div style={{ ...small, fontWeight: 800, letterSpacing: '.1em', marginBottom: 6 }}>NOTES (saved in this browser for this clip)</div>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={4} placeholder="What am I seeing? Release point, arm slot, glove side, tipping, extension…" style={{ width: '100%', border: '1px solid #e7e2d8', borderRadius: 6, padding: 8, fontSize: 14, fontFamily: 'inherit' }} />
          </div>
        </div>

        {/* pitch panel */}
        <aside style={{ display: 'grid', gap: 10 }}>
          <div style={box}>
            <div style={{ ...small, fontWeight: 800, letterSpacing: '.1em', marginBottom: 6 }}>FIND A PITCH</div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') find() }} placeholder="Pitcher name" style={{ flex: 1, minWidth: 0, border: '1px solid #e7e2d8', borderRadius: 6, padding: '6px 9px', fontSize: 14 }} />
              <button type="button" style={btn()} onClick={find}>Search</button>
            </div>
            {hits.map(h => <button key={h.id} type="button" onClick={() => pick(h)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '7px 4px', background: 'none', border: 'none', borderTop: '1px solid #f1eee6', cursor: 'pointer', fontSize: 13.5 }}><b>{h.name}</b> <span style={small}>{h.pos ?? ''} · {h.id}</span></button>)}
            {msg && <p style={{ ...small, color: '#D4533B' }}>{msg}</p>}
            {pitcher && <div style={{ marginTop: 8 }}><b style={{ fontSize: 14 }}>{pitcher.name}</b>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>{games.length === 0 ? <span style={small}>No stored pitches.</span> : games.map(g => <button key={g.game_pk} type="button" style={btn()} onClick={() => openGame(g.game_pk, g.date)}>{g.date.slice(5)}</button>)}</div></div>}
          </div>
          {pitches.length > 0 && (() => {
            const pts = pitches.filter(p => p.plate_x != null && p.plate_z != null)
            if (pts.length === 0) return null
            const top = pts.reduce((a, p) => a + (p.sz_top ?? 3.4), 0) / pts.length, bot = pts.reduce((a, p) => a + (p.sz_bot ?? 1.6), 0) / pts.length, W = 300, H = 300
            const sx = (x: number) => W / 2 + (x / 2.2) * (W / 2), sy = (z: number) => H - 14 - ((z - 0.5) / 4) * (H - 28)
            const kinds = Array.from(new Set(pts.map(p => p.pitch_type as string)))
            return (
              <div style={box}>
                <div style={{ ...small, fontWeight: 800, letterSpacing: '.1em', marginBottom: 6 }}>CLICK A DOT</div>
                <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', background: '#fff' }} role="img" aria-label="Every pitch of the game as it crossed the plate, catcher's view">
                  <rect x={sx(-0.83)} y={sy(top)} width={sx(0.83) - sx(-0.83)} height={sy(bot) - sy(top)} fill="none" stroke="#1A1A1A" strokeWidth="1.5" />
                  {pts.map(p => { const on = sel?.at_bat_number === p.at_bat_number && sel?.pitch_number === p.pitch_number; return <circle key={`${p.at_bat_number}-${p.pitch_number}`} cx={sx(p.plate_x as number)} cy={sy(p.plate_z as number)} r={on ? 8 : 5.5} fill={PITCH_DOT[p.pitch_type as string] ?? '#8a8275'} stroke={on ? '#1A1A1A' : '#fff'} strokeWidth={on ? 2.5 : 1} style={{ cursor: 'pointer' }} onClick={() => setSel(p)}><title>{`${p.pitch_type} ${p.release_speed?.toFixed(1)} mph, ${p.balls}-${p.strikes}`}</title></circle> })}
                </svg>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>{kinds.map(k => <span key={k} style={small}><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 5, background: PITCH_DOT[k] ?? '#8a8275', marginRight: 4 }} />{PITCH_NAMES[k] ?? k}</span>)}</div>
              </div>
            )
          })()}
          {pitches.length > 0 && (
            <div style={{ ...box, maxHeight: 340, overflowY: 'auto' }}>
              {pitches.map(p => {
                const on = sel?.at_bat_number === p.at_bat_number && sel?.pitch_number === p.pitch_number
                return <button key={`${p.at_bat_number}-${p.pitch_number}`} type="button" onClick={() => setSel(p)} style={{ display: 'grid', gridTemplateColumns: '34px 44px minmax(0,1fr)', gap: 6, width: '100%', textAlign: 'left', padding: '6px 4px', background: on ? '#fff3ee' : 'none', border: 'none', borderTop: '1px solid #f1eee6', cursor: 'pointer', fontSize: 12.5 }}>
                  <span style={small}>i{p.inning ?? '–'}</span><b>{p.pitch_type}</b><span>{p.release_speed?.toFixed(1)} mph · {p.balls}-{p.strikes} · <span style={small}>{(p.description ?? '').replace(/_/g, ' ')}</span></span></button>
              })}
            </div>
          )}
          {sel && (
            <div style={box}>
              <div style={{ fontSize: 15, fontWeight: 800 }}>{PITCH_NAMES[sel.pitch_type ?? ''] ?? sel.pitch_type} · {sel.release_speed?.toFixed(1)} mph</div>
              <div style={{ ...small, marginTop: 2 }}>vs {sel.stand === 'L' ? 'LHB' : 'RHB'} · count {sel.balls}-{sel.strikes} · inning {sel.inning}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6, margin: '10px 0' }}>
                {[['Spin', sel.release_spin_rate, ' rpm'], ['Vert. break', sel.ivb, ' in'], ['Horiz. break', sel.hb, ' in'], ['Extension', sel.extension, ' ft'], ['Arm angle', sel.arm_angle, '°']].map(([l, v, u]) => <div key={String(l)} style={{ background: '#f4f1ea', borderRadius: 6, padding: '6px 8px' }}><div style={small}>{l}</div><b style={{ fontVariantNumeric: 'tabular-nums' }}>{v == null ? '—' : `${v}${u}`}</b></div>)}
              </div>
              {zone && (() => {
                const top = zone.sz_top ?? 3.5, bot = zone.sz_bot ?? 1.5, W = 150, H = 170, sx = (x: number) => W / 2 + (x / 2.2) * (W / 2), sy = (z: number) => H - 10 - ((z - 0.5) / 4) * (H - 20)
                return <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 170, display: 'block', margin: '0 auto' }} role="img" aria-label="Where it crossed the plate, catcher's view"><rect x={sx(-0.83)} y={sy(top)} width={sx(0.83) - sx(-0.83)} height={sy(bot) - sy(top)} fill="none" stroke="#1A1A1A" strokeWidth="1.5" /><circle cx={sx(zone.plate_x as number)} cy={sy(zone.plate_z as number)} r="5" fill="#FF5722" /></svg>
              })()}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                <button type="button" style={btn()} onClick={labelFrame} disabled={!clipA}>Label this frame</button>
                {sel.play_id && <><button type="button" style={btn()} onClick={() => loadRemote('A', sel.play_id as string)}>Load into A</button><button type="button" style={btn()} onClick={() => loadRemote('B', sel.play_id as string)}>Load into B</button></>}
                {sel.play_id ? <a href={`https://baseballsavant.mlb.com/sporty-videos?playId=${encodeURIComponent(sel.play_id)}`} target="_blank" rel="noopener noreferrer" style={{ ...btn(), textDecoration: 'none', color: '#FF5722', borderColor: '#FF5722' }}>Watch on Savant ↗</a> : <span style={small}>No clip id stored for this pitch yet.</span>}
              </div>
              <p style={{ ...small, marginTop: 8 }}>Catcher&apos;s view; box is this batter&apos;s zone. “Load into A / B” plays the pitch&apos;s clip from MLB&apos;s own server in this browser so you can draw over it; “Watch on Savant” opens MLB&apos;s page.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
