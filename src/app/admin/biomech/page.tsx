// src/app/admin/biomech/page.tsx
//
// Biomechanics Lab (admin, local dev only). Paste Savant play links, press one button, and the local pipeline (biomech/run.py) downloads the clips, tracks the pitcher,
// finds the delivery events, measures them and joins each pitch to Statcast. Behind the /admin password (src/proxy.ts). Clips and overlay videos never leave this machine.
import { C, SANS } from '@/components/team/ui'
import BiomechLab from './BiomechLab'

export const metadata = { title: 'Biomechanics Lab - x9Lab', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default function BiomechPage() {
  return (
    <main style={{ background: C.cream, minHeight: '100vh', padding: '36px 32px 90px', fontFamily: SANS }}>
      <div style={{ maxWidth: 1800, margin: '0 auto' }}>
        <div style={{ fontSize: 10, color: C.orange, letterSpacing: '.14em', fontWeight: 700 }}>BIOMECHANICS LAB</div>
        <h1 style={{ fontWeight: 800, fontSize: 'clamp(30px, 4vw, 46px)', letterSpacing: '-.02em', lineHeight: 1.05, margin: '6px 0 8px', color: C.ink }}>Paste a Savant link, see the delivery.</h1>
        <p style={{ fontSize: 15, color: '#5b5347', maxWidth: 820, lineHeight: 1.5, margin: '0 0 22px' }}>
          Paste a pitch link and the body is tracked frame by frame. The video on the left shows the skeleton, the shoulder and hip lines and the joint angles; the report on the right
          covers the tempo, every phase from set to finish, and how the numbers compare with Statcast. Everything runs on this computer; the footage is never uploaded.
        </p>
        <BiomechLab />
      </div>
    </main>
  )
}
