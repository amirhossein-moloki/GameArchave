#!/usr/bin/env python3
"""
Idempotent IGDB -> PhonePro/GameLand catalog importer (stdlib only).

Usage:
  TWITCH_CLIENT_ID=xxx TWITCH_CLIENT_SECRET=yyy \
    python3 scripts/import_igdb.py --limit 300 --uploads-dir ./uploads --sql-out /tmp/igdb_import.sql

Self-check (no network or DB required):
  python3 scripts/import_igdb.py --self-check
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

PS4_ID = 48
PS5_ID = 167

# Maps IGDB genre slugs -> PhonePro category slugs
GENRE_TO_CATEGORY = {
    "fighting": "action",
    "shooter": "action",
    "hack-and-slash-beat-em-up": "action",
    "platform": "adventure",
    "adventure": "adventure",
    "point-and-click": "adventure",
    "puzzle": "adventure",
    "role-playing-rpg": "rpg",
    "strategy": "rpg",
    "turn-based-strategy-tbs": "rpg",
    "tactical": "rpg",
    "sport": "sports",
    "racing": "racing",
    "horror": "horror",
}

# Maps IGDB game mode names -> PhonePro game_modes.code
MODE_TO_CODE = {
    "single player": "single_player",
    "multiplayer": "multiplayer",
    "co-operative": "co_op",
    "split screen": "split_screen",
}

# IGDB PEGI rating enum -> PhonePro age_ratings.code
PEGI_MAP = {
    1: "pegi-3",
    2: "pegi-7",
    3: "pegi-12",
    4: "pegi-16",
    5: "pegi-18",
}


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s[:90] or "item"


def sql_str(val: str | None) -> str:
    if val is None:
        return "NULL"
    return "'" + val.replace("'", "''") + "'"


def igdb_image_url(image_id: str, size: str = "t_cover_big") -> str:
    return f"https://images.igdb.com/igdb/image/upload/{size}/{image_id}.jpg"


def get_twitch_token(client_id: str, client_secret: str) -> str:
    data = urllib.parse.urlencode(
        {
            "client_id": client_id,
            "client_secret": client_secret,
            "grant_type": "client_credentials",
        }
    ).encode()
    req = urllib.request.Request("https://id.twitch.tv/oauth2/token", data=data, method="POST")
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode())["access_token"]


def igdb_query(client_id: str, token: str, endpoint: str, body: str) -> list[dict]:
    req = urllib.request.Request(
        f"https://api.igdb.com/v4/{endpoint}",
        data=body.encode("utf-8"),
        headers={
            "Client-ID": client_id,
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "Content-Type": "text/plain",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode())


def download_file(url: str, dest: Path) -> bool:
    if dest.exists() and dest.stat().st_size > 1000:
        return True
    dest.parent.mkdir(parents=True, exist_ok=True)
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "GameLandImporter/1.0"})
        with urllib.request.urlopen(req, timeout=25) as resp:
            content = resp.read()
        if len(content) < 500:
            return False
        dest.write_bytes(content)
        return True
    except Exception as exc:
        print(f"  [warn] failed download {url}: {exc}", file=sys.stderr)
        return False


def pick_pegi_code(age_ratings: list[dict] | None) -> str | None:
    for ar in age_ratings or []:
        if ar.get("category") == 2 and ar.get("rating") in PEGI_MAP:
            return PEGI_MAP[ar["rating"]]
    return None


def map_categories(genres: list[dict] | None) -> list[str]:
    found: list[str] = []
    for g in genres or []:
        slug = GENRE_TO_CATEGORY.get(str(g.get("slug", "")).lower())
        if slug and slug not in found:
            found.append(slug)
    return found or ["action"]


def map_modes(modes: list[dict] | None) -> list[str]:
    found: list[str] = []
    for m in modes or []:
        code = MODE_TO_CODE.get(str(m.get("name", "")).strip().lower())
        if code and code not in found:
            found.append(code)
    return found or ["single_player"]


def build_sql_for_game(game: dict, uploads_dir: Path, skip_media: bool) -> list[str]:
    lines: list[str] = []
    name = (game.get("name") or "").strip()
    if not name:
        return lines
    slug = slugify(game.get("slug") or name)
    summary = (game.get("summary") or "").strip()
    platforms = set(game.get("platforms") or [])
    has_ps4 = PS4_ID in platforms
    has_ps5 = PS5_ID in platforms
    if not (has_ps4 or has_ps5):
        return lines

    ts = game.get("first_release_date")
    release_date = (
        dt.datetime.fromtimestamp(ts, tz=dt.timezone.utc).strftime("%Y-%m-%d")
        if isinstance(ts, (int, float))
        else None
    )

    cover_rel: str | None = None
    cover_id = (game.get("cover") or {}).get("image_id")
    if cover_id:
        cover_rel = f"covers/igdb-{slug}.jpg"
        if not skip_media:
            if not download_file(igdb_image_url(cover_id, "t_720p"), uploads_dir / cover_rel):
                cover_rel = None

    # Primary developer company + official logo
    company_slug: str | None = None
    for inv in game.get("involved_companies") or []:
        if inv.get("developer") and inv.get("company"):
            comp = inv["company"]
            c_name = (comp.get("name") or "").strip()
            if not c_name:
                continue
            company_slug = slugify(comp.get("slug") or c_name)
            c_desc = (comp.get("description") or "").strip()
            c_logo_rel: str | None = None
            logo_id = (comp.get("logo") or {}).get("image_id")
            if logo_id:
                c_logo_rel = f"companies/logos/{company_slug}.png"
                if not skip_media:
                    if not download_file(
                        f"https://images.igdb.com/igdb/image/upload/t_logo_med/{logo_id}.png",
                        uploads_dir / c_logo_rel,
                    ):
                        c_logo_rel = None
            lines.append(
                f"INSERT INTO companies (slug, name_fa, name_en, description_fa, description_en, logo_path, is_active, display_order) "
                f"VALUES ({sql_str(company_slug)}, {sql_str(c_name)}, {sql_str(c_name)}, {sql_str(c_desc)}, {sql_str(c_desc)}, {sql_str(c_logo_rel)}, TRUE, 50) "
                f"ON CONFLICT (slug) DO UPDATE SET "
                f"logo_path = COALESCE(EXCLUDED.logo_path, companies.logo_path), "
                f"updated_at = NOW();"
            )
            break

    pegi_code = pick_pegi_code(game.get("age_ratings"))
    age_expr = f"(SELECT id FROM age_ratings WHERE code = {sql_str(pegi_code)} LIMIT 1)" if pegi_code else "NULL"
    comp_expr = f"(SELECT id FROM companies WHERE slug = {sql_str(company_slug)} LIMIT 1)" if company_slug else "NULL"
    ps4_cover = sql_str(cover_rel) if has_ps4 else "NULL"
    ps5_cover = sql_str(cover_rel) if has_ps5 else "NULL"
    rel_expr = f"{sql_str(release_date)}::date" if release_date else "NULL"

    lines.append(
        f"INSERT INTO games (slug, ps4_cover_path, ps5_cover_path, age_rating_id, company_id, release_date, status, is_featured) "
        f"VALUES ({sql_str(slug)}, {ps4_cover}, {ps5_cover}, {age_expr}, {comp_expr}, {rel_expr}, 'published', FALSE) "
        f"ON CONFLICT (slug) DO UPDATE SET "
        f"ps4_cover_path = COALESCE(EXCLUDED.ps4_cover_path, games.ps4_cover_path), "
        f"ps5_cover_path = COALESCE(EXCLUDED.ps5_cover_path, games.ps5_cover_path), "
        f"company_id = COALESCE(EXCLUDED.company_id, games.company_id), "
        f"age_rating_id = COALESCE(EXCLUDED.age_rating_id, games.age_rating_id), "
        f"release_date = COALESCE(EXCLUDED.release_date, games.release_date), "
        f"updated_at = NOW();"
    )

    for lang in ("en", "fa"):
        lines.append(
            f"INSERT INTO game_translations (game_id, language_code, title, description) "
            f"VALUES ((SELECT id FROM games WHERE slug = {sql_str(slug)}), {sql_str(lang)}, {sql_str(name)}, {sql_str(summary)}) "
            f"ON CONFLICT (game_id, language_code) DO NOTHING;"
        )

    for code, present in (("ps4", has_ps4), ("ps5", has_ps5)):
        if present:
            lines.append(
                f"INSERT INTO game_platforms (game_id, platform_id) "
                f"VALUES ((SELECT id FROM games WHERE slug = {sql_str(slug)}), (SELECT id FROM platforms WHERE code = {sql_str(code)})) "
                f"ON CONFLICT DO NOTHING;"
            )

    for cat_slug in map_categories(game.get("genres")):
        lines.append(
            f"INSERT INTO game_categories (game_id, category_id) "
            f"VALUES ((SELECT id FROM games WHERE slug = {sql_str(slug)}), (SELECT id FROM categories WHERE slug = {sql_str(cat_slug)})) "
            f"ON CONFLICT DO NOTHING;"
        )

    for mode_code in map_modes(game.get("game_modes")):
        lines.append(
            f"INSERT INTO game_game_modes (game_id, game_mode_id) "
            f"VALUES ((SELECT id FROM games WHERE slug = {sql_str(slug)}), (SELECT id FROM game_modes WHERE code = {sql_str(mode_code)})) "
            f"ON CONFLICT DO NOTHING;"
        )

    # Up to 4 screenshots
    for idx, shot in enumerate((game.get("screenshots") or [])[:4]):
        shot_id = shot.get("image_id")
        if not shot_id:
            continue
        shot_rel = f"gallery/{slug}/shot-{idx + 1}.jpg"
        if not skip_media:
            if not download_file(igdb_image_url(shot_id, "t_screenshot_big"), uploads_dir / shot_rel):
                continue
        lines.append(
            f"INSERT INTO media_items (game_id, media_type, source_type, file_path, title, alt_text, display_order) "
            f"SELECT g.id, 'image', 'uploaded_file', {sql_str(shot_rel)}, {sql_str(f'{name} Screenshot {idx + 1}')}, {sql_str(name)}, {idx + 1} "
            f"FROM games g WHERE g.slug = {sql_str(slug)} "
            f"AND NOT EXISTS (SELECT 1 FROM media_items m WHERE m.game_id = g.id AND m.file_path = {sql_str(shot_rel)});"
        )

    # First YouTube trailer
    for vid in game.get("videos") or []:
        vid_id = vid.get("video_id")
        if vid_id:
            vid_title = (vid.get("name") or f"{name} Official Trailer").strip()
            lines.append(
                f"INSERT INTO media_items (game_id, media_type, source_type, embed_provider, embed_id, title, alt_text, display_order) "
                f"SELECT g.id, 'video', 'external_url', 'youtube', {sql_str(vid_id)}, {sql_str(vid_title)}, {sql_str(vid_title)}, 0 "
                f"FROM games g WHERE g.slug = {sql_str(slug)} "
                f"AND NOT EXISTS (SELECT 1 FROM media_items m WHERE m.game_id = g.id AND m.embed_id = {sql_str(vid_id)});"
            )
            break

    return lines


def self_check() -> None:
    assert slugify("God of War: Ragnarök!") == "god-of-war-ragnar-k"
    assert sql_str("Baldur's Gate 3") == "'Baldur''s Gate 3'"
    assert pick_pegi_code([{"category": 2, "rating": 5}]) == "pegi-18"
    assert pick_pegi_code([{"category": 1, "rating": 5}]) is None
    assert map_categories([{"slug": "shooter"}, {"slug": "role-playing-rpg"}]) == ["action", "rpg"]
    assert map_modes([{"name": "Single player"}, {"name": "Co-operative"}]) == ["single_player", "co_op"]
    sql = build_sql_for_game(
        {
            "name": "Test's Game",
            "slug": "tests-game",
            "platforms": [PS5_ID],
            "cover": {"image_id": "co123"},
            "involved_companies": [{"developer": True, "company": {"name": "Demo Studio", "slug": "demo-studio"}}],
        },
        Path("/tmp"),
        skip_media=True,
    )
    assert any("INSERT INTO games" in line for line in sql)
    assert any("Test''s Game" in line for line in sql)
    print("SELF_CHECK_OK")


def main() -> int:
    parser = argparse.ArgumentParser(description="Import PS4/PS5 games from IGDB into PhonePro/GameLand.")
    parser.add_argument("--limit", type=int, default=300, help="Number of top games to fetch")
    parser.add_argument("--min-votes", type=int, default=50, help="Minimum IGDB rating count filter")
    parser.add_argument("--uploads-dir", type=Path, default=Path("uploads"))
    parser.add_argument("--sql-out", type=Path, default=Path("/tmp/igdb_import.sql"))
    parser.add_argument("--skip-media", action="store_true")
    parser.add_argument("--self-check", action="store_true")
    args = parser.parse_args()

    if args.self_check:
        self_check()
        return 0

    client_id = os.environ.get("TWITCH_CLIENT_ID", "").strip()
    client_secret = os.environ.get("TWITCH_CLIENT_SECRET", "").strip()
    if not client_id or not client_secret:
        print("Error: set TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET env vars.", file=sys.stderr)
        return 1

    token = get_twitch_token(client_id, client_secret)
    sql_lines: list[str] = ["BEGIN;"]
    offset = 0
    remaining = args.limit

    while remaining > 0:
        batch = min(remaining, 100)
        query = (
            "fields name, slug, summary, first_release_date, platforms, total_rating_count, "
            "cover.image_id, screenshots.image_id, videos.video_id, videos.name, "
            "genres.slug, game_modes.name, age_ratings.category, age_ratings.rating, "
            "involved_companies.developer, involved_companies.company.name, "
            "involved_companies.company.slug, involved_companies.company.description, "
            "involved_companies.company.logo.image_id; "
            f"where platforms = ({PS4_ID},{PS5_ID}) & total_rating_count >= {args.min_votes} & cover != null; "
            "sort total_rating_count desc; "
            f"limit {batch}; offset {offset};"
        )
        games = igdb_query(client_id, token, "games", query)
        if not games:
            break
        for g in games:
            sql_lines.extend(build_sql_for_game(g, args.uploads_dir, args.skip_media))
        offset += len(games)
        remaining -= len(games)
        print(f"Fetched {offset} games...")
        if len(games) < batch:
            break

    sql_lines.append("COMMIT;")
    args.sql_out.write_text("\n".join(sql_lines) + "\n", encoding="utf-8")
    print(f"Wrote idempotent SQL to {args.sql_out} ({len(sql_lines)} lines)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
