'use client'
// src/components/me/v3/RuleBuilderDrawer.tsx
//
// Rule authoring drawer (My x9Lab v3, Section 2). Native <dialog>: focus trap, Esc closes, focus returns.
// Right-hand drawer on desktop, bottom sheet under 768px.
//   Tier 1  Starter packs: one click adds a pack of ordinary watch rules (src/lib/me-workspace/packs.ts)
//   Tier 2  Guided builder: Target + Metric (+ pitch) + trigger, recovery (hysteresis), sample gate,
//           once-per-outing close, channel. Target/metric/pitch/trigger and Inbox / Daily digest save today;
//           recovery, sample gate, once-per-outing and Instant push save once the rules migration
//           (supabase/migrations/20261208100000_watch_rules_v3.sql) is applied. They are labelled so.
//   Tier 3  Pro formula mode: placeholder for Section 6.
// Backtest preview: fixture number in preview, a plain "not available yet" note otherwise (no invented counts).
// isPro is a required prop; the server refuses Pro signals for free accounts anyway (watch-rules.ts).

import { forwardRef, useMemo, useState } from 'react'
import { PITCH_OPTIONS, readsAs, roleOfPosition, SIGNAL_BY_ID, signalsForRole, SIGNALS, type WatchRuleInput, type WatchScope, type WatchSignal } from '@/lib/watch-catalog'
import { STARTER_PACKS } from '@/lib/me-workspace/packs'
import { plural } from '@/lib/formatters'
import { C, SANS } from '../ui'

export type BuilderPlayer = { id: number; name: string; isPitcher: boolean }
type Tier = 'packs' | 'guided' | 'formula'

const CSS = `
.rb{border:0;padding:0;margin:0 0 0 auto;height:100dvh;max-height:100dvh;width:min(520px,100vw);max-width:100vw;background:${C.cream};color:${C.ink};font-family:${SANS};overscroll-behavior:contain}
.rb::backdrop{background:rgba(35,31,27,.32)}
.rb-in{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;height:100%}
.rb-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:16px 16px 8px}
.rb-top h2{margin:0;font:800 20px/1.2 ${SANS};letter-spacing:-.01em}
.rb-x{min-width:44px;min-height:44px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:800 18px/1 ${SANS};color:${C.ink};cursor:pointer}
.rb-tabs{display:flex;gap:16px;padding:0 16px;border-bottom:1px solid ${C.line};overflow-x:auto;scrollbar-width:none}
.rb-tab{min-height:44px;margin-bottom:-1px;border:0;border-bottom:2px solid transparent;background:none;color:${C.mute};font:700 13px/1 ${SANS};white-space:nowrap;cursor:pointer;touch-action:manipulation}
.rb-tab:hover{color:${C.ink}}
.rb-tab[aria-selected="true"]{color:${C.ink};font-weight:800;border-bottom-color:${C.orange}}
.rb-body{overflow:auto;padding:16px;display:grid;gap:12px;align-content:start;overscroll-behavior:contain}
.rb-foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px;justify-content:flex-end;padding:12px 16px calc(12px + env(safe-area-inset-bottom));border-top:1px solid ${C.line};background:${C.card}}
.rb-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px;display:grid;gap:8px}
.rb-card h3{margin:0;font:800 15px/1.3 ${SANS}}
.rb-card p{margin:0;font:400 13px/1.5 ${SANS};color:${C.body}}
.rb-card ul{margin:0;padding-left:18px;font:500 13px/1.5 ${SANS};color:${C.ink}}
.rb-field{display:grid;gap:6px}
.rb-field>label,.rb-field>legend{font:700 11px/1.2 ${SANS};letter-spacing:.06em;text-transform:uppercase;color:${C.mute}}
.rb-field select,.rb-field input[type=number]{min-height:44px;padding:0 12px;border-radius:6px;border:1px solid ${C.lineStrong};background:${C.card};color:${C.ink};font:600 16px/1 ${SANS};font-variant-numeric:tabular-nums}
.rb input[type=radio],.rb input[type=checkbox]{accent-color:${C.orange};width:18px;height:18px}
.rb-row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.rb-pending{border:1px dashed ${C.lineStrong};border-radius:6px;padding:12px;display:grid;gap:12px;background:${C.sand}}
.rb-tag{justify-self:start;font:800 10px/1 ${SANS};letter-spacing:.06em;text-transform:uppercase;color:${C.body};background:${C.card};border:1px dashed ${C.lineStrong};border-radius:4px;padding:4px 6px}
.rb-radio{display:flex;flex-wrap:wrap;gap:8px}
.rb-radio label{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:700 13px/1 ${SANS};cursor:pointer}
.rb-radio label:has(input:checked){border-color:${C.orange};background:${C.orangeTint};color:${C.orangeText}}
.rb-radio label:has(input:disabled){opacity:.55;cursor:not-allowed}
.rb-check{display:inline-flex;align-items:center;gap:8px;min-height:44px;font:600 14px/1.3 ${SANS};cursor:pointer}
.rb-reads{flex:1 1 100%;margin:0;font:600 13px/1.45 ${SANS};color:${C.ink}}
.rb-bt{display:flex;align-items:center;gap:8px;font:600 12px/1.4 ${SANS};color:${C.body}}
.rb-bt b{font-weight:800;color:${C.ink}}
.rb-btn{min-height:44px;padding:0 16px;border-radius:6px;border:1px solid ${C.lineStrong};background:${C.card};color:${C.ink};font:800 14px/1 ${SANS};cursor:pointer;touch-action:manipulation}
.rb-btn-primary{background:${C.orange};border-color:${C.orange};color:#fff}
.rb-btn:disabled{opacity:.5;cursor:not-allowed}
.rb-pro{font:800 10px/1 ${SANS};letter-spacing:.06em;color:${C.orangeText};background:${C.orangeTint};border-radius:4px;padding:3px 5px;margin-left:6px}
.rb :is(button,select,input,a):focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
@media (max-width:767px){
  .rb{margin:auto 0 0;height:auto;max-height:92dvh;width:100vw;border-radius:12px 12px 0 0}
  .rb-row{grid-template-columns:1fr}
}
@media (prefers-reduced-motion:no-preference){.rb[open]{animation:rb-in 240ms cubic-bezier(.23,1,.32,1)}@keyframes rb-in{from{transform:translateX(24px);opacity:0}to{transform:none;opacity:1}}}
@media (prefers-reduced-motion:no-preference) and (max-width:767px){.rb[open]{animation-name:rb-up}@keyframes rb-up{from{transform:translateY(24px);opacity:0}to{transform:none;opacity:1}}}
`

type Props = {
  isPro: boolean
  preview: boolean
  players: BuilderPlayer[]
  /** returns how many of the inputs were saved */
  onCreate: (inputs: WatchRuleInput[], source: 'user' | 'starter') => Promise<{ saved: number; errors: string[] }>
}

const RuleBuilderDrawer = forwardRef<HTMLDialogElement, Props>(function RuleBuilderDrawer({ isPro, preview, players, onCreate }, ref) {
  const [tier, setTier] = useState<Tier>('packs')
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Tier 2 state
  const [target, setTarget] = useState<string>('any_follow')
  const player = target.startsWith('p:') ? players.find(p => String(p.id) === target.slice(2)) ?? null : null
  const scope: WatchScope = player ? 'player' : (target as WatchScope)
  const options = useMemo(() => (player ? signalsForRole(roleOfPosition(player.isPitcher ? { abbreviation: 'P' } : { abbreviation: 'OF' })) : SIGNALS).filter(s => s.scopes.includes(scope)), [player, scope])
  const [signal, setSignal] = useState<WatchSignal>('speed_drop')
  const def = SIGNAL_BY_ID[options.some(o => o.id === signal) ? signal : options[0]?.id ?? 'roster_move']
  const [pitch, setPitch] = useState('')
  const [trigger, setTrigger] = useState<number | ''>('')
  const [recover, setRecover] = useState<number | ''>('')
  const [gate, setGate] = useState<number | ''>(15)
  const [oncePerOuting, setOnce] = useState(true)
  const [channel, setChannel] = useState<'inbox' | 'digest' | 'push'>('inbox')
  const param = def.param ? (trigger === '' ? def.param.def : Number(trigger)) : null
  const input: WatchRuleInput = {
    scope,
    signal: def.id,
    pitchType: def.pitchable && pitch ? pitch : null,
    param,
    delivery: channel === 'inbox' ? 'bell' : 'bell_email',
    playerId: player?.id ?? null,
    playerName: player?.name ?? null,
  }
  const blocked = def.pro && !isPro

  const run = async (inputs: WatchRuleInput[], source: 'user' | 'starter', label: string) => {
    setBusy(true)
    setStatus(null)
    const res = await onCreate(inputs, source)
    setBusy(false)
    setStatus(
      res.saved === inputs.length
        ? `${label}: ${plural(res.saved, 'rule')} added${preview ? ' (preview, not saved)' : ''}.`
        : `${label}: ${res.saved} of ${inputs.length} added. ${res.errors.join(' ')}`
    )
  }

  const close = () => (ref && typeof ref !== 'function' ? ref.current?.close() : undefined)

  return (
    <dialog ref={ref} className="rb" aria-labelledby="rb-title" onClick={e => e.target === e.currentTarget && e.currentTarget.close()}>
      <style>{CSS}</style>
      <div className="rb-in">
        <div className="rb-top">
          <h2 id="rb-title">New watch rule</h2>
          <button type="button" className="rb-x" aria-label="Close" onClick={close}>
            ×
          </button>
        </div>
        <div className="rb-tabs" role="tablist" aria-label="How to build the rule">
          {(
            [
              ['packs', 'Starter packs'],
              ['guided', 'Guided builder'],
              ['formula', 'Pro formula'],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tier === id} aria-controls="rb-panel" className="rb-tab" onClick={() => setTier(id)}>
              {label}
            </button>
          ))}
        </div>

        <div className="rb-body" id="rb-panel" role="tabpanel">
          {tier === 'packs' &&
            STARTER_PACKS.map(pack => {
              const allowed = pack.rules.filter(r => isPro || !SIGNAL_BY_ID[r.signal].pro)
              return (
                <article key={pack.id} className="rb-card">
                  <h3>{pack.title}</h3>
                  <p>{pack.blurb}</p>
                  <ul>
                    {pack.rules.map((r, i) => (
                      <li key={i}>
                        {SIGNAL_BY_ID[r.signal].label}
                        {SIGNAL_BY_ID[r.signal].pro && <span className="rb-pro">PRO</span>}
                      </li>
                    ))}
                  </ul>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <button type="button" className="rb-btn rb-btn-primary" disabled={busy || allowed.length === 0} onClick={() => run(allowed, 'starter', pack.title)}>
                      Save {plural(allowed.length, 'rule')}
                    </button>
                    {allowed.length < pack.rules.length && <span style={{ fontSize: 12, color: C.mute }}>{plural(pack.rules.length - allowed.length, 'rule')} need Pro</span>}
                  </div>
                </article>
              )
            })}

          {tier === 'guided' && (
            <>
              <div className="rb-row">
                <div className="rb-field">
                  <label htmlFor="rb-target">Target</label>
                  <select id="rb-target" name="target" value={target} onChange={e => setTarget(e.target.value)}>
                    <option value="any_follow">Any follow</option>
                    <option value="prospects">Prospects I follow</option>
                    <option value="everyone">Everyone I follow or not</option>
                    {players.length > 0 && (
                      <optgroup label="One player">
                        {players.map(p => (
                          <option key={p.id} value={`p:${p.id}`}>
                            {p.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
                <div className="rb-field">
                  <label htmlFor="rb-metric">Metric</label>
                  <select id="rb-metric" name="metric" value={def.id} onChange={e => setSignal(e.target.value as WatchSignal)}>
                    {options.map(o => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                        {o.pro && !isPro ? ' (Pro)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="rb-row">
                {def.pitchable && (
                  <div className="rb-field">
                    <label htmlFor="rb-pitch">Pitch</label>
                    <select id="rb-pitch" name="pitch" value={pitch} onChange={e => setPitch(e.target.value)}>
                      <option value="">Any pitch</option>
                      {PITCH_OPTIONS.map(p => (
                        <option key={p.code} value={p.code}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {def.param && (
                  <div className="rb-field">
                    <label htmlFor="rb-trigger">Trigger at ({def.param.label})</label>
                    <input
                      id="rb-trigger"
                      name="trigger"
                      type="number"
                      inputMode="decimal"
                      autoComplete="off"
                      min={def.param.min}
                      max={def.param.max}
                      step={def.param.step}
                      placeholder={String(def.param.def)}
                      value={trigger}
                      onChange={e => setTrigger(e.target.value === '' ? '' : Number(e.target.value))}
                    />
                  </div>
                )}
              </div>
              <fieldset className="rb-field" style={{ border: 0, padding: 0, margin: 0 }}>
                <legend>Channel</legend>
                <div className="rb-radio">
                  <label>
                    <input type="radio" name="channel" value="inbox" checked={channel === 'inbox'} onChange={() => setChannel('inbox')} /> Inbox
                  </label>
                  <label>
                    <input type="radio" name="channel" value="digest" checked={channel === 'digest'} onChange={() => setChannel('digest')} /> Daily digest
                  </label>
                  <label title="Saves once the rules migration is applied">
                    <input type="radio" name="channel" value="push" disabled /> Instant push
                  </label>
                </div>
              </fieldset>

              <div className="rb-pending">
                <span className="rb-tag">Saves after the rules migration</span>
                <div className="rb-row">
                  <div className="rb-field">
                    <label htmlFor="rb-recover">Recover at{def.param ? ` (${def.param.label})` : ''}</label>
                    <input id="rb-recover" name="recover" type="number" inputMode="decimal" autoComplete="off" placeholder={def.param ? String(Math.max(def.param.min, def.param.def / 2)) : '—'} value={recover} onChange={e => setRecover(e.target.value === '' ? '' : Number(e.target.value))} disabled={!def.param} />
                  </div>
                  <div className="rb-field">
                    <label htmlFor="rb-gate">Sample gate (min n)</label>
                    <input id="rb-gate" name="gate" type="number" inputMode="numeric" autoComplete="off" min={1} value={gate} onChange={e => setGate(e.target.value === '' ? '' : Number(e.target.value))} />
                  </div>
                </div>
                <label className="rb-check">
                  <input type="checkbox" checked={oncePerOuting} onChange={e => setOnce(e.target.checked)} style={{ width: 18, height: 18, accentColor: C.orange }} />
                  Fire once per outing, then close until he recovers
                </label>
                <p style={{ margin: 0, fontSize: 12, color: C.body, lineHeight: 1.45 }}>
                  Hysteresis: the rule fires at the trigger and only re-arms after the number comes back past the recovery line, so one bad stretch is one alert, not five.
                </p>
              </div>

              <div className="rb-bt">
                <span className="rb-tag">Backtest preview</span>
                {preview ? (
                  <span>
                    Would have fired <b>3 times</b> across your follows in 2026 (preview data).
                  </span>
                ) : (
                  <span>Not available yet: the backtest service comes in a later section.</span>
                )}
              </div>
              {blocked && <p style={{ margin: 0, fontSize: 13, color: C.badText }}>{def.label} needs Pro. Choose another metric or upgrade.</p>}
            </>
          )}

          {tier === 'formula' && (
            <article className="rb-card">
              <h3>Pro formula mode</h3>
              <p>Write a rule as a formula over the evidence packet (for example R(n) above 0.4 and regressed velocity down 1 mph). This arrives in a later section; your starter packs and guided rules keep working until then.</p>
            </article>
          )}

          <div aria-live="polite" style={{ fontSize: 13, color: C.ink }}>
            {status}
          </div>
        </div>

        <div className="rb-foot">
          {tier === 'guided' && (
            <p className="rb-reads" aria-live="polite">
              {readsAs(input)}
            </p>
          )}
          <button type="button" className="rb-btn" onClick={close}>
            Done
          </button>
          {tier === 'guided' && (
            <button type="button" className="rb-btn rb-btn-primary" disabled={busy || blocked} onClick={() => run([input], 'user', 'Rule')}>
              {busy ? 'Saving…' : 'Save rule'}
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
})

export default RuleBuilderDrawer
