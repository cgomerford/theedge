// src/components/lab-profile/CareerBio.tsx: the facts about him, one card. Only what is on record is shown.
import { C } from '@/components/team/ui'
import type { Bio } from '@/lib/lab-profile/journey'

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export default function CareerBio({ bio }: { bio: Bio }) {
  const d = bio.draft
  const facts: [string, string | null][] = [
    ['Born', bio.born ? `${day(bio.born)}${bio.age != null ? ` (age ${bio.age})` : ''}` : null],
    ['Birthplace', bio.birthplace],
    ['Height and weight', [bio.height, bio.weight ? `${bio.weight} lb` : null].filter(Boolean).join(' · ') || null],
    ['Bats / throws', bio.bats && bio.throws ? `${bio.bats} / ${bio.throws}` : null],
    ['School', bio.school],
    ['Draft', d ? `${d.year}, round ${d.round}, No. ${d.pick}${d.team ? ` · ${d.team}` : ''}` : null],
    ['Signing bonus', d?.bonus ? `$${d.bonus.toLocaleString('en-US')}` : null],
    ['MLB debut', bio.debut ? day(bio.debut) : null],
  ]
  return (
    <section style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 16 }}>
      <h2 style={{ margin: '0 0 12px', fontSize: 18, fontWeight: 700 }}>Bio</h2>
      <style>{`.cb{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:0;font-variant-numeric:tabular-nums}.cb dt{font-size:12px;font-weight:600;color:${C.mute}}.cb dd{margin:2px 0 0;font-size:14px;font-weight:700;color:${C.ink}}@media(max-width:899px){.cb{grid-template-columns:repeat(2,minmax(0,1fr))}}`}</style>
      <dl className="cb">{facts.filter(f => f[1]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </section>
  )
}
