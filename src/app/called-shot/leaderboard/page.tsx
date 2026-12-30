import type { Metadata } from 'next'
import { BreadcrumbSchema } from '@/components/StructuredData'
import Boards from '@/components/called-shot/Boards'
import { MyWeek } from '@/components/called-shot/Mine'
import { dayOf, niceDay, shift } from '@/lib/called-shot/day'
import { LEVEL, TEN } from '@/lib/called-shot/rules'
import { MIN_DAYS, boardOf, findRun, helped, myDays, nameOf } from '@/lib/called-shot/store'
import { getVisitor } from '@/lib/called-shot/visitor'
import { pageMeta } from '@/lib/seo'

export const metadata: Metadata = pageMeta({
  title: 'Called Shot leaderboard: today, this week and the season',
  description: 'Today’s best scores in Called Shot, the daily baseball pitch-calling game, with weekly totals, season averages, longest streaks and most perfect calls.',
  path: '/called-shot/leaderboard', image: { path: '/called-shot/media/share.png', alt: 'Called Shot, the daily baseball pitch-calling game' },
})
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams, today = dayOf(), who = await getVisitor(), claim = typeof sp.claim === 'string' && UUID.test(sp.claim) ? sp.claim : null
  // Back from the sign-in email, perhaps on another device: the round they played signed out becomes theirs (today's, or last night's)
  if (who.id && claim) await findRun(shift(today, -1), claim, who.id)
  const { run } = await findRun(today, (who.id && claim) || who.run, who.id)
  const [board, mine, name] = await Promise.all([boardOf('today', who.id, helped(run)), who.id ? myDays(who.id, today) : null, who.id ? nameOf(who.id) : null])
  const signup = '/signup?source=called-shot&return_to=' + encodeURIComponent(run ? `/called-shot/leaderboard?claim=${run.id}` : '/called-shot/leaderboard')
  const days = Object.fromEntries((mine?.days ?? []).map(d => [d.day, d.p.flat().reduce((a, b) => a + b, 0)]))
  return (
    <div className="cs-w cs-lb">
      <BreadcrumbSchema items={[{ name: 'x9Lab', path: '/' }, { name: 'Called Shot', path: '/called-shot' }, { name: 'Leaderboard', path: '/called-shot/leaderboard' }]} />
      <h1>Leaderboard</h1>
      <p className="cs-lead">{niceDay(today, true)}. Everyone calls the same ten pitches. One go a day, one score each.</p>
      <div className="cs-grid">
        <Boards today={board} signedIn={!!who.id} name={name} signup={signup} played={!!run?.done} pc={helped(run)} minDays={MIN_DAYS} />
        <aside className="cs-side">
          <a className="cs-btn go big" href="/called-shot/play">{run?.done ? `See your ${run.points}` : run?.calls.length ? `Carry on, ${TEN - run.calls.length} to go` : 'Play today’s ten'}</a>
          <MyWeek days={days} streak={mine?.streak ?? 0} today={today} signedIn={!!who.id} />
          <section className="cs-card levels"><h3>What a score earns</h3><table className="cs-tab"><thead><tr><th>Level</th><th>From</th></tr></thead><tbody>{LEVEL.map(([n, l]) => <tr key={l}><td>{l}</td><td>{n}</td></tr>)}</tbody></table></section>
        </aside>
      </div>
    </div>
  )
}
