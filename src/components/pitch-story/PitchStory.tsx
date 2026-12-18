// src/components/pitch-story/PitchStory.tsx
//
// The tabbed pitch story (step 1): one pitcher, one pitch, one question per tab (George's flow, mockups/pitch-story-flow.html). The URL holds the state:
// ?pitcher=ID&type=ST&pv=pitch&tab=how|when. Switching the pitch chip keeps the tab. Async server component: the tabs read stored rows only (pitch_events through the
// database function pitch_story_situations); nothing is fetched from Savant. Tabs still to build (works off, this season, coming up, holding it back, fantasy) are not shown, not stubbed.
import PitcherStory from '../pitch-shape/dash/PitcherStory'
import { STORY_CSS } from '../pitch-shape/dash/dashCss'
import { PITCH_STORY_CSS } from './storyCss'
import { PitchChips, StoryNext, StoryTabs, type StoryChip, type StoryTab } from './StoryNav'
import StoryWhen from './StoryWhen'
import { getPitchSituations } from '@/lib/pitch-story/situations'
import { pitchLabel } from '@/lib/lab/pitch-meta'
import type { PitcherReport } from '@/lib/pitch-shape/report'

type StoryProps = Parameters<typeof PitcherStory>[0]
const TABS = [['how', 'How good is it'], ['when', 'When he throws it']] as const
type TabKey = (typeof TABS)[number][0]
const THIN_PITCHES = 100   // the board's own gate: a pitch under it is greyed and tagged in the chip row, not hidden

export default async function PitchStory({ report, tab, hrefFor, ...story }: StoryProps & {
  report: PitcherReport | null; tab: string | undefined
  /** the dashboard's address builder: the same pitcher, this pitch type and tab */
  hrefFor: (type: string, tab: TabKey) => string
}) {
  const type = story.type
  const active: TabKey = TABS.some(t => t[0] === tab) ? (tab as TabKey) : 'how'
  const tabs: StoryTab[] = TABS.map(([key, label]) => ({ key, label, href: hrefFor(type, key) }))
  const chips: StoryChip[] = (report?.pitches ?? []).filter(p => p.pitches > 0).sort((a, b) => b.pitches - a.pitches)
    .map(p => ({ type: p.type, label: pitchLabel(p.type), n: p.pitches, thin: p.pitches < THIN_PITCHES, href: hrefFor(p.type, active) }))
  const lc = story.name.toLowerCase()
  const first = story.pick.name.split(' ').slice(-1)[0]

  let body: React.ReactNode
  let next: React.ReactNode = null
  if (active === 'when') {
    const data = await getPitchSituations(story.pick.pitcherId, type, story.board.season)
    body = data
      ? <StoryWhen data={data} name={story.pick.name} lc={lc} season={story.board.season} type={type} />
      : <section className="psd-card"><p className="psd-note">The situation split could not be read just now. Nothing is estimated in its place.</p></section>
  } else {
    body = <PitcherStory {...story} />
    next = <StoryNext href={hrefFor(type, 'when')} nextLabel="When he throws it" lead={`That is how ${first}’s ${lc} grades. Next: in which counts and spots he throws it, and where it misses bats.`} />
  }

  return (
    <>
      <style>{STORY_CSS + PITCH_STORY_CSS}</style>
      {chips.length > 1 && <PitchChips chips={chips} active={type} />}
      <StoryTabs tabs={tabs} active={active} />
      {body}
      {next}
    </>
  )
}
