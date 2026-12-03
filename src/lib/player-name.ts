// src/lib/player-name.ts
//
// A player's full name from his MLB id, for the proxy, which has to know the name to send a bare-id address (/mlb/lab/pitching-lab/669373) to the named one
// (/mlb/lab/pitching-lab/tarik-skubal-669373). One small MLB Stats API call (verified: /api/v1/people/{id} -> people[0].fullName), remembered in memory for the life of the server
// process so a player costs one lookup, not one per click. A failed or slow lookup returns null and is NOT remembered, so the next request tries again; the proxy then just lets
// the bare address through (it still works, it is only not yet the named one).

const CACHE = new Map<number, string>()
const MAX = 5000

export async function lookupPlayerName(id: number): Promise<string | null> {
  const hit = CACHE.get(id)
  if (hit) return hit
  try {
    const res = await fetch(`https://statsapi.mlb.com/api/v1/people/${id}`, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(2500) })
    if (!res.ok) return null
    const name = ((await res.json()) as { people?: { fullName?: string }[] }).people?.[0]?.fullName
    if (!name) return null
    if (CACHE.size >= MAX) CACHE.delete(CACHE.keys().next().value as number)
    CACHE.set(id, name)
    return name
  } catch (e) {
    console.error('[lookupPlayerName] failed:', e instanceof Error ? e.message : e)
    return null
  }
}
