'use client'

// src/components/lab-profile/BattingFrame.tsx
//
// Canonical Batting Lab workspace frame: 176px left vertical tool rail beside the main canvas,
// collapsing to a horizontal snap-scroll bar on mobile (<= 899px).
// Note: Groups from Execution downwards are intentionally greyed out while we clean them up one by one.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { C } from '@/components/team/ui'
import { BATTING_TABS, battingSeg } from '@/lib/lab-profile/batting-tabs'
import { OVERVIEW_CSS } from './OverviewBoard'

const MINOR_SEGS = new Set(['', 'location', 'sequencing'])
const PAUSED_SEGS = new Set(['hot-zones', 'h2h', 'similar', 'trends', 'approach', 'spray', 'platoon', 'outcomes', 'months', 'snapshot'])

const CSS = `${OVERVIEW_CSS}
.bf{display:grid;grid-template-columns:176px minmax(0,1fr);gap:16px;align-items:start}
.bf .ov{grid-template-columns:minmax(0,1fr)}
.bf>.ov-rail{position:sticky;top:76px;box-shadow:0 1px 2px rgba(35,31,27,.03)}
.bf>.ov-rail h2{color:${C.blueText}}
.bf>.ov-rail a{border:1px solid transparent;transition:background-color 140ms ease,border-color 140ms ease,color 140ms ease,transform 110ms cubic-bezier(0.23,1,0.32,1);-webkit-tap-highlight-color:transparent}
.bf>.ov-rail a:active{transform:scale(.972)}
.bf>.ov-rail a[aria-current="page"]{border-color:rgba(29,78,216,0.28);background:#EFF6FF;color:#1E40AF;font-weight:800}
.bf>.ov-rail .bf-paused-group h2{color:#A1A1AA !important;opacity:.7}
.bf>.ov-rail .bf-disabled{display:flex;align-items:center;justify-content:space-between;min-height:36px;padding:0 10px;border-radius:6px;font-size:13px;font-weight:600;color:#A1A1AA;opacity:.52;cursor:not-allowed;user-select:none;white-space:nowrap}
@media (prefers-reduced-motion:reduce){.bf>.ov-rail a{transition:none;transform:none}}
@media(max-width:899px){.bf{grid-template-columns:minmax(0,1fr)}.bf>.ov-rail{position:static;display:flex;overflow-x:auto;gap:4px;scroll-snap-type:x proximity;scrollbar-width:none}.bf>.ov-rail::-webkit-scrollbar{display:none}.bf>.ov-rail>div{display:flex;gap:4px;flex:0 0 auto}.bf>.ov-rail h2{display:none}.bf>.ov-rail a,.bf>.ov-rail .bf-disabled{min-height:44px;padding:0 12px;scroll-snap-align:start}}
`

export default function BattingFrame({
  children,
  minorsOnly = false,
  hasMilbLog = false,
}: {
  children: React.ReactNode
  minorsOnly?: boolean
  hasMilbLog?: boolean
}) {
  const pathname = usePathname()
  const seg = battingSeg(pathname)
  const base = pathname.split('/').slice(0, 5).join('/')
  const tabs = minorsOnly
    ? BATTING_TABS.filter(t => t.seg === '' || (hasMilbLog && MINOR_SEGS.has(t.seg)))
    : BATTING_TABS
  const groups = [...new Set(tabs.map(t => t.group))]

  return (
    <div className="bf">
      <style>{CSS}</style>
      <nav className="ov-rail" aria-label="Batting Lab tools">
        {/* No prefetch: opening a gated tab can use up a free account's look for the day, so nothing is loaded until tapped. */}
        {groups.map(g => {
          const groupTabs = tabs.filter(t => t.group === g)
          const allPaused = groupTabs.every(t => PAUSED_SEGS.has(t.seg))
          return (
            <div key={g} className={allPaused ? 'bf-paused-group' : undefined}>
              <h2>{g}</h2>
              {groupTabs.map(t => {
                const paused = PAUSED_SEGS.has(t.seg)
                return paused ? (
                  <span
                    key={t.seg}
                    className="bf-disabled"
                    aria-disabled="true"
                    title={`${t.label} (in cleanup)`}
                  >
                    {t.label}
                  </span>
                ) : (
                  <Link
                    key={t.seg}
                    prefetch={false}
                    href={t.seg ? `${base}/${t.seg}` : base}
                    aria-current={t.seg === seg ? 'page' : undefined}
                  >
                    {t.label}
                  </Link>
                )
              })}
            </div>
          )
        })}
      </nav>
      <div style={{ minWidth: 0 }}>{children}</div>
    </div>
  )
}
