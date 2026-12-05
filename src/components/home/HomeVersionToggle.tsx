'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type PreviewAudience = 'auto' | 'out' | 'free' | 'pro'
export type LayoutVersion = 'v1' | 'v2' | 'v3'

const AudienceCtx = createContext<PreviewAudience>('auto')
export function usePreviewAudience(): PreviewAudience {
  return useContext(AudienceCtx)
}

const FONT = 'var(--font-redhat), system-ui, sans-serif'

export default function HomeVersionToggle({
  v1,
  v2,
  v3,
  storageKey = 'x9.home.version',
  pageName = 'homepage',
  defaultVersion = 'v2',
}: {
  v1: ReactNode
  v2: ReactNode
  v3?: ReactNode
  storageKey?: string
  pageName?: string
  defaultVersion?: LayoutVersion
}) {
  const [version, setVersion] = useState<LayoutVersion>(defaultVersion)
  const [audience, setAudience] = useState<PreviewAudience>('auto')

  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search)
      const q = sp.get('v')
      const view = sp.get('view')
      if (view === 'out' || view === 'free' || view === 'pro' || view === 'auto') {
        setAudience(view)
      }
      if (q === '3' && v3) {
        setVersion('v3')
        localStorage.setItem(storageKey, 'v3')
        return
      }
      if (q === '2') {
        setVersion('v2')
        localStorage.setItem(storageKey, 'v2')
        return
      }
      if (q === '1') {
        setVersion('v1')
        localStorage.setItem(storageKey, 'v1')
        return
      }
      const saved = localStorage.getItem(storageKey)
      if (saved === 'v3' && v3) setVersion('v3')
      else if (saved === 'v2') setVersion('v2')
      else if (saved === 'v1') setVersion('v1')
    } catch {
      // ignore storage errors in private browsing
    }
  }, [storageKey, v3])

  const choose = (next: LayoutVersion) => {
    setVersion(next)
    try {
      localStorage.setItem(storageKey, next)
    } catch {
      // ignore
    }
  }

  const isV2 = version === 'v2'
  const statusText =
    version === 'v3'
      ? `Viewing ${pageName} V3`
      : isV2
        ? `Viewing V2 ${pageName} redesign`
        : `Viewing current ${pageName}`

  return (
    <AudienceCtx.Provider value={audience}>
      <style>{`
        .hm-vbar {
          background: #EFECE6;
          color: #181715;
          border-bottom: 1px solid #DFDCD4;
          font-family: ${FONT};
        }
        .hm-vbar-in {
          max-width: 1800px;
          margin: 0 auto;
          padding: 8px 16px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px 20px;
          flex-wrap: wrap;
        }
        .hm-vbar-label {
          font-size: 13px;
          font-weight: 700;
          color: #45423C;
        }
        .hm-vcontrols {
          display: flex;
          align-items: center;
          gap: 14px;
          flex-wrap: wrap;
        }
        .hm-vslider {
          position: relative;
          display: inline-grid;
          grid-template-columns: 1fr 1fr;
          align-items: center;
          padding: 3px;
          background: #FFFFFF;
          border: 1px solid #D4CFC6;
          border-radius: 6px;
          min-width: 204px;
        }
        .hm-vslider-thumb {
          position: absolute;
          top: 3px;
          bottom: 3px;
          left: 3px;
          width: calc(50% - 3px);
          background: #181715;
          border-radius: 4px;
          transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), background-color 200ms cubic-bezier(0.22, 1, 0.36, 1);
          pointer-events: none;
        }
        .hm-vslider-thumb[data-pos="v2"] {
          transform: translateX(100%);
          background: #FF5722;
        }
        .hm-vslider-opt {
          position: relative;
          z-index: 1;
          appearance: none;
          border: 0;
          background: transparent;
          padding: 5px 12px;
          font-family: ${FONT};
          font-size: 13px;
          font-weight: 800;
          color: #57534E;
          cursor: pointer;
          text-align: center;
          white-space: nowrap;
          transition: color 180ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .hm-vslider-opt[aria-checked="true"] {
          color: #FFFFFF;
        }
        .hm-vaud {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          color: #57534E;
          font-weight: 700;
        }
        .hm-vaud-select {
          appearance: auto;
          background: #FFFFFF;
          border: 1px solid #D4CFC6;
          border-radius: 6px;
          padding: 5px 10px;
          font-family: ${FONT};
          font-size: 13px;
          font-weight: 700;
          color: #181715;
          cursor: pointer;
        }
        @media (min-width: 1024px) {
          .hm-vbar-in { padding: 8px 32px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .hm-vslider-thumb, .hm-vslider-opt { transition: none; }
        }
      `}</style>
      <div className="hm-vbar" role="region" aria-label="Homepage version comparison">
        <div className="hm-vbar-in">
          <span className="hm-vbar-label">{statusText}</span>
          <div className="hm-vcontrols">
            {isV2 && (
              <label className="hm-vaud">
                <span>View as</span>
                <select
                  className="hm-vaud-select"
                  value={audience}
                  onChange={e => setAudience(e.target.value as PreviewAudience)}
                  aria-label="Preview account state"
                >
                  <option value="auto">Your account (Auto)</option>
                  <option value="out">Signed out visitor</option>
                  <option value="free">Free member</option>
                  <option value="pro">Pro member</option>
                </select>
              </label>
            )}
            <div className="hm-vslider" role="radiogroup" aria-label="Compare current homepage and V2 redesign">
              <span
                aria-hidden="true"
                className="hm-vslider-thumb"
                data-pos={isV2 ? 'v2' : 'v1'}
              />
              <button
                type="button"
                role="radio"
                aria-checked={!isV2}
                className="hm-vslider-opt"
                onClick={() => choose('v1')}
              >
                Current
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={isV2}
                className="hm-vslider-opt"
                onClick={() => choose('v2')}
              >
                V2 redesign
              </button>
            </div>
          </div>
        </div>
      </div>
      {version === 'v3' && v3 ? v3 : isV2 ? v2 : v1}
    </AudienceCtx.Provider>
  )
}
