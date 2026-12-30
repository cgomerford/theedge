import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import ProCheckoutButton from '@/components/pro/ProCheckoutButton'
import CreateAccountButton from '@/components/pro/CreateAccountButton'
import ManageSubscriptionButton from '@/components/pro/ManageSubscriptionButton'
import { BreadcrumbSchema } from '@/components/StructuredData'
import { getViewerTier } from '@/lib/require-pro'
import {
  FOUNDING,
  STANDARD,
  FOUNDING_MONTHLY,
  STANDARD_MONTHLY,
  FOUNDING_LIMIT,
  formatPrice,
  formatPriceLong,
  FREE_FOLLOW_LIMITS,
  SHOW_PRICE_SIGNED_OUT_ON_PRICING,
} from '@/lib/pricing'
import { getOffer } from '@/lib/pro-offer-server'
import { pageMeta } from '@/lib/seo'
import { PUBLIC_CONTACT_EMAIL } from '@/lib/site'

// Who sees what:
//   signed out        -> both "Why create a Free account" and "Why go straight to Pro", comparison table, Pro unlocks, and FAQ.
//                        Price appears while SHOW_PRICE_SIGNED_OUT_ON_PRICING is true; otherwise CTA routes to /signup.
//   signed in, free   -> the same, with direct Stripe checkout buttons right in the Pro panel.
//   Pro               -> "You're on Pro" and "Manage subscription". No prices, no upgrade prompts.

export const metadata = pageMeta({
  title: 'Compare Free & Pro',
  description: `Front-office-style baseball breakdowns built on public game data. Create a free account or go straight to Pro at ${formatPriceLong(FOUNDING)} or ${formatPriceLong(FOUNDING_MONTHLY)} for founding members (${formatPriceLong(STANDARD)} or ${formatPriceLong(STANDARD_MONTHLY)} after).`,
  path: '/pricing',
})

const FOLLOWS = `${FREE_FOLLOW_LIMITS.players} players, ${FREE_FOLLOW_LIMITS.teams} clubs`

const WHY_FREE = [
  `Build your own My x9Lab board: follow up to ${FREE_FOLLOW_LIMITS.players} players and ${FREE_FOLLOW_LIMITS.teams} clubs.`,
  'Run free post-game Watch Rules for fastball velocity dips (1.5+ mph), new pitch usage, and roster moves.',
  'Open Pitching Lab (Overview, Arsenal, Location Lab, Similar, Levels), Batting Lab, Sequencing, TTO, Situational Craft, and The MLB Test.',
  'Inspect Four-seam and Sweeper movement maps across all 5 pro levels (MLB, AAA, FSL, AFL, Spring).',
  'Read pre-game scout summaries, bullpen availability, postgame recaps, and ask 10 plain-English Statcast questions a day.',
]

const WHY_PRO = [
  'Unlimited player and club follows — track whole rotations, farm systems, or prospect lists with zero caps.',
  'Automated post-game Watch Rules: every outing summed up, pitch-shape drift past his avg line, location shifts, 75+ minor-league prospect alerts, and hitter spray shifts.',
  'Pitch Shape Lab unlocked: all 8 pitch types across 5 levels, 3D Plate View release trajectories, and side-by-side Pitcher Compare.',
  'Full Pitching, Batting & Spray labs: Hot Zone Overlays, Stuff (100 scale), full Sequencing, game-by-game Trends, Career H2H, and individual batted-ball spray charts.',
  'Complete Pre-Game Scout Reports (ABS Challenge Desk, Run Game, Defense, Pitcher Attack, Lineup vs SP, High-Leverage, full Manager Card), Second Look, Trend Explorer, and unlimited Ask the Stats.',
]

const COMPARE: { feature: string; free: string; pro: string }[] = [
  { feature: 'Followed players & clubs (My x9Lab)', free: FOLLOWS, pro: 'Unlimited' },
  { feature: 'Post-game Watch Rules & email alerts', free: 'Velocity dip, new pitch usage & roster moves', pro: 'All rules: shape drift, location, 75+ prospects, spray & outing summaries' },
  { feature: 'Pitch Shape Lab (MLB · AAA · FSL · AFL · Spring)', free: 'Four-seam & Sweeper movement maps', pro: 'All 8 pitch types, 3D Plate View & Multi-Pitcher Compare' },
  { feature: 'Pitching Lab', free: 'Overview, Arsenal, Location Lab, Similar & Levels', pro: 'Plus Hot Zone Overlay, Stuff (100 scale), Sequencing, Trends & H2H' },
  { feature: 'Batting Lab & Spray Lab', free: 'Overview, vs Pitch Type, Location, Contact, Swing, Outcomes, Platoon & Park views', pro: 'Plus Hot Zone Overlay, Sequencing, Trends, H2H & individual Spray charts' },
  { feature: 'Pre-Game Scout Reports', free: 'Club status, Form vs Skill, Bullpen availability & first 3 Manager Card items', pro: 'Full desk: ABS, Run Game, Defense, Splits, Park, Pitcher Attack, Lineup vs SP, Leverage & full Manager Card' },
  { feature: 'Trend Explorer & Second Look', free: 'League overview', pro: 'Full multi-week Trend Explorer & individual pitcher/hitter Second Look' },
  { feature: 'Ask the Stats (plain-English Statcast)', free: '10 a day (5 signed out)', pro: 'Unlimited' },
  { feature: 'Stats leaderboards, dropdown search & graphs', free: 'Unlimited + image downloads', pro: 'Unlimited + image downloads' },
]

const OPENS: { name: string; shows: string; why: string }[] = [
  { name: 'Automated Watch Rules & GM Desk', shows: 'Post-game shape drift, location tightening, hitter spray shifts, and 75+ minor-league prospect grades across unlimited follows.', why: 'Know what changed the morning after every outing without manually checking box scores.' },
  { name: 'All 8 Pitch Types + 3D Plate View', shows: 'Sinkers, Cutters, Sliders, Curveballs, Changeups, and Splitters across 5 levels, plus month-by-month release trajectories and multi-pitcher Compare.', why: 'Spot overlooked MLB and minor-league arms on the exact same movement scale.' },
  { name: 'Hot Zone Overlays & Stuff (100 scale)', shows: 'Where hitters do real damage laid directly over where a pitcher throws, plus 100-scale pitch grading and game-by-game Trends.', why: 'See how a matchup plays out before first pitch, with sample sizes beside every figure.' },
  { name: 'Full Pre-Game Scout Reports & Second Look', shows: 'ABS challenge overturn rates, catcher pop times, pitcher attack matrices, high-leverage bullpen deployment, and Second Look adjustments.', why: 'Every pre-game angle on one clean sheet.' },
  { name: 'Individual Spray Lab & Unlimited Ask', shows: 'Every batted ball mapped against park walls versus xwOBA, plus unlimited plain-English Statcast questions.', why: 'Answer any baseball question in seconds and verify it against the underlying data.' },
]

const FAQ: { q: string; a: string }[] = [
  { q: 'Can I cancel anytime?', a: 'Yes, from your account settings. You keep Pro until the end of the period you paid for.' },
  { q: 'What does Founding mean?', a: `The first ${FOUNDING_LIMIT} subscribers pay ${formatPriceLong(FOUNDING)} or ${formatPriceLong(FOUNDING_MONTHLY)}, and keep that price while they stay continuously subscribed. After that, Pro is ${formatPriceLong(STANDARD)} or ${formatPriceLong(STANDARD_MONTHLY)}. Pro is billed in US dollars.` },
  { q: 'Do I need an account before buying Pro?', a: 'You can do both in one step. Choose Pro on the sign-up page: we email you a one-click sign-in link that opens secure checkout. Or create a free account first and upgrade whenever you are ready.' },
  { q: 'What happens in the off-season?', a: 'Every lab, player page, 5-level pitch map, and your My x9Lab board run on the full season so you can study any pitcher, hitter, or prospect year-round. Game-day scout reports return in spring.' },
  { q: 'Where does the data come from?', a: 'Built on Baseball Savant / Statcast pitch data and the MLB Stats API. Independent, not affiliated with MLB.' },
  { q: 'Is this for betting?', a: 'No. It is baseball information about how players and pitchers perform, with sample sizes on every figure.' },
  { q: 'Can I get a refund?', a: `If something is not right with your subscription, email ${PUBLIC_CONTACT_EMAIL} and we will look at it. You can cancel anytime from your account page.` },
]

const KICKER: React.CSSProperties = {
  margin: '0 0 6px',
  fontSize: 11,
  fontWeight: 800,
  letterSpacing: '.13em',
  color: '#8A8275',
  textTransform: 'uppercase',
}
const MUTED = '#78716C'

export default async function PricingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const cancelled = (await searchParams).checkout === 'cancelled'
  const tier = await getViewerTier()
  const showPrice = tier !== 'anon' || SHOW_PRICE_SIGNED_OUT_ON_PRICING
  const offer = tier !== 'pro' && showPrice ? await getOffer() : null
  const closed = offer?.founding === 'closed'
  const annualPlan = offer?.annual.plan ?? null
  const monthlyPlan = offer?.monthly.plan ?? null

  const priceHeading = closed
    ? `${formatPrice(STANDARD)} or ${formatPrice(STANDARD_MONTHLY)}`
    : `${formatPrice(FOUNDING)} or ${formatPrice(FOUNDING_MONTHLY)}`

  return (
    <main style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)', color: '#1A1A1A' }}>
      <style>{`
        .pr-wrap { width: 100%; box-sizing: border-box; margin: 0 auto; padding: 28px 16px 80px; }
        @media (min-width: 640px) { .pr-wrap { padding: 32px 24px 84px; } }
        @media (min-width: 1024px) { .pr-wrap { padding: 32px 32px 96px; } }
        .pr-panel { background: #FFFFFF; border: 1px solid var(--x9-line, #E8E8ED); border-radius: 6px; padding: 22px 24px; min-width: 0; box-shadow: 0 1px 2px rgba(35,31,27,.03); }
        .pr-plans { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; margin-bottom: 32px; align-items: stretch; }
        .pr-plan { display: flex; flex-direction: column; gap: 14px; }
        .pr-list { margin: 0; padding: 0; list-style: none; }
        .pr-list li { padding: 9px 0; border-top: 1px solid #E7E2D8; font-size: 14px; color: #3A352C; line-height: 1.45; }
        .pr-cmp-th { position: sticky; left: 0; background: #FFFFFF; min-width: 220px; }
        @media (max-width: 639px) {
          .pr-cmp-th { position: static; min-width: 136px; }
        }
        @media (max-width: 820px) {
          .pr-plans { grid-template-columns: minmax(0, 1fr); }
          .pr-panel { padding: 18px; }
        }
      `}</style>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'Pricing', path: '/pricing' }]} />
      <SiteHeader variant="page" />

      <div className="pr-wrap">
        <div style={{ marginBottom: 24 }}>
          <p style={KICKER}>Compare Free &amp; Pro</p>
          <h1 style={{ margin: '0 0 8px', fontSize: 'clamp(30px, 4.6vw, 44px)', fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.05 }}>
            Baseball, read like a front office.
          </h1>
          <p style={{ margin: 0, fontSize: 16, color: '#4A4339', maxWidth: 680, lineHeight: 1.5 }}>
            Open a free account to build your personal watchlist and run free watch rules, or go straight into Pro for unlimited follows, automated post-game shape alerts, and every deep lab.
          </p>
        </div>

        {cancelled && (
          <p role="status" className="pr-panel" style={{ margin: '0 0 20px', fontSize: 14.5, color: '#1A1A1A' }}>
            Checkout was cancelled and nothing was charged. Your free account is ready, and you can upgrade whenever you like.
          </p>
        )}

        {/* 1 & 2: Two side-by-side flat panels — Why create a Free account vs Why go straight to Pro */}
        <section aria-label="Plan comparison overview" className="pr-plans">
          {/* Free Account */}
          <div className="pr-panel pr-plan">
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={KICKER}>01 · Free account</span>
                <span style={{ fontSize: 12, fontWeight: 800, color: MUTED }}>No card needed</span>
              </div>
              <h2 style={{ margin: '2px 0 4px', fontSize: 24, fontWeight: 800, color: '#1A1A1A' }}>
                Why open a Free account
              </h2>
              <p style={{ margin: 0, fontSize: 14, color: '#4A4339', lineHeight: 1.45 }}>
                Your own MLB dashboard, free velocity and roster alerts, and core labs across MLB and four minor-league levels.
              </p>
            </div>

            <ul className="pr-list">
              {WHY_FREE.map(line => <li key={line}>{line}</li>)}
            </ul>

            <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid #E7E2D8', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              {tier === 'anon' ? (
                <>
                  <CreateAccountButton source="pricing_free" label="Create free account →" />
                  <span style={{ fontSize: 12.5, color: MUTED }}>Email magic link · 10 seconds</span>
                </>
              ) : (
                <span style={{ fontSize: 14.5, fontWeight: 800, color: '#1A1A1A' }}>
                  {tier === 'pro' ? 'Included in your Pro plan' : "You're on the Free account"}
                </span>
              )}
            </div>
          </div>

          {/* Pro Account */}
          <div className="pr-panel pr-plan">
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={KICKER}>02 · {closed ? 'Pro' : 'Founding Pro'}</span>
                {tier !== 'pro' && showPrice && (
                  <span style={{ fontSize: 13.5, fontWeight: 800, color: '#1A1A1A', fontVariantNumeric: 'tabular-nums' }}>
                    {priceHeading}
                  </span>
                )}
              </div>
              <h2 style={{ margin: '2px 0 4px', fontSize: 24, fontWeight: 800, color: '#1A1A1A' }}>
                Why go straight into Pro
              </h2>
              <p style={{ margin: 0, fontSize: 14, color: '#4A4339', lineHeight: 1.45 }}>
                Built for serious fans, scouts, collectors, and writers who want automated post-game signals and zero caps from day one.
              </p>
            </div>

            <ul className="pr-list">
              {WHY_PRO.map(line => <li key={line}>{line}</li>)}
            </ul>

            <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid #E7E2D8', display: 'grid', gap: 10 }}>
              {tier === 'pro' ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 15, fontWeight: 800 }}>{"You're on Pro"}</span>
                  <ManageSubscriptionButton style={{ padding: '10px 16px', background: '#FFFFFF', color: '#1A1A1A', border: '1px solid #D6CFC2', borderRadius: 6, fontSize: 14, fontWeight: 800 }} />
                </div>
              ) : showPrice ? (
                <>
                  <div style={{ fontSize: 12.5, color: MUTED, lineHeight: 1.45 }}>
                    {closed
                      ? `Pro is ${formatPriceLong(STANDARD)} or ${formatPriceLong(STANDARD_MONTHLY)} (USD). Cancel anytime.`
                      : `Founding Pro (${formatPriceLong(FOUNDING)} or ${formatPriceLong(FOUNDING_MONTHLY)}, USD) for the first ${FOUNDING_LIMIT} members — your rate stays while continuously subscribed. Standard after: ${formatPrice(STANDARD)} or ${formatPrice(STANDARD_MONTHLY)}.`}
                  </div>
                  {tier === 'member' ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                      {annualPlan && (
                        <ProCheckoutButton interval="year" expect={annualPlan}>
                          {annualPlan === 'founding' ? `Founding Pro, ${formatPrice(FOUNDING)}` : `Pro, ${formatPrice(STANDARD)}`}
                        </ProCheckoutButton>
                      )}
                      {monthlyPlan && (
                        <ProCheckoutButton interval="month" variant="outline" expect={monthlyPlan}>
                          {`Monthly, ${formatPrice(monthlyPlan === 'founding' ? FOUNDING_MONTHLY : STANDARD_MONTHLY)}`}
                        </ProCheckoutButton>
                      )}
                      {!annualPlan && !monthlyPlan && <span style={{ fontSize: 14, color: '#5b5347' }}>Checkout is not open right now.</span>}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                      <CreateAccountButton source="pricing_pro" plan="pro" label="Go straight to Pro →" accent />
                      <Link href="/signup?source=pricing_free" style={{ fontSize: 13.5, fontWeight: 800, color: '#4A4339', textDecoration: 'underline', textUnderlineOffset: 3 }}>
                        Or begin free first
                      </Link>
                    </div>
                  )}
                </>
              ) : (
                <CreateAccountButton source="pricing" label="Create account to see Pro pricing" accent />
              )}
            </div>
          </div>
        </section>

        {/* 3: Feature-by-feature table */}
        <section aria-labelledby="compare-h" className="pr-panel" style={{ marginBottom: 24 }}>
          <h2 id="compare-h" style={KICKER}>Feature breakdown</h2>
          <div style={{ fontSize: 20, fontWeight: 800, marginBottom: 14 }}>Free account vs Pro</div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 560 }}>
              <thead>
                <tr>
                  {['Feature', 'Free account', 'Pro'].map((h, i) => (
                    <th key={h} scope="col" className={i === 0 ? 'pr-cmp-th' : undefined} style={{ textAlign: 'left', fontSize: 12, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: i === 2 ? '#FF5722' : MUTED, padding: '8px 10px', borderBottom: '1px solid #E7E2D8', background: '#FFFFFF' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARE.map(r => (
                  <tr key={r.feature}>
                    <th scope="row" className="pr-cmp-th" style={{ textAlign: 'left', fontSize: 14, fontWeight: 700, padding: '12px 10px', borderBottom: '1px solid #E7E2D8', verticalAlign: 'top', background: '#FFFFFF', color: '#1A1A1A' }}>
                      {r.feature}
                    </th>
                    <td style={{ fontSize: 13.5, padding: '12px 10px', borderBottom: '1px solid #E7E2D8', verticalAlign: 'top', color: '#4A4339', lineHeight: 1.45 }}>
                      {r.free}
                    </td>
                    <td style={{ fontSize: 13.5, fontWeight: 700, padding: '12px 10px', borderBottom: '1px solid #E7E2D8', verticalAlign: 'top', color: '#1A1A1A', lineHeight: 1.45 }}>
                      {r.pro}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 4: What Pro opens — clean hairline rows inside a single flat white panel */}
        <section aria-labelledby="opens-h" className="pr-panel" style={{ marginBottom: 24 }}>
          <h2 id="opens-h" style={KICKER}>Inside the labs</h2>
          <div style={{ fontSize: 20, fontWeight: 800, marginBottom: 10 }}>What opens the moment you go Pro</div>
          {OPENS.map(o => (
            <div key={o.name} style={{ padding: '13px 0', borderTop: '1px solid #E7E2D8' }}>
              <div style={{ fontSize: 15.5, fontWeight: 800, color: '#1A1A1A' }}>{o.name}</div>
              <div style={{ fontSize: 13.5, color: '#3A352C', marginTop: 3, lineHeight: 1.45 }}>{o.shows}</div>
              <div style={{ fontSize: 13, color: MUTED, marginTop: 2, lineHeight: 1.4 }}>{o.why}</div>
            </div>
          ))}
        </section>

        {/* 5: FAQ */}
        <section aria-labelledby="faq-h" className="pr-panel">
          <h2 id="faq-h" style={KICKER}>Questions</h2>
          <div style={{ fontSize: 20, fontWeight: 800, marginBottom: 10 }}>Common questions</div>
          {FAQ.map(f => (
            <div key={f.q} style={{ padding: '12px 0', borderTop: '1px solid #E7E2D8' }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: '#1A1A1A' }}>{f.q}</div>
              <div style={{ fontSize: 13.5, color: '#4A4339', marginTop: 3, lineHeight: 1.48 }}>{f.a}</div>
            </div>
          ))}
        </section>
      </div>
    </main>
  )
}
