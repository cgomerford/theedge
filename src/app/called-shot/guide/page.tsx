import type { Metadata } from 'next'
import Link from 'next/link'
import { BreadcrumbSchema } from '@/components/StructuredData'
import { LESSONS, MODES } from '@/lib/called-shot/copy'
import { HOLDS } from '@/lib/called-shot/daily'
import { LEVEL, PERFECT, RIGHT, RINGS, SAME } from '@/lib/called-shot/rules'
import { MIN_DAYS } from '@/lib/called-shot/store'
import { pageMeta } from '@/lib/seo'

export const metadata: Metadata = pageMeta({
  title: 'How to play Called Shot, and how to call a pitch',
  description: 'A step-by-step guide to Called Shot: reading the scout report, choosing a pitch and a location, how points are scored, the leaderboards, and ten lessons in pitch sequencing.',
  path: '/called-shot/guide', image: { path: '/called-shot/media/share.png', alt: 'Called Shot, the daily baseball pitch-calling game' }, type: 'article',
})
const STEPS: [string, string, string][] = [
  ['scene', 'Know the situation', 'A new hitter steps in. You see who he is, the runners, the outs, the score and the count. Men on base are named on the diamond.'],
  ['replay', 'Watch what came before', 'If he has already seen some pitches, they replay first, numbered, with the result of each. What he has just seen changes what should come next.'],
  ['scout', 'Read the scout report', 'The numbers on the zone are the share of his swings he hits hard there. Red is good for him, blue is good for you. “Stay away” and “Attack” give you the short version.'],
  ['pitch', 'Choose your pitch', 'Each button is a pitch this pitcher throws, with its speed. The percentage is how often he goes to it in this count.'],
  ['spot', 'Choose your location', 'On a phone, touch the zone, slide to where the ball will cross, and let go. On a computer, click the spot. Then he throws.'],
  ['result', 'See what he really threw', 'Your target, his pitch, and your points. Below it: what happened on the field, and what the data would have called.'],
]
const TOC: [string, string][] = [['turn', 'Your turn, step by step'], ['points', 'How points work'], ['daily', 'Today’s ten'], ['pitchcom', 'Beginner mode: PitchCom'], ['boards', 'The leaderboards'], ['data', 'Beating the data'], ['lessons', 'Ten lessons in calling a game'], ['modes', 'Practice modes'], ['real', 'What’s real and what’s drawn'], ['credits', 'Credits']]

function Rings() {
  const K = 7.6
  return (
    <svg viewBox="0 0 300 300" role="img" aria-label="The target. 50 points in the middle, then 40, 30, 20 and 10 further out.">
      {[...RINGS].reverse().map(([r, n], i) => <g key={r}><circle cx="150" cy="150" r={r * K} fill={['#FFFFFF', '#FFF4EF', '#FCE4DA', '#F8CDBC', '#FF5722'][i]} stroke="#F2D8CC" strokeWidth="1.5" /><text x="150" y={r === 3 ? 157 : 150 - r * K + 17} textAnchor="middle" fontSize={r === 3 ? 20 : 14} fontWeight="900" fill={r === 3 ? '#fff' : '#C83B0E'}>{n}</text></g>)}
    </svg>
  )
}
export default function GuidePage() {
  return (
    <div className="cs-w cs-guide">
      <BreadcrumbSchema items={[{ name: 'x9Lab', path: '/' }, { name: 'Called Shot', path: '/called-shot' }, { name: 'How to play', path: '/called-shot/guide' }]} />
      <div>
        <header><h1>How to play</h1><p className="cs-lead">You’re the catcher. Before every pitch in a big-league game, somebody decides what to throw and where. For ten pitches a day, that’s you. Then you find out what he really threw.</p>
          <p style={{ marginTop: 18 }}><a className="cs-btn go" href="/called-shot/play">Play today’s ten</a></p></header>

        <section id="turn"><h2>Your turn, step by step</h2>
          <p>These pictures are from one real at-bat: Jacob deGrom to Aaron Hicks, two outs, a man on first, in 2018.</p>
          <ol className="cs-steps">{STEPS.map(([img, h, p], i) => <li key={img}><div className="cs-shot">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/called-shot/media/${img}.webp`} alt={`Step ${i + 1}, ${h.toLowerCase()}`} width={640} height={1280} loading="lazy" /></div><div><h3><span className="cs-n">{i + 1}</span>{h}</h3><p>{p}</p></div></li>)}</ol>
        </section>

        <section id="points"><h2>How points work</h2>
          <p>Every pitch is worth up to 100 points: half for the pitch, half for the spot. Ten pitches make a day’s round, so the most you can score is 1,000.</p>
          <div className="cs-points"><Rings /><div>
            <table className="cs-tab"><thead><tr><th>Your pitch</th><th>Points</th></tr></thead><tbody><tr><td>The right pitch</td><td>{RIGHT}</td></tr><tr><td>The same kind of pitch</td><td>{SAME}</td></tr><tr><td>A different kind</td><td>0</td></tr></tbody></table>
            <table className="cs-tab" style={{ marginTop: 20 }}><thead><tr><th>From your target to where it crossed</th><th>Points</th></tr></thead><tbody>{RINGS.map(([r, n]) => <tr key={r}><td>Within {r} inches</td><td>{n}</td></tr>)}</tbody></table>
          </div></div>
          <p>There are three kinds of pitch. <b>Fastballs</b>: four-seam, sinker and cutter. <b>Breaking balls</b>: slider, sweeper, curveball, knuckle curve and slurve. <b>Slower pitches</b>: changeup and splitter. A pitch worth {PERFECT} or more is a perfect call.</p>
          <p>Your day’s total earns a level: {LEVEL.map(([n, l], i) => <span key={l}>{i ? (i === LEVEL.length - 1 ? ' and ' : ', ') : ''}<b>{l}</b>{n ? ` from ${n}` : ' below that'}</span>)}.</p>
        </section>

        <section id="daily"><h2>Today’s ten</h2>
          <p>One pitcher, one real game, ten pitches, the same for everyone. It opens with one or two whole at-bats, from the first pitch. Then come the big moments: the last pitch of an at-bat, with two strikes or three balls.</p>
          <p>You get one go. Close the page halfway and you carry on from the same pitch when you come back. A new ten arrives at midnight in New York.</p>
          <p>Your call goes to our server before it tells you what was thrown, so nobody can change a call after seeing the answer.</p>
        </section>

        <section id="pitchcom"><h2>Beginner mode: PitchCom</h2>
          <p>Big-league catchers use PitchCom, a small radio that says the call in the pitcher’s ear. In beginner mode it helps you. Before each pitch, a voice gives you two pitches and a place to look, like “Most likely four-seam. Watch for the cutter. Up high.”</p>
          <p>The first is the pitch he has thrown most in this count, with how often. What he really threw is always one of the two, but PitchCom doesn’t say which. The first one is right about as often as its percentage says, so the choice is yours.</p>
          <p>Where to look is always right too, but it’s only a part of the zone: up high, down low, inside, outside or over the middle. A dashed box marks it while you place your target.</p>
          <p>It’s free. Choose “Play with PitchCom” before you begin, or press the PitchCom button during a pitch. Make sure your sound is on. If it helps with even one pitch, that day’s round goes on the PitchCom leaderboard, not the main one. Your streak counts either way.</p>
          <p>With beginner mode off, you hear your own call go out to the pitcher instead. The mute button turns all of it off.</p>
        </section>

        <section id="boards"><h2>The leaderboards</h2>
          <p>Anyone can play. To put a score on the board you need a free x9Lab account and a name of your choosing. We never show your email address.</p>
          <p><b>Today</b> ranks everyone’s score on the same ten. <b>This week</b> adds up your days from Monday to Sunday. <b>Season</b> has three boards: best average for anyone with {MIN_DAYS} days or more, longest run of days in a row, and most perfect calls. Rounds played with PitchCom are ranked on boards of their own, and streaks count both.</p>
          <p><Link href="/called-shot/leaderboard">See the leaderboards</Link></p>
        </section>

        <section id="data"><h2>Beating the data</h2>
          <p>Your rival is a simple one. For every pitch, the data calls what this pitcher threw most often in that count to hitters on that side of the plate, at his usual spot. It is scored exactly as you are: up to 50 points for the pitch and up to 50 for the spot. It only knows the pitches he had thrown before that day in that season.</p>
          <p>It’s a good guide and it’s often wrong, because a pitcher who always threw the obvious pitch wouldn’t last. That gap is where a catcher earns the job.</p>
        </section>

        <section id="lessons"><h2>Ten lessons in calling a game</h2>
          <p>Pitch sequencing is the order pitches are thrown in, and why. After each hitter, Called Shot shows you one idea from the at-bat you just called. These are the ten.</p>
          <ul className="cs-learn">{LESSONS.map(([h, p]) => <li key={h}><h3>{h}</h3><p>{p}</p></li>)}</ul>
        </section>

        <section id="modes"><h2>Practice modes<span className="cs-pro">Pro</span></h2>
          <p>x9Lab Pro members can play as much as they like, with {HOLDS.atBats} at-bats from {HOLDS.games} games.</p>
          <ul className="cs-learn">{MODES.map(m => <li key={m.key}><h3>{m.name}</h3><p>{m.what}</p></li>)}</ul>
          <p><Link href="/pricing?source=called-shot">See x9Lab Pro</Link></p>
        </section>

        <section id="real" className="cs-fine"><h2>What’s real and what’s drawn</h2>
          <p><b>The pitches are real</b>, in the real order: hitter, runners, outs, count, score, swing and result. The game holds {HOLDS.pitches.toLocaleString('en-US')} of them, from {HOLDS.from} to {HOLDS.to}.</p>
          <p><b>The scout’s zones</b> show the share of a hitter’s swings hit at 95 mph or more in each part of the zone, against this pitcher’s throwing hand, that season and the one before. For games before 2026 they stop the day before the game. Boxes with fewer than 5 swings are left grey. Small samples are pulled toward the league’s figure for that box: (his count + {HOLDS.shrink} × the league rate) ÷ (his swings + {HOLDS.shrink}).</p>
          <p><b>The ball’s flight</b> uses the pitch’s real crossing point and speed, with the pitcher’s average break for that pitch. It takes a little longer to reach you than in real life, so you can follow it.</p>
          <p><b>The players are drawn.</b> They’re our own 3D figures, not likenesses. Everyone has the same body, face and skin tone, in his club’s colours, with his real name and number. The pitcher is at his listed height and lets go from his real average release point.</p>
          <p><b>The park</b> is our own 3D model of Citizens Bank Park, built from parts at sizes measured in the City of Philadelphia’s 2022 laser scan, with the listed fence line. Colours, crowd, hedge, boards, clock, bell sign, flags, sky and the buildings beyond are drawn. Every game is played there, wherever it really happened.</p>
        </section>

        <section id="credits" className="cs-fine"><h2>Credits</h2>
          <p>Pitch data: Baseball Savant and the MLB Stats API. Park scan: City of Philadelphia, 2022, through NOAA. Fence outline: GeomMLBStadiums, © 2018 Ben Dilday, MIT licence. Body shape: MakeHuman base mesh, CC0. 3D library: three.js, MIT licence.</p>
          <p>Crowd and bat sounds are real recordings from Target Field (bmadore), Busch Stadium (tylermyers1992) and Fenway Park (Douglas711). The glove (MPooman), the unhappy crowd (craigsmith) and the radio beep (chungus43A) are real too. All are from Freesound, CC0. The PitchCom voice is text-to-speech, made with Kokoro.</p>
          <p>Called Shot is made by <Link href="/">x9Lab</Link>. It is independent and not affiliated with MLB.</p>
        </section>
      </div>
      <nav className="cs-toc" aria-label="On this page">{TOC.map(([id, l]) => <a key={id} href={'#' + id}>{l}</a>)}</nav>
    </div>
  )
}
