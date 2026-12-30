'use client'

// src/components/me/nerve/motionBits.tsx
//
// The moving parts of the My x9Lab Overview. Each one is a spring that starts from wherever the thing is on screen right now, so a second tap mid-move
// turns it round instead of jumping. MotionConfig reducedMotion="user" in the shell switches the movement off for people who ask their device for that.
import { useId, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

export const SPRING = { type: 'spring', bounce: 0, visualDuration: 0.35 } as const

export function Seg<T extends string>({ label, items, value, onChange }: { label: string; items: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  const id = useId()
  return (
    <div className="mo-seg" role="group" aria-label={label}>
      {items.map(i => (
        <button key={i.id} type="button" aria-pressed={i.id === value} onClick={() => onChange(i.id)}>
          {i.id === value && <motion.span layoutId={id} className="thumb" transition={SPRING} />}
          <span className="t">{i.label}{i.count != null && <i className="mo-num">{i.count}</i>}</span>
        </button>
      ))}
    </div>
  )
}

/** Opens by height; closed content is out of the page, so it cannot be tabbed into. */
export function Fold({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={SPRING} className="mo-fold" style={{ overflow: 'hidden' }}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

const PATHS = {
  home: 'M3 8.5L9 3l6 5.5V15H3z', games: 'M3 4h12v11H3zM3 8h12M6 2v3M12 2v3', gm: 'M2 6h12l-3-3M16 12H4l3 3',
  map: 'M9 16s5-4.6 5-8.5A5 5 0 0 0 4 7.5C4 11.4 9 16 9 16zM9 9.2a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4z', cards: 'M3 5h8v10H3zM7 5V3h8v10h-4',
  notes: 'M4 2h7l3 3v11H4zM7 8h4M7 11h4', all: 'M3 3h5v5H3zM10 3h5v5h-5zM3 10h5v5H3zM10 10h5v5h-5z', cup: 'M4 3h10v3a5 5 0 0 1-10 0zM9 11v4M6 15h6',
  trend: 'M2 13l4-5 3 3 6-7', compare: 'M4 15V7M9 15V3M14 15v-5', graph: 'M3 3v12h12M6 11h.01M9 7h.01M13 9h.01M11 12h.01',
  eye: 'M2 9s2.7-5 7-5 7 5 7 5-2.7 5-7 5-7-5-7-5zM9 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', settings: 'M3 5h7M13 5h2M3 13h2M8 13h7M11.5 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6.5 15a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  back: 'M11 4L6 9l5 5', go: 'M7 4l5 5-5 5', down: 'M4 7l5 5 5-5', dots: 'M4 9h.01M9 9h.01M14 9h.01', undo: 'M6 4L3 7l3 3M3 7h8a4 4 0 0 1 0 8H8',
} as const
export type IconName = keyof typeof PATHS

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
