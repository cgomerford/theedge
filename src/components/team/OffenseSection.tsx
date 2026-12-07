// src/components/team/OffenseSection.tsx
//
// Condensed Offense tab matching Season / Identity / Pitching / Contracts:
//   1. Condensed Offense Summary + Pro Export card + Inline 4-KPI strip
//   2. Leader KPI Cards with circular headshots & Batting Lab links
//   3. How They Score (RankBars) + Recent Form & Platoon/Pull splits
//   4. Batted-Ball Shape + Lineup Make-Up Donut
//   5. Active Hitters Board (100+ PA) with Batting Lab links + OffensePro

import { Headshot } from '@/components/home/Logo'
import { labPath } from '@/lib/player-slug'
import Link from 'next/link'
import type { Team } from '@/lib/teams'
import { ordinal, type TeamProfile } from '@/lib/team-profile'
import type { TeamOffenseLabData } from '@/lib/team-profile/offense-lab'
import { Card, Empty, Foot, RankBars, RankChip, Tile, VersusBars, C, SANS, DISPLAY } from './ui'
import { Donut } from './charts'
import OffenseVisualLab from './OffenseVisualLab'
import TeamXExportCard from './TeamXExportCard'
import { OffensePro } from './ProModules'

const NAVY = '#0D3B66'
const rate3 = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

export default function OffenseSection({
  team,
  profile: p,
  isPro,
  season,
  offenseLab,
}: {
  team: Team
  profile: TeamProfile
  isPro: boolean
  season: number
  offenseLab?: TeamOffenseLabData | null
}) {
  const hitters = (p.roster?.hitters ?? []).filter(h => h.pa >= 100).sort((a, b) => (b.ops ?? 0) - (a.ops ?? 0))
  const all = p.roster?.hitters ?? []
  const maxOps = Math.max(0.001, ...hitters.map(h => h.ops ?? 0))

  const rpg = p.ranks.offense.find(m => m.key === 'rpg') ?? p.ranks.offense[0]
  const opsM = p.ranks.offense.find(m => m.key === 'ops') ?? p.ranks.offense[1]
  const hrM = p.ranks.offense.find(m => m.key === 'hr')
  const kM = p.ranks.offense.find(m => m.key === 'k')

  const lead = (label: string, pick: (h: (typeof all)[number]) => number, fmt: (v: number) => string) => {
    const top = [...all].sort((a, b) => pick(b) - pick(a))[0]
    if (!top || pick(top) <= 0) return null
    return (
      <Link
        key={label}
        href={labPath('batting', top.id, top.name)}
        className="tp-lift-card"
        style={{
          background: C.surface,
          border: `1px solid ${C.line}`,
          borderRadius: 10,
          padding: '13px 15px',
          boxShadow: '0 2px 10px rgba(92, 68, 42, 0.03)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          textDecoration: 'none',
          color: 'inherit',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
            {label} leader
          </div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 24, letterSpacing: '-0.02em', lineHeight: 1.1, color: C.ink, marginTop: 3 }}>
            {fmt(pick(top))}
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.orangeText, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {top.name}
          </div>
        </div>
        <Headshot id={top.id} name={top.name} size={42} />
      </Link>
    )
  }

  const bats = {
    L: all.filter(h => h.bats === 'L').length,
    R: all.filter(h => h.bats === 'R').length,
    S: all.filter(h => h.bats === 'S').length,
  }
  const ageH = avg(all.map(h => h.age))
  const fmtForm = (v: number | null, kind: 'rate3' | 'dec2') => (v == null ? '—' : kind === 'rate3' ? rate3(v) : v.toFixed(2))
  const offForm = p.form.filter(f => !f.label.startsWith('Bullpen'))
  const pl = p.platoon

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
      id="offense"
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
        .tp-off-kpis {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }
        @media (max-width: 720px) {
          .tp-off-kpis {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Band 1: Condensed Offense Summary + Export Card + Inline 4-KPI Strip */}
      <Card style={{ padding: '18px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px 14px' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
              Offense · Run creation, platoons &amp; lineup
            </div>
            <h2 style={{ margin: '2px 0 0', fontFamily: DISPLAY, fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em', color: C.ink }}>
              How the {team.short} score runs
            </h2>
          </div>

          <TeamXExportCard
            buttonLabel="Export card"
            payload={{
              kind: 'offense',
              teamId: team.id,
              teamName: team.name,
              teamShort: team.short,
              abbrev: team.abbrev,
              season,
              rpg: rpg?.display ?? '—',
              rpgRank: rpg?.rank ?? null,
              ops: opsM?.display ?? '—',
              opsRank: opsM?.rank ?? null,
              vsLhp: pl.vsLhp.display,
              vsRhp: pl.vsRhp.display,
              rispOps: pl.risp.display,
              ranks: p.ranks.offense.slice(0, 6).map(m => ({ label: m.label, display: m.display, rank: m.rank ?? 0 })),
              topHitters: hitters.slice(0, 5).map(h => ({
                name: h.name,
                pos: h.pos,
                ops: rate3(h.ops),
                hr: h.hr,
                pa: h.pa,
              })),
            }}
          />
        </div>

        <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: C.body, maxWidth: 880 }}>
          The <b style={{ color: C.ink }}>{team.short}</b> average <b style={{ color: C.ink }}>{rpg?.display ?? '—'} runs/game</b>
          {rpg?.rank != null ? ` (${ordinal(rpg.rank)} in MLB)` : ''} with a <b style={{ color: C.ink }}>{opsM?.display ?? '—'} team OPS</b>
          {opsM?.rank != null ? ` (${ordinal(opsM.rank)})` : ''}. Against lefties they post{' '}
          <b style={{ color: C.ink }}>{pl.vsLhp.display} OPS</b> vs <b style={{ color: C.ink }}>{pl.vsRhp.display}</b> against righties, and{' '}
          <b style={{ color: C.ink }}>{pl.risp.display}</b> with runners in scoring position.
        </p>

        <div className="tp-off-kpis" style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.line}` }}>
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Runs / game</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: rpg?.rank != null && rpg.rank <= 10 ? C.orangeText : C.ink, marginTop: 2 }}>{rpg?.display ?? '—'}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>{rpg?.rank != null ? `#${rpg.rank} of ${rpg.of} MLB` : 'Season'}</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Team OPS</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: opsM?.rank != null && opsM.rank <= 10 ? C.orangeText : C.ink, marginTop: 2 }}>{opsM?.display ?? '—'}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>{opsM?.rank != null ? `#${opsM.rank} of ${opsM.of} MLB` : 'Season'}</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Home runs</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>{hrM?.display ?? '—'}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>{hrM?.rank != null ? `#${hrM.rank} of ${hrM.of} MLB` : 'Season'}</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Strikeout %</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>{kM?.display ?? '—'}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>{kM?.rank != null ? `#${kM.rank} of ${kM.of} MLB` : 'Season'}</div>
          </div>
        </div>
      </Card>

      {/* Band 1b: Compact 4-tab Offense Visual Lab (Luck vs Skill · Approach · 12-Count · Pitch Types) */}
      {offenseLab && (
        <Card
          title="Offense visual lab"
          note="4 team diagnostics in one switcher · click any hitter to open Batting Lab"
        >
          <OffenseVisualLab data={offenseLab} teamName={team.name} teamSlug={team.slug} />
        </Card>
      )}

      {/* Band 2: Leader KPI Cards */}
      <div className="tp-tiles">
        {lead('HR', h => h.hr, v => String(v))}
        {lead('OPS', h => (h.pa >= 200 ? h.ops ?? 0 : 0), v => rate3(v))}
        {lead('RBI', h => h.rbi, v => String(v))}
        {lead('SB', h => h.sb, v => String(v))}
      </div>

      {/* Band 3: Ranks + Recent Form & Platoon */}
      <div className="tp-grid-2">
        <Card title="How they score" note="MLB percentile & rank among 30 clubs">
          <RankBars metrics={p.ranks.offense} />
        </Card>

        <div style={{ display: 'grid', gap: 18, alignContent: 'start' }}>
          <Card title="Right now vs the season" note="Recent window vs full-season line">
            {offForm.length === 0 ? (
              <Empty>Recent-form numbers unavailable.</Empty>
            ) : (
              <div style={{ display: 'grid', gap: 9, fontVariantNumeric: 'tabular-nums' }}>
                {offForm.map(f => {
                  const d = f.recent != null && f.season != null ? f.recent - f.season : null
                  const better = d == null ? null : f.higherIsBetter ? d > 0 : d < 0
                  return (
                    <div
                      key={f.label}
                      style={{
                        background: C.cream,
                        border: `1px solid ${C.line}`,
                        borderRadius: 8,
                        padding: '9px 12px',
                        display: 'grid',
                        gridTemplateColumns: '98px minmax(0, 1fr) auto',
                        gap: 8,
                        alignItems: 'center',
                      }}
                    >
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: C.body }}>{f.label}</span>
                      <span style={{ fontSize: 13 }}>
                        <b style={{ color: C.ink }}>{fmtForm(f.recent, f.fmt)}</b>{' '}
                        <span style={{ color: C.mute, fontSize: 11.5 }}>
                          {f.recentLabel} · season {fmtForm(f.season, f.fmt)}
                        </span>
                      </span>
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 800,
                          padding: '3px 7px',
                          borderRadius: 6,
                          background: better == null ? C.sand : better ? C.goodTint : C.badTint,
                          color: better == null ? C.mute : better ? C.goodText : C.badText,
                        }}
                      >
                        {d == null ? '—' : `${better ? '▲' : '▼'} ${Math.abs(d).toFixed(f.fmt === 'rate3' ? 3 : 2).replace(/^0/, '')}`}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
            <Foot>L30 = last 30 days. Green = outperforming full-season pace.</Foot>
          </Card>

          <Card title="Platoon & pull" note="vs LHP / RHP and RISP">
            <div style={{ display: 'grid', gap: 8, fontVariantNumeric: 'tabular-nums' }}>
              {[pl.vsLhp, pl.vsRhp, pl.risp].map(m => (
                <div
                  key={m.key}
                  style={{
                    background: C.cream,
                    border: `1px solid ${C.line}`,
                    borderRadius: 8,
                    padding: '9px 12px',
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) auto 44px',
                    gap: 10,
                    alignItems: 'center',
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 700, color: C.body }}>
                    {m.label}{' '}
                    <span style={{ color: C.mute, fontSize: 11.5, fontWeight: 600 }}>(MLB {m.leagueDisplay})</span>
                  </span>
                  <b style={{ fontSize: 13.5, color: C.ink }}>{m.display}</b>
                  <RankChip m={m} />
                </div>
              ))}
            </div>
            <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.line}` }}>
              <VersusBars
                color={C.orange}
                unit="%"
                decimals={1}
                rows={[
                  { label: 'Pull % · lefties', team: pl.pullLhb.team, league: pl.pullLhb.league },
                  { label: 'Pull % · righties', team: pl.pullRhb.team, league: pl.pullRhb.league },
                ]}
              />
            </div>
          </Card>
        </div>
      </div>

      {/* Band 4: Batted-Ball Shape + Lineup Make-Up */}
      <div className="tp-grid-2">
        <Card title="Batted-ball shape" note="Share of balls in play vs MLB">
          {p.battedBall.length === 0 ? (
            <Empty>Batted-ball profile unavailable.</Empty>
          ) : (
            <>
              <VersusBars color={C.orange} rows={p.battedBall} />
              <Foot>Ground-ball heavy lineups put pressure on infield defense; fly-ball heavy clubs rely on extra-base power.</Foot>
            </>
          )}
        </Card>

        <Card title="Lineup make-up" note="Active roster hitters">
          {all.length === 0 ? (
            <Empty>Roster unavailable.</Empty>
          ) : (
            <>
              <Donut
                height={144}
                center={`${all.length}`}
                slices={[
                  { label: 'Right', value: bats.R, color: C.orange },
                  { label: 'Left', value: bats.L, color: NAVY },
                  { label: 'Switch', value: bats.S, color: C.stone },
                ]}
              />
              <div className="tp-tiles-2" style={{ marginTop: 12 }}>
                <Tile label="Avg age" value={ageH != null ? ageH.toFixed(1) : '—'} />
                <Tile label="Bats" value={`${bats.R}R · ${bats.L}L · ${bats.S}S`} />
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Band 5: Active Hitters Table */}
      <Card title="The hitters" note="Active roster · 100+ PA · click any player for Batting Lab">
        {hitters.length === 0 ? (
          <Empty>No hitters with 100+ plate appearances on the active roster yet.</Empty>
        ) : (
          <div style={{ overflowX: 'auto', maxWidth: '100%', minWidth: 0 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: SANS, fontSize: 13.5, minWidth: 620, fontVariantNumeric: 'tabular-nums' }}>
              <thead>
                <tr style={{ textAlign: 'right' }}>
                  <th style={{ ...th, textAlign: 'left', paddingLeft: 4 }}>Hitter</th>
                  {['PA', 'AVG', 'OBP', 'SLG', 'OPS', 'HR', 'SB'].map(h => (
                    <th key={h} style={th}>{h}</th>
                  ))}
                  <th style={{ ...th, textAlign: 'left', width: 100 }}>OPS bar</th>
                  <th style={{ ...th, paddingRight: 4 }}>Lab</th>
                </tr>
              </thead>
              <tbody>
                {hitters.map(h => (
                  <tr key={h.id} style={{ textAlign: 'right', borderTop: `1px solid ${C.line}` }}>
                    <td style={{ textAlign: 'left', padding: '9px 8px 9px 4px', whiteSpace: 'nowrap' }}>
                      <Link
                        href={labPath('batting', h.id, h.name)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 9, color: C.ink, textDecoration: 'none' }}
                      >
                        <Headshot id={h.id} name={h.name} size={30} />
                        <span style={{ fontWeight: 800 }}>{h.name}</span>
                      </Link>
                      <span style={{ color: C.mute, fontSize: 11, fontWeight: 700, marginLeft: 7 }}>
                        {h.pos}{h.bats ? ` · ${h.bats}` : ''}{h.age ? ` · ${h.age}` : ''}
                      </span>
                    </td>
                    <td style={{ padding: '9px 9px', color: C.mute }}>{h.pa}</td>
                    <td style={{ padding: '9px 9px', color: C.body }}>{rate3(h.avg)}</td>
                    <td style={{ padding: '9px 9px', color: C.body }}>{rate3(h.obp)}</td>
                    <td style={{ padding: '9px 9px', color: C.body }}>{rate3(h.slg)}</td>
                    <td style={{ padding: '9px 9px', fontWeight: 800, color: C.ink }}>{rate3(h.ops)}</td>
                    <td style={{ padding: '9px 9px', color: C.body }}>{h.hr}</td>
                    <td style={{ padding: '9px 9px', color: C.body }}>{h.sb}</td>
                    <td style={{ padding: '9px 9px' }}>
                      <div style={{ height: 7, background: C.sand, borderRadius: 999 }}>
                        <div
                          style={{
                            width: `${((h.ops ?? 0) / maxOps) * 100}%`,
                            height: '100%',
                            background: C.orange,
                            borderRadius: 999,
                          }}
                        />
                      </div>
                    </td>
                    <td style={{ padding: '9px 4px 9px 6px' }}>
                      <Link href={labPath('batting', h.id, h.name)} className="tm-lab-pill">
                        Lab →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Foot>Click any hitter or Lab pill to open their full Batting Lab breakdown.</Foot>
      </Card>

      <OffensePro team={team} profile={p} isPro={isPro} season={season} />
    </section>
  )
}
