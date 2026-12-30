// src/components/pitch-shape/dash/storyKit.tsx
//
// Pitch Shape Lab dashboard (v4): the small pieces the Leaders view and the pitcher story share. Server-safe (no hooks, no client code): plain HTML and hand-built SVG, colours from C
// only, Red Hat via the page's font rules. Every figure is drawn from numbers the caller passes in; nothing is fetched or estimated here.
import Link from 'next/link'
import { C } from '@/components/team/ui'
import XMark from '@/components/XMark'
import { Headshot, TeamBadge } from '@/components/front-office/pitching/Avatar'
import { teamOf } from '@/lib/milb-shape/teams'
import type { Evidence } from './leadersData'

/** a section opener in scout vocabulary: small orange kicker, the title, and the one question the section answers */
export function StoryHead({ kicker, title, q, id }: { kicker: string; title: string; q?: string; id?: string }) {
  return (
    <header className="st-head" id={id}>
      <span className="st-kick">{kicker}</span>
      <h2><XMark size="0.9em" />{title}</h2>
      {q && <p className="st-q">{q}</p>}
    </header>
  )
}

/** headshot, name, club badge and a sample line */
export function Face({ id, name, team, sub, size = 32 }: { id: number; name: string; team: string; sub?: string; size?: number }) {
  const t = teamOf('mlb', team)
  return (
    <span className="st-face">
      <Headshot id={id} size={size} />
      <span><b>{name}</b><small>{t ? <TeamBadge id={t.id} size={14} disc={false} /> : null}{team}{sub ? ` · ${sub}` : ''}</small></span>
    </span>
  )
}

/** the "Show math" expander: prints the evidence packet a sentence was built from (CLAUDE.md §10.5) */
export function ShowMath({ ev, label = 'Show math' }: { ev: Evidence; label?: string }) {
  return (
    <details className="psd-math st-math">
      <summary>{label}</summary>
      <div className="st-mathbody">
        <p><b>Formula.</b> {ev.formula}</p>
        {ev.constants.length > 0 && <dl>{ev.constants.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        {ev.steps.length > 0 && <ol>{ev.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
        <p><b>Compared with.</b> {ev.baseline}</p>
        {ev.table && ev.table.rows.length > 0 && (
          <div className="psd-scroll"><table className="psd-table st-mtable">
            <thead><tr>{ev.table.head.map(h => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{ev.table.rows.map((r, i) => <tr key={i} className={ev.table?.thin?.[i] ? 'thin' : ''}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
          </table></div>
        )}
        <p className="st-src"><b>Sources.</b> {ev.sources.join(' · ')}</p>
      </div>
    </details>
  )
}

/** a padded domain for a set of numbers, rounded out to a tidy step */
export function domainOf(vals: number[], step: number, floor?: number): [number, number] {
  if (!vals.length) return [0, step]
  let lo = Math.floor(Math.min(...vals) / step) * step, hi = Math.ceil(Math.max(...vals) / step) * step
  if (hi - lo < step) hi = lo + step
  if (floor != null) lo = Math.max(floor, lo)
  return [lo, hi]
}
const at = (v: number, [lo, hi]: [number, number]) => `${Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100))}%`

/**
 * One dumbbell on a shared axis: the hollow stone dot is what league pitches of his shape produced, the solid dot is his own figure, orange when it is better for the pitcher and
 * blue when worse. Thin samples draw his dot in grey. Decorative only: the numbers are always printed beside it.
 */
export function Dumb({ own, shape, dom, better, thin = false, big = false }: { own: number; shape: number; dom: [number, number]; better: boolean; thin?: boolean; big?: boolean }) {
  const a = Math.min(own, shape), b = Math.max(own, shape)
  return (
    <span className={`st-db${big ? ' big' : ''}`} aria-hidden>
      <span className="track" />
      <span className="link" style={{ left: at(a, dom), width: `calc(${at(b, dom)} - ${at(a, dom)})` }} />
      <span className="shape" style={{ left: at(shape, dom) }} />
      <span className="own" style={{ left: at(own, dom), background: thin ? C.faint : better ? C.orange : C.blue }} />
    </span>
  )
}

/** tick labels for a dumbbell column: low, middle and high of the shared domain */
export function DumbAxis({ dom, fmt }: { dom: [number, number]; fmt: (v: number) => string }) {
  return (
    <span className="st-axis" aria-hidden>
      <span style={{ left: '0%' }}>{fmt(dom[0])}</span>
      <span style={{ left: '50%' }}>{fmt((dom[0] + dom[1]) / 2)}</span>
      <span style={{ left: '100%' }}>{fmt(dom[1])}</span>
    </span>
  )
}

/** a diverging bar from a baseline (the league, or 0) to a figure: orange when better for the pitcher, blue when worse */
export function DivBar({ v, base, half, thin = false, better }: { v: number; base: number; half: number; thin?: boolean; better?: boolean }) {
  const d = v - base, w = Math.min(50, (Math.abs(d) / (half || 1)) * 50), good = better ?? d >= 0
  return (
    <span className="st-div" aria-hidden>
      <span className="mid" />
      <span className="fill" style={{ left: d >= 0 ? '50%' : `${50 - w}%`, width: `${w}%`, background: thin ? C.lineStrong : good ? C.orange : C.blue, borderRadius: d >= 0 ? '0 4px 4px 0' : '4px 0 0 4px' }} />
    </span>
  )
}

/**
 * A strip of every pitcher's figure (small stone dots) with his own (orange, ringed): where he sits in the group, read at a glance. The figures are listed under it as text.
 */
export function Strip({ values, mine, label, fmt }: { values: number[]; mine: number; label: string; fmt: (v: number) => string }) {
  if (!values.length) return null
  const lo = Math.min(...values, mine), hi = Math.max(...values, mine), span = hi - lo || 1
  const x = (v: number) => 8 + ((v - lo) / span) * 284
  return (
    <svg className="st-strip" viewBox="0 0 300 34" role="img" aria-label={`${label}: his ${fmt(mine)}, the group from ${fmt(lo)} to ${fmt(hi)}`}>
      <line x1={8} x2={292} y1={14} y2={14} stroke={C.line} strokeWidth={2} />
      {values.map((v, i) => <circle key={i} cx={x(v)} cy={14} r={3} fill={C.stone} opacity={0.55} />)}
      <circle cx={x(mine)} cy={14} r={6.5} fill={C.orange} stroke={C.card} strokeWidth={2} />
      <text x={8} y={32} fontSize={10} fill={C.mute}>{fmt(lo)}</text>
      <text x={292} y={32} fontSize={10} fill={C.mute} textAnchor="end">{fmt(hi)}</text>
    </svg>
  )
}

/**
 * A small line chart of one figure by month (one axis, one unit). An optional second series (dashed stone) is the league at the same month's shape. Months under the sample
 * minimum are hollow and grey. First and last points carry their figure; every point is in the table in Show math.
 */
export function MonthLine({ months, his, base, label, fmt, months0 }: {
  months: number[]; his: (number | null)[]; base?: (number | null)[]; label: string; fmt: (v: number) => string; months0: string[]
}) {
  const W = 280, H = 120, L = 8, R = 8, T = 18, B = 22
  const vals = [...his, ...(base ?? [])].filter((v): v is number => v != null)
  if (vals.length === 0) return <p className="psd-note">No months with enough of a sample yet. Nothing is estimated in its place.</p>
  let lo = Math.min(...vals), hi = Math.max(...vals)
  const pad = (hi - lo) * 0.2 || Math.abs(hi) * 0.05 || 1
  lo -= pad; hi += pad
  const x = (i: number) => (months.length === 1 ? W / 2 : L + (i * (W - L - R)) / (months.length - 1))
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B)
  const path = (s: (number | null)[]) => s.map((v, i) => (v == null ? null : `${x(i)},${y(v)}`)).filter(Boolean).join(' ')
  const idx = his.map((v, i) => (v == null ? -1 : i)).filter(i => i >= 0)
  const first = idx[0], last = idx[idx.length - 1]
  return (
    <svg className="st-month" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label} by month: ${months.map((m, i) => `${months0[m]} ${his[i] == null ? 'no figure' : fmt(his[i] as number)}`).join(', ')}`}>
      {base && <polyline points={path(base)} fill="none" stroke={C.stone} strokeWidth={2} strokeDasharray="4 4" />}
      <polyline points={path(his)} fill="none" stroke={C.orange} strokeWidth={2} />
      {his.map((v, i) => v == null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={4.5} fill={C.orange} stroke={C.card} strokeWidth={2} />)}
      {first != null && <text x={x(first)} y={y(his[first] as number) - 9} fontSize={11} fontWeight={800} fill={C.ink} textAnchor={first === last ? 'middle' : 'start'}>{fmt(his[first] as number)}</text>}
      {last != null && last !== first && <text x={x(last)} y={y(his[last] as number) - 9} fontSize={11} fontWeight={800} fill={C.ink} textAnchor="end">{fmt(his[last] as number)}</text>}
      {months.map((m, i) => <text key={m} x={x(i)} y={H - 6} fontSize={10} fill={C.mute} textAnchor={months.length === 1 ? 'middle' : i === 0 ? 'start' : i === months.length - 1 ? 'end' : 'middle'}>{months0[m]}</text>)}
    </svg>
  )
}

/** a link styled as one full-width row (≥ 48px), used by every ranked list */
export function RowLink({ href, label, children, thin = false }: { href: string; label: string; children: React.ReactNode; thin?: boolean }) {
  return <Link href={href} className={`st-row${thin ? ' thin' : ''}`} aria-label={label}>{children}</Link>
}
