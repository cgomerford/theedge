"""Biomech Lab step 1: Savant play links -> named local clips.

    venv-biomech/bin/python -m biomech.clips --dry-run                 # resolve every link in data/biomech/links.txt, download nothing
    venv-biomech/bin/python -m biomech.clips                           # resolve and download
    venv-biomech/bin/python -m biomech.clips URL [URL ...]             # links on the command line instead of the file

Links file: data/biomech/links.txt, one Savant play link per line (baseballsavant.mlb.com/sporty-videos?playId=...). Blank lines and # comments are ignored.

What it does, per link
  1. Play page (public)  -> game_pk, title, and the clip address.
  2. Game feed (public)  -> /gf?game_pk=...: the play_id's at-bat number, pitch number and pitcher. Cached; a finished game never changes.
  3. Clip                -> data/biomech/clips/{game_pk}_{at_bat_number}_{pitch_number}.mp4  (the name the rest of the pipeline joins on).
  4. ffprobe             -> fps, size, frame count, duration, written to data/biomech/cache/clips_index.json with a sha256.

Rules (George's, non-negotiable)
  * Local only. Nothing here uploads a clip anywhere. Footage is never redistributed.
  * At most 1 request per second across every request this module makes.
  * The clip host is only ever sporty-clips.mlb.com, and only for an address read off a Savant play page. Nothing else is fetched.
  * Failures are logged with a [clips] prefix and skipped. Nothing is guessed. A clip that is refused (HTTP 403) stops the whole run, so we never hammer the host.
  * A file that already exists is kept (no re-download) unless --force.

About CLIP_HEADERS: sporty-clips.mlb.com answers a bare request with 403 but serves the clip to the headers a browser sends when playing it from Savant's
own page. Those are the headers used here, the same ones the dev-only route src/app/api/admin/biomechanics/clip/route.ts sends. MLB's media is copyrighted and the
host's terms apply; this is for George's private, local analysis.

Table ownership: this module writes files only. It writes no Supabase table.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import logging
import re
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import urlparse

import requests

ROOT = Path(__file__).resolve().parent.parent
CLIPS_DIR = ROOT / "data" / "biomech" / "clips"
CACHE_DIR = ROOT / "data" / "biomech" / "cache"
LINKS_FILE = ROOT / "data" / "biomech" / "links.txt"
INDEX_FILE = CACHE_DIR / "clips_index.json"

SAVANT = "https://baseballsavant.mlb.com"
CLIP_HOST = "sporty-clips.mlb.com"
MIN_INTERVAL_S = 1.0  # at most one request per second
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", re.I)
CLIP_URL = re.compile(r"https://sporty-clips\.mlb\.com/[A-Za-z0-9_=-]+\.mp4")
CLIP_HEADERS = {
    "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
    "referer": "https://baseballsavant.mlb.com/",
}

log = logging.getLogger("biomech.clips")


class ClipRefused(Exception):
    """The clip host said no (HTTP 403). Raised so the run stops instead of retrying."""


_last_request = 0.0


def _throttle() -> None:
    """Sleep so that no two requests, to any host, start less than MIN_INTERVAL_S apart."""
    global _last_request
    wait = MIN_INTERVAL_S - (time.monotonic() - _last_request)
    if wait > 0:
        time.sleep(wait)
    _last_request = time.monotonic()


def _get(url: str, *, headers: dict | None = None, stream: bool = False, timeout: int = 60) -> requests.Response | None:
    _throttle()
    try:
        return requests.get(url, headers=headers, stream=stream, timeout=timeout)
    except requests.RequestException as e:
        log.error("[clips] request failed %s: %s", urlparse(url).netloc, e)
        return None


def parse_play_id(text: str) -> str | None:
    """A Savant play link (or a bare play id) -> the play id. A URL must be on baseballsavant.mlb.com."""
    s = text.strip()
    if s.startswith("http"):
        if urlparse(s).hostname != "baseballsavant.mlb.com":
            log.error("[clips] not a Savant link, skipped: %s", s[:80])
            return None
    m = UUID.search(s)
    if not m:
        log.error("[clips] no play id found in: %s", s[:80])
        return None
    return m.group(0).lower()


def play_page(play_id: str) -> dict | None:
    """The Savant play page -> {game_pk, title, clip_url}, or None."""
    r = _get(f"{SAVANT}/sporty-videos?playId={play_id}")
    if r is None or r.status_code != 200:
        log.error("[clips] play page HTTP %s for %s", getattr(r, "status_code", "n/a"), play_id)
        return None
    html = r.text.replace("&#x3D;", "=")  # Savant HTML-encodes the base64 padding in the clip address
    game = re.search(r"gamePk=(\d+)", html)
    clip = CLIP_URL.search(html)
    title = re.search(r"<title>([^<]*)</title>", html, re.I)
    if not game or not clip:
        log.error("[clips] play page for %s has no %s", play_id, "gamePk" if not game else "clip address")
        return None
    return {
        "game_pk": int(game.group(1)),
        "clip_url": clip.group(0),
        "title": re.sub(r"\s*\|\s*Baseball Savant.*$", "", title.group(1)).strip() if title else "",
    }


def game_feed(game_pk: int) -> dict | None:
    """Savant's per-game feed (public). Cached on disk: a finished game does not change."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path = CACHE_DIR / f"gf_{game_pk}.json"
    if path.exists():
        try:
            return json.loads(path.read_text())
        except (OSError, ValueError) as e:
            log.error("[clips] bad cache file %s, refetching: %s", path.name, e)
    r = _get(f"{SAVANT}/gf?game_pk={game_pk}", timeout=120)
    if r is None or r.status_code != 200:
        log.error("[clips] game feed HTTP %s for game %s", getattr(r, "status_code", "n/a"), game_pk)
        return None
    try:
        data = r.json()
    except ValueError as e:
        log.error("[clips] game feed for %s is not JSON: %s", game_pk, e)
        return None
    path.write_text(json.dumps(data))
    return data


def locate_pitch(feed: dict, play_id: str) -> dict | None:
    """Find the pitch with this play_id in the feed -> pitcher, at-bat number, pitch number (the join keys used everywhere else)."""
    for side in ("team_home", "team_away"):
        for p in feed.get(side) or []:
            if p.get("play_id") == play_id:
                return {
                    "pitcher_id": p.get("pitcher"),
                    "pitcher_name": p.get("pitcher_name"),
                    "at_bat_number": p.get("ab_number"),
                    "pitch_number": p.get("pitch_number"),
                    "pitch_type": p.get("pitch_type"),
                    "start_speed": p.get("start_speed"),
                    "inning": p.get("inning"),
                    "balls": p.get("balls"),
                    "strikes": p.get("strikes"),
                }
    log.error("[clips] play_id %s is not in the game feed", play_id)
    return None


def resolve(link: str) -> dict | None:
    """One link -> everything needed to name and fetch its clip. Public requests only."""
    play_id = parse_play_id(link)
    if not play_id:
        return None
    page = play_page(play_id)
    if not page:
        return None
    feed = game_feed(page["game_pk"])
    if not feed:
        return None
    pitch = locate_pitch(feed, play_id)
    if not pitch or pitch["at_bat_number"] is None or pitch["pitch_number"] is None:
        return None
    name = f"{page['game_pk']}_{pitch['at_bat_number']}_{pitch['pitch_number']}.mp4"
    return {"play_id": play_id, "game_pk": page["game_pk"], "game_date": feed.get("game_date"), "title": page["title"], "clip_url": page["clip_url"], "filename": name, **pitch}


def probe(path: Path) -> dict | None:
    """fps, size, frame count and duration of a clip from ffprobe, or None."""
    try:
        out = subprocess.run(
            ["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_frames",
             "-show_entries", "stream=width,height,r_frame_rate,avg_frame_rate,nb_read_frames,duration,codec_name", "-of", "json", str(path)],
            capture_output=True, text=True, timeout=120, check=True,
        )
        s = json.loads(out.stdout)["streams"][0]
        num, den = s["r_frame_rate"].split("/")
        return {"width": int(s["width"]), "height": int(s["height"]), "fps": round(int(num) / int(den), 3), "n_frames": int(s["nb_read_frames"]),
                "duration_s": float(s.get("duration") or 0), "codec": s.get("codec_name")}
    except (subprocess.SubprocessError, OSError, ValueError, KeyError, IndexError) as e:
        log.error("[clips] ffprobe failed for %s: %s", path.name, e)
        return None


def download(info: dict, *, force: bool = False) -> Path | None:
    """Save the clip to data/biomech/clips/. Returns the path, or None. Raises ClipRefused on HTTP 403."""
    url = info["clip_url"]
    if urlparse(url).hostname != CLIP_HOST:  # only ever the clip host, only an address read off a Savant play page
        log.error("[clips] refusing to fetch from %s", urlparse(url).hostname)
        return None
    CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    dest = CLIPS_DIR / info["filename"]
    if dest.exists() and not force:
        return dest
    r = _get(url, headers=CLIP_HEADERS, stream=True, timeout=120)
    if r is None:
        return None
    if r.status_code == 403:
        raise ClipRefused(f"{CLIP_HOST} refused the request (HTTP 403)")
    if r.status_code != 200:
        log.error("[clips] clip HTTP %s for %s", r.status_code, info["filename"])
        return None
    tmp = dest.with_suffix(".part")
    first = b""
    try:
        with open(tmp, "wb") as f:
            for chunk in r.iter_content(1 << 16):
                if not first:
                    first = chunk[:12]
                f.write(chunk)
    except (requests.RequestException, OSError) as e:
        log.error("[clips] download interrupted for %s: %s", info["filename"], e)
        tmp.unlink(missing_ok=True)
        return None
    if first[4:8] != b"ftyp":  # an mp4 starts with an 'ftyp' box; anything else is an error page
        log.error("[clips] %s is not an mp4 (starts %r), discarded", info["filename"], first[:8])
        tmp.unlink(missing_ok=True)
        return None
    tmp.replace(dest)
    return dest


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _load_index() -> dict:
    try:
        return json.loads(INDEX_FILE.read_text())
    except (OSError, ValueError):
        return {}


def read_links(args_links: list[str]) -> list[str]:
    if args_links:
        return args_links
    try:
        lines = LINKS_FILE.read_text().splitlines()
    except OSError:
        log.error("[clips] no links given and %s does not exist. Put one Savant play link per line in it.", LINKS_FILE.relative_to(ROOT))
        return []
    return [ln.strip() for ln in lines if ln.strip() and not ln.strip().startswith("#")]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Savant play links -> named local clips (local only, 1 request/second).")
    ap.add_argument("links", nargs="*", help="Savant play links (default: data/biomech/links.txt)")
    ap.add_argument("--dry-run", action="store_true", help="resolve and name every clip, download nothing")
    ap.add_argument("--force", action="store_true", help="download again even if the file exists")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    links = read_links(args.links)
    if not links:
        return 1
    index = _load_index()
    ok = skipped = failed = 0
    print(f"{len(links)} link(s){' (dry run, nothing downloaded)' if args.dry_run else ''}")
    for n, link in enumerate(links, 1):
        info = resolve(link)
        if not info:
            failed += 1
            print(f"  {n}. FAILED to resolve: {link[:90]}")
            continue
        label = f"{info['filename']:<22} {info['pitcher_name']}  {info['pitch_type']} {info['start_speed']} mph  inn {info['inning']}  {info['balls']}-{info['strikes']}"
        if args.dry_run:
            print(f"  {n}. {label}   [{'on disk' if (CLIPS_DIR / info['filename']).exists() else 'not downloaded'}]")
            ok += 1
            continue
        try:
            path = download(info, force=args.force)
        except ClipRefused as e:
            print(f"  {n}. {label}\n     STOPPED: {e}. Not retrying. Save the clip by hand to data/biomech/clips/{info['filename']} instead.")
            failed += 1
            break
        if not path:
            failed += 1
            print(f"  {n}. FAILED download: {info['filename']}")
            continue
        meta = probe(path)
        index[info["filename"]] = {"play_id": info["play_id"], "game_pk": info["game_pk"], "title": info["title"], "pitcher_id": info["pitcher_id"],
                                   "sha256": _sha256(path), **(meta or {})}
        INDEX_FILE.parent.mkdir(parents=True, exist_ok=True)
        INDEX_FILE.write_text(json.dumps(index, indent=1))
        detail = f"{meta['width']}x{meta['height']} @ {meta['fps']} fps, {meta['n_frames']} frames, {meta['duration_s']:.1f} s" if meta else "ffprobe failed"
        print(f"  {n}. {label}\n     saved {path.relative_to(ROOT)}  ({detail})")
        ok += 1
    print(f"done: {ok} ok, {failed} failed")
    return 0 if failed == 0 else 2


if __name__ == "__main__":
    sys.exit(main())
