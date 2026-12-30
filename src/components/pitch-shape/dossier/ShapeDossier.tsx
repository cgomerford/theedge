'use client'
// src/components/pitch-shape/dossier/ShapeDossier.tsx
//
// Full-width Pitch Shape Lab Selected Pitcher Dossier living natively inside .psd-body.
// Structured as a low-scroll, 5-second visual story across focused front-office tabs:
//   Summary | (MLB Translation) | Mechanics Map | Situations & Leverage | Ballparks | Trends & Levels | Compare

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import FollowRulesDialog from '@/components/signup/FollowRulesDialog'
import { useTabShareCard, type TabShareCardSpec } from '@/components/lab-profile/TabShareContext'
import type { MapData, Measure } from '@/components/pitch-shape/dash/mapData'
import type { ShapeDossierData } from '@/lib/pitch-shape/dossier'
import { DOSSIER_CSS } from './dossierCss'
import DossierHeader, { type BaselineMode, type DossierSection } from './DossierHeader'
import OverviewPanels from './OverviewPanels'
import MechanicsMapPanel from './MechanicsMapPanel'
import MatchupsPanel from './MatchupsPanel'
import SituationsPanel from './SituationsPanel'
import BallparksPanel from './BallparksPanel'
import TrendsPanel from './TrendsPanel'
import ComparePanel from './ComparePanel'
import TranslationPanel from './TranslationPanel'

export default function ShapeDossier({
  data,
  isPro,
  measure,
  mapScale,
  mapSlot,
  followSlot,
  actionsSlot,
  pitchHrefTemplate,
  pitcherHrefTemplate,
  mlbPitcherHrefTemplate,
  shapeHrefTemplate,
  mapHref,
  classicHref,
  embedded = false,
}: {
  data: ShapeDossierData
  isPro: boolean
  measure: Measure
  mapScale: MapData['scale'] | null
  mapSlot: ReactNode
  followSlot: ReactNode
  actionsSlot: ReactNode
  pitchHrefTemplate: string
  pitcherHrefTemplate: string
  mlbPitcherHrefTemplate: string
  shapeHrefTemplate: string
  mapHref: string
  classicHref: string
  embedded?: boolean
}) {
  const isMilb = data.level !== 'mlb'
  const [section, setSection] = useState<DossierSection>('summary')
  const [baseline, setBaseline] = useState<BaselineMode>(isMilb ? 'mlb' : 'level')
  const [compareIds, setCompareIds] = useState<number[]>(() =>
    data.similarComps[0] ? [data.similarComps[0].id] : [],
  )
  const [alertsOpen, setAlertsOpen] = useState(false)

  const shareSpec = useMemo<TabShareCardSpec>(() => {
    const sm = (k: string) => data.shapeMetrics.find(m => m.key === k)
    const rm = (k: string) => data.resultMetrics.find(m => m.key === k)
    const velo = sm('velo')
    const ivb = sm('ivb')
    const hb = sm('hb')
    const whiff = rm('whiff')
    const clamp01 = (x: number) => Math.max(0.06, Math.min(0.94, x))
    const dumbbellRows = data.gapTable
      .filter(g => g.key === 'whiff' || g.key === 'runs' || g.key === 'xwoba' || g.key === 'woba')
      .map(g => {
        const vals = [g.own, g.shape, g.league].filter((v): v is number => v != null)
        const minV = vals.length ? Math.min(...vals) : 0
        const maxV = vals.length ? Math.max(...vals) : 1
        const span = Math.max(g.key === 'runs' ? 1.5 : g.key === 'whiff' ? 0.12 : 0.08, (maxV - minV) * 1.45)
        const mid = (minV + maxV) / 2
        const pos = (v: number | null) => {
          if (v == null) return 0.5
          const raw = (v - (mid - span / 2)) / span
          return clamp01(g.lowerBetter ? 1 - raw : raw)
        }
        const fmt = (v: number | null) =>
          v == null
            ? '–'
            : g.key === 'whiff'
              ? `${(v * 100).toFixed(1)}%`
              : g.key === 'runs'
                ? `${v >= 0 ? '+' : ''}${v.toFixed(2)}`
                : v.toFixed(3).replace(/^0/, '')
        const better = g.rawGap != null ? g.rawGap >= 0 : true
        return {
          label: g.label,
          ownText: fmt(g.own),
          shapeText: fmt(g.shape),
          leagueText: fmt(g.league),
          ownPos: pos(g.own),
          shapePos: pos(g.shape),
          leaguePos: pos(g.league),
          better,
        }
      })
    return {
      tabKey: `shape-${data.type}`,
      tabLabel: `Pitch Shape · ${data.typeName}`,
      headline: `${data.typeName} movement shape vs MLB shape-expected outcomes.`,
      season: data.season,
      sampleNote: `${data.spread.pitches.toLocaleString('en-US')} ${data.typeName} pitches · ${data.levelShort} ${data.season} · Baseball Savant`,
      kpis: [
        { label: 'Velocity', value: velo?.value != null ? `${velo.value.toFixed(1)} mph` : '–', sub: velo?.league != null ? `lg ${velo.league.toFixed(1)}` : undefined, pct: velo?.pct },
        { label: 'Ride (IVB)', value: ivb?.value != null ? `${ivb.value.toFixed(1)}"` : '–', sub: ivb?.league != null ? `lg ${ivb.league.toFixed(1)}"` : undefined, pct: ivb?.pct },
        { label: 'Run (HB)', value: hb?.value != null ? `${hb.value.toFixed(1)}"` : '–', sub: hb?.league != null ? `lg ${hb.league.toFixed(1)}"` : undefined, pct: hb?.pct },
        { label: 'Whiff %', value: whiff?.value != null ? `${(whiff.value * 100).toFixed(1)}%` : '–', sub: whiff?.league != null ? `lg ${(whiff.league * 100).toFixed(1)}%` : undefined, pct: whiff?.pct, accent: 'blue' },
      ],
      visual: {
        kind: 'dumbbells',
        title: `${data.typeName}: Actual vs Shape Expected`,
        subtitle: 'Right = better for pitcher across Whiff%, Runs/100, xwOBA, and wOBA',
        rows: dumbbellRows,
      },
      highlights: [
        { label: 'Arm angle', value: sm('slot')?.value != null ? `${sm('slot')!.value!.toFixed(0)}°` : '–', tone: 'blue' },
        { label: 'Extension', value: data.approach.ext != null ? `${data.approach.ext.toFixed(1)} ft` : '–' },
        { label: 'Overall K% / xERA', value: data.statcastReality?.kPct != null ? `${data.statcastReality.kPct.toFixed(1)}% · ${data.statcastReality.xera?.toFixed(2) ?? '–'}` : '–' },
      ],
    }
  }, [data])
  useTabShareCard(shareSpec)

  useEffect(() => {
    const h = window.location.hash.replace('#', '')
    if (
      h === 'summary' ||
      h === 'mechanics' ||
      h === 'matchups' ||
      h === 'situations' ||
      h === 'ballparks' ||
      h === 'trends' ||
      h === 'compare' ||
      (h === 'translation' && isMilb)
    ) {
      setSection(h)
    }
  }, [isMilb])

  const go = (next: DossierSection) => {
    setSection(next)
    try {
      window.history.replaceState(null, '', `#${next}`)
    } catch {
      /* ignore */
    }
  }

  const toggleCompare = (id: number) => {
    setCompareIds(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id)
      if (prev.length >= 3) return prev
      return [...prev, id]
    })
  }

  const pitchHref = (t: string) => pitchHrefTemplate.replace('__T__', t)
  const pitcherHref = (id: number, targetLevel?: 'mlb') =>
    (targetLevel === 'mlb' ? mlbPitcherHrefTemplate : pitcherHrefTemplate).replace('__ID__', String(id))
  const shapeHref = (hb: number, ivb: number) =>
    shapeHrefTemplate.replace('__HB__', String(hb)).replace('__IVB__', String(ivb))

  const shiftCount = data.inflections.length + data.changes.filter(c => c.flagged.length > 0).length + data.usageShifts.length

  return (
    <div className="sd-wrap">
      <style>{DOSSIER_CSS}</style>

      <DossierHeader
        data={data}
        section={section}
        onSection={go}
        shiftCount={shiftCount}
        followSlot={followSlot}
        actionsSlot={actionsSlot}
        onOpenAlerts={() => setAlertsOpen(true)}
        compareCount={compareIds.length}
        onOpenCompare={() => go('compare')}
        baseline={baseline}
        onBaseline={setBaseline}
        pitchHref={pitchHref}
        mapHref={mapHref}
        classicHref={classicHref}
        embedded={embedded}
      />

      <div className="sd-main">
        {section === 'summary' && (
          <OverviewPanels
            data={data}
            mapSlot={mapSlot}
            mapScale={mapScale}
            measure={measure}
            baseline={baseline}
            compareIds={compareIds}
            onToggleCompare={toggleCompare}
            onNavigate={go}
            pitcherHref={pitcherHref}
            shapeHref={shapeHref}
          />
        )}

        {section === 'translation' && isMilb && data.translation && (
          <TranslationPanel
            data={data}
            compareIds={compareIds}
            onToggleCompare={toggleCompare}
            pitcherHref={pitcherHref}
          />
        )}

        {section === 'mechanics' && (
          <MechanicsMapPanel
            data={data}
            compareIds={compareIds}
            onToggleCompare={toggleCompare}
            pitcherHref={pitcherHref}
          />
        )}

        {section === 'matchups' && <MatchupsPanel data={data} initialMatchup={data.initialMatchup} />}

        {section === 'situations' && <SituationsPanel data={data} />}

        {section === 'ballparks' && <BallparksPanel data={data} />}

        {section === 'trends' && <TrendsPanel data={data} />}

        {section === 'compare' && (
          <ComparePanel
            data={data}
            compareIds={compareIds}
            onToggleCompare={toggleCompare}
            pitcherHref={pitcherHref}
          />
        )}
      </div>

      {alertsOpen && (
        <FollowRulesDialog
          playerId={data.pitcherId}
          playerName={data.name}
          isPro={isPro}
          onClose={() => setAlertsOpen(false)}
        />
      )}
    </div>
  )
}
