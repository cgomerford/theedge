'use client'

// src/components/me/nerve/MeFantasyImportPanel.tsx
//
// Inline Fantasy Team Import, Roster Grade & 1-Click Dashboard Tracking Sync:
//   1. Import from public ESPN League ID (/api/mlb/fantasy-league/espn)
//   2. Paste any Yahoo / Sleeper / Fantrax / CBS / CSV player list (/api/mlb/fantasy-league)
//   3. Search & add individual players (/api/lab/search)
//   4. One-click "Sync & track roster on Dashboard" -> follows every untracked roster player via
//      POST /api/follow and saves a "Fantasy Team" portfolio list so alerts, appearance diffs,
//      IL/call-up moves, and pitch shape panels immediately cover the whole fantasy roster.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Headshot } from '@/components/home/Logo'
import { C } from '@/components/team/ui'
import { teamLogoUrl } from '@/lib/mlb'
import { MLB_TEAMS } from '@/lib/teams'
import { labPath } from '@/lib/player-slug'
import type {
  ActionKind,
  EspnImportedTeam,
  GradeResult,
  LeaguePlatform,
  RosterEntryIn,
} from '@/lib/fantasy-league'

const STORAGE_KEY = 'edge-fantasy-league-v1'
const PLATFORMS: LeaguePlatform[] = ['ESPN', 'Yahoo', 'Sleeper', 'CBS', 'DraftKings']

const ACTION_TABS: { key: ActionKind; label: string }[] = [
  { key: 'START', label: 'Start' },
  { key: 'SIT', label: 'Sit' },
  { key: 'TRADE_HIGH', label: 'Trade high' },
  { key: 'BUY_LOW', label: 'Buy low' },
  { key: 'PICKUP', label: 'Pick up' },
]

type StoredLeague = {
  name?: string
  platform: LeaguePlatform
  players: RosterEntryIn[]
  savedAt: string
}

type SearchHit = { id: number; fullName: string; primaryPosition?: { abbreviation?: string } | string }

function clubById(teamId: number | null, abbr: string | null) {
  if (teamId) {
    const byId = MLB_TEAMS.find(t => t.id === teamId)
    if (byId) return byId
  }
  if (abbr) {
    const byAb = MLB_TEAMS.find(t => t.abbrev.toUpperCase() === abbr.toUpperCase())
    if (byAb) return byAb
  }
  return null
}

const EMPTY_LEAGUE: StoredLeague = { name: 'My Fantasy Team', platform: 'ESPN', players: [], savedAt: '' }
let leagueRawCache: string | null = null
let leagueSnapCache: StoredLeague = EMPTY_LEAGUE

function subscribeLeague(cb: () => void) {
  window.addEventListener('storage', cb)
  window.addEventListener('edge-fantasy-league', cb)
  return () => {
    window.removeEventListener('storage', cb)
    window.removeEventListener('edge-fantasy-league', cb)
  }
}

function getLeagueSnapshot(): StoredLeague {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === leagueRawCache) return leagueSnapCache
    leagueRawCache = raw
    if (!raw) {
      leagueSnapCache = EMPTY_LEAGUE
      return leagueSnapCache
    }
    const parsed = JSON.parse(raw) as StoredLeague
    leagueSnapCache = parsed && Array.isArray(parsed.players) ? parsed : EMPTY_LEAGUE
    return leagueSnapCache
  } catch {
    return EMPTY_LEAGUE
  }
}

export default function MeFantasyImportPanel({
  followedIds,
  onSaveFantasyPortfolio,
}: {
  followedIds: Set<number>
  onSaveFantasyPortfolio: (name: string, playerIds: number[]) => void
}) {
  const router = useRouter()
  const stored = useSyncExternalStore(subscribeLeague, getLeagueSnapshot, () => EMPTY_LEAGUE)
  const roster = stored.players
  const platform = stored.platform || 'ESPN'
  const [teamNameOverride, setTeamNameOverride] = useState<string | null>(null)
  const teamName = teamNameOverride ?? stored.name ?? 'My Fantasy Team'
  const [paste, setPaste] = useState('')
  const [espnId, setEspnId] = useState('')
  const [espnTeams, setEspnTeams] = useState<EspnImportedTeam[] | null>(null)
  const [espnLoading, setEspnLoading] = useState(false)
  const [espnError, setEspnError] = useState<string | null>(null)
  const [searchQ, setSearchQ] = useState('')
  const [searchHits, setSearchHits] = useState<SearchHit[]>([])
  const [grade, setGrade] = useState<GradeResult | null>(null)
  const [grading, setGrading] = useState(false)
  const [gradeError, setGradeError] = useState<string | null>(null)
  const [actionTab, setActionTab] = useState<ActionKind>('START')
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState<string | null>(null)
  const [addedFollows, setAddedFollows] = useState<Set<number>>(() => new Set())
  const gradeSeq = useRef(0)

  const isTracked = useCallback(
    (id: number) => followedIds.has(id) || addedFollows.has(id),
    [followedIds, addedFollows],
  )

  const persistRoster = useCallback(
    (nextPlayers: RosterEntryIn[], nextPlatform = platform, nextName = teamName) => {
      try {
        const payload: StoredLeague = {
          name: nextName,
          platform: nextPlatform,
          players: nextPlayers,
          savedAt: new Date().toISOString(),
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
        leagueRawCache = null
        window.dispatchEvent(new Event('edge-fantasy-league'))
      } catch {
        // Ignore quota errors
      }
    },
    [platform, teamName],
  )

  const runGrade = useCallback(
    async (entries: RosterEntryIn[], plat: LeaguePlatform) => {
      if (entries.length === 0) return
      const seq = ++gradeSeq.current
      setGrading(true)
      setGradeError(null)
      try {
        const res = await fetch('/api/mlb/fantasy-league', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entries, platform: plat }),
        })
        const json = await res.json()
        if (seq !== gradeSeq.current) return
        if (!res.ok) {
          setGradeError(typeof json.error === 'string' ? json.error : 'Could not grade roster.')
          return
        }
        setGrade(json as GradeResult)
      } catch {
        if (seq === gradeSeq.current) setGradeError('Network error grading the fantasy roster.')
      } finally {
        if (seq === gradeSeq.current) setGrading(false)
      }
    },
    [],
  )

  useEffect(() => {
    if (roster.length === 0) return
    const timer = setTimeout(() => {
      void runGrade(roster, platform)
    }, 350)
    return () => clearTimeout(timer)
  }, [roster, platform, runGrade])

  useEffect(() => {
    const q = searchQ.trim()
    if (q.length < 2) return
    let off = false
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/lab/search?q=${encodeURIComponent(q)}`)
        const json = (await res.json()) as { people?: SearchHit[] }
        if (!off) setSearchHits((json.people ?? []).slice(0, 6))
      } catch {
        if (!off) setSearchHits([])
      }
    }, 220)
    return () => {
      off = true
      clearTimeout(timer)
    }
  }, [searchQ])

  async function importEspnLeague() {
    const id = Number(espnId.replace(/[^\d]/g, ''))
    if (!id) {
      setEspnError('Paste the numeric league ID from your ESPN league URL.')
      return
    }
    setEspnLoading(true)
    setEspnError(null)
    setEspnTeams(null)
    try {
      const res = await fetch(`/api/mlb/fantasy-league/espn?leagueId=${id}`)
      const json = await res.json()
      if (!res.ok) {
        setEspnError(typeof json.error === 'string' ? json.error : 'ESPN import failed.')
        return
      }
      setEspnTeams(json.teams as EspnImportedTeam[])
    } catch {
      setEspnError('Could not connect to ESPN right now.')
    } finally {
      setEspnLoading(false)
    }
  }

  function selectEspnTeam(team: EspnImportedTeam) {
    const label = team.name || 'ESPN Fantasy Team'
    setTeamNameOverride(label)
    persistRoster(
      team.players.map(p => ({ name: p.name, mlbId: p.mlbId, slot: p.slot })),
      'ESPN',
      label,
    )
    setEspnTeams(null)
    setSyncMsg(`Loaded ${team.players.length} players from ${label}. Click "Sync & track roster" to add them to your live Dashboard.`)
  }

  async function applyPaste() {
    if (!paste.trim()) return
    setGrading(true)
    setGradeError(null)
    try {
      const res = await fetch('/api/mlb/fantasy-league', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: paste, platform }),
      })
      const json = await res.json()
      if (!res.ok) {
        setGradeError(typeof json.error === 'string' ? json.error : 'Could not parse that roster paste.')
        return
      }
      const result = json as GradeResult
      setGrade(result)
      const mapped = result.players.map(p => ({ name: p.name, mlbId: p.mlbId, slot: p.slot }))
      persistRoster(mapped, platform, teamName)
      setPaste('')
      setSyncMsg(`Matched ${mapped.length} players. Click "Sync & track roster" to track them across your Dashboard.`)
    } catch {
      setGradeError('Network error reading roster paste.')
    } finally {
      setGrading(false)
    }
  }

  function addSinglePlayer(hit: SearchHit) {
    if (roster.some(r => r.mlbId === hit.id || r.name.toLowerCase() === hit.fullName.toLowerCase())) {
      setSearchQ('')
      setSearchHits([])
      return
    }
    const pos = typeof hit.primaryPosition === 'string' ? hit.primaryPosition : hit.primaryPosition?.abbreviation ?? null
    persistRoster([...roster, { name: hit.fullName, mlbId: hit.id, slot: pos }])
    setSearchQ('')
    setSearchHits([])
  }

  function removeRosterEntry(mlbId: number | null | undefined, name: string) {
    persistRoster(roster.filter(r => (mlbId ? r.mlbId !== mlbId : r.name !== name)))
  }

  async function followOne(mlbId: number, name: string) {
    if (isTracked(mlbId)) return
    const res = await fetch('/api/follow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'player', ref: String(mlbId), name }),
    })
    const json = (await res.json().catch(() => null)) as { ok?: boolean; following?: boolean; error?: string } | null
    if (res.ok && json?.ok && json.following) {
      setAddedFollows(prev => new Set(prev).add(mlbId))
      router.refresh()
    } else if (json?.error === 'limit') {
      setSyncMsg('Free accounts can track up to 10 players. Upgrade to Pro for unlimited fantasy roster tracking.')
    }
  }

  async function syncEntireRosterToDashboard() {
    const candidates = (grade?.players ?? [])
      .map(p => ({ id: p.mlbId, name: p.name }))
      .concat(
        roster
          .filter(r => r.mlbId && !(grade?.players ?? []).some(gp => gp.mlbId === r.mlbId))
          .map(r => ({ id: r.mlbId!, name: r.name })),
      )

    if (candidates.length === 0) {
      setSyncMsg('Import or add players first before syncing to your Dashboard.')
      return
    }

    setSyncing(true)
    setSyncMsg(null)
    let added = 0
    let hitLimit = false
    const newlyAdded = new Set(addedFollows)

    try {
      for (const p of candidates) {
        if (followedIds.has(p.id) || newlyAdded.has(p.id)) continue
        const res = await fetch('/api/follow', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'player', ref: String(p.id), name: p.name }),
        })
        const json = (await res.json().catch(() => null)) as { ok?: boolean; following?: boolean; error?: string } | null
        if (res.ok && json?.ok && json.following) {
          newlyAdded.add(p.id)
          added += 1
        } else if (json?.error === 'limit') {
          hitLimit = true
          break
        }
      }
      setAddedFollows(newlyAdded)
      const allIds = candidates.map(c => c.id)
      onSaveFantasyPortfolio(teamName.trim() || 'Fantasy Team', allIds)
      setSyncMsg(
        hitLimit
          ? `Tracked ${added} new players before reaching the Free 10-player cap. Saved "${teamName}" list.`
          : added > 0
            ? `Tracked ${added} new players and saved "${teamName}" to your Dashboard portfolio switcher.`
            : `All ${allIds.length} roster players are tracked and saved under "${teamName}".`,
      )
      router.refresh()
    } finally {
      setSyncing(false)
    }
  }

  const gradedPlayers = roster.length > 0 ? (grade?.players ?? []) : []
  const untrackedCount = gradedPlayers.filter(p => !isTracked(p.mlbId)).length
  const actions = roster.length > 0 ? (grade?.actions[actionTab] ?? []) : []

  return (
    <section id="fantasy-import" className="mn-card" aria-label="Fantasy team import and sync">
      <div className="mn-card-head">
        <div>
          <p className="mn-kick blu">Fantasy team import &amp; sync</p>
          <h2>Connect your fantasy roster to live tracking</h2>
          <p className="mn-subtext">
            Import a public ESPN league team, paste any Yahoo, Sleeper, Fantrax, or CSV roster, grade weekly expected points, and track every player for velocity, shape, IL, and call-up alerts.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div className="mn-seg" role="group" aria-label="Scoring platform">
            {PLATFORMS.map(p => (
              <button
                key={p}
                type="button"
                aria-pressed={platform === p}
                onClick={() => {
                  persistRoster(roster, p, teamName)
                }}
              >
                {p}
              </button>
            ))}
          </div>
          <Link href="/fantasy/league" className="mn-btn" style={{ minHeight: 40, fontSize: 12.5 }}>
            Full League Desk →
          </Link>
        </div>
      </div>

      {/* 3-Way Import Dock */}
      <div className="mn-fant-import" style={{ marginBottom: 16 }}>
        {/* 1. ESPN League ID */}
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: C.soft, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.orangeText }}>
            1. Import ESPN League
          </div>
          <input
            type="text"
            value={espnId}
            onChange={e => setEspnId(e.target.value)}
            placeholder="ESPN League ID (e.g. 12345678)"
            aria-label="ESPN League ID"
            style={{ minHeight: 42, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: '#FFFFFF', fontSize: 13, fontFamily: 'inherit' }}
          />
          <button type="button" onClick={importEspnLeague} disabled={espnLoading || !espnId.trim()} className="mn-btn" style={{ minHeight: 40, justifyContent: 'center' }}>
            {espnLoading ? 'Fetching ESPN teams...' : 'Load ESPN teams'}
          </button>
          {espnError && <div style={{ fontSize: 12, color: C.orangeText, fontWeight: 600 }}>{espnError}</div>}
          {espnTeams && espnTeams.length > 0 && (
            <div style={{ display: 'grid', gap: 4, maxHeight: 150, overflowY: 'auto', marginTop: 4 }}>
              {espnTeams.map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectEspnTeam(t)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '7px 10px',
                    borderRadius: 6,
                    border: `1px solid ${C.lineStrong}`,
                    background: '#FFFFFF',
                    cursor: 'pointer',
                    font: 'inherit',
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: C.ink,
                  }}
                >
                  <span>{t.name}</span>
                  <span style={{ color: C.mute, fontWeight: 600 }}>{t.players.length} pl</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 2. Paste Roster / CSV */}
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: C.soft, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.blueText }}>
            2. Paste Yahoo / Sleeper / CSV Roster
          </div>
          <textarea
            value={paste}
            onChange={e => setPaste(e.target.value)}
            placeholder={'Aaron Judge\nZack Wheeler\nJacob Misiorowski\n...'}
            aria-label="Paste fantasy roster names"
            style={{ minHeight: 82, padding: 10, borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: '#FFFFFF', fontSize: 12.5, fontFamily: 'inherit', resize: 'vertical' }}
          />
          <button type="button" onClick={applyPaste} disabled={grading || !paste.trim()} className="mn-btn pri" style={{ minHeight: 40, justifyContent: 'center' }}>
            {grading ? 'Matching players...' : 'Import & grade roster'}
          </button>
        </div>

        {/* 3. Quick Search & Add */}
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: C.soft, display: 'flex', flexDirection: 'column', gap: 8, position: 'relative' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.ink }}>
            3. Add Individual Player or Stash
          </div>
          <input
            type="text"
            value={teamName}
            onChange={e => setTeamNameOverride(e.target.value)}
            placeholder="Team name (e.g. Dynasty Squad)"
            aria-label="Fantasy team name"
            style={{ minHeight: 40, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: '#FFFFFF', fontSize: 13, fontWeight: 700, fontFamily: 'inherit' }}
          />
          <div style={{ position: 'relative' }}>
            <input
              type="search"
              value={searchQ}
              onChange={e => {
                const v = e.target.value
                setSearchQ(v)
                if (v.trim().length < 2) setSearchHits([])
              }}
              placeholder="Search MLB or MiLB player to add..."
              aria-label="Search player to add to fantasy roster"
              style={{ width: '100%', minHeight: 42, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: '#FFFFFF', fontSize: 13, fontFamily: 'inherit' }}
            />
            {searchHits.length > 0 && (
              <div className="mn-qtrack-dd">
                {searchHits.map(h => (
                  <button
                    key={h.id}
                    type="button"
                    className="mn-qtrack-row"
                    style={{ width: '100%', background: '#FFFFFF', border: 0, cursor: 'pointer', textAlign: 'left', font: 'inherit' }}
                    onClick={() => addSinglePlayer(h)}
                  >
                    <span>
                      <b>{h.fullName}</b>{' '}
                      <span style={{ color: C.mute, fontSize: 12 }}>
                        {typeof h.primaryPosition === 'string' ? h.primaryPosition : h.primaryPosition?.abbreviation ?? ''}
                      </span>
                    </span>
                    <span style={{ color: C.orangeText, fontWeight: 800, fontSize: 12 }}>+ Add</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {gradeError && (
        <div style={{ padding: '10px 14px', borderRadius: 8, border: `1px solid ${C.orangeBorder}`, background: C.orangeTint, color: C.ink, fontSize: 13, fontWeight: 700, marginBottom: 12 }}>
          {gradeError}
        </div>
      )}
      {syncMsg && (
        <div role="status" style={{ padding: '10px 14px', borderRadius: 8, border: `1px solid color-mix(in srgb, #2B6CB0 28%, #FFFFFF)`, background: 'color-mix(in srgb, #2B6CB0 7%, #FFFFFF)', color: C.ink, fontSize: 13, fontWeight: 700, marginBottom: 12 }}>
          {syncMsg}
        </div>
      )}

      {/* Sync Bar & Grade Strip */}
      {roster.length > 0 && (
        <div style={{ display: 'grid', gap: 14 }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '12px 14px',
              borderRadius: 8,
              border: `1px solid ${C.lineStrong}`,
              background: 'linear-gradient(96deg, color-mix(in srgb, #E8622C 5%, #FFFFFF) 0%, #FFFFFF 55%, color-mix(in srgb, #2B6CB0 6%, #FFFFFF) 100%)',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
              {grade?.grade && (
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.mute }}>Team Grade</div>
                  <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1, color: C.orangeText }}>{grade.grade.letter}</div>
                </div>
              )}
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.mute }}>Roster</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: C.ink }}>
                  {teamName} · {roster.length} players
                </div>
              </div>
              {grade?.grade && (
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.mute }}>Week Expected ({platform})</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: C.blueText }}>{grade.grade.weekPoints.toFixed(1)} pts</div>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                disabled={syncing || grading}
                onClick={syncEntireRosterToDashboard}
                className="mn-btn pri"
              >
                {syncing
                  ? 'Syncing to Dashboard...'
                  : untrackedCount > 0
                    ? `Sync & track ${untrackedCount} new players`
                    : 'Save fantasy list to Dashboard'}
              </button>
              <button
                type="button"
                onClick={() => {
                  persistRoster([])
                  setGrade(null)
                  setSyncMsg(null)
                }}
                className="mn-btn"
                style={{ color: C.mute }}
              >
                Clear
              </button>
            </div>
          </div>

          {/* Start / Sit / Trade / Buy Low Actions */}
          {grade && (
            <div style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
                <div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink }}>Weekly roster cues ({grade.weekStart} to {grade.weekEnd})</div>
                <div className="mn-seg" role="group" aria-label="Fantasy action tab">
                  {ACTION_TABS.map(t => (
                    <button key={t.key} type="button" aria-pressed={actionTab === t.key} onClick={() => setActionTab(t.key)}>
                      {t.label} ({grade.actions[t.key]?.length ?? 0})
                    </button>
                  ))}
                </div>
              </div>

              {actions.length === 0 ? (
                <p className="mn-subtext">No {actionTab.toLowerCase().replace('_', ' ')} flags for this roster this week.</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
                  {actions.slice(0, 6).map((a, idx) => (
                    <div key={`${a.name}-${idx}`} style={{ padding: '10px 12px', borderRadius: 6, border: `1px solid ${C.line}`, background: C.soft }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                        <b style={{ fontSize: 13.5, color: C.ink }}>{a.name}</b>
                        {a.weekPoints != null && <span style={{ fontSize: 12, fontWeight: 800, color: C.blueText }}>{a.weekPoints.toFixed(1)} pts</span>}
                      </div>
                      <div style={{ fontSize: 12, color: C.body, marginTop: 3 }}>{a.reason}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Graded Roster Table */}
          {gradedPlayers.length > 0 && (
            <div className="mn-tw">
              <table className="mn-tbl">
                <thead>
                  <tr>
                    <th>Player</th>
                    <th style={{ textAlign: 'left' }}>Club &amp; Pos</th>
                    <th>Own%</th>
                    <th>Week Games</th>
                    <th>Week Pts</th>
                    <th style={{ textAlign: 'left' }}>Cue</th>
                    <th style={{ textAlign: 'right' }}>Tracking</th>
                  </tr>
                </thead>
                <tbody>
                  {gradedPlayers.map(p => {
                    const club = clubById(p.teamId, p.teamAbbr)
                    const tracked = isTracked(p.mlbId)
                    const hrefLab = labPath(p.role === 'pitcher' ? 'pitching' : 'batting', p.mlbId, p.name)
                    return (
                      <tr key={p.mlbId}>
                        <td>
                          <Link href={hrefLab} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none', color: C.ink }}>
                            <Headshot id={p.mlbId} name={p.name} size={30} />
                            <b>{p.name}</b>
                          </Link>
                        </td>
                        <td style={{ textAlign: 'left' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {club && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={teamLogoUrl(club.id)} alt="" width={16} height={16} style={{ objectFit: 'contain' }} />
                            )}
                            <b>{p.teamAbbr ?? club?.abbrev ?? 'FA'}</b>
                            <span style={{ color: C.mute }}>{p.mlbPos}</span>
                          </span>
                        </td>
                        <td>{p.ownership != null ? `${Math.round(p.ownership)}%` : '-'}</td>
                        <td>{p.role === 'pitcher' ? `${p.confirmedStartsWeek} GS` : `${p.weekGames} G`}</td>
                        <td style={{ fontWeight: 800, color: C.ink }}>{p.weekPoints != null ? p.weekPoints.toFixed(1) : '-'}</td>
                        <td style={{ textAlign: 'left', color: p.action === 'START' ? C.goodText : p.action === 'SIT' ? C.orangeText : C.body, fontWeight: 700 }}>
                          {p.action ? p.action.replace('_', ' ') : 'Hold'}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                            {tracked ? (
                              <span style={{ fontSize: 12, fontWeight: 800, color: C.goodText }}>Tracked</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => followOne(p.mlbId, p.name)}
                                style={{ background: 'none', border: 0, color: C.orangeText, fontWeight: 800, fontSize: 12.5, cursor: 'pointer', minHeight: 34 }}
                              >
                                + Track
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeRosterEntry(p.mlbId, p.name)}
                              style={{ background: 'none', border: 0, color: C.mute, fontSize: 12, cursor: 'pointer', minHeight: 34 }}
                            >
                              Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
