import type { Metadata } from 'next'
import Link from 'next/link'
import { BreadcrumbSchema, FAQSchema, VideoGameSchema } from '@/components/StructuredData'
import Boards from '@/components/called-shot/Boards'
import { MyWeek } from '@/components/called-shot/Mine'
import Opening from '@/components/called-shot/Opening'
import { FAQ, LESSONS, MODES } from '@/lib/called-shot/copy'
import { HOLDS, openerOf } from '@/lib/called-shot/daily'
import { dayOf, nextTenAt } from '@/lib/called-shot/day'
import { LEVEL, TEN } from '@/lib/called-shot/rules'
import { MIN_DAYS, boardOf, findRun, helped, myDays, nameOf } from '@/lib/called-shot/store'
import { getVisitor } from '@/lib/called-shot/visitor'
import { pageMeta } from '@/lib/seo'

export const metadata: Metadata = pageMeta({
  title: 'Called Shot: the daily baseball pitch-calling game',
  description: 'You’re the catcher. Call ten real big-league pitches a day, see what the pitcher really threw, and take your score to the leaderboard. Free, in your browser.',
  path: '/called-shot', image: { path: '/called-shot/media/share.png', alt: 'Called Shot, the daily baseball pitch-calling game: a target on the strike zone, seen from behind the plate' },
})
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** ?vs=Ann-460-20261224 from a friend's link. Only shown to the person who opened it. */
function dareOf(vs: unknown, today: string) {
  const m = typeof vs === 'string' ? /^([A-Za-z0-9]{1,16})-(\d{1,4})-(\d{4})(\d\d)(\d\d)$/.exec(vs) : null; if (!m || +m[2] > 1000 || +m[2] % 10) return null
  return { name: m[1], pts: +m[2], today: `${m[3]}-${m[4]}-${m[5]}` === today, vs: m[0] }
}
export default async function CalledShotHome({ searchParams }: Props) {
  const sp = await searchParams, today = dayOf(), who = await getVisitor(), pro = who.tier === 'pro', signedIn = !!who.id
  const { run } = await findRun(today, who.run, who.id)
  const [board, mine, name] = await Promise.all([boardOf('today', who.id, helped(run)), who.id ? myDays(who.id, today) : null, who.id ? nameOf(who.id) : null])
  const made = run?.calls.length ?? 0, dare = dareOf(sp.vs, today), wanted = MODES.find(x => x.key === sp.for)
  const play = `/called-shot/play${dare?.today ? `?vs=${dare.vs}` : ''}`, signup = '/signup?source=called-shot&return_to=' + encodeURIComponent(run ? `/called-shot/leaderboard?claim=${run.id}` : '/called-shot')
  const days = Object.fromEntries((mine?.days ?? []).map(d => [d.day, d.p.flat().reduce((a, b) => a + b, 0)]))
  return (
    <>
      <VideoGameSchema name="Called Shot" path="/called-shot" image="/called-shot/media/share.png" description="A daily baseball game. You are the catcher: call ten real big-league pitches, then see what the pitcher really threw." />
      <BreadcrumbSchema items={[{ name: 'x9Lab', path: '/' }, { name: 'Called Shot', path: '/called-shot' }]} />
      <FAQSchema items={FAQ} />

      {dare && <div className="cs-w cs-dared"><p className="cs-dare">{dare.today ? <>{dare.name} got {dare.pts} calling today’s pitches. Same ten. <a className="txt" href={play}>Can you beat it?</a></> : `${dare.name}’s link was for another day. Today’s ten is new for both of you.`}</p></div>}
      <Opening o={openerOf(today)} play={play} made={run?.done ? TEN : made} points={run?.points ?? 0} next={nextTenAt().getTime()} />

      <div className="cs-w cs-main">
        <section aria-labelledby="turn">
          <h2 id="turn">Two choices, a hundred points</h2>
          <p className="cs-lead">Each pitch is worth up to 100: 50 for the right pitch, 50 for the right spot. The nearer you are, the more you score. New to it? Play with PitchCom, and a voice narrows it to two pitches and tells you where to look.</p>
          <ol className="cs-turns">
            {([['scout', 'Read the hitter', 'Red is where he hits it hard. You get eight seconds, or as long as you want if you reopen it.'], ['spot', 'Choose a pitch, then a spot', 'Go with what he usually throws in this count, or trust your gut.'], ['result', 'See what he really threw', 'The real pitch, the real swing, and what happened that day.']] as const).map(([img, h, p], i) => (
              <li key={img}><div className="cs-shot">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/called-shot/media/${img}.webp`} alt={`Called Shot on a phone: ${h.toLowerCase()}`} width={640} height={1280} loading="lazy" /></div>
                <div><h3><span className="cs-n">{i + 1}</span>{h}</h3><p>{p}</p></div></li>
            ))}
          </ol>
          <p style={{ marginTop: 22 }}><Link href="/called-shot/guide">Read the full guide</Link></p>
        </section>
        <aside className="cs-side">
          <Boards today={board} signedIn={signedIn} name={name} signup={signup} played={!!run?.done} pc={helped(run)} minDays={MIN_DAYS} small />
          <MyWeek days={days} streak={mine?.streak ?? 0} today={today} signedIn={signedIn} />
          <section className="cs-card levels"><h3>What a score earns</h3><table className="cs-tab"><thead><tr><th>Level</th><th>From</th></tr></thead><tbody>{LEVEL.map(([n, l]) => <tr key={l}><td>{l}</td><td>{n}</td></tr>)}</tbody></table></section>
        </aside>
      </div>

      <section className="cs-band" id="pro" aria-labelledby="modes"><div className="cs-w">
        <h2 id="modes">When ten isn’t enough{!pro && <span className="cs-pro">Pro</span>}</h2>
        <p className="cs-lead">{wanted && !pro ? <><b>{wanted.name}</b> is for x9Lab Pro members. </> : null}{pro ? `Every at-bat we hold, from ${HOLDS.from} to ${HOLDS.to}, whenever you like.` : `The daily ten is always free. Pro opens the rest of the at-bats, from ${HOLDS.from} to ${HOLDS.to}, along with every x9Lab tool.`}</p>
        <ul className="cs-modes">
          {MODES.map(x => <li key={x.key}><h3>{x.name}</h3><p>{x.what}</p>{pro ? <a className="cs-btn" href={`/called-shot/play?mode=${x.key}`}>Play</a> : null}</li>)}
        </ul>
        {!pro && <Link className="cs-btn go" href="/pricing?source=called-shot">See x9Lab Pro</Link>}
      </div></section>

      <section className="cs-band" aria-labelledby="learn"><div className="cs-w">
        <h2 id="learn">Learn to call a game</h2>
        <p className="cs-lead">After each hitter you get one lesson about pitch sequencing, measured from the pitches you just saw. There are ten to collect.</p>
        <ul className="cs-learn">{LESSONS.map(([h, p]) => <li key={h}><h3>{h}</h3><p>{p}</p></li>)}</ul>
      </div></section>

      <section className="cs-band" aria-labelledby="faq"><div className="cs-w cs-ask">
        <div><h2 id="faq">Questions</h2><Link className="cs-btn" href="/called-shot/guide">Read the full guide</Link></div>
        <div className="cs-faq">{FAQ.map(f => <details key={f.question}><summary>{f.question}</summary><p>{f.answer}</p></details>)}</div>
      </div></section>
    </>
  )
}
