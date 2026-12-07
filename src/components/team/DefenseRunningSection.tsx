// src/components/team/DefenseRunningSection.tsx
//
// Condensed Defense, Running & ABS tab matching Season / Identity / Pitching /
// Offense / Contracts:
//   1. Condensed Defense & Running Summary + Pro Export card + Inline 4-KPI strip
//   2. Compact 4-tab RunningVisualLab (Leads at 1B · Steal Counts · Speed vs Aggression · Runners & XB)
//   3. Defense Percentiles + Outs Above Average by Area (signed diverging bars)
//   4. Running Game Percentiles + Streamed ABS Challenges + DefensePro

import BaseTrot from '@/components/BaseTrot'
import { Suspense } from 'react'
import type { Team } from '@/lib/teams'
import type { TeamProfile } from '@/lib/team-profile'
import { getTeamAbs, ordinal } from '@/lib/team-profile'
import type { TeamDefenseLabData } from '@/lib/team-profile/defense-lab'
import { DefensePro } from './ProModules'
import RunningVisualLab from './RunningVisualLab'
import TeamXExportCard from './TeamXExportCard'
import { Card, Empty, Foot, RankBars, Tile, VersusBars, C, SANS, DISPLAY } from './ui'
import PendingBlock from '@/components/data/PendingBlock'

const pct0 = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}%`)

async function AbsCard({ team, todayET }: { team: Team; todayET: string }) {
  const abs = await getTeamAbs(team.id, todayET)
  if (!abs || abs.season.all.n === 0) {
    return (
      <Card title="ABS challenges" note="Automated ball-strike challenge log">
        <Empty>No ABS challenge log is available for {team.abbrev} yet.</Empty>
      </Card>
    )
  }
  const s = abs.season
  const l = abs.league
  const rate = (b: { n: number }, games: number) => (games > 0 ? b.n / games : null)
  const ov = (b: { n: number; ov: number }) => (b.n > 0 ? b.ov / b.n : null)
  const rows = [
    { label: 'Challenges / game', team: rate(s.all, s.games), league: rate(l.all, l.games) },
  ]
  const overturn = [
    { label: 'All challenges', team: ov(s.all) == null ? null : (ov(s.all) as number) * 100, league: ov(l.all) == null ? null : (ov(l.all) as number) * 100 },
    { label: 'Batter-initiated', team: ov(s.batter) == null ? null : (ov(s.batter) as number) * 100, league: ov(l.batter) == null ? null : (ov(l.batter) as number) * 100 },
    { label: 'Catcher-initiated', team: ov(s.catcher) == null ? null : (ov(s.catcher) as number) * 100, league: ov(l.catcher) == null ? null : (ov(l.catcher) as number) * 100 },
  ]
  const late = s.all.n > 0 ? (s.late.n / s.all.n) * 100 : null
  const lateMlb = l.all.n > 0 ? (l.late.n / l.all.n) * 100 : null

  return (
    <Card title="ABS challenges" note={`Through ${abs.coveredThrough.slice(5).replace('-', '/')}`}>
      <div className="tp-tiles-2">
        <Tile label="Challenges" value={String(s.all.n)} sub={`${(s.all.n / Math.max(s.games, 1)).toFixed(2)} per game`} />
        <Tile
          label="Overturned"
          value={pct0(ov(s.all))}
          sub={`${s.all.ov} of ${s.all.n}`}
          tone={ov(s.all) != null && (ov(s.all) as number) >= (ov(l.all) ?? 0) ? 'good' : 'bad'}
        />
      </div>

      <div style={{ marginTop: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute, marginBottom: 8 }}>
          Challenge frequency vs MLB
        </div>
        <VersusBars color={C.orange} unit="" decimals={2} rows={rows} />
      </div>

      <div style={{ marginTop: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute, marginBottom: 8 }}>
          Overturn rate (%) vs MLB
        </div>
        <VersusBars color={C.orange} unit="%" decimals={0} rows={overturn} />
      </div>

      <p
        style={{
          fontSize: 13,
          color: C.body,
          lineHeight: 1.5,
          margin: '12px 0 0',
          padding: '9px 11px',
          borderRadius: 8,
          background: C.cream,
          border: `1px solid ${C.line}`,
        }}
      >
        Ranks <b style={{ color: C.ink }}>{ordinal(abs.rank.rate)} of {abs.rank.of}</b> in challenge rate
        {late != null && lateMlb != null ? `; ${late.toFixed(0)}% come in the 7th inning or later (MLB ${lateMlb.toFixed(0)}%).` : '.'}
      </p>
      <Foot>Descriptive record of how the club has used ABS challenges.</Foot>
    </Card>
  )
}

export default function DefenseRunningSection({
  team,
  profile: p,
  todayET,
  isPro,
  season = new Date().getFullYear(),
  defenseLab,
}: {
  team: Team
  profile: TeamProfile
  todayET: string
  isPro: boolean
  season?: number
  defenseLab?: TeamDefenseLabData | null
}) {
  const oaa = p.ranks.defense.find(m => m.key === 'oaa') ?? p.ranks.defense[0]
  const sb = p.ranks.running[0]
  const spd = p.ranks.running[1]

  const primaryLeadStr = defenseLab?.teamAvgPrimaryLead != null ? `${defenseLab.teamAvgPrimaryLead.toFixed(1)} ft` : '—'
  const secondaryLeadStr = defenseLab?.teamAvgSecondaryLead != null ? `${defenseLab.teamAvgSecondaryLead.toFixed(1)} ft` : '—'
  const sbSuccessStr =
    defenseLab?.running?.successRate != null
      ? `${Math.round(defenseLab.running.successRate)}% safe`
      : sb?.rank != null
        ? `#${sb.rank} of ${sb.of} MLB`
        : 'Season'

  return (
    <section
      id="defense"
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
        .tp-def-kpis {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }
        @media (max-width: 720px) {
          .tp-def-kpis {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Band 1: Condensed Defense & Running Summary + Export Card + Inline 4-KPI Strip */}
      <Card style={{ padding: '18px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px 14px' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
              Defense &amp; running · OAA, 1B leads, steals &amp; ABS
            </div>
            <h2 style={{ margin: '2px 0 0', fontFamily: DISPLAY, fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em', color: C.ink }}>
              How the {team.short} prevent runs &amp; pressure the bases
            </h2>
          </div>

          <TeamXExportCard
            buttonLabel="Export card"
            payload={{
              kind: 'defense',
              teamId: team.id,
              teamName: team.name,
              teamShort: team.short,
              abbrev: team.abbrev,
              season,
              oaa: oaa?.display ?? '—',
              oaaRank: oaa?.rank ?? null,
              sb: sb?.display ?? '—',
              sbRank: sb?.rank ?? null,
              sprintSpeed: spd?.display ?? '—',
              primaryLead: primaryLeadStr,
              secondaryLead: secondaryLeadStr,
              oaaAreas: p.oaa.map(o => ({ label: o.label, team: o.team })),
              topRunners: (defenseLab?.runners ?? []).slice(0, 5).map(r => ({
                name: r.name,
                sb: r.sb,
                cs: r.cs,
                lead: r.primaryLead != null ? `${r.primaryLead.toFixed(1)} ft lead` : '—',
              })),
            }}
          />
        </div>

        <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: C.body, maxWidth: 880 }}>
          The <b style={{ color: C.ink }}>{team.short}</b> stand at <b style={{ color: C.ink }}>{oaa?.display ?? '—'} OAA</b>
          {oaa?.rank != null ? ` (${ordinal(oaa.rank)} in MLB)` : ''} with the glove and{' '}
          <b style={{ color: C.ink }}>{sb?.display ?? '—'} stolen bases</b>
          {sb?.rank != null ? ` (${ordinal(sb.rank)})` : ''} on the bases.
          {defenseLab?.teamAvgPrimaryLead != null && defenseLab?.mlbAvgPrimaryLead != null
            ? ` Runners average a ${defenseLab.teamAvgPrimaryLead.toFixed(1)} ft primary lead at 1B (MLB ${defenseLab.mlbAvgPrimaryLead.toFixed(1)} ft) and ${defenseLab.teamAvgSecondaryLead?.toFixed(1) ?? '—'} ft secondary lead.`
            : ''}
        </p>

        <div className="tp-def-kpis" style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.line}` }}>
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>
              {oaa?.label ?? 'Outs above avg'}
            </div>
            <div style={{ fontSize: 21, fontWeight: 800, color: oaa?.rank != null && oaa.rank <= 10 ? C.orangeText : C.ink, marginTop: 2 }}>
              {oaa?.display ?? '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
              {oaa?.rank != null ? `#${oaa.rank} of ${oaa.of} MLB` : 'Season'}
            </div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>
              Stolen bases
            </div>
            <div style={{ fontSize: 21, fontWeight: 800, color: sb?.rank != null && sb.rank <= 10 ? C.orangeText : C.ink, marginTop: 2 }}>
              {sb?.display ?? '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>{sbSuccessStr}</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>
              Avg 1B lead
            </div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>{primaryLeadStr}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
              {defenseLab?.teamAvgSecondaryLead != null ? `Sec ${secondaryLeadStr}` : 'Statcast 1B'}
            </div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>
              Sprint speed
            </div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>{spd?.display ?? '—'}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
              {spd?.rank != null ? `#${spd.rank} of ${spd.of} MLB` : 'ft / sec'}
            </div>
          </div>
        </div>
      </Card>

      {/* Band 2: Compact 4-tab Running & Steal Lab (Leads at 1B · Steal Counts · Speed vs Aggression · Runners & XB) */}
      {defenseLab && (
        <Card
          title="Running & steal lab"
          note="4 baserunning diagnostics in one switcher · Statcast 1B leads + pitch-level steal counts"
        >
          <RunningVisualLab data={defenseLab} teamName={team.name} teamSlug={team.slug} />
        </Card>
      )}

      {/* Band 3: Defense Percentiles + OAA by Area */}
      <div className="tp-grid-2">
        <Card title="Defense" note="MLB percentile & rank among 30 clubs">
          {p.ranks.defense.length ? <RankBars metrics={p.ranks.defense} /> : <PendingBlock label="Team defence (outs above average)" />}
          <Foot>
            Outs above average is Baseball Savant&apos;s public fielding measure{p.precomputedAsOf ? `, through ${p.precomputedAsOf.slice(0, 10)}` : ''}. Higher is better.
          </Foot>
        </Card>

        <Card title="Outs above average by area" note="Team OAA vs MLB average (orange = above 0, blue = below 0)">
          {p.oaa.some(o => o.team != null) ? (
            <>
              <VersusBars
                color={C.orange}
                unit=""
                decimals={0}
                signed
                rows={p.oaa.map(o => ({
                  label: o.label,
                  team: o.team != null ? Math.round(o.team) : null,
                  league: o.league != null ? Math.round(o.league) : null,
                }))}
              />
              <Foot>Positive numbers represent outs saved above average; negative numbers represent outs below average.</Foot>
            </>
          ) : (
            <PendingBlock label="Outs above average by area" />
          )}
        </Card>
      </div>

      {/* Band 4: Running Game Percentiles + Streamed ABS Challenges */}
      <div className="tp-grid-2">
        <Card title="Running game" note="MLB percentile & rank among 30 clubs">
          <RankBars metrics={p.ranks.running} />
          <Foot>Steals are a season-to-date club total. Sprint speed is Baseball Savant&apos;s public figure in feet per second.</Foot>
        </Card>

        <Suspense fallback={<Card title="ABS challenges"><BaseTrot what="the ABS challenge record" /></Card>}>
          <AbsCard team={team} todayET={todayET} />
        </Suspense>
      </div>

      <DefensePro team={team} isPro={isPro} todayET={todayET} />
    </section>
  )
}
