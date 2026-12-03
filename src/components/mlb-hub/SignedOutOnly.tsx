'use client'
// src/components/mlb-hub/SignedOutOnly.tsx
//
// Wraps the parts of the hub that exist to introduce the site or ask for an account (the hero, the large labs row, "What an account gets you", "Why x9Lab"). They are in the cached page HTML for everyone, so a
// signed-out visitor sees them at once. Once /api/me/hub says the person is signed in, they are removed from the page entirely (not only hidden), so nothing on a signed-in view asks for an account.
// The className is the same .hub-so rule page.tsx uses to hide them before first paint for a returning signed-in person.
import type { ReactNode } from 'react'
import { useHubViewer } from './HubViewerProvider'

export default function SignedOutOnly({ children }: { children: ReactNode }) {
  const { state } = useHubViewer()
  if (state === 'in') return null
  return <div className="hub-so">{children}</div>
}
