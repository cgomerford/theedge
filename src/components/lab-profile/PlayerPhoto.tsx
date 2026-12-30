'use client'

// The round portrait in the lab header: the ESPN photo where we have one, otherwise our own avatar (club colour and jersey number, or initials).
import { useEffect, useRef, useState } from 'react'
import { C } from '@/components/team/ui'
import { espnHeadshotUrl } from '@/lib/espn-headshot'

export default function PlayerPhoto({ id, name, color, number, size = 104 }: { id: number; name: string; color?: string; number?: string | null; size?: number }) {
  const src = espnHeadshotUrl(id), [failed, setFailed] = useState<string | null>(null), ref = useRef<HTMLImageElement>(null)
  // A server-rendered picture can fail before React is listening for the error event.
  useEffect(() => { const el = ref.current; if (el && el.complete && el.naturalWidth === 0) setFailed(src) }, [src])
  const club = color ?? C.orange
  const box: React.CSSProperties = { width: size, height: size, flexShrink: 0, borderRadius: '50%', border: `3px solid ${club}`, background: C.card, overflow: 'hidden', display: 'block' }
  const mark = number || name.split(' ').map(w => w[0]).slice(0, 2).join('')
  return (
    <span className="pp" style={box}>
      {src && failed !== src
        // eslint-disable-next-line @next/next/no-img-element
        ? <img ref={ref} src={src} alt={name} onError={() => setFailed(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }} />
        : <svg viewBox="0 0 80 80" width="100%" height="100%" role="img" aria-label={`No photo of ${name}`}>
            <rect width="80" height="80" fill={club} />
            <path d="M24 24l10-6q6 6 12 0l10 6 8 12-9 6-3-4v26H28V38l-3 4-9-6z" fill={C.card} />
            <text x="40" y="53" textAnchor="middle" fontSize="17" fontWeight="800" fill={club}>{mark}</text>
          </svg>}
    </span>
  )
}
