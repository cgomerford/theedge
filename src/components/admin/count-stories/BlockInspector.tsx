'use client'

// src/components/admin/count-stories/BlockInspector.tsx
//
// Right-panel property editor for all 10 Count Story block types.
// Every edit marks the block author as 'george' so future assistant merges never overwrite it.

import { useState } from 'react'
import type { StoryBlock } from '@/lib/count-stories/schema'

function parseOptionalInt(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim()
  if (!cleaned) return null
  const num = Number.parseInt(cleaned, 10)
  return Number.isFinite(num) && num >= 0 ? num : null
}

function parseNumber(raw: string, fallback = 0): number {
  const num = Number.parseFloat(raw)
  return Number.isFinite(num) ? num : fallback
}

export default function BlockInspector({
  block,
  index,
  total,
  onChange,
  onMove,
  onDuplicate,
  onToggleHidden,
  onDelete,
}: {
  block: StoryBlock
  index: number
  total: number
  onChange: (next: StoryBlock) => void
  onMove: (delta: -1 | 1) => void
  onDuplicate: () => void
  onToggleHidden: () => void
  onDelete: () => void
}) {
  const [uploading, setUploading] = useState(false)
  const [uploadErr, setUploadErr] = useState('')

  const patch = (updater: (b: StoryBlock) => StoryBlock) => {
    const next = updater(block)
    onChange({ ...next, author: 'george' })
  }

  async function handleImageUpload(file: File) {
    setUploading(true)
    setUploadErr('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok || !data.url) throw new Error(data.error || 'Upload failed')
      patch(b => (b.type === 'image' ? { ...b, url: data.url } : b))
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {/* Block header toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingBottom: 8, borderBottom: '1px solid #1A1A1A14' }}>
        <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#1A1A1A' }}>
          {block.type} <span style={{ color: block.author === 'george' ? '#C83B0E' : '#6b6b66', fontWeight: 600 }}>· {block.author}</span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button type="button" disabled={index === 0} onClick={() => onMove(-1)} style={miniBtn} title="Move up">↑</button>
          <button type="button" disabled={index === total - 1} onClick={() => onMove(1)} style={miniBtn} title="Move down">↓</button>
          <button type="button" onClick={onDuplicate} style={miniBtn} title="Duplicate block">Dup</button>
          <button type="button" onClick={onToggleHidden} style={miniBtn}>
            {block.hidden ? 'Show' : 'Hide'}
          </button>
          <button type="button" onClick={onDelete} style={{ ...miniBtn, color: '#9A2B08' }}>Del</button>
        </div>
      </div>

      {/* Type-specific fields */}
      {block.type === 'text' && (
        <label style={lbl}>
          <span>Body (paragraphs, **bold**, *italic*)</span>
          <textarea
            rows={5}
            value={block.body}
            onChange={e => patch(b => (b.type === 'text' ? { ...b, body: e.target.value } : b))}
            style={input}
          />
        </label>
      )}

      {block.type === 'prompt' && (
        <>
          <label style={lbl}>
            <span>Assistant prompt question (not exported)</span>
            <input
              type="text"
              value={block.question}
              onChange={e => patch(b => (b.type === 'prompt' ? { ...b, question: e.target.value } : b))}
              style={input}
            />
          </label>
          <label style={lbl}>
            <span>Your answer (exported when non-empty)</span>
            <textarea
              rows={4}
              value={block.body}
              placeholder="Leave blank to omit from PNG export..."
              onChange={e => patch(b => (b.type === 'prompt' ? { ...b, body: e.target.value } : b))}
              style={input}
            />
          </label>
        </>
      )}

      {block.type === 'takeaway' && (
        <>
          <label style={lbl}>
            <span>Label</span>
            <input
              type="text"
              value={block.label}
              onChange={e => patch(b => (b.type === 'takeaway' ? { ...b, label: e.target.value } : b))}
              style={input}
            />
          </label>
          <label style={lbl}>
            <span>Body</span>
            <textarea
              rows={3}
              value={block.body}
              onChange={e => patch(b => (b.type === 'takeaway' ? { ...b, body: e.target.value } : b))}
              style={input}
            />
          </label>
        </>
      )}

      {block.type === 'stats' && (
        <div style={{ display: 'grid', gap: 8 }}>
          {block.items.map((item, i) => (
            <div key={i} style={subCard}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 6 }}>
                <input
                  type="text"
                  placeholder="Label"
                  value={item.label}
                  onChange={e => patch(b => b.type !== 'stats' ? b : {
                    ...b,
                    items: b.items.map((it, idx) => idx === i ? { ...it, label: e.target.value } : it),
                  })}
                  style={input}
                />
                <input
                  type="text"
                  placeholder="Value"
                  value={item.value}
                  onChange={e => patch(b => b.type !== 'stats' ? b : {
                    ...b,
                    items: b.items.map((it, idx) => idx === i ? { ...it, value: e.target.value } : it),
                  })}
                  style={input}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '95px 1fr auto', gap: 6 }}>
                <input
                  type="text"
                  placeholder="n"
                  value={item.n ?? ''}
                  onChange={e => patch(b => b.type !== 'stats' ? b : {
                    ...b,
                    items: b.items.map((it, idx) => idx === i ? { ...it, n: parseOptionalInt(e.target.value) } : it),
                  })}
                  style={input}
                />
                <input
                  type="text"
                  placeholder="Compare note (optional)"
                  value={item.compare ?? ''}
                  onChange={e => patch(b => b.type !== 'stats' ? b : {
                    ...b,
                    items: b.items.map((it, idx) => idx === i ? { ...it, compare: e.target.value || undefined } : it),
                  })}
                  style={input}
                />
                <button
                  type="button"
                  onClick={() => patch(b => b.type !== 'stats' ? b : { ...b, items: b.items.filter((_, idx) => idx !== i) })}
                  style={miniBtn}
                >
                  ×
                </button>
              </div>
            </div>
          ))}
          {block.items.length < 4 && (
            <button
              type="button"
              onClick={() => patch(b => b.type !== 'stats' ? b : {
                ...b,
                items: [...b.items, { label: 'Metric', value: '0.0%', n: 100 }],
              })}
              style={miniBtn}
            >
              + Add stat (max 4)
            </button>
          )}
        </div>
      )}

      {block.type === 'bars' && (
        <div style={{ display: 'grid', gap: 8 }}>
          <label style={lbl}>
            <span>Chart title</span>
            <input
              type="text"
              value={block.title}
              onChange={e => patch(b => (b.type === 'bars' ? { ...b, title: e.target.value } : b))}
              style={input}
            />
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '85px 1fr', gap: 6 }}>
            <input
              type="number"
              step="0.1"
              placeholder="Marker #"
              value={block.marker?.value ?? ''}
              onChange={e => patch(b => {
                if (b.type !== 'bars') return b
                if (!e.target.value.trim()) return { ...b, marker: undefined }
                return { ...b, marker: { value: parseNumber(e.target.value), label: b.marker?.label ?? 'MLB avg' } }
              })}
              style={input}
            />
            <input
              type="text"
              placeholder="Marker label (optional)"
              value={block.marker?.label ?? ''}
              onChange={e => patch(b => {
                if (b.type !== 'bars') return b
                if (!e.target.value.trim() && b.marker == null) return b
                return { ...b, marker: { value: b.marker?.value ?? 50, label: e.target.value } }
              })}
              style={input}
            />
          </div>
          {block.items.map((item, i) => (
            <div key={i} style={subCard}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 68px 72px', gap: 5 }}>
                <input
                  type="text"
                  placeholder="Label"
                  value={item.label}
                  onChange={e => patch(b => b.type !== 'bars' ? b : {
                    ...b,
                    items: b.items.map((it, idx) => idx === i ? { ...it, label: e.target.value } : it),
                  })}
                  style={input}
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Val"
                  value={item.value}
                  onChange={e => patch(b => b.type !== 'bars' ? b : {
                    ...b,
                    items: b.items.map((it, idx) => idx === i ? { ...it, value: parseNumber(e.target.value) } : it),
                  })}
                  style={input}
                />
                <input
                  type="text"
                  placeholder="Display"
                  value={item.display}
                  onChange={e => patch(b => b.type !== 'bars' ? b : {
                    ...b,
                    items: b.items.map((it, idx) => idx === i ? { ...it, display: e.target.value } : it),
                  })}
                  style={input}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <input
                  type="text"
                  placeholder="n"
                  value={item.n ?? ''}
                  onChange={e => patch(b => b.type !== 'bars' ? b : {
                    ...b,
                    items: b.items.map((it, idx) => idx === i ? { ...it, n: parseOptionalInt(e.target.value) } : it),
                  })}
                  style={{ ...input, width: 95 }}
                />
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(item.highlight)}
                    onChange={e => patch(b => b.type !== 'bars' ? b : {
                      ...b,
                      items: b.items.map((it, idx) => idx === i ? { ...it, highlight: e.target.checked } : it),
                    })}
                  />
                  Accent
                </label>
                <button
                  type="button"
                  onClick={() => patch(b => b.type !== 'bars' ? b : { ...b, items: b.items.filter((_, idx) => idx !== i) })}
                  style={miniBtn}
                >
                  ×
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => patch(b => b.type !== 'bars' ? b : {
              ...b,
              items: [...b.items, { label: 'New bar', value: 55, display: '55.0%', n: 300 }],
            })}
            style={miniBtn}
          >
            + Add bar
          </button>
        </div>
      )}

      {block.type === 'ranking' && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 6 }}>
            <input
              type="text"
              placeholder="Ranking title"
              value={block.title}
              onChange={e => patch(b => (b.type === 'ranking' ? { ...b, title: e.target.value } : b))}
              style={input}
            />
            <input
              type="text"
              placeholder="Metric"
              value={block.metric}
              onChange={e => patch(b => (b.type === 'ranking' ? { ...b, metric: e.target.value } : b))}
              style={input}
            />
          </div>
          {block.rows.map((row, i) => (
            <div key={i} style={subCard}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 56px 64px', gap: 5 }}>
                <input
                  type="text"
                  placeholder="Player name"
                  value={row.name}
                  onChange={e => patch(b => b.type !== 'ranking' ? b : {
                    ...b,
                    rows: b.rows.map((r, idx) => idx === i ? { ...r, name: e.target.value } : r),
                  })}
                  style={input}
                />
                <input
                  type="text"
                  placeholder="Team"
                  value={row.team ?? ''}
                  onChange={e => patch(b => b.type !== 'ranking' ? b : {
                    ...b,
                    rows: b.rows.map((r, idx) => idx === i ? { ...r, team: e.target.value || undefined } : r),
                  })}
                  style={input}
                />
                <input
                  type="text"
                  placeholder="Disp"
                  value={row.display}
                  onChange={e => patch(b => b.type !== 'ranking' ? b : {
                    ...b,
                    rows: b.rows.map((r, idx) => idx === i ? { ...r, display: e.target.value } : r),
                  })}
                  style={input}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '70px 90px auto', gap: 5 }}>
                <input
                  type="number"
                  step="0.1"
                  placeholder="Val"
                  value={row.value}
                  onChange={e => patch(b => b.type !== 'ranking' ? b : {
                    ...b,
                    rows: b.rows.map((r, idx) => idx === i ? { ...r, value: parseNumber(e.target.value) } : r),
                  })}
                  style={input}
                />
                <input
                  type="text"
                  placeholder="n"
                  value={row.n ?? ''}
                  onChange={e => patch(b => b.type !== 'ranking' ? b : {
                    ...b,
                    rows: b.rows.map((r, idx) => idx === i ? { ...r, n: parseOptionalInt(e.target.value) } : r),
                  })}
                  style={input}
                />
                <button
                  type="button"
                  onClick={() => patch(b => b.type !== 'ranking' ? b : { ...b, rows: b.rows.filter((_, idx) => idx !== i) })}
                  style={miniBtn}
                >
                  ×
                </button>
              </div>
              <input
                type="text"
                placeholder="Optional note on this pitcher..."
                value={row.note ?? ''}
                onChange={e => patch(b => b.type !== 'ranking' ? b : {
                  ...b,
                  rows: b.rows.map((r, idx) => idx === i ? { ...r, note: e.target.value } : r),
                })}
                style={input}
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() => patch(b => b.type !== 'ranking' ? b : {
              ...b,
              rows: [...b.rows, { name: 'New Pitcher', team: 'MLB', value: 62, display: '62.0%', n: 400, note: '' }],
            })}
            style={miniBtn}
          >
            + Add row
          </button>
        </div>
      )}

      {block.type === 'trend' && (
        <div style={{ display: 'grid', gap: 8 }}>
          <label style={lbl}>
            <span>Trend title</span>
            <input
              type="text"
              value={block.title}
              onChange={e => patch(b => (b.type === 'trend' ? { ...b, title: e.target.value } : b))}
              style={input}
            />
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
            <input
              type="checkbox"
              checked={block.startAtZero}
              onChange={e => patch(b => (b.type === 'trend' ? { ...b, startAtZero: e.target.checked } : b))}
            />
            Start Y-axis at zero (unchecked auto-adds footnote disclosure)
          </label>
          {block.points.map((pt, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '64px 64px 72px 84px auto', gap: 4 }}>
              <input
                type="text"
                placeholder="X"
                value={pt.x}
                onChange={e => patch(b => b.type !== 'trend' ? b : {
                  ...b,
                  points: b.points.map((p, idx) => idx === i ? { ...p, x: e.target.value } : p),
                })}
                style={input}
              />
              <input
                type="number"
                step="0.1"
                placeholder="Y"
                value={pt.y}
                onChange={e => patch(b => b.type !== 'trend' ? b : {
                  ...b,
                  points: b.points.map((p, idx) => idx === i ? { ...p, y: parseNumber(e.target.value) } : p),
                })}
                style={input}
              />
              <input
                type="text"
                placeholder="Disp"
                value={pt.display}
                onChange={e => patch(b => b.type !== 'trend' ? b : {
                  ...b,
                  points: b.points.map((p, idx) => idx === i ? { ...p, display: e.target.value } : p),
                })}
                style={input}
              />
              <input
                type="text"
                placeholder="n"
                value={pt.n ?? ''}
                onChange={e => patch(b => b.type !== 'trend' ? b : {
                  ...b,
                  points: b.points.map((p, idx) => idx === i ? { ...p, n: parseOptionalInt(e.target.value) } : p),
                })}
                style={input}
              />
              <button
                type="button"
                onClick={() => patch(b => b.type !== 'trend' ? b : { ...b, points: b.points.filter((_, idx) => idx !== i) })}
                style={miniBtn}
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => patch(b => b.type !== 'trend' ? b : {
              ...b,
              points: [...b.points, { x: '2026', y: 31.8, display: '31.8%', n: 180000 }],
            })}
            style={miniBtn}
          >
            + Add point
          </button>
        </div>
      )}

      {block.type === 'compare' && (
        <div style={{ display: 'grid', gap: 10 }}>
          {(['left', 'right'] as const).map(sideKey => {
            const side = block[sideKey]
            return (
              <div key={sideKey} style={subCard}>
                <input
                  type="text"
                  value={side.title}
                  onChange={e => patch(b => b.type !== 'compare' ? b : {
                    ...b,
                    [sideKey]: { ...b[sideKey], title: e.target.value },
                  })}
                  style={{ ...input, fontWeight: 700 }}
                />
                {side.items.map((item, i) => (
                  <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 68px 78px auto', gap: 4 }}>
                    <input
                      type="text"
                      placeholder="Label"
                      value={item.label}
                      onChange={e => patch(b => b.type !== 'compare' ? b : {
                        ...b,
                        [sideKey]: {
                          ...b[sideKey],
                          items: b[sideKey].items.map((it, idx) => idx === i ? { ...it, label: e.target.value } : it),
                        },
                      })}
                      style={input}
                    />
                    <input
                      type="text"
                      placeholder="Val"
                      value={item.value}
                      onChange={e => patch(b => b.type !== 'compare' ? b : {
                        ...b,
                        [sideKey]: {
                          ...b[sideKey],
                          items: b[sideKey].items.map((it, idx) => idx === i ? { ...it, value: e.target.value } : it),
                        },
                      })}
                      style={input}
                    />
                    <input
                      type="text"
                      placeholder="n"
                      value={item.n ?? ''}
                      onChange={e => patch(b => b.type !== 'compare' ? b : {
                        ...b,
                        [sideKey]: {
                          ...b[sideKey],
                          items: b[sideKey].items.map((it, idx) => idx === i ? { ...it, n: parseOptionalInt(e.target.value) } : it),
                        },
                      })}
                      style={input}
                    />
                    <button
                      type="button"
                      onClick={() => patch(b => b.type !== 'compare' ? b : {
                        ...b,
                        [sideKey]: { ...b[sideKey], items: b[sideKey].items.filter((_, idx) => idx !== i) },
                      })}
                      style={miniBtn}
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => patch(b => b.type !== 'compare' ? b : {
                    ...b,
                    [sideKey]: { ...b[sideKey], items: [...b[sideKey].items, { label: 'Metric', value: '0.0%', n: 1000 }] },
                  })}
                  style={miniBtn}
                >
                  + Add {sideKey} row
                </button>
              </div>
            )
          })}
        </div>
      )}

      {block.type === 'zone' && (
        <div style={{ display: 'grid', gap: 8 }}>
          <input
            type="text"
            placeholder="Zone title"
            value={block.title}
            onChange={e => patch(b => (b.type === 'zone' ? { ...b, title: e.target.value } : b))}
            style={input}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 6 }}>
            <input
              type="text"
              placeholder="Caption"
              value={block.caption}
              onChange={e => patch(b => (b.type === 'zone' ? { ...b, caption: e.target.value } : b))}
              style={input}
            />
            <input
              type="text"
              placeholder="n"
              value={block.n ?? ''}
              onChange={e => patch(b => (b.type === 'zone' ? { ...b, n: parseOptionalInt(e.target.value) } : b))}
              style={input}
            />
          </div>
          <div style={{ fontSize: 11, color: '#6b6b66' }}>3x3 zone values (top-left to bottom-right)</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
            {[0, 1, 2].flatMap(y =>
              [0, 1, 2].map(x => {
                const existing = block.cells.find(c => c.x === x && c.y === y)
                return (
                  <input
                    key={`${x}-${y}`}
                    type="number"
                    step="0.1"
                    value={existing?.value ?? 0}
                    onChange={e => {
                      const val = parseNumber(e.target.value)
                      patch(b => {
                        if (b.type !== 'zone') return b
                        const rest = b.cells.filter(c => !(c.x === x && c.y === y))
                        return { ...b, cells: [...rest, { x, y, value: val }] }
                      })
                    }}
                    style={{ ...input, textAlign: 'center' }}
                  />
                )
              }),
            )}
          </div>
        </div>
      )}

      {block.type === 'image' && (
        <div style={{ display: 'grid', gap: 8 }}>
          <label style={lbl}>
            <span>Image URL</span>
            <input
              type="text"
              placeholder="https://..."
              value={block.url}
              onChange={e => patch(b => (b.type === 'image' ? { ...b, url: e.target.value } : b))}
              style={input}
            />
          </label>
          <label style={{ ...miniBtn, display: 'inline-flex', justifyContent: 'center', cursor: 'pointer', padding: '6px 10px' }}>
            {uploading ? 'Uploading...' : 'Upload image (GCS)'}
            <input
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              disabled={uploading}
              onChange={e => {
                const file = e.target.files?.[0]
                if (file) void handleImageUpload(file)
              }}
            />
          </label>
          {uploadErr && <div style={{ fontSize: 12, color: '#9A2B08' }}>{uploadErr}</div>}
          <input
            type="text"
            placeholder="Caption"
            value={block.caption}
            onChange={e => patch(b => (b.type === 'image' ? { ...b, caption: e.target.value } : b))}
            style={input}
          />
          <input
            type="text"
            placeholder="Credit"
            value={block.credit}
            onChange={e => patch(b => (b.type === 'image' ? { ...b, credit: e.target.value } : b))}
            style={input}
          />
        </div>
      )}
    </div>
  )
}

const lbl: React.CSSProperties = {
  display: 'grid',
  gap: 4,
  fontSize: 11.5,
  fontWeight: 600,
  color: '#5b5347',
}

const input: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '6px 8px',
  borderRadius: 5,
  border: '1px solid #1A1A1A24',
  background: '#FFFFFF',
  fontSize: 12.5,
  fontFamily: 'inherit',
  color: '#1A1A1A',
}

const subCard: React.CSSProperties = {
  border: '1px solid #1A1A1A16',
  background: '#FAF8F3',
  borderRadius: 6,
  padding: 8,
  display: 'grid',
  gap: 6,
}

const miniBtn: React.CSSProperties = {
  minHeight: 26,
  padding: '0 7px',
  borderRadius: 4,
  border: '1px solid #1A1A1A22',
  background: '#FFFFFF',
  color: '#1A1A1A',
  fontSize: 11.5,
  fontWeight: 600,
  fontFamily: 'inherit',
  cursor: 'pointer',
}
