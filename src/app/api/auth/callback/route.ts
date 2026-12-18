import { publicUrl } from '@/lib/public-url'
import { NextRequest, NextResponse } from 'next/server'
import { safeReturnPath } from '@/lib/attribution'
import { consumeLoginLink, createSession } from '@/lib/auth'

export const dynamic = 'force-dynamic'

const NO_STORE = {
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
  Vary: 'Cookie',
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token')

  if (!token) {
    return NextResponse.redirect(publicUrl(req, '/login?error=missing'), { status: 303, headers: NO_STORE })
  }

  const subscriber = await consumeLoginLink(token)

  if (!subscriber) {
    return NextResponse.redirect(publicUrl(req, '/login?error=invalid-or-expired'), { status: 303, headers: NO_STORE })
  }

  const sessionToken = await createSession(subscriber.id)

  // ?next= (same-site paths only), then the page they signed up from, then their dashboard.
  const next = safeReturnPath(req.nextUrl.searchParams.get('next')) ?? safeReturnPath(subscriber.return_to) ?? '/me'
  const res = NextResponse.redirect(publicUrl(req, next), { status: 303, headers: NO_STORE })
  // Attach Set-Cookie directly on the redirect response so Cloudflare/Cloud Run never strips it.
  res.cookies.set('edge_session', sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60,
    path: '/',
  })
  return res
}
