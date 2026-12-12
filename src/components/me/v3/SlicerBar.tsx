'use client'
// src/components/me/v3/SlicerBar.tsx
//
// The sticky Global Slicer Bar for the My x9Lab Nerve Center (/me?v=3). It sits right under the site
// header and drives the workspace store (src/store/workspaceStore.ts), which mirrors to the URL.
//
// Desktop: entity tabs · window and split dropdowns · club dropdown · Scout brief / Pro dense toggle.
// Under 768px: entity tabs (5 equal columns, no sideways scroll) and the Scout/Pro toggle stay in the bar;
// window, split and club move into a bottom sheet (native <dialog>: focus trap, Esc to close) opened
// from a floating pill in the thumb zone.
//
// Section 1 scope: the slicers set workspace state and the URL. Panels start reading them in Section 2.

import { useRef } from 'react'
import { useWorkspace } from '@/store/workspaceStore'
import { SPLIT_LABEL, WINDOW_LABEL, WINDOW_SHORT, type EntityScope, type RollingWindow, type SplitFilter } from '@/lib/me-workspace/types'
import { C, SANS } from '../ui'

const ENTITY_TABS: { id: EntityScope; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pitchers', label: 'Pitchers' },
  { id: 'hitters', label: 'Hitters' },
  { id: 'milb', label: 'MiLB' },
  { id: 'teams', label: 'Clubs' },
]
const WINDOWS = Object.keys(WINDOW_LABEL) as RollingWindow[]
const SPLITS = Object.keys(SPLIT_LABEL) as SplitFilter[]

const CSS = `
:root:has(.nc-bar){scroll-padding-top:calc(var(--header-h,60px) + 72px)}
@media (max-width:767px){:root:has(.nc-bar){scroll-padding-top:calc(var(--header-h,56px) + 132px)}}
.nc-bar{position:sticky;top:var(--header-h,60px);z-index:40;background:${C.cream};padding:8px 0;border-bottom:1px solid ${C.line}}
.nc-bar-in{display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap}
.nc-tabs{display:flex;gap:4px}
.nc-tab{min-height:40px;padding:0 12px;border-radius:6px;border:1px solid transparent;background:transparent;color:${C.body};font:700 13px/1 ${SANS};cursor:pointer;white-space:nowrap;touch-action:manipulation}
.nc-tab:hover{color:${C.ink};background:${C.card}}
.nc-tab[aria-pressed="true"]{background:${C.card};border-color:${C.lineStrong};color:${C.ink};font-weight:800}
.nc-sel{display:flex;align-items:center;gap:8px}
.nc-sel label{font:700 10px/1 ${SANS};letter-spacing:.08em;text-transform:uppercase;color:${C.mute}}
.nc-sel select{min-height:40px;padding:0 32px 0 12px;border-radius:6px;border:1px solid ${C.lineStrong};background:${C.card};color:${C.ink};font:600 13px/1 ${SANS};appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%237B7266' stroke-width='1.6'/%3E%3C/svg%3E");background-position:calc(100% - 12px) 50%;background-repeat:no-repeat;cursor:pointer}
.nc-seg{display:inline-flex;padding:3px;border-radius:6px;border:1px solid ${C.lineStrong};background:${C.card};margin-left:auto;order:2}
.nc-seg button{min-height:36px;padding:0 14px;border:0;border-radius:4px;background:transparent;color:${C.body};font:700 13px/1 ${SANS};cursor:pointer;white-space:nowrap;touch-action:manipulation}
.nc-seg button:hover{color:${C.ink}}
.nc-seg button[aria-pressed="true"]{background:${C.orangeTint};color:${C.orangeText};font-weight:800;box-shadow:inset 0 0 0 1px ${C.orangeBorder}}
.nc-bar :is(button,select):focus-visible,.nc-sheet :is(button,select):focus-visible,.nc-pill:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.nc-chip{order:2;display:inline-flex;align-items:center;gap:6px;min-height:40px;max-width:100%;padding:0 12px;border-radius:6px;border:1px solid ${C.orangeBorder};background:${C.orangeTint};color:${C.orangeText};font:800 13px/1 ${SANS};cursor:pointer;touch-action:manipulation;min-width:0}
.nc-chip:hover{border-color:${C.orange}}
.nc-chip-l{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.nc-bar .nc-chip:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.nc-desk-only{display:flex;flex-wrap:wrap;gap:8px 16px;order:3;flex-basis:100%}
@media (min-width:1500px){.nc-desk-only{order:1;flex-basis:auto}}
.nc-pill{display:none}
.nc-sheet{border:0;padding:0;margin:auto 0 0;width:100%;max-width:100%;border-radius:12px 12px 0 0;background:${C.card};color:${C.ink};font-family:${SANS}}
.nc-sheet::backdrop{background:rgba(35,31,27,.32)}
.nc-sheet{overscroll-behavior:contain;max-height:85dvh;overflow:auto}
.nc-sheet-in{display:grid;gap:16px;padding:16px 16px calc(16px + env(safe-area-inset-bottom))}
.nc-sheet .nc-sel{flex-direction:column;align-items:stretch;gap:6px}
.nc-sheet .nc-sel select{min-height:48px;font-size:16px;width:100%}
.nc-sheet-head{display:flex;align-items:center;justify-content:space-between}
.nc-sheet-head h2{margin:0;font:800 16px/1.2 ${SANS}}
.nc-btn{min-height:44px;padding:0 16px;border-radius:6px;border:1px solid ${C.lineStrong};background:${C.card};color:${C.ink};font:800 14px/1 ${SANS};cursor:pointer;touch-action:manipulation}
.nc-btn-primary{background:${C.orange};border-color:${C.orange};color:#fff}
@media (max-width:767px){
  .nc-bar-in{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}
  .nc-tabs{grid-column:1 / -1}
  .nc-bar-in:not(:has(.nc-chip)) .nc-seg{grid-column:1 / -1}
  .nc-chip .nc-chip-k{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
  .nc-tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px}
  .nc-tab{padding:0 4px;font-size:12px;min-height:44px}
  .nc-seg{margin-left:0;display:grid;grid-template-columns:1fr 1fr;order:3}
  .nc-seg button{padding:0 10px}
  .nc-seg button{min-height:40px}
  .nc-desk-only{display:none}
  .nc-chip{min-height:44px}
  .nc-chip>span:last-child{margin-left:auto}
  .nc-pill{display:inline-flex;align-items:center;gap:8px;position:fixed;left:50%;transform:translateX(-50%);bottom:calc(16px + env(safe-area-inset-bottom));z-index:45;min-height:48px;padding:0 20px;border-radius:24px;border:1px solid ${C.lineStrong};background:${C.card};color:${C.ink};font:800 14px/1 ${SANS};box-shadow:0 2px 8px rgba(35,31,27,.12);cursor:pointer;white-space:nowrap;font-variant-numeric:tabular-nums;touch-action:manipulation}
  .nc-pill b{color:${C.orangeText}}
}
@media (prefers-reduced-motion:no-preference){.nc-sheet[open]{animation:nc-up 220ms cubic-bezier(.23,1,.32,1)}@keyframes nc-up{from{transform:translateY(24px);opacity:0}to{transform:none;opacity:1}}}
`

function Selects({ clubs, idPrefix }: { clubs: { id: string; label: string }[]; idPrefix: string }) {
  const win = useWorkspace(s => s.rollingWindow)
  const split = useWorkspace(s => s.splitFilter)
  const scope = useWorkspace(s => s.entityScope)
  const setWin = useWorkspace(s => s.setRollingWindow)
  const setSplit = useWorkspace(s => s.setSplitFilter)
  const setScope = useWorkspace(s => s.setEntityScope)
  const club = typeof scope === 'string' && scope.startsWith('club:') ? scope : ''
  return (
    <>
      <div className="nc-sel">
        <label htmlFor={`${idPrefix}-win`}>Window</label>
        <select id={`${idPrefix}-win`} name="win" value={win} onChange={e => setWin(e.target.value as RollingWindow)}>
          {WINDOWS.map(w => (
            <option key={w} value={w}>{WINDOW_LABEL[w]}</option>
          ))}
        </select>
      </div>
      <div className="nc-sel">
        <label htmlFor={`${idPrefix}-split`}>Split</label>
        <select id={`${idPrefix}-split`} name="split" value={split} onChange={e => setSplit(e.target.value as SplitFilter)}>
          {SPLITS.map(s => (
            <option key={s} value={s}>{SPLIT_LABEL[s]}</option>
          ))}
        </select>
      </div>
      {clubs.length > 0 && (
        <div className="nc-sel">
          <label htmlFor={`${idPrefix}-club`}>Club</label>
          <select id={`${idPrefix}-club`} name="club" value={club} onChange={e => setScope(e.target.value || 'all')}>
            <option value="">Any followed club</option>
            {clubs.map(c => (
              <option key={c.id} value={`club:${c.id}`}>{c.label}</option>
            ))}
          </select>
        </div>
      )}
    </>
  )
}

export default function SlicerBar({ clubs }: { clubs: { id: string; label: string }[] }) {
  const scope = useWorkspace(s => s.entityScope)
  const setScope = useWorkspace(s => s.setEntityScope)
  const explain = useWorkspace(s => s.explainMode)
  const setExplain = useWorkspace(s => s.setExplainMode)
  const win = useWorkspace(s => s.rollingWindow)
  const split = useWorkspace(s => s.splitFilter)
  const reset = useWorkspace(s => s.resetSlicers)
  const sheet = useRef<HTMLDialogElement>(null)
  const sel = useWorkspace(s => s.activeSelection)
  const clearSel = useWorkspace(s => s.setActiveSelection)
  const changed = (win !== '15g' ? 1 : 0) + (split !== 'all' ? 1 : 0) + (String(scope).startsWith('club:') ? 1 : 0)

  return (
    <>
      <style>{CSS}</style>
      <div className="nc-bar" role="region" aria-label="Workspace filters">
        <div className="nc-bar-in">
          <div className="nc-tabs" role="group" aria-label="Show">
            {ENTITY_TABS.map(t => (
              <button key={t.id} type="button" className="nc-tab" aria-pressed={scope === t.id} onClick={() => setScope(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="nc-desk-only">
            <Selects clubs={clubs} idPrefix="nc-d" />
          </div>
          {sel && (
            <button type="button" className="nc-chip" onClick={() => clearSel(null)} aria-label={`Clear filter: ${sel.label ?? `player ${sel.entityId}`}`}>
              <span className="nc-chip-k" style={{ color: C.mute, fontWeight: 700 }}>Filtered by:</span>
              <span className="nc-chip-l">{sel.label ?? `Player ${sel.entityId}`}</span>
              <span aria-hidden style={{ fontSize: 16, lineHeight: 1 }}>×</span>
            </button>
          )}
          <div className="nc-seg" role="group" aria-label="Detail level">
            <button type="button" aria-pressed={explain === 'scout'} onClick={() => setExplain('scout')}>
              Scout brief
            </button>
            <button type="button" aria-pressed={explain === 'pro'} onClick={() => setExplain('pro')}>
              Pro dense
            </button>
          </div>
        </div>
      </div>

      <button type="button" className="nc-pill" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}>
        Filters · {WINDOW_SHORT[win]} · {split === 'all' ? 'All PAs' : SPLIT_LABEL[split]}
        {changed > 0 && <b>· {changed} changed</b>}
      </button>

      <dialog
        ref={sheet}
        className="nc-sheet"
        aria-labelledby="nc-sheet-title"
        onClick={e => {
          if (e.target === e.currentTarget) e.currentTarget.close()
        }}
      >
        <div className="nc-sheet-in">
          <div className="nc-sheet-head">
            <h2 id="nc-sheet-title">Filters</h2>
            <button type="button" className="nc-btn" onClick={() => reset()}>
              Reset
            </button>
          </div>
          <Selects clubs={clubs} idPrefix="nc-m" />
          <button type="button" className="nc-btn nc-btn-primary" onClick={() => sheet.current?.close()}>
            Show results
          </button>
        </div>
      </dialog>
    </>
  )
}
