import { publicUrl } from '@/lib/public-url'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase'
import { verificationEmail } from '@/lib/email/auth'
import { Resend } from 'resend'
import { z } from 'zod'
import { signupLimit, getClientIp } from '@/lib/ratelimit'
import crypto from 'crypto'
import { isLikelyDisposable } from '@/lib/disposable-email'
import { CONTACT_EMAIL } from '@/lib/site'
import { log } from '@/lib/log'

const SignupSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  source: z.string().max(200).optional(),
  fan_type: z.enum(['casual', 'new']).default('casual'),
})


// === TURNSTILE VERIFICATION ===
// Calls Cloudflare's siteverify endpoint to confirm the token from the form is real.
async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  if (!process.env.TURNSTILE_SECRET_KEY) {
    log.error('subscribe', 'TURNSTILE_SECRET_KEY not set — failing closed')
    return false
  }

  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret: process.env.TURNSTILE_SECRET_KEY,
        response: token,
        remoteip: ip,
      }),
    })
    const data = await res.json()
    if (!data.success) {
      log.warn('subscribe', 'Turnstile verification failed', data['error-codes'])
    }
    return data.success === true
  } catch (err) {
    log.error('subscribe', 'Turnstile fetch error', err)
    return false
  }
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req)

  // Parse form/JSON body once, into a normalized shape
  let email: string | null = null
  let source: string | null = null
  let turnstileToken: string | null = null

  const contentType = req.headers.get('content-type') ?? ''
let fanType: string = 'casual'

  if (contentType.includes('application/json')) {
    const body = await req.json()
    email = body.email
    source = body.source
    fanType = body.fan_type ?? 'casual'
    turnstileToken = body['cf-turnstile-response'] ?? body.turnstileToken
  } else {
    const formData = await req.formData()
    email = formData.get('email') as string
    source = formData.get('source') as string
    fanType = (formData.get('fan_type') as string) ?? 'casual'
    turnstileToken = formData.get('cf-turnstile-response') as string
  }

  // === Gate 1: Turnstile token must be present and valid ===
  if (!turnstileToken) {
    log.warn('subscribe', 'Signup rejected: missing Turnstile token')
    return NextResponse.redirect(publicUrl(req, '/?error=verify-failed'), { status: 303 })
  }

  const turnstileOk = await verifyTurnstile(turnstileToken, ip)
  if (!turnstileOk) {
    return NextResponse.redirect(publicUrl(req, '/?error=verify-failed'), { status: 303 })
  }

  // === Gate 2: Rate limit (existing) ===
  const { success } = await signupLimit.limit(ip)
  if (!success) {
    return NextResponse.redirect(publicUrl(req, '/?error=rate-limit'), { status: 303 })
  }

  // === Gate 3: Validate email format ===
  const parsed = SignupSchema.safeParse({ email, source })
  if (!parsed.success) {
    return NextResponse.redirect(publicUrl(req, '/?error=invalid'), { status: 303 })
  }

  // === Gate 4: Disposable-domain check ===
  if (isLikelyDisposable(parsed.data.email)) {
    log.warn('subscribe', 'Signup rejected: disposable email domain', parsed.data.email)
    // Pretend it succeeded — don't tell bots which domains we block
    return NextResponse.redirect(publicUrl(req, '/?check-email=1'), { status: 303 })
  }

  const supa = createAdminClient()

  // Check if already exists
  const { data: existing } = await supa
    .from('subscribers')
    .select('id, email_verified')
    .eq('email', parsed.data.email)
    .single()

  // If already verified, redirect to confirmation
  if (existing?.email_verified) {
    return NextResponse.redirect(publicUrl(req, '/?already-subscribed=1'), { status: 303 })
  }

  // Insert or update — set unverified, generate fresh tokens
  const verificationToken = crypto.randomUUID().replace(/-/g, '')
  const preferencesToken = crypto.randomUUID().replace(/-/g, '')

  const { error: dbError } = await supa.from('subscribers').upsert(
   {
      email: parsed.data.email,
      source: parsed.data.source ?? 'web',
      fan_type: parsed.data.fan_type,
      email_verified: false,
      verification_token: verificationToken,
      preferences_token: preferencesToken,
      verification_sent_at: new Date().toISOString(),
    },
    { onConflict: 'email' }
  )

  if (dbError) {
    log.error('subscribe', 'Subscribe DB error', dbError)
    return NextResponse.redirect(publicUrl(req, '/?error=server'), { status: 303 })
  }

  // Send verification email
  if (process.env.RESEND_API_KEY) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY)
      const content = verificationEmail(parsed.data.email, verificationToken)

      const { error: sendError } = await resend.emails.send({
        from: `x9Lab <${CONTACT_EMAIL}>`,
        to: parsed.data.email,
        subject: content.subject,
        html: content.html,
        text: content.text,
      })
      if (sendError) log.error('Subscribe email', 'Resend rejected the send', [sendError.name, sendError.message].join(' '))
    } catch (emailError) {
      log.error('subscribe', 'Verification email failed', emailError)
    }
  }

  return NextResponse.redirect(publicUrl(req, '/?check-email=1'), { status: 303 })
}