'use client'

// src/components/pitching-lab/H2HBeads.tsx
//
// H2H "every meeting, as beads" (George, 2026-12-09, from the approved h2h mockup): one row per opponent, one bead per plate appearance in date
// order, coloured by how it ended. Games are in date order; inside one game the compact rows keep counts, not order, so a game's beads are
// grouped by result (said in the footnote). Rows under the H2H floor are pale and tagged, never hidden. Tap a name to open every meeting.

import { useMemo, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import { MIN_SAMPLE } from '@/lib/min-sample'
import { MLB_TEAMS } from '@/lib/teams'
import { BEAD, beadsOf, f3, lineOf, mainClub, pc, toneOf, type H2HOpp } from './h2hShared'

type Sort = 'pa' | 'best' | 'worst'
const STEP = 12   // one page of rows: paged, not an endless list

export default function H2HBeads({ opps, role, subjectName, onPick }: {
  opps: H2HOpp[]; role: 'pitcher' | 'batter'; subjectName: string; onPick: (p: { id: number; name: string }) => void
}) {
  const opp = role === 'batter' ? 'pitcher' : 'hitter'
  const [sort, setSort] = useState<Sort>('pa')
  const [page, setPage] = useState(0)
  const { rows, usual } = useMemo(() => {
    const usual = lineOf(opps.flatMap(o => o.games))
    const rows = opps.map(o => {
      const gs = [...o.games].sort((a, b) => (a.d < b.d ? -1 : 1))
      return { o, line: lineOf(gs), club: mainClub(gs), games: gs }
    }).filter(r => r.line.pa > 0)
    return { rows, usual }
  }, [opps])
  // "He did best" = lowest xwOBA against him for a pitcher (highest for a hitter's page); thin rows go last on those sorts.
  const sorted = useMemo(() => {
    const sign = role === 'pitcher' ? 1 : -1
    const ok = (r: (typeof rows)[number]) => r.line.pa >= MIN_SAMPLE.h2hPA && r.line.xw != null
    return [...rows].sort((a, b) => {
      if (sort === 'pa') return b.line.pa - a.line.pa
      if (ok(a) !== ok(b)) return ok(a) ? -1 : 1
      const d = sign * ((a.line.xw ?? 0) - (b.line.xw ?? 0))
      return (sort === 'best' ? d : -d) || b.line.pa - a.line.pa
    })
  }, [rows, sort, role])
  if (!rows.length) return null
  const chip = (k: Sort, label: string) => (
    <button type="button" className="hb-chip" aria-pressed={sort === k} onClick={() => { setSort(k); setPage(0) }}>{label}</button>
  )

  return (
    <div className="hb" style={{ fontFamily: SANS }}>
      <style>{HB_CSS}</style>
      <div className="hb-head">
        <div>
          <div className="hb-kick">Every meeting, as beads</div>
          <p className="hb-q"><b>The question:</b> how did each plate appearance between {subjectName} and these {opp}s end? One bead per plate appearance, oldest first.</p>
        </div>
        <div className="hb-chips" role="group" aria-label="Sort"><span className="hb-lab">Sort</span>{chip('pa', 'Most PA')}{chip('best', 'He did best')}{chip('worst', 'He did worst')}</div>
      </div>
      <div className="hb-key">{(Object.keys(BEAD) as (keyof typeof BEAD)[]).map(b => <span key={b}><i style={{ background: BEAD[b].color }} />{BEAD[b].label}</span>)}</div>
      <div className="hb-list">
        {sorted.slice(page * STEP, page * STEP + STEP).map(r => {
          const thin = r.line.pa < MIN_SAMPLE.h2hPA, t = MLB_TEAMS.find(x => x.id === r.club), tn = toneOf(r.line, usual, 'xw', role)
          return (
            <div key={r.o.id} className={`hb-row${thin ? ' thin' : ''}`}>
              <button type="button" className="hb-name" onClick={() => onPick({ id: r.o.id, name: r.o.name })}>
                {r.o.name}<small>{t?.abbrev ?? '—'}{thin ? ` · under ${MIN_SAMPLE.h2hPA} PA` : ''}</small>
              </button>
              <span className="hb-num">{r.line.pa}<small>PA</small></span>
              <span className="hb-num" style={{ color: tn === 'good' ? C.orangeText : tn === 'bad' ? C.blueText : C.ink }}>{f3(r.line.xw)}<small>xwOBA</small></span>
              <span className="hb-num">{pc(r.line.kp)}<small>K%</small></span>
              <span className="hb-beads" aria-label={`${r.line.pa} plate appearances: ${r.line.k} strikeouts, ${r.line.bb} walks, ${r.line.hr} home runs`}>
                {r.games.map((g, gi) => (
                  <span key={gi} className="hb-game" title={g.d}>{beadsOf(g).map((b, j) => <i key={j} title={`${g.d}: ${BEAD[b].label}`} style={{ background: BEAD[b].color }} />)}</span>
                ))}
              </span>
            </div>
          )
        })}
      </div>
      {sorted.length > STEP && (
        <div className="hb-pager">
          <button type="button" className="hb-more" disabled={page === 0} onClick={() => setPage(p => p - 1)}>← Previous</button>
          <span>{page * STEP + 1}–{Math.min(sorted.length, page * STEP + STEP)} of {sorted.length}</span>
          <button type="button" className="hb-more" disabled={(page + 1) * STEP >= sorted.length} onClick={() => setPage(p => p + 1)}>Next →</button>
        </div>
      )}
      <p className="hb-src">Regular season, Statcast data (2015 on). Games run oldest to newest, with a small gap between games; inside one game the beads are grouped by result, not in the order they happened. Colour of xwOBA = against his usual ({f3(usual.xw)}).</p>
    </div>
  )
}

const HB_CSS = `
  .hb{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px}
  .hb-head{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:flex-end}
  .hb-kick{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText}}
  .hb-q{margin:4px 0 0;font-size:13px;color:${C.body};line-height:1.5;max-width:800px} .hb-q b{color:${C.ink}}
  .hb-chips{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  @media (max-width:700px){.hb-chips{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.hb-chips>*{flex-shrink:0}}
  .hb-lab{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute};margin-right:4px}
  .hb-chip{all:unset;box-sizing:border-box;cursor:pointer;min-height:44px;padding:0 12px;display:inline-flex;align-items:center;border:1px solid ${C.lineStrong};border-radius:6px;font-size:13px;font-weight:700;color:${C.ink};white-space:nowrap}
  .hb-chip[aria-pressed="true"]{border-color:${C.orange};background:${C.orangeTint};color:${C.orangeText}}
  .hb-chip:focus-visible,.hb-name:focus-visible,.hb-more:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
  .hb-key{display:flex;flex-wrap:wrap;gap:12px;margin:12px 0 8px;font-size:12px;color:${C.body}}
  .hb-key i,.hb-game i{display:inline-block;width:10px;height:10px;border-radius:50%}
  .hb-key i{margin-right:6px;vertical-align:-1px}
  .hb-row{display:grid;grid-template-columns:200px 56px 64px 52px minmax(0,1fr);gap:12px;align-items:center;padding:8px 0;border-top:1px solid ${C.line};font-variant-numeric:tabular-nums}
  .hb-row.thin{opacity:.55}
  .hb-name{all:unset;cursor:pointer;font-size:13px;font-weight:700;color:${C.ink};min-height:44px;display:flex;flex-direction:column;justify-content:center}
  .hb-name small,.hb-num small{display:block;font-size:10px;font-weight:500;color:${C.faint}}
  .hb-num{font-size:14px;font-weight:800;color:${C.ink}}
  .hb-beads{display:flex;flex-wrap:wrap;gap:6px 6px}
  .hb-game{display:inline-flex;gap:2px}
  @media (max-width:700px){.hb-row{grid-template-columns:minmax(0,1fr) 44px 52px 44px}.hb-beads{grid-column:1/-1}}
  .hb-more{all:unset;box-sizing:border-box;cursor:pointer;margin-top:12px;min-height:44px;padding:0 14px;display:inline-flex;align-items:center;border:1px solid ${C.lineStrong};border-radius:6px;font-size:13px;font-weight:700;color:${C.ink}}
  .hb-pager{display:flex;align-items:center;gap:12px;margin-top:12px;font-size:12px;color:${C.mute};font-variant-numeric:tabular-nums}
  .hb-pager .hb-more{margin-top:0} .hb-more:disabled{opacity:.4;cursor:default}
  .hb-src{font-size:10px;color:${C.faint};margin:12px 0 0}
`
