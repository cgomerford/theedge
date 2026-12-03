// src/app/api/auth/status/route.ts
//
// Who is looking: drives the header, the mobile menu and the sign-up prompts. Uncached on purpose so the pages around it can stay ISR.
// Signed out returns only { authenticated: false, is_pro: false }. Signed in adds two letters of initials and the email's local part
// (the header's account label until a display name exists); no other personal data.
import { NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { resolveViewer, getLookupsLeft, perDayFor } from '@/lib/ask-lookups'

export const dynamic = 'force-dynamic'

/** First letter of the first two parts of the email's local part (split on . _ -), else its first two letters. Uppercase. */
function initialsFromEmail(email: string): string {
  const local = email.split('@')[0] ?? ''
  const parts = local.split(/[._-]+/).filter(Boolean)
  const letters = parts.length >= 2 ? parts[0][0] + parts[1][0] : local.slice(0, 2)
  return (letters || '?').toUpperCase()
}

const NO_STORE = { 'Cache-Control': 'private, no-store' }

export async function GET(req: Request) {
  try {
    const subscriber = await getCurrentSubscriber()
    const wantLookups = new URL(req.url).searchParams.get('lookups') === '1'

    let lookupsLeft: number | null | undefined = undefined
    let perDay: number | null | undefined = undefined
    if (wantLookups) {
      // Lookups left today for the ask lab: only queried when explicitly requested (?lookups=1) so normal page loads do zero DB RPCs.
      const viewer = await resolveViewer(req)
      lookupsLeft = await getLookupsLeft(viewer).catch(() => null)
      perDay = perDayFor(viewer)
    }

    if (!subscriber) {
      return NextResponse.json(
        wantLookups
          ? { authenticated: false, is_pro: false, lookupsLeft, perDay }
          : { authenticated: false, is_pro: false },
        { headers: NO_STORE },
      )
    }

    return NextResponse.json(
      {
        authenticated: true,
        is_pro: subscriber.is_pro ?? false,
        initials: initialsFromEmail(subscriber.email),
        label: (subscriber.email.split('@')[0] ?? '').slice(0, 40),
        ...(wantLookups ? { lookupsLeft, perDay } : {}),
      },
      { headers: NO_STORE },
    )
  } catch {
    return NextResponse.json({ authenticated: false, is_pro: false }, { headers: NO_STORE })
  }
}
