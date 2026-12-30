"""Which blown-lead / comeback rule is usable? For each candidate rule: games per team per season, loss/win rate, and how repeatable it is from 2025 to 2026 across the 30 clubs. Standard library only."""
import json, math, collections, os
H = os.path.dirname(os.path.abspath(__file__))
def load(season):
    sched = json.load(open(f'{H}/out/{season}/schedule_raw.json')); G = {}
    for x in sched['dates']:
        for g in x['games']:
            if g['status']['detailedState'] in ('Final', 'Completed Early'): G[g['gamePk']] = g
    return G
def team_games(season):
    G = load(season); rows = []
    for pk, g in G.items():
        p = f'{H}/cache/{season}/{pk}.json'
        if not os.path.exists(p): continue
        d = sorted(json.load(open(p)), key=lambda e: e['atBatIndex'])
        hw = g['teams']['home']['score'] > g['teams']['away']['score']
        # states after each play, score after each play, context inning of the next play
        wp = [d[0]['homeTeamWinProbability'] - d[0]['homeTeamWinProbabilityAdded']] + [e['homeTeamWinProbability'] for e in d]
        sc = [(0, 0)] + [(e['result']['homeScore'], e['result']['awayScore']) for e in d]
        nxt = [(e['about']['inning'], e['about']['halfInning']) for e in d]
        for side in ('home', 'away'):
            ih = side == 'home'; tid = g['teams'][side]['team']['id']; won = hw if ih else not hw
            pw = [(v if ih else 100 - v) for v in wp[:-1]]     # lasting states
            r = dict(team=tid, won=won, mx=max(pw), mn=min(pw))
            for n in (7, 8):   # entering the top of inning n
                k = next((k for k in range(len(d)) if nxt[k] == (n, 'top')), None)
                if k is not None:
                    hs, as_ = sc[k]; f, a = (hs, as_) if ih else (as_, hs)
                    r[f'lead{n}'] = 1 if f > a else (-1 if f < a else 0)
            rows.append(r)
    return rows
def tally(rows):
    out = collections.defaultdict(lambda: collections.defaultdict(lambda: [0, 0]))   # team -> rule -> [opps, hit]
    for r in rows:
        t = out[r['team']]
        for th in (60, 75, 90, 95):
            if r['mx'] >= th: t[f'led>={th}'][0] += 1; t[f'led>={th}'][1] += (not r['won'])      # hit = threw it away
        for th in (40, 25, 10, 5):
            if r['mn'] <= th: t[f'trail<={th}'][0] += 1; t[f'trail<={th}'][1] += r['won']        # hit = fought back
        for n in (7, 8):
            if r.get(f'lead{n}') == 1: t[f'ahead entering {n}th'][0] += 1; t[f'ahead entering {n}th'][1] += (not r['won'])
            if r.get(f'lead{n}') == -1: t[f'behind entering {n}th'][0] += 1; t[f'behind entering {n}th'][1] += r['won']
    return out
def corr(a, b):
    ma, mb = sum(a) / len(a), sum(b) / len(b); sab = sum((x - ma) * (y - mb) for x, y in zip(a, b))
    d = math.sqrt(sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b)); return sab / d if d else float('nan')
T = {y: tally(team_games(y)) for y in (2025, 2026)}
teams = sorted(set(T[2025]) & set(T[2026])); rules = list(T[2025][teams[0]].keys())
print(f"{'rule':<22}{'games/team/yr':>14}{'hit rate':>10}{'hits/team':>11}{'r(count 25->26)':>17}{'r(rate 25->26)':>16}{'min opps':>10}")
for rule in rules:
    opp = [sum(T[y][t][rule][0] for t in teams) / 30 for y in (2025, 2026)]; hit = [sum(T[y][t][rule][1] for t in teams) / 30 for y in (2025, 2026)]
    rc = corr([T[2025][t][rule][1] for t in teams], [T[2026][t][rule][1] for t in teams])
    rr = corr([T[2025][t][rule][1] / max(T[2025][t][rule][0], 1) for t in teams], [T[2026][t][rule][1] / max(T[2026][t][rule][0], 1) for t in teams])
    mn = min(T[y][t][rule][0] for y in (2025, 2026) for t in teams)
    print(f"{rule:<22}{(opp[0]+opp[1])/2:>14.1f}{100*(hit[0]+hit[1])/(opp[0]+opp[1]):>9.1f}%{(hit[0]+hit[1])/2:>11.1f}{rc:>17.2f}{rr:>16.2f}{mn:>10}")
