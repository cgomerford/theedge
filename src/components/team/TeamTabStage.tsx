'use client'

import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

const EASE = [0.23, 1, 0.32, 1] as const

// Simultaneous directional cross-slide for team page tabs.
// Uses AnimatePresence mode="popLayout" so the exiting tab leaves layout flow
// immediately and slides out in the opposite direction while the entering tab
// slides in — no hard pop-out, no stacked layout jump, no sticky-rail breakage
// (outer container uses overflow-x: clip rather than overflow: hidden).
export default function TeamTabStage({
  activeTab,
  tabOrder,
  children,
}: {
  activeTab: string
  tabOrder: readonly string[]
  children: React.ReactNode
}) {
  const prefersReduced = useReducedMotion()
  const [view, setView] = useState<{ tab: string; dir: -1 | 0 | 1 }>({
    tab: activeTab,
    dir: 0,
  })

  if (view.tab !== activeTab) {
    const prevIdx = tabOrder.indexOf(view.tab)
    const nextIdx = tabOrder.indexOf(activeTab)
    const dir: -1 | 0 | 1 =
      prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx
        ? nextIdx > prevIdx
          ? 1
          : -1
        : 0
    setView({ tab: activeTab, dir })
  }

  const dir = view.dir
  const distance = prefersReduced ? 0 : 28

  return (
    <div data-lab-stage="1" style={{ position: 'relative', overflowX: 'clip', minWidth: 0, width: '100%' }}>
      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <motion.div
          key={activeTab}
          custom={dir}
          role="tabpanel"
          id={`panel-${activeTab}`}
          aria-labelledby={`tab-${activeTab}`}
          initial="enter"
          animate="center"
          exit="exit"
          variants={{
            enter: (d: number) => ({
              opacity: 0,
              x: d * distance,
              y: d === 0 && !prefersReduced ? 8 : 0,
              scale: prefersReduced ? 1 : 0.994,
            }),
            center: {
              opacity: 1,
              x: 0,
              y: 0,
              scale: 1,
              transition: prefersReduced
                ? { duration: 0.01 }
                : {
                    x: { type: 'spring', bounce: 0, duration: 0.34 },
                    y: { type: 'spring', bounce: 0, duration: 0.3 },
                    scale: { duration: 0.24, ease: EASE },
                    opacity: { duration: 0.2, ease: EASE },
                  },
            },
            exit: (d: number) => ({
              opacity: 0,
              x: d * -distance,
              scale: prefersReduced ? 1 : 0.994,
              pointerEvents: 'none' as const,
              transition: prefersReduced
                ? { duration: 0.01 }
                : {
                    x: { duration: 0.2, ease: EASE },
                    scale: { duration: 0.16, ease: EASE },
                    opacity: { duration: 0.14, ease: EASE },
                  },
            }),
          }}
          style={{ minWidth: 0, width: '100%' }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
