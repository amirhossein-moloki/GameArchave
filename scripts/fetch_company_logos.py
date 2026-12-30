#!/usr/bin/env python3
"""
Fetches official studio logos from English Wikipedia infoboxes (no API key)
using a polite rate limit, saves them to /app/uploads/companies/logos/,
and updates companies.logo_path in PhonePro PostgreSQL.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

HEADERS = {"User-Agent": "GameLandStudioLogos/1.0 (https://gameland.local)"}


def fetch_json(url: str) -> dict | None:
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode("utf-8", "ignore"))
    except Exception:
        return None


def find_logo_filename(company_name: str) -> str | None:
    url = (
        "https://en.wikipedia.org/w/api.php?action=query&prop=revisions"
        f"&rvprop=content&format=json&redirects=1&titles={urllib.parse.quote(company_name)}"
    )
    data = fetch_json(url)
    if not data:
        return None
    pages = (data.get("query") or {}).get("pages") or {}
    for p in pages.values():
        revs = p.get("revisions") or []
        if not revs:
            continue
        txt = revs[0].get("*", "")
        m = re.search(r"\|\s*logo\s*=\s*(?:\[\[(?:File|Image):)?([^|\n\]<]+)", txt, re.I)
        if m:
            fname = m.group(1).strip()
            fname = re.sub(r"^(?:File|Image):", "", fname, flags=re.I).strip()
            if fname and any(fname.lower().endswith(ext) for ext in (".svg", ".png", ".jpg", ".jpeg", ".webp")):
                return fname
    return None


def resolve_commons_thumb(filename: str) -> str | None:
    url = (
        "https://en.wikipedia.org/w/api.php?action=query&format=json"
        f"&titles=File:{urllib.parse.quote(filename)}&prop=imageinfo&iiprop=url&iiurlwidth=320"
    )
    data = fetch_json(url)
    if not data:
        return None
    for p in ((data.get("query") or {}).get("pages") or {}).values():
        info = (p.get("imageinfo") or [{}])[0]
        return info.get("thumburl") or info.get("url")
    return None


def flush_logos(tmp: str, sql_lines: list[str]) -> None:
    if len(sql_lines) <= 1:
        return
    p1 = subprocess.Popen(["tar", "-C", tmp, "-czf", "-", "."], stdout=subprocess.PIPE)
    p2 = subprocess.Popen(
        ["docker", "exec", "-i", "phonepro-backend-1", "tar", "-C", "/app/uploads", "-xzf", "-"],
        stdin=p1.stdout,
    )
    assert p1.stdout is not None
    p1.stdout.close()
    p2.communicate()
    subprocess.run(
        ["docker", "exec", "-i", "phonepro-postgres", "psql", "-U", "phonepro", "-d", "phonepro", "-v", "ON_ERROR_STOP=1"],
        input="\n".join(sql_lines + ["COMMIT;"]), text=True, stdout=subprocess.DEVNULL, check=True,
    )
    subprocess.run(["docker", "exec", "phonepro-redis", "redis-cli", "FLUSHDB"], stdout=subprocess.DEVNULL)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=400)
    parser.add_argument("--batch-size", type=int, default=25)
    args = parser.parse_args()

    res = subprocess.run(
        [
            "docker", "exec", "phonepro-postgres", "psql", "-U", "phonepro", "-d", "phonepro",
            "-tAF", "\t", "-c",
            f"""SELECT c.id, c.slug, c.name_en
                FROM companies c
                WHERE c.logo_path IS NULL AND c.is_active = TRUE
                ORDER BY (SELECT COUNT(*) FROM games g WHERE g.company_id = c.id) DESC, c.id ASC
                LIMIT {int(args.limit)};""",
        ],
        capture_output=True, text=True, check=True,
    )
    rows = [line.split("\t") for line in res.stdout.splitlines() if line.strip()]
    print(f"Found {len(rows)} companies without logos", flush=True)

    sql_lines: list[str] = ["BEGIN;"]
    saved = 0
    with tempfile.TemporaryDirectory() as tmp:
        out_dir = Path(tmp) / "companies" / "logos"
        out_dir.mkdir(parents=True, exist_ok=True)
        for idx, (cid, slug, name_en) in enumerate(rows, 1):
            fname = find_logo_filename(name_en)
            time.sleep(1.0)
            if not fname:
                continue
            img_url = resolve_commons_thumb(fname)
            time.sleep(0.5)
            if not img_url:
                continue
            ext = ".png" if ".png" in img_url.lower() or ".svg" in img_url.lower() else ".jpg"
            dest = out_dir / f"{slug}{ext}"
            try:
                req = urllib.request.Request(img_url, headers=HEADERS)
                data = urllib.request.urlopen(req, timeout=20).read()
                if len(data) < 500:
                    continue
                dest.write_bytes(data)
                rel = f"companies/logos/{slug}{ext}"
                sql_lines.append(f"UPDATE companies SET logo_path = '{rel}', updated_at = NOW() WHERE id = {cid};")
                saved += 1
                print(f"  [ok] ({idx}/{len(rows)}) {name_en} -> {rel}", flush=True)
                if saved % args.batch_size == 0:
                    flush_logos(tmp, sql_lines)
                    sql_lines = ["BEGIN;"]
                    for f in out_dir.glob("*"):
                        f.unlink(missing_ok=True)
            except Exception:
                continue

        if len(sql_lines) > 1:
            flush_logos(tmp, sql_lines)

    print(f"DONE: saved {saved} logos", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
