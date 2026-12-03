'use client'
// src/components/me/dashboard/Dashboard.tsx
//
// Tableau / Power BI style interactive analytics workspace for My x9Lab (/me/graphs):
// - Multi-sheet report tabs (My Board + curated Hitter Power, Pitcher Run Prevention, Plate Discipline views)
// - Global BI filter bar: live club filter, player spotlight search, follows-only toggle, live pool counter, CSV export
// - Cross-highlighting: clicking any dot on a scatter chart or any row in a leaderboard inspects & highlights that player across every chart
// - Full Edit Board mode on My Board: move, resize, configure axes/stats, add widgets & slicers, saved to your account.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { FREE_WIDGET_LIMIT, PRO_WIDGET_LIMIT, SLICER_LIMIT, SPAN, newId, starterLayout, type Layout, type Size, type Slicer, type Widget } from '@/lib/dashboard/layout'
import { sliced, type LeagueRow } from '@/lib/dashboard/compute'
import { allowedStats, fmtStat, statDef, statsFor, type Role } from '@/lib/dashboard/stats'
import { labPath, playerPath } from '@/lib/player-slug'
import { MLB_TEAMS } from '@/lib/teams'
import { log } from '@/lib/log'
import { C, GREY, NUMS, SANS } from '../ui'
import DualRange from './DualRange'
import { useLeagueData } from './useLeagueData'
import { KpiBody, LeadersBody, MyPlayersBody, MyTeamsBody, ScatterBody, StarredBody, widgetTitle, type PlayerSummary, type TeamSummary } from './widgets'

const LOCAL_KEY = 'x9_dashboard_dev'
const TEAMS = MLB_TEAMS.map(t => t.abbrev).sort()
const btn: React.CSSProperties = { minHeight: 38, padding: '0 12px', borderRadius: 6, border: `1px solid ${C.line}`, background: '#FFFFFF', fontWeight: 700, fontSize: 12.5, cursor: 'pointer', fontFamily: SANS, color: C.ink, whiteSpace: 'nowrap' }
const sel: React.CSSProperties = { minHeight: 38, border: `1px solid ${C.line}`, borderRadius: 6, background: '#FFFFFF', padding: '0 8px', fontFamily: SANS, fontSize: 12.5, color: C.ink }

type SaveState = 'idle' | 'saving' | 'saved' | 'local' | 'error'
type SheetId = 'mine' | 'hitters' | 'pitchers' | 'discipline'

function presetLayout(sheet: Exclude<SheetId, 'mine'>, isPro: boolean): Layout {
  if (sheet === 'hitters') {
    const slicers: Slicer[] = [{ id: 'p-pa', kind: 'range', role: 'batter', stat: 'pa', lo: 150, hi: null }]
    const widgets: Widget[] = isPro
      ? [
          { id: 'ph-k1', kind: 'kpi', size: 'S', role: 'batter', stat: 'home_run', agg: 'leader' },
          { id: 'ph-k2', kind: 'kpi', size: 'S', role: 'batter', stat: 'on_base_plus_slg', agg: 'leader' },
          { id: 'ph-k3', kind: 'kpi', size: 'S', role: 'batter', stat: 'xwoba', agg: 'leader' },
          { id: 'ph-k4', kind: 'kpi', size: 'S', role: 'batter', stat: 'barrel_batted_rate', agg: 'leader' },
          { id: 'ph-s1', kind: 'scatter', size: 'M', role: 'batter', x: 'xwoba', y: 'woba' },
          { id: 'ph-s2', kind: 'scatter', size: 'M', role: 'batter', x: 'exit_velocity_avg', y: 'barrel_batted_rate' },
          { id: 'ph-l1', kind: 'leaders', size: 'M', role: 'batter', stat: 'xwoba', n: 8, dir: 'best' },
          { id: 'ph-l2', kind: 'leaders', size: 'M', role: 'batter', stat: 'barrel_batted_rate', n: 8, dir: 'best' },
        ]
      : [
          { id: 'ph-k1', kind: 'kpi', size: 'S', role: 'batter', stat: 'home_run', agg: 'leader' },
          { id: 'ph-k2', kind: 'kpi', size: 'S', role: 'batter', stat: 'on_base_plus_slg', agg: 'leader' },
          { id: 'ph-k3', kind: 'kpi', size: 'S', role: 'batter', stat: 'woba', agg: 'leader' },
          { id: 'ph-k4', kind: 'kpi', size: 'S', role: 'batter', stat: 'slg_percent', agg: 'leader' },
          { id: 'ph-s1', kind: 'scatter', size: 'M', role: 'batter', x: 'on_base_percent', y: 'slg_percent' },
          { id: 'ph-l1', kind: 'leaders', size: 'M', role: 'batter', stat: 'on_base_plus_slg', n: 8, dir: 'best' },
        ]
    return { v: 1, slicers, widgets }
  }

  if (sheet === 'pitchers') {
    const slicers: Slicer[] = [{ id: 'p-ip', kind: 'range', role: 'pitcher', stat: 'p_ip', lo: 30, hi: null }]
    const widgets: Widget[] = isPro
      ? [
          { id: 'pp-k1', kind: 'kpi', size: 'S', role: 'pitcher', stat: 'p_era', agg: 'leader' },
          { id: 'pp-k2', kind: 'kpi', size: 'S', role: 'pitcher', stat: 'xera', agg: 'leader' },
          { id: 'pp-k3', kind: 'kpi', size: 'S', role: 'pitcher', stat: 'k_pct', agg: 'leader' },
          { id: 'pp-k4', kind: 'kpi', size: 'S', role: 'pitcher', stat: 'ff_avg_speed', agg: 'leader' },
          { id: 'pp-s1', kind: 'scatter', size: 'M', role: 'pitcher', x: 'xera', y: 'p_era' },
          { id: 'pp-s2', kind: 'scatter', size: 'M', role: 'pitcher', x: 'bb_pct', y: 'k_pct' },
          { id: 'pp-l1', kind: 'leaders', size: 'M', role: 'pitcher', stat: 'k_bb_pct', n: 8, dir: 'best' },
          { id: 'pp-l2', kind: 'leaders', size: 'M', role: 'pitcher', stat: 'whiff_percent', n: 8, dir: 'best' },
        ]
      : [
          { id: 'pp-k1', kind: 'kpi', size: 'S', role: 'pitcher', stat: 'p_era', agg: 'leader' },
          { id: 'pp-k2', kind: 'kpi', size: 'S', role: 'pitcher', stat: 'p_strikeout', agg: 'leader' },
          { id: 'pp-k3', kind: 'kpi', size: 'S', role: 'pitcher', stat: 'k_pct', agg: 'leader' },
          { id: 'pp-k4', kind: 'kpi', size: 'S', role: 'pitcher', stat: 'whiff_percent', agg: 'leader' },
          { id: 'pp-s1', kind: 'scatter', size: 'M', role: 'pitcher', x: 'k_pct', y: 'p_era' },
          { id: 'pp-l1', kind: 'leaders', size: 'M', role: 'pitcher', stat: 'k_pct', n: 8, dir: 'best' },
        ]
    return { v: 1, slicers, widgets }
  }

  const slicers: Slicer[] = [{ id: 'p-pa2', kind: 'range', role: 'batter', stat: 'pa', lo: 150, hi: null }]
  const widgets: Widget[] = isPro
    ? [
        { id: 'pd-k1', kind: 'kpi', size: 'S', role: 'batter', stat: 'bb_percent', agg: 'leader' },
        { id: 'pd-k2', kind: 'kpi', size: 'S', role: 'batter', stat: 'k_percent', agg: 'leader' },
        { id: 'pd-k3', kind: 'kpi', size: 'S', role: 'batter', stat: 'oz_swing_percent', agg: 'leader' },
        { id: 'pd-k4', kind: 'kpi', size: 'S', role: 'batter', stat: 'whiff_percent', agg: 'leader' },
        { id: 'pd-s1', kind: 'scatter', size: 'M', role: 'batter', x: 'k_percent', y: 'bb_percent' },
        { id: 'pd-s2', kind: 'scatter', size: 'M', role: 'batter', x: 'oz_swing_percent', y: 'whiff_percent' },
        { id: 'pd-l1', kind: 'leaders', size: 'M', role: 'batter', stat: 'bb_percent', n: 8, dir: 'best' },
        { id: 'pd-l2', kind: 'leaders', size: 'M', role: 'batter', stat: 'oz_swing_percent', n: 8, dir: 'best' },
      ]
    : [
        { id: 'pd-k1', kind: 'kpi', size: 'S', role: 'batter', stat: 'bb_percent', agg: 'leader' },
        { id: 'pd-k2', kind: 'kpi', size: 'S', role: 'batter', stat: 'k_percent', agg: 'leader' },
        { id: 'pd-s1', kind: 'scatter', size: 'M', role: 'batter', x: 'k_percent', y: 'bb_percent' },
        { id: 'pd-l1', kind: 'leaders', size: 'M', role: 'batter', stat: 'bb_percent', n: 8, dir: 'best' },
        { id: 'pd-l2', kind: 'leaders', size: 'M', role: 'batter', stat: 'k_percent', n: 8, dir: 'best' },
      ]
  return { v: 1, slicers, widgets }
}

const SHEETS: { id: SheetId; label: string }[] = [
  { id: 'mine', label: 'My Board' },
  { id: 'hitters', label: 'Hitter Power' },
  { id: 'pitchers', label: 'Pitcher Run Prevention' },
  { id: 'discipline', label: 'Plate Discipline' },
]

export default function Dashboard({ isPro, players, teams, bare }: { isPro: boolean; players: PlayerSummary[]; teams: TeamSummary[]; bare?: boolean }) {
  const [savedLayout, setSavedLayout] = useState<Layout | null>(null)
  const [sheet, setSheet] = useState<SheetId>('mine')
  const [presetSlicers, setPresetSlicers] = useState<Record<string, Slicer[]>>({})
  const [canSave, setCanSave] = useState(true)
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [save, setSave] = useState<SaveState>('idle')
  const first = useRef(true)

  // Tableau / Power BI interactive cross-filter state
  const [clubFilter, setClubFilter] = useState('')
  const [followsOnly, setFollowsOnly] = useState(false)
  const [selected, setSelected] = useState<{ id: number; role: Role } | null>(null)
  const [spotQuery, setSpotQuery] = useState('')
  const [spotOpen, setSpotOpen] = useState(false)

  useEffect(() => {
    let live = true
    fetch('/api/me/dashboard', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((j: { layout: Layout; saved: boolean; canSave: boolean }) => {
        if (!live) return
        setCanSave(j.canSave)
        let l = j.layout
        if (!j.canSave) {
          try {
            const raw = localStorage.getItem(LOCAL_KEY)
            if (raw) l = JSON.parse(raw) as Layout
          } catch { /* private window */ }
        }
        setSavedLayout(l)
      })
      .catch(e => {
        log.error('Dashboard', 'layout load failed', e instanceof Error ? e.message : e)
        if (live) setSavedLayout(starterLayout(isPro))
      })
    return () => { live = false }
  }, [isPro])

  useEffect(() => {
    if (!savedLayout) return
    if (first.current) { first.current = false; return }
    setSave('saving')
    const t = setTimeout(() => {
      if (!canSave) {
        try { localStorage.setItem(LOCAL_KEY, JSON.stringify(savedLayout)); setSave('local') } catch { setSave('error') }
        return
      }
      fetch('/api/me/dashboard', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layout: savedLayout }) })
        .then(r => setSave(r.ok ? 'saved' : 'error'))
        .catch(() => setSave('error'))
    }, 700)
    return () => clearTimeout(t)
  }, [savedLayout, canSave])

  const layout = useMemo(() => {
    if (sheet === 'mine') return savedLayout
    const base = presetLayout(sheet, isPro)
    return { ...base, slicers: presetSlicers[sheet] ?? base.slicers }
  }, [sheet, savedLayout, isPro, presetSlicers])

  const roles = useMemo(() => {
    const s = new Set<Role>()
    for (const w of layout?.widgets ?? []) {
      if ('role' in w) s.add(w.role)
      if (w.kind === 'starred') s.add('pitcher')
    }
    for (const sl of layout?.slicers ?? []) if (sl.kind === 'range') s.add(sl.role)
    return Array.from(s)
  }, [layout])

  const data = useLeagueData(roles)
  const mineIds = useMemo(() => new Set(players.map(p => p.id)), [players])

  const effectiveSlicers = useMemo(() => {
    const base = layout?.slicers ?? []
    if (!clubFilter) return base
    return [...base, { id: '__club__', kind: 'team' as const, team: clubFilter }]
  }, [layout, clubFilter])

  const slicedBy = useMemo(() => {
    const filterFollows = (rows: LeagueRow[]) => (followsOnly ? rows.filter(r => mineIds.has(r.id)) : rows)
    return {
      batter: filterFollows(sliced(data.batter.rows, 'batter', effectiveSlicers)),
      pitcher: filterFollows(sliced(data.pitcher.rows, 'pitcher', effectiveSlicers)),
    }
  }, [data, effectiveSlicers, followsOnly, mineIds])

  const patch = useCallback((fn: (l: Layout) => Layout) => {
    setSavedLayout(l => (l ? fn(l) : l))
  }, [])

  const updateSlicers = (fn: (slicers: Slicer[]) => Slicer[]) => {
    if (sheet === 'mine') {
      patch(l => ({ ...l, slicers: fn(l.slicers) }))
    } else {
      setPresetSlicers(prev => ({
        ...prev,
        [sheet]: fn(prev[sheet] ?? presetLayout(sheet, isPro).slicers),
      }))
    }
  }

  const limit = isPro ? PRO_WIDGET_LIMIT : FREE_WIDGET_LIMIT
  const setWidget = (id: string, next: Partial<Widget>) => patch(l => ({ ...l, widgets: l.widgets.map(w => (w.id === id ? ({ ...w, ...next } as Widget) : w)) }))
  const move = (id: string, d: -1 | 1) => patch(l => { const i = l.widgets.findIndex(w => w.id === id), j = i + d; if (i < 0 || j < 0 || j >= l.widgets.length) return l; const a = l.widgets.slice(); [a[i], a[j]] = [a[j], a[i]]; return { ...l, widgets: a } })
  const remove = (id: string) => patch(l => ({ ...l, widgets: l.widgets.filter(w => w.id !== id) }))
  const addWidget = (w: Widget) => { patch(l => ({ ...l, widgets: [...l.widgets, w] })); setAdding(false); setOpen(w.id) }

  const handleSelect = (id: number, role: Role) => {
    setSelected(prev => (prev && prev.id === id && prev.role === role ? null : { id, role }))
  }

  // Spotlight search hits across currently sliced players
  const spotHits = useMemo(() => {
    const q = spotQuery.trim().toLowerCase()
    if (q.length < 2) return []
    const out: { id: number; name: string; team: string | null; role: Role }[] = []
    const seen = new Set<string>()
    for (const role of roles) {
      for (const r of slicedBy[role]) {
        if (r.name.toLowerCase().includes(q) && !seen.has(`${role}:${r.id}`)) {
          seen.add(`${role}:${r.id}`)
          out.push({ id: r.id, name: r.name, team: r.team, role })
          if (out.length >= 7) return out
        }
      }
    }
    return out
  }, [spotQuery, roles, slicedBy])

  const selectedRow = useMemo(() => {
    if (!selected) return null
    return slicedBy[selected.role].find(r => r.id === selected.id)
      ?? data[selected.role].rows.find(r => r.id === selected.id)
      ?? null
  }, [selected, slicedBy, data])

  const exportCsv = () => {
    const role: Role = roles.includes('batter') && slicedBy.batter.length > 0 ? 'batter' : 'pitcher'
    const rows = slicedBy[role]
    if (rows.length === 0) return
    const cols = allowedStats(role, isPro)
    const header = ['Player', 'Team', ...cols.map(c => c.label)].join(',')
    const lines = rows.map(r => [
      `"${r.name.replace(/"/g, '""')}"`,
      r.team ?? '',
      ...cols.map(c => (r.s[c.key] != null ? String(r.s[c.key]) : '')),
    ].join(','))
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `x9lab-${sheet}-${role}s.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!layout) return <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: 18, color: GREY, fontSize: 14 }}>Loading analytics workspace…</div>

  const bounds = (role: Role, stat: string) => {
    const v = data[role].rows.map(r => r.s[stat]).filter((x): x is number => typeof x === 'number')
    return v.length ? { min: Math.floor(Math.min(...v)), max: Math.ceil(Math.max(...v)) } : null
  }
  const saveNote = save === 'saving' ? 'Saving…' : save === 'saved' ? 'Saved' : save === 'local' ? 'Saved locally' : save === 'error' ? 'Save failed' : ''
  const hasFilters = Boolean(clubFilter || followsOnly || selected)

  const inspectStats = selected
    ? (selected.role === 'batter'
        ? ['pa', 'batting_avg', 'on_base_percent', 'slg_percent', 'on_base_plus_slg', 'woba', ...(isPro ? ['xwoba', 'exit_velocity_avg', 'barrel_batted_rate'] : ['bb_percent', 'k_percent'])]
        : ['p_ip', 'p_era', ...(isPro ? ['xera'] : []), 'k_pct', ...(isPro ? ['bb_pct'] : []), 'whiff_percent', ...(isPro ? ['ff_avg_speed'] : ['p_strikeout'])])
    : []

  return (
    <section aria-label="League and graphs workspace" style={{ marginBottom: 26 }}>
      <style>{`
        .db-grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 14px; align-items: start; }
        .db-w[data-size=S] { grid-column: span 3; }
        .db-w[data-size=M] { grid-column: span 6; }
        .db-w[data-size=L] { grid-column: span 9; }
        .db-w[data-size=XL] { grid-column: span 12; }
        @media (max-width: 1180px) { .db-w[data-size=S] { grid-column: span 6; } .db-w[data-size=L] { grid-column: span 12; } }
        @media (max-width: 720px) { .db-w[data-size] { grid-column: span 12; } }
      `}</style>

      {/* BI Workspace Command Bar: Sheet tabs + Global Filters + CSV Export + Edit */}
      {!bare && (
        <div style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 6, marginBottom: 14 }}>
          {/* Row 1: Tableau-style Sheet Tabs + Primary Controls */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: '0 16px', borderBottom: `1px solid ${C.line}` }}>
            <div role="tablist" aria-label="Analytics sheets" style={{ display: 'flex', gap: 4, overflowX: 'auto' }}>
              {SHEETS.map(s => {
                const on = sheet === s.id
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => { setSheet(s.id); setEditing(false); setOpen(null) }}
                    style={{
                      padding: '12px 12px 10px',
                      background: 'none',
                      border: 0,
                      borderBottom: `2.5px solid ${on ? C.ink : 'transparent'}`,
                      marginBottom: -1,
                      fontFamily: SANS,
                      fontSize: 13.5,
                      fontWeight: on ? 800 : 600,
                      color: on ? C.ink : GREY,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {s.label}
                  </button>
                )
              })}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', flexWrap: 'wrap' }}>
              {saveNote && sheet === 'mine' && <span style={{ fontSize: 12, color: GREY }}>{saveNote}</span>}
              <button type="button" onClick={exportCsv} style={btn}>Export CSV</button>
              {sheet !== 'mine' ? (
                <button
                  type="button"
                  style={{ ...btn, background: C.orange, borderColor: C.orange, color: '#FFFFFF' }}
                  onClick={() => { setSavedLayout(layout); setSheet('mine') }}
                >
                  Save as My Board
                </button>
              ) : (
                <>
                  {editing && (
                    <button
                      type="button"
                      style={btn}
                      onClick={() => { if (window.confirm('Reset My Board to the default layout?')) { setSavedLayout(starterLayout(isPro)); setOpen(null) } }}
                    >
                      Reset
                    </button>
                  )}
                  <button
                    type="button"
                    aria-pressed={editing}
                    style={{ ...btn, background: editing ? C.ink : '#FFFFFF', borderColor: editing ? C.ink : C.line, color: editing ? '#FFFFFF' : C.ink }}
                    onClick={() => { setEditing(e => !e); setAdding(false); setOpen(null) }}
                  >
                    {editing ? 'Done editing' : 'Edit board'}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Row 2: Global Cross-Filters + Spotlight Search + Live Slice Readout */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px 14px', flexWrap: 'wrap', padding: '11px 16px', background: '#FAF8F3', borderBottom: `1px solid ${C.line}` }}>
            {/* Club dropdown */}
            <select aria-label="Filter by club" value={clubFilter} onChange={e => setClubFilter(e.target.value)} style={sel}>
              <option value="">All 30 clubs</option>
              {TEAMS.map(t => <option key={t} value={t}>{t}</option>)}
            </select>

            {/* Player Spotlight Search */}
            <div style={{ position: 'relative', minWidth: 210, flex: '0 1 250px' }}>
              <input
                type="search"
                value={spotQuery}
                onFocus={() => setSpotOpen(true)}
                onBlur={() => setTimeout(() => setSpotOpen(false), 150)}
                onChange={e => { setSpotQuery(e.target.value); setSpotOpen(true) }}
                placeholder="Spotlight a player on charts…"
                aria-label="Spotlight a player across charts"
                style={{ width: '100%', height: 34, boxSizing: 'border-box', padding: '0 10px', border: `1px solid ${C.line}`, borderRadius: 6, background: '#FFFFFF', fontSize: 12.5, fontFamily: SANS, color: C.ink, outline: 'none' }}
              />
              {spotOpen && spotHits.length > 0 && (
                <div style={{ position: 'absolute', top: 38, left: 0, right: 0, zIndex: 40, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 6, boxShadow: '0 10px 28px rgba(26,26,26,.14)', overflow: 'hidden' }}>
                  {spotHits.map(h => (
                    <button
                      key={`${h.role}-${h.id}`}
                      type="button"
                      onMouseDown={e => {
                        e.preventDefault()
                        setSelected({ id: h.id, role: h.role })
                        setSpotQuery('')
                        setSpotOpen(false)
                      }}
                      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '8px 10px', border: 0, borderBottom: `1px solid ${C.soft}`, background: '#FFFFFF', textAlign: 'left', fontFamily: SANS, fontSize: 12.5, cursor: 'pointer', color: C.ink }}
                    >
                      <b>{h.name}</b>
                      <span style={{ fontSize: 11, color: GREY }}>{h.team ?? ''} · {h.role === 'batter' ? 'Hitter' : 'Pitcher'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Follows-only segmented toggle */}
            {players.length > 0 && (
              <div style={{ display: 'inline-flex', padding: 2, background: '#EFECE4', borderRadius: 6 }}>
                <button
                  type="button"
                  onClick={() => setFollowsOnly(false)}
                  style={{ padding: '5px 10px', border: 0, borderRadius: 4, background: !followsOnly ? '#FFFFFF' : 'transparent', color: !followsOnly ? C.ink : GREY, fontSize: 12, fontWeight: !followsOnly ? 800 : 600, cursor: 'pointer', fontFamily: SANS }}
                >
                  Whole league
                </button>
                <button
                  type="button"
                  onClick={() => setFollowsOnly(true)}
                  style={{ padding: '5px 10px', border: 0, borderRadius: 4, background: followsOnly ? '#FFFFFF' : 'transparent', color: followsOnly ? C.ink : GREY, fontSize: 12, fontWeight: followsOnly ? 800 : 600, cursor: 'pointer', fontFamily: SANS }}
                >
                  My follows
                </button>
              </div>
            )}

            {/* Live slice counts + clear filters */}
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 12, color: GREY, ...NUMS }}>
              <span>
                {roles.includes('batter') ? `${slicedBy.batter.length.toLocaleString()} hitters` : ''}
                {roles.includes('batter') && roles.includes('pitcher') ? ' · ' : ''}
                {roles.includes('pitcher') ? `${slicedBy.pitcher.length.toLocaleString()} pitchers` : ''}
                {' in slice'}
              </span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => { setClubFilter(''); setFollowsOnly(false); setSelected(null) }}
                  style={{ background: 'none', border: 0, padding: 0, color: C.orange, fontSize: 12, fontWeight: 800, cursor: 'pointer', fontFamily: SANS }}
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {/* Row 3: Active Range Slicers */}
          <div style={{ padding: '12px 16px' }}>
            <div style={{ display: 'flex', gap: '14px 28px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
              {layout.slicers.length === 0 && <div style={{ fontSize: 13, color: GREY, alignSelf: 'center' }}>No range slicers active. {editing ? 'Use New slicer to filter every widget at once.' : ''}</div>}
              {layout.slicers.map((sl, idx) => (
                <div key={sl.id} style={{ paddingLeft: idx === 0 ? 0 : 22, borderLeft: idx === 0 ? 'none' : `1px solid ${C.line}`, minWidth: 195 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                    <div style={{ fontSize: 10.5, fontWeight: 800, color: GREY, letterSpacing: '.09em', textTransform: 'uppercase' }}>
                      {sl.kind === 'team' ? 'Team' : `${statDef(sl.role, sl.stat)?.label ?? sl.stat} (${sl.role === 'batter' ? 'hitters' : 'pitchers'})`}
                    </div>
                    {editing && sheet === 'mine' && (
                      <button type="button" aria-label="Remove this slicer" onClick={() => updateSlicers(list => list.filter(x => x.id !== sl.id))} style={{ ...btn, minHeight: 22, padding: '0 6px' }}>×</button>
                    )}
                  </div>
                  {sl.kind === 'team' ? (
                    <select aria-label="Team slicer" value={sl.team} onChange={e => updateSlicers(list => list.map(x => (x.id === sl.id ? { ...x, team: e.target.value } : x)))} style={{ ...sel, width: '100%' }}>
                      <option value="">All teams</option>
                      {TEAMS.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  ) : (() => {
                    const b = bounds(sl.role, sl.stat), def = statDef(sl.role, sl.stat)
                    return b ? (
                      <DualRange
                        min={b.min}
                        max={b.max}
                        lo={sl.lo}
                        hi={sl.hi}
                        step={def && def.decimals === 0 ? 1 : 1}
                        label={def?.label ?? sl.stat}
                        onChange={(lo, hi) => updateSlicers(list => list.map(x => (x.id === sl.id ? { ...x, lo, hi } : x)))}
                      />
                    ) : (
                      <div style={{ fontSize: 12.5, color: GREY, marginTop: 6 }}>{data[sl.role].status === 'loading' ? 'Loading…' : 'No data yet'}</div>
                    )
                  })()}
                </div>
              ))}
              {editing && sheet === 'mine' && layout.slicers.length < SLICER_LIMIT && (
                <SlicerAdder isPro={isPro} onAdd={(s: Slicer) => updateSlicers(list => [...list, s])} />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Selected Player Cross-Filter Inspector Ribbon */}
      {selected && selectedRow && (
        <div style={{ background: '#FFFFFF', border: `1px solid ${C.ink}`, borderRadius: 6, padding: '12px 16px', marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', minWidth: 0 }}>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: GREY }}>
                Cross-highlighted {selected.role === 'batter' ? 'hitter' : 'pitcher'}
              </div>
              <div style={{ fontSize: 17, fontWeight: 800, color: C.ink }}>
                {selectedRow.name}
                {selectedRow.team && <span style={{ color: GREY, fontWeight: 600, fontSize: 13.5 }}> · {selectedRow.team}</span>}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', paddingLeft: 14, borderLeft: `1px solid ${C.line}` }}>
              {inspectStats.map(key => {
                const def = statDef(selected.role, key)
                if (!def || selectedRow.s[key] == null) return null
                return (
                  <div key={key}>
                    <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.07em', textTransform: 'uppercase', color: GREY }}>{def.label}</div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, ...NUMS }}>{fmtStat(def, selectedRow.s[key])}</div>
                  </div>
                )
              })}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Link href={labPath(selected.role === 'batter' ? 'batting' : 'pitching', selectedRow.id, selectedRow.name)} style={{ fontSize: 13, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>
              Open Lab →
            </Link>
            <Link href={playerPath(selectedRow.id, selectedRow.name)} style={{ fontSize: 13, fontWeight: 700, color: C.ink, textDecoration: 'none' }}>
              Player page →
            </Link>
            <button type="button" onClick={() => setSelected(null)} style={{ ...btn, minHeight: 28, padding: '0 9px' }}>Clear ×</button>
          </div>
        </div>
      )}

      {/* BI Canvas Grid */}
      <div className="db-grid">
        {layout.widgets.map((w, i) => (
          <div key={w.id} className="db-w" data-size={w.size} style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 6, padding: '16px 18px', minWidth: 0, outline: open === w.id ? `2px solid ${C.orange}` : undefined }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: GREY, flex: '1 1 140px' }}>{widgetTitle(w)}</div>
              {editing && sheet === 'mine' && (
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  <button type="button" aria-label="Move earlier" disabled={i === 0} onClick={() => move(w.id, -1)} style={{ ...btn, minHeight: 28, padding: '0 8px' }}>←</button>
                  <button type="button" aria-label="Move later" disabled={i === layout.widgets.length - 1} onClick={() => move(w.id, 1)} style={{ ...btn, minHeight: 28, padding: '0 8px' }}>→</button>
                  <select aria-label="Width" value={w.size} onChange={e => setWidget(w.id, { size: e.target.value as Size })} style={{ ...sel, minHeight: 28 }}>
                    {(Object.keys(SPAN) as Size[]).map(s => <option key={s} value={s}>{s === 'S' ? 'Small' : s === 'M' ? 'Medium' : s === 'L' ? 'Large' : 'Full width'}</option>)}
                  </select>
                  {'role' in w && <button type="button" aria-expanded={open === w.id} onClick={() => setOpen(o => (o === w.id ? null : w.id))} style={{ ...btn, minHeight: 28, padding: '0 8px' }}>Configure</button>}
                  <button type="button" aria-label="Remove this widget" onClick={() => remove(w.id)} style={{ ...btn, minHeight: 28, padding: '0 8px' }}>×</button>
                </div>
              )}
            </div>
            {editing && sheet === 'mine' && open === w.id && 'role' in w && <WidgetSettings w={w} isPro={isPro} onChange={next => setWidget(w.id, next)} />}
            {w.kind === 'kpi' && <KpiBody w={w} rows={slicedBy[w.role]} data={data[w.role]} />}
            {w.kind === 'leaders' && <LeadersBody w={w} rows={slicedBy[w.role]} data={data[w.role]} mineIds={mineIds} selectedId={selected?.id} onSelect={handleSelect} />}
            {w.kind === 'scatter' && <ScatterBody w={w} rows={slicedBy[w.role]} data={data[w.role]} mineIds={mineIds} selectedId={selected?.id} onSelect={handleSelect} />}
            {w.kind === 'myPlayers' && <MyPlayersBody players={players} selectedId={selected?.id} onSelect={handleSelect} />}
            {w.kind === 'myTeams' && <MyTeamsBody teams={teams} />}
            {w.kind === 'starred' && <StarredBody pitchers={slicedBy.pitcher} data={data.pitcher} selectedId={selected?.id} onSelect={handleSelect} />}
          </div>
        ))}
      </div>

      {editing && sheet === 'mine' && (
        <div style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 6, padding: 14, marginTop: 14 }}>
          {layout.widgets.length >= limit ? (
            <div style={{ fontSize: 13.5, color: '#5b5347' }}>
              You have {layout.widgets.length} of {limit} widgets. {isPro ? 'Remove one to make room.' : <>Remove one to make room, or <Link href="/pricing" style={{ color: C.orange, fontWeight: 800 }}>see Pro</Link> for up to {PRO_WIDGET_LIMIT} widgets and every Statcast stat.</>}
            </div>
          ) : adding ? (
            <NewWidgetPicker isPro={isPro} onPick={addWidget} onCancel={() => setAdding(false)} />
          ) : (
            <button type="button" style={{ ...btn, background: C.orange, color: '#fff', borderColor: C.orange }} onClick={() => setAdding(true)}>
              + New widget ({layout.widgets.length} of {limit})
            </button>
          )}
        </div>
      )}

      {!isPro && !editing && (
        <div style={{ fontSize: 12.5, color: GREY, marginTop: 10 }}>
          Free accounts hold {FREE_WIDGET_LIMIT} widgets and core stats. <Link href="/pricing" style={{ color: C.orange, fontWeight: 800 }}>See Pro</Link> for up to {PRO_WIDGET_LIMIT} widgets, xwOBA, Barrel%, xERA, Chase%, Whiff%, and Fastball velocity.
        </div>
      )}
      <div style={{ fontSize: 11.5, color: '#A89E8C', marginTop: 6 }}>
        League stats: Baseball Savant, season to date{data.batter.season ?? data.pitcher.season ? ` (${data.batter.season ?? data.pitcher.season})` : ''}, refreshed daily. Slicers and filters apply across every chart simultaneously.
      </div>
    </section>
  )
}

function StatSelect({ role, value, onChange, isPro, label }: { role: Role; value: string; onChange: (v: string) => void; isPro: boolean; label: string }) {
  return (
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} style={sel}>
      {statsFor(role).map(s => { const locked = !isPro && !s.free; return <option key={s.key} value={s.key} disabled={locked}>{s.label}{locked ? ' (Pro)' : ''}</option> })}
    </select>
  )
}

function WidgetSettings({ w, isPro, onChange }: { w: Extract<Widget, { role: Role }>; isPro: boolean; onChange: (next: Partial<Widget>) => void }) {
  const field: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 3, fontSize: 10.5, fontWeight: 800, color: GREY, letterSpacing: '.06em' }
  return (
    <div style={{ display: 'flex', gap: '8px 12px', flexWrap: 'wrap', background: '#FAF8F3', border: `1px solid ${C.line}`, borderRadius: 6, padding: 10, marginBottom: 12 }}>
      <label style={field}>PLAYERS<select value={w.role} onChange={e => { const role = e.target.value as Role; const first = allowedStats(role, isPro)[0]?.key ?? ''; onChange(w.kind === 'scatter' ? { role, x: first, y: allowedStats(role, isPro)[1]?.key ?? first } : { role, stat: first } as Partial<Widget>) }} style={sel}><option value="batter">Hitters</option><option value="pitcher">Pitchers</option></select></label>
      {w.kind !== 'scatter' && <label style={field}>STAT<StatSelect role={w.role} value={w.stat} isPro={isPro} label="Stat" onChange={v => onChange({ stat: v } as Partial<Widget>)} /></label>}
      {w.kind === 'scatter' && <>
        <label style={field}>ACROSS (X)<StatSelect role={w.role} value={w.x} isPro={isPro} label="X axis stat" onChange={v => onChange({ x: v } as Partial<Widget>)} /></label>
        <label style={field}>UP (Y)<StatSelect role={w.role} value={w.y} isPro={isPro} label="Y axis stat" onChange={v => onChange({ y: v } as Partial<Widget>)} /></label>
      </>}
      {w.kind === 'kpi' && <label style={field}>SHOW<select value={w.agg} onChange={e => onChange({ agg: e.target.value } as Partial<Widget>)} style={sel}><option value="leader">League leader</option><option value="average">Average</option><option value="median">Median</option><option value="total">Total</option></select></label>}
      {w.kind === 'leaders' && <>
        <label style={field}>ORDER<select value={w.dir} onChange={e => onChange({ dir: e.target.value } as Partial<Widget>)} style={sel}><option value="best">Best first</option><option value="worst">Worst first</option></select></label>
        <label style={field}>HOW MANY<select value={w.n} onChange={e => onChange({ n: Number(e.target.value) } as Partial<Widget>)} style={sel}>{[3, 5, 7, 10].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
      </>}
    </div>
  )
}

function NewWidgetPicker({ isPro, onPick, onCancel }: { isPro: boolean; onPick: (w: Widget) => void; onCancel: () => void }) {
  const hr = allowedStats('batter', isPro)[0]?.key ?? 'home_run'
  const items: { label: string; hint: string; make: () => Widget }[] = [
    { label: 'Stat tile', hint: 'One big number: a league leader, average or total.', make: () => ({ id: newId('k'), kind: 'kpi', size: 'S', role: 'batter', stat: hr, agg: 'leader' }) },
    { label: 'Leaderboard', hint: 'A ranked bar list of the top players for a stat.', make: () => ({ id: newId('l'), kind: 'leaders', size: 'M', role: 'batter', stat: hr, n: 5, dir: 'best' }) },
    { label: 'Scatter chart', hint: 'Every player as a dot, any two stats.', make: () => ({ id: newId('s'), kind: 'scatter', size: 'M', role: 'batter', x: 'on_base_percent', y: 'slg_percent' }) },
    { label: 'My players', hint: 'The players you follow, with their season line.', make: () => ({ id: newId('p'), kind: 'myPlayers', size: 'M' }) },
    { label: 'My teams', hint: 'The teams you follow: record, last and next game.', make: () => ({ id: newId('t'), kind: 'myTeams', size: 'M' }) },
    { label: 'Starred pitchers', hint: 'Pitchers you starred in the Pitch Shape Lab.', make: () => ({ id: newId('r'), kind: 'starred', size: 'M' }) },
  ]
  return (
    <div>
      <div style={{ fontWeight: 800, marginBottom: 8 }}>Choose a widget</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 8 }}>
        {items.map(it => <button key={it.label} type="button" onClick={() => onPick(it.make())} style={{ ...btn, textAlign: 'left', padding: '10px 12px', minHeight: 0, whiteSpace: 'normal' }}><b style={{ display: 'block', fontSize: 13.5 }}>{it.label}</b><span style={{ fontSize: 12, color: GREY, fontWeight: 500 }}>{it.hint}</span></button>)}
      </div>
      <button type="button" style={{ ...btn, marginTop: 10 }} onClick={onCancel}>Cancel</button>
    </div>
  )
}

function SlicerAdder({ isPro, onAdd }: { isPro: boolean; onAdd: (s: Slicer) => void }) {
  const [role, setRole] = useState<Role>('batter')
  const [stat, setStat] = useState('home_run')
  const stats = allowedStats(role, isPro)
  return (
    <div style={{ border: `1px dashed ${C.line}`, borderRadius: 6, padding: '8px 10px', display: 'grid', gap: 6, minWidth: 220 }}>
      <div style={{ fontSize: 10.5, fontWeight: 800, color: GREY, letterSpacing: '.08em' }}>NEW SLICER</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <select aria-label="Slicer players" value={role} onChange={e => { const r = e.target.value as Role; setRole(r); setStat(allowedStats(r, isPro)[0]?.key ?? '') }} style={sel}><option value="batter">Hitters</option><option value="pitcher">Pitchers</option></select>
        <select aria-label="Slicer stat" value={stat} onChange={e => setStat(e.target.value)} style={sel}>{stats.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
      </div>
      <div style={{ display: 'flex', gap: 6 }}>
        <button type="button" style={btn} onClick={() => onAdd({ id: newId('sl'), kind: 'range', role, stat, lo: null, hi: null })}>Range slicer</button>
        <button type="button" style={btn} onClick={() => onAdd({ id: newId('sl'), kind: 'team', team: '' })}>Team slicer</button>
      </div>
    </div>
  )
}

export type { LeagueRow }
export { NUMS }
