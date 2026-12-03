'use client'

import { openSignup } from './openSignup'
import { signupHref } from '@/lib/site'
import { SIGNUP_BENEFITS, SIGNUP_BUTTON, SIGNUP_HEADLINE, SIGNUP_KICKER, SIGNUP_SUBHEAD } from './copy'

// V2 account panel. Same offer as the signup page, set in the empty column so the
// ask is on screen with the dashboard, the articles and the labs.
const LINES = [SIGNUP_BENEFITS[1], SIGNUP_BENEFITS[2], SIGNUP_BENEFITS[4]]

export default function SignupPanel({ source }: { source: string }) {
  return (
    <section aria-label="Create account" className="su-panel" style={{ background: '#fff', color: '#1A1A1A', border: '1px solid #e7e2d8', borderTop: '5px solid #FF5722', borderRadius: 6, padding: '16px 18px 18px', marginTop: 18 }}>
      <style>{`
        .su-panel{container-type:inline-size;max-width:100%}
        .su-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,0.9fr);gap:14px 28px;align-items:center}
        .su-lines{margin:0;padding:0;list-style:none;display:grid;gap:8px}
        .su-lines li{padding-left:12px;border-left:3px solid #FF5722;font-size:14px;line-height:1.4}
        @container (max-width:560px){.su-grid{grid-template-columns:minmax(0,1fr)}}
      `}</style>
      <div className="su-grid">
        <div>
          <p style={{ margin: '0 0 6px', fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#FF5722' }}>{SIGNUP_KICKER}</p>
          <h2 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.15 }}>{SIGNUP_HEADLINE}</h2>
          <p style={{ margin: '0 0 14px', fontSize: 15, lineHeight: 1.45, color: '#5b5347' }}>
            The daily dashboard, the story behind the numbers, and the labs.
          </p>
          <a
            href={signupHref(source)}
            onClick={e => { e.preventDefault(); openSignup(source) }}
            style={{ display: 'inline-block', background: '#1A1A1A', color: '#FAF8F3', fontWeight: 800, fontSize: 15, padding: '11px 18px', borderRadius: 2, textDecoration: 'none' }}
          >
            {SIGNUP_BUTTON}
          </a>
          <span style={{ display: 'inline-block', marginLeft: 12, fontSize: 13, fontWeight: 700, color: '#5b5347' }}>{SIGNUP_SUBHEAD}</span>
        </div>
        <ul className="su-lines">
          {LINES.map(line => <li key={line}>{line}</li>)}
        </ul>
      </div>
    </section>
  )
}
