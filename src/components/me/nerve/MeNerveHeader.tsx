'use client'

// src/components/me/nerve/MeNerveHeader.tsx
//
// Full-width Apple-white Command Header for My x9Lab Dashboard:
//   - 2px club/orange top border + subtle dual orange/blue ambient header wash
//   - Live "+ Track any MLB or MiLB player" quick search (calls POST /api/follow + refreshes)
//   - Paired warm-orange (Tracking & alerts) and cool-blue (Fantasy & form) KPI strip
//   - Direct action triggers for Fantasy Import, New Alert Rule, and Follow management
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Headshot } from '@/components/home/Logo'
import { C, SANS } from '@/components/team/ui'
import { teamLogoUrl } from '@/lib/mlb'

export type NerveHeaderKpi = {
  key: string
  group: 0 | 1
  label: string
  value: string
  sub: string
  tone?: 'orange' | 'good' | 'blue' | 'ink'
  what: string
}

type SearchHit = {
  id: number
  fullName: string
  primaryPosition?: { abbreviation?: string } | string
  currentTeam?: { name?: string }
}

export default function MeNerveHeader({
  name,
  initials,
  isPro,
  statsSeason,
  inSeason,
  primaryClub,
  followSummary,
  nextLine,
  pickHref,
  kpis,
  followedIds,
  onOpenAlerts,
  onOpenFantasy,
  onOpenRoster,
}: {
  name: string
  initials: string
  isPro: boolean
  statsSeason: number
  inSeason: boolean
  primaryClub: { id: number; slug: string; name: string; primary_color: string } | null
  followSummary: string
  nextLine: string | null
  pickHref: string | null
  kpis: NerveHeaderKpi[]
  followedIds?: Set<number>
  onOpenAlerts?: () => void
  onOpenFantasy?: () => void
  onOpenRoster?: () => void
}) {
  const router = useRouter()
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SearchHit[]>([])
  const [searching, setSearching] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [followOverrides, setFollowOverrides] = useState<Record<number, boolean>>({})
  const [trackNote, setTrackNote] = useState<string | null>(null)
  const boxRef = useRef<HTMLDivElement>(null)

  const isTracked = (id: number) => (id in followOverrides ? followOverrides[id] : (followedIds?.has(id) ?? false))

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) return
    let off = false
    const timer = setTimeout(() => {
      setSearching(true)
      fetch(`/api/lab/search?q=${encodeURIComponent(q)}`)
        .then(r => r.json())
        .then((j: { people?: SearchHit[] }) => {
          if (!off) setHits((j.people ?? []).slice(0, 6))
        })
        .catch(() => {
          if (!off) setHits([])
        })
        .finally(() => {
          if (!off) setSearching(false)
        })
    }, 200)
    return () => {
      off = true
      clearTimeout(timer)
    }
  }, [query])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setHits([])
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  async function toggleTrack(hit: SearchHit) {
    setBusyId(hit.id)
    setTrackNote(null)
    try {
      const res = await fetch('/api/follow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'player', ref: String(hit.id), name: hit.fullName }),
      })
      const json = (await res.json().catch(() => null)) as { ok?: boolean; following?: boolean; error?: string } | null
      if (res.ok && json?.ok) {
        setFollowOverrides(prev => ({ ...prev, [hit.id]: Boolean(json.following) }))
        setTrackNote(json.following ? `Tracking ${hit.fullName} on your Dashboard.` : `Removed ${hit.fullName}.`)
        router.refresh()
      } else if (json?.error === 'limit') {
        setTrackNote('Free accounts can track up to 10 players. Upgrade to Pro for unlimited tracking.')
      }
    } finally {
      setBusyId(null)
    }
  }

  const picked = kpis.find(k => k.key === openKey) ?? null

  const toneColor = (tone?: NerveHeaderKpi['tone']) => {
    if (tone === 'orange') return C.orangeText
    if (tone === 'good') return C.goodText
    if (tone === 'blue') return C.blueText
    return C.ink
  }

  return (
    <header className="mn-ph">
      <div
        className="mn-stage"
        style={primaryClub ? ({ ['--club' as string]: primaryClub.primary_color } as React.CSSProperties) : undefined}
      >
        <div className="mn-stage-bg">
          {primaryClub && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={`/images/ballparks/${primaryClub.slug}.jpg`}
              alt=""
              aria-hidden="true"
              fetchPriority="low"
              className="mn-park"
            />
          )}
          <div className="mn-wash" />
        </div>

        <div className="mn-top">
          <div className="mn-who">
            <div className="mn-mark" aria-hidden="true">
              {initials || 'x9'}
            </div>
            <div style={{ minWidth: 0 }}>
              <h1>My x9Lab</h1>
              <div className="mn-sub">
                <strong style={{ color: C.ink }}>{name}</strong>
                <span>·</span>
                <span>{isPro ? 'Founding Pro' : 'Free account'}</span>
                {primaryClub && (
                  <>
                    <span>·</span>
                    <Link href={`/mlb/teams/${primaryClub.slug}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={teamLogoUrl(primaryClub.id)} alt="" />
                      {primaryClub.name}
                    </Link>
                  </>
                )}
                <span>·</span>
                <span>{followSummary}</span>
                <span>·</span>
                <span>{inSeason ? `${statsSeason} live` : `${statsSeason} stats`}</span>
                {nextLine && (
                  <>
                    <span>·</span>
                    <span>{nextLine}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Live Quick Track Player Search */}
          <div className="mn-qtrack" ref={boxRef}>
            <div className="mn-qtrack-box">
              <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke={C.mute} strokeWidth="1.8" aria-hidden="true" style={{ flexShrink: 0 }}>
                <circle cx="8" cy="8" r="5.5" />
                <path d="M12.2 12.2L16 16" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={e => {
                  const v = e.target.value
                  setQuery(v)
                  if (v.trim().length < 2) {
                    setHits([])
                    setSearching(false)
                  }
                }}
                placeholder="Track any MLB or MiLB player..."
                aria-label="Search and track any MLB or MiLB player"
                className="mn-qtrack-in"
              />
              {searching && <span style={{ fontSize: 11.5, color: C.mute, fontWeight: 600 }}>...</span>}
            </div>

            {trackNote && (
              <div role="status" style={{ fontSize: 11.5, color: C.orangeText, fontWeight: 700, marginTop: 4 }}>
                {trackNote}
              </div>
            )}

            {hits.length > 0 && (
              <div className="mn-qtrack-dd" role="listbox" aria-label="Player search results">
                {hits.map(h => {
                  const on = isTracked(h.id)
                  const pos = typeof h.primaryPosition === 'string' ? h.primaryPosition : h.primaryPosition?.abbreviation ?? ''
                  return (
                    <div key={h.id} className="mn-qtrack-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <Headshot id={h.id} name={h.fullName} size={32} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {h.fullName}
                          </div>
                          <div style={{ fontSize: 11.5, color: C.mute }}>
                            {[pos, h.currentTeam?.name].filter(Boolean).join(' · ') || 'MLB / MiLB'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === h.id}
                        onClick={() => toggleTrack(h)}
                        className={on ? 'mn-btn' : 'mn-btn pri'}
                        style={{ minHeight: 36, padding: '0 12px', fontSize: 12 }}
                      >
                        {busyId === h.id ? '...' : on ? 'Tracked' : '+ Track'}
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {kpis.length > 0 && (
          <div className="mn-strip">
            {([0, 1] as const).map(g => (
              <div key={g} className={`g g${g}`}>
                <div className="gh">{g === 0 ? 'Tracking & alerts' : 'Fantasy & signals'}</div>
                <div className="cells">
                  {kpis
                    .filter(k => k.group === g)
                    .map(k => (
                      <button
                        key={k.key}
                        type="button"
                        aria-expanded={openKey === k.key}
                        onClick={() => setOpenKey(openKey === k.key ? null : k.key)}
                      >
                        <span className="l">{k.label}</span>
                        <span className="v" style={{ color: toneColor(k.tone) }}>
                          {k.value}
                        </span>
                        <span className="m">{k.sub}</span>
                      </button>
                    ))}
                </div>
              </div>
            ))}
            <p className="def" aria-live="polite">
              {picked ? (
                <>
                  <b style={{ color: C.ink }}>{picked.label}:</b> {picked.what}
                </>
              ) : (
                'Tap any number for its definition, sample threshold, and source.'
              )}
            </p>
          </div>
        )}
      </div>

      <div className="mn-row">
        <div style={{ fontSize: 12, fontWeight: 700, color: C.mute, fontFamily: SANS }}>
          Player tracking, appearance diffs, MiLB call-ups, injuries &amp; fantasy sync
        </div>
        <div className="mn-acts">
          {onOpenFantasy && (
            <button type="button" onClick={onOpenFantasy} className="mn-btn pri">
              Import fantasy team
            </button>
          )}
          {onOpenAlerts ? (
            <button type="button" onClick={onOpenAlerts} className="mn-btn blu">
              Alerts &amp; rules
            </button>
          ) : (
            <Link href="/me/rules" className="mn-btn blu">
              Watch rules
            </Link>
          )}
          {onOpenRoster && (
            <button type="button" onClick={onOpenRoster} className="mn-btn">
              Tracked board
            </button>
          )}
          {pickHref && (
            <Link href={pickHref} className="mn-btn">
              Manage follows
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
