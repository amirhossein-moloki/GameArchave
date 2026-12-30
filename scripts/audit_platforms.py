#!/usr/bin/env python3
"""
Audits every game in PhonePro/GameLand PostgreSQL against the official
Wikipedia List of PlayStation 4 games (A-L, M-Z) and List of PlayStation 5 games.
Fixes game_platforms, store_games (has_ps4/has_ps5), and ps4/ps5_cover_path.
"""

from __future__ import annotations

import json
import re
import subprocess
import urllib.parse
import urllib.request


def norm(t: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", t.lower())


def parse_titles(wikitext: str) -> set[str]:
    titles: set[str] = set()
    for line in wikitext.splitlines():
        if not line.startswith(("|", "!")) or line.startswith(("|-", "|}", "|+", "!-")):
            continue
        # Handle both |''[[Target|Display]]'' and !scope="row"|''[[Target|Display]]''
        m = re.search(r"''\[\[([^\]|]+)(?:\|([^\]]+))?\]\]''", line)
        if not m:
            continue
        raw = (m.group(2) or m.group(1)).strip()
        raw = re.sub(r"\s*\([^)]*(?:video game|game|series)[^)]*\)\s*$", "", raw, flags=re.I).strip()
        k = norm(raw)
        if k and len(k) >= 2:
            titles.add(k)
    return titles


def get_wiki_set(page: str) -> set[str]:
    url = (
        "https://en.wikipedia.org/w/api.php?action=query&prop=revisions"
        f"&rvprop=content&format=json&titles={urllib.parse.quote(page)}"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "GameLandAudit/1.0"})
    data = json.loads(urllib.request.urlopen(req, timeout=25).read())
    txt = list(data["query"]["pages"].values())[0]["revisions"][0]["*"]
    return parse_titles(txt)


def main() -> int:
    ps5_set = get_wiki_set("List of PlayStation 5 games")
    ps4_al = get_wiki_set("List of PlayStation 4 games (A–L)")
    ps4_mz = get_wiki_set("List of PlayStation 4 games (M–Z)")
    ps4_set = ps4_al | ps4_mz
    print(f"WIKI COUNTS: ps4={len(ps4_set)}, ps5={len(ps5_set)}, both={len(ps4_set & ps5_set)}")

    sql = """
SELECT g.id, g.slug,
       COALESCE(gt_en.title, gt_fa.title, g.slug) AS title_en,
       EXISTS(SELECT 1 FROM game_platforms gp JOIN platforms p ON p.id=gp.platform_id WHERE gp.game_id=g.id AND p.code='ps4') AS db_ps4,
       EXISTS(SELECT 1 FROM game_platforms gp JOIN platforms p ON p.id=gp.platform_id WHERE gp.game_id=g.id AND p.code='ps5') AS db_ps5
FROM games g
LEFT JOIN game_translations gt_en ON gt_en.game_id=g.id AND gt_en.language_code='en'
LEFT JOIN game_translations gt_fa ON gt_fa.game_id=g.id AND gt_fa.language_code='fa'
ORDER BY g.id;
"""
    res = subprocess.run(
        ["docker", "exec", "-i", "phonepro-postgres", "psql", "-U", "phonepro", "-d", "phonepro", "-tAF", "\t"],
        input=sql, capture_output=True, text=True, check=True,
    )

    mismatches: list[tuple[str, str, str, str]] = []
    fix_sql: list[str] = [
        "BEGIN;",
        "DELETE FROM store_games WHERE store_id NOT IN (SELECT id FROM stores);",
    ]
    checked = 0
    matched = 0

    for line in res.stdout.splitlines():
        if not line.strip():
            continue
        gid, slug, title_en, db_ps4_s, db_ps5_s = line.split("\t")
        db_ps4 = db_ps4_s == "t"
        db_ps5 = db_ps5_s == "t"
        k = norm(title_en)
        w_ps4 = k in ps4_set
        w_ps5 = k in ps5_set
        checked += 1
        if not w_ps4 and not w_ps5:
            continue
        matched += 1
        if (w_ps4 != db_ps4) or (w_ps5 != db_ps5):
            mismatches.append((gid, title_en, f"DB({int(db_ps4)}/{int(db_ps5)})", f"WIKI({int(w_ps4)}/{int(w_ps5)})"))
            # Add true platforms first so CHECK (NOT is_available OR has_ps4 OR has_ps5) always holds
            if w_ps4:
                fix_sql.append(f"INSERT INTO game_platforms (game_id, platform_id) SELECT {gid}, id FROM platforms WHERE code='ps4' ON CONFLICT DO NOTHING;")
                fix_sql.append(f"UPDATE games SET ps4_cover_path = COALESCE(ps4_cover_path, ps5_cover_path) WHERE id = {gid};")
            if w_ps5:
                fix_sql.append(f"INSERT INTO game_platforms (game_id, platform_id) SELECT {gid}, id FROM platforms WHERE code='ps5' ON CONFLICT DO NOTHING;")
                fix_sql.append(f"UPDATE games SET ps5_cover_path = COALESCE(ps5_cover_path, ps4_cover_path) WHERE id = {gid};")
            if not w_ps4:
                fix_sql.append(f"DELETE FROM game_platforms WHERE game_id = {gid} AND platform_id = (SELECT id FROM platforms WHERE code='ps4');")
                fix_sql.append(f"UPDATE games SET ps4_cover_path = NULL WHERE id = {gid};")
            if not w_ps5:
                fix_sql.append(f"DELETE FROM game_platforms WHERE game_id = {gid} AND platform_id = (SELECT id FROM platforms WHERE code='ps5');")
                fix_sql.append(f"UPDATE games SET ps5_cover_path = NULL WHERE id = {gid};")
            fix_sql.append(
                f"UPDATE store_games SET has_ps4 = {str(w_ps4).upper()}, has_ps5 = {str(w_ps5).upper()} WHERE game_id = {gid};"
            )

    print(f"DB CHECKED: {checked} | MATCHED WIKI: {matched} | MISMATCHES: {len(mismatches)}")
    for m in mismatches:
        print(f"  [{m[0]}] {m[1]}: {m[2]} -> {m[3]}")

    fix_sql.append("COMMIT;")
    if mismatches:
        subprocess.run(
            ["docker", "exec", "-i", "phonepro-postgres", "psql", "-U", "phonepro", "-d", "phonepro", "-v", "ON_ERROR_STOP=1"],
            input="\n".join(fix_sql), text=True, stdout=subprocess.DEVNULL, check=True,
        )
        subprocess.run(["docker", "exec", "phonepro-redis", "redis-cli", "FLUSHDB"], stdout=subprocess.DEVNULL)
        print("APPLIED_ALL_FIXES_OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
