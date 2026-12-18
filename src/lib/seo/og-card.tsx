// src/lib/seo/og-card.tsx
//
// One share-card layout for player and club pages (1200x630, cream and orange, Red Hat Display 800 loaded from the bundled TTF, since Satori cannot read CSS variables).
// The three opengraph-image.tsx files (pitching lab, batting lab, team) call renderOgCard() with their own text; stats that are missing are simply left off, never filled in.
import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export const OG_SIZE = { width: 1200, height: 630 }

export async function renderOgCard(o: { kicker: string; title: string; sub: string; stats: { label: string; value: string }[]; accent?: string }) {
  const font = await readFile(join(process.cwd(), 'src/lib/postgame/cards/fonts/RedHatDisplay-800.ttf'))
  const stats = o.stats.slice(0, 4)
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#FAF8F3', color: '#231F1B', fontFamily: 'Red Hat Display' }}>
        <div style={{ display: 'flex', height: 14, background: o.accent ?? '#FF5722' }} />
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, padding: '56px 72px 48px' }}>
          <div style={{ display: 'flex', fontSize: 26, fontWeight: 800, letterSpacing: 4, textTransform: 'uppercase', color: '#C83B0E' }}>{o.kicker}</div>
          <div style={{ display: 'flex', fontSize: o.title.length > 22 ? 84 : 104, fontWeight: 800, letterSpacing: -2, lineHeight: 1.02, marginTop: 16 }}>{o.title}</div>
          <div style={{ display: 'flex', fontSize: 36, fontWeight: 800, color: '#5B5347', marginTop: 16 }}>{o.sub}</div>
          <div style={{ display: 'flex', flex: 1 }} />
          {stats.length > 0 && (
            <div style={{ display: 'flex', gap: 20 }}>
              {stats.map(s => (
                <div key={s.label} style={{ display: 'flex', flexDirection: 'column', background: '#FFFFFF', border: '2px solid #ECE8E0', borderRadius: 6, padding: '16px 28px', minWidth: 190 }}>
                  <div style={{ display: 'flex', fontSize: 56, fontWeight: 800, letterSpacing: -1 }}>{s.value}</div>
                  <div style={{ display: 'flex', fontSize: 22, fontWeight: 800, letterSpacing: 2, textTransform: 'uppercase', color: '#7B7266' }}>{s.label}</div>
                </div>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 28, fontSize: 30, fontWeight: 800 }}>
            <div style={{ display: 'flex' }}>x9Lab<span style={{ color: '#FF5722' }}>.</span></div>
            <div style={{ display: 'flex', fontSize: 22, color: '#9A9083' }}>xlab9.com</div>
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: 'Red Hat Display', data: font, weight: 800, style: 'normal' }] },
  )
}
