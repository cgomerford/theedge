// src/components/similar-pitchers/SimilarSnippet.tsx
//
// "Who he throws like" on a pitcher's Overview (the player page and the Pitching Lab Overview). SERVER component. It reads the SAME precomputed comps as the Similar pitchers tab (pitcher_comps / pitcher_comps_milb,
// scripts/build_pitcher_comps.py) and shows what that tab shows a free reader: his closest comp, the plain reasons, and the closest single MLB pitch for each of his pitches. So the Overview and the tab can never disagree.
// The free cut is made on the server (loadPitcherComps with isPro false): nothing a free reader cannot see on the tab is sent here either. Describes pitches already thrown; nothing looks forward.

import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { compLevels, loadPitcherComps } from '@/lib/similar-pitchers/data'
import { reasons } from '@/lib/similar-pitchers/trade'
import { labPath } from '@/lib/player-slug'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { LEVEL_LABEL, type Level } from '@/lib/milb-shape/levels'

const MUTE = '#8a8275', LINE = '#e7e2d8', ORANGE_TEXT = '#B83A0E', BLUE = '#2F6DB5'

/** compact: the small right-column card on the Pitching Lab Overview (his closest comp, two reasons, a link to the tab). */
export default async function SimilarSnippet({ playerId, name, levelKey, compact = false }: { playerId: number; name: string; levelKey: string; compact?: boolean }) {
  const levels = await compLevels(playerId)
  const level = levels.includes(levelKey) ? levelKey : levels.includes('mlb') ? 'mlb' : levels[0]
  const data = level ? await loadPitcherComps(playerId, undefined, level, false) : null
  const best = data?.comps[0]
  if (!data || !best) return <p style={{ margin: 0, fontSize: compact ? 12 : 14, color: MUTE }}>No comps yet: they appear once he has thrown 300 pitches in a season at a level with pitch tracking (MLB, Triple-A or the Florida State League). Nothing is estimated in the meantime.</p>
  const why = reasons(data, best)
  const pitches = [...data.target.pitches].sort((a, b) => (b.usage ?? 0) - (a.usage ?? 0)).slice(0, 5)
  const href = `${labPath('pitching', playerId, name)}/similar${level !== 'mlb' ? `?level=${level}` : ''}`
  if (compact) return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Headshot id={best.id} name={best.name ?? ''} size={40} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: '#231F1B', lineHeight: 1.15 }}>{best.name}</div>
          <div style={{ fontSize: 12, color: MUTE }}>{best.team ?? ''}{best.team ? ' · ' : ''}similarity <b style={{ color: ORANGE_TEXT }}>{Math.round(best.score)}</b>/100</div>
        </div>
      </div>
      {why.length > 0 && <ul style={{ margin: '8px 0 0', padding: '0 0 0 16px', fontSize: 12, color: '#5B5347', lineHeight: 1.5 }}>{why.slice(0, 2).map(r => <li key={r}>{r}</li>)}</ul>}
      {data.comps.length > 1 && <div style={{ fontSize: 12, color: MUTE, marginTop: 4 }}>Next: {data.comps.slice(1, 3).map(c => c.name).join(', ')}</div>}
      <Link href={href} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, color: ORANGE_TEXT, fontWeight: 800, fontSize: 12, textDecoration: 'none' }}>All his comps on Similar pitchers →</Link>
    </div>
  )
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <Headshot id={playerId} name={name} size={52} />
        <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.12em', color: MUTE }}>THROWS LIKE →</span>
        <Headshot id={best.id} name={best.name ?? ''} size={52} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 20, fontWeight: 800, color: BLUE, lineHeight: 1.1 }}>{best.name} <span style={{ fontSize: 13, color: MUTE, fontWeight: 600 }}>{best.team ?? ''}</span></div>
          <div style={{ fontSize: 13, color: MUTE }}>Similarity <b style={{ color: ORANGE_TEXT }}>{Math.round(best.score)}</b> / 100 · {data.season}{data.partial ? ` · his ${LEVEL_LABEL[data.level as Level] ?? data.level} pitches against MLB pitchers` : ''}</div>
        </div>
      </div>
      {why.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '10px 0 4px' }}>
          {why.map(r => <span key={r} style={{ background: '#E3F3EC', color: '#0F5B45', fontWeight: 700, fontSize: 13, padding: '4px 9px', borderRadius: 6 }}>✓ {r}</span>)}
        </div>
      )}
      <div style={{ marginTop: 8, borderTop: `1px solid ${LINE}` }}>
        {pitches.map(p => {
          const c = p.grid?.comps[0]
          return (
            <div key={p.type} style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 10, alignItems: 'baseline', padding: '6px 0', borderBottom: `1px solid ${LINE}`, fontSize: 14 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800 }}><i style={{ width: 9, height: 9, borderRadius: 5, background: pitchColor(p.type), display: 'inline-block' }} />{pitchLabel(p.type)} <span style={{ fontWeight: 600, color: MUTE, fontSize: 12.5 }}>{p.usage != null ? `${Math.round(p.usage * 100)}%` : ''}</span></span>
              <span style={{ color: '#3d382f' }}>{c ? <>closest single {pitchLabel(p.type).toLowerCase()} in MLB: <b>{c.name}</b> <span style={{ color: MUTE, fontSize: 12.5 }}>{c.team ?? ''}</span></> : <span style={{ color: MUTE }}>no close MLB match</span>}</span>
            </div>
          )
        })}
      </div>
      <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', fontSize: 12.5, color: MUTE }}>
        <span>Same comps as the Similar pitchers tab: same-hand MLB pitchers, matched on {data.partial ? 'arm angle, pitch mix, speed, ride, run and zone rate' : 'delivery, pitch mix and each pitch’s speed, shape, spin and location'}. Results are not counted.</span>
        <Link href={href} style={{ color: ORANGE_TEXT, fontWeight: 800, textDecoration: 'none' }}>All his comps, side by side, and the trade card →</Link>
      </div>
    </div>
  )
}
