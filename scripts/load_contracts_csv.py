"""
scripts/load_contracts_csv.py

Loads verified contract years into player_contract_seasons from a CSV.
Supports:
  --gcp      Import directly into GCP Cloud SQL (x9lab-prod:us-central1:x9lab-db / x9lab)
             via gcloud sql import sql (default when --gcp is passed).
  --dry-run  Print 5-row sanity sample and exit without writing.

TABLE OWNERSHIP (single writer): player_contract_seasons <- this script and nothing else.

CSV header (one row per player per season of the deal):
  player_id,season,salary_usd,source_url,verified_at[,deferred_usd,guaranteed,option_type]
  e.g. 605400,2027,24000000,https://www.spotrac.com/...,2026-10-15,0,true,

Usage:
  python3 scripts/load_contracts_csv.py contracts.csv --gcp [--dry-run]
"""
from __future__ import annotations

import csv
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).parent.parent / '.env.local')
SUPABASE_URL = os.environ.get('NEXT_PUBLIC_SUPABASE_URL') or os.environ.get('SUPABASE_URL')
SUPABASE_KEY = os.environ.get('SUPABASE_SERVICE_ROLE_KEY') or os.environ.get('SUPABASE_SERVICE_KEY')
GCP_PROJECT = os.environ.get('GCP_PROJECT', 'x9lab-prod')
GCP_INSTANCE = os.environ.get('GCP_SQL_INSTANCE', 'x9lab-db')
GCP_DATABASE = os.environ.get('GCP_SQL_DATABASE', 'x9lab')
GCP_BUCKET = os.environ.get('GCP_SQL_BUCKET', 'x9lab-prod_cloudbuild')
REQUIRED = ['player_id', 'season', 'salary_usd', 'source_url', 'verified_at']


def sql_str(val: str | None) -> str:
    if val is None:
        return 'NULL'
    return "'" + val.replace("'", "''") + "'"


def upsert_to_gcp(rows: list[dict]) -> None:
    lines = ['BEGIN;']
    for r in rows:
        lines.append(
            f"INSERT INTO player_contract_seasons "
            f"(player_id, season, salary_usd, deferred_usd, guaranteed, option_type, source_url, verified_at) VALUES ("
            f"{r['player_id']}, {r['season']}, {r['salary_usd']}, {r['deferred_usd']}, "
            f"{'TRUE' if r['guaranteed'] else 'FALSE'}, {sql_str(r['option_type'])}, "
            f"{sql_str(r['source_url'])}, {sql_str(r['verified_at'])}"
            f") ON CONFLICT (player_id, season) DO UPDATE SET "
            f"salary_usd = EXCLUDED.salary_usd, deferred_usd = EXCLUDED.deferred_usd, "
            f"guaranteed = EXCLUDED.guaranteed, option_type = EXCLUDED.option_type, "
            f"source_url = EXCLUDED.source_url, verified_at = EXCLUDED.verified_at;"
        )
    lines.append('COMMIT;')

    with tempfile.NamedTemporaryFile('w', suffix='.sql', delete=False, encoding='utf-8') as tf:
        tf.write('\n'.join(lines) + '\n')
        sql_path = tf.name

    gcs_uri = f'gs://{GCP_BUCKET}/sql/import_contracts_{int(time.time())}.sql'
    try:
        subprocess.run(
            ['gcloud', 'storage', 'cp', sql_path, gcs_uri, f'--project={GCP_PROJECT}'],
            check=True,
        )
        subprocess.run(
            [
                'gcloud', 'sql', 'import', 'sql', GCP_INSTANCE, gcs_uri,
                f'--database={GCP_DATABASE}', f'--project={GCP_PROJECT}', '--quiet',
            ],
            check=True,
        )
        print(f'Imported {len(rows)} contract rows into Cloud SQL ({GCP_PROJECT}:{GCP_INSTANCE}/{GCP_DATABASE}).')
    finally:
        try:
            os.unlink(sql_path)
        except OSError:
            pass


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    dry = '--dry-run' in sys.argv
    use_gcp = '--gcp' in sys.argv
    no_delay = '--no-delay' in sys.argv
    if not args:
        print(__doc__)
        sys.exit(1)
    rows = []
    with open(args[0], newline='', encoding='utf-8-sig') as f:
        for n, r in enumerate(csv.DictReader(f), start=2):
            missing = [k for k in REQUIRED if not (r.get(k) or '').strip()]
            if missing:
                print(f'line {n}: missing {missing} — aborting, nothing written')
                sys.exit(1)
            rows.append(dict(
                player_id=int(r['player_id']), season=int(r['season']),
                salary_usd=int(float(r['salary_usd'])), deferred_usd=int(float(r.get('deferred_usd') or 0)),
                guaranteed=(r.get('guaranteed') or 'true').strip().lower() != 'false',
                option_type=(r.get('option_type') or '').strip() or None,
                source_url=r['source_url'].strip(), verified_at=r['verified_at'].strip()))
    print(f'{len(rows)} rows. Sanity sample (5):')
    for r in rows[:5]:
        print(f"  player {r['player_id']}  {r['season']}  ${r['salary_usd']:,}  guaranteed={r['guaranteed']}  {r['option_type']}")
    if dry:
        print('--dry-run: nothing written')
        return
    if not no_delay:
        print('Writing in 10 seconds — Ctrl-C to abort...')
        time.sleep(10)
    if use_gcp:
        upsert_to_gcp(rows)
        return
    from supabase import create_client
    supa = create_client(SUPABASE_URL, SUPABASE_KEY)
    for i in range(0, len(rows), 500):
        supa.table('player_contract_seasons').upsert(rows[i:i + 500], on_conflict='player_id,season').execute()
    print(f'Upserted {len(rows)} rows.')


if __name__ == '__main__':
    main()
