'use client'
// src/components/mlb-hub/HubViewerProvider.tsx
//
// Who is looking at the /mlb hub, learned once after the page loads: one call to the private /api/me/hub (no-store) shared by every piece of the personal band through context. The page itself is the same
// cached HTML for everyone; this only decides, in the browser, whether to swap the signed-out sections for the person's own band.
//   - Signed out (401): nothing changes. The flag below is cleared.
//   - Signed in: sets data-hub="in" on the root element (CSS in page.tsx hides the signed-out sections and shows the band) and remembers that in localStorage.
//   - The remembered flag is read by a tiny inline script in page.tsx BEFORE first paint, so a returning signed-in person sees the band's skeleton in place of the hero from the first frame (no flash of the
//     signed-out hero, no jump when the data arrives). A first visit after signing in has no flag yet, so the band appears once, after the call. A signed-out visitor never has the flag: nothing is reserved.
// One request only: a module-level promise is shared, so React's double effect in development does not call twice.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAccount } from '@/components/header/useAccount'
import type { HubViewerFree, HubViewerPro } from '@/lib/mlb-hub/types'

export const HUB_FLAG = 'x9.hub.in'
type Viewer = HubViewerFree | HubViewerPro
type State = { state: 'loading' | 'out' | 'in'; viewer: Viewer | null }
const Ctx = createContext<State>({ state: 'loading', viewer: null })
export const useHubViewer = () => useContext(Ctx)

let pending: Promise<Viewer | null | undefined> | null = null
function load(): Promise<Viewer | null | undefined> {
  if (!pending) {
    const q = typeof location !== 'undefined' && new URLSearchParams(location.search).get('pro') === '0' ? '?pro=0' : ''   // dev preview of the free view; the route ignores it on a deployed build
    pending = fetch(`/api/me/hub${q}`, { credentials: 'same-origin', cache: 'no-store' })
      .then(async r => (r.status === 401 ? null : r.ok ? ((await r.json()) as Viewer) : undefined))   // null = signed out, undefined = the call failed
      .catch(() => undefined)
    setTimeout(() => { pending = null }, 5000)
  }
  return pending
}

export default function HubViewerProvider({ children }: { children: ReactNode }) {
  const acct = useAccount()
  const root = useRef<HTMLDivElement>(null)
  const [st, setSt] = useState<State>({ state: 'loading', viewer: null })
  useEffect(() => {
    if (acct.state === 'loading') return
    if (acct.state === 'signed-out') {
      setSt({ state: 'out', viewer: null })
      root.current?.removeAttribute('data-hub'); root.current?.removeAttribute('data-tier')
      try { localStorage.removeItem(HUB_FLAG) } catch { /* ignore */ }
      return
    }
    let off = false
    load().then(v => {
      if (off) return
      if (v) {
        setSt({ state: 'in', viewer: v })
        root.current?.setAttribute('data-hub', 'in'); root.current?.setAttribute('data-tier', v.tier)
        try { localStorage.setItem(HUB_FLAG, v.tier) } catch { /* private window: it works, it just forgets */ }
      } else {
        setSt({ state: 'out', viewer: null })
        root.current?.removeAttribute('data-hub'); root.current?.removeAttribute('data-tier')
        if (v === null) { try { localStorage.removeItem(HUB_FLAG) } catch { /* ignore */ } }
      }
    })
    return () => { off = true }
  }, [acct.state])
  return <Ctx.Provider value={st}><div ref={root} id="hub-root" suppressHydrationWarning>{children}</div></Ctx.Provider>
}
