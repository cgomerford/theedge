'use client'
// src/components/player-page/ZonesGateIsland.tsx
//
// The Zones (Statcast trends) gate on the player page, as a client island so the page HTML stays cacheable (the old server ProGate read the session on every request).
// It asks /api/me/player-zones who is looking. The server decides: Pro numbers come back only for Pro or for the viewer's one free deep look of the day; everyone else gets the label-only shell
// and the right line (create account / open your free look / look used). Nothing here defaults to Pro: until the answer arrives, and if it fails, the shell is shown.
// `isPro` is not a prop on this island because it is never known here before the answer; HitterTrends / PitcherTrends take only data and color.
import { useCallback, useEffect, useState } from 'react'
import { useAccount } from '@/components/header/useAccount'
import HitterTrends from '@/components/player/trends/HitterTrends'
import PitcherTrends from '@/components/player/trends/PitcherTrends'
import { ProGateRow, FREE_LOOK_NOTE } from '@/components/pro/ProGateView'
import { Card, C, SANS } from '@/components/team/ui'
import type { BatterTrendsData, PitcherTrendsData } from '@/lib/player-trends/rolling'

type State = 'pro' | 'this_look' | 'look_left' | 'used' | 'signed_out' | 'unavailable'
type Answer = { state: State; data?: BatterTrendsData | PitcherTrendsData | null }

export default function ZonesGateIsland({ playerId, subject, teamId, color, season, shell }: {
  playerId: number; subject: 'batter' | 'pitcher'; teamId: number | null; color: string; season: number
  /** labels only (no numbers): shown while loading, and to anyone locked out */
  shell: React.ReactNode
}) {
  const acct = useAccount()
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    const qs = new URLSearchParams({ playerId: String(playerId), subject, season: String(season) })
    if (teamId != null) qs.set('teamId', String(teamId))
    fetch(`/api/me/player-zones?${qs}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: Answer) => { setAnswer(j); setFailed(false) })
      .catch(() => setFailed(true))
  }, [playerId, subject, season, teamId])
  useEffect(() => {
    if (acct.state === 'loading') return
    if (acct.state === 'signed-out') {
      setAnswer({ state: 'signed_out' })
      setFailed(false)
      return
    }
    load()
  }, [acct.state, load])

  if (failed) return <div><div>{shell}</div><p style={{ margin: '10px 0 0', fontSize: 13, color: C.faint, fontFamily: SANS }}>The zones could not be loaded just now. Reload to try again.</p></div>
  if (!answer) return <div aria-busy="true">{shell}</div>

  const { state, data } = answer
  if (state === 'pro' || state === 'this_look') {
    return (
      <>
        {state === 'this_look' && <p style={{ margin: '0 0 10px', fontSize: 13, color: '#8a8275' }}>{FREE_LOOK_NOTE}</p>}
        {!data
          ? <Card><p style={{ fontFamily: SANS, fontSize: 13, color: C.faint, margin: 0 }}>No Statcast events are stored for this player this season yet, so there is no trend to draw. Nothing is estimated in its place.</p></Card>
          : subject === 'batter' ? <HitterTrends data={data as BatterTrendsData} color={color} /> : <PitcherTrends data={data as PitcherTrendsData} color={color} />}
      </>
    )
  }
  const tier = state === 'look_left' || state === 'used' ? 'member' : 'anon'
  return (
    <section aria-label="player_trends">
      <div>{shell}</div>
      <ProGateRow tier={tier} source="follow" openable={state === 'look_left' ? { feature: 'player_trends', entityId: String(playerId) } : undefined} noButton={state === 'unavailable'} onOpened={load} />
    </section>
  )
}
