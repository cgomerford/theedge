'use client'

// src/components/lab-profile/ShapeFrame.tsx: the tool list beside a view that keeps its own styling (so not the .ov class, which restyles tables and headings).
import LabRail from './LabRail'
import { OVERVIEW_CSS } from './OverviewBoard'

export default function ShapeFrame({ base, active = 'shape', children }: { base: string; active?: string; children: React.ReactNode }) {
  return (
    <div className="ov-frame">
      <style>{OVERVIEW_CSS + `.ov-frame{display:grid;grid-template-columns:176px minmax(0,1fr);gap:16px;align-items:start}@media(max-width:899px){.ov-frame{grid-template-columns:minmax(0,1fr)}.ov-frame>.ov-rail{display:flex;overflow-x:auto;gap:4px}.ov-frame>.ov-rail>div{display:flex;gap:4px}.ov-frame>.ov-rail h2{display:none}.ov-frame>.ov-rail a,.ov-frame>.ov-rail span{min-height:44px}}`}</style>
      <LabRail base={base} active={active} />
      <div style={{ minWidth: 0 }}>{children}</div>
    </div>
  )
}
