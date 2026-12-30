'use client'

// src/components/lab-profile/ScrollCues.tsx
//
// Universal lab scroll cue: adds a subtle fade + "Scroll for more columns ->" tag on overflowing
// wide tables, and a frosted Apple-style floating "More below: <section>" jump button that works
// automatically across every Batting Lab and Pitching Lab tab.

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { C } from '@/components/team/ui'

const SEEN = 'x9-lab-see-below-seen'
const BLUE_ACCENT = '#1D4ED8'
const BLUE_BORDER = 'rgba(29, 78, 216, 0.24)'
const BLUE_TEXT = '#1E40AF'

function findHeadings(): HTMLElement[] {
  const root =
    document.querySelector<HTMLElement>('[data-lab-stage]') ??
    document.querySelector<HTMLElement>('.ov-main') ??
    document.querySelector<HTMLElement>('main')
  if (!root) return []

  const raw = [
    ...root.querySelectorAll<HTMLElement>('.ov-h, [data-cue], section > h2, section > h3, section > div > h2, section > div > h3, section > div > div > h2, section > div > div > h3'),
  ]
  const seen = new Set<string>()
  const out: HTMLElement[] = []
  for (const el of raw) {
    if (el.closest('nav') || el.closest('header') || el.closest('table')) continue
    const txt = (el.dataset.cue || el.textContent || '').replace(/\s+/g, ' ').trim()
    if (!txt || txt.length < 3 || txt.length > 78) continue
    const rect = el.getBoundingClientRect()
    if (rect.width === 0 && rect.height === 0) continue
    if (seen.has(txt)) continue
    seen.add(txt)
    out.push(el)
  }
  return out
}

export default function ScrollCues({ global = false }: { global?: boolean }) {
  const pathname = usePathname()
  const [next, setNext] = useState<string | null>(null)
  const done = useRef(false)

  useEffect(() => {
    // If mounted at the LabShell level (global=true), let local child mounts stay inert to avoid duplicates.
    if (!global && document.querySelector('style[data-scroll-cues-global="1"]')) {
      return
    }

    const seen = () => { try { return done.current || sessionStorage.getItem(SEEN) === '1' } catch { return done.current } }
    const check = () => {
      document.querySelectorAll<HTMLElement>('.ov-ptw, .ov-scroll').forEach(box => {
        if (box.closest('nav') || box.closest('header')) return
        const more = box.scrollWidth - box.clientWidth - box.scrollLeft > 8
        let tag = box.previousElementSibling as HTMLElement | null
        if (!tag?.classList.contains('sc-side')) {
          if (!more) return
          tag = document.createElement('p')
          tag.className = 'sc-side'
          tag.textContent = 'Scroll for more columns →'
          box.before(tag)
          box.addEventListener('scroll', check, { passive: true })
        }
        tag.hidden = !more
        box.classList.toggle('sc-fade', more)
      })

      const heads = findHeadings()
      const head = heads.find(h => h.getBoundingClientRect().top > window.innerHeight - 48)
      const atEnd = window.scrollY + window.innerHeight > document.documentElement.scrollHeight - 140
      const label = head ? (head.dataset.cue || head.textContent || '').replace(/\s+/g, ' ').trim() : null
      setNext(atEnd || seen() ? null : label)
    }
    // The jump button is a hint, not furniture: once he has scrolled it goes, and it stays away for the rest of the visit.
    const onScroll = () => {
      if (window.scrollY > 40) { try { sessionStorage.setItem(SEEN, '1') } catch { /* private mode: it just shows again */ } done.current = true }
      check()
    }

    check()
    const t1 = window.setTimeout(check, 300)
    const t2 = window.setTimeout(check, 950)
    const watch = new ResizeObserver(check)
    watch.observe(document.body)
    const mut = new MutationObserver(check)
    const target = document.querySelector('[data-lab-stage]') ?? document.body
    mut.observe(target, { childList: true, subtree: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      watch.disconnect()
      mut.disconnect()
      window.removeEventListener('scroll', onScroll)
    }
  }, [global, pathname])

  const go = () => {
    const head = findHeadings().find(
      h => (h.dataset.cue || h.textContent || '').replace(/\s+/g, ' ').trim() === next,
    )
    head?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <>
      <style data-scroll-cues-global={global ? '1' : undefined}>{`
        .sc-side{font-size:11px;font-weight:800;color:${BLUE_TEXT};text-align:right;margin:0 0 4px}
        .sc-fade{-webkit-mask-image:linear-gradient(to right,#000 calc(100% - 36px),transparent);mask-image:linear-gradient(to right,#000 calc(100% - 36px),transparent)}
        .sc-more{
          position:fixed;left:50%;bottom:16px;z-index:45;
          transform:translateX(-50%);
          min-height:44px;max-width:calc(100vw - 32px);padding:0 16px;
          border-radius:10px;border:1px solid ${BLUE_BORDER};
          background:rgba(255,255,255,0.82);
          -webkit-backdrop-filter:blur(18px) saturate(180%);
          backdrop-filter:blur(18px) saturate(180%);
          box-shadow:0 8px 24px rgba(15,23,42,0.10),0 1px 2px rgba(15,23,42,0.06);
          color:${BLUE_TEXT};font:inherit;font-size:13px;font-weight:800;
          cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
          display:inline-flex;align-items:center;gap:8px;
          transition:transform 140ms cubic-bezier(0.23,1,0.32,1),background-color 140ms ease,box-shadow 140ms ease;
          animation:sc-enter 220ms cubic-bezier(0.23,1,0.32,1) both;
          -webkit-tap-highlight-color:transparent;
        }
        .sc-more:hover{background:rgba(255,255,255,0.95);box-shadow:0 10px 28px rgba(29,78,216,0.15),0 1px 3px rgba(15,23,42,0.08)}
        .sc-more:active{transform:translateX(-50%) scale(0.965)}
        .sc-more-arrow{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:6px;background:rgba(29,78,216,0.10);color:${BLUE_ACCENT};font-size:12px;flex:none}
        @keyframes sc-enter{from{opacity:0;transform:translate(-50%,10px) scale(0.96)}to{opacity:1;transform:translate(-50%,0) scale(1)}}
        @media (prefers-reduced-motion:reduce){.sc-more{animation:none;transition:none}.sc-more:active{transform:translateX(-50%)}}
        @media (prefers-reduced-transparency:reduce){.sc-more{background:${C.card};backdrop-filter:none;-webkit-backdrop-filter:none}}
      `}</style>
      {next && (
        <button type="button" className="sc-more" onClick={go}>
          <span>See below: {next}</span>
          <span className="sc-more-arrow" aria-hidden="true">↓</span>
        </button>
      )}
    </>
  )
}
