"""
scripts/fetch_mlb_contracts.py

Automated MLB contract & CBT season collector for x9Lab.
Fetches verified contract-season rows for all 30 MLB clubs from FanGraphs
RosterResource (__NEXT_DATA__ -> dataContract), matches each player to their
real MLB Stats API `player_id` (MLBAMID), writes a normalized CSV, and
optionally imports directly into GCP Cloud SQL (x9lab-db) or Postgres.

STRICT DATA INTEGRITY:
  - Zero estimated or fabricated salaries: skips rows with isEstimate == 1,
    missing Salary, or FREE AGENT placeholders.
  - Safety guardrail: refuses to write/import if fewer than 25 clubs or
    1,000 rows are collected during a full-league run.

Usage:
  python3 scripts/fetch_mlb_contracts.py --out /tmp/mlb_contracts.csv [--season 2026]
  python3 scripts/fetch_mlb_contracts.py --gcp [--season 2026]
  python3 scripts/fetch_mlb_contracts.py --teams phillies,dodgers --dry-run
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parent.parent / '.env.local')
except ImportError:
    pass

FANGRAPHS_TEAM_SLUGS: list[str] = [
    'angels', 'astros', 'athletics', 'blue-jays', 'braves',
    'brewers', 'cardinals', 'cubs', 'diamondbacks', 'dodgers',
    'giants', 'guardians', 'mariners', 'marlins', 'mets',
    'nationals', 'orioles', 'padres', 'phillies', 'pirates',
    'rangers', 'rays', 'red-sox', 'reds', 'rockies',
    'royals', 'tigers', 'twins', 'white-sox', 'yankees',
]

OPTION_MAP: dict[str, str] = {
    'CLUB OPTION': 'club',
    'PLAYER OPTION': 'player',
    'MUTUAL OPTION': 'mutual',
    'VESTING OPTION': 'vesting',
}

NEXT_DATA_RE = re.compile(
    r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>',
    re.S,
)


def fetch_team_html(slug: str, season: int) -> tuple[str, str]:
    url = f'https://www.fangraphs.com/roster-resource/payroll/{slug}?season={season}'
    proc = subprocess.run(
        ['curl', '-sS', '--max-time', '25', url],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0 or not proc.stdout:
        raise RuntimeError(f'curl failed for {slug} (rc={proc.returncode}): {proc.stderr.strip()}')
    return url, proc.stdout


def parse_team_contracts(
    slug: str,
    season: int,
    verified_at: str,
) -> list[dict]:
    url, html = fetch_team_html(slug, season)
    m = NEXT_DATA_RE.search(html)
    if not m:
        raise RuntimeError(f'__NEXT_DATA__ not found for {slug} (len={len(html)})')

    payload = json.loads(m.group(1))
    queries = (
        payload.get('props', {})
        .get('pageProps', {})
        .get('dehydratedState', {})
        .get('queries', [])
    )
    if not queries:
        return []

    data = queries[0].get('state', {}).get('data') or {}
    contracts = data.get('dataContract') or []
    out: list[dict] = []

    for c in contracts:
        summary = c.get('contractSummary') or {}
        mlbam = summary.get('MLBAMID')
        if not mlbam:
            continue
        try:
            player_id = int(mlbam)
        except (TypeError, ValueError):
            continue
        if player_id <= 0:
            continue

        for y in c.get('contractYears') or []:
            yr_season = y.get('Season')
            if not yr_season:
                continue
            try:
                yr_int = int(yr_season)
            except (TypeError, ValueError):
                continue
            if yr_int < season:
                continue

            # Never import estimated projections or free-agent placeholders
            if y.get('isEstimate') == 1:
                continue

            raw_type = str(y.get('Type') or '').strip().upper()
            if not raw_type or 'FREE AGENT' in raw_type or 'PLACEHOLDER' in raw_type or 'NOT 40' in raw_type:
                continue

            salary_raw = y.get('Salary')
            if salary_raw is None:
                continue
            try:
                salary_usd = int(round(float(salary_raw)))
            except (TypeError, ValueError):
                continue
            if salary_usd <= 0:
                continue

            option_type = OPTION_MAP.get(raw_type)
            if option_type is not None:
                guaranteed = False
            elif raw_type == 'GUARANTEED' or raw_type.startswith('ARB') or raw_type.startswith('PRE-ARB'):
                guaranteed = True
            else:
                continue

            out.append({
                'player_id': player_id,
                'season': yr_int,
                'salary_usd': salary_usd,
                'source_url': url,
                'verified_at': verified_at,
                'deferred_usd': 0,
                'guaranteed': guaranteed,
                'option_type': option_type,
            })

    return out


def write_csv(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = [
        'player_id', 'season', 'salary_usd', 'source_url',
        'verified_at', 'deferred_usd', 'guaranteed', 'option_type',
    ]
    with path.open('w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        for r in rows:
            w.writerow({
                'player_id': r['player_id'],
                'season': r['season'],
                'salary_usd': r['salary_usd'],
                'source_url': r['source_url'],
                'verified_at': r['verified_at'],
                'deferred_usd': r['deferred_usd'],
                'guaranteed': 'true' if r['guaranteed'] else 'false',
                'option_type': r['option_type'] or '',
            })


def main() -> None:
    parser = argparse.ArgumentParser(description='Fetch verified MLB contract seasons from FanGraphs RosterResource.')
    parser.add_argument('--season', type=int, default=dt.date.today().year, help='Starting season (default: current year)')
    parser.add_argument('--teams', type=str, default='', help='Optional comma-separated subset of team slugs (e.g. phillies,dodgers)')
    parser.add_argument('--out', type=str, default='', help='Write collected CSV to this path')
    parser.add_argument('--gcp', action='store_true', help='Import directly into GCP Cloud SQL via load_contracts_csv.py --gcp')
    parser.add_argument('--dry-run', action='store_true', help='Print sample and summary without writing to DB')
    args = parser.parse_args()

    slugs = [s.strip().lower() for s in args.teams.split(',') if s.strip()] if args.teams else FANGRAPHS_TEAM_SLUGS
    verified_at = dt.date.today().isoformat()

    dedup: dict[tuple[int, int], dict] = {}
    ok_clubs = 0
    failed_clubs: list[str] = []

    for idx, slug in enumerate(slugs, start=1):
        try:
            rows = parse_team_contracts(slug, args.season, verified_at)
            ok_clubs += 1
            for r in rows:
                key = (r['player_id'], r['season'])
                prev = dedup.get(key)
                # Prefer guaranteed or higher verified salary if a traded player appears twice
                if prev is None or (r['guaranteed'] and not prev['guaranteed']) or r['salary_usd'] > prev['salary_usd']:
                    dedup[key] = r
            print(f'[{idx:02d}/{len(slugs):02d}] {slug:14s} -> {len(rows):3d} rows')
        except Exception as exc:
            failed_clubs.append(f'{slug}: {exc}')
            print(f'[{idx:02d}/{len(slugs):02d}] {slug:14s} -> ERROR: {exc}', file=sys.stderr)
        if idx < len(slugs):
            time.sleep(0.4)

    all_rows = sorted(dedup.values(), key=lambda r: (r['season'], -r['salary_usd'], r['player_id']))
    unique_players = len({r['player_id'] for r in all_rows})
    print(f'\nCollected {len(all_rows)} verified contract-season rows ({unique_players} players, {ok_clubs}/{len(slugs)} clubs).')
    if failed_clubs:
        print('Failed clubs:', '; '.join(failed_clubs), file=sys.stderr)

    # Full-league safety guardrail
    if not args.teams and (ok_clubs < 25 or len(all_rows) < 1000):
        print('SAFETY ABORT: Too few clubs or rows collected — refusing to overwrite database.', file=sys.stderr)
        sys.exit(2)

    print('Sample (5 rows):')
    for r in all_rows[:5]:
        print(f"  player {r['player_id']}  {r['season']}  ${r['salary_usd']:,}  guaranteed={r['guaranteed']}  option={r['option_type']}")

    if args.out:
        out_path = Path(args.out)
        write_csv(out_path, all_rows)
        print(f'Wrote CSV -> {out_path}')

    if args.dry_run:
        print('--dry-run: skipping database import.')
        return

    if args.gcp:
        # Delegate to single-writer load_contracts_csv.py
        csv_path = Path(args.out) if args.out else Path(f'/tmp/mlb_contracts_{args.season}.csv')
        if not args.out:
            write_csv(csv_path, all_rows)
        loader = Path(__file__).parent / 'load_contracts_csv.py'
        subprocess.run(
            [sys.executable, str(loader), str(csv_path), '--gcp', '--no-delay'],
            check=True,
        )


if __name__ == '__main__':
    main()
