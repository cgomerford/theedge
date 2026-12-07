// src/components/team/RosterSection.tsx
//
// Condensed Roster tab matching Season / Identity / Pitching / Offense /
// Defense / Contracts:
//   1. Condensed Roster Explained summary + Pro Export card + Inline 4-KPI strip
//   2. Compact 4-tab RosterVisualLab (L/R Balance · Age & Origin · Control & Options · 40-Man Directory)
//   3. Injured list + Latest moves (2-col grid)
//   4. RosterPro + Minor-league affiliates pipeline

import { Headshot } from '@/components/home/Logo'
import { playerPath } from '@/lib/player-slug'
import { findMilbTeamById, milbTeamPath } from '@/lib/milb-teams'
import type { Team } from '@/lib/teams'
import type { TeamComposition } from '@/lib/team-composition'
import type { TeamTransaction } from '@/lib/team-transactions'
import type { AffiliateStandout, MinorLeader } from '@/lib/team-minors'
import type { ContractYear } from '@/lib/front-office/team'
import { Card, Empty, C, SANS, DISPLAY } from './ui'
import RosterVisualLab from './RosterVisualLab'
import TeamXExportCard from './TeamXExportCard'
import { RosterPro } from './ProModules'
import { AffiliateLogo } from './TeamSaasIslands'
import type { TeamProfile } from '@/lib/team-profile'
import Link from 'next/link'

const short = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

function txBadgeStyle(cat: TeamTransaction['category']): { bg: string; fg: string; label: string } {
  if (cat === 'IL') return { bg: C.badTint, fg: C.badText, label: 'IL' }
  if (cat === 'CALLUP' || cat === 'ACTIVATION' || cat === 'SIGNING') {
    return { bg: C.goodTint, fg: C.goodText, label: cat === 'CALLUP' ? 'Call-up' : cat === 'ACTIVATION' ? 'Active' : 'Signed' }
  }
  if (cat === 'TRADE') return { bg: C.orangeTint, fg: C.orangeText, label: 'Trade' }
  if (cat === 'OPTION') return { bg: C.sand, fg: C.body, label: 'Option' }
  return { bg: C.sand, fg: C.body, label: cat }
}

function MinorList({ title, rows }: { title: string; rows: MinorLeader[] }) {
  if (rows.length === 0) return null
  return (
    <div
      style={{
        background: C.cream,
        border: `1px solid ${C.line}`,
        borderRadius: 8,
        padding: '10px 12px',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
        {title}
      </div>
      <div style={{ display: 'grid', gap: 4 }}>
        {rows.map((r, i) => (
          <div key={r.personId} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5, alignItems: 'baseline' }}>
            <span style={{ color: C.ink, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <span style={{ color: C.mute, fontWeight: 700 }}>{i + 1}.</span> {r.name}
              {r.age ? <span style={{ color: C.mute, fontWeight: 600 }}> ({r.age})</span> : ''}
            </span>
            <b style={{ color: C.orangeText, flexShrink: 0 }}>{r.value}</b>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function RosterSection({
  team,
  profile,
  isPro,
  composition,
  ilList,
  moves,
  minors,
  contracts = [],
  season = new Date().getFullYear(),
}: {
  team: Team
  profile: TeamProfile
  isPro: boolean
  composition: TeamComposition | null
  ilList: TeamTransaction[]
  moves: TeamTransaction[]
  minors: AffiliateStandout[]
  contracts?: ContractYear[]
  season?: number
}) {
  const hHand = composition?.handedness.hitters ?? { L: 0, R: 0, S: 0, total: 0 }
  const pHand = composition?.handedness.pitchers ?? { L: 0, R: 0, total: 0 }

  // Multi-year & option counts across 40-man contracts
  const byPlayer = new Map<number, ContractYear[]>()
  for (const c of contracts) {
    const arr = byPlayer.get(c.playerId) ?? []
    arr.push(c)
    byPlayer.set(c.playerId, arr)
  }
  let multiYearCount = 0
  let optionCount = 0
  for (const yrs of byPlayer.values()) {
    if (yrs.filter(y => y.guaranteed).length >= 2) multiYearCount += 1
    if (yrs.some(y => !y.guaranteed && y.option)) optionCount += 1
  }

  const avgAgeStr = composition?.avgAge != null ? composition.avgAge.toFixed(1) : '—'
  const hittersMix = `${hHand.R}R · ${hHand.L}L${hHand.S > 0 ? ` · ${hHand.S}S` : ''}`
  const pitchersMix = `${pHand.R}R · ${pHand.L}L`
  const intlStr = composition?.intlPct != null ? `${composition.intlPct}%` : '—'

  return (
    <section
      id="roster"
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: 18,
        minWidth: 0,
        maxWidth: '100%',
        boxSizing: 'border-box',
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <style>{`
        .tp-ros-kpis {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }
        @media (max-width: 720px) {
          .tp-ros-kpis {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Band 1: Condensed Roster Explained Summary + Export Card + Inline 4-KPI Strip */}
      <Card style={{ padding: '18px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px 14px' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
              Roster construction · 40-man, control &amp; pipeline
            </div>
            <h2 style={{ margin: '2px 0 0', fontFamily: DISPLAY, fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em', color: C.ink }}>
              How the {team.short} 40-man roster is built
            </h2>
          </div>

          <TeamXExportCard
            buttonLabel="Export card"
            payload={{
              kind: 'roster',
              teamId: team.id,
              teamName: team.name,
              teamShort: team.short,
              abbrev: team.abbrev,
              season,
              rosterSize: composition?.rosterSize ?? 0,
              avgAge: avgAgeStr,
              hittersMix,
              pitchersMix,
              intlPct: intlStr,
              multiYearCount,
              optionCount,
              topCountries: (composition?.nationality ?? []).map(n => ({ label: n.label, count: n.count })),
              ageGroups: (composition?.ageGroups ?? []).map(a => ({ label: a.label, count: a.count })),
            }}
          />
        </div>

        <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: C.body, maxWidth: 880 }}>
          The <b style={{ color: C.ink }}>{team.short}</b> carry <b style={{ color: C.ink }}>{composition?.rosterSize ?? '—'} players</b> on the 40-man
          (excluding 60-day IL) with an average age of <b style={{ color: C.ink }}>{avgAgeStr}</b>. Position players split{' '}
          <b style={{ color: C.ink }}>{hittersMix}</b> at the plate while the staff runs <b style={{ color: C.ink }}>{pitchersMix}</b> on the mound
          {composition?.intlPct != null ? `, with ${composition.intlPct}% born outside the US` : ''}
          {multiYearCount > 0 ? ` and ${multiYearCount} players locked into multi-year deals (${optionCount} holding option years).` : '.'}
        </p>

        <div className="tp-ros-kpis" style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.line}` }}>
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>40-man size</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>{composition?.rosterSize ?? '—'}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>{hHand.total} H · {pHand.total} P</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>L / R balance</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>{pHand.L} LHP</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>Bats {hittersMix}</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Avg age · Intl</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>{avgAgeStr}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>{intlStr} born outside US</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Control &amp; IL</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: multiYearCount > 0 ? C.orangeText : C.ink, marginTop: 2 }}>
              {multiYearCount} multi-yr
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
              {optionCount} options · {ilList.length} IL (30d)
            </div>
          </div>
        </div>
      </Card>

      {/* Band 2: Compact 4-Tab Roster Visual Lab */}
      {composition && (
        <Card
          title="Roster construction lab"
          note="4 views in one switcher · L/R balance · Age & origin · Control & options · 40-man directory"
        >
          <RosterVisualLab
            composition={composition}
            contracts={contracts}
            season={season}
            teamName={team.name}
            teamSlug={team.slug}
          />
        </Card>
      )}

      {/* Band 3: Injured List & Latest Moves */}
      <div className="tp-grid-2">
        <Card title="Injured list" note={`${ilList.length} recent placements`}>
          {ilList.length === 0 ? (
            <Empty>No recent injured-list placements.</Empty>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {ilList.slice(0, 8).map(tx => (
                <div
                  key={tx.transaction_id}
                  style={{
                    background: C.cream,
                    border: `1px solid ${C.line}`,
                    borderRadius: 8,
                    padding: '10px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 11,
                  }}
                >
                  <Headshot id={tx.player_id} name={tx.player_name} size={36} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <Link
                      href={playerPath(tx.player_id, tx.player_name)}
                      style={{ fontSize: 14, fontWeight: 800, color: C.ink, textDecoration: 'none' }}
                    >
                      {tx.player_name}
                    </Link>
                    <div style={{ fontSize: 12, fontWeight: 600, color: C.mute, marginTop: 1 }}>
                      {short(tx.transaction_date)}{tx.injury_reason ? ` · ${tx.injury_reason}` : ''}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: 800,
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase',
                      background: C.badTint,
                      color: C.badText,
                      padding: '3px 8px',
                      borderRadius: 5,
                      flexShrink: 0,
                    }}
                  >
                    {tx.il_days ? `IL-${tx.il_days}` : 'IL'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Latest moves" note="Last 30 days">
          {moves.length === 0 ? (
            <Empty>No recent roster moves.</Empty>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {moves.slice(0, 8).map(tx => {
                const badge = txBadgeStyle(tx.category)
                return (
                  <div
                    key={tx.transaction_id}
                    style={{
                      background: C.cream,
                      border: `1px solid ${C.line}`,
                      borderRadius: 8,
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 11,
                    }}
                  >
                    {tx.player_id ? <Headshot id={tx.player_id} name={tx.player_name} size={34} /> : null}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                          <span
                            style={{
                              flexShrink: 0,
                              fontSize: 10,
                              fontWeight: 800,
                              letterSpacing: '0.05em',
                              textTransform: 'uppercase',
                              padding: '2px 7px',
                              borderRadius: 4,
                              background: badge.bg,
                              color: badge.fg,
                            }}
                          >
                            {badge.label}
                          </span>
                          <Link
                            href={playerPath(tx.player_id, tx.player_name)}
                            style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          >
                            {tx.player_name}
                          </Link>
                        </div>
                        <span style={{ fontSize: 11.5, fontWeight: 700, color: C.mute, flexShrink: 0 }}>
                          {short(tx.transaction_date)}
                        </span>
                      </div>
                      <div style={{ fontSize: 12.5, color: C.body, marginTop: 2 }}>
                        {tx.category.toLowerCase()}
                        {tx.is_milb_move && tx.to_affiliate_level
                          ? ` to ${tx.to_affiliate_level}`
                          : tx.to_team_name
                            ? ` to ${tx.to_team_name}`
                            : ''}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Card>
      </div>

      <RosterPro team={team} profile={profile} isPro={isPro} />

      {/* Band 4: Minor-League Affiliates Pipeline */}
      <div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
            The pipeline
          </div>
          <h3 style={{ margin: '2px 0 0', fontSize: 19, fontWeight: 800, letterSpacing: '-0.015em', color: C.ink }}>
            {team.name} minor-league affiliates
          </h3>
        </div>

        {minors.length === 0 ? (
          <Card>
            <Empty>No affiliate data available right now.</Empty>
          </Card>
        ) : (
          <div className="tp-grid-2">
            {minors.map(m => {
              const aff = findMilbTeamById(m.affiliateId)
              const href = milbTeamPath(m.affiliateId)
              return (
                <Card
                  key={m.affiliateId}
                  action={
                    <Link href={href} style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                      Open club →
                    </Link>
                  }
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                    <AffiliateLogo
                      id={m.affiliateId}
                      name={m.affiliateName}
                      abbrev={aff?.abbrev ?? m.level}
                      size={36}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <Link href={href} style={{ fontSize: 15.5, fontWeight: 800, color: C.ink, textDecoration: 'none' }}>
                          {m.affiliateName}
                        </Link>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 800,
                            letterSpacing: '0.06em',
                            textTransform: 'uppercase',
                            padding: '2px 6px',
                            borderRadius: 4,
                            background: m.level === 'AAA' ? C.orangeTint : C.cream,
                            border: `1px solid ${m.level === 'AAA' ? C.orangeBorder : C.line}`,
                            color: m.level === 'AAA' ? C.orangeText : C.body,
                          }}
                        >
                          {m.level}
                        </span>
                      </div>
                      {aff && (
                        <div style={{ fontSize: 12, color: C.mute, marginTop: 1 }}>
                          {aff.league}{aff.location ? ` · ${aff.location}` : ''}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="tp-tiles-2" style={{ gap: 10 }}>
                    <MinorList title="Top OPS" rows={m.topOPS} />
                    <MinorList title="Top HR" rows={m.topHR} />
                    <MinorList title="Top ERA" rows={m.topERA} />
                    <MinorList title="Top K" rows={m.topK} />
                  </div>
                  {m.youngPerformers.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                      <MinorList title="To watch · age 23 & under" rows={m.youngPerformers} />
                    </div>
                  )}
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
