#!/usr/bin/env python3
"""
Resumable, batched bulk importer for up to 1,000 real PS4/PS5 games.
Sources (no API keys required):
  - Wikipedia official PS4 & PS5 game list tables (exact platform flags)
  - Steam Store API (600x900 vertical covers + screenshots + description + developer)
  - Aparat public search API (sanitized query, Persian-accessible trailers)

Runs directly on the server, committing to Docker PostgreSQL + uploads volume
every `--batch-size` games, and recording skipped titles to `--missing-out`.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import random
import re
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

HEADERS = {"User-Agent": "GameLandBulkImporter/1.0"}

GENRE_MAP = {
    "action": "action",
    "shooter": "action",
    "fighting": "action",
    "rpg": "rpg",
    "role-playing": "rpg",
    "strategy": "rpg",
    "adventure": "adventure",
    "casual": "adventure",
    "indie": "adventure",
    "sports": "sports",
    "sport": "sports",
    "racing": "racing",
    "horror": "horror",
    "simulation": "adventure",
}


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:90] or "game"


def norm(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", text.lower())


def sql_str(val: str | None) -> str:
    if val is None:
        return "NULL"
    return "'" + val.replace("'", "''") + "'"


def sanitize_aparat_query(title: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9\s]+", " ", title)
    return re.sub(r"\s+", " ", cleaned).strip()


def fetch_json(url: str, timeout: int = 15) -> dict | list | None:
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8", "ignore"))
    except Exception:
        return None


def download_file(url: str, dest: Path) -> bool:
    if dest.exists() and dest.stat().st_size > 2000:
        return True
    dest.parent.mkdir(parents=True, exist_ok=True)
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = resp.read()
        if len(data) < 2000:
            return False
        dest.write_bytes(data)
        return True
    except Exception:
        return False


def parse_wiki_titles(wikitext: str) -> list[str]:
    """Extract clean game titles from Wikipedia wikitable rows (supports both | and !scope='row'|)."""
    titles: list[str] = []
    seen: set[str] = set()
    for line in wikitext.splitlines():
        if not line.startswith(("|", "!")) or line.startswith(("|-", "|}", "|+", "!-")):
            continue
        m = re.search(r"''\[\[([^\]|]+)(?:\|([^\]]+))?\]\]''", line)
        if not m:
            continue
        raw = (m.group(2) or m.group(1)).strip()
        raw = re.sub(r"\s*\([^)]*(?:video game|game|series)[^)]*\)\s*$", "", raw, flags=re.I).strip()
        if len(raw) < 2 or len(raw) > 80:
            continue
        key = norm(raw)
        if not key or key in seen:
            continue
        seen.add(key)
        titles.append(raw)
    return titles


def fetch_wiki_catalog() -> dict[str, tuple[str, bool, bool]]:
    """Returns {norm_key: (title, has_ps4, has_ps5)}."""
    catalog: dict[str, tuple[str, bool, bool]] = {}
    pages = [
        ("List of PlayStation 5 games", False, True),
        ("List of PlayStation 4 games (A–L)", True, False),
        ("List of PlayStation 4 games (M–Z)", True, False),
    ]
    for page, is_ps4, is_ps5 in pages:
        url = (
            "https://en.wikipedia.org/w/api.php?action=query&prop=revisions"
            f"&rvprop=content&format=json&titles={urllib.parse.quote(page)}"
        )
        data = fetch_json(url, timeout=25)
        if not isinstance(data, dict):
            print(f"[warn] failed fetching wiki page: {page}", file=sys.stderr)
            continue
        for pdata in (data.get("query", {}).get("pages") or {}).values():
            revs = pdata.get("revisions") or []
            if not revs:
                continue
            titles = parse_wiki_titles(revs[0].get("*", ""))
            print(f"[wiki] {page}: extracted {len(titles)} titles")
            for t in titles:
                k = norm(t)
                if k in catalog:
                    ot, op4, op5 = catalog[k]
                    catalog[k] = (ot, op4 or is_ps4, op5 or is_ps5)
                else:
                    catalog[k] = (t, is_ps4, is_ps5)
    return catalog


def clean_search_term(title: str) -> str:
    return re.sub(r"\s+", " ", title.replace("–", " ").replace("—", " ").replace("™", "").replace("®", "")).strip()


def steam_find_appid(title: str) -> int | None:
    term = clean_search_term(title)
    url = f"https://store.steampowered.com/api/storesearch/?term={urllib.parse.quote(term)}&l=english&cc=US"
    data = fetch_json(url)
    if not isinstance(data, dict):
        return None
    target_n = norm(title)
    items = data.get("items") or []
    for item in items:
        if norm(item.get("name", "")) == target_n:
            return int(item["id"])
    # Safe fallback: exact match after stripping common edition suffixes
    edition_re = re.compile(
        r"\s*[:\-–—]?\s*\b(?:remastered|definitive|complete|goty|game of the year|director'?s cut|enhanced|anniversary|standard|deluxe|ultimate|gold)(?:\s+edition)?\s*$",
        re.I,
    )
    for item in items:
        cleaned_item = edition_re.sub("", item.get("name", "")).strip()
        if norm(cleaned_item) == target_n:
            return int(item["id"])
    return None


def steam_details(appid: int) -> dict | None:
    url = f"https://store.steampowered.com/api/appdetails?appids={appid}&l=english&cc=US"
    data = fetch_json(url)
    if not isinstance(data, dict):
        return None
    entry = data.get(str(appid)) or {}
    if not entry.get("success"):
        return None
    return entry.get("data")


def parse_steam_date(raw: str | None) -> str | None:
    if not raw:
        return None
    for fmt in ("%b %d, %Y", "%d %b, %Y", "%Y-%m-%d"):
        try:
            return dt.datetime.strptime(raw.strip(), fmt).strftime("%Y-%m-%d")
        except ValueError:
            pass
    m = re.search(r"(19|20)\d{2}", raw)
    return f"{m.group(0)}-01-01" if m else None


def map_category(genres: list[dict] | None) -> str:
    for g in genres or []:
        desc = str(g.get("description") or "").lower()
        for k, v in GENRE_MAP.items():
            if k in desc:
                return v
    return "action"


def aparat_trailer(title: str) -> tuple[str, str] | None:
    cleaned = sanitize_aparat_query(title)
    if len(cleaned) < 2:
        return None
    q = urllib.parse.quote(f"{cleaned} trailer")
    data = fetch_json(f"https://www.aparat.com/etc/api/videoBySearch/text/{q}")
    if not isinstance(data, dict):
        return None
    kws = [w for w in cleaned.lower().split() if len(w) >= 3][:2]
    if not kws:
        return None
    for vid in (data.get("videobysearch") or [])[:8]:
        uid = str(vid.get("uid") or "").strip()
        vt = str(vid.get("title") or "").strip()
        if uid and all(w in vt.lower() for w in kws):
            return uid, vt
    return None


def existing_db_slugs() -> set[str]:
    res = subprocess.run(
        ["docker", "exec", "phonepro-postgres", "psql", "-U", "phonepro", "-d", "phonepro", "-tAc", "SELECT slug FROM games;"],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return set()
    return {line.strip() for line in res.stdout.splitlines() if line.strip()}


def flush_batch(uploads_dir: Path, sql_lines: list[str]) -> None:
    if not sql_lines:
        return
    sql_text = "BEGIN;\n" + "\n".join(sql_lines) + "\nCOMMIT;\n"
    # Copy downloaded files into backend uploads volume
    if uploads_dir.exists() and any(uploads_dir.rglob("*")):
        p1 = subprocess.Popen(["tar", "-C", str(uploads_dir), "-czf", "-", "."], stdout=subprocess.PIPE)
        p2 = subprocess.Popen(
            ["docker", "exec", "-i", "phonepro-backend-1", "tar", "-C", "/app/uploads", "-xzf", "-"],
            stdin=p1.stdout,
        )
        assert p1.stdout is not None
        p1.stdout.close()
        p2.communicate()
    # Apply SQL
    subprocess.run(
        ["docker", "exec", "-i", "phonepro-postgres", "psql", "-U", "phonepro", "-d", "phonepro", "-v", "ON_ERROR_STOP=1"],
        input=sql_text,
        text=True,
        stdout=subprocess.DEVNULL,
        check=True,
    )
    subprocess.run(["docker", "exec", "phonepro-redis", "redis-cli", "FLUSHDB"], stdout=subprocess.DEVNULL)


def self_check() -> None:
    sample = "|''[[God of War (2018 video game)|God of War]]''||Action\n|''[[Hades (video game)|Hades]]''||Roguelike"
    assert parse_wiki_titles(sample) == ["God of War", "Hades"]
    assert sanitize_aparat_query("Assassin's Creed: Mirage!") == "Assassin s Creed Mirage"
    assert map_category([{"description": "Role-Playing"}]) == "rpg"
    assert slugify("Baldur's Gate 3") == "baldur-s-gate-3"
    assert clean_search_term("Spider-Man–Remastered™") == "Spider-Man Remastered"
    print("SELF_CHECK_OK")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--target", type=int, default=1000, help="Total desired games count in DB")
    parser.add_argument("--batch-size", type=int, default=25)
    parser.add_argument("--min-recs", type=int, default=250, help="Minimum Steam recommendation count")
    parser.add_argument("--missing-out", type=Path, default=Path("/opt/phonepro/scripts/missing_games.txt"))
    parser.add_argument("--self-check", action="store_true")
    args = parser.parse_args()

    if args.self_check:
        self_check()
        return 0

    existing = existing_db_slugs()
    needed = max(0, args.target - len(existing))
    print(f"[start] existing={len(existing)} target={args.target} needed={needed}")
    if needed == 0:
        print("Target already reached.")
        return 0

    catalog = fetch_wiki_catalog()
    candidates = [v for v in catalog.values() if slugify(v[0]) not in existing]
    # Prioritize cross-gen PS4+PS5 titles first, deterministic shuffle inside tiers
    rng = random.Random(42)
    both = [c for c in candidates if c[1] and c[2]]
    ps5_only = [c for c in candidates if not c[1] and c[2]]
    ps4_only = [c for c in candidates if c[1] and not c[2]]
    rng.shuffle(both)
    rng.shuffle(ps5_only)
    rng.shuffle(ps4_only)
    ordered = both + ps5_only + ps4_only
    print(f"[pool] candidates={len(ordered)} (both={len(both)}, ps5={len(ps5_only)}, ps4={len(ps4_only)})")

    added = 0
    checked = 0
    missing: list[str] = []
    batch_sql: list[str] = []

    with tempfile.TemporaryDirectory() as tmp:
        uploads_dir = Path(tmp)
        for title, has_ps4, has_ps5 in ordered:
            if added >= needed:
                break
            checked += 1
            slug = slugify(title)
            if slug in existing:
                continue

            appid = steam_find_appid(title)
            if not appid:
                missing.append(f"{title} (ps4={has_ps4}, ps5={has_ps5}) [not_on_steam]")
                time.sleep(0.08)
                continue

            details = steam_details(appid)
            if not details or details.get("type") != "game":
                time.sleep(0.1)
                continue

            recs = int(((details.get("recommendations") or {}).get("total")) or 0)
            if not (has_ps4 and has_ps5) and recs < args.min_recs:
                continue

            # Vertical cover (fallback to Steam header.jpg when library_600x900 is unavailable)
            cover_rel = f"covers/st-{slug}.jpg"
            cover_urls = [
                f"https://cdn.cloudflare.steamstatic.com/steam/apps/{appid}/library_600x900.jpg",
                f"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{appid}/library_600x900.jpg",
                f"https://cdn.cloudflare.steamstatic.com/steam/apps/{appid}/header.jpg",
                f"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{appid}/header.jpg",
            ]
            if details.get("header_image"):
                cover_urls.append(str(details["header_image"]))
            cover_ok = False
            for curl in cover_urls:
                if download_file(curl, uploads_dir / cover_rel):
                    cover_ok = True
                    break
            if not cover_ok:
                missing.append(f"{title} (ps4={has_ps4}, ps5={has_ps5}) [no_cover]")
                continue

            shot_rels: list[tuple[str, str]] = []
            for i, shot in enumerate((details.get("screenshots") or [])[:2]):
                surl = shot.get("path_full")
                if not surl:
                    continue
                srel = f"gallery/{slug}/shot-{i + 1}.jpg"
                if download_file(surl, uploads_dir / srel):
                    shot_rels.append((srel, f"{title} Screenshot {i + 1}"))

            desc_en = (details.get("short_description") or "").strip()
            rel_date = parse_steam_date((details.get("release_date") or {}).get("date"))
            cat_slug = map_category(details.get("genres"))
            devs = details.get("developers") or []
            dev_name = str(devs[0]).strip() if devs else None
            comp_slug = slugify(dev_name) if dev_name else None

            if comp_slug and dev_name:
                batch_sql.append(
                    f"INSERT INTO companies (slug, name_fa, name_en, description_fa, description_en, banner_path, is_active, display_order) "
                    f"VALUES ({sql_str(comp_slug)}, {sql_str(dev_name)}, {sql_str(dev_name)}, '', '', {sql_str(shot_rels[0][0] if shot_rels else cover_rel)}, TRUE, 50) "
                    f"ON CONFLICT (slug) DO UPDATE SET banner_path = COALESCE(companies.banner_path, EXCLUDED.banner_path), updated_at = NOW();"
                )

            comp_expr = f"(SELECT id FROM companies WHERE slug = {sql_str(comp_slug)} LIMIT 1)" if comp_slug else "NULL"
            ps4_cover = sql_str(cover_rel) if has_ps4 else "NULL"
            ps5_cover = sql_str(cover_rel) if has_ps5 else "NULL"
            rel_expr = f"{sql_str(rel_date)}::date" if rel_date else "NULL"

            batch_sql.append(
                f"INSERT INTO games (slug, ps4_cover_path, ps5_cover_path, company_id, release_date, status, is_featured) "
                f"VALUES ({sql_str(slug)}, {ps4_cover}, {ps5_cover}, {comp_expr}, {rel_expr}, 'published', FALSE) "
                f"ON CONFLICT (slug) DO NOTHING;"
            )

            for lang in ("en", "fa"):
                batch_sql.append(
                    f"INSERT INTO game_translations (game_id, language_code, title, description) "
                    f"SELECT g.id, {sql_str(lang)}, {sql_str(title)}, {sql_str(desc_en)} FROM games g WHERE g.slug = {sql_str(slug)} "
                    f"ON CONFLICT (game_id, language_code) DO NOTHING;"
                )

            for code, present in (("ps4", has_ps4), ("ps5", has_ps5)):
                if present:
                    batch_sql.append(
                        f"INSERT INTO game_platforms (game_id, platform_id) "
                        f"SELECT g.id, p.id FROM games g, platforms p WHERE g.slug = {sql_str(slug)} AND p.code = {sql_str(code)} "
                        f"ON CONFLICT DO NOTHING;"
                    )

            batch_sql.append(
                f"INSERT INTO game_categories (game_id, category_id) "
                f"SELECT g.id, c.id FROM games g, categories c WHERE g.slug = {sql_str(slug)} AND c.slug = {sql_str(cat_slug)} "
                f"ON CONFLICT DO NOTHING;"
            )

            batch_sql.append(
                f"INSERT INTO game_game_modes (game_id, game_mode_id) "
                f"SELECT g.id, m.id FROM games g, game_modes m WHERE g.slug = {sql_str(slug)} AND m.code = 'single_player' "
                f"ON CONFLICT DO NOTHING;"
            )

            batch_sql.append(
                f"INSERT INTO store_games (store_id, game_id, is_available, has_ps4, has_ps5) "
                f"SELECT s.id, g.id, TRUE, {str(has_ps4).upper()}, {str(has_ps5).upper()} "
                f"FROM stores s CROSS JOIN games g WHERE g.slug = {sql_str(slug)} "
                f"ON CONFLICT (store_id, game_id) DO NOTHING;"
            )

            for idx, (srel, stitle) in enumerate(shot_rels):
                batch_sql.append(
                    f"INSERT INTO media_items (game_id, media_type, source_type, file_path, title, alt_text, display_order) "
                    f"SELECT g.id, 'image', 'uploaded_file', {sql_str(srel)}, {sql_str(stitle)}, {sql_str(title)}, {idx + 1} "
                    f"FROM games g WHERE g.slug = {sql_str(slug)} "
                    f"AND NOT EXISTS (SELECT 1 FROM media_items m WHERE m.game_id = g.id AND m.file_path = {sql_str(srel)});"
                )

            trailer = aparat_trailer(title)
            if trailer:
                uid, vtitle = trailer
                batch_sql.append(
                    f"INSERT INTO media_items (game_id, media_type, source_type, external_url, embed_provider, embed_id, title, alt_text, display_order) "
                    f"SELECT g.id, 'video', 'external_url', {sql_str('https://www.aparat.com/v/' + uid)}, 'aparat', {sql_str(uid)}, {sql_str(vtitle)}, {sql_str(vtitle)}, 0 "
                    f"FROM games g WHERE g.slug = {sql_str(slug)} "
                    f"AND NOT EXISTS (SELECT 1 FROM media_items m WHERE m.game_id = g.id AND m.embed_id = {sql_str(uid)});"
                )

            existing.add(slug)
            added += 1
            if added % 10 == 0:
                print(f"[progress] added={added}/{needed} checked={checked} missing={len(missing)}", flush=True)

            if added % args.batch_size == 0:
                flush_batch(uploads_dir, batch_sql)
                batch_sql.clear()
                # Clear temp images so tmp stays tiny
                for f in list(uploads_dir.rglob("*.jpg")):
                    f.unlink(missing_ok=True)
                args.missing_out.write_text("\n".join(missing) + "\n", encoding="utf-8")

            time.sleep(0.15)

        if batch_sql:
            flush_batch(uploads_dir, batch_sql)
            args.missing_out.write_text("\n".join(missing) + "\n", encoding="utf-8")

    print(f"[done] added={added} total_now={len(existing)} missing_logged={len(missing)} -> {args.missing_out}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
