'use client'

import { openSignup } from './openSignup'
import { signupHref } from '@/lib/site'
import { SIGNUP_BENEFITS, SIGNUP_BUTTON, SIGNUP_HEADLINE, SIGNUP_KICKER, SIGNUP_SUBHEAD } from './copy'

// Account invitation panel. Same offer as the signup page, set cleanly in editorial cards.
const LINES = [SIGNUP_BENEFITS[1], SIGNUP_BENEFITS[2], SIGNUP_BENEFITS[4]]

export default function SignupPanel({ source }: { source: string }) {
  return (
    <section
      aria-label="Create account"
      className="su-panel"
      style={{
        background: '#FFFFFF',
        color: '#231F1B',
        border: '1px solid #ECE8E0',
        borderRadius: 6,
        padding: 24,
        marginTop: 24,
      }}
    >
      <style>{`
        .su-panel{container-type:inline-size;max-width:100%}
        .su-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,0.9fr);gap:16px 32px;align-items:center}
        .su-lines{margin:0;padding:0;list-style:none}
        .su-lines li{padding:10px 0;border-top:1px solid #ECE8E0;font-size:13px;line-height:1.45;color:#231F1B}
        .su-lines li:first-child{border-top:0;padding-top:0}
        @container (max-width:560px){.su-grid{grid-template-columns:minmax(0,1fr)}}
      `}</style>
      <div className="su-grid">
        <div>
          <p style={{ margin: '0 0 6px', fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#FF5722' }}>
            {SIGNUP_KICKER}
          </p>
          <h2 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 800, letterSpacing: '-0.015em', lineHeight: 1.15, color: '#231F1B' }}>
            {SIGNUP_HEADLINE}
          </h2>
          <p style={{ margin: '0 0 16px', fontSize: 14, lineHeight: 1.5, color: '#5B5347' }}>
            {SIGNUP_SUBHEAD}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <a
              href={signupHref(source)}
              onClick={e => { e.preventDefault(); openSignup(source) }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: 44,
                background: '#FF5722',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: 14,
                padding: '10px 18px',
                borderRadius: 6,
                textDecoration: 'none',
              }}
            >
              {SIGNUP_BUTTON} →
            </a>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#7B7266' }}>
              No password · Free forever
            </span>
          </div>
        </div>
        <ul className="su-lines">
          {LINES.map(line => <li key={line}>{line}</li>)}
        </ul>
      </div>
    </section>
  )
}
