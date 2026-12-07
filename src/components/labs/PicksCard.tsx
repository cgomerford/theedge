import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { latestSeason, type PickedPlayer } from '@/lib/labs/player-picks'

// The "ten to explore" card on the Pitching Lab and Batting Lab homes: ten real players,
// each a circular-headshot card that opens that player's lab. Matches the cream-and-orange team workspace.

const LINE = '#E7E2D8'
const CREAM = '#FAF8F3'
const INK = '#231F1B'
const MUTE = '#7B7266'
const ORANGE = '#FF5722'
const ORANGE_TEXT = '#C83B0E'
const ORANGE_TINT = '#FFF2EC'

export default function PicksCard({ players, noun, hrefBase }: { players: PickedPlayer[]; noun: 'pitchers' | 'hitters'; hrefBase: string }) {
  if (players.length === 0) return null
  return (
    <section
      style={{
        background: '#FFFFFF',
        border: `1px solid ${LINE}`,
        borderRadius: 12,
        padding: 22,
        boxShadow: '0 8px 26px rgba(92, 68, 42, 0.045)',
        minWidth: 0,
      }}
      aria-label={`${noun} to explore`}
    >
      <style>{`
        .lp-pick-card {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 11px 13px;
          border: 1px solid ${LINE};
          border-radius: 10px;
          color: ${INK};
          text-decoration: none;
          background: ${CREAM};
          min-width: 0;
          transition: border-color 150ms cubic-bezier(0.23, 1, 0.32, 1), transform 150ms cubic-bezier(0.23, 1, 0.32, 1), background-color 150ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        @media (hover: hover) and (pointer: fine) {
          .lp-pick-card:hover {
            border-color: ${ORANGE};
            background: ${ORANGE_TINT};
            transform: translateY(-1px);
          }
        }
        .lp-pick-card:focus-visible {
          outline: 2px solid ${ORANGE};
          outline-offset: 2px;
        }
        @media (prefers-reduced-motion: reduce) {
          .lp-pick-card { transition: none; }
          .lp-pick-card:hover { transform: none; }
        }
      `}</style>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
            Explore · {latestSeason()} season
          </div>
          <h2 style={{ margin: '3px 0 0', fontSize: 19, fontWeight: 800, color: INK }}>
            Ten {noun} to open right now
          </h2>
        </div>
        <span style={{ fontSize: 12.5, color: MUTE }}>Refreshes every 30 minutes · search above for anyone else</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
        {players.map(p => (
          <Link key={p.id} href={`${hrefBase}/${p.id}`} className="lp-pick-card">
            <span style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
              <Headshot id={p.id} name={p.name} size={48} />
              <span style={{ minWidth: 0 }}>
                <b style={{ display: 'block', fontSize: 15, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</b>
                <span style={{ display: 'block', fontSize: 12, color: MUTE, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {[p.team, p.detail].filter(Boolean).join(' · ')}
                </span>
              </span>
            </span>
            <span style={{ fontSize: 12.5, fontWeight: 800, color: ORANGE_TEXT, flexShrink: 0 }}>Lab →</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
