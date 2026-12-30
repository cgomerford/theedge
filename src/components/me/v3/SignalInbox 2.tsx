'use client'
// src/components/me/v3/SignalInbox.tsx
//
// Unified Signal Triage Inbox (My x9Lab v3, Section 2). One list replaces "Things you should notice" +
// "Since you were last here". Tabs: Unread · Watch rules fired · Transactions & wire · Archived.
//
// Each signal card renders from its SignalEvidencePacket(s) (src/lib/me-workspace/evidence.ts):
//   Scout brief → one-sentence takeaway, directional readout, reliability line, "Show math" JSON
//   Pro dense   → per-metric readout table: raw vs regressed delta, n, M, R(n), z, D², TVD ("—" = not computed)
// Clicking a card's header selects it in the workspace store (cross-filter): the card is highlighted,
// cards about other players dim, the canvas shows it, and the slicer bar shows "Filtered by … ×".
// Unread/archived state is per browser (localStorage) until a server table exists.

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useWorkspace } from '@/store/workspaceStore'
import { packetJson, type SignalEvidencePacket, type Severity } from '@/lib/me-workspace/evidence'
import { inTab, type InboxItem, type InboxSignal } from '@/lib/me-workspace/inbox'
import { plural } from '@/lib/formatters'
import { useArchived, useSeen } from '../v2/seen'
import { C, SANS, dateShort } from '../ui'

type Tab = 'unread' | 'rules' | 'wire' | 'archived'
const TABS: { id: Tab; label: string; short?: string }[] = [
  { id: 'unread', label: 'Unread' },
  { id: 'rules', label: 'Watch rules fired', short: 'Rules fired' },
  { id: 'wire', label: 'Transactions & wire', short: 'Wire' },
  { id: 'archived', label: 'Archived' },
]
const SEV: Record<Severity, { label: string; fg: string; meter: string }> = {
  critical: { label: 'Critical', fg: C.badText, meter: C.bad },
  analytical: { label: 'Analytical', fg: C.blueText, meter: C.blue },
  routine: { label: 'Routine', fg: C.body, meter: C.stone },
}
const FAMILY: Record<InboxSignal['family'], string> = {
  pitch_shape: 'Pitch shape',
  velocity: 'Velocity',
  contact_gap: 'Results vs contact',
  watch_rule: 'Watch rule',
}
const NUMS = { fontVariantNumeric: 'tabular-nums' as const }
const MINUS = '−'
const f = (v: number | null, d: number) => (v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : v < 0 ? MINUS : ''}${Math.abs(v).toFixed(d)}`)
const plain = (v: number | null, d: number) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d))

const CSS = `
.ib{display:grid;gap:12px;min-width:0}
.ib-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap}
.ib-head h2{margin:0;font:800 18px/1.2 ${SANS};letter-spacing:-.015em;color:${C.ink}}
.ib-tabs{display:flex;gap:4px 16px;border-bottom:1px solid ${C.line};overflow-x:auto;scrollbar-width:none;scroll-snap-type:x proximity}
.ib-tabs::-webkit-scrollbar{display:none}
.ib-tab{min-height:44px;padding:0 2px;margin-bottom:-1px;border:0;border-bottom:2px solid transparent;background:none;color:${C.mute};font:700 13px/1 ${SANS};white-space:nowrap;cursor:pointer;scroll-snap-align:start;touch-action:manipulation}
.ib-tab:hover{color:${C.ink}}
.ib-tab[aria-selected="true"]{border-bottom-color:${C.orange};color:${C.ink};font-weight:800}
.ib-tab b{font-weight:700;color:${C.mute};margin-left:4px}
.ib-tools{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font:500 12px/1.4 ${SANS};color:${C.mute}}
.ib-link{min-height:44px;padding:0 4px;border:0;background:none;color:${C.orangeText};font:800 12px/1 ${SANS};cursor:pointer;touch-action:manipulation}
.ib-list{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.sc{position:relative;background:${C.card};border:1px solid ${C.line};border-radius:6px;transition:opacity 160ms cubic-bezier(.23,1,.32,1),border-color 160ms;min-width:0}
.sc[data-selected="true"]{border-color:${C.orange};box-shadow:0 0 0 1px ${C.orange}}
.sc[data-dim="true"]{opacity:.55}
.sc-hit{display:grid;gap:4px;width:100%;padding:12px 16px 8px;border:0;background:none;text-align:left;color:inherit;font-family:${SANS};cursor:pointer;touch-action:manipulation;border-radius:6px 6px 0 0}
.sc-hit:hover .sc-title{color:${C.orangeText}}
.sc-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font:700 10px/1.3 ${SANS};letter-spacing:.08em;text-transform:uppercase;color:${C.mute}}
.sc-sev{font-weight:800}
.sc-unread{width:8px;height:8px;border-radius:4px;background:${C.orange};flex:none}
.sc-title{font:800 15px/1.3 ${SANS};color:${C.ink};overflow-wrap:anywhere}
.sc-take{margin:0;font:400 14px/1.5 ${SANS};color:${C.body};text-wrap:pretty}
.sc-read{font:700 13px/1.4 ${SANS};color:${C.ink};overflow-wrap:anywhere}
.sc-badge{justify-self:start;font:800 11px/1 ${SANS};color:${C.blueText};background:${C.blueTint};border-radius:4px;padding:4px 6px}
.sc-body{display:grid;gap:8px;padding:0 16px 12px}
.sc-rel{display:grid;grid-template-columns:minmax(0,1fr) 72px;align-items:center;gap:8px;font:600 12px/1.3 ${SANS};color:${C.body}}
.sc-meter{height:4px;border-radius:2px;background:${C.soft};overflow:hidden}
.sc-actions{display:flex;align-items:center;gap:4px 12px;flex-wrap:wrap;border-top:1px solid ${C.line};padding-top:4px}
.sc-act{min-height:44px;display:inline-flex;align-items:center;padding:0 4px;border:0;background:none;color:${C.body};font:800 12px/1 ${SANS};text-decoration:none;cursor:pointer;touch-action:manipulation}
.sc-act:hover{color:${C.ink}}
.sc details{font-family:${SANS}}
.sc summary{min-height:44px;display:inline-flex;align-items:center;cursor:pointer;font:800 12px/1 ${SANS};color:${C.orangeText};list-style:none;touch-action:manipulation}
.sc summary::-webkit-details-marker{display:none}
.sc summary::before{content:'+';display:inline-block;width:14px;font-weight:800}
.sc details[open] summary::before{content:'\\2212'}
.sc pre{margin:0 0 8px;padding:12px;max-height:280px;overflow:auto;background:${C.sand};border:1px solid ${C.line};border-radius:6px;font:500 12px/1.5 ${SANS};color:${C.ink};white-space:pre-wrap;word-break:break-word;overscroll-behavior:contain}
.sc-tbl-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}
.sc-tbl{width:100%;border-collapse:collapse;font:500 12px/1.3 ${SANS};font-variant-numeric:tabular-nums;color:${C.ink}}
.sc-tbl th{font:700 10px/1.2 ${SANS};letter-spacing:.06em;text-transform:uppercase;color:${C.mute};text-align:right;padding:4px 6px;border-bottom:1px solid ${C.line};white-space:nowrap}
.sc-tbl td{text-align:right;padding:4px 6px;border-bottom:1px solid ${C.soft};white-space:nowrap}
.sc-tbl :is(th,td):first-child{text-align:left;position:sticky;left:0;background:${C.card}}
.sc-stale{font:800 10px/1 ${SANS};letter-spacing:.06em;text-transform:uppercase;color:${C.body};background:${C.sand};border:1px dashed ${C.lineStrong};border-radius:4px;padding:4px 6px}
.sc :is(button,a,summary):focus-visible,.ib :is(button):focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
@media (max-width:767px){.sc-fam{display:none}.ib-long{display:none}.sc-hit{padding:12px 12px 8px}.sc-body{padding:0 12px 12px}.sc-take{font-size:15px}}
.ib-short{display:none}
@media (max-width:767px){.ib-short{display:inline}}
@media (prefers-reduced-motion:reduce){.sc{transition:none}}
`

function Reliability({ packets }: { packets: SignalEvidencePacket[] }) {
  if (!packets.length) return null
  const lead = packets.reduce((a, b) => (b.R > a.R ? b : a))
  const lo = Math.min(...packets.map(p => p.R))
  const weight = packets.length > 1 && lo !== lead.R ? `${Math.round(lo * 100)}–${Math.round(lead.R * 100)}%` : `${Math.round(lead.R * 100)}%`
  return (
    <div className="sc-rel" style={NUMS}>
      <span>
        {plural(lead.n, lead.metric.nUnit === 'pitches' ? 'pitch' : lead.metric.nUnit, lead.metric.nUnit === 'pitches' ? 'pitches' : lead.metric.nUnit)} · {weight} signal weight
        {lead.metric.mSource === 'provisional' ? ' · provisional M' : ''}
      </span>
      <span className="sc-meter" aria-hidden>
        <span style={{ display: 'block', height: '100%', width: `${Math.round(lead.R * 100)}%`, background: SEV[lead.severity].meter }} />
      </span>
    </div>
  )
}

function ProTable({ packets }: { packets: SignalEvidencePacket[] }) {
  return (
    <div className="sc-tbl-wrap" role="region" aria-label="Evidence readout" tabIndex={0}>
      <table className="sc-tbl">
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col">Obs</th>
            <th scope="col">Prior</th>
            <th scope="col">Raw Δ</th>
            <th scope="col">Reg Δ</th>
            <th scope="col">n</th>
            <th scope="col">M</th>
            <th scope="col">R(n)</th>
            <th scope="col">z</th>
            <th scope="col">D²</th>
            <th scope="col">TVD</th>
          </tr>
        </thead>
        <tbody>
          {packets.map(p => (
            <tr key={p.id}>
              <th scope="row" style={{ textAlign: 'left', color: C.ink, fontSize: 12, letterSpacing: 0, textTransform: 'none' }}>
                {p.pitchType ? `${p.pitchType} ` : ''}
                {p.metric.short}
              </th>
              <td>{plain(p.observed, p.metric.digits)}</td>
              <td>{plain(p.prior, p.metric.digits)}</td>
              <td style={{ fontWeight: 800 }}>{f(p.rawDelta, p.metric.digits)}</td>
              <td>{f(p.regressedDelta, p.metric.digits)}</td>
              <td>{p.n}</td>
              <td>{p.M}{p.metric.mSource === 'provisional' ? '*' : ''}</td>
              <td>{p.R.toFixed(2)}</td>
              <td>{plain(p.stats.z, 2)}</td>
              <td>{plain(p.stats.d2, 2)}</td>
              <td>{plain(p.stats.tvd, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Card({
  item,
  unread,
  selected,
  dim,
  dense,
  onSelect,
  onArchive,
  archived,
}: {
  item: InboxItem
  unread: boolean
  selected: boolean
  dim: boolean
  dense: boolean
  onSelect: () => void
  onArchive: () => void
  archived: boolean
}) {
  const sig = item.kind === 'signal' ? item : null
  const sev = sig ? SEV[sig.severity] : null
  const date = item.kind === 'signal' ? item.outingDate ?? item.date : item.date
  return (
    <li className="sc" data-selected={selected} data-dim={dim}>
      <button type="button" className="sc-hit" aria-pressed={selected} onClick={onSelect}>
        <span className="sc-meta">
          {unread && <span className="sc-unread" aria-label="Unread" />}
          {sev && <span className="sc-sev" style={{ color: sev.fg }}>{sev.label}</span>}
          <span className={sig?.incident ? 'sc-fam' : undefined}>{item.kind === 'signal' ? FAMILY[item.family] : item.tag}</span>
          {sig?.incident && <span>Outing incident</span>}
          {sig?.fromRule && sig.family !== 'watch_rule' && <span>Watch rule</span>}
          {date && <span style={NUMS}>{dateShort(date)}</span>}
          {item.stale && <span className="sc-stale">Stale · auto-archived</span>}
        </span>
        <span className="sc-title">{item.title}</span>
        {sig && !dense && <span className="sc-take">{sig.takeaway}</span>}
        {item.kind === 'wire' && <span className="sc-take">{item.detail}</span>}
        {sig?.readout && <span className="sc-read" style={NUMS}>{sig.readout}</span>}
        {sig?.badge && <span className="sc-badge">{sig.badge}</span>}
      </button>
      <div className="sc-body">
        {sig && (dense && sig.packets.length ? <ProTable packets={sig.packets} /> : <Reliability packets={sig.packets} />)}
        <div className="sc-actions">
          {sig && (
            <details>
              <summary>{sig.packets.length ? 'Show math' : 'Supporting data'}</summary>
              <pre>{sig.packets.length ? JSON.stringify(sig.packets.map(packetJson), null, 2) : sig.noMath ?? 'No numbers stored for this signal.'}</pre>
            </details>
          )}
          {item.href && (
            <Link href={item.href} className="sc-act">
              Open
            </Link>
          )}
          <button type="button" className="sc-act" onClick={onArchive}>
            {archived ? 'Restore' : 'Archive'}
          </button>
        </div>
      </div>
    </li>
  )
}

export default function SignalInbox({ items, hiddenFormSwings, preview }: { items: InboxItem[]; hiddenFormSwings: number; preview: boolean }) {
  const [tab, setTab] = useState<Tab>('unread')
  const [includeRead, setIncludeRead] = useState(false)
  const [notice, setNotice] = useState<{ text: string; undo: () => void } | null>(null)
  // Read during this visit: stays in Unread until the tab changes, so a selected card does not vanish.
  const [kept, setKept] = useState<Set<string>>(() => new Set())
  const { seen, markSeen } = useSeen()
  const { archived, setArchived } = useArchived()
  const explain = useWorkspace(s => s.explainMode)
  const sel = useWorkspace(s => s.activeSelection)
  const setSel = useWorkspace(s => s.setActiveSelection)

  const state = useMemo(() => ({ seen: new Set(seen ?? []), archived: new Set(archived ?? []) }), [seen, archived])
  const ready = seen != null && archived != null
  const count = (t: Tab) => (ready ? items.filter(i => inTab(i, t, state)).length : 0)
  const shown = !ready
    ? []
    : items.filter(i =>
        tab === 'unread' && (includeRead || kept.has(i.id)) ? !state.archived.has(i.id) && !i.stale && (includeRead || kept.has(i.id) || !state.seen.has(i.id)) : inTab(i, tab, state)
      )

  // After a reload the URL has the selection but not its display name: fill it from the matching card.
  useEffect(() => {
    if (!sel || sel.label || !sel.signalId) return
    const hit = items.find(i => i.id === sel.signalId)
    if (hit) setSel({ ...sel, label: `${hit.entity.name}${hit.kind === 'signal' && hit.outingDate ? ` · ${dateShort(hit.outingDate)}` : ''}` })
  }, [sel, items, setSel])

  const select = (i: InboxItem) => {
    setKept(k => new Set(k).add(i.id))
    markSeen([i.id])
    if (sel?.signalId === i.id) return setSel(null)
    setSel({
      entityType: i.entity.type,
      entityId: i.entity.id,
      signalId: i.id,
      pitchType: i.kind === 'signal' ? i.pitchType : null,
      outingDate: i.kind === 'signal' ? i.outingDate : null,
      label: `${i.entity.name}${i.kind === 'signal' && i.outingDate ? ` · ${dateShort(i.outingDate)}` : ''}`,
    })
  }
  const archive = (i: InboxItem) => {
    const on = !(state.archived.has(i.id) || false)
    setArchived([i.id], on)
    setNotice({ text: on ? `Archived “${i.title}”.` : `Restored “${i.title}”.`, undo: () => setArchived([i.id], !on) })
  }

  return (
    <section className="x2-panel ib" aria-labelledby="ib-title">
      <style>{CSS}</style>
      <div className="ib-head">
        <h2 id="ib-title">Signal inbox</h2>
        <span style={{ fontSize: 12, color: C.mute, ...NUMS }}>
          {preview ? 'Preview data · ' : ''}
          {plural(items.length, 'item')} · newest and most reliable first
        </span>
      </div>
      <div className="ib-tabs" role="tablist" aria-label="Inbox views">
        {TABS.map(t => (
          <button key={t.id} type="button" role="tab" id={`ib-tab-${t.id}`} aria-selected={tab === t.id} aria-controls="ib-panel" className="ib-tab" onClick={() => { setTab(t.id); setKept(new Set()) }}>
            {t.short ? (
              <>
                <span className="ib-long">{t.label}</span>
                <span className="ib-short">{t.short}</span>
              </>
            ) : (
              t.label
            )}
            <b style={NUMS}>{count(t.id)}</b>
          </button>
        ))}
      </div>
      <div className="ib-tools">
        <span>
          {tab === 'unread' && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, cursor: 'pointer' }}>
              <input type="checkbox" checked={includeRead} onChange={e => setIncludeRead(e.target.checked)} style={{ width: 18, height: 18, accentColor: C.orange }} />
              Include read
            </label>
          )}
          {tab === 'archived' && 'Offseason: in-season signals older than 21 days archive themselves.'}
        </span>
        {tab === 'unread' && count('unread') > 0 && (
          <button type="button" className="ib-link" onClick={() => markSeen(items.filter(i => inTab(i, 'unread', state)).map(i => i.id))}>
            Mark all read
          </button>
        )}
      </div>
      <div id="ib-panel" role="tabpanel" aria-labelledby={`ib-tab-${tab}`}>
        {!ready ? (
          <p style={{ margin: 0, fontSize: 13, color: C.mute }}>Loading…</p>
        ) : shown.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: C.body, lineHeight: 1.5 }}>
            {tab === 'unread'
              ? 'You’re caught up. Tick “Include read” to see recent signals again.'
              : tab === 'rules'
                ? 'No watch rule has fired. Create rules from the Watchlist rules panel.'
                : tab === 'wire'
                  ? 'No transactions for your follows in this window.'
                  : 'Nothing archived.'}
          </p>
        ) : (
          <ul className="ib-list">
            {shown.map(i => (
              <Card
                key={i.id}
                item={i}
                unread={!state.seen.has(i.id)}
                selected={sel?.signalId === i.id}
                dim={sel != null && sel.entityId !== i.entity.id}
                dense={explain === 'pro'}
                onSelect={() => select(i)}
                onArchive={() => archive(i)}
                archived={state.archived.has(i.id)}
              />
            ))}
          </ul>
        )}
      </div>
      {hiddenFormSwings > 0 && (
        <p style={{ margin: 0, fontSize: 12, color: C.mute, lineHeight: 1.45 }}>
          {plural(hiddenFormSwings, 'form swing')} on results stats (OPS, AVG, SLG, ERA over about 15 games) not shown: too noisy at that sample to flag on their own.
        </p>
      )}
      <p style={{ margin: 0, fontSize: 12, color: C.mute, lineHeight: 1.45 }}>
        Signal weight = n / (n + M). * M is provisional until our reliability study replaces it. Unread and archived are saved in this browser.
      </p>
      <div aria-live="polite" style={{ minHeight: notice ? undefined : 0 }}>
        {notice && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 13, color: C.ink, background: C.sand, border: `1px solid ${C.line}`, borderRadius: 6, padding: '0 12px' }}>
            <span>{notice.text}</span>
            <button
              type="button"
              className="ib-link"
              onClick={() => {
                notice.undo()
                setNotice(null)
              }}
            >
              Undo
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
