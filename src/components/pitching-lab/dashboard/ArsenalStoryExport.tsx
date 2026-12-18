'use client'

// src/components/pitching-lab/dashboard/ArsenalStoryExport.tsx
//
// Pro only: the Arsenal tab as one 1080 x 1920 story picture (George, 2026-12-08: "one 9:16 card, whole arsenal"). Loaded on demand, and only
// after /api/me/pro-status says the viewer is Pro. Same hero, mix strip, footer and capture as the Overview story (StoryExport.tsx), so
// the two cards read as a set. Every number comes from the same log rows the tab shows.
//   01 Every pitch (usage, speed, shape, whiff%, xwOBA) · 02 Release point + movement · 03 Where he throws his top three pitches.

import { useEffect, useMemo, useRef, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { THIN_PITCHES, type LogSummary } from '@/lib/pitching-lab/dashboard'
import { locationGrid, releaseSpots } from '@/lib/pitching-lab/arsenal'
import type { RawPitch } from '@/lib/pitcher-pitch-log'
import { HeatMap, ReleaseFigure } from './ArsenalCharts'
import { H, W, StoryFooter, StoryHero, StoryMix, StoryMovement, captureStory, fmtDate, pct0, slug, type StorySubject } from './StoryExport'

const f3 = (x: number | null) => (x == null ? '–' : x.toFixed(3).replace(/^0/, ''))

export default function ArsenalStoryExport({ isPro, L, raw, season, subject }: { isPro: boolean; L: LogSummary; raw: RawPitch[]; season: number; subject: StorySubject }) {
  const node = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const file = `${slug(subject.name)}-${season}-arsenal.png`

  // Lazy-mount the off-screen 1080x1920 ArsenalStory only on click so heatmaps
  // and release clouds are not computed on initial tab load.
  useEffect(() => {
    if (!busy || !isPro) return
    let live = true
    const run = async () => {
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
      if (!live || !node.current) { if (live) setBusy(false); return }
      const ok = await captureStory(node.current, file, `${subject.name} · Arsenal`)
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
        {busy ? 'Making your story…' : 'Export arsenal story (9:16)'}
      </button>
      {err && <p className="pd-tip" style={{ color: C.badText }}>{err}</p>}
      {busy && (
        <div aria-hidden style={{ position: 'fixed', left: -20000, top: 0, pointerEvents: 'none' }}>
          <div ref={node}><ArsenalStory L={L} raw={raw} season={season} subject={subject} /></div>
        </div>
      )}
    </div>
  )
}

function ArsenalStory({ L, raw, season, subject }: { L: LogSummary; raw: RawPitch[]; season: number; subject: StorySubject }) {
  const spots = useMemo(() => releaseSpots(raw, 80), [raw])
  const types = L.types.filter(t => t.n >= 30)
  const top = L.types.filter(t => t.n >= 50).slice(0, 3)
  const swings = L.types.reduce((s, t) => s + t.swings, 0), whiffs = L.types.reduce((s, t) => s + (t.whiff ?? 0) * t.swings, 0)
  const fb = L.types.find(t => t.code === L.primary)
  const card: React.CSSProperties = { background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: '14px 22px' }
  const title = (n: string, t: string, sub?: string) => (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <span style={{ fontSize: 22, fontWeight: 800, color: C.orange }}>{n}</span>
        <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.01em', color: C.ink }}>{t}</span>
      </div>
      {sub && <div style={{ fontSize: 17, color: C.mute, marginTop: 2, lineHeight: 1.35 }}>{sub}</div>}
    </div>
  )
  const th: React.CSSProperties = { fontSize: 14, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.mute, textAlign: 'right', padding: '0 0 6px' }
  const td: React.CSSProperties = { fontSize: 22, fontWeight: 700, textAlign: 'right', padding: '8px 0', borderTop: `1px solid ${C.line}`, color: C.ink }
  const lastDate = raw.reduce((m, p) => (p.date > m ? p.date : m), '')
  return (
    <div style={{ width: W, height: H, background: C.cream, fontFamily: SANS, color: C.ink, fontVariantNumeric: 'tabular-nums', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <StoryHero s={subject} kicker={`x9Lab · Arsenal · ${season} MLB`} throws={L.throws}
        stats={[['Pitch types', String(types.length)], ['Pitches tracked', L.pitches.toLocaleString()], [fb ? `${fb.code} mph` : 'Fastball mph', fb?.velo != null ? `${fb.velo}` : undefined], ['Whiff%', swings ? pct0(whiffs / swings) : undefined]]} />
      <StoryMix L={L} />
      <div data-story-body style={{ padding: '16px 44px 16px', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <div data-story-fit style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={card}>
            {title('01', 'Every pitch', 'Rise and sweep in inches against a spin-free pitch; + sweep = toward his arm side.')}
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={{ ...th, textAlign: 'left' }}>Pitch</th><th style={th}>Usage</th><th style={th}>Mph</th><th style={th}>Rise</th><th style={th}>Sweep</th><th style={th}>Whiff%</th><th style={th}>xwOBA</th></tr></thead>
              <tbody>
                {L.types.filter(t => t.n >= 10).map(t => (
                  <tr key={t.code} style={{ opacity: t.n < THIN_PITCHES ? 0.55 : 1 }}>
                    <td style={{ ...td, textAlign: 'left' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
                        <span style={{ width: 36, height: 36, borderRadius: 18, boxSizing: 'border-box', border: `3.5px ${t.n < THIN_PITCHES ? 'dashed' : 'solid'} ${pitchColor(t.code)}`, background: C.card, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800 }}>{t.code}</span>
                        <span style={{ fontWeight: 800 }}>{t.name}{t.n < THIN_PITCHES && <span style={{ fontSize: 15, color: C.faint, fontWeight: 600 }}> n {t.n}</span>}</span>
                      </span>
                    </td>
                    <td style={td}>{pct0(t.usage)}</td>
                    <td style={td}>{t.velo ?? '–'}</td>
                    <td style={td}>{t.ivb == null ? '–' : `${t.ivb > 0 ? '+' : ''}${t.ivb.toFixed(0)}`}</td>
                    <td style={td}>{t.hb == null ? '–' : `${t.hb > 0 ? '+' : ''}${t.hb.toFixed(0)}`}</td>
                    <td style={td}>{t.whiff == null ? '–' : pct0(t.whiff)}</td>
                    <td style={td}>{f3(t.xwoba)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={card}>
            {title('02', 'Out of his hand, and how it moves', 'Left: catcher’s view, each ball a pitch’s average release. Right: each ring a pitch’s average movement.')}
            <div style={{ display: 'grid', gridTemplateColumns: '470px 480px', gap: 20, alignItems: 'center' }}>
              <ReleaseFigure spots={spots} throws={L.throws} sel={null} width={470} names={Object.fromEntries(L.types.map(t => [t.code, t.name]))} />
              <StoryMovement L={L} pool={null} sel={null} />
            </div>
          </div>

          {top.length > 0 && (
            <div style={card}>
              {title('03', top.length > 1 ? `Where he throws his top ${top.length}` : 'Where he throws it', 'Share of each pitch in every cell, catcher’s view. Box = a typical strike zone; darker = more pitches.')}
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${top.length}, 1fr)`, gap: 16 }}>
                {top.map(t => (
                  <div key={t.code}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <span style={{ width: 14, height: 14, borderRadius: 7, background: pitchColor(t.code) }} />
                      <span style={{ fontSize: 22, fontWeight: 800 }}>{t.name}</span>
                    </div>
                    <div style={{ fontSize: 16, color: C.mute, marginBottom: 6 }}>{t.n} thrown · whiff {t.whiff == null ? '–' : pct0(t.whiff)}</div>
                    <HeatMap g={locationGrid(raw.filter(p => p.pitchType === t.code), 'loc')} cell={56} showN={false} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <StoryFooter label="Arsenal" note={<>Baseball Savant ({L.pitches.toLocaleString()} tracked pitches), {season} season{lastDate ? ` through ${fmtDate(lastDate)}` : ''}. Release figure drawn to his real release point and arm angle. Pitches with fewer than {THIN_PITCHES} thrown are faded.</>} />
    </div>
  )
}
