'use client'
// src/components/me/v3/NerveCenter.tsx
//
// Section 1 of the My x9Lab Nerve Center (/me?v=3): the tightened header (desk kicker, title,
// account actions, the existing Ask Statcast bar and "Where you were last" chips), the sticky slicer
// bar, the seasonal KPI strip, and the seasonal "On the schedule" card for the right rail.
//
// The seasonal mode comes from the workspace store: the MLB calendar picks it, and dev/admin can
// override it with the preview switcher (which also swaps in labelled fixture data).
// Everything here is display only: numbers arrive pre-formatted in boot.modes (src/lib/me-workspace/live.ts).

import Link from 'next/link'
import { useWorkspace } from '@/store/workspaceStore'
import { daysUntil } from '@/lib/me-workspace/season-mode'
import { MODE_LABEL, SEASONAL_MODES, type KpiCard, type ModeContent, type WorkspaceBoot } from '@/lib/me-workspace/types'
import { plural } from '@/lib/formatters'
import { QuickAskBar } from '../v2/MeCommandWidgets'
import WhereYouLeftOff from '../v2/WhereYouLeftOff'
import type { JumpBackItem } from '@/lib/mlb-hub/types'
import SlicerBar from './SlicerBar'
import { C, SANS, dateShort } from '../ui'

const NUMS = { fontVariantNumeric: 'tabular-nums' as const }
const TONE = { orange: C.orange, stone: C.stone, blue: C.blue }

const CSS = `
.nc-head{display:grid;gap:16px}
.nc-title-row{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}
.nc-kicker{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font:800 11px/1.2 ${SANS};letter-spacing:.12em;text-transform:uppercase;color:${C.orangeText}}
.nc-h1{margin:4px 0 0;font:800 clamp(24px,3vw,32px)/1.1 ${SANS};letter-spacing:-.02em;color:${C.ink};text-wrap:balance}
.nc-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.nc-act{min-height:40px;padding:0 12px;border-radius:6px;border:1px solid ${C.lineStrong};background:${C.card};color:${C.ink};text-decoration:none;font:800 13px/1 ${SANS};display:inline-flex;align-items:center;gap:8px;touch-action:manipulation}
.nc-act:hover{border-color:${C.mute}}
.nc-act-primary{background:${C.orange};border-color:${C.orange};color:#fff}
.nc-act-primary:hover{border-color:${C.orangeText};background:${C.orangeText}}
.nc-act:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.nc-tools{display:grid;gap:12px;background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:12px 16px}
.nc-tools-rule{height:1px;background:${C.line}}
.nc-mode{display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center;padding:4px;border:1px dashed ${C.lineStrong};border-radius:6px}
.nc-mode span{font:800 10px/1 ${SANS};letter-spacing:.08em;text-transform:uppercase;color:${C.mute};padding:0 4px}
.nc-mode button{min-height:32px;padding:0 10px;border:0;border-radius:4px;background:transparent;color:${C.body};font:700 12px/1 ${SANS};cursor:pointer;touch-action:manipulation}
.nc-mode button:hover{color:${C.ink}}
.nc-mode button[aria-pressed="true"]{background:${C.sand};color:${C.ink};font-weight:800}
.nc-mode button:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.nc-kpis{display:grid;grid-template-columns:repeat(var(--n,4),minmax(0,1fr));gap:12px}
.nc-kpi{position:relative;display:flex;flex-direction:column;gap:8px;min-width:0;background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px;color:${C.ink};text-decoration:none}
a.nc-kpi:hover{border-color:${C.lineStrong}}
a.nc-kpi:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.nc-kpi-label{font:800 10px/1.2 ${SANS};letter-spacing:.1em;text-transform:uppercase;color:${C.mute}}
.nc-kpi-value{font:800 26px/1.1 ${SANS};letter-spacing:-.01em;overflow-wrap:anywhere}
.nc-kpi-brief{margin:0;font:400 13px/1.45 ${SANS};color:${C.body};text-wrap:pretty}
.nc-kpi-method{margin:0;font:500 12px/1.4 ${SANS};color:${C.mute};text-wrap:pretty}
.nc-bar-track{height:4px;border-radius:2px;background:${C.soft};overflow:hidden}
.nc-preview{align-self:flex-start;font:800 10px/1 ${SANS};letter-spacing:.06em;text-transform:uppercase;color:${C.body};background:${C.sand};border:1px dashed ${C.lineStrong};border-radius:4px;padding:4px 6px}
.nc-dense .nc-kpi{padding:12px;gap:4px}
.nc-dense .nc-kpi-value{font-size:22px}
@media (max-width:1100px){.nc-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:767px){
  .nc-kpis{gap:8px}
  .nc-kpi{padding:12px}
  .nc-kpi-value{font-size:20px}
  .nc-act{min-height:44px}
  .nc-tools{padding:12px}
}
@media (max-width:767px){.nc-acct{display:none}}
`

function useModeContent(modes: WorkspaceBoot['modes']): { content: ModeContent | null; mode: keyof typeof MODE_LABEL } {
  const mode = useWorkspace(s => s.seasonalMode)
  const detected = useWorkspace(s => s.detectedMode)
  return modes[mode] ? { content: modes[mode]!, mode } : { content: modes[detected] ?? null, mode: detected }
}

function ModeSwitcher({ boot }: { boot: WorkspaceBoot }) {
  const allowed = useWorkspace(s => s.previewAllowed)
  const mode = useWorkspace(s => s.seasonalMode)
  const set = useWorkspace(s => s.setSeasonalMode)
  if (!allowed) {
    // Real data on screen: an admin can open fixture preview, which reloads the page with ?preview=.
    return boot.previewAllowed ? (
      <a href={`/me?v=3&preview=${boot.detectedMode}`} className="nc-act">
        Preview modes
      </a>
    ) : null
  }
  return (
    <div className="nc-mode" role="group" aria-label="Preview desk mode (admin only)">
      <span>Preview</span>
      {SEASONAL_MODES.map(m => (
        <button key={m} type="button" aria-pressed={mode === m} onClick={() => set(m)}>
          {MODE_LABEL[m].replace(' desk', '')}
        </button>
      ))}
    </div>
  )
}

function Kpi({ k, dense, preview }: { k: KpiCard; dense: boolean; preview: boolean }) {
  const body = (
    <>
      <span className="nc-kpi-label">{k.label}</span>
      <span className="nc-kpi-value" style={NUMS}>{k.value}</span>
      {k.bar && (
        <span className="nc-bar-track" aria-hidden>
          <span style={{ display: 'block', width: `${Math.max(0, Math.min(100, k.bar.pct))}%`, height: '100%', background: TONE[k.bar.tone] }} />
        </span>
      )}
      {dense ? <p className="nc-kpi-method" style={NUMS}>{k.method}</p> : <p className="nc-kpi-brief">{k.brief}</p>}
      {preview && <span className="nc-preview">Preview data</span>}
    </>
  )
  return k.href ? (
    <Link href={k.href} className="nc-kpi">
      {body}
    </Link>
  ) : (
    <div className="nc-kpi">{body}</div>
  )
}

export function NerveCenterTop({
  boot,
  isPro,
  name,
  initials,
  pickHref,
  jumpBack,
}: {
  boot: WorkspaceBoot
  isPro: boolean
  name: string
  initials: string
  pickHref: string | null
  jumpBack: JumpBackItem[]
}) {
  const explain = useWorkspace(s => s.explainMode)
  const { content, mode } = useModeContent(boot.modes)
  const kpis = content?.kpis ?? []
  return (
    <>
      <style>{CSS}</style>
      <header className="nc-head">
        <div className="nc-title-row">
          <div>
            <div className="nc-kicker">
              <span>My x9Lab · {MODE_LABEL[mode]}</span>
              <span style={{ color: C.mute, fontWeight: 700, ...NUMS }}>{dateShort(boot.today)}</span>
            </div>
            <h1 className="nc-h1">Your teams, players &amp; signals</h1>
          </div>
          <div className="nc-actions">
            <ModeSwitcher boot={boot} />
            {!isPro && (
              <Link href="/pricing" className="nc-act nc-act-primary">
                Upgrade to Pro
              </Link>
            )}
            {pickHref && (
              <Link href={pickHref} className="nc-act">
                Manage follows
              </Link>
            )}
            <Link href="/me/settings" className="nc-act nc-acct" aria-label={`Account settings for ${name}`}>
              <span aria-hidden style={{ width: 24, height: 24, borderRadius: 4, background: C.sand, fontSize: 11, display: 'grid', placeItems: 'center' }}>{initials}</span>
              <span style={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
            </Link>
          </div>
        </div>
        <div className="nc-tools">
          <QuickAskBar bare />
          {jumpBack.length > 0 && <div className="nc-tools-rule" aria-hidden />}
          <WhereYouLeftOff serverItems={jumpBack} variant="bar" bare />
        </div>
      </header>

      <SlicerBar clubs={boot.clubs} />

      {kpis.length > 0 && (
        <section
          className={`nc-kpis${explain === 'pro' ? ' nc-dense' : ''}`}
          aria-label={`${MODE_LABEL[mode]} key numbers`}
          style={{ ['--n' as string]: String(kpis.length) }}
        >
          {kpis.map(k => (
            <Kpi key={k.id} k={k} dense={explain === 'pro'} preview={boot.preview} />
          ))}
        </section>
      )}
    </>
  )
}

/** Right-rail schedule card: games in season, deadline countdown in July, key dates in the offseason. */
export function SeasonalSchedule({ boot }: { boot: WorkspaceBoot }) {
  const { content } = useModeContent(boot.modes)
  if (!content) return null
  const s = content.schedule
  return (
    <section className="x2-panel" aria-labelledby="nc-sched-title">
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <h2 id="nc-sched-title" style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: '-0.015em', color: C.ink }}>{s.title}</h2>
        <span style={{ fontSize: 12, color: C.mute }}>{s.sub}</span>
      </div>
      <>
          {s.items.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: C.body, lineHeight: 1.5 }}>{s.emptyNote}</p>
          ) : (
            <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {[...s.items]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map(it => {
                  const d = daysUntil(boot.today, it.date)
                  const [dd, mm] = dateShort(it.date).split(' ')
                  const when = d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d > 1 ? `In ${plural(d, 'day')}` : `${plural(-d, 'day')} ago`
                  const row = (
                    <>
                      <span style={{ background: it.kind === 'game' ? C.sand : C.orangeTint, border: `1px solid ${it.kind === 'game' ? C.line : C.orangeBorder}`, borderRadius: 6, padding: '4px 0', textAlign: 'center' }}>
                        <b style={{ display: 'block', fontSize: 16, lineHeight: 1.1, ...NUMS }}>{dd}</b>
                        <span style={{ fontSize: 10, color: C.mute, textTransform: 'uppercase' }}>{mm}</span>
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <b style={{ display: 'block', fontSize: 13.5 }}>{it.title}</b>
                        <span style={{ fontSize: 12, color: C.mute, ...NUMS }}>
                          {it.kind === 'game' ? '' : `${when} · `}
                          {it.detail}
                        </span>
                      </span>
                    </>
                  )
                  const st = { display: 'grid', gridTemplateColumns: '48px minmax(0,1fr)', gap: 12, alignItems: 'center', padding: '8px 0', borderTop: `1px solid ${C.line}`, color: 'inherit', textDecoration: 'none' } as const
                  return (
                    <li key={it.id}>
                      {it.href ? (
                        <Link href={it.href} style={st}>
                          {row}
                        </Link>
                      ) : (
                        <div style={st}>{row}</div>
                      )}
                    </li>
                  )
                })}
            </ol>
          )}
          {(s.foot || boot.preview) && (
            <p style={{ margin: '12px 0 0', fontSize: 12, color: C.faint, lineHeight: 1.45 }}>
              {boot.preview ? 'Preview data. ' : ''}
              {s.foot}
            </p>
          )}
      </>
    </section>
  )
}
