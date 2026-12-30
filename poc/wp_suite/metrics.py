"""Steps 2-4: cache/{gamePk}.json -> tables -> team metrics -> out/*.json + out/validation.txt. Standard library only.
Time is outs: a state (win probability after a play) is weighted by the outs recorded before the next play. Shares are computed per game, then
averaged over the team's games, so long games do not dominate. Nothing is filled in: a game that cannot be parsed is logged and skipped."""
import json, os, sys, math, collections, datetime
SEASON = int(sys.argv[1]) if len(sys.argv) > 1 else 2025   # python3 metrics.py 2026
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = f'{HERE}/out/{SEASON}'; CACHE = f'{HERE}/cache/{SEASON}'; os.makedirs(f'{OUT}/game_curves', exist_ok=True)
LOG = []
def warn(msg): LOG.append(msg); print('WARN', msg)

sched = json.load(open(f'{OUT}/schedule_raw.json'))
teams = {t['id']: t for t in json.load(open(f'{OUT}/teams_raw.json'))['teams']}
ABBR = {i: t['abbreviation'] for i, t in teams.items()}

# ---------- games table ----------
games = {}
for x in sched['dates']:
    for g in x['games']:
        if g['status']['detailedState'] not in ('Final', 'Completed Early'): continue
        h, a = g['teams']['home'], g['teams']['away']
        games[g['gamePk']] = dict(game_pk=g['gamePk'], date=g['officialDate'], home_id=h['team']['id'], away_id=a['team']['id'],
            home_abbr=ABBR[h['team']['id']], away_abbr=ABBR[a['team']['id']], home_runs=h['score'], away_runs=a['score'], status=g['status']['detailedState'])

# ---------- wp_states per game ----------
def build_states(pk):
    """Returns (states, plays). state = dict(seq, inning, half, outs_before, outs_after, home_wp, li, outs_w, home_runs, away_runs, desc).
    State k is the position AFTER play k (k=0 is the game start). outs_w = outs recorded by play k+1 (the time spent in state k)."""
    p = f'{CACHE}/{pk}.json'
    if not os.path.exists(p): warn(f'{pk}: no cache file'); return None
    d = json.load(open(p))
    if not d: warn(f'{pk}: empty winProbability'); return None
    d = sorted(d, key=lambda e: e['atBatIndex'])
    pre0 = d[0]['homeTeamWinProbability'] - d[0]['homeTeamWinProbabilityAdded']
    if abs(pre0 - 50) > 0.5: warn(f'{pk}: first-play pre-WP is {pre0:.1f}, not 50')
    st = [dict(seq=0, inning=1, half='top', outs_before=0, outs_after=0, home_wp=round(pre0, 2), li=None, outs_w=0, home_runs=0, away_runs=0, desc='Start of game', outs_delta=0)]
    prev = None
    for e in d:
        a = e['about']; half = a['halfInning']; inn = a['inning']
        ob = prev['outs_after'] if prev and prev['inning'] == inn and prev['half'] == half else 0
        oa = e['count']['outs']; delta = oa - ob
        if delta < 0 or delta > 3: warn(f'{pk}: bad outs delta {delta} at ab {a["atBatIndex"]}'); return None
        s = dict(seq=len(st), inning=inn, half=half, outs_before=ob, outs_after=oa, home_wp=e['homeTeamWinProbability'], li=e.get('leverageIndex'), outs_w=0,
                 home_runs=e['result']['homeScore'], away_runs=e['result']['awayScore'], desc=f"{e['result'].get('event','')}: {e['result'].get('description','')}"[:140], outs_delta=delta)
        st.append(s); prev = s
    for k in range(len(st) - 1): st[k]['outs_w'] = st[k + 1]['outs_delta']
    last = st[-1]
    if last['home_wp'] not in (0.0, 100.0): warn(f'{pk}: last state WP {last["home_wp"]} is not 0/100'); return None
    # Home leads after the top of the 9th+ (bottom half skipped): the 3 outs never played are credited to the home team at WP=100.
    last['skipped_bottom'] = last['half'] == 'top' and last['inning'] >= 9 and last['home_wp'] == 100.0
    if last['skipped_bottom']: last['outs_w'] = 3
    return st

STATECAL = collections.defaultdict(lambda: [0, 0])   # 5-point team-POV bins over every lasting state: [states, states whose team went on to win]
def team_pov(states, is_home):
    return [(s['home_wp'] if is_home else 100 - s['home_wp']) for s in states]

BANDS = [(0, 10), (10, 25), (25, 40), (40, 60), (60, 75), (75, 90), (90, 100.0001)]
CPS = [4, 6, 7, 8, 9]
ET = [50, 60, 75, 90]; PT = [40, 25, 10]

def analyse(pk, g, st, side):
    """One team's view of one game."""
    is_home = side == 'home'
    wp = team_pov(st, is_home); w = [s['outs_w'] for s in st]
    tot = sum(w)
    if tot <= 0: warn(f'{pk}: zero total outs weight'); return None
    runs_f = g['home_runs'] if is_home else g['away_runs']; runs_a = g['away_runs'] if is_home else g['home_runs']
    won = runs_f > runs_a
    sh = lambda f: sum(wi for wi, v in zip(w, wp) if f(v)) / tot
    r = dict(game_pk=pk, date=g['date'], team_id=g['home_id'] if is_home else g['away_id'], opp_id=g['away_id'] if is_home else g['home_id'],
             is_home=is_home, won=won, rs=runs_f, ra=runs_a, outs=tot,
             control=sum(wi * v for wi, v in zip(w, wp)) / tot,
             et={x: sh(lambda v, x=x: v >= x) for x in ET}, pt={x: sh(lambda v, x=x: v <= x) for x in PT},
             bands=[sh(lambda v, lo=lo, hi=hi: lo <= v < hi) for lo, hi in BANDS])
    pers = wp[:-1]   # states that last into a following play; the terminal 0/100 is the result, not a state the team lived in (except skipped bottom 9th)
    if st[-1].get('skipped_bottom'): pers = wp
    r['min'] = min(pers); r['max'] = max(pers)
    first = lambda f: next((v for v in pers if f(v)), None)
    r['x75'] = first(lambda v: v >= 75); r['x90'] = first(lambda v: v >= 90); r['x25'] = first(lambda v: v <= 25); r['x10'] = first(lambda v: v <= 10)
    # flips: crossings of 50 between consecutive states (an exact 50 keeps the previous side)
    side_prev = 0; flips = 0
    for v in wp:
        sd = 1 if v > 50 else -1 if v < 50 else 0
        if sd != 0:
            if side_prev != 0 and sd != side_prev: flips += 1
            side_prev = sd
    r['flips'] = flips
    r['x60'] = first(lambda v: v >= 60); r['x40'] = first(lambda v: v <= 40)
    # checkpoints: the team's win probability entering the top of inning N (the state before that half's first play); absent if the game ended earlier
    r['cp'] = {}
    for n_ in CPS:
        k = next((k for k in range(len(st) - 1) if st[k + 1]['inning'] == n_ and st[k + 1]['half'] == 'top'), None)
        if k is not None: r['cp'][n_] = wp[k]
    for v in pers: b_ = min(int(v // 5), 19); STATECAL[b_][0] += 1; STATECAL[b_][1] += won
    deltas = [abs(wp[k + 1] - wp[k]) for k in range(len(wp) - 1)]
    r['swing'] = sum(deltas)
    if deltas:
        k = max(range(len(deltas)), key=deltas.__getitem__)
        r['maxswing'] = deltas[k]; r['maxswing_desc'] = st[k + 1]['desc']; r['maxswing_inning'] = f"{st[k+1]['half'][0].upper()}{st[k+1]['inning']}"
    # score-based comeback: won after trailing on the scoreboard at some point
    r['trailed'] = any((s['home_runs'] < s['away_runs']) if is_home else (s['away_runs'] < s['home_runs']) for s in st)
    r['comeback_win'] = won and r['trailed']
    # luck contribution of this game: (won - expected) at the first crossing of 75 up, and of 25 down
    luck = 0.0
    if r['x75'] is not None: luck += (1 if won else 0) - r['x75'] / 100
    if r['x25'] is not None: luck += (1 if won else 0) - r['x25'] / 100
    r['luck_game'] = luck
    return r

# ---------- run ----------
rows = []; allstates = {}; calib = collections.defaultdict(lambda: [0, 0]); n_ok = 0; skipped = []
for pk, g in sorted(games.items(), key=lambda kv: (kv[1]['date'], kv[0])):
    st = build_states(pk)
    if st is None: skipped.append(pk); continue
    if g['home_runs'] == g['away_runs']: warn(f'{pk}: tied final'); skipped.append(pk); continue
    # score of last state must match the schedule's final score, else the game feed is incomplete
    if (st[-1]['home_runs'], st[-1]['away_runs']) != (g['home_runs'], g['away_runs']): warn(f"{pk}: feed score {st[-1]['away_runs']}-{st[-1]['home_runs']} vs schedule {g['away_runs']}-{g['home_runs']}")
    if (st[-1]['home_wp'] == 100.0) != (g['home_runs'] > g['away_runs']): warn(f'{pk}: WP winner disagrees with final score'); skipped.append(pk); continue
    hw = g['home_runs'] > g['away_runs']
    for s in st[:-1]:
        b = min(int(s['home_wp'] // 10), 9); calib[b][0] += 1; calib[b][1] += hw
    for side in ('home', 'away'):
        r = analyse(pk, g, st, side)
        if r: rows.append(r)
    allstates[pk] = st; n_ok += 1

by_team = collections.defaultdict(list)
for r in rows: by_team[r['team_id']].append(r)

def mean(xs): xs = list(xs); return sum(xs) / len(xs) if xs else None
def ols(xs, ys):
    mx, my = mean(xs), mean(ys); sxx = sum((x - mx) ** 2 for x in xs)
    b = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sxx; return my - b * mx, b
def corr(xs, ys):
    mx, my = mean(xs), mean(ys); sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    return sxy / math.sqrt(sum((x - mx) ** 2 for x in xs) * sum((y - my) ** 2 for y in ys))

team_rows = []
for tid, rs in by_team.items():
    G = len(rs); W = sum(r['won'] for r in rs)
    def conv(key, thr_up):
        opps = [r for r in rs if r[key] is not None]
        wins = sum(r['won'] for r in opps); exp = sum(r[key] / 100 for r in opps)
        return dict(opps=len(opps), wins=wins, rate=(wins / len(opps)) if opps else None, expected=exp, edge=wins - exp)
    t = dict(team_id=tid, abbr=ABBR[tid], name=teams[tid]['name'], games=G, wins=W, losses=G - W, win_pct=W / G,
             rs=sum(r['rs'] for r in rs), ra=sum(r['ra'] for r in rs))
    t['mean_control'] = mean(r['control'] for r in rs)
    for x in ET: t[f'ET{x}'] = mean(r['et'][x] for r in rs)
    for x in PT: t[f'PT{x}'] = mean(r['pt'][x] for r in rs)
    t['bands'] = [mean(r['bands'][i] for r in rs) for i in range(len(BANDS))]
    t['grip75'] = conv('x75', True); t['grip90'] = conv('x90', True); t['fight25'] = conv('x25', False); t['fight10'] = conv('x10', False)
    t['slip75'] = t['grip75']['opps'] - t['grip75']['wins']; t['slip90'] = t['grip90']['opps'] - t['grip90']['wins']
    t['flips_pg'] = mean(r['flips'] for r in rs); t['swing_pg'] = mean(r['swing'] for r in rs)
    ms = max(rs, key=lambda r: r['maxswing']); t['max_swing'] = dict(value=ms['maxswing'], game_pk=ms['game_pk'], date=ms['date'], inning=ms['maxswing_inning'], play=ms['maxswing_desc'])
    wins_r = [r for r in rs if r['won']]; loss_r = [r for r in rs if not r['won']]
    t['deepest_hole_win'] = min(r['min'] for r in wins_r) if wins_r else None; t['highest_peak_loss'] = max(r['max'] for r in loss_r) if loss_r else None
    t['edge_luck'] = t['grip75']['edge'] + t['fight25']['edge']
    t['comeback_wins_score'] = sum(r['comeback_win'] for r in rs)
    p = t['rs'] ** 1.83 / (t['rs'] ** 1.83 + t['ra'] ** 1.83); t['pyth_wins'] = p * G; t['pyth_resid'] = W - p * G
    t['run_diff'] = t['rs'] - t['ra']
    team_rows.append(t)

a0, b0 = ols([t['mean_control'] for t in team_rows], [t['wins'] for t in team_rows])
for t in team_rows:
    t['control_expected_wins'] = a0 + b0 * t['mean_control']; t['luck_vs_control'] = t['wins'] - t['control_expected_wins']
team_rows.sort(key=lambda t: -t['mean_control'])
fit = dict(intercept=a0, slope=b0, y='wins', x='mean_control')
json.dump(dict(generated=datetime.datetime.now().isoformat(timespec='seconds'), season=SEASON, source=f'MLB Stats API win probability, {SEASON} regular season', fit=fit,
               band_edges=[0, 10, 25, 40, 60, 75, 90, 100], games_used=n_ok, teams=team_rows), open(f'{OUT}/team_season.json', 'w'))

# calibration.json: win probability against how often teams actually won
def bins(pairs, width):
    nb = int(100 / width); acc = [[0, 0, 0.0] for _ in range(nb)]
    for v, won in pairs:
        b_ = min(int(v // width), nb - 1); acc[b_][0] += 1; acc[b_][1] += won; acc[b_][2] += v
    return [dict(lo=i * width, hi=(i + 1) * width, n=a[0], wins=a[1], mean_wp=(a[2] / a[0] if a[0] else None)) for i, a in enumerate(acc)]
cal = dict(states=[dict(lo=b_ * 5, hi=b_ * 5 + 5, n=STATECAL[b_][0], wins=STATECAL[b_][1]) for b_ in range(20)], checkpoints={}, teams={})
for n_ in CPS:
    pairs = [(r['cp'][n_], r['won']) for r in rows if n_ in r['cp']]
    cal['checkpoints'][str(n_)] = dict(n=len(pairs), bins=bins(pairs, 10))
LADDER = [('x10', 'down', 10), ('x25', 'down', 25), ('x40', 'down', 40), ('x60', 'up', 60), ('x75', 'up', 75), ('x90', 'up', 90)]
for tid, rs in by_team.items():
    t_ = {}
    for n_ in CPS:
        rr = [r for r in rs if n_ in r['cp']]
        t_[str(n_)] = dict(n=len(rr), wins=sum(r['won'] for r in rr), exp=sum(r['cp'][n_] for r in rr) / 100)
    lad = []
    for key, dr, thr in LADDER:
        rr = [r for r in rs if r[key] is not None]
        lad.append(dict(thr=thr, dir=dr, n=len(rr), wins=sum(r['won'] for r in rr), exp=sum(r[key] for r in rr) / 100))
    cal['teams'][ABBR[tid]] = dict(checkpoints=t_, ladder=lad, name=teams[tid]['name'], games=len(rs), wins=sum(r['won'] for r in rs))
cal['league_ladder'] = [dict(thr=thr, dir=dr, n=sum(x['ladder'][i]['n'] for x in cal['teams'].values()), wins=sum(x['ladder'][i]['wins'] for x in cal['teams'].values()), exp=sum(x['ladder'][i]['exp'] for x in cal['teams'].values())) for i, (_, dr, thr) in enumerate(LADDER)]
cal['games_used'] = n_ok
json.dump(cal, open(f'{OUT}/calibration.json', 'w'))

# cube.json: counts for the interactive dashboard. One cell per club x home/away x inning x batting-or-fielding x month x 5-point win probability band.
# [n, wins] count every lasting state (the position between two plays); [g, gw] count each game once per cell. The context of a state (inning, who is batting) is the half-inning
# of the NEXT play, because that is where the state is lived. Client-side filters add cells up; nothing here is modelled.
TEAMS_SORTED = sorted(ABBR[t] for t in by_team)
cube = {}
for pk_, st_ in allstates.items():
    g_ = games[pk_]; month = int(g_['date'][5:7]); home_won = st_[-1]['home_wp'] == 100.0
    for is_home in (True, False):
        ti = TEAMS_SORTED.index(ABBR[g_['home_id'] if is_home else g_['away_id']]); won = int(home_won if is_home else not home_won); seen = set()
        for k in range(len(st_) - 1):
            ctx = st_[k + 1]; wp_ = st_[k]['home_wp'] if is_home else 100 - st_[k]['home_wp']
            key = (ti, int(is_home), min(ctx['inning'], 10), int((ctx['half'] == 'top') != is_home), month, min(int(wp_ // 5), 19))
            e = cube.setdefault(key, [0, 0, 0, 0, 0.0]); e[0] += 1; e[1] += won; e[4] += wp_
            if key not in seen: seen.add(key); e[2] += 1; e[3] += won
json.dump(dict(season=SEASON, teams=TEAMS_SORTED, cols=['team', 'home', 'inning', 'batting', 'month', 'bin', 'n', 'wins', 'games', 'game_wins', 'wp_sum'],
               rows=[list(k) + v[:4] + [round(v[4], 1)] for k, v in sorted(cube.items())]), open(f'{OUT}/cube.json', 'w'), separators=(',', ':'))

# team_games.json (compact)
tg = []
rnd = lambda v: None if v is None else round(v, 2)
for r in sorted(rows, key=lambda r: (r['date'], r['game_pk'])):
    tg.append(dict(game_pk=r['game_pk'], date=r['date'], team=ABBR[r['team_id']], opp=ABBR[r['opp_id']], home=r['is_home'], won=r['won'], rs=r['rs'], ra=r['ra'],
        min=rnd(r['min']), max=rnd(r['max']), flips=r['flips'], swing=rnd(r['swing']), x75=rnd(r['x75']), x90=rnd(r['x90']), x25=rnd(r['x25']), x10=rnd(r['x10']),
        control=rnd(r['control']), et90=rnd(r['et'][90]), luck=rnd(r['luck_game']), maxswing=rnd(r['maxswing'])))
json.dump(tg, open(f'{OUT}/team_games.json', 'w'))

# ---------- showcase games ----------
def curve(pk, side, why):
    st = allstates[pk]; g = games[pk]; is_home = side == 'home'; wp = team_pov(st, is_home)
    x = 0; pts = []
    for k, s in enumerate(st):
        pts.append(dict(x=x, wp=round(wp[k], 1), inn=s['inning'], half=s['half'], desc=s['desc'] if k else 'Start of game', rs=(s['home_runs'] if is_home else s['away_runs']), ra=(s['away_runs'] if is_home else s['home_runs'])))
        x += s['outs_w']
    tid = g['home_id'] if is_home else g['away_id']; r = next(r for r in by_team[tid] if r['game_pk'] == pk)
    return dict(game_pk=pk, date=g['date'], team=ABBR[tid], opp=ABBR[g['away_id'] if is_home else g['home_id']], home=is_home, won=r['won'], rs=r['rs'], ra=r['ra'],
        why=why, points=pts, min=r['min'], max=r['max'], flips=r['flips'], maxswing=r['maxswing'], maxswing_desc=r['maxswing_desc'], total_outs=x)
show = {}
wins_r = [r for r in rows if r['won']]; loss_r = [r for r in rows if not r['won']]
pick = {
 'fightback': (min(wins_r, key=lambda r: r['min']), 'Biggest fightback win: lowest win probability reached in a game that team then won'),
 'slip': (max(loss_r, key=lambda r: r['max']), 'Worst slip: highest win probability reached in a game that team then lost'),
 'flips': (max(rows, key=lambda r: (r['flips'], r['swing'])), 'Most flips: win probability crossed 50% the most times'),
 'swing': (max(rows, key=lambda r: r['maxswing']), 'Biggest single-play swing in win probability'),
 'dominant': (max(wins_r, key=lambda r: r['et'][90]), 'Most dominant win: largest share of game time at 90% or higher'),
}
index = []
for k, (r, why) in pick.items():
    side = 'home' if r['is_home'] else 'away'; c = curve(r['game_pk'], side, why); c['kind'] = k
    key = f'{r["game_pk"]}_{c["team"]}'   # keyed by game AND club: one game can be both a club's fightback win and the other club's slip
    json.dump(c, open(f'{OUT}/game_curves/{key}.json', 'w'))
    index.append(dict(kind=k, key=key, game_pk=r['game_pk'], team=c['team'], opp=c['opp'], date=c['date'], won=c['won'], rs=c['rs'], ra=c['ra'], why=why))
json.dump(index, open(f'{OUT}/game_curves/index.json', 'w'))
# each team's most notable game = its biggest fightback win (lowest win probability in a game it then won), so clicking any club in the mockup has a game to show
notable = {}
for tid, rs in by_team.items():
    w = [r for r in rs if r['won']]
    if not w: continue
    r = min(w, key=lambda r: r['min']); side = 'home' if r['is_home'] else 'away'
    c = curve(r['game_pk'], side, f"{ABBR[tid]}'s biggest fightback win: lowest win probability reached in a game it then won"); c['kind'] = 'team'
    json.dump(c, open(f'{OUT}/game_curves/{r["game_pk"]}_{ABBR[tid]}.json', 'w')); notable[ABBR[tid]] = f'{r["game_pk"]}_{ABBR[tid]}'
json.dump(notable, open(f'{OUT}/game_curves/team_notable.json', 'w'))

# ---------- validation ----------
V = []
P = lambda s='': V.append(s)
P(f'games parsed {n_ok} of {len(games)}; skipped {len(skipped)}: {skipped[:20]}')
P(f'warnings: {len(LOG)}')
P('\nCALIBRATION (home WP of every lasting state, PA level, vs home team actual win rate)')
P('WP bin      states   actual home win%   bin midpoint')
for b in range(10):
    n, w = calib[b]; P(f'{b*10:>3}-{b*10+10:<3}   {n:>7}   {100*w/n:>8.1f}%          {b*10+5}')
P('\nCHECKPOINT CALIBRATION (team win probability entering the top of inning N vs actual win rate, both sides pooled)')
for n_ in CPS:
    c = cal['checkpoints'][str(n_)]; tot_w = sum(b_['wins'] for b_ in c['bins']); P(f"inning {n_}: n={c['n']}, mean WP {sum((b_['mean_wp'] or 0)*b_['n'] for b_ in c['bins'])/max(c['n'],1):.1f}%, actual win rate {100*tot_w/max(c['n'],1):.1f}%")
P('\nCORRELATIONS across 30 teams')
P(f"Mean Control vs run differential : r = {corr([t['mean_control'] for t in team_rows],[t['run_diff'] for t in team_rows]):.3f}")
P(f"ET50 vs run differential         : r = {corr([t['ET50'] for t in team_rows],[t['run_diff'] for t in team_rows]):.3f}")
P(f"Mean Control vs wins             : r = {corr([t['mean_control'] for t in team_rows],[t['wins'] for t in team_rows]):.3f}")
P(f"Edge Luck vs Pythagorean residual: r = {corr([t['edge_luck'] for t in team_rows],[t['pyth_resid'] for t in team_rows]):.3f}")
P(f"Luck vs Control vs Pythag resid  : r = {corr([t['luck_vs_control'] for t in team_rows],[t['pyth_resid'] for t in team_rows]):.3f}")
P(f"OLS wins = {a0:.2f} + {b0:.3f} x MeanControl")
P('\nSANITY')
P(f"league sum Hold Edge75 = {sum(t['grip75']['edge'] for t in team_rows):+.2f}; Fightback Edge25 = {sum(t['fight25']['edge'] for t in team_rows):+.2f}; Edge Luck total = {sum(t['edge_luck'] for t in team_rows):+.2f}")
pk_w = collections.Counter(r['game_pk'] for r in rows if r['won'])
P(f"games with exactly one winner: {sum(1 for v in pk_w.values() if v==1)} of {n_ok}; games with 0 or 2 winners: {n_ok - sum(1 for v in pk_w.values() if v==1)}")
P(f"team games per club: min {min(t['games'] for t in team_rows)} max {max(t['games'] for t in team_rows)}; total wins {sum(t['wins'] for t in team_rows)} = total losses {sum(t['losses'] for t in team_rows)}")
oc = [r['outs'] for r in rows]; P(f"outs per team-game: min {min(oc)} mean {mean(oc):.1f} max {max(oc)}")
for ab in ('TOR', 'LAD'):
    t = next(t for t in team_rows if t['abbr'] == ab); P(f"{ab} score-based comeback wins (won after trailing at any point): {t['comeback_wins_score']}  (expected ~49 TOR / ~48 LAD)")
P('\nTEAM TABLE (sorted by Mean Control)')
P('team  W-L     MeanCtl  ET75   PT25   Grip75 (W/opps vs exp)    Fight25 (W/opps vs exp)   EdgeLuck  LvC    PythRes  flips swing')
for t in team_rows:
    g, f = t['grip75'], t['fight25']
    P(f"{t['abbr']:<5} {t['wins']}-{t['losses']:<4} {t['mean_control']:>6.1f}  {100*t['ET75']:>4.0f}%  {100*t['PT25']:>4.0f}%   {g['wins']:>3}/{g['opps']:<3} vs {g['expected']:>5.1f}        {f['wins']:>3}/{f['opps']:<3} vs {f['expected']:>5.1f}       {t['edge_luck']:>+6.1f}  {t['luck_vs_control']:>+5.1f}  {t['pyth_resid']:>+6.1f}   {t['flips_pg']:.2f}  {t['swing_pg']:.0f}")
P('\nSHOWCASE GAMES')
for i in index: P(f"{i['kind']:<10} {i['date']} {i['team']} {i['rs']}-{i['ra']} vs {i['opp']} ({'W' if i['won'] else 'L'})  gamePk {i['game_pk']}")
P('\nWARNINGS'); V.extend(LOG[:60])
open(f'{OUT}/validation.txt', 'w').write('\n'.join(V)); print('\n'.join(V))
