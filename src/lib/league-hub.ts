// src/lib/league-hub.ts
//
// Shared server-only data loaders for the /mlb and /milb league command pages.
// Uses cached MLB Stats API calls (no cookies, safe for ISR).

import {
  fetchTransactions,
  isDFAOrRelease,
  isILActivation,
  isILPlacement,
  isOption,
  isRecall,
  isTrade,
  type MLBTransaction,
} from '@/lib/fantasy-transactions'
import { getMilbOpsLeaders, type MilbOpsLeader } from '@/lib/fantasy-minors'
import { getLatestArticles } from '@/lib/articles'
import { getMLBNewsMultiSource, type MLBNewsItem } from '@/lib/mlb-homepage'
import type { HubArticle, HubNews } from '@/lib/mlb-hub/types'

export type LeagueTxCategory =
  | 'TRADE'
  | 'IL'
  | 'ACTIVATION'
  | 'CALLUP'
  | 'OPTION'
  | 'SIGNING'
  | 'DFA'
  | 'MOVE'

export type LeagueTransaction = {
  id: number
  date: string
  playerId: number | null
  playerName: string | null
  team: string | null
  fromTeam: string | null
  description: string
  category: LeagueTxCategory
  level: 'MLB' | 'AAA' | 'AA'
}

export type MilbPitchLeader = {
  playerId: number
  name: string
  team: string
  teamId: number | null
  value: string
  level: 'AAA' | 'AA'
}

function isoDaysAgo(days: number): string {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}

function classifyTx(t: MLBTransaction): LeagueTxCategory {
  if (isTrade(t)) return 'TRADE'
  if (isILPlacement(t)) return 'IL'
  if (isILActivation(t)) return 'ACTIVATION'
  if (isRecall(t)) return 'CALLUP'
  if (isOption(t)) return 'OPTION'
  if (isDFAOrRelease(t)) return 'DFA'
  const s = `${t.typeDesc ?? ''} ${t.description}`.toLowerCase()
  if (s.includes('signed') || s.includes('signing') || s.includes('claimed')) return 'SIGNING'
  return 'MOVE'
}

function normalizeTx(rows: MLBTransaction[], level: 'MLB' | 'AAA' | 'AA'): LeagueTransaction[] {
  const seen = new Set<number>()
  const out: LeagueTransaction[] = []
  for (const r of rows) {
    if (seen.has(r.id)) continue
    seen.add(r.id)
    out.push({
      id: r.id,
      date: r.date,
      playerId: r.playerId,
      playerName: r.playerName,
      team: r.team,
      fromTeam: r.fromTeam,
      description: r.description,
      category: classifyTx(r),
      level,
    })
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
}

/** Recent league-wide MLB transactions (default 21-day window so offseason stays populated). */
export async function getMlbLeagueTransactions(days = 21, limit = 50): Promise<LeagueTransaction[]> {
  const rows = await fetchTransactions(isoDaysAgo(days), isoDaysAgo(0), 1).catch(() => [])
  return normalizeTx(rows, 'MLB').slice(0, limit)
}

/** Recent Triple-A and Double-A transactions merged newest-first. */
export async function getMilbLeagueTransactions(days = 21, limit = 50): Promise<LeagueTransaction[]> {
  const start = isoDaysAgo(days)
  const end = isoDaysAgo(0)
  const [aaa, aa] = await Promise.all([
    fetchTransactions(start, end, 11).catch(() => []),
    fetchTransactions(start, end, 12).catch(() => []),
  ])
  return [...normalizeTx(aaa, 'AAA'), ...normalizeTx(aa, 'AA')]
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    .slice(0, limit)
}

/** Real MLB Stats API pitching strikeout leaders for AAA (11) or AA (12). */
export async function getMilbPitchingLeaders(sportId: 11 | 12, limit = 10): Promise<MilbPitchLeader[]> {
  const season = new Date().getFullYear()
  const url = `https://statsapi.mlb.com/api/v1/stats/leaders?leaderCategories=strikeOuts&season=${season}&sportId=${sportId}&limit=${Math.max(limit, 10)}`
  try {
    const res = await fetch(url, { next: { revalidate: 21600 } })
    if (!res.ok) return []
    const json = (await res.json()) as {
      leagueLeaders?: {
        leaders?: {
          value?: string | number
          person?: { id?: number; fullName?: string }
          team?: { id?: number; name?: string }
        }[]
      }[]
    }
    const level: 'AAA' | 'AA' = sportId === 11 ? 'AAA' : 'AA'
    const seen = new Set<number>()
    const out: MilbPitchLeader[] = []
    for (const cat of json.leagueLeaders ?? []) {
      for (const row of cat.leaders ?? []) {
        const playerId = Number(row.person?.id)
        const val = row.value == null ? '' : String(row.value)
        if (!Number.isFinite(playerId) || playerId <= 0 || seen.has(playerId) || !val) continue
        seen.add(playerId)
        out.push({
          playerId,
          name: row.person?.fullName ?? `#${playerId}`,
          team: row.team?.name ?? '',
          teamId: row.team?.id != null ? Number(row.team.id) : null,
          value: val,
          level,
        })
      }
    }
    return out.slice(0, limit)
  } catch {
    return []
  }
}

export type MilbLeagueSnapshot = {
  season: number
  aaaOps: MilbOpsLeader[]
  aaOps: MilbOpsLeader[]
  aaaK: MilbPitchLeader[]
  aaK: MilbPitchLeader[]
  transactions: LeagueTransaction[]
  news: HubNews[]
  articles: HubArticle[]
}

const FARM_NEWS_RE = /prospect|minor|triple-a|double-a|high-a|low-a|call-?up|promot|draft|farm|pipeline|rookie|top 100/i

export async function getMilbLeagueSnapshot(): Promise<MilbLeagueSnapshot> {
  const season = new Date().getFullYear()
  const [aaaOps, aaOps, aaaK, aaK, transactions, rawNews, rawArticles] = await Promise.all([
    getMilbOpsLeaders(11, 10).catch(() => []),
    getMilbOpsLeaders(12, 10).catch(() => []),
    getMilbPitchingLeaders(11, 10).catch(() => []),
    getMilbPitchingLeaders(12, 10).catch(() => []),
    getMilbLeagueTransactions(21, 50).catch(() => []),
    getMLBNewsMultiSource().catch(() => [] as MLBNewsItem[]),
    getLatestArticles(4).catch(() => []),
  ])

  const mappedNews: HubNews[] = rawNews.map(n => ({
    title: n.headline,
    source: n.source ?? 'MLB',
    url: n.link,
    published_at: n.published || null,
  }))
  // Prioritize prospect / farm headlines first, keeping the wire populated with general MLB context below.
  const farmFirst = [
    ...mappedNews.filter(n => FARM_NEWS_RE.test(n.title)),
    ...mappedNews.filter(n => !FARM_NEWS_RE.test(n.title)),
  ].slice(0, 8)

  const articles: HubArticle[] = rawArticles.map(a => ({
    slug: a.slug,
    title: a.title,
    published_at: a.published_at ?? null,
    hero_image: a.hero_image ?? null,
  }))

  return {
    season,
    aaaOps,
    aaOps,
    aaaK,
    aaK,
    transactions,
    news: farmFirst,
    articles,
  }
}
