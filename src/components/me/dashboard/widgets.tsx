'use client'
// src/components/me/dashboard/widgets.tsx
//
// Interactive editorial BI widget bodies for My x9Lab League & Graphs.
// Supports Tableau/Power BI style cross-highlighting: clicking any dot on a scatter plot
// or any row in a leaderboard selects that player across every chart on the canvas.

import { playerPath } from '@/lib/player-slug'
import Link from 'next/link'
import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import type { Widget } from '@/lib/dashboard/layout'
import { kpi, leagueMean, ranked, scatterPoints, type LeagueRow, type Point } from '@/lib/dashboard/compute'
import { fmtStat, statDef, type Role, type StatDef } from '@/lib/dashboard/stats'
import { useRoster } from '@/components/pitch-shape/useRoster'
import { C, GREY, NUMS, ROWLINE, SANS, dateShort } from '../ui'
import type { RoleData } from './useLeagueData'

export type PlayerSummary = { id: number; name: string; team: string | null; isPitcher: boolean; stats: { v: string; l: string }[]; lastGame: string | null; next: string | null }
export type TeamSummary = { slug: string; name: string; abbrev: string; id: number; record: string | null; last: string | null; next: string | null }

const note = (t: React.ReactNode) => <div style={{ fontSize: 13.5, color: GREY, lineHeight: 1.5, padding: '6px 0' }}>{t}</div>
const lastName = (name: string) => {
  const parts = name.trim().split(/\s+/)
  return parts[parts.length - 1] ?? name
}

export function dataNote(d: RoleData, role: Role): React.ReactNode | null {
  if (d.status === 'loading') return note('Loading league stats…')
  if (d.status === 'error') return note('League stats could not be read just now.')
  if (d.status === 'empty') return note(`The league ${role} stats are not built yet. They fill from the daily league-stats job.`)
  return null
}

const AGG = { leader: 'League leader', average: 'League average', median: 'League median', total: 'League total' } as const
export const widgetTitle = (w: Widget): string => {
  if (w.kind === 'kpi') return `${AGG[w.agg]} · ${statDef(w.role, w.stat)?.label ?? w.stat}`
  if (w.kind === 'leaders') return `${w.dir === 'best' ? 'Top' : 'Bottom'} ${w.n} · ${statDef(w.role, w.stat)?.label ?? w.stat} (${w.role === 'batter' ? 'hitters' : 'pitchers'})`
  if (w.kind === 'scatter') return `${statDef(w.role, w.y)?.label ?? w.y} vs ${statDef(w.role, w.x)?.label ?? w.x}`
  return w.kind === 'myPlayers' ? 'My players' : w.kind === 'myTeams' ? 'My teams' : 'Starred pitchers'
}

export function KpiBody({ w, rows, data }: { w: Extract<Widget, { kind: 'kpi' }>; rows: LeagueRow[]; data: RoleData }) {
  const miss = dataNote(data, w.role)
  if (miss) return <>{miss}</>
  const def = statDef(w.role, w.stat)
  const k = kpi(rows, w.role, w.stat, w.agg)
  const avg = w.agg === 'leader' ? leagueMean(rows, w.stat) : null
  if (!def || k.value == null) return note('No players pass the slicers.')
  return (
    <div>
      <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.02, color: C.ink, ...NUMS }}>
        {fmtStat(def, k.value)}
      </div>
      <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${C.soft}`, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>
          {k.who ?? `${k.n.toLocaleString()} players`}
        </span>
        {avg != null && (
          <span style={{ fontSize: 11.5, color: GREY, ...NUMS }}>
            avg {fmtStat(def, avg)}
          </span>
        )}
      </div>
    </div>
  )
}

export function LeadersBody({
  w,
  rows,
  data,
  mineIds,
  selectedId,
  onSelect,
}: {
  w: Extract<Widget, { kind: 'leaders' }>
  rows: LeagueRow[]
  data: RoleData
  mineIds: Set<number>
  selectedId?: number | null
  onSelect?: (id: number, role: Role) => void
}) {
  const miss = dataNote(data, w.role)
  if (miss) return <>{miss}</>
  const def = statDef(w.role, w.stat)
  const top = ranked(rows, w.role, w.stat, w.dir).slice(0, w.n)
  if (!def || top.length === 0) return note('No players pass the slicers.')

  const vals = top.map(r => r.s[w.stat])
  const hi = Math.max(...vals, 1e-9)
  const lo = Math.min(...vals, 0)
  const pctOf = (v: number) => {
    if (def.better === 'low') {
      const ceiling = Math.max(hi * 1.15, 0.01)
      return Math.max(12, Math.min(100, ((ceiling - v) / ceiling) * 100))
    }
    const span = Math.max(hi - Math.min(0, lo), 1e-9)
    return Math.max(8, Math.min(100, ((v - Math.min(0, lo)) / span) * 100))
  }

  return (
    <div>
      {top.map((r, idx) => {
        const isMine = mineIds.has(r.id)
        const isSel = selectedId === r.id
        const width = pctOf(r.s[w.stat])
        return (
          <div
            key={r.id}
            onClick={() => onSelect?.(r.id, w.role)}
            role={onSelect ? 'button' : undefined}
            tabIndex={onSelect ? 0 : undefined}
            onKeyDown={e => { if (onSelect && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSelect(r.id, w.role) } }}
            style={{
              display: 'grid',
              gridTemplateColumns: '18px minmax(110px, 1.05fr) minmax(70px, 1.35fr) 54px',
              alignItems: 'center',
              gap: 10,
              padding: '8px 6px',
              margin: '0 -6px',
              borderRadius: 4,
              borderTop: idx === 0 ? 'none' : `1px solid ${C.soft}`,
              background: isSel ? '#F4F1EA' : 'transparent',
              fontSize: 13.5,
              cursor: onSelect ? 'pointer' : 'default',
            }}
          >
            <span style={{ fontSize: 11.5, fontWeight: 700, color: isSel ? C.ink : '#A89E8C', ...NUMS }}>{idx + 1}</span>
            <span
              style={{
                color: C.ink,
                fontWeight: isSel || isMine ? 800 : 700,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={`${r.name}${r.team ? ` · ${r.team}` : ''} — click to highlight across charts`}
            >
              {r.name}
              {r.team ? <span style={{ color: GREY, fontWeight: 600, fontSize: 12 }}> {r.team}</span> : null}
            </span>
            <div style={{ height: 7, background: '#EFECE4', borderRadius: 4, overflow: 'hidden' }}>
              <div
                style={{
                  width: `${width}%`,
                  height: '100%',
                  background: isSel ? C.ink : isMine ? C.orange : idx === 0 ? '#3A352C' : '#78716C',
                  borderRadius: 4,
                }}
              />
            </div>
            <b style={{ textAlign: 'right', fontSize: 13.5, color: isSel ? C.ink : isMine ? C.orange : C.ink, ...NUMS }}>
              {fmtStat(def, r.s[w.stat])}
            </b>
          </div>
        )
      })}
    </div>
  )
}

type TipProps = { active?: boolean; payload?: { payload: Point }[]; xd: StatDef; yd: StatDef; mineIds: Set<number>; selectedId?: number | null }
function ScatterTip({ active, payload, xd, yd, mineIds, selectedId }: TipProps) {
  const p = active && payload && payload[0]?.payload
  if (!p) return null
  const isMine = mineIds.has(p.id)
  const isSel = selectedId === p.id
  return (
    <div style={{ background: '#FFFFFF', color: C.ink, border: `1px solid ${C.line}`, borderRadius: 6, padding: '8px 11px', boxShadow: '0 8px 24px rgba(26,26,26,.12)', fontFamily: SANS, fontSize: 12.5 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <b style={{ color: C.ink }}>{p.name}</b>
        {p.team && <span style={{ color: GREY, fontWeight: 600 }}>{p.team}</span>}
        {isSel && <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.08em', color: C.ink, textTransform: 'uppercase' }}>Selected</span>}
        {!isSel && isMine && <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.08em', color: C.orange, textTransform: 'uppercase' }}>Following</span>}
      </div>
      <div style={{ marginTop: 4, display: 'flex', gap: 12, color: '#4A4339', ...NUMS }}>
        <span>{xd.label}: <b style={{ color: C.ink }}>{fmtStat(xd, p.x)}</b></span>
        <span>{yd.label}: <b style={{ color: C.ink }}>{fmtStat(yd, p.y)}</b></span>
      </div>
      <div style={{ marginTop: 4, fontSize: 10.5, color: GREY }}>Click dot to inspect &amp; highlight</div>
    </div>
  )
}

function SelectedDot(props: { cx?: number; cy?: number; payload?: Point; onClick?: () => void }) {
  const { cx, cy, payload, onClick } = props
  if (cx == null || cy == null || !payload) return null
  return (
    <g onClick={onClick} style={{ cursor: 'pointer' }}>
      <circle cx={cx} cy={cy} r={10} fill="#1A1A1A" fillOpacity={0.1} />
      <circle cx={cx} cy={cy} r={6.5} fill="#1A1A1A" stroke="#FFFFFF" strokeWidth={2} />
      <text
        x={cx}
        y={cy - 12}
        textAnchor="middle"
        fontSize={11.5}
        fontWeight={800}
        fill="#1A1A1A"
        style={{ paintOrder: 'stroke', stroke: '#FFFFFF', strokeWidth: 4, strokeLinejoin: 'round', fontFamily: SANS }}
      >
        {payload.name}
      </text>
    </g>
  )
}

function FollowedDot(props: { cx?: number; cy?: number; payload?: Point; onClick?: () => void }) {
  const { cx, cy, payload, onClick } = props
  if (cx == null || cy == null || !payload) return null
  return (
    <g onClick={onClick} style={{ cursor: 'pointer' }}>
      <circle cx={cx} cy={cy} r={5.5} fill="#FF5722" stroke="#FFFFFF" strokeWidth={2} />
      <text
        x={cx}
        y={cy - 10}
        textAnchor="middle"
        fontSize={10.5}
        fontWeight={800}
        fill="#1A1A1A"
        style={{ paintOrder: 'stroke', stroke: '#FFFFFF', strokeWidth: 3.5, strokeLinejoin: 'round', fontFamily: SANS }}
      >
        {lastName(payload.name)}
      </text>
    </g>
  )
}

function LeagueDot(props: { cx?: number; cy?: number; payload?: Point; labeledIds: Set<number>; dimmed: boolean; onClick?: () => void }) {
  const { cx, cy, payload, labeledIds, dimmed, onClick } = props
  if (cx == null || cy == null || !payload) return null
  const showLabel = !dimmed && labeledIds.has(payload.id)
  return (
    <g onClick={onClick} style={{ cursor: 'pointer' }}>
      <circle
        cx={cx}
        cy={cy}
        r={showLabel ? 4 : 3.2}
        fill={showLabel ? '#4A4339' : '#9E9689'}
        fillOpacity={dimmed ? 0.16 : showLabel ? 0.85 : 0.38}
      />
      {showLabel && (
        <text
          x={cx + 6}
          y={cy + 3}
          textAnchor="start"
          fontSize={10.5}
          fontWeight={700}
          fill="#5B5347"
          style={{ paintOrder: 'stroke', stroke: '#FFFFFF', strokeWidth: 3, strokeLinejoin: 'round', fontFamily: SANS }}
        >
          {lastName(payload.name)}
        </text>
      )}
    </g>
  )
}

export function ScatterBody({
  w,
  rows,
  data,
  mineIds,
  selectedId,
  onSelect,
}: {
  w: Extract<Widget, { kind: 'scatter' }>
  rows: LeagueRow[]
  data: RoleData
  mineIds: Set<number>
  selectedId?: number | null
  onSelect?: (id: number, role: Role) => void
}) {
  const miss = dataNote(data, w.role)
  if (miss) return <>{miss}</>
  const xd = statDef(w.role, w.x)
  const yd = statDef(w.role, w.y)
  const pts = scatterPoints(rows, w.x, w.y)
  if (!xd || !yd || pts.length === 0) return note('No players pass the slicers.')

  const selected = selectedId != null ? pts.filter(p => p.id === selectedId) : []
  const mine = pts.filter(p => mineIds.has(p.id) && p.id !== selectedId)
  const rest = pts.filter(p => !mineIds.has(p.id) && p.id !== selectedId)
  const mx = leagueMean(rows, w.x)
  const my = leagueMean(rows, w.y)

  const labeledIds = new Set<number>()
  if (rest.length > 0) {
    const topY = rest.reduce((best, p) => (yd.better === 'low' ? (p.y < best.y ? p : best) : (p.y > best.y ? p : best)), rest[0])
    const topX = rest.reduce((best, p) => (xd.better === 'low' ? (p.x < best.x ? p : best) : (p.x > best.x ? p : best)), rest[0])
    labeledIds.add(topY.id)
    labeledIds.add(topX.id)
  }

  const parityPairs = new Set(['xwoba:woba', 'woba:xwoba', 'xera:p_era', 'p_era:xera', 'xba:batting_avg', 'batting_avg:xba', 'xslg:slg_percent', 'slg_percent:xslg'])
  const isParity = parityPairs.has(`${w.x}:${w.y}`)
  const xs = pts.map(p => p.x)
  const ys = pts.map(p => p.y)
  const minBound = Math.max(Math.min(...xs), Math.min(...ys))
  const maxBound = Math.min(Math.max(...xs), Math.max(...ys))

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6, fontSize: 11.5, color: GREY }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#9E9689', opacity: 0.5 }} />
            Pool ({pts.length.toLocaleString()})
          </span>
          {mine.length > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: C.ink, fontWeight: 700 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: C.orange }} />
              Following ({mine.length})
            </span>
          )}
          {selected.length > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: C.ink, fontWeight: 800 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: C.ink }} />
              {selected[0].name}
            </span>
          )}
          {isParity && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 14, height: 0, borderTop: '1.5px dashed #8A8275' }} />
              Expected = actual
            </span>
          )}
        </div>
        {mx != null && my != null && (
          <span style={NUMS}>
            Avg: {fmtStat(xd, mx)} · {fmtStat(yd, my)}
          </span>
        )}
      </div>

      <div style={{ width: '100%', height: 295 }}>
        <ResponsiveContainer>
          <ScatterChart margin={{ top: 20, right: 24, bottom: 24, left: 2 }}>
            <CartesianGrid stroke="#EFECE4" strokeDasharray="2 3" />
            <XAxis
              type="number"
              dataKey="x"
              name={xd.label}
              domain={['auto', 'auto']}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: GREY, fontFamily: SANS }}
              tickFormatter={(v: number) => fmtStat(xd, v)}
              label={{ value: xd.label, position: 'insideBottom', offset: -14, fontSize: 11, fontWeight: 700, fill: '#5B5347', fontFamily: SANS }}
            />
            <YAxis
              type="number"
              dataKey="y"
              name={yd.label}
              domain={['auto', 'auto']}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: GREY, fontFamily: SANS }}
              tickFormatter={(v: number) => fmtStat(yd, v)}
              width={46}
            />
            <Tooltip content={<ScatterTip xd={xd} yd={yd} mineIds={mineIds} selectedId={selectedId} />} cursor={{ stroke: '#D6CFC2', strokeDasharray: '3 3' }} />
            {mx != null && <ReferenceLine x={mx} stroke="#B8B0A2" strokeDasharray="3 3" />}
            {my != null && <ReferenceLine y={my} stroke="#B8B0A2" strokeDasharray="3 3" />}
            {isParity && minBound < maxBound && (
              <ReferenceLine
                segment={[{ x: minBound, y: minBound }, { x: maxBound, y: maxBound }]}
                stroke="#8A8275"
                strokeDasharray="5 4"
                strokeWidth={1.25}
              />
            )}
            <Scatter
              data={rest}
              isAnimationActive={false}
              shape={(props: { cx?: number; cy?: number; payload?: Point }) => (
                <LeagueDot
                  {...props}
                  labeledIds={labeledIds}
                  dimmed={selected.length > 0}
                  onClick={() => props.payload && onSelect?.(props.payload.id, w.role)}
                />
              )}
            />
            {mine.length > 0 && (
              <Scatter
                data={mine}
                isAnimationActive={false}
                shape={(props: { cx?: number; cy?: number; payload?: Point }) => (
                  <FollowedDot {...props} onClick={() => props.payload && onSelect?.(props.payload.id, w.role)} />
                )}
              />
            )}
            {selected.length > 0 && (
              <Scatter
                data={selected}
                isAnimationActive={false}
                shape={(props: { cx?: number; cy?: number; payload?: Point }) => (
                  <SelectedDot {...props} onClick={() => props.payload && onSelect?.(props.payload.id, w.role)} />
                )}
              />
            )}
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <div style={{ fontSize: 11, color: '#A89E8C', marginTop: 2 }}>
        Click any point to cross-highlight across the board. Dashed crosshairs mark slice average.
      </div>
    </div>
  )
}

export function MyPlayersBody({ players, selectedId, onSelect }: { players: PlayerSummary[]; selectedId?: number | null; onSelect?: (id: number, role: Role) => void }) {
  if (players.length === 0) return note(<>You are not following any players yet. Open a player&apos;s page and choose Follow.</>)
  return (
    <div>
      {players.map((p, idx) => {
        const isSel = selectedId === p.id
        return (
          <div
            key={p.id}
            onClick={() => onSelect?.(p.id, p.isPitcher ? 'pitcher' : 'batter')}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(120px, 1.2fr) repeat(4, minmax(46px, 0.6fr))',
              gap: 8,
              alignItems: 'center',
              padding: '9px 6px',
              margin: '0 -6px',
              borderRadius: 4,
              background: isSel ? '#F4F1EA' : 'transparent',
              borderTop: idx === 0 ? 'none' : ROWLINE,
              color: C.ink,
              cursor: onSelect ? 'pointer' : 'default',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <Link href={playerPath(p.id, p.name)} onClick={e => e.stopPropagation()} style={{ fontWeight: 800, fontSize: 14, color: C.ink, textDecoration: 'none', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {p.name} <span style={{ color: GREY, fontWeight: 600, fontSize: 12 }}>{p.team ?? ''}</span>
              </Link>
              <div style={{ fontSize: 11.5, color: GREY, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {p.lastGame ?? 'No game line yet'}
              </div>
            </div>
            {p.stats.slice(0, 4).map(s => (
              <div key={s.l} style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 9.5, letterSpacing: '.08em', color: GREY, fontWeight: 800 }}>{s.l}</div>
                <div style={{ fontWeight: 800, fontSize: 14.5, ...NUMS }}>{s.v}</div>
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

export function MyTeamsBody({ teams }: { teams: TeamSummary[] }) {
  if (teams.length === 0) return note('You are not following any teams yet. Choose a team in your preferences.')
  return (
    <div>
      {teams.map((t, idx) => (
        <Link
          key={t.slug}
          href={`/mlb/teams/${t.slug}`}
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0,1fr) auto',
            gap: 10,
            padding: '10px 0',
            borderTop: idx === 0 ? 'none' : ROWLINE,
            textDecoration: 'none',
            color: C.ink,
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: 14.5 }}>{t.name}</div>
            <div style={{ fontSize: 12, color: GREY, marginTop: 1 }}>{t.last ?? 'No recent game'}{t.next ? ` · Next ${t.next}` : ''}</div>
          </div>
          <div style={{ fontWeight: 800, fontSize: 19, ...NUMS, alignSelf: 'center' }}>{t.record ?? 'pending'}</div>
        </Link>
      ))}
    </div>
  )
}

export function StarredBody({ pitchers, data, selectedId, onSelect }: { pitchers: LeagueRow[]; data: RoleData; selectedId?: number | null; onSelect?: (id: number, role: Role) => void }) {
  const { ids } = useRoster()
  const miss = dataNote(data, 'pitcher')
  if (miss) return <>{miss}</>
  const mine = ids.map(id => pitchers.find(r => r.id === id)).filter((r): r is LeagueRow => !!r)
  if (mine.length === 0) return note(<>No starred pitchers yet. Star a pitcher in the <Link href="/mlb/lab/pitch-shape" style={{ color: C.orange, fontWeight: 800 }}>Pitch Shape Lab</Link> and they appear here.</>)
  const cols: [string, string][] = [['p_era', 'ERA'], ['xera', 'xERA'], ['k_pct', 'K%'], ['p_ip', 'IP']]
  return (
    <div>
      {mine.map((r, idx) => (
        <div
          key={r.id}
          onClick={() => onSelect?.(r.id, 'pitcher')}
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0,1.3fr) repeat(4, minmax(0,.6fr))',
            gap: 6,
            alignItems: 'center',
            padding: '8px 6px',
            margin: '0 -6px',
            borderRadius: 4,
            background: selectedId === r.id ? '#F4F1EA' : 'transparent',
            borderTop: idx === 0 ? 'none' : ROWLINE,
            color: C.ink,
            fontSize: 13,
            cursor: onSelect ? 'pointer' : 'default',
          }}
        >
          <Link href={playerPath(r.id, r.name)} onClick={e => e.stopPropagation()} style={{ color: C.ink, textDecoration: 'none', fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {r.name}<span style={{ color: GREY, fontWeight: 500 }}> {r.team ?? ''}</span>
          </Link>
          {cols.map(([k, l]) => (
            <span key={k} style={{ ...NUMS, textAlign: 'right' }}>
              <span style={{ color: GREY, fontSize: 10 }}>{l} </span>
              <b>{fmtStat(statDef('pitcher', k)!, r.s[k])}</b>
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}

export { dateShort }
