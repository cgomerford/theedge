'use client'
// Why this exists: MLB's photo host answers 404 for uncached widths during the lockout, and ~80 components use plain <img> tags for headshots.
// Rather than jumping to mlb-photos (which returns a blue MLB shield during the lockout), this retries the highest-hit cached widths on
// mlb-images in turn (120, 213, 180, 240, 96, 360, 640), and only falls back to a neutral generic silhouette if every cached width fails.
import { useEffect } from 'react'
import { HEADSHOT_FALLBACK_WIDTHS } from '@/lib/headshot-width'

const PHOTO = /img\.mlbstatic\.com\/mlb-images\/image\/upload\/w_(\d+)[^/]*\/v1\/people\/(\d+)\/headshot\/67\/current/
const GENERIC = 'https://img.mlbstatic.com/mlb-images/image/upload/w_120,q_auto:best/v1/people/generic/headshot/67/current'

function retry(img: HTMLImageElement) {
  if (img.dataset.hsManaged) return
  const m = PHOTO.exec(img.currentSrc || img.src)
  if (!m) return
  const currentW = Number(m[1])
  const id = m[2]
  const tried = new Set((img.dataset.hsTried ?? '').split(',').filter(Boolean).map(Number))
  tried.add(currentW)
  img.dataset.hsTried = [...tried].join(',')

  const nextW = HEADSHOT_FALLBACK_WIDTHS.find(w => !tried.has(w))
  if (nextW) {
    img.src = `https://img.mlbstatic.com/mlb-images/image/upload/w_${nextW},q_auto:best/v1/people/${id}/headshot/67/current`
  } else if (!img.src.includes('/people/generic/')) {
    img.src = GENERIC
  }
}

export default function HeadshotFallback() {
  useEffect(() => {
    const onError = (e: Event) => {
      const t = e.target
      if (t instanceof HTMLImageElement && t.src.includes('mlbstatic.com') && t.src.includes('/headshot/')) retry(t)
    }
    document.addEventListener('error', onError, true)
    document.querySelectorAll('img').forEach((img) => {
      if (img.complete && img.naturalWidth === 0 && img.src.includes('mlbstatic.com') && img.src.includes('/headshot/')) retry(img)
    })
    return () => document.removeEventListener('error', onError, true)
  }, [])
  return null
}
