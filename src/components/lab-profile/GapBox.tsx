// src/components/lab-profile/GapBox.tsx
//
// A marked gap: something the Pitching Lab has and the Batting Lab does not yet. Localhost only; on the live site it draws nothing.
import { C, SANS } from '@/components/team/ui'
import { PRERELEASE_HIDDEN } from '@/lib/release-flags'
import type { Gap } from '@/lib/lab-profile/batting-tabs'

export const TODO_CSS = `
.gap{font-family:${SANS};border:1.5px dashed ${C.orange};border-radius:6px;background:${C.orangeTint};padding:12px 16px;color:${C.ink};min-width:0}
.gap .k{display:inline-block;font-size:11px;font-weight:800;color:${C.orangeText};background:${C.card};border:1px solid ${C.orangeBorder};border-radius:6px;padding:0 8px;line-height:20px}
.gap b{display:block;font-size:14px;font-weight:800;margin-top:8px}.gap p{margin:4px 0 0;font-size:12px;line-height:1.45;color:${C.body}}.gap p span{font-weight:700;color:${C.ink}}
.gaps{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
`
export default function GapBox({ title, matches, needs }: Gap) {
  if (PRERELEASE_HIDDEN) return null
  return <div className="gap"><span className="k">To build</span><b>{title}</b><p><span>Pitching Lab:</span> {matches}</p><p><span>Needs:</span> {needs}</p></div>
}
