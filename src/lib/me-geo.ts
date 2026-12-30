// src/lib/me-geo.ts
//
// Maps a member's followed players and clubs to real ballpark coordinates
// (src/lib/lab-profile/team-venues.json) and MLB division standings buckets,
// so My x9Lab can render both a physical North America map and a division/level heatmap.

import venues from '@/lib/lab-profile/team-venues.json'
import { MLB_TEAMS } from '@/lib/teams'
import type { FollowedPlayer, FollowedTeam } from '@/lib/follows/me-data'
import type { SquadMember } from '@/lib/gm/cockpit'

type VenueRow = [number, string, string, string | null, string | null, number, number, number, number]

export type GeoClubCluster = {
  key: string
  teamId: number
  teamName: string
  abbrev: string
  slug: string | null
  venue: string
  city: string
  state: string
  lat: number
  lng: number
  level: 'MLB' | 'AAA' | 'AA' | 'A+' | 'A' | 'MiLB'
  league: 'AL' | 'NL' | 'MiLB'
  division: 'East' | 'Central' | 'West' | 'Minor League'
  primaryColor: string
  isFollowedTeam: boolean
  record: string | null
  heatingCount: number
  coolingCount: number
  players: {
    id: number
    name: string
    pos: string | null
    isPitcher: boolean
    level: string
    signal: 'heating' | 'cooling' | null
    headlineStat: string
  }[]
}

const SPORT_LEVEL: Record<number, GeoClubCluster['level']> = {
  1: 'MLB',
  11: 'AAA',
  12: 'AA',
  13: 'A+',
  14: 'A',
}

function lookupVenue(teamId: number, season: number): {
  name: string
  venue: string
  city: string
  state: string
  lat: number
  lng: number
  sport: number
} | null {
  const hist = (venues as unknown as Record<string, VenueRow[]>)[String(teamId)]
  if (!hist?.length) return null
  const r = [...hist].reverse().find(h => h[0] <= season) ?? hist[0]
  return {
    name: r[1],
    venue: r[2],
    city: r[3] ?? '',
    state: r[4] ?? '',
    lat: r[5],
    lng: r[6],
    sport: r[7],
  }
}

export function buildGeoClusters(
  players: FollowedPlayer[],
  teams: FollowedTeam[],
  members: SquadMember[],
  season: number,
): GeoClubCluster[] {
  const memberById = new Map(members.map(m => [m.id, m]))
  const teamById = new Map(teams.map(t => [t.id, t]))
  const clusters = new Map<number, GeoClubCluster>()

  const ensureClub = (teamId: number, fallbackAbbrev: string | null, fallbackLevel?: string): GeoClubCluster | null => {
    const existing = clusters.get(teamId)
    if (existing) return existing
    const v = lookupVenue(teamId, season)
    if (!v) return null
    const mlb = MLB_TEAMS.find(t => t.id === teamId)
    const followed = teamById.get(teamId)
    const level: GeoClubCluster['level'] = mlb
      ? 'MLB'
      : SPORT_LEVEL[v.sport] ?? (fallbackLevel === 'AAA' || fallbackLevel === 'AA' || fallbackLevel === 'A+' || fallbackLevel === 'A' ? fallbackLevel : 'MiLB')
    const cluster: GeoClubCluster = {
      key: `club-${teamId}`,
      teamId,
      teamName: mlb?.name ?? v.name,
      abbrev: mlb?.abbrev ?? fallbackAbbrev ?? v.name.slice(0, 3).toUpperCase(),
      slug: mlb?.slug ?? null,
      venue: v.venue,
      city: v.city,
      state: v.state,
      lat: v.lat,
      lng: v.lng,
      level,
      league: mlb?.league ?? 'MiLB',
      division: mlb?.division ?? 'Minor League',
      primaryColor: mlb?.primary_color ?? '#FF5722',
      isFollowedTeam: Boolean(followed),
      record: followed?.record ?? null,
      heatingCount: 0,
      coolingCount: 0,
      players: [],
    }
    clusters.set(teamId, cluster)
    return cluster
  }

  for (const t of teams) {
    ensureClub(t.id, t.abbrev, 'MLB')
  }

  for (const p of players) {
    if (!p.teamId) continue
    const cluster = ensureClub(p.teamId, p.teamAbbrev, p.level)
    if (!cluster) continue
    const m = memberById.get(p.id)
    const sig = m?.signal?.signal ?? null
    if (sig === 'heating') cluster.heatingCount += 1
    if (sig === 'cooling') cluster.coolingCount += 1
    const headlineStat = p.isPitcher
      ? p.raw.era && p.raw.era !== 'pending'
        ? `${p.raw.era} ERA · ${p.raw.ip ?? '–'} IP`
        : 'Season pending'
      : p.raw.ops && p.raw.ops !== 'pending'
        ? `${p.raw.ops} OPS · ${p.raw.hr ?? '0'} HR`
        : 'Season pending'
    cluster.players.push({
      id: p.id,
      name: p.name,
      pos: p.pos,
      isPitcher: p.isPitcher,
      level: p.level ?? cluster.level,
      signal: sig,
      headlineStat,
    })
  }

  return Array.from(clusters.values()).sort(
    (a, b) => b.players.length - a.players.length || Number(b.isFollowedTeam) - Number(a.isFollowedTeam) || a.teamName.localeCompare(b.teamName),
  )
}
