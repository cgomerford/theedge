'use client'

// src/components/me/nerve/MeAnalysisNotebook.tsx
//
// Analysis Notebook & Saved Tool Workspace for My x9Lab:
// Write structured scouting memos, quote live x9Lab tools (Pitching Lab Shape,
// Location Lab, Arsenal, Trends, Batting Lab, Team Dugout), bring in external
// analytics tools (Baseball Savant, MLB Film Room, custom URLs), persist to Cloud SQL
// (/api/me/notes), and manage Saved Trend Charts side by side.
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { C, SANS } from '@/components/team/ui'
import { labPath } from '@/lib/player-slug'
import SavedCharts from '@/components/me/SavedCharts'
import type { SavedChart } from '@/lib/saved-charts'
import type { AnalysisNote, QuotedTool } from '@/lib/me-notes'
import { createAnalysisNote, removeAnalysisNote } from '@/lib/me-notes-api.server-fetch-allowed'
import type { FollowedPlayer, FollowedTeam } from '@/lib/follows/me-data'

const EXTERNAL_PRESETS = [
  { label: 'Baseball Savant Search', sub: 'Statcast custom query', href: 'https://baseballsavant.mlb.com/statcast_search' },
  { label: 'MLB Film Room', sub: 'Pitch and batted-ball video clips', href: 'https://www.mlb.com/video' },
  { label: 'MiLB Stats Hub', sub: 'Minor league box scores and rosters', href: 'https://www.milb.com/stats' },
] as const

export default function MeAnalysisNotebook({
  initialNotes,
  savedCharts,
  players,
  teams,
}: {
  initialNotes: AnalysisNote[]
  savedCharts: SavedChart[]
  players: FollowedPlayer[]
  teams: FollowedTeam[]
}) {
  const [notes, setNotes] = useState<AnalysisNote[]>(initialNotes)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [linkedPlayerId, setLinkedPlayerId] = useState<string>(players[0] ? String(players[0].id) : '')
  const [quotes, setQuotes] = useState<QuotedTool[]>([])
  const [extLabel, setExtLabel] = useState('')
  const [extUrl, setExtUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  const linkedPlayer = useMemo(
    () => players.find(p => String(p.id) === linkedPlayerId) ?? null,
    [players, linkedPlayerId],
  )

  const addQuote = (q: QuotedTool) => {
    setQuotes(prev => (prev.some(x => x.href === q.href) ? prev : [...prev.slice(0, 7), q]))
  }

  const removeQuote = (href: string) => {
    setQuotes(prev => prev.filter(x => x.href !== href))
  }

  const quoteX9Tool = (tool: 'overview' | 'shape' | 'location' | 'trends' | 'batting') => {
    if (!linkedPlayer) {
      addQuote({ kind: 'x9lab', label: 'MLB Statcast Leaderboards', sub: 'x9Lab · League benchmarks', href: '/mlb/stats' })
      return
    }
    const base = linkedPlayer.isPitcher
      ? labPath('pitching', linkedPlayer.id, linkedPlayer.name)
      : labPath('batting', linkedPlayer.id, linkedPlayer.name)
    if (tool === 'batting' || !linkedPlayer.isPitcher) {
      addQuote({
        kind: 'x9lab',
        label: `${linkedPlayer.name} · Batting Lab`,
        sub: 'x9Lab · Zones, contact and spray',
        href: base,
        playerId: linkedPlayer.id,
      })
      return
    }
    const map = {
      overview: { suffix: '', label: `${linkedPlayer.name} · Pitching Overview`, sub: 'x9Lab · Percentiles, arsenal and splits' },
      shape: { suffix: '/shape', label: `${linkedPlayer.name} · Pitch Shape`, sub: 'x9Lab · IVB, HB, velocity and arm slot' },
      location: { suffix: '/location', label: `${linkedPlayer.name} · Location Lab`, sub: 'x9Lab · Strike-zone plots and release' },
      trends: { suffix: '/trends', label: `${linkedPlayer.name} · Pitching Trends`, sub: 'x9Lab · Rolling outing curves' },
    } as const
    const chosen = map[tool]
    addQuote({
      kind: 'x9lab',
      label: chosen.label,
      sub: chosen.sub,
      href: `${base}${chosen.suffix}`,
      playerId: linkedPlayer.id,
    })
  }

  const addCustomExternal = () => {
    const safeUrl = extUrl.trim()
    const safeLabel = extLabel.trim() || 'External reference'
    if (!/^https?:\/\//i.test(safeUrl)) {
      setFeedback('Enter a full https:// URL to attach an external tool.')
      return
    }
    addQuote({ kind: 'external', label: safeLabel, sub: new URL(safeUrl).hostname.replace(/^www\./, ''), href: safeUrl })
    setExtLabel('')
    setExtUrl('')
    setFeedback(null)
  }

  const saveNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() && !body.trim()) {
      setFeedback('Write a headline or note before saving.')
      return
    }
    setSaving(true)
    setFeedback(null)
    const result = await createAnalysisNote({
      title: title.trim() || 'Scouting memo',
      body: body.trim(),
      playerName: linkedPlayer?.name ?? null,
      playerId: linkedPlayer?.id ?? null,
      quotes,
    })
    if (!result.note) {
      setFeedback(result.error ?? 'Could not save right now.')
    } else {
      setNotes(prev => [result.note!, ...prev])
      setTitle('')
      setBody('')
      setQuotes([])
      setFeedback('Saved to My x9Lab.')
    }
    setSaving(false)
  }

  const deleteNote = async (id: string) => {
    const ok = await removeAnalysisNote(id)
    if (ok) setNotes(prev => prev.filter(n => n.id !== id))
  }

  return (
    <section id="notebook" className="mn-card" aria-label="Analysis notebook and saved charts">
      <div className="mn-card-head">
        <div>
          <p className="mn-kick">Analysis notebook and tool quotes</p>
          <h2>Write analysis, quote x9Lab tools, and link external desks</h2>
          <p className="mn-subtext">
            Capture scouting notes, attach live Pitching Lab or Batting Lab views, and bring external references into one saved workspace.
          </p>
        </div>
      </div>

      <div className="mn-note-split">
        {/* Composer */}
        <form onSubmit={saveNote} style={{ display: 'grid', gap: 10, border: `1px solid ${C.line}`, borderRadius: 6, padding: 14, background: C.cream }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 8 }}>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Analysis headline, e.g. Wheeler four-seam ride shift"
              aria-label="Analysis headline"
              style={{
                minHeight: 42,
                padding: '0 12px',
                borderRadius: 6,
                border: `1px solid ${C.lineStrong}`,
                background: C.card,
                color: C.ink,
                fontFamily: SANS,
                fontSize: 14,
                fontWeight: 700,
              }}
            />
            {players.length > 0 && (
              <select
                value={linkedPlayerId}
                onChange={e => setLinkedPlayerId(e.target.value)}
                aria-label="Link followed player"
                style={{
                  minHeight: 42,
                  padding: '0 10px',
                  borderRadius: 6,
                  border: `1px solid ${C.lineStrong}`,
                  background: C.card,
                  color: C.ink,
                  fontFamily: SANS,
                  fontSize: 12.5,
                  fontWeight: 700,
                }}
              >
                <option value="">General note</option>
                {players.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.teamAbbrev ?? p.level ?? 'MLB'})
                  </option>
                ))}
              </select>
            )}
          </div>

          <textarea
            rows={4}
            value={body}
            onChange={e => setBody(e.target.value)}
            placeholder="Write your breakdown: what changed, sample sizes behind it, and what to watch next…"
            aria-label="Analysis body"
            style={{
              width: '100%',
              padding: 12,
              borderRadius: 6,
              border: `1px solid ${C.lineStrong}`,
              background: C.card,
              color: C.ink,
              fontFamily: SANS,
              fontSize: 13.5,
              lineHeight: 1.5,
              resize: 'vertical',
            }}
          />

          {/* One-tap Quote x9Lab Tools bar */}
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 6 }}>
              Quote an x9Lab tool
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {linkedPlayer?.isPitcher !== false && (
                <>
                  <button type="button" className="mn-btn" style={{ minHeight: 36, fontSize: 12 }} onClick={() => quoteX9Tool('overview')}>
                    + Pitching Overview
                  </button>
                  <button type="button" className="mn-btn" style={{ minHeight: 36, fontSize: 12 }} onClick={() => quoteX9Tool('shape')}>
                    + Pitch Shape
                  </button>
                  <button type="button" className="mn-btn" style={{ minHeight: 36, fontSize: 12 }} onClick={() => quoteX9Tool('location')}>
                    + Location Lab
                  </button>
                  <button type="button" className="mn-btn" style={{ minHeight: 36, fontSize: 12 }} onClick={() => quoteX9Tool('trends')}>
                    + Trends
                  </button>
                </>
              )}
              {linkedPlayer && !linkedPlayer.isPitcher && (
                <button type="button" className="mn-btn" style={{ minHeight: 36, fontSize: 12 }} onClick={() => quoteX9Tool('batting')}>
                  + Batting Lab
                </button>
              )}
              {teams[0] && (
                <button
                  type="button"
                  className="mn-btn"
                  style={{ minHeight: 36, fontSize: 12 }}
                  onClick={() =>
                    addQuote({
                      kind: 'x9lab',
                      label: `${teams[0].name} · Team Desk`,
                      sub: 'x9Lab · Dugout and bullpen workload',
                      href: `/mlb/teams/${teams[0].slug}`,
                    })
                  }
                >
                  + {teams[0].abbrev} Team Desk
                </button>
              )}
            </div>
          </div>

          {/* Bring in external tools */}
          <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 10 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
              Bring in external tool
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
              {EXTERNAL_PRESETS.map(p => (
                <button
                  key={p.href}
                  type="button"
                  className="mn-btn"
                  style={{ minHeight: 34, fontSize: 11.5, color: C.body }}
                  onClick={() => addQuote({ kind: 'external', label: p.label, sub: p.sub, href: p.href })}
                >
                  + {p.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(110px,.7fr) minmax(0,1fr) auto', gap: 6 }}>
              <input
                type="text"
                value={extLabel}
                onChange={e => setExtLabel(e.target.value)}
                placeholder="Tool label"
                aria-label="External tool label"
                style={{ minHeight: 38, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: C.card, color: C.ink, fontFamily: SANS, fontSize: 12.5 }}
              />
              <input
                type="url"
                value={extUrl}
                onChange={e => setExtUrl(e.target.value)}
                placeholder="https://..."
                aria-label="External tool URL"
                style={{ minHeight: 38, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: C.card, color: C.ink, fontFamily: SANS, fontSize: 12.5 }}
              />
              <button type="button" className="mn-btn" style={{ minHeight: 38, fontSize: 12 }} onClick={addCustomExternal}>
                Attach
              </button>
            </div>
          </div>

          {quotes.length > 0 && (
            <div style={{ display: 'grid', gap: 6 }}>
              {quotes.map(q => (
                <div
                  key={q.href}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '7px 10px',
                    background: C.card,
                    border: `1px solid ${q.kind === 'x9lab' ? C.orangeBorder : C.lineStrong}`,
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <b style={{ color: C.ink }}>{q.label}</b>
                    <span style={{ color: C.mute, marginLeft: 8 }}>{q.sub}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeQuote(q.href)}
                    style={{ background: 'none', border: 0, color: C.mute, fontWeight: 700, cursor: 'pointer', minHeight: 32, padding: '0 6px' }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: feedback?.includes('Saved') ? C.goodText : C.mute }}>{feedback ?? 'Saved privately to your My x9Lab account.'}</span>
            <button type="submit" disabled={saving} className="mn-btn pri">
              {saving ? 'Saving…' : 'Save analysis'}
            </button>
          </div>
        </form>

        {/* Saved Analysis Memos + Saved Trend Charts */}
        <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 14, background: C.card }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 }}>
              <h3 style={{ fontSize: 16 }}>Saved analysis ({notes.length})</h3>
              <span style={{ fontSize: 11.5, color: C.mute }}>Newest first</span>
            </div>

            {notes.length === 0 ? (
              <p className="mn-subtext">No saved memos yet. Write a scouting breakdown on the left and quote any x9Lab tool to build your notebook.</p>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {notes.map(n => (
                  <article key={n.id} style={{ borderTop: `1px solid ${C.line}`, paddingTop: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                      <b style={{ fontSize: 14, color: C.ink }}>{n.title}</b>
                      <button
                        type="button"
                        onClick={() => deleteNote(n.id)}
                        style={{ background: 'none', border: 0, color: C.mute, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', minHeight: 32, padding: '0 4px' }}
                      >
                        Delete
                      </button>
                    </div>
                    <div style={{ fontSize: 11.5, color: C.mute, marginTop: 2 }}>
                      {[n.playerName, n.updatedAt.slice(0, 10)].filter(Boolean).join(' · ')}
                    </div>
                    {n.body && (
                      <p style={{ margin: '6px 0 0', fontSize: 13, color: C.body, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                        {n.body}
                      </p>
                    )}
                    {n.quotes.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        {n.quotes.map(q =>
                          q.kind === 'x9lab' ? (
                            <Link
                              key={q.href}
                              href={q.href}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                minHeight: 34,
                                padding: '0 9px',
                                borderRadius: 5,
                                border: `1px solid ${C.orangeBorder}`,
                                background: C.orangeTint,
                                color: C.orangeText,
                                fontSize: 11.5,
                                fontWeight: 700,
                                textDecoration: 'none',
                              }}
                            >
                              {q.label} →
                            </Link>
                          ) : (
                            <a
                              key={q.href}
                              href={q.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                minHeight: 34,
                                padding: '0 9px',
                                borderRadius: 5,
                                border: `1px solid ${C.lineStrong}`,
                                background: C.cream,
                                color: C.ink,
                                fontSize: 11.5,
                                fontWeight: 700,
                                textDecoration: 'none',
                              }}
                            >
                              {q.label} ↗
                            </a>
                          ),
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>

          <div id="saved-charts" style={{ scrollMarginTop: 84 }}>
            <SavedCharts initial={savedCharts} />
          </div>
        </div>
      </div>
    </section>
  )
}
