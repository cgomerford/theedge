import { publicUrl } from '@/lib/public-url'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase'
import { welcomeEmail } from '@/lib/email/auth'
import { Resend } from 'resend'
import crypto from 'crypto'
import { CONTACT_EMAIL } from '@/lib/site'
import { log } from '@/lib/log'

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token')

  if (!token) {
    return NextResponse.redirect(publicUrl(req, '/?verify-error=missing'), { status: 303 })
  }

  const supa = createAdminClient()

  // Find the subscriber
  const { data: sub, error } = await supa
    .from('subscribers')
    .select('id, email, email_verified, preferences_token')
    .eq('verification_token', token)
    .single()

  if (error || !sub) {
    return NextResponse.redirect(publicUrl(req, '/?verify-error=invalid'), { status: 303 })
  }

  if (sub.email_verified) {
    return NextResponse.redirect(
      publicUrl(req, `/preferences/${sub.preferences_token}?already-verified=1`),
      { status: 303 }
    )
  }

  // Mark verified
  await supa
    .from('subscribers')
    .update({ email_verified: true })
    .eq('id', sub.id)

  // Send the welcome email
  if (process.env.RESEND_API_KEY && sub.preferences_token) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY)
      const content = welcomeEmail(sub.email, sub.preferences_token)
      const { error: sendError } = await resend.emails.send({
        from: `x9Lab <${CONTACT_EMAIL}>`,
        to: sub.email,
        subject: content.subject,
        html: content.html,
        text: content.text,
      })
      if (sendError) log.error('Verify email', 'Resend rejected the send', [sendError.name, sendError.message].join(' '))
    } catch (e) {
      log.error('verify', 'Welcome email failed', e)
    }
  }

  // Create a session manually on the SAME response object
  const sessionToken = crypto.randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days

  await supa.from('sessions').insert({
    subscriber_id: sub.id,
    token: sessionToken,
    expires_at: expiresAt.toISOString(),
  })

  // Build redirect with cookie on the SAME response
  const response = NextResponse.redirect(
    publicUrl(req, `/preferences/${sub.preferences_token}?verified=1`),
    { status: 303 }
  )

  response.cookies.set('edge_session', sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60,
    path: '/',
  })

  return response
}