'use client'

// src/components/tto-lab/Explainer.tsx
//
// The "How it works" tab of the Three True Outcomes Lab: what the three outcomes are, what each is worth, how the base-out situation changes that, and what the evidence says about hitters built on them.
// Every figure is either published (src/lib/tto-lab/reference.ts, with its source shown beside it), worked out in code from a published table, or counted from our own stored hitters (the tiles).
// Where we do not yet have the data for a question (runners in scoring position, times through the order, late and close), the page says so instead of estimating. Describes the past; nothing looks forward.
// Props are plain data. `onGo` switches the lab's tab.

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { C, Card, Foot } from '@/components/team/ui'
import { ARCHETYPES, LEAGUE_TTO, RE, SRC, STATES, WOBA_2025, homerGain, outCost } from '@/lib/tto-lab/reference'

export type SeasonTotals = { season: number; hitters: number; pa: number; k: number; bb: number; hr: number }

const Src = ({ k }: { k: keyof typeof SRC }) => <a href={SRC[k].url} target="_blank" rel="noreferrer" style={{ color: C.orange, fontWeight: 700 }}>{SRC[k].label}</a>
const runs = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`
const H2 = ({ q, children }: { q: string; children?: React.ReactNode }) => (
  <div style={{ margin: '26px 0 10px' }}>
    <div style={{ fontSize: 10, letterSpacing: '.14em', fontWeight: 700, color: C.orange, textTransform: 'uppercase' }}>The question</div>
    <h3 style={{ fontSize: 21, fontWeight: 800, letterSpacing: '-.01em', margin: '2px 0 0', lineHeight: 1.2 }}>{q}</h3>
    {children}
  </div>
)
const P = ({ children }: { children: React.ReactNode }) => <p style={{ fontSize: 14.5, lineHeight: 1.55, color: '#3d382f', maxWidth: 800, margin: '8px 0' }}>{children}</p>

export default function Explainer({ totals, onGo }: { totals: SeasonTotals[]; onGo: (tab: string) => void }) {
  const goBtn = (tab: string, label: string) => <button type="button" onClick={() => onGo(tab)} style={{ border: `1px solid ${C.line}`, background: '#fff', borderRadius: 6, padding: '6px 12px', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', color: C.ink }}>{label} →</button>
  const th: React.CSSProperties = { textAlign: 'right', fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute, padding: '6px 10px', fontWeight: 700, whiteSpace: 'nowrap' }
  const td: React.CSSProperties = { textAlign: 'right', padding: '7px 10px', borderTop: `1px solid ${C.line}`, fontVariantNumeric: 'tabular-nums' }
  const weights: [string, number, string][] = [['Walk', WOBA_2025.bb, C.good], ['Single', WOBA_2025.single, C.mute], ['Home run', WOBA_2025.hr, C.orange], ['Strikeout', 0, C.bad]]
  return (
    <div>
      <div style={{ margin: '0 0 6px' }}>
        <div style={{ fontSize: 10, letterSpacing: '.14em', fontWeight: 700, color: C.orange, textTransform: 'uppercase' }}>How it works</div>
        <h2 style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-.015em', margin: '2px 0 0', lineHeight: 1.1 }}>A plate appearance with nobody else involved</h2>
      </div>
      <P>A strikeout, a walk and a home run share one trait: the fielders do not touch the ball and nobody on base has to run. The hitter against the pitcher, and that is all. A hitter whose plate appearances end that way often is called a three-true-outcomes hitter, and the share of plate appearances that do is his <b>TTO share</b>: (strikeouts + walks + home runs) ÷ plate appearances. The term began as a joke on a baseball Usenet group in the mid-1990s (<Src k="sabr" />).</P>

      <H2 q="How common is it, and has it changed?" />
      <div className="tx-two">
        <Card title="League TTO share, selected years">
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <LineChart data={LEAGUE_TTO} margin={{ top: 10, right: 16, bottom: 0, left: -8 }}>
                <CartesianGrid stroke={C.line} vertical={false} />
                <XAxis dataKey="year" type="number" domain={[1920, 2017]} ticks={[1920, 1960, 2004, 2017]} tick={{ fontSize: 12 }} />
                <YAxis domain={[10, 36]} tickFormatter={v => `${v}%`} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v: unknown) => [`${v}%`, 'TTO share']} labelFormatter={l => String(l)} />
                <Line type="linear" dataKey="v" stroke={C.orange} strokeWidth={2.5} dot={{ r: 4, fill: C.orange }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <Foot>Only the years the source gives exact figures for are plotted, joined by a straight line that is not data. Source: <Src k="sabr" />. It also reports that the share never topped 20% between 1913 and 1945, passed 25% in 1961 and 30% in 2012, and set a record of 33.5% in 2017, when 42.3% of all runs came on home runs. FanGraphs&apos; own series differs by a few tenths in some years (2015: 30.3% there, 30.7% in SABR).</Foot>
        </Card>
        <Card title="In our stored hitters">
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead><tr><th style={{ ...th, textAlign: 'left' }}>Season</th><th style={th}>Hitters</th><th style={th}>K</th><th style={th}>BB</th><th style={th}>HR</th><th style={th}>TTO</th></tr></thead>
            <tbody>{totals.map(t => (
              <tr key={t.season}>
                <td style={{ ...td, textAlign: 'left', fontWeight: 800 }}>{t.season}</td><td style={td}>{t.hitters.toLocaleString('en-US')}</td>
                <td style={td}>{t.pa ? `${(t.k / t.pa * 100).toFixed(1)}%` : '—'}</td><td style={td}>{t.pa ? `${(t.bb / t.pa * 100).toFixed(1)}%` : '—'}</td><td style={td}>{t.pa ? `${(t.hr / t.pa * 100).toFixed(1)}%` : '—'}</td>
                <td style={{ ...td, fontWeight: 800 }}>{t.pa ? `${((t.k + t.bb + t.hr) / t.pa * 100).toFixed(1)}%` : '—'}</td>
              </tr>))}</tbody>
          </table>
          <Foot>Counted from the hitters stored for this lab (every hitter in the table, whatever his plate appearances), as a share of their plate appearances. It is our table, so it will not match a league total exactly. Intentional walks are counted as walks.</Foot>
        </Card>
      </div>

      <H2 q="What is each outcome actually worth?" />
      <div className="tx-two">
        <Card title="Run weights, 2025 (wOBA scale)">
          {weights.map(([l, v, col]) => (
            <div key={l} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 56px', alignItems: 'center', gap: 10, margin: '8px 0', fontSize: 14 }}>
              <b>{l}</b>
              <div style={{ background: C.soft, borderRadius: 4, height: 16 }}><div style={{ width: `${(v / 2.1) * 100}%`, height: '100%', background: col, borderRadius: 4 }} /></div>
              <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>{v === 0 ? 'an out' : v.toFixed(3)}</span>
            </div>
          ))}
          <Foot>Source: <Src k="guts" /> (2025: walk .691, single .882, home run 2.037). A strikeout has no weight of its own in wOBA; it is an out. A home run is worth about 2.9 walks. Weights change every season, so seasons are not mixed.</Foot>
        </Card>
        <div>
          <P>A <b>home run</b> is the most valuable thing a hitter can do and cannot be fielded. A <b>walk</b> is worth far less, but it carries no risk of an out on a ball in play. A <b>strikeout</b> is, in most situations, simply an out like any other, no worse than a harmless ground ball.</P>
          <P>Tom Tango&apos;s analysis puts it this way: with two outs or the bases empty, which is about 76% of plate appearances, a strikeout costs the same as any other out (<Src k="tango" />). It matters more in the remaining quarter: with a runner on third and fewer than two outs, a ball in play can bring the run home and a strikeout cannot; with a runner on first, a strikeout can even beat a ground ball because it avoids the double play.</P>
        </div>
      </div>

      <H2 q="Does it matter who is on base?" />
      <Card title="What an out costs, and what a home run gains, by situation">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, minWidth: 560 }}>
            <thead><tr><th style={{ ...th, textAlign: 'left' }} rowSpan={2}>Situation</th><th style={{ ...th, textAlign: 'center' }} colSpan={3}>Runs lost to a strikeout (the out)</th><th style={{ ...th, textAlign: 'center' }} colSpan={3}>Runs gained by a home run</th></tr>
              <tr>{[0, 1, 2].map(o => <th key={`a${o}`} style={th}>{o} out</th>)}{[0, 1, 2].map(o => <th key={`b${o}`} style={th}>{o} out</th>)}</tr></thead>
            <tbody>{STATES.map(s => (
              <tr key={s.key}>
                <td style={{ ...td, textAlign: 'left', fontWeight: 800 }}>{s.label}</td>
                {([0, 1, 2] as const).map(o => <td key={`k${o}`} style={{ ...td, color: C.bad, fontWeight: 700 }}>{runs(outCost(s.key, o))}</td>)}
                {([0, 1, 2] as const).map(o => <td key={`h${o}`} style={{ ...td, color: C.good, fontWeight: 700 }}>{runs(homerGain(s.key, s.runners, o))}</td>)}
              </tr>))}</tbody>
          </table>
        </div>
        <Foot>Worked from the run expectancy table in <Src k="lw" /> (Tom Tango, 2010–15: runs expected to score from each situation to the end of the inning; bases empty with no outs is {RE.empty[0].toFixed(3)}). Left: expected runs after the out minus before (with two outs the inning ends, so the cost is what was expected). Right: every runner and the hitter score, the bases empty and the outs unchanged. A strikeout is shown at the cost of any out; the table does not split strikeouts from other outs, and Tango&apos;s point is that the two differ only with a runner on third and fewer than two outs, or a runner on first. Four of the 24 situations are shown because that is what the published table gives.</Foot>
      </Card>
      <P>Two things stand out. A strikeout with the bases loaded and no outs costs about three times what it does with the bases empty, because more is on the line. A home run with the bases loaded is worth about twice a solo shot. A hitter who homers often is worth more when others are on base, and a hitter who strikes out often costs more in the same spots. Whether three-true-outcomes hitters come up in those spots more or less than anyone else is something we have not measured yet (see the last section).</P>

      <H2 q="Are three-true-outcomes hitters good?" />
      <P>Not by themselves. TTO share describes <i>what kind</i> of hitter someone is, not how good: a strikeout is bad, a walk and a home run are good, and added into one number they cancel. FanGraphs found little correlation between TTO share and wRC+ (a park-adjusted measure of run production where 100 is average) over 15 years: plenty of poor hitters have a high TTO share and plenty of good ones have a low one (<Src k="fgTto" />). Our own hitters say the same: strikeouts, walks and home runs as three separate rates explain about half of the differences in wOBA, TTO share as one number only a few percent.</P>
      <div style={{ margin: '8px 0 14px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>{goBtn('matters', 'What explains production')}{goBtn('trait', 'Trait or result')}</div>
      <Card title="Same style, very different careers">
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <tbody>{ARCHETYPES.map(a => (
            <tr key={a.who}><td style={{ ...td, textAlign: 'left', fontWeight: 800, whiteSpace: 'nowrap', borderTop: 0 }}>{a.who}</td><td style={{ ...td, textAlign: 'left', borderTop: 0 }}>{a.line}</td></tr>))}</tbody>
        </table>
        <Foot>Figures as reported by <Src k="sabr" /> and <Src k="fgThrough" />. Career lines include intentional walks, which FanGraphs reports both ways. wRC+ 100 is a league-average hitter.</Foot>
      </Card>

      <H2 q="Do they cost a team wins, or fail in the clutch?" />
      <P>Studies that looked for a team-level cost found a small one. A 1973–2011 study cited by SABR found a team&apos;s TTO rate had very little effect on its winning percentage (<Src k="sabr" />). A FanGraphs study of 2002–2014 found a team&apos;s strikeout rate never explained more than 8% of the variation in its winning percentage; high-strikeout teams won almost three fewer games than expected, and the author notes strikeout rate may be standing in for something else (<Src k="baseRuns" />).</P>
      <P>On clutch, FanGraphs regressed each hitter&apos;s Clutch score on his strikeout rate in rolling five-year windows from 1976 to 2015. The link was negative but weak, between −0.17 and −0.37, worth about 0.3 wins per 600 plate appearances for every ten points of strikeout rate (<Src k="clutch" />). That study did not split runners in scoring position or high-leverage spots on their own.</P>

      <H2 q="What changes the picture: parks, rules, pitchers?" />
      <P>The home run is the part that moves with the environment. Fly balls travelled about 316 feet on average in 2015 and 321 in 2017, and about 14% of fly balls left the park in 2017 (<Src k="sabr" />). On the rules: Baseball Prospectus&apos; model before the shift ban projected only about a 0.4% drop in strikeouts, a projection and not a result (<Src k="bp" />); league strikeout and walk rates were largely unchanged in 2024 against 2023. We have not measured park effects ourselves.</P>

      <H2 q="What should I not conclude?" />
      <ul style={{ margin: '4px 0 0', paddingLeft: 20, fontSize: 14.5, lineHeight: 1.6, color: '#3d382f', maxWidth: 800 }}>
        <li>A high TTO share is a style, not a grade. Rob Deer and Jim Thome had much the same style and very different careers.</li>
        <li>A strikeout is mostly just an out. It costs extra in about a quarter of plate appearances, and in some it is cheaper than a ground ball.</li>
        <li>League TTO figures depend on the source and on how intentional walks are counted. Name the source, and do not mix them.</li>
        <li>Run values change every year. Compare within a season, not across them.</li>
        <li>Everything here describes plate appearances that already happened.</li>
      </ul>

      <H2 q="What can we not yet answer from our own data?" />
      <P>The questions that need the game situation behind each plate appearance: how three-true-outcomes hitters do with runners in scoring position, in late and close games, against a pitcher the third time through the order, or by platoon matchup. Our pitch-by-pitch data holds the base and out state, the times through the order and the handedness, so most of these can be counted, but they have not been built into this lab yet. The score and inning half are not in that table, so late-and-close would need a new column. Until they are built, this tab cites the studies above and shows nothing of ours for those questions.</P>
      <style>{'.tx-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:14px;align-items:start}'}</style>
    </div>
  )
}
