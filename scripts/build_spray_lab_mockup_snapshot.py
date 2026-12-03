"""
build_spray_lab_mockup_snapshot.py: a ONE-OFF SNAPSHOT for the /dev/spray-lab-mockup page (mockup-first; not the production precompute). Writes ONE local file and NOTHING to Supabase, so there is no upsert and no table ownership to document.
  public/dev/spray-lab-mockup.json   ten hitters, every 2026 ball in play with where it went, how hard, and which pitch it was hit off (type and where it crossed the plate)

Reads mlb_batted_balls (writer: build_mlb_batted_balls.py) for the hit location, speed, angle, expected and actual wOBA, and pitch_events (writer: fetch_statcast_events.py) for pitch_type, plate_x, plate_z, sz_top, sz_bot.
They join on (game_pk, at_bat_number, pitch_number); a ball with no matching pitch row is kept with null pitch fields (the page then leaves it out of any strike-zone filter, never guesses its location).
woba_value: the table stores 0.9 for reached-on-error and fielder's-choice balls; Savant scores those as outs, so they are zeroed here (the same fix as build_pull_air_snapshot.py).
Row layout (arrays, to keep the file small): [hc_x, hc_y, launch_angle, launch_speed, woba_value, xwoba, event, pitch_type, plate_x, plate_z, sz_top, sz_bot, home_team]
Run:  python3 scripts/build_spray_lab_mockup_snapshot.py
"""
from __future__ import annotations
import json, os
import requests
from dotenv import load_dotenv

load_dotenv('.env.local'); load_dotenv('.env')
URL = (os.environ.get('SUPABASE_URL') or os.environ.get('NEXT_PUBLIC_SUPABASE_URL') or '').rstrip('/')
KEY = os.environ.get('SUPABASE_SERVICE_KEY') or os.environ.get('SUPABASE_SERVICE_ROLE_KEY') or ''
H = {'apikey': KEY, 'Authorization': 'Bearer ' + KEY}
SEASON = 2026
HITTERS = [670541, 660271, 656941, 663728, 670623, 691718, 687263, 571448, 678246, 664040]   # Alvarez, Ohtani, Schwarber, Raleigh + the six highest Pull Air% hitters with 400+ balls in play


def get_all(table: str, params: dict) -> list:
    out, off = [], 0
    while True:
        r = requests.get(URL + '/rest/v1/' + table, params=dict(params, limit=1000, offset=off), headers=H, timeout=120)
        r.raise_for_status()
        j = r.json(); out += j
        if len(j) < 1000: return out
        off += 1000


def num(v, d=3):
    return None if v is None else round(float(v), d)


def main() -> None:
    league = {h['id']: h for h in json.load(open('src/app/dev/pull-air-mockup/league.json'))['hitters']}
    out = []
    for hid in HITTERS:
        bb = get_all('mlb_batted_balls', {'select': 'game_pk,at_bat_number,pitch_number,events,launch_speed,launch_angle,hc_x,hc_y,xwoba,woba_value,home_team', 'batter_id': 'eq.%d' % hid, 'season': 'eq.%d' % SEASON, 'order': 'game_pk,at_bat_number,pitch_number'})
        pe = get_all('pitch_events', {'select': 'game_pk,at_bat_number,pitch_number,pitch_type,plate_x,plate_z,sz_top,sz_bot', 'batter_id': 'eq.%d' % hid, 'game_date': 'gte.%d-03-01' % SEASON, 'events': 'not.is.null', 'order': 'game_pk,at_bat_number,pitch_number'})
        px = {(p['game_pk'], p['at_bat_number'], p['pitch_number']): p for p in pe}
        rows, matched = [], 0
        for b in bb:
            p = px.get((b['game_pk'], b['at_bat_number'], b['pitch_number']))
            matched += p is not None and p['plate_x'] is not None
            wv = 0.0 if b['events'] in ('field_error', 'fielders_choice') else num(b['woba_value'], 2)
            rows.append([num(b['hc_x'], 2), num(b['hc_y'], 2), num(b['launch_angle'], 0), num(b['launch_speed'], 1), wv, num(b['xwoba'], 3), b['events'],
                         p['pitch_type'] if p else None, num(p['plate_x'], 2) if p else None, num(p['plate_z'], 2) if p else None, num(p['sz_top'], 2) if p else None, num(p['sz_bot'], 2) if p else None, b['home_team']])
        l = league[hid]
        out.append({'id': hid, 'name': l['name'], 'team': l['team'], 'stand': l['stand'], 'balls': rows})
        print('%-22s balls %4d  with pitch location %4d' % (l['name'], len(bb), matched))
    os.makedirs('public/dev', exist_ok=True)
    json.dump({'season': SEASON, 'hitters': out}, open('public/dev/spray-lab-mockup.json', 'w'), separators=(',', ':'))
    print('wrote public/dev/spray-lab-mockup.json; sample:', out[0]['balls'][:2])


if __name__ == '__main__':
    main()
