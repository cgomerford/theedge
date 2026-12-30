'use client'

// src/components/ask/AskTheStats.tsx
//
// Answer-first conversational MLB Stat Engine ("Ask a stat, get the answer").
// Flat 4px-radius editorial geometry (#FAF8F3 ground, #FFFFFF cards, #ECE8E0 hairlines, zero drop shadows).
// Backed by GCP Cloud SQL (x9lab-db) via POST /api/ask-stats.

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { AlertTriangle, ChevronDown, ChevronUp, Copy, Check, Search, X, ArrowRight } from 'lucide-react'
import { Headshot, TeamMark } from '@/components/home/Logo'
import { postAskStats } from '@/lib/ask-stats/query.server-fetch-allowed'
import { C, DISPLAY, SANS } from '@/components/team/ui'

const ASK_PAUSED = true
const NAVY = '#0D3B66'
const BORDER = '#ECE8E0'
const BORDER_STRONG = '#DDD7CC'
const WARN_BG = '#FFF4EC'
const WARN_BORDER = '#F3C8A8'
const WARN_TEXT = '#A64B00'

const EXAMPLE_PROMPTS: { tag: string; q: string }[] = [
  { tag: 'Matchup', q: 'Bryce Harper vs San Diego' },
  { tag: 'Situational Record', q: 'Phillies record with runners on 2nd & 3rd in a 2-2 count since 2024' },
  { tag: 'Pitch Physics', q: 'Shohei Ohtani exit velo on sliders in 2-strike counts' },
  { tag: 'Bullpen & Clutch', q: 'Dodgers bullpen xwOBA with bases loaded in 2025' },
]

type AskSummary = {
  wins: number | null
  losses: number | null
  winPct: number | null
  pa: number | null
  ab: number | null
  h: number | null
  hr: number | null
  avg: number | null
  obp: number | null
  slg: number | null
  ops: number | null
  xwoba: number | null
  avgEv: number | null
  pitches: number | null
}

type HeroVisual =
  | { kind: 'player'; id: number; name: string }
  | { kind: 'team'; id: number; abbr: string; name: string }
  | null

type AskApiResponse = {
  ok: boolean
  error?: string
  question?: string
  sql?: string
  answerSentence?: string | null
  followUps?: string[]
  heroVisual?: HeroVisual
  interpretation?: {
    subject: string
    filters: string[]
    metric_focus: string
  }
  explanation?: string
  resolvedEntities?: {
    teams: { code: string; name: string }[]
    players: { mlbam_id: number; full_name: string; current_team: string | null }[]
  }
  rows?: Record<string, unknown>[]
  detailRows?: Record<string, unknown>[]
  summary?: AskSummary | null
  sampleWarning?: string | null
  emptyHint?: {
    message: string
    suggestions: string[]
  } | null
}

function fmtRate(v: number | null | undefined): string {
  if (v == null) return '—'
  return v.toFixed(3).replace(/^0/, '')
}

function fmtEv(v: number | null | undefined): string {
  if (v == null) return '—'
  return `${v.toFixed(1)} mph`
}

function fmtOutcome(raw: unknown): string {
  if (raw == null || raw === '') return '—'
  const s = String(raw)
  return s
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())
}

function fmtCell(col: string, v: unknown): string {
  if (v == null || v === '') return '—'
  const lc = col.toLowerCase()
  if (lc === 'season' || lc === 'year' || lc === 'game_year') return String(v)
  if (lc === 'outcome' || lc === 'events' || lc === 'description') return fmtOutcome(v)
  if (lc === 'xwoba' || lc === 'avg' || lc === 'obp' || lc === 'slg' || lc === 'ops' || lc === 'win_pct') {
    const n = Number(v)
    return Number.isFinite(n) ? n.toFixed(3).replace(/^0/, '') : String(v)
  }
  if (lc === 'ev' || lc === 'mph' || lc === 'avg_ev') {
    const n = Number(v)
    return Number.isFinite(n) ? `${n.toFixed(1)}` : String(v)
  }
  if (typeof v === 'number') {
    if (Number.isInteger(v)) return v.toLocaleString('en-US')
    return String(v)
  }
  return String(v)
}

export default function AskTheStats() {
  const searchParams = useSearchParams()
  const initialParam = searchParams.get('q')?.trim() ?? ''
  const [question, setQuestion] = useState(initialParam)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<AskApiResponse | null>(null)
  const [history, setHistory] = useState<AskApiResponse[]>([])
  const [showCalc, setShowCalc] = useState(false)
  const [showSql, setShowSql] = useState(false)
  const [copiedSql, setCopiedSql] = useState(false)

  const recordResult = (json: AskApiResponse) => {
    setResult(json)
    if (json.ok && json.question) {
      setHistory(prev => {
        const filtered = prev.filter(item => item.question !== json.question)
        return [json, ...filtered].slice(0, 5)
      })
    }
  }

  const runQuery = async (q: string) => {
    const trimmed = q.trim()
    if (trimmed.length < 3) return
    setQuestion(trimmed)
    setLoading(true)
    setShowCalc(false)
    setShowSql(false)
    setCopiedSql(false)
    try {
      const json = await postAskStats<AskApiResponse>(trimmed)
      recordResult(json)
    } catch {
      setResult({
        ok: false,
        error: 'Unable to reach /api/ask-stats right now. Please try again in a moment.',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (initialParam.length < 3) return
    let active = true
    const run = async () => {
      try {
        const json = await postAskStats<AskApiResponse>(initialParam)
        if (active) recordResult(json)
      } catch {
        if (active) {
          setResult({
            ok: false,
            error: 'Unable to reach /api/ask-stats right now. Please try again in a moment.',
          })
        }
      }
    }
    void run()
    return () => {
      active = false
    }
  }, [initialParam])

  const handleRemoveFilter = (filterToRemove: string) => {
    if (!result?.question) return
    void runQuery(`${result.question} (without filter: ${filterToRemove})`)
  }

  const handleCopySql = async () => {
    if (!result?.sql) return
    try {
      await navigator.clipboard.writeText(result.sql)
      setCopiedSql(true)
      window.setTimeout(() => setCopiedSql(false), 1800)
    } catch {}
  }

  const summary = result?.summary ?? null
  const hasRecord = summary?.wins != null && summary?.losses != null
  const hasSlash = summary?.avg != null && summary?.obp != null && summary?.slg != null

  const headlineLabel = hasRecord
    ? 'Team Record'
    : hasSlash
      ? 'AVG / OBP / SLG'
      : summary?.xwoba != null
        ? 'xwOBA'
        : summary?.avgEv != null
          ? 'Avg Exit Velo'
          : 'Result'

  const headlineFigure = hasRecord
    ? `${summary!.wins}-${summary!.losses}${summary!.winPct != null ? ` (${fmtRate(summary!.winPct)})` : ''}`
    : hasSlash
      ? `${fmtRate(summary!.avg)} / ${fmtRate(summary!.obp)} / ${fmtRate(summary!.slg)}`
      : summary?.xwoba != null
        ? fmtRate(summary.xwoba)
        : summary?.avgEv != null
          ? fmtEv(summary.avgEv)
          : summary?.pitches != null
            ? `${summary.pitches.toLocaleString('en-US')} pitches`
            : '—'

  const rows = result?.rows ?? []
  const detailRows = result?.detailRows ?? []
  const tableRows = rows.length > 1 ? rows : detailRows
  const tableTitle =
    rows.length > 1
      ? `Breakdown (${rows.length} rows)`
      : `Matching Games & Plays (${detailRows.length} most recent)`
  const columns = tableRows.length > 0 ? Object.keys(tableRows[0]) : []

  return (
    <div
      className="x9-wrap"
      style={{
        paddingTop: result ? 24 : 52,
        paddingBottom: 80,
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <style>{`
        .ats-shell { width: 100%; box-sizing: border-box; margin: 0 auto; padding: 0 16px; }
        @media (min-width: 640px) { .ats-shell { padding: 0 24px; } }
        @media (min-width: 1024px) { .ats-shell { padding: 0 32px; } }
        .ats-search-form {
          display: flex;
          align-items: center;
          background: #FFFFFF;
          border: 1px solid ${BORDER_STRONG};
          border-radius: 4px;
          padding: 5px;
          gap: 6px;
        }
        .ats-search-form:focus-within {
          border-color: ${C.orange};
        }
        .ats-starter-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
          margin-top: 16px;
        }
        .ats-starter {
          display: flex;
          flex-direction: column;
          gap: 3px;
          padding: 12px 14px;
          border-radius: 4px;
          border: 1px solid ${BORDER};
          background: #FFFFFF;
          text-align: left;
          cursor: pointer;
          transition: border-color 120ms ease, background-color 120ms ease;
        }
        .ats-starter:hover {
          border-color: ${C.orange};
          background: ${C.orangeTint};
        }
        .ats-answer-top {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 20px;
          align-items: center;
        }
        .ats-metric-strip {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 10px;
          margin-top: 18px;
        }
        .ats-followup {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          min-height: 36px;
          padding: 4px 12px;
          border-radius: 4px;
          border: 1px solid ${BORDER};
          background: #FFFFFF;
          color: ${C.ink};
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .ats-followup:hover {
          border-color: ${C.orange};
          color: ${C.orangeText};
          background: ${C.orangeTint};
        }
        .ats-tbl {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
        }
        .ats-tbl th {
          text-align: left;
          padding: 8px 10px;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: ${C.mute};
          border-bottom: 1px solid ${BORDER_STRONG};
          white-space: nowrap;
        }
        .ats-tbl td {
          padding: 9px 10px;
          border-bottom: 1px solid ${BORDER};
          color: ${C.ink};
          white-space: nowrap;
        }
        @media (max-width: 780px) {
          .ats-starter-grid { grid-template-columns: minmax(0, 1fr); }
          .ats-answer-top { grid-template-columns: minmax(0, 1fr); gap: 12px; }
          .ats-metric-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
      `}</style>

      <div className="ats-shell">
        {ASK_PAUSED && (
          <div
            role="status"
            style={{
              marginBottom: 18,
              padding: '12px 16px',
              borderRadius: 6,
              background: C.sand,
              border: `1px solid ${C.lineStrong}`,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '6px 16px',
              fontSize: 13,
              color: C.body,
            }}
          >
            <span>
              <b style={{ color: C.ink }}>Ask the Stats is temporarily paused</b> while we connect the live GCP AI engine.
            </span>
            <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: C.mute }}>
              Coming soon
            </span>
          </div>
        )}

        {/* Centered Hero Header (tightens automatically once an answer is on screen) */}
        <header style={{ textAlign: result ? 'left' : 'center', marginBottom: result ? 16 : 24, opacity: ASK_PAUSED ? 0.55 : 1 }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.11em', textTransform: 'uppercase', color: ASK_PAUSED ? C.mute : C.orangeText }}>
            Ask the Stats · Live MLB Statcast
          </div>
          <h1
            style={{
              margin: '6px 0 8px',
              fontFamily: DISPLAY,
              fontSize: result ? 'clamp(22px, 2.8vw, 30px)' : 'clamp(32px, 4.4vw, 46px)',
              fontWeight: 900,
              letterSpacing: '-0.03em',
              lineHeight: 1.08,
              color: C.ink,
            }}
          >
            Ask any MLB stat. Get the exact answer.
          </h1>
          {!result && (
            <p style={{ margin: '0 auto', fontSize: 15.5, color: C.body, lineHeight: 1.5, maxWidth: 600 }}>
              Matchups, counts, runners on base, pitch types, or team records. Just type it how you&apos;d ask a baseball analyst.
            </p>
          )}
        </header>

        {/* Instant Search Bar */}
        <form
          onSubmit={e => {
            e.preventDefault()
            if (ASK_PAUSED) return
            void runQuery(question)
          }}
          className="ats-search-form"
          style={ASK_PAUSED ? { opacity: 0.5, pointerEvents: 'none', background: C.sand } : undefined}
        >
          <Search size={18} aria-hidden="true" style={{ marginLeft: 10, color: C.mute, flexShrink: 0 }} />
          <input
            type="text"
            value={question}
            disabled={ASK_PAUSED}
            onChange={e => setQuestion(e.target.value)}
            placeholder="e.g. Bryce Harper vs San Diego, or Phillies record with runners on 2nd & 3rd in a 2-2 count…"
            aria-label="Ask a baseball stats question"
            style={{
              flex: 1,
              minWidth: 0,
              height: 44,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              color: C.ink,
              fontSize: 15,
              fontWeight: 600,
              padding: '0 8px',
            }}
          />
          {question && !ASK_PAUSED && (
            <button
              type="button"
              onClick={() => setQuestion('')}
              aria-label="Clear question"
              style={{
                border: 'none',
                background: 'transparent',
                color: C.mute,
                padding: '0 6px',
                cursor: 'pointer',
                display: 'inline-flex',
              }}
            >
              <X size={16} />
            </button>
          )}
          <button
            type="submit"
            disabled={ASK_PAUSED || loading || question.trim().length < 3}
            style={{
              minHeight: 44,
              padding: '0 22px',
              borderRadius: 6,
              border: 'none',
              background: ASK_PAUSED ? C.stone : loading ? '#E88B6E' : C.orange,
              color: '#FFFFFF',
              fontSize: 14,
              fontWeight: 800,
              cursor: ASK_PAUSED ? 'not-allowed' : loading ? 'wait' : 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {ASK_PAUSED ? 'Paused' : loading ? 'Checking…' : 'Ask'}
          </button>
        </form>

        {/* Starter Cards (prominent before first query) */}
        {!result && !loading && (
          <div className="ats-starter-grid" style={ASK_PAUSED ? { opacity: 0.48, pointerEvents: 'none' } : undefined}>
            {EXAMPLE_PROMPTS.map(item => (
              <button
                key={item.q}
                type="button"
                disabled={ASK_PAUSED}
                className="ats-starter"
                onClick={() => { if (!ASK_PAUSED) void runQuery(item.q) }}
              >
                <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: ASK_PAUSED ? C.mute : C.orangeText }}>
                  {item.tag}
                </span>
                <span style={{ fontSize: 14, fontWeight: 800, color: C.ink, lineHeight: 1.35 }}>
                  &ldquo;{item.q}&rdquo;
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Loading Feedback */}
        {loading && (
          <div
            style={{
              marginTop: 18,
              background: '#FFFFFF',
              border: `1px solid ${BORDER}`,
              borderRadius: 4,
              padding: '26px 20px',
              textAlign: 'center',
              fontSize: 14.5,
              fontWeight: 700,
              color: C.body,
            }}
          >
            Pulling Statcast pitches for &ldquo;{question}&rdquo;…
          </div>
        )}

        {/* Error Notice */}
        {!loading && result && !result.ok && (
          <div
            role="alert"
            style={{
              marginTop: 18,
              background: '#FFFFFF',
              border: `1px solid ${C.orangeBorder}`,
              borderRadius: 4,
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 11.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: C.orangeText }}>
              Could not answer that yet
            </div>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: C.ink }}>
              {result.error || 'Could not execute that query.'}
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            INSTANT ANSWER HERO CARD
            ════════════════════════════════════════════════════════════════ */}
        {!loading && result?.ok && (
          <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {result.emptyHint ? (
              <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 4, padding: 22 }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 4 }}>
                  No Matching Pitches Found
                </div>
                <h2 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 900, color: C.ink }}>
                  {result.interpretation?.subject ?? 'Zero events matched'}
                </h2>
                <p style={{ margin: '0 0 14px', fontSize: 14, color: C.body, lineHeight: 1.5 }}>
                  {result.emptyHint.message}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {result.emptyHint.suggestions.map(s => (
                    <button
                      key={s}
                      type="button"
                      className="ats-followup"
                      onClick={() => void runQuery(`${result.question} — ${s}`)}
                    >
                      {s}
                      <ArrowRight size={13} />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <section
                aria-label="Baseball stat answer"
                style={{
                  background: '#FFFFFF',
                  border: `1px solid ${BORDER}`,
                  borderTop: `3px solid ${C.orange}`,
                  borderRadius: 4,
                  padding: '22px 24px',
                }}
              >
                {/* Top Answer Row: Avatar + Plain-English Answer + Big Stat */}
                <div className="ats-answer-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                    {result.heroVisual?.kind === 'player' && (
                      <Headshot id={result.heroVisual.id} name={result.heroVisual.name} size={56} />
                    )}
                    {result.heroVisual?.kind === 'team' && (
                      <TeamMark id={result.heroVisual.id} abbr="" size={48} />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: NAVY }}>
                        {result.interpretation?.subject ?? 'Statcast Answer'} · {result.interpretation?.metric_focus ?? 'Split'}
                      </div>
                      <p style={{ margin: '4px 0 0', fontSize: 16.5, fontWeight: 800, lineHeight: 1.4, color: C.ink }}>
                        {result.answerSentence || result.explanation}
                      </p>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute }}>
                      {headlineLabel}
                    </div>
                    <div
                      style={{
                        fontFamily: DISPLAY,
                        fontSize: 'clamp(28px, 3.6vw, 40px)',
                        fontWeight: 900,
                        letterSpacing: '-0.03em',
                        lineHeight: 1.05,
                        color: C.orangeText,
                        marginTop: 2,
                      }}
                    >
                      {headlineFigure}
                    </div>
                  </div>
                </div>

                {/* Small Sample Size Warning (PA < 30) */}
                {result.sampleWarning && (
                  <div
                    role="status"
                    style={{
                      marginTop: 14,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '6px 12px',
                      borderRadius: 4,
                      background: WARN_BG,
                      border: `1px solid ${WARN_BORDER}`,
                      color: WARN_TEXT,
                      fontSize: 12,
                      fontWeight: 800,
                    }}
                  >
                    <AlertTriangle size={14} aria-hidden="true" />
                    <span>{result.sampleWarning}</span>
                  </div>
                )}

                {/* Statcast Metric Strip */}
                {summary && (
                  <div className="ats-metric-strip">
                    <div style={{ background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 4, padding: '10px 12px' }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>PA / HR</div>
                      <div style={{ fontSize: 18, fontWeight: 900, color: C.ink, marginTop: 2 }}>
                        {summary.pa != null ? summary.pa.toLocaleString('en-US') : '—'}
                        {summary.hr != null ? <span style={{ fontSize: 13, fontWeight: 700, color: C.mute }}> · {summary.hr} HR</span> : null}
                      </div>
                    </div>
                    <div style={{ background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 4, padding: '10px 12px' }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>AVG / OBP / SLG</div>
                      <div style={{ fontSize: 15.5, fontWeight: 900, color: C.ink, marginTop: 4 }}>
                        {hasSlash ? `${fmtRate(summary.avg)}/${fmtRate(summary.obp)}/${fmtRate(summary.slg)}` : '—'}
                      </div>
                    </div>
                    <div style={{ background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 4, padding: '10px 12px' }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>OPS</div>
                      <div style={{ fontSize: 18, fontWeight: 900, color: C.ink, marginTop: 2 }}>{fmtRate(summary.ops)}</div>
                    </div>
                    <div style={{ background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 4, padding: '10px 12px' }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.orangeText }}>xwOBA</div>
                      <div style={{ fontSize: 18, fontWeight: 900, color: C.orangeText, marginTop: 2 }}>{fmtRate(summary.xwoba)}</div>
                    </div>
                    <div style={{ background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 4, padding: '10px 12px' }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: NAVY }}>Avg Exit Velo</div>
                      <div style={{ fontSize: 18, fontWeight: 900, color: NAVY, marginTop: 2 }}>{fmtEv(summary.avgEv)}</div>
                    </div>
                  </div>
                )}

                {/* Conversational 1-Click Follow-Ups */}
                {result.followUps && result.followUps.length > 0 && (
                  <div style={{ marginTop: 18, paddingTop: 14, borderTop: `1px solid ${BORDER}` }}>
                    <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute, marginBottom: 8 }}>
                      Ask a follow-up:
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {result.followUps.map(fu => (
                        <button
                          key={fu}
                          type="button"
                          className="ats-followup"
                          onClick={() => void runQuery(fu)}
                        >
                          <span>{fu}</span>
                          <ArrowRight size={13} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* ALWAYS-SHOWN RESULTS TABLE BELOW THE ANSWER */}
            {!result.emptyHint && tableRows.length > 0 && columns.length > 0 && (
              <section
                aria-label="Matching games and plays table"
                style={{
                  background: '#FFFFFF',
                  border: `1px solid ${BORDER}`,
                  borderRadius: 4,
                  padding: '18px 20px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12, gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: NAVY }}>
                      Verified Statcast Log
                    </div>
                    <h3 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 900, color: C.ink }}>
                      {tableTitle}
                    </h3>
                  </div>
                  <span style={{ fontSize: 12, color: C.mute }}>
                    Showing up to 50 most recent matching events from x9lab-db
                  </span>
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table className="ats-tbl">
                    <thead>
                      <tr>
                        {columns.map(col => (
                          <th key={col}>{col.replace(/_/g, ' ')}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {tableRows.slice(0, 50).map((r, i) => (
                        <tr key={i}>
                          {columns.map(col => {
                            const rawVal = r[col]
                            const isScore = col.toLowerCase() === 'score' && typeof rawVal === 'string'
                            const isWin = isScore && rawVal.startsWith('W ')
                            const isLoss = isScore && rawVal.startsWith('L ')
                            return (
                              <td
                                key={col}
                                style={{
                                  fontWeight: col === 'batter' || col === 'matchup' || isScore ? 800 : 500,
                                  color: isWin ? '#137959' : isLoss ? C.orangeText : C.ink,
                                }}
                              >
                                {fmtCell(col, rawVal)}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Quiet, Collapsed-by-Default "How We Calculated This" Accordion */}
            <section
              aria-label="How we calculated this"
              style={{
                background: '#FFFFFF',
                border: `1px solid ${BORDER}`,
                borderRadius: 4,
                overflow: 'hidden',
              }}
            >
              <button
                type="button"
                onClick={() => setShowCalc(v => !v)}
                aria-expanded={showCalc}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  background: '#FAF8F3',
                  border: 'none',
                  borderBottom: showCalc ? `1px solid ${BORDER}` : 'none',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 800,
                  color: C.body,
                }}
              >
                <span>
                  How we calculated this
                  {result.interpretation?.filters?.length
                    ? ` · ${result.interpretation.filters.length} filters`
                    : ''}
                </span>
                {showCalc ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>

              {showCalc && (
                <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {result.interpretation?.filters && result.interpretation.filters.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {result.interpretation.filters.map(f => (
                        <span
                          key={f}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '4px 10px',
                            borderRadius: 4,
                            background: C.cream,
                            border: `1px solid ${BORDER_STRONG}`,
                            fontSize: 12,
                            fontWeight: 700,
                            color: C.ink,
                          }}
                        >
                          <span>{f}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFilter(f)}
                            aria-label={`Remove filter ${f}`}
                            style={{ display: 'inline-flex', border: 'none', background: 'transparent', padding: 0, color: C.mute, cursor: 'pointer' }}
                          >
                            <X size={13} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {result.sql && (
                    <div style={{ paddingTop: 8, borderTop: `1px solid ${BORDER}` }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <button
                          type="button"
                          onClick={() => setShowSql(v => !v)}
                          style={{ border: 'none', background: 'transparent', padding: 0, fontSize: 12, fontWeight: 800, color: NAVY, cursor: 'pointer' }}
                        >
                          {showSql ? 'Hide SQL ▲' : 'Inspect exact SQL ▼'}
                        </button>
                        {showSql && (
                          <button
                            type="button"
                            onClick={() => void handleCopySql()}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '3px 9px',
                              borderRadius: 4,
                              border: `1px solid ${BORDER_STRONG}`,
                              background: '#FFFFFF',
                              color: C.ink,
                              fontSize: 11.5,
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            {copiedSql ? <Check size={12} /> : <Copy size={12} />}
                            {copiedSql ? 'Copied' : 'Copy SQL'}
                          </button>
                        )}
                      </div>
                      {showSql && (
                        <pre
                          style={{
                            margin: '8px 0 0',
                            padding: 12,
                            background: C.cream,
                            border: `1px solid ${BORDER}`,
                            borderRadius: 4,
                            fontSize: 12,
                            lineHeight: 1.5,
                            color: C.ink,
                            overflowX: 'auto',
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {result.sql}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Recent Questions History */}
        {history.length > 1 && (
          <div style={{ marginTop: 22 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute, marginBottom: 8 }}>
              Recent Questions
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {history.slice(1).map(h => (
                <button
                  key={h.question}
                  type="button"
                  className="ats-followup"
                  onClick={() => {
                    setResult(h)
                    setQuestion(h.question ?? '')
                  }}
                >
                  {h.question}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
