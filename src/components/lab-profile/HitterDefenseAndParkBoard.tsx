'use client'

// src/components/lab-profile/HitterDefenseAndParkBoard.tsx
//
// Rebuilt Batting Lab Spray, Defense Hit Into, Gap Hitting, Infield Alignment Setup
// & 30-Park Ballpark Overlay board (Cloud SQL only, zero Supabase reads).
// Reuses existing Three.js ParkScene (30 MLB parks) and InfieldMap (perspective infield alignments).

import { useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { C, SANS } from '@/components/team/ui'
import InfieldMap from './InfieldMap'
import { PARK_LIST, type Flight } from './ParkScene'
import type { HitterBattedPayload } from '@/lib/lab-profile/hitter-batted'

const ParkScene = dynamic(() => import('./ParkScene'), {
  ssr: false,
  loading: () => <div style={{ height: 420, borderRadius: 8, background: '#F5F5F7', display: 'grid', placeItems: 'center', color: '#6E6E73', fontSize: 13 }}>Loading 3D Ballpark...</div>,
})

type FlightFilter = 'all' | 'air' | 'hits' | 'hr'

const f3 = (v: number | null) => (v == null ? '-' : v.toFixed(3).replace(/^0/, ''))
const fp = (v: number | null) => (v == null ? '-' : `${(v * 100).toFixed(0)}%`)

export default function HitterDefenseAndParkBoard({
  data,
  name,
}: {
  data: HitterBattedPayload
  name: string
}) {
  const defaultPark = useMemo(
    () => PARK_LIST.find(p => p.teamId === data.homeTeamId) ?? PARK_LIST[0],
    [data.homeTeamId],
  )
  const [parkTeamId, setParkTeamId] = useState<number>(defaultPark.teamId)
  const [flightFilter, setFlightFilter] = useState<FlightFilter>('all')
  const [laneTab, setLaneTab] = useState<'air' | 'ground'>('air')

  const activePark = useMemo(
    () => PARK_LIST.find(p => p.teamId === parkTeamId) ?? defaultPark,
    [parkTeamId, defaultPark],
  )

  const flights: Flight[] = useMemo(() => {
    return data.flights
      .filter(f => {
        if (flightFilter === 'air') return !f.ground
        if (flightFilter === 'hits') return f.hit
        if (flightFilter === 'hr') return f.event === 'home_run'
        return true
      })
      .map(f => ({ x: f.x, y: f.y, angle: f.angle, ground: f.ground, hit: f.hit, dim: false }))
  }, [data.flights, flightFilter])

  const activeParkSim = data.parkRows.find(p => p.teamId === activePark.teamId)
  const lanes = laneTab === 'air' ? data.airLanes : data.groundLanes

  return (
    <div style={{ display: 'grid', gap: 18, fontFamily: SANS, fontVariantNumeric: 'tabular-nums', color: C.ink }}>
      <style>{`
        .st-togs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}
        .st-park{width:100%;height:420px;border:1px solid ${C.line};border-radius:8px;overflow:hidden}
        .im-tabs{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px;margin-bottom:12px}
        .im-tabs button{padding:10px 12px;border:1px solid ${C.line};border-radius:8px;background:#FFFFFF;text-align:left;cursor:pointer;display:grid;gap:3px;font-family:inherit}
        .im-tabs button[aria-pressed=true]{border-color:${C.orange};background:${C.orangeTint}}
        .im-tabs button b{font-size:13px;color:${C.ink}}
        .im-tabs button span{font-size:11.5px;color:${C.mute}}
        .im-tabs button em{font-style:normal;font-weight:800;color:${C.ink}}
        .im-map{border:1px solid ${C.line};border-radius:8px;display:block}
        .ov-seg{display:inline-flex;gap:3px;padding:3px;background:${C.sand};border:1px solid ${C.line};border-radius:8px}
        .ov-seg button{min-height:38px;padding:0 11px;border:0;border-radius:6px;background:transparent;font:inherit;font-size:12px;font-weight:700;color:${C.body};cursor:pointer}
        .ov-seg button[aria-pressed=true]{background:#FFFFFF;color:${C.ink};outline:1px solid ${C.lineStrong}}
        .ov-src{font-size:11.5px;color:${C.mute};margin:10px 0 0;line-height:1.45}
      `}</style>

      {/* 1. Defensive Setup Recommendation Banner */}
      <section style={{ border: `1px solid ${C.line}`, borderTop: `2px solid ${C.blue}`, borderRadius: 8, padding: 18, background: 'linear-gradient(98deg, color-mix(in srgb, #E8622C 4%, #FFFFFF) 0%, #FFFFFF 52%, color-mix(in srgb, #2B6CB0 5%, #FFFFFF) 100%)' }}>
        <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.blueText }}>
          Defensive scouting blueprint · {data.totalBip} balls in play ({data.season})
        </div>
        <h2 style={{ margin: '4px 0 12px', fontSize: 21, fontWeight: 800, letterSpacing: '-.02em' }}>
          How to set up the defense against {name}
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: '#FFFFFF' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.orangeText }}>Recommended Infield</div>
            <div style={{ fontSize: 15, fontWeight: 800, marginTop: 4 }}>{data.recommendation.infieldSet}</div>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: C.body }}>{data.recommendation.infieldReason}</p>
          </div>
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: '#FFFFFF' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.blueText }}>Recommended Outfield</div>
            <div style={{ fontSize: 15, fontWeight: 800, marginTop: 4 }}>{data.recommendation.outfieldSet}</div>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: C.body }}>{data.recommendation.outfieldReason}</p>
          </div>
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: '#FFFFFF' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.ink }}>Gap Hitting (LCF &amp; RCF Alleys)</div>
            <div style={{ fontSize: 15, fontWeight: 800, marginTop: 4 }}>
              {fp(data.gapAirShare)} of air balls · {data.gapXbh} gap XBH
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: C.body }}>{data.recommendation.gapNote}</p>
          </div>
        </div>
      </section>

      {/* 2. Interactive Infield Alignment Map */}
      <section style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 18, background: '#FFFFFF' }}>
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>
            Infield alignment vs MLB baseline
          </div>
          <h3 style={{ margin: '4px 0 2px', fontSize: 18, fontWeight: 800 }}>The infield defenses {name} hits into</h3>
          <p style={{ margin: 0, fontSize: 12.5, color: C.mute }}>
            Tap any alignment card to see how infielders shade and where his hits and outs fall.
          </p>
        </div>
        <InfieldMap
          sets={data.infieldSets}
          balls={data.mapBalls}
          hitter={data.stand === 'L' ? 'L' : data.stand === 'R' ? 'R' : 'all'}
        />
      </section>

      {/* 3. 5-Lane Direction & Gap Hitting + Who Fielded It */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(260px, 1fr)', gap: 16, alignItems: 'start' }}>
        <section style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 16, background: '#FFFFFF', minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.orangeText }}>Directional lanes &amp; gaps</div>
              <h3 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 800 }}>5-Lane Spray Distribution</h3>
            </div>
            <div className="ov-seg" role="group" aria-label="Batted ball group">
              <button type="button" aria-pressed={laneTab === 'air'} onClick={() => setLaneTab('air')}>Air &amp; Gaps ({data.airTotal})</button>
              <button type="button" aria-pressed={laneTab === 'ground'} onClick={() => setLaneTab('ground')}>Grounders ({data.groundTotal})</button>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 11 }}>
                  <th style={{ textAlign: 'left', padding: '7px 6px' }}>Lane</th>
                  <th style={{ textAlign: 'right', padding: '7px 6px' }}>BIP</th>
                  <th style={{ textAlign: 'right', padding: '7px 6px' }}>Share</th>
                  <th style={{ textAlign: 'right', padding: '7px 6px' }}>MLB</th>
                  <th style={{ textAlign: 'right', padding: '7px 6px' }}>XBH / HR</th>
                  <th style={{ textAlign: 'right', padding: '7px 6px' }}>AVG (MLB)</th>
                  <th style={{ textAlign: 'right', padding: '7px 6px' }}>xwOBA</th>
                </tr>
              </thead>
              <tbody>
                {lanes.map(l => {
                  const isGap = laneTab === 'air' && (l.lane === 1 || l.lane === 3)
                  return (
                    <tr key={l.lane} style={{ borderTop: `1px solid ${C.line}`, background: isGap ? 'color-mix(in srgb, #2B6CB0 4%, #FFFFFF)' : '#FFFFFF' }}>
                      <td style={{ padding: '8px 6px', fontWeight: 800, color: isGap ? C.blueText : C.ink }}>{l.label}</td>
                      <td style={{ padding: '8px 6px', textAlign: 'right', color: C.mute }}>{l.n}</td>
                      <td style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 700 }}>{fp(l.share)}</td>
                      <td style={{ padding: '8px 6px', textAlign: 'right', color: C.mute }}>{fp(l.lgShare)}</td>
                      <td style={{ padding: '8px 6px', textAlign: 'right' }}>{l.xbh} / {l.hr}</td>
                      <td style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 700 }}>
                        {f3(l.avg)} <span style={{ color: C.mute, fontWeight: 500 }}>({f3(l.lgAvg)})</span>
                      </td>
                      <td style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 800, color: (l.xwoba ?? 0) >= 0.42 ? C.orangeText : C.ink }}>{f3(l.xwoba)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 16, background: '#FFFFFF' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.blueText }}>Who fielded it</div>
          <h3 style={{ margin: '2px 0 10px', fontSize: 17, fontWeight: 800 }}>Balls by Defensive Position</h3>
          <div style={{ display: 'grid', gap: 8 }}>
            {data.fielders.slice(0, 7).map(f => (
              <div key={f.pos} style={{ padding: '8px 10px', borderRadius: 6, border: `1px solid ${C.line}`, background: C.soft }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <b>{f.label}</b>
                  <span><b>{f.n}</b> balls · {f.hits} H / {f.outs} outs</span>
                </div>
                {f.topFielders.length > 0 && (
                  <div style={{ fontSize: 11.5, color: C.mute, marginTop: 2 }}>
                    Most frequent: {f.topFielders.map(tf => `${tf.name} (${tf.n})`).join(', ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 4. 30-Park 3D Ballpark Overlay & HR Sensitivity */}
      <section style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 18, background: '#FFFFFF' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>
              30-Park Ballpark Overlay · Three.js 3D Stadiums
            </div>
            <h3 style={{ margin: '4px 0 2px', fontSize: 19, fontWeight: 800 }}>
              {activePark.name}: {activeParkSim ? `${activeParkSim.hr} simulated HR (actual ${data.actualHr})` : `${data.actualHr} HR`}
            </h3>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <select
              value={parkTeamId}
              onChange={e => setParkTeamId(Number(e.target.value))}
              aria-label="Choose MLB ballpark"
              style={{ minHeight: 42, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.lineStrong}`, background: '#FFFFFF', fontFamily: 'inherit', fontSize: 13, fontWeight: 700 }}
            >
              {PARK_LIST.map(pk => {
                const sim = data.parkRows.find(r => r.teamId === pk.teamId)
                return (
                  <option key={pk.teamId} value={pk.teamId}>
                    {pk.name} ({sim ? `${sim.hr} HR` : ''})
                  </option>
                )
              })}
            </select>
            <div className="ov-seg" role="group" aria-label="Batted ball filter">
              {([['all', 'All'], ['air', 'Air'], ['hits', 'Hits'], ['hr', 'HR']] as const).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={flightFilter === k} onClick={() => setFlightFilter(k)}>{l}</button>
              ))}
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(260px, 1fr)', gap: 16, alignItems: 'start' }}>
          <ParkScene park={activePark} balls={flights} />

          <div style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 12, maxHeight: 465, overflowY: 'auto' }}>
            <div style={{ fontSize: 12.5, fontWeight: 800, marginBottom: 8 }}>All 30 MLB Parks (Tap to load stadium)</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 10.5 }}>
                  <th style={{ textAlign: 'left', padding: '5px 4px' }}>Park</th>
                  <th style={{ textAlign: 'right', padding: '5px 4px' }}>Sim HR</th>
                  <th style={{ textAlign: 'right', padding: '5px 4px' }}>vs Act</th>
                </tr>
              </thead>
              <tbody>
                {data.parkRows.map(pk => {
                  const on = pk.teamId === activePark.teamId
                  return (
                    <tr
                      key={pk.teamId}
                      onClick={() => setParkTeamId(pk.teamId)}
                      style={{ cursor: 'pointer', borderTop: `1px solid ${C.line}`, background: on ? C.orangeTint : '#FFFFFF' }}
                    >
                      <td style={{ padding: '6px 4px', fontWeight: on ? 800 : 600 }}>
                        {pk.name} <span style={{ color: C.mute }}>({pk.abbrev})</span>
                      </td>
                      <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 800 }}>{pk.hr}</td>
                      <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 700, color: pk.delta > 0 ? C.orangeText : pk.delta < 0 ? C.blueText : C.mute }}>
                        {pk.delta > 0 ? `+${pk.delta}` : String(pk.delta)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  )
}
