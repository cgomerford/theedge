// src/components/team/IdentitySection.tsx
//
// Identity tab: "What kind of club is this?"
//   1. Condensed Club Identity Summary (Archetype tags, plain-English read,
//      Pro Export card button, and inline 4-KPI strip: weighted hitter age,
//      weighted pitcher age, 31+ workload share, committed payroll / top trait)
//   2. Age Curve & Payroll / Cap Commitments (2-col: playing-time age tiers
//      vs real player_contract_seasons payroll, CBT line & top contracts)
//   3. 12-Axis MLB Percentile Radar + Top-10 Strengths & Bottom-10 Vulnerabilities
//   4. IdentityPro expand panel

import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { playerPath } from '@/lib/player-slug'
import type { Team } from '@/lib/teams'
import type { Metric, TeamProfile } from '@/lib/team-profile'
import {
  buildClubAgeProfile,
  buildClubPayrollSummary,
  fmtUsdM,
  MLB_CBT_2026_USD,
} from '@/lib/team-profile/identity'
import type { ContractYear } from '@/lib/front-office/team'
import { Card, Empty, Foot, RankChip, StackedBar, C, SANS, DISPLAY } from './ui'
import { TeamRadar } from './charts'
import TeamXExportCard from './TeamXExportCard'
import { IdentityPro } from './ProModules'

type Tagged = { phase: string; m: Metric }

const NAVY = '#0D3B66'

function IdentityList({ rows, empty }: { rows: Tagged[]; empty: string }) {
  if (rows.length === 0) return <Empty>{empty}</Empty>
  return (
    <div style={{ display: 'grid', gap: 8, fontVariantNumeric: 'tabular-nums' }}>
      {rows.map(x => (
        <div
          key={`${x.phase}-${x.m.key}`}
          style={{
            background: C.cream,
            border: `1px solid ${C.line}`,
            borderRadius: 8,
            padding: '9px 11px',
            display: 'grid',
            gridTemplateColumns: '68px minmax(0, 1fr) auto 44px',
            gap: 8,
            alignItems: 'center',
          }}
        >
          <span
            style={{
              fontSize: 10,
              fontWeight: 800,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: C.mute,
            }}
          >
            {x.phase}
          </span>
          <span style={{ fontSize: 13, fontWeight: 700, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {x.m.label}
          </span>
          <span style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>
            {x.m.display}
          </span>
          <RankChip m={x.m} />
        </div>
      ))}
    </div>
  )
}

function dominantEngine(p: TeamProfile): string {
  const avgPct = (group: 'Offense' | 'Pitching' | 'Defense') => {
    const items = p.radar.filter(a => a.group === group)
    return items.length ? items.reduce((a, b) => a + b.pct, 0) / items.length : 50
  }
  const off = avgPct('Offense')
  const pit = avgPct('Pitching')
  const def = avgPct('Defense')
  const top = Math.max(off, pit, def)
  const spread = top - Math.min(off, pit, def)
  if (spread < 10) return 'Balanced club'
  if (top === pit) return 'Pitching-led'
  if (top === off) return 'Offense-led'
  return 'Defense-led'
}

export default function IdentitySection({
  team,
  profile: p,
  isPro,
  contracts = [],
}: {
  team: Team
  profile: TeamProfile
  isPro: boolean
  contracts?: ContractYear[]
}) {
  const all: Tagged[] = [
    ...p.ranks.offense.map(m => ({ phase: 'Offense', m })),
    ...p.ranks.rotation.map(m => ({ phase: 'Rotation', m })),
    ...p.ranks.bullpen.map(m => ({ phase: 'Bullpen', m })),
    ...p.ranks.defense.map(m => ({ phase: 'Defense', m })),
    ...p.ranks.running.map(m => ({ phase: 'Running', m })),
  ].filter(x => x.m.rank != null)

  const sorted = [...all].sort((a, b) => (a.m.rank as number) - (b.m.rank as number))
  const strengths = sorted.filter(x => (x.m.rank as number) <= 10).slice(0, 5)
  const soft = [...sorted].reverse().filter(x => (x.m.rank as number) >= 21).slice(0, 5)

  const age = buildClubAgeProfile(p)
  const payroll = buildClubPayrollSummary(p, contracts, p.season)
  const engine = dominantEngine(p)

  // Oldest high-usage active players (shown as a factual fallback when contracts aren't loaded yet)
  const veteranCore = [
    ...(p.roster?.hitters ?? [])
      .filter(h => h.age != null && h.pa >= 80)
      .map(h => ({ id: h.id, name: h.name, pos: h.pos, age: h.age as number, load: `${h.pa} PA` })),
    ...(p.roster?.pitchers ?? [])
      .filter(x => x.age != null && x.ip >= 25)
      .map(x => ({ id: x.id, name: x.name, pos: x.role, age: x.age as number, load: `${x.ip.toFixed(0)} IP` })),
  ]
    .sort((a, b) => b.age - a.age)
    .slice(0, 5)

  const maxYearPayroll = Math.max(
    MLB_CBT_2026_USD,
    ...payroll.byYear.map(y => y.totalUsd),
  )

  return (
    <section
      id="identity"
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
        .tp-id-kpis {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }
        @media (max-width: 720px) {
          .tp-id-kpis {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Band 1: Condensed Club Identity Summary + Archetype Tags + 4-KPI Strip */}
      <Card style={{ padding: '18px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px 14px' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
              Club identity &amp; roster build
            </div>
            <h2 style={{ margin: '2px 0 0', fontFamily: DISPLAY, fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em', color: C.ink }}>
              Who the {team.short} are in {p.season}
            </h2>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11.5, fontWeight: 800, padding: '4px 9px', borderRadius: 6, background: C.orangeTint, border: `1px solid ${C.orangeBorder}`, color: C.orangeText }}>
              {age.ageLabel}
            </span>
            <span style={{ fontSize: 11.5, fontWeight: 800, padding: '4px 9px', borderRadius: 6, background: C.cream, border: `1px solid ${C.line}`, color: C.ink }}>
              {engine}
            </span>
            {payroll.spendLabel && (
              <span style={{ fontSize: 11.5, fontWeight: 800, padding: '4px 9px', borderRadius: 6, background: C.blueTint, color: C.blueText }}>
                {payroll.spendLabel}
              </span>
            )}
            <TeamXExportCard
              buttonLabel="Export card"
              payload={{
                kind: 'identity',
                teamId: team.id,
                teamName: team.name,
                teamShort: team.short,
                abbrev: team.abbrev,
                season: p.season,
                archetype: `${age.ageLabel} · ${engine}${payroll.spendLabel ? ` · ${payroll.spendLabel}` : ''}`,
                weightedHitterAge: age.weightedHitterAge,
                weightedPitcherAge: age.weightedPitcherAge,
                vet31SharePct: age.vet31SharePct,
                young25SharePct: age.young25SharePct,
                committedPayroll: payroll.hasData ? fmtUsdM(payroll.currentPayrollUsd) : null,
                cbtStatus: payroll.hasData
                  ? payroll.cbtDeltaUsd >= 0
                    ? `${fmtUsdM(payroll.cbtDeltaUsd)} over CBT`
                    : `${fmtUsdM(Math.abs(payroll.cbtDeltaUsd))} under CBT`
                  : null,
                ageTiers: age.tiers.map(t => ({
                  label: t.label,
                  hitterPct: t.hitterPct,
                  pitcherPct: t.pitcherPct,
                  combinedPct: t.combinedPct,
                })),
                coreHeading: payroll.hasData ? `Top ${p.season} Contracts` : 'Oldest High-Usage Core',
                coreRows: payroll.hasData
                  ? payroll.topContracts.slice(0, 4).map(c => ({
                      name: c.name,
                      meta: c.age != null ? `(${c.age})` : '',
                      right: `${fmtUsdM(c.salaryUsd)} · ${c.yearsLeft}y`,
                    }))
                  : veteranCore.slice(0, 4).map(v => ({
                      name: v.name,
                      meta: v.pos,
                      right: `Age ${v.age} · ${v.load}`,
                    })),
                twins: p.twins.slice(0, 2).map(t => ({ abbr: t.abbr, name: t.name, similarity: t.similarity })),
                strengths: strengths.slice(0, 4).map(s => ({ phase: s.phase, label: s.m.label, display: s.m.display, rank: s.m.rank ?? 0 })),
                vulnerabilities: soft.slice(0, 4).map(s => ({ phase: s.phase, label: s.m.label, display: s.m.display, rank: s.m.rank ?? 0 })),
                radar: p.radar.map(a => ({ label: a.label, pct: a.pct })),
              }}
            />
          </div>
        </div>

        <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: C.body, maxWidth: 880 }}>
          The <b style={{ color: C.ink }}>{team.name}</b> profile as a <b style={{ color: C.ink }}>{age.ageLabel.toLowerCase()}</b>,{' '}
          <b style={{ color: C.ink }}>{engine.toLowerCase()}</b> roster
          {age.weightedHitterAge != null && age.weightedPitcherAge != null ? (
            <>
              {' '}— PA-weighted hitter age <b style={{ color: C.ink }}>{age.weightedHitterAge.toFixed(1)}</b> and IP-weighted pitcher age{' '}
              <b style={{ color: C.ink }}>{age.weightedPitcherAge.toFixed(1)}</b>
            </>
          ) : null}
          {age.vet31SharePct != null ? (
            <>
              , with <b style={{ color: C.ink }}>{age.vet31SharePct.toFixed(0)}%</b> of playing time going to players age 31+
            </>
          ) : null}
          {payroll.hasData ? (
            <>
              {' '}and <b style={{ color: C.ink }}>{fmtUsdM(payroll.currentPayrollUsd)}</b> in tracked {p.season} payroll commitments
              {payroll.aging31PayrollPct != null ? ` (${payroll.aging31PayrollPct.toFixed(0)}% tied to players 31+)` : ''}
            </>
          ) : null}
          .
        </p>

        <div className="tp-id-kpis" style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.line}` }}>
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Hitter age (PA)</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>
              {age.weightedHitterAge != null ? age.weightedHitterAge.toFixed(1) : '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>PA-weighted</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Pitcher age (IP)</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>
              {age.weightedPitcherAge != null ? age.weightedPitcherAge.toFixed(1) : '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>IP-weighted</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>31+ workload</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: age.vet31SharePct != null && age.vet31SharePct >= 40 ? C.badText : C.ink, marginTop: 2 }}>
              {age.vet31SharePct != null ? `${age.vet31SharePct.toFixed(0)}%` : '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
              {age.young25SharePct != null ? `${age.young25SharePct.toFixed(0)}% age ≤25` : 'PA & IP share'}
            </div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>
              {payroll.hasData ? `${p.season} payroll` : 'Top MLB trait'}
            </div>
            <div style={{ fontSize: 21, fontWeight: 800, color: payroll.hasData ? NAVY : C.orangeText, marginTop: 2 }}>
              {payroll.hasData ? fmtUsdM(payroll.currentPayrollUsd) : strengths[0]?.m.display ?? '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {payroll.hasData
                ? payroll.cbtDeltaUsd >= 0
                  ? `${fmtUsdM(payroll.cbtDeltaUsd)} over CBT`
                  : `${fmtUsdM(Math.abs(payroll.cbtDeltaUsd))} under CBT`
                : strengths[0]
                  ? `${strengths[0].m.label} (#${strengths[0].m.rank})`
                  : '30-club rank'}
            </div>
          </div>
        </div>
      </Card>

      {/* Band 2: Age Curve & Workload Share + Contracts & Cap Commitments */}
      <div className="tp-grid-2">
        <Card title="Age curve & playing-time share" note="Weighted by real PA & IP — not unweighted 40-man headcount">
          {age.weightedOverallAge == null ? (
            <Empty>Active roster playing-time ages unavailable.</Empty>
          ) : (
            <>
              <StackedBar
                height={24}
                segments={[
                  { label: '25 & under', value: age.tiers[0].combinedPct, color: C.orange },
                  { label: '26–30 (prime)', value: age.tiers[1].combinedPct, color: NAVY },
                  { label: '31+ (veterans)', value: age.tiers[2].combinedPct, color: C.stone },
                ]}
              />

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 10, fontSize: 11.5, fontWeight: 700, color: C.body }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 9, height: 9, borderRadius: 3, background: C.orange, display: 'inline-block' }} />
                  25 &amp; under
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 9, height: 9, borderRadius: 3, background: NAVY, display: 'inline-block' }} />
                  26–30 (prime)
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 9, height: 9, borderRadius: 3, background: C.stone, display: 'inline-block' }} />
                  31+ (veterans)
                </span>
              </div>

              <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
                {age.tiers.map(t => (
                  <div
                    key={t.label}
                    style={{
                      background: C.cream,
                      border: `1px solid ${C.line}`,
                      borderRadius: 8,
                      padding: '9px 12px',
                      display: 'grid',
                      gridTemplateColumns: 'minmax(96px, 1fr) auto auto',
                      gap: 12,
                      alignItems: 'center',
                      fontSize: 12.5,
                    }}
                  >
                    <span style={{ fontWeight: 800, color: C.ink }}>
                      {t.label} <span style={{ color: C.mute, fontWeight: 600 }}>({t.count})</span>
                    </span>
                    <span style={{ color: C.body, fontWeight: 700 }}>
                      PA <b style={{ color: C.orangeText }}>{t.hitterPct.toFixed(0)}%</b>
                    </span>
                    <span style={{ color: C.body, fontWeight: 700 }}>
                      IP <b style={{ color: NAVY }}>{t.pitcherPct.toFixed(0)}%</b>
                    </span>
                  </div>
                ))}
              </div>

              <Foot>
                Workload-weighted age reflects who actually takes the plate appearances and innings, avoiding distortion from reserve or depth players.
              </Foot>
            </>
          )}
        </Card>

        <Card
          title="Contracts & cap commitments"
          note={payroll.hasData ? `Tracked contracts vs ${fmtUsdM(MLB_CBT_2026_USD)} CBT threshold` : 'Real contract commitments & aging core'}
        >
          {payroll.hasData ? (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginBottom: 14 }}>
                <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '9px 11px' }}>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Top-5 concentration</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: C.ink, marginTop: 2 }}>
                    {payroll.top5SharePct != null ? `${payroll.top5SharePct.toFixed(0)}%` : '—'}
                  </div>
                  <div style={{ fontSize: 11, color: C.mute }}>of tracked payroll</div>
                </div>
                <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '9px 11px' }}>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>31+ dollar share</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: payroll.aging31PayrollPct != null && payroll.aging31PayrollPct >= 45 ? C.badText : C.ink, marginTop: 2 }}>
                    {payroll.aging31PayrollPct != null ? `${payroll.aging31PayrollPct.toFixed(0)}%` : '—'}
                  </div>
                  <div style={{ fontSize: 11, color: C.mute }}>
                    {payroll.currentDeferredUsd > 0 ? `${fmtUsdM(payroll.currentDeferredUsd)} deferred` : 'committed to vets 31+'}
                  </div>
                </div>
              </div>

              {/* 4-year committed obligations */}
              <div style={{ display: 'grid', gap: 7, marginBottom: 14 }}>
                {payroll.byYear.map(yr => {
                  const pct = Math.min(100, (yr.totalUsd / maxYearPayroll) * 100)
                  const overCbt = yr.totalUsd >= MLB_CBT_2026_USD
                  return (
                    <div key={yr.season} style={{ display: 'grid', gridTemplateColumns: '42px minmax(0, 1fr) 62px', gap: 8, alignItems: 'center', fontSize: 12 }}>
                      <span style={{ fontWeight: 800, color: C.ink }}>{yr.season}</span>
                      <div style={{ position: 'relative', height: 9, borderRadius: 999, background: C.sand }}>
                        <div style={{ width: `${Math.max(pct, 3)}%`, height: '100%', borderRadius: 999, background: overCbt ? C.orange : NAVY }} />
                      </div>
                      <span style={{ fontWeight: 800, color: overCbt ? C.orangeText : C.ink, textAlign: 'right' }}>
                        {yr.totalUsd > 0 ? fmtUsdM(yr.totalUsd) : '—'}
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* Top contracts */}
              <div style={{ display: 'grid', gap: 6 }}>
                {payroll.topContracts.slice(0, 5).map(c => (
                  <div
                    key={c.playerId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '7px 10px',
                      borderRadius: 8,
                      background: C.cream,
                      border: `1px solid ${C.line}`,
                      fontSize: 12.5,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <Headshot id={c.playerId} name={c.name} size={26} />
                      <Link href={playerPath(c.playerId, c.name)} style={{ fontWeight: 800, color: C.ink, textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.name}
                      </Link>
                      {c.age != null && (
                        <span style={{ fontSize: 11, fontWeight: 700, color: c.age >= 31 ? C.badText : C.mute }}>
                          Age {c.age}
                        </span>
                      )}
                    </div>
                    <span style={{ fontWeight: 800, color: NAVY, flexShrink: 0 }}>
                      {fmtUsdM(c.salaryUsd)} <span style={{ color: C.mute, fontWeight: 600 }}>· {c.yearsLeft}y</span>
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              <div
                style={{
                  background: C.cream,
                  border: `1px solid ${C.line}`,
                  borderRadius: 8,
                  padding: '11px 13px',
                  fontSize: 12.5,
                  color: C.body,
                  lineHeight: 1.5,
                }}
              >
                Verified salary &amp; CBT contract rows for the {team.short} are not yet loaded in <code style={{ fontSize: 11.5 }}>player_contract_seasons</code>. Showing the club&apos;s oldest high-usage active contributors instead (no estimated salaries).
              </div>

              {veteranCore.length > 0 && (
                <div style={{ display: 'grid', gap: 6 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                    Oldest high-usage contributors
                  </div>
                  {veteranCore.map(v => (
                    <div
                      key={v.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '7px 10px',
                        borderRadius: 8,
                        background: C.cream,
                        border: `1px solid ${C.line}`,
                        fontSize: 12.5,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <Headshot id={v.id} name={v.name} size={26} />
                        <Link href={playerPath(v.id, v.name)} style={{ fontWeight: 800, color: C.ink, textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {v.name}
                        </Link>
                        <span style={{ fontSize: 11, fontWeight: 700, color: C.mute }}>{v.pos}</span>
                      </div>
                      <span style={{ fontWeight: 800, color: v.age >= 32 ? C.badText : C.ink, flexShrink: 0 }}>
                        Age {v.age} <span style={{ color: C.mute, fontWeight: 600 }}>· {v.load}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Band 3: 12-Axis Identity Radar + Top-10 Strengths & Bottom-10 Vulnerabilities */}
      <div className="tp-grid-2">
        <Card title="Identity radar" note="MLB rank converted to percentile · hover a spoke for exact rank">
          <TeamRadar axes={p.radar} color={team.primary_color} />
          <Foot>
            Offense: runs, ISO, BB%, K%, RISP OPS, stolen bases. Pitching: starter ERA, bullpen ERA, staff K% and BB%. Defense: OAA and fielding %.
          </Foot>
        </Card>

        <div style={{ display: 'grid', gap: 18, alignContent: 'start' }}>
          <Card title="What they do best" note="Top-10 MLB ranks across all phases">
            <IdentityList rows={strengths} empty="No category currently ranks in the top 10 of MLB." />
          </Card>
          <Card title="Where they are vulnerable" note="Bottom-10 MLB ranks across all phases">
            <IdentityList rows={soft} empty="No category currently ranks in the bottom 10 of MLB." />
          </Card>
        </div>
      </div>

      <IdentityPro team={team} profile={p} isPro={isPro} />

      <Foot>
        Ranks are among all 30 MLB clubs, season to date. Lower-is-better metrics (ERA, hitter K%, errors) are inverted so 1st is always best.
      </Foot>
    </section>
  )
}
