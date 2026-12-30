#!/usr/bin/env python3
"""
Fixes mismatched covers, screenshots, trailers, and placeholder metadata
on the first 21 seed games in PhonePro PostgreSQL.

- For seed games that already have a clean Steam-imported duplicate in DB,
  copies the verified cover, media_items, and EN description onto the seed game
  (preserving seed IDs/slugs/URLs and platform flags).
- For the 4 console-exclusive seed games without a Steam duplicate
  (Astro Bot, Gran Turismo 7, Bloodborne, Demon's Souls), deletes the wrong
  media_items (Helldivers 2, Forza Horizon 5, Dark Souls III, Ratchet & Clank),
  fetches official box art from Wikipedia infobox, and finds a title-verified
  Aparat trailer.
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

HEADERS = {"User-Agent": "GameLandSeedFix/1.0 (https://gameland.local)"}

# (seed_id, seed_slug, dup_id, copy_cover, copy_media, copy_en_desc)
DUP_FIXES: list[tuple[int, str, int, bool, bool, bool]] = [
    (1, "god-of-war-ragnarok", 233, False, True, True),        # replace wrong 9zJE8 trailer
    (4, "marvels-spider-man-2", 584, False, True, True),       # replace wrong 9zJE8 trailer
    (8, "catalog-game-001", 457, False, False, True),          # copy EN desc only
    (11, "catalog-game-004", 112, False, False, True),         # copy EN desc only
    (12, "catalog-game-005", 487, False, True, True),          # replace clicktosale spam trailer
    (13, "catalog-game-006", 331, False, False, True),         # copy EN desc only
    (14, "catalog-game-007", 179, False, True, True),          # replace old PS2 RE4 trailer
    (15, "catalog-game-008", 346, False, False, True),         # copy EN desc only
    (17, "catalog-game-010", 129, False, False, True),         # copy EN desc only
    (18, "catalog-game-011", 578, True, True, True),           # had Death Stranding media!
    (19, "catalog-game-012", 565, True, True, True),           # had FFXVI media!
    (20, "catalog-game-013", 627, True, True, True),           # had Black Myth Wukong media!
    (21, "catalog-game-014", 433, True, True, True),           # had Silent Hill 2 media!
]

# (seed_id, seed_slug, wiki_page, en_title, aparat_query, required_kws, forbidden_kws)
WIKI_FIXES = [
    (
        3,
        "astro-bot",
        "Astro Bot (2024 video game)",
        "Astro Bot",
        "Astro Bot PS5 official trailer",
        ["astro", "bot"],
        ["helldivers", "playroom"],
    ),
    (
        5,
        "gran-turismo-7",
        "Gran Turismo 7",
        "Gran Turismo 7",
        "Gran Turismo 7 trailer",
        ["gran", "turismo"],
        ["forza"],
    ),
    (
        6,
        "bloodborne",
        "Bloodborne",
        "Bloodborne",
        "bloodborne trailer",
        ["bloodborne"],
        ["dark souls", "elden"],
    ),
    (
        16,
        "catalog-game-009",
        "Demon's Souls (2020 video game)",
        "Demon's Souls",
        "demon souls ps5 trailer",
        ["demon", "souls"],
        ["ratchet", "clank", "ps3"],
    ),
]


def sql_str(val: str | None) -> str:
    if val is None:
        return "NULL"
    return "'" + val.replace("'", "''") + "'"


def fetch_json(url: str) -> dict | None:
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode("utf-8", "ignore"))
    except Exception as exc:
        print(f"  [warn] fetch_json failed: {exc}", flush=True)
        return None


def wiki_infobox_cover(page_title: str) -> str | None:
    """Resolve Wikipedia infobox | image = filename to a direct image URL."""
    url = (
        "https://en.wikipedia.org/w/api.php?action=query&prop=revisions"
        f"&rvprop=content&format=json&redirects=1&titles={urllib.parse.quote(page_title)}"
    )
    data = fetch_json(url)
    if not data:
        return None
    fname = None
    for p in ((data.get("query") or {}).get("pages") or {}).values():
        revs = p.get("revisions") or []
        if not revs:
            continue
        txt = revs[0].get("*", "")
        m = re.search(r"\|\s*image\s*=\s*(?:\[\[(?:File|Image):)?([^|\n\]<]+)", txt, re.I)
        if m:
            cand = re.sub(r"^(?:File|Image):", "", m.group(1).strip(), flags=re.I).strip()
            if cand and any(cand.lower().endswith(e) for e in (".jpg", ".jpeg", ".png", ".webp")):
                fname = cand
                break
    if not fname:
        return None
    time.sleep(0.5)
    url2 = (
        "https://en.wikipedia.org/w/api.php?action=query&format=json"
        f"&titles=File:{urllib.parse.quote(fname)}&prop=imageinfo&iiprop=url"
    )
    data2 = fetch_json(url2)
    if not data2:
        return None
    for p in ((data2.get("query") or {}).get("pages") or {}).values():
        info = (p.get("imageinfo") or [{}])[0]
        if info.get("url"):
            return str(info["url"])
    return None


def find_aparat_trailer(query: str, req_kws: list[str], forbid_kws: list[str]) -> tuple[str, str] | None:
    q = urllib.parse.quote(query)
    data = fetch_json(f"https://www.aparat.com/etc/api/videoBySearch/text/{q}")
    if not data:
        return None
    for vid in (data.get("videobysearch") or [])[:15]:
        uid = str(vid.get("uid") or "").strip()
        vt = str(vid.get("title") or "").strip()
        low = vt.lower()
        if not uid or "clicktosale" in low:
            continue
        if any(f in low for f in forbid_kws):
            continue
        if all(k in low for k in req_kws) and ("trailer" in low or "تریلر" in low):
            return uid, vt
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="Apply fixes to DB & uploads")
    args = parser.parse_args()

    sql_lines: list[str] = ["BEGIN;"]

    # 1) Copy verified data from Steam duplicates already in DB
    for seed_id, seed_slug, dup_id, copy_cover, copy_media, copy_en_desc in DUP_FIXES:
        print(f"[dup] {seed_id}:{seed_slug} <- {dup_id} (cover={copy_cover}, media={copy_media})", flush=True)
        if copy_cover:
            sql_lines.append(
                f"UPDATE games g SET "
                f"ps4_cover_path = CASE WHEN g.ps4_cover_path IS NOT NULL THEN COALESCE(d.ps4_cover_path, d.ps5_cover_path) ELSE NULL END, "
                f"ps5_cover_path = CASE WHEN g.ps5_cover_path IS NOT NULL THEN COALESCE(d.ps5_cover_path, d.ps4_cover_path) ELSE NULL END, "
                f"updated_at = NOW() "
                f"FROM games d WHERE g.id = {seed_id} AND d.id = {dup_id};"
            )
        if copy_media:
            sql_lines.append(f"DELETE FROM media_items WHERE game_id = {seed_id};")
            sql_lines.append(
                f"INSERT INTO media_items (game_id, media_type, source_type, file_path, external_url, embed_provider, embed_id, title, alt_text, display_order) "
                f"SELECT {seed_id}, media_type, source_type, file_path, external_url, embed_provider, embed_id, title, alt_text, display_order "
                f"FROM media_items WHERE game_id = {dup_id} ORDER BY display_order, id;"
            )
        if copy_en_desc:
            sql_lines.append(
                f"UPDATE game_translations gt SET description = dt.description "
                f"FROM game_translations dt "
                f"WHERE gt.game_id = {seed_id} AND gt.language_code = 'en' "
                f"AND dt.game_id = {dup_id} AND dt.language_code = 'en' "
                f"AND LENGTH(COALESCE(dt.description, '')) > 20;"
            )

    # 2) Fix the 4 console-exclusive seed games via Wikipedia box art + Aparat
    with tempfile.TemporaryDirectory() as tmp:
        covers_dir = Path(tmp) / "covers"
        covers_dir.mkdir(parents=True, exist_ok=True)
        downloaded = 0

        for seed_id, seed_slug, wiki_page, en_title, ap_query, req_kws, forbid_kws in WIKI_FIXES:
            print(f"[wiki] {seed_id}:{seed_slug} ({wiki_page})", flush=True)
            img_url = wiki_infobox_cover(wiki_page)
            time.sleep(0.8)
            trailer = find_aparat_trailer(ap_query, req_kws, forbid_kws)
            print(f"  cover={img_url}", flush=True)
            print(f"  trailer={trailer}", flush=True)

            # Ensure EN title exists (fixes Gran Turismo 7 missing en title)
            sql_lines.append(
                f"INSERT INTO game_translations (game_id, language_code, title, description) "
                f"VALUES ({seed_id}, 'en', {sql_str(en_title)}, '') "
                f"ON CONFLICT (game_id, language_code) DO UPDATE SET title = EXCLUDED.title;"
            )

            # Delete mismatched media items unconditionally (Helldivers 2, Forza 5, Dark Souls III, Ratchet & Clank)
            sql_lines.append(f"DELETE FROM media_items WHERE game_id = {seed_id};")

            if img_url and args.apply:
                ext = ".png" if ".png" in img_url.lower() else ".jpg"
                rel = f"covers/fix-{seed_slug}{ext}"
                try:
                    req = urllib.request.Request(img_url, headers=HEADERS)
                    raw = urllib.request.urlopen(req, timeout=20).read()
                    if len(raw) > 5000:
                        (covers_dir / f"fix-{seed_slug}{ext}").write_bytes(raw)
                        downloaded += 1
                        sql_lines.append(
                            f"UPDATE games SET "
                            f"ps4_cover_path = CASE WHEN ps4_cover_path IS NOT NULL THEN {sql_str(rel)} ELSE NULL END, "
                            f"ps5_cover_path = CASE WHEN ps5_cover_path IS NOT NULL THEN {sql_str(rel)} ELSE NULL END, "
                            f"updated_at = NOW() WHERE id = {seed_id};"
                        )
                        # Add official cover as a gallery image too so detail page isn't empty
                        sql_lines.append(
                            f"INSERT INTO media_items (game_id, media_type, source_type, file_path, title, alt_text, display_order) "
                            f"VALUES ({seed_id}, 'image', 'uploaded_file', {sql_str(rel)}, {sql_str(en_title + ' Cover Art')}, {sql_str(en_title)}, 1);"
                        )
                except Exception as exc:
                    print(f"  [warn] cover download failed for {seed_slug}: {exc}", flush=True)

            if trailer:
                uid, vtitle = trailer
                sql_lines.append(
                    f"INSERT INTO media_items (game_id, media_type, source_type, external_url, embed_provider, embed_id, title, alt_text, display_order) "
                    f"VALUES ({seed_id}, 'video', 'external_url', {sql_str('https://www.aparat.com/v/' + uid)}, 'aparat', {sql_str(uid)}, {sql_str(vtitle)}, {sql_str(vtitle)}, 0);"
                )

        # 3) Clean up boilerplate "(کاتالوگ)" in FA descriptions for catalog-game-001..014
        sql_lines.append(
            "UPDATE game_translations SET description = REPLACE(description, ' (کاتالوگ)', '') "
            "WHERE language_code = 'fa' AND description LIKE '%(کاتالوگ)%';"
        )

        sql_lines.append("COMMIT;")

        if not args.apply:
            print("\n[dry-run] No changes applied. Re-run with --apply to execute.", flush=True)
            return 0

        if downloaded > 0:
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
            input="\n".join(sql_lines) + "\n",
            text=True,
            stdout=subprocess.DEVNULL,
            check=True,
        )
        subprocess.run(["docker", "exec", "phonepro-redis", "redis-cli", "FLUSHDB"], stdout=subprocess.DEVNULL)
        print(f"\n[done] Applied fixes (downloaded {downloaded} official Wikipedia covers) and flushed Redis.", flush=True)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
