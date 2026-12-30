'use client'

// src/components/pitch-shape/dash/ClassicViews.tsx
//
// The classic Pitch Shape Lab's panels, mounted inside the v4 dashboard (George, 2026-12-10: "all of the previous UI aspects should be in this dashboard view"), so the sidebar
// never sends anyone back to the old page. The panels are the classic components unchanged (PlayersTab, BehindShape, ShapeScoreBoard, FantasyTab for the league; PitcherOverall,
// SeasonMonths, LevelsPanel, WhyPanel, PlayerFantasy for a pitcher). They fetch what they need themselves (server actions), as they did on the classic page. This wrapper only
// supplies the board the dashboard already read and turns their "open this pitcher / this pitch type" callbacks into dashboard links.
import { useMemo, useState } from 'react'
import { makeGrid } from '@/components/pitch-shape/heatGrid'
import type { MovementCellsPayload } from '@/lib/pitch-shape/data'
import { useRouter } from 'next/navigation'
import type { Board, BoardRow } from '@/lib/pitch-shape/results'
import { PlayersTab, FantasyTab, PlayerFantasy, CMP_MAX } from '@/components/pitch-shape/ShapeV3Tabs'
import BehindShape, { type PitchOpt } from '@/components/pitch-shape/BehindShape'
import { ShapeScoreBoard } from '@/components/pitch-shape/ShapeResultsKit'
import { LevelsPanel, PitcherOverall, SeasonMonths, WhyPanel } from '@/components/pitch-shape/PitcherSubTabs'
import PlayerCompare from './PlayerCompare'
import { LinesUp, MonthCharts, PITCHER_CHART_CSS, ShapeTrail } from './PitcherCharts'
import { BOARD_CHART_CSS, BehindChart, FantasyChart, LeaderboardChart } from './BoardCharts'

export type LeagueView = 'players' | 'behind' | 'board' | 'fantasy'
export type PitcherView = 'overall' | 'season' | 'levels' | 'why' | 'fantasy'

type Common = {
  board: Board | null
  lc: string
  /** dashboard addresses with a placeholder: __ID__ for a pitcher, __T__ for a pitch type */
  pitcherHref: string
  typeHref: string
}

export function LeagueClassic({ which, board, lc, pitcherHref, typeHref, hand, level, type, types, hb0, ivb0, sel, win, cells }: Common & {
  which: LeagueView
  hand: 'R' | 'L'; level: string; type: string; types: PitchOpt[]
  hb0: number; ivb0: number; sel: { hb: number; ivb: number } | null; win: number
  /** the league's 0.1 in movement cells, sent only for 'behind' (its stacked maps are drawn from them) */
  cells: MovementCellsPayload | null
}) {
  const router = useRouter()
  const [cmp, setCmp] = useState<number[]>([])
  const grid = useMemo(() => (cells ? makeGrid(cells, 'all') : null), [cells])
  const open = (id: number) => router.push(pitcherHref.replace('__ID__', String(id)))
  const [sub, setSub] = useState<'table' | 'compare'>('table')
  const toggle = (id: number) => setCmp(c => (c.includes(id) ? c.filter(x => x !== id) : [...c, id].slice(-CMP_MAX)))
  const chart = board && board.rows.length && which !== 'players' ? (
    which === 'board' ? { t: 'His results against his shape', q: `Each pitcher’s own runs saved on the ${lc} against what league ${lc}s with his shape saved.`, el: <LeaderboardChart board={board} lc={lc} onOpen={open} /> }
    : which === 'behind' ? { t: 'Shape against ERA', q: 'Who throws a strong shape but carries a high ERA?', el: <BehindChart board={board} lc={lc} onOpen={open} /> }
    : { t: 'ERA against xERA', q: 'Whose ERA ran away from the contact he allowed, either way?', el: <FantasyChart board={board} onOpen={open} /> }
  ) : null
  const head = chart ? <section className="bc-chartcard"><style>{BOARD_CHART_CSS}</style><div className="bc-head bc-headrow"><h3>{chart.t}</h3><details className="psd-info"><summary aria-label={`About ${chart.t}`}>i</summary><p>{chart.q}</p></details></div>{chart.el}</section> : null
  return <>{head}{panel()}</>
  function panel() {
  if (which === 'players') {
    const tab = (on: boolean): React.CSSProperties => ({ minHeight: 44, padding: '0 16px', border: 0, borderBottom: `3px solid ${on ? '#FF5722' : 'transparent'}`, background: 'none', color: on ? '#231F1B' : '#7B7266', fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' })
    return <>
      <div role="tablist" aria-label="Pitchers view" style={{ display: 'flex', gap: 4, borderBottom: '1px solid #ECE8E0', marginBottom: 12 }}>
        <button type="button" role="tab" aria-selected={sub === 'table'} onClick={() => setSub('table')} style={tab(sub === 'table')}>Pitchers</button>
        <button type="button" role="tab" aria-selected={sub === 'compare'} onClick={() => setSub('compare')} style={tab(sub === 'compare')}>Compare{cmp.length ? ` (${cmp.length})` : ''}</button>
      </div>
      {sub === 'compare'
        ? <PlayerCompare board={board} ids={cmp} lc={lc} hand={hand} onToggle={toggle} onOpen={open} max={CMP_MAX} />
        : <>{cmp.length >= 2 && <button type="button" onClick={() => setSub('compare')} style={{ minHeight: 44, padding: '0 16px', margin: '0 0 10px', border: 0, borderRadius: 6, background: '#FF5722', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>Compare {cmp.length} side by side →</button>}<PlayersTab board={board} sel={sel} win={win} lc={lc} cmp={cmp} onToggleCmp={toggle} onOpen={open} onClearSpot={() => router.push(pitcherHref.replace(/[?&]pitcher=__ID__/, ''))} /></>}
    </>
  }
  if (which === 'behind') return <BehindShape board={board} grid={grid} hb0={cells?.hb0 ?? hb0} ivb0={cells?.ivb0 ?? ivb0} type={type} hand={hand} level={level} lc={lc} team="" types={types}
    onType={t => router.push(typeHref.replace('__T__', t))} onClearTeam={() => {}} onOpen={open} />
  if (which === 'board') return <ShapeScoreBoard board={board} lc={lc} hand={hand} onShow={open} />
  return <FantasyTab board={board} lc={lc} cmp={cmp} onToggleCmp={toggle} onOpen={open} />
  }
}

export function PitcherClassic({ which, board, lc, pitcherHref, row, id, name, type, hand, level, line, role, season }: Common & {
  which: PitcherView
  row: BoardRow | null; id: number; name: string; type: string; hand: 'R' | 'L'; level: string
  line: { era: number | null; xera: number | null; fip: number | null; ip: number | null } | null; role: string | null; season: number
}) {
  const router = useRouter()
  const open = (pid: number) => router.push(pitcherHref.replace('__ID__', String(pid)))
  if (which === 'overall') return <><style>{PITCHER_CHART_CSS}</style>{board && row && <LinesUp board={board} row={row} lc={lc} onOpen={open} />}<PitcherOverall id={id} name={name} level={level} openType={type} line={line} role={role} season={season} /></>
  if (which === 'season') return <><style>{PITCHER_CHART_CSS}</style><ShapeTrail id={id} type={type} lc={lc} name={name} />{level === 'mlb' && <MonthCharts id={id} type={type} lc={lc} />}<SeasonMonths id={id} type={type} lc={lc} name={name} /></>
  if (which === 'levels') return <LevelsPanel id={id} type={type} lc={lc} />
  if (which === 'why') return <WhyPanel row={row} id={id} type={type} hand={hand} level={level} lc={lc} />
  return <PlayerFantasy row={row} board={board} lc={lc} onOpen={open} />
}
