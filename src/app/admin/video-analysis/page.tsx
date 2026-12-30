// src/app/admin/video-analysis/page.tsx
//
// Full-bleed dark MLB Video Room workstation (/admin/video-analysis, local dev only).
// Auth: src/proxy.ts guards every /admin path; on top of that the page 404s in a production build.
import { notFound } from 'next/navigation'
import VideoWorkspace from '@/components/admin/video/VideoWorkspace'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Video Room · X9LAB', robots: { index: false, follow: false } }

export default function VideoAnalysisPage() {
  if (process.env.NODE_ENV === 'production') notFound()
  return <VideoWorkspace />
}
