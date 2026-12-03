'use client'
// src/components/me/v2/ModuleGrid.tsx: the customisable middle of My x9Lab v2. The server builds each module (so Pro modules are only built for Pro viewers) and hands them over as nodes; this
// component only decides which are shown, in what order and how wide. "Customise" opens a panel: show/hide, move up/down, and a size per module (S third, M half, L two-thirds, Full). The layout is a
// per-viewer convenience kept in this browser (localStorage, wrapped in try/catch), so it does not follow you across devices. Phones always stack the modules full width.
import { useEffect, useState } from 'react'
import { SANS } from '../ui'

export type Module = { id: string; title: string; w: 2 | 3 | 4 | 6; node: React.ReactNode }
type Saved = { order: string[]; hidden: string[]; widths: Record<string, number> }
const KEY = 'x9.me.v2.layout'
const SIZES: [number, string][] = [[2, 'S'], [3, 'M'], [4, 'L'], [6, 'Full']]
const btn = (on?: boolean): React.CSSProperties => ({ minWidth: 30, height: 28, padding: '0 8px', borderRadius: 6, border: `1px solid ${on ? '#1A1A1A' : '#e7e2d8'}`, background: on ? '#1A1A1A' : '#fff', color: on ? '#fff' : '#1A1A1A', fontSize: 12, fontWeight: 800, cursor: 'pointer', fontFamily: SANS })

export default function ModuleGrid({ modules }: { modules: Module[] }) {
  const ids = modules.map(m => m.id)
  const [saved, setSaved] = useState<Saved>({ order: ids, hidden: [], widths: {} })
  const [open, setOpen] = useState(false)
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null
      if (!v) return
      const known = (v.order ?? []).filter(i => ids.includes(i))
      setSaved({ order: [...known, ...ids.filter(i => !known.includes(i))], hidden: (v.hidden ?? []).filter(i => ids.includes(i)), widths: v.widths ?? {} })
    } catch { /* no saved layout: the default stays */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const commit = (next: Saved) => { setSaved(next); try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private window: it works, it just forgets */ } }
  const byId = new Map(modules.map(m => [m.id, m]))
  const ordered = saved.order.map(i => byId.get(i)).filter((m): m is Module => !!m)
  const move = (id: string, d: -1 | 1) => { const o = [...saved.order]; const i = o.indexOf(id), j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; commit({ ...saved, order: o }) }
  const toggle = (id: string) => commit({ ...saved, hidden: saved.hidden.includes(id) ? saved.hidden.filter(x => x !== id) : [...saved.hidden, id] })
  const size = (id: string, w: number) => commit({ ...saved, widths: { ...saved.widths, [id]: w } })
  const reset = () => { commit({ order: ids, hidden: [], widths: {} }) }
  return (
    <div>
      <style>{`.x2-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:14px;align-items:start}@media (max-width:1000px){.x2-mod{grid-column:1 / -1 !important}}`}</style>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} style={{ ...btn(open), height: 34, padding: '0 14px', fontSize: 13 }}>{open ? 'Done' : 'Customise'}</button>
      </div>
      {open && (
        <section aria-label="Customise your dashboard" style={{ background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: 16, marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
            <b style={{ fontSize: 16 }}>Customise your dashboard</b>
            <button type="button" onClick={reset} style={{ background: 'none', border: 'none', color: '#FF5722', fontSize: 12.5, fontWeight: 800, cursor: 'pointer', fontFamily: SANS }}>Reset to default</button>
          </div>
          {saved.order.map((id, i) => {
            const m = byId.get(id); if (!m) return null
            const hidden = saved.hidden.includes(id), w = saved.widths[id] ?? m.w
            return (
              <div key={id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto auto auto', gap: 10, alignItems: 'center', padding: '8px 0', borderTop: '1px solid #f1eee6', opacity: hidden ? 0.55 : 1 }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>{m.title}</span>
                <span style={{ display: 'flex', gap: 4 }} aria-label={`${m.title} size`}>{SIZES.map(([v, l]) => <button key={v} type="button" onClick={() => size(id, v)} style={btn(w === v)} aria-pressed={w === v}>{l}</button>)}</span>
                <span style={{ display: 'flex', gap: 4 }}>
                  <button type="button" onClick={() => move(id, -1)} disabled={i === 0} style={btn()} aria-label={`Move ${m.title} up`}>↑</button>
                  <button type="button" onClick={() => move(id, 1)} disabled={i === saved.order.length - 1} style={btn()} aria-label={`Move ${m.title} down`}>↓</button>
                </span>
                <button type="button" onClick={() => toggle(id)} style={{ ...btn(!hidden), minWidth: 56 }} aria-pressed={!hidden}>{hidden ? 'Hidden' : 'Shown'}</button>
              </div>
            )
          })}
          <p style={{ margin: '10px 0 0', fontSize: 11.5, color: '#a89e8c' }}>Saved on this device only. Phones always show every module full width.</p>
        </section>
      )}
      <div className="x2-grid">
        {ordered.filter(m => !saved.hidden.includes(m.id)).map(m => <div key={m.id} className="x2-mod" style={{ gridColumn: `span ${saved.widths[m.id] ?? m.w}`, minWidth: 0 }}>{m.node}</div>)}
      </div>
      {ordered.length > 0 && ordered.every(m => saved.hidden.includes(m.id)) && <p style={{ fontSize: 13.5, color: '#8a8275' }}>Every module is hidden. Open Customise to bring some back.</p>}
    </div>
  )
}
