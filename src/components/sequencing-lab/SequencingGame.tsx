'use client'

// src/components/sequencing-lab/SequencingGame.tsx
//
// Sequencing Lab → Play an at-bat (George, 2026-12-09: "an interactive tool like a game", a combination of Call the game, Guess the pitch and the
// free builder; simple score and streaks; any hitter or a hitter type). How a pitcher and catcher call a game is a plan plus what the hitter shows,
// and each pitch sets up the next: the game makes you do it.
//   Call the game    you call each pitch (type + 17-zone); what happens is drawn from real pitches like it in that count (game-engine.ts), the
//                    count moves, the at-bat plays out. Nine hitters a game. After each at-bat: the real at-bats that went exactly that way, on video.
//   Guess the pitch  a real at-bat replays; guess each next pitch's type and zone before it is shown. Five at-bats a round.
//   Free build       the at-bat builder (AtBatBuilder), every step chosen by hand, with the league's next-pitch shares.
// Data: /api/mlb/seq-game/deck (read once per game), /api/mlb/seq-game/ab, /api/mlb/seq-builder, /api/mlb/pitch-video. Best scores live in this
// browser only (localStorage). Points are a game score for how a called at-bat turned out, never a forecast.

import { useEffect, useMemo, useRef, useState } from 'react'
import { C } from '@/components/team/ui'
import { ChartTips } from '@/components/league-landscape/interactive'
import { labJson } from '@/lib/lab-log'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { ZX, ZZ, zoneName, type Zone17 } from '@/lib/pitching-lab/zones17'
import type { BuilderResult, HitterGroup, Res } from '@/lib/sequencing-lab/builder'
import type { GameDeck, RandomAb } from '@/lib/sequencing-lab/game'
import {
  LEVEL_TEXT, M_INPLAY, M_PITCH, OUTCOMES, OUTCOME_LABEL, PRO_SHARE, abPoints, after, drawFor, guessPoints, inplayFor, isOut, sample, thrownAt, zonesAt,
  type Count, type Draw, type Outcome,
} from '@/lib/sequencing-lab/game-engine'
import { DASH_CSS } from '@/components/pitching-lab/dashboard/dashStyles'
import { LZ_CSS } from '@/components/pitching-lab/dashboard/LocationDashboard'
import AtBatBuilder, { AB_CSS, FlyZone, GROUPS, NextMap, zoneSpot } from './AtBatBuilder'

type Mode = 'call' | 'guess' | 'build'
type Person = { id: number; fullName: string }
type Opp = { kind: 'league' } | { kind: 'group'; id: HitterGroup } | { kind: 'hitter'; id: number; name: string }
type Called = { type: string; zone: string; out: Outcome; x: number; z: number; before: Count; draw: Draw; pro: number | null; ev?: string }
type Finished = { events: string; pts: number; bonus: number; pitches: Called[] }

const HITTERS_PER_GAME = 9
const ABS_PER_ROUND = 5
const pct = (x: number | null | undefined, d = 0) => (x == null || !Number.isFinite(x) ? '–' : `${(x * 100).toFixed(d)}%`)
const nice = (ev: string) => ev.replace(/_/g, ' ')
const cnt = (k: Count) => `${k.balls}-${k.strikes}`
const OUT_TO_RES: Record<Outcome, Res> = { B: 'B', C: 'C', W: 'W', F: 'F', XH: 'XH', XO: 'XO', HP: 'B' }

/** A spot inside the zone for a called pitch, a little off its middle so the pitches do not stack on one point. */
function jitter(zone: string, r: () => number): [number, number] {
  const [x, z] = zoneSpot(zone)
  const inner = zone.startsWith('z')
  const w = inner ? (ZX[2] - ZX[1]) * 0.35 : 0.22, h = inner ? (ZZ[2] - ZZ[1]) * 0.35 : 0.22
  return [x + (r() * 2 - 1) * w, z + (r() * 2 - 1) * h]
}

function useBest(key: string): [number | null, (v: number) => void] {
  const [best, setBest] = useState<number | null>(null)
  useEffect(() => { try { const v = localStorage.getItem(key); setBest(v == null ? null : Number(v)) } catch { /* storage off */ } }, [key])   // eslint-disable-line react-hooks/set-state-in-effect -- read once from this browser
  const save = (v: number) => { if (best == null || v > best) { setBest(v); try { localStorage.setItem(key, String(v)) } catch { /* storage off */ } } }
  return [best, save]
}

export default function SequencingGame({ season }: { season: number }) {
  const [mode, setMode] = useState<Mode>('call')
  const [throws, setThrows] = useState<'L' | 'R'>('R')
  const [stand, setStand] = useState<'L' | 'R'>('R')
  const [opp, setOpp] = useState<Opp>({ kind: 'league' })
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Person[]>([])
  const gen = useRef(0)

  useEffect(() => {
    const q = query.trim()
    if (q.length < 3) return
    const my = ++gen.current
    const t = setTimeout(() => {
      labJson<{ people?: Person[] }>(`/api/lab/search?q=${encodeURIComponent(q)}`).then(d => { if (my === gen.current) setResults((d.people ?? []).slice(0, 6)) }).catch(() => { if (my === gen.current) setResults([]) })
    }, 250)
    return () => clearTimeout(t)
  }, [query])

  const scopeQ = opp.kind === 'hitter' ? `&batter=${opp.id}` : opp.kind === 'group' ? `&group=${opp.id}` : ''
  const oppLabel = opp.kind === 'hitter' ? opp.name : opp.kind === 'group' ? GROUPS.find(g => g.id === opp.id)?.label ?? 'Hitters' : 'A league hitter'

  return (
    <div className="pd">
      <style>{DASH_CSS + LZ_CSS + AB_CSS + GAME_CSS}</style>
      <ChartTips>
        <section className="pd-card">
          <div className="gm-modes" role="tablist" aria-label="Game">
            {([['call', 'Call the game', 'You call every pitch. Real results decide what happens.'], ['guess', 'Guess the pitch', 'A real at-bat replays. Guess what comes next.'], ['build', 'Free build', 'Choose every pitch and result by hand and read the league.']] as [Mode, string, string][]).map(([m, l, t]) => (
              <button key={m} role="tab" aria-selected={mode === m} className="gm-mode" onClick={() => setMode(m)}><b>{l}</b><span>{t}</span></button>
            ))}
          </div>
          {mode !== 'build' && (
            <>
              <div className="lz-grp">The matchup</div>
              <div className="gm-setup">
                <div className="pd-chips" role="group" aria-label="Pitcher hand">
                  <button className="pd-chip" aria-pressed={throws === 'R'} onClick={() => setThrows('R')}>Right-handed pitcher</button>
                  <button className="pd-chip" aria-pressed={throws === 'L'} onClick={() => setThrows('L')}>Left-handed pitcher</button>
                </div>
                {opp.kind !== 'hitter' && (
                  <div className="pd-chips" role="group" aria-label="Hitter side">
                    <button className="pd-chip" aria-pressed={stand === 'R'} onClick={() => setStand('R')}>Right-handed hitter</button>
                    <button className="pd-chip" aria-pressed={stand === 'L'} onClick={() => setStand('L')}>Left-handed hitter</button>
                  </div>
                )}
              </div>
              <div className="pd-chips ab-groups" role="group" aria-label="Hitter" style={{ marginTop: 8 }}>
                {GROUPS.map(g => {
                  const on = g.id == null ? opp.kind === 'league' : opp.kind === 'group' && opp.id === g.id
                  return <button key={g.label} className="pd-chip" aria-pressed={on} onClick={() => setOpp(g.id == null ? { kind: 'league' } : { kind: 'group', id: g.id })} data-tip={g.tip}>{g.id == null ? 'Any hitter' : g.label}</button>
                })}
                {opp.kind === 'hitter' && <button className="pd-chip" aria-pressed onClick={() => setOpp({ kind: 'league' })}>{opp.name} ✕</button>}
              </div>
              <div className="gm-search">
                <input className="gm-input" value={query} onChange={e => setQuery(e.target.value)} placeholder="Or face a real hitter: search a name" aria-label="Search a hitter" />
                {query.trim().length >= 3 && results.length > 0 && (
                  <ul className="gm-results">
                    {results.map(p => <li key={p.id}><button onClick={() => { setOpp({ kind: 'hitter', id: p.id, name: p.fullName }); setQuery(''); setResults([]) }}>{p.fullName}</button></li>)}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>

        {mode === 'call' && <CallGame key={`${throws}${stand}${scopeQ}`} season={season} throws={throws} stand={stand} scopeQ={scopeQ} oppLabel={oppLabel} hitter={opp.kind === 'hitter'} />}
        {mode === 'guess' && <GuessGame key={`${throws}${stand}${scopeQ}`} season={season} throws={throws} stand={opp.kind === 'hitter' ? null : stand} scopeQ={scopeQ} oppLabel={oppLabel} />}
        {mode === 'build' && <AtBatBuilder season={season} />}
        <p className="pd-src">Baseball Savant pitch-by-pitch data, every MLB {season} regular-season pitch in thrown order (league_pitch_seq, loaded nightly). Zones: the Location Lab’s 17, catcher’s view. Results in Call the game are drawn from what happened to real pitches like yours; the score is a game score, not a forecast.</p>
      </ChartTips>
    </div>
  )
}

/* ------------------------------------------------------------------ scoreboard */
function Scoreboard({ score, best, streak, streakLabel, progress, count, extra }: { score: number; best: number | null; streak: number; streakLabel: string; progress: string; count: Count | null; extra?: string }) {
  return (
    <div className="gm-board" aria-live="polite">
      <div className="gm-tile big"><span>Score</span><b key={score} className="gm-pop">{score}</b></div>
      <div className="gm-tile"><span>{streakLabel}</span><b>{streak}</b></div>
      <div className="gm-tile"><span>Best here</span><b>{best ?? '–'}</b></div>
      <div className="gm-tile"><span>Progress</span><b className="sm">{progress}</b></div>
      <div className="gm-tile count">
        <span>Count</span>
        {count ? (
          <div className="gm-lights" aria-label={`Count ${cnt(count)}`}>
            <div><em>B</em>{[0, 1, 2].map(i => <i key={i} className={i < count.balls ? 'on b' : ''} />)}</div>
            <div><em>S</em>{[0, 1].map(i => <i key={i} className={i < count.strikes ? 'on s' : ''} />)}</div>
          </div>
        ) : <b className="sm">{extra ?? '–'}</b>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Call the game */
function CallGame({ season, throws, stand, scopeQ, oppLabel, hitter }: { season: number; throws: 'L' | 'R'; stand: 'L' | 'R'; scopeQ: string; oppLabel: string; hitter: boolean }) {
  const [deck, setDeck] = useState<GameDeck | null | 'error'>(null)
  const [count, setCount] = useState<Count>({ balls: 0, strikes: 0 })
  const [pitches, setPitches] = useState<Called[]>([])
  const [call, setCall] = useState<{ type: string | null; zone: string | null }>({ type: null, zone: null })
  const [hints, setHints] = useState(true)
  const [done, setDone] = useState<Finished[]>([])
  const [ended, setEnded] = useState<Finished | null>(null)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [best, saveBest] = useBest('x9.seqgame.best.call')
  const [real, setReal] = useState<BuilderResult | null | 'loading'>(null)

  useEffect(() => {
    let off = false
    labJson<GameDeck & { error?: string }>(`/api/mlb/seq-game/deck?season=${season}&throws=${throws}&stand=${stand}${scopeQ}`)
      .then(j => { if (!off) setDeck(j && !j.error ? j : 'error') }).catch(() => { if (!off) setDeck('error') })
    return () => { off = true }
  }, [season, throws, stand, scopeQ])

  const d = deck && deck !== 'error' ? deck : null
  const side = d?.stand ?? stand
  const thrown = useMemo(() => (d ? thrownAt(d.league, count) : null), [d, count])
  const types = useMemo(() => (thrown ? thrown.types.filter(([, n]) => n / thrown.total >= 0.02).map(([t]) => t) : []), [thrown])
  const zoneCells = useMemo(() => (d ? zonesAt(d.league, count, call.type) : []), [d, count, call.type])
  const gameOver = done.length >= HITTERS_PER_GAME

  const throwIt = () => {
    if (!d || !call.type || !call.zone || ended) return
    const draw = drawFor(d.league, d.scope, count, call.type, call.zone)
    const out = sample(draw.probs, Math.random()) ?? 'B'
    const [x, z] = jitter(call.zone, Math.random)
    const share = thrown && thrown.total ? (thrown.types.find(([t]) => t === call.type)?.[1] ?? 0) / thrown.total : null
    const p: Called = { type: call.type, zone: call.zone, out, x, z, before: count, draw, pro: share }
    const next = after(count, out)
    const list = [...pitches, p]
    if ('count' in next) { setPitches(list); setCount(next.count); return }
    let events: string = next.end
    if (next.end === 'in_play') {
      const ip = inplayFor(d.league, d.scope, call.type, call.zone, out === 'XH')
      events = sample(ip.probs, Math.random()) ?? (out === 'XH' ? 'single' : 'field_out')
      p.ev = events
    }
    const bonus = list.filter(q => q.pro != null && q.pro >= PRO_SHARE).length
    const pts = abPoints(events) + bonus
    const fin: Finished = { events, pts, bonus, pitches: list }
    setPitches(list); setEnded(fin)
    setScore(s => s + pts)
    setStreak(s => (isOut(events) ? s + 1 : 0))
    // The real at-bats that went exactly this way (the first eight pitches).
    setReal('loading')
    const chain = list.slice(0, 8).map(q => `${q.type}.${q.zone}.${OUT_TO_RES[q.out]}`).join(',')
    labJson<BuilderResult & { error?: string }>(`/api/mlb/seq-builder?season=${season}&throws=${throws}&stand=${side}&chain=${chain}`)
      .then(j => setReal(j && !j.error ? j : null)).catch(() => setReal(null))
  }

  const nextHitter = () => {
    if (!ended) return
    const all = [...done, ended]
    setDone(all)
    if (all.length >= HITTERS_PER_GAME) saveBest(score)
    setEnded(null); setPitches([]); setCount({ balls: 0, strikes: 0 }); setCall({ type: null, zone: null }); setReal(null)
  }
  const again = () => { setDone([]); setScore(0); setStreak(0); setEnded(null); setPitches([]); setCount({ balls: 0, strikes: 0 }); setCall({ type: null, zone: null }); setReal(null) }

  if (deck === null) return <section className="pd-card"><div className="pd-empty">Loading every real pitch for this matchup…</div></section>
  if (deck === 'error' || !d) return <section className="pd-card"><div className="pd-empty">The pitch table is not loaded for {season} yet, so the game has nothing to draw from.</div></section>

  const last = pitches[pitches.length - 1] ?? null
  const flown = pitches.map((p, i) => ({ x: p.x, z: p.z, type: p.type, res: p.out, i }))

  if (gameOver) {
    const ks = done.filter(f => f.events.startsWith('strikeout')).length, outs = done.filter(f => isOut(f.events)).length
    const on = done.length - outs, hrs = done.filter(f => f.events === 'home_run').length
    return (
      <section className="pd-card gm-over">
        <h2>Game over: {score} points</h2>
        <p className="pd-q">{HITTERS_PER_GAME} hitters faced{hitter ? ` (${oppLabel})` : ''}. {outs} outs, {ks} by strikeout; {on} reached base{hrs ? `, ${hrs} home run${hrs > 1 ? 's' : ''}` : ''}. Best in this browser: {Math.max(best ?? score, score)}.</p>
        <ol className="gm-recap">
          {done.map((f, i) => <li key={i}><span className="nm">Hitter {i + 1}: {nice(f.events)}</span><span className="ab-dots">{f.pitches.map((p, k) => <i key={k} style={{ background: pitchColor(p.type) }}>{k + 1}</i>)}</span><b className={f.pts > 0 ? 'up' : 'dn'}>{f.pts > 0 ? '+' : ''}{f.pts}</b></li>)}
        </ol>
        <button className="gm-go" onClick={again}>Play again</button>
      </section>
    )
  }

  return (
    <>
      <Scoreboard score={score} best={best} streak={streak} streakLabel="Outs in a row" progress={`Hitter ${done.length + 1} of ${HITTERS_PER_GAME}`} count={ended ? null : count} extra={ended ? nice(ended.events) : undefined} />
      <div className="gm-grid">
        <section className="pd-card">
          <h2>{oppLabel}, {side === 'L' ? 'left' : 'right'}-handed, against a {throws === 'L' ? 'left' : 'right'}-hander</h2>
          <FlyZone pitches={flown} throws={throws} stand={side} keyId={`c${done.length}-${pitches.length}`} caption={false} />
          {last && (
            <div key={pitches.length} className={`gm-flash ${ended ? (isOut(ended.events) ? 'good' : 'bad') : ''}`}>
              <b>{ended ? nice(ended.events) : OUTCOME_LABEL[last.out]}</b>
              <span>{pitchLabel(last.type)}, {zoneName(last.zone as Zone17, throws, side).toLowerCase()} · was {cnt(last.before)}</span>
            </div>
          )}
          <ol className="ab-steps" style={{ marginTop: 12 }}>
            {pitches.map((p, i) => (
              <li key={i}>
                <i className="ab-ball" style={{ background: pitchColor(p.type) }}>{i + 1}</i>
                <span className="nm">{pitchLabel(p.type)}<span className="n">{zoneName(p.zone as Zone17, throws, side)} · {p.ev ? nice(p.ev) : OUTCOME_LABEL[p.out]}</span></span>
                {p.pro != null && p.pro >= PRO_SHARE && <span className="gm-plus" data-tip={`Pitchers threw this pitch type ${pct(p.pro)} of the time at ${cnt(p.before)}: +1`}>+1</span>}
                <span className="ab-count">{cnt(p.before)}</span>
              </li>
            ))}
            {!pitches.length && <li className="ab-empty">0-0. Call the first pitch.</li>}
          </ol>
          {last && <ShowMath p={last} hitterLabel={d.scope ? oppLabel : null} />}
        </section>

        {ended ? (
          <section className="pd-card">
            <h2>{nice(ended.events)}: {ended.pts > 0 ? '+' : ''}{ended.pts} points</h2>
            <p className="pd-q">{abPoints(ended.events) > 0 ? '+' : ''}{abPoints(ended.events)} for the result{ended.bonus ? `, +${ended.bonus} for calls pitchers made at least 1 time in 5 in that count` : ''}.</p>
            <div className="lz-grp">Real at-bats that went exactly like yours{pitches.length > 8 ? ' (first 8 pitches)' : ''}</div>
            {real === 'loading' ? <div className="pd-empty">Finding them…</div> : !real || real.matched === 0 ? <div className="pd-empty">No real at-bat in {season} went exactly this way. Yours was one of a kind.</div> : (
              <>
                <p className="pd-tip" style={{ marginTop: 0 }}><b style={{ color: C.ink }}>{real.matched.toLocaleString()}</b> real at-bats opened with these pitches, results and count. How they ended:</p>
                {real.outcomes.slice(0, 5).map(o => { const tot = real.outcomes.reduce((s, x) => s + x.n, 0); return <div key={o.events} className="ab-orow"><span className="nm">{nice(o.events)}</span><span className="bar"><span style={{ width: `${(o.n / tot) * 100}%` }} /></span><span className="v">{pct(o.n / tot)}</span><span className="n">{o.n}</span></div> })}
                <ul className="ab-list" style={{ marginTop: 8 }}>
                  {real.abs.slice(0, 4).map(a => (
                    <li key={`${a.gamePk}-${a.ab}`}>
                      <span className="ab-row" style={{ cursor: 'default' }}><span className="nm"><span>{a.pitcherName ? a.pitcherName.split(', ').reverse().join(' ') : 'Pitcher'} → {a.batterName ?? 'hitter'}</span><span className="n">{a.date} · {a.events ? nice(a.events) : 'no result'}</span></span></span>
                      <a className="pd-link ab-watch" href={`/api/mlb/pitch-video?gamePk=${a.gamePk}&ab=${a.ab}&pn=${a.pitches[a.pitches.length - 1]?.pn ?? 1}`} target="_blank" rel="noopener noreferrer">Watch</a>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <button className="gm-go" onClick={nextHitter}>{done.length + 1 >= HITTERS_PER_GAME ? 'See the final score' : 'Next hitter'}</button>
          </section>
        ) : (
          <section className="pd-card">
            <h2>Pitch {pitches.length + 1}: your call</h2>
            <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> at {cnt(count)}{last ? `, after ${pitchLabel(last.type).toLowerCase()} ${zoneName(last.zone as Zone17, throws, side).toLowerCase()}` : ''}, what do you throw, and where?</p>
            <label className="gm-hint"><input type="checkbox" checked={hints} onChange={e => setHints(e.target.checked)} /> Show what real pitchers threw at {cnt(count)}</label>
            <div className="lz-grp">1 · The pitch</div>
            <div className="gm-types">
              {types.map(t => {
                const n = thrown?.types.find(([x]) => x === t)?.[1] ?? 0, sh = thrown?.total ? n / thrown.total : 0
                return (
                  <button key={t} className="gm-type" aria-pressed={call.type === t} onClick={() => setCall(c => ({ ...c, type: t }))} data-tip={`${pitchLabel(t)}: ${pct(sh, 1)} of pitches at ${cnt(count)}`}>
                    <i className="lz-dot" style={{ background: pitchColor(t) }} />
                    <b>{pitchLabel(t)}</b>
                    {hints && <span className="sh"><span className="bar"><span style={{ width: `${sh * 100}%`, background: pitchColor(t) }} /></span>{pct(sh)}</span>}
                  </button>
                )
              })}
            </div>
            <div className="lz-grp">2 · Where{hints && call.type ? `: where ${pitchLabel(call.type).toLowerCase()}s went at ${cnt(count)}` : ''}</div>
            <NextMap cells={zoneCells} pickZone={call.zone} onZone={z => setCall(c => ({ ...c, zone: z }))} throws={throws} stand={side} blind={!hints || !call.type} />
            <button className="gm-go" disabled={!call.type || !call.zone} onClick={throwIt}>{call.type && call.zone ? `Throw the ${pitchLabel(call.type).toLowerCase()}` : 'Choose a pitch and a zone'}</button>
            <p className="pd-tip">Scoring: strikeout +3, double play +3, out in play +2, sacrifice +1; single −1, walk −1, double −2, triple −3, home run −4. +1 for each call real pitchers made at least 1 time in 5 in that count.</p>
          </section>
        )}
      </div>
    </>
  )
}

/** The evidence behind the last pitch's result (CLAUDE.md §10.5): the league cell, its level and sample, and the hitter blend. */
function ShowMath({ p, hitterLabel }: { p: Called; hitterLabel: string | null }) {
  const row = (label: string, pr: Record<Outcome, number>) => <tr><th>{label}</th>{OUTCOMES.map(o => <td key={o}>{pct(pr[o])}</td>)}</tr>
  return (
    <details className="gm-math">
      <summary>Show the math for this result</summary>
      <p>Drawn from real {pitchLabel(p.type).toLowerCase()}s{p.draw.league.level === 'type anywhere' ? '' : ' in that zone'}, at <b>{LEVEL_TEXT[p.draw.league.level]}</b> ({p.draw.league.n.toLocaleString()} pitches{p.draw.league.level !== 'count' ? `; the exact count had fewer than 25` : ''}).</p>
      {p.draw.scope && <p>{hitterLabel}: {p.draw.scope.n} of his own pitches like it (same strike count). Weight R = n / (n + M) = {p.draw.scope.n} / ({p.draw.scope.n} + {M_PITCH}) = {p.draw.scope.R.toFixed(2)}. Shares used = R × his + (1 − R) × league. Balls in play use M = {M_INPLAY}.</p>}
      <div className="gm-mtable">
        <table>
          <thead><tr><th />{OUTCOMES.map(o => <th key={o}>{OUTCOME_LABEL[o]}</th>)}</tr></thead>
          <tbody>
            {row('League', p.draw.league.probs)}
            {p.draw.scope && row(hitterLabel ?? 'Hitter', p.draw.scope.probs)}
            {p.draw.scope && row('Used', p.draw.probs)}
          </tbody>
        </table>
      </div>
      <p>Result drawn: <b>{OUTCOME_LABEL[p.out]}</b>{p.ev ? `, then ${nice(p.ev)} from real balls in play of that pitch type and zone` : ''}.</p>
    </details>
  )
}

/* ------------------------------------------------------------------ Guess the pitch */
function GuessGame({ season, throws, stand, scopeQ, oppLabel }: { season: number; throws: 'L' | 'R'; stand: 'L' | 'R' | null; scopeQ: string; oppLabel: string }) {
  const [ab, setAb] = useState<RandomAb | null | 'loading' | 'error'>('loading')
  const [deck, setDeck] = useState<GameDeck | null>(null)
  const [shown, setShown] = useState(0)          // pitches already revealed
  const [guess, setGuess] = useState<{ type: string | null; zone: string | null }>({ type: null, zone: null })
  const [revealed, setRevealed] = useState<ReturnType<typeof guessPoints> | null>(null)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [round, setRound] = useState(0)          // at-bats finished this round
  const [log, setLog] = useState<number[]>([])
  const [best, saveBest] = useBest('x9.seqgame.best.guess')
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let off = false
    setAb('loading')   // eslint-disable-line react-hooks/set-state-in-effect -- loading state for a new at-bat
    labJson<RandomAb & { error?: string }>(`/api/mlb/seq-game/ab?season=${season}&throws=${throws}${stand ? `&stand=${stand}` : ''}${scopeQ}&n=${nonce}`)
      .then(j => { if (off) return; setAb(j && !j.error ? j : 'error'); setShown(0); setGuess({ type: null, zone: null }); setRevealed(null) })
      .catch(() => { if (!off) setAb('error') })
    return () => { off = true }
  }, [season, throws, stand, scopeQ, nonce])

  const a = ab && typeof ab === 'object' ? ab : null
  useEffect(() => {
    if (!a) return
    let off = false
    labJson<GameDeck & { error?: string }>(`/api/mlb/seq-game/deck?season=${season}&throws=${a.throws}&stand=${a.stand}`).then(j => { if (!off) setDeck(j && !j.error ? j : null) }).catch(() => { if (!off) setDeck(null) })
    return () => { off = true }
  }, [a, season])

  const roundOver = round >= ABS_PER_ROUND
  if (roundOver) return (
    <section className="pd-card gm-over">
      <h2>Round over: {score} points</h2>
      <p className="pd-q">{ABS_PER_ROUND} real at-bats, {log.length} pitches guessed, {pct(log.length ? log.filter(x => x >= 2).length / log.length : null)} with the pitch type right. Best in this browser: {Math.max(best ?? score, score)}.</p>
      <button className="gm-go" onClick={() => { setRound(0); setScore(0); setStreak(0); setLog([]); setNonce(n => n + 1) }}>Play another round</button>
    </section>
  )
  if (ab === 'loading') return <section className="pd-card"><div className="pd-empty">Finding a real at-bat…</div></section>
  if (!a) return <section className="pd-card"><div className="pd-empty">No real at-bat matched this matchup in {season}. Try another hitter or side.</div></section>

  const pitchNow = a.pitches[shown] ?? null
  const finished = shown >= a.pitches.length
  const k: Count = pitchNow ? { balls: pitchNow.balls, strikes: pitchNow.strikes } : { balls: 0, strikes: 0 }
  const thrown = deck ? thrownAt(deck.league, k) : null
  const types = thrown ? thrown.types.filter(([, n]) => n / thrown.total >= 0.02).map(([t]) => t) : []
  const visible = a.pitches.slice(0, shown + (revealed ? 1 : 0))
  const flown = visible.map((p, i) => ({ x: p.x ?? 0, z: p.z ?? 2.5, type: p.type, res: p.res, i }))

  const submit = () => {
    if (!pitchNow || !guess.type || !guess.zone) return
    const r = guessPoints({ type: guess.type, zone: guess.zone }, { type: pitchNow.type, zone: pitchNow.zone })
    setRevealed(r); setScore(s => s + r.pts); setStreak(s => (r.typeRight ? s + 1 : 0)); setLog(l => [...l, r.pts])
  }
  const next = () => {
    setRevealed(null); setGuess({ type: null, zone: null }); setShown(s => s + 1)
  }
  const nextAb = () => {
    const r = round + 1
    setRound(r)
    if (r >= ABS_PER_ROUND) saveBest(score)
    else setNonce(n => n + 1)
  }
  const share = (t: string) => (thrown && thrown.total ? (thrown.types.find(([x]) => x === t)?.[1] ?? 0) / thrown.total : null)

  return (
    <>
      <Scoreboard score={score} best={best} streak={streak} streakLabel="Pitch types in a row" progress={`At-bat ${round + 1} of ${ABS_PER_ROUND}`} count={finished ? null : k} extra={finished ? nice(a.events ?? 'over') : undefined} />
      <div className="gm-grid">
        <section className="pd-card">
          <h2>{finished ? `${a.pitcherName ? a.pitcherName.split(', ').reverse().join(' ') : 'Pitcher'} → ${a.batterName ?? 'hitter'}` : `A ${a.throws === 'L' ? 'left' : 'right'}-hander against ${oppLabel === 'A league hitter' ? `a ${a.stand === 'L' ? 'left' : 'right'}-handed hitter` : oppLabel}`}</h2>
          <FlyZone pitches={flown} throws={a.throws} stand={a.stand} keyId={`g${a.gamePk}-${a.ab}-${visible.length}`} caption={false} />
          <ol className="ab-steps" style={{ marginTop: 12 }}>
            {visible.map((p, i) => (
              <li key={i}>
                <i className="ab-ball" style={{ background: pitchColor(p.type) }}>{i + 1}</i>
                <span className="nm">{pitchLabel(p.type)}{p.speed ? ` · ${p.speed.toFixed(0)} mph` : ''}<span className="n">{p.zone ? zoneName(p.zone as Zone17, a.throws, a.stand) : 'no location'} · {p.res === 'HP' ? 'hit by pitch' : OUTCOME_LABEL[p.res as Outcome] ?? p.res}</span></span>
                <span className="ab-count">{p.balls}-{p.strikes}</span>
                {finished && <a className="pd-link ab-watch" href={`/api/mlb/pitch-video?gamePk=${a.gamePk}&ab=${a.ab}&pn=${p.pn}`} target="_blank" rel="noopener noreferrer">Watch</a>}
              </li>
            ))}
            {!visible.length && <li className="ab-empty">0-0. Who threw it and to whom is shown when the at-bat ends.</li>}
          </ol>
        </section>

        {finished ? (
          <section className="pd-card">
            <h2>It ended: {nice(a.events ?? 'no result')}</h2>
            <p className="pd-q">{a.date}. {a.pitches.length} pitches; you scored {log.slice(-a.pitches.length).reduce((s, x) => s + x, 0)} points on this at-bat. Each pitch has its video on the left.</p>
            <button className="gm-go" onClick={nextAb}>{round + 1 >= ABS_PER_ROUND ? 'See the round score' : 'Next at-bat'}</button>
          </section>
        ) : (
          <section className="pd-card">
            <h2>Pitch {shown + 1}: {revealed ? 'here it is' : 'what came next?'}</h2>
            <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> at {cnt(k)}{shown ? `, after the ${pitchLabel(a.pitches[shown - 1].type).toLowerCase()}` : ''}, what did he throw, and where?</p>
            <div className="lz-grp">1 · The pitch</div>
            <div className="gm-types">
              {(types.length ? types : [pitchNow!.type]).map(t => {
                const real = revealed && pitchNow!.type === t
                return (
                  <button key={t} className={`gm-type${real ? ' real' : ''}`} aria-pressed={guess.type === t} disabled={!!revealed} onClick={() => setGuess(g => ({ ...g, type: t }))}>
                    <i className="lz-dot" style={{ background: pitchColor(t) }} /><b>{pitchLabel(t)}</b>
                    {revealed && <span className="sh">{pct(share(t))} at {cnt(k)}</span>}
                  </button>
                )
              })}
            </div>
            <div className="lz-grp">2 · Where</div>
            <NextMap cells={revealed && deck ? zonesAt(deck.league, k, pitchNow!.type) : []} pickZone={guess.zone} onZone={z => !revealed && setGuess(g => ({ ...g, zone: z }))} throws={a.throws} stand={a.stand} blind={!revealed} mark={revealed ? pitchNow!.zone : null} />
            {revealed ? (
              <div className={`gm-flash ${revealed.pts >= 3 ? 'good' : revealed.pts === 0 ? 'bad' : ''}`}>
                <b>+{revealed.pts} · {pitchLabel(pitchNow!.type)}{pitchNow!.speed ? `, ${pitchNow!.speed.toFixed(0)} mph` : ''}, {pitchNow!.zone ? zoneName(pitchNow!.zone as Zone17, a.throws, a.stand).toLowerCase() : 'no location'}</b>
                <span>Pitch type {revealed.typeRight ? 'right (+2)' : 'missed'} · zone {revealed.zone === 'exact' ? 'exact (+2)' : revealed.zone === 'near' ? 'next door (+1)' : 'missed'}{revealed.typeRight && revealed.zone === 'exact' ? ' · both (+1)' : ''}. The map now shows where pitchers threw that pitch at {cnt(k)}; the dashed box is where this one went.</span>
              </div>
            ) : null}
            {revealed
              ? <button className="gm-go" onClick={next}>{shown + 1 >= a.pitches.length ? 'See how it ended' : 'Next pitch'}</button>
              : <button className="gm-go" disabled={!guess.type || !guess.zone} onClick={submit}>{guess.type && guess.zone ? 'Make the guess' : 'Choose a pitch and a zone'}</button>}
            <p className="pd-tip">Scoring: pitch type +2, exact zone +2 (a zone touching it +1), both exact +1 more.</p>
          </section>
        )}
      </div>
    </>
  )
}

const GAME_CSS = `
  .gm-modes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
  .gm-mode{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;gap:4px;min-height:64px;padding:12px 16px;border:1px solid ${C.line};border-radius:6px;background:${C.card}}
  .gm-mode b{font-size:16px;font-weight:800;color:${C.ink}} .gm-mode span{font-size:12px;color:${C.mute};line-height:1.4}
  .gm-mode:hover{background:${C.soft}} .gm-mode[aria-selected="true"]{border-color:${C.orange};background:${C.orangeTint};border-bottom:3px solid ${C.orange}}
  .gm-mode[aria-selected="true"] b{color:${C.orangeText}}
  .gm-mode:focus-visible,.gm-type:focus-visible,.gm-go:focus-visible,.gm-results button:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
  @media (max-width:640px){.gm-modes{grid-template-columns:1fr}.gm-mode{min-height:52px;padding:8px 12px}.gm-mode span{display:none}}
  .gm-setup{display:flex;flex-wrap:wrap;gap:8px 16px}
  .gm-search{position:relative;margin-top:8px;max-width:360px}
  .gm-input{width:100%;min-height:44px;box-sizing:border-box;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;font:inherit;font-size:14px;color:${C.ink};background:${C.card}}
  .gm-input:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
  .gm-results{position:absolute;z-index:5;left:0;right:0;top:100%;margin:4px 0 0;padding:4px;list-style:none;background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px}
  .gm-results button{all:unset;box-sizing:border-box;cursor:pointer;display:block;width:100%;min-height:44px;padding:12px;font-size:14px;font-weight:700;color:${C.ink};border-radius:6px}
  .gm-results button:hover{background:${C.soft}}
  .gm-board{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:16px 0;position:sticky;top:56px;z-index:4;background:${C.cream};padding:4px 0}
  .gm-tile{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:8px 12px;display:flex;flex-direction:column;justify-content:center;min-height:64px}
  .gm-tile span{font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${C.mute}}
  .gm-tile b{font-size:24px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums;line-height:1.1} .gm-tile b.sm{font-size:15px;text-transform:capitalize}
  .gm-tile.big b{font-size:32px;color:${C.orangeText}}
  @media (max-width:640px){.gm-board{grid-template-columns:repeat(3,minmax(0,1fr));top:48px}.gm-tile{min-height:52px;padding:4px 8px}.gm-tile:nth-child(3),.gm-tile:nth-child(4){display:none}.gm-tile b{font-size:20px}.gm-tile.big b{font-size:24px}}
  .gm-lights{display:flex;flex-direction:column;gap:4px;margin-top:4px}
  .gm-lights div{display:flex;align-items:center;gap:4px} .gm-lights em{font-style:normal;font-size:11px;font-weight:800;color:${C.mute};width:12px}
  .gm-lights i{width:14px;height:14px;border-radius:7px;border:1px solid ${C.lineStrong};background:${C.sand}}
  .gm-lights i.on.b{background:${C.good};border-color:${C.good}} .gm-lights i.on.s{background:${C.bad};border-color:${C.bad}}
  .gm-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
  @media (min-width:900px){.gm-grid{grid-template-columns:minmax(0,420px) minmax(0,1fr)}}
  .gm-types{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
  .gm-type{all:unset;box-sizing:border-box;cursor:pointer;display:grid;grid-template-columns:12px minmax(0,1fr);column-gap:8px;row-gap:4px;align-items:center;min-height:48px;padding:8px 12px;border:1px solid ${C.line};border-radius:6px;background:${C.card}}
  .gm-type b{font-size:14px;font-weight:800;color:${C.ink};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .gm-type .sh{grid-column:1 / -1;display:grid;grid-template-columns:minmax(0,1fr) 36px;gap:8px;align-items:center;font-size:11px;font-weight:700;color:${C.mute};font-variant-numeric:tabular-nums;text-align:right}
  .gm-type .bar{height:6px;border-radius:3px;background:${C.sand};overflow:hidden} .gm-type .bar span{display:block;height:100%;border-radius:3px}
  .gm-type:hover{background:${C.soft}} .gm-type[aria-pressed="true"]{border-color:${C.orange};background:${C.orangeTint}}
  .gm-type:disabled{cursor:default} .gm-type.real{border-color:${C.ink};border-width:2px}
  .gm-go{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;justify-content:center;width:100%;min-height:52px;margin-top:16px;padding:12px 16px;border-radius:6px;background:${C.orange};color:${C.card};font-size:16px;font-weight:800;text-align:center}
  .gm-go:hover{background:${C.orangeText}} .gm-go:disabled{background:${C.sand};color:${C.faint};cursor:default}
  .gm-hint{display:flex;align-items:center;gap:8px;min-height:44px;font-size:13px;color:${C.body};cursor:pointer} .gm-hint input{width:18px;height:18px;accent-color:${C.orange}}
  .gm-flash{margin-top:12px;padding:12px 16px;border-radius:6px;border:1px solid ${C.line};border-left:4px solid ${C.stone};background:${C.sand};display:flex;flex-direction:column;gap:4px;animation:gm-in .35s ease-out both}
  .gm-flash b{font-size:18px;font-weight:800;color:${C.ink};text-transform:capitalize} .gm-flash span{font-size:12px;color:${C.body}}
  .gm-flash.good{border-left-color:${C.good};background:${C.goodTint}} .gm-flash.bad{border-left-color:${C.bad};background:${C.badTint}}
  .gm-pop{animation:gm-pop .4s ease-out both}
  @keyframes gm-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
  @keyframes gm-pop{0%{transform:scale(1)}40%{transform:scale(1.25)}100%{transform:scale(1)}}
  @media (prefers-reduced-motion:reduce){.gm-flash,.gm-pop{animation:none}}
  .gm-plus{font-size:11px;font-weight:800;color:${C.goodText};background:${C.goodTint};border-radius:6px;padding:4px 8px}
  .gm-math{margin-top:12px;font-size:12px;color:${C.body};border-top:1px solid ${C.line};padding-top:8px}
  .gm-math summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:800;color:${C.orangeText}}
  .gm-mtable{overflow-x:auto} .gm-math table{border-collapse:collapse;font-size:11px;font-variant-numeric:tabular-nums}
  .gm-math th,.gm-math td{padding:4px 8px;border-bottom:1px solid ${C.line};text-align:right;white-space:nowrap} .gm-math th:first-child{text-align:left}
  .gm-recap{list-style:none;margin:0;padding:0}
  .gm-recap li{display:flex;align-items:center;gap:12px;padding:8px 0;border-top:1px solid ${C.line};font-size:13px}
  .gm-recap .nm{flex:1;font-weight:700;color:${C.ink};text-transform:capitalize} .gm-recap b{font-variant-numeric:tabular-nums;min-width:32px;text-align:right}
  .gm-recap b.up{color:${C.goodText}} .gm-recap b.dn{color:${C.badText}}
  .gm-over{max-width:760px}
`
