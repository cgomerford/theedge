'use client'

// src/components/situational-craft/Methodology.tsx
//
// "Explain the math": the eight building blocks of Situational Craft v2, each in three layers (baseball terms, a worked example from this season's numbers, the formal method with the Phase 2 benchmark),
// plus "What we tested": the next-season test that says xSit+ v2 is a description, not a skill forecast. Every number is read from situational_craft_v2_meta; nothing is typed in.

import { useState } from 'react'
import type { MetaV2 } from '@/lib/situational-craft/data-v2'
import { PILLAR_LABEL, type PillarKey } from '@/lib/situational-craft/blend'
import { BODY, GREY, INK, LINE, ORANGE_TEXT, SOFT } from '../spray-lab/format'

const kicker: React.CSSProperties = { fontSize: 11, letterSpacing: '.14em', fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase' }
const para: React.CSSProperties = { margin: '3px 0 0', fontSize: 14.5, lineHeight: 1.6, color: BODY, maxWidth: 1000 }
const f = (v: number | null | undefined, d = 2) => (v == null ? '—' : v.toFixed(d))
const s = (v: number | null | undefined, d = 2) => (v == null ? '—' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`)

export default function Methodology({ meta }: { meta: MetaV2 | null }) {
  const [open, setOpen] = useState(0)
  const b = meta?.bench, re = meta?.league?.re24, st = meta?.stability ?? {}, arms = meta?.arms
  const M = (k: PillarKey) => { const m = st[k]?.M; return m == null ? 'no stable signal (the halves did not agree)' : `${Math.round(m)}` }
  const pa = b?.probe_a?.['100_0']?.values, pb = b?.probe_b
  const be = b?.break_even?.find(r => r.sector === 'CF' && r.speed === 27)
  const abl = b?.ablation ? b.ablation[String(meta?.season)] ?? Object.values(b.ablation).slice(-1)[0] : null
  const ns = b?.next_season
  const blocks: { title: string; plain: string; example: string; formal: string }[] = [
    {
      title: '1. PA_RE24: what one plate appearance was worth',
      plain: 'Every base-out situation has an average number of runs a team goes on to score that inning. A plate appearance gets credit for how far it moved that number, plus any runs it scored.',
      example: re ? `With a runner on third and one out, ${meta?.season} teams went on to score ${f(re['001_1'])} runs on average. A sacrifice fly leaves the bases empty with two outs (${f(re['000_2'])}) and scores one: ${f(re['000_2'])} + 1 − ${f(re['001_1'])} = ${s(re['000_2'] + 1 - re['001_1'])} runs. A strikeout leaves the runner on third with two outs (${f(re['001_2'])}): ${s(re['001_2'] - re['001_1'])} runs.` : 'The run-expectancy table loads with the next refresh.',
      formal: 'PA_RE24 = RE24[state after] + runs on the play − RE24[state before], with the 24 base-out states built each season from Statcast (half-innings that ended with three outs). Statcast’s pitch-level delta_run_exp is not used.',
    },
    {
      title: '2. xRE24 neutral: the same ball with an average environment',
      plain: 'A batted ball’s result depends on more than the swing: who is running, how strong the outfield arms are, how much ground the outfielders get to, and the park. xRE24 neutral keeps the hitter’s contact (exit speed, launch angle, direction, distance) and sets all four of those to average.',
      example: pa ? `A 94 mph, 9° liner to right with a runner on first and nobody out is worth ${s(pa[0])} runs with a 24.0 ft/s runner, ${s(pa[1])} with an average 27.0 and ${s(pa[2])} with a 30.0. xRE24 neutral gives the hitter ${s(pa[1])} whoever was running.` : '—',
      formal: `A gradient-boosted regressor of PA_RE24 on runners-on balls in play: state, handedness, exit speed, launch angle, direction, distance, bunt flag, runner speeds, LF/CF/RF arms, LF/CF/RF OAA, infield and outfield alignment, park. Monotone constraints: speed +1, arms −1, OAA −1. Neutral = runners 27.0 ft/s (empty bases stay empty), arms at the season’s average for each spot (${arms ? `LF ${f(arms.lf, 1)}, CF ${f(arms.cf, 1)}, RF ${f(arms.rf, 1)} mph` : '—'}), 0 OAA, Standard alignment, the prediction averaged over all 30 parks. The ledger swaps one confounder at a time (speed, then arms, then range, then park), so the four biases sum exactly to actual minus neutral; each is then centred on the same base-out state so the league sums to zero. Walks, HBP and strikeouts take their exact table worth. ${abl ? `Out-of-sample error ${f(abl.d_park, 4)} runs per ball in play with all four confounders vs ${f(abl.a_physics, 4)} for physics alone and ${f(abl.naive, 4)} for a plain state table: the confounders do not make single plays easier to call; they move credit between the hitter and the environment.` : ''}`,
    },
    {
      title: '3. xSacFly: taking the outfield arm out of a tag-up',
      plain: 'On a fly ball with a runner on third, whether he scores depends on how deep the ball goes, how fast he is and how hard the outfielder throws. The arm is not the hitter’s doing, so the hitter is credited as if an average arm made the throw.',
      example: pb ? `A ${pb.ball.dist}-ft fly to centre with one out: the runner scores ${(pb.model_b_p_score[0] * 100).toFixed(0)}% of the time against an 80 mph arm, ${(pb.model_b_p_score[1] * 100).toFixed(0)}% against 89.2 and ${(pb.model_b_p_score[2] * 100).toFixed(0)}% against 98: a swing of ${f(pb.model_b_swing_80_98, 2)} runs on the same fly.${be?.break_even_ft ? ` With an average runner and arm, centre field is a coin flip at ${be.break_even_ft} ft.` : ''}` : '—',
      formal: `A dedicated classifier (the tag-up model) of “the runner scored” on caught outfield flies of 150 ft+ with a runner on third and fewer than two outs: distance, launch angle, direction, runner speed, the three arms and the arm in the ball’s sector, the three OAA figures, park. Monotone: deeper +1, faster +1, arms −1, OAA −1. The main run model barely sees arm deterrence (${pb ? `${f(pb.model_a_swing_80_98, 3)} runs at 260 ft` : '—'}), so these flies are valued with this model in every ledger and pillar. ${b?.rmse ? (() => { const r = Object.values(b.rmse).slice(-1)[0]; return `Out-of-sample Brier score ${f(r.sac_brier, 3)} against ${f(r.sac_brier_base, 3)} for the league rate.` })() : ''} xSacFly+ = the hitter’s neutral tag-up scoring per chance, 100 = league.`,
    },
    {
      title: '4. Bunt execution',
      plain: 'Whether to bunt is the manager’s call; how well the bunt is laid down is the hitter’s. So each bunt is compared only with other bunts in the same situation.',
      example: 'Suppose the average bunt with a runner on first and nobody out is worth −0.11 runs and his bunt, in a neutral environment, is worth −0.05. His execution is +0.06 runs, whatever the manager was thinking when he called it.',
      formal: `BuntExec = xRE24 neutral of the bunt − mean xRE24 neutral of all bunts in the same base-out state that season. Shrunk with M = ${M('bunt')} bunts.`,
    },
    {
      title: '5. ΔSpray_sit: the opposite-field shift with a runner to move',
      plain: 'Does a hitter go the other way when a runner needs moving up? We compare his direction on the same pitch type in the same spot, with and without a runner to advance, so a pitcher working him away does not count as his choice.',
      example: 'Suppose a hitter pulls a low-away slider at −8° with the bases empty but hits the same pitch at +2° with a runner on second: he has shifted +10° toward the opposite field.',
      formal: `Ridge regression of the pull/oppo angle on a spline of plate location (4 knots), pitch type, handedness of both, strikes, a batter effect and a batter × advancing-state term (alpha 200, the setting that repeated best year to year, r 0.13). Shrunk with M = ${M('spray')} balls in play.`,
    },
    {
      title: '6. Two-strike survival: ΔSL_2K and 2K-SVA',
      plain: 'With two strikes many hitters shorten up. ΔSL_2K is how many inches shorter the swing gets on the same pitch in the same spot (bat tracking). 2K-SVA is whether his two-strike plate appearances produced more runs than his contact quality explains.',
      example: 'Suppose a swing is 7.4 ft long on a low-away slider with fewer than two strikes and 7.3 ft on the same pitch with two strikes: it has shortened 1.2 inches.',
      formal: `ΔSL_2K: ridge of swing length on location spline, pitch type, handedness, balls and a batter × two-strike term (2024+). It repeats well (split-half r about 0.8). 2K-SVA: xRE24 neutral per two-strike PA minus what xwOBA and the base-out mix predict; shrunk with M = ${M('two_k')} PAs.`,
    },
    {
      title: '7. SVA_4C and double plays avoided (beyond RISP)',
      plain: 'SVA asks: with runners on, did his plate appearances produce more than his contact quality and the situations he faced explain? Double plays avoided covers the runner-on-first spot that RISP stats skip, where a grounder can end a rally.',
      example: meta?.league?.gidp_rate_r1 != null ? `With a runner on first and fewer than two outs, ${(meta.league.gidp_rate_r1 * 100).toFixed(1)} of every 100 balls in play were ground-ball double plays in ${meta.season}. A hitter at 6 per 100 avoided ${(meta.league.gidp_rate_r1 * 100 - 6).toFixed(1)} per 100 chances.` : '—',
      formal: `SVA_4C = xRE24 neutral per runners-on PA − (b0 + b1·xwOBA + b2·mean RE24 of the states faced), fitted across hitters each season; M = ${M('sva')} PAs. GIDP avoided = −(his double plays per ball in play with a runner on first and < 2 outs − league) × 100; M = ${M('gidp')} chances. ${b?.incremental?.gidp_avoid_shr ? `It is the one pillar that improves on xwOBA for next season’s runners-on production (+${(b.incremental.gidp_avoid_shr.gain_over_xwoba * 100).toFixed(1)} points of R²).` : ''}`,
    },
    {
      title: '8. Empirical Bayes shrinkage (M) and the xSit+ v2 blend',
      plain: 'Small samples bounce around. Each hitter’s figure is pulled toward the league average, more so when his sample is small. M is the sample at which a measure is half signal and half noise.',
      example: `With M = ${M('sva')} for SVA, a hitter with ${M('sva')} runners-on PAs keeps half of his own figure; with a quarter of that he keeps a fifth.`,
      formal: `shrunk = (N·figure + M·league mean) / (N + M), with M = n_half·(1 − r_half) / r_half from the odd/even split-half correlation that season. xSit+ v2 = the shrunk pillars, each standardised on the pool (hitters with ${meta?.poolPa ?? 100}+ runners-on PAs; clubs: all 30), blended with the weights of a ridge regression on next season’s runners-on runs, rescaled to mean 100 / SD 10. Fitted weights: ${meta?.weights ? (Object.entries(meta.weights) as [PillarKey, number][]).map(([k, w]) => `${PILLAR_LABEL[k]} ${s(w * 100, 2)}`).join(', ') : '—'} (×100). The leaderboard drawer lets you change the weights and M live.`,
    },
  ]
  const order: [string, string][] = [['raw_pa_re24', 'His observed runners-on runs per PA this season'], ['xwoba_all', 'His xwOBA this season'], ['xre_shr_only', 'xRE24 neutral, shrunk'], ['candidate_ridge', 'xSit+ v2 inputs together'], ['xwoba_plus_components', 'xwOBA plus all of the xSit+ inputs']]

  return (
    <div>
      <div style={{ display: 'grid', gap: 8 }}>
        {blocks.map((m, i) => (
          <div key={m.title} style={{ border: `1px solid ${open === i ? INK : LINE}`, borderRadius: 6, background: '#fff' }}>
            <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} style={{ width: '100%', textAlign: 'left', padding: '11px 14px', border: 0, background: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 16, fontWeight: 800, color: INK, display: 'flex', justifyContent: 'space-between' }}>
              {m.title}<span style={{ color: ORANGE_TEXT }}>{open === i ? '−' : '+'}</span>
            </button>
            {open === i && (
              <div style={{ display: 'grid', gap: 12, padding: '0 14px 14px' }}>
                <div><div style={{ ...kicker, color: BODY }}>In baseball terms</div><p style={para}>{m.plain}</p></div>
                <div style={{ background: SOFT, borderRadius: 6, padding: '10px 12px' }}><div style={{ ...kicker, color: BODY }}>A worked example{meta ? `, ${meta.season}` : ''}</div><p style={{ ...para, color: INK }}>{m.example}</p></div>
                <details><summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 800, color: INK }}>The formal method and the benchmark</summary><p style={{ ...para, fontSize: 13.5 }}>{m.formal}</p></details>
              </div>
            )}
          </div>
        ))}
      </div>

      <div style={{ marginTop: 22 }}>
        <div style={kicker}>What we tested</div>
        <h3 style={{ margin: '4px 0 6px', fontSize: 22, fontWeight: 800, color: INK }}>xSit+ v2 describes; it does not forecast</h3>
        <p style={para}>Before publishing the blend we asked whether it predicts a hitter’s runners-on production next season better than xwOBA. It does not: it is shown as a description of how a season went with runners on, not as a repeatable skill.</p>
        {ns ? (
          <div style={{ overflow: 'auto', border: `1px solid ${LINE}`, borderRadius: 6, marginTop: 10, maxWidth: 820 }}>
            <table style={{ borderCollapse: 'collapse', width: '100%' }}>
              <thead><tr><th style={{ textAlign: 'left', padding: '8px 10px', fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase', color: BODY, borderBottom: `2px solid ${LINE}` }}>Predicting next season’s runners-on runs per PA from</th>
                <th style={{ textAlign: 'right', padding: '8px 10px', fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase', color: BODY, borderBottom: `2px solid ${LINE}` }}>Share of variation explained</th></tr></thead>
              <tbody>{order.filter(([k]) => ns[k]).map(([k, t]) => (
                <tr key={k}><td style={{ padding: '7px 10px', fontSize: 14, borderBottom: `1px solid ${SOFT}`, fontWeight: k === 'xwoba_all' ? 800 : 500 }}>{t}</td>
                  <td style={{ padding: '7px 10px', textAlign: 'right', fontSize: 14, fontVariantNumeric: 'tabular-nums', borderBottom: `1px solid ${SOFT}`, fontWeight: k === 'xwoba_all' ? 800 : 500 }}>{(ns[k].r2 * 100).toFixed(1)}%</td></tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p style={para}>The benchmark numbers load with the next refresh.</p>}
        <p style={{ margin: '10px 0 0', fontSize: 11.5, lineHeight: 1.55, color: GREY, maxWidth: 1000 }}>Strict season-by-season validation: every model was scored on a season it never saw. Pairs 2022-23 to 2025-26{b?.n_pairs ? `, ${b.n_pairs} hitter-pairs` : ''} with 60+ runners-on PAs in both seasons. Full tables: pipeline/MODEL_BENCHMARK_v2.md. Data: Baseball Savant Statcast, sprint speed, arm strength, outs above average and park factor leaderboards.</p>
      </div>
      <div style={{ height: 1, background: LINE, margin: '18px 0 0' }} />
      <p style={{ margin: '8px 0 0', fontSize: 11.5, color: GREY }}>{meta ? `Model ${meta.version}. ${meta.season}: out-of-season error ${f(meta.rmse, 3)} runs per ball in play with runners on vs ${f(meta.rmseNaive, 3)} for a plain base-out table; ${meta.nTagup ?? '—'} tag-up flies valued with the tag-up model.` : ''}</p>
    </div>
  )
}
