// src/lib/me-primary-club.ts
//
// Shared helper to resolve a subscriber's primary MLB club for the 5px top-bordered
// My x9Lab command header across /me and all /me/* Deep Labs.
import { MLB_TEAMS } from '@/lib/teams'
import type { AuthSubscriber } from '@/lib/auth'

export type PrimaryClubHeader = {
  id: number
  slug: string
  name: string
  primary_color: string
}

export function resolvePrimaryClub(sub: AuthSubscriber): PrimaryClubHeader | null {
  const slug = sub.primary_team ?? sub.teams[0] ?? null
  if (!slug) return null
  const team = MLB_TEAMS.find(t => t.slug === slug)
  if (!team) return null
  return {
    id: team.id,
    slug: team.slug,
    name: team.name,
    primary_color: team.primary_color,
  }
}
