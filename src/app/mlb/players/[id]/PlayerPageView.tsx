// src/app/mlb/players/[id]/PlayerPageView.tsx
//
// Merged into Pitching Lab (pitchers) and Batting Lab (batters):
// any visit to /mlb/players/<id> or /mlb/players/<name>-<id> permanently redirects
// straight to the player's free Overview page inside their Lab, preserving ?level= if set.

import { notFound, permanentRedirect } from 'next/navigation'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { labPath, parsePlayerParam } from '@/lib/player-slug'

export default async function PlayerPageView({ param, level }: { param: string; level?: string }): Promise<React.ReactNode> {
  const parsed = parsePlayerParam(param)
  if (!parsed || parsed.id < 100000 || parsed.id > 9999999) notFound()
  const playerId = parsed.id

  const person = await getMlbPerson(playerId)
  if (!person) notFound()

  const kind = person.isPitcher ? 'pitching' : 'batting'
  const dest = labPath(kind, playerId, person.fullName)
  permanentRedirect(level ? `${dest}?level=${level}` : dest)
}
