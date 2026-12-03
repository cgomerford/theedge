'use client'

// src/components/situational-craft/SituationalCraft.tsx
//
// The Situational Craft (xSit+ v2) page body (/mlb/lab/situational-craft). The question: with runners on, how much of a club's or hitter's production was the hitter, and how much was the environment
// (the runners' speed, the outfield arms and range, the ballpark)? Sections:
//   1 hero, season / view / park toggles and four headline tiles · 2 "Same swing, different environment" simulator · 3 the tag-up danger zone · 4 contact quality vs xSit+ v2 quadrant
//   5 sortable leaderboard with the live weight and shrinkage drawer · 6 the profile slide-over (opened from 4 or 5) · 7 "Explain the math" and what we tested.
// xSit+ v2 is DESCRIPTIVE (George, 2026-11-20): the benchmark found it does not predict next season better than xwOBA, and the page says so wherever the score appears.
// The page is free for everyone: nothing here is gated, so there is no isPro prop. Props are plain data from the server (src/lib/situational-craft/data-v2.ts, data.ts); every figure describes plays that already happened.

import { useCallback, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Simulator4C from './Simulator4C'
import DangerZone from './DangerZone'
import Quadrant from './Quadrant'
import Leaderboard from './Leaderboard'
import ProfileDrawer, { type Axis } from './ProfileDrawer'
import Methodology from './Methodology'
import { BODY, GREY, INK, LINE, ORANGE, ORANGE_TEXT, SOFT, fmtN } from '../spray-lab/format'
import { PILLARS, PILLAR_LABEL, PRESETS, blend, percentile, pillarOf, type PillarKey, type Weights } from '@/lib/situational-craft/blend'
import type { MetaV2, PlayerV2, TeamV2 } from '@/lib/situational-craft/data-v2'
import type { Conv, ConvKind, PlayerRow, TeamRow } from '@/lib/situational-craft/data'
import { QUALIFIED_PA, playerRows, teamRows, type Row } from './model'

const card: React.CSSProperties = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, padding: '18px 20px', marginBottom: 18, borderTop: `3px solid ${ORANGE}`, minWidth: 0 }
const kicker: React.CSSProperties = { fontSize: 11, letterSpacing: '.14em', fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase' }
const h2: React.CSSProperties = { margin: '4px 0 2px', fontSize: 28, fontWeight: 800, letterSpacing: '-.015em', lineHeight: 1.1, color: INK }
const q: React.CSSProperties = { margin: '0 0 14px', fontSize: 16, lineHeight: 1.45, color: BODY, maxWidth: 1000 }
const note: React.CSSProperties = { margin: '10px 0 0', fontSize: 11.5, lineHeight: 1.55, color: GREY, maxWidth: 1000 }
const field: React.CSSProperties = { padding: '8px 10px', border: `1px solid ${LINE}`, borderRadius: 4, background: '#fff', fontFamily: 'inherit', fontSize: 14, color: INK }
const seg = (on: boolean): React.CSSProperties => ({ padding: '8px 14px', border: 0, fontFamily: 'inherit', fontSize: 13.5, fontWeight: 800, cursor: 'pointer', background: on ? INK : '#fff', color: on ? '#fff' : INK })
const chip = (on: boolean): React.CSSProperties => ({ padding: '5px 10px', borderRadius: 6, fontSize: 12.5, fontWeight: 700, border: `1px solid ${on ? INK : LINE}`, background: on ? INK : '#fff', color: on ? '#fff' : INK, cursor: 'pointer', fontFamily: 'inherit' })
const CAVEAT = 'xSit+ v2 describes how a season went with runners on. It does not predict next season better than xwOBA, so read it as a record, not a skill rating.'

function Tile({ label, big, sub }: { label: string; big: string; sub: string }) {
  return (
    <div style={{ border: `1px solid ${LINE}`, borderRadius: 6, padding: '12px 14px', background: '#fff', minWidth: 0 }}>
      <div style={{ fontSize: 11, letterSpacing: '.1em', fontWeight: 800, color: BODY, textTransform: 'uppercase' }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 800, color: INK, letterSpacing: '-.01em', fontVariantNumeric: 'tabular-nums', lineHeight: 1.15, marginTop: 2 }}>{big}</div>
      <div style={{ fontSize: 12.5, color: BODY, lineHeight: 1.4, marginTop: 2 }}>{sub}</div>
    </div>
  )
}

function Seg<T extends string>({ value, set, options, label }: { value: T; set: (v: T) => void; options: [T, string][]; label: string }) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', border: `1px solid ${LINE}`, borderRadius: 6, overflow: 'hidden' }}>
      {options.map(([v, t]) => <button key={v} type="button" onClick={() => set(v)} aria-pressed={value === v} style={seg(value === v)}>{t}</button>)}
    </div>
  )
}

export default function SituationalCraft({ season, seasons, teams, players, meta, v1Teams, v1Players }: {
  season: number; seasons: number[]; teams: TeamV2[]; players: PlayerV2[]; meta: MetaV2 | null; v1Teams: TeamRow[] | null; v1Players: PlayerRow[] | null
}) {
  const router = useRouter()
  const [view, setView] = useState<'teams' | 'hitters'>('teams')
  const [park, setPark] = useState<'neutral' | 'actual'>('neutral')
  const [search, setSearch] = useState('')
  const [qualified, setQualified] = useState(true)
  const [minRob, setMinRob] = useState(100)
  const [preset, setPreset] = useState('fitted')
  const [custom, setCustom] = useState<Weights | null>(null)
  const [mMult, setMMult] = useState(1)
  const [drawer, setDrawer] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const isTeam = view === 'teams', parkActual = park === 'actual'

  const conv = useMemo(() => {
    const m = new Map<string, Conv | null>()
    for (const t of v1Teams ?? []) m.set(t.team, t.conv)
    for (const p of v1Players ?? []) m.set(String(p.id), p.conv)
    return m
  }, [v1Teams, v1Players])
  const leagueConv = useMemo(() => {
    const o: Record<ConvKind, { n: number; done: number }> = { A: { n: 0, done: 0 }, B: { n: 0, done: 0 }, C: { n: 0, done: 0 } }
    for (const r of v1Teams ?? []) for (const k of ['A', 'B', 'C'] as const) { const c = r.conv?.[k]; if (c) { o[k].n += c.n; o[k].done += c.done } }
    return o
  }, [v1Teams])
  const tRows = useMemo(() => teamRows(teams, conv), [teams, conv])
  const pRows = useMemo(() => playerRows(players, meta?.poolPa ?? 100, conv), [players, meta, conv])
  const all = isTeam ? tRows : pRows

  const fitted = meta?.weights ?? {}
  const weights: Weights = custom ?? (preset === 'fitted' ? fitted : ((PRESETS.find(p => p.key === preset)?.weights as Weights) ?? fitted))
  const stab = meta?.stability ?? {}
  const opts = useCallback((pa: boolean) => ({ shrink: !isTeam, mMult, parkActual: pa }), [isTeam, mMult])
  const xsit = useMemo(() => blend(all, weights, stab, opts(parkActual)), [all, weights, stab, opts, parkActual])
  const xsitOther = useMemo(() => blend(all, weights, stab, opts(!parkActual)), [all, weights, stab, opts, parkActual])

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase()
    return all.filter(r => (isTeam || ((!qualified || (r.pa ?? 0) >= QUALIFIED_PA) && r.paRob >= minRob)) && (!s || r.name.toLowerCase().includes(s) || r.team.toLowerCase().includes(s)))
  }, [all, isTeam, qualified, minRob, search])
  const selected = sel ? all.find(r => r.key === sel) ?? null : null

  // the six radar axes: percentile of the working (shrunk) pillar within the pool
  const axesFor = useCallback((r: Row): Axis[] => {
    const pool = all.filter(x => x.inPool)
    const pctOf = (k: PillarKey) => percentile(pool.map(x => pillarOf(x, k, stab, opts(parkActual))).filter((v): v is number => v != null), pillarOf(r, k, stab, opts(parkActual)))
    const n = (k: PillarKey) => r.pillars[k]?.[1] ?? null
    const sp = pctOf('spray'), ld = pctOf('ld')
    return [
      { label: 'SVA', pct: pctOf('sva'), n: n('sva') }, { label: 'Ball placement', pct: sp != null && ld != null ? Math.round((sp + ld) / 2) : null, n: n('ld') },
      { label: 'Two-strike survival', pct: pctOf('two_k'), n: n('two_k') }, { label: 'Sac fly conversion', pct: pctOf('xsf'), n: n('xsf') },
      { label: 'Bunt execution', pct: pctOf('bunt'), n: n('bunt') }, { label: 'Double plays avoided', pct: pctOf('gidp'), n: n('gidp') },
    ]
  }, [all, stab, opts, parkActual])

  // headline tiles, from the stored scores (fitted weights), never typed in
  const topTeam = useMemo(() => [...tRows].filter(r => r.xsitServer != null).sort((a, b) => b.xsitServer! - a.xsitServer!)[0], [tRows])
  const topHitter = useMemo(() => [...pRows].filter(r => r.xsitServer != null && (r.pa ?? 0) >= QUALIFIED_PA).sort((a, b) => b.xsitServer! - a.xsitServer!)[0], [pRows])
  const pb = meta?.bench?.probe_b
  const arms = meta?.arms
  const maxAbsW = Math.max(1e-9, ...PILLARS.map(k => Math.abs(weights[k] ?? 0)))
  const editWeight = (k: PillarKey, v: number) => { const base: Weights = {}; for (const p of PILLARS) base[p] = (weights[p] ?? 0) / maxAbsW; setCustom({ ...base, [k]: v }); setPreset('custom') }
  const choosePreset = (k: string) => { setPreset(k); setCustom(null) }

  return (
    <div>
      <style>{'.sc-tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}@media(max-width:900px){.sc-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:520px){.sc-tiles{grid-template-columns:minmax(0,1fr)}}.sc-wts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 22px}@media(max-width:800px){.sc-wts{grid-template-columns:minmax(0,1fr)}}'}</style>

      {/* 1. hero */}
      <div style={card}>
        <nav aria-label="Breadcrumb" style={kicker}>Team Centric Tools / Situational Craft</nav>
        <h1 style={{ ...h2, fontSize: 40, margin: '6px 0 4px' }}>Situational Craft <span style={{ color: ORANGE_TEXT }}>(xSit+ v2)</span></h1>
        <p style={q}>Every batted ball with runners on, dropped into a neutral MLB park with league-average runners (27.0 ft/s), arms ({arms ? `LF ${arms.lf.toFixed(1)} / CF ${arms.cf.toFixed(1)} / RF ${arms.rf.toFixed(1)} mph` : 'measured each season'}) and defenders (0 OAA). What is left is the hitter’s part.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 14 }}>
          <label style={{ fontSize: 12, fontWeight: 800, color: BODY, textTransform: 'uppercase', letterSpacing: '.1em' }}>Season{' '}
            <select value={season} onChange={e => router.push(`?season=${e.target.value}`)} style={{ ...field, marginLeft: 6 }}>{seasons.map(s => <option key={s} value={s}>{s}</option>)}</select>
          </label>
          <Seg label="View" value={view} set={v => { setView(v); setSel(null) }} options={[['teams', '30 MLB clubs'], ['hitters', 'Hitters']]} />
          <Seg label="Ballpark" value={park} set={setPark} options={[['neutral', 'All four confounders neutral'], ['actual', 'Park-actual home fit']]} />
        </div>
        <div className="sc-tiles">
          <Tile label={`${season} club #1, xSit+ v2`} big={topTeam ? `${topTeam.name} ${topTeam.xsitServer!.toFixed(0)}` : '—'} sub="all four confounders neutral, fitted weights; 100 = average club" />
          <Tile label={`${season} hitter #1, xSit+ v2`} big={topHitter ? `${topHitter.xsitServer!.toFixed(0)}` : '—'} sub={topHitter ? `${topHitter.name} (${topHitter.team}), ${fmtN(topHitter.paRob)} runners-on PAs; qualified hitters` : 'no qualified hitters loaded'} />
          <Tile label="Model error vs a plain table" big={meta?.rmse != null && meta.rmseNaive != null ? `−${(meta.rmseNaive - meta.rmse).toFixed(3)}` : '—'} sub={meta?.rmse != null && meta.rmseNaive != null ? `runs per ball in play with runners on (${meta.rmse.toFixed(3)} vs ${meta.rmseNaive.toFixed(3)}), ${season} scored by a model that never trained on it` : ''} />
          <Tile label="Tag-up arm swing at 260 ft" big={pb ? `${pb.model_b_swing_80_98.toFixed(2)} runs` : '—'} sub={pb ? `80 vs 98 mph arm on the same fly, runner on third, one out (scores ${(pb.model_b_p_score[0] * 100).toFixed(0)}% vs ${(pb.model_b_p_score[2] * 100).toFixed(0)}%)` : ''} />
        </div>
        <p style={note}>{CAVEAT}</p>
      </div>

      {/* 2. simulator */}
      <div style={card} id="simulator">
        <div style={kicker}>The question</div>
        <h2 style={h2}>Same swing, different environment</h2>
        <p style={q}>Take one batted ball and one base-out situation, then change only what the hitter does not control: the runner’s legs, the outfield arms and range, the ballpark. The orange bar moves; the dark bar, the hitter’s credit, does not.</p>
        <Simulator4C />
      </div>

      {/* 3. tag-up danger zone */}
      <div style={card} id="danger-zone">
        <div style={kicker}>Situational: runner on third, one out</div>
        <h2 style={h2}>The tag-up danger zone (230-285 ft)</h2>
        <p style={q}>Short flies never score the runner and deep ones always do. In between, the outfielder’s arm decides it. This is where raw sac-fly and RBI counts mix the hitter up with the thrower.</p>
        <DangerZone />
      </div>

      {/* 4. quadrant */}
      <div style={card} id="quadrant">
        <div style={kicker}>Matchup notes</div>
        <h2 style={h2}>Contact quality vs situational craft, beyond RISP</h2>
        <p style={q}>Across: xwOBA, how well the {isTeam ? 'club' : 'hitter'} hit the ball in every situation. Up: xSit+ v2, how the runners-on plate appearances went once the environment is taken out, including the runner-on-first spots that RISP numbers skip.</p>
        <Quadrant rows={rows} xsit={xsit} leagueXwoba={meta?.league?.xwoba ?? null} selected={sel} onSelect={setSel} isTeam={isTeam} />
        <p style={note}>{isTeam ? 'All 30 clubs.' : `Hitters ${qualified ? `with ${QUALIFIED_PA}+ PA and ` : ''}${minRob}+ runners-on PAs (change it above the table).`} Lines at the league xwOBA ({meta?.league?.xwoba?.toFixed(3).replace(/^0/, '') ?? '—'}) and 100. Faded dots: under {meta?.poolPa ?? 100} runners-on PAs, heavily shrunk. Click a dot to open the profile. {CAVEAT}</p>
      </div>

      {/* 5. leaderboard */}
      <div style={card} id="leaderboard">
        <div style={kicker}>The league</div>
        <h2 style={h2}>{isTeam ? 'The 30 clubs' : 'Hitters'}, every pillar</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 12 }}>
          <input aria-label="Search" placeholder={isTeam ? 'Find a club' : 'Find a hitter or club'} value={search} onChange={e => setSearch(e.target.value)} style={{ ...field, minWidth: 220 }} />
          {!isTeam && (
            <>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: INK }}><input type="checkbox" checked={qualified} onChange={e => setQualified(e.target.checked)} style={{ accentColor: ORANGE }} />Qualified ({QUALIFIED_PA}+ PA)</label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: INK }}>Min. runners-on PA
                <input type="range" min={20} max={300} step={10} value={minRob} onChange={e => setMinRob(Number(e.target.value))} style={{ accentColor: ORANGE }} />
                <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: 28 }}>{minRob}</span>
              </label>
            </>
          )}
          <button type="button" onClick={() => setDrawer(d => !d)} aria-expanded={drawer} style={{ ...chip(drawer), padding: '8px 12px' }}>Weights and shrinkage {drawer ? '▲' : '▼'}</button>
          <span style={{ fontSize: 12.5, color: BODY }}>{fmtN(rows.length)} {isTeam ? 'clubs' : 'hitters'}</span>
        </div>
        {drawer && (
          <div style={{ background: SOFT, borderRadius: 6, padding: '12px 14px', marginBottom: 14 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
              {PRESETS.map(p => <button key={p.key} type="button" style={chip(preset === p.key)} onClick={() => choosePreset(p.key)} aria-pressed={preset === p.key}>{p.label}</button>)}
              {preset === 'custom' && <span style={{ ...chip(true), cursor: 'default' }}>Custom</span>}
            </div>
            <p style={{ margin: '0 0 10px', fontSize: 12.5, color: BODY }}>{preset === 'custom' ? 'Your own weights. A view, not a fitted blend.' : PRESETS.find(p => p.key === preset)?.note}</p>
            <div className="sc-wts">
              {PILLARS.map(k => (
                <label key={k} style={{ display: 'grid', gridTemplateColumns: '210px minmax(0,1fr) 46px', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: INK }}>{PILLAR_LABEL[k]}
                  <input type="range" min={-1} max={1} step={0.05} value={(weights[k] ?? 0) / maxAbsW} onChange={e => editWeight(k, Number(e.target.value))} style={{ accentColor: ORANGE }} />
                  <span style={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{((weights[k] ?? 0) / maxAbsW).toFixed(2)}</span>
                </label>
              ))}
            </div>
            {!isTeam && (
              <label style={{ display: 'grid', gridTemplateColumns: '210px minmax(0,1fr) 46px', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: INK, marginTop: 12 }}>Shrinkage (× fitted M)
                <input type="range" min={0} max={3} step={0.25} value={mMult} onChange={e => setMMult(Number(e.target.value))} style={{ accentColor: ORANGE }} />
                <span style={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{mMult.toFixed(2)}</span>
              </label>
            )}
            <p style={{ margin: '8px 0 0', fontSize: 12, color: BODY }}>Weights are relative (the largest is 1). Shrinkage 0 = each hitter’s raw figure; 1 = the M fitted from this season’s split halves; 3 = three times as much pull toward the league average. Everything recalculates in your browser, and the scale stays 100 = pool average, SD 10.</p>
          </div>
        )}
        <Leaderboard rows={rows} xsit={xsit} xsitOther={xsitOther} parkActual={parkActual} isTeam={isTeam} selected={sel} onSelect={setSel} />
        <p style={note}>Colour pills are percentiles within the pool ({isTeam ? 'the 30 clubs' : `hitters with ${meta?.poolPa ?? 100}+ runners-on PAs`}); terracotta is the high end, and for K% and double plays the colours run the other way. Environment columns are runs: observed minus the environment bias = environment-adjusted runs. * = under {meta?.poolPa ?? 100} runners-on PAs. Source: Baseball Savant, {season} regular season. {CAVEAT}</p>
      </div>

      {/* 7. methodology */}
      <div style={card} id="how">
        <div style={kicker}>Explain the math</div>
        <h2 style={h2}>Plain English first, the math underneath</h2>
        <p style={q}>Eight building blocks, each three ways: what it means on the field, a worked example, then the formal method with the test results behind it.</p>
        <Methodology meta={meta} />
      </div>

      {/* 6. profile slide-over */}
      {selected && <ProfileDrawer row={selected} xsit={parkActual ? xsitOther.get(selected.key) ?? null : xsit.get(selected.key) ?? null} xsitPark={parkActual ? xsit.get(selected.key) ?? null : xsitOther.get(selected.key) ?? null}
        axes={axesFor(selected)} leagueConv={leagueConv} season={season} onClose={() => setSel(null)} />}
    </div>
  )
}
