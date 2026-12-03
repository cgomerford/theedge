'use client'

// src/components/LabsMenu.tsx — one header dropdown (Pitching Tools, Batting Tools or Team Centric Tools): the labs of one group from LABS_MENU.
//
// Data comes from LABS_MENU (src/lib/nav/labsMenu.ts); no per-item JSX here.
// Open rules: mouse hover opens (pointerType 'mouse' only, so a tap can't open-then-instantly-
// toggle-shut); focus inside the wrapper keeps it open for keyboard users; a tap/click on the
// button toggles it on touch devices; Escape or an outside press closes it.
// Layout: inline styles + one <style> block with a plain @media (Tailwind responsive is
// unreliable under Turbopack). Under 900px the panel becomes a full-width sheet.

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { LAB_GROUPS, LABS_MENU, STATUS_LABEL, type LabGroup, type LabStatus } from '@/lib/nav/labsMenu'

const SANS = 'var(--font-redhat), system-ui, sans-serif'
const MONO = 'var(--font-redhat), sans-serif'

const PILL: Record<LabStatus, { bg: string; fg: string }> = {
  live: { bg: '#E3F4EC', fg: '#1D9E75' },
  new:  { bg: '#FDE047', fg: '#1A1A1A' },
  soon: { bg: '#F1EEE6', fg: '#8a8275' },
}

const RANK: Record<LabStatus, number> = { live: 0, new: 1, soon: 2 }
const GROUP_HEAD: Record<LabGroup, string> = { pitching: 'Pitching', batting: 'Batting', team: 'Teams' }

function labsIn(group: LabGroup) {
  return LABS_MENU.filter(item => item.group === group).slice().sort((a, b) => RANK[a.status] - RANK[b.status])
}

export default function LabsMenu({ group, label, defaultOpen = false, active = false }: { group?: LabGroup; label: string; defaultOpen?: boolean; active?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  const wrap = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clear = () => { if (timer.current) clearTimeout(timer.current) }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const onDown = (e: PointerEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown) }
  }, [open])

  return (
    <div
      ref={wrap}
      className="labs-menu"
      style={{ position: 'relative', display: 'flex', alignItems: 'center', height: group ? undefined : '100%' }}
      onPointerEnter={e => { if (e.pointerType === 'mouse') { clear(); setOpen(true) } }}
      onPointerLeave={e => { if (e.pointerType === 'mouse') { clear(); timer.current = setTimeout(() => setOpen(false), 150) } }}
      onFocus={() => { clear(); setOpen(true) }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false) }}
    >
      <style>{`
        .labs-panel { position: absolute; top: 100%; left: 0; width: 420px; }
        .labs-panel-wide { width: min(760px, calc(100vw - 48px)); }
        .labs-cols { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px 12px; }
        @media (max-width: 900px) {
          .labs-panel, .labs-panel-wide { position: fixed; top: 60px; left: 0; right: 0; width: auto; max-height: calc(100vh - 60px); overflow-y: auto; }
          .labs-cols { grid-template-columns: minmax(0, 1fr); }
        }
        .labs-item:hover, .labs-item:focus-visible { background: #FAF8F3; outline: none; }
        .labs-item:focus-visible { box-shadow: inset 2px 0 0 #FF5722; }
      `}</style>

      <button
        type="button"
        className={group ? undefined : 'x9h-link'}
        aria-expanded={open}
        aria-current={active ? 'page' : undefined}
        aria-haspopup="true"
        aria-controls={`labs-menu-panel-${group ?? 'all'}`}
        onClick={() => setOpen(o => !o)}
        style={group ? {
          padding: '8px 0', background: 'none', border: 0, cursor: 'pointer', fontFamily: SANS, fontSize: 14,
          color: open ? '#1c1917' : '#78716c', fontWeight: open ? 700 : 400, display: 'flex', alignItems: 'center', gap: 6,
        } : { height: '100%' }}
      >
        {label}
        {group ? (
          <svg width="10" height="6" viewBox="0 0 10 6" fill="none" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>
            <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : <span className="x9h-caret" aria-hidden="true" />}
      </button>

      {open && (
        <div
          id={`labs-menu-panel-${group ?? 'all'}`}
          className={group ? 'labs-panel' : 'labs-panel labs-panel-wide'}
          style={{ background: '#fff', border: '1px solid #e7e2d8', borderRadius: 14, boxShadow: '0 8px 32px rgba(0,0,0,.12)', zIndex: 60, padding: 8 }}
        >
          {group ? (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {labsIn(group).map(item => {
              const pill = PILL[item.status]
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="labs-item"
                    style={{ display: 'block', padding: '10px 12px', borderRadius: 10, textDecoration: 'none', color: '#1A1A1A' }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 14 }}>{item.label}</span>
                      <span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '.12em', textTransform: 'uppercase', background: pill.bg, color: pill.fg, padding: '2px 6px', borderRadius: 4 }}>
                        {item.badge ?? STATUS_LABEL[item.status]}
                      </span>
                    </span>
                    {item.blurb && <span style={{ display: 'block', fontFamily: SANS, fontSize: 12, color: '#5b5347', marginTop: 2 }}>{item.blurb}</span>}
                    {item.tabs && (
                      <span style={{ display: 'block', fontFamily: MONO, fontSize: 10, color: '#a89e8c', marginTop: 4, lineHeight: 1.5 }}>
                        {item.tabs.join(' · ')}
                      </span>
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
          ) : (
          <div className="labs-cols">
            {LAB_GROUPS.map(g => (
              <div key={g.key}>
                <div style={{ fontFamily: SANS, fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: '#8a8275', padding: '8px 10px 4px' }}>{GROUP_HEAD[g.key]}</div>
                <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {labsIn(g.key).map(item => {
                    const pill = PILL[item.status]
                    return (
                      <li key={item.href}>
                        <Link href={item.href} onClick={() => setOpen(false)} className="labs-item" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '8px 10px', borderRadius: 8, textDecoration: 'none', color: '#1A1A1A' }}>
                          <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 14 }}>{item.label}</span>
                          <span style={{ fontFamily: SANS, fontSize: 9, letterSpacing: '.12em', textTransform: 'uppercase', background: pill.bg, color: pill.fg, padding: '2px 6px', borderRadius: 4, flexShrink: 0 }}>{item.badge ?? STATUS_LABEL[item.status]}</span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
          )}
        </div>
      )}
    </div>
  )
}
