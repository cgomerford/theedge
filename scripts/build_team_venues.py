"""Writes src/lib/lab-profile/team-venues.json: where every club (MLB, minors, winter and fall ball) has played, by season.

Source: MLB Stats API /teams and /venues. Run it once a year, after the season's clubs are set. The career map reads this file, so a
page render never looks up venues one by one. Only this script writes the file.
Format: {teamId: [[fromSeason, name, venue, city, state, lat, lng, sportId, approximate], ...]} with a new entry only when something changed.
"""
from __future__ import annotations
import datetime, json, urllib.request

B = 'https://statsapi.mlb.com/api/v1'
OUT = 'src/lib/lab-profile/team-venues.json'


def get(path: str) -> dict:
    with urllib.request.urlopen(f'{B}{path}', timeout=60) as r:
        return json.load(r)


rows, venues, spring = [], set(), {}
for season in range(2005, datetime.date.today().year + 1):
    for t in get(f'/teams?season={season}&sportIds=1,11,12,13,14,15,16,17').get('teams', []):
        v = (t.get('venue') or {}).get('id')
        if v:
            venues.add(v)
        sv = (t.get('springVenue') or {}).get('id')
        if (t.get('sport') or {}).get('id') == 1 and sv:
            spring[(season, t['id'])] = sv
            venues.add(sv)
        rows.append((season, t['id'], t.get('name'), v, (t.get('sport') or {}).get('id'), t.get('parentOrgId')))

where = {}
ids = sorted(venues)
for i in range(0, len(ids), 100):   # one request at a time: the API drops bursts
    for v in get('/venues?hydrate=location&venueIds=' + ','.join(map(str, ids[i:i + 100]))).get('venues', []):
        loc = v.get('location') or {}
        c = loc.get('defaultCoordinates') or {}
        if c.get('latitude') is not None:
            where[v['id']] = (v.get('name'), loc.get('city'), loc.get('stateAbbrev') or loc.get('country'), round(c['latitude'], 4), round(c['longitude'], 4))

out, missing = {}, set()
for season, tid, name, vid, sport, parent in rows:
    approx = 0
    # Florida and Arizona complex clubs often have no coordinates: draw them at the parent club's spring training park, and say so.
    if vid not in where and sport == 16 and (name or '').startswith(('FCL', 'ACL', 'GCL', 'AZL')):
        sv = spring.get((season, parent))
        if sv in where:
            vid, approx = sv, 1
    if vid not in where:
        missing.add(tid)
        continue
    entry = [season, name, *where[vid], sport, approx]
    hist = out.setdefault(str(tid), [])
    if not hist or hist[-1][1:] != entry[1:]:
        hist.append(entry)

print(f'{len(out)} clubs, {len(where)}/{len(venues)} venues with coordinates, {len(missing - set(map(int, out)))} clubs with none')
for k in list(out)[:5]:
    print(k, out[k][-1])
with open(OUT, 'w') as f:
    json.dump(out, f, separators=(',', ':'), ensure_ascii=False)
print('wrote', OUT)
