'use client'

// src/components/stats/LeaderboardTable.tsx
//
// Full-width MLB Leaderboard desk with 5 views of the leaders:
//   1. Table        - Sortable hairline table with sticky player column, ESPN headshots, and inline percentiles
//   2. Cards        - Full-width visual player card grid with percentile bars & 3 supporting stats
//   3. Distribution - Visual top-20 bar race anchored to the MLB pool median baseline
//   4. By Club      - Club concentration & team-leader breakdown across MLB
//   5. Chart        - Interactive multi-stat & multi-year Recharts studio with PNG export

import { playerPath } from '@/lib/player-slug'
import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { Check, Lock, Plus, Search } from 'lucide-react'
import { toPng } from 'html-to-image'
import { headshotUrl } from '@/lib/mlb-assets'
import { MLB_TEAMS } from '@/lib/teams'
import { teamLogoUrl } from '@/lib/mlb'
import { C, SANS, DISPLAY } from '@/components/team/ui'
import { Bar, BarChart, Cell, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Legend, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'
import { Headshot } from '@/components/home/Logo'
import TeamChip from '@/components/ui/TeamChip'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import { usePlayerFollows } from './usePlayerFollows'
import LeaderboardXExportModal, { type LeaderboardExportPayload } from './LeaderboardXExportModal'
import { log } from '@/lib/log'

type Row = { id: number; name: string; team: string; n: number; qualified: boolean; v: Record<string, number | null> }
type Col = { key: string; label: string; digits?: number; pct?: boolean; lead?: boolean; asc?: boolean; signed?: boolean; tip?: string }
type ViewMode = 'table' | 'cards' | 'distribution' | 'clubs' | 'chart'

const fmt = (v: number | null, c: Col) => {
  if (v == null) return ''
  const body = c.digits === 3 ? Math.abs(v).toFixed(3).replace(/^0/, '') : Math.abs(v).toFixed(c.digits ?? 0)
  const sign = c.signed ? (v > 0 ? '+' : v < 0 ? '-' : '') : v < 0 ? '-' : ''
  return sign + body + (c.pct ? '%' : '')
}

/** A lighter, softer version of a colour (mixed with white) for the overlaid year, so it always reads as the same hue. */
function shift(hex: string, amt = 0.55): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return '#AEAEB2'
  const n = parseInt(m[1], 16)
  const mix = (c: number) => Math.round(c + (255 - c) * amt)
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => mix(c).toString(16).padStart(2, '0')).join('')}`
}

const pctColor = (pct: number) => (pct >= 67 ? C.orange : pct >= 34 ? C.stone : C.blue)
const pctTextColor = (pct: number) => (pct >= 67 ? C.orangeText : pct >= 34 ? C.mute : C.blueText)

export default function LeaderboardTable({
  rows,
  cols: baseCols,
  moreCols = [],
  nLabel,
  nDigits = 0,
  sortKey,
  sortAsc,
  canFilter,
  minText,
  signedIn = false,
  initialFollowedIds = [],
  exportName = 'x9lab-stats',
  group,
  ctx,
  seasons = [],
  freeRowLimit,
  gateTitle,
  gateSource = 'stats_leaderboard_gate',
}: {
  rows: Row[]
  cols: Col[]
  moreCols?: Col[]
  nLabel: string
  nDigits?: number
  sortKey: string
  sortAsc: boolean
  canFilter: boolean
  minText: string | null
  signedIn?: boolean
  initialFollowedIds?: number[]
  exportName?: string
  group?: 'batting' | 'pitching'
  ctx?: { season: number; sportId: number; gameType: string }
  seasons?: number[]
  freeRowLimit?: number
  gateTitle?: string
  gateSource?: string
}) {
  const acct = useAccount()
  const isPro = acct.state === 'pro'
  const [extra, setExtra] = useState<string[]>([])
  const cols = useMemo(() => [...baseCols, ...extra.map(k => moreCols.find(c => c.key === k)).filter((c): c is Col => !!c)], [baseCols, moreCols, extra])
  const [view, setView] = useState<ViewMode>('table')
  const [kind, setKind] = useState<'hbar' | 'vbar' | 'line' | 'scatter'>('hbar')
  const [yKey, setYKey] = useState<string>('')
  const [xKey, setXKey] = useState<string>('')
  const [topN, setTopN] = useState(15)
  const [y2Key, setY2Key] = useState('')
  const [color2, setColor2] = useState('#3F7CC4')
  const [color, setColor] = useState('#FF5722')
  const [heads, setHeads] = useState(false)
  const [byTeam, setByTeam] = useState(false)
  const teamFill = (abbr: string) => MLB_TEAMS.find(t => t.abbrev === abbr)?.primary_color ?? color
  const [headUris, setHeadUris] = useState<Record<number, string>>({})
  type Cmp = { year: string; custom?: string; rows: Record<number, Record<string, number | null>> | null }
  const [cmps, setCmps] = useState<Cmp[]>([])
  const [cmpErr, setCmpErr] = useState('')
  const yearColor = (c: Cmp, i: number) => c.custom ?? shift(color, Math.min(0.8, 0.5 + 0.15 * i))

  async function addYear(y: string) {
    setCmpErr('')
    if (!y || !ctx || !group || cmps.some(c => c.year === y)) return
    setCmps(cs => [...cs, { year: y, rows: null }])
    try {
      const r = await fetch(`/api/stats/compare?group=${group}&season=${y}&level=${ctx.sportId}&type=${ctx.gameType}`)
      const j = await r.json()
      if (!r.ok) throw new Error(j.error ?? 'failed')
      setCmps(cs => cs.map(c => (c.year === y ? { ...c, rows: j.rows } : c)))
    } catch (e) {
      log.error('LeaderboardTable', 'compare failed', e)
      setCmps(cs => cs.filter(c => c.year !== y))
      setCmpErr(`No ${y} data loaded.`)
    }
  }

  async function loadHeads(ids: number[]) {
    for (const id of ids) {
      if (headUris[id]) continue
      try {
        const u = headshotUrl(id, 120)
        const r = await fetch(`/api/image-proxy?url=${encodeURIComponent(u)}`)
        const j = await r.json()
        if (j.dataUri) setHeadUris(h => ({ ...h, [id]: j.dataUri }))
      } catch (e) {
        log.error('LeaderboardTable', 'headshot failed', [id, e].join(' '))
      }
    }
  }

  const area = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  async function download() {
    if (!area.current) return
    setBusy(true)
    try {
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        await document.fonts.ready
      }
      const url = await toPng(area.current, {
        backgroundColor: '#FFFFFF',
        pixelRatio: 2,
        cacheBust: true,
        filter: n => !(n instanceof HTMLElement && n.dataset.noexport),
      })
      const a = document.createElement('a')
      a.href = url
      a.download = `${exportName}.png`
      a.click()
    } catch (e) {
      log.error('LeaderboardTable', 'export failed', e)
    } finally {
      setBusy(false)
    }
  }

  const [key, setKey] = useState(sortKey)
  const [asc, setAsc] = useState(sortAsc)
  const [qual, setQual] = useState(true)
  const [shown, setShown] = useState(50)
  const [filterText, setFilterText] = useState('')
  const { followed, busyId, toggleFollow } = usePlayerFollows(initialFollowedIds, signedIn, 'stats_row_follow')

  const sorted = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    const base = (canFilter && qual ? rows.filter(r => r.qualified) : rows).filter(
      r => !q || r.name.toLowerCase().includes(q) || r.team.toLowerCase().includes(q),
    )
    const val = (r: Row) => (key === '__n' ? r.n : r.v[key])
    return [...base].sort((a, b) => {
      const x = val(a), y = val(b)
      if (x == null && y == null) return 0
      if (x == null) return 1
      if (y == null) return -1
      return asc ? x - y : y - x
    })
  }, [rows, key, asc, qual, canFilter, filterText])

  // Percentile of each figure among players in the pool (100th = best)
  const ranks = useMemo(() => {
    const pool = canFilter && qual ? rows.filter(r => r.qualified) : rows
    const m: Record<string, { sorted: number[]; asc: boolean }> = {}
    for (const c of cols) {
      m[c.key] = {
        sorted: pool.map(r => r.v[c.key]).filter((v): v is number => v != null).sort((a, b) => a - b),
        asc: !!c.asc,
      }
    }
    return m
  }, [rows, cols, qual, canFilter])

  const pctOf = (c: Col, v: number | null): number | null => {
    const r = ranks[c.key]
    if (v == null || !r || r.sorted.length < 2) return null
    const below = r.sorted.filter(x => (r.asc ? x > v : x < v)).length
    return Math.round((below / (r.sorted.length - 1)) * 100)
  }

  const tip = (c: Col, v: number | null) => {
    const r = ranks[c.key]
    const pct = pctOf(c, v)
    if (v == null || !r || pct == null) return undefined
    const better = r.sorted.filter(x => (r.asc ? x < v : x > v)).length
    return `${pct}${['th', 'st', 'nd', 'rd'][pct % 100 > 10 && pct % 100 < 14 ? 0 : pct % 10 < 4 ? pct % 10 : 0]} percentile · ${better + 1} of ${r.sorted.length}`
  }

  const isGated = !signedIn && freeRowLimit != null && sorted.length > freeRowLimit
  const visibleRows = isGated ? sorted.slice(0, freeRowLimit) : sorted.slice(0, shown)
  const blurredPreviewRows = isGated ? sorted.slice(freeRowLimit, freeRowLimit + 4) : []

  const activeCol = cols.find(c => c.key === key) ?? cols[0]
  const secondaryCols = cols.filter(c => c.key !== activeCol?.key).slice(0, 3)
  const secondaryCol = secondaryCols[0]

  const poolSummary = useMemo(() => {
    if (!activeCol) return { median: null as number | null, min: null as number | null, max: null as number | null }
    const poolNums = sorted
      .map(r => r.v[activeCol.key])
      .filter((v): v is number => v != null)
      .sort((a, b) => a - b)
    if (poolNums.length === 0) return { median: null, min: null, max: null }
    return {
      median: poolNums[Math.floor(poolNums.length / 2)],
      min: poolNums[0],
      max: poolNums[poolNums.length - 1],
    }
  }, [sorted, activeCol])

  // Club concentration breakdown for "By Club" view
  const clubGroups = useMemo(() => {
    if (!activeCol) return []
    const byAbbr = new Map<string, { abbr: string; name: string; teamId: number | null; slug: string | null; primaryColor: string; players: Row[]; avg: number }>()
    const sourceRows = isGated ? visibleRows : sorted
    for (const r of sourceRows) {
      const val = r.v[activeCol.key]
      if (val == null || !r.team) continue
      let g = byAbbr.get(r.team)
      if (!g) {
        const tm = MLB_TEAMS.find(t => t.abbrev === r.team)
        g = { abbr: r.team, name: tm?.name ?? r.team, teamId: tm?.id ?? null, slug: tm?.slug ?? null, primaryColor: tm?.primary_color ?? C.blue, players: [], avg: 0 }
        byAbbr.set(r.team, g)
      }
      g.players.push(r)
    }
    const list = [...byAbbr.values()].map(g => {
      const nums = g.players.map(p => p.v[activeCol.key]).filter((v): v is number => v != null)
      g.avg = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0
      return g
    })
    return list.sort((a, b) => {
      const aTop = a.players[0]?.v[activeCol.key] ?? 0
      const bTop = b.players[0]?.v[activeCol.key] ?? 0
      if (a.players.length !== b.players.length && isGated) return b.players.length - a.players.length
      return asc ? a.avg - b.avg || aTop - bTop : b.avg - a.avg || bTop - aTop
    })
  }, [sorted, visibleRows, isGated, activeCol, asc])

  const exportPayload: LeaderboardExportPayload | null = activeCol
    ? (() => {
        const poolNums = sorted
          .map(r => r.v[activeCol.key])
          .filter((v): v is number => v != null)
          .sort((a, b) => a - b)
        const avgNum = poolNums.length ? poolNums.reduce((a, b) => a + b, 0) / poolNums.length : null
        const minNum = poolNums.length ? (asc ? poolNums[poolNums.length - 1] : poolNums[0]) : null
        const medNum = poolNums.length ? poolNums[Math.floor(poolNums.length / 2)] : null
        return {
          exportName,
          boardLabel: group === 'pitching' ? 'Pitching' : group === 'batting' ? 'Batting' : 'Statcast / Advanced',
          statLabel: activeCol.label,
          nLabel,
          nDigits,
          season: ctx?.season ?? new Date().getFullYear(),
          asc,
          minText,
          poolCount: sorted.length,
          boardAvgDisplay: fmt(avgNum, activeCol) || '-',
          boardAvgNum: avgNum,
          poolMinNum: minNum,
          poolMinDisplay: fmt(minNum, activeCol) || '-',
          poolMedianNum: medNum,
          poolMedianDisplay: fmt(medNum, activeCol) || '-',
          rows: sorted
            .filter(r => r.v[activeCol.key] != null)
            .slice(0, 10)
            .map(r => ({
              id: r.id,
              name: r.name,
              team: r.team,
              n: r.n,
              primaryNum: r.v[activeCol.key] as number,
              primaryDisplay: fmt(r.v[activeCol.key], activeCol),
              pct: pctOf(activeCol, r.v[activeCol.key]),
              secondaryLabel: secondaryCol?.label,
              secondaryDisplay: secondaryCol ? fmt(r.v[secondaryCol.key], secondaryCol) : undefined,
            })),
        }
      })()
    : null

  const click = (k: string, defAsc: boolean) => {
    if (k === key) setAsc(a => !a)
    else {
      setKey(k)
      setAsc(defAsc)
    }
  }

  const th = (k: string, label: string, defAsc: boolean, left = false, tipText?: string) => (
    <th
      key={k}
      title={tipText}
      aria-sort={key === k ? (asc ? 'ascending' : 'descending') : 'none'}
      style={{
        padding: '9px 10px',
        textAlign: left ? 'left' : 'right',
        whiteSpace: 'nowrap',
        background: C.sand,
        borderBottom: `1.5px solid ${C.lineStrong}`,
        ...(left ? { position: 'sticky', left: 0, zIndex: 2 } : {}),
      }}
    >
      <button
        type="button"
        onClick={() => click(k, defAsc)}
        style={{
          background: 'none',
          border: 0,
          padding: '0 0 2px',
          font: 'inherit',
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: '.05em',
          textTransform: 'uppercase',
          color: key === k ? C.ink : C.body,
          cursor: 'pointer',
          borderBottom: key === k ? `2px solid ${C.orange}` : '2px solid transparent',
        }}
      >
        {label}
        {key === k ? (asc ? ' ▲' : ' ▼') : ''}
      </button>
    </th>
  )

  const handleSelectView = (next: ViewMode) => {
    if (next === 'chart' && !signedIn) {
      openSignup('stats_graph_lock')
      return
    }
    setView(next)
  }

  const gateBanner = isGated ? (
    <div
      style={{
        marginTop: 14,
        padding: '22px 20px',
        borderRadius: 6,
        background: `color-mix(in srgb, ${C.orangeTint} 45%, ${C.card})`,
        border: `1px solid ${C.orangeBorder}`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: 8,
      }}
    >
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: C.orangeText, fontSize: 10.5, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
        <Lock size={12} aria-hidden="true" />
        Free Account Required
      </div>
      <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: C.ink, letterSpacing: '-0.015em' }}>
        {gateTitle ?? `Unlock all ${sorted.length.toLocaleString('en-US')} players on this board`}
      </h3>
      <p style={{ margin: 0, fontSize: 13, color: C.body, maxWidth: 520, lineHeight: 1.5 }}>
        Create a free x9Lab account (no credit card) to view the full leaderboard, unlock Statcast &amp; Advanced boards, build multi-year charts, and follow players.
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 4 }}>
        <button
          type="button"
          onClick={() => openSignup(gateSource)}
          style={{
            border: 0,
            borderRadius: 6,
            minHeight: 42,
            padding: '0 18px',
            background: C.orange,
            color: '#FFFFFF',
            fontFamily: 'inherit',
            fontSize: 13.5,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Create free account →
        </button>
        <Link
          href="/login"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            borderRadius: 6,
            minHeight: 42,
            padding: '0 16px',
            border: `1px solid ${C.lineStrong}`,
            background: C.card,
            color: C.ink,
            fontSize: 13.5,
            fontWeight: 700,
            textDecoration: 'none',
          }}
        >
          Sign in
        </Link>
      </div>
    </div>
  ) : null

  return (
    <div style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <style>{`
        .lbt-row {
          border-top: 1px solid ${C.line};
          background: ${C.card};
          transition: background-color 140ms ease;
        }
        .lbt-row:nth-child(even) {
          background: ${C.soft};
        }
        .lbt-row td.lbt-sticky {
          background: inherit;
          transition: background-color 140ms ease;
        }
        .lbt-follow {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 0 7px;
          min-height: 24px;
          border-radius: 6px;
          border: 1px solid ${C.lineStrong};
          background: ${C.card};
          color: ${C.body};
          font-size: 10.5px;
          font-weight: 700;
          cursor: pointer;
          transition: transform 100ms ease-out, opacity 140ms ease, border-color 140ms ease, color 140ms ease;
        }
        .lbt-follow:hover { border-color: ${C.orangeBorder}; color: ${C.orangeText}; }
        .lbt-follow[data-on="true"] {
          background: ${C.goodTint};
          border-color: color-mix(in srgb, ${C.good} 35%, ${C.line});
          color: ${C.goodText};
        }
        .lbt-follow:active { transform: scale(0.95); }
        .lbt-seg {
          display: inline-flex;
          flex-wrap: wrap;
          gap: 4px;
          padding: 4px;
          border-radius: 6px;
          background: ${C.sand};
        }
        .lbt-seg-btn {
          border: 0;
          border-radius: 6px;
          min-height: 34px;
          padding: 0 11px;
          font-family: ${SANS};
          font-size: 12px;
          font-weight: 700;
          color: ${C.body};
          background: transparent;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          transition: background 140ms ease, color 140ms ease, transform 100ms ease-out;
        }
        .lbt-seg-btn:hover { color: ${C.ink}; }
        .lbt-seg-btn:active { transform: scale(0.97); }
        .lbt-seg-btn[aria-pressed="true"] {
          background: ${C.card};
          color: ${C.ink};
          outline: 1px solid ${C.lineStrong};
        }
        .lbt-cards-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
          gap: 12px;
        }
        .lbt-pcard {
          position: relative;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 14px 16px;
          border-radius: 6px;
          background: ${C.card};
          border: 1px solid ${C.line};
          text-decoration: none;
          color: ${C.ink};
          transition: border-color 140ms ease, transform 100ms ease-out;
        }
        .lbt-pcard > * { position: relative; z-index: 1; }
        .lbt-pcard:hover { border-color: ${C.orangeBorder}; }
        .lbt-pcard:active { transform: scale(0.985); }
        .lbt-clubs-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
          gap: 12px;
        }
        .lbt-club-card {
          position: relative;
          overflow: hidden;
          background: ${C.card};
          border: 1px solid ${C.line};
          border-radius: 6px;
          padding: 14px 16px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .lbt-dist-row {
          display: grid;
          grid-template-columns: 28px minmax(140px, 210px) minmax(0, 1fr) 56px 38px;
          align-items: center;
          gap: 10px;
          padding: 7px 6px;
          border-top: 1px solid ${C.line};
          text-decoration: none;
          color: ${C.ink};
        }
        .lbt-dist-row:hover { background: ${C.soft}; }
        @media (hover: hover) {
          .lbt-row:hover, .lbt-row:hover td.lbt-sticky {
            background: color-mix(in srgb, ${C.orangeTint} 26%, ${C.card});
          }
          .lbt-follow[data-on="false"] { opacity: 0; }
          .lbt-row:hover .lbt-follow, .lbt-row:focus-within .lbt-follow { opacity: 1; }
        }
        @media (max-width: 720px) {
          .lbt-seg-btn { min-height: 40px; }
          .lbt-dist-row { grid-template-columns: 24px 128px minmax(0, 1fr) 48px 34px; gap: 6px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .lbt-seg-btn, .lbt-pcard, .lbt-follow { transition: none; transform: none; }
        }
      `}</style>

      {/* Toolbar: Search + Qualified + Sort selector (for card/dist/club views) + 5 View Modes */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 12px', margin: '0 0 14px' }}>
        <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 280 }}>
          <Search size={14} color={C.mute} aria-hidden="true" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
          <input
            type="search"
            value={filterText}
            onChange={e => setFilterText(e.target.value)}
            placeholder="Filter player or team (e.g. PHI)…"
            aria-label="Filter leaderboard by player or team"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              height: 40,
              padding: '0 10px 0 32px',
              borderRadius: 6,
              border: `1px solid ${C.lineStrong}`,
              background: C.card,
              color: C.ink,
              fontFamily: 'inherit',
              fontSize: 13,
              fontWeight: 600,
            }}
          />
        </div>

        {canFilter ? (
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              height: 40,
              padding: '0 11px',
              borderRadius: 6,
              border: `1px solid ${qual ? C.orangeBorder : C.lineStrong}`,
              background: qual ? C.orangeTint : C.card,
              color: qual ? C.orangeText : C.body,
              fontWeight: 700,
              fontSize: 12.5,
              cursor: 'pointer',
            }}
          >
            <input type="checkbox" checked={qual} onChange={e => { setQual(e.target.checked); setShown(50) }} style={{ width: 15, height: 15, accentColor: '#FF5722' }} />
            Qualified only
          </label>
        ) : null}

        {view !== 'table' && view !== 'chart' && activeCol ? (
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: C.mute }}>
            <span>Rank by</span>
            <select
              aria-label="Sort leaderboard metric"
              value={activeCol.key}
              onChange={e => {
                const c = cols.find(x => x.key === e.target.value)
                if (c) {
                  setKey(c.key)
                  setAsc(!!c.asc)
                }
              }}
              style={{ height: 40, border: `1px solid ${C.lineStrong}`, borderRadius: 6, padding: '0 10px', background: C.card, color: C.ink, fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}
            >
              {cols.map(c => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>
          </label>
        ) : null}

        {moreCols.length && view === 'table' ? (
          <select
            aria-label="Extra stat column"
            value=""
            onChange={e => { if (e.target.value) setExtra(x => [...x, e.target.value]) }}
            style={{ height: 40, border: `1px solid ${C.lineStrong}`, borderRadius: 6, padding: '0 10px', background: C.card, color: C.ink, fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}
          >
            <option value="">+ Stat column</option>
            {moreCols.filter(c => !extra.includes(c.key)).map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        ) : null}

        {extra.map(k => {
          const c = moreCols.find(x => x.key === k)
          return c ? (
            <button key={k} type="button" onClick={() => setExtra(x => x.filter(y => y !== k))} aria-label={`Remove ${c.label}`} style={{ border: `1px solid ${C.orangeBorder}`, background: C.orangeTint, color: C.orangeText, borderRadius: 6, minHeight: 34, padding: '0 9px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
              {c.label} ×
            </button>
          ) : null
        })}

        {/* 5 Alternative Views Segmented Control + Export */}
        <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="lbt-seg" role="group" aria-label="Leaderboard view mode">
            <button type="button" className="lbt-seg-btn" aria-pressed={view === 'table'} onClick={() => handleSelectView('table')}>Table</button>
            <button type="button" className="lbt-seg-btn" aria-pressed={view === 'cards'} onClick={() => handleSelectView('cards')}>Cards</button>
            <button type="button" className="lbt-seg-btn" aria-pressed={view === 'distribution'} onClick={() => handleSelectView('distribution')}>Distribution</button>
            <button type="button" className="lbt-seg-btn" aria-pressed={view === 'clubs'} onClick={() => handleSelectView('clubs')}>By club</button>
            <button type="button" className="lbt-seg-btn" aria-pressed={view === 'chart'} onClick={() => handleSelectView('chart')}>
              {!signedIn && <Lock size={11} aria-hidden="true" />}
              <span>Chart studio</span>
            </button>
          </div>
          {exportPayload && <LeaderboardXExportModal payload={exportPayload} />}
          {signedIn && (isPro ? (
            <button type="button" onClick={download} disabled={busy} style={{ background: C.card, border: `1px solid ${C.lineStrong}`, borderRadius: 6, height: 38, padding: '0 12px', fontSize: 12, fontWeight: 700, color: C.ink, cursor: 'pointer', fontFamily: 'inherit' }}>
              {busy ? 'Preparing…' : 'Download PNG'}
            </button>
          ) : (
            <Link
              href="/pricing"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                height: 38,
                border: `1px solid ${C.lineStrong}`,
                borderRadius: 6,
                padding: '0 11px',
                background: C.sand,
                fontSize: 12,
                fontWeight: 700,
                color: C.body,
                textDecoration: 'none',
              }}
            >
              <Lock size={12} aria-hidden="true" />
              <span>PNG · Pro</span>
            </Link>
          ))}
        </div>
      </div>

      <div ref={area}>
        {/* VIEW 1: INTERACTIVE CHART STUDIO */}
        {view === 'chart' && signedIn ? (() => {
          const all = [...baseCols, ...moreCols]
          const colY = all.find(c => c.key === (yKey || (key === '__n' ? baseCols[0].key : key))) ?? baseCols[0]
          const colX = all.find(c => c.key === (xKey || baseCols[1]?.key)) ?? baseCols[1] ?? baseCols[0]
          const pool = sorted.filter(r => r.v[colY.key] != null).sort((a, b) => (colY.asc ? 1 : -1) * ((a.v[colY.key] as number) - (b.v[colY.key] as number)))
          const data = pool.slice(0, topN).map(r => ({
            id: r.id,
            fill: byTeam ? teamFill(r.team) : color,
            name: r.name,
            v: r.v[colY.key] as number,
            p: (y2Key ? r.v[y2Key] : null) as number | null,
            x: r.v[colX.key] as number,
            ...Object.fromEntries(cmps.map(c => [`o${c.year}`, c.rows?.[r.id]?.[colY.key] ?? null])),
          }) as Record<string, number | string | null> & { id: number; fill: string; name: string; v: number; p: number | null; x: number })
          const col2 = kind !== 'scatter' && y2Key && y2Key !== colY.key ? all.find(c => c.key === y2Key) ?? null : null
          const mainName = col2 ? `${colY.label} ${ctx?.season ?? ''}`.trim() : String(ctx?.season ?? 'Now')
          const ready = cmps.filter(c => c.rows)
          const overlay = ready.length > 0 && kind !== 'scatter'
          const swatches = ['#FF5722', '#3F7CC4', '#1D1D1F', '#1D9E75', '#7C3AED', '#FDE047']
          const sc = kind === 'scatter' ? pool.slice(0, topN).filter(r => r.v[colX.key] != null).map(r => ({ name: r.name, fill: byTeam ? teamFill(r.team) : color, x: r.v[colX.key] as number, y: r.v[colY.key] as number })) : []
          const sel: React.CSSProperties = { height: 36, border: `1px solid ${C.lineStrong}`, borderRadius: 6, padding: '0 8px', background: C.card, font: 'inherit', fontSize: 12.5 }
          const lab: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: C.body }
          const title = col2 ? `${colY.label} and ${col2.label}: top ${data.length} by ${colY.label}${overlay ? `, ${ctx?.season} against ${ready.map(c => c.year).join(', ')}` : ''}` : overlay ? `${colY.label}: top ${data.length}, ${ctx?.season} against ${ready.map(c => c.year).join(', ')}` : kind === 'scatter' ? `${colY.label} against ${colX.label}: top ${sc.length} by ${colY.label}` : `${colY.label}: top ${data.length}`
          const f = (v: unknown, c: Col) => fmt(Number(v), c)
          return (
            <div>
              <div data-noexport="1" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px', margin: '0 0 12px', padding: '10px 12px', borderRadius: 6, background: C.sand }}>
                <label style={lab}>Chart<select style={sel} value={kind} onChange={e => setKind(e.target.value as typeof kind)}><option value="hbar">Horizontal bars</option><option value="vbar">Vertical bars</option><option value="line">Line</option><option value="scatter">Scatter (two stats)</option></select></label>
                <label style={lab}>{kind === 'scatter' ? 'Up' : 'Stat'}<select style={sel} value={colY.key} onChange={e => setYKey(e.target.value)}>{all.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
                {kind !== 'scatter' ? (
                  <label style={lab}>Compare with
                    <select style={sel} value={y2Key} onChange={e => setY2Key(e.target.value)}><option value="">No second stat</option>{all.filter(c => c.key !== colY.key).map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select>
                    {col2 ? <input type="color" value={color2} onChange={e => setColor2(e.target.value)} aria-label="Colour for the second stat" style={{ width: 26, height: 26, border: 0, padding: 0, background: 'none', cursor: 'pointer' }} /> : null}
                  </label>
                ) : null}
                {kind === 'scatter' ? <label style={lab}>Across<select style={sel} value={colX.key} onChange={e => setXKey(e.target.value)}>{all.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label> : null}
                <label style={lab}>Colour
                  <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                    {swatches.map(c => <button key={c} type="button" aria-label={`Bar colour ${c}`} onClick={() => setColor(c)} style={{ width: 20, height: 20, borderRadius: 4, background: c, border: color === c ? '2px solid #1D1D1F' : `1px solid ${C.lineStrong}`, cursor: 'pointer', padding: 0 }} />)}
                    <input type="color" value={color} onChange={e => setColor(e.target.value)} aria-label="Choose any bar colour" style={{ width: 26, height: 26, border: 0, padding: 0, background: 'none', cursor: 'pointer' }} />
                  </span>
                </label>
                <label style={lab}><input type="checkbox" checked={byTeam} onChange={e => setByTeam(e.target.checked)} />Team colours</label>
                {kind === 'hbar' ? <label style={lab}><input type="checkbox" checked={heads} onChange={e => { setHeads(e.target.checked); if (e.target.checked) loadHeads(data.map(d => d.id)) }} />Headshots</label> : null}
                {ctx && group && seasons.length ? (
                  <label style={lab}>Overlay years
                    <select style={sel} value="" onChange={e => addYear(e.target.value)}>
                      <option value="">Choose a year</option>
                      {seasons.filter(y => y !== ctx.season && !cmps.some(c => c.year === String(y))).map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </label>
                ) : null}
                {cmps.map((c, i) => (
                  <span key={c.year} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, border: `1px solid ${C.lineStrong}`, borderRadius: 6, background: C.card, padding: '2px 8px', fontSize: 12.5, fontWeight: 700 }}>
                    <input type="color" value={yearColor(c, i)} onChange={e => setCmps(cs => cs.map(x => (x.year === c.year ? { ...x, custom: e.target.value } : x)))} aria-label={`Colour for ${c.year}`} style={{ width: 22, height: 22, border: 0, padding: 0, background: 'none', cursor: 'pointer' }} />
                    {c.year}{c.rows ? '' : ' …'}
                    <button type="button" onClick={() => setCmps(cs => cs.filter(x => x.year !== c.year))} aria-label={`Remove ${c.year}`} style={{ border: 0, background: 'none', cursor: 'pointer', fontWeight: 800 }}>×</button>
                  </span>
                ))}
                {cmpErr ? <span style={{ fontSize: 12.5, color: C.badText }}>{cmpErr}</span> : null}
                <label style={lab}>Top<select style={sel} value={topN} onChange={e => setTopN(Number(e.target.value))}>{[10, 15, 25, 50].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
              </div>
              <div style={{ background: C.card, border: `1px solid ${C.line}`, borderTop: `2px solid ${C.orange}`, borderRadius: 6, padding: '16px 18px 12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 8 }}>
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orangeText }}>
                      x9Lab MLB Chart · {ctx?.season ?? new Date().getFullYear()}{canFilter && qual ? ' · Qualified' : ''}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 18, color: C.ink, marginTop: 2 }}>{title}</div>
                  </div>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: C.blueText }}>@x9LabHQ</span>
                </div>
                <div style={{ width: '100%', height: kind === 'hbar' ? Math.max(240, data.length * (32 + (overlay ? ready.length * 18 : 0))) : 380 }}>
                  <ResponsiveContainer>
                    {kind === 'hbar' ? (
                      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 56, top: 4, bottom: 4 }}>
                        <CartesianGrid horizontal={false} stroke="#E8E8ED" />
                        <XAxis xAxisId="a" type="number" hide domain={[0, 'dataMax']} />
                        {col2 ? <XAxis xAxisId="b" type="number" hide domain={[0, 'dataMax']} /> : null}
                        <YAxis type="category" dataKey="name" width={heads ? 190 : 150} axisLine={false} tickLine={false}
                          tick={(p: { x?: number | string; y?: number | string; payload?: { value?: string | number; index?: number } }) => {
                            const d = data[p.payload?.index ?? -1]
                            return (
                              <g transform={`translate(${p.x},${p.y})`}>
                                {heads && d && headUris[d.id] ? <image href={headUris[d.id]} x={-190} y={-13} width={26} height={26} /> : null}
                                <text x={-6} y={0} dy={4} textAnchor="end" fontSize={13} fill="#1D1D1F">{p.payload?.value}</text>
                              </g>
                            )
                          }} />
                        {overlay || col2 ? <Legend verticalAlign="top" /> : null}
                        <Bar xAxisId="a" dataKey="v" name={mainName} fill={color} radius={[0, 3, 3, 0]} isAnimationActive={false}>{data.map(d => <Cell key={d.id} fill={d.fill} />)}<LabelList dataKey="v" position="right" formatter={(v: unknown) => f(v, colY)} style={{ fontSize: 13, fontWeight: 800, fill: '#1D1D1F' }} /></Bar>
                        {overlay ? ready.map(c => <Bar xAxisId="a" key={c.year} dataKey={`o${c.year}`} name={col2 ? `${colY.label} ${c.year}` : c.year} fill={yearColor(c, cmps.indexOf(c))} radius={[0, 3, 3, 0]} isAnimationActive={false}><LabelList dataKey={`o${c.year}`} position="right" formatter={(v: unknown) => (v == null ? '' : f(v, colY))} style={{ fontSize: 12, fill: '#6E6E73' }} /></Bar>) : null}
                        {col2 ? <Bar xAxisId="b" dataKey="p" name={col2.label} fill={color2} radius={[0, 3, 3, 0]} isAnimationActive={false}><LabelList dataKey="p" position="right" formatter={(v: unknown) => (v == null ? '' : f(v, col2))} style={{ fontSize: 12, fontWeight: 800, fill: color2 }} /></Bar> : null}
                      </BarChart>
                    ) : kind === 'vbar' ? (
                      <BarChart data={data} margin={{ left: 0, right: 8, top: 22, bottom: 70 }}>
                        <CartesianGrid vertical={false} stroke="#E8E8ED" />
                        <XAxis dataKey="name" interval={0} angle={-40} textAnchor="end" height={80} tick={{ fontSize: 12, fill: '#1D1D1F' }} />
                        <YAxis yAxisId="a" tick={{ fontSize: 12 }} width={46} />
                        {col2 ? <YAxis yAxisId="b" orientation="right" tick={{ fontSize: 12, fill: color2 }} width={46} /> : null}
                        {overlay || col2 ? <Legend verticalAlign="top" /> : null}
                        <Bar yAxisId="a" dataKey="v" name={mainName} fill={color} radius={[3, 3, 0, 0]} isAnimationActive={false}>{data.map(d => <Cell key={d.id} fill={d.fill} />)}{data.length <= 25 ? <LabelList dataKey="v" position="top" formatter={(v: unknown) => f(v, colY)} style={{ fontSize: 11, fontWeight: 800, fill: '#1D1D1F' }} /> : null}</Bar>
                        {overlay ? ready.map(c => <Bar yAxisId="a" key={c.year} dataKey={`o${c.year}`} name={col2 ? `${colY.label} ${c.year}` : c.year} fill={yearColor(c, cmps.indexOf(c))} radius={[3, 3, 0, 0]} isAnimationActive={false} />) : null}
                        {col2 ? <Bar yAxisId="b" dataKey="p" name={col2.label} fill={color2} radius={[3, 3, 0, 0]} isAnimationActive={false} /> : null}
                      </BarChart>
                    ) : kind === 'line' ? (
                      <LineChart data={data} margin={{ left: 0, right: 16, top: 12, bottom: 70 }}>
                        <CartesianGrid stroke="#E8E8ED" />
                        <XAxis dataKey="name" interval={0} angle={-40} textAnchor="end" height={80} tick={{ fontSize: 12, fill: '#1D1D1F' }} />
                        <YAxis yAxisId="a" tick={{ fontSize: 12 }} width={46} domain={['auto', 'auto']} />
                        {col2 ? <YAxis yAxisId="b" orientation="right" tick={{ fontSize: 12, fill: color2 }} width={46} domain={['auto', 'auto']} /> : null}
                        <Tooltip />
                        {overlay || col2 ? <Legend verticalAlign="top" /> : null}
                        <Line yAxisId="a" type="monotone" dataKey="v" name={mainName} stroke={color} strokeWidth={2} dot={{ r: 3, fill: '#1D1D1F' }} isAnimationActive={false} />
                        {overlay ? ready.map(c => <Line yAxisId="a" key={c.year} type="monotone" dataKey={`o${c.year}`} name={col2 ? `${colY.label} ${c.year}` : c.year} stroke={yearColor(c, cmps.indexOf(c))} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3, fill: yearColor(c, cmps.indexOf(c)) }} isAnimationActive={false} connectNulls />) : null}
                        {col2 ? <Line yAxisId="b" type="monotone" dataKey="p" name={col2.label} stroke={color2} strokeWidth={2} dot={{ r: 3, fill: color2 }} isAnimationActive={false} connectNulls /> : null}
                      </LineChart>
                    ) : (
                      <ScatterChart margin={{ left: 0, right: 24, top: 12, bottom: 24 }}>
                        <CartesianGrid stroke="#E8E8ED" />
                        <XAxis type="number" dataKey="x" name={colX.label} domain={['auto', 'auto']} tick={{ fontSize: 12 }} label={{ value: colX.label, position: 'insideBottom', offset: -12, fontSize: 12 }} />
                        <YAxis type="number" dataKey="y" name={colY.label} domain={['auto', 'auto']} tick={{ fontSize: 12 }} width={46} />
                        <ZAxis range={[60, 60]} />
                        <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ payload }) => payload && payload[0] ? <div style={{ background: '#1D1D1F', color: '#fff', padding: '6px 10px', fontSize: 12, borderRadius: 6 }}><b>{(payload[0].payload as { name: string }).name}</b><br />{colX.label} {f((payload[0].payload as { x: number }).x, colX)} · {colY.label} {f((payload[0].payload as { y: number }).y, colY)}</div> : null} />
                        <Scatter data={sc} fill={color} isAnimationActive={false}>{sc.map(d => <Cell key={d.name} fill={d.fill} />)}</Scatter>
                      </ScatterChart>
                    )}
                  </ResponsiveContainer>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, paddingTop: 8, borderTop: `1px solid ${C.line}`, fontSize: 11.5, fontWeight: 600, color: C.mute }}>
                  <span>Data: MLB Stats API / Baseball Savant · n = {sorted.length} players</span>
                  <span style={{ color: C.ink, fontWeight: 800 }}>xlab9.com · @x9LabHQ</span>
                </div>
              </div>
            </div>
          )
        })()

        /* VIEW 2: VISUAL PLAYER CARDS GRID */
        : view === 'cards' && activeCol ? (
          <div>
            <div className="lbt-cards-grid">
              {visibleRows.map((r, i) => {
                const val = r.v[activeCol.key]
                const pct = pctOf(activeCol, val) ?? 50
                const tone = pctColor(pct)
                const tm = MLB_TEAMS.find(t => t.abbrev === r.team)
                const clubCol = tm?.primary_color ?? tone
                const isTracked = signedIn && followed.has(r.id)
                return (
                  <Link
                    key={r.id}
                    href={playerPath(r.id, r.name)}
                    className="lbt-pcard"
                    style={{
                      borderColor: `color-mix(in srgb, ${clubCol} 38%, ${C.line})`,
                      borderTop: `3px solid ${clubCol}`,
                      background: `linear-gradient(135deg, color-mix(in srgb, ${clubCol} ${i === 0 ? '18%' : '13%'}, ${C.card}) 0%, color-mix(in srgb, ${clubCol} 6%, ${C.card}) 100%)`,
                    }}
                  >
                    {tm && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={teamLogoUrl(tm.id)}
                        alt=""
                        aria-hidden="true"
                        width={76}
                        height={76}
                        style={{
                          position: 'absolute',
                          right: -8,
                          bottom: -8,
                          width: 76,
                          height: 76,
                          objectFit: 'contain',
                          opacity: 0.09,
                          pointerEvents: 'none',
                          zIndex: 0,
                        }}
                      />
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <Headshot id={r.id} name={r.name} size={44} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                            <span style={{ fontSize: 10.5, fontWeight: 800, color: i < 3 ? C.orangeText : C.body }}>#{i + 1}</span>
                            <b style={{ fontSize: 14, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</b>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 3, fontSize: 11.5, color: C.body }}>
                            {tm && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={teamLogoUrl(tm.id)} alt="" width={16} height={16} style={{ width: 16, height: 16, objectFit: 'contain', flexShrink: 0 }} />
                            )}
                            <TeamChip abbr={r.team} />
                            <span>· {nDigits ? r.n.toFixed(nDigits) : r.n} {nLabel}</span>
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute }}>{activeCol.label}</div>
                        <div style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 800, color: pct >= 85 ? C.orangeText : C.ink, lineHeight: 1.05 }}>
                          {fmt(val, activeCol) || '-'}
                        </div>
                      </div>
                    </div>

                    {/* Inline MLB percentile bar */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 36px', alignItems: 'center', gap: 8 }}>
                      <div style={{ height: 6, borderRadius: 3, background: C.sand, overflow: 'hidden' }}>
                        <div style={{ width: `${Math.max(4, pct)}%`, height: '100%', background: tone, borderRadius: 3 }} />
                      </div>
                      <span style={{ fontSize: 11, fontWeight: 800, color: pctTextColor(pct), textAlign: 'right' }}>{pct}p</span>
                    </div>

                    {/* 3 supporting stats + follow action */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 8, borderTop: `1px solid ${C.line}` }}>
                      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                        {secondaryCols.map(c => (
                          <div key={c.key}>
                            <div style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', color: C.mute }}>{c.label}</div>
                            <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>{fmt(r.v[c.key], c) || '-'}</div>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="lbt-follow"
                        style={{ opacity: 1 }}
                        data-on={isTracked}
                        disabled={busyId === r.id}
                        onClick={ev => void toggleFollow(r.id, r.name, ev)}
                      >
                        {isTracked ? <Check size={10} aria-hidden="true" /> : <Plus size={10} aria-hidden="true" />}
                        <span>{isTracked ? 'Tracked' : 'Follow'}</span>
                      </button>
                    </div>
                  </Link>
                )
              })}
            </div>
            {gateBanner}
          </div>
        )

        /* VIEW 3: LEAGUE DISTRIBUTION & GAP VS MEDIAN */
        : view === 'distribution' && activeCol ? (() => {
          const distRows = visibleRows.filter(r => r.v[activeCol.key] != null).slice(0, 25)
          const minV = poolSummary.min ?? 0
          const maxV = poolSummary.max ?? 1
          const span = Math.max(maxV - minV, 0.0001)
          const posPct = (v: number) => {
            const raw = activeCol.asc ? (maxV - v) / span : (v - minV) / span
            return Math.max(4, Math.min(100, raw * 100))
          }
          const medPos = poolSummary.median != null ? posPct(poolSummary.median) : 50
          return (
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, padding: '10px 14px', borderRadius: 6, background: `color-mix(in srgb, ${C.blueTint} 38%, ${C.card})`, border: `1px solid ${C.line}`, marginBottom: 12 }}>
                <div>
                  <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.blueText }}>
                    League distribution · {activeCol.label}
                  </span>
                  <div style={{ fontSize: 13, color: C.body, marginTop: 2 }}>
                    Showing top {distRows.length} players scaled from pool low ({fmt(activeCol.asc ? maxV : minV, activeCol)}) to leader ({fmt(activeCol.asc ? minV : maxV, activeCol)}). Dashed line marks the pool median ({fmt(poolSummary.median, activeCol)}).
                  </div>
                </div>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: C.mute }}>n = {sorted.length} players</span>
              </div>

              <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, overflow: 'hidden', background: C.card }}>
                {distRows.map((r, i) => {
                  const val = r.v[activeCol.key] as number
                  const pct = pctOf(activeCol, val) ?? 50
                  const barW = posPct(val)
                  const tone = pctColor(pct)
                  return (
                    <Link key={r.id} href={playerPath(r.id, r.name)} className="lbt-dist-row" style={{ borderTop: i === 0 ? 'none' : undefined }}>
                      <span style={{ fontSize: 11.5, fontWeight: 800, color: i < 3 ? C.orangeText : C.mute, textAlign: 'right' }}>{i + 1}</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <Headshot id={r.id} name={r.name} size={26} />
                        <span style={{ fontSize: 13, fontWeight: i < 3 ? 800 : 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: C.mute, flexShrink: 0 }}>{r.team}</span>
                      </span>
                      <div style={{ position: 'relative', height: 14, borderRadius: 3, background: C.sand }}>
                        <div style={{ position: 'absolute', left: `${medPos}%`, top: -3, bottom: -3, borderLeft: `1.5px dashed ${C.blueText}`, opacity: 0.7, zIndex: 2 }} title={`Pool median: ${fmt(poolSummary.median, activeCol)}`} />
                        <div style={{ width: `${barW}%`, height: '100%', borderRadius: 3, background: tone }} />
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 800, color: C.ink, textAlign: 'right' }}>{fmt(val, activeCol)}</span>
                      <span style={{ fontSize: 11, fontWeight: 800, color: pctTextColor(pct), textAlign: 'right' }}>{pct}p</span>
                    </Link>
                  )
                })}
              </div>
              {gateBanner}
            </div>
          )
        })()

        /* VIEW 4: BY CLUB CONCENTRATION */
        : view === 'clubs' && activeCol ? (
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, padding: '10px 14px', borderRadius: 6, background: `color-mix(in srgb, ${C.orangeTint} 35%, ${C.card})`, border: `1px solid ${C.line}`, marginBottom: 12 }}>
              <div>
                <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.orangeText }}>
                  Club breakdown · {activeCol.label}
                </span>
                <div style={{ fontSize: 13, color: C.body, marginTop: 2 }}>
                  Clubs ranked by average {activeCol.label} among {isGated ? `top ${visibleRows.length} visible leaders` : `all ${sorted.length} qualifying players on this board`}.
                </div>
              </div>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: C.mute }}>{clubGroups.length} clubs represented</span>
            </div>

            <div className="lbt-clubs-grid">
              {clubGroups.map((g, idx) => (
                <div
                  key={g.abbr}
                  className="lbt-club-card"
                  style={{
                    borderColor: `color-mix(in srgb, ${g.primaryColor} 38%, ${C.line})`,
                    borderTop: `3px solid ${g.primaryColor}`,
                    background: `linear-gradient(135deg, color-mix(in srgb, ${g.primaryColor} 15%, ${C.card}) 0%, color-mix(in srgb, ${g.primaryColor} 6%, ${C.card}) 100%)`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingBottom: 8, borderBottom: `1px solid color-mix(in srgb, ${g.primaryColor} 20%, ${C.line})` }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      {g.teamId ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={teamLogoUrl(g.teamId)} alt="" width={32} height={32} style={{ width: 32, height: 32, objectFit: 'contain', flexShrink: 0 }} />
                      ) : null}
                      <div style={{ minWidth: 0 }}>
                        {g.slug ? (
                          <Link href={`/mlb/teams/${g.slug}`} style={{ fontSize: 14, fontWeight: 700, color: C.ink, textDecoration: 'none' }}>{g.name}</Link>
                        ) : (
                          <span style={{ fontSize: 14, fontWeight: 700, color: C.ink }}>{g.name}</span>
                        )}
                        <div style={{ fontSize: 11, color: C.mute }}>{g.players.length} {g.players.length === 1 ? 'player' : 'players'} on board</div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: C.mute }}>Avg {activeCol.label}</div>
                      <div style={{ fontSize: 17, fontWeight: 800, color: idx < 5 ? C.orangeText : C.ink }}>{fmt(g.avg, activeCol)}</div>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gap: 6 }}>
                    {g.players.slice(0, 4).map(p => (
                      <Link key={p.id} href={playerPath(p.id, p.name)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, textDecoration: 'none', color: C.ink, padding: '2px 0' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                          <Headshot id={p.id} name={p.name} size={24} />
                          <span style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                        </span>
                        <b style={{ fontSize: 12.5, fontWeight: 800, color: C.ink, flexShrink: 0 }}>{fmt(p.v[activeCol.key], activeCol)}</b>
                      </Link>
                    ))}
                    {g.players.length > 4 && (
                      <div style={{ fontSize: 11, color: C.mute }}>+ {g.players.length - 4} more on board</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {gateBanner}
          </div>
        )

        /* VIEW 5: LAB HAIRLINE TABLE */
        : (
          <div style={{ overflowX: 'auto', borderRadius: 6, border: `1px solid ${C.line}`, position: 'relative' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
              <thead>
                <tr style={{ background: C.sand }}>
                  <th style={{ padding: '9px 8px 9px 12px', textAlign: 'right', fontSize: 11, fontWeight: 800, color: C.body, width: 38, borderBottom: `1.5px solid ${C.lineStrong}` }}>#</th>
                  {th('__player', 'Player', false, true)}
                  {th('__n', nLabel, false)}
                  {cols.map(c => th(c.key, c.label, !!c.asc, false, c.tip))}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((r, i) => {
                  const isTracked = signedIn && followed.has(r.id)
                  return (
                    <tr key={r.id} className="lbt-row">
                      <td style={{ padding: '8px 8px 8px 12px', textAlign: 'right', fontSize: 12, fontWeight: i < 3 ? 800 : 600, color: i === 0 ? C.orangeText : i < 3 ? C.blueText : C.mute }}>
                        {i + 1}
                      </td>
                      <td className="lbt-sticky" style={{ padding: '7px 10px', whiteSpace: 'nowrap', position: 'sticky', left: 0, zIndex: 1 }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                          <Link href={playerPath(r.id, r.name)} style={{ display: 'inline-flex', alignItems: 'center', gap: 9, color: C.ink, textDecoration: 'none' }}>
                            <Headshot id={r.id} name={r.name} size={28} />
                            <b style={{ fontWeight: i < 3 ? 800 : 700 }}>{r.name}</b>
                            <TeamChip abbr={r.team} />
                          </Link>
                          <button
                            type="button"
                            className="lbt-follow"
                            data-on={isTracked}
                            disabled={busyId === r.id}
                            aria-label={isTracked ? `Following ${r.name}` : `Follow ${r.name}`}
                            onClick={ev => void toggleFollow(r.id, r.name, ev)}
                          >
                            {isTracked ? <Check size={10} aria-hidden="true" /> : <Plus size={10} aria-hidden="true" />}
                            <span>{isTracked ? 'Tracked' : 'Follow'}</span>
                          </button>
                        </div>
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', color: C.mute, fontWeight: 600 }}>
                        {nDigits ? r.n.toFixed(nDigits) : r.n}
                      </td>
                      {cols.map(c => {
                        const raw = r.v[c.key]
                        const pct = pctOf(c, raw)
                        const isSorted = key === c.key
                        const elite = pct != null && pct >= 90 && (isSorted || c.lead)
                        const cold = pct != null && pct <= 15 && isSorted
                        return (
                          <td
                            key={c.key}
                            title={tip(c, raw)}
                            style={{
                              padding: '8px 10px',
                              textAlign: 'right',
                              fontWeight: isSorted || c.lead ? 800 : 500,
                              color: elite ? C.orangeText : cold ? C.blueText : isSorted ? C.ink : C.body,
                              background: elite
                                ? `color-mix(in srgb, ${C.orangeTint} 65%, transparent)`
                                : cold
                                  ? `color-mix(in srgb, ${C.blueTint} 65%, transparent)`
                                  : isSorted
                                    ? `color-mix(in srgb, ${C.orangeTint} 25%, transparent)`
                                    : undefined,
                              cursor: 'default',
                            }}
                          >
                            {fmt(raw, c)}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}

                {/* Blurred teaser rows when gated behind free signup */}
                {blurredPreviewRows.map((r, idx) => (
                  <tr
                    key={`blur-${r.id}`}
                    aria-hidden="true"
                    style={{ borderTop: `1px solid ${C.line}`, filter: 'blur(4.5px)', opacity: 0.55, userSelect: 'none', pointerEvents: 'none' }}
                  >
                    <td style={{ padding: '8px 8px 8px 12px', textAlign: 'right', color: C.mute }}>{(freeRowLimit ?? 0) + idx + 1}</td>
                    <td style={{ padding: '7px 10px', whiteSpace: 'nowrap' }}><b>{r.name}</b></td>
                    <td style={{ padding: '8px 10px', textAlign: 'right' }}>{nDigits ? r.n.toFixed(nDigits) : r.n}</td>
                    {cols.map(c => <td key={c.key} style={{ padding: '8px 10px', textAlign: 'right' }}>{fmt(r.v[c.key], c)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Free Signup Conversion Overlay Gate */}
            {isGated && (
              <div
                style={{
                  position: 'relative',
                  marginTop: -110,
                  padding: '44px 20px 24px',
                  background: 'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.96) 42%, #FFFFFF 100%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: 8,
                }}
              >
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: C.orangeText, fontSize: 10.5, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                  <Lock size={12} aria-hidden="true" />
                  Free Account Required
                </div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: C.ink, letterSpacing: '-0.015em' }}>
                  {gateTitle ?? `Unlock all ${sorted.length.toLocaleString('en-US')} players on this board`}
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: C.body, maxWidth: 480, lineHeight: 1.5 }}>
                  Create a free x9Lab account (no credit card) to view the full leaderboard, unlock Statcast &amp; Advanced boards, switch to interactive chart studio, and follow players.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 4 }}>
                  <button
                    type="button"
                    onClick={() => openSignup(gateSource)}
                    style={{
                      border: 0,
                      borderRadius: 6,
                      minHeight: 42,
                      padding: '0 18px',
                      background: C.orange,
                      color: '#FFFFFF',
                      fontFamily: 'inherit',
                      fontSize: 13.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Create free account →
                  </button>
                  <Link
                    href="/login"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      borderRadius: 6,
                      minHeight: 42,
                      padding: '0 16px',
                      border: `1px solid ${C.lineStrong}`,
                      background: C.card,
                      color: C.ink,
                      fontSize: 13.5,
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    Sign in
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {!isGated && shown < sorted.length && (view === 'table' || view === 'cards') ? (
        <button
          type="button"
          data-noexport="1"
          onClick={() => setShown(s => s + 50)}
          style={{ margin: '14px 0 0', background: C.card, border: `1px solid ${C.lineStrong}`, borderRadius: 6, minHeight: 42, padding: '0 16px', fontSize: 13, fontWeight: 700, color: C.ink, cursor: 'pointer', fontFamily: 'inherit' }}
        >
          Show 50 more ({sorted.length - shown} remaining)
        </button>
      ) : null}
    </div>
  )
}
