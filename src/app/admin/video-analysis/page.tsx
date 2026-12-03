// src/app/admin/video-analysis/page.tsx
//
// Video analysis: a LOCAL, admin-only workspace for George's own pitch analysis. You load a clip from MLB's own link (played by your browser straight from MLB's server) or open a file from your own computer; nothing is uploaded, stored or re-hosted, draw lines, angles and circles over it, step frame by frame, overlay or tile a second clip, and read the measured shape of the pitch beside it. Nothing here publishes video.
// Auth: src/proxy.ts guards every /admin path; on top of that the page 404s in a production build, so it can only ever run under `next dev`.
import { notFound } from 'next/navigation'
import XMark from '@/components/XMark'
import { css } from '@/app/admin/admin-css'
import VideoWorkspace from '@/components/admin/video/VideoWorkspace'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Video analysis', robots: { index: false, follow: false } }

export default function VideoAnalysisPage() {
  if (process.env.NODE_ENV === 'production') notFound()
  return (
    <main className="admin">
      <style>{css}</style>
      <div className="wrap" style={{ maxWidth: 1800 }}>
        <div className="topbar">
          <div className="brand">X9LAB <span className="sub">/ admin</span></div>
          <div className="topmeta"><a href="/admin" style={{ color: 'inherit' }}>← Admin home</a></div>
        </div>
        <section className="sec card">
          <div className="sechead">
            <span className="glyph"><XMark /></span>
            <h2>Video analysis</h2>
            <span className="tag">local only · plays from MLB's link or your own file · nothing is stored</span>
          </div>
          <VideoWorkspace />
        </section>
      </div>
    </main>
  )
}
