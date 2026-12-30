'use client'

// src/components/labs/StatcastTabView.tsx
//
// Full Statcast tab for both Pitching Lab and Batting Lab.
// Shows:
//   1. MLB Percentile Rankings (0–99 horizontal diverging bars, grouped into clear baseball buckets)
//   2. Complete raw Statcast metric cards (Expected, Contact/Power or Stuff/Command, Batted Ball, Discipline/Speed)
//   3. Pitch-by-pitch Statcast Arsenal breakdown table (pitchers, with sticky first column for 360px mobile)
//   4. Year-by-year Statcast history (StatcastHistoryPanel)

import { useEffect, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import { labJson } from '@/lib/lab-log'
import type { BatterStatcastFull, PitcherStatcastFull, PitchInArsenal } from '@/lib/player-statcast-full'
import StatcastHistoryPanel from '@/components/player/StatcastHistoryPanel'

type PctRow = {
  label: string
  raw: string
  pct: number | null
}

type MetricTile = {
  label: string
  value: string
  sub?: string
}

const fmt3 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(3).replace(/^0/, ''))
const fmt2 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(2))
const fmt1 = (v: number | null | undefined, suffix = '') => (v == null || !Number.isFinite(v) ? '–' : `${v.toFixed(1)}${suffix}`)
const fmt0 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : String(Math.round(v)))

function pctTone(pct: number | null): { bar: string; text: string; bg: string } {
  if (pct == null) return { bar: C.stone, text: C.mute, bg: C.sand }
  if (pct >= 90) return { bar: C.orangeText, text: C.orangeText, bg: C.orangeTint }
  if (pct >= 67) return { bar: C.orange, text: C.orangeText, bg: C.orangeTint }
  if (pct >= 34) return { bar: C.stone, text: C.body, bg: C.sand }
  if (pct >= 10) return { bar: C.blue, text: C.blueText, bg: C.blueTint }
  return { bar: C.blueText, text: C.blueText, bg: C.blueTint }
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`
}

function PercentileBucket({ title, rows }: { title: string; rows: PctRow[] }) {
  return (
    <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 16 }}>
      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orange, marginBottom: 12 }}>
        {title}
      </div>
      <div style={{ display: 'grid', gap: 10 }}>
        {rows.map(r => {
          const p = r.pct == null ? null : Math.max(0, Math.min(99, Math.round(r.pct)))
          const tone = pctTone(p)
          return (
            <div key={r.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(112px, 1.15fr) 64px minmax(80px, 1.4fr) 48px', alignItems: 'center', gap: 10, fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>{r.label}</span>
              <span style={{ fontSize: 13, fontWeight: 800, color: C.ink, textAlign: 'right' }}>{r.raw}</span>
              <div style={{ position: 'relative', height: 10, background: C.sand, borderRadius: 6, overflow: 'hidden' }}>
                <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: C.lineStrong, zIndex: 1 }} />
                {p != null && (
                  <div style={{ width: `${Math.max(4, p)}%`, height: '100%', background: tone.bar, borderRadius: 6 }} />
                )}
              </div>
              <span style={{ fontSize: 11, fontWeight: 800, textAlign: 'right', color: tone.text }}>
                {p == null ? '–' : ordinal(p)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function MetricGroupCard({ title, items }: { title: string; items: MetricTile[] }) {
  return (
    <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 16 }}>
      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.mute, marginBottom: 12 }}>
        {title}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8, fontVariantNumeric: 'tabular-nums' }}>
        {items.map(it => (
          <div key={it.label} style={{ padding: '10px 12px', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }}>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute }}>{it.label}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: C.ink, marginTop: 2, lineHeight: 1.1 }}>{it.value}</div>
            {it.sub && <div style={{ fontSize: 10, color: C.faint, marginTop: 2 }}>{it.sub}</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

function ArsenalStatcastTable({ rows }: { rows: PitchInArsenal[] }) {
  if (!rows.length) return null
  return (
    <section style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 16 }}>
      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orange, marginBottom: 4 }}>
        Pitch-by-pitch Statcast breakdown
      </div>
      <p style={{ margin: '0 0 12px', fontSize: 13, color: C.mute }}>
        Expected damage, whiff rate, hard-hit rate, and runs saved per 100 pitches for every pitch type (min 10 thrown).
      </p>
      <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, fontVariantNumeric: 'tabular-nums', color: C.body, minWidth: 720 }}>
          <thead>
            <tr style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: C.mute, background: C.sand }}>
              <th style={{ position: 'sticky', left: 0, background: C.sand, textAlign: 'left', padding: '8px 10px' }}>Pitch</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>Usage</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>Whiff%</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>K%</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>BA</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>xBA</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>SLG</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>xSLG</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>wOBA</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>xwOBA</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>Hard-Hit%</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>RV/100</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const rv = r.run_value_per_100
              return (
                <tr key={r.pitch_type} style={{ borderTop: `1px solid ${C.line}` }}>
                  <td style={{ position: 'sticky', left: 0, background: C.card, padding: '9px 10px', fontWeight: 800, color: C.ink, whiteSpace: 'nowrap' }}>
                    {r.pitch_name || r.pitch_type}
                  </td>
                  <td style={{ textAlign: 'right', padding: '9px 8px' }}>{fmt1(r.usage_pct, '%')}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px', fontWeight: 700, color: C.ink }}>{fmt1(r.whiff_pct, '%')}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px' }}>{fmt1(r.k_pct, '%')}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px' }}>{fmt3(r.ba_against)}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px' }}>{fmt3(r.xba_against)}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px' }}>{fmt3(r.slg_against)}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px' }}>{fmt3(r.xslg_against)}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px' }}>{fmt3(r.woba_against)}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px', fontWeight: 800, color: C.ink }}>{fmt3(r.xwoba)}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px' }}>{fmt1(r.hard_hit_pct, '%')}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px', fontWeight: 800, color: rv == null ? C.mute : rv > 0 ? C.orangeText : rv < 0 ? C.blueText : C.body }}>
                    {rv == null ? '–' : `${rv > 0 ? '+' : ''}${rv.toFixed(1)}`}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default function StatcastTabView({
  playerId,
  role,
  playerName,
}: {
  playerId: number
  role: 'pitcher' | 'batter'
  playerName?: string
}) {
  const [data, setData] = useState<PitcherStatcastFull | BatterStatcastFull | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let off = false
    setData(null)
    setFailed(false)
    labJson<PitcherStatcastFull | BatterStatcastFull>(`/api/player/statcast-full/${playerId}?type=${role}`)
      .then(j => { if (!off) setData(j) })
      .catch(() => { if (!off) setFailed(true) })
    return () => { off = true }
  }, [playerId, role])

  if (failed) {
    return (
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 24, fontSize: 14, color: C.mute }}>
        Could not load Statcast metrics right now.
      </div>
    )
  }

  if (!data) {
    return (
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 24, fontSize: 14, color: C.mute }}>
        Loading full Statcast profile…
      </div>
    )
  }

  const season = new Date().getFullYear()

  if (role === 'pitcher') {
    const p = data as PitcherStatcastFull
    const buckets: { title: string; rows: PctRow[] }[] = [
      {
        title: 'Run prevention & expected',
        rows: [
          { label: 'xERA', raw: fmt2(p.xera), pct: p.ranks.xera },
          { label: 'xwOBA against', raw: fmt3(p.xwoba), pct: p.ranks.xwoba },
          { label: 'xBA against', raw: fmt3(p.xba), pct: p.ranks.xba },
          { label: 'xSLG against', raw: fmt3(p.xslg), pct: p.ranks.xslg },
        ],
      },
      {
        title: 'Stuff & strikeouts',
        rows: [
          { label: 'Fastball velo', raw: fmt1(p.avg_fastball_velo, ' mph'), pct: p.ranks.fastball_velo },
          { label: 'Whiff%', raw: fmt1(p.whiff_pct, '%'), pct: p.ranks.whiff_pct },
          { label: 'K%', raw: fmt1(p.k_pct, '%'), pct: p.ranks.k_pct },
          { label: 'Chase%', raw: fmt1(p.chase_pct, '%'), pct: p.ranks.chase_pct },
          { label: 'Extension', raw: p.ranks.extension != null ? `${ordinal(Math.round(p.ranks.extension))}` : '–', pct: p.ranks.extension },
        ],
      },
      {
        title: 'Command & contact management',
        rows: [
          { label: 'BB%', raw: fmt1(p.bb_pct, '%'), pct: p.ranks.bb_pct },
          { label: 'Barrel% allowed', raw: fmt1(p.barrel_pct_allowed, '%'), pct: p.ranks.barrel_pct },
          { label: 'Hard-Hit% allowed', raw: fmt1(p.hard_hit_pct_allowed, '%'), pct: p.ranks.hard_hit_pct },
          { label: 'Groundball%', raw: fmt1(p.gb_pct, '%'), pct: p.ranks.gb_pct },
        ],
      },
    ]

    return (
      <div style={{ display: 'grid', gap: 16, fontFamily: SANS }}>
        <style>{`
          .sc-pct-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
          .sc-raw-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
          @media (max-width: 960px) { .sc-pct-grid { grid-template-columns: minmax(0, 1fr); } .sc-raw-grid { grid-template-columns: minmax(0, 1fr); } }
        `}</style>
        <div>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orange }}>
            Statcast profile · {season}
          </div>
          <h2 style={{ margin: '4px 0 4px', fontSize: 26, fontWeight: 800, letterSpacing: '-0.015em', color: C.ink }}>
            {playerName ? `${playerName} Statcast metrics` : 'Full Statcast metrics'}
          </h2>
          <p style={{ margin: 0, fontSize: 13, color: C.body }}>
            MLB percentile bars (0–99, higher is always better; 50th percentile tick marks league average) paired with every raw Statcast measure.
          </p>
        </div>

        <div className="sc-pct-grid">
          {buckets.map(b => <PercentileBucket key={b.title} title={b.title} rows={b.rows} />)}
        </div>

        <div className="sc-raw-grid">
          <MetricGroupCard
            title="Expected & run prevention"
            items={[
              { label: 'xERA', value: fmt2(p.xera) },
              { label: 'xwOBA', value: fmt3(p.xwoba) },
              { label: 'xBA', value: fmt3(p.xba) },
              { label: 'xSLG', value: fmt3(p.xslg) },
              { label: 'K%', value: fmt1(p.k_pct, '%') },
              { label: 'BB%', value: fmt1(p.bb_pct, '%') },
              { label: 'K−BB%', value: fmt1(p.k_bb_pct, '%') },
              { label: 'Whiff%', value: fmt1(p.whiff_pct, '%') },
            ]}
          />
          <MetricGroupCard
            title="Velocity & batted-ball contact"
            items={[
              { label: 'FB Velo', value: fmt1(p.avg_fastball_velo, ' mph') },
              { label: 'Hard-Hit%', value: fmt1(p.hard_hit_pct_allowed, '%') },
              { label: 'Barrel%', value: fmt1(p.barrel_pct_allowed, '%') },
              { label: 'GB%', value: fmt1(p.gb_pct, '%') },
              { label: 'FB%', value: fmt1(p.fb_pct, '%') },
              { label: 'Chase%', value: fmt1(p.chase_pct, '%') },
            ]}
          />
        </div>

        <ArsenalStatcastTable rows={p.arsenal} />

        <StatcastHistoryPanel playerId={playerId} subject="pitcher" color={C.orange} />
      </div>
    )
  }

  // Batter Statcast tab
  const b = data as BatterStatcastFull
  const buckets: { title: string; rows: PctRow[] }[] = [
    {
      title: 'Expected hitting stats',
      rows: [
        { label: 'xwOBA', raw: fmt3(b.xwoba), pct: b.ranks.xwoba },
        { label: 'xBA', raw: fmt3(b.xba), pct: b.ranks.xba },
        { label: 'xSLG', raw: fmt3(b.xslg), pct: b.ranks.xslg },
      ],
    },
    {
      title: 'Contact & power',
      rows: [
        { label: 'Avg Exit Velo', raw: fmt1(b.avg_exit_velocity, ' mph'), pct: b.ranks.exit_velocity },
        { label: 'Barrel%', raw: fmt1(b.barrel_pct, '%'), pct: b.ranks.barrel_pct },
        { label: 'Hard-Hit%', raw: fmt1(b.hard_hit_pct, '%'), pct: b.ranks.hard_hit_pct },
      ],
    },
    {
      title: 'Plate discipline & speed',
      rows: [
        { label: 'Chase%', raw: fmt1(b.chase_pct, '%'), pct: b.ranks.chase_pct },
        { label: 'Whiff%', raw: fmt1(b.whiff_pct, '%'), pct: b.ranks.whiff_pct },
        { label: 'K%', raw: b.ranks.k_pct != null ? `${ordinal(Math.round(b.ranks.k_pct))}` : '–', pct: b.ranks.k_pct },
        { label: 'BB%', raw: b.ranks.bb_pct != null ? `${ordinal(Math.round(b.ranks.bb_pct))}` : '–', pct: b.ranks.bb_pct },
        { label: 'Sprint Speed', raw: fmt1(b.sprint_speed, ' ft/s'), pct: b.ranks.sprint_speed },
      ],
    },
  ]

  return (
    <div style={{ display: 'grid', gap: 16, fontFamily: SANS }}>
      <style>{`
        .sc-pct-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
        .sc-raw-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
        @media (max-width: 960px) { .sc-pct-grid { grid-template-columns: minmax(0, 1fr); } .sc-raw-grid { grid-template-columns: minmax(0, 1fr); } }
      `}</style>
      <div>
        <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orange }}>
          Statcast profile · {season}
        </div>
        <h2 style={{ margin: '4px 0 4px', fontSize: 26, fontWeight: 800, letterSpacing: '-0.015em', color: C.ink }}>
          {playerName ? `${playerName} Statcast metrics` : 'Full Statcast metrics'}
        </h2>
        <p style={{ margin: 0, fontSize: 13, color: C.body }}>
          MLB percentile bars (0–99, higher is always better; 50th percentile tick marks league average) paired with every raw Statcast measure.
        </p>
      </div>

      <div className="sc-pct-grid">
        {buckets.map(bk => <PercentileBucket key={bk.title} title={bk.title} rows={bk.rows} />)}
      </div>

      <div className="sc-raw-grid">
        <MetricGroupCard
          title="Expected statistics"
          items={[
            { label: 'xwOBA', value: fmt3(b.xwoba) },
            { label: 'xBA', value: fmt3(b.xba) },
            { label: 'xSLG', value: fmt3(b.xslg) },
            { label: 'xISO', value: fmt3(b.xiso) },
            { label: 'xBABIP', value: fmt3(b.xbabip) },
            { label: 'xwOBAcon', value: fmt3(b.xwobacon) },
          ]}
        />
        <MetricGroupCard
          title="Contact quality"
          items={[
            { label: 'Avg Exit Velo', value: fmt1(b.avg_exit_velocity, ' mph') },
            { label: 'Max Exit Velo', value: fmt1(b.max_exit_velocity, ' mph') },
            { label: 'Barrel%', value: fmt1(b.barrel_pct, '%') },
            { label: 'Barrel / BBE', value: fmt1(b.barrel_per_bbe, '%') },
            { label: 'Hard-Hit%', value: fmt1(b.hard_hit_pct, '%') },
            { label: 'Sweet-Spot%', value: fmt1(b.sweet_spot_pct, '%') },
            { label: 'Avg Launch Angle', value: fmt1(b.avg_launch_angle, '°') },
          ]}
        />
        <MetricGroupCard
          title="Batted-ball profile & spray"
          items={[
            { label: 'GB%', value: fmt1(b.gb_pct, '%') },
            { label: 'LD%', value: fmt1(b.ld_pct, '%') },
            { label: 'FB%', value: fmt1(b.fb_pct, '%') },
            { label: 'Popup%', value: fmt1(b.popup_pct, '%') },
            { label: 'Pull%', value: fmt1(b.pull_pct, '%') },
            { label: 'Straight%', value: fmt1(b.straight_pct, '%') },
            { label: 'Oppo%', value: fmt1(b.oppo_pct, '%') },
          ]}
        />
        <MetricGroupCard
          title="Discipline & running speed"
          items={[
            { label: 'Whiff%', value: fmt1(b.whiff_pct, '%') },
            { label: 'Chase%', value: fmt1(b.chase_pct, '%') },
            { label: 'Zone Contact%', value: fmt1(b.zone_contact_pct, '%') },
            { label: 'O-Zone Contact%', value: fmt1(b.oz_contact_pct, '%') },
            { label: 'Sprint Speed', value: fmt1(b.sprint_speed, ' ft/s') },
            { label: 'Bolts (30+ ft/s)', value: fmt0(b.bolts) },
          ]}
        />
      </div>

      <StatcastHistoryPanel playerId={playerId} subject="batter" color={C.orange} />
    </div>
  )
}
