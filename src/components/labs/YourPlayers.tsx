'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Headshot, TeamMark } from '@/components/home/Logo'

// "Your pitchers" / "Your hitters" at the top of the Pitching Lab and Batting Lab homes (kind picks which), for signed-in visitors only: the players they
// follow who fit the lab first, then the top five of each club they follow. The lab home HTML is the same for everyone (cacheable); this island asks the
// private /api/me/lab-players and renders nothing while loading or when signed out. Signed in but nothing to show: a one-line pointer to /me.
// A club's list shows innings and starts (pitchers) or plate appearances and OPS (hitters) from the latest season with games, so it still means something
// in the offseason.

type Player = { id: number; name: string; team: string | null; detail: string | null }
type Club = { team: string; abbr: string; id: number; players: Player[] }
type Mine = { followed: Player[]; clubs: Club[]; season: number }
export type LabKind = 'pitching' | 'batting'

const LINE = '#e7e2d8', MUTE = '#8a8275'
const card: React.CSSProperties = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 14, padding: 18, minWidth: 0, marginBottom: 14 }
const kicker: React.CSSProperties = { fontSize: 12, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: MUTE, margin: '0 0 10px' }
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }

function PlayerCard({ p, href }: { p: Player; href: string }) {
  return (
    <Link href={href} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', border: `1px solid ${LINE}`, borderRadius: 10, color: '#1A1A1A', textDecoration: 'none', background: '#FAF8F3', minWidth: 0 }}>
      <Headshot id={p.id} name={p.name} size={52} />
      <span style={{ minWidth: 0 }}>
        <b style={{ display: 'block', fontSize: 16, lineHeight: 1.2 }}>{p.name}</b>
        <span style={{ display: 'block', fontSize: 12, color: MUTE }}>{[p.team, p.detail].filter(Boolean).join(' · ')}</span>
      </span>
    </Link>
  )
}

export default function YourPlayers({ kind }: { kind: LabKind }) {
  const [mine, setMine] = useState<Mine | null>(null)
  const noun = kind === 'pitching' ? 'pitchers' : 'hitters'
  const base = kind === 'pitching' ? '/mlb/lab/pitching-lab' : '/mlb/lab/batting-lab'

  useEffect(() => {
    let cancelled = false
    fetch(`/api/me/lab-players?kind=${kind}`, { credentials: 'same-origin' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => { if (!cancelled && j?.signedIn) setMine({ followed: j.followed ?? [], clubs: j.clubs ?? [], season: j.season }) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [kind])

  if (!mine) return null
  const clubs = mine.clubs.filter(c => c.players.length > 0)
  if (mine.followed.length === 0 && clubs.length === 0) {
    return <p style={{ margin: '0 0 14px', fontSize: 14, color: '#5b5347' }}>Follow {kind === 'pitching' ? 'a pitcher' : 'a hitter'} or a club and they show up here first. <Link href="/me" style={{ color: '#1A1A1A', fontWeight: 800 }}>Manage your follows</Link></p>
  }
  return (
    <>
      {mine.followed.length > 0 && (
        <section style={card} aria-label={`${noun} you follow`}>
          <p style={kicker}>Your {noun}</p>
          <div style={grid}>{mine.followed.map(p => <PlayerCard key={p.id} p={p} href={`${base}/${p.id}`} />)}</div>
        </section>
      )}
      {clubs.map(c => (
        <section key={c.id} style={card} aria-label={`${c.team} ${noun}`}>
          <p style={{ ...kicker, display: 'flex', alignItems: 'center', gap: 8 }}><TeamMark id={c.id} abbr={c.abbr} size={20} />{c.team} {noun} · {mine.season} season, most {kind === 'pitching' ? 'innings' : 'plate appearances'} first</p>
          <div style={grid}>{c.players.map(p => <PlayerCard key={p.id} p={p} href={`${base}/${p.id}`} />)}</div>
        </section>
      ))}
    </>
  )
}
