// src/components/mlb-hub/AccountTiers.tsx
//
// "What an account gets you", for signed-out visitors only (the page decides: it is the same HTML for everyone and the signed-in band takes over for people with an account). Three tiles: no account,
// a free account, Pro. Every limit comes from a constant (follows: FREE_LIMITS; Ask the stats: ASK_LOOKUPS_PER_DAY and _SIGNED_IN), so the page cannot drift from the product, and each line is a feature
// listed on /pricing today. No price and no plan name beyond "Pro": signed-out visitors see no price anywhere (src/lib/pricing.ts). The one button here goes to signupHref('mlb_hub_tiers').
// Server component, no data, no viewer.
import { FREE_LIMITS } from '@/lib/follows/config'
import { ASK_LOOKUPS_PER_DAY, ASK_LOOKUPS_PER_DAY_SIGNED_IN } from '@/lib/ask-lookups'
import { signupHref } from '@/lib/site'
import { PEACH, PEACH_LINE, RUST } from './style'

const TILES: { kicker: string; text: string; pro?: boolean }[] = [
  { kicker: 'Free, no account', text: `Look up any player or team, search the stats and leaderboards, ask the stats ${ASK_LOOKUPS_PER_DAY} questions a day, and watch live games pitch by pitch.` },
  { kicker: 'Free account', text: `Follow up to ${FREE_LIMITS.player} players and ${FREE_LIMITS.team} teams on your own page, read every scout report, open one full deep look a day, and ask ${ASK_LOOKUPS_PER_DAY_SIGNED_IN} questions a day.` },
  { kicker: 'Pro', pro: true, text: 'Every deep module for every player, Batting Lab sequencing, trends and career head-to-head, questions with no daily limit, and club and player filters on live games.' },
]

export default function AccountTiers() {
  return (
    <section aria-labelledby="hub-tiers-h" style={{ background: PEACH, border: `1px solid ${PEACH_LINE}`, borderRadius: 6, padding: '22px 24px' }}>
      <style>{`
        .hub-tiers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
        @media (max-width:900px){.hub-tiers{grid-template-columns:minmax(0,1fr)}}
      `}</style>
      <h2 id="hub-tiers-h" style={{ margin: '0 0 14px', fontSize: 28, fontWeight: 800, letterSpacing: '-0.01em' }}>What an account gets you</h2>
      <div className="hub-tiers">
        {TILES.map(t => (
          <div key={t.kicker} style={{ background: '#fff', border: `${t.pro ? 2 : 1}px solid ${t.pro ? RUST : '#e7e2d8'}`, borderRadius: 6, padding: '14px 16px', minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: '#5b5347' }}>{t.kicker}</div>
            <p style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.45, color: '#1A1A1A' }}>{t.text}</p>
          </div>
        ))}
      </div>
      <a href={signupHref('mlb_hub_tiers')} style={{ display: 'inline-block', marginTop: 16, background: RUST, color: '#fff', fontWeight: 800, fontSize: 15, padding: '12px 22px', borderRadius: 6, textDecoration: 'none' }}>Create a free account</a>
    </section>
  )
}
