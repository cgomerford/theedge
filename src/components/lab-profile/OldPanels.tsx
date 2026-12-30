'use client'

// src/components/lab-profile/OldPanels.tsx
//
// The Overview and Arsenal panels George kept (2026-12-22: "we are not removing stuff just iterating and improving"), placed inside the new tabs. The panels themselves
// live in pitching-lab/dashboard and are shared with the old tabs, so a change to one changes both. Here they get their numbers from the server (Cloud SQL), except the
// ones that draw single pitches: those load his pitch log when their view is opened, through the same Pro-gated API as the Arsenal tab.

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { C } from '@/components/team/ui'
import { ChartTips } from '@/components/league-landscape/interactive'
import { SpinBallStyles } from '@/components/home/SpinBall'
import { labJson } from '@/lib/lab-log'
import { realPitches } from '@/lib/pitching-lab/arsenal'
import { summarizeLog, type LogSummary } from '@/lib/pitching-lab/dashboard'
import type { PitcherPitchLog } from '@/lib/pitcher-pitch-log'   // type only
import type { PitcherKpis } from '@/lib/pitching-lab/kpis'       // type only
import type { ShapeData } from '@/lib/lab-profile/data'          // type only
import { DASH_CSS } from '@/components/pitching-lab/dashboard/dashStyles'
import { Fingerprint, Hands, Ladder, Movement, MovementReadout, PitchTable, Velo } from '@/components/pitching-lab/dashboard/PitchingDashboard'
import { ARS_CSS, FlightPanel, HeatPanel, ReleasePanel, SeasonPanel, SituationPanel, TeamsPanel } from '@/components/pitching-lab/dashboard/ArsenalDashboard'
import PitchTrackingTable from '@/components/pitching-lab/dashboard/PitchTrackingTable'
import type { StorySubject } from '@/components/pitching-lab/dashboard/StoryExport'

const StoryExport = dynamic(() => import('@/components/pitching-lab/dashboard/StoryExport'), { ssr: false, loading: () => <p className="lp-sub">Loading export…</p> })
const ArsenalStoryExport = dynamic(() => import('@/components/pitching-lab/dashboard/ArsenalStoryExport'), { ssr: false, loading: () => <p className="lp-sub">Loading export…</p> })

const FRAME_CSS = `${DASH_CSS}${ARS_CSS}
  .lp-frame,.lp-frame>div{min-width:0;height:100%}
  .lp-stack{display:grid;gap:16px;min-width:0;height:100%}
  .lp-frame .pd-q,.lp-nosrc .pd-src{display:none}
  .lp-frame th .pd-sort{min-height:44px}
  .lp-spread{display:flex;flex-direction:column;justify-content:space-between}
  .lp-frame .pd-seg{display:inline-flex;gap:2px;padding:2px;border:1px solid ${C.lineStrong};border-radius:6px}
  .lp-frame .pd-seg button{all:unset;box-sizing:border-box;cursor:pointer;min-height:44px;padding:0 12px;display:inline-flex;align-items:center;border-radius:6px;font-size:13px;font-weight:700;color:${C.mute}}
  .lp-frame .pd-seg button[aria-selected="true"]{background:${C.orangeTint};color:${C.orangeText}}
  .lp-frame .pd-seg button:focus-visible{outline:2px solid ${C.orange}}
`
/** The dashboard panels' own styles and tooltips, once around a group of them. */
function Frame({ children }: { children: ReactNode }) {
  return <div className="pd lp-frame"><style>{FRAME_CSS}</style><SpinBallStyles /><ChartTips><div className="lp-stack">{children}</div></ChartTips></div>
}
const Card = ({ title, sub, children, cls = '' }: { title: string; sub?: ReactNode; children: ReactNode; cls?: string }) => <section className={`lp-card ${cls}`}><h2>{title}</h2>{sub ? <p className="lp-sub">{sub}</p> : <div style={{ height: 12 }} />}{children}</section>

/* ------------------------------------------------------------------ Snapshot */
function MovementBody({ L, shape, sel, pick, showRange, prevOf }: { L: LogSummary; shape: ShapeData; sel: string | null; pick: (c: string) => void; showRange: boolean; prevOf: Parameters<typeof Movement>[0]['prevOf'] }) {
  const pool = shape.league.hands[L.throws]
  return <div className="pd-mvw"><div className="pd-mvgrid"><Movement L={L} shapes={pool} showRange={showRange} prevOf={prevOf} sel={sel} onPick={pick} cloud /><MovementReadout L={L} shapes={pool} sel={sel} onPick={pick} /></div></div>
}

/** Pro is decided on the server; without it nothing but this card's text is sent. */
export function StoryCard({ isPro, shape, kpis, season, subject }: { isPro: boolean; shape: ShapeData | null; kpis: PitcherKpis | null; season: number; subject: StorySubject }) {
  return (
    <section className="lp-card">
      <h2>Share him</h2>
      <p className="lp-sub">1080 × 1920 pictures for Instagram or TikTok stories.</p>
      {!isPro ? <a className="lp-pick" href="/pricing">Included with Pro</a>
        : shape && kpis ? <Frame><div className="lp-two">
          <div><h3>His season</h3><StoryExport isPro={isPro} L={shape.L} kpis={kpis} pool={shape.league.hands[shape.L.throws]} season={season} sel={null} subject={subject} /></div>
          <ArsenalStory isPro={isPro} L={shape.L} season={season} subject={subject} />
        </div></Frame> : <div className="lp-empty">These need his season line and pitch log.</div>}
    </section>
  )
}
function ArsenalStory({ isPro, L, season, subject }: { isPro: boolean; L: LogSummary; season: number; subject: StorySubject }) {
  const [on, setOn] = useState(false)
  return <div><h3>His pitches</h3>{on ? <WithLog id={subject.id} season={season}>{log => <ArsenalStoryExport isPro={isPro} L={L} raw={realPitches(log.pitches)} season={season} subject={subject} />}</WithLog> : <button type="button" className="lp-chip" style={{ marginTop: 8 }} onClick={() => setOn(true)}>Make this picture</button>}</div>
}

/* ------------------------------------------------------------------ Pitches tab: his season of single pitches, loaded when a view needs it */
type Log = PitcherPitchLog & { error?: string }
function useLog(id: number, season: number, on = true): PitcherPitchLog | null | 'error' {
  const [log, setLog] = useState<PitcherPitchLog | null | 'error'>(null)
  useEffect(() => {
    if (!on) return
    let off = false
    labJson<Log>(`/api/mlb/pitch-log?playerId=${id}&season=${season}`).then(j => { if (!off) setLog(j && !j.error && j.pitches?.length ? j : 'error') }).catch(() => { if (!off) setLog('error') })
    return () => { off = true }
  }, [id, season, on])
  return log
}
function WithLog({ id, season, children }: { id: number; season: number; children: (log: PitcherPitchLog) => ReactNode }) {
  const log = useLog(id, season)
  return log === null ? <div className="lp-empty">Loading his pitches…</div> : log === 'error' ? <div className="lp-empty">His pitch log could not be loaded.</div> : <>{children(log)}</>
}

type ViewProps = { id: number; season: number; shape: ShapeData; sel: string | null; onPick: (c: string) => void }

/** Shape and release: movement, the full pitch table, how unusual each pitch is, release point, spin and flight, fastball speed. */
export function ShapeView({ id, season, shape, sel, onPick }: ViewProps) {
  const [vs, setVs] = useState<'league' | 'prev'>('league')
  const last = useLog(id, season - 1, vs === 'prev')
  const P = useMemo(() => (last && last !== 'error' ? summarizeLog(last) : null), [last])
  const { L, league, results } = shape
  const prevOf = (c: string) => (vs === 'prev' && P ? P.types.find(t => t.code === c) ?? null : null)
  const rv = Object.fromEntries(results.map(r => [r.code, r.rv100]))
  return (
    <Frame>
      <div className="lp-chips" role="group" aria-label="Compare with">
        {([['league', 'Against the league'], ['prev', `Against his ${season - 1}`]] as const).map(([k, l]) => <button key={k} type="button" className="lp-chip" aria-pressed={vs === k} onClick={() => setVs(k)}>{l}</button>)}
        {vs === 'prev' && !P && <span className="lp-sub" style={{ alignSelf: 'center', margin: 0 }}>{last === 'error' ? `No ${season - 1} pitch log for him.` : `Loading ${season - 1}…`}</span>}
      </div>
      <Card title="Every pitch, thrown and measured" sub="Tap a column to sort, or a row to follow that pitch. Rise and sweep are inches of movement; runs per 100 is runs saved per 100 thrown.">
        <PitchTable L={L} rv={rv} prevOf={prevOf} sel={sel} onPick={onPick} showDelta={vs === 'prev' && !!P} />
      </Card>
      <WithLog id={id} season={season}>{log => { const raw = realPitches(log.pitches); return (
        <div className="lp-two">
          <div className="lp-col">
            <Card title="How his pitches move" sub="Rise is up, sink is down, his arm side is right."><MovementBody L={L} shape={shape} sel={sel} pick={onPick} showRange={vs === 'league'} prevOf={prevOf} /></Card>
            <Card title="Release point"><ReleasePanel raw={raw} L={L} sel={sel} onPick={onPick} plain /></Card>
          </div>
          <div className="lp-col">
            <Card title="How unusual each pitch is" cls="lp-nosrc"><Fingerprint L={L} pool={league.hands[L.throws]} sel={sel} onPick={onPick} /></Card>
            <Card title="Fastball speed through the season"><Velo L={L} P={vs === 'prev' ? P : null} season={season} /></Card>
            <Card title="Spin, axis and flight"><FlightPanel log={log} raw={raw} L={L} sel={sel} /></Card>
          </div>
        </div>
      ) }}</WithLog>
    </Frame>
  )
}

/** When he throws it: by count, by side, through the season, by situation and against each club. */
export function WhenView({ id, season, shape, sel, onPick, isPro }: ViewProps & { isPro: boolean }) {
  const { L } = shape
  const order = L.types.map(t => t.code)
  return (
    <Frame>
      <div className="lp-two">
        <Card title="What he throws in each count"><Ladder L={L} sel={sel} two={false} /></Card>
        <Card title="Lefties against righties" cls="lp-spread"><Hands L={L} sel={sel} onPick={onPick} /></Card>
      </div>
      <WithLog id={id} season={season}>{log => { const raw = realPitches(log.pitches); return <>
        <Card title="His mix through the season"><SeasonPanel raw={raw} order={order} sel={sel} L={L} /></Card>
        <div className={isPro ? 'lp-two' : 'lp-stack'}>
          <Card title="By situation"><SituationPanel raw={raw} order={order} sel={sel} L={L} isPro={isPro} /></Card>
          <Card title="Against each club"><TeamsPanel raw={raw} order={order} sel={sel} L={L} isPro={isPro} /></Card>
        </div>
      </> }}</WithLog>
    </Frame>
  )
}

/** Where it goes: five maps, as a grid or a smooth surface, for all hitters or one side. */
export function HeatView({ id, season, sel, name }: { id: number; season: number; sel: string | null; name: string }) {
  return <Frame><Card title="Where it goes, and what happens there"><WithLog id={id} season={season}>{log => { const raw = realPitches(log.pitches); return <HeatPanel ps={sel ? raw.filter(p => p.pitchType === sel) : raw} name={name} /> }}</WithLog></Card></Frame>
}

/** Season by season, every column of Savant's pitch tracking table. */
export function TrackingCard({ id, sel }: { id: number; sel: string | null }) {
  return <Frame><section className="lp-card" style={{ borderColor: C.line }}><h2>Season by season</h2><p className="lp-sub">Every pitch in every season, from how often to what happened on it</p><PitchTrackingTable playerId={id} sel={sel} /></section></Frame>
}
