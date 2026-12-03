// src/lib/player-slug.ts
//
// The one place that decides what a player's page address looks like: /mlb/players/tarik-skubal-669373. The name makes the address readable in search results and gives the
// page's keywords; the number on the end is the MLB player id, which is what the page actually looks up, so two players with the same name can never share an address and
// a renamed or misspelled slug still finds the right player (the page then redirects to the correct slug). A bare id (/mlb/players/669373, every old link) still works and is
// redirected to the named address by the page.
// Pure functions, no imports: safe in server code, client code and the sitemap.

/** "Ronald Acuña Jr." -> "ronald-acuna-jr". Accents are folded to plain letters, apostrophes and periods dropped, everything else that is not a letter or digit becomes one hyphen. */
export function slugify(name: string): string {
  return name
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** The path segment for a player: "tarik-skubal-669373", or just the id when the name is unknown or empty. */
export function playerSlug(id: number, name?: string | null): string {
  const s = name ? slugify(name) : ''
  return s ? `${s}-${id}` : String(id)
}

export const playerPath = (id: number, name?: string | null): string => `/mlb/players/${playerSlug(id, name)}`

/** Reads the address segment back: the id is the digits after the last hyphen (or the whole segment when it is only digits). null when there is no usable id. */
export function parsePlayerParam(param: string): { id: number; slug: string | null } | null {
  const m = /^(?:(.*)-)?(\d{1,9})$/.exec(decodeURIComponent(param).trim())
  if (!m) return null
  const id = Number(m[2])
  return id > 0 ? { id, slug: m[1] || null } : null
}

/** The two player labs. Their pages live at /mlb/lab/<kind>-lab/<name>-<id> (and a tab after it); the proxy (src/proxy.ts) maps that onto the [playerId] routes. */
export type LabKind = 'pitching' | 'batting'
export const labPath = (kind: LabKind, id: number, name?: string | null): string => `/mlb/lab/${kind}-lab/${playerSlug(id, name)}`

/** The id from a route param that may be a bare id or "<name>-<id>" (client components read it with useParams(), which gives the address as the browser shows it). NaN when there is none, like Number() would give. */
export const playerIdFromParam = (v: string | string[] | undefined): number => {
  const raw = Array.isArray(v) ? v[0] : v
  try { return parsePlayerParam(String(raw ?? ''))?.id ?? NaN } catch { return NaN }
}
