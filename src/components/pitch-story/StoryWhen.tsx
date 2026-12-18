// src/components/pitch-story/StoryWhen.tsx
//
// "When he throws it" (Situational): the one pitch's usage and whiffs by count, batter side, runners, time through the order and the pitch before it.
// Server component; the only input is the Situations object (src/lib/pitch-story/situations.ts), so every figure is on the page with its sample.
//   usage  = this pitch / all his pitches in that situation (n shown)          whiff = swings and misses per swing
//   regressed whiff = R * whiff + (1 - R) * his season whiff on this pitch, R = swings / (swings + M)   (CLAUDE.md §10.4; M is a working number, src/lib/pitch-story/eb.ts)
// A figure with R under 0.5 is greyed and tagged "thin"; it is never hidden. The comparison here is his own season average on the pitch: the league baseline for the same shape
// comes with the precompute step, and the page says so. Nothing looks forward; these are descriptions of what happened.
import { C } from '@/components/team/ui'
import { pitchLabel } from '@/lib/lab/pitch-meta'
import { M_WHIFF, THIN_R, regress, rel } from '@/lib/pitch-story/eb'
import type { SitCell, Situations } from '@/lib/pitch-story/situations'
import type { Evidence } from '../pitch-shape/dash/leadersData'
import { ShowMath, StoryHead } from '../pitch-shape/dash/storyKit'

const pct = (v: number | null, d = 0) => (v == null ? '—' : `${(100 * v).toFixed(d)}%`)
const n0 = (v: number) => v.toLocaleString('en-US')
const MIN_ALL = 30   // pitches in a situation before its usage is read; under it the cell is greyed and tagged

const SIDE: Record<string, string> = { same: 'Hitters on his side', opp: 'Hitters on the other side' }
const BASES: Record<string, string> = { empty: 'Bases empty', first: 'Runner on first only', risp: 'Runner in scoring position' }
const TTO: Record<number, string> = { 1: 'First time through', 2: 'Second time through', 3: 'Third time or later' }

type Row = { label: string; c: SitCell }

export default function StoryWhen({ data, name, lc, season, type }: { data: Situations; name: string; lc: string; season: number; type: string }) {
  const T = data.total
  if (T.n === 0 || T.n_all === 0) {
    return <section className="psd-card"><p className="psd-note">No stored {season} regular-season {lc}s for {name} yet, so there is nothing to split by situation. Nothing is estimated in its place.</p></section>
  }
  const prior = T.swings > 0 ? T.whiffs / T.swings : null
  const usage = (c: SitCell) => (c.n_all > 0 ? c.n / c.n_all : null)
  const whiff = (c: SitCell) => (c.swings > 0 ? c.whiffs / c.swings : null)
  const whiffReg = (c: SitCell) => regress(whiff(c), c.swings, M_WHIFF, prior)
  const thinW = (c: SitCell) => rel(c.swings, M_WHIFF) < THIN_R
  const thinU = (c: SitCell) => c.n_all < MIN_ALL

  const cnt = new Map(data.counts.map(c => [`${c.balls}-${c.strikes}`, c]))
  const uMax = Math.max(0.0001, ...data.counts.filter(c => !thinU(c)).map(c => usage(c) ?? 0))
  const topCount = [...data.counts].filter(c => !thinU(c) && c.n > 0).sort((a, b) => (usage(b) ?? 0) - (usage(a) ?? 0))[0]
  const sameC = data.side.find(c => c.key === 'same'), oppC = data.side.find(c => c.key === 'opp')

  const sideRows: Row[] = ['same', 'opp'].map(k => ({ label: SIDE[k], c: data.side.find(c => c.key === k) })).filter((r): r is Row => !!r.c)
  const baseRows: Row[] = ['empty', 'first', 'risp'].map(k => ({ label: BASES[k], c: data.bases.find(c => c.key === k) })).filter((r): r is Row => !!r.c)
  const ttoRows: Row[] = [1, 2, 3].map(k => ({ label: TTO[k], c: data.tto.find(c => c.key === k) })).filter((r): r is Row => !!r.c)
  const prevRows = [...data.prev].sort((a, b) => b.n - a.n)

  const lede = topCount && topCount.balls != null
    ? `He throws his ${lc} most at ${topCount.balls}-${topCount.strikes} (${pct(usage(topCount))} of his ${n0(topCount.n_all)} pitches in that count).`
      + (sameC && oppC && !thinU(sameC) && !thinU(oppC) ? ` To hitters on his side it is ${pct(usage(sameC))} of his pitches, to the other side ${pct(usage(oppC))}.` : '')
    : `He threw ${n0(T.n)} ${lc}s in ${season}, ${pct(T.n / T.n_all)} of his pitches.`

  const rowsFor = (label: string, rows: Row[]): string[][] => rows.map(r => [`${label}: ${r.label}`, n0(r.c.n_all), n0(r.c.n), pct(usage(r.c), 1), n0(r.c.swings), pct(whiff(r.c), 1), pct(whiffReg(r.c), 1), rel(r.c.swings, M_WHIFF).toFixed(2)])
  const countRows = data.counts.map(c => [`Count ${c.balls}-${c.strikes}`, n0(c.n_all), n0(c.n), pct(usage(c), 1), n0(c.swings), pct(whiff(c), 1), pct(whiffReg(c), 1), rel(c.swings, M_WHIFF).toFixed(2)])
  const allRows = [...countRows, ...rowsFor('Side', sideRows), ...rowsFor('Runners', baseRows), ...rowsFor('Time through the order', ttoRows)]
  const thinFlags = allRows.map(r => Number(r[7]) < THIN_R)
  const ev: Evidence = {
    formula: `Usage = his ${lc}s in the situation / all his pitches in it. Whiff = swings and misses / swings (foul tips count as misses). Regressed whiff = R × whiff + (1 − R) × his ${season} whiff on the ${lc}, with R = swings / (swings + M).`,
    constants: [['M', `${n0(M_WHIFF)} swings (working number)`], ['Thin', `R under ${THIN_R} is greyed and tagged; usage under ${MIN_ALL} pitches in a situation is greyed and tagged`]],
    steps: [`His ${season} whiff on the ${lc}: ${n0(T.whiffs)} / ${n0(T.swings)} = ${pct(prior, 1)} (the prior every regressed figure pulls toward).`, `His ${lc}s: ${n0(T.n)} of ${n0(T.n_all)} pitches = ${pct(T.n / T.n_all, 1)}.`],
    baseline: `his own season average on the ${lc}. The league baseline for this shape is not on this tab yet.`,
    sources: ['pitch_events (stored Baseball Savant pitch-by-pitch data), regular-season games only (games.game_type = R), read by the database function pitch_story_situations'],
    table: { head: ['Situation', 'All his pitches', `His ${lc}s`, 'Usage', 'Swings', 'Whiff', 'Regressed whiff', 'R'], rows: allRows, thin: thinFlags },
  }
  const prevEv: Evidence = {
    formula: `For each pitch that came before the ${lc} in the same plate appearance: his ${lc}s thrown after it, their share of all his ${lc}s, and whiff per swing (regressed as above).`,
    constants: [['M', `${n0(M_WHIFF)} swings (working number)`]],
    steps: [`Previous pitch is the pitch one earlier in the same plate appearance (blank = the first pitch of it).`],
    baseline: `his own season average on the ${lc} (${pct(prior, 1)} whiff per swing)`,
    sources: ['pitch_events, regular season, window function over (game_pk, at_bat_number, pitch_number)'],
    table: { head: ['Before it', `His ${lc}s`, 'Share', 'Swings', 'Whiff', 'Regressed whiff', 'R'],
      rows: prevRows.map(p => [p.key === '' ? 'First pitch of the plate appearance' : `After ${pitchLabel(p.key)}`, n0(p.n), pct(p.n / T.n, 1), n0(p.swings), pct(p.swings > 0 ? p.whiffs / p.swings : null, 1), pct(regress(p.swings > 0 ? p.whiffs / p.swings : null, p.swings, M_WHIFF, prior), 1), rel(p.swings, M_WHIFF).toFixed(2)]),
      thin: prevRows.map(p => rel(p.swings, M_WHIFF) < THIN_R) },
  }

  const renderRows = (rows: Row[]) => (
    <>
      <div className="pw-head"><span>Situation</span><span>His use of it</span><span>Usage</span><span>Whiff</span><span>Swings</span></div>
      {rows.map(({ label, c }) => {
        const u = usage(c), w = whiffReg(c), thin = thinW(c)
        return (
          <div key={label} className={`pw-row${thinU(c) ? ' thin' : ''}`}>
            <span>{label}{thinU(c) && <em className="pw-tag">thin</em>}</span>
            <span className="bar" aria-hidden><i style={{ width: `${Math.min(100, 100 * (u ?? 0))}%` }} /></span>
            <b>{pct(u)}</b>
            <span className="w" style={{ color: thin ? C.faint : undefined }}>{pct(w)}{thin && w != null && <em className="pw-tag">thin</em>}</span>
            <span className="n">{n0(c.swings)}</span>
          </div>
        )
      })}
    </>
  )

  return (
    <>
      <StoryHead kicker="Situational" title="When he throws it" q={`In which counts, to which hitters and in which spots did ${name} throw his ${lc}, and how often did it miss bats there?`} />
      <section className="psd-card">
        <p className="st-lede">{lede}</p>

        <div className="psd-ch"><b>By count</b><span>usage of his pitches in that count · whiffs per swing</span></div>
        <div className="pw-hdr" style={{ display: 'grid', gridTemplateColumns: '40px repeat(3,minmax(0,1fr))', gap: 6, maxWidth: 600 }}>
          <span /><span>0 strikes</span><span>1 strike</span><span>2 strikes</span>
        </div>
        {[0, 1, 2, 3].map(b => (
          <div key={b} style={{ display: 'grid', gridTemplateColumns: '40px repeat(3,minmax(0,1fr))', gap: 6, maxWidth: 600, marginBottom: 6, alignItems: 'stretch' }}>
            <span className="pw-hdr" style={{ alignSelf: 'center', textAlign: 'left' }}>{b} ball{b === 1 ? '' : 's'}</span>
            {[0, 1, 2].map(s => {
              const c = cnt.get(`${b}-${s}`)
              if (!c || c.n_all === 0) return <div key={s} className="pw-cell thin"><b>—</b><small>no pitches</small></div>
              const u = usage(c), thin = thinU(c), w = whiffReg(c)
              const mix = u == null ? 0 : Math.round(8 + 55 * (u / uMax))
              return (
                <div key={s} className={`pw-cell${thin ? ' thin' : ''}`} style={{ background: thin ? C.card : `color-mix(in srgb, ${C.orange} ${mix}%, ${C.card})` }}
                  aria-label={`${b}-${s} count: ${pct(u)} of his ${n0(c.n_all)} pitches were ${lc}s; ${pct(w)} whiffs per swing on ${n0(c.swings)} swings`}>
                  <b>{pct(u)}</b>
                  <span>{c.swings > 0 ? `${pct(w)} whiffs${thinW(c) ? ' · thin' : ''}` : 'no swings'}</span>
                  <small>{n0(c.n)} of {n0(c.n_all)}{thin ? ' · thin' : ''}</small>
                </div>
              )
            })}
          </div>
        ))}
        <p className="psd-note">Big number: how much of his pitching in that count was this pitch (darker = more). Small lines: whiffs per swing, pulled toward his season rate when the swings are few, and the pitches behind it. Greyed and tagged: a small sample.</p>
      </section>

      <div className="psd-grid">
        <section className="psd-card">
          <div className="psd-ch"><b>Hitter side</b><span>same hand as him, or not</span></div>
          {renderRows(sideRows)}
        </section>
        <section className="psd-card">
          <div className="psd-ch"><b>Runners</b><span>bases empty, first only, scoring position</span></div>
          {renderRows(baseRows)}
        </section>
        <section className="psd-card psd-span2">
          <div className="psd-ch"><b>Time through the order</b><span>how it changes as the lineup sees him again</span></div>
          {renderRows(ttoRows)}
          <p className="psd-note">Stretch versus windup is not in the data, so the runner rows describe what happened with runners on, not how he was pitching from the stretch.</p>
        </section>
      </div>
      <ShowMath ev={ev} />

      <StoryHead kicker="Usage & role" title="What came before it" q={`Which pitch came right before his ${lc} in the plate appearance, and did it miss more bats after some than after others?`} />
      <section className="psd-card">
        {prevRows.length === 0 ? <p className="psd-note">No sequence data for this pitch yet.</p> : (
          <>
            <div className="pw-head"><span>Before it</span><span>Share of his {lc}s</span><span>Share</span><span>Whiff</span><span>Swings</span></div>
            {prevRows.map(p => {
              const c = { key: p.key, n_all: 0, n: p.n, swings: p.swings, whiffs: p.whiffs, x_num: 0, x_den: 0 } as SitCell
              const w = whiffReg(c), thin = thinW(c)
              return (
                <div key={p.key || 'first'} className="pw-row">
                  <span>{p.key === '' ? 'First pitch of the plate appearance' : `After ${pitchLabel(p.key)}`}</span>
                  <span className="bar" aria-hidden><i style={{ width: `${Math.min(100, (100 * p.n) / T.n)}%` }} /></span>
                  <b>{pct(p.n / T.n)}</b>
                  <span className="w" style={{ color: thin ? C.faint : undefined }}>{pct(w)}{thin && w != null && <em className="pw-tag">thin</em>}</span>
                  <span className="n">{n0(p.swings)}</span>
                </div>
              )
            })}
            <p className="psd-note">Compared with his own {pct(prior, 1)} whiffs per swing on the {lc} over the season; each figure is regressed toward it.</p>
          </>
        )}
      </section>
      <ShowMath ev={prevEv} />
      <p className="psd-note" data-pitch={type}>Source: stored Baseball Savant pitch-by-pitch data, regular season {season}. Descriptions of what has happened, not predictions.</p>
    </>
  )
}
