import { Countdown } from '@/components/called-shot/Mine'
import type { Opener } from '@/lib/called-shot/daily'
import { TEN } from '@/lib/called-shot/rules'

// The front page is the first question of the day: you're the catcher, what do you call? Tapping a pitch carries it into the game as the first call
// (/called-shot/play?call=FF), after the briefing and the look at the hitter. Names and colours match NAME and COL in games/called-shot/src/game.js.
const PITCH: Record<string, [string, string]> = {
  FF: ['Four-seam', '#C8432B'], SI: ['Sinker', '#A8371F'], FC: ['Cutter', '#AD5640'], SL: ['Slider', '#9A6B00'], ST: ['Sweeper', '#8A5A1E'], SV: ['Slurve', '#7D5700'],
  CU: ['Curveball', '#2F73C0'], KC: ['Knuckle curve', '#245A99'], CH: ['Changeup', '#1B8463'], FS: ['Splitter', '#11674C'],
}
const OUTS = ['nobody out', 'one out', 'two outs'], BASE = ['first', 'second', 'third']

export default function Opening({ o, play, made, points, next }: { o: Opener; play: string; made: number; points: number; next: number }) {
  const men = o.on.map((v, i) => (v ? BASE[i] : '')).filter(Boolean), done = made >= TEN
  return (
    <section className="cs-w cs-open" aria-label="Today’s first pitch">
      <div className="cs-q">
        <p>{done ? 'Today’s ten is done.' : made ? <>You’re catching <b>{o.pitcher}</b>.</> : <>{o.year}, {OUTS[o.outs]}{men.length ? `, man on ${men.join(' and ')}` : ''}, first pitch.<br />You’re catching <b>{o.pitcher}</b>. <b>{o.batter}</b> is up.</>}</p>
        <h1>{done ? `You scored ${points}` : made ? `Pitch ${made + 1} is waiting` : 'What do you call?'}</h1>
        <p className="how">{done ? <Countdown to={next} /> : made ? `${points} points so far, ${TEN - made} to go.` : <>Bars show what he usually throws here. Pick a pitch, then <b>choose where it goes.</b></>}</p>
      </div>
      {/* the game is its own document, so these are full page loads */}
      {made ? <div className="cs-an"><a className="cs-btn go big" href={play}>{done ? 'See your result' : 'Carry on'}</a></div>
        : <div className={`cs-an${o.shares.length > 3 ? ' many' : ''}`}>{o.shares.map(([t, n]) => <a key={t} className="ans" href={`${play}${play.includes('?') ? '&' : '?'}call=${t}`} style={{ background: PITCH[t]?.[1] ?? '#5B5347' }}><u style={{ width: `${n}%` }} aria-hidden="true" /><b>{PITCH[t]?.[0] ?? t}</b><span>{n}%</span></a>)}</div>}
    </section>
  )
}
