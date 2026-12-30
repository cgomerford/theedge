'use client'
// src/components/me/v3/RulesRail.tsx
//
// Right-rail Watchlist rules with Scope Overlap guardrails (My x9Lab v3, Section 2).
// Overlaps come from src/lib/me-workspace/overlap.ts. Actions:
//   Deduplicate  removes the narrower rule (DELETE /api/me/watch-rules/[id]); an Undo re-creates it.
//   Override     keep the narrower rule's own number for that player and skip him in the broad rule.
//                Needs the exclude_player_ids column (migration 20261208100000), so it is shown but disabled.
// In preview (fixtures) nothing is sent to the server; changes stay on screen only.

import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { ruleSentence, type WatchRuleInput } from '@/lib/watch-catalog'
import { findOverlaps, type RuleLite } from '@/lib/me-workspace/overlap'
import { plural } from '@/lib/formatters'
import RuleBuilderDrawer, { type BuilderPlayer } from './RuleBuilderDrawer'
import { createWatchRule, deleteWatchRule } from '@/lib/me-workspace/rules-api.server-fetch-allowed'
import { C, SANS } from '../ui'

export type RailRule = RuleLite & { delivery: 'bell' | 'bell_email'; firedLast30: number }

const CSS = `
.rr{display:grid;gap:12px}
.rr-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap}
.rr-head h2{margin:0;font:800 18px/1.2 ${SANS};letter-spacing:-.015em;color:${C.ink}}
.rr-list{list-style:none;margin:0;padding:0;display:grid}
.rr-item{display:grid;gap:6px;padding:10px 0;border-top:1px solid ${C.line}}
.rr-item:first-child{border-top:0}
.rr-sent{font:500 13px/1.45 ${SANS};color:${C.body}}
.rr-sent b{color:${C.ink};font-weight:800}
.rr-warn{display:grid;gap:6px;background:${C.orangeTint};border:1px solid ${C.orangeBorder};border-radius:6px;padding:8px 10px}
.rr-warn p{margin:0;font:600 12px/1.4 ${SANS};color:${C.orangeText}}
.rr-acts{display:flex;gap:8px;flex-wrap:wrap}
.rr-btn{min-height:44px;padding:0 12px;border-radius:6px;border:1px solid ${C.lineStrong};background:${C.card};color:${C.ink};font:800 12px/1 ${SANS};cursor:pointer;touch-action:manipulation}
.rr-btn:hover{border-color:${C.mute}}
.rr-btn:disabled{opacity:.55;cursor:not-allowed}
.rr-btn-primary{background:${C.orange};border-color:${C.orange};color:#fff;width:100%}
.rr-btn-primary:hover{background:${C.orangeText};border-color:${C.orangeText}}
.rr :is(button,a):focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
`

export default function RulesRail({
  initialRules,
  followIds,
  players,
  isPro,
  preview,
}: {
  initialRules: RailRule[]
  followIds: number[]
  players: BuilderPlayer[]
  isPro: boolean
  preview: boolean
}) {
  const [rules, setRules] = useState<RailRule[]>(initialRules)
  const [notice, setNotice] = useState<{ text: string; undo: (() => void) | null } | null>(null)
  const [all, setAll] = useState(false)
  const drawer = useRef<HTMLDialogElement>(null)
  const overlaps = useMemo(() => findOverlaps(rules, followIds), [rules, followIds])
  const byNarrow = new Map(overlaps.map(o => [o.narrowId, o]))
  const active = rules.filter(r => r.active)
  const shown = all ? active : active.slice(0, 6)

  const create = async (inputs: WatchRuleInput[], source: 'user' | 'starter') => {
    if (preview) {
      setRules(rs => [
        ...rs,
        ...inputs.map((i, k) => ({ id: `preview-${Date.now()}-${k}`, scope: i.scope, playerId: i.playerId ?? null, playerName: i.playerName ?? null, signal: i.signal, pitchType: i.pitchType, param: i.param, active: true, delivery: i.delivery, firedLast30: 0 })),
      ])
      return { saved: inputs.length, errors: [] }
    }
    let saved = 0
    const errors: string[] = []
    for (const i of inputs) {
      const { rule, error } = await createWatchRule(i, source)
      if (rule) {
        saved++
        setRules(rs => [...rs, { ...rule, firedLast30: 0 }])
      } else errors.push(error ?? 'Could not save.')
    }
    return { saved, errors: Array.from(new Set(errors)) }
  }

  const dedupe = async (narrow: RailRule) => {
    const restore = () => setRules(rs => (rs.some(r => r.id === narrow.id) ? rs : [...rs, narrow]))
    setRules(rs => rs.filter(r => r.id !== narrow.id))
    if (preview) {
      setNotice({ text: 'Duplicate removed (preview, not saved).', undo: restore })
      return
    }
    if (!(await deleteWatchRule(narrow.id))) {
      restore()
      setNotice({ text: 'Could not remove the duplicate. Try again, or remove it from Watchlist rules.', undo: null })
      return
    }
    setNotice({
      text: 'Duplicate removed.',
      undo: async () => {
        const r = await create([{ scope: narrow.scope, signal: narrow.signal, pitchType: narrow.pitchType, param: narrow.param, delivery: narrow.delivery, playerId: narrow.playerId, playerName: narrow.playerName }], 'user')
        if (r.saved === 0) setNotice({ text: `Could not restore it. ${r.errors.join(' ')}`, undo: null })
      },
    })
  }

  return (
    <section className="x2-panel rr" aria-labelledby="rr-title">
      <style>{CSS}</style>
      <div className="rr-head">
        <h2 id="rr-title">Watchlist rules</h2>
        <span style={{ fontSize: 12, color: C.mute, fontVariantNumeric: 'tabular-nums' }}>
          {preview ? 'Preview · ' : ''}
          {plural(active.length, 'active rule')}
          {overlaps.length ? ` · ${plural(overlaps.length, 'overlap')}` : ''}
        </span>
      </div>
      {active.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: C.body, lineHeight: 1.5 }}>No rules yet. Begin with a pack: one click watches fastball speed, shape and command for every pitcher you follow.</p>
      ) : (
        <ul className="rr-list">
          {shown.map(r => {
            const s = ruleSentence(r)
            const o = byNarrow.get(r.id)
            return (
              <li key={r.id} className="rr-item">
                <span className="rr-sent">
                  <b>{s.who}:</b> {s.what}
                  {r.firedLast30 > 0 && <span style={{ color: C.mute }}> · fired {plural(r.firedLast30, 'time')} in 30 days</span>}
                </span>
                {o && (
                  <div className="rr-warn" role="note">
                    <p>Overlap: {o.reason}, so the same outing alerts twice.</p>
                    <div className="rr-acts">
                      <button type="button" className="rr-btn" onClick={() => dedupe(r)}>
                        Deduplicate
                      </button>
                      <button type="button" className="rr-btn" disabled={o.identical} title={o.identical ? 'Same numbers: nothing to override' : 'Saves once the rules migration is applied'} aria-describedby={`ov-${r.id}`}>
                        Override
                      </button>
                    </div>
                    <span id={`ov-${r.id}`} style={{ fontSize: 11, color: C.body }}>
                      {o.identical ? 'Same numbers as the broad rule: deduplicating loses nothing.' : 'Different numbers: Override keeps this one for him. It saves once the rules migration is applied.'}
                    </span>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {active.length > 6 && (
        <button type="button" className="rr-btn" onClick={() => setAll(a => !a)}>
          {all ? 'Show fewer' : `Show all ${active.length}`}
        </button>
      )}
      <div aria-live="polite">
        {notice && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 13, background: C.sand, border: `1px solid ${C.line}`, borderRadius: 6, padding: '0 0 0 12px' }}>
            <span>{notice.text}</span>
            {notice.undo && (
              <button
                type="button"
                className="rr-btn"
                style={{ border: 0, background: 'none', color: C.orangeText }}
                onClick={() => {
                  notice.undo?.()
                  setNotice(null)
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
      <button type="button" className="rr-btn rr-btn-primary" aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}>
        New rule
      </button>
      <Link href="/me/rules" style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
        Manage all rules
      </Link>
      <RuleBuilderDrawer ref={drawer} isPro={isPro} preview={preview} players={players} onCreate={create} />
    </section>
  )
}
