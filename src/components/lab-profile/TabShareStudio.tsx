'use client'

// src/components/lab-profile/TabShareStudio.tsx
//
// Pro-only "Share for X" Graphic Studio shared across every Pitching Lab and Batting Lab tab.
// Renders live high-resolution 16:9 X Landscape (1200x675) and 4:5 X Portrait (1080x1350) cards
// with real SVG data visualizations matching the active tab, plus Download PNG, Copy Image,
// and pre-filled X composer intent.

import { useEffect, useRef, useState } from 'react'
import { toBlob } from 'html-to-image'
import { useAccount } from '@/components/header/useAccount'
import { C, SANS, headshot, percentileBand, teamLogo } from '@/components/team/ui'
import { ordinal } from '@/lib/ordinal'
import {
  useLabShare,
  type ArsenalVisual,
  type BarrelMapVisual,
  type BarsVisual,
  type DumbbellsVisual,
  type MovementVisual,
  type PercentilesVisual,
  type RangeCompassVisual,
  type SharePlayerMeta,
  type SprayVisual,
  type TabShareCardSpec,
  type TabShareVisual,
  type TrendVisual,
  type ZoneGridVisual,
} from './TabShareContext'

type Format = 'wide' | 'portrait'

const DIMS: Record<Format, { w: number; h: number; label: string; tag: string; ratio: number }> = {
  wide: { w: 1200, h: 675, label: 'X Landscape (16:9)', tag: 'x-card', ratio: 2 },
  portrait: { w: 1080, h: 1350, label: 'X Portrait (4:5)', tag: 'x-portrait', ratio: 1.5 },
}

const BLUE_ACCENT = '#1D4ED8'
const BLUE_TEXT = '#1E40AF'
const BLUE_TINT = '#EFF6FF'
const INK = '#18181B'
const BODY = '#3F3F46'
const MUTE = '#71717A'
const LINE = '#E4E4E7'
const CANVAS_BG = '#FAFAF8'
const CARD_BG = '#FFFFFF'

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const MODAL_CSS = `
.xs-back{position:fixed;inset:0;z-index:90;background:rgba(15,23,42,0.56);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:${SANS};font-variant-numeric:tabular-nums}
.xs-modal{position:relative;width:min(980px,96vw);max-height:92vh;overflow:auto;background:#FFFFFF;border:1px solid ${LINE};border-radius:12px;padding:22px 24px;box-shadow:0 24px 64px rgba(15,23,42,0.22);color:${INK}}
.xs-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding-bottom:14px;border-bottom:1px solid ${LINE};margin-bottom:16px}
.xs-head h2{margin:0;font-size:20px;font-weight:800;letter-spacing:-.015em;color:${INK}}
.xs-head p{margin:4px 0 0;font-size:13px;color:${MUTE}}
.xs-close{width:40px;height:40px;border-radius:8px;border:1px solid ${LINE};background:#FFFFFF;color:${BODY};font:inherit;font-size:20px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex:none}
.xs-close:hover{background:#F4F4F5;color:${INK}}
.xs-grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(260px,1fr);gap:20px;align-items:start}
.xs-preview-wrap{background:#F4F4F5;border:1px solid ${LINE};border-radius:10px;padding:14px;display:flex;align-items:center;justify-content:center;overflow:hidden}
.xs-stage{position:relative;overflow:hidden;border-radius:6px;box-shadow:0 8px 28px rgba(15,23,42,0.12);background:${CANVAS_BG}}
.xs-ctrl{display:flex;flex-direction:column;gap:14px}
.xs-lbl{font-size:11px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:${MUTE};margin-bottom:6px}
.xs-seg{display:inline-flex;gap:3px;padding:3px;background:#F4F4F5;border-radius:8px;width:100%}
.xs-seg button{flex:1;min-height:42px;padding:0 10px;border:1px solid transparent;border-radius:6px;background:transparent;font:inherit;font-size:12.5px;font-weight:700;color:${BODY};cursor:pointer}
.xs-seg button[aria-pressed="true"]{background:#FFFFFF;border-color:${LINE};color:${BLUE_TEXT};box-shadow:0 1px 2px rgba(15,23,42,0.06)}
.xs-acts{display:grid;gap:8px}
.xs-btn{min-height:44px;padding:0 16px;border-radius:8px;border:1px solid ${LINE};background:#FFFFFF;color:${INK};font:inherit;font-size:13.5px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;text-decoration:none}
.xs-btn:hover:not(:disabled){background:#F4F4F5}
.xs-btn.pri{background:${BLUE_ACCENT};border-color:${BLUE_ACCENT};color:#FFFFFF}
.xs-btn.pri:hover:not(:disabled){background:#1E40AF}
.xs-btn.xpost{background:#111113;border-color:#111113;color:#FFFFFF}
.xs-btn.xpost:hover:not(:disabled){background:#27272A}
.xs-btn:disabled{opacity:.55;cursor:default}
.xs-tweet{width:100%;box-sizing:border-box;min-height:76px;padding:10px 12px;border-radius:8px;border:1px solid ${LINE};background:#FAFAFA;font:inherit;font-size:12.5px;line-height:1.45;color:${BODY};resize:vertical}
.xs-status{margin:0;font-size:12.5px;font-weight:700;color:${C.goodText}}
.xs-err{margin:0;font-size:12.5px;font-weight:700;color:${C.badText}}
.xs-note{margin:0;font-size:12px;line-height:1.45;color:${MUTE}}
.xs-gate{position:relative;border-radius:10px;overflow:hidden;border:1px solid ${LINE};background:#F8FAFC;padding:24px;text-align:center}
@media(max-width:860px){.xs-grid{grid-template-columns:minmax(0,1fr)}.xs-modal{padding:16px}}
`

function buildDefaultTweet(player: SharePlayerMeta, spec: TabShareCardSpec): string {
  if (spec.tweetSummary) return spec.tweetSummary
  const lab = player.role === 'pitching' ? 'Pitching Lab' : player.role === 'hitting' ? 'Batting Lab' : 'Defense Lab'
  const subjectName = spec.subject?.name ?? player.name
  const yr = spec.season ? ` (${spec.season})` : ''
  const statBits = spec.kpis
    .slice(0, 3)
    .map(k => `${k.label}: ${k.value}`)
    .join(' · ')
  return `${subjectName} · ${spec.tabLabel}${yr}\n${statBits}\n\nFull ${lab} breakdown on x9Lab:`
}

export default function TabShareStudio({
  player,
  spec,
  open,
  onClose,
}: {
  player: SharePlayerMeta
  spec: TabShareCardSpec | null
  open: boolean
  onClose: () => void
}) {
  const acct = useAccount()
  const isPro = acct.state === 'pro'
  const [format, setFormat] = useState<Format>('wide')
  const [busy, setBusy] = useState<'download' | 'copy' | null>(null)
  const [status, setStatus] = useState('')
  const [err, setErr] = useState('')
  const [customTweet, setCustomTweet] = useState<{ key: string; text: string } | null>(null)
  const exportRef = useRef<HTMLDivElement>(null)

  const subjectName = spec?.subject?.name ?? player.name
  const specKey = spec ? `${spec.subject?.playerId ?? player.playerId}:${spec.tabKey}:${spec.headline}` : ''
  const defaultTweet = spec ? buildDefaultTweet(player, spec) : ''
  const tweetText = customTweet?.key === specKey ? customTweet.text : defaultTweet

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  const dims = DIMS[format]
  const fileName = spec
    ? `${slug(subjectName)}-${spec.season ?? '2026'}-${slug(spec.tabKey)}-${dims.tag}.png`
    : 'x9lab-share.png'

  useEffect(() => {
    if (!busy || !isPro || !spec) return
    let live = true
    const run = async () => {
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
      if (!live || !exportRef.current) {
        if (live) setBusy(null)
        return
      }
      try {
        const blob = await toBlob(exportRef.current, {
          width: dims.w,
          height: dims.h,
          pixelRatio: dims.ratio,
          backgroundColor: CANVAS_BG,
          cacheBust: true,
        })
        if (!blob) throw new Error('Empty image capture')

        if (busy === 'copy') {
          if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
            if (live) setStatus('Copied PNG to clipboard. Paste straight into your X post.')
          } else {
            throw new Error('Clipboard image copy is not supported in this browser.')
          }
        } else {
          const f = new File([blob], fileName, { type: 'image/png' })
          if (
            typeof navigator !== 'undefined' &&
            navigator.canShare?.({ files: [f] }) &&
            /Mobi|Android/i.test(navigator.userAgent)
          ) {
            await navigator.share({ files: [f], title: `${subjectName} · ${spec.tabLabel}` }).catch(() => {})
          } else {
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = fileName
            a.click()
            setTimeout(() => URL.revokeObjectURL(url), 5000)
          }
          if (live) setStatus(`Downloaded ${fileName}`)
        }
      } catch (e) {
        if (live) setErr(e instanceof Error ? e.message : 'Could not render image. Try again.')
      } finally {
        if (live) setBusy(null)
      }
    }
    void run()
    return () => {
      live = false
    }
  }, [busy, isPro, spec, dims.w, dims.h, dims.ratio, fileName, subjectName])

  if (!open || !spec) return null

  const previewW = format === 'wide' ? 520 : 368
  const previewScale = previewW / dims.w
  const previewH = Math.round(dims.h * previewScale)

  const shareUrl =
    typeof window !== 'undefined' ? window.location.href : `https://x9lab.com${player.canonicalPath}`
  const xIntentHref = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(shareUrl)}`

  return (
    <div
      className="xs-back"
      role="dialog"
      aria-modal="true"
      aria-label={`Share ${subjectName} ${spec.tabLabel} card for X`}
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <style>{MODAL_CSS}</style>
      <div className="xs-modal">
        <div className="xs-head">
          <div>
            <h2>Share {subjectName} · {spec.tabLabel}</h2>
            <p>High-resolution X card built directly from the live data and visualizations on this tab.</p>
          </div>
          <button type="button" className="xs-close" aria-label="Close share studio" onClick={onClose}>
            ×
          </button>
        </div>

        {!isPro ? (
          <div className="xs-gate">
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
              <div
                style={{
                  width: 480,
                  maxWidth: '100%',
                  height: 270,
                  overflow: 'hidden',
                  borderRadius: 8,
                  border: `1px solid ${LINE}`,
                  filter: 'blur(3.5px)',
                  opacity: 0.72,
                  pointerEvents: 'none',
                  userSelect: 'none',
                }}
              >
                <div style={{ width: 1200, height: 675, transform: 'scale(0.4)', transformOrigin: 'top left' }}>
                  <XShareCardCanvas player={player} spec={spec} format="wide" />
                </div>
              </div>
            </div>
            <h3 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 800, color: INK }}>
              X Share Cards are included with x9Lab Pro
            </h3>
            <p className="xs-note" style={{ maxWidth: 480, margin: '0 auto 16px' }}>
              Export crisp 16:9 and 4:5 PNG graphics with live Statcast charts, percentiles, and pre-filled X post copy from every Pitching Lab, Batting Lab, and Defense Lab tab.
            </p>
            <a href="/pricing" className="xs-btn pri" style={{ padding: '0 24px' }}>
              Upgrade to Pro
            </a>
          </div>
        ) : (
          <div className="xs-grid">
            <div className="xs-preview-wrap">
              <div className="xs-stage" style={{ width: previewW, height: previewH }}>
                <div
                  style={{
                    width: dims.w,
                    height: dims.h,
                    transform: `scale(${previewScale})`,
                    transformOrigin: 'top left',
                    pointerEvents: 'none',
                  }}
                >
                  <XShareCardCanvas player={player} spec={spec} format={format} />
                </div>
              </div>
            </div>

            <div className="xs-ctrl">
              <div>
                <div className="xs-lbl">Card format</div>
                <div className="xs-seg" role="group" aria-label="X card aspect ratio">
                  {(['wide', 'portrait'] as const).map(k => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={format === k}
                      onClick={() => {
                        setFormat(k)
                        setStatus('')
                        setErr('')
                      }}
                    >
                      {DIMS[k].label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="xs-lbl">Post text for X</div>
                <textarea
                  className="xs-tweet"
                  value={tweetText}
                  onChange={e => setCustomTweet({ key: specKey, text: e.target.value })}
                  aria-label="X post text"
                />
              </div>

              <div className="xs-acts">
                <button
                  type="button"
                  className="xs-btn pri"
                  disabled={busy != null}
                  onClick={() => {
                    setErr('')
                    setStatus('')
                    setBusy('download')
                  }}
                >
                  {busy === 'download' ? 'Rendering PNG…' : `Download PNG (${dims.w}×${dims.h})`}
                </button>
                <button
                  type="button"
                  className="xs-btn"
                  disabled={busy != null}
                  onClick={() => {
                    setErr('')
                    setStatus('')
                    setBusy('copy')
                  }}
                >
                  {busy === 'copy' ? 'Copying…' : 'Copy PNG to clipboard'}
                </button>
                <a
                  href={xIntentHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="xs-btn xpost"
                >
                  Post on X →
                </a>
              </div>

              {status && <p className="xs-status" role="status">{status}</p>}
              {err && <p className="xs-err" role="alert">{err}</p>}

              <p className="xs-note">
                Tip: click Copy PNG, open Post on X, and press Cmd+V to attach the graphic directly.
              </p>
            </div>
          </div>
        )}

        {busy && isPro && (
          <div aria-hidden style={{ position: 'fixed', left: -24000, top: 0, pointerEvents: 'none' }}>
            <div ref={exportRef}>
              <XShareCardCanvas player={player} spec={spec} format={format} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Full-res X Card Canvas */

function XShareCardCanvas({
  player,
  spec,
  format,
}: {
  player: SharePlayerMeta
  spec: TabShareCardSpec
  format: Format
}) {
  const isWide = format === 'wide'
  const W = DIMS[format].w
  const H = DIMS[format].h
  const clubColor = spec.subject?.primaryColor || player.team?.primary_color || BLUE_ACCENT
  const labName = player.role === 'pitching' ? 'PITCHING LAB' : player.role === 'hitting' ? 'BATTING LAB' : 'DEFENSE LAB'
  const displayName = spec.subject?.name ?? player.name
  const displayPlayerId = spec.subject?.playerId ?? player.playerId
  const displayTeamId = spec.subject?.teamId ?? player.team?.id
  const displayTeamName = spec.subject?.teamName ?? player.team?.name
  const displayFacts = spec.subject?.facts ?? player.facts

  if (spec.visual.kind === 'rangeCompass') {
    return (
      <RangeCompassBroadcastCard
        visual={spec.visual}
        spec={spec}
        format={format}
        clubColor={clubColor}
        displayName={displayName}
        displayPlayerId={displayPlayerId}
        displayTeamId={displayTeamId}
        displayTeamName={displayTeamName}
        displayFacts={displayFacts}
      />
    )
  }

  return (
    <div
      style={{
        width: W,
        height: H,
        background: CANVAS_BG,
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
        color: INK,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      {/* Club accent bar */}
      <div style={{ height: isWide ? 7 : 10, background: clubColor, flex: 'none' }} />

      {/* Top identity banner */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 20,
          padding: isWide ? '18px 34px 14px' : '28px 40px 22px',
          background: CARD_BG,
          borderBottom: `1px solid ${LINE}`,
          flex: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: isWide ? 18 : 22, minWidth: 0 }}>
          <div
            style={{
              width: isWide ? 74 : 96,
              height: isWide ? 74 : 96,
              borderRadius: '50%',
              overflow: 'hidden',
              border: `3px solid ${clubColor}`,
              background: '#F4F4F5',
              flex: 'none',
            }}
          >
            {displayPlayerId > 0 ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={headshot(displayPlayerId, 213)}
                alt=""
                crossOrigin="anonymous"
                style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center', display: 'block' }}
              />
            ) : displayTeamId ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={teamLogo(displayTeamId)}
                alt=""
                crossOrigin="anonymous"
                style={{ width: '74%', height: '74%', objectFit: 'contain', display: 'block', margin: '13% auto' }}
              />
            ) : (
              <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: isWide ? 24 : 30, color: BLUE_TEXT }}>
                x9
              </div>
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <span
                style={{
                  fontSize: isWide ? 12 : 14,
                  fontWeight: 800,
                  letterSpacing: '.14em',
                  textTransform: 'uppercase',
                  color: BLUE_TEXT,
                }}
              >
                {labName} · {spec.tabLabel.toUpperCase()}
              </span>
              {spec.season && (
                <span style={{ fontSize: isWide ? 12 : 14, fontWeight: 700, color: MUTE }}>
                  {spec.season} MLB
                </span>
              )}
            </div>
            <div
              style={{
                fontSize: isWide ? 36 : 46,
                fontWeight: 800,
                letterSpacing: '-0.025em',
                lineHeight: 1.04,
                color: INK,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {displayName}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginTop: 5,
                fontSize: isWide ? 14 : 17,
                fontWeight: 600,
                color: MUTE,
              }}
            >
              {displayTeamId && displayTeamName && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={teamLogo(displayTeamId)}
                    alt=""
                    crossOrigin="anonymous"
                    style={{ width: isWide ? 18 : 22, height: isWide ? 18 : 22, objectFit: 'contain' }}
                  />
                  <span style={{ color: BODY, fontWeight: 700 }}>{displayTeamName}</span>
                  {displayFacts && <span>·</span>}
                </>
              )}
              <span>{displayFacts}</span>
            </div>
          </div>
        </div>

        {/* Right brand wordmark */}
        <div style={{ textAlign: 'right', flex: 'none' }}>
          <div style={{ fontSize: isWide ? 24 : 28, fontWeight: 900, letterSpacing: '-0.03em', color: INK }}>
            x9<span style={{ color: BLUE_ACCENT }}>Lab</span>
          </div>
          <div style={{ fontSize: isWide ? 12 : 14, fontWeight: 700, color: MUTE, marginTop: 2 }}>
            x9lab.com
          </div>
        </div>
      </div>

      {/* Main body */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          padding: isWide ? '18px 34px 16px' : '26px 40px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: isWide ? 14 : 20,
          overflow: 'hidden',
        }}
      >
        {/* Tab headline */}
        <div
          style={{
            fontSize: isWide ? 17 : 22,
            fontWeight: 700,
            color: BODY,
            lineHeight: 1.3,
          }}
        >
          {spec.headline}
        </div>

        {isWide ? (
          /* 16:9 Wide Layout: Left KPIs + Highlights, Right Bespoke Visualization */
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 0.88fr) minmax(0, 1.32fr)',
              gap: 18,
              alignItems: 'stretch',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 10,
                }}
              >
                {spec.kpis.slice(0, 4).map((k, i) => (
                  <KpiTile key={i} k={k} compact />
                ))}
              </div>

              {spec.highlights && spec.highlights.length > 0 && (
                <div
                  style={{
                    flex: 1,
                    background: CARD_BG,
                    border: `1px solid ${LINE}`,
                    borderRadius: 8,
                    padding: '12px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      letterSpacing: '.12em',
                      textTransform: 'uppercase',
                      color: MUTE,
                    }}
                  >
                    Key takeaways
                  </div>
                  {spec.highlights.slice(0, 3).map((h, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        gap: 12,
                        paddingTop: i > 0 ? 7 : 0,
                        borderTop: i > 0 ? `1px solid ${LINE}` : 'none',
                      }}
                    >
                      <span style={{ fontSize: 13.5, fontWeight: 600, color: BODY }}>{h.label}</span>
                      <span
                        style={{
                          fontSize: 14.5,
                          fontWeight: 800,
                          color:
                            h.tone === 'blue'
                              ? BLUE_TEXT
                              : h.tone === 'good'
                                ? C.goodText
                                : h.tone === 'bad'
                                  ? C.badText
                                  : INK,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {h.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div
              style={{
                background: CARD_BG,
                border: `1px solid ${LINE}`,
                borderRadius: 8,
                padding: '14px 18px',
                display: 'flex',
                flexDirection: 'column',
                minHeight: 0,
                overflow: 'hidden',
              }}
            >
              <VisualPanel visual={spec.visual} format="wide" />
            </div>
          </div>
        ) : (
          /* 4:5 Portrait Layout: 4-col KPI row -> Full-width Hero Visual -> Key Takeaways */
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${Math.min(4, Math.max(2, spec.kpis.length))}, minmax(0, 1fr))`,
                gap: 14,
                flex: 'none',
              }}
            >
              {spec.kpis.slice(0, 4).map((k, i) => (
                <KpiTile key={i} k={k} compact={false} />
              ))}
            </div>

            <div
              style={{
                flex: 1,
                minHeight: 0,
                background: CARD_BG,
                border: `1px solid ${LINE}`,
                borderRadius: 10,
                padding: '22px 26px',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              <VisualPanel visual={spec.visual} format="portrait" />
            </div>

            {spec.highlights && spec.highlights.length > 0 && (
              <div
                style={{
                  flex: 'none',
                  background: CARD_BG,
                  border: `1px solid ${LINE}`,
                  borderRadius: 10,
                  padding: '18px 24px',
                  display: 'grid',
                  gridTemplateColumns: `repeat(${Math.min(3, spec.highlights.length)}, minmax(0, 1fr))`,
                  gap: 18,
                }}
              >
                {spec.highlights.slice(0, 3).map((h, i) => (
                  <div
                    key={i}
                    style={{
                      paddingLeft: i > 0 ? 18 : 0,
                      borderLeft: i > 0 ? `1px solid ${LINE}` : 'none',
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 700, color: MUTE, marginBottom: 4 }}>{h.label}</div>
                    <div
                      style={{
                        fontSize: 20,
                        fontWeight: 800,
                        color:
                          h.tone === 'blue'
                            ? BLUE_TEXT
                            : h.tone === 'good'
                              ? C.goodText
                              : h.tone === 'bad'
                                ? C.badText
                                : INK,
                      }}
                    >
                      {h.value}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div
        style={{
          flex: 'none',
          padding: isWide ? '10px 34px' : '16px 40px',
          background: CARD_BG,
          borderTop: `1px solid ${LINE}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          fontSize: isWide ? 12 : 15,
          color: MUTE,
          fontWeight: 600,
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {spec.sampleNote || 'Data: Baseball Savant & MLB Stats API'}
        </span>
        <span style={{ color: BODY, fontWeight: 800, whiteSpace: 'nowrap' }}>
          x9lab.com · Pro Lab Card
        </span>
      </div>
    </div>
  )
}

function KpiTile({ k, compact }: { k: TabShareCardSpec['kpis'][number]; compact: boolean }) {
  const tone = k.pct != null ? percentileBand(k.pct) : null
  const valColor =
    k.accent === 'orange'
      ? '#C83B0E'
      : k.accent === 'blue'
        ? BLUE_TEXT
        : k.accent === 'good'
          ? C.goodText
          : k.accent === 'bad'
            ? C.badText
            : INK
  return (
    <div
      style={{
        background: CARD_BG,
        border: `1px solid ${LINE}`,
        borderRadius: 8,
        padding: compact ? '12px 14px' : '18px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? 4 : 6,
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <span
          style={{
            fontSize: compact ? 11 : 13,
            fontWeight: 800,
            letterSpacing: '.08em',
            textTransform: 'uppercase',
            color: MUTE,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {k.label}
        </span>
        {tone && k.pct != null && (
          <span
            style={{
              fontSize: compact ? 11 : 13,
              fontWeight: 800,
              padding: compact ? '1px 6px' : '2px 8px',
              borderRadius: 4,
              background: tone.bg,
              color: tone.fg,
              flex: 'none',
            }}
          >
            {ordinal(k.pct)}
          </span>
        )}
      </div>
      <div
        style={{
          fontSize: compact ? 30 : 38,
          fontWeight: 800,
          letterSpacing: '-0.025em',
          lineHeight: 1.05,
          color: valColor,
          whiteSpace: 'nowrap',
        }}
      >
        {k.value}
      </div>
      {k.sub && (
        <div
          style={{
            fontSize: compact ? 11.5 : 14,
            fontWeight: 600,
            color: MUTE,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {k.sub}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ Bespoke SVG Visual Renderers */

function VisualHeader({ title, subtitle, portrait }: { title: string; subtitle?: string; portrait: boolean }) {
  return (
    <div style={{ marginBottom: portrait ? 16 : 10, flex: 'none' }}>
      <div style={{ fontSize: portrait ? 24 : 17, fontWeight: 800, letterSpacing: '-0.015em', color: INK }}>
        {title}
      </div>
      {subtitle && (
        <div style={{ fontSize: portrait ? 15 : 12.5, fontWeight: 600, color: MUTE, marginTop: 2 }}>
          {subtitle}
        </div>
      )}
    </div>
  )
}

function VisualPanel({ visual, format }: { visual: TabShareVisual; format: Format }) {
  const portrait = format === 'portrait'
  switch (visual.kind) {
    case 'movement':
      return <MovementPanel v={visual} portrait={portrait} />
    case 'percentiles':
      return <PercentilesPanel v={visual} portrait={portrait} />
    case 'arsenal':
      return <ArsenalPanel v={visual} portrait={portrait} />
    case 'zoneGrid':
      return <ZoneGridPanel v={visual} portrait={portrait} />
    case 'spray':
      return <SprayPanel v={visual} portrait={portrait} />
    case 'barrelMap':
      return <BarrelMapPanel v={visual} portrait={portrait} />
    case 'dumbbells':
      return <DumbbellsPanel v={visual} portrait={portrait} />
    case 'trend':
      return <TrendPanel v={visual} portrait={portrait} />
    case 'bars':
      return <BarsPanel v={visual} portrait={portrait} />
    case 'rangeCompass':
      return <RangeCompassSharePanel v={visual} portrait={portrait} />
  }
}

function MovementPanel({ v, portrait }: { v: MovementVisual; portrait: boolean }) {
  const S = portrait ? 480 : 320
  const pad = 34
  const mapX = (hb: number) => pad + ((Math.max(-24, Math.min(24, hb)) + 24) / 48) * (S - pad * 2)
  const mapY = (ivb: number) => S - pad - ((Math.max(-24, Math.min(24, ivb)) + 24) / 48) * (S - pad * 2)

  return (
    <>
      <VisualHeader title={v.title} subtitle={v.subtitle} portrait={portrait} />
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: portrait ? '1fr' : 'minmax(0, 1.05fr) minmax(0, 0.95fr)',
          gap: portrait ? 18 : 16,
          alignItems: 'center',
        }}
      >
        <svg viewBox={`0 0 ${S} ${S}`} style={{ width: '100%', maxHeight: portrait ? 430 : 300, display: 'block', margin: '0 auto' }}>
          <rect x={pad} y={pad} width={S - pad * 2} height={S - pad * 2} fill="#FAFAF8" stroke={LINE} rx={6} />
          {[-15, 0, 15].map(t => (
            <g key={t}>
              <line x1={mapX(t)} y1={pad} x2={mapX(t)} y2={S - pad} stroke={t === 0 ? '#A1A1AA' : LINE} strokeDasharray={t === 0 ? undefined : '3 3'} />
              <line x1={pad} y1={mapY(t)} x2={S - pad} y2={mapY(t)} stroke={t === 0 ? '#A1A1AA' : LINE} strokeDasharray={t === 0 ? undefined : '3 3'} />
            </g>
          ))}
          <text x={S / 2} y={20} textAnchor="middle" fontSize={11} fontWeight={700} fill={MUTE}>+24 in Ride (IVB)</text>
          <text x={S / 2} y={S - 10} textAnchor="middle" fontSize={11} fontWeight={700} fill={MUTE}>-24 in Drop</text>
          <text x={pad + 4} y={mapY(0) - 6} fontSize={10.5} fontWeight={700} fill={MUTE}>Glove side</text>
          <text x={S - pad - 4} y={mapY(0) - 6} textAnchor="end" fontSize={10.5} fontWeight={700} fill={MUTE}>Arm side</text>
          {v.pitches.slice(0, 6).map(p => {
            const cx = mapX(p.hb)
            const cy = mapY(p.ivb)
            const r = Math.max(12, Math.min(24, 10 + p.usage * 26))
            return (
              <g key={p.code}>
                <circle cx={cx} cy={cy} r={r} fill={p.color} fillOpacity={0.9} stroke="#FFFFFF" strokeWidth={2.5} />
                <text x={cx} y={cy + 4} textAnchor="middle" fontSize={11} fontWeight={800} fill="#FFFFFF">
                  {p.code}
                </text>
              </g>
            )
          })}
        </svg>

        <div style={{ display: 'flex', flexDirection: 'column', gap: portrait ? 10 : 8 }}>
          {v.pitches.slice(0, 5).map(p => (
            <div
              key={p.code}
              style={{
                display: 'grid',
                gridTemplateColumns: '10px minmax(0, 1fr) auto auto',
                alignItems: 'center',
                gap: 10,
                padding: portrait ? '10px 12px' : '7px 10px',
                borderRadius: 6,
                background: '#FAFAF8',
                border: `1px solid ${LINE}`,
              }}
            >
              <span style={{ width: 10, height: 10, borderRadius: 3, background: p.color }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: portrait ? 16 : 13, fontWeight: 800, color: INK }}>{p.name}</div>
                <div style={{ fontSize: portrait ? 13 : 11, fontWeight: 600, color: MUTE }}>
                  {Math.round(p.usage * 100)}% · {p.ivb.toFixed(1)}&quot; IVB · {p.hb.toFixed(1)}&quot; HB
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: portrait ? 16 : 13, fontWeight: 800, color: INK }}>
                {p.velo != null ? `${p.velo.toFixed(1)} mph` : '-'}
              </div>
              {p.rv100 != null && (
                <div
                  style={{
                    minWidth: 46,
                    textAlign: 'right',
                    fontSize: portrait ? 15 : 12.5,
                    fontWeight: 800,
                    color: p.rv100 >= 0 ? C.goodText : C.badText,
                  }}
                >
                  {p.rv100 >= 0 ? '+' : ''}
                  {p.rv100.toFixed(1)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

function PercentilesPanel({ v, portrait }: { v: PercentilesVisual; portrait: boolean }) {
  return (
    <>
      <VisualHeader title={v.title} subtitle={v.subtitle} portrait={portrait} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: portrait ? 16 : 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: portrait ? 14 : 9 }}>
          {v.items.slice(0, 6).map((it, i) => {
            const p = it.pct ?? 50
            const tone = it.pct != null ? percentileBand(it.pct) : { bar: '#A1A1AA', bg: '#F4F4F5', fg: MUTE }
            return (
              <div
                key={i}
                style={{
                  display: 'grid',
                  gridTemplateColumns: portrait ? '170px minmax(0, 1fr) 90px 52px' : '128px minmax(0, 1fr) 74px 44px',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <span style={{ fontSize: portrait ? 17 : 13.5, fontWeight: 700, color: INK }}>{it.label}</span>
                <div style={{ height: portrait ? 14 : 10, borderRadius: 99, background: '#F4F4F5', overflow: 'hidden', position: 'relative' }}>
                  <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1.5, background: '#D4D4D8' }} />
                  <div style={{ width: `${Math.max(4, p)}%`, height: '100%', borderRadius: 99, background: tone.bar }} />
                </div>
                <span style={{ fontSize: portrait ? 17 : 14, fontWeight: 800, color: INK, textAlign: 'right' }}>
                  {it.value}
                </span>
                <span
                  style={{
                    fontSize: portrait ? 14 : 12,
                    fontWeight: 800,
                    textAlign: 'center',
                    padding: '2px 0',
                    borderRadius: 5,
                    background: tone.bg,
                    color: tone.fg,
                  }}
                >
                  {it.pct ?? '-'}
                </span>
              </div>
            )
          })}
        </div>

        {v.breakdown && v.breakdown.length > 0 && (
          <div style={{ paddingTop: 12, borderTop: `1px solid ${LINE}` }}>
            {v.breakdownTitle && (
              <div style={{ fontSize: portrait ? 14 : 11.5, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: MUTE, marginBottom: 8 }}>
                {v.breakdownTitle}
              </div>
            )}
            <div style={{ display: 'flex', height: portrait ? 18 : 12, borderRadius: 6, overflow: 'hidden', gap: 2 }}>
              {v.breakdown.map((b, i) => (
                <div key={i} style={{ width: `${Math.max(2, b.share * 100)}%`, background: b.color }} />
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: portrait ? '8px 18px' : '6px 14px', marginTop: 8 }}>
              {v.breakdown.map((b, i) => (
                <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: portrait ? 14 : 12, fontWeight: 700, color: BODY }}>
                  <span style={{ width: 9, height: 9, borderRadius: 2, background: b.color }} />
                  {b.label} {Math.round(b.share * 100)}%
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  )
}

function ArsenalPanel({ v, portrait }: { v: ArsenalVisual; portrait: boolean }) {
  const maxShare = Math.max(0.01, ...v.rows.map(r => r.share))
  return (
    <>
      <VisualHeader title={v.title} subtitle={v.subtitle} portrait={portrait} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: portrait ? 12 : 8 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: portrait ? 'minmax(0, 1.3fr) 110px 78px 78px 78px 78px' : 'minmax(0, 1.25fr) 82px 66px 66px 66px 66px',
            gap: 8,
            paddingBottom: 6,
            borderBottom: `1.5px solid ${LINE}`,
            fontSize: portrait ? 13 : 11,
            fontWeight: 800,
            letterSpacing: '.06em',
            textTransform: 'uppercase',
            color: MUTE,
          }}
        >
          <span>Pitch</span>
          <span>Usage</span>
          <span style={{ textAlign: 'right' }}>{v.columns[0]}</span>
          <span style={{ textAlign: 'right' }}>{v.columns[1]}</span>
          <span style={{ textAlign: 'right' }}>{v.columns[2]}</span>
          <span style={{ textAlign: 'right' }}>{v.columns[3]}</span>
        </div>

        {v.rows.slice(0, portrait ? 7 : 6).map(r => (
          <div
            key={r.code}
            style={{
              display: 'grid',
              gridTemplateColumns: portrait ? 'minmax(0, 1.3fr) 110px 78px 78px 78px 78px' : 'minmax(0, 1.25fr) 82px 66px 66px 66px 66px',
              gap: 8,
              alignItems: 'center',
              padding: portrait ? '10px 0' : '6px 0',
              borderBottom: `1px solid ${LINE}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: r.color, flex: 'none' }} />
              <span style={{ fontSize: portrait ? 17 : 13.5, fontWeight: 800, color: INK, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {r.name}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ flex: 1, height: portrait ? 10 : 8, background: '#F4F4F5', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ width: `${(r.share / maxShare) * 100}%`, height: '100%', background: r.color, borderRadius: 4 }} />
              </div>
              <span style={{ fontSize: portrait ? 14 : 11.5, fontWeight: 700, color: MUTE, minWidth: 30, textAlign: 'right' }}>
                {Math.round(r.share * 100)}%
              </span>
            </div>
            <span style={{ fontSize: portrait ? 16 : 13, fontWeight: 700, color: INK, textAlign: 'right' }}>{r.c1}</span>
            <span style={{ fontSize: portrait ? 16 : 13, fontWeight: 700, color: BODY, textAlign: 'right' }}>{r.c2}</span>
            <span style={{ fontSize: portrait ? 16 : 13, fontWeight: 700, color: BODY, textAlign: 'right' }}>{r.c3}</span>
            <span
              style={{
                fontSize: portrait ? 16 : 13,
                fontWeight: 800,
                textAlign: 'right',
                color: r.c4Tone === 'good' ? C.goodText : r.c4Tone === 'bad' ? C.badText : INK,
              }}
            >
              {r.c4}
            </span>
          </div>
        ))}
      </div>
    </>
  )
}

function ZoneGridPanel({ v, portrait }: { v: ZoneGridVisual; portrait: boolean }) {
  const byZ = new Map(v.zones.map(z => [z.zone, z]))
  const byC = new Map((v.corners ?? []).map(c => [c.zone, c]))
  const fillOf = (intensity: number, tone: 'blue' | 'red' = 'blue') => {
    const t = Math.max(0.06, Math.min(1, intensity))
    return tone === 'red'
      ? `rgba(220, 38, 38, ${(0.1 + t * 0.78).toFixed(2)})`
      : `rgba(29, 78, 216, ${(0.08 + t * 0.78).toFixed(2)})`
  }

  return (
    <>
      <VisualHeader title={v.title} subtitle={v.subtitle} portrait={portrait} />
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: portrait ? '1fr' : 'minmax(0, 1fr) minmax(0, 1.05fr)',
          gap: portrait ? 20 : 18,
          alignItems: 'center',
        }}
      >
        {/* Catcher's View 13-zone Strike Zone SVG */}
        <svg viewBox="0 0 280 300" style={{ width: '100%', maxHeight: portrait ? 410 : 285, display: 'block', margin: '0 auto' }}>
          {/* 4 outer shadow/chase corners */}
          {[
            { z: 11, x: 20, y: 16, tx: 42, ty: 38 },
            { z: 12, x: 140, y: 16, tx: 238, ty: 38 },
            { z: 13, x: 20, y: 142, tx: 42, ty: 248 },
            { z: 14, x: 140, y: 142, tx: 238, ty: 248 },
          ].map(c => {
            const cell = byC.get(c.z)
            return (
              <g key={c.z}>
                <rect
                  x={c.x}
                  y={c.y}
                  width={120}
                  height={126}
                  rx={4}
                  fill={cell ? fillOf(cell.intensity, 'blue') : '#F4F4F5'}
                  stroke={LINE}
                />
                {cell && (
                  <text x={c.tx} y={c.ty} textAnchor="middle" fontSize={12} fontWeight={800} fill={cell.intensity > 0.55 ? '#FFFFFF' : BODY}>
                    {cell.label}
                  </text>
                )}
              </g>
            )
          })}

          {/* 9-zone inner strike zone */}
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((z, idx) => {
            const col = idx % 3
            const row = Math.floor(idx / 3)
            const x = 62 + col * 52
            const y = 58 + row * 56
            const cell = byZ.get(z)
            const inten = cell?.intensity ?? 0
            return (
              <g key={z}>
                <rect
                  x={x}
                  y={y}
                  width={52}
                  height={56}
                  fill={cell ? fillOf(inten, cell.tone ?? 'blue') : '#FFFFFF'}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
                <text
                  x={x + 26}
                  y={y + 33}
                  textAnchor="middle"
                  fontSize={14}
                  fontWeight={800}
                  fill={inten > 0.52 ? '#FFFFFF' : INK}
                >
                  {cell?.label ?? '-'}
                </text>
              </g>
            )
          })}
          <rect x={62} y={58} width={156} height={168} fill="none" stroke={INK} strokeWidth={2.5} />
          {/* Home plate */}
          <polygon points="104,274 176,274 176,282 140,294 104,282" fill="#E4E4E7" stroke="#A1A1AA" strokeWidth={1.5} />
        </svg>

        {v.ringBars && v.ringBars.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: portrait ? 14 : 10 }}>
            <div style={{ fontSize: portrait ? 14 : 11.5, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: MUTE }}>
              {v.metricLabel}
            </div>
            {v.ringBars.map((rb, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: portrait ? 16 : 13, fontWeight: 800, color: INK }}>{rb.label}</span>
                  <span style={{ fontSize: portrait ? 15 : 12.5, fontWeight: 700, color: BODY }}>{rb.detail}</span>
                </div>
                <div style={{ height: portrait ? 12 : 9, background: '#F4F4F5', borderRadius: 5, overflow: 'hidden' }}>
                  <div style={{ width: `${Math.max(3, Math.min(100, rb.share * 100))}%`, height: '100%', background: rb.color, borderRadius: 5 }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

function SprayPanel({ v, portrait }: { v: SprayVisual; portrait: boolean }) {
  return (
    <>
      <VisualHeader title={v.title} subtitle={v.subtitle} portrait={portrait} />
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: portrait ? '1fr' : 'minmax(0, 1.15fr) minmax(0, 0.85fr)',
          gap: portrait ? 18 : 16,
          alignItems: 'center',
        }}
      >
        <svg viewBox="0 0 360 280" style={{ width: '100%', maxHeight: portrait ? 420 : 285, display: 'block', margin: '0 auto' }}>
          {/* Outfield wedge */}
          <path d="M 180 256 L 34 110 A 206 206 0 0 1 326 110 Z" fill="#F8FAFC" stroke={LINE} strokeWidth={1.8} />
          {/* Infield arc */}
          <path d="M 118 194 A 88 88 0 0 1 242 194" fill="none" stroke={LINE} strokeDasharray="4 4" strokeWidth={1.5} />
          {/* Diamond */}
          <polygon points="180,256 142,218 180,180 218,218" fill="none" stroke="#CBD5E1" strokeWidth={1.5} />
          {/* Foul lines */}
          <line x1="180" y1="256" x2="34" y2="110" stroke="#94A3B8" strokeWidth={1.5} />
          <line x1="180" y1="256" x2="326" y2="110" stroke="#94A3B8" strokeWidth={1.5} />
          {v.points.slice(0, 260).map((pt, i) => {
            const cx = 180 + Math.max(-150, Math.min(150, pt.x * 0.72))
            const cy = 256 - Math.max(0, Math.min(238, pt.y * 0.56))
            const col = pt.outcome === 'hr' ? BLUE_ACCENT : pt.outcome === 'hit' ? '#0284C7' : '#A1A1AA'
            return (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={pt.outcome === 'hr' ? 4.8 : 3.2}
                fill={col}
                fillOpacity={pt.outcome === 'out' ? 0.35 : 0.88}
              />
            )
          })}
        </svg>

        <div style={{ display: 'flex', flexDirection: 'column', gap: portrait ? 14 : 10 }}>
          {v.dirs.map((d, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontSize: portrait ? 17 : 13.5, fontWeight: 800, color: INK }}>{d.label}</span>
                <span style={{ fontSize: portrait ? 17 : 14, fontWeight: 800, color: d.color }}>
                  {Math.round(d.pct * 100)}%
                </span>
              </div>
              <div style={{ height: portrait ? 12 : 9, background: '#F4F4F5', borderRadius: 5, overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(100, d.pct * 100)}%`, height: '100%', background: d.color, borderRadius: 5 }} />
              </div>
              {d.detail && <div style={{ fontSize: portrait ? 13 : 11.5, fontWeight: 600, color: MUTE }}>{d.detail}</div>}
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

function BarrelMapPanel({ v, portrait }: { v: BarrelMapVisual; portrait: boolean }) {
  const W = 520
  const H = portrait ? 360 : 280
  const padL = 42
  const padR = 16
  const padT = 18
  const padB = 34
  const sx = (la: number) => padL + ((Math.max(-35, Math.min(60, la)) + 35) / 95) * (W - padL - padR)
  const sy = (ev: number) => H - padB - ((Math.max(55, Math.min(120, ev)) - 55) / 65) * (H - padT - padB)
  const barrelPoly = [
    [sx(26), sy(98)],
    [sx(30), sy(98)],
    [sx(50), sy(116)],
    [sx(50), sy(120)],
    [sx(8), sy(120)],
    [sx(8), sy(116)],
  ]
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ')

  return (
    <>
      <VisualHeader title={v.title} subtitle={v.subtitle} portrait={portrait} />
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxHeight: portrait ? 380 : 275, display: 'block', background: '#FAFAF8', border: `1px solid ${LINE}`, borderRadius: 6 }}>
          <rect x={sx(8)} y={padT} width={sx(32) - sx(8)} height={H - padT - padB} fill="#F1F5F9" />
          <polygon points={barrelPoly} fill={BLUE_ACCENT} fillOpacity={0.14} stroke={BLUE_ACCENT} strokeWidth={1.5} strokeDasharray="4 3" />
          <text x={sx(29)} y={sy(113)} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={BLUE_TEXT}>BARREL ZONE</text>
          {[70, 85, 95, 110].map(ev => (
            <g key={ev}>
              <line x1={padL} y1={sy(ev)} x2={W - padR} y2={sy(ev)} stroke={ev === 95 ? BLUE_ACCENT : LINE} strokeDasharray="4 3" />
              <text x={padL - 7} y={sy(ev) + 3.5} textAnchor="end" fontSize={10} fontWeight={700} fill={ev === 95 ? BLUE_TEXT : MUTE}>{ev}</text>
            </g>
          ))}
          {[-20, 0, 15, 30, 45].map(la => (
            <text key={la} x={sx(la)} y={H - 12} textAnchor="middle" fontSize={10} fontWeight={700} fill={MUTE}>{la}°</text>
          ))}
          {v.points.slice(0, 360).map((p, i) => (
            <circle
              key={i}
              cx={sx(p.la)}
              cy={sy(p.ev)}
              r={p.outcome === 'hr' ? 4.4 : 2.9}
              fill={p.outcome === 'hr' ? BLUE_ACCENT : p.outcome === 'hit' ? '#0284C7' : '#A1A1AA'}
              fillOpacity={p.outcome === 'out' ? 0.36 : 0.86}
            />
          ))}
        </svg>

        {v.windows && v.windows.length > 0 && portrait && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
            {v.windows.slice(0, 3).map((w, i) => (
              <div key={i} style={{ padding: '10px 12px', borderRadius: 6, background: '#FAFAF8', border: `1px solid ${LINE}` }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: INK }}>{w.label}</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: BLUE_TEXT, marginTop: 2 }}>{Math.round(w.share * 100)}%</div>
                <div style={{ fontSize: 12, fontWeight: 600, color: MUTE }}>{w.detail}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

function DumbbellsPanel({ v, portrait }: { v: DumbbellsVisual; portrait: boolean }) {
  return (
    <>
      <VisualHeader title={v.title} subtitle={v.subtitle} portrait={portrait} />
      <div style={{ display: 'flex', gap: 18, fontSize: portrait ? 13 : 11.5, fontWeight: 700, color: MUTE, marginBottom: portrait ? 16 : 10 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 11, height: 11, borderRadius: '50%', background: BLUE_ACCENT }} /> His pitch
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 11, height: 11, borderRadius: '50%', border: `2.5px solid ${INK}`, background: '#FFFFFF' }} /> Shape expected
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 2, height: 12, background: '#A1A1AA' }} /> MLB league
        </span>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-around', gap: portrait ? 18 : 12 }}>
        {v.rows.map((r, i) => {
          const lo = Math.min(r.ownPos, r.shapePos) * 100
          const span = Math.abs(r.ownPos - r.shapePos) * 100
          return (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
                <span style={{ fontSize: portrait ? 17 : 14, fontWeight: 800, color: INK }}>{r.label}</span>
                <span style={{ fontSize: portrait ? 15 : 12.5, fontWeight: 700, color: BODY }}>
                  <b style={{ color: r.better ? C.goodText : BLUE_TEXT }}>{r.ownText}</b> vs {r.shapeText} shape · lg {r.leagueText}
                </span>
              </div>
              <div style={{ position: 'relative', height: portrait ? 24 : 18 }}>
                <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 2, background: LINE, transform: 'translateY(-50%)' }} />
                <div style={{ position: 'absolute', left: `${r.leaguePos * 100}%`, top: 1, bottom: 1, width: 2, background: '#A1A1AA' }} />
                <div
                  style={{
                    position: 'absolute',
                    left: `${lo}%`,
                    width: `${Math.max(1, span)}%`,
                    top: '50%',
                    height: 5,
                    transform: 'translateY(-50%)',
                    background: r.better ? C.good : BLUE_ACCENT,
                    opacity: 0.4,
                    borderRadius: 3,
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    left: `${r.shapePos * 100}%`,
                    top: '50%',
                    width: 14,
                    height: 14,
                    borderRadius: '50%',
                    border: `2.5px solid ${INK}`,
                    background: '#FFFFFF',
                    transform: 'translate(-50%, -50%)',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    left: `${r.ownPos * 100}%`,
                    top: '50%',
                    width: 15,
                    height: 15,
                    borderRadius: '50%',
                    background: r.better ? C.good : BLUE_ACCENT,
                    transform: 'translate(-50%, -50%)',
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

function TrendPanel({ v, portrait }: { v: TrendVisual; portrait: boolean }) {
  const allPts = v.series.flatMap(s => s.points)
  const xs = [...new Set(allPts.map(p => p.x))]
  const ys = allPts.map(p => p.y)
  const minY = ys.length ? Math.min(...ys) : 0
  const maxY = ys.length ? Math.max(...ys) : 1
  const padY = (maxY - minY || 1) * 0.16
  const lo = minY - padY
  const hi = maxY + padY

  const W = 560
  const H = portrait ? 380 : 265
  const padL = 52
  const padR = 22
  const padT = 18
  const padB = 34
  const mapX = (label: string) => {
    const idx = Math.max(0, xs.indexOf(label))
    return xs.length <= 1 ? (padL + W - padR) / 2 : padL + (idx / (xs.length - 1)) * (W - padL - padR)
  }
  const mapY = (val: number) => {
    const frac = (val - lo) / (hi - lo || 1)
    return v.invertY ? padT + frac * (H - padT - padB) : H - padB - frac * (H - padT - padB)
  }
  const fmtY = (val: number) => {
    if (v.formatY === 'era') return val.toFixed(2)
    if (v.formatY === 'woba') return val.toFixed(3).replace(/^0/, '')
    if (v.formatY === 'pct') return `${Math.round(val * 100)}%`
    if (v.formatY === 'velo') return val.toFixed(1)
    return val.toFixed(1)
  }

  return (
    <>
      <VisualHeader title={v.title} subtitle={v.subtitle} portrait={portrait} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginBottom: 8 }}>
        {v.series.map((s, i) => (
          <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: portrait ? 14 : 12, fontWeight: 700, color: BODY }}>
            <span style={{ width: 16, height: 3, background: s.color, borderRadius: 2 }} />
            {s.label}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', flex: 1, minHeight: 0, display: 'block', background: '#FAFAF8', border: `1px solid ${LINE}`, borderRadius: 6 }}>
        {[0, 0.33, 0.67, 1].map((t, i) => {
          const val = lo + t * (hi - lo)
          const y = mapY(val)
          return (
            <g key={i}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke={LINE} strokeDasharray="3 3" />
              <text x={padL - 8} y={y + 3.5} textAnchor="end" fontSize={10.5} fontWeight={700} fill={MUTE}>{fmtY(val)}</text>
            </g>
          )
        })}
        {xs.map((x, i) => {
          const step = xs.length > 8 ? Math.ceil(xs.length / 7) : 1
          if (i % step !== 0 && i !== xs.length - 1) return null
          return (
            <text key={x} x={mapX(x)} y={H - 10} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={MUTE}>
              {x}
            </text>
          )
        })}
        {v.series.map((s, si) => {
          if (!s.points.length) return null
          const d = s.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.x).toFixed(1)} ${mapY(p.y).toFixed(1)}`).join(' ')
          return (
            <g key={si}>
              <path d={d} fill="none" stroke={s.color} strokeWidth={2.6} strokeDasharray={s.dashed ? '6 4' : undefined} />
              {s.points.map((p, pi) => (
                <circle key={pi} cx={mapX(p.x)} cy={mapY(p.y)} r={4.2} fill={s.color} stroke="#FFFFFF" strokeWidth={1.5} />
              ))}
            </g>
          )
        })}
      </svg>
    </>
  )
}

function BarsPanel({ v, portrait }: { v: BarsVisual; portrait: boolean }) {
  return (
    <>
      <VisualHeader title={v.title} subtitle={v.subtitle} portrait={portrait} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-around', gap: portrait ? 14 : 9 }}>
        {v.rows.slice(0, portrait ? 7 : 5).map((r, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <span style={{ fontSize: portrait ? 17 : 13.5, fontWeight: 800, color: INK }}>{r.label}</span>
                {r.sub && (
                  <span style={{ fontSize: portrait ? 14 : 11.5, fontWeight: 600, color: MUTE, marginLeft: 8 }}>
                    {r.sub}
                  </span>
                )}
              </div>
              <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                <span style={{ fontSize: portrait ? 17 : 14, fontWeight: 800, color: INK }}>{r.valueText}</span>
                {r.detail && (
                  <span style={{ fontSize: portrait ? 13.5 : 11.5, fontWeight: 600, color: MUTE, marginLeft: 8 }}>
                    {r.detail}
                  </span>
                )}
              </div>
            </div>
            <div style={{ height: portrait ? 13 : 10, background: '#F4F4F5', borderRadius: 5, overflow: 'hidden' }}>
              <div
                style={{
                  width: `${Math.max(4, Math.min(100, r.fill * 100))}%`,
                  height: '100%',
                  background: r.color || BLUE_ACCENT,
                  borderRadius: 5,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

const SHARE_FIELD_POS: Record<RangeCompassVisual['position'], { x: number; y: number }> = {
  '1B': { x: 80, y: 98 },
  '2B': { x: 46, y: 148 },
  SS: { x: -46, y: 148 },
  '3B': { x: -80, y: 98 },
  LF: { x: -138, y: 248 },
  CF: { x: 0, y: 295 },
  RF: { x: 138, y: 248 },
}

function RangeCompassBroadcastCard({
  visual: v,
  spec,
  format,
  clubColor,
  displayName,
  displayPlayerId,
  displayTeamId,
  displayTeamName,
  displayFacts,
}: {
  visual: RangeCompassVisual
  spec: TabShareCardSpec
  format: Format
  clubColor: string
  displayName: string
  displayPlayerId: number
  displayTeamId?: number
  displayTeamName?: string
  displayFacts: string
}) {
  const isWide = format === 'wide'
  const W = DIMS[format].w
  const H = DIMS[format].h
  const posFt = SHARE_FIELD_POS[v.position]

  // Stadium Turf SVG geometry
  const SW = 540
  const SH = 438
  const HX = 270
  const HY = 402
  const SCALE = 0.94
  const toSvg = (xFt: number, yFt: number): [number, number] => [HX + xFt * SCALE, HY - yFt * SCALE]
  const [fx, fy] = toSvg(posFt.x, posFt.y)

  const rawDx = fx - HX
  const rawDy = fy - HY
  const rawLen = Math.hypot(rawDx, rawDy) || 1
  const backUx = rawDx / rawLen
  const backUy = rawDy / rawLen

  const dirs = [
    { key: 'back', short: 'BACK', arrow: '↑', label: v.back.label, val: v.back.val, ux: backUx, uy: backUy },
    { key: 'in', short: 'IN', arrow: '↓', label: v.inFront.label, val: v.inFront.val, ux: -backUx, uy: -backUy },
    { key: '3b', short: '3B SIDE', arrow: '←', label: v.toward3B.label, val: v.toward3B.val, ux: backUy, uy: -backUx },
    { key: '1b', short: '1B SIDE', arrow: '→', label: v.toward1B.label, val: v.toward1B.val, ux: -backUy, uy: backUx },
  ]
  const maxAbs = Math.max(5, ...dirs.map(d => Math.abs(d.val)))
  const fmtSigned = (n: number | null) => (n == null ? '-' : `${n > 0 ? '+' : ''}${n}`)

  const wallLeft = toSvg(-284, 284)
  const wallRight = toSvg(284, 284)
  const wallR = 402 * SCALE
  const warnLeft = toSvg(-268, 268)
  const warnRight = toSvg(268, 268)
  const warningR = 380 * SCALE
  const [hx, hy] = toSvg(0, 0)
  const [b1x, b1y] = toSvg(63.64, 63.64)
  const [b2x, b2y] = toSvg(0, 127.28)
  const [b3x, b3y] = toSvg(-63.64, 63.64)
  const dirtLeft = toSvg(-112, 112)
  const dirtRight = toSvg(112, 112)

  const buildWedge = (ux: number, uy: number, val: number) => {
    const baseAngle = Math.atan2(uy, ux)
    const len = 34 + (Math.abs(val) / maxAbs) * 60
    const spread = (25 * Math.PI) / 180
    const x1 = fx + Math.cos(baseAngle - spread) * len
    const y1 = fy + Math.sin(baseAngle - spread) * len
    const x2 = fx + Math.cos(baseAngle + spread) * len
    const y2 = fy + Math.sin(baseAngle + spread) * len
    const tipX = fx + ux * (len + 7)
    const tipY = fy + uy * (len + 7)
    const lblX = Math.max(54, Math.min(SW - 54, fx + ux * (len + 28)))
    const lblY = Math.max(26, Math.min(SH - 20, fy + uy * (len + 24)))
    return {
      path: `M${fx.toFixed(1)} ${fy.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)} A${len.toFixed(1)} ${len.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`,
      tipX,
      tipY,
      lblX,
      lblY,
    }
  }

  const fieldSvg = (
    <svg
      viewBox={`0 0 ${SW} ${SH}`}
      style={{
        width: '100%',
        height: '100%',
        display: 'block',
        borderRadius: 10,
        background: '#111B16',
        border: '1px solid rgba(255,255,255,0.12)',
      }}
    >
      {/* Subtle glow filter for active cones & pills */}
      <defs>
        <clipPath id="x9-grass-clip">
          <path d={`M${hx} ${hy} L${warnLeft[0].toFixed(1)} ${warnLeft[1].toFixed(1)} A${warningR.toFixed(1)} ${warningR.toFixed(1)} 0 0 1 ${warnRight[0].toFixed(1)} ${warnRight[1].toFixed(1)} Z`} />
        </clipPath>
        <radialGradient id="x9-turf-glow" cx="50%" cy="62%" r="65%">
          <stop offset="0%" stopColor="#267343" />
          <stop offset="70%" stopColor="#19522F" />
          <stop offset="100%" stopColor="#0E341D" />
        </radialGradient>
        <radialGradient id="x9-pos-cone" cx="50%" cy="50%" r="65%">
          <stop offset="0%" stopColor="#FF7A45" stopOpacity="0.94" />
          <stop offset="100%" stopColor="#FF5722" stopOpacity="0.54" />
        </radialGradient>
        <radialGradient id="x9-neg-cone" cx="50%" cy="50%" r="65%">
          <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0.50" />
        </radialGradient>
        <filter id="x9-pill-shadow" x="-20%" y="-25%" width="140%" height="160%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#000000" floodOpacity="0.38" />
        </filter>
      </defs>

      {/* Dark stadium surround & warning track */}
      <rect width={SW} height={SH} fill="#111B16" />
      <path
        d={`M${hx} ${hy} L${wallLeft[0].toFixed(1)} ${wallLeft[1].toFixed(1)} A${wallR.toFixed(1)} ${wallR.toFixed(1)} 0 0 1 ${wallRight[0].toFixed(1)} ${wallRight[1].toFixed(1)} Z`}
        fill="#7E4C32"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth={2}
      />

      {/* Rich mowed outfield grass stripes */}
      <path
        d={`M${hx} ${hy} L${warnLeft[0].toFixed(1)} ${warnLeft[1].toFixed(1)} A${warningR.toFixed(1)} ${warningR.toFixed(1)} 0 0 1 ${warnRight[0].toFixed(1)} ${warnRight[1].toFixed(1)} Z`}
        fill="url(#x9-turf-glow)"
      />
      <g clipPath="url(#x9-grass-clip)" opacity={0.14}>
        {Array.from({ length: 18 }, (_, i) => (
          <rect key={i} x={i * 32} y={0} width={16} height={SH} fill="#FFFFFF" />
        ))}
      </g>

      {/* Concentric Statcast radar arcs */}
      {[175, 265, 345].map(radFt => {
        const pL = toSvg(-radFt * 0.707, radFt * 0.707)
        const pR = toSvg(radFt * 0.707, radFt * 0.707)
        return (
          <path
            key={radFt}
            d={`M${pL[0].toFixed(1)} ${pL[1].toFixed(1)} A${(radFt * SCALE).toFixed(1)} ${(radFt * SCALE).toFixed(1)} 0 0 1 ${pR[0].toFixed(1)} ${pR[1].toFixed(1)}`}
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth={1.1}
            strokeDasharray="4 4"
          />
        )
      })}

      {/* Infield clay dirt + grass diamond */}
      <path
        d={`M${hx} ${hy} L${dirtLeft[0].toFixed(1)} ${dirtLeft[1].toFixed(1)} A${(158 * SCALE).toFixed(1)} ${(158 * SCALE).toFixed(1)} 0 0 1 ${dirtRight[0].toFixed(1)} ${dirtRight[1].toFixed(1)} Z`}
        fill="#B68052"
      />
      <polygon
        points={`${hx},${hy} ${b1x},${b1y} ${b2x},${b2y} ${b3x},${b3y}`}
        fill="#1F6339"
        stroke="rgba(255,255,255,0.9)"
        strokeWidth={2}
      />

      {/* Crisp chalk foul lines */}
      <line x1={hx} y1={hy} x2={wallLeft[0]} y2={wallLeft[1]} stroke="#FFFFFF" strokeWidth={2.2} opacity={0.92} />
      <line x1={hx} y1={hy} x2={wallRight[0]} y2={wallRight[1]} stroke="#FFFFFF" strokeWidth={2.2} opacity={0.92} />

      {/* Bases & mound */}
      <circle cx={hx} cy={hy - 57} r={7} fill="#B68052" stroke="rgba(255,255,255,0.35)" strokeWidth={1} />
      <rect x={b1x - 5} y={b1y - 5} width={10} height={10} transform={`rotate(45 ${b1x} ${b1y})`} fill="#FFFFFF" />
      <rect x={b2x - 5} y={b2y - 5} width={10} height={10} transform={`rotate(45 ${b2x} ${b2y})`} fill="#FFFFFF" />
      <rect x={b3x - 5} y={b3y - 5} width={10} height={10} transform={`rotate(45 ${b3x} ${b3y})`} fill="#FFFFFF" />
      <polygon points={`${hx - 5},${hy - 3} ${hx + 5},${hy - 3} ${hx + 5},${hy + 2} ${hx},${hy + 7} ${hx - 5},${hy + 2}`} fill="#FFFFFF" />

      {/* Landmark labels */}
      <text x={b3x - 16} y={b3y + 12} textAnchor="end" fontSize={11} fontWeight={800} fill="rgba(255,255,255,0.78)">3B</text>
      <text x={b1x + 16} y={b1y + 12} textAnchor="start" fontSize={11} fontWeight={800} fill="rgba(255,255,255,0.78)">1B</text>
      <text x={hx} y={hy + 22} textAnchor="middle" fontSize={11} fontWeight={800} fill="rgba(255,255,255,0.78)">HOME</text>
      <text
        x={toSvg(-165, 165)[0] - 10}
        y={toSvg(-165, 165)[1] + 10}
        textAnchor="middle"
        fontSize={10}
        fontWeight={800}
        letterSpacing="0.08em"
        fill="rgba(255,255,255,0.58)"
        transform={`rotate(45 ${toSvg(-165, 165)[0] - 10} ${toSvg(-165, 165)[1] + 10})`}
      >
        LF LINE
      </text>
      <text
        x={toSvg(165, 165)[0] + 10}
        y={toSvg(165, 165)[1] + 10}
        textAnchor="middle"
        fontSize={10}
        fontWeight={800}
        letterSpacing="0.08em"
        fill="rgba(255,255,255,0.58)"
        transform={`rotate(-45 ${toSvg(165, 165)[0] + 10} ${toSvg(165, 165)[1] + 10})`}
      >
        RF LINE
      </text>

      {/* Ghost markers for other 6 positions */}
      {(Object.keys(SHARE_FIELD_POS) as RangeCompassVisual['position'][]).map(other => {
        if (other === v.position) return null
        const [ox, oy] = toSvg(SHARE_FIELD_POS[other].x, SHARE_FIELD_POS[other].y)
        return (
          <g key={other} opacity={0.42}>
            <circle cx={ox} cy={oy} r={9} fill="#0F172A" stroke="rgba(255,255,255,0.6)" strokeWidth={1.1} />
            <text x={ox} y={oy + 3} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#FFFFFF">{other}</text>
          </g>
        )
      })}

      {/* Radar halo around active defender */}
      <circle cx={fx} cy={fy} r={32} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={1.2} />
      <circle cx={fx} cy={fy} r={52} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={1} strokeDasharray="3 3" />

      {/* 4 Luminous Directional OAA Cones */}
      {dirs.map(d => {
        const g = buildWedge(d.ux, d.uy, d.val)
        const fill = d.val > 0 ? 'url(#x9-pos-cone)' : d.val < 0 ? 'url(#x9-neg-cone)' : 'rgba(148,163,184,0.35)'
        const stroke = d.val > 0 ? '#FF8A50' : d.val < 0 ? '#60A5FA' : '#CBD5E1'
        const valCol = d.val > 0 ? '#FF5722' : d.val < 0 ? '#1D4ED8' : INK
        return (
          <g key={d.key}>
            <path d={g.path} fill={fill} stroke={stroke} strokeWidth={2.2} />
            <line x1={fx} y1={fy} x2={g.tipX} y2={g.tipY} stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" opacity={0.9} />
            <rect x={g.lblX - 42} y={g.lblY - 14} width={84} height={28} rx={6} fill="#FFFFFF" stroke={stroke} strokeWidth={2} filter="url(#x9-pill-shadow)" />
            <text x={g.lblX} y={g.lblY - 1.5} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#52525B">
              {d.short}
            </text>
            <text x={g.lblX} y={g.lblY + 10.5} textAnchor="middle" fontSize={12} fontWeight={900} fill={valCol}>
              {fmtSigned(d.val)} OAA
            </text>
          </g>
        )
      })}

      {/* Center Defender Badge */}
      <circle cx={fx} cy={fy} r={22} fill="#FFFFFF" stroke={clubColor} strokeWidth={3.5} filter="url(#x9-pill-shadow)" />
      <text x={fx} y={fy - 3} textAnchor="middle" fontSize={10} fontWeight={800} fill="#52525B">{v.position}</text>
      <text x={fx} y={fy + 12} textAnchor="middle" fontSize={14} fontWeight={900} fill={(v.oaa ?? 0) > 0 ? '#C83B0E' : (v.oaa ?? 0) < 0 ? '#1D4ED8' : INK}>
        {fmtSigned(v.oaa)}
      </text>

      {/* On-field badge & color legend in empty foul-territory corners */}
      <rect x={14} y={SH - 40} width={178} height={26} rx={6} fill="rgba(15,23,42,0.82)" stroke="rgba(255,255,255,0.22)" />
      <text x={24} y={SH - 23} fontSize={11} fontWeight={800} fill="#FFFFFF" letterSpacing="0.06em">
        STATCAST RANGE MAP · {v.position}
      </text>
      <rect x={SW - 148} y={SH - 40} width={134} height={26} rx={6} fill="rgba(15,23,42,0.82)" stroke="rgba(255,255,255,0.22)" />
      <circle cx={SW - 134} cy={SH - 27} r={4.5} fill="#FF5722" />
      <text x={SW - 125} y={SH - 23} fontSize={10.5} fontWeight={800} fill="#FFFFFF">+OAA</text>
      <circle cx={SW - 74} cy={SH - 27} r={4.5} fill="#60A5FA" />
      <text x={SW - 65} y={SH - 23} fontSize={10.5} fontWeight={800} fill="#FFFFFF">-OAA</text>
    </svg>
  )

  return (
    <div
      style={{
        width: W,
        height: H,
        background: '#FAF8F3',
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
        color: INK,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      {/* Signature x9Lab Club-Colored Broadcast Hero Banner (StoryHero style) */}
      <div
        style={{
          background: clubColor,
          color: '#FFFFFF',
          padding: isWide ? '18px 34px 16px' : '30px 42px 24px',
          position: 'relative',
          flex: 'none',
          overflow: 'hidden',
        }}
      >
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: isWide ? 7 : 10, background: '#FF5722' }} />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 14px)',
            pointerEvents: 'none',
          }}
        />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: isWide ? 18 : 24, minWidth: 0 }}>
            {displayPlayerId > 0 && (
              <div
                style={{
                  width: isWide ? 84 : 114,
                  height: isWide ? 84 : 114,
                  borderRadius: 10,
                  overflow: 'hidden',
                  border: '3px solid #FFFFFF',
                  background: '#F4F4F5',
                  flex: 'none',
                  boxShadow: '0 8px 20px rgba(0,0,0,0.28)',
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={headshot(displayPlayerId, 240)}
                  alt=""
                  crossOrigin="anonymous"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center', display: 'block' }}
                />
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: isWide ? 12 : 15, fontWeight: 800, letterSpacing: '.16em', textTransform: 'uppercase', opacity: 0.9 }}>
                X9LAB · DEFENSE LAB · RANGE COMPASS ({spec.season ?? 2026})
              </div>
              <div
                style={{
                  fontSize: isWide ? 42 : 56,
                  fontWeight: 900,
                  letterSpacing: '-0.025em',
                  lineHeight: 1.02,
                  marginTop: 4,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {displayName}
              </div>
              <div style={{ fontSize: isWide ? 15 : 19, fontWeight: 700, opacity: 0.92, marginTop: 4 }}>
                {displayTeamName ? `${displayTeamName} · ` : ''}{displayFacts}
              </div>
            </div>
          </div>

          {displayTeamId && (
            <div
              style={{
                background: '#FFFFFF',
                borderRadius: 10,
                padding: isWide ? 10 : 14,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flex: 'none',
                boxShadow: '0 6px 16px rgba(0,0,0,0.22)',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={teamLogo(displayTeamId)}
                alt=""
                crossOrigin="anonymous"
                width={isWide ? 56 : 74}
                height={isWide ? 56 : 74}
                style={{ objectFit: 'contain', display: 'block' }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Main Graphic Canvas */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          padding: isWide ? '16px 34px 14px' : '24px 42px 20px',
          display: isWide ? 'grid' : 'flex',
          gridTemplateColumns: isWide ? 'minmax(0, 1.15fr) minmax(0, 0.95fr)' : undefined,
          flexDirection: isWide ? undefined : 'column',
          gap: isWide ? 22 : 20,
          alignItems: 'stretch',
        }}
      >
        {/* Stadium Turf Range Compass (Centerpiece!) */}
        <div style={{ minHeight: 0, display: 'flex', flexDirection: 'column', flex: isWide ? undefined : 1 }}>
          {fieldSvg}
        </div>

        {/* Right / Bottom Analytics Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: isWide ? 12 : 16, minHeight: 0, justifyContent: 'space-between' }}>
          {/* 4 Hero KPI Tiles with Savant Percentile Badges */}
          <div style={{ display: 'grid', gridTemplateColumns: isWide ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))', gap: isWide ? 10 : 12 }}>
            {spec.kpis.slice(0, 4).map((k, i) => (
              <KpiTile key={i} k={k} compact={isWide} />
            ))}
          </div>

          {/* 4 Position-Specific Directional Route Cards */}
          <div
            style={{
              background: '#FFFFFF',
              border: `1px solid ${LINE}`,
              borderRadius: 10,
              padding: isWide ? '12px 14px' : '16px 20px',
              display: 'grid',
              gap: isWide ? 8 : 10,
            }}
          >
            <div style={{ fontSize: isWide ? 11 : 13, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: '#C83B0E' }}>
              Directional OAA Breakdown ({v.position})
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: isWide ? 8 : 12 }}>
              {dirs.map(d => (
                <div
                  key={`rc-${d.key}`}
                  style={{
                    padding: isWide ? '8px 11px' : '12px 14px',
                    borderRadius: 7,
                    background: d.val > 0 ? '#FFF2EC' : d.val < 0 ? '#EFF6FF' : '#F4F4F5',
                    border: `1px solid ${d.val > 0 ? '#FFD4C2' : d.val < 0 ? '#BFDBFE' : LINE}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: isWide ? 10 : 12, fontWeight: 800, color: MUTE }}>{d.arrow} {d.short}</div>
                    <div style={{ fontSize: isWide ? 12 : 14.5, fontWeight: 700, color: INK, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {d.label}
                    </div>
                  </div>
                  <div style={{ fontSize: isWide ? 18 : 22, fontWeight: 900, whiteSpace: 'nowrap', color: d.val > 0 ? '#C83B0E' : d.val < 0 ? '#1D4ED8' : INK }}>
                    {fmtSigned(d.val)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Highlights Strip */}
          {spec.highlights && spec.highlights.length > 0 && (
            <div
              style={{
                background: '#FFFFFF',
                border: `1px solid ${LINE}`,
                borderRadius: 10,
                padding: isWide ? '10px 14px' : '14px 20px',
                display: 'grid',
                gridTemplateColumns: `repeat(${Math.min(3, spec.highlights.length)}, minmax(0, 1fr))`,
                gap: 12,
              }}
            >
              {spec.highlights.slice(0, 3).map((h, i) => (
                <div key={i} style={{ paddingLeft: i > 0 ? 12 : 0, borderLeft: i > 0 ? `1px solid ${LINE}` : 'none' }}>
                  <div style={{ fontSize: isWide ? 10 : 12, fontWeight: 700, color: MUTE }}>{h.label}</div>
                  <div style={{ fontSize: isWide ? 13.5 : 17, fontWeight: 800, color: h.tone === 'good' ? '#C83B0E' : h.tone === 'bad' ? '#1D4ED8' : INK, marginTop: 2 }}>
                    {h.value}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Signature x9Lab Brand Footer (StoryFooter style) */}
      <div
        style={{
          flex: 'none',
          background: '#FFF2EC',
          borderTop: '4px solid #FF5722',
          padding: isWide ? '10px 34px 12px' : '16px 42px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
          <span style={{ fontSize: isWide ? 24 : 32, fontWeight: 900, letterSpacing: '-0.03em', color: INK }}>
            x9<span style={{ color: '#FF5722' }}>Lab</span>
          </span>
          <span style={{ fontSize: isWide ? 13 : 16, fontWeight: 800, color: '#C83B0E' }}>
            x9lab.com · Defense Lab
          </span>
        </div>
        <span style={{ fontSize: isWide ? 12 : 14.5, fontWeight: 600, color: BODY }}>
          {spec.sampleNote || '2026 MLB Statcast OAA & Fielding Bible DRS'}
        </span>
      </div>
    </div>
  )
}

function RangeCompassSharePanel({ v, portrait }: { v: RangeCompassVisual; portrait: boolean }) {
  const posFt = SHARE_FIELD_POS[v.position]
  const W = 460
  const H = 392
  const HX = 230
  const HY = 358
  const SCALE = 0.83
  const toSvg = (xFt: number, yFt: number): [number, number] => [HX + xFt * SCALE, HY - yFt * SCALE]
  const [fx, fy] = toSvg(posFt.x, posFt.y)

  const rawDx = fx - HX
  const rawDy = fy - HY
  const rawLen = Math.hypot(rawDx, rawDy) || 1
  const backUx = rawDx / rawLen
  const backUy = rawDy / rawLen
  const dirs = [
    { key: 'back', short: 'Back', label: v.back.label, val: v.back.val, ux: backUx, uy: backUy },
    { key: 'in', short: 'In', label: v.inFront.label, val: v.inFront.val, ux: -backUx, uy: -backUy },
    { key: '3b', short: '3B Side', label: v.toward3B.label, val: v.toward3B.val, ux: backUy, uy: -backUx },
    { key: '1b', short: '1B Side', label: v.toward1B.label, val: v.toward1B.val, ux: -backUy, uy: backUx },
  ]
  const maxAbs = Math.max(5, ...dirs.map(d => Math.abs(d.val)))
  const fmtSigned = (n: number | null) => (n == null ? '-' : `${n > 0 ? '+' : ''}${n}`)

  const wallLeft = toSvg(-272, 272)
  const wallRight = toSvg(272, 272)
  const wallR = 385 * SCALE
  const warningR = 368 * SCALE
  const warnLeft = toSvg(-260, 260)
  const warnRight = toSvg(260, 260)
  const [hx, hy] = toSvg(0, 0)
  const [b1x, b1y] = toSvg(63.64, 63.64)
  const [b2x, b2y] = toSvg(0, 127.28)
  const [b3x, b3y] = toSvg(-63.64, 63.64)
  const dirtLeft = toSvg(-112, 112)
  const dirtRight = toSvg(112, 112)

  const buildWedge = (ux: number, uy: number, val: number) => {
    const baseAngle = Math.atan2(uy, ux)
    const len = 28 + (Math.abs(val) / maxAbs) * 52
    const spread = (24 * Math.PI) / 180
    const x1 = fx + Math.cos(baseAngle - spread) * len
    const y1 = fy + Math.sin(baseAngle - spread) * len
    const x2 = fx + Math.cos(baseAngle + spread) * len
    const y2 = fy + Math.sin(baseAngle + spread) * len
    const tipX = fx + ux * (len + 6)
    const tipY = fy + uy * (len + 6)
    const lblX = Math.max(46, Math.min(W - 46, fx + ux * (len + 24)))
    const lblY = Math.max(24, Math.min(H - 18, fy + uy * (len + 22)))
    return {
      path: `M${fx.toFixed(1)} ${fy.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)} A${len.toFixed(1)} ${len.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`,
      tipX,
      tipY,
      lblX,
      lblY,
    }
  }

  return (
    <>
      <VisualHeader title={v.title} subtitle={v.subtitle} portrait={portrait} />
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: portrait ? '1fr' : 'minmax(0, 1.35fr) minmax(0, 0.85fr)',
          gap: portrait ? 14 : 14,
          alignItems: 'center',
        }}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{
            width: '100%',
            height: '100%',
            maxHeight: portrait ? 450 : 300,
            display: 'block',
            background: '#FAFAF8',
            border: `1px solid ${LINE}`,
            borderRadius: 8,
          }}
        >
          <path d={`M${hx} ${hy} L${wallLeft[0].toFixed(1)} ${wallLeft[1].toFixed(1)} A${wallR.toFixed(1)} ${wallR.toFixed(1)} 0 0 1 ${wallRight[0].toFixed(1)} ${wallRight[1].toFixed(1)} Z`} fill="#E6DFD3" stroke="#CBD5E1" strokeWidth={1.5} />
          <path d={`M${hx} ${hy} L${warnLeft[0].toFixed(1)} ${warnLeft[1].toFixed(1)} A${warningR.toFixed(1)} ${warningR.toFixed(1)} 0 0 1 ${warnRight[0].toFixed(1)} ${warnRight[1].toFixed(1)} Z`} fill="#E3EFE6" />
          <path d={`M${hx} ${hy} L${dirtLeft[0].toFixed(1)} ${dirtLeft[1].toFixed(1)} A${(158 * SCALE).toFixed(1)} ${(158 * SCALE).toFixed(1)} 0 0 1 ${dirtRight[0].toFixed(1)} ${dirtRight[1].toFixed(1)} Z`} fill="#EDE3D5" />
          <polygon points={`${hx},${hy} ${b1x},${b1y} ${b2x},${b2y} ${b3x},${b3y}`} fill="#DFECE2" stroke="#FFFFFF" strokeWidth={1.5} />
          <line x1={hx} y1={hy} x2={wallLeft[0]} y2={wallLeft[1]} stroke="#FFFFFF" strokeWidth={1.6} />
          <line x1={hx} y1={hy} x2={wallRight[0]} y2={wallRight[1]} stroke="#FFFFFF" strokeWidth={1.6} />
          <rect x={b1x - 4} y={b1y - 4} width={8} height={8} transform={`rotate(45 ${b1x} ${b1y})`} fill="#FFFFFF" stroke="#64748B" strokeWidth={1} />
          <rect x={b2x - 4} y={b2y - 4} width={8} height={8} transform={`rotate(45 ${b2x} ${b2y})`} fill="#FFFFFF" stroke="#64748B" strokeWidth={1} />
          <rect x={b3x - 4} y={b3y - 4} width={8} height={8} transform={`rotate(45 ${b3x} ${b3y})`} fill="#FFFFFF" stroke="#64748B" strokeWidth={1} />
          <text x={b3x - 14} y={b3y + 10} textAnchor="end" fontSize={10} fontWeight={800} fill="#64748B">3B</text>
          <text x={b1x + 14} y={b1y + 10} textAnchor="start" fontSize={10} fontWeight={800} fill="#64748B">1B</text>
          <text x={hx} y={hy + 18} textAnchor="middle" fontSize={10} fontWeight={800} fill="#64748B">HOME</text>

          {(Object.keys(SHARE_FIELD_POS) as RangeCompassVisual['position'][]).map(other => {
            if (other === v.position) return null
            const [ox, oy] = toSvg(SHARE_FIELD_POS[other].x, SHARE_FIELD_POS[other].y)
            return (
              <g key={other} opacity={0.5}>
                <circle cx={ox} cy={oy} r={8} fill="#FFFFFF" stroke="#94A3B8" strokeWidth={1} />
                <text x={ox} y={oy + 3} textAnchor="middle" fontSize={7.5} fontWeight={700} fill="#64748B">{other}</text>
              </g>
            )
          })}

          {dirs.map(d => {
            const g = buildWedge(d.ux, d.uy, d.val)
            const fill = d.val > 0 ? 'rgba(232, 98, 44, 0.44)' : d.val < 0 ? 'rgba(43, 108, 176, 0.38)' : 'rgba(148, 163, 184, 0.28)'
            const stroke = d.val > 0 ? '#E8622C' : d.val < 0 ? '#2B6CB0' : '#94A3B8'
            return (
              <g key={d.key}>
                <path d={g.path} fill={fill} stroke={stroke} strokeWidth={1.8} />
                <line x1={fx} y1={fy} x2={g.tipX} y2={g.tipY} stroke={stroke} strokeWidth={2} strokeLinecap="round" />
                <rect x={g.lblX - 36} y={g.lblY - 12} width={72} height={24} rx={5} fill="rgba(255,255,255,0.96)" stroke={stroke} strokeWidth={1.4} />
                <text x={g.lblX} y={g.lblY - 1} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#52525B">{d.short}</text>
                <text x={g.lblX} y={g.lblY + 9.5} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={d.val > 0 ? '#C83B0E' : d.val < 0 ? '#2B6CB0' : INK}>
                  {fmtSigned(d.val)} OAA
                </text>
              </g>
            )
          })}

          <circle cx={fx} cy={fy} r={18} fill="#FFFFFF" stroke="#18181B" strokeWidth={2.2} />
          <text x={fx} y={fy - 2} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#52525B">{v.position}</text>
          <text x={fx} y={fy + 10} textAnchor="middle" fontSize={11.5} fontWeight={800} fill={(v.oaa ?? 0) > 0 ? '#C83B0E' : (v.oaa ?? 0) < 0 ? '#2B6CB0' : INK}>
            {fmtSigned(v.oaa)}
          </text>
        </svg>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: portrait ? 'repeat(2, minmax(0, 1fr))' : '1fr',
            gap: portrait ? 10 : 8,
          }}
        >
          {dirs.map(d => (
            <div
              key={`c-${d.key}`}
              style={{
                padding: portrait ? '10px 14px' : '8px 11px',
                borderRadius: 7,
                background: d.val > 0 ? '#FFF2EC' : d.val < 0 ? '#EFF6FF' : '#F4F4F5',
                border: `1px solid ${d.val > 0 ? '#FFD4C2' : d.val < 0 ? '#BFDBFE' : LINE}`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: portrait ? 11.5 : 10, fontWeight: 800, textTransform: 'uppercase', color: MUTE }}>{d.short}</div>
                <div style={{ fontSize: portrait ? 14 : 11.5, fontWeight: 700, color: INK, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {d.label}
                </div>
              </div>
              <div style={{ fontSize: portrait ? 19 : 15, fontWeight: 800, whiteSpace: 'nowrap', color: d.val > 0 ? '#C83B0E' : d.val < 0 ? '#2B6CB0' : INK }}>
                {fmtSigned(d.val)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ Header button rendered inside ProfileHeader */

export function ShareForXButton() {
  const ctx = useLabShare()
  if (!ctx?.spec) return null
  return (
    <button
      type="button"
      className="ph-btn"
      onClick={() => ctx.setOpen(true)}
      style={{
        background: BLUE_TINT,
        borderColor: 'rgba(29, 78, 216, 0.28)',
        color: BLUE_TEXT,
        gap: 7,
      }}
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
      <span>Share for X</span>
    </button>
  )
}
