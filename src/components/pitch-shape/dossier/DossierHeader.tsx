'use client'
// src/components/pitch-shape/dossier/DossierHeader.tsx
//
// Full-width Pitch Shape Lab Pitcher Header (ProfileHeader DNA inside .psd-body):
//   - Club top border + ballpark wash + ESPN PlayerPhoto + TeamBadge + season line + VAA/Spin/Ext
//   - Follow + Alerts + Compare + Export Card (X card 16:9 / 4:5, Image, CSV, Save, Copy)
//   - Arsenal pitch-type underline strip + MiLB Level/MLB baseline toggle
//   - 2-group KPI strip (Shape & Mechanics | Results vs Shape)
//   - Section underline bar (Overview | MLB Translation | Trends & Shifts | Mechanics | Compare)

import Link from 'next/link'
import type { ReactNode } from 'react'
import PlayerPhoto from '@/components/lab-profile/PlayerPhoto'
import { percentileBand } from '@/components/team/ui'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { ordinal } from '@/lib/ordinal'
import { TeamBadge } from '@/components/front-office/pitching/Avatar'
import type { ShapeDossierData } from '@/lib/pitch-shape/dossier'
import { f1, f2, fmtUnit, int0, pct0 } from './fmt'

export type BaselineMode = 'level' | 'mlb'
export type DossierSection = 'summary' | 'translation' | 'mechanics' | 'matchups' | 'situations' | 'ballparks' | 'trends' | 'compare'

export default function DossierHeader({
  data,
  section,
  onSection,
  shiftCount,
  followSlot,
  actionsSlot,
  onOpenAlerts,
  compareCount,
  onOpenCompare,
  baseline,
  onBaseline,
  pitchHref,
  mapHref,
  classicHref,
  embedded = false,
}: {
  data: ShapeDossierData
  section: DossierSection
  onSection: (s: DossierSection) => void
  shiftCount: number
  followSlot: ReactNode
  actionsSlot: ReactNode
  onOpenAlerts: () => void
  compareCount: number
  onOpenCompare: () => void
  baseline: BaselineMode
  onBaseline: (m: BaselineMode) => void
  pitchHref: (pitchType: string) => string
  mapHref: string
  classicHref: string
  embedded?: boolean
}) {
  const isMilb = data.level !== 'mlb'
  const useMlb = isMilb && baseline === 'mlb'

  const tabs: { id: DossierSection; label: string; badge?: number }[] = [
    { id: 'summary', label: 'Summary' },
    ...(isMilb && data.translation ? [{ id: 'translation' as const, label: 'MLB Translation' }] : []),
    { id: 'mechanics', label: 'Mechanics Map' },
    { id: 'matchups', label: 'Lineup Matchups' },
    ...(!isMilb && data.deepContext ? [{ id: 'situations' as const, label: 'Situations & Leverage' }] : []),
    ...(!isMilb && data.deepContext && data.deepContext.ballparks.length > 0 ? [{ id: 'ballparks' as const, label: 'Ballparks', badge: data.deepContext.ballparks.length }] : []),
    { id: 'trends', label: 'Trends & Levels', badge: shiftCount > 0 ? shiftCount : undefined },
    { id: 'compare', label: 'Compare', badge: compareCount > 0 ? compareCount + 1 : undefined },
  ]

  return (
    <header>
      {!embedded && (
        <div className="sd-toprow">
          <nav className="sd-crumbs" aria-label="Breadcrumb">
            <Link href={mapHref}>← {data.typeName} Dashboard</Link>
            <span>/</span>
            <span>{data.levelShort} {data.season}</span>
            <span>/</span>
            <span>{data.name}</span>
          </nav>
          <div className="sd-crumbs">
            <Link href={`/mlb/lab/pitching-lab/${data.pitcherId}`}>Pitching Lab →</Link>
            <span>·</span>
            <Link href={classicHref}>Classic view</Link>
          </div>
        </div>
      )}

      <div className="sd-stage" style={embedded ? { borderTop: `1px solid #E7E2D8` } : { ['--club' as string]: data.club.color }}>
        {!embedded && data.club.slug && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/images/ballparks/${data.club.slug}.jpg`} alt="" aria-hidden="true" fetchPriority="low" className="sd-park" />
            <div className="sd-wash" />
          </>
        )}

        {embedded ? (
          <div className="sd-hero" style={{ padding: '14px 18px' }}>
            <div className="sd-line" style={{ marginTop: 0 }}>
              <span style={{ fontWeight: 800, color: '#231F1B' }}>Pitch Shape · {data.levelShort} {data.season}</span>
              <span>{data.typeName} <b>{int0(data.spread.pitches)}</b></span>
              {data.approach.spin != null && <span>Spin <b>{int0(data.approach.spin)} rpm</b></span>}
              {data.approach.ext != null && <span>Ext <b>{f2(data.approach.ext)} ft</b></span>}
              {data.approach.vaa != null && <span>VAA <b>{f1(data.approach.vaa)}°</b></span>}
              {data.spread.sdIvb != null && data.spread.sdHb != null && (
                <span>SD <b>±{f1(data.spread.sdIvb)}&quot; / ±{f1(data.spread.sdHb)}&quot;</b></span>
              )}
            </div>
            <div className="sd-acts" data-noexport="1">
              <button type="button" className="sd-btn" onClick={onOpenAlerts}>
                Alerts
              </button>
              <button type="button" className="sd-btn" aria-pressed={section === 'compare'} onClick={onOpenCompare}>
                Compare{compareCount > 0 && <span className="sd-cnt">({compareCount + 1})</span>}
              </button>
              <Link href={mapHref} className="sd-btn">
                League Map ↗
              </Link>
            </div>
          </div>
        ) : (
        <div className="sd-hero">
          <div className="sd-who">
            <PlayerPhoto id={data.pitcherId} name={data.name} color={data.club.color} size={78} />
            <div style={{ minWidth: 0 }}>
              <h1>{data.name}</h1>
              <div className="sd-meta">
                {data.club.id != null && <TeamBadge id={data.club.id} size={18} disc={false} />}
                <span>{data.club.name}</span>
                {data.club.parentAbbr && (
                  <>
                    <span className="sep">·</span>
                    <span>{data.club.parentAbbr} Org</span>
                  </>
                )}
                <span className="sep">·</span>
                <span className="sd-lv">{data.levelShort} {data.season}</span>
                <span className="sep">·</span>
                <span>{data.hand === 'L' ? 'LHP' : 'RHP'}</span>
                {data.role && (
                  <>
                    <span className="sep">·</span>
                    <span style={{ textTransform: 'capitalize' }}>{data.role}</span>
                  </>
                )}
                {data.owned != null && (
                  <>
                    <span className="sep">·</span>
                    <span>ESPN {Math.round(data.owned)}%</span>
                  </>
                )}
              </div>
              <div className="sd-line">
                {data.seasonLine && (
                  <>
                    <span>ERA <b>{f2(data.seasonLine.era)}</b></span>
                    <span>xERA <b>{f2(data.seasonLine.xera)}</b></span>
                    <span>FIP <b>{f2(data.seasonLine.fip)}</b></span>
                    <span>IP <b>{f1(data.seasonLine.ip)}</b></span>
                  </>
                )}
                <span>{data.typeName} <b>{int0(data.spread.pitches)}</b></span>
                {data.approach.spin != null && <span>Spin <b>{int0(data.approach.spin)} rpm</b></span>}
                {data.approach.ext != null && <span>Ext <b>{f2(data.approach.ext)} ft</b></span>}
                {data.approach.vaa != null && <span>VAA <b>{f1(data.approach.vaa)}°</b></span>}
                {data.spread.sdIvb != null && data.spread.sdHb != null && (
                  <span>SD <b>±{f1(data.spread.sdIvb)}" / ±{f1(data.spread.sdHb)}"</b></span>
                )}
              </div>
            </div>
          </div>

          <div className="sd-acts" data-noexport="1">
            {followSlot}
            <button type="button" className="sd-btn" onClick={onOpenAlerts}>
              Alerts
            </button>
            <button type="button" className="sd-btn" aria-pressed={section === 'compare'} onClick={onOpenCompare}>
              Compare{compareCount > 0 && <span className="sd-cnt">({compareCount + 1})</span>}
            </button>
          </div>
        </div>
        )}

        {/* Export Cards (4:5 & 16:9 X Card), Save to My x9Lab, Image, CSV, Copy Link */}
        {actionsSlot && (
          <div className="sd-toolsrow" data-noexport="1">
            {actionsSlot}
          </div>
        )}

        {/* Pitch-type underline selector + MiLB baseline switch */}
        <div className="sd-pitchbar">
          <nav className="sd-pitchtabs" aria-label="Arsenal pitch types">
            {data.arsenal.map(p => {
              const active = p.type === data.type
              const col = pitchColor(p.type)
              if (p.locked) {
                return (
                  <span key={p.type} className="locked" title="Pro">
                    <i className="sd-swatch" style={{ background: col }} />
                    {p.name}
                    <small>{pct0(p.share)} · Pro</small>
                  </span>
                )
              }
              return (
                <Link
                  key={p.type}
                  href={pitchHref(p.type)}
                  aria-current={active ? 'page' : undefined}
                  style={{ ['--pc' as string]: col }}
                >
                  <i className="sd-swatch" style={{ background: col }} />
                  {p.name}
                  <small>{pct0(p.share)} · {int0(p.pitches)}</small>
                </Link>
              )
            })}
          </nav>

          {isMilb && data.translation && (
            <div className="sd-seg" role="group" aria-label="Baseline">
              <button type="button" aria-pressed={baseline === 'level'} onClick={() => onBaseline('level')}>
                {data.levelShort}
              </button>
              <button type="button" aria-pressed={baseline === 'mlb'} onClick={() => onBaseline('mlb')}>
                MLB Translation
              </button>
            </div>
          )}
        </div>

        {/* 2-Group KPI Strip */}
        <div className="sd-strip">
          <div className="g0">
            <div className="gh">
              {data.typeName} Shape · {useMlb ? `vs MLB ${data.hand}HP` : `vs ${data.levelShort} ${data.hand}HP`}
            </div>
            <div className="cells">
              {data.shapeMetrics.slice(0, 6).map(m => {
                const pct = useMlb && m.mlbPct !== undefined ? m.mlbPct : m.pct
                const lg = useMlb && m.mlbLeague !== undefined ? m.mlbLeague : m.league
                const tone = pct == null ? null : percentileBand(pct)
                return (
                  <div key={m.key} className="cell">
                    <span className="l">{m.label}</span>
                    <span className="v">
                      {fmtUnit(m.value, m.unit)}
                      {m.unit !== '°' && m.unit !== '%' && m.unit !== 'woba' && m.unit !== 'runs' && (
                        <span className="u">{m.unit}</span>
                      )}
                    </span>
                    <span className="p" style={tone ? { background: tone.bg, color: tone.fg } : undefined}>
                      {pct == null ? '\u00a0' : ordinal(pct)}
                    </span>
                    <span className="m">{lg == null ? '\u00a0' : `med ${fmtUnit(lg, m.unit)}`}</span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="g1">
            <div className="gh">
              Results · {useMlb ? 'vs MLB Shape (±1")' : `vs ${data.levelShort} Shape (±1")`}
            </div>
            <div className="cells">
              {data.resultMetrics.map(m => {
                const tone = m.pct == null ? null : percentileBand(m.pct)
                const ref = useMlb && m.mlbLeague !== undefined ? m.mlbLeague : m.league
                return (
                  <div key={m.key} className={`cell${m.thin ? ' thin' : ''}`}>
                    <span className="l">{m.label}</span>
                    <span className="v">{fmtUnit(m.value, m.unit)}</span>
                    <span className="p" style={tone ? { background: tone.bg, color: tone.fg } : undefined}>
                      {m.pct == null ? '\u00a0' : ordinal(m.pct)}
                    </span>
                    <span className="m">
                      {ref != null ? `${useMlb ? 'mlb' : 'lg'} ${fmtUnit(ref, m.unit)}` : '\u00a0'}
                      {m.n != null && m.n > 0 ? ` · n=${int0(m.n)}` : ''}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
        {/* Section Underline Navigation (flush inside header stage for crisp alignment) */}
        <div className="sd-secbar">
          <nav className="sd-sectabs" aria-label="Pitch Shape Dossier sections">
            {tabs.map(t => (
              <button
                key={t.id}
                type="button"
                aria-current={section === t.id ? 'page' : undefined}
                onClick={() => onSection(t.id)}
              >
                <span>{t.label}</span>
                {t.badge != null && <span className="n">{t.badge}</span>}
              </button>
            ))}
          </nav>
        </div>
      </div>
    </header>
  )
}
