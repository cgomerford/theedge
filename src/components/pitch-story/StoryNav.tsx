// src/components/pitch-story/StoryNav.tsx
//
// The shared navigation pieces of the tabbed pitch story. Server components: plain links, so a tab or pitch change is a normal navigation (the URL holds the state:
// ?pitcher=ID&type=ST&pv=story&tab=when). Nothing here fetches.
import Link from 'next/link'
import { pitchColor } from '@/lib/lab/pitch-meta'

export type StoryTab = { key: string; label: string; href: string }
export type StoryChip = { type: string; label: string; n: number; thin: boolean; href: string }

/** the underline tab row; each tab opens with its own question (written by the tab) */
export function StoryTabs({ tabs, active }: { tabs: StoryTab[]; active: string }) {
  return (
    <nav className="pt-tabs" aria-label="Pitch story tabs">
      {tabs.map(t => <Link key={t.key} href={t.href} scroll={false} aria-current={t.key === active ? 'page' : undefined}>{t.label}</Link>)}
    </nav>
  )
}

/** one chip per pitch he throws: switching keeps the tab. A pitch under the sample gate is greyed and tagged, never hidden. */
export function PitchChips({ chips, active }: { chips: StoryChip[]; active: string }) {
  return (
    <div className="pt-chips" role="group" aria-label="Choose a pitch">
      <span className="pt-lab">His pitches</span>
      {chips.map(c => (
        <Link key={c.type} href={c.href} scroll={false} className={`pt-chip${c.thin ? ' thin' : ''}`} aria-current={c.type === active ? 'page' : undefined}>
          <i style={{ background: pitchColor(c.type) }} aria-hidden />{c.label}<small>{c.n.toLocaleString('en-US')}{c.thin ? ' · thin' : ''}</small>
        </Link>
      ))}
    </div>
  )
}

/** the hand-off to the next question: the sentence is built by the tab from its own numbers */
export function StoryNext({ href, nextLabel, lead }: { href: string; nextLabel: string; lead: string }) {
  return (
    <div className="pt-next">
      <p>{lead}</p>
      <Link href={href} scroll>{`Next: ${nextLabel} →`}</Link>
    </div>
  )
}
