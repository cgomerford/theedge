'use client'
// Why this exists: MLB's photo host answers 404 (not a placeholder) for a player with no photo, and ~80 components use plain <img> tags for headshots.
// Rather than edit every one, this watches for failed headshot images and retries them: 1) the MiLB photo, 2) MLB's generic silhouette. It renders nothing.
// Failed images that finished loading before this component hydrated are caught by the sweep on mount.
import { useEffect } from 'react'

const PHOTO = /img\.mlbstatic\.com\/mlb-images\/image\/upload\/(w_\d+)[^/]*\/v1\/people\/(\d+)\/headshot\/67\/current/
const GENERIC = 'https://img.mlbstatic.com/mlb-images/image/upload/w_120,q_auto:best/v1/people/generic/headshot/67/current'

function retry(img: HTMLImageElement) {
  const step = Number(img.dataset.hsStep ?? '0')
  if (step >= 2) return
  const m = PHOTO.exec(img.currentSrc || img.src)
  if (step === 0 && m) {
    img.dataset.hsStep = '1'
    img.src = `https://img.mlbstatic.com/mlb-photos/image/upload/${m[1]}/v1/people/${m[2]}/headshot/milb/current`
  } else if (img.src.includes('/headshot/') && !img.src.includes('/people/generic/')) {
    img.dataset.hsStep = '2'
    img.src = GENERIC
  }
}

export default function HeadshotFallback() {
  useEffect(() => {
    const onError = (e: Event) => {
      const t = e.target
      if (t instanceof HTMLImageElement && t.src.includes('mlbstatic.com') && t.src.includes('/headshot/')) retry(t)
    }
    document.addEventListener('error', onError, true) // error events don't bubble, so listen in the capture phase
    document.querySelectorAll('img').forEach((img) => {
      if (img.complete && img.naturalWidth === 0 && img.src.includes('mlbstatic.com') && img.src.includes('/headshot/')) retry(img)
    })
    return () => document.removeEventListener('error', onError, true)
  }, [])
  return null
}
