'use client'

import { useState } from 'react'
import Link from 'next/link'
import { FREE_LIMITS } from '@/lib/follows/config'
import { signupHref } from '@/lib/site'

const ORANGE = '#FF5722'
const INK = '#1A1A1A'
const BODY = '#4A4339'
const MUTE = '#78716C'
const LINE = '#E7E2D8'
const PEACH = '#FFF5F1'
const PEACH_LINE = '#FFD2C2'

type TabId = 'dashboard' | 'pitching' | 'shape' | 'batting' | 'scout'

type UnlockItem = {
  title: string
  detail: string
  tag: string
}

type ShowcaseTab = {
  id: TabId
  label: string
  headline: string
  summary: string
  freeIncludes: string[]
  proUnlocks: UnlockItem[]
  tryHref: string
  tryLabel: string
}

const TABS: ShowcaseTab[] = [
  {
    id: 'dashboard',
    label: 'Pro GM Dashboard',
    headline: 'Your front-office morning desk, built around your watchlist',
    summary:
      'Remove follow caps and turn My x9Lab into an automated GM board with post-game watch alerts, tracked minor-league prospects, tonight’s openers, and Trend Explorer.',
    freeIncludes: [
      `Follow up to ${FREE_LIMITS.player} players and ${FREE_LIMITS.team} clubs`,
      'Velocity dip, new pitch usage & roster-move watch rules',
      'Roster & form activity feed on your follows',
    ],
    proUnlocks: [
      {
        title: 'Unlimited player & club follows',
        detail: 'Track entire rotations, farm systems, prospect watchlists, or card collections with zero caps.',
        tag: 'NO CAP',
      },
      {
        title: 'Post-game Watch Rules & email alerts',
        detail: 'Every outing summed up (line + shape + location vs season), shape drift past his season avg line, location shifts, hitter spray shifts, and 75+ prospect alerts.',
        tag: 'AUTOMATED',
      },
      {
        title: 'Since You Were Last Here feed',
        detail: 'Exact post-game changes on your followed players with pitch count and sample size right beside every alert.',
        tag: 'LIVE FEED',
      },
      {
        title: 'Trend Explorer & Pitchers Tonight',
        detail: 'Compare multi-week trends across your follows and open tonight’s scheduled openers straight into their scout sheets.',
        tag: 'GM DESK',
      },
    ],
    tryHref: '/me/rules',
    tryLabel: 'Preview Watch Rules builder',
  },
  {
    id: 'pitching',
    label: 'Pitching Lab',
    headline: 'Open every pitcher’s complete scouting profile',
    summary:
      'Every deep tab unlocks immediately on Pro alongside each arm’s arsenal, location, and minor-league history.',
    freeIncludes: [
      'Overview & season snapshot',
      'Arsenal breakdown & Location Lab',
      'Similar Pitchers & Levels view',
    ],
    proUnlocks: [
      {
        title: 'Hot Zone Overlay',
        detail: 'Lay where a pitcher actually throws directly over where hitters produce damage, zone by zone.',
        tag: 'UNLOCKS',
      },
      {
        title: 'Stuff, Command & Overall (100 scale)',
        detail: 'Front-office pitch grading on a 100 scale before small-sample results stabilize.',
        tag: 'UNLOCKS',
      },
      {
        title: 'Full Pitch Sequencing',
        detail: 'Count-by-count mix, transition grids (what follows a fastball or slider), and two-strike finish spots.',
        tag: 'UNLOCKS',
      },
      {
        title: 'Game-by-Game Trends & Career H2H',
        detail: 'Spot velocity fades or new pitch usage outing by outing, plus full career hitter-vs-pitcher history with samples.',
        tag: 'UNLOCKS',
      },
    ],
    tryHref: '/mlb/lab/pitching-lab',
    tryLabel: 'Open Pitching Lab',
  },
  {
    id: 'shape',
    label: 'Pitch Shape Lab',
    headline: 'Every pitch type, 3D plate flight & side-by-side comparison',
    summary:
      'Free opens four-seam fastballs and sweepers. Pro opens all eight pitch types across MLB, AAA, Florida State League, Arizona Fall League, and Spring Training.',
    freeIncludes: [
      'Four-seam fastball & Sweeper movement maps',
      'League whiff heat maps across 5 pro levels',
      'Pitcher lookup & Shape Score overview',
    ],
    proUnlocks: [
      {
        title: 'All 8 pitch types unlocked',
        detail: 'Full movement & whiff maps for Sinkers, Cutters, Sliders, Curveballs, Changeups, and Splitters across all 5 levels.',
        tag: 'ALL PITCHES',
      },
      {
        title: '3D Plate View & release trajectories',
        detail: 'Inspect release-point drift month by month and compare actual pitch flight against zero-spin trajectory.',
        tag: '3D VIEW',
      },
      {
        title: 'Side-by-Side Pitcher Compare',
        detail: 'Compare multiple pitchers’ shapes, movement clouds, and outcomes directly on one league heat map.',
        tag: 'COMPARE',
      },
      {
        title: '5-level prospect discovery',
        detail: 'Compare minor-league pitch shapes in AAA, FSL, AFL, and Spring Training straight against MLB whiff zones.',
        tag: '5 LEVELS',
      },
    ],
    tryHref: '/mlb/lab/pitch-shape',
    tryLabel: 'Open Pitch Shape Lab',
  },
  {
    id: 'batting',
    label: 'Batting & Spray',
    headline: 'See where hitters do real damage — and what xwOBA misses',
    summary:
      'Move beyond basic batting splits into zone overlays, pitcher-attack sequencing, and individual batted-ball spray charts.',
    freeIncludes: [
      'Overview, vs Pitch Type & Location Lab',
      'Contact, Swing, Outcomes, Platoon & Approach',
      'Spray Lab leaderboard, beeswarm & park views',
    ],
    proUnlocks: [
      {
        title: 'Hot Zone Overlay',
        detail: 'Nine-zone damage maps laid next to pitch-location tendencies to spot where a hitter punishes mistakes.',
        tag: 'UNLOCKS',
      },
      {
        title: 'Sequencing & Game-by-Game Trends',
        detail: 'How opposing staffs attack a hitter by count and how his contact metrics move across the season.',
        tag: 'UNLOCKS',
      },
      {
        title: 'Individual Spray Charts & Wall-Scraper Cards',
        detail: 'Every batted ball mapped in Spray Lab showing pulled-air gains and park wall effects vs Statcast xwOBA.',
        tag: 'SPRAY LAB',
      },
      {
        title: 'Career Head-to-Head Matchups',
        detail: 'Full plate-appearance history against specific arms with honest sample counts beside every stat.',
        tag: 'UNLOCKS',
      },
    ],
    tryHref: '/mlb/lab/batting-lab',
    tryLabel: 'Open Batting Lab',
  },
  {
    id: 'scout',
    label: 'Scout Reports & Ask',
    headline: 'Full pre-game intelligence & unlimited plain-English queries',
    summary:
      'Go past the free club status and bullpen summary into every pre-game matchup desk, Second Look adjustments, and unlimited Ask the Stats lookups.',
    freeIncludes: [
      'Club status, Form vs Skill & Bullpen availability',
      'First 3 Manager Card watch-fors per game',
      '10 Ask the Stats questions per day (5 signed out)',
    ],
    proUnlocks: [
      {
        title: 'ABS Challenge Desk & Run Game',
        detail: 'Team & catcher challenge overturn rates, catcher pop times, and stolen-base tendencies before first pitch.',
        tag: 'SCOUT DESK',
      },
      {
        title: 'Pitcher Attack & Lineup vs SP Deep',
        detail: 'Full count-by-pitch matrices, zone clash cards across the lineup, defense/alignment shading, and park factors.',
        tag: 'SCOUT DESK',
      },
      {
        title: 'High-Leverage & Full Manager Card',
        detail: 'How each bullpen deploys with the tying run on, late-and-close splits, and the complete pre-game watch-for sheet.',
        tag: 'LEVERAGE',
      },
      {
        title: 'Second Look Scopes & Unlimited Ask',
        detail: 'Individual pitcher & hitter Second Look adjustment profiles plus unlimited plain-English Statcast queries.',
        tag: 'UNLIMITED',
      },
    ],
    tryHref: '/mlb/scout-reports',
    tryLabel: 'Browse Scout Reports',
  },
]

const WATCHLIST_EXAMPLES = [
  { scope: 'Any follow', rule: 'Every outing summed up with shape & location vs season', badge: 'PRO' },
  { scope: 'Any follow', rule: 'A pitch drifts off its shape past his avg line', badge: 'PRO' },
  { scope: 'Prospects', rule: 'A minor-league pitch grades 75+ against MLB shapes', badge: 'PRO' },
  { scope: 'Any follow', rule: 'Fastball speed dips 1.5 mph or more in an outing', badge: 'FREE' },
]

export default function ProUnlockShowcase({
  mode,
}: {
  mode: 'out' | 'free'
}) {
  const [active, setActive] = useState<TabId>('dashboard')
  const tab = TABS.find(t => t.id === active) ?? TABS[0]

  return (
    <section aria-labelledby="pro-showcase-h" className="pus-wrap">
      <style>{`
        .pus-wrap {
          background: #FFFFFF;
          border: 1px solid ${LINE};
          border-radius: 6px;
          padding: 20px 22px;
          min-width: 0;
        }
        .pus-head {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          gap: 12px 20px;
          flex-wrap: wrap;
          margin-bottom: 14px;
        }
        .pus-tabs {
          display: flex;
          gap: 4px;
          flex-wrap: wrap;
          border-bottom: 1px solid ${LINE};
          margin-bottom: 18px;
        }
        .pus-tab {
          appearance: none;
          border: 0;
          border-bottom: 2.5px solid transparent;
          background: transparent;
          color: ${MUTE};
          padding: 9px 12px 10px;
          font: inherit;
          font-size: 13px;
          font-weight: 800;
          cursor: pointer;
          white-space: nowrap;
        }
        .pus-tab:hover { color: ${INK}; }
        .pus-tab[aria-selected="true"] {
          color: ${INK};
          border-bottom-color: ${ORANGE};
        }
        .pus-body {
          display: grid;
          grid-template-columns: minmax(0, 1.35fr) minmax(260px, 0.85fr);
          gap: 20px 26px;
          align-items: start;
        }
        .pus-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px 18px;
        }
        .pus-item {
          padding-top: 11px;
          border-top: 1px solid ${LINE};
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .pus-side {
          padding-left: 22px;
          border-left: 1px solid ${LINE};
          display: grid;
          gap: 16px;
        }
        .pus-btn-row {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
          align-items: center;
        }
        @media (max-width: 1040px) {
          .pus-body { grid-template-columns: minmax(0, 1fr); }
          .pus-side { padding-left: 0; border-left: 0; padding-top: 16px; border-top: 1px solid ${LINE}; }
        }
        @media (max-width: 640px) {
          .pus-wrap { padding: 16px; }
          .pus-grid { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>

      <div className="pus-head">
        <div>
          <p style={{ margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: ORANGE }}>
            {mode === 'free' ? 'Inside Pro · Unlock your account' : 'Free account vs Pro'}
          </p>
          <h2 id="pro-showcase-h" style={{ margin: '3px 0 0', fontSize: 'clamp(20px, 2.3vw, 25px)', fontWeight: 800, letterSpacing: '-0.015em', color: INK }}>
            What opens the moment you go Pro
          </h2>
        </div>
        <div className="pus-btn-row">
          {mode === 'out' && (
            <Link
              href={signupHref('v2_showcase_free')}
              style={{ padding: '9px 14px', background: '#FFFFFF', color: INK, border: '1px solid #D6CFC2', borderRadius: 6, fontSize: 13, fontWeight: 800, textDecoration: 'none' }}
            >
              Create free account
            </Link>
          )}
          <Link
            href="/pricing"
            style={{ padding: '9px 15px', background: ORANGE, color: '#FFFFFF', border: `1px solid ${ORANGE}`, borderRadius: 6, fontSize: 13, fontWeight: 800, textDecoration: 'none' }}
          >
            Compare Free &amp; Pro →
          </Link>
        </div>
      </div>

      <div role="tablist" aria-label="Pro feature areas" className="pus-tabs">
        {TABS.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === active}
            className="pus-tab"
            onClick={() => setActive(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="pus-body" role="tabpanel">
        {/* Left: Flat hairline-divided unlocks */}
        <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: INK }}>{tab.headline}</h3>
            <p style={{ margin: '4px 0 0', fontSize: 13.5, color: BODY, lineHeight: 1.5 }}>{tab.summary}</p>
          </div>

          <div className="pus-grid">
            {tab.proUnlocks.map(item => (
              <div key={item.title} className="pus-item">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: INK }}>{item.title}</span>
                  <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.08em', padding: '2px 6px', borderRadius: 4, background: '#F4F1EA', color: MUTE, flexShrink: 0 }}>
                    {item.tag}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: BODY, lineHeight: 1.45 }}>{item.detail}</p>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', paddingTop: 4 }}>
            <Link href={tab.tryHref} style={{ fontSize: 13.5, fontWeight: 800, color: ORANGE, textDecoration: 'none' }}>
              {tab.tryLabel} →
            </Link>
            <span style={{ fontSize: 12, color: MUTE }}>
              Sample sizes appear beside every figure.
            </span>
          </div>
        </div>

        {/* Right: Clean hairline column — zero nested boxes */}
        <aside className="pus-side" aria-label="Included on free and sample watch rules">
          <div>
            <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: MUTE }}>
              Already included on Free
            </span>
            <ul style={{ margin: '8px 0 0', paddingLeft: 16, display: 'grid', gap: 5, fontSize: 13, color: BODY, lineHeight: 1.42 }}>
              {tab.freeIncludes.map(line => <li key={line}>{line}</li>)}
            </ul>
          </div>

          <div style={{ paddingTop: 14, borderTop: `1px solid ${LINE}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: MUTE }}>
                Sample post-game Watch Rules
              </span>
            </div>
            <div>
              {WATCHLIST_EXAMPLES.map(w => (
                <div key={w.rule} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, padding: '7px 0', borderTop: `1px solid ${LINE}` }}>
                  <span style={{ fontSize: 12.5, color: BODY, lineHeight: 1.38 }}>
                    <b style={{ color: INK }}>{w.scope}:</b> {w.rule}
                  </span>
                  <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.08em', padding: '1px 5px', borderRadius: 4, background: '#F4F1EA', color: w.badge === 'PRO' ? INK : MUTE, flexShrink: 0 }}>
                    {w.badge}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <Link
            href="/pricing"
            style={{ display: 'block', textAlign: 'center', padding: '10px 15px', background: ORANGE, color: '#FFFFFF', borderRadius: 6, fontSize: 13.5, fontWeight: 800, textDecoration: 'none' }}
          >
            Upgrade to Pro →
          </Link>
        </aside>
      </div>
    </section>
  )
}
