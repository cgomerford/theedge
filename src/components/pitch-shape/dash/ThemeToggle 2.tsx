'use client'

// src/components/pitch-shape/dash/ThemeToggle.tsx
//
// Light / dark switch for the Pitch Shape Lab dashboard (George, 2026-12-10: "create a dark mode"; this is a deliberate exception to the
// no-dark-surfaces rule, scoped to this lab and off by default). The choice is kept in localStorage ('psd-theme') and written to
// <html data-psd-theme="dark">; THEME_BOOT runs before the dashboard paints so a dark choice never flashes light first.
// How it draws: dashCss gives the lab root navy values for the --x9-* colour variables (DARK_CSS), so every C colour follows without rewriting
// each component. PNG exports keep the light canvas colour.
import { Fragment, useEffect, useSyncExternalStore, type ReactNode } from 'react'

const KEY = 'psd-theme'
const EVT = 'psd-theme'
const subscribe = (f: () => void) => { window.addEventListener(EVT, f); return () => window.removeEventListener(EVT, f) }
const readDark = () => document.documentElement.dataset.psdTheme === 'dark'

/** Remounts its children when the theme flips, so every canvas map and memoised picture redraws in the new colours (canvas cannot follow CSS variables). */
export function ThemeScope({ children }: { children: ReactNode }) {
  const dark = useSyncExternalStore(subscribe, readDark, () => false)
  return <Fragment key={dark ? 'dark' : 'light'}>{children}</Fragment>
}

/** inline script for the server render: applies a saved dark choice before first paint */
export const THEME_BOOT = `try{if(localStorage.getItem('${KEY}')==='dark')document.documentElement.dataset.psdTheme='dark'}catch(e){}`

export default function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, readDark, () => false)
  useEffect(() => () => { delete document.documentElement.dataset.psdTheme }, []) // leaving the lab returns the rest of the site to light
  const flip = () => {
    const next = !dark
    if (next) document.documentElement.dataset.psdTheme = 'dark'
    else delete document.documentElement.dataset.psdTheme
    try { localStorage.setItem(KEY, next ? 'dark' : 'light') } catch { /* private mode: the switch still works for this visit */ }
    window.dispatchEvent(new Event(EVT))
  }
  return (
    <button type="button" className="psd-theme" onClick={flip} aria-pressed={dark} title={dark ? 'Switch to light' : 'Switch to dark'}>
      <span aria-hidden>{dark ? '☀' : '☾'}</span>{dark ? 'Light' : 'Dark'}
    </button>
  )
}
