'use client'

// A sortable leaderboard table: rank, player (headshot, name, team chip), n, then the stat columns. Pinned player column; client-side sort.
// "Qualified only" (when the board has a qualification rule) filters the same rows without a reload.
import { playerPath } from '@/lib/player-slug'
import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { Check, Lock, Plus, Search } from 'lucide-react'
import { toPng } from 'html-to-image'
import { headshotUrl } from '@/lib/mlb-assets'
import { MLB_TEAMS } from '@/lib/teams'
import { Bar, BarChart, Cell, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Legend, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'
import { Headshot } from '@/components/home/Logo'
import TeamChip from '@/components/ui/TeamChip'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import LeaderboardXExportModal, { type LeaderboardExportPayload } from './LeaderboardXExportModal'
import { log } from '@/lib/log'

type Row = { id: number; name: string; team: string; n: number; qualified: boolean; v: Record<string, number | null> }
type Col = { key: string; label: string; digits?: number; pct?: boolean; lead?: boolean; asc?: boolean; signed?: boolean; tip?: string }

const fmt = (v: number | null, c: Col) => {
  if (v == null) return ''
  const body = c.digits === 3 ? Math.abs(v).toFixed(3).replace(/^0/, '') : Math.abs(v).toFixed(c.digits ?? 0)
  const sign = c.signed ? (v > 0 ? '+' : v < 0 ? '−' : '') : v < 0 ? '−' : ''
  return sign + body + (c.pct ? '%' : '')
}

/** A lighter, softer version of a colour (mixed with white) for the overlaid year, so it always reads as the same hue. */
function shift(hex: string, amt = 0.55): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return '#bdb6a6'
  const n = parseInt(m[1], 16)
  const mix = (c: number) => Math.round(c + (255 - c) * amt)
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => mix(c).toString(16).padStart(2, '0')).join('')}`
}

export default function LeaderboardTable({ rows, cols: baseCols, moreCols = [], nLabel, nDigits = 0, sortKey, sortAsc, canFilter, minText, signedIn = false, exportName = 'x9lab-stats', group, ctx, seasons = [], freeRowLimit, gateTitle, gateSource = 'stats_leaderboard_gate' }: {
  rows: Row[]; cols: Col[]; moreCols?: Col[]; nLabel: string; nDigits?: number; sortKey: string; sortAsc: boolean; canFilter: boolean; minText: string | null; signedIn?: boolean; exportName?: string; group?: 'batting' | 'pitching'; ctx?: { season: number; sportId: number; gameType: string }; seasons?: number[]; freeRowLimit?: number; gateTitle?: string; gateSource?: string
}) {
  const acct = useAccount()
  const isPro = acct.state === 'pro'
  const [extra, setExtra] = useState<string[]>([])
  const cols = useMemo(() => [...baseCols, ...extra.map(k => moreCols.find(c => c.key === k)).filter((c): c is Col => !!c)], [baseCols, moreCols, extra])
  const [view, setView] = useState<'table' | 'chart'>('table')
  const [kind, setKind] = useState<'hbar' | 'vbar' | 'line' | 'scatter'>('hbar')
  const [yKey, setYKey] = useState<string>('')
  const [xKey, setXKey] = useState<string>('')
  const [topN, setTopN] = useState(15)
  const [y2Key, setY2Key] = useState('')
  const [color2, setColor2] = useState('#6CABDD')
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
    } catch (e) { log.error('LeaderboardTable', 'compare failed', e); setCmps(cs => cs.filter(c => c.year !== y)); setCmpErr(`No ${y} data loaded.`) }
  }
  async function loadHeads(ids: number[]) {
    // Headshots go through the image proxy so the downloaded picture includes them (cross-origin images are otherwise left blank).
    for (const id of ids) {
      if (headUris[id]) continue
      try {
        const u = headshotUrl(id, 120)
        const r = await fetch(`/api/image-proxy?url=${encodeURIComponent(u)}`)
        const j = await r.json()
        if (j.dataUri) setHeadUris(h => ({ ...h, [id]: j.dataUri }))
      } catch (e) { log.error('LeaderboardTable', 'headshot failed', [id, e].join(' ')) }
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
      const a = document.createElement('a'); a.href = url; a.download = `${exportName}.png`; a.click()
    } catch (e) { log.error('LeaderboardTable', 'export failed', e) } finally { setBusy(false) }
  }
  const [key, setKey] = useState(sortKey)
  const [asc, setAsc] = useState(sortAsc)
  const [qual, setQual] = useState(true)
  const [shown, setShown] = useState(50)
  const [filterText, setFilterText] = useState('')
  const [followed, setFollowed] = useState<Set<number>>(() => {
    if (typeof window === 'undefined') return new Set()
    try {
      const raw = window.localStorage.getItem('x9lab_followed_players')
      return new Set(raw ? (JSON.parse(raw) as number[]) : [])
    } catch {
      return new Set()
    }
  })

  function toggleFollow(playerId: number, e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (!signedIn) {
      openSignup('stats_row_follow')
      return
    }
    setFollowed(prev => {
      const next = new Set(prev)
      if (next.has(playerId)) next.delete(playerId)
      else next.add(playerId)
      try {
        window.localStorage.setItem('x9lab_followed_players', JSON.stringify([...next]))
      } catch {
        // ignore storage errors
      }
      return next
    })
  }

  const sorted = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    const base = (canFilter && qual ? rows.filter(r => r.qualified) : rows).filter(r =>
      !q || r.name.toLowerCase().includes(q) || r.team.toLowerCase().includes(q),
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

  // Percentile of each figure among players in the table now (100th = best)
  const ranks = useMemo(() => {
    const pool = canFilter && qual ? rows.filter(r => r.qualified) : rows
    const m: Record<string, { sorted: number[]; asc: boolean }> = {}
    for (const c of cols) m[c.key] = { sorted: pool.map(r => r.v[c.key]).filter((v): v is number => v != null).sort((a, b) => a - b), asc: !!c.asc }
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
  const secondaryCol = cols.find(c => c.key !== activeCol?.key)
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
          boardAvgDisplay: fmt(avgNum, activeCol) || '—',
          boardAvgNum: avgNum,
          poolMinNum: minNum,
          poolMinDisplay: fmt(minNum, activeCol) || '—',
          poolMedianNum: medNum,
          poolMedianDisplay: fmt(medNum, activeCol) || '—',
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

  const click = (k: string, defAsc: boolean) => { if (k === key) setAsc(a => !a); else { setKey(k); setAsc(defAsc) } }
  const th = (k: string, label: string, defAsc: boolean, left = false, tipText?: string) => (
    <th
      key={k}
      title={tipText}
      aria-sort={key === k ? (asc ? 'ascending' : 'descending') : 'none'}
      style={{
        padding: '10px 10px',
        textAlign: left ? 'left' : 'right',
        whiteSpace: 'nowrap',
        background: '#FAF8F3',
        ...(left ? { position: 'sticky', left: 0, zIndex: 2 } : {}),
      }}
    >
      <button
        type="button"
        onClick={() => click(k, defAsc)}
        style={{
          background: 'none',
          border: 0,
          padding: '0 0 3px',
          font: 'inherit',
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: '.06em',
          textTransform: 'uppercase',
          color: key === k ? '#231F1B' : '#7B7266',
          cursor: 'pointer',
          borderBottom: key === k ? '2.5px solid #FF5722' : '2.5px solid transparent',
        }}
      >
        {label}{key === k ? (asc ? ' ▲' : ' ▼') : ''}
      </button>
    </th>
  )
  return (
    <div style={{ fontFamily: 'var(--font-redhat), system-ui, sans-serif', fontVariantNumeric: 'tabular-nums' }}>
      <style>{`
        .lbt-row {
          border-top: 1px solid #EFEAE0;
          background: #FFFFFF;
          transition: background-color 140ms ease;
        }
        .lbt-row td.lbt-sticky {
          background: #FFFFFF;
          transition: background-color 140ms ease;
        }
        .lbt-follow {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 2px 7px;
          min-height: 24px;
          border-radius: 999px;
          border: 1px solid #FFD4C2;
          background: #FFFFFF;
          color: #C83B0E;
          font-size: 10.5px;
          font-weight: 800;
          cursor: pointer;
          transition: transform 120ms cubic-bezier(0.23, 1, 0.32, 1), opacity 140ms ease, background-color 140ms ease;
        }
        .lbt-follow[data-on="true"] {
          background: #E3F4EC;
          border-color: #B4E2CD;
          color: #137959;
        }
        .lbt-follow:active { transform: scale(0.95); }
        @media (hover: hover) {
          .lbt-row:hover, .lbt-row:hover td.lbt-sticky {
            background: #FAF8F3;
          }
          .lbt-follow[data-on="false"] { opacity: 0; }
          .lbt-row:hover .lbt-follow, .lbt-row:focus-within .lbt-follow { opacity: 1; }
        }
      `}</style>

      {/* Modern Toolbar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 14px', margin: '0 0 12px' }}>
        <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 280 }}>
          <Search size={14} color="#7B7266" aria-hidden="true" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
          <input
            type="search"
            value={filterText}
            onChange={e => setFilterText(e.target.value)}
            placeholder="Filter player or team (e.g. PHI)…"
            aria-label="Filter leaderboard by player or team"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              height: 36,
              padding: '0 10px 0 32px',
              borderRadius: 7,
              border: '1px solid #D6CFC2',
              background: '#FAF8F3',
              color: '#231F1B',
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
              height: 36,
              padding: '0 11px',
              borderRadius: 7,
              border: `1px solid ${qual ? '#FFD4C2' : '#E7E2D8'}`,
              background: qual ? '#FFF2EC' : '#FAF8F3',
              color: qual ? '#C83B0E' : '#5B5347',
              fontWeight: 800,
              fontSize: 12.5,
              cursor: 'pointer',
            }}
          >
            <input type="checkbox" checked={qual} onChange={e => { setQual(e.target.checked); setShown(50) }} style={{ width: 15, height: 15, accentColor: '#FF5722' }} />
            Qualified only
          </label>
        ) : null}

        {moreCols.length ? (
          <select
            aria-label="Extra stat column"
            value=""
            onChange={e => { if (e.target.value) setExtra(x => [...x, e.target.value]) }}
            style={{ height: 36, border: '1px solid #D6CFC2', borderRadius: 7, padding: '0 10px', background: '#FFFFFF', color: '#231F1B', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}
          >
            <option value="">+ Extra stat column</option>
            {moreCols.filter(c => !extra.includes(c.key)).map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        ) : null}

        {extra.map(k => {
          const c = moreCols.find(x => x.key === k)
          return c ? (
            <button key={k} type="button" onClick={() => setExtra(x => x.filter(y => y !== k))} aria-label={`Remove ${c.label}`} style={{ border: '1px solid #FFD4C2', background: '#FFF2EC', color: '#C83B0E', borderRadius: 6, padding: '5px 9px', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}>
              {c.label} ×
            </button>
          ) : null
        })}

        {signedIn ? (
          <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', padding: 2, borderRadius: 8, background: '#FAF8F3', border: '1px solid #E7E2D8' }}>
              <button type="button" onClick={() => setView('table')} style={{ border: 0, borderRadius: 6, padding: '5px 11px', fontSize: 12, fontWeight: 800, cursor: 'pointer', background: view === 'table' ? '#FFFFFF' : 'transparent', color: view === 'table' ? '#231F1B' : '#7B7266', boxShadow: view === 'table' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none' }}>Table</button>
              <button type="button" onClick={() => setView('chart')} style={{ border: 0, borderRadius: 6, padding: '5px 11px', fontSize: 12, fontWeight: 800, cursor: 'pointer', background: view === 'chart' ? '#FFFFFF' : 'transparent', color: view === 'chart' ? '#231F1B' : '#7B7266', boxShadow: view === 'chart' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none' }}>Chart</button>
            </div>
            {exportPayload && <LeaderboardXExportModal payload={exportPayload} />}
            {isPro ? (
              <button type="button" onClick={download} disabled={busy} style={{ background: '#FFFFFF', border: '1px solid #D6CFC2', borderRadius: 7, padding: '7px 12px', fontSize: 12, fontWeight: 800, color: '#231F1B', cursor: 'pointer', fontFamily: 'inherit' }}>
                {busy ? 'Preparing…' : 'Download PNG'}
              </button>
            ) : (
              <Link
                href="/pricing"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  height: 36,
                  border: '1px solid #D6CFC2',
                  borderRadius: 7,
                  padding: '0 11px',
                  background: '#FAF8F3',
                  fontSize: 12,
                  fontWeight: 800,
                  color: '#5B5347',
                  textDecoration: 'none',
                }}
              >
                <Lock size={12} aria-hidden="true" />
                <span>PNG</span>
                <span style={{ fontSize: 9.5, fontWeight: 900, padding: '1px 5px', borderRadius: 4, background: '#FF5722', color: '#FFFFFF' }}>PRO</span>
              </Link>
            )}
          </span>
        ) : (
          <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {exportPayload && <LeaderboardXExportModal payload={exportPayload} />}
            <button
              type="button"
              onClick={() => openSignup('stats_graph_lock')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 36,
                border: '1px solid #FFD4C2',
                borderRadius: 7,
                padding: '0 12px',
                background: '#FFF2EC',
                fontWeight: 800,
                fontSize: 12,
                color: '#C83B0E',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              <Lock size={12} aria-hidden="true" />
              <span>Chart mode</span>
              <span style={{ fontSize: 9.5, fontWeight: 900, padding: '1px 5px', borderRadius: 4, background: '#FF5722', color: '#FFFFFF' }}>FREE</span>
            </button>
          </span>
        )}
      </div>
      <div ref={area}>
      {view === 'chart' && signedIn ? (() => {
        const all = [...baseCols, ...moreCols]
        const colY = all.find(c => c.key === (yKey || (key === '__n' ? baseCols[0].key : key))) ?? baseCols[0]
        const colX = all.find(c => c.key === (xKey || baseCols[1]?.key)) ?? baseCols[1] ?? baseCols[0]
        const pool = sorted.filter(r => r.v[colY.key] != null).sort((a, b) => (colY.asc ? 1 : -1) * ((a.v[colY.key] as number) - (b.v[colY.key] as number)))
        const data = pool.slice(0, topN).map(r => ({ id: r.id, fill: byTeam ? teamFill(r.team) : color, name: r.name, v: r.v[colY.key] as number, p: (y2Key ? r.v[y2Key] : null) as number | null, x: r.v[colX.key] as number, ...Object.fromEntries(cmps.map(c => [`o${c.year}`, c.rows?.[r.id]?.[colY.key] ?? null])) } as Record<string, number | string | null> & { id: number; fill: string; name: string; v: number; p: number | null; x: number }))
        const col2 = kind !== 'scatter' && y2Key && y2Key !== colY.key ? all.find(c => c.key === y2Key) ?? null : null
        const mainName = col2 ? `${colY.label} ${ctx?.season ?? ''}`.trim() : String(ctx?.season ?? 'Now')
        const ready = cmps.filter(c => c.rows)
        const overlay = ready.length > 0 && kind !== 'scatter'
        const swatches = ['#FF5722', '#6CABDD', '#1A1A1A', '#1D9E75', '#7C3AED', '#FDE047']
        const sc = kind === 'scatter' ? pool.slice(0, topN).filter(r => r.v[colX.key] != null).map(r => ({ name: r.name, fill: byTeam ? teamFill(r.team) : color, x: r.v[colX.key] as number, y: r.v[colY.key] as number })) : []
        const sel: React.CSSProperties = { height: 32, border: '1px solid #e7e2d8', borderRadius: 2, padding: '0 8px', background: '#fff', font: 'inherit' }
        const lab: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 800 }
        const title = col2 ? `${colY.label} and ${col2.label}: top ${data.length} by ${colY.label}${overlay ? `, ${ctx?.season} against ${ready.map(c => c.year).join(', ')}` : ''}` : overlay ? `${colY.label}: top ${data.length}, ${ctx?.season} against ${ready.map(c => c.year).join(', ')}` : kind === 'scatter' ? `${colY.label} against ${colX.label}: top ${sc.length} by ${colY.label}` : `${colY.label}: top ${data.length}`
        const f = (v: unknown, c: Col) => fmt(Number(v), c)
        return (
          <div>
            <div data-noexport="1" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', margin: '0 0 8px' }}>
              <label style={lab}>Chart<select style={sel} value={kind} onChange={e => setKind(e.target.value as typeof kind)}><option value="hbar">Horizontal bars</option><option value="vbar">Vertical bars</option><option value="line">Line</option><option value="scatter">Scatter (two stats)</option></select></label>
              <label style={lab}>{kind === 'scatter' ? 'Up' : 'Stat'}<select style={sel} value={colY.key} onChange={e => setYKey(e.target.value)}>{all.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
              {kind !== 'scatter' ? (
                <label style={lab}>Compare with
                  <select style={sel} value={y2Key} onChange={e => setY2Key(e.target.value)}><option value="">No second stat</option>{all.filter(c => c.key !== colY.key).map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select>
                  {col2 ? <input type="color" value={color2} onChange={e => setColor2(e.target.value)} aria-label="Colour for the second stat" style={{ width: 28, height: 28, border: 0, padding: 0, background: 'none', cursor: 'pointer' }} /> : null}
                </label>
              ) : null}
              {kind === 'scatter' ? <label style={lab}>Across<select style={sel} value={colX.key} onChange={e => setXKey(e.target.value)}>{all.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label> : null}
              <label style={lab}>Colour
                <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                  {swatches.map(c => <button key={c} type="button" aria-label={`Bar colour ${c}`} onClick={() => setColor(c)} style={{ width: 22, height: 22, borderRadius: 11, background: c, border: color === c ? '3px solid #1A1A1A' : '1px solid #e7e2d8', cursor: 'pointer', padding: 0 }} />)}
                  <input type="color" value={color} onChange={e => setColor(e.target.value)} aria-label="Choose any bar colour" style={{ width: 28, height: 28, border: 0, padding: 0, background: 'none', cursor: 'pointer' }} />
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
                <span key={c.year} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, border: '1px solid #e7e2d8', background: '#fff', padding: '2px 6px', fontSize: 13, fontWeight: 800 }}>
                  <input type="color" value={yearColor(c, i)} onChange={e => setCmps(cs => cs.map(x => (x.year === c.year ? { ...x, custom: e.target.value } : x)))} aria-label={`Colour for ${c.year}`} style={{ width: 24, height: 24, border: 0, padding: 0, background: 'none', cursor: 'pointer' }} />
                  {c.year}{c.rows ? '' : ' …'}
                  <button type="button" onClick={() => setCmps(cs => cs.filter(x => x.year !== c.year))} aria-label={`Remove ${c.year}`} style={{ border: 0, background: 'none', cursor: 'pointer', fontWeight: 800 }}>×</button>
                </span>
              ))}
              {cmpErr ? <span style={{ fontSize: 13, color: '#D4533B' }}>{cmpErr}</span> : null}
              <label style={lab}>Top<select style={sel} value={topN} onChange={e => setTopN(Number(e.target.value))}>{[10, 15, 25, 50].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
            </div>
            <div style={{ background: '#FFFFFF', border: '1px solid #E7E2D8', borderTop: '3px solid #FF5722', borderRadius: 10, padding: '16px 18px 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 8 }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#C83B0E' }}>
                    x9Lab MLB Chart · {ctx?.season ?? new Date().getFullYear()}{canFilter && qual ? ' · Qualified' : ''}
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 18, color: '#231F1B', marginTop: 2 }}>{title}</div>
                </div>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: '#0D3B66' }}>@x9LabHQ</span>
              </div>
            <div style={{ width: '100%', height: kind === 'hbar' ? Math.max(240, data.length * (32 + (overlay ? ready.length * 18 : 0))) : 380 }}>
              <ResponsiveContainer>
                {kind === 'hbar' ? (
                  <BarChart data={data} layout="vertical" margin={{ left: 8, right: 56, top: 4, bottom: 4 }}>
                    <CartesianGrid horizontal={false} stroke="#e7e2d8" />
                    <XAxis xAxisId="a" type="number" hide domain={[0, 'dataMax']} />
                    {col2 ? <XAxis xAxisId="b" type="number" hide domain={[0, 'dataMax']} /> : null}
                    <YAxis type="category" dataKey="name" width={heads ? 190 : 150} axisLine={false} tickLine={false}
                      tick={(p: { x?: number | string; y?: number | string; payload?: { value?: string | number; index?: number } }) => {
                        const d = data[p.payload?.index ?? -1]
                        return (
                          <g transform={`translate(${p.x},${p.y})`}>
                            {heads && d && headUris[d.id] ? <image href={headUris[d.id]} x={-190} y={-13} width={26} height={26} /> : null}
                            <text x={-6} y={0} dy={4} textAnchor="end" fontSize={13} fill="#1A1A1A">{p.payload?.value}</text>
                          </g>
                        )
                      }} />
                    {overlay || col2 ? <Legend verticalAlign="top" /> : null}
                    <Bar xAxisId="a" dataKey="v" name={mainName} fill={color} radius={[0, 3, 3, 0]} isAnimationActive={false}>{data.map(d => <Cell key={d.id} fill={d.fill} />)}<LabelList dataKey="v" position="right" formatter={(v: unknown) => f(v, colY)} style={{ fontSize: 13, fontWeight: 800, fill: '#1A1A1A' }} /></Bar>
                    {overlay ? ready.map(c => <Bar xAxisId="a" key={c.year} dataKey={`o${c.year}`} name={col2 ? `${colY.label} ${c.year}` : c.year} fill={yearColor(c, cmps.indexOf(c))} radius={[0, 3, 3, 0]} isAnimationActive={false}><LabelList dataKey={`o${c.year}`} position="right" formatter={(v: unknown) => (v == null ? '' : f(v, colY))} style={{ fontSize: 12, fill: '#8a8275' }} /></Bar>) : null}
                    {col2 ? <Bar xAxisId="b" dataKey="p" name={col2.label} fill={color2} radius={[0, 3, 3, 0]} isAnimationActive={false}><LabelList dataKey="p" position="right" formatter={(v: unknown) => (v == null ? '' : f(v, col2))} style={{ fontSize: 12, fontWeight: 800, fill: color2 }} /></Bar> : null}
                  </BarChart>
                ) : kind === 'vbar' ? (
                  <BarChart data={data} margin={{ left: 0, right: 8, top: 22, bottom: 70 }}>
                    <CartesianGrid vertical={false} stroke="#e7e2d8" />
                    <XAxis dataKey="name" interval={0} angle={-40} textAnchor="end" height={80} tick={{ fontSize: 12, fill: '#1A1A1A' }} />
                    <YAxis yAxisId="a" tick={{ fontSize: 12 }} width={46} />
                    {col2 ? <YAxis yAxisId="b" orientation="right" tick={{ fontSize: 12, fill: color2 }} width={46} /> : null}
                    {overlay || col2 ? <Legend verticalAlign="top" /> : null}
                    <Bar yAxisId="a" dataKey="v" name={mainName} fill={color} radius={[3, 3, 0, 0]} isAnimationActive={false}>{data.map(d => <Cell key={d.id} fill={d.fill} />)}{data.length <= 25 ? <LabelList dataKey="v" position="top" formatter={(v: unknown) => f(v, colY)} style={{ fontSize: 11, fontWeight: 800, fill: '#1A1A1A' }} /> : null}</Bar>
                    {overlay ? ready.map(c => <Bar yAxisId="a" key={c.year} dataKey={`o${c.year}`} name={col2 ? `${colY.label} ${c.year}` : c.year} fill={yearColor(c, cmps.indexOf(c))} radius={[3, 3, 0, 0]} isAnimationActive={false} />) : null}
                    {col2 ? <Bar yAxisId="b" dataKey="p" name={col2.label} fill={color2} radius={[3, 3, 0, 0]} isAnimationActive={false} /> : null}
                  </BarChart>
                ) : kind === 'line' ? (
                  <LineChart data={data} margin={{ left: 0, right: 16, top: 12, bottom: 70 }}>
                    <CartesianGrid stroke="#e7e2d8" />
                    <XAxis dataKey="name" interval={0} angle={-40} textAnchor="end" height={80} tick={{ fontSize: 12, fill: '#1A1A1A' }} />
                    <YAxis yAxisId="a" tick={{ fontSize: 12 }} width={46} domain={['auto', 'auto']} />
                    {col2 ? <YAxis yAxisId="b" orientation="right" tick={{ fontSize: 12, fill: color2 }} width={46} domain={['auto', 'auto']} /> : null}
                    <Tooltip />
                    {overlay || col2 ? <Legend verticalAlign="top" /> : null}
                    <Line yAxisId="a" type="monotone" dataKey="v" name={mainName} stroke={color} strokeWidth={2} dot={{ r: 3, fill: '#1A1A1A' }} isAnimationActive={false} />
                    {overlay ? ready.map(c => <Line yAxisId="a" key={c.year} type="monotone" dataKey={`o${c.year}`} name={col2 ? `${colY.label} ${c.year}` : c.year} stroke={yearColor(c, cmps.indexOf(c))} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3, fill: yearColor(c, cmps.indexOf(c)) }} isAnimationActive={false} connectNulls />) : null}
                    {col2 ? <Line yAxisId="b" type="monotone" dataKey="p" name={col2.label} stroke={color2} strokeWidth={2} dot={{ r: 3, fill: color2 }} isAnimationActive={false} connectNulls /> : null}
                  </LineChart>
                ) : (
                  <ScatterChart margin={{ left: 0, right: 24, top: 12, bottom: 24 }}>
                    <CartesianGrid stroke="#e7e2d8" />
                    <XAxis type="number" dataKey="x" name={colX.label} domain={['auto', 'auto']} tick={{ fontSize: 12 }} label={{ value: colX.label, position: 'insideBottom', offset: -12, fontSize: 12 }} />
                    <YAxis type="number" dataKey="y" name={colY.label} domain={['auto', 'auto']} tick={{ fontSize: 12 }} width={46} />
                    <ZAxis range={[60, 60]} />
                    <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ payload }) => payload && payload[0] ? <div style={{ background: '#1A1A1A', color: '#fff', padding: '6px 10px', fontSize: 12, borderRadius: 4 }}><b>{(payload[0].payload as { name: string }).name}</b><br />{colX.label} {f((payload[0].payload as { x: number }).x, colX)} · {colY.label} {f((payload[0].payload as { y: number }).y, colY)}</div> : null} />
                    <Scatter data={sc} fill={color} isAnimationActive={false}>{sc.map(d => <Cell key={d.name} fill={d.fill} />)}</Scatter>
                  </ScatterChart>
                )}
              </ResponsiveContainer>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, paddingTop: 8, borderTop: '1px solid #E7E2D8', fontSize: 11.5, fontWeight: 700, color: '#7B7266' }}>
              <span>Data: MLB Stats API / Baseball Savant · n = {sorted.length} players</span>
              <span style={{ color: '#231F1B', fontWeight: 800 }}>xlab9.com · @x9LabHQ</span>
            </div>
            </div>
          </div>
        )
      })() : (
      <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid #E7E2D8', position: 'relative' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, fontVariantNumeric: 'tabular-nums' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #D6CFC2', background: '#FAF8F3' }}>
              <th style={{ padding: '10px 8px 10px 12px', textAlign: 'right', fontSize: 11, fontWeight: 800, color: '#7B7266', width: 38 }}>#</th>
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
                  <td style={{ padding: '8px 8px 8px 12px', textAlign: 'right' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 22,
                        height: 22,
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 800,
                        background: i === 0 ? '#FF5722' : i < 3 ? '#0D3B66' : 'transparent',
                        color: i < 3 ? '#FFFFFF' : '#7B7266',
                      }}
                    >
                      {i + 1}
                    </span>
                  </td>
                  <td className="lbt-sticky" style={{ padding: '7px 10px', whiteSpace: 'nowrap', position: 'sticky', left: 0, zIndex: 1 }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                      <Link href={playerPath(r.id, r.name)} style={{ display: 'inline-flex', alignItems: 'center', gap: 9, color: '#231F1B', textDecoration: 'none' }}>
                        <Headshot id={r.id} name={r.name} size={30} />
                        <b style={{ fontWeight: i < 3 ? 800 : 700 }}>{r.name}</b>
                        <TeamChip abbr={r.team} />
                      </Link>
                      <button
                        type="button"
                        className="lbt-follow"
                        data-on={isTracked}
                        aria-label={isTracked ? `Following ${r.name}` : `Follow ${r.name}`}
                        onClick={ev => toggleFollow(r.id, ev)}
                      >
                        {isTracked ? <Check size={10} aria-hidden="true" /> : <Plus size={10} aria-hidden="true" />}
                        <span>{isTracked ? 'Tracked' : 'Follow'}</span>
                      </button>
                    </div>
                  </td>
                  <td style={{ padding: '8px 10px', textAlign: 'right', color: '#7B7266', fontWeight: 600 }}>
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
                          color: isSorted ? '#231F1B' : '#5B5347',
                          background: isSorted ? 'rgba(255, 87, 34, 0.04)' : undefined,
                          cursor: 'default',
                        }}
                      >
                        {elite ? (
                          <span style={{ display: 'inline-block', padding: '2px 7px', borderRadius: 5, background: '#FFF2EC', color: '#C83B0E', border: '1px solid #FFD4C2', fontWeight: 800 }}>
                            {fmt(raw, c)}
                          </span>
                        ) : cold ? (
                          <span style={{ display: 'inline-block', padding: '2px 7px', borderRadius: 5, background: '#EEF4FB', color: '#3F7CC4', fontWeight: 700 }}>
                            {fmt(raw, c)}
                          </span>
                        ) : (
                          fmt(raw, c)
                        )}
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
                style={{ borderTop: '1px solid #EFEAE0', filter: 'blur(4.5px)', opacity: 0.55, userSelect: 'none', pointerEvents: 'none' }}
              >
                <td style={{ padding: '8px 8px 8px 12px', textAlign: 'right', color: '#7B7266' }}>{(freeRowLimit ?? 0) + idx + 1}</td>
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
              marginTop: -120,
              padding: '44px 20px 24px',
              background: 'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(250,248,243,0.96) 42%, #FAF8F3 100%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: 10,
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, background: '#FFF2EC', border: '1px solid #FFD4C2', color: '#C83B0E', fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              <Lock size={12} aria-hidden="true" />
              Free Account Required
            </div>
            <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#231F1B', letterSpacing: '-0.02em' }}>
              {gateTitle ?? `Unlock all ${sorted.length.toLocaleString('en-US')} players on this board`}
            </h3>
            <p style={{ margin: 0, fontSize: 13.5, color: '#5B5347', maxWidth: 480, lineHeight: 1.45 }}>
              Create a free x9Lab account (no credit card) to view the full leaderboard, unlock Statcast &amp; Advanced boards, switch to interactive chart mode, and follow up to 10 players.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 4 }}>
              <button
                type="button"
                onClick={() => openSignup(gateSource)}
                style={{
                  border: 0,
                  borderRadius: 7,
                  padding: '10px 18px',
                  background: '#FF5722',
                  color: '#FFFFFF',
                  fontFamily: 'inherit',
                  fontSize: 13.5,
                  fontWeight: 800,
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
                  borderRadius: 7,
                  padding: '10px 16px',
                  border: '1px solid #D6CFC2',
                  background: '#FFFFFF',
                  color: '#231F1B',
                  fontSize: 13.5,
                  fontWeight: 800,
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
      {!isGated && shown < sorted.length && view === 'table' ? (
        <button
          type="button"
          data-noexport="1"
          onClick={() => setShown(s => s + 50)}
          style={{ margin: '14px 0 0', background: '#FAF8F3', border: '1px solid #D6CFC2', borderRadius: 7, padding: '9px 18px', fontSize: 13, fontWeight: 800, color: '#231F1B', cursor: 'pointer', fontFamily: 'inherit' }}
        >
          Show 50 more ({sorted.length - shown} remaining)
        </button>
      ) : null}
    </div>
  )
}
