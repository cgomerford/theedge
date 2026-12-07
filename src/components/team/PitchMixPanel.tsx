// src/components/team/PitchMixPanel.tsx
//
// "What they throw": the current staff's pitch mix vs the league, whiff and
// velocity by pitch type, and each starter's own arsenal. Async server
// component streamed in via <Suspense>.

import type { Team } from '@/lib/teams'
import { Headshot } from '@/components/home/Logo'
import { ProGateView } from '@/components/pro/ProGateView'
import { ArsenalPreview } from '@/components/pro/previews'
import type { ViewerTier } from '@/lib/require-pro-types'
import { getTeamArsenal, type PitcherLine } from '@/lib/team-profile'
import { PITCH_NAMES } from '@/lib/team-profile/roster'
import { Card, Empty, Foot, StackedBar, C, SANS } from './ui'
import { PITCH_COLOR } from '@/lib/lab/pitch-meta'

const GROUP_COLOR = { Fastball: C.orange, Breaking: C.blue, Offspeed: C.stone } as const

export default async function PitchMixPanel({
  team,
  season,
  pitchers,
  starters,
  viewerTier,
}: {
  team: Team
  season: number
  pitchers: PitcherLine[]
  starters: PitcherLine[]
  viewerTier: ViewerTier
}) {
  const a = await getTeamArsenal(pitchers.map(p => p.id), season)
  if (!a) {
    return (
      <Card title="What they throw">
        <Empty>Pitch-mix data isn&apos;t available for this staff yet.</Empty>
      </Card>
    )
  }
  const maxPct = Math.max(1, ...a.types.flatMap(t => [t.teamPct, t.leaguePct]))
  const fb = a.groups.find(g => g.group === 'Fastball')

  const fx = (v: number | null, d = 3) => (v == null ? '—' : v.toFixed(d).replace(/^0/, ''))
  const f1 = (v: number | null) => (v == null ? '—' : v.toFixed(1))
  const better = (v: number | null, leagueVal: number | null, lowerBetter: boolean) =>
    v == null || leagueVal == null || v === leagueVal ? C.ink : (lowerBetter ? v < leagueVal : v > leagueVal) ? C.goodText : C.badText

  const th: React.CSSProperties = {
    padding: '7px 8px',
    fontSize: 11,
    fontWeight: 800,
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    color: C.mute,
    whiteSpace: 'nowrap',
  }

  return (
    <>
      <Card title="What they throw" note={`${a.pitchesSampled.toLocaleString()} pitches · ${a.pitchersCovered} pitchers`}>
        <div className="tp-grid-2" style={{ gap: 24 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, color: C.body, marginBottom: 6 }}>
              {team.abbrev} pitch families
            </div>
            <StackedBar
              height={26}
              segments={a.groups.map(g => ({ label: g.group, value: g.teamPct, color: GROUP_COLOR[g.group] }))}
            />
            <div style={{ fontSize: 12, fontWeight: 700, color: C.mute, margin: '14px 0 6px' }}>
              MLB pitch families
            </div>
            <StackedBar
              height={26}
              segments={a.groups.map(g => ({ label: g.group, value: g.leaguePct, color: GROUP_COLOR[g.group] }))}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', marginTop: 12, fontSize: 12, fontWeight: 700, color: C.body }}>
              {(Object.keys(GROUP_COLOR) as (keyof typeof GROUP_COLOR)[]).map(k => (
                <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 9, height: 9, background: GROUP_COLOR[k], borderRadius: 3, display: 'inline-block' }} />
                  {k}
                </span>
              ))}
            </div>
            {fb && (
              <p
                style={{
                  fontFamily: SANS,
                  fontSize: 14,
                  color: C.body,
                  lineHeight: 1.55,
                  marginTop: 14,
                  padding: '12px 14px',
                  borderRadius: 8,
                  background: C.cream,
                  border: `1px solid ${C.line}`,
                }}
              >
                Fastballs account for <b style={{ color: C.ink }}>{fb.teamPct.toFixed(0)}%</b> of what this staff throws
                {Math.abs(fb.teamPct - fb.leaguePct) >= 3
                  ? `, ${fb.teamPct > fb.leaguePct ? 'more' : 'less'} than the MLB rate of ${fb.leaguePct.toFixed(0)}%.`
                  : `, right around the MLB rate of ${fb.leaguePct.toFixed(0)}%.`}
              </p>
            )}
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: SANS, fontSize: 13, minWidth: 380, fontVariantNumeric: 'tabular-nums' }}>
              <thead>
                <tr style={{ textAlign: 'right' }}>
                  <th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Pitch</th>
                  <th style={{ ...th, textAlign: 'left' }}>Usage · team vs MLB</th>
                  <th style={th}>Whiff%</th>
                  <th style={{ ...th, paddingRight: 0 }}>Velo</th>
                </tr>
              </thead>
              <tbody>
                {a.types.filter(t => t.teamPct >= 0.5 || t.leaguePct >= 1).map(t => (
                  <tr key={t.type} style={{ borderTop: `1px solid ${C.line}` }}>
                    <td style={{ padding: '8px 6px 8px 0', fontWeight: 700, color: C.ink, whiteSpace: 'nowrap' }}>
                      <span style={{ display: 'inline-block', width: 9, height: 9, background: PITCH_COLOR[t.type] ?? C.stone, borderRadius: 3, marginRight: 7 }} />
                      {t.name}
                    </td>
                    <td style={{ padding: '8px 8px' }}>
                      <div style={{ display: 'grid', gap: 3 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ width: `${(t.teamPct / maxPct) * 100}%`, minWidth: 3, height: 7, background: PITCH_COLOR[t.type] ?? C.stone, borderRadius: 999 }} />
                          <span style={{ fontSize: 11.5, fontWeight: 800, color: C.ink }}>{t.teamPct.toFixed(1)}%</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ width: `${(t.leaguePct / maxPct) * 100}%`, minWidth: 3, height: 5, background: C.lineStrong, borderRadius: 999 }} />
                          <span style={{ fontSize: 11, fontWeight: 600, color: C.mute }}>{t.leaguePct.toFixed(1)}%</span>
                        </div>
                      </div>
                    </td>
                    <td style={{ textAlign: 'right', padding: '8px' }}>
                      <div style={{ fontWeight: 800, color: C.ink }}>{t.whiff != null ? t.whiff.toFixed(1) : '—'}</div>
                      {t.leagueWhiff != null && <div style={{ fontSize: 11, color: C.mute }}>{t.leagueWhiff.toFixed(1)}</div>}
                    </td>
                    <td style={{ textAlign: 'right', padding: '8px 0 8px 8px' }}>
                      <div style={{ fontWeight: 800, color: C.ink }}>{t.velo != null ? t.velo.toFixed(1) : '—'}</div>
                      {t.leagueVelo != null && <div style={{ fontSize: 11, color: C.mute }}>{t.leagueVelo.toFixed(1)}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {starters.length > 0 && (
          <div style={{ marginTop: 22, paddingTop: 18, borderTop: `1px solid ${C.line}` }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 12 }}>
              Each starter&apos;s arsenal
            </div>
            <div style={{ display: 'grid', gap: 12 }}>
              {starters.map(sp => {
                const mix = a.byPitcher[sp.id]
                return (
                  <div
                    key={sp.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(150px, 185px) minmax(0, 1fr)',
                      gap: 12,
                      alignItems: 'center',
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: C.cream,
                      border: `1px solid ${C.line}`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <Headshot id={sp.id} name={sp.name} size={30} />
                      <span style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {sp.name}
                      </span>
                    </div>
                    {mix && mix.length > 0 ? (
                      <div>
                        <StackedBar height={18} segments={mix.map(m => ({ label: m.name, value: m.pct, color: PITCH_COLOR[m.type] ?? C.stone }))} />
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', marginTop: 5, fontSize: 11.5, fontWeight: 600, color: C.body }}>
                          {mix.filter(m => m.pct >= 4).map(m => (
                            <span key={m.type} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <span style={{ width: 8, height: 8, background: PITCH_COLOR[m.type] ?? C.stone, borderRadius: 2, display: 'inline-block' }} />
                              {PITCH_NAMES[m.type] ?? m.type} <b style={{ color: C.ink }}>{m.pct.toFixed(0)}%</b>
                              {m.velo != null ? ` · ${m.velo.toFixed(1)}` : ''}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <span style={{ fontSize: 12.5, color: C.mute }}>No pitch data yet</span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}
        <Foot>
          Mix covers active-roster pitchers weighted by pitches thrown this season. Small numbers under each team figure are MLB averages.
        </Foot>
      </Card>

      <div style={{ marginTop: 18 }}>
        <ProGateView
          tier={viewerTier}
          feature="Zones and arsenal detail"
          source="team_arsenal"
          preview={<ArsenalPreview title="Pitch quality by type" />}
        >
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: SANS, fontSize: 13, minWidth: 560, fontVariantNumeric: 'tabular-nums' }}>
              <thead>
                <tr style={{ textAlign: 'right' }}>
                  <th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Pitch</th>
                  {['xwOBA vs', 'Hard-hit %', 'Put-away %', 'K %', 'BA vs', 'H-break', 'V-break'].map(h => (
                    <th key={h} style={th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {a.types.filter(t => t.teamPct >= 1).map(t => (
                  <tr key={t.type} style={{ textAlign: 'right', borderTop: `1px solid ${C.line}` }}>
                    <td style={{ textAlign: 'left', padding: '8px 6px 8px 0', fontWeight: 800, color: C.ink }}>
                      <span style={{ display: 'inline-block', width: 9, height: 9, background: PITCH_COLOR[t.type] ?? C.stone, borderRadius: 3, marginRight: 7 }} />
                      {t.name}
                    </td>
                    {(
                      [
                        [t.quality.xwoba, t.leagueQuality.xwoba, true, (v: number | null) => fx(v)],
                        [t.quality.hardHit, t.leagueQuality.hardHit, true, f1],
                        [t.quality.putAway, t.leagueQuality.putAway, false, f1],
                        [t.quality.kPct, t.leagueQuality.kPct, false, f1],
                        [t.quality.ba, t.leagueQuality.ba, true, (v: number | null) => fx(v)],
                      ] as [number | null, number | null, boolean, (v: number | null) => string][]
                    ).map(([v, lg, low, fm], i) => (
                      <td key={i} style={{ padding: '8px' }}>
                        <b style={{ color: better(v, lg, low) }}>{fm(v)}</b>
                        <div style={{ fontSize: 11, color: C.mute }}>{fm(lg)}</div>
                      </td>
                    ))}
                    <td style={{ padding: '8px', color: C.ink, fontWeight: 700 }}>
                      {f1(t.quality.hBreak)}
                      <div style={{ fontSize: 11, fontWeight: 600, color: C.mute }}>{f1(t.leagueQuality.hBreak)}</div>
                    </td>
                    <td style={{ padding: '8px', color: C.ink, fontWeight: 700 }}>
                      {f1(t.quality.vBreak)}
                      <div style={{ fontSize: 11, fontWeight: 600, color: C.mute }}>{f1(t.leagueQuality.vBreak)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Foot>
            Bold = this staff, small = MLB average. Green = better for pitchers (lower xwOBA / hard-hit / BA against, higher put-away / K%). Break is in inches.
          </Foot>
        </ProGateView>
      </div>
    </>
  )
}
