'use client'

// src/components/team/ChartDeskActions.tsx
//
// Reusable chart action bar:
//   1. "Add to My x9Lab" — pins the chart widget to the user's My x9Lab desk
//      (converts signed-out visitors via openSignup).
//   2. "Set up alert" — opens a context-aware threshold rule builder for the
//      exact metric currently plotted (e.g. Run Diff above/below threshold,
//      vs .500 above/below threshold, L10 Win % above/below threshold).

import { useState } from 'react'
import Link from 'next/link'
import { Bell, Check, LayoutGrid, X } from 'lucide-react'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import { C, SANS } from './ui'

const PIN_KEY = 'x9.pinned_charts.v1'
const ALERT_KEY = 'x9.chart_alerts.v1'

type PinnedChart = {
  id: string
  teamSlug: string
  teamName: string
  chartId: string
  metricLabel: string
  pinnedAt: string
}

type ChartAlertRule = {
  id: string
  teamSlug: string
  teamName: string
  chartId: string
  metricLabel: string
  direction: 'above' | 'below'
  threshold: number
  unit: string
  delivery: 'bell' | 'email'
  createdAt: string
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson(key: string, val: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(val))
  } catch { /* ignore private browsing */ }
}

export default function ChartDeskActions({
  teamName,
  teamSlug,
  chartId,
  metricLabel,
  currentDisplay,
  defaultThreshold,
  unit = '',
  step = 1,
}: {
  teamName: string
  teamSlug: string
  chartId: string
  metricLabel: string
  currentDisplay: string
  defaultThreshold: number
  unit?: string
  step?: number
}) {
  const acct = useAccount()
  const signedIn = acct.state === 'free' || acct.state === 'pro'
  const isPro = acct.state === 'pro'

  const itemKey = `${teamSlug}:${chartId}`
  const [prevItemKey, setPrevItemKey] = useState(itemKey)
  const [pinned, setPinned] = useState(() => readJson<PinnedChart[]>(PIN_KEY, []).some(p => p.id === itemKey))
  const [activeAlert, setActiveAlert] = useState<ChartAlertRule | null>(
    () => readJson<ChartAlertRule[]>(ALERT_KEY, []).find(a => a.id === itemKey) ?? null,
  )
  const [modalOpen, setModalOpen] = useState(false)
  const [direction, setDirection] = useState<'above' | 'below'>(() => activeAlert?.direction ?? 'above')
  const [threshold, setThreshold] = useState<string>(() =>
    activeAlert ? String(activeAlert.threshold) : String(defaultThreshold),
  )
  const [delivery, setDelivery] = useState<'bell' | 'email'>(() => activeAlert?.delivery ?? 'bell')
  const [savedToast, setSavedToast] = useState(false)

  if (prevItemKey !== itemKey) {
    setPrevItemKey(itemKey)
    const nextPinned = readJson<PinnedChart[]>(PIN_KEY, []).some(p => p.id === itemKey)
    const nextAlert = readJson<ChartAlertRule[]>(ALERT_KEY, []).find(a => a.id === itemKey) ?? null
    setPinned(nextPinned)
    setActiveAlert(nextAlert)
    setDirection(nextAlert?.direction ?? 'above')
    setThreshold(nextAlert ? String(nextAlert.threshold) : String(defaultThreshold))
    setDelivery(nextAlert?.delivery ?? 'bell')
  }

  function handleTogglePin() {
    if (!signedIn) {
      openSignup('pin_chart')
      return
    }
    const pins = readJson<PinnedChart[]>(PIN_KEY, [])
    if (pins.some(p => p.id === itemKey)) {
      writeJson(PIN_KEY, pins.filter(p => p.id !== itemKey))
      setPinned(false)
    } else {
      const next: PinnedChart = {
        id: itemKey,
        teamSlug,
        teamName,
        chartId,
        metricLabel,
        pinnedAt: new Date().toISOString(),
      }
      writeJson(PIN_KEY, [next, ...pins].slice(0, 24))
      setPinned(true)
    }
  }

  function handleSaveAlert(e: React.FormEvent) {
    e.preventDefault()
    if (!signedIn) {
      setModalOpen(false)
      openSignup('chart_alert')
      return
    }
    const numVal = Number(threshold)
    if (Number.isNaN(numVal)) return
    const rule: ChartAlertRule = {
      id: itemKey,
      teamSlug,
      teamName,
      chartId,
      metricLabel,
      direction,
      threshold: numVal,
      unit,
      delivery: delivery === 'email' && !isPro ? 'bell' : delivery,
      createdAt: new Date().toISOString(),
    }
    const alerts = readJson<ChartAlertRule[]>(ALERT_KEY, []).filter(a => a.id !== itemKey)
    writeJson(ALERT_KEY, [rule, ...alerts].slice(0, 30))
    setActiveAlert(rule)
    setSavedToast(true)
    setTimeout(() => {
      setSavedToast(false)
      setModalOpen(false)
    }, 900)
  }

  function handleRemoveAlert() {
    const alerts = readJson<ChartAlertRule[]>(ALERT_KEY, []).filter(a => a.id !== itemKey)
    writeJson(ALERT_KEY, alerts)
    setActiveAlert(null)
    setModalOpen(false)
  }

  return (
    <>
      <style>{`
        .cd-act-btn {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          min-height: 30px;
          padding: 0 10px;
          border-radius: 6px;
          border: 1px solid ${C.line};
          background: ${C.cream};
          color: ${C.body};
          font-family: ${SANS};
          font-size: 11.5px;
          font-weight: 800;
          cursor: pointer;
          white-space: nowrap;
          transition: background-color 150ms cubic-bezier(0.23, 1, 0.32, 1), border-color 150ms cubic-bezier(0.23, 1, 0.32, 1), color 150ms cubic-bezier(0.23, 1, 0.32, 1), transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .cd-act-btn[data-active="true"] {
          background: ${C.goodTint};
          border-color: #B8E4CF;
          color: ${C.goodText};
        }
        .cd-act-btn[data-alert="true"] {
          background: ${C.orangeTint};
          border-color: ${C.orangeBorder};
          color: ${C.orangeText};
        }
        .cd-act-btn:active { transform: scale(0.97); }
        .cd-act-btn:focus-visible { outline: 2px solid ${C.orange}; outline-offset: 1px; }
        @media (hover: hover) and (pointer: fine) {
          .cd-act-btn:hover {
            border-color: ${C.orange};
            color: ${C.orangeText};
            background: ${C.orangeTint};
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .cd-act-btn { transition: none; }
          .cd-act-btn:active { transform: none; }
        }
      `}</style>

      <div
        style={{
          marginTop: 12,
          paddingTop: 10,
          borderTop: `1px solid ${C.soft}`,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          fontFamily: SANS,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="cd-act-btn"
            data-active={pinned ? 'true' : 'false'}
            onClick={handleTogglePin}
          >
            {pinned ? <Check size={12} aria-hidden="true" /> : <LayoutGrid size={12} aria-hidden="true" />}
            <span>{pinned ? 'Pinned to My x9Lab' : 'Pin to My x9Lab'}</span>
          </button>

          <button
            type="button"
            className="cd-act-btn"
            data-alert={activeAlert ? 'true' : 'false'}
            onClick={() => setModalOpen(true)}
          >
            <Bell size={12} aria-hidden="true" />
            <span>
              {activeAlert
                ? `Alert: ${activeAlert.direction === 'above' ? '≥' : '≤'} ${activeAlert.threshold}${activeAlert.unit ? ` ${activeAlert.unit}` : ''}`
                : `Set ${metricLabel} alert`}
            </span>
          </button>
        </div>

        {(pinned || activeAlert) && signedIn && (
          <Link href="/me" style={{ fontSize: 11.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
            Open My x9Lab →
          </Link>
        )}
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Set up ${metricLabel} alert for ${teamName}`}
          onClick={e => {
            if (e.target === e.currentTarget) setModalOpen(false)
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: 'rgba(35, 31, 27, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            fontFamily: SANS,
          }}
        >
          <form
            onSubmit={handleSaveAlert}
            style={{
              width: '100%',
              maxWidth: 440,
              background: C.surface,
              border: `1px solid ${C.lineStrong}`,
              borderRadius: 14,
              padding: 20,
              boxShadow: '0 20px 56px rgba(35, 31, 27, 0.22)',
              display: 'grid',
              gap: 14,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                  Threshold alert rule
                </div>
                <h3 style={{ margin: '2px 0 0', fontSize: 18, fontWeight: 800, color: C.ink }}>
                  {teamName} · {metricLabel}
                </h3>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: C.mute, marginTop: 2 }}>
                  Current mark: <b style={{ color: C.ink }}>{currentDisplay}</b>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close alert dialog"
                onClick={() => setModalOpen(false)}
                style={{
                  appearance: 'none',
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  border: `1px solid ${C.line}`,
                  background: C.cream,
                  color: C.ink,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'grid', gap: 10, background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: 14 }}>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: C.body }}>Notify me when {metricLabel} is:</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {(['above', 'below'] as const).map(dir => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setDirection(dir)}
                    style={{
                      appearance: 'none',
                      padding: '8px 10px',
                      borderRadius: 6,
                      border: `1.5px solid ${direction === dir ? C.orange : C.line}`,
                      background: direction === dir ? C.orangeTint : C.surface,
                      color: direction === dir ? C.orangeText : C.body,
                      fontFamily: SANS,
                      fontSize: 12.5,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {dir === 'above' ? 'Above or equal (≥)' : 'Below or equal (≤)'}
                  </button>
                ))}
              </div>

              <label style={{ display: 'grid', gap: 5, marginTop: 4 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: C.body }}>
                  Threshold{unit ? ` (${unit})` : ''}
                </span>
                <input
                  type="number"
                  step={step}
                  value={threshold}
                  onChange={e => setThreshold(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    minHeight: 40,
                    padding: '0 12px',
                    borderRadius: 6,
                    border: `1px solid ${C.lineStrong}`,
                    background: C.surface,
                    color: C.ink,
                    fontFamily: SANS,
                    fontSize: 15,
                    fontWeight: 800,
                    boxSizing: 'border-box',
                  }}
                />
              </label>

              <div style={{ display: 'grid', gap: 5, marginTop: 2 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: C.body }}>Delivery</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setDelivery('bell')}
                    style={{
                      appearance: 'none',
                      padding: '7px 10px',
                      borderRadius: 6,
                      border: `1.5px solid ${delivery === 'bell' ? C.orange : C.line}`,
                      background: delivery === 'bell' ? C.orangeTint : C.surface,
                      color: delivery === 'bell' ? C.orangeText : C.body,
                      fontFamily: SANS,
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    In-app bell
                  </button>
                  <button
                    type="button"
                    onClick={() => setDelivery('email')}
                    style={{
                      appearance: 'none',
                      padding: '7px 10px',
                      borderRadius: 6,
                      border: `1.5px solid ${delivery === 'email' ? C.orange : C.line}`,
                      background: delivery === 'email' ? C.orangeTint : C.surface,
                      color: delivery === 'email' ? C.orangeText : C.body,
                      fontFamily: SANS,
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Email digest {!isPro ? '(Pro)' : ''}
                  </button>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <button
                type="submit"
                className="tp-btn-primary"
                style={{
                  appearance: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                  minHeight: 40,
                  padding: '0 16px',
                  borderRadius: 6,
                  border: 'none',
                  background: C.orange,
                  color: '#FFFFFF',
                  fontFamily: SANS,
                  fontSize: 13.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {savedToast ? (
                  <>
                    <Check size={14} aria-hidden="true" />
                    <span>Rule saved</span>
                  </>
                ) : signedIn ? (
                  <span>Save alert rule</span>
                ) : (
                  <span>Create free account to activate →</span>
                )}
              </button>

              {activeAlert && signedIn ? (
                <button
                  type="button"
                  onClick={handleRemoveAlert}
                  style={{
                    appearance: 'none',
                    background: 'transparent',
                    border: 'none',
                    color: C.badText,
                    fontFamily: SANS,
                    fontSize: 12.5,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Remove rule
                </button>
              ) : signedIn ? (
                <Link href="/me/rules" style={{ fontSize: 12.5, fontWeight: 700, color: C.mute, textDecoration: 'none' }}>
                  All rules →
                </Link>
              ) : null}
            </div>
          </form>
        </div>
      )}
    </>
  )
}
