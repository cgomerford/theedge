// src/components/team/ContractsSection.tsx
//
// Dedicated Contracts & Payroll tab backed by GCP Cloud SQL (x9lab-db ->
// player_contract_seasons). Shows current payroll vs the $244M CBT threshold,
// top-5 concentration, 31+ aging dollar share, 4-year committed obligations,
// expiring deals after this season, and a full multi-year payroll ledger table.

import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { labPath, playerPath } from '@/lib/player-slug'
import type { Team } from '@/lib/teams'
import type { TeamProfile } from '@/lib/team-profile'
import type { ContractYear } from '@/lib/front-office/team'
import { buildClubPayrollSummary, fmtUsdM, MLB_CBT_2026_USD } from '@/lib/team-profile/identity'
import { Card, Empty, Foot, C, SANS, DISPLAY } from './ui'
import TeamXExportCard from './TeamXExportCard'

const NAVY = '#0D3B66'

type LedgerRow = {
  playerId: number
  name: string
  pos: string
  isPitcher: boolean
  age: number | null
  bySeason: Record<number, { salary: number; option: string | null; guaranteed: boolean }>
  currentSalary: number
  totalRemaining: number
  yearsLeft: number
  expiresAfterSeason: number
}

function buildPayrollLedger(p: TeamProfile, contracts: ContractYear[], season: number): LedgerRow[] {
  const rosterInfo = new Map<number, { name: string; pos: string; isPitcher: boolean; age: number | null }>()
  for (const h of p.roster?.hitters ?? []) {
    rosterInfo.set(h.id, { name: h.name, pos: h.pos, isPitcher: false, age: h.age })
  }
  for (const pit of p.roster?.pitchers ?? []) {
    rosterInfo.set(pit.id, { name: pit.name, pos: pit.role, isPitcher: true, age: pit.age })
  }

  const grouped = new Map<number, ContractYear[]>()
  for (const c of contracts) {
    if (c.season < season || c.salary <= 0) continue
    const arr = grouped.get(c.playerId) ?? []
    arr.push(c)
    grouped.set(c.playerId, arr)
  }

  const rows: LedgerRow[] = []
  for (const [playerId, list] of grouped.entries()) {
    const info = rosterInfo.get(playerId)
    const bySeason: LedgerRow['bySeason'] = {}
    let totalRemaining = 0
    let maxSeason = season
    for (const c of list) {
      bySeason[c.season] = { salary: c.salary, option: c.option, guaranteed: c.guaranteed }
      totalRemaining += c.salary
      if (c.season > maxSeason) maxSeason = c.season
    }
    const currentSalary = bySeason[season]?.salary ?? 0
    rows.push({
      playerId,
      name: info?.name ?? `Player #${playerId}`,
      pos: info?.pos ?? '',
      isPitcher: info?.isPitcher ?? false,
      age: info?.age ?? null,
      bySeason,
      currentSalary,
      totalRemaining,
      yearsLeft: list.length,
      expiresAfterSeason: maxSeason,
    })
  }

  return rows.sort((a, b) => b.currentSalary - a.currentSalary || b.totalRemaining - a.totalRemaining)
}

export default function ContractsSection({
  team,
  profile: p,
  season,
  contracts,
}: {
  team: Team
  profile: TeamProfile
  season: number
  contracts: ContractYear[]
}) {
  const payroll = buildClubPayrollSummary(p, contracts, season)
  const ledger = buildPayrollLedger(p, contracts, season)
  const totalMultiYearUsd = ledger.reduce((a, r) => a + r.totalRemaining, 0)
  const expiring = ledger
    .filter(r => r.currentSalary > 0 && r.expiresAfterSeason === season)
    .slice(0, 6)

  const years = [season, season + 1, season + 2, season + 3]
  const maxYearUsd = Math.max(MLB_CBT_2026_USD, ...payroll.byYear.map(y => y.totalUsd))

  const th: React.CSSProperties = {
    padding: '9px 9px',
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: C.mute,
    whiteSpace: 'nowrap',
  }

  return (
    <section
      id="contracts"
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
        .tp-con-kpis {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }
        @media (max-width: 720px) {
          .tp-con-kpis {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Band 1: Condensed Payroll & CBT Summary + Export Card + Inline 4-KPI Strip */}
      <Card style={{ padding: '18px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px 14px' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
              Payroll &amp; CBT commitments · {season}–{season + 3}
            </div>
            <h2 style={{ margin: '2px 0 0', fontFamily: DISPLAY, fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em', color: C.ink }}>
              {team.name} contract ledger
            </h2>
          </div>

          <TeamXExportCard
            buttonLabel="Export card"
            payload={{
              kind: 'contracts',
              teamId: team.id,
              teamName: team.name,
              teamShort: team.short,
              abbrev: team.abbrev,
              season,
              currentPayroll: payroll.hasData ? fmtUsdM(payroll.currentPayrollUsd) : '—',
              cbtStatus: payroll.hasData
                ? payroll.cbtDeltaUsd >= 0
                  ? `${fmtUsdM(payroll.cbtDeltaUsd)} over CBT`
                  : `${fmtUsdM(Math.abs(payroll.cbtDeltaUsd))} under CBT`
                : 'No tracked rows',
              top5SharePct: payroll.top5SharePct,
              aging31PayrollPct: payroll.aging31PayrollPct,
              totalMultiYear: totalMultiYearUsd > 0 ? fmtUsdM(totalMultiYearUsd) : '—',
              byYear: payroll.byYear.map(y => ({ season: y.season, totalM: fmtUsdM(y.totalUsd), totalUsd: y.totalUsd })),
              topContracts: payroll.topContracts.slice(0, 5).map(c => ({
                name: c.name,
                age: c.age,
                salary: fmtUsdM(c.salaryUsd),
                yearsLeft: c.yearsLeft,
              })),
            }}
          />
        </div>

        <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: C.body, maxWidth: 880 }}>
          {payroll.hasData ? (
            <>
              The <b style={{ color: C.ink }}>{team.name}</b> carry{' '}
              <b style={{ color: C.ink }}>{fmtUsdM(payroll.currentPayrollUsd)}</b> in tracked {season} commitments across{' '}
              <b style={{ color: C.ink }}>{payroll.playersWithContracts}</b> players (
              <b style={{ color: payroll.cbtDeltaUsd >= 0 ? C.badText : C.goodText }}>
                {payroll.cbtDeltaUsd >= 0
                  ? `${fmtUsdM(payroll.cbtDeltaUsd)} over`
                  : `${fmtUsdM(Math.abs(payroll.cbtDeltaUsd))} under`}
              </b>{' '}
              the {fmtUsdM(MLB_CBT_2026_USD)} CBT threshold), with{' '}
              <b style={{ color: C.ink }}>{fmtUsdM(totalMultiYearUsd)}</b> committed across {season} and future seasons.
            </>
          ) : (
            <>
              Verified salary rows for the {team.short} are not yet available in <code style={{ fontSize: 12.5 }}>player_contract_seasons</code>. Connect <code style={{ fontSize: 12.5 }}>GCP_CONTRACTS_DATABASE_URL</code> to read from <code style={{ fontSize: 12.5 }}>x9lab-db</code>.
            </>
          )}
        </p>

        <div className="tp-con-kpis" style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.line}` }}>
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>{season} Payroll</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: NAVY, marginTop: 2 }}>
              {payroll.hasData ? fmtUsdM(payroll.currentPayrollUsd) : '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
              {payroll.hasData ? `${payroll.playersWithContracts} tracked deals` : 'CBT $244M'}
            </div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Top-5 Share</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>
              {payroll.top5SharePct != null ? `${payroll.top5SharePct.toFixed(0)}%` : '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>of {season} payroll</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>31+ Dollar Share</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: payroll.aging31PayrollPct != null && payroll.aging31PayrollPct >= 45 ? C.badText : C.ink, marginTop: 2 }}>
              {payroll.aging31PayrollPct != null ? `${payroll.aging31PayrollPct.toFixed(0)}%` : '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>tied to vets 31+</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Future Committed</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.orangeText, marginTop: 2 }}>
              {totalMultiYearUsd > 0 ? fmtUsdM(totalMultiYearUsd) : '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>{season}+ total deals</div>
          </div>
        </div>
      </Card>

      {/* Band 2: 4-Year Cap Commitments + Expiring After Season */}
      <div className="tp-grid-2">
        <Card title="4-year committed obligations" note={`Guaranteed (navy) vs options (orange) · CBT line ${fmtUsdM(MLB_CBT_2026_USD)}`}>
          {payroll.hasData ? (
            <div style={{ display: 'grid', gap: 12 }}>
              {payroll.byYear.map(yr => {
                const guarPct = Math.min(100, (yr.guaranteedUsd / maxYearUsd) * 100)
                const optPct = Math.min(100 - guarPct, (yr.optionUsd / maxYearUsd) * 100)
                const cbtPct = (MLB_CBT_2026_USD / maxYearUsd) * 100
                const over = yr.totalUsd >= MLB_CBT_2026_USD
                return (
                  <div key={yr.season} style={{ display: 'grid', gap: 4 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 800 }}>
                      <span style={{ color: C.ink }}>{yr.season}</span>
                      <span style={{ color: over ? C.orangeText : C.ink }}>
                        {yr.totalUsd > 0 ? fmtUsdM(yr.totalUsd) : '—'}
                        {yr.optionUsd > 0 ? (
                          <span style={{ fontSize: 11, fontWeight: 600, color: C.mute }}> ({fmtUsdM(yr.optionUsd)} opt)</span>
                        ) : null}
                      </span>
                    </div>
                    <div style={{ position: 'relative', height: 12, borderRadius: 999, background: C.sand, overflow: 'visible' }}>
                      <div style={{ display: 'flex', height: '100%', borderRadius: 999, overflow: 'hidden' }}>
                        <div style={{ width: `${guarPct}%`, background: NAVY }} />
                        {optPct > 0 && <div style={{ width: `${optPct}%`, background: C.orange }} />}
                      </div>
                      <div
                        title={`2026 CBT ${fmtUsdM(MLB_CBT_2026_USD)}`}
                        style={{
                          position: 'absolute',
                          left: `${cbtPct}%`,
                          top: -3,
                          bottom: -3,
                          width: 1.5,
                          background: C.orange,
                        }}
                      />
                    </div>
                  </div>
                )
              })}
              <Foot>Vertical orange marker = {fmtUsdM(MLB_CBT_2026_USD)} MLB Competitive Balance Tax threshold.</Foot>
            </div>
          ) : (
            <Empty>No multi-year contract rows available yet.</Empty>
          )}
        </Card>

        <Card title={`Expiring after ${season}`} note="Tracked contracts with no committed salary beyond this season">
          {expiring.length > 0 ? (
            <div style={{ display: 'grid', gap: 8 }}>
              {expiring.map(r => (
                <div
                  key={r.playerId}
                  style={{
                    background: C.cream,
                    border: `1px solid ${C.line}`,
                    borderRadius: 8,
                    padding: '9px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                    <Headshot id={r.playerId} name={r.name} size={30} />
                    <div style={{ minWidth: 0 }}>
                      <Link
                        href={playerPath(r.playerId, r.name)}
                        style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, textDecoration: 'none', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      >
                        {r.name}
                      </Link>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: C.mute }}>
                        {r.pos}{r.age != null ? ` · Age ${r.age}` : ''}
                      </div>
                    </div>
                  </div>
                  <span style={{ fontSize: 13.5, fontWeight: 800, color: C.orangeText, flexShrink: 0 }}>
                    {fmtUsdM(r.currentSalary)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <Empty>No expiring tracked deals found for {season}.</Empty>
          )}
        </Card>
      </div>

      {/* Band 3: Full Multi-Year Payroll Ledger Table */}
      <Card title="Full multi-year contract ledger" note={`${ledger.length} tracked active-roster contracts · sorted by ${season} salary`}>
        {ledger.length === 0 ? (
          <Empty>No contract rows loaded for this club yet.</Empty>
        ) : (
          <div style={{ overflowX: 'auto', maxWidth: '100%', minWidth: 0 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: SANS, fontSize: 13.5, minWidth: 660 }}>
              <thead>
                <tr style={{ textAlign: 'right' }}>
                  <th style={{ ...th, textAlign: 'left', paddingLeft: 4 }}>Player</th>
                  <th style={th}>Age</th>
                  {years.map(yr => (
                    <th key={yr} style={th}>{yr}</th>
                  ))}
                  <th style={th}>Total</th>
                  <th style={{ ...th, paddingRight: 4 }}>Lab</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map(r => (
                  <tr key={r.playerId} style={{ textAlign: 'right', borderTop: `1px solid ${C.line}` }}>
                    <td style={{ textAlign: 'left', padding: '10px 8px 10px 4px', whiteSpace: 'nowrap' }}>
                      <Link
                        href={playerPath(r.playerId, r.name)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 9, color: C.ink, textDecoration: 'none' }}
                      >
                        <Headshot id={r.playerId} name={r.name} size={30} />
                        <span style={{ fontWeight: 800 }}>{r.name}</span>
                      </Link>
                      {r.pos && <span style={{ color: C.mute, fontSize: 11, fontWeight: 700, marginLeft: 6 }}>{r.pos}</span>}
                    </td>
                    <td style={{ padding: '10px 9px', fontWeight: 700, color: r.age != null && r.age >= 31 ? C.badText : C.body }}>
                      {r.age ?? '—'}
                    </td>
                    {years.map(yr => {
                      const cell = r.bySeason[yr]
                      return (
                        <td key={yr} style={{ padding: '10px 9px', color: cell ? C.ink : C.faint, fontWeight: cell ? 700 : 500 }}>
                          {cell ? (
                            <>
                              {fmtUsdM(cell.salary)}
                              {!cell.guaranteed && (
                                <span
                                  style={{
                                    marginLeft: 4,
                                    fontSize: 9,
                                    fontWeight: 800,
                                    padding: '1px 4px',
                                    borderRadius: 3,
                                    background: C.orangeTint,
                                    color: C.orangeText,
                                  }}
                                >
                                  OPT
                                </span>
                              )}
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                      )
                    })}
                    <td style={{ padding: '10px 9px', fontWeight: 800, color: NAVY }}>
                      {fmtUsdM(r.totalRemaining)}
                    </td>
                    <td style={{ padding: '10px 4px 10px 6px' }}>
                      <Link href={labPath(r.isPitcher ? 'pitching' : 'batting', r.playerId, r.name)} className="tm-lab-pill">
                        Lab →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Foot>
          Verified FanGraphs RosterResource payroll figures stored in GCP Cloud SQL (`player_contract_seasons`). No estimated or fabricated salaries.
        </Foot>
      </Card>
    </section>
  )
}
