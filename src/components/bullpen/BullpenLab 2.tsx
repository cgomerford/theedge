'use client'

// src/components/bullpen/BullpenLab.tsx
//
// Bullpen Lab (George, 2026-12-10). A dashboard in the Pitch Shape Lab layout (DESIGN_SYSTEM 9): club banner and story tabs on the left,
// a sticky right-hand column with the club, season, pitcher list and each tab's own controls. Three levels: club (every tab), reliever
// (choose a pitcher: the strip under the tabs shows him, and every tab narrows to him where it can), game (the Games tab timeline).
// Tabs: Overview · Relay web · Roles · Workload · Matchups · Velocity & location · Games · Arms that fit · MLB view.
// Pro only: the page gates on the server and only renders this for Pro. isPro is a required prop and never defaulted.

import { useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { C, SANS } from '@/components/team/ui'
import { Headshot, TeamBadge } from '@/components/front-office/pitching/Avatar'
import type { ClubRelief, LeagueBullpen, LeagueReliever, PaRow, TeamBullpen } from '@/lib/bullpen/data'
import { ChartTips } from '@/components/league-landscape/interactive'
import { CHART_CSS } from './charts'
import RelayWeb from './RelayWeb'
import PitcherDetail from './PitcherDetail'
import LeagueView, { type TeamStyle } from './LeagueView'
import OverviewTab, { type TabKey } from './tabs/OverviewTab'
import RolesTab from './tabs/RolesTab'
import WorkloadTab from './tabs/WorkloadTab'
import MatchupsTab from './tabs/MatchupsTab'
import VelocityTab from './tabs/VelocityTab'
import GamesTab from './tabs/GamesTab'
import FinderTab from './tabs/FinderTab'
import { buildEdges, buildGames, buildNodes, buildPas, ip, lastName, lineTxt, pct, ROLES, sum, type Edge, type RoleKey } from './model'

const RelayExport = dynamic(() => import('./RelayExport'), { ssr: false })

const TABS: { key: TabKey; label: string; q: (club: string, who: string | null) => string }[] = [
  { key: 'overview', label: 'Overview', q: club => `What does the ${club} bullpen look like at a glance?` },
  { key: 'relay', label: 'Relay web', q: (club, who) => (who ? `In the games ${who} pitched, how did the ${club} chain the arms, and was it for handedness or pressure?` : `How did the ${club} chain their pitchers through games, and in which innings?`) },
  { key: 'roles', label: 'Roles', q: club => `Who got which innings for the ${club}, month by month, and when did that change?` },
  { key: 'workload', label: 'Workload', q: club => `How hard was each ${club} reliever worked, and did rest matter?` },
  { key: 'matchups', label: 'Matchups', q: (club, who) => `Who did ${who ?? `each ${club} reliever`} face, and in what spots?` },
  { key: 'velocity', label: 'Velocity & location', q: (club, who) => `Did ${who ? `${who}'s` : 'the'} velocity and location hold up with how ${who ? 'he was' : 'they were'} used?` },
  { key: 'games', label: 'Games', q: club => `How did the ${club} bullpen work, game by game, batter by batter?` },
  { key: 'finder', label: 'Arms that fit', q: club => `Where is the ${club} bullpen thin, and which relievers elsewhere fit that?` },
  { key: 'mlb', label: 'MLB view', q: () => 'Across MLB, did clubs bring relievers in to get the platoon matchup, or to put their top arms in the high-pressure spots?' },
]

const HOW: Partial<Record<TabKey, string[]>> = {
  overview: ['Every chart sums up one tab; its button opens that tab.', 'Tap any dot, bar or square for its numbers. Tap a name to narrow the lab to that pitcher.'],
  relay: ['Every line is labelled with how many times the ball was handed over (8×); the bar under it is how those games ended, green won and red lost.', 'Tap a pitcher (a starter too): his own handoffs are drawn on top and listed under the web, then the later hops fainter.', 'Follow a chain to the right edge to see how those games ended. Tap a line for the pressure and handedness behind it.'],
  roles: ['The timeline shows every relief entry by date, coloured by role.', 'Choose a role on the bar chart to see who got it month by month and when the lead arm changed.'],
  workload: ['Set the date below to see recent work as of any day of the season.', 'Hollow dots on Did rest matter? are thin samples.'],
  matchups: ['With a pitcher chosen, every chart shows only his entries.', 'Lineup spot = where the first batter he faced hit in the order.'],
  velocity: ['Choose a reliever in the list; the top four charts follow him.', 'Faded maps and bars have too few pitches to read much into.'],
  games: ['Tap a bar on the season chart, or a game in the list, to open it.', 'With a pitcher chosen, only his games are shown.'],
  finder: ['Filter by hand, or by arms their club rarely used in high-pressure spots.', 'Tap a dot for his card; Show math opens the regression behind it.'],
  mlb: ['Each disc is a club in its own colours. Tap one to read its numbers.', 'The rankings below put all 30 clubs side by side.'],
}

export default function BullpenLab({ isPro, team, teams, data, pasRows, relievers, clubRelief, league, seasons, season, initialTab }: {
  isPro: boolean; team: TeamStyle; teams: TeamStyle[]; data: TeamBullpen | null; pasRows: PaRow[] | null; relievers: LeagueReliever[]; clubRelief: ClubRelief[]
  league: LeagueBullpen | null; seasons: number[]; season: number; initialTab: TabKey
}) {
  const router = useRouter()
  const [tab, setTabState] = useState<TabKey>(initialTab)
  const [minN, setMinN] = useState(3)
  const [selected, setSelected] = useState<number | null>(null)
  const [edgeInfo, setEdgeInfo] = useState<Edge | null>(null)
  const [role, setRole] = useState<RoleKey>('ninth')
  const [asOfPick, setAsOf] = useState<string | null>(null)

  const games = useMemo(() => (data ? buildGames(data.games) : []), [data])
  const edges = useMemo(() => buildEdges(games), [games])
  const nodes = useMemo(() => (data ? buildNodes(data.nodes, games) : []), [data, games])
  const byId = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes])
  const pas = useMemo(() => (pasRows ? buildPas(pasRows) : []), [pasRows])
  if (!isPro) return null

  const club = team.short
  const sps = nodes.filter(n => n.sp).sort((a, b) => b.gs - a.gs)
  const rps = nodes.filter(n => !n.sp).sort((a, b) => b.apps - a.apps)
  const wins = games.filter(g => g.won).length
  const relief = games.flatMap(g => g.p.filter(a => !a.gs))
  const sel = selected != null ? byId.get(selected) ?? null : null
  const asOf = asOfPick ?? data?.asOf ?? ''
  const go = (q: Record<string, string>) => router.push(`/mlb/lab/bullpen?${new URLSearchParams({ team: team.abbrev, season: String(season), ...q })}`)
  const select = (id: number | null) => { setSelected(id); setEdgeInfo(null) }
  const setTab = (t: TabKey) => {
    setTabState(t)
    if (typeof window !== 'undefined') {
      const u = new URL(window.location.href); u.searchParams.set('tab', t); window.history.replaceState(null, '', u)
      document.querySelector('.bp-tabs')?.scrollIntoView({ block: 'nearest' })
    }
  }
  const ti = TABS.findIndex(t => t.key === tab), T = TABS[ti], next = TABS[ti + 1]
  const selRelief = sel ? relief.filter(a => a.id === sel.id) : []

  const readEdge = (e: Edge) => {
    const A = byId.get(e.a), B = byId.get(e.b)
    if (!A || !B) return null
    const rows = e.list.map(h => h.B), nf = sum(rows, a => a.nf), ch = rows.filter(a => a.chance != null)
    return <><b>{A.name} → {B.name} ({B.hand}HP)</b>: {e.n} time{e.n === 1 ? '' : 's'}{selected != null ? ' in his games' : ''} · pressure High {e.pr[2]}, Medium {e.pr[1]}, Low {e.pr[0]} · first 3 batters {sum(rows, a => a.same)}/{nf} same-side as {lastName(B.name)} (lineup alone {ch.length ? pct(sum(ch, a => a.chance ?? 0) / ch.length) : '–'}) · {club} {e.w}–{e.l} · {lastName(B.name)} after: {lineTxt(rows)}</>
  }

  const body = () => {
    if (tab === 'mlb') return league ? <LeagueView league={league} teams={teams} current={team.id} clubs={clubRelief} /> : <p className="bp-empty">The league numbers for {season} are not loaded yet.</p>
    if (!data) return <p className="bp-empty">No {season} bullpen data for the {team.name} yet.</p>
    switch (tab) {
      case 'overview': return <OverviewTab games={games} edges={edges} byId={byId} club={club} teamId={team.id} league={league} clubs={clubRelief} teams={teams} asOf={asOf} onGo={setTab} onSelect={select} />
      case 'roles': return <RolesTab games={games} byId={byId} club={club} role={role} onRole={setRole} onSelect={select} />
      case 'workload': return <WorkloadTab games={games} byId={byId} club={club} asOf={asOf} onSelect={select} />
      case 'matchups': return pas.length ? <MatchupsTab games={games} pas={pas} byId={byId} club={club} focus={selected} onSelect={select} /> : <p className="bp-empty">The plate-by-plate rows for the {club} in {season} are not loaded yet.</p>
      case 'velocity': return <VelocityTab games={games} byId={byId} club={club} season={season} teamId={team.id} focus={selected} onSelect={select} />
      case 'games': return <GamesTab games={games} pas={pas} byId={byId} club={club} focus={selected} onSelect={select} />
      case 'finder': return relievers.length ? <FinderTab relievers={relievers} teamId={team.id} club={club} games={games} byId={byId} teams={teams} /> : <p className="bp-empty">The league reliever numbers for {season} are not loaded yet.</p>
      default: return (
        <>
          <section className="bp-card bp-webcard">
            <div className="bp-webhead">
              {sel && <button className="bp-back" onClick={() => select(null)}>← Whole bullpen</button>}
              <div className="bp-seg" role="group" aria-label="Which handoffs to show">
                <button className={minN === 3 ? 'on' : ''} onClick={() => setMinN(3)}>3+ handoffs</button>
                <button className={minN === 1 ? 'on' : ''} onClick={() => setMinN(1)}>All</button>
              </div>
              <div className="bp-key">
                <span><i style={{ borderColor: C.orange }} />Mostly 9th or later</span>
                <span><i style={{ borderColor: C.ink }} />Mostly 7th–8th</span>
                <span><i style={{ borderColor: C.stone }} />6th or earlier</span>
                <span><i className="dash" />Under 3 handoffs</span>
                <span><b style={{ color: C.ink }}>8×</b>&nbsp;= handed the ball over 8 times · bar under it = how those games ended: <span style={{ color: C.goodText, fontWeight: 800 }}>&nbsp;green won</span>, <span style={{ color: C.badText, fontWeight: 800 }}>&nbsp;red lost</span></span>
                <span><i style={{ borderColor: C.good }} />Last pitcher → {club} won</span>
                <span><i style={{ borderColor: C.bad }} />Last pitcher → {club} lost</span>
              </div>
            </div>
            <RelayWeb club={club} nodes={nodes} edges={edges} games={games} selected={selected} minN={minN} onSelect={select} onEdge={setEdgeInfo} />
            {sel?.sp && data && <RelayExport isPro={isPro} sp={sel} games={games} byId={byId} team={team} season={season} asOf={data.asOf} />}
            <div className="bp-readout">{edgeInfo ? readEdge(edgeInfo) : sel ? 'Tap a line for that handoff in full.' : 'Tap a line for that handoff\'s counts. Tap a pitcher to follow his chain.'}</div>
            <p className="bp-foot">Square size = appearances. A square&apos;s left-to-right spot is the average inning he entered in relief (starters on the far left). Position players who pitched are marked POS. The lines into <b>{club} won</b> and <b>{club} lost</b> on the right run from each game&apos;s last pitcher (counts shown from 2 games). With a pitcher chosen, his own handoffs are drawn darker and on top, and every one of them is listed under the web, even those the 3+ setting hides.</p>
          </section>
          {sel && <PitcherDetail node={sel} byId={byId} games={games} edges={edges} club={club} onSelect={select} litEdge={edgeInfo ? `${edgeInfo.a}>${edgeInfo.b}` : null} />}
        </>
      )
    }
  }

  return (
    <div className="bp-root" style={{ fontFamily: SANS }}>
      <style>{CSS + CHART_CSS}</style>
      <div className="bp-grid">
        <main style={{ minWidth: 0 }}>
          <section className="bp-banner" style={{ background: team.primary, color: team.text }}>
            <div className="bp-banner-in">
              <TeamBadge id={team.id} size={72} />
              <div>
                <div className="bp-kicker" style={{ color: team.text }}>Bullpen Lab · Pro</div>
                <h1 className="bp-title">{team.name} bullpen</h1>
                <div style={{ fontSize: 13, opacity: 0.9 }}>{season} regular season{data ? ` · through ${data.asOf}` : ''}</div>
              </div>
            </div>
            {data && (
              <div className="bp-strip">
                {[[games.length, 'games'], [`${wins}–${games.length - wins}`, `${club} record`], [relief.length, 'relief entries'],
                  [relief.filter(a => a.pr === 2).length, 'high-pressure entries'], [nodes.length, 'pitchers used'], [edges.filter(e => e.n >= 3).length, 'pairs with 3+ handoffs']]
                  .map(([v, l]) => <div key={String(l)}><b className="num">{v}</b><span>{l}</span></div>)}
              </div>
            )}
          </section>

          <nav className="bp-tabs" aria-label="Bullpen Lab tabs">
            {TABS.map(t => <button key={t.key} className={`bp-tab ${tab === t.key ? 'on' : ''}`} onClick={() => setTab(t.key)}>{t.key === 'relay' ? `${club} relay web` : t.label}</button>)}
          </nav>

          {sel && tab !== 'mlb' && tab !== 'finder' && (
            <div className="bp-selstrip">
              <Headshot id={sel.id} size={44} ring={team.primary} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <b style={{ fontSize: 16 }}>{sel.name}</b> <span className="bp-tag">{sel.hand}HP{sel.pos ? ' · POS' : sel.sp ? ' · starter' : ''}</span>
                {sel.sp ? (() => { const st = games.flatMap(g => g.p.filter(x => x.id === sel.id && x.gs)); const w = st.filter(x => x.g.won).length
                  return <div className="bp-foot" style={{ color: C.body }}>{st.length} starts · {ip(sum(st, x => x.outs))} IP · {sum(st, x => x.r)} R · {sum(st, x => x.k)} K · {sum(st, x => x.bb)} BB · {club} {w}–{st.length - w} in his starts · handed to the pen {st.filter(x => x.g.p.length > 1).length} times</div> })() :
                <div className="bp-foot" style={{ color: C.body }}>{selRelief.length} relief entries · {ip(sum(selRelief, a => a.outs))} IP · {sum(selRelief, a => a.r)} R · {sum(selRelief, a => a.k)} K · {sum(selRelief, a => a.bb)} BB · {sum(selRelief, a => a.sv)} SV · {sum(selRelief, a => a.hld)} HLD · {selRelief.filter(a => a.pr === 2).length} high-pressure</div>}
              </div>
              <button className="bp-back" onClick={() => select(null)}>Whole bullpen</button>
            </div>
          )}

          <div className="bp-kicker">The question</div>
          <p className="bp-question">{T.q(club, sel?.name ?? null)}</p>

          <ChartTips>{body()}</ChartTips>

          {next && <div className="bp-next"><button onClick={() => setTab(next.key)}>Next: {next.key === 'relay' ? 'Relay web' : next.label} →</button></div>}

          <p className="bp-foot" style={{ marginTop: 16 }}>
            Source: MLB Stats API box scores (pitching order, each pitcher&apos;s line and pitch count, wins, losses, saves, holds, blown saves, inherited runners and how many scored, all as officially scored) and play-by-play (inning, outs, runners and score for every plate appearance, the batter&apos;s side and lineup spot), regular season; pitch speeds and locations from Baseball Savant pitch rows in our league pitch table. A handoff is one pitcher followed directly by the next in the club&apos;s pitching order for that game. <b>Pressure</b> is our plain rule, not a leverage index: <b>High</b> = 7th inning or later with the game tied, the club down 1, or the tying run on base or at the plate; <b>Medium</b> = 7th or later within 3 runs, or that close-game rule earlier in the game; <b>Low</b> = everything else. <b>Lineup alone</b> = the share of the opponent&apos;s 9 starters who bat on the pitcher&apos;s side against his hand (switch hitters never do; pinch hitters are not in it). Counts only, nothing modelled except where Show math says so.
          </p>
        </main>

        <aside className="bp-side">
          <div className="bp-card bp-pad">
            <label className="bp-h4" htmlFor="bp-team">Club</label>
            <select id="bp-team" value={team.abbrev} onChange={e => go({ team: e.target.value, tab })}>
              {teams.map(t => <option key={t.id} value={t.abbrev}>{t.name}</option>)}
            </select>
            <label className="bp-h4" htmlFor="bp-season" style={{ marginTop: 12 }}>Season</label>
            <select id="bp-season" value={season} onChange={e => go({ season: e.target.value, tab })}>
              {(seasons.length ? seasons : [season]).map(s => <option key={s} value={s}>{s} regular season</option>)}
            </select>
            {tab === 'roles' && <>
              <label className="bp-h4" htmlFor="bp-role" style={{ marginTop: 12 }}>Role</label>
              <select id="bp-role" value={role} onChange={e => setRole(e.target.value as RoleKey)}>
                {ROLES.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
            </>}
            {(tab === 'workload' || tab === 'overview') && data && <>
              <label className="bp-h4" htmlFor="bp-asof" style={{ marginTop: 12 }}>Recent work as of</label>
              <input id="bp-asof" type="date" className="bp-date" value={asOf} min={games[0]?.date} max={data.asOf} onChange={e => setAsOf(e.target.value || null)} />
            </>}
          </div>
          {tab !== 'mlb' && tab !== 'finder' && data && (
            <div className="bp-card bp-pad">
              <div className="bp-h4">Pitchers</div>
              <div className="bp-plist">
                {([['Relievers', rps.filter(n => !n.pos)], ['Starters', sps], ['Position players', rps.filter(n => n.pos)]] as const).map(([lbl, arr]) => arr.length > 0 && (
                  <div key={lbl} className="bp-pgroup">
                    <div className="bp-grp">{lbl}</div>
                    {arr.map(n => (
                      <button key={n.id} className={n.id === selected ? 'on' : ''} onClick={() => select(n.id === selected ? null : n.id)}>
                        <span>{n.name} <small>{n.hand}</small></span><small className="num">{n.apps}</small>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="bp-card bp-pad bp-how">
            <div className="bp-h4">How to use: {T.label}</div>
            <ol>{(HOW[tab] ?? []).map(l => <li key={l}>{l}</li>)}</ol>
          </div>
        </aside>
      </div>
    </div>
  )
}

// Plain CSS @media (Tailwind responsive classes are unreliable under Turbopack, CLAUDE.md 4). Token colours via C only.
const CSS = `
.bp-root { color: ${C.ink}; font-size: 13px; line-height: 1.5; }
.bp-root .num { font-variant-numeric: tabular-nums; }
.bp-grid { display: grid; grid-template-columns: minmax(0,1fr) 330px; gap: 24px; align-items: start; }
.bp-card { background: ${C.card}; border: 1px solid ${C.line}; border-radius: 6px; }
.bp-pad { padding: 16px; }
.bp-kicker { font-size: 10px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: ${C.orangeText}; }
.bp-foot { font-size: 10px; color: ${C.faint}; line-height: 1.5; }
.bp-empty { padding: 24px; color: ${C.body}; background: ${C.card}; border: 1px solid ${C.line}; border-radius: 6px; }
.bp-banner { border-radius: 6px; overflow: hidden; }
.bp-banner-in { padding: 24px; display: flex; gap: 16px; align-items: center; }
.bp-logo { background: ${C.card}; border-radius: 6px; padding: 8px; flex: none; }
.bp-title { font-size: clamp(34px, 5.6vw, 56px); font-weight: 800; letter-spacing: -.02em; line-height: 1; margin: 4px 0; }
.bp-strip { display: flex; background: ${C.card}; color: ${C.ink}; border: 1px solid ${C.line}; border-top: none; border-radius: 0 0 6px 6px; }
.bp-strip div { flex: 1; padding: 12px 16px; border-right: 1px solid ${C.line}; }
.bp-strip div:last-child { border-right: none; }
.bp-strip b { display: block; font-size: 22px; font-weight: 800; }
.bp-strip span { font-size: 11px; font-weight: 600; color: ${C.mute}; }
.bp-tabs { display: flex; gap: 24px; border-bottom: 1px solid ${C.line}; margin: 24px 0 16px; overflow-x: auto; }
.bp-tab { font: inherit; background: none; border: none; border-bottom: 2px solid transparent; padding: 12px 0; min-height: 44px; font-weight: 700; color: ${C.mute}; cursor: pointer; white-space: nowrap; }
.bp-tab.on { color: ${C.ink}; border-color: ${C.orange}; }
.bp-question { font-size: 18px; font-weight: 700; margin: 0 0 4px; }
.bp-lede { color: ${C.body}; max-width: 1000px; margin: 0 0 16px; }
.bp-webcard { padding: 16px; }
.bp-webhead { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-bottom: 8px; }
.bp-seg { display: inline-flex; border: 1px solid ${C.lineStrong}; border-radius: 6px; overflow: hidden; }
.bp-seg button, .bp-back { font: inherit; font-weight: 700; font-size: 12px; border: none; background: ${C.card}; color: ${C.body}; padding: 0 14px; min-height: 36px; cursor: pointer; }
.bp-seg button.on { background: ${C.orangeTint}; color: ${C.orangeText}; }
.bp-back { border: 1px solid ${C.lineStrong}; border-radius: 6px; color: ${C.ink}; }
.bp-key { display: flex; gap: 16px; flex-wrap: wrap; align-items: center; font-size: 12px; color: ${C.body}; font-weight: 600; }
.bp-key i { display: inline-block; width: 22px; height: 0; border-top: 4px solid; vertical-align: middle; margin-right: 6px; border-radius: 2px; }
.bp-key i.dash { border-top: 2px dashed ${C.mute}; }
.bp-key .bp-sw { width: 16px; height: 12px; border: 1px solid; border-radius: 2px; }
.bp-key .bp-sw-line { width: 22px; height: 0; border: none; border-top: 2px solid ${C.stone}; }
.bp-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
.bp-web { display: block; width: 100%; min-width: 760px; height: auto; }
.bp-web text { font-family: ${SANS}; font-variant-numeric: tabular-nums; }
.bp-lbl { paint-order: stroke; stroke: ${C.card}; stroke-width: 3px; stroke-linejoin: round; }
.bp-readout { min-height: 22px; font-size: 12px; color: ${C.body}; padding: 8px 0 0; }
.bp-readout b { color: ${C.ink}; }
.bp-mchain { display: none; }
.bp-mh { font-size: 10px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: ${C.mute}; margin: 12px 0 4px; }
.bp-mrow { display: block; width: 100%; text-align: left; font: inherit; background: ${C.card}; border: none; border-bottom: 1px solid ${C.line}; padding: 8px 0; min-height: 44px; cursor: pointer; color: ${C.ink}; }
.bp-mrow small { display: block; color: ${C.mute}; font-weight: 600; font-size: 11px; }
.bp-mbar { display: block; height: 6px; border-radius: 2px; margin-top: 4px; }
.bp-mme { margin: 12px 0; padding: 12px; border: 1px solid ${C.orangeBorder}; background: ${C.orangeTint}; border-radius: 6px; text-align: center; }
.bp-mme b { display: block; font-size: 16px; }
.bp-mme small { color: ${C.mute}; font-weight: 600; }
.bp-thin td, .bp-mrow.bp-thin { color: ${C.faint}; }
.bp-detail { margin-top: 16px; padding: 16px; }
.bp-dhead { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
.bp-dhead h3 { margin: 0; font-size: 18px; font-weight: 800; }
.bp-tag { font-size: 10px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; padding: 2px 6px; border-radius: 6px; background: ${C.sand}; color: ${C.body}; }
.bp-tag-pos { background: ${C.blueTint}; color: ${C.blueText}; }
.bp-tiles { display: grid; grid-template-columns: repeat(6, minmax(0,1fr)); gap: 12px; margin-bottom: 24px; }
.bp-tile { border: 1px solid ${C.line}; border-radius: 6px; padding: 12px; }
.bp-tile b { display: block; font-size: 22px; font-weight: 800; line-height: 1.2; }
.bp-tile span { font-size: 11px; font-weight: 600; color: ${C.mute}; }
.bp-tile em { display: block; font-style: normal; font-size: 10px; color: ${C.faint}; margin-top: 4px; }
.bp-sub { font-size: 16px; font-weight: 700; margin: 0 0 4px; }
.bp-subq { color: ${C.body}; margin: 0 0 12px; max-width: 1000px; }
.bp-block { margin-bottom: 24px; }
.bp-tables { display: grid; grid-template-columns: minmax(0,1fr); gap: 24px; }
.bp-tscroll { overflow-x: auto; }
.bp-root table { width: 100%; border-collapse: collapse; font-size: 12px; }
.bp-root th { text-align: left; font-weight: 700; color: ${C.mute}; background: ${C.sand}; padding: 8px; font-size: 11px; white-space: nowrap; }
.bp-root td { padding: 8px; border-bottom: 1px solid ${C.line}; font-variant-numeric: tabular-nums; }
.bp-root .r { text-align: right; }
.bp-who { font-weight: 700; cursor: pointer; white-space: nowrap; }
.bp-lit td { background: ${C.orangeTint}; }
.bp-c { text-align: center !important; font-weight: 700; min-width: 56px; }
.bp-c small { display: block; font-size: 10px; font-weight: 600; color: ${C.mute}; }
.bp-pbar { display: inline-flex; height: 8px; width: 64px; border-radius: 2px; overflow: hidden; background: ${C.sand}; vertical-align: middle; }
.bp-pbar span { display: block; height: 100%; }
.bp-chain { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.bp-chip { font: inherit; font-size: 11px; font-weight: 700; padding: 2px 6px; border-radius: 6px; border: none; background: ${C.sand}; color: ${C.body}; cursor: pointer; white-space: nowrap; }
.bp-chip-me { background: ${C.orange}; color: ${C.card}; }
.bp-arrow { color: ${C.faint}; font-size: 11px; }
.bp-side { position: sticky; top: 16px; display: flex; flex-direction: column; gap: 16px; }
.bp-h4 { display: block; margin: 0 0 8px; font-size: 12px; font-weight: 800; }
.bp-side select { width: 100%; font: inherit; font-weight: 700; min-height: 44px; border: 1px solid ${C.lineStrong}; border-radius: 6px; background: ${C.sand}; padding: 0 12px; color: ${C.ink}; }
.bp-plist { max-height: 460px; overflow: auto; }
.bp-plist button { font: inherit; width: 100%; text-align: left; display: flex; justify-content: space-between; align-items: center; gap: 8px; border: none; background: none; padding: 6px 8px; border-radius: 6px; cursor: pointer; color: ${C.ink}; font-weight: 600; min-height: 32px; }
.bp-plist button:hover { background: ${C.soft}; }
.bp-plist button.on { background: ${C.orangeTint}; color: ${C.orangeText}; }
.bp-plist small { color: ${C.mute}; font-weight: 600; }
.bp-grp { font-size: 10px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: ${C.mute}; padding: 8px 8px 2px; }
.bp-how ol { margin: 0; padding-left: 18px; color: ${C.body}; }
.bp-how li { margin-bottom: 6px; }
.bp-kpis { display: grid; grid-template-columns: repeat(5, minmax(0,1fr)); gap: 12px; margin-bottom: 16px; }
.bp-kpi { border: 1px solid ${C.line}; background: ${C.card}; border-radius: 6px; padding: 12px; display: flex; flex-direction: column; gap: 2px; }
.bp-kpi b { font-size: 26px; font-weight: 800; line-height: 1.1; }
.bp-kpi-l { font-size: 10px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: ${C.mute}; }
.bp-kpi-s { font-size: 11px; font-weight: 600; color: ${C.mute}; }
.bp-readcard { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; border-radius: 6px; padding: 12px 16px; margin-top: 8px; }
.bp-readcard > div { flex: 1 1 320px; }
.bp-readlink { font-weight: 800; font-size: 13px; border: 1px solid; border-radius: 6px; padding: 8px 12px; text-decoration: none; min-height: 44px; display: inline-flex; align-items: center; }
.bp-gx { padding: 16px; margin-bottom: 16px; }
.bp-gx-sum { display: flex; align-items: stretch; gap: 12px; flex-wrap: wrap; margin: 12px 0; }
.bp-gx-box { flex: 1 1 200px; border: 1px solid ${C.line}; border-radius: 6px; padding: 12px; display: flex; flex-direction: column; gap: 4px; background: ${C.sand}; }
.bp-gx-box b { font-size: 28px; font-weight: 800; line-height: 1.1; }
.bp-gx-box span { font-size: 12px; color: ${C.body}; }
.bp-gx-op { align-self: center; font-size: 28px; font-weight: 800; color: ${C.mute}; }
.bp-gx-read { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 12px; }
.bp-gx-ex { border: 1px solid ${C.line}; border-left: 4px solid; border-radius: 6px; padding: 8px 12px; display: flex; flex-direction: column; gap: 2px; font-size: 12px; color: ${C.body}; }
.bp-gx-ex b { font-size: 14px; color: ${C.ink}; }
@media (max-width: 900px) { .bp-gx-read { grid-template-columns: minmax(0,1fr); } .bp-gx-op { display: none; } }
.bp-div { display: inline-flex; align-items: center; gap: 8px; }
.bp-div-track { position: relative; display: inline-block; width: 80px; height: 8px; background: ${C.sand}; border-radius: 2px; }
.bp-div-mid { position: absolute; left: 50%; top: -2px; bottom: -2px; width: 1px; background: ${C.mute}; }
@media (max-width: 1300px) { .bp-tiles { grid-template-columns: repeat(3, minmax(0,1fr)); } .bp-kpis { grid-template-columns: repeat(3, minmax(0,1fr)); } }
@media (max-width: 900px) {
  .bp-grid { grid-template-columns: minmax(0,1fr); }
  .bp-side { position: static; order: -1; }
  .bp-how { display: none; }
  .bp-plist { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; max-height: none; gap: 6px; padding-bottom: 4px; }
  .bp-pgroup { display: contents; }
  .bp-grp { display: none; }
  .bp-plist button { flex: none; width: auto; scroll-snap-align: start; min-height: 44px; border: 1px solid ${C.line}; background: ${C.card}; white-space: nowrap; }
  .bp-tiles, .bp-kpis { grid-template-columns: repeat(2, minmax(0,1fr)); }
  .bp-strip { flex-wrap: wrap; }
  .bp-strip div { flex: 1 1 50%; border-bottom: 1px solid ${C.line}; }
  .bp-seg button, .bp-back { min-height: 44px; }
  .bp-banner-in { padding: 16px; }
}
@media (max-width: 640px) {
  .bp-has-chain { display: none; }
  .bp-mchain { display: block; }
}
.bp-export { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-top: 12px; }
.bp-xbtn { font: inherit; font-weight: 800; font-size: 14px; color: ${C.card}; background: ${C.orange}; border: 1px solid ${C.orange}; border-radius: 6px; padding: 0 16px; min-height: 44px; cursor: pointer; }
.bp-xbtn:disabled { opacity: .6; cursor: default; }
.bp-selstrip { display: flex; gap: 12px; align-items: center; background: ${C.card}; border: 1px solid ${C.line}; border-left: 4px solid ${C.orange}; border-radius: 6px; padding: 8px 12px; margin-bottom: 16px; }
.bp-next { display: flex; justify-content: flex-end; margin-top: 16px; }
.bp-next button, .bp-open { font: inherit; font-weight: 800; font-size: 13px; color: ${C.orangeText}; background: ${C.orangeTint}; border: 1px solid ${C.orangeBorder}; border-radius: 6px; padding: 0 16px; min-height: 44px; cursor: pointer; }
.bp-open { margin-top: auto; align-self: flex-start; }
.bp-date { width: 100%; font: inherit; font-weight: 700; min-height: 44px; border: 1px solid ${C.lineStrong}; border-radius: 6px; background: ${C.sand}; padding: 0 12px; color: ${C.ink}; box-sizing: border-box; }
.bp-ovtiles { display: grid; grid-template-columns: repeat(5, minmax(0,1fr)); gap: 12px; margin-bottom: 16px; }
.bp-ovtiles .bp-tile small { display: block; font-size: 10px; color: ${C.faint}; margin-top: 2px; }
.bp-ov { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 16px; }
.bp-ovc { padding: 16px; display: flex; flex-direction: column; gap: 4px; }
.bp-ovrow { display: flex; justify-content: space-between; align-items: center; gap: 12px; border-bottom: 1px solid ${C.line}; padding: 6px 0; font-size: 13px; }
.bp-linkbtn { font: inherit; font-weight: 700; color: ${C.ink}; background: none; border: none; padding: 0; cursor: pointer; text-decoration: underline; text-decoration-color: ${C.lineStrong}; text-underline-offset: 3px; text-align: left; }
.bp-fchips { display: flex; gap: 8px; flex-wrap: wrap; }
.bp-fchip { font: inherit; font-size: 12px; font-weight: 700; min-height: 36px; padding: 0 12px; border-radius: 6px; border: 1px solid ${C.lineStrong}; background: ${C.card}; color: ${C.body}; cursor: pointer; white-space: nowrap; }
.bp-fchip.on { background: ${C.orangeTint}; border-color: ${C.orangeBorder}; color: ${C.orangeText}; }
.bp-rowhead { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; align-items: flex-start; }
.bp-mx td { border: 1px solid ${C.line}; }
.bp-changes { margin: 0; padding-left: 18px; color: ${C.body}; }
.bp-changes li { margin-bottom: 4px; }
.bp-weeks td.bp-wk { min-width: 18px; padding: 4px 2px; text-align: center; font-size: 10px; font-weight: 700; border: 1px solid ${C.card}; }
.bp-spot { display: inline-block; width: 60px; height: 8px; background: ${C.sand}; border-radius: 2px; vertical-align: middle; overflow: hidden; }
.bp-spot span { display: block; height: 100%; }
.bp-velo { display: flex; flex-direction: column; gap: 6px; }
.bp-velo-row { display: grid; grid-template-columns: 52px minmax(0,1fr) 120px; gap: 12px; align-items: center; }
.bp-velo-l { font-weight: 700; font-size: 12px; }
.bp-velo-track { position: relative; height: 22px; background: ${C.sand}; border-radius: 6px; }
.bp-velo-bar { position: absolute; top: 6px; height: 10px; background: ${C.orange}; opacity: .35; border-radius: 2px; }
.bp-velo-med { position: absolute; top: 2px; width: 3px; height: 18px; background: ${C.orangeText}; margin-left: -1px; border-radius: 1px; }
.bp-velo-track b { position: absolute; top: 2px; font-size: 12px; font-weight: 800; }
.bp-velo-axis { position: relative; height: 16px; }
.bp-velo-axis em { position: absolute; font-style: normal; font-size: 10px; color: ${C.mute}; transform: translateX(-50%); white-space: nowrap; }
.bp-trow-h td { background: ${C.soft}; font-weight: 800; font-size: 11px; color: ${C.body}; }
.bp-root tr.bp-on td { background: ${C.orangeTint}; }
.bp-short { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 12px; }
.bp-short-c { border: 1px solid ${C.line}; border-top: 4px solid; border-radius: 6px; padding: 12px; display: flex; flex-direction: column; gap: 2px; }
.bp-math { background: ${C.sand}; font-size: 12px; color: ${C.body}; }
.bp-games { display: grid; grid-template-columns: 300px minmax(0,1fr); gap: 16px; align-items: start; }
.bp-glist { max-height: 720px; overflow: auto; display: flex; flex-direction: column; }
.bp-grow { flex: none; font: inherit; display: grid; grid-template-columns: 44px 1fr auto; gap: 4px 8px; text-align: left; background: none; border: none; border-bottom: 1px solid ${C.line}; padding: 8px; cursor: pointer; color: ${C.ink}; min-height: 44px; }
.bp-grow small { grid-column: 1 / -1; color: ${C.mute}; font-size: 11px; }
.bp-grow.on { background: ${C.orangeTint}; }
.bp-tl { border-top: 1px solid ${C.line}; padding: 12px 0; }
.bp-tl-h { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.bp-tl-t td { padding: 4px 8px; font-size: 12px; }
@media (max-width: 1300px) { .bp-ovtiles { grid-template-columns: repeat(3, minmax(0,1fr)); } }
@media (max-width: 900px) {
  .bp-ov, .bp-short, .bp-games { grid-template-columns: minmax(0,1fr); }
  .bp-ovtiles { grid-template-columns: repeat(2, minmax(0,1fr)); }
  .bp-glist { max-height: 320px; }
  .bp-velo-row { grid-template-columns: 44px minmax(0,1fr) 84px; }
  .bp-fchip { min-height: 44px; }
}
`
