// src/components/mlb-hub/KeyDates.tsx
//
// Key dates (HubSnapshot.key_dates). Two placements:
//   'top':  the full calendar (the existing OffseasonCalendar, two columns on wide screens), for the main column in the offseason.
//   'rail': a short list for the side column: the next dates still to come, each with its date on the right ("13 Jul").
// No dates: renders nothing. Server component; `today` is the snapshot's date, so the page stays the same for everyone.
import OffseasonCalendar from '@/components/mlb-home/OffseasonCalendar'
import { sideTitle } from './style'
import type { HubKeyDate } from '@/lib/mlb-hub/types'

const day = (d: string) => new Date(`${d}T12:00:00Z`)

export default function KeyDates({ items, today, placement }: { items: HubKeyDate[]; today: string; placement: 'top' | 'rail' }) {
  if (items.length === 0) return null
  if (placement === 'top') {
    return (
      <div className="hub-keydates-top">
        <style>{`@media (min-width:800px){.hub-keydates-top section[aria-label="Key dates"] ol{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:12px}}`}</style>
        <OffseasonCalendar items={items} today={today} />
      </div>
    )
  }
  const upcoming = items.filter(i => i.date >= today).slice(0, 4)
  if (upcoming.length === 0) return null
  return (
    <section aria-labelledby="hub-keydates-h" style={{ background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: '16px 18px' }}>
      <h2 id="hub-keydates-h" style={{ ...sideTitle, marginBottom: 6 }}>Key dates</h2>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {upcoming.map(it => (
          <li key={`${it.date}-${it.label}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline', padding: '8px 0', borderTop: '1px solid #e7e2d8' }}>
            <b style={{ fontSize: 14 }}>{it.label}</b>
            <span style={{ fontSize: 13.5, color: '#8a8275', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{day(it.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
