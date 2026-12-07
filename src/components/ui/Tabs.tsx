'use client'

import Link from 'next/link'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

export type TabItem = {
  id: string
  label: string
  badge?: string
  /** Route tab: renders a link instead of a button. Pair with `activeId`. */
  href?: string
}

// Underline tabs. Active tab = 3px sliding bar in the site orange; inactive = muted text. No pills, no filled backgrounds.
//
//  - State tabs (default): the active tab lives in the URL as ?tab=id (canonical tags strip query strings).
//    Pass `urlSync={false}` for a secondary tab set inside a page, which keeps its state locally instead.
//  - Route tabs: give each item an `href` and pass `activeId`; the bar then just links between pages.
//  - Optional `panels` keyed by tab id; every panel stays mounted and inactive ones are hidden.
//
// On mobile the bar scrolls sideways. `sticky` should be true for ONE bar per page: it is the only sticky element.
export default function Tabs({
  tabs,
  defaultTab,
  panels,
  activeId,
  value,
  onChange,
  paramName = 'tab',
  urlSync = true,
  sticky = true,
  label,
}: {
  tabs: TabItem[]
  defaultTab?: string
  panels?: Record<string, React.ReactNode>
  activeId?: string
  /** Controlled mode: the parent owns the active tab (no URL sync). */
  value?: string
  onChange?: (id: string) => void
  paramName?: string
  urlSync?: boolean
  sticky?: boolean
  label?: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const first = defaultTab ?? tabs[0]?.id
  const [local, setLocal] = useState(first)
  const fromUrl = params.get(paramName)
  const active =
    activeId ??
    value ??
    (urlSync ? (tabs.some(t => t.id === fromUrl) ? (fromUrl as string) : first) : local)

  // Optimistic active tab so the orange indicator glides immediately on click
  // while URL-synced server tabs resolve via Next.js router transition.
  const [optimistic, setOptimistic] = useState<{ id: string; from: string } | null>(null)
  const displayActive =
    optimistic && optimistic.from === active && isPending ? optimistic.id : active

  const listRef = useRef<HTMLDivElement | null>(null)
  const refs = useRef<Record<string, HTMLElement | null>>({})
  const displayActiveRef = useRef(displayActive)
  displayActiveRef.current = displayActive

  // Track direction for optional inline `panels` swaps (0 on initial mount so first paint never animates).
  const [panelView, setPanelView] = useState<{ id: string; dir: -1 | 0 | 1 }>({
    id: active,
    dir: 0,
  })
  if (panelView.id !== active) {
    const prevIdx = tabs.findIndex(t => t.id === panelView.id)
    const nextIdx = tabs.findIndex(t => t.id === active)
    const dir: -1 | 0 | 1 =
      prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx
        ? nextIdx > prevIdx
          ? 1
          : -1
        : 0
    setPanelView({ id: active, dir })
  }
  const panelDir = panelView.dir

  // Sliding underline geometry (compositor-only transform: translate3d + scaleX).
  const [bar, setBar] = useState<{ left: number; width: number; ready: boolean; animate: boolean }>({
    left: 0,
    width: 0,
    ready: false,
    animate: false,
  })
  const measuredOnceRef = useRef(false)

  const measureBar = useCallback((animate: boolean) => {
    const el = refs.current[displayActiveRef.current]
    if (!el) return
    const left = el.offsetLeft
    const width = el.offsetWidth
    setBar(prev => {
      if (prev.ready && prev.left === left && prev.width === width && prev.animate === animate) {
        return prev
      }
      return { left, width, ready: true, animate }
    })
  }, [])

  useLayoutEffect(() => {
    const shouldAnimate = measuredOnceRef.current
    measuredOnceRef.current = true
    measureBar(shouldAnimate)
  }, [displayActive, tabs.length, measureBar])

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const onResize = () => measureBar(false)
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(onResize)
      ro.observe(list)
    }
    window.addEventListener('resize', onResize, { passive: true })
    let cancelled = false
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) measureBar(false)
      })
    }
    return () => {
      cancelled = true
      ro?.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [measureBar])

  const select = useCallback(
    (id: string) => {
      if (onChange) {
        onChange(id)
        return
      }
      if (!urlSync) {
        setLocal(id)
        return
      }
      if (id === active) {
        setOptimistic(null)
        return
      }
      setOptimistic({ id, from: active })
      const next = new URLSearchParams(params.toString())
      if (id === first) next.delete(paramName)
      else next.set(paramName, id)
      const qs = next.toString()
      startTransition(() => {
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
      })
    },
    [onChange, urlSync, active, params, first, paramName, pathname, router],
  )

  useEffect(() => {
    // Scroll only the horizontal tab strip — never hijack vertical page scroll on load.
    const list = listRef.current
    const el = refs.current[displayActive]
    if (!list || !el) return
    const left = el.offsetLeft - list.offsetLeft
    const right = left + el.offsetWidth
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const behavior: ScrollBehavior = reduce ? 'auto' : 'smooth'
    if (left < list.scrollLeft) list.scrollTo({ left, behavior })
    else if (right > list.scrollLeft + list.clientWidth) {
      list.scrollTo({ left: right - list.clientWidth, behavior })
    }
  }, [displayActive])

  const onKey = (e: React.KeyboardEvent, i: number) => {
    let j = i
    if (e.key === 'ArrowRight') j = (i + 1) % tabs.length
    else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') j = 0
    else if (e.key === 'End') j = tabs.length - 1
    else return
    e.preventDefault()
    const target = tabs[j]
    if (target.href) router.push(target.href)
    else select(target.id)
    refs.current[target.id]?.focus()
  }

  return (
    <div>
      <style>{`
        .x9-tabs{position:relative;display:flex;gap:22px;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;background:#FAF8F3;border-bottom:1px solid #e7e2d8}
        .x9-tabs::-webkit-scrollbar{display:none}
        .x9-tabs.x9-sticky{position:sticky;top:var(--header-h, 56px);z-index:30}
        .x9-tab{position:relative;flex:0 0 auto;display:inline-block;appearance:none;background:none;border:0;border-bottom:3px solid transparent;margin-bottom:-1px;padding:12px 2px 10px;font:inherit;font-size:14px;font-weight:700;color:#7B7266;cursor:pointer;white-space:nowrap;text-decoration:none;transition:color 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 100ms cubic-bezier(0.23, 1, 0.32, 1)}
        .x9-tab:active{transform:scale(0.98)}
        .x9-tab[aria-selected="true"]{color:#231F1B}
        .x9-tabs:not([data-indicator-ready="true"]) .x9-tab[aria-selected="true"]{border-bottom-color:#FF5722}
        .x9-tab:focus-visible{outline:2px solid #FF5722;outline-offset:-2px;border-radius:4px}
        .x9-tab-indicator{position:absolute;left:0;bottom:0;height:3px;width:1px;background:#FF5722;transform-origin:0 50%;pointer-events:none;will-change:transform}
        .x9-tab-indicator-anim{transition:transform 220ms cubic-bezier(0.23, 1, 0.32, 1)}
        @media (hover: hover) and (pointer: fine){
          .x9-tab:not([aria-selected="true"]):hover{color:#231F1B}
        }
        @keyframes x9PanelFromRight{
          from{opacity:0;transform:translate3d(8px,0,0)}
          to{opacity:1;transform:translate3d(0,0,0)}
        }
        @keyframes x9PanelFromLeft{
          from{opacity:0;transform:translate3d(-8px,0,0)}
          to{opacity:1;transform:translate3d(0,0,0)}
        }
        .x9-tabpanel-right{animation:x9PanelFromRight 180ms cubic-bezier(0.23, 1, 0.32, 1) both}
        .x9-tabpanel-left{animation:x9PanelFromLeft 180ms cubic-bezier(0.23, 1, 0.32, 1) both}
        @media (prefers-reduced-motion: reduce){
          .x9-tab,.x9-tab-indicator{transition:none !important}
          .x9-tab:active{transform:none}
          .x9-tabpanel-right,.x9-tabpanel-left{animation:none !important}
        }
      `}</style>
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        aria-busy={isPending || undefined}
        data-indicator-ready={bar.ready ? 'true' : undefined}
        className={`x9-tabs${sticky ? ' x9-sticky' : ''}`}
      >
        {tabs.map((t, i) => {
          const isSelected = displayActive === t.id
          const common = {
            role: 'tab' as const,
            id: `tab-${t.id}`,
            'aria-selected': isSelected,
            tabIndex: isSelected ? 0 : -1,
            className: 'x9-tab',
            onKeyDown: (e: React.KeyboardEvent) => onKey(e, i),
            ref: (el: HTMLElement | null) => {
              refs.current[t.id] = el
            },
          }
          const content = (
            <>
              {t.label}
              {t.badge ? <span style={{ marginLeft: 6, fontSize: 12, fontWeight: 800, color: '#FF5722' }}>{t.badge}</span> : null}
            </>
          )
          return t.href ? (
            <Link key={t.id} href={t.href} {...common}>
              {content}
            </Link>
          ) : (
            <button key={t.id} type="button" aria-controls={`panel-${t.id}`} onClick={() => select(t.id)} {...common}>
              {content}
            </button>
          )
        })}
        {bar.ready && bar.width > 0 && (
          <span
            aria-hidden="true"
            className={`x9-tab-indicator${bar.animate ? ' x9-tab-indicator-anim' : ''}`}
            style={{ transform: `translate3d(${bar.left}px, 0, 0) scaleX(${bar.width})` }}
          />
        )}
      </div>
      {panels &&
        tabs.map(t => {
          const isOpen = active === t.id
          const animClass =
            isOpen && panelDir === 1
              ? 'x9-tabpanel-right'
              : isOpen && panelDir === -1
                ? 'x9-tabpanel-left'
                : undefined
          return (
            <div
              key={t.id}
              role="tabpanel"
              id={`panel-${t.id}`}
              aria-labelledby={`tab-${t.id}`}
              hidden={!isOpen}
              className={animClass}
            >
              {panels[t.id]}
            </div>
          )
        })}
    </div>
  )
}
