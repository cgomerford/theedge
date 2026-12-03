'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'

const ORANGE = '#FF5722'
const INK = '#1A1A1A'
const BODY = '#4A4339'
const MUTE = '#78716C'
const LINE = '#E7E2D8'
const PEACH = '#FFF5F1'
const PEACH_LINE = '#FFD2C2'

type StageTab = 'watch' | 'shape'

const LEVELS = [
  { code: 'MLB', name: 'Major League', query: '' },
  { code: 'AAA', name: 'Triple-A', query: 'level=aaa' },
  { code: 'FSL', name: 'Florida State', query: 'level=fsl' },
  { code: 'AFL', name: 'Arizona Fall', query: 'level=afl' },
  { code: 'ST', name: 'Spring Training', query: 'level=spring' },
]

const PITCH_TYPES = [
  { code: 'FF', name: 'Four-seam', free: true },
  { code: 'ST', name: 'Sweeper', free: true },
  { code: 'SI', name: 'Sinker', free: false },
  { code: 'FC', name: 'Cutter', free: false },
  { code: 'SL', name: 'Slider', free: false },
  { code: 'CU', name: 'Curveball', free: false },
  { code: 'CH', name: 'Changeup', free: false },
  { code: 'FS', name: 'Splitter', free: false },
]

const RULE_SCOPES = [
  { id: 'any_follow', label: 'Any followed player', phrase: 'any follow’s' },
  { id: 'prospects', label: 'Tracked prospects', phrase: 'a followed prospect’s' },
  { id: 'everyone', label: 'Whole league', phrase: 'anyone’s' },
] as const

const RULE_TRIGGERS = [
  { id: 'speed_drop', label: 'Fastball dip ≥ 1.5 mph', phrase: 'fastball speed dips 1.5 mph or more in an outing', pro: false },
  { id: 'shape_drift', label: 'Pitch drifts off shape', phrase: 'pitch drifts off its usual movement past his avg line', pro: true },
  { id: 'location', label: 'Location tighter / looser', phrase: 'pitch location tightens or loosens past his usual range', pro: true },
  { id: 'shape_grade', label: 'Prospect grades 75+', phrase: 'pitch grades 75 or higher against MLB shapes', pro: true },
  { id: 'new_pitch', label: 'New pitch > 5% mix', phrase: 'arsenal includes a new pitch above 5% of his mix', pro: false },
  { id: 'spray_shift', label: 'Hitter spray shifts', phrase: 'batted-ball pull rate and angle shift past his avg line', pro: true },
] as const

const RULE_DELIVERIES = [
  { id: 'bell', label: 'In my bell', phrase: 'in my bell' },
  { id: 'bell_email', label: 'Bell + Post-game email', phrase: 'in my bell and post-game email' },
] as const

export default function V3InteractiveStage({
  shapeSpotlightSlot,
  tone = 'studio',
}: {
  shapeSpotlightSlot: ReactNode
  tone?: 'editorial' | 'studio'
}) {
  const [stage, setStage] = useState<StageTab>('watch')
  const [levelCode, setLevelCode] = useState('MLB')
  const [pitchCode, setPitchCode] = useState('FF')
  const [scopeIdx, setScopeIdx] = useState(0)
  const [triggerIdx, setTriggerIdx] = useState(1)
  const [deliveryIdx, setDeliveryIdx] = useState(1)

  const level = LEVELS.find(l => l.code === levelCode) ?? LEVELS[0]
  const pitch = PITCH_TYPES.find(p => p.code === pitchCode) ?? PITCH_TYPES[0]
  const shapeHref = `/mlb/lab/pitch-shape?${[level.query, `type=${pitch.code}`].filter(Boolean).join('&')}`

  const scope = RULE_SCOPES[scopeIdx]
  const trigger = RULE_TRIGGERS[triggerIdx]
  const delivery = RULE_DELIVERIES[deliveryIdx]

  return (
    <section aria-label="Interactive x9Lab preview" className={tone === 'editorial' ? 'v3s-box v3s-editorial' : 'v3s-box'}>
      <style>{`
        .v3s-box {
          background: #FFFFFF;
          border: 1.5px solid #1A1A1A;
          border-radius: 6px;
          overflow: hidden;
          box-shadow: 6px 6px 0 #FF5722;
          margin-bottom: 36px;
        }
        .v3s-box.v3s-editorial {
          border: 1px solid ${LINE};
          box-shadow: none;
          margin-bottom: 0;
        }
        .v3s-bar {
          display: flex;
          align-items: stretch;
          justify-content: space-between;
          gap: 12px;
          border-bottom: 1.5px solid #1A1A1A;
          background: #FAF8F3;
          padding: 0 20px;
          flex-wrap: wrap;
        }
        .v3s-box.v3s-editorial .v3s-bar {
          border-bottom: 1px solid ${LINE};
          background: #FFFFFF;
        }
        .v3s-tabs {
          display: flex;
          gap: 4px;
          overflow-x: auto;
        }
        .v3s-tab {
          appearance: none;
          border: 0;
          border-bottom: 2.5px solid transparent;
          background: transparent;
          padding: 13px 14px 11px;
          font: inherit;
          font-size: 13.5px;
          font-weight: 800;
          color: ${MUTE};
          cursor: pointer;
          white-space: nowrap;
          display: inline-flex;
          align-items: center;
          gap: 7px;
        }
        .v3s-tab:hover { color: ${INK}; }
        .v3s-tab[aria-selected="true"] {
          color: ${INK};
          border-bottom-color: ${ORANGE};
        }
        .v3s-num {
          font-size: 11px;
          font-weight: 800;
          color: ${ORANGE};
          font-variant-numeric: tabular-nums;
        }
        .v3s-body {
          padding: 20px 22px 22px;
        }
        .v3s-split {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.95fr);
          gap: 22px 28px;
          align-items: start;
        }
        .v3s-right-col {
          display: grid;
          gap: 14px;
          padding-left: 24px;
          border-left: 1px solid ${LINE};
          min-width: 0;
        }
        .v3s-chip-row {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
        }
        .v3s-chip {
          appearance: none;
          border: 1px solid ${LINE};
          background: #FAF8F3;
          color: ${BODY};
          border-radius: 6px;
          padding: 6px 10px;
          font: inherit;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }
        .v3s-chip:hover { border-color: #B8B0A2; color: ${INK}; }
        .v3s-chip[aria-pressed="true"] {
          background: #F4F1EA;
          border-color: ${INK};
          color: ${INK};
          font-weight: 800;
        }
        .v3s-sentence {
          padding: 4px 0 4px 14px;
          border-left: 2px solid #D6CFC2;
          font-size: clamp(19px, 2.2vw, 24px);
          font-weight: 800;
          line-height: 1.3;
          letter-spacing: -0.015em;
          color: ${INK};
        }
        .v3s-hl {
          color: ${INK};
          text-decoration: underline;
          text-decoration-color: ${ORANGE};
          text-decoration-thickness: 2px;
          text-underline-offset: 4px;
        }
        /* Keep embedded pitch map flush without double borders or orange top bar */
        .v3s-map-slot > section {
          border: 0 !important;
          border-radius: 0 !important;
        }
        .v3s-map-slot > section > div[aria-hidden="true"] {
          display: none !important;
        }
        .v3s-map-slot > section > div {
          padding: 0 !important;
        }
        @media (max-width: 980px) {
          .v3s-split { grid-template-columns: minmax(0, 1fr); }
          .v3s-right-col { padding-left: 0; border-left: 0; padding-top: 16px; border-top: 1px solid ${LINE}; }
          .v3s-body { padding: 18px; }
          .v3s-box:not(.v3s-editorial) { box-shadow: 4px 4px 0 #FF5722; }
        }
      `}</style>

      <div className="v3s-bar">
        <div role="tablist" aria-label="Interactive lab preview" className="v3s-tabs">
          <button type="button" role="tab" aria-selected={stage === 'watch'} className="v3s-tab" onClick={() => setStage('watch')}>
            <span className="v3s-num">01</span> Watch Rule Sandbox
          </button>
          <button type="button" role="tab" aria-selected={stage === 'shape'} className="v3s-tab" onClick={() => setStage('shape')}>
            <span className="v3s-num">02</span> 5-Level Pitch Shape Console
          </button>
        </div>
        <span style={{ alignSelf: 'center', fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: MUTE, padding: '8px 0' }}>
          Try it live
        </span>
      </div>

      <div className="v3s-body">
        {stage === 'watch' && (
          <div className="v3s-split">
            <div style={{ display: 'grid', gap: 13 }}>
              <div>
                <p style={{ margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: ORANGE }}>
                  Post-game alerts
                </p>
                <h2 style={{ margin: '3px 0 0', fontSize: 21, fontWeight: 800, color: INK }}>
                  Tell x9Lab what to watch after every game
                </h2>
              </div>

              <div style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: MUTE }}>1. Who</span>
                <div className="v3s-chip-row">
                  {RULE_SCOPES.map((s, i) => (
                    <button key={s.id} type="button" className="v3s-chip" aria-pressed={scopeIdx === i} onClick={() => setScopeIdx(i)}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: MUTE }}>2. What changed</span>
                <div className="v3s-chip-row">
                  {RULE_TRIGGERS.map((t, i) => (
                    <button key={t.id} type="button" className="v3s-chip" aria-pressed={triggerIdx === i} onClick={() => setTriggerIdx(i)}>
                      {t.label}
                      <span style={{ fontSize: 9.5, opacity: triggerIdx === i ? 0.9 : 0.7 }}>{t.pro ? 'PRO' : 'FREE'}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: MUTE }}>3. Where to send it</span>
                <div className="v3s-chip-row">
                  {RULE_DELIVERIES.map((d, i) => (
                    <button key={d.id} type="button" className="v3s-chip" aria-pressed={deliveryIdx === i} onClick={() => setDeliveryIdx(i)}>
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="v3s-right-col">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: MUTE }}>Live rule reads as</span>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: trigger.pro ? ORANGE : '#1D9E75', padding: '2px 7px', borderRadius: 4, border: `1px solid ${trigger.pro ? PEACH_LINE : '#CBE9DC'}`, background: trigger.pro ? PEACH : '#F0FBF6' }}>
                  {trigger.pro ? 'PRO SIGNAL' : 'INCLUDED FREE'}
                </span>
              </div>

              <div className="v3s-sentence">
                “Tell me when <span className="v3s-hl">{scope.phrase}</span> {trigger.phrase}, <span className="v3s-hl">{delivery.phrase}</span>.”
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', paddingTop: 4 }}>
                <Link
                  href="/me/rules"
                  style={{ padding: '10px 16px', background: ORANGE, color: '#FFFFFF', borderRadius: 6, fontSize: 13.5, fontWeight: 800, textDecoration: 'none' }}
                >
                  Open Watch Rules →
                </Link>
                <Link
                  href="/pricing"
                  style={{ padding: '9px 14px', background: '#FFFFFF', color: INK, border: '1px solid #D6CFC2', borderRadius: 6, fontSize: 13, fontWeight: 800, textDecoration: 'none' }}
                >
                  Compare Free &amp; Pro
                </Link>
              </div>
            </div>
          </div>
        )}

        {stage === 'shape' && (
          <div className="v3s-split">
            <div style={{ display: 'grid', gap: 13 }}>
              <div>
                <p style={{ margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: ORANGE }}>
                  Every tracked pitch · 5 pro levels
                </p>
                <h2 style={{ margin: '3px 0 0', fontSize: 21, fontWeight: 800, color: INK }}>
                  Jump straight into any level &amp; pitch map
                </h2>
                <p style={{ margin: '5px 0 0', fontSize: 13.5, color: BODY, lineHeight: 1.5 }}>
                  One unified arm-side movement scale across MLB, Triple-A, Florida State League, Arizona Fall League, and Spring Training.
                </p>
              </div>

              <div style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: MUTE }}>1. Choose level</span>
                <div className="v3s-chip-row">
                  {LEVELS.map(l => (
                    <button key={l.code} type="button" className="v3s-chip" aria-pressed={levelCode === l.code} onClick={() => setLevelCode(l.code)}>
                      {l.code} <span style={{ fontWeight: 600, opacity: 0.8 }}>{l.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: MUTE }}>2. Choose pitch type</span>
                <div className="v3s-chip-row">
                  {PITCH_TYPES.map(p => (
                    <button key={p.code} type="button" className="v3s-chip" aria-pressed={pitchCode === p.code} onClick={() => setPitchCode(p.code)}>
                      {p.name} <span style={{ fontSize: 9.5, opacity: 0.8 }}>{p.free ? 'FREE' : 'PRO'}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 4 }}>
                <Link
                  href={shapeHref}
                  style={{ padding: '10px 16px', background: ORANGE, color: '#FFFFFF', borderRadius: 6, fontSize: 13.5, fontWeight: 800, textDecoration: 'none' }}
                >
                  Open {level.code} {pitch.name} map →
                </Link>
                <Link
                  href="/mlb/lab/pitch-shape/guide"
                  style={{ padding: '9px 14px', background: '#FFFFFF', color: INK, border: '1px solid #D6CFC2', borderRadius: 6, fontSize: 13, fontWeight: 800, textDecoration: 'none' }}
                >
                  How to read the map
                </Link>
              </div>
            </div>

            <div className="v3s-right-col v3s-map-slot">
              {shapeSpotlightSlot}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
