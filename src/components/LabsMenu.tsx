'use client'

// src/components/LabsMenu.tsx — header Labs dropdown grouped by Pitching, Batting, and Team.
// Live & New labs sit front-and-center with their one-line question; in-development labs
// stay in a quiet footer strip so the workbench reads as complete rather than half-stubbed.
// Supports controlled `open` + `onOpenChange` so SiteHeader coordinates one active menu at a time.

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { LAB_GROUPS, LABS_MENU, STATUS_LABEL, type LabGroup, type LabStatus } from '@/lib/nav/labsMenu'
import { GREYED_OUT_LABS, PRERELEASE_HIDDEN } from '@/lib/release-flags'

const SANS = 'var(--font-redhat), system-ui, sans-serif'

const PILL: Record<LabStatus, { bg: string; fg: string }> = {
  live: { bg: '#E3F4EC', fg: '#137959' },
  new:  { bg: '#FFF2EC', fg: '#C83B0E' },
  soon: { bg: '#F3EFE6', fg: '#7B7266' },
}

const RANK: Record<LabStatus, number> = { live: 0, new: 1, soon: 2 }
const GROUP_HEAD: Record<LabGroup, string> = {
  pitching: 'Pitching',
  batting: 'Batting',
  team: 'Team & Situational',
}

function columnLabsIn(group: LabGroup) {
  return LABS_MENU
    .filter(item => item.group === group && (item.status !== 'soon' || GREYED_OUT_LABS.includes(item.href)))
    .slice()
    .sort((a, b) => RANK[a.status] - RANK[b.status])
}

function soonLabs() {
  return LABS_MENU.filter(item => item.status === 'soon' && !GREYED_OUT_LABS.includes(item.href))
}

export default function LabsMenu({
  group,
  label,
  defaultOpen = false,
  open: controlledOpen,
  active = false,
  onOpenChange,
}: {
  group?: LabGroup
  label: string
  defaultOpen?: boolean
  open?: boolean
  active?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : uncontrolledOpen

  const setOpen = (next: boolean) => {
    if (!isControlled) setUncontrolledOpen(next)
    onOpenChange?.(next)
  }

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const upcoming = soonLabs()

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
        .labs-panel-wide { width: min(820px, calc(100vw - 48px)); }
        .labs-cols { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 18px; }
        .labs-item {
          display: block;
          padding: 9px 10px;
          border-radius: 8px;
          border: 1px solid transparent;
          text-decoration: none;
          color: #231F1B;
          transition: background-color 140ms cubic-bezier(0.23, 1, 0.32, 1), border-color 140ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .labs-soon-chip {
          display: inline-flex;
          align-items: center;
          padding: 3px 8px;
          border-radius: 5px;
          background: #FAF8F3;
          border: 1px solid #E7E2D8;
          font-family: ${SANS};
          font-size: 12px;
          font-weight: 700;
          color: #5B5347;
          text-decoration: none;
          transition: background-color 140ms cubic-bezier(0.23, 1, 0.32, 1), border-color 140ms cubic-bezier(0.23, 1, 0.32, 1), color 140ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .labs-item-muted {
          opacity: 0.54;
          filter: grayscale(0.8);
        }
        @media (hover: hover) and (pointer: fine) {
          .labs-item:hover { background: #FFF2EC; border-color: #FFD4C2; }
          .labs-item-muted:hover { background: #F5F5F7; border-color: #E7E2D8; opacity: 0.78; }
          .labs-soon-chip:hover { background: #FFF2EC; border-color: #FFD4C2; color: #C83B0E; }
        }
        .labs-item:focus-visible,
        .labs-soon-chip:focus-visible {
          outline: 2px solid #FF5722;
          outline-offset: 1px;
        }
        @media (max-width: 900px) {
          .labs-panel, .labs-panel-wide { position: fixed; top: 60px; left: 0; right: 0; width: auto; max-height: calc(100vh - 60px); overflow-y: auto; }
          .labs-cols { grid-template-columns: minmax(0, 1fr); }
        }
        @media (prefers-reduced-motion: reduce) {
          .labs-item, .labs-soon-chip { transition: none; }
        }
      `}</style>

      <button
        type="button"
        className={group ? undefined : 'x9h-link'}
        aria-expanded={open}
        aria-current={active ? 'page' : undefined}
        aria-haspopup="true"
        aria-controls={`labs-menu-panel-${group ?? 'all'}`}
        onClick={() => setOpen(!open)}
        style={group ? {
          padding: '8px 0', background: 'none', border: 0, cursor: 'pointer', fontFamily: SANS, fontSize: 14,
          color: open ? '#231F1B' : '#7B7266', fontWeight: open ? 700 : 400, display: 'flex', alignItems: 'center', gap: 6,
        } : { height: '100%' }}
      >
        {label}
        {group ? (
          <svg width="10" height="6" viewBox="0 0 10 6" fill="none" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms cubic-bezier(0.23, 1, 0.32, 1)' }}>
            <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : <span className="x9h-caret" aria-hidden="true" />}
      </button>

      {open && (
        <div
          id={`labs-menu-panel-${group ?? 'all'}`}
          className={group ? 'labs-panel x9h-panel-anim' : 'labs-panel labs-panel-wide x9h-panel-anim'}
          style={{ background: '#FFFFFF', border: '1px solid #E7E2D8', borderTop: '3px solid #FF5722', borderRadius: 12, boxShadow: '0 20px 48px rgba(35,31,27,0.12)', zIndex: 60, overflow: 'hidden' }}
        >
          {group ? (
            <ul style={{ listStyle: 'none', margin: 0, padding: 10 }}>
              {columnLabsIn(group).map(item => {
                const pill = PILL[item.status]
                const isGreyed = GREYED_OUT_LABS.includes(item.href)
                const body = (
                  <>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 14, color: isGreyed ? '#7B7266' : '#231F1B' }}>{item.label}</span>
                      <span style={{ fontFamily: SANS, fontSize: 9.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', background: pill.bg, color: pill.fg, padding: '2px 6px', borderRadius: 4 }}>
                        {item.badge ?? STATUS_LABEL[item.status]}
                      </span>
                    </span>
                    {(item.question || item.blurb) && (
                      <span style={{ display: 'block', fontFamily: SANS, fontSize: 12, color: isGreyed ? '#7B7266' : '#5B5347', marginTop: 2, lineHeight: 1.4 }}>
                        {item.question ?? item.blurb}
                      </span>
                    )}
                  </>
                )
                return (
                  <li key={item.href}>
                    {isGreyed && PRERELEASE_HIDDEN ? (
                      <div aria-disabled="true" className="labs-item labs-item-muted" style={{ cursor: 'not-allowed', userSelect: 'none' }}>
                        {body}
                      </div>
                    ) : (
                      <Link href={item.href} onClick={() => setOpen(false)} className={isGreyed ? 'labs-item labs-item-muted' : 'labs-item'}>
                        {body}
                      </Link>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <>
              <div className="labs-cols" style={{ padding: '14px 16px 12px' }}>
                {LAB_GROUPS.map(g => (
                  <div key={g.key}>
                    <div style={{ fontFamily: SANS, fontSize: 11, fontWeight: 800, letterSpacing: '.11em', textTransform: 'uppercase', color: '#7B7266', padding: '4px 10px 6px' }}>
                      {GROUP_HEAD[g.key]}
                    </div>
                    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 }}>
                      {columnLabsIn(g.key).map(item => {
                        const pill = PILL[item.status]
                        const isGreyed = GREYED_OUT_LABS.includes(item.href)
                        const body = (
                          <>
                            <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                              <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 14, color: isGreyed ? '#7B7266' : '#231F1B' }}>{item.label}</span>
                              <span style={{ fontFamily: SANS, fontSize: 9.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', background: pill.bg, color: pill.fg, padding: '2px 6px', borderRadius: 4, flexShrink: 0 }}>
                                {item.badge ?? STATUS_LABEL[item.status]}
                              </span>
                            </span>
                            {item.question && (
                              <span style={{ display: 'block', fontFamily: SANS, fontSize: 12, fontWeight: 500, color: isGreyed ? '#7B7266' : '#5B5347', marginTop: 2, lineHeight: 1.35 }}>
                                {item.question}
                              </span>
                            )}
                          </>
                        )
                        return (
                          <li key={item.href}>
                            {isGreyed && PRERELEASE_HIDDEN ? (
                              <div aria-disabled="true" className="labs-item labs-item-muted" style={{ cursor: 'not-allowed', userSelect: 'none' }}>
                                {body}
                              </div>
                            ) : (
                              <Link href={item.href} onClick={() => setOpen(false)} className={isGreyed ? 'labs-item labs-item-muted' : 'labs-item'}>
                                {body}
                              </Link>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </div>

              <div
                style={{
                  background: '#FAF8F3',
                  borderTop: '1px solid #E7E2D8',
                  padding: '11px 20px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontFamily: SANS, fontSize: 11, fontWeight: 800, letterSpacing: '.09em', textTransform: 'uppercase', color: '#7B7266', marginRight: 2 }}>
                    In development
                  </span>
                  {upcoming.map(item => (
                    <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="labs-soon-chip">
                      {item.label}
                    </Link>
                  ))}
                </div>
                <Link
                  href="/mlb/lab"
                  onClick={() => setOpen(false)}
                  style={{ fontFamily: SANS, fontSize: 13, fontWeight: 800, color: '#C83B0E', textDecoration: 'none', whiteSpace: 'nowrap' }}
                >
                  All labs →
                </Link>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
