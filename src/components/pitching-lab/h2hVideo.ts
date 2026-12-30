// src/components/pitching-lab/h2hVideo.ts
//
// The H2H story as a vertical MP4 for posting (George, 2026-12-23). The same cards as the full-screen story (h2hStoryData), drawn on a
// canvas at 1080 wide, encoded frame by frame in the browser and wrapped as a standard MP4. Browser only.

import { C_HEX as C } from '@/components/team/ui'
import { espnHeadshotUrl } from '@/lib/espn-headshot'
import { teamLogoUrl } from '@/lib/mlb'
import { loadFFmpegInstance } from '@/lib/video-export'
import { BEAD, lineOf, type Bead, type H2HOpp } from './h2hShared'
import { MID, R0, S, SPAN, buildSlides, club, clubsOf, initials, rings, yearOf, type Slide } from './h2hStoryData'

export type VideoShape = '4:5' | '9:16'
type Opts = { opps: H2HOpp[]; subjectId: number; subjectName: string; role: 'pitcher' | 'batter'; shape: VideoShape; onProgress: (done: number) => void }

// a canvas cannot read CSS variables: put the hex written after each name in its place. color-mix() itself is fine on a canvas.
const solid = (colour: string) => colour.replace(/var\(--[\w-]+,\s*(#[0-9A-Fa-f]{3,8})\)/g, '$1')

const W = 1080, FPS = 30
const SECONDS = { first: 2.2, season: 2.2, other: 2.8, end: 1.8 }
const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2)
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const pop = (t: number, at: number) => { const p = clamp((t - at) / 0.3); return p === 0 ? 0 : 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2 }

const load = (src: string) => new Promise<HTMLImageElement | null>(done => {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => done(img)
  img.onerror = () => done(null) // no photo: the initials stay
  img.src = src
})

export async function downloadStoryVideo({ opps, subjectId, subjectName, role, shape, onProgress }: Opts): Promise<void> {
  const H = shape === '4:5' ? 1350 : 1920
  const opp = role === 'pitcher' ? 'Hitter' : 'Pitcher'
  const years = [...new Set(opps.flatMap(o => o.games.map(yearOf)))].sort((a, b) => a - b)
  const slides = buildSlides(opps, years, opp), clubs = clubsOf(opps)

  const family = getComputedStyle(document.body).fontFamily
  await Promise.all([600, 700, 800].map(w => document.fonts.load(`${w} 40px ${family}`)))
  const people = [...new Set([subjectId, ...slides.flatMap(s => [s.person?.id, ...s.orbit.map(o => o.face?.id)])])].filter((v): v is number => v != null)
  const photos = new Map(await Promise.all(people.map(async id => { const u = espnHeadshotUrl(id); return [id, u ? await load(u) : null] as const })))
  // drawn once each: redrawing a vector logo on every frame is slow
  const logos = new Map(await Promise.all(clubs.map(async c => {
    const img = await load(teamLogoUrl(c.id))
    if (!img) return [c.id, null] as const
    const ratio = (img.naturalWidth || 1) / (img.naturalHeight || 1), flat = document.createElement('canvas')
    flat.width = ratio >= 1 ? 256 : Math.round(256 * ratio); flat.height = ratio >= 1 ? Math.round(256 / ratio) : 256
    flat.getContext('2d')!.drawImage(img, 0, 0, flat.width, flat.height)
    return [c.id, flat] as const
  })))

  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const g = canvas.getContext('2d')!

  const text = (s: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = 'left', max?: number) => {
    let px = size
    g.font = `${weight} ${px}px ${family}`
    while (max && g.measureText(s).width > max && px > 12) { px -= 2; g.font = `${weight} ${px}px ${family}` }
    g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y)
  }
  const circle = (x: number, y: number, r: number, fill?: string, stroke?: string, width = 1) => {
    g.beginPath(); g.arc(x, y, Math.max(0, r), 0, Math.PI * 2)
    if (fill) { g.fillStyle = fill; g.fill() }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke() }
  }
  const box = (x: number, y: number, w: number, h: number, fill: string) => { g.beginPath(); g.roundRect(x, y, w, h, 12); g.fillStyle = fill; g.fill() }
  const logo = (id: number, x: number, y: number, size: number) => {
    const img = logos.get(id)
    if (!img) return
    const ratio = img.width / img.height, w = ratio >= 1 ? size : size * ratio, h = ratio >= 1 ? size / ratio : size
    g.drawImage(img, x - w / 2, y - h / 2, w, h)
  }
  const face = (id: number, name: string, x: number, y: number, r: number) => {
    circle(x, y, r, C.card)
    const img = photos.get(id)
    if (img) {
      g.save(); g.beginPath(); g.arc(x, y, Math.max(0, r - 2), 0, Math.PI * 2); g.clip()
      g.drawImage(img, x - r * 1.35, y - r, r * 2.7, r * 2); g.restore()
    } else text(initials(name), x, y + r * 0.22, r * 0.6, 800, C.ink, 'center')
    circle(x, y, r, undefined, C.orange, 3)
  }
  const dots = (beads: Bead[], x: number, y: number, inner: number, t: number, from: number) => {
    const { at } = rings(beads.length, inner)
    beads.forEach((b, k) => { const p = pop(t, from + (k / Math.max(1, beads.length)) * 0.4); if (p > 0) circle(x + at[k].x, y + at[k].y, 3.6 * p, solid(BEAD[b].color), C.card, 1) })
  }

  // the map, in the same coordinates as the on-screen story
  const slot = (2 * Math.PI) / Math.max(1, clubs.length)
  const gap = years.length > 1 ? Math.min(40, SPAN / (years.length - 1)) : 0
  const ringAt = (y: number) => (years.length > 1 ? R0 + years.indexOf(y) * gap : R0 + SPAN / 2)
  const point = (ci: number, r: number) => { const a = -Math.PI / 2 + slot / 2 + ci * slot; return { x: MID + r * Math.cos(a), y: MID + r * Math.sin(a) } }
  const most = Math.max(1, ...clubs.flatMap(c => years.map(y => lineOf(c.gs.filter(x => yearOf(x) === y)).pa)))
  const focusOf = (s: Slide) => { const i = clubs.findIndex(c => c.id === s.club); return i >= 0 ? point(i, R0 + SPAN * 0.66) : null }
  const camOf = (s: Slide) => { const f = focusOf(s); return f ? { z: 2.3, x: f.x, y: f.y } : { z: 1, x: MID, y: MID } }

  const burst = (s: Slide, x: number, y: number, t: number) => {
    const node = 19, centre = rings(s.beads.length, 30).edge
    const foot = Math.max(node, ...s.orbit.map(o => rings(o.beads.length, node).edge))
    const reach = Math.max(centre + foot + (s.orbit.some(o => o.face) ? 38 : 14), (s.orbit.length * (2 * foot + 8)) / (2 * Math.PI))
    if (s.orbit.length) { g.globalAlpha = 0.92 * clamp((t - 0.35) / 0.3); circle(x, y, reach + foot + 14, C.cream); g.globalAlpha = 1 }
    s.orbit.forEach((o, k) => {
      const a = -Math.PI / 2 + Math.PI / s.orbit.length + (k / s.orbit.length) * Math.PI * 2
      const at = 0.45 + k * 0.06, grow = clamp((t - at) / 0.3), p = pop(t, at)
      const ox = x + reach * Math.cos(a), oy = y + reach * Math.sin(a), edge = rings(o.beads.length, node).edge
      if (grow > 0) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + (ox - x) * grow, y + (oy - y) * grow); g.strokeStyle = C.orange; g.lineWidth = 2; g.stroke() }
      if (p <= 0) return
      circle(ox, oy, (edge + 1) * p, C.cream)
      if (o.face) face(o.face.id, o.face.name, ox, oy, node * p)
      else { circle(ox, oy, node * p, C.card, C.orange, 2.5); text(o.top, ox, oy, 10.5, 800, C.ink, 'center'); text(o.sub, ox, oy + 9, 7, 700, C.mute, 'center') }
      dots(o.beads, ox, oy, node, t, at + 0.15)
      if (o.face) { g.lineWidth = 3; g.strokeStyle = C.cream; g.font = `800 8.5px ${family}`; g.textAlign = 'center'; g.strokeText(`${o.top} · ${o.sub}`, ox, oy + edge + 10); text(`${o.top} · ${o.sub}`, ox, oy + edge + 10, 8.5, 800, C.ink, 'center') }
    })
    dots(s.beads, x, y, 30, t, 0.4)
    if (s.hub && s.club != null && pop(t, 0.35) > 0) { circle(x, y, 32 * pop(t, 0.35), C.card, C.orange, 3); logo(s.club, x, y, 40 * pop(t, 0.35)) }
  }

  const map = (i: number, t: number, top: number, height: number) => {
    const s = slides[i], to = camOf(s), from = i ? camOf(slides[i - 1]) : to
    const p = ease(clamp(t / 0.6))
    // between two clubs the camera pulls back a little on the way, so the eye keeps its place
    const dip = i && from.z > 1 && to.z > 1 ? Math.sin(Math.PI * clamp(t / 0.6)) * 0.9 : 0
    const z = from.z + (to.z - from.z) * p - dip, cx = from.x + (to.x - from.x) * p, cy = from.y + (to.y - from.y) * p
    const k = Math.min(W, height) / S
    g.save()
    g.beginPath(); g.rect(0, top, W, height); g.clip()
    g.translate(W / 2, top + height / 2); g.scale(k * z, k * z); g.translate(-cx, -cy)
    for (const y of years) { g.setLineDash(s.year === y ? [] : [2, 5]); circle(MID, MID, ringAt(y), undefined, s.year === y ? C.orange : C.lineStrong, s.year === y ? 2.5 : 1) }
    g.setLineDash([])
    clubs.forEach((c, ci) => {
      const team = club(c.id)!, a = point(ci, 62), b = point(ci, R0 + SPAN + 14), l = point(ci, R0 + SPAN + 34), on = s.club == null || s.club === c.id
      g.globalAlpha = on ? 1 : 0.28
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.strokeStyle = team.primary_color; g.lineWidth = s.club === c.id ? 4 : 2
      g.globalAlpha = (on ? 1 : 0.28) * (s.club === c.id ? 0.9 : 0.3); g.stroke(); g.globalAlpha = on ? 1 : 0.28
      for (const y of years) {
        const n = lineOf(c.gs.filter(x => yearOf(x) === y)).pa
        if (!n) continue
        const q = point(ci, ringAt(y)), lit = s.year == null || s.year === y
        g.globalAlpha = (on ? 1 : 0.28) * (lit ? 1 : 0.35)
        circle(q.x, q.y, 4 + 7 * Math.sqrt(n / most), lit ? C.orange : C.stone, C.card, 2)
      }
      g.globalAlpha = on ? 1 : 0.28
      logo(c.id, l.x, l.y, 28)
      g.globalAlpha = 1
    })
    face(subjectId, subjectName, MID, MID, 52)
    const f = focusOf(s)
    if (f) { burst(s, f.x, f.y, t); if (s.person && !s.hub && pop(t, 0.4) > 0) face(s.person.id, s.person.name, f.x, f.y, 30 * pop(t, 0.4)) }
    g.restore()
  }

  // 9:16 is shown under X's own buttons at top and bottom, so its content keeps clear of both
  const pad = 56, head = shape === '4:5' ? 0 : 130, foot = shape === '4:5' ? 0 : 150
  const frame = (i: number, t: number, closing: boolean) => {
    const s = slides[i]
    g.fillStyle = C.cream; g.fillRect(0, 0, W, H)
    g.globalAlpha = 1
    // progress
    const bw = (W - 2 * pad - (slides.length - 1) * 6) / slides.length
    for (let k = 0; k < slides.length; k++) box(pad + k * (bw + 6), head + 24, bw, 8, k <= i ? C.orange : C.lineStrong)
    face(subjectId, subjectName, pad + 34, head + 90, 34)
    text(subjectName, pad + 84, head + 88, 34, 800, C.ink, 'left', 620)
    text(`${opp}s faced, ${years[0]} to ${years.at(-1)}`, pad + 84, head + 118, 22, 600, C.mute)
    text('x9lab.com', W - pad, head + 100, 30, 800, C.orange, 'right')

    const panelH = 424, panelY = H - foot - panelH - 36
    map(i, t, head + 310, panelY - head - 318)

    const rise = 1 - ease(clamp(t / 0.35))
    g.globalAlpha = 1 - rise
    const y0 = head + 180 + rise * 24
    text(s.kicker.toUpperCase(), pad, y0, 30, 800, C.orangeText)
    text(s.big, pad - 4, y0 + 112, 118, 800, C.ink)
    const bigW = (g.font = `800 118px ${family}`, g.measureText(s.big).width)
    const [lead, rest] = s.unit.split(', ')
    text(rest ? `${lead},` : lead, pad + bigW + 22, y0 + 70, 32, 700, C.ink, 'left', W - 2 * pad - bigW - 24)
    if (rest) text(rest, pad + bigW + 22, y0 + 108, 32, 700, C.ink)

    // what the card names: the club, then the player
    box(pad - 16, panelY, W - 2 * pad + 32, panelH, C.card)
    let y = panelY + 22
    const row = (icon: () => void, label: string, name: string, line: string) => {
      icon()
      text(label, pad + 116, y + 22, 22, 600, C.mute)
      text(name, pad + 116, y + 60, 38, 800, C.ink, 'left', W - 2 * pad - 130)
      text(line, pad + 116, y + 92, 24, 600, C.body, 'left', W - 2 * pad - 130)
      y += 116
    }
    if (s.most) row(() => logo(s.most!.club, pad + 50, y + 54, 84), s.most.label, club(s.most.club)!.short, `${s.most.pa} of the ${s.most.of} plate appearances`)
    if (s.person) row(() => face(s.person!.id, s.person!.name, pad + 50, y + 54, 48), s.personLabel ?? `Most faced ${opp.toLowerCase()}`, s.person.name, s.person.line)
    // what the colours of the small dots mean, on the cards that draw them
    const used = [...new Set([...s.beads, ...s.orbit.flatMap(o => o.beads)])]
    if (used.length) {
      let x = pad
      text('Each small dot is one PA:', x, panelY + panelH - 124, 19, 600, C.mute)
      x += g.measureText('Each small dot is one PA:').width + 12
      for (const b of used) {
        const label = b === 'X' ? 'Other' : BEAD[b].label
        circle(x + 7, panelY + panelH - 130, 7, solid(BEAD[b].color))
        text(label, x + 19, panelY + panelH - 124, 19, 600, C.body)
        x += g.measureText(label).width + 33
      }
    }
    const cell = (W - 2 * pad - 3 * 10) / 4, cy = panelY + panelH - 108
    s.stats.forEach(([k, v], n) => { const x = pad + n * (cell + 10); box(x, cy, cell, 94, C.sand); text(k, x + 14, cy + 30, 20, 600, C.mute, 'left', cell - 24); text(v, x + 14, cy + 74, 38, 800, C.ink) })
    // cards that name nothing have room for the explanation instead
    if (!s.most && !s.person) { text(i === 0 ? `Each spoke is a club, each ring a season.` : s.orbitNote, pad, panelY + 90, 30, 700, C.ink, 'left', W - 2 * pad); if (i === 0) text('A bigger dot means more plate appearances.', pad, panelY + 136, 26, 600, C.mute) }
    g.globalAlpha = 1
    text(`Regular season, Statcast data${years[0] === 2015 ? ' (begins 2015)' : ''}. PA = plate appearances. Photos show current clubs.`, W / 2, H - foot - 12, 19, 600, C.faint, 'center')

    if (closing) {
      g.globalAlpha = clamp(t / 0.35); g.fillStyle = C.orange; g.fillRect(0, 0, W, H)
      face(subjectId, subjectName, W / 2, H / 2 - 190, 110)
      text(subjectName, W / 2, H / 2 + 10, 64, 800, C.card, 'center', W - 2 * pad)
      text('See every matchup', W / 2, H / 2 + 80, 36, 700, C.card, 'center')
      text('x9lab.com', W / 2, H / 2 + 200, 84, 800, C.card, 'center')
      g.globalAlpha = 1
    }
  }

  const parts = [
    ...slides.map((s, i) => ({ i, closing: false, len: i === 0 ? SECONDS.first : s.year != null ? SECONDS.season : SECONDS.other })),
    { i: slides.length - 1, closing: true, len: SECONDS.end },
  ]
  const total = parts.reduce((a, p) => a + p.len, 0)

  // Every frame is drawn and encoded in turn, so a slow machine takes longer but never drops one. (Recording the canvas live did.)
  if (typeof VideoEncoder === 'undefined') throw new Error('This browser cannot encode video')
  const config: VideoEncoderConfig = { codec: 'avc1.640028', width: W, height: H, framerate: FPS, bitrate: 8_000_000, avc: { format: 'annexb' } }
  if (!(await VideoEncoder.isConfigSupported(config)).supported) throw new Error('This browser cannot encode H.264')
  const chunks: Uint8Array[] = []
  let failed: Error | null = null
  const encoder = new VideoEncoder({ output: chunk => { const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b); chunks.push(b) }, error: e => { failed = e } })
  encoder.configure(config)
  const count = Math.round(total * FPS)
  for (let n = 0; n < count; n++) {
    let t = n / FPS
    for (const p of parts) { if (t < p.len) { frame(p.i, t, p.closing); break } t -= p.len }
    const shot = new VideoFrame(canvas, { timestamp: Math.round((n * 1e6) / FPS), duration: Math.round(1e6 / FPS) })
    encoder.encode(shot, { keyFrame: n % (2 * FPS) === 0 })
    shot.close()
    // let the encoder keep up and the page stay responsive
    while (encoder.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 4))
    if (n % 6 === 0) { onProgress((n / count) * 0.92); await new Promise(r => setTimeout(r, 0)) }
    if (failed) throw failed
  }
  await encoder.flush()
  encoder.close()

  // wrap the H.264 stream in an MP4 (no re-encoding)
  onProgress(0.94)
  const { ffmpeg } = await loadFFmpegInstance()
  await ffmpeg.writeFile('in.h264', new Uint8Array(await new Blob(chunks as BlobPart[]).arrayBuffer()))
  const code = await ffmpeg.exec(['-framerate', String(FPS), '-i', 'in.h264', '-c', 'copy', '-movflags', '+faststart', 'out.mp4'])
  if (code !== 0) throw new Error(`ffmpeg exited with ${code}`)
  const out = await ffmpeg.readFile('out.mp4') as Uint8Array
  await ffmpeg.deleteFile('in.h264'); await ffmpeg.deleteFile('out.mp4')

  const url = URL.createObjectURL(new Blob([new Uint8Array(out)], { type: 'video/mp4' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${subjectName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-h2h-${shape.replace(':', 'x')}.mp4`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  onProgress(1)
}
