// src/components/me/v2/VersionSlider.tsx: the v1 / v2 switch at the top of My x9Lab. Plain links (?v=2), so it needs no client code and the choice is shareable. v1 is the page as it was.
import Link from 'next/link'
import { C, SANS } from '../ui'

export default function VersionSlider({ v2 }: { v2: boolean }) {
  const seg = (on: boolean): React.CSSProperties => ({ padding: '6px 16px', borderRadius: 6, fontSize: 12.5, fontWeight: 800, textDecoration: 'none', fontFamily: SANS, background: on ? C.ink : 'transparent', color: on ? '#fff' : C.mute })
  return (
    <div role="group" aria-label="Page version" style={{ display: 'inline-flex', gap: 2, padding: 3, border: `1px solid ${C.line}`, borderRadius: 8, background: '#fff' }}>
      <Link href="/me" scroll={false} style={seg(!v2)} aria-current={!v2 ? 'true' : undefined}>v1</Link>
      <Link href="/me?v=2" scroll={false} style={seg(v2)} aria-current={v2 ? 'true' : undefined}>v2 <span style={{ color: v2 ? C.yellow : C.orange }}>new</span></Link>
    </div>
  )
}
