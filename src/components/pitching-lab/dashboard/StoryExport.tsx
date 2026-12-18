'use client'

// src/components/pitching-lab/dashboard/StoryExport.tsx
//
// Pro only: the Pitching Lab Overview as one 1080 x 1920 story picture (approved mockup: mockups/pitching-lab-story-export.html, 2026-12-08,
// George: "a little more colour to engage people"). Loaded on demand, and only after /api/me/pro-status says the viewer is Pro.
// Every number comes from what the Overview already shows (the same log summary, league shapes and grades), so the picture can never
// disagree with the page. Captured with html-to-image at 1x of a 1080 x 1920 node; the font is the page's own Red Hat (CSS variable).
// Headshot and club logo come from MLB's image hosts, which send Access-Control-Allow-Origin: * (checked 2026-12-08).

import { useEffect, useRef, useState } from 'react'
import { toBlob } from 'html-to-image'
import { C, SANS, percentileBand, headshot, teamLogo } from '@/components/team/ui'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { rolling, scoutGrade, gradeToPct, THIN_PITCHES, type LeagueShape, type LogSummary } from '@/lib/pitching-lab/dashboard'
import type { PitcherKpis } from '@/lib/pitching-lab/kpis'   // type only
import { KPI_META } from './LeagueRank'

export type StorySubject = { id: number; name: string; age: number | null; teamId: number | null; teamName: string | null; teamColor: string | null; teamText: string | null }

export const W = 1080, H = 1920
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const pct0 = (x: number) => `${Math.round(x * 100)}%`

export default function StoryExport({ isPro, L, kpis, pool, season, sel, subject }: {
  isPro: boolean; L: LogSummary; kpis: PitcherKpis; pool: LeagueShape['hands']['R'] | null; season: number; sel: string | null; subject: StorySubject
}) {
  const node = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const file = `${slug(subject.name)}-${season}-pitching-lab.png`

  // Lazy-mount the 1080x1920 off-screen story only when the user clicks Export,
  // avoiding unnecessary SVG rendering and image fetches on initial page load.
  useEffect(() => {
    if (!busy || !isPro) return
    let live = true
    const run = async () => {
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
      if (!live || !node.current) { if (live) setBusy(false); return }
      const ok = await captureStory(node.current, file, `${subject.name} · Pitching Lab`)
      if (live) {
        if (!ok) setErr('Could not make the picture. Try again.')
        setBusy(false)
      }
    }
    void run()
    return () => { live = false }
  }, [busy, isPro, file, subject.name])

  if (!isPro) return null

  function make() {
    if (busy) return
    setErr('')
    setBusy(true)
  }

  return (
    <div>
      <button className="pd-chip" style={{ width: '100%', background: C.orange, borderColor: C.orange, color: C.card }} onClick={make} disabled={busy} aria-busy={busy}>
        {busy ? 'Making your story…' : 'Export story (9:16)'}
      </button>
      {err && <p className="pd-tip" style={{ color: C.badText }}>{err}</p>}
      {busy && (
        <div aria-hidden style={{ position: 'fixed', left: -20000, top: 0, pointerEvents: 'none' }}>
          <div ref={node}><Story L={L} kpis={kpis} pool={pool} season={season} sel={sel} subject={subject} /></div>
        </div>
      )}
    </div>
  )
}


/** Fit the body above the footer, capture the 1080 x 1920 node, then share (phones) or download (desktop). Shared by every lab story card. */
export async function captureStory(el: HTMLElement, file: string, title: string): Promise<boolean> {
  try {
    // Fit: if this pitcher's panels run taller than the space above the footer (a long arsenal, a long name), shrink the
    // body evenly so nothing spills into the footer. Measured on the real off-screen node, every time.
    const body = el.querySelector<HTMLElement>('[data-story-body]'), inner = el.querySelector<HTMLElement>('[data-story-fit]')
    if (body && inner) {
      inner.style.transform = ''; inner.style.width = ''
      const cs = getComputedStyle(body), avail = body.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 2, need = inner.scrollHeight
      if (need > avail) { const f = avail / need; inner.style.transformOrigin = 'top left'; inner.style.transform = `scale(${f})`; inner.style.width = `${100 / f}%` }
    }
    const blob = await toBlob(el, { width: W, height: H, pixelRatio: 1, backgroundColor: C.cream, cacheBust: true })
    if (!blob) throw new Error('empty picture')
    const f = new File([blob], file, { type: 'image/png' })
    // Phones: the share sheet (save to photos, post to a story). Desktop: a download.
    if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [f] }) && /Mobi|Android/i.test(navigator.userAgent)) {
      await navigator.share({ files: [f], title }).catch(() => {})
    } else {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = file; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    }
    return true
  } catch (e) {
    console.error('[captureStory] capture failed:', e instanceof Error ? e.message : e)
    return false
  }
}

/* ------------------------------------------------------------------ the 1080 x 1920 picture */
function Story({ L, kpis, pool, season, sel, subject: s }: { L: LogSummary; kpis: PitcherKpis; pool: LeagueShape['hands']['R'] | null; season: number; sel: string | null; subject: StorySubject }) {
  const grades = KPI_META.map(m => {
    const v = kpis.values[m.key]
    const g = v.share != null ? scoutGrade(v.share) : null
    return { ...m, value: v.value, pct: v.pct, rank: v.share != null ? v.of - v.beats : null, of: v.of, g }
  }).filter(x => x.g && x.value != null)
  const best = [...grades].sort((a, b) => b.g!.grade - a.g!.grade || (b.pct ?? 0) - (a.pct ?? 0))[0]
  const worst = [...grades].sort((a, b) => a.g!.grade - b.g!.grade || (a.pct ?? 0) - (b.pct ?? 0))[0]
  // "How he wins" only for an above-average grade, "Where he's vulnerable" only for a below-average one: nothing is labelled a strength that is not.
  const callouts = [
    ...(best && best.g!.grade >= 55 ? [{ h: 'How he wins', x: best, tone: percentileBand(best.pct ?? 50) }] : []),
    ...(worst && worst.g!.grade <= 45 && worst.key !== best?.key ? [{ h: 'Where he’s vulnerable', x: worst, tone: percentileBand(worst.pct ?? 50) }] : []),
  ]
  const shownTypes = L.types.filter(t => t.n >= 30)
  const card: React.CSSProperties = { background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: '14px 22px', position: 'relative' }
  const title = (n: string, t: string, sub?: string) => (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <span style={{ fontSize: 22, fontWeight: 800, color: C.orange }}>{n}</span>
        <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.01em', color: C.ink }}>{t}</span>
      </div>
      {sub && <div style={{ fontSize: 17, color: C.mute, marginTop: 2, lineHeight: 1.35 }}>{sub}</div>}
    </div>
  )
  return (
    <div style={{ width: W, height: H, background: C.cream, fontFamily: SANS, color: C.ink, fontVariantNumeric: 'tabular-nums', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <StoryHero s={s} kicker={`x9Lab · Pitching Lab · ${season} MLB`} throws={L.throws}
        stats={[['Innings', kpis.ip?.toFixed(1)], ['Batters', kpis.bf?.toLocaleString()], ['ERA', kpis.era?.toFixed(2)], ['Pitches tracked', L.pitches.toLocaleString()]]} />
      <StoryMix L={L} />

      <div data-story-body style={{ padding: '16px 44px 16px', flex: 1, minHeight: 0, overflow: 'hidden' }}>
      <div data-story-fit style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* How he wins / where he's vulnerable: his best and lowest grade */}
        {callouts.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${callouts.length}, 1fr)`, gap: 14 }}>
            {callouts.map(({ h, x, tone }) => (
              <div key={h} style={{ background: tone.bg, border: `3px solid ${tone.bar}`, borderRadius: 6, padding: '10px 18px' }}>
                <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: tone.fg }}>{h}</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: C.ink }}>{x.label} <span style={{ color: tone.fg }}>{x.g!.grade}</span></div>
                <div style={{ fontSize: 18, color: C.body }}>{x.fmt(x.value!)} · {x.rank != null ? `${ord(x.rank)} of ${x.of}` : ''}</div>
              </div>
            ))}
          </div>
        )}

        <div style={card}>
          {title('01', 'How he grades', `20–80 scale among the ${kpis.poolN} pitchers with 50+ innings. 50 = average, 60 ≈ top 16%, 70 ≈ top 2%.`)}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            {grades.map(x => {
              const t = percentileBand(x.pct ?? 50), stone = t.bar === C.stone
              return (
                <div key={x.key} style={{ position: 'relative', overflow: 'hidden', background: t.bg, border: `3px solid ${t.bar}`, borderRadius: 6, padding: '12px 8px 10px', textAlign: 'center' }}>
                  <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.mute }}>{x.label}</div>
                  <div style={{ fontSize: 52, fontWeight: 800, lineHeight: 1.05, color: stone ? C.ink : t.fg }}>{x.g!.grade}</div>
                  <div style={{ fontSize: 19, fontWeight: 800, color: stone ? C.ink : t.fg }}>{x.g!.word}</div>
                  <div style={{ fontSize: 17, color: C.faint, marginTop: 2 }}>{x.fmt(x.value!)} · {x.pct != null ? `${ord(x.pct)} pct` : '–'}</div>
                  <div style={{ display: 'flex', gap: 3, margin: '8px 6px 0' }}>
                    {Array.from({ length: 13 }, (_, i) => 20 + i * 5).map(g => (
                      <i key={g} style={{ flex: 1, height: 10, borderRadius: 2, background: percentileBand(gradeToPct(g)).bar, outline: g === x.g!.grade ? `3px solid ${C.ink}` : 'none', outlineOffset: 1 }} />
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', margin: '3px 6px 0', fontSize: 12, fontWeight: 700, color: C.faint }}><span>20</span><span>50</span><span>80</span></div>
                </div>
              )
            })}
          </div>
        </div>

        <div style={card}>
          {title('02', 'How his pitches move', `Each faint dot is one pitch; the ring is his average. Shaded: where ${L.throws === 'R' ? 'right' : 'left'}-handers’ pitches of that type usually fall.`)}
          <div style={{ display: 'grid', gridTemplateColumns: '480px 1fr', gap: 20, alignItems: 'start' }}>
            <StoryMovement L={L} pool={pool} sel={sel} />
            <div>
              {shownTypes.map((t, i) => (
                <div key={t.code} style={{ display: 'grid', gridTemplateColumns: '40px 1fr auto', gap: 12, alignItems: 'center', padding: '7px 0', borderTop: i ? `1px solid ${C.line}` : 'none', opacity: (sel && sel !== t.code) || t.n < THIN_PITCHES ? 0.5 : 1 }}>
                  <span style={{ width: 40, height: 40, borderRadius: 20, boxSizing: 'border-box', border: `3.5px ${t.n < THIN_PITCHES ? 'dashed' : 'solid'} ${pitchColor(t.code)}`, background: C.card, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 800, color: C.ink }}>{t.code}</span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 22, fontWeight: 800 }}>{t.name}</div>
                    <div style={{ fontSize: 17, color: C.mute }}>{pct0(t.usage)} · {t.velo ?? '–'} mph{t.n < THIN_PITCHES ? ` · n ${t.n}` : ''}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 22, fontWeight: 800 }}>{t.whiff == null ? '–' : pct0(t.whiff)}</div>
                    <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: '.08em', color: C.faint, textTransform: 'uppercase' }}>whiff</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <StoryVelo L={L} card={card} title={title} />
      </div>
      </div>

      <StoryFooter label="Pitching Lab" note={<>Baseball Savant ({L.pitches.toLocaleString()} tracked pitches) and the MLB Stats API, {season} season{L.veloGames.length ? ` through ${fmtDate(L.veloGames[L.veloGames.length - 1].date)}` : ''}. Grades rank him among his peers; they are not a scout’s opinion.</>} />
    </div>
  )
}

/** Club-coloured hero shared by the lab story cards: headshot, name, hand / age / club, logo and a row of four numbers. */
export function StoryHero({ s, kicker, throws, stats }: { s: StorySubject; kicker: string; throws: 'L' | 'R'; stats: [string, string | undefined][] }) {
  const bg = s.teamColor ?? C.ink, fg = s.teamText ?? C.card
  return (
    <>
      {/* Club-coloured hero, as on every team and player page */}
      <div style={{ background: bg, color: fg, padding: '30px 44px 18px', position: 'relative' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 12, background: C.orange }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- captured by html-to-image, which needs a plain img */}
          <img src={headshot(s.id, 240)} crossOrigin="anonymous" alt="" width={136} height={136} style={{ width: 136, height: 136, borderRadius: 6, objectFit: 'cover', background: C.sand, border: `3px solid ${fg}` }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', opacity: 0.85 }}>{kicker}</div>
            <div style={{ fontSize: s.name.length > 18 ? 70 : 84, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1, margin: '8px 0 10px' }}>{s.name}</div>
            <div style={{ fontSize: 24, fontWeight: 600, opacity: 0.9 }}>{throws}HP{s.age ? ` · Age ${s.age}` : ''}{s.teamName ? ` · ${s.teamName}` : ''}</div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- captured by html-to-image */}
          {s.teamId && <span style={{ background: C.card, borderRadius: 6, padding: 12, display: 'flex' }}><img src={teamLogo(s.teamId)} crossOrigin="anonymous" alt="" width={96} height={96} style={{ width: 96, height: 96, objectFit: 'contain' }} /></span>}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginTop: 18 }}>
          {stats.map(([l, v]) => (
            <div key={l} style={{ borderTop: `2px solid ${fg}`, paddingTop: 8, opacity: 0.95 }}>
              <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', opacity: 0.8 }}>{l}</div>
              <div style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.1 }}>{v ?? '–'}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

/** His pitch mix, edge to edge: each segment is one pitch's share, named underneath when there is room. */
export function StoryMix({ L }: { L: LogSummary }) {
  return (
    <>
      {/* His pitch mix, edge to edge: each segment is one pitch's share, named underneath when there is room */}
      <div style={{ background: C.card, padding: '12px 44px 10px', borderBottom: `1px solid ${C.line}` }}>
        <div style={{ fontSize: 15, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>His pitch mix</div>
        <div style={{ display: 'flex', gap: 3 }}>
          {L.types.map(t => (
            <div key={t.code} style={{ flexGrow: t.usage, flexBasis: 0, minWidth: 0 }}>
              <div style={{ height: 16, borderRadius: 3, background: pitchColor(t.code) }} />
              {t.usage >= 0.06 && <div style={{ fontSize: t.usage >= 0.12 ? 17 : 14, fontWeight: 800, color: C.ink, marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden' }}>{t.usage >= 0.12 ? t.name : t.code} <span style={{ fontWeight: 600, color: C.mute }}>{pct0(t.usage)}</span></div>}
            </div>
          ))}
        </div>
      </div>

    </>
  )
}

export function StoryFooter({ label, note }: { label: string; note: React.ReactNode }) {
  return (
      <div style={{ background: C.orangeTint, borderTop: `4px solid ${C.orange}`, padding: '16px 44px 20px', display: 'flex', justifyContent: 'space-between', flexShrink: 0, alignItems: 'flex-end', gap: 24 }}>
        <div>
          <div style={{ fontSize: 36, fontWeight: 800 }}>x9<span style={{ color: C.orange }}>Lab</span></div>
          <div style={{ fontSize: 18, color: C.orangeText, fontWeight: 700 }}>xlab9.com · {label}</div>
        </div>
        <div style={{ fontSize: 15, color: C.body, lineHeight: 1.45, textAlign: 'right', maxWidth: 640 }}>
          {note}
        </div>
      </div>
  )
}

export function ord(n: number) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return `${n}${s[(v - 20) % 10] || s[v] || s[0]}` }
export function fmtDate(d: string) { return `${MON[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}` }

/* ------------------------------------------------------------------ movement, drawn for 540 px */
export function StoryMovement({ L, pool, sel }: { L: LogSummary; pool: LeagueShape['hands']['R'] | null; sel: string | null }) {
  const lo = -24, hi = 24, ylo = -20, yhi = 24, l = 40, r = 8, t = 10, b = 40
  const k = (480 - l - r) / (hi - lo), Hh = t + (yhi - ylo) * k + b
  const cx = (v: number) => l + (Math.max(lo, Math.min(hi, v)) - lo) * k
  const cy = (v: number) => t + (yhi - Math.max(ylo, Math.min(yhi, v))) * k
  const shown = L.types.filter(z => z.ivb != null && z.hb != null)
  // Push overlapping rings apart, with a short line back to the true spot.
  const lab = shown.map(z => ({ code: z.code, x0: cx(z.hb!), y0: cy(z.ivb!), x: cx(z.hb!), y: cy(z.ivb!) }))
  for (let it = 0; it < 50; it++) for (let i = 0; i < lab.length; i++) for (let j = i + 1; j < lab.length; j++) {
    const a = lab[i], c = lab[j], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || 0.01
    if (d < 40) { const p = (40 - d) / 2; a.x -= (dx / d) * p; a.y -= (dy / d) * p; c.x += (dx / d) * p; c.y += (dy / d) * p }
  }
  const dim = (c: string) => !!sel && sel !== c
  return (
    <svg width={480} height={Hh} viewBox={`0 0 480 ${Hh}`} style={{ display: 'block' }}>
      {[-20, -10, 10, 20].map(v => <line key={`gx${v}`} x1={cx(v)} x2={cx(v)} y1={t} y2={cy(ylo)} stroke={C.line} />)}
      {[-10, 10, 20].map(v => <line key={`gy${v}`} x1={l} x2={cx(hi)} y1={cy(v)} y2={cy(v)} stroke={C.line} />)}
      <line x1={cx(0)} x2={cx(0)} y1={t} y2={cy(ylo)} stroke={C.lineStrong} />
      <line x1={l} x2={cx(hi)} y1={cy(0)} y2={cy(0)} stroke={C.lineStrong} />
      {[-20, -10, 0, 10, 20].map(v => <text key={`x${v}`} x={cx(v)} y={cy(ylo) + 20} textAnchor="middle" fontSize={15} fill={C.mute}>{v > 0 ? '+' : ''}{v}</text>)}
      {[-10, 0, 10, 20].map(v => <text key={`y${v}`} x={l - 6} y={cy(v) + 5} textAnchor="end" fontSize={15} fill={C.mute}>{v > 0 ? '+' : ''}{v}</text>)}
      <text x={cx(hi)} y={Hh - 4} textAnchor="end" fontSize={15} fontWeight={700} fill={C.mute}>arm side →</text>
      <text x={l} y={Hh - 4} fontSize={15} fontWeight={700} fill={C.mute}>← glove side</text>
      <text x={cx(0) + 6} y={t + 14} fontSize={15} fontWeight={700} fill={C.mute}>↑ rises more</text>
      {pool && shown.map(z => {
        const rg = pool[z.code]?.range
        if (!rg || z.n < THIN_PITCHES) return null
        return [[2.146, 0.1], [1.177, 0.18]].map(([kk, fo]) => (
          <ellipse key={`${z.code}${kk}`} cx={cx(rg.mx)} cy={cy(rg.my)} rx={rg.a * kk * k} ry={rg.b * kk * k} transform={`rotate(${-rg.ang} ${cx(rg.mx)} ${cy(rg.my)})`}
            fill={pitchColor(z.code)} fillOpacity={dim(z.code) ? fo / 3 : fo} />
        ))
      })}
      {shown.map(z => <g key={`c${z.code}`} fill={pitchColor(z.code)} opacity={dim(z.code) ? 0.08 : 0.4}>{z.pts.map(([a, bb], i) => <circle key={i} cx={cx(a)} cy={cy(bb)} r={2.6} />)}</g>)}
      {shown.map(z => {
        const p = lab.find(q => q.code === z.code)!, c = pitchColor(z.code), on = sel === z.code
        return (
          <g key={z.code} opacity={dim(z.code) ? 0.3 : 1}>
            {Math.hypot(p.x - p.x0, p.y - p.y0) > 4 && <><line x1={p.x0} y1={p.y0} x2={p.x} y2={p.y} stroke={c} strokeWidth={2} /><circle cx={p.x0} cy={p.y0} r={4} fill={c} /></>}
            <circle cx={p.x} cy={p.y} r={18} fill={on ? c : C.card} stroke={c} strokeWidth={3.5} strokeDasharray={z.n < THIN_PITCHES ? '5 3' : undefined} />
            <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize={14} fontWeight={800} fill={on ? C.card : C.ink}>{z.code}</text>
          </g>
        )
      })}
    </svg>
  )
}

/* ------------------------------------------------------------------ fastball speed trend */
function StoryVelo({ L, card, title }: { L: LogSummary; card: React.CSSProperties; title: (n: string, t: string, sub?: string) => React.ReactNode }) {
  const g = L.veloGames
  const name = L.types.find(z => z.code === L.primary)?.name ?? 'Fastball'
  if (!L.primary || g.length < 2) return null
  const VW = 990, VH = 160, l = 44, r = 130, t = 10, b = 30
  const doy = (d: string) => { const [, m, dd] = d.split('-').map(Number); return Math.round((Date.UTC(2001, m - 1, dd) - Date.UTC(2001, 0, 1)) / 864e5) }
  const d0 = doy(g[0].date), d1 = Math.max(doy(g[g.length - 1].date), d0 + 1)
  const mph = g.map(v => v.mph)
  const lo = Math.floor(Math.min(...mph) - 0.3), hi = Math.ceil(Math.max(...mph) + 0.3)
  const x = (d: number) => l + ((d - d0) / (d1 - d0)) * (VW - l - r)
  const y = (v: number) => t + ((hi - v) / (hi - lo || 1)) * (VH - t - b)
  const roll = rolling(mph, 5)
  const avg = g.reduce((s, v) => s + v.mph * v.n, 0) / g.reduce((s, v) => s + v.n, 0)
  const mean = (a: typeof g) => a.reduce((s, v) => s + v.mph * v.n, 0) / a.reduce((s, v) => s + v.n, 0)
  const first = mean(g.slice(0, 5)), last = mean(g.slice(-5)), ch = last - first
  const ey = y(roll[roll.length - 1]), ay = y(avg)
  const close = Math.abs(ey - ay) < 20
  const step = hi - lo > 6 ? 2 : 1
  return (
    <div style={card}>
      {title('03', `${name} speed through the season`)}
      {g.length >= 10 && (
        <div style={{ fontSize: 21, color: C.body, margin: '-6px 0 8px' }}>
          First 5 games <b style={{ color: C.ink }}>{first.toFixed(1)}</b> → last 5 <b style={{ color: C.ink }}>{last.toFixed(1)} mph</b>{' '}
          <b style={{ color: Math.abs(ch) < 0.3 ? C.mute : ch > 0 ? C.goodText : C.badText }}>{Math.abs(ch) < 0.05 ? 'no change' : `${ch > 0 ? '▲ +' : '▼ −'}${Math.abs(ch).toFixed(1)}`}</b>
          <span style={{ color: C.faint }}> · {g.length} games, 5-game average line</span>
        </div>
      )}
      <svg width={VW} height={VH} viewBox={`0 0 ${VW} ${VH}`} style={{ display: 'block' }}>
        {Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step).map(v => (
          <g key={v}><line x1={l} x2={VW - r} y1={y(v)} y2={y(v)} stroke={C.line} /><text x={l - 8} y={y(v) + 5} textAnchor="end" fontSize={15} fill={C.mute}>{v}</text></g>))}
        {Array.from({ length: 12 }, (_, i) => ({ i, d: doy(`2001-${String(i + 1).padStart(2, '0')}-01`) })).filter(o => o.d >= d0 && o.d <= d1).map(o => (
          <text key={o.i} x={x(o.d)} y={VH - 6} textAnchor="middle" fontSize={15} fill={C.mute}>{MON[o.i]}</text>))}
        <line x1={l} x2={VW - r} y1={ay} y2={ay} stroke={C.mute} />
        {g.map(v => <circle key={v.date} cx={x(doy(v.date))} cy={y(v.mph)} r={5} fill={C.orange} fillOpacity={0.3} />)}
        <polyline fill="none" stroke={C.orange} strokeWidth={4} strokeLinejoin="round" points={g.map((v, i) => `${x(doy(v.date)).toFixed(1)},${y(roll[i]).toFixed(1)}`).join(' ')} />
        <circle cx={x(doy(g[g.length - 1].date))} cy={ey} r={7} fill={C.orange} stroke={C.card} strokeWidth={3} />
        <text x={VW - r + 12} y={(close ? (ey < ay ? ay - 20 : ay + 20) : ey) + 6} fontSize={18} fontWeight={800} fill={C.ink}>5-game {roll[roll.length - 1].toFixed(1)}</text>
        <text x={VW - r + 12} y={ay + 6} fontSize={16} fill={C.mute}>Season {avg.toFixed(1)}</text>
      </svg>
    </div>
  )
}
