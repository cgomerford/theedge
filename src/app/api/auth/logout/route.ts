import { NextRequest, NextResponse } from 'next/server'
import { logout } from '@/lib/auth'
import { publicUrl } from '@/lib/public-url'

export const dynamic = 'force-dynamic'

const NO_STORE = {
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
  Vary: 'Cookie',
}

export async function POST(req: NextRequest) {
  await logout()
  const res = NextResponse.redirect(publicUrl(req, '/?logged-out=1'), { status: 303, headers: NO_STORE })
  // Explicitly expire the session cookie on the redirect response with matching attributes.
  res.cookies.set('edge_session', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 0,
    expires: new Date(0),
    path: '/',
  })
  return res
}
