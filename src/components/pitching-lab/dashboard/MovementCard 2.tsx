'use client'

// src/components/pitching-lab/dashboard/MovementCard.tsx
//
// The Pitching Lab's "How his pitches move" plot and pitch list, lifted out so the Pitch Shape Lab pitcher report shows the SAME chart (George, 2026-12-11).
// It reuses Movement and MovementReadout from PitchingDashboard (one drawing, so a change there changes both) and loads the same data the same way:
// the season pitch log (/api/mlb/pitch-log) and league shapes (/api/mlb/pitch-shape-league), through the shared labJson cache. Nothing is estimated:
// no log means an empty state. Free content, no Pro gate.
import { useEffect, useState } from 'react'
import { ChartTips } from '@/components/league-landscape/interactive'
import { labJson } from '@/lib/lab-log'
import { summarizeLog, type LeagueShape, type LogSummary } from '@/lib/pitching-lab/dashboard'
import type { PitcherPitchLog } from '@/lib/pitcher-pitch-log'
import { SpinBallStyles } from '@/components/home/SpinBall'
import { DASH_CSS } from './dashStyles'
import { Movement, MovementReadout } from './PitchingDashboard'

export default function MovementCard({ playerId, season }: { playerId: number; season: number }) {
  const [log, setLog] = useState<LogSummary | null | 'error'>(null)
  const [league, setLeague] = useState<LeagueShape | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const [cloud, setCloud] = useState(true)
  useEffect(() => {
    let off = false
    labJson<PitcherPitchLog & { error?: string }>(`/api/mlb/pitch-log?playerId=${playerId}&season=${season}`)
      .then(j => { if (!off) setLog(j && !j.error && j.pitches?.length ? summarizeLog(j) : 'error') }).catch(() => { if (!off) setLog('error') })
    labJson<LeagueShape & { error?: string }>(`/api/mlb/pitch-shape-league?season=${season}`)
      .then(j => { if (!off && j && !j.error) setLeague(j) }).catch(() => {})
    return () => { off = true }
  }, [playerId, season])
  const L = log && log !== 'error' ? log : null
  const pool = L && league ? league.hands[L.throws] : null
  const pick = (code: string) => setSel(x => (x === code ? null : code))
  return (
    <div className="pd">
      <style>{DASH_CSS}</style>
      <SpinBallStyles />
      <ChartTips>
        {log === null ? <div className="pd-empty">Loading his {season} pitches…</div>
          : !L ? <div className="pd-empty">No pitch-tracking log for {season}, so there is no movement plot. Nothing is estimated in its place.</div>
          : <>
            <div className="pd-chips" style={{ marginBottom: 8 }}>
              <button className="pd-chip" aria-pressed={cloud} onClick={() => setCloud(c => !c)}>Every pitch {cloud ? 'on' : 'off'}</button>
            </div>
            <div className="pd-mvw"><div className="pd-mvgrid">
              <Movement L={L} shapes={pool} showRange prevOf={() => null} sel={sel} onPick={pick} cloud={cloud} />
              <MovementReadout L={L} shapes={pool} sel={sel} onPick={pick} />
            </div></div>
            <p className="pd-src">Induced break in inches from {L.pitches.toLocaleString()} tracked {season} pitches (Baseball Savant). Shaded ranges: league pitchers of his hand with 100+ of that pitch.</p>
          </>}
      </ChartTips>
    </div>
  )
}
