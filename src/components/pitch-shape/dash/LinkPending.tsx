'use client'

// src/components/pitch-shape/dash/LinkPending.tsx
//
// Put inside a next/link: while that link's page is loading it switches on the same "updating" state the ride / run boxes use (an attribute on <html>, styled in dashCss), so tapping a
// tile on "Shapes around this one" shows a spinner and dims the cards instead of looking frozen. Renders nothing itself.
import { useEffect } from 'react'
import { useLinkStatus } from 'next/link'

export default function LinkPending() {
  const { pending } = useLinkStatus()
  useEffect(() => {
    if (!pending) return
    const el = document.documentElement
    el.setAttribute('data-shape-pending', '1')
    return () => el.removeAttribute('data-shape-pending')
  }, [pending])
  return null
}
