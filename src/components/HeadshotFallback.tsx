'use client'
// Why this exists: MLB's photo host answers 404 during the lockout, and ~80 legacy components use plain <img> tags for headshots.
// On error, this first swaps to the mapped ESPN headshot (espnHeadshotUrl), then retries cached mlb-images widths,
// and only falls back to a neutral generic silhouette if every source fails.
import { useEffect } from 'react'
import { HEADSHOT_FALLBACK_WIDTHS } from '@/lib/headshot-width'
import { espnHeadshotUrl } from '@/lib/espn-headshot'

const PHOTO = /img\.mlbstatic\.com\/mlb-images\/image\/upload\/w_(\d+)[^/]*\/v1\/people\/(\d+)\/headshot\/67\/current/
const GENERIC = 'https://img.mlbstatic.com/mlb-images/image/upload/w_120,q_auto:best/v1/people/generic/headshot/67/current'

function retry(img: HTMLImageElement) {
  if (img.dataset.hsManaged) return
  const m = PHOTO.exec(img.currentSrc || img.src)
  if (!m) {
    // If an ESPN fallback itself failed, continue with MLB widths using saved mlbId
    const savedId = img.dataset.hsMlbId
    if (!savedId) return
    const tried = new Set((img.dataset.hsTried ?? '').split(',').filter(Boolean).map(Number))
    const nextW = HEADSHOT_FALLBACK_WIDTHS.find(w => !tried.has(w))
    if (nextW) {
      tried.add(nextW)
      img.dataset.hsTried = [...tried].join(',')
      img.src = `https://img.mlbstatic.com/mlb-images/image/upload/w_${nextW},q_auto:best/v1/people/${savedId}/headshot/67/current`
    } else if (!img.src.includes('/people/generic/')) {
      img.src = GENERIC
    }
    return
  }

  const currentW = Number(m[1])
  const id = m[2]
  img.dataset.hsMlbId = id
  const tried = new Set((img.dataset.hsTried ?? '').split(',').filter(Boolean).map(Number))
  tried.add(currentW)
  img.dataset.hsTried = [...tried].join(',')

  if (!img.dataset.hsEspnTried) {
    img.dataset.hsEspnTried = '1'
    const espn = espnHeadshotUrl(Number(id))
    if (espn) {
      img.src = espn
      return
    }
  }

  const nextW = HEADSHOT_FALLBACK_WIDTHS.find(w => !tried.has(w))
  if (nextW) {
    img.src = `https://img.mlbstatic.com/mlb-images/image/upload/w_${nextW},q_auto:best/v1/people/${id}/headshot/67/current`
  } else if (!img.src.includes('/people/generic/')) {
    img.src = GENERIC
  }
}

export default function HeadshotFallback() {
  useEffect(() => {
    const isTarget = (img: HTMLImageElement) =>
      (img.src.includes('mlbstatic.com') && img.src.includes('/headshot/')) ||
      (img.src.includes('espncdn.com') && Boolean(img.dataset.hsMlbId))

    const onError = (e: Event) => {
      const t = e.target
      if (t instanceof HTMLImageElement && isTarget(t)) retry(t)
    }
    document.addEventListener('error', onError, true)
    document.querySelectorAll('img').forEach((img) => {
      if (img.complete && img.naturalWidth === 0 && isTarget(img)) retry(img)
    })
    return () => document.removeEventListener('error', onError, true)
  }, [])
  return null
}
