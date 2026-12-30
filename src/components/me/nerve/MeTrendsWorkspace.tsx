'use client'

// src/components/me/nerve/MeTrendsWorkspace.tsx
//
// Upgraded Player Trends Deep Lab (/me/trends):
// - Searchable player selector bar (scales cleanly for 30+ follows)
// - Full TrendExplorer (results split-baseline scrub, pitch-shape small multiples, fantasy curve)
// - Monthly Pitch Shape breakdown table for pitchers
// - Quick "Save observation to Analysis Notebook" drawer that quotes this player's live Trends view
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import TrendExplorer from '@/components/me/v2/TrendExplorer'
import { C, SANS } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { labPath, playerPath } from '@/lib/player-slug'
import { createAnalysisNote } from '@/lib/me-notes-api.server-fetch-allowed'
import type { TrendData } from '@/lib/follows/trend-data'

const LEVEL_NAME: Record<string, string> = {
  MLB: 'MLB',
  AAA: 'Triple-A',
  AA: 'Double-A',
  'A+': 'High-A',
  A: 'Single-A',
}

const MONTHS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export default function MeTrendsWorkspace({
  follows,
  picked,
  data,
  statsSeason,
  isPro,
}: {
  follows: { player_id: number; player_name: string }[]
  picked: { player_id: number; player_name: string } | null
  data: TrendData | null
  statsSeason: number
  isPro: boolean
}) {
  const [filter, setFilter] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const [noteTitle, setNoteTitle] = useState('')
  const [noteBody, setNoteBody] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)

  const filteredFollows = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return follows
    return follows.filter(f => f.player_name.toLowerCase().includes(q))
  }, [follows, filter])

  const saveQuickNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!picked || (!noteTitle.trim() && !noteBody.trim())) return
    setSaving(true)
    setSavedMsg(null)
    const labHref = data?.isPitcher
      ? `${labPath('pitching', picked.player_id, picked.player_name)}/trends`
      : labPath('batting', picked.player_id, picked.player_name)
    const res = await createAnalysisNote({
      title: noteTitle.trim() || `${picked.player_name} trend check`,
      body: noteBody.trim(),
      playerName: picked.player_name,
      playerId: picked.player_id,
      quotes: [
        {
          kind: 'x9lab',
          label: `${picked.player_name} · Player trends (${statsSeason})`,
          sub: 'My x9Lab · Rolling trajectory and pitch shape',
          href: `/me/trends?p=${picked.player_id}`,
          playerId: picked.player_id,
        },
        {
          kind: 'x9lab',
          label: `${picked.player_name} · ${data?.isPitcher ? 'Pitching Lab' : 'Batting Lab'}`,
          sub: 'x9Lab · Deep player sheet',
          href: labHref,
          playerId: picked.player_id,
        },
      ],
    })
    if (res.note) {
      setNoteTitle('')
      setNoteBody('')
      setSavedMsg('Saved to your Analysis Notebook.')
    } else {
      setSavedMsg(res.error ?? 'Could not save right now.')
    }
    setSaving(false)
  }

  if (follows.length === 0) {
    return (
      <section className="mn-card" aria-label="No followed players">
        <p className="mn-kick">Player selector</p>
        <h2>Follow a player to open trend curves</h2>
        <p className="mn-subtext" style={{ marginTop: 6 }}>
          Once you follow any MLB or minor league player, their game-by-game rolling trajectories and monthly pitch-shape tracking appear here.
        </p>
        <div style={{ marginTop: 14 }}>
          <Link href="/mlb/stats" className="mn-btn pri">
            Browse MLB leaderboards
          </Link>
        </div>
      </section>
    )
  }

  return (
    <>
      {/* Followed Player Switcher Card */}
      <section className="mn-card" aria-label="Choose a followed player">
        <div className="mn-card-head" style={{ marginBottom: 10 }}>
          <div>
            <p className="mn-kick">Followed roster ({follows.length})</p>
            <h2>Choose a player to inspect</h2>
          </div>
          {follows.length > 8 && (
            <input
              type="search"
              value={filter}
              onChange={e => setFilter(e.target.value)}
              placeholder="Search followed players…"
              aria-label="Search followed players"
              style={{
                minHeight: 40,
                padding: '0 10px',
                borderRadius: 6,
                border: `1px solid ${C.lineStrong}`,
                background: C.cream,
                color: C.ink,
                fontFamily: SANS,
                fontSize: 13,
                width: 220,
              }}
            />
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {filteredFollows.map(f => {
            const on = picked?.player_id === f.player_id
            return (
              <Link
                key={f.player_id}
                href={`/me/trends?p=${f.player_id}`}
                aria-current={on ? 'page' : undefined}
                style={{
                  minHeight: 42,
                  padding: '0 12px',
                  borderRadius: 6,
                  border: `1px solid ${on ? C.orangeBorder : C.lineStrong}`,
                  background: on ? C.orangeTint : C.card,
                  color: on ? C.orangeText : C.ink,
                  fontSize: 13,
                  fontWeight: on ? 800 : 700,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <Headshot id={f.player_id} name={f.player_name} size={24} />
                <span>{f.player_name}</span>
              </Link>
            )
          })}
        </div>
      </section>

      {!isPro ? (
        <section className="mn-card" aria-label="Trend explorer Pro">
          <p className="mn-kick">Founding Pro</p>
          <h2>Trend Explorer unlocks rolling curves and monthly pitch shape</h2>
          <ul style={{ margin: '12px 0 16px', paddingLeft: 18, fontSize: 13.5, lineHeight: 1.75, color: C.body }}>
            <li>Rolling 5, 10, and 20-game rates compared against each player&apos;s full-season baseline</li>
            <li>Monthly pitch-shape progression: velocity, induced vertical break, horizontal break, and extension</li>
            <li>Per-game fantasy output with moving average and sample size on every point</li>
            <li>One-click quote into your My x9Lab Analysis Notebook</li>
          </ul>
          <Link href="/pricing" className="mn-btn pri">
            Unlock with Founding Pro
          </Link>
        </section>
      ) : !data || !picked ? (
        <section className="mn-card">
          <h2>No {statsSeason} game log on file yet</h2>
          <p className="mn-subtext" style={{ marginTop: 6 }}>
            {picked?.player_name ?? 'This player'} does not have a logged {statsSeason} appearance across MLB or MiLB yet.
          </p>
        </section>
      ) : (
        <>
          {/* Main Trend Explorer Card */}
          <section className="mn-card" aria-label={`${data.name} trends`}>
            <div className="mn-card-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <Headshot id={data.id} name={data.name} size={52} />
                <div>
                  <h2 style={{ fontSize: 22 }}>{data.name}</h2>
                  <p className="mn-subtext">
                    {data.isPitcher ? 'Pitcher' : 'Hitter'} · {LEVEL_NAME[data.level] ?? data.level} · {data.games.length} games in {data.season}
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <Link href={playerPath(data.id, data.name)} className="mn-btn">
                  Player sheet
                </Link>
                <Link
                  href={data.isPitcher ? `${labPath('pitching', data.id, data.name)}/trends` : labPath('batting', data.id, data.name)}
                  className="mn-btn"
                >
                  {data.isPitcher ? 'Pitching Lab' : 'Batting Lab'}
                </Link>
                <button
                  type="button"
                  className="mn-btn pri"
                  onClick={() => {
                    setNoteOpen(v => !v)
                    setSavedMsg(null)
                  }}
                >
                  {noteOpen ? 'Close memo' : 'Quote to notebook'}
                </button>
              </div>
            </div>

            {noteOpen && (
              <form
                onSubmit={saveQuickNote}
                style={{
                  marginBottom: 18,
                  padding: 14,
                  borderRadius: 6,
                  border: `1px solid ${C.orangeBorder}`,
                  background: C.cream,
                  display: 'grid',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.orangeText }}>
                  Quick note for {data.name} (auto-quotes this Trends view)
                </div>
                <input
                  type="text"
                  value={noteTitle}
                  onChange={e => setNoteTitle(e.target.value)}
                  placeholder={`Headline, e.g. ${data.name} rolling window shift`}
                  style={{ minHeight: 40, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: C.card, fontFamily: SANS, fontSize: 13.5, fontWeight: 700 }}
                />
                <textarea
                  rows={3}
                  value={noteBody}
                  onChange={e => setNoteBody(e.target.value)}
                  placeholder="Record what changed, the sample behind it, and what to watch next…"
                  style={{ padding: 10, borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: C.card, fontFamily: SANS, fontSize: 13 }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 12, color: savedMsg?.includes('Saved') ? C.goodText : C.mute }}>
                    {savedMsg ?? 'Saves directly to your My x9Lab Analysis Notebook.'}
                  </span>
                  <button type="submit" disabled={saving} className="mn-btn pri">
                    {saving ? 'Saving…' : 'Save memo'}
                  </button>
                </div>
              </form>
            )}

            <TrendExplorer games={data.games} isPitcher={data.isPitcher} shape={data.shape} />
          </section>

          {/* Monthly Pitch Shape Ledger (Pitchers with tracked months) */}
          {data.isPitcher && data.shape.length > 0 && (
            <section className="mn-card" aria-label="Monthly pitch shape ledger">
              <div className="mn-card-head">
                <div>
                  <p className="mn-kick">Monthly pitch shape ledger</p>
                  <h2>Tracked movement and velocity by month</h2>
                </div>
                <Link href={`${labPath('pitching', data.id, data.name)}/shape`} className="mn-link" style={{ minHeight: 36 }}>
                  Open Pitch Shape Lab →
                </Link>
              </div>
              <div className="mn-tw">
                <table className="mn-tbl">
                  <thead>
                    <tr>
                      <th>Pitch</th>
                      <th style={{ textAlign: 'left' }}>Month</th>
                      <th>Pitches</th>
                      <th>Velo</th>
                      <th>IVB</th>
                      <th>HB</th>
                      <th>Rel Z</th>
                      <th>Extension</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.shape.map((row, idx) => (
                      <tr key={`${row.pitchType}-${row.month}-${idx}`}>
                        <td>
                          <span
                            style={{
                              display: 'inline-block',
                              width: 10,
                              height: 10,
                              borderRadius: 3,
                              background: pitchColor(row.pitchType),
                              marginRight: 8,
                              verticalAlign: '-1px',
                            }}
                          />
                          <b style={{ color: C.ink }}>{pitchLabel(row.pitchType)}</b>
                        </td>
                        <td style={{ textAlign: 'left', color: C.body }}>{MONTHS[row.month] ?? row.month}</td>
                        <td style={{ color: C.mute }}>{row.n}</td>
                        <td style={{ fontWeight: 800 }}>{row.velo.toFixed(1)}</td>
                        <td>{row.ivb.toFixed(1)}&quot;</td>
                        <td>{row.hb.toFixed(1)}&quot;</td>
                        <td>{row.relZ.toFixed(2)} ft</td>
                        <td>{row.ext != null ? `${row.ext.toFixed(2)} ft` : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mn-src">
                Filtered to pitch-month samples of 50+ pitches from Cloud SQL pitch_shape_monthly.
              </p>
            </section>
          )}
        </>
      )}
    </>
  )
}
