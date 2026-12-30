"""Step 3a: fetch a regular-season schedule (python3 fetch.py 2026), team list and every game's winProbability (trimmed fields).
Throttled to <= 2 requests/sec; every raw response cached in cache/{gamePk}.json so reruns never refetch.
A game that fails is logged to out/fetch_errors.log and skipped; nothing is filled in."""
import json, os, sys, time, urllib.parse, urllib.request
SEASON = int(sys.argv[1]) if len(sys.argv) > 1 else 2025   # python3 fetch.py 2026
HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = f'{HERE}/cache/{SEASON}'; OUT = f'{HERE}/out/{SEASON}'
os.makedirs(CACHE, exist_ok=True); os.makedirs(OUT, exist_ok=True)
API = 'https://statsapi.mlb.com/api/v1'
FIELDS = 'atBatIndex,about,halfInning,isTopInning,inning,count,outs,result,event,eventType,description,awayScore,homeScore,isOut,homeTeamWinProbability,awayTeamWinProbability,homeTeamWinProbabilityAdded,leverageIndex'
_last = [0.0]

def get(url, tries=3):
    for i in range(tries):
        wait = 0.5 - (time.time() - _last[0])
        if wait > 0: time.sleep(wait)
        _last[0] = time.time()
        try:
            return json.load(urllib.request.urlopen(url, timeout=40))
        except Exception as e:
            print('retry', i + 1, url[-60:], e, flush=True); time.sleep(2 * (i + 1))
    return None

def main():
    sched = get(f'{API}/schedule?sportId=1&season={SEASON}&gameType=R')
    teams = get(f'{API}/teams?sportId=1&season={SEASON}')
    if not sched or not teams: print('ERROR: schedule/teams failed'); return
    json.dump(sched, open(f'{OUT}/schedule_raw.json', 'w')); json.dump(teams, open(f'{OUT}/teams_raw.json', 'w'))
    pks = sorted({g['gamePk'] for x in sched['dates'] for g in x['games'] if g['status']['detailedState'] in ('Final', 'Completed Early')})
    todo = [p for p in pks if not os.path.exists(f'{CACHE}/{p}.json')]
    print(f'{len(pks)} games, {len(todo)} to fetch', flush=True)
    errs = open(f'{OUT}/fetch_errors.log', 'a')
    for i, pk in enumerate(todo, 1):
        d = get(f'{API}/game/{pk}/winProbability?' + urllib.parse.urlencode({'fields': FIELDS}))
        if not d: errs.write(f'{pk}\n'); errs.flush(); print('ERROR game', pk, flush=True); continue
        json.dump(d, open(f'{CACHE}/{pk}.json', 'w'))
        if i % 100 == 0: print(f'{i}/{len(todo)}', flush=True)
    print('DONE', flush=True)
main()
