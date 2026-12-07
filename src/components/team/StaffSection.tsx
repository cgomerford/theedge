// src/components/team/StaffSection.tsx
//
// Pitching tab structured around SP vs Bullpen, Leverage & Inning-by-Inning
// stress, Platoon vulnerability, Opponents faced most / struggled against most,
// Rotation & Bullpen role boards, and streamed PitchMixPanel + Pro X Export Card.

import BaseTrot from '@/components/BaseTrot'
import { Headshot } from '@/components/home/Logo'
import { labPath } from '@/lib/player-slug'
import { teamLogoUrl } from '@/lib/mlb'
import { MLB_TEAMS, type Team } from '@/lib/teams'
import type { ViewerTier } from '@/lib/require-pro-types'
import { Suspense } from 'react'
import Link from 'next/link'
import { ordinal, type TeamProfile, type PitcherLine } from '@/lib/team-profile'
import {
  summarizePitchingOpponents,
  type OpponentPitchRow,
  type PitchSplitRow,
  type TeamPitchingSplits,
} from '@/lib/team-profile/pitching-splits'
import { Card, Empty, Foot, RankBars, StackedBar, Tile, C, SANS, DISPLAY } from './ui'
import { Donut } from './charts'
import PitchMixPanel from './PitchMixPanel'
import TeamXExportCard from './TeamXExportCard'
import { StaffPro } from './ProModules'

const NAVY = '#0D3B66'
const rate3 = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

function SplitMetricRow({ row, baselineOps }: { row: PitchSplitRow; baselineOps: number | null }) {
  const ops = row.ops
  const diff = ops != null && baselineOps != null ? ops - baselineOps : null
  const tone = ops == null ? C.stone : ops >= 0.76 ? C.bad : ops <= 0.69 ? C.good : NAVY
  const barPct = ops != null ? Math.max(8, Math.min(100, ((ops - 0.45) / 0.55) * 100)) : 0
  return (
    <div
      style={{
        background: C.cream,
        border: `1px solid ${C.line}`,
        borderRadius: 8,
        padding: '9px 12px',
        display: 'grid',
        gridTemplateColumns: '100px minmax(0, 1fr) 54px 58px',
        gap: 10,
        alignItems: 'center',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <span style={{ fontSize: 12.5, fontWeight: 800, color: C.ink }}>{row.label}</span>
      <div style={{ height: 8, borderRadius: 999, background: C.sand, overflow: 'hidden' }}>
        <div style={{ width: `${barPct}%`, height: '100%', borderRadius: 999, background: tone }} />
      </div>
      <span style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, textAlign: 'right' }}>{rate3(ops)}</span>
      <span
        style={{
          fontSize: 11,
          fontWeight: 700,
          textAlign: 'right',
          color: diff == null ? C.mute : diff > 0.02 ? C.badText : diff < -0.02 ? C.goodText : C.mute,
        }}
      >
        {row.bf.toLocaleString()} BF
      </span>
    </div>
  )
}

function InningOpsStrip({ innings }: { innings: PitchSplitRow[] }) {
  if (innings.length === 0) return <Empty>Inning-by-inning splits unavailable.</Empty>
  const vals = innings.map(i => i.ops ?? 0.72)
  const minOps = Math.min(0.55, ...vals)
  const maxOps = Math.max(0.85, ...vals)
  const span = Math.max(0.15, maxOps - minOps)

  return (
    <div style={{ fontVariantNumeric: 'tabular-nums' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${innings.length}, minmax(0, 1fr))`,
          gap: 6,
          alignItems: 'end',
          height: 156,
          paddingTop: 12,
        }}
      >
        {innings.map(inn => {
          const ops = inn.ops ?? 0.72
          const hPct = Math.max(14, Math.min(100, ((ops - minOps) / span) * 100))
          const color = ops >= 0.76 ? C.orange : ops <= 0.69 ? C.good : NAVY
          return (
            <div key={inn.code} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%' }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: ops >= 0.76 ? C.orangeText : C.ink, marginBottom: 4 }}>
                {rate3(inn.ops)}
              </div>
              <div style={{ flex: 1, width: '100%', display: 'flex', alignItems: 'flex-end' }}>
                <div
                  style={{
                    width: '100%',
                    height: `${hPct}%`,
                    background: color,
                    borderRadius: '5px 5px 0 0',
                    opacity: 0.9,
                  }}
                />
              </div>
              <div style={{ fontSize: 11, fontWeight: 800, color: C.body, marginTop: 6 }}>{inn.label}</div>
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', marginTop: 10, fontSize: 11, fontWeight: 700, color: C.mute }}>
        <span>Orange ≥ .760 OPS allowed</span>
        <span>Navy = average</span>
        <span>Green ≤ .690 OPS allowed</span>
      </div>
    </div>
  )
}

function OpponentList({ rows, empty }: { rows: OpponentPitchRow[]; empty: string }) {
  if (rows.length === 0) return <Empty>{empty}</Empty>
  return (
    <div style={{ display: 'grid', gap: 8, fontVariantNumeric: 'tabular-nums' }}>
      {rows.map(o => {
        const oppTeam = MLB_TEAMS.find(t => t.id === o.oppId)
        return (
          <div
            key={o.oppId}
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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={teamLogoUrl(o.oppId)}
                alt=""
                width={20}
                height={20}
                style={{ width: 20, height: 20, objectFit: 'contain', flexShrink: 0 }}
              />
              {oppTeam ? (
                <Link
                  href={`/mlb/teams/${oppTeam.slug}`}
                  style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {o.oppName}
                </Link>
              ) : (
                <span style={{ fontSize: 13.5, fontWeight: 800, color: C.ink }}>{o.oppName}</span>
              )}
              <span style={{ fontSize: 11.5, fontWeight: 700, color: C.mute, flexShrink: 0 }}>
                {o.games}G ({o.w}–{o.l})
              </span>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <span style={{ fontSize: 13.5, fontWeight: 800, color: o.raPerG >= 5.0 ? C.badText : o.raPerG <= 3.5 ? C.goodText : C.ink }}>
                {o.raPerG.toFixed(2)} RA/G
              </span>
              <span style={{ fontSize: 11, fontWeight: 600, color: C.mute, marginLeft: 6 }}>({o.ra} R)</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function RotationCards({ starters, color }: { starters: PitcherLine[]; color: string }) {
  if (starters.length === 0) return <Empty>No rotation arms on the active roster have logged a GS yet.</Empty>
  const accent = color === '#000000' || color === '#1A1A1A' ? C.orange : color
  return (
    <div className="tp-cards">
      {starters.map(p => (
        <Link
          key={p.id}
          href={labPath('pitching', p.id, p.name)}
          className="tp-lift-card"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            textDecoration: 'none',
            color: 'inherit',
            background: C.surface,
            border: `1px solid ${C.line}`,
            borderTop: `3px solid ${accent}`,
            borderRadius: 12,
            padding: 15,
            boxShadow: '0 4px 14px rgba(92, 68, 42, 0.04)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Headshot id={p.id} name={p.name} size={44} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14.5, fontWeight: 800, color: C.ink, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {p.name}
                </div>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: C.mute, marginTop: 2 }}>
                  {p.hand ? `${p.hand}HP` : 'P'}{p.age ? ` · Age ${p.age}` : ''}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 12 }}>
              <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 30, letterSpacing: '-0.02em', lineHeight: 1, color: C.ink }}>
                {p.era != null ? p.era.toFixed(2) : '—'}
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: C.mute }}>
                ERA · {p.fip != null ? `${p.fip.toFixed(2)} FIP · ` : ''}{p.ip.toFixed(0)} IP
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 6,
                marginTop: 10,
                paddingTop: 9,
                borderTop: `1px solid ${C.line}`,
                fontSize: 12,
              }}
            >
              <div>
                <div style={{ color: C.mute, fontSize: 10, fontWeight: 800, letterSpacing: '0.05em' }}>K/9</div>
                <div style={{ fontWeight: 800, color: C.ink, marginTop: 1 }}>{p.k9 != null ? p.k9.toFixed(1) : '—'}</div>
              </div>
              <div>
                <div style={{ color: C.mute, fontSize: 10, fontWeight: 800, letterSpacing: '0.05em' }}>BB/9</div>
                <div style={{ fontWeight: 800, color: C.ink, marginTop: 1 }}>{p.bb9 != null ? p.bb9.toFixed(1) : '—'}</div>
              </div>
              <div>
                <div style={{ color: C.mute, fontSize: 10, fontWeight: 800, letterSpacing: '0.05em' }}>WHIP</div>
                <div style={{ fontWeight: 800, color: C.ink, marginTop: 1 }}>{p.whip != null ? p.whip.toFixed(2) : '—'}</div>
              </div>
            </div>
          </div>

          <div style={{ marginTop: 10, paddingTop: 9, borderTop: `1px solid ${C.soft}`, fontSize: 12, fontWeight: 800, color: C.orangeText }}>
            Open Pitching Lab →
          </div>
        </Link>
      ))}
    </div>
  )
}

function BullpenBoard({ relievers }: { relievers: PitcherLine[] }) {
  if (relievers.length === 0) return <Empty>No relievers on the active roster have pitched.</Empty>
  const closerId = [...relievers].sort((a, b) => b.saves - a.saves)[0]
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
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: SANS, fontSize: 13.5, minWidth: 560, fontVariantNumeric: 'tabular-nums' }}>
        <thead>
          <tr style={{ textAlign: 'right' }}>
            <th style={{ ...th, textAlign: 'left', paddingLeft: 4 }}>Reliever &amp; Role</th>
            {['G', 'IP', 'ERA', 'FIP', 'K/9', 'SV', 'HLD', 'Lab'].map(h => (
              <th key={h} style={th}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {relievers.map(p => {
            const role = p.id === closerId.id && p.saves >= 5 ? 'CL' : p.holds >= 10 || p.saves >= 2 ? 'SU' : 'BR'
            return (
              <tr key={p.id} style={{ textAlign: 'right', borderTop: `1px solid ${C.line}` }}>
                <td style={{ textAlign: 'left', padding: '9px 8px 9px 4px', whiteSpace: 'nowrap' }}>
                  <Link
                    href={labPath('pitching', p.id, p.name)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 9, color: C.ink, textDecoration: 'none' }}
                  >
                    <Headshot id={p.id} name={p.name} size={30} />
                    <span style={{ fontWeight: 800 }}>{p.name}</span>
                  </Link>
                  {p.hand && <span style={{ color: C.mute, fontSize: 11, fontWeight: 700, marginLeft: 6 }}>{p.hand}HP</span>}
                  <span
                    style={{
                      marginLeft: 7,
                      fontSize: 9.5,
                      fontWeight: 800,
                      letterSpacing: '0.05em',
                      background: role === 'CL' ? C.orangeTint : role === 'SU' ? C.blueTint : C.sand,
                      color: role === 'CL' ? C.orangeText : role === 'SU' ? C.blueText : C.body,
                      border: `1px solid ${role === 'CL' ? C.orangeBorder : role === 'SU' ? '#C8DDF5' : C.line}`,
                      padding: '2px 6px',
                      borderRadius: 4,
                    }}
                  >
                    {role === 'CL' ? 'CLOSER' : role === 'SU' ? 'HIGH-LEV' : 'BRIDGE'}
                  </span>
                </td>
                <td style={{ padding: '9px 9px', color: C.body }}>{p.g}</td>
                <td style={{ padding: '9px 9px', color: C.mute }}>{p.ip.toFixed(0)}</td>
                <td style={{ padding: '9px 9px', fontWeight: 800, color: C.ink }}>{p.era != null ? p.era.toFixed(2) : '—'}</td>
                <td style={{ padding: '9px 9px', color: C.body }}>{p.fip != null ? p.fip.toFixed(2) : '—'}</td>
                <td style={{ padding: '9px 9px', color: C.body }}>{p.k9 != null ? p.k9.toFixed(1) : '—'}</td>
                <td style={{ padding: '9px 9px', fontWeight: 700, color: C.ink }}>{p.saves}</td>
                <td style={{ padding: '9px 9px', color: C.body }}>{p.holds}</td>
                <td style={{ padding: '9px 4px 9px 8px' }}>
                  <Link href={labPath('pitching', p.id, p.name)} className="tm-lab-pill">
                    Lab →
                  </Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default function StaffSection({
  team,
  profile: p,
  season,
  isPro,
  viewerTier,
  pitchingSplits = null,
}: {
  team: Team
  profile: TeamProfile
  season: number
  isPro: boolean
  viewerTier: ViewerTier
  pitchingSplits?: TeamPitchingSplits | null
}) {
  const row = p.row
  const pitchers = p.roster?.pitchers ?? []
  const starters = pitchers.filter(x => x.role === 'SP').sort((a, b) => b.gs - a.gs || b.ip - a.ip).slice(0, 6)
  const relievers = pitchers
    .filter(x => x.role === 'RP' && x.ip >= 5)
    .sort((a, b) => b.saves * 3 + b.holds + b.ip / 10 - (a.saves * 3 + a.holds + a.ip / 10))
    .slice(0, 10)

  const spIp = row.sp?.ip ?? 0
  const rpIp = row.rp?.ip ?? 0
  const rpShare = spIp + rpIp > 0 ? (rpIp / (spIp + rpIp)) * 100 : null
  const lhp = pitchers.filter(x => x.hand === 'L').length
  const rhp = pitchers.filter(x => x.hand === 'R').length
  const ageSp = avg(pitchers.filter(x => x.role === 'SP').map(x => x.age))
  const ageRp = avg(pitchers.filter(x => x.role === 'RP').map(x => x.age))
  const bpForm = p.form.filter(f => f.label.startsWith('Bullpen'))
  const ipStart = p.ranks.rotation[6]

  const rotEra = p.ranks.rotation[0]
  const rotFip = p.ranks.rotation[1]
  const bpEra = p.ranks.bullpen[0]
  const bpFip = p.ranks.bullpen[1]
  const lcSplit = pitchingSplits?.leverage.find(s => s.code === 'lc') ?? null
  const r0Split = pitchingSplits?.leverage.find(s => s.code === 'r0') ?? null
  const oppSummary = summarizePitchingOpponents(p.story?.calendar ?? [])

  return (
    <section
      id="pitching"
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
        .tp-pit-kpis {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }
        @media (max-width: 720px) {
          .tp-pit-kpis {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Band 1: Condensed Pitching Staff Summary + Export Card + Inline 4-KPI Strip */}
      <Card style={{ padding: '18px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px 14px' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
              Pitching staff · SP vs Bullpen &amp; leverage
            </div>
            <h2 style={{ margin: '2px 0 0', fontFamily: DISPLAY, fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em', color: C.ink }}>
              How the {team.short} prevent runs
            </h2>
          </div>

          <TeamXExportCard
            buttonLabel="Export card"
            payload={{
              kind: 'pitching',
              teamId: team.id,
              teamName: team.name,
              teamShort: team.short,
              abbrev: team.abbrev,
              season,
              rotEra: rotEra?.display ?? '—',
              rotRank: rotEra?.rank ?? null,
              bpEra: bpEra?.display ?? '—',
              bpRank: bpEra?.rank ?? null,
              spSharePct: rpShare != null ? Math.round(100 - rpShare) : null,
              lcOps: rate3(lcSplit?.ops ?? null),
              lcBf: lcSplit?.bf ?? null,
              rotationRanks: p.ranks.rotation.slice(0, 5).map(m => ({ label: m.label, display: m.display, rank: m.rank ?? 0 })),
              bullpenRanks: p.ranks.bullpen.slice(0, 5).map(m => ({ label: m.label, display: m.display, rank: m.rank ?? 0 })),
              innings: (pitchingSplits?.innings ?? []).map(i => ({ label: i.label, ops: i.ops ?? 0.72 })),
              toughestOpps: oppSummary.toughest.slice(0, 3).map(o => ({ abbr: o.oppAbbr, raPerG: o.raPerG.toFixed(2), games: o.games })),
            }}
          />
        </div>

        <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: C.body, maxWidth: 880 }}>
          Starters post a <b style={{ color: C.ink }}>{rotEra?.display ?? '—'} ERA</b>
          {rotEra?.rank != null ? ` (${ordinal(rotEra.rank)} in MLB)` : ''} while the bullpen carries a{' '}
          <b style={{ color: C.ink }}>{bpEra?.display ?? '—'} ERA</b>
          {bpEra?.rank != null ? ` (${ordinal(bpEra.rank)})` : ''}
          {rpShare != null ? `, with starters handling ${(100 - rpShare).toFixed(0)}% of staff innings` : ''}.
          {lcSplit?.ops != null ? (
            <> In high-leverage Late &amp; Close spots, opponents hit <b style={{ color: C.ink }}>{rate3(lcSplit.ops)} OPS</b> ({lcSplit.bf} BF).</>
          ) : null}
        </p>

        <div className="tp-pit-kpis" style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.line}` }}>
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Rotation ERA</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: rotEra?.rank != null && rotEra.rank <= 10 ? C.orangeText : C.ink, marginTop: 2 }}>
              {rotEra?.display ?? '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
              {rotFip?.display ? `FIP ${rotFip.display}` : 'Starters'}{rotEra?.rank != null ? ` · #${rotEra.rank}` : ''}
            </div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Bullpen ERA</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: bpEra?.rank != null && bpEra.rank <= 10 ? C.orangeText : C.ink, marginTop: 2 }}>
              {bpEra?.display ?? '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
              {bpFip?.display ? `FIP ${bpFip.display}` : 'Relievers'}{bpEra?.rank != null ? ` · #${bpEra.rank}` : ''}
            </div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Starter IP share</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>
              {rpShare != null ? `${(100 - rpShare).toFixed(0)}%` : '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
              {ipStart?.display ? `${ipStart.display} IP / GS` : `${Math.round(spIp)} SP · ${Math.round(rpIp)} RP`}
            </div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Late &amp; close OPS</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: lcSplit?.ops != null && lcSplit.ops >= 0.76 ? C.badText : C.ink, marginTop: 2 }}>
              {rate3(lcSplit?.ops ?? null)}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
              {lcSplit ? `7th+ ±1 run (${lcSplit.bf} BF)` : 'High leverage'}
            </div>
          </div>
        </div>
      </Card>

      {/* Band 2: Leverage & Platoon Splits + Inning-by-Inning OPS Allowed */}
      <div className="tp-grid-2">
        <Card title="Leverage & platoon stress" note="OPS allowed by situation & batter handedness (with BF sample)">
          {pitchingSplits ? (
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'grid', gap: 7 }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.orangeText }}>
                  Leverage situations
                </div>
                {pitchingSplits.leverage.map(r => (
                  <SplitMetricRow key={r.code} row={r} baselineOps={r0Split?.ops ?? null} />
                ))}
              </div>
              <div style={{ display: 'grid', gap: 7 }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: NAVY }}>
                  Batter handedness (platoon)
                </div>
                {pitchingSplits.platoon.map(r => (
                  <SplitMetricRow key={r.code} row={r} baselineOps={r0Split?.ops ?? null} />
                ))}
              </div>
            </div>
          ) : (
            <Empty>Leverage and platoon splits unavailable right now.</Empty>
          )}
        </Card>

        <Card title="OPS allowed by inning (1st–9th)" note="Pinpoints early-inning trouble, 6th–7th bridge stress, and late lockdown">
          <InningOpsStrip innings={pitchingSplits?.innings ?? []} />
        </Card>
      </div>

      {/* Band 3: Rotation vs Bullpen Separate MLB Percentiles */}
      <div className="tp-grid-2">
        <Card title="Rotation (SP)" note="Starters only · MLB percentile & rank">
          <RankBars metrics={p.ranks.rotation} />
        </Card>
        <Card title="Bullpen (RP)" note="Relievers only · MLB percentile & rank">
          <RankBars metrics={p.ranks.bullpen} />
        </Card>
      </div>

      {/* Band 4: Opponents Faced Most & Struggled Against Most */}
      <div className="tp-grid-2">
        <Card title="Opponents faced most" note="Most games faced this season · runs allowed per game">
          <OpponentList rows={oppSummary.mostFaced} empty="Opponent game log unavailable." />
        </Card>
        <Card title="Lineups they struggled against most" note="Highest RA/G allowed (min 3 games faced)">
          <OpponentList rows={oppSummary.toughest} empty="Opponent game log unavailable." />
        </Card>
      </div>

      {/* Band 5: Starting Rotation Cards */}
      <div>
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
            Starting rotation
          </div>
          <h3 style={{ margin: '2px 0 0', fontSize: 18, fontWeight: 800, letterSpacing: '-0.015em', color: C.ink }}>
            Click any starter for Pitching Lab
          </h3>
        </div>
        <RotationCards starters={starters} color={team.primary_color} />
      </div>

      {/* Band 6: Bullpen Role Board (Closer / High-Lev / Bridge) */}
      <Card title="Bullpen leverage board" note="Active relievers grouped by Closer / High-Lev / Bridge roles">
        <BullpenBoard relievers={relievers} />
        {bpForm.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '8px 20px',
              marginTop: 14,
              padding: '10px 14px',
              borderRadius: 8,
              background: C.cream,
              border: `1px solid ${C.line}`,
              fontSize: 13,
            }}
          >
            <span style={{ color: C.orangeText, fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase' }}>
              Last 14 days
            </span>
            {bpForm.map(f => {
              const d = f.recent != null && f.season != null ? f.recent - f.season : null
              const better = d == null ? null : f.higherIsBetter ? d > 0 : d < 0
              return (
                <span key={f.label} style={{ color: C.body }}>
                  {f.label.replace('Bullpen ', '')}{' '}
                  <b style={{ color: C.ink }}>{f.recent != null ? f.recent.toFixed(2) : '—'}</b>{' '}
                  <span style={{ color: better == null ? C.mute : better ? C.goodText : C.badText, fontWeight: 700 }}>
                    (vs {f.season != null ? f.season.toFixed(2) : '—'} season)
                  </span>
                </span>
              )
            })}
          </div>
        )}
        <Foot>
          Closer = saves leader (5+); High-Lev = 10+ holds or 2+ saves; Bridge = remaining active relievers (5+ IP).
        </Foot>
      </Card>

      {/* Band 7: Innings Share + Staff Make-up + Whole Staff */}
      <div className="tp-grid-3">
        <Card title="Innings split" note="Starter vs bullpen load">
          {rpShare == null ? (
            <Empty>Innings split unavailable.</Empty>
          ) : (
            <>
              <Donut
                height={146}
                center={`${(100 - rpShare).toFixed(0)}%`}
                slices={[
                  { label: 'Starters (IP)', value: Math.round(spIp), color: C.orange },
                  { label: 'Bullpen (IP)', value: Math.round(rpIp), color: NAVY },
                ]}
              />
              <div style={{ marginTop: 10 }}>
                <StackedBar
                  segments={[
                    { label: 'Starters', value: spIp, color: C.orange },
                    { label: 'Bullpen', value: rpIp, color: NAVY },
                  ]}
                  height={16}
                />
              </div>
              <Foot>
                Starters handle {(100 - rpShare).toFixed(0)}% of innings
                {ipStart?.rank != null ? ` — ${ipStart.display} IP per GS (#${ipStart.rank})` : ''}.
              </Foot>
            </>
          )}
        </Card>

        <Card title="Staff make-up" note="Active roster arms">
          {pitchers.length === 0 ? (
            <Empty>Roster unavailable.</Empty>
          ) : (
            <>
              <Donut
                height={146}
                center={`${pitchers.length}`}
                slices={[
                  { label: 'Right-handed', value: rhp, color: C.orange },
                  { label: 'Left-handed', value: lhp, color: NAVY },
                ]}
              />
              <div className="tp-tiles-2" style={{ marginTop: 10 }}>
                <Tile label="Avg age · SP" value={ageSp != null ? ageSp.toFixed(1) : '—'} />
                <Tile label="Avg age · RP" value={ageRp != null ? ageRp.toFixed(1) : '—'} />
              </div>
            </>
          )}
        </Card>

        <Card title="Whole staff" note="All pitchers · MLB rank">
          <RankBars metrics={p.ranks.staff} />
        </Card>
      </div>

      {/* Band 8: Streamed PitchMixPanel + StaffPro */}
      <Suspense fallback={<Card title="What they throw"><BaseTrot what="the staff's pitch mix" /></Card>}>
        <PitchMixPanel team={team} season={season} pitchers={pitchers} starters={starters} viewerTier={viewerTier} />
      </Suspense>

      <StaffPro team={team} profile={p} isPro={isPro} />
    </section>
  )
}
