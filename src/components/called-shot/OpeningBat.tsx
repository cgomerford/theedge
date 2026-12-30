'use client'
import { useState, useSyncExternalStore } from 'react'
import type { Opener } from '@/lib/called-shot/bat-daily'
import { KINDS, KIND_NAME, LEVELS, isLevel, type Kind, type Level } from '@/lib/called-shot/batting'
import { TEN } from '@/lib/called-shot/rules'

// The front page is the first question of the day. Tapping an answer is the first guess, and the pitch comes straight in (/called-shot/bat).
// The answers are plain links, so they work before any script has loaded. The colours are the pitch colours used in the game.
const COL: Record<Kind, string> = { fastballs: '#B8391F', 'breaking balls': '#245A99', 'slower pitches': '#137959' }
const ALL = Object.keys(LEVELS) as Level[], OUTS = ['nobody out', 'one out', 'two outs'], BASE = ['first', 'second', 'third']

const listen = (f: () => void) => { window.addEventListener('storage', f); window.addEventListener('pageshow', f); return () => { window.removeEventListener('storage', f); window.removeEventListener('pageshow', f) } }
const saved = (key: string) => { try { return localStorage.getItem('calledshot.' + key) } catch { return null } }
/** What this browser has played today, as "easy:10:640,medium:3:150" */
const played = (day: string) => ALL.map(l => { try { const k = JSON.parse(saved('bat.' + l) ?? 'null'); return k && k.day === day && k.n > 0 ? `${l}:${Number(k.n)}:${Number(k.pts)}` : '' } catch { return '' } }).filter(Boolean).join()

export default function Opening({ day, openers }: { day: string; openers: Record<Level, Opener> }) {
  const [picked, pick] = useState<Level | null>(null)
  const kept = useSyncExternalStore(listen, () => saved('level')?.replace(/"/g, '') ?? '', () => ''), log = useSyncExternalStore(listen, () => played(day), () => '')
  const level = picked ?? (isLevel(kept) ? kept : 'easy'), o = openers[level], go = `/called-shot/bat?level=${level}`
  const rounds = Object.fromEntries(log.split(',').filter(Boolean).map(x => { const [l, n, pts] = x.split(':'); return [l, { n: +n, pts: +pts }] })) as Partial<Record<Level, { n: number; pts: number }>>
  const mine = rounds[level], done = mine && mine.n >= TEN, next = ALL.find(l => (rounds[l]?.n ?? 0) < TEN), men = o.on.map((v, i) => (v ? BASE[i] : '')).filter(Boolean)
  const choose = (l: Level) => { pick(l); try { localStorage.setItem('calledshot.level', JSON.stringify(l)) } catch { /* private browsing: the choice lasts for this visit */ } }
  return (
    <section className="cs-w cs-open" aria-label="Today’s first pitch">
      <div className="cs-q">
        <p>{done ? <>Your {TEN} pitches are done on {LEVELS[level].name.toLowerCase()}.</> : <>{o.year}, {OUTS[o.outs]}{men.length ? `, man on ${men.join(' and ')}` : ''}, first pitch.<br />You’re batting as <b>{o.batter}</b>.</>}</p>
        <h1>{done ? <>You scored {mine.pts}</> : <>What’s {o.pitcher} throwing?</>}</h1>
        <p className="how">{done ? 'A new ten arrives at midnight in New York.' : mine ? <>You’re on {mine.pts} points, with {TEN - mine.n} pitches to go.</> : <>Bars show what he usually throws here. Pick one, then <b>tap to swing if it’s a strike.</b></>}</p>
      </div>
      <div className="cs-an">
        {/* the game is its own document, so these are full page loads */}
        {done ? <><a className="cs-btn go big" href={go}>See your result</a>{next ? <button type="button" className="cs-btn big" onClick={() => choose(next)}>Try {LEVELS[next].name.toLowerCase()}</button> : null}</>
          : mine ? <a className="cs-btn go big" href={go}>Carry on from pitch {mine.n + 1}</a>
            : KINDS.filter(k => o.shares.some(s => s[0] === k)).map(k => { const n = o.shares.find(s => s[0] === k)![1]; return <a key={k} className="ans" href={`${go}&guess=${encodeURIComponent(k)}`} style={{ background: COL[k] }}><u style={{ width: `${n}%` }} aria-hidden="true" /><b>{KIND_NAME[k]}</b><span>{n}%</span></a> })}
      </div>
      <div className="cs-lv" role="group" aria-label="Level">{ALL.map(l => <button key={l} type="button" aria-pressed={l === level} onClick={() => choose(l)}>{LEVELS[l].name}</button>)}</div>
    </section>
  )
}
