// src/components/mlb-hub/HubShell.tsx
//
// The /mlb hub's page frame: an optional full-width band on top, then a main column and a side column. Server component, no data of its own.
// Main takes the rest of the row (flex 1 1 640px); the side column is 340px. Under 900px the side column drops below the main one.
// Max width 1800px; gutters 16px, and 32px from 1024px up: the same box as the site header row (SiteHeader .x9h-row), so the page edges line up with the logo and the account button. The side column is a fixed 340px and, on wide screens, follows the scroll (sticky), so it never leaves a blank hole beside a longer main column. Plain CSS in a <style> block, not Tailwind responsive classes (they are unreliable under Turbopack, CLAUDE.md §4).
import type { ReactNode } from 'react'

export default function HubShell({ main, rail, top }: { main: ReactNode; rail?: ReactNode; top?: ReactNode }) {
  return (
    <div className="hub-shell">
      <style>{`
        .hub-shell{max-width:1800px;margin:0 auto;padding:8px 16px 60px;box-sizing:border-box}
        .hub-top{margin:0 0 24px;min-width:0}
        .hub-cols{display:flex;flex-wrap:wrap;align-items:flex-start;gap:24px 32px}
        .hub-main{flex:1 1 640px;min-width:0;container-type:inline-size;container-name:hubmain}
        .hub-rail{flex:0 0 340px;max-width:340px;min-width:0}
        @media (min-width:1024px){.hub-shell{padding-left:32px;padding-right:32px}}
        @media (min-width:901px){.hub-rail{position:sticky;top:76px;align-self:flex-start}}
        @media (max-width:900px){
          .hub-cols{display:block}
          .hub-main{margin:0 0 24px}
          .hub-rail{max-width:none}
        }
      `}</style>
      {top ? <div className="hub-top">{top}</div> : null}
      <div className="hub-cols">
        <div className="hub-main">{main}</div>
        {rail ? <aside className="hub-rail" aria-label="Side column">{rail}</aside> : null}
      </div>
    </div>
  )
}
