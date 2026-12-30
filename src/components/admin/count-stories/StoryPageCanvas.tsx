'use client'

// src/components/admin/count-stories/StoryPageCanvas.tsx
//
// Calm, Apple-minimalist 1080x1350 Count Story page renderer.
// Styles come strictly from src/lib/count-stories/theme.ts (scoped to story pages only).
// Supports:
//   - exportMode: pure 1080x1350 capture DOM (no editor chrome, omits hidden & empty prompt blocks)
//   - interactive mode: click any text directly on the page to edit in place

import { useEffect, useRef, useState } from 'react'
import XMarkInline from '@/components/graphics/XMarkInline'
import type { StoryBlock, StoryContent, StoryPage } from '@/lib/count-stories/schema'
import { getStoryTheme, STORY_EXPORT_ATTRIBUTION, type StoryTheme } from '@/lib/count-stories/theme'
import { getEffectiveFootnote } from '@/lib/count-stories/checks'
import { isBlockRenderedInExport, measurePageLayout } from '@/lib/count-stories/layout-fit'
import { parseStoryParagraphs } from '@/lib/count-stories/markdown'

export interface StoryPageCanvasProps {
  content: StoryContent
  page: StoryPage
  pageIndex: number
  totalPages: number
  exportMode?: boolean
  selectedBlockId?: string | null
  onSelectBlock?: (blockId: string) => void
  onEditPageField?: (field: 'kicker' | 'headline' | 'intro', value: string) => void
  onEditHeroField?: (field: 'value' | 'label', value: string) => void
  onEditBlock?: (blockId: string, updater: (block: StoryBlock) => StoryBlock) => void
  onDomOverflowChange?: (overflowPx: number) => void
}

function fmtN(n?: number | null): string | null {
  if (n == null) return null
  return `n = ${n.toLocaleString('en-US')}`
}

function InlineRichText({ text, color }: { text: string; color: string }) {
  const paragraphs = parseStoryParagraphs(text)
  return (
    <>
      {paragraphs.map((tokens, pi) => (
        <p key={pi} style={{ margin: pi === 0 ? 0 : '14px 0 0', color }}>
          {tokens.map((tok, ti) => {
            if (tok.kind === 'bold') {
              return <strong key={ti} style={{ fontWeight: 600, color: '#1D1D1F' }}>{tok.text}</strong>
            }
            if (tok.kind === 'italic') {
              return <em key={ti} style={{ fontStyle: 'italic' }}>{tok.text}</em>
            }
            return <span key={ti}>{tok.text}</span>
          })}
        </p>
      ))}
    </>
  )
}

function ClickToEditText({
  value,
  placeholder,
  multiline,
  rich,
  exportMode,
  style,
  onSave,
}: {
  value: string
  placeholder: string
  multiline?: boolean
  rich?: boolean
  exportMode?: boolean
  style: React.CSSProperties
  onSave?: (next: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const inputRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null)

  useEffect(() => {
    if (editing) inputRef.current?.focus()
  }, [editing])

  if (exportMode || !onSave) {
    if (!value.trim()) return null
    return (
      <div style={style}>
        {rich ? <InlineRichText text={value} color={String(style.color ?? '#1D1D1F')} /> : value}
      </div>
    )
  }

  if (editing) {
    const commit = () => {
      setEditing(false)
      if (draft !== value) onSave(draft)
    }
    const editStyle: React.CSSProperties = {
      ...style,
      width: '100%',
      boxSizing: 'border-box',
      background: '#FFF7F4',
      border: '1px solid #FF5722',
      borderRadius: 8,
      padding: '6px 10px',
      outline: 'none',
      resize: 'none',
      fontFamily: 'inherit',
      display: 'block',
    }
    if (multiline) {
      return (
        <textarea
          ref={el => { inputRef.current = el }}
          value={draft}
          rows={Math.max(2, Math.min(8, draft.split('\n').length + 1))}
          onChange={e => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={e => {
            if (e.key === 'Escape') { setDraft(value); setEditing(false) }
          }}
          style={editStyle}
        />
      )
    }
    return (
      <input
        ref={el => { inputRef.current = el }}
        type="text"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') { setDraft(value); setEditing(false) }
        }}
        style={editStyle}
      />
    )
  }

  return (
    <div
      role="button"
      tabIndex={0}
      title="Click to edit text"
      onClick={e => {
        e.stopPropagation()
        setDraft(value)
        setEditing(true)
      }}
      onKeyDown={e => {
        if (e.key === 'Enter') {
          setDraft(value)
          setEditing(true)
        }
      }}
      style={{
        ...style,
        cursor: 'text',
        borderRadius: 6,
        minHeight: value.trim() ? undefined : 28,
        opacity: value.trim() ? 1 : 0.45,
      }}
    >
      {value.trim() ? (
        rich ? <InlineRichText text={value} color={String(style.color ?? '#1D1D1F')} /> : value
      ) : (
        placeholder
      )}
    </div>
  )
}

export default function StoryPageCanvas({
  content,
  page,
  pageIndex,
  totalPages,
  exportMode = false,
  selectedBlockId,
  onSelectBlock,
  onEditPageField,
  onEditHeroField,
  onEditBlock,
  onDomOverflowChange,
}: StoryPageCanvasProps) {
  const theme = getStoryTheme(content.theme)
  const layout = measurePageLayout(page, { forExport: true })
  const footnote = getEffectiveFootnote(content, page)
  const bodyRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!onDomOverflowChange || !bodyRef.current) return
    const el = bodyRef.current
    const check = () => {
      const extra = Math.max(0, Math.ceil(el.scrollHeight - el.clientHeight))
      onDomOverflowChange(extra)
    }
    check()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(check) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [page, content.footnote, onDomOverflowChange])

  const visibleBlocks = page.blocks.filter(block => {
    if (exportMode) return isBlockRenderedInExport(block)
    return !block.hidden
  })

  const pageNum = `${String(pageIndex + 1).padStart(2, '0')} / ${String(Math.max(1, totalPages)).padStart(2, '0')}`
  const bodySize = Math.max(theme.minBodyFontSize, layout.bodyFontSizePx)
  const chartScale = layout.chartScale

  const footParts = [
    footnote.source,
    footnote.sample,
    footnote.method,
    footnote.updated ? `Updated ${footnote.updated}` : '',
  ].filter(Boolean)

  return (
    <div
      data-story-page={page.id}
      style={{
        width: theme.width,
        height: theme.height,
        background: theme.bg,
        color: theme.ink,
        fontFamily: theme.fontFamily,
        fontVariantNumeric: 'tabular-nums',
        boxSizing: 'border-box',
        padding: `${theme.marginTop}px ${theme.marginX}px ${theme.marginBottom}px`,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        position: 'relative',
        WebkitFontSmoothing: 'antialiased',
      }}
    >
      {/* Top chrome: small x9 mark left, page number right */}
      <div
        style={{
          flex: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 38,
          marginBottom: 26,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: theme.ink }}>
          <XMarkInline />
          <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: '0.02em', color: theme.secondary, marginLeft: 4 }}>
            x9Lab
          </span>
        </div>
        <div style={{ fontSize: 16, fontWeight: 500, letterSpacing: '0.06em', color: theme.secondary }}>
          {pageNum}
        </div>
      </div>

      {/* Main flexible body (measured for overflow) */}
      <div
        ref={bodyRef}
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 22,
          overflow: 'hidden',
        }}
      >
        {/* Header section */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 'none' }}>
          {(page.kicker.trim() || !exportMode) && (
            <ClickToEditText
              value={page.kicker}
              placeholder="ADD KICKER"
              exportMode={exportMode}
              onSave={onEditPageField ? v => onEditPageField('kicker', v) : undefined}
              style={{
                fontSize: 15,
                fontWeight: 600,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: theme.accent,
                lineHeight: 1.2,
              }}
            />
          )}

          <ClickToEditText
            value={page.headline}
            placeholder="Write a crisp headline..."
            multiline
            exportMode={exportMode}
            onSave={onEditPageField ? v => onEditPageField('headline', v) : undefined}
            style={{
              fontSize: 48,
              fontWeight: 600,
              letterSpacing: '-0.032em',
              lineHeight: 1.09,
              color: theme.ink,
            }}
          />

          {(page.intro.trim() || !exportMode) && (
            <ClickToEditText
              value={page.intro}
              placeholder="Add an intro sentence..."
              multiline
              exportMode={exportMode}
              onSave={onEditPageField ? v => onEditPageField('intro', v) : undefined}
              style={{
                fontSize: 23,
                fontWeight: 400,
                lineHeight: 1.42,
                color: theme.secondary,
                marginTop: 2,
              }}
            />
          )}
        </div>

        {/* Hero metric */}
        {page.hero && (
          <div
            style={{
              flex: 'none',
              paddingTop: 14,
              paddingBottom: 18,
              borderTop: `1px solid ${theme.hairline}`,
              borderBottom: `1px solid ${theme.hairline}`,
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: 28,
            }}
          >
            <ClickToEditText
              value={page.hero.value}
              placeholder="0.0%"
              exportMode={exportMode}
              onSave={onEditHeroField ? v => onEditHeroField('value', v) : undefined}
              style={{
                fontSize: 92,
                fontWeight: 600,
                letterSpacing: '-0.045em',
                lineHeight: 0.96,
                color: theme.ink,
                whiteSpace: 'nowrap',
              }}
            />
            <div style={{ flex: 1, minWidth: 0, textAlign: 'right' }}>
              <ClickToEditText
                value={page.hero.label}
                placeholder="Describe this hero number"
                multiline
                exportMode={exportMode}
                onSave={onEditHeroField ? v => onEditHeroField('label', v) : undefined}
                style={{
                  fontSize: 21,
                  fontWeight: 500,
                  lineHeight: 1.32,
                  color: theme.ink,
                }}
              />
              {page.hero.n != null && (
                <div style={{ fontSize: 16, fontWeight: 500, color: theme.secondary, marginTop: 6 }}>
                  {fmtN(page.hero.n)}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Content blocks */}
        {visibleBlocks.map(block => {
          const isSelected = !exportMode && selectedBlockId === block.id
          return (
            <div
              key={block.id}
              onClick={exportMode ? undefined : () => onSelectBlock?.(block.id)}
              style={{
                flex: 'none',
                borderRadius: 12,
                outline: isSelected ? `2px solid ${theme.accent}` : 'none',
                outlineOffset: 6,
                cursor: exportMode ? 'default' : 'pointer',
              }}
            >
              <BlockView
                block={block}
                theme={theme}
                bodySize={bodySize}
                chartScale={chartScale}
                exportMode={exportMode}
                onEditBlock={onEditBlock}
              />
            </div>
          )
        })}
      </div>

      {/* Bottom footer */}
      <div
        style={{
          flex: 'none',
          marginTop: 22,
          paddingTop: 18,
          borderTop: `1px solid ${theme.hairline}`,
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 24,
        }}
      >
        <div style={{ fontSize: 14, lineHeight: 1.45, color: theme.secondary, flex: 1, minWidth: 0 }}>
          {footParts.join(' · ') || 'Add footnote details in the right panel'}
        </div>
        <div style={{ fontSize: 14, fontWeight: 500, color: theme.secondary, whiteSpace: 'nowrap', flex: 'none' }}>
          {STORY_EXPORT_ATTRIBUTION}
        </div>
      </div>
    </div>
  )
}

function BlockView({
  block,
  theme,
  bodySize,
  chartScale,
  exportMode,
  onEditBlock,
}: {
  block: StoryBlock
  theme: StoryTheme
  bodySize: number
  chartScale: number
  exportMode: boolean
  onEditBlock?: (blockId: string, updater: (b: StoryBlock) => StoryBlock) => void
}) {
  switch (block.type) {
    case 'text':
      return (
        <ClickToEditText
          value={block.body}
          placeholder="Click to write a paragraph..."
          multiline
          rich
          exportMode={exportMode}
          onSave={
            onEditBlock
              ? next => onEditBlock(block.id, b => (b.type === 'text' ? { ...b, author: 'george', body: next } : b))
              : undefined
          }
          style={{
            fontSize: bodySize,
            fontWeight: 400,
            lineHeight: 1.48,
            color: theme.ink,
          }}
        />
      )

    case 'prompt': {
      // In export mode, only body renders (empty prompts are already filtered out)
      if (exportMode) {
        return (
          <div style={{ fontSize: bodySize, fontWeight: 400, lineHeight: 1.48, color: theme.ink }}>
            <InlineRichText text={block.body} color={theme.ink} />
          </div>
        )
      }
      return (
        <div
          style={{
            background: block.body.trim() ? 'transparent' : theme.panel,
            border: block.body.trim() ? 'none' : `1px dashed ${theme.hairline}`,
            borderRadius: 12,
            padding: block.body.trim() ? 0 : '16px 20px',
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 600, color: theme.accent, marginBottom: 6, letterSpacing: '0.02em' }}>
            Prompt: {block.question}
          </div>
          <ClickToEditText
            value={block.body}
            placeholder="Click here to write your take (leave blank to omit from export)..."
            multiline
            rich
            exportMode={false}
            onSave={
              onEditBlock
                ? next => onEditBlock(block.id, b => (b.type === 'prompt' ? { ...b, author: 'george', body: next } : b))
                : undefined
            }
            style={{
              fontSize: bodySize,
              fontWeight: 400,
              lineHeight: 1.48,
              color: theme.ink,
            }}
          />
        </div>
      )
    }

    case 'stats':
      return (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${Math.min(4, Math.max(1, block.items.length))}, minmax(0, 1fr))`,
            gap: 16,
          }}
        >
          {block.items.slice(0, 4).map((item, idx) => (
            <div
              key={idx}
              style={{
                background: theme.panel,
                borderRadius: 14,
                padding: '18px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ fontSize: 15, fontWeight: 500, color: theme.secondary }}>{item.label}</div>
              <div style={{ fontSize: 40, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.05, color: theme.ink }}>
                {item.value}
              </div>
              <div style={{ fontSize: 14, color: theme.secondary }}>
                {[item.compare, fmtN(item.n)].filter(Boolean).join(' · ')}
              </div>
            </div>
          ))}
        </div>
      )

    case 'bars': {
      const vals = block.items.map(i => i.value)
      if (block.marker) vals.push(block.marker.value)
      const maxVal = Math.max(1, ...vals) * 1.08
      const barH = Math.max(9, Math.round(11 * chartScale))
      const rowGap = Math.max(12, Math.round(18 * chartScale))
      const markerPct = block.marker ? Math.max(0, Math.min(100, (block.marker.value / maxVal) * 100)) : null

      return (
        <div style={{ background: theme.panel, borderRadius: 16, padding: `${Math.round(22 * chartScale)}px 26px` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16, gap: 12 }}>
            <div style={{ fontSize: 19, fontWeight: 600, letterSpacing: '-0.015em', color: theme.ink }}>
              {block.title}
            </div>
            {block.marker && (
              <div style={{ fontSize: 14, fontWeight: 500, color: theme.secondary }}>
                {block.marker.label}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: rowGap, position: 'relative' }}>
            {block.items.map((item, idx) => {
              const pct = Math.max(2, Math.min(100, (item.value / maxVal) * 100))
              return (
                <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                    <span style={{ fontSize: 18, fontWeight: item.highlight ? 600 : 500, color: theme.ink }}>
                      {item.label}
                    </span>
                    <span style={{ fontSize: 18, fontWeight: 600, color: item.highlight ? theme.accent : theme.ink }}>
                      {item.display}
                      {item.n != null && (
                        <span style={{ fontSize: 14, fontWeight: 400, color: theme.secondary, marginLeft: 8 }}>
                          {fmtN(item.n)}
                        </span>
                      )}
                    </span>
                  </div>
                  <div style={{ position: 'relative', height: barH, background: theme.barTrack, borderRadius: 999 }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: item.highlight ? theme.accent : '#1D1D1F',
                        opacity: item.highlight ? 1 : 0.72,
                      }}
                    />
                    {markerPct != null && (
                      <div
                        style={{
                          position: 'absolute',
                          left: `${markerPct}%`,
                          top: -4,
                          bottom: -4,
                          width: 2,
                          background: theme.secondary,
                          opacity: 0.65,
                        }}
                      />
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )
    }

    case 'ranking': {
      const vals = block.rows.map(r => r.value)
      if (block.marker) vals.push(block.marker.value)
      const maxVal = Math.max(1, ...vals) * 1.08
      const markerPct = block.marker ? Math.max(0, Math.min(100, (block.marker.value / maxVal) * 100)) : null

      return (
        <div style={{ background: theme.panel, borderRadius: 16, padding: `${Math.round(22 * chartScale)}px 26px` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14, gap: 12 }}>
            <div style={{ fontSize: 19, fontWeight: 600, letterSpacing: '-0.015em', color: theme.ink }}>
              {block.title}
            </div>
            <div style={{ fontSize: 14, fontWeight: 500, color: theme.secondary }}>
              {block.marker ? `${block.metric} · ${block.marker.label}` : block.metric}
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {block.rows.map((row, idx) => {
              const pct = Math.max(3, Math.min(100, (row.value / maxVal) * 100))
              const isLead = idx === 0
              return (
                <div
                  key={idx}
                  style={{
                    paddingTop: idx === 0 ? 0 : Math.round(14 * chartScale),
                    paddingBottom: idx === block.rows.length - 1 ? 0 : Math.round(14 * chartScale),
                    borderTop: idx === 0 ? 'none' : `1px solid ${theme.hairline}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 7,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, minWidth: 0 }}>
                      <span style={{ fontSize: 15, fontWeight: 600, color: isLead ? theme.accent : theme.secondary, width: 22 }}>
                        {idx + 1}
                      </span>
                      <span style={{ fontSize: 20, fontWeight: 600, color: theme.ink }}>{row.name}</span>
                      {row.team && (
                        <span style={{ fontSize: 15, fontWeight: 500, color: theme.secondary }}>{row.team}</span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, whiteSpace: 'nowrap' }}>
                      {row.extra?.map((ex, ei) => (
                        <span key={ei} style={{ fontSize: 15, color: theme.secondary }}>
                          {ex.label}: <strong style={{ color: theme.ink, fontWeight: 600 }}>{ex.display}</strong>
                        </span>
                      ))}
                      <span style={{ fontSize: 22, fontWeight: 600, color: isLead ? theme.accent : theme.ink }}>
                        {row.display}
                      </span>
                      {row.n != null && (
                        <span style={{ fontSize: 14, color: theme.secondary }}>{fmtN(row.n)}</span>
                      )}
                    </div>
                  </div>
                  <div style={{ position: 'relative', height: 8, background: theme.barTrack, borderRadius: 999 }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: isLead ? theme.accent : '#1D1D1F',
                        opacity: isLead ? 1 : 0.42,
                      }}
                    />
                    {markerPct != null && (
                      <div
                        style={{
                          position: 'absolute',
                          left: `${markerPct}%`,
                          top: -3,
                          bottom: -3,
                          width: 2,
                          background: theme.secondary,
                          opacity: 0.65,
                        }}
                      />
                    )}
                  </div>
                  {(row.note?.trim() || !exportMode) && (
                    <ClickToEditText
                      value={row.note ?? ''}
                      placeholder="Add a note on this pitcher..."
                      exportMode={exportMode}
                      onSave={
                        onEditBlock
                          ? next =>
                              onEditBlock(block.id, b => {
                                if (b.type !== 'ranking') return b
                                return {
                                  ...b,
                                  author: 'george',
                                  rows: b.rows.map((r, ri) => (ri === idx ? { ...r, note: next } : r)),
                                }
                              })
                          : undefined
                      }
                      style={{
                        fontSize: 16,
                        lineHeight: 1.4,
                        color: theme.secondary,
                        paddingLeft: 32,
                      }}
                    />
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )
    }

    case 'trend': {
      const svgW = 884
      const svgH = Math.max(135, Math.round(188 * chartScale))
      const padL = 54
      const padR = 54
      const padT = 36
      const padB = 40
      const pts = block.points
      const ys = pts.map(p => p.y)
      const minRaw = Math.min(...ys)
      const maxRaw = Math.max(...ys)
      const span = Math.max(0.5, maxRaw - minRaw)
      const yMin = block.startAtZero ? 0 : minRaw - span * 0.45
      const yMax = maxRaw + span * 0.35

      const coords = pts.map((pt, i) => {
        const x =
          pts.length === 1
            ? svgW / 2
            : padL + (i / (pts.length - 1)) * (svgW - padL - padR)
        const y = padT + (1 - (pt.y - yMin) / Math.max(0.001, yMax - yMin)) * (svgH - padT - padB)
        return { ...pt, px: x, py: y }
      })
      const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.px.toFixed(1)} ${c.py.toFixed(1)}`).join(' ')

      return (
        <div style={{ background: theme.panel, borderRadius: 16, padding: `${Math.round(22 * chartScale)}px 26px` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
            <div style={{ fontSize: 19, fontWeight: 600, letterSpacing: '-0.015em', color: theme.ink }}>
              {block.title}
            </div>
            {!block.startAtZero && (
              <div style={{ fontSize: 13.5, fontWeight: 500, color: theme.secondary }}>
                Axis zoomed (non-zero baseline)
              </div>
            )}
          </div>
          <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: svgH, display: 'block', overflow: 'visible' }}>
            {/* Baseline */}
            <line
              x1={padL}
              y1={svgH - padB}
              x2={svgW - padR}
              y2={svgH - padB}
              stroke={theme.hairline}
              strokeWidth={1.5}
            />
            {coords.length >= 2 && (
              <path
                d={pathD}
                fill="none"
                stroke={theme.accent}
                strokeWidth={3.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {coords.map((c, i) => (
              <g key={i}>
                <circle cx={c.px} cy={c.py} r={6.5} fill={theme.bg} stroke={theme.accent} strokeWidth={3.5} />
                <text
                  x={c.px}
                  y={c.py - 16}
                  textAnchor="middle"
                  fontSize={21}
                  fontWeight={600}
                  fill={theme.ink}
                >
                  {c.display}
                </text>
                <text
                  x={c.px}
                  y={svgH - 12}
                  textAnchor="middle"
                  fontSize={16}
                  fontWeight={500}
                  fill={theme.secondary}
                >
                  {c.x}
                  {c.n != null ? ` (${fmtN(c.n)})` : ''}
                </text>
              </g>
            ))}
          </svg>
        </div>
      )
    }

    case 'compare':
      return (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
          {[
            { side: block.left, accent: true },
            { side: block.right, accent: false },
          ].map(({ side, accent }, si) => (
            <div
              key={si}
              style={{
                background: theme.panel,
                borderRadius: 16,
                padding: '22px 26px',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: accent ? theme.accent : theme.secondary,
                }}
              >
                {side.title}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {side.items.map((item, ii) => (
                  <div
                    key={ii}
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      justifyContent: 'space-between',
                      gap: 12,
                      paddingTop: ii === 0 ? 0 : 12,
                      borderTop: ii === 0 ? 'none' : `1px solid ${theme.hairline}`,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 19, fontWeight: 500, color: theme.ink }}>{item.label}</div>
                      {(item.detail || item.n != null) && (
                        <div style={{ fontSize: 14, color: theme.secondary, marginTop: 2 }}>
                          {[item.detail, fmtN(item.n)].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: 32,
                        fontWeight: 600,
                        letterSpacing: '-0.03em',
                        color: accent ? theme.ink : theme.secondary,
                      }}
                    >
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )

    case 'zone': {
      const maxX = Math.max(2, ...block.cells.map(c => c.x))
      const maxY = Math.max(2, ...block.cells.map(c => c.y))
      const cols = maxX + 1
      const rows = maxY + 1
      const cellMap = new Map(block.cells.map(c => [`${c.x}:${c.y}`, c]))
      const maxVal = Math.max(1, ...block.cells.map(c => c.value))
      const gridSize = Math.max(156, Math.round(212 * chartScale))

      return (
        <div
          style={{
            background: theme.panel,
            borderRadius: 16,
            padding: `${Math.round(22 * chartScale)}px 26px`,
            display: 'flex',
            alignItems: 'center',
            gap: 32,
          }}
        >
          <div
            style={{
              width: gridSize,
              height: gridSize,
              flex: 'none',
              display: 'grid',
              gridTemplateColumns: `repeat(${cols}, 1fr)`,
              gridTemplateRows: `repeat(${rows}, 1fr)`,
              gap: 4,
              padding: 4,
              border: `2px solid ${theme.ink}`,
              borderRadius: 8,
              background: theme.bg,
            }}
          >
            {Array.from({ length: rows }, (_, y) =>
              Array.from({ length: cols }, (_, x) => {
                const cell = cellMap.get(`${x}:${y}`)
                const val = cell?.value ?? 0
                const intensity = Math.max(0.08, Math.min(1, val / maxVal))
                const isHigh = intensity > 0.65
                return (
                  <div
                    key={`${x}-${y}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 4,
                      background: `rgba(255, 87, 34, ${(intensity * 0.85).toFixed(2)})`,
                      color: isHigh ? '#FFFFFF' : theme.ink,
                      fontSize: 18,
                      fontWeight: 600,
                    }}
                  >
                    {cell?.display ?? `${val}%`}
                  </div>
                )
              }),
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 21, fontWeight: 600, letterSpacing: '-0.02em', color: theme.ink }}>
              {block.title}
            </div>
            {block.caption && (
              <div style={{ fontSize: 18, lineHeight: 1.45, color: theme.secondary }}>{block.caption}</div>
            )}
            {block.n != null && (
              <div style={{ fontSize: 15, fontWeight: 500, color: theme.secondary, marginTop: 4 }}>
                {fmtN(block.n)}
              </div>
            )}
          </div>
        </div>
      )
    }

    case 'image': {
      const imgH = Math.max(150, Math.round(240 * chartScale))
      return (
        <div style={{ background: theme.panel, borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {block.url ? (
            /* eslint-disable-next-line @next/next/no-img-element -- captured via html-to-image */
            <img
              src={block.url}
              alt={block.caption || 'Story visual'}
              crossOrigin="anonymous"
              style={{ width: '100%', height: imgH, objectFit: 'contain', borderRadius: 10, background: theme.bg, display: 'block' }}
            />
          ) : (
            <div
              style={{
                width: '100%',
                height: imgH,
                borderRadius: 10,
                border: `1px dashed ${theme.hairline}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 17,
                color: theme.secondary,
              }}
            >
              Upload or paste an image URL in the right panel
            </div>
          )}
          {(block.caption || block.credit) && (
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 15, color: theme.secondary }}>
              <span>{block.caption}</span>
              {block.credit && <span style={{ whiteSpace: 'nowrap' }}>{block.credit}</span>}
            </div>
          )}
        </div>
      )
    }

    case 'takeaway':
      return (
        <div
          style={{
            background: theme.panel,
            borderRadius: 16,
            padding: '22px 26px',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: theme.accent }}>
            {block.label}
          </div>
          <ClickToEditText
            value={block.body}
            placeholder="Write a closing takeaway..."
            multiline
            rich
            exportMode={exportMode}
            onSave={
              onEditBlock
                ? next => onEditBlock(block.id, b => (b.type === 'takeaway' ? { ...b, author: 'george', body: next } : b))
                : undefined
            }
            style={{
              fontSize: Math.max(theme.minBodyFontSize, bodySize - 1),
              fontWeight: 500,
              lineHeight: 1.44,
              color: theme.ink,
            }}
          />
        </div>
      )
  }
}
