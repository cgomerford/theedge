import {
  wrapEmail,
  SITE_URL,
  FONTS,
} from './layout'
import { SITE_HOST } from '@/lib/site'

// Warm editorial tokens matching DESIGN_SYSTEM.md (white card on cream canvas,
// hairline borders, Red Hat Display, orange #FF5722 primary CTA, zero dark boxes or yellow).
const T = {
  cream: '#FAF8F3',
  card: '#FFFFFF',
  line: '#ECE8E0',
  ink: '#231F1B',
  body: '#5B5347',
  mute: '#7B7266',
  faint: '#9A9083',
  orange: '#FF5722',
  orangeText: '#C83B0E',
  orangeTint: '#FFF4EF',
  orangeBorder: '#F2D8CC',
} as const

function authMasthead(tag: string): string {
  return `
  <tr><td class="brief-pad" style="padding:28px 36px 20px;background:${T.cream};border-bottom:1px solid ${T.line};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="font-family:${FONTS.serif};font-size:20px;font-weight:800;letter-spacing:-0.02em;color:${T.ink};">
          x9Lab<span style="color:${T.orange};">.</span>
        </td>
        <td align="right" style="font-family:${FONTS.mono};font-size:10px;font-weight:800;letter-spacing:0.14em;color:${T.orange};text-transform:uppercase;">
          ${tag}
        </td>
      </tr>
    </table>
  </td></tr>`
}

function cardStart(): string {
  return `<tr><td class="brief-pad" style="padding:32px 36px;background:${T.card};">`
}

function cardEnd(): string {
  return `</td></tr>`
}

function headline(title: string, dek?: string): string {
  return `
    <h1 class="brief-headline" style="font-family:${FONTS.serif};font-size:32px;line-height:1.08;font-weight:800;letter-spacing:-0.02em;color:${T.ink};margin:0 0 ${dek ? '12px' : '16px'} 0;">
      ${title}
    </h1>
    ${dek ? `<p style="font-family:${FONTS.serif};font-size:15px;line-height:1.55;color:${T.body};margin:0 0 24px 0;">${dek}</p>` : ''}`
}

function primaryButton(href: string, label: string): string {
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px 0;">
      <tr><td>
        <!--[if mso]>
        <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${href}" style="height:48px;v-text-anchor:middle;width:240px;" arcsize="12%" strokecolor="${T.orange}" fillcolor="${T.orange}">
        <center style="color:#FFFFFF;font-family:Arial,sans-serif;font-size:15px;font-weight:700;">${label}</center>
        </v:roundrect>
        <![endif]-->
        <!--[if !mso]><!-->
        <a href="${href}" style="display:inline-block;background:${T.orange};color:#FFFFFF;font-family:${FONTS.serif};font-weight:800;font-size:15px;line-height:1;padding:15px 28px;border-radius:6px;text-decoration:none;">
          ${label}
        </a>
        <!--<![endif]-->
      </td></tr>
    </table>`
}

function fallbackUrlBox(url: string): string {
  return `
    <div style="margin:0 0 20px 0;padding:12px 14px;background:${T.cream};border:1px solid ${T.line};border-radius:6px;">
      <div style="font-family:${FONTS.mono};font-size:10px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:${T.mute};margin-bottom:4px;">
        Button not working? Paste this link
      </div>
      <div style="font-family:${FONTS.serif};font-size:12px;line-height:1.45;color:${T.body};word-break:break-all;">
        <a href="${url}" style="color:${T.orangeText};text-decoration:none;">${url}</a>
      </div>
    </div>`
}

function authFooter(unsubscribeUrl?: string): string {
  return `
  <tr><td class="brief-pad" style="padding:20px 36px 28px;background:${T.cream};border-top:1px solid ${T.line};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="font-family:${FONTS.mono};font-size:11px;font-weight:700;letter-spacing:0.08em;color:${T.mute};">
          x9Lab<span style="color:${T.orange};">.</span>&nbsp;&nbsp;·&nbsp;&nbsp;${SITE_HOST}
        </td>
        ${unsubscribeUrl ? `<td align="right"><a href="${unsubscribeUrl}" style="font-family:${FONTS.serif};font-size:12px;font-weight:600;color:${T.mute};text-decoration:underline;">Unsubscribe</a></td>` : ''}
      </tr>
    </table>
  </td></tr>`
}

export function verificationEmail(email: string, token: string) {
  const verifyUrl = `${SITE_URL}/api/verify?token=${token}`
  const body = [
    authMasthead('Verify email'),
    cardStart(),
    headline(
      'Confirm your email.',
      'One click and your x9Lab account is ready. We will not send anything else until you confirm.',
    ),
    primaryButton(verifyUrl, 'Confirm email →'),
    fallbackUrlBox(verifyUrl),
    `<p style="font-family:${FONTS.serif};font-size:13px;line-height:1.5;color:${T.faint};margin:0;">
      Didn&apos;t sign up with ${email}? You can safely ignore this email and nothing will be created.
    </p>`,
    cardEnd(),
    authFooter(),
  ].join('')

  return {
    subject: 'Confirm your email · x9Lab',
    html: wrapEmail({
      title: 'Confirm your email · x9Lab',
      preheader: 'One click to confirm your x9Lab account.',
      body,
    }),
    text: [
      'Confirm your email · x9Lab',
      '',
      'One click and your x9Lab account is ready:',
      verifyUrl,
      '',
      'Did not sign up? Ignore this email and nothing happens.',
      '',
      `x9Lab · ${SITE_HOST}`,
    ].join('\n'),
  }
}

export function welcomeEmail(email: string, preferencesToken: string) {
  const preferencesUrl = `${SITE_URL}/preferences/${preferencesToken}`
  const boardUrl = `${SITE_URL}/me`
  const labsUrl = `${SITE_URL}/mlb/lab`
  const unsubscribeUrl = `${SITE_URL}/api/unsubscribe?email=${encodeURIComponent(email)}`

  const body = [
    authMasthead('Welcome'),
    cardStart(),
    headline(
      'Welcome to x9Lab.',
      'Your MLB desk is open. Choose the clubs you follow so your board and morning briefs only show the games you care about.',
    ),
    primaryButton(preferencesUrl, 'Choose your clubs →'),
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px 0;background:${T.cream};border:1px solid ${T.line};border-radius:6px;">
      <tr><td style="padding:18px 20px;">
        <div style="font-family:${FONTS.mono};font-size:10px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:${T.orange};margin-bottom:10px;">
          Three places to start
        </div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td style="padding:8px 0;border-top:1px solid ${T.line};font-family:${FONTS.serif};font-size:14px;line-height:1.45;color:${T.ink};">
              <strong>1. My x9Lab board</strong> · Follow players, clubs and free Watch Rules.
              <a href="${boardUrl}" style="color:${T.orangeText};font-weight:700;text-decoration:none;margin-left:6px;">Open board →</a>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0;border-top:1px solid ${T.line};font-family:${FONTS.serif};font-size:14px;line-height:1.45;color:${T.ink};">
              <strong>2. Pitch Shape &amp; Labs</strong> · Pitch movement, release points and Statcast splits across 5 pro levels.
              <a href="${labsUrl}" style="color:${T.orangeText};font-weight:700;text-decoration:none;margin-left:6px;">Explore labs →</a>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0 0;border-top:1px solid ${T.line};font-family:${FONTS.serif};font-size:14px;line-height:1.45;color:${T.ink};">
              <strong>3. Club briefings</strong> · Starting pitchers, matchups and context for your clubs every morning.
              <a href="${preferencesUrl}" style="color:${T.orangeText};font-weight:700;text-decoration:none;margin-left:6px;">Set clubs →</a>
            </td>
          </tr>
        </table>
      </td></tr>
    </table>`,
    `<p style="font-family:${FONTS.serif};font-size:13px;line-height:1.5;color:${T.faint};margin:0;">
      Baseball analysis only. Real Statcast data with sample sizes beside every number.
    </p>`,
    cardEnd(),
    authFooter(unsubscribeUrl),
  ].join('')

  return {
    subject: 'Welcome to x9Lab · Choose your clubs',
    html: wrapEmail({
      title: 'Welcome to x9Lab',
      preheader: 'Your MLB desk is open. Choose your clubs to personalize your board and briefs.',
      body,
    }),
    text: [
      'Welcome to x9Lab.',
      '',
      'Choose your clubs: ' + preferencesUrl,
      'Open My x9Lab: ' + boardUrl,
      'Explore Labs: ' + labsUrl,
      '',
      'Unsubscribe: ' + unsubscribeUrl,
    ].join('\n'),
  }
}

export function loginLinkEmail(email: string, token: string) {
  const loginUrl = `${SITE_URL}/api/auth/callback?token=${token}`
  const body = [
    authMasthead('Sign in'),
    cardStart(),
    headline(
      'Your sign-in link.',
      'Tap the button below to open your x9Lab account. This link works once and expires in 30 minutes.',
    ),
    primaryButton(loginUrl, 'Sign in to x9Lab →'),
    fallbackUrlBox(loginUrl),
    `<p style="font-family:${FONTS.serif};font-size:13px;line-height:1.5;color:${T.faint};margin:0;">
      Didn&apos;t request a sign-in link for ${email}? You can safely ignore this email. Your account is unchanged.
    </p>`,
    cardEnd(),
    authFooter(),
  ].join('')

  return {
    subject: 'Your sign-in link · x9Lab',
    html: wrapEmail({
      title: 'Sign in · x9Lab',
      preheader: 'Tap to sign in to your x9Lab account. Expires in 30 minutes.',
      body,
    }),
    text: [
      'Sign in to x9Lab',
      '',
      loginUrl,
      '',
      'This link works once and expires in 30 minutes. Did not request this? Ignore it.',
      '',
      `x9Lab · ${SITE_HOST}`,
    ].join('\n'),
  }
}
