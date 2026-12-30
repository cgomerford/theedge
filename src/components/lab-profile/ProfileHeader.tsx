'use client'

// src/components/lab-profile/ProfileHeader.tsx
//
// The top of the new Profile tabs (layout D): name, four big numbers and three seasons beside the league, then four tabs and a More menu holding every other lab tab in its group.
// On a small screen Follow, Change player and the Old / New switch live inside More, so the page itself comes first.
import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Headshot } from '@/components/home/Logo'
import PlayerPhoto from './PlayerPhoto'
import { C, SANS, percentileBand } from '@/components/team/ui'
import { ordinal } from '@/lib/ordinal'
import type { GroupedLabTab } from '@/components/labs/LabGroupedTabs'
import type { Headline, HeaderStat } from '@/lib/lab-profile/career'   // types only
import { teamLogoUrl } from '@/lib/mlb'
import { ShareForXButton } from './TabShareStudio'

const CSS = `
  .ph{font-family:${SANS};font-variant-numeric:tabular-nums;color:${C.ink};border-bottom:1px solid ${C.line};position:relative}
  .ph *{box-sizing:border-box}
  .ph-stage{position:relative;overflow:hidden;border:1px solid ${C.line};border-top:5px solid var(--club,${C.orange});border-radius:6px;background:${C.card}}
  .ph-park{position:absolute;inset:0;width:100%;height:100%;max-width:none;object-fit:cover;object-position:center 48%;pointer-events:none}
  .ph-wash{position:absolute;inset:0;pointer-events:none;background:linear-gradient(95deg,rgba(255,255,255,.95) 0%,rgba(255,255,255,.86) 50%,rgba(255,255,255,.78) 100%)}
  .ph-stage .ph-sub,.ph-stage .ph-big .l,.ph-stage th,.ph-stage td{color:${C.body}}.ph-stage td{border-color:${C.lineStrong}}
  .ph table{background:rgba(255,255,255,.88);border-radius:6px;overflow:hidden}.ph th:first-child,.ph td:first-child{padding-left:12px !important}.ph th:last-child,.ph td:last-child{padding-right:12px}
  .ph-top{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) 400px;gap:0 48px;align-items:center;padding:28px 24px}
  .ph-who{display:flex;align-items:center;gap:18px;min-width:0}
  .ph h1{margin:0;font-size:38px;font-weight:800;letter-spacing:-.02em;line-height:1.05}
  .ph-sub{font-size:13px;color:${C.mute};margin-top:6px;line-height:1.45}.ph-sub a{display:inline-block;padding:13px 0;margin:-13px 0;color:${C.ink};font-weight:700;text-decoration:none}.ph-sub img{display:inline-block;width:18px;height:18px;object-fit:contain;vertical-align:-4px;margin-right:6px}
  .ph-big{display:grid;grid-template-columns:repeat(4,auto);justify-content:space-between;gap:0 20px}
  .ph-big .l{font-size:12px;font-weight:600;color:${C.mute};white-space:nowrap}.ph-big .v{font-size:34px;font-weight:800;line-height:1.05;letter-spacing:-.02em;white-space:nowrap}
  .ph table{border-collapse:collapse;width:100%;font-size:13px}.ph th{font-size:11px;font-weight:700;color:${C.mute};text-align:right;padding:2px 6px;white-space:nowrap}
  .ph td{text-align:right;padding:0 6px;height:24px;border-top:1px solid ${C.line};white-space:nowrap}.ph th:first-child,.ph td:first-child{text-align:left;padding-left:0;font-weight:700}
  .ph-bar{display:flex;align-items:center;gap:28px}
  .ph-tabs{display:flex;gap:28px;overflow-x:auto;scrollbar-width:none;min-width:0}.ph-tabs::-webkit-scrollbar{display:none}
  .ph-tabs a{min-height:48px;display:flex;align-items:center;font-size:14px;font-weight:600;color:${C.mute};white-space:nowrap;border-bottom:3px solid transparent;text-decoration:none}
  .ph-tabs a[aria-current=page]{color:${C.ink};font-weight:800;border-color:${C.orange}}
  .ph-more{font:inherit;font-size:14px;background:none;border:0;border-bottom:3px solid transparent;padding:0;cursor:pointer;min-height:48px;font-weight:700;color:${C.mute};white-space:nowrap}
  .ph-more[aria-expanded=true]{color:${C.orangeText}}.ph-more.on{color:${C.ink};font-weight:800;border-color:${C.orange}}
  .ph a:focus-visible,.ph button:focus-visible{outline:2px solid ${C.orange};outline-offset:-2px}
  .ph-acts button{min-height:44px !important}.ph-acts{display:flex;gap:8px;align-items:center;margin-left:auto;padding:4px 0}
  .ph-btn{min-height:44px;padding:0 16px;border-radius:6px;border:1px solid ${C.lineStrong};background:${C.card};font-weight:700;font-size:13px;display:inline-flex;align-items:center;white-space:nowrap;color:${C.ink};text-decoration:none}
  .ph-btn.todo{border-style:dashed;border-color:${C.orange};color:${C.mute};gap:8px}.ph-btn.todo i{font-style:normal;font-size:11px;font-weight:800;color:${C.orangeText}}
  .ph-menu{position:absolute;left:0;right:0;top:100%;background:${C.card};border:1px solid ${C.lineStrong};border-radius:0 0 6px 6px;z-index:20;padding:12px 24px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 32px}
  .ph-menu h2{margin:0;font-size:13px;font-weight:800;color:${C.orangeText};padding:4px 0}
  .ph-menu .t{display:flex;align-items:center;min-height:44px;color:${C.ink};font-size:14px;font-weight:600;text-decoration:none;border-top:1px solid ${C.line}}.ph-menu .t:hover{background:${C.soft}}.ph-menu .t[aria-current=page]{color:${C.orangeText};font-weight:800}
  .ph-menu .ph-acts{display:none}
  .ph-strip{position:relative;display:grid;grid-template-columns:minmax(0,4fr) minmax(0,6fr);background:rgba(255,255,255,.94);border-top:1px solid ${C.lineStrong}}
  .ph-strip .g1{border-left:1px solid ${C.lineStrong}}.ph-strip .gh{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText};padding:12px 16px 0}
  .ph-strip .cells{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}
  .ph-strip button{font:inherit;background:none;border:0;padding:8px 4px 12px;display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;color:${C.ink};min-width:0}.ph-strip button:hover,.ph-strip button[aria-expanded=true]{background:${C.orangeTint}}
  .ph-strip .l{font-size:12px;font-weight:700;color:${C.body}}.ph-strip .v{font-size:28px;font-weight:800;line-height:1;letter-spacing:-.02em;white-space:nowrap}.ph-strip .p{font-size:11px;font-weight:800;border-radius:6px;padding:0 8px;line-height:18px}.ph-strip .m{font-size:10px;color:${C.mute};white-space:nowrap}
  .ph-strip .def{grid-column:1/-1;margin:0;padding:8px 16px;font-size:11px;color:${C.body};border-top:1px solid ${C.line}}
  .ph-strip .p.todo{border:1px dashed ${C.orange};color:${C.orangeText};line-height:16px}
  @media (max-width:1100px){.ph-strip{grid-template-columns:minmax(0,1fr)}.ph-strip .g1{border-left:0;border-top:1px solid ${C.line}}.ph-strip .v{font-size:22px}}
  @media (max-width:599px){.ph-strip .g1 .cells{grid-auto-flow:row;grid-template-columns:repeat(3,minmax(0,1fr))}.ph-strip .v{font-size:20px}}
  .ph-top.ph-solo{grid-template-columns:minmax(0,1fr) auto;padding:16px 24px}.ph-top.ph-solo .ph-who{grid-column:auto}.ph-top.ph-solo .ph-big{gap:0 36px}
  .ph-row .ph-acts{display:flex;flex-wrap:wrap;justify-content:flex-end;padding:8px 0 0}.ph:has(.ph-row){border-bottom:0}
  @media (max-width:899px){.ph-top.ph-solo .ph-big{gap:0 20px}}
  @media (max-width:1340px){.ph-top{grid-template-columns:auto minmax(0,1fr) 340px;gap:0 28px}.ph h1{font-size:32px}.ph-big .v{font-size:28px}}
  @media (max-width:1239px){.ph-top{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px 28px}.ph-who{grid-column:1/-1}.ph-bar .ph-acts{display:none}.ph-menu .ph-acts{display:flex;flex-wrap:wrap;grid-column:1/-1;margin:0;padding:12px 0 0;border-top:1px solid ${C.lineStrong};margin-top:8px}}
  @media (max-width:899px){.ph-top{display:block;padding:16px}.ph-who{gap:12px}.ph h1{font-size:27px}.ph-big{padding-top:12px;gap:0 8px}.ph-big .v{font-size:24px}.ph table{display:none}
    .ph-bar{gap:0}.ph-tabs{flex:1;gap:20px}.ph-more{padding:0 0 0 16px;margin-left:4px;border-left:1px solid ${C.lineStrong}}.ph-menu{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 20px;padding:12px 16px}}
`

/** The top strip: run prevention, then what is under it. Tap a number for what it is. */
function Strip({ stats, groups, pool }: { stats: HeaderStat[]; groups: readonly [string, string]; pool: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const picked = stats.find(s => s.label === open)
  return (
    <div className="ph-strip">
      {([0, 1] as const).map(g => <div key={g} className={`g g${g}`}>
        <div className="gh">{groups[g]}</div>
        <div className="cells">{stats.filter(s => s.group === g).map(s => {
          const tone = s.pct == null ? null : percentileBand(s.pct)
          return <button key={s.label} type="button" aria-expanded={open === s.label} onClick={() => setOpen(open === s.label ? null : s.label)}>
            <span className="l">{s.label}</span><span className="v">{s.value}</span>
            <span className={s.todo ? 'p todo' : 'p'} style={tone ? { background: tone.bg, color: tone.fg } : undefined}>{s.todo ? 'To build' : s.pct == null ? '\u00a0' : ordinal(s.pct)}</span>
            <span className="m">{s.league ? `lg ${s.league}` : '\u00a0'}</span>
          </button>
        })}</div>
      </div>)}
      <p className="def" aria-live="polite">{picked ? <><b>{picked.label}</b> {picked.what}</> : <>Chip = percentile, 99 is best. lg = the middle of {pool}. Tap a number.</>}</p>
    </div>
  )
}

export default function ProfileHeader({ id, name, team, facts, headline, base, tabs, activeSeg, followSlot, changeHref, changeLabel, story, shareTodo, slider, overview }: {
  id: number; name: string; team?: { id: number; slug: string; name: string; primary_color: string }; facts: string; headline: Headline | null
  base: string; tabs: GroupedLabTab[]; activeSeg: string; followSlot?: ReactNode; changeHref: string; changeLabel: string; story: boolean; shareTodo?: boolean /* no share picture exists for him yet: show a marked gap */; slider?: ReactNode
  /** The Overview: photo, bio and four numbers only. The tools are listed down the page's left side instead of in tabs. */
  overview?: { number?: string | null; bio: string; stats: HeaderStat[]; groups: readonly [string, string]; pool: string }
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLElement>(null), more = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); more.current?.focus() } }
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc) }
  }, [open])
  const href = (seg: string) => (seg ? `${base}/${seg}` : base), main = tabs.filter(t => t.group === 'Profile'), rest = tabs.filter(t => t.group !== 'Profile'), here = rest.find(t => t.seg === activeSeg)
  const acts = <div className="ph-acts">{slider}{followSlot}<ShareForXButton />{story && overview && <button type="button" className="ph-btn" popoverTarget="story">Story (9:16)</button>}{shareTodo && <span className="ph-btn todo">Share him <i>To build</i></span>}{story && !overview && <Link className="ph-btn" href={`${base}#story`} onClick={() => setOpen(false)}>Story image · Pro</Link>}<Link className="ph-btn" href={changeHref}>{changeLabel}</Link></div>
  return (
    <header className="ph" ref={ref}>
      <style>{CSS}</style>
      <div className="ph-stage" style={team ? { ['--club' as string]: team.primary_color } : undefined}>
        {/* The home park, as on the team pages. Low priority, so a large photo never holds up the numbers. */}
        {team && <>{/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/images/ballparks/${team.slug}.jpg`} alt="" aria-hidden="true" fetchPriority="low" className="ph-park" /><div className="ph-wash" /></>}
      <div className={`ph-top${overview ? ' ph-solo' : ''}`}>
        <div className="ph-who">
          {overview ? <PlayerPhoto id={id} name={name} color={team?.primary_color} number={overview.number} /> : <Headshot id={id} name={name} size={72} />}
          <div style={{ minWidth: 0 }}>
            <h1>{name}</h1>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <div className="ph-sub">{team && <><img src={teamLogoUrl(team.id)} alt="" /><Link href={`/mlb/teams/${team.slug}`}>{team.name}</Link>{facts && ' · '}</>}{facts}{overview?.bio && <><br />{overview.bio}</>}</div>
          </div>
        </div>
        {!overview && headline && <div className="ph-big">{headline.big.map(([l, v]) => <div key={l}><div className="l">{l}</div><div className="v">{v}</div></div>)}</div>}
        {!overview && headline && <table><thead><tr><th scope="col"><span className="sr-only">Stat</span></th>{headline.years.map(y => <th key={y} scope="col">{y}</th>)}<th scope="col">League {headline.season}</th></tr></thead>
          <tbody>{headline.rows.map(r => <tr key={r.label}><td>{r.label}</td>{r.cells.map((c, i) => <td key={i} style={i ? undefined : { fontWeight: 800 }}>{c}</td>)}<td>{r.league}</td></tr>)}</tbody></table>}
      </div>
        {overview && overview.stats.length > 0 && <Strip stats={overview.stats} groups={overview.groups} pool={overview.pool} />}
      </div>
      {overview ? <div className="ph-row">{acts}</div> : <div className="ph-bar">
        <nav className="ph-tabs" aria-label="Player pages">{main.map(t => <Link key={t.seg} href={href(t.seg)} aria-current={t.seg === activeSeg ? 'page' : undefined} onClick={() => setOpen(false)}>{t.label}</Link>)}</nav>
        <button ref={more} type="button" className={`ph-more${here ? ' on' : ''}`} aria-expanded={open} aria-controls="ph-menu" onClick={() => setOpen(!open)}>{here ? here.label : 'More'} {open ? '▴' : '▾'}</button>
        {acts}
      </div>}
      {open && <div className="ph-menu" id="ph-menu">
        {[...new Set(rest.map(t => t.group))].map(g => <nav key={g} aria-label={g}><h2>{g}</h2>{rest.filter(t => t.group === g).map(t => <Link key={t.seg || 'dashboard'} className="t" href={href(t.seg)} aria-current={t.seg === activeSeg ? 'page' : undefined} onClick={() => setOpen(false)}>{t.label}</Link>)}</nav>)}
        {acts}
      </div>}
    </header>
  )
}
