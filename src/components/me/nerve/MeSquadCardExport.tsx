'use client'

// src/components/me/nerve/MeSquadCardExport.tsx
//
// Shareable 4:5 "My x9Lab Ultimate Team / Card Portfolio" PNG Exporter:
// Renders a clean cream-and-orange editorial tear-sheet (Zero dark surfaces, Red Hat Display only,
// 5px club/orange top rule) and exports a crisp 2x PNG via html-to-image (`toPng`).
import { useMemo, useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import { C, C_HEX, SANS } from '@/components/team/ui'
import type { SquadMember } from '@/lib/gm/cockpit'
import type { FollowedPlayer } from '@/lib/follows/me-data'
import type { CardHolding } from '@/lib/me-cards'

type CardTemplate = 'squad' | 'cards' | 'movers'

const PILLARS: { key: string; label: string; role: 'batter' | 'pitcher'; matchKeys: string[] }[] = [
  { key: 'hit_res', label: 'Hitting', role: 'batter', matchKeys: ['xwoba', 'xba', 'xslg'] },
  { key: 'power', label: 'Power', role: 'batter', matchKeys: ['brl_percent', 'exit_velocity', 'hard_hit_percent'] },
  { key: 'disc', label: 'Discipline', role: 'batter', matchKeys: ['bb_percent', 'chase_percent', 'k_percent'] },
  { key: 'run_prev', label: 'Run Prev', role: 'pitcher', matchKeys: ['xera', 'xwoba', 'xba'] },
  { key: 'k_stuff', label: 'Whiffs', role: 'pitcher', matchKeys: ['k_percent', 'whiff_percent', 'chase_percent'] },
  { key: 'velo_stuff', label: 'Velo/Spin', role: 'pitcher', matchKeys: ['fb_velocity', 'fb_spin', 'curve_spin'] },
]

export default function MeSquadCardExport({
  handle,
  portfolioName,
  statsSeason,
  accentColor,
  players,
  members,
  cardHoldings,
}: {
  handle: string
  portfolioName: string
  statsSeason: number
  accentColor: string
  players: FollowedPlayer[]
  members: SquadMember[]
  cardHoldings: CardHolding[]
}) {
  const [template, setTemplate] = useState<CardTemplate>('squad')
  const [exporting, setExporting] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)

  const playerById = useMemo(() => new Map(players.map(p => [p.id, p])), [players])

  const pillars = useMemo(() => {
    return PILLARS.map(pl => {
      const vals: number[] = []
      for (const m of members) {
        if ((pl.role === 'pitcher') !== m.isPitcher) continue
        const hits = m.pct.filter(r => pl.matchKeys.includes(r.key)).map(r => r.pct)
        if (hits.length > 0) vals.push(hits.reduce((a, b) => a + b, 0) / hits.length)
      }
      return { label: pl.label, avg: vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null }
    })
  }, [members])

  const squadOvr = useMemo(() => {
    const rated = members.filter(m => m.rating != null).map(m => m.rating!)
    return rated.length > 0 ? Math.round(rated.reduce((a, b) => a + b, 0) / rated.length) : null
  }, [members])

  const featuredRows = useMemo(() => {
    if (template === 'cards') {
      return cardHoldings.slice(0, 6).map(c => {
        const m = members.find(x => x.id === c.playerId)
        return {
          key: c.id,
          name: c.playerName,
          sub: `${c.cardSet} · ${c.grade} ×${c.qty}`,
          metric: m?.rating != null ? `${m.rating}th` : c.catalyst,
          tone: m?.signal?.signal === 'heating' ? C_HEX.goodText : C_HEX.ink,
        }
      })
    }
    if (template === 'movers') {
      return [...members]
        .filter(m => m.signal)
        .sort((a, b) => (b.signal?.magnitude ?? 0) - (a.signal?.magnitude ?? 0))
        .slice(0, 6)
        .map(m => {
          const s = m.signal!
          const up = s.signal === 'heating'
          return {
            key: String(m.id),
            name: m.name,
            sub: `${m.team ?? 'MLB'} · ${s.metric.toUpperCase()} (${s.date})`,
            metric: `${up ? 'Heating +' : 'Cooling −'}${s.metric === 'era' ? s.magnitude.toFixed(2) : s.magnitude.toFixed(3).replace(/^0/, '')}`,
            tone: up ? C_HEX.goodText : C_HEX.blueText,
          }
        })
    }
    return [...members]
      .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1))
      .slice(0, 6)
      .map(m => {
        const p = playerById.get(m.id)
        return {
          key: String(m.id),
          name: m.name,
          sub: `${m.team ?? p?.level ?? 'MLB'} · ${m.tiles.slice(0, 2).map(t => `${t.l} ${t.v}`).join(' · ') || 'Season pending'}`,
          metric: m.rating != null ? `${m.rating} OVR` : p?.level ?? 'MLB',
          tone: m.rating != null && m.rating >= 75 ? C_HEX.orangeText : C_HEX.ink,
        }
      })
  }, [template, cardHoldings, members, playerById])

  const downloadPng = async () => {
    if (!cardRef.current) return
    setExporting(true)
    setStatus(null)
    try {
      const dataUrl = await toPng(cardRef.current, { pixelRatio: 2, cacheBust: true, backgroundColor: C_HEX.cream })
      const a = document.createElement('a')
      a.download = `my-x9lab-${template}-${statsSeason}.png`
      a.href = dataUrl
      a.click()
      setStatus('PNG downloaded.')
    } catch {
      setStatus('Could not export image in this browser.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <section id="squad-export" className="mn-card" aria-label="Shareable 4:5 My x9Lab Squad Card">
      <div className="mn-card-head">
        <div>
          <p className="mn-kick">Shareable 4:5 portrait graphic</p>
          <h2>Export your My x9Lab Ultimate Team card</h2>
          <p className="mn-subtext">
            Generate a clean 4:5 cream-and-orange tear-sheet of your followed roster, Card PC Vault, or top movers ready for X or Discord.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div className="mn-seg" role="group" aria-label="Export card template">
            <button type="button" aria-pressed={template === 'squad'} onClick={() => setTemplate('squad')}>
              Ultimate Team
            </button>
            <button type="button" aria-pressed={template === 'cards'} onClick={() => setTemplate('cards')}>
              Card PC
            </button>
            <button type="button" aria-pressed={template === 'movers'} onClick={() => setTemplate('movers')}>
              Top Movers
            </button>
          </div>
          <button type="button" disabled={exporting} onClick={downloadPng} className="mn-btn pri">
            {exporting ? 'Rendering PNG…' : 'Download 4:5 PNG'}
          </button>
        </div>
      </div>

      {status && <div style={{ fontSize: 12, fontWeight: 700, color: C.goodText, marginBottom: 10 }}>{status}</div>}

      {/* 4:5 Portrait Preview Canvas */}
      <div style={{ display: 'flex', justifyContent: 'center', padding: '12px 0', background: C.cream, borderRadius: 6, border: `1px solid ${C.line}` }}>
        <div
          ref={cardRef}
          style={{
            width: '100%',
            maxWidth: 420,
            aspectRatio: '4 / 5',
            background: C_HEX.cream,
            color: C_HEX.ink,
            fontFamily: SANS,
            fontVariantNumeric: 'tabular-nums',
            border: `1px solid ${C_HEX.lineStrong}`,
            borderTop: `6px solid ${accentColor}`,
            borderRadius: 6,
            padding: '20px 22px 16px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          {/* Card Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, borderBottom: `1px solid ${C_HEX.lineStrong}`, paddingBottom: 12 }}>
            <div>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C_HEX.orangeText }}>
                My x9Lab · {statsSeason} {template === 'cards' ? 'Card PC Vault' : template === 'movers' ? 'Desk Movers' : 'Ultimate Team'}
              </div>
              <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.1, marginTop: 3 }}>
                {portfolioName}
              </div>
              <div style={{ fontSize: 11.5, color: C_HEX.mute, marginTop: 2 }}>
                @{handle} · {players.length} players tracked
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C_HEX.mute }}>Squad OVR</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: C_HEX.orangeText, lineHeight: 1 }}>{squadOvr ?? '–'}</div>
            </div>
          </div>

          {/* 6-Pillar Mini Bars */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px 12px', padding: '10px 0', borderBottom: `1px solid ${C_HEX.line}` }}>
            {pillars.map(p => (
              <div key={p.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                  <span style={{ color: C_HEX.mute, fontWeight: 700 }}>{p.label}</span>
                  <b style={{ color: C_HEX.ink }}>{p.avg ?? '–'}</b>
                </div>
                <div style={{ height: 5, background: C_HEX.sand, borderRadius: 2, overflow: 'hidden', marginTop: 3 }}>
                  {p.avg != null && (
                    <div
                      style={{
                        height: '100%',
                        width: `${p.avg}%`,
                        background: p.avg >= 70 ? C_HEX.orange : p.avg <= 35 ? C_HEX.blue : C_HEX.stone,
                      }}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Headliner Rows */}
          <div style={{ display: 'grid', gap: 7, flex: 1, alignContent: 'start', padding: '10px 0' }}>
            {featuredRows.length === 0 ? (
              <div style={{ fontSize: 12.5, color: C_HEX.mute, padding: '18px 0' }}>
                {template === 'cards'
                  ? 'Log cards in the Card PC Vault to populate your collector card graphic.'
                  : 'Follow MLB or MiLB players to populate your headliner graphic.'}
              </div>
            ) : (
              featuredRows.map((r, i) => (
                <div
                  key={r.key}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '18px minmax(0,1fr) auto',
                    gap: 8,
                    alignItems: 'center',
                    padding: '6px 9px',
                    borderRadius: 5,
                    background: C_HEX.card,
                    border: `1px solid ${C_HEX.line}`,
                  }}
                >
                  <span style={{ fontSize: 11, fontWeight: 800, color: C_HEX.faint }}>{i + 1}</span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 800, color: C_HEX.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.name}
                    </div>
                    <div style={{ fontSize: 10.5, color: C_HEX.mute, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.sub}
                    </div>
                  </div>
                  <b style={{ fontSize: 12.5, color: r.tone, whiteSpace: 'nowrap' }}>{r.metric}</b>
                </div>
              ))
            )}
          </div>

          {/* Footer Mark */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: `1px solid ${C_HEX.lineStrong}`, paddingTop: 10, fontSize: 10.5, color: C_HEX.mute }}>
            <span>
              <b style={{ color: C_HEX.orangeText }}>x9Lab</b> · MLB &amp; MiLB Statcast Desk
            </span>
            <span>xlab9.com</span>
          </div>
        </div>
      </div>
    </section>
  )
}
