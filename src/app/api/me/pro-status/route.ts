// src/app/api/me/pro-status/route.ts
//
// Private: is this viewer a Pro member? For client islands on cached pages (the Pitching Lab Overview's story export), so the page
// itself never reads the session. Decided by isProViewer() (src/lib/require-pro.ts), which never defaults to true.
import { NextResponse } from 'next/server'
import { isProViewer } from '@/lib/require-pro'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    return NextResponse.json({ isPro: await isProViewer() }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    console.error('[pro-status] error:', e instanceof Error ? e.message : e)
    return NextResponse.json({ isPro: false }, { headers: { 'Cache-Control': 'private, no-store' } })
  }
}
