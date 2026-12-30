'use client'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import type { Board, BoardKey, BoardRow } from '@/lib/called-shot/store'

type Tab = 'today' | 'week' | 'season'
const TABS: [Tab, string][] = [['today', 'Today'], ['week', 'This week'], ['season', 'Season']]
const id = (k: BoardKey, pc: boolean) => k + (pc && k !== 'streak' ? '+' : '')
const num = (n: number) => n.toLocaleString('en-US')
const ORD = (n: number) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th')

function Row({ r, unit }: { r: BoardRow; unit?: 'days' }) {
  return <li className={r.you ? 'you' : ''}><i>{r.rank}</i><em>{r.name}{r.you ? <small>You</small> : unit ? <small>{r.days} {r.days === 1 ? 'day' : 'days'}</small> : null}</em><b>{num(r.score)}</b></li>
}
function List({ board, max, empty, unit }: { board: Board | null | undefined; max: number; empty: string; unit?: 'days' }) {
  if (board === undefined) return <p className="cs-empty">Loading…</p>
  if (board === null) return <p className="cs-empty">The leaderboard didn’t load. Try again in a minute.</p>
  if (!board.rows.length) return <p className="cs-empty">{empty}</p>
  const rows = board.rows.slice(0, max), me = board.me && !rows.some(r => r.you) ? board.me : null
  return <><ol className="cs-board">{rows.map((r, i) => <Row key={i} r={r} unit={unit} />)}</ol>{me && <><div className="cs-gap" /><ol className="cs-board"><Row r={me} unit={unit} /></ol></>}</>
}

/** The name a signed-in player goes by. Asked for once, and it can be changed. */
export function NameForm({ name, onSaved, label = 'Your name on the leaderboard' }: { name: string | null; onSaved: (name: string, today: Board | null) => void; label?: string }) {
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), box = useRef<HTMLInputElement>(null)
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('')
    try {
      const q = await fetch('/api/called-shot/name', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: box.current?.value ?? '' }) }), r = await q.json()
      if (r.name) onSaved(r.name, r.board ?? null); else setErr(r.error || 'That didn’t go through. Try again.')
    } catch { setErr('That didn’t go through. Try again.') }
    setBusy(false)
  }
  return (
    <form className="cs-name" onSubmit={save}>
      <label htmlFor="cs-name">{label}</label>
      <div><input id="cs-name" ref={box} defaultValue={name ?? ''} maxLength={16} autoComplete="nickname" placeholder="2 to 16 letters" required /><button className="cs-btn go" disabled={busy}>Save</button></div>
      {err && <p className="cs-err" role="alert">{err}</p>}
    </form>
  )
}

export default function Boards({ today, signedIn, name: name0, signup, played, pc: pc0, minDays, small }: { today: Board | null; signedIn: boolean; name: string | null; signup: string; played: boolean; pc: boolean; minDays: number; small?: boolean }) {
  const [tab, setTab] = useState<Tab>('today'), [name, setName] = useState(name0), [edit, setEdit] = useState(false), [pc, setPc] = useState(pc0)
  const [got, setGot] = useState<Record<string, Board | null | undefined>>({ [id('today', pc0)]: today }), [ver, setVer] = useState(0)
  useEffect(() => {
    const want: BoardKey[] = tab === 'season' ? ['average', 'streak', 'perfect'] : [tab]
    let on = true
    for (const k of want) if (got[id(k, pc)] === undefined) fetch(`/api/called-shot/board?key=${k}${pc ? '&pc=1' : ''}`).then(r => (r.ok ? r.json() : null)).catch(() => null).then(d => { if (on) setGot(g => ({ ...g, [id(k, pc)]: d?.board ?? null })) })
    return () => { on = false }
  // only a change of tab or side, or a new name, asks again
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, pc, ver])
  const saved = (n: string, b: Board | null) => { setName(n); setEdit(false); setGot(b ? { [id('today', b.pc)]: b } : {}); setVer(v => v + 1) }
  const at = (k: BoardKey) => got[id(k, pc)], me = at('today')?.me, max = small ? 7 : 50, tabs = small ? TABS.slice(0, 2) : TABS
  return (
    <section className="cs-card" aria-label="Leaderboards">
      <h2 style={{ fontSize: small ? 24 : 28, marginBottom: 8 }}>{tab === 'today' && me ? `You’re ${ORD(me.rank)} of ${num(at('today')!.players)} today` : 'Leaderboard'}</h2>
      <div className="cs-seg" role="tablist" aria-label="Which leaderboard">
        {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <div className="cs-side2" role="group" aria-label="With or without PitchCom">{([[false, 'No help'], [true, 'With PitchCom']] as const).map(([v, l]) => <button key={l} type="button" aria-pressed={pc === v} onClick={() => setPc(v)}>{l}</button>)}</div>
      <div role="tabpanel">
        {tab === 'today' && <List board={at('today')} max={max} empty={pc ? 'Nobody has posted a PitchCom score yet today.' : 'No scores on the board yet today.'} />}
        {tab === 'week' && <><List board={at('week')} max={max} unit="days" empty="No scores yet this week." /><p className="cs-note">Every day’s score, Monday to Sunday.</p></>}
        {tab === 'season' && <div className="cs-season">
          <div><h3>Best average</h3><List board={at('average')} max={max} unit="days" empty={`Nobody has played ${minDays} days yet.`} /><p className="cs-note">Points a day, from {minDays} days played.</p></div>
          <div><h3>Longest streak</h3><List board={at('streak')} max={max} empty="Nobody has played two days in a row yet." /><p className="cs-note">Days in a row, with or without PitchCom.</p></div>
          <div><h3>Perfect calls</h3><List board={at('perfect')} max={max} unit="days" empty="No perfect calls yet." /><p className="cs-note">Pitches worth 90 points or more.</p></div>
        </div>}
      </div>
      {signedIn && (!name || edit) ? <NameForm name={name} onSaved={saved} label={played && !name ? 'Choose a name to post your score' : undefined} />
        : signedIn && !small ? <p className="cs-note">You’re on the boards as <b>{name}</b>. <button type="button" className="cs-btn" style={{ marginLeft: 8, minHeight: 44 }} onClick={() => setEdit(true)}>Change name</button></p>
          : !signedIn ? <><p className="cs-note">{played ? 'Your score isn’t on the board yet. A free account posts it.' : 'Anyone can play. A free account puts your score on the board.'}</p><p style={{ marginTop: 10 }}><a className={`cs-btn${played ? ' go' : ''}`} href={signup}>{played ? 'Post my score' : 'Create a free account'}</a></p></> : null}
      {small && <p style={{ marginTop: 10 }}><Link className="txt" href="/called-shot/leaderboard" style={{ display: 'inline-flex', minHeight: 44, alignItems: 'center' }}>Season boards and full list</Link></p>}
    </section>
  )
}
