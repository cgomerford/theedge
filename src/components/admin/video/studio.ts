// src/components/admin/video/studio.ts
//
// Canvas drawing for the recording studio in the local video-analysis workspace: the left-hand data panel (where he throws a pitch, his use of it in each count, this game vs his season), the
// round camera bubble, and a ticker that keeps running when the browser tab is in the background (a plain requestAnimationFrame loop pauses there, which would freeze a recording).
// Everything here only draws what it is handed. Numbers come from stored pitch_events through the pitchContext server action; a missing measure is shown as a dash.
import type { PitchContext } from '@/app/admin/video-analysis/types'

export type PanelView = 'off' | 'location' | 'counts' | 'game' | 'note'
export type CardKind = Exclude<PanelView, 'off'>
export type Note = { title: string; body: string }
export type Brand = { border: boolean; bar: boolean; url: string; cta: string }
// Natural height of each card at its natural width of 520; cards are stacked down the side and shrunk together if they do not fit.
export const NATIVE: Record<CardKind, number> = { location: 440, counts: 590, game: 570, note: 260 }
export const BAR_H = 76
export const INK = '#1A1A1A', ORANGE = '#FF5722', MUTE = '#8a8275', LINE = '#e7e2d8', CREAM = '#FAF8F3'

const rr = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath() }
const font = (fam: string, wt: number, px: number) => `${wt} ${px}px ${fam}`

type Cur = { plate_x: number | null; plate_z: number | null; stand: string | null } | null

/** The left-hand panel, drawn into the box (x, y, w, h) of a 1920x1080 frame. */
export function drawPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, view: PanelView, c: PitchContext | null, pitchTitle: string, cur: Cur, fam: string, note?: Note) {
  if (view === 'off') return
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24; ctx.fillStyle = 'rgba(250,248,243,.97)'; rr(ctx, x, y, w, h, 6); ctx.fill(); ctx.shadowBlur = 0
  ctx.fillStyle = ORANGE; ctx.fillRect(x, y, w, 8)
  const px = x + 28, pw = w - 56
  const head = view === 'note' ? (note?.title || 'Notes') : view === 'location' ? 'Where he throws it' : view === 'counts' ? 'By count' : 'This game vs season'
  ctx.fillStyle = INK; ctx.textBaseline = 'alphabetic'; ctx.font = font(fam, 800, 34); ctx.fillText(head, px, y + 62, pw)
  if (view === 'note') {
    ctx.fillStyle = INK; ctx.font = font(fam, 600, 26)
    let ty = y + 112
    for (const para of (note?.body ?? '').split('\n')) {
      let line = ''
      for (const word of para.split(' ')) { const t = line ? `${line} ${word}` : word; if (ctx.measureText(t).width > pw && line) { ctx.fillText(line, px, ty); ty += 36; line = word } else line = t }
      ctx.fillText(line, px, ty); ty += 36
      if (ty > y + h - 16) break
    }
    ctx.restore(); return
  }
  const sub = !c ? 'Choose a pitch to load its numbers' : view === 'location' ? `${pitchTitle} · ${c.season} through ${c.date.slice(5)}` : view === 'counts' ? `Share of his pitches that were a ${pitchTitle.split(' · ')[0].toLowerCase()} · ${c.season}` : `${pitchTitle} · ${c.season}`
  ctx.fillStyle = MUTE; ctx.font = font(fam, 700, 20); ctx.fillText(sub, px, y + 94, pw)
  if (!c) { ctx.restore(); return }
  if (view === 'location') {
    const S = (pw - 24) / 2, top = y + 130
    ;(['L', 'R'] as const).forEach((side, i) => {
      const bx = px + i * (S + 24), sx = (v: number) => bx + ((v + 2) / 4) * S, sy = (v: number) => top + 34 + S - ((v - 0.5) / 4) * S
      ctx.fillStyle = INK; ctx.font = font(fam, 800, 21); ctx.fillText(`vs ${side === 'L' ? 'left-handed' : 'right-handed'}`, bx, top + 20)
      ctx.fillStyle = '#fff'; ctx.fillRect(bx, top + 34, S, S); ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.strokeRect(bx, top + 34, S, S)
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(sx(-0.83), sy(c.sz.top), sx(0.83) - sx(-0.83), sy(c.sz.bot) - sy(c.sz.top))
      ctx.fillStyle = 'rgba(255,87,34,.5)'
      for (const d of c.loc[side]) { if (d.x < -2 || d.x > 2 || d.z < 0.5 || d.z > 4.5) continue; ctx.beginPath(); ctx.arc(sx(d.x), sy(d.z), 5, 0, Math.PI * 2); ctx.fill() }
      if (cur && cur.stand === side && cur.plate_x != null && cur.plate_z != null) { ctx.beginPath(); ctx.arc(sx(cur.plate_x), sy(cur.plate_z), 11, 0, Math.PI * 2); ctx.lineWidth = 4; ctx.strokeStyle = '#FDE047'; ctx.fillStyle = INK; ctx.fill(); ctx.stroke() }
      ctx.fillStyle = MUTE; ctx.font = font(fam, 700, 18); ctx.fillText(`${c.nHand[side]} pitches`, bx, top + 34 + S + 28)
    })
    ctx.fillStyle = MUTE; ctx.font = font(fam, 600, 17); ctx.fillText('Catcher’s view. Box is the average strike zone. Yellow dot is the pitch on screen.', px, y + h - 22, pw)
  } else if (view === 'counts') {
    const top = y + 130, cw = (pw - 70) / 3, ch = 92
    ctx.font = font(fam, 800, 19); ctx.fillStyle = INK
    for (let s = 0; s < 3; s++) ctx.fillText(`${s} strike${s === 1 ? '' : 's'}`, px + 70 + s * cw + 6, top + 18)
    const max = Math.max(0.05, ...c.counts.map(k => k.pct ?? 0))
    for (const k of c.counts) {
      const cx = px + 70 + k.strikes * cw, cy = top + 30 + k.balls * (ch + 8)
      if (k.strikes === 0) { ctx.fillStyle = INK; ctx.font = font(fam, 800, 19); ctx.fillText(`${k.balls} ball${k.balls === 1 ? '' : 's'}`, px, cy + ch / 2 + 6, 66) }
      const a = k.pct == null ? 0 : 0.12 + 0.88 * (k.pct / max)
      ctx.fillStyle = k.pct == null ? '#f1eee6' : `rgba(255,87,34,${a})`; rr(ctx, cx + 3, cy, cw - 6, ch, 6); ctx.fill()
      ctx.textAlign = 'center'; ctx.fillStyle = k.pct != null && a > 0.6 ? '#fff' : INK
      ctx.font = font(fam, 800, 30); ctx.fillText(k.pct == null ? '—' : `${Math.round(k.pct * 100)}%`, cx + cw / 2, cy + 46)
      ctx.font = font(fam, 700, 16); ctx.fillStyle = k.pct != null && a > 0.6 ? 'rgba(255,255,255,.85)' : MUTE; ctx.fillText(k.pct == null ? 'too few' : `of ${k.n}`, cx + cw / 2, cy + 74); ctx.textAlign = 'left'
    }
    ctx.fillStyle = MUTE; ctx.font = font(fam, 600, 17); ctx.fillText('Share of his pitches in that count that were this pitch. Counts under 20 pitches show a dash.', px, y + h - 22, pw)
  } else {
    const g = c.game; let ty = y + 140
    if (!g) { ctx.fillStyle = MUTE; ctx.font = font(fam, 700, 22); ctx.fillText('No stored pitches of this type in the chosen game.', px, ty, pw) } else {
      ctx.fillStyle = MUTE; ctx.font = font(fam, 800, 17); ctx.fillText('MEASURE', px, ty); ctx.textAlign = 'right'; ctx.fillText('THIS GAME', px + pw - 190, ty); ctx.fillText('SEASON', px + pw - 90, ty); ctx.fillText('CHANGE', px + pw, ty); ctx.textAlign = 'left'
      ty += 14
      for (const r of g.rows) {
        ty += 70; ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, ty - 52); ctx.lineTo(px + pw, ty - 52); ctx.stroke()
        const f = (v: number | null) => (v == null ? '—' : v.toFixed(r.dp)), d = r.game != null && r.season != null ? r.game - r.season : null
        ctx.fillStyle = INK; ctx.font = font(fam, 800, 24); ctx.fillText(r.label, px, ty - 12)
        ctx.textAlign = 'right'; ctx.font = font(fam, 800, 28); ctx.fillText(f(r.game), px + pw - 190, ty - 10); ctx.fillStyle = MUTE; ctx.fillText(f(r.season), px + pw - 90, ty - 10)
        ctx.fillStyle = d == null ? MUTE : Math.abs(d) < Math.pow(10, -r.dp) ? MUTE : ORANGE; ctx.fillText(d == null ? '—' : `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(r.dp)}`, px + pw, ty - 10); ctx.textAlign = 'left'
      }
      ctx.fillStyle = MUTE; ctx.font = font(fam, 600, 17); ctx.fillText(`${g.nGame} pitches this game, ${c.nType} this season to date. A dash means too few to compare.`, px, y + h - 22, pw)
    }
  }
  ctx.restore()
}

/** The round camera bubble: the middle square of the camera frame, cropped to a circle with a white ring. */
export function drawBubble(ctx: CanvasRenderingContext2D, v: HTMLVideoElement, x: number, y: number, d: number) {
  if (!v.videoWidth) return
  const s = Math.min(v.videoWidth, v.videoHeight)
  ctx.save(); ctx.beginPath(); ctx.arc(x + d / 2, y + d / 2, d / 2, 0, Math.PI * 2); ctx.closePath(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 20; ctx.fillStyle = '#000'; ctx.fill(); ctx.shadowBlur = 0; ctx.clip()
  ctx.drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, x, y, d, d); ctx.restore()
  ctx.save(); ctx.beginPath(); ctx.arc(x + d / 2, y + d / 2, d / 2 - 3, 0, Math.PI * 2); ctx.lineWidth = 6; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore()
}

/** Calls fn every ms. Runs on a worker's clock, which the browser does not slow down in a background tab; falls back to setInterval if a worker cannot start. Returns the stop function. */
export function ticker(fn: () => void, ms: number): () => void {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(function(){postMessage(0)},${ms})`], { type: 'text/javascript' }))
    const w = new Worker(url)
    w.onmessage = () => fn()
    return () => { w.terminate(); URL.revokeObjectURL(url) }
  } catch {
    const id = window.setInterval(fn, ms)
    return () => window.clearInterval(id)
  }
}

/** Stacks the chosen cards down one side of the frame (left or right). They keep their natural proportions and shrink together when they do not fit in maxH. */
export function drawCards(ctx: CanvasRenderingContext2D, W: number, y: number, width: number, maxH: number, side: 'left' | 'right', kinds: CardKind[], c: PitchContext | null, pitchTitle: string, cur: Cur, fam: string, note: Note) {
  if (kinds.length === 0) return
  const gap = 16, s0 = width / 520, total = kinds.reduce((a, k) => a + NATIVE[k] * s0, 0) + gap * (kinds.length - 1)
  const s = s0 * Math.min(1, maxH / total), x = side === 'left' ? 24 : W - 24 - 520 * s
  let cy = y
  for (const k of kinds) { ctx.save(); ctx.translate(x, cy); ctx.scale(s, s); drawPanel(ctx, 0, 0, 520, NATIVE[k], k, c, pitchTitle, cur, fam, note); ctx.restore(); cy += NATIVE[k] * s + gap }
}

/** The x9Lab frame: an orange border and a bottom bar with the mark, the address and the call to action, so a viewer knows where to go. */
export function drawBrand(ctx: CanvasRenderingContext2D, W: number, H: number, b: Brand, mark: HTMLImageElement | null, fam: string) {
  if (b.bar) {
    ctx.save(); ctx.fillStyle = CREAM; ctx.fillRect(0, H - BAR_H, W, BAR_H); ctx.fillStyle = ORANGE; ctx.fillRect(0, H - BAR_H, W, 5)
    let x = 36
    if (mark && mark.naturalWidth) { const mh = BAR_H - 28, mw = mh * (mark.naturalWidth / mark.naturalHeight); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(mark, x, H - BAR_H + 16, mw, mh); ctx.globalCompositeOperation = 'source-over'; x += mw + 16 }
    ctx.textBaseline = 'middle'; ctx.fillStyle = INK; ctx.font = font(fam, 800, 34); ctx.fillText(b.url, x, H - BAR_H / 2 + 3)
    if (b.cta) { ctx.font = font(fam, 800, 28); const tw = ctx.measureText(b.cta).width + 56, bx = W - 36 - tw; ctx.fillStyle = ORANGE; rr(ctx, bx, H - BAR_H + 14, tw, BAR_H - 28, 6); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(b.cta, bx + tw / 2, H - BAR_H / 2 + 3); ctx.textAlign = 'left' }
    ctx.restore()
  }
  if (b.border) { ctx.save(); ctx.strokeStyle = ORANGE; ctx.lineWidth = 12; ctx.strokeRect(6, 6, W - 12, H - 12); ctx.restore() }
}
