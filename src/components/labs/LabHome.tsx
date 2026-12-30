// Home screens of the Batting Lab and the Pitching Lab — wide 1800px cream-and-orange layout
// matching /mlb/teams/[slug] and /milb/teams/[slug], with an elevated command header card,
// embedded player search, featured player grid, and upcoming matchup block.
import { labPath } from '@/lib/player-slug'
import Link from 'next/link'
import type { ReactNode } from 'react'
import PlayerSearch from '@/components/PlayerSearch'
import YourPlayers from '@/components/labs/YourPlayers'
import PicksCard from '@/components/labs/PicksCard'
import { getRandomPitchers, getRandomHitters } from '@/lib/labs/player-picks'
import { Headshot, TeamMark } from '@/components/home/Logo'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import ThroughDate, { formatThrough } from '@/components/data/ThroughDate'
import PendingBlock from '@/components/data/PendingBlock'
import { MIN_SAMPLE } from '@/lib/min-sample'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { getHomeSlate, type HomeSlate } from '@/lib/mlb-homepage'
import { getTeamLineup, getStarterBlock, type StarterBlock } from '@/lib/game-cockpit'

const FONT = 'var(--font-redhat), system-ui, sans-serif'
const SURFACE = '#FFFFFF'
const LINE = '#E7E2D8'
const INK = '#231F1B'
const BODY = '#5B5347'
const MUTE = '#7B7266'
const ORANGE = '#FF5722'
const ORANGE_TEXT = '#C83B0E'
const ORANGE_TINT = '#FFF2EC'
const ORANGE_BORDER = '#FFD4C2'

const num: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' }
const card: React.CSSProperties = {
  background: SURFACE,
  border: `1px solid ${LINE}`,
  borderRadius: 12,
  padding: 22,
  boxShadow: '0 8px 26px rgba(92, 68, 42, 0.045)',
  minWidth: 0,
}
const kicker: React.CSSProperties = {
  fontSize: 11.5,
  fontWeight: 800,
  letterSpacing: '.1em',
  textTransform: 'uppercase',
  color: ORANGE_TEXT,
  margin: '0 0 10px',
}
const ops3 = (v: number | null) => (v == null ? '' : v.toFixed(3).replace(/^0/, ''))
const Star = () => <span title="Small sample size" style={{ color: ORANGE, fontWeight: 800 }}>*</span>
const ROUND: Record<string, string> = { 'World Series': 'WS', 'League Championship Series': 'LCS', 'Division Series': 'DS', 'Wild Card Series': 'WC' }

function Shell({
  eyebrow,
  heading,
  placeholder,
  inside,
  viewChips,
  otherHref,
  otherLabel,
  children,
}: {
  eyebrow: string
  heading: string
  placeholder: string
  inside: string
  viewChips: string[]
  otherHref: string
  otherLabel: string
  children: ReactNode
}) {
  return (
    <div className="lh-shell">
      <style>{`
        .lh-shell {
          width: 100%;
          box-sizing: border-box;
          margin: 0 auto;
          padding: 20px 16px 88px;
          font-family: ${FONT};
          font-variant-numeric: tabular-nums;
          display: grid;
          gap: 20px;
        }
        .lh-hero {
          background: linear-gradient(105deg, color-mix(in srgb, var(--x9-orange-tint, #FFF4EF) 55%, #FFFFFF) 0%, #FFFFFF 52%, color-mix(in srgb, var(--x9-blue-tint, #EAF2FB) 50%, #FFFFFF) 100%);
          border: 1px solid var(--x9-line, #E8E8ED);
          border-top: 2px solid var(--x9-orange, #FF5722);
          border-radius: 6px;
          box-shadow: 0 1px 2px rgba(35, 31, 27, 0.03);
          overflow: hidden;
        }
        .lh-hero-inner {
          padding: 24px 20px 24px;
          display: grid;
          gap: 18px;
        }
        .lh-hero-top {
          display: flex;
          flex-wrap: wrap;
          align-items: flex-end;
          justify-content: space-between;
          gap: 14px 24px;
        }
        .lh-switch-btn {
          display: inline-flex;
          align-items: center;
          min-height: 38px;
          padding: 0 14px;
          border-radius: 6px;
          background: ${ORANGE_TINT};
          border: 1px solid ${ORANGE_BORDER};
          color: ${ORANGE_TEXT};
          font-size: 13.5px;
          font-weight: 800;
          text-decoration: none;
          white-space: nowrap;
        }
        @media (min-width: 640px) {
          .lh-shell { padding: 24px 24px 90px; }
          .lh-hero-inner { padding: 28px 28px 26px; }
        }
        @media (min-width: 1024px) {
          .lh-shell { padding: 24px 32px 96px; }
        }
      `}</style>

      <header className="lh-hero">
        <div style={{ height: 5, background: ORANGE }} aria-hidden="true" />
        <div className="lh-hero-inner">
          <div className="lh-hero-top">
            <div style={{ maxWidth: 760 }}>
              <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
                {eyebrow}
              </div>
              <h1 style={{ margin: '4px 0 0', fontSize: 'clamp(30px, 4vw, 46px)', fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.04, color: INK }}>
                {heading}
              </h1>
              <p style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.5, color: BODY }}>
                {inside}
              </p>
            </div>
            <Link href={otherHref} className="lh-switch-btn">
              {otherLabel} →
            </Link>
          </div>

          <div style={{ maxWidth: 560 }}>
            <PlayerSearch header sport="MLB" placeholder={placeholder} labLinks />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {viewChips.map(chip => (
              <span
                key={chip}
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: BODY,
                  background: '#FAF8F3',
                  border: `1px solid ${LINE}`,
                  borderRadius: 6,
                  padding: '4px 9px',
                }}
              >
                {chip}
              </span>
            ))}
          </div>
        </div>
      </header>

      {children}
    </div>
  )
}

function gameLabel(slate: HomeSlate): string {
  const g = slate.game
  const r = g.seriesDescription ? (ROUND[g.seriesDescription] ?? g.seriesDescription) : null
  return r && g.seriesGameNumber ? `${r} G${g.seriesGameNumber}` : `${g.teams.away.team.abbreviation ?? ''} at ${g.teams.home.team.abbreviation ?? ''}`
}
const whenText = (s: HomeSlate) => (s.mode === 'last' ? `last game, ${formatThrough(s.date)}` : s.isToday ? 'today' : formatThrough(s.date))

export async function BattingHome() {
  const [slate, picks] = await Promise.all([getHomeSlate().catch(() => null), getRandomHitters(10).catch(() => [])])
  const seasonOver = slate?.mode === 'last'
  const side = async (which: 'away' | 'home') => {
    if (!slate || seasonOver) return null
    const t = slate.game.teams[which].team
    const lu = await getTeamLineup(t.id, slate.date, slate.game.gamePk, { id: null, hand: null })
    return { t, lu }
  }
  const [away, home] = slate ? await Promise.all([side('away'), side('home')]) : [null, null]
  const through = [away, home].map(s => s?.lu.splitsThrough).filter(Boolean).sort().pop() ?? null
  const anySmall = [away, home].some(s => s?.lu.rows.some(r => r.contact && r.contact.pa < MIN_SAMPLE.batterPercentilePA))
  return (
    <Shell
      eyebrow="Batting Lab · 13 interactive views"
      heading="Choose a batter"
      placeholder="Search any MLB or MiLB batter"
      inside="Open any hitter for hot zones, spray angles, results vs every pitch type, swing decisions, location heatmaps, sequencing, and trends."
      viewChips={['Overview', 'vs Pitch Type', 'Contact', 'Swing', 'Approach', 'Location Lab', 'Hot Zone Overlay', 'Spray', 'Sequencing', 'Platoon', 'H2H', 'Trends']}
      otherHref="/mlb/lab/pitching-lab"
      otherLabel="Switch to Pitching Lab"
    >
      <YourPlayers kind="batting" />
      <PicksCard players={picks} noun="hitters" hrefBase="/mlb/lab/batting-lab" />
      {!slate ? <PendingBlock label="Next game" /> : seasonOver ? null : (
        <section style={card}>
          <p style={kicker}>Next lineup · {gameLabel(slate)} · {whenText(slate)}</p>
          {[away, home].map(s => s && (
            <div key={s.t.id} style={{ marginBottom: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0 8px' }}>
                <TeamMark id={s.t.id} abbr={s.t.abbreviation ?? ''} size={22} />
                <b style={{ color: INK }}>{s.t.name}</b>
                <span style={{ fontSize: 12, color: MUTE }}>{s.lu.source === 'confirmed' ? 'Confirmed lineup' : 'Projected lineup, not yet confirmed'}</span>
              </div>
              {s.lu.rows.length === 0 ? <div style={{ fontSize: 14, color: MUTE }}>Lineup not available yet</div> : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, ...num }}>
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${LINE}`, color: MUTE, fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        <th style={{ textAlign: 'left', padding: '8px 0', position: 'sticky', left: 0, background: SURFACE }}>Batter</th>
                        <th style={{ textAlign: 'right', padding: 8 }}>Season OPS</th>
                        <th style={{ textAlign: 'right', padding: 8 }}>Contact (xwOBA)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {s.lu.rows.map(r => (
                        <tr key={r.id} style={{ borderTop: `1px solid ${LINE}` }}>
                          <td style={{ padding: '8px 0', whiteSpace: 'nowrap', position: 'sticky', left: 0, background: SURFACE }}>
                            <Link href={labPath('batting', r.id, r.name)} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none' }}>
                              <Headshot id={r.id} name={r.name} size={34} />
                              <b>{r.name}</b>
                              <span style={{ color: MUTE, fontSize: 12 }}>{r.hand ?? ''}</span>
                            </Link>
                          </td>
                          <td style={{ padding: 8, textAlign: 'right' }}>{ops3(r.ops)}{r.pa != null && r.pa < MIN_SAMPLE.batterPercentilePA ? <Star /> : null} <span style={{ fontSize: 12, color: MUTE }}>{r.pa != null ? `n ${r.pa}` : ''}</span></td>
                          <td style={{ padding: 8, textAlign: 'right' }}>{r.contact ? <><b>{ops3(r.contact.xwoba)}</b>{r.contact.pa < MIN_SAMPLE.batterPercentilePA ? <Star /> : null} <span style={{ fontSize: 12, color: MUTE }}>n {Math.round(r.contact.pa)}</span></> : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
          <ThroughDate date={through} />
          {anySmall ? <div style={{ fontSize: 12, color: MUTE, marginTop: 6 }}>* Small sample size: under {MIN_SAMPLE.batterPercentilePA} plate appearances. Read with caution.</div> : null}
        </section>
      )}
    </Shell>
  )
}

function Mix({ s }: { s: StarterBlock }) {
  if (!s.hasPitchData) return <span style={{ fontSize: 13, color: MUTE }}>Pending: Team pitching numbers</span>
  return (
    <div>
      <div style={{ display: 'flex', height: 9, borderRadius: 5, overflow: 'hidden', maxWidth: 360 }} aria-hidden>
        {s.mix.filter(m => m.usagePct != null).map(m => <span key={m.code} style={{ width: `${m.usagePct}%`, background: pitchColor(m.code) }} />)}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', marginTop: 6, fontSize: 13 }}>
        {s.mix.slice(0, 4).map(m => (
          <span key={m.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <SpinBall code={m.code} spin={s.spin[m.code]} />
            <b>{pitchLabel(m.code)}</b>{' '}
            <span style={num}>{m.usagePct == null ? '' : `${Math.round(m.usagePct)}%`}</span>
            {m.pitches < MIN_SAMPLE.arsenalPitchesPerType ? <Star /> : null}
          </span>
        ))}
      </div>
    </div>
  )
}

export async function PitchingHome() {
  const [slate, picks] = await Promise.all([getHomeSlate().catch(() => null), getRandomPitchers(10).catch(() => [])])
  const seasonOver = slate?.mode === 'last'
  const sides = slate && !seasonOver ? await Promise.all((['away', 'home'] as const).map(async w => {
    const side = slate.game.teams[w]
    const s = await getStarterBlock(side.probablePitcher?.id, side.probablePitcher?.fullName, new Date(slate.date).getFullYear())
    return { w, team: side.team, s }
  })) : []
  const through = sides.map(x => x.s.throughDate).filter(Boolean).sort().pop() ?? null
  const anySmall = sides.some(x => x.s.bf > 0 && x.s.bf < MIN_SAMPLE.pitcherPercentileBF)
  return (
    <Shell
      eyebrow="Pitching Lab · 11 interactive views"
      heading="Choose a pitcher"
      placeholder="Search any MLB or MiLB pitcher"
      inside="Open any arm for pitch arsenal, movement shapes, spin profiles, count tendencies, sequencing, location heatmaps, hot zone overlay, and head-to-head matchups."
      viewChips={['Overview', 'Arsenal', 'Shape', 'Stuff', 'Location Lab', 'Sequencing', 'Hot Zone Overlay', 'H2H', 'Similar Pitchers', 'Trends', 'Levels']}
      otherHref="/mlb/lab/batting-lab"
      otherLabel="Switch to Batting Lab"
    >
      <YourPlayers kind="pitching" />
      <PicksCard players={picks} noun="pitchers" hrefBase="/mlb/lab/pitching-lab" />
      {!slate ? <PendingBlock label="Next game" /> : seasonOver ? null : (
        <section style={card}>
          <SpinBallStyles />
          <style>{`.ph-row{display:grid;grid-template-columns:minmax(210px,1fr) 90px 150px minmax(240px,2fr);gap:10px 18px;align-items:center;padding:12px 0}.ph-row>*{min-width:0}@media (max-width:820px){.ph-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.ph-row>:first-child,.ph-row>:last-child{grid-column:1 / -1}}`}</style>
          <p style={kicker}>On the mound next · {gameLabel(slate)} · {whenText(slate)}</p>
          {sides.map(({ w, team, s }) => (
            <div key={w} className="ph-row" style={{ borderTop: `1px solid ${LINE}` }}>
              {s.id ? (
                <Link href={labPath('pitching', s.id, s.name)} style={{ display: 'flex', alignItems: 'center', gap: 12, color: INK, textDecoration: 'none', minWidth: 0 }}>
                  <Headshot id={s.id} name={s.name ?? ''} size={48} />
                  <span>
                    <b style={{ fontSize: 16.5 }}>{s.name}</b> <span style={{ color: MUTE, fontSize: 13 }}>{s.hand ? `${s.hand}HP` : ''}</span>
                    <br />
                    <span style={{ fontSize: 13, color: MUTE, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <TeamMark id={team.id} abbr={team.abbreviation ?? ''} size={18} />
                      {team.name}
                    </span>
                  </span>
                </Link>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <TeamMark id={team.id} abbr={team.abbreviation ?? ''} size={32} />
                  <span>{team.name}: probable arm not announced yet</span>
                </div>
              )}
              <div style={num}><div style={{ fontSize: 11.5, color: MUTE, fontWeight: 800, textTransform: 'uppercase' }}>ERA</div><b style={{ fontSize: 18 }}>{s.era != null ? s.era.toFixed(2) : ''}</b>{s.bf > 0 && s.bf < MIN_SAMPLE.pitcherPercentileBF ? <Star /> : null}</div>
              <div style={num}><div style={{ fontSize: 11.5, color: MUTE, fontWeight: 800, textTransform: 'uppercase' }}>Contact (xwOBA)</div><b style={{ fontSize: 18 }}>{ops3(s.xwoba)}</b>{s.bf > 0 ? <span style={{ fontSize: 12, color: MUTE }}> n {s.bf.toLocaleString('en-US')} BF</span> : null}</div>
              <Mix s={s} />
            </div>
          ))}
          <ThroughDate date={through} />
          {anySmall ? <div style={{ fontSize: 12, color: MUTE, marginTop: 6 }}>* Small sample size: under {MIN_SAMPLE.pitcherPercentileBF} batters faced or {MIN_SAMPLE.arsenalPitchesPerType} pitches of a type. Read with caution.</div> : null}
        </section>
      )}
    </Shell>
  )
}
