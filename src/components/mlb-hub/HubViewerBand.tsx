'use client'
// src/components/mlb-hub/HubViewerBand.tsx
//
// The slot above the signed-out hero where a signed-in person's own band goes. It is always in the page HTML but hidden by CSS (the .hub-si rule in page.tsx) until HubViewerProvider marks the page as
// data-hub="in", which hides the signed-out hero and shows this: FreeBand for a free account, ProBand for a Pro one. While the call is out it shows a skeleton about as tall as that band (the browser remembers which tier it was), so what is below moves little when the band arrives; the band itself has no forced minimum height, so it never leaves a gap.
// Signed out: renders nothing at all, so the signed-out page stays exactly as it is.
import FreeBand from './FreeBand'
import ProBand from './ProBand'
import { useHubViewer } from './HubViewerProvider'

export default function HubViewerBand() {
  const { state, viewer } = useHubViewer()
  if (state === 'out') return null
  return (
    <div className="hub-si">
      {viewer ? (viewer.tier === 'pro' ? <ProBand viewer={viewer} /> : <FreeBand viewer={viewer} />) : (
        <div aria-hidden="true" className="hub-skel" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <div style={{ height: 56, width: 320, background: '#EDEAE2', borderRadius: 6 }} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
            {[0, 1, 2, 3].map(i => <div key={i} style={{ height: 98, background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6 }} />)}
          </div>
          <div style={{ height: 110, background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6 }} />
        </div>
      )}
    </div>
  )
}
