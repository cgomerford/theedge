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
}: {
  v1: ReactNode
  v2: ReactNode
  v3?: ReactNode
  storageKey?: string
  pageName?: string
}) {
  const [version, setVersion] = useState<LayoutVersion>('v1')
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

  const labelText =
    version === 'v3'
      ? `Previewing ${pageName} V3 (Studio Concept)`
      : version === 'v2'
        ? `Previewing ${pageName} V2`
        : `Viewing current ${pageName}`

  return (
    <AudienceCtx.Provider value={audience}>
      <style>{`
        .hm-vbar {
          background: #FFFFFF;
          color: #1A1A1A;
          border-bottom: 1px solid #E7E2D8;
          font-family: ${FONT};
        }
        .hm-vbar-in {
          max-width: 1800px;
          margin: 0 auto;
          padding: 8px 16px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px 18px;
          flex-wrap: wrap;
        }
        .hm-vbar-label {
          font-size: 12.5px;
          font-weight: 700;
          color: #5B5347;
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        .hm-vbar-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #FF5722;
          display: inline-block;
        }
        .hm-vcontrols {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }
        .hm-vseg {
          display: inline-flex;
          gap: 2px;
          padding: 2px;
          background: #FAF8F3;
          border: 1px solid #E7E2D8;
          border-radius: 6px;
        }
        .hm-vbtn {
          appearance: none;
          border: 0;
          border-radius: 4px;
          padding: 5px 11px;
          font-family: ${FONT};
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
          background: transparent;
          color: #5B5347;
          transition: background .15s, color .15s;
          white-space: nowrap;
        }
        .hm-vbtn:hover { color: #1A1A1A; }
        .hm-vbtn[aria-pressed="true"] {
          background: #FF5722;
          color: #FFFFFF;
        }
        .hm-vbtn-sub[aria-pressed="true"] {
          background: #FFF0EB;
          color: #FF5722;
          box-shadow: inset 0 0 0 1px #FF5722;
        }
        @media (min-width: 1024px) {
          .hm-vbar-in { padding: 8px 32px; }
        }
      `}</style>
      <div className="hm-vbar" role="region" aria-label="Layout version switcher">
        <div className="hm-vbar-in">
          <span className="hm-vbar-label">
            <span className="hm-vbar-dot" aria-hidden="true" />
            {labelText}
          </span>
          <div className="hm-vcontrols">
            {(version === 'v2' || version === 'v3') && (
              <div className="hm-vseg" role="group" aria-label="Preview account state">
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'out', label: 'Signed out' },
                    { id: 'free', label: 'Free' },
                    { id: 'pro', label: 'Pro GM' },
                  ] as const
                ).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    className="hm-vbtn hm-vbtn-sub"
                    aria-pressed={audience === opt.id}
                    onClick={() => setAudience(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
            <div className="hm-vseg" role="group" aria-label="Switch layout version">
              <button
                type="button"
                className="hm-vbtn"
                aria-pressed={version === 'v1'}
                onClick={() => choose('v1')}
              >
                Current
              </button>
              <button
                type="button"
                className="hm-vbtn"
                aria-pressed={version === 'v2'}
                onClick={() => choose('v2')}
              >
                V2
              </button>
              {v3 && (
                <button
                  type="button"
                  className="hm-vbtn"
                  aria-pressed={version === 'v3'}
                  onClick={() => choose('v3')}
                >
                  V3
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      {version === 'v3' && v3 ? v3 : version === 'v2' ? v2 : v1}
    </AudienceCtx.Provider>
  )
}
