#!/usr/bin/env python3
"""
Zero-key PS4/PS5 catalog importer (Steam Store API + Aparat search API).
Downloads crisp 600x900 vertical covers + screenshots into uploads/,
and writes idempotent PostgreSQL SQL matching PhonePro/GameLand schema.

Usage:
  python3 scripts/import_nokey.py --uploads-dir /tmp/nokey_uploads --sql-out /tmp/nokey.sql
  python3 scripts/import_nokey.py --self-check
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

# Curated high-demand PS4/PS5 catalog for Iranian game shops.
# Tuple: (title_en, title_fa, ps4, ps5, category_slug, pegi_code, steam_query_or_None)
CATALOG: list[tuple[str, str, bool, bool, str, str, str | None]] = [
    ("Red Dead Redemption 2", "رد دد ریدمپشن ۲", True, True, "action", "pegi-18", "Red Dead Redemption 2"),
    ("Grand Theft Auto V", "جی‌تی‌ای وی (GTA V)", True, True, "action", "pegi-18", "Grand Theft Auto V"),
    ("The Witcher 3: Wild Hunt", "ویچر ۳: وایلد هانت", True, True, "rpg", "pegi-18", "The Witcher 3: Wild Hunt"),
    ("God of War", "خدای جنگ (۲۰۱۸)", True, True, "action", "pegi-18", "God of War"),
    ("Horizon Forbidden West", "هورایزن: غرب ممنوعه", True, True, "action", "pegi-16", "Horizon Forbidden West"),
    ("Sekiro: Shadows Die Twice", "سکیرو: سایه‌ها دو بار می‌میرند", True, False, "action", "pegi-18", "Sekiro: Shadows Die Twice"),
    ("Dark Souls III", "دارک سولز ۳", True, False, "rpg", "pegi-16", "DARK SOULS III"),
    ("Resident Evil 2", "رزیدنت اویل ۲ ریمیک", True, True, "horror", "pegi-18", "Resident Evil 2"),
    ("Resident Evil 3", "رزیدنت اویل ۳ ریمیک", True, True, "horror", "pegi-18", "Resident Evil 3"),
    ("Resident Evil 7 Biohazard", "رزیدنت اویل ۷", True, True, "horror", "pegi-18", "Resident Evil 7 Biohazard"),
    ("Alan Wake 2", "آلن ویک ۲", False, True, "horror", "pegi-18", None),
    ("Silent Hill 2", "سایلنت هیل ۲ ریمیک", False, True, "horror", "pegi-18", "SILENT HILL 2"),
    ("Tekken 8", "تکن ۸", False, True, "action", "pegi-16", "TEKKEN 8"),
    ("Mortal Kombat 1", "مورتال کمبت ۱", False, True, "action", "pegi-18", "Mortal Kombat 1"),
    ("Mortal Kombat 11", "مورتال کمبت ۱۱", True, True, "action", "pegi-18", "Mortal Kombat 11"),
    ("Street Fighter 6", "استریت فایتر ۶", True, True, "action", "pegi-12", "Street Fighter 6"),
    ("Hogwarts Legacy", "میراث هاگوارتز", True, True, "rpg", "pegi-12", "Hogwarts Legacy"),
    ("Baldur's Gate 3", "بالدورز گیت ۳", False, True, "rpg", "pegi-18", "Baldur's Gate 3"),
    ("It Takes Two", "ایت تیکس تو", True, True, "adventure", "pegi-12", "It Takes Two"),
    ("A Way Out", "یک راه خروج", True, False, "adventure", "pegi-18", "A Way Out"),
    ("Uncharted: Legacy of Thieves Collection", "آنچارتد: کالکشن میراث دزدان", False, True, "adventure", "pegi-16", "UNCHARTED: Legacy of Thieves Collection"),
    ("Days Gone", "دیز گان", True, False, "action", "pegi-18", "Days Gone"),
    ("Returnal", "ریترنال", False, True, "action", "pegi-16", "Returnal"),
    ("Helldivers 2", "هل‌دایورز ۲", False, True, "action", "pegi-18", "HELLDIVERS 2"),
    ("Assassin's Creed Mirage", "اساسینز کرید میراژ", True, True, "action", "pegi-18", "Assassin's Creed Mirage"),
    ("Assassin's Creed Valhalla", "اساسینز کرید والهالا", True, True, "rpg", "pegi-18", "Assassin's Creed Valhalla"),
    ("Assassin's Creed Odyssey", "اساسینز کرید اودیسه", True, False, "rpg", "pegi-18", "Assassin's Creed Odyssey"),
    ("Far Cry 6", "فار کرای ۶", True, True, "action", "pegi-18", "Far Cry 6"),
    ("Star Wars Jedi: Survivor", "جنگ ستارگان جدای: بازمانده", True, True, "action", "pegi-12", "STAR WARS Jedi: Survivor"),
    ("Star Wars Jedi: Fallen Order", "جنگ ستارگان جدای: محفل سقوط‌کرده", True, True, "action", "pegi-16", "STAR WARS Jedi: Fallen Order"),
    ("Lies of P", "دروغ‌های پی", True, True, "rpg", "pegi-16", "Lies of P"),
    ("Nier: Automata", "نیر: اتوماتا", True, False, "rpg", "pegi-18", "NieR:Automata"),
    ("Monster Hunter: World", "مانستر هانتر: ورلد", True, False, "rpg", "pegi-16", "Monster Hunter: World"),
    ("Persona 5 Royal", "پرسونا ۵ رویال", True, True, "rpg", "pegi-16", "Persona 5 Royal"),
    ("Yakuza: Like a Dragon", "یاکوزا: مثل یک اژدها", True, True, "rpg", "pegi-18", "Yakuza: Like a Dragon"),
    ("Like a Dragon: Infinite Wealth", "لایک ا دراگون: ثروت بی‌نهایت", True, True, "rpg", "pegi-18", "Like a Dragon: Infinite Wealth"),
    ("Dead Space", "دد اسپیس ریمیک", False, True, "horror", "pegi-18", "Dead Space"),
    ("The Callisto Protocol", "کالیستو پروتکل", True, True, "horror", "pegi-18", "The Callisto Protocol"),
    ("Dying Light 2 Stay Human", "دایینگ لایت ۲", True, True, "action", "pegi-18", "Dying Light 2 Stay Human"),
    ("Metro Exodus", "مترو اکسودوس", True, True, "action", "pegi-18", "Metro Exodus"),
    ("Control", "کنترل", True, True, "action", "pegi-16", "Control Ultimate Edition"),
    ("F1 24", "فرمول یک ۲۴", True, True, "racing", "pegi-3", "F1 24"),
    ("Need for Speed Unbound", "نید فور اسپید آنباند", False, True, "racing", "pegi-12", "Need for Speed Unbound"),
    ("NBA 2K25", "بسکتبال NBA 2K25", True, True, "sports", "pegi-3", "NBA 2K25"),
    ("EA SPORTS FC 25", "اف‌سی ۲۵ (FC 25)", True, True, "sports", "pegi-3", "EA SPORTS FC 25"),
    ("Sifu", "سیفو", True, True, "action", "pegi-16", "Sifu"),
    ("Stray", "استری", True, True, "adventure", "pegi-12", "Stray"),
    ("Hollow Knight", "هالو نایت", True, False, "adventure", "pegi-7", "Hollow Knight"),
    ("Hades", "هیدیز", True, True, "action", "pegi-12", "Hades"),
    ("Cuphead", "کاپ‌هد", True, False, "action", "pegi-7", "Cuphead"),
]

HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; GameLandImporter/1.0)"}


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:90] or "game"


def norm(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", text.lower())


def sql_str(val: str | None) -> str:
    if val is None:
        return "NULL"
    return "'" + val.replace("'", "''") + "'"


def fetch_json(url: str) -> dict | list | None:
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode("utf-8", "ignore"))
    except Exception as exc:
        print(f"  [warn] fetch_json failed {url[:70]}: {exc}", file=sys.stderr)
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


def steam_find_appid(query: str, target_title: str) -> int | None:
    url = f"https://store.steampowered.com/api/storesearch/?term={urllib.parse.quote(query)}&l=english&cc=US"
    data = fetch_json(url)
    if not isinstance(data, dict):
        return None
    target_n = norm(target_title)
    items = data.get("items") or []
    # Prefer exact normalized match first, then prefix match
    for item in items:
        if norm(item.get("name", "")) == target_n:
            return int(item["id"])
    for item in items:
        name_n = norm(item.get("name", ""))
        if target_n in name_n or name_n in target_n:
            return int(item["id"])
    return None


def steam_app_details(appid: int) -> dict | None:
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


def aparat_find_trailer(title_en: str) -> tuple[str, str] | None:
    q = urllib.parse.quote(f"{title_en} trailer")
    url = f"https://www.aparat.com/etc/api/videoBySearch/text/{q}"
    data = fetch_json(url)
    if not isinstance(data, dict):
        return None
    key_words = [w for w in re.split(r"[^a-z0-9]+", title_en.lower()) if len(w) >= 3][:3]
    for vid in (data.get("videobysearch") or [])[:10]:
        vtitle = str(vid.get("title") or "").lower()
        uid = str(vid.get("uid") or "").strip()
        if not uid or not key_words:
            continue
        if all(w in vtitle for w in key_words[:2]):
            return uid, str(vid.get("title") or f"{title_en} Trailer").strip()
    return None


def self_check() -> None:
    assert slugify("Red Dead Redemption 2") == "red-dead-redemption-2"
    assert norm("Baldur's Gate 3") == "baldursgate3"
    assert parse_steam_date("Oct 26, 2018") == "2018-10-26"
    assert parse_steam_date("26 Oct, 2018") == "2018-10-26"
    assert sql_str("It's ok") == "'It''s ok'"
    print("SELF_CHECK_OK")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--uploads-dir", type=Path, default=Path("/tmp/nokey_uploads"))
    parser.add_argument("--sql-out", type=Path, default=Path("/tmp/nokey.sql"))
    parser.add_argument("--limit", type=int, default=len(CATALOG))
    parser.add_argument("--self-check", action="store_true")
    args = parser.parse_args()

    if args.self_check:
        self_check()
        return 0

    sql_lines: list[str] = ["BEGIN;"]
    imported = 0

    for title_en, title_fa, has_ps4, has_ps5, cat_slug, pegi_code, steam_q in CATALOG[: args.limit]:
        slug = slugify(title_en)
        desc_en = ""
        release_date: str | None = None
        cover_rel: str | None = None
        dev_name: str | None = None
        shot_rels: list[tuple[str, str]] = []

        if steam_q:
            appid = steam_find_appid(steam_q, steam_q)
            if appid:
                details = steam_app_details(appid)
                if details:
                    desc_en = (details.get("short_description") or "").strip()
                    release_date = parse_steam_date((details.get("release_date") or {}).get("date"))
                    devs = details.get("developers") or []
                    if devs:
                        dev_name = str(devs[0]).strip()

                    # Vertical library cover (600x900) matches Stitch 2:3 cards cleanly
                    for cover_url in (
                        f"https://cdn.cloudflare.steamstatic.com/steam/apps/{appid}/library_600x900.jpg",
                        f"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{appid}/library_600x900.jpg",
                        details.get("header_image"),
                    ):
                        if not cover_url:
                            continue
                        rel = f"covers/st-{slug}.jpg"
                        if download_file(cover_url, args.uploads_dir / rel):
                            cover_rel = rel
                            break

                    for i, shot in enumerate((details.get("screenshots") or [])[:3]):
                        shot_url = shot.get("path_full")
                        if not shot_url:
                            continue
                        srel = f"gallery/{slug}/shot-{i + 1}.jpg"
                        if download_file(shot_url, args.uploads_dir / srel):
                            shot_rels.append((srel, f"{title_en} Screenshot {i + 1}"))
                time.sleep(0.25)

        if not cover_rel:
            print(f"  [skip] no verified cover for {title_en}", file=sys.stderr)
            continue

        comp_slug: str | None = None
        if dev_name:
            comp_slug = slugify(dev_name)
            sql_lines.append(
                f"INSERT INTO companies (slug, name_fa, name_en, description_fa, description_en, banner_path, is_active, display_order) "
                f"VALUES ({sql_str(comp_slug)}, {sql_str(dev_name)}, {sql_str(dev_name)}, {sql_str('')}, {sql_str('')}, {sql_str(shot_rels[0][0] if shot_rels else cover_rel)}, TRUE, 50) "
                f"ON CONFLICT (slug) DO UPDATE SET banner_path = COALESCE(companies.banner_path, EXCLUDED.banner_path), updated_at = NOW();"
            )

        age_expr = f"(SELECT id FROM age_ratings WHERE code = {sql_str(pegi_code)} LIMIT 1)"
        comp_expr = f"(SELECT id FROM companies WHERE slug = {sql_str(comp_slug)} LIMIT 1)" if comp_slug else "NULL"
        ps4_cover = sql_str(cover_rel) if has_ps4 else "NULL"
        ps5_cover = sql_str(cover_rel) if has_ps5 else "NULL"
        rel_expr = f"{sql_str(release_date)}::date" if release_date else "NULL"

        sql_lines.append(
            f"INSERT INTO games (slug, ps4_cover_path, ps5_cover_path, age_rating_id, company_id, release_date, status, is_featured) "
            f"VALUES ({sql_str(slug)}, {ps4_cover}, {ps5_cover}, {age_expr}, {comp_expr}, {rel_expr}, 'published', FALSE) "
            f"ON CONFLICT (slug) DO UPDATE SET "
            f"ps4_cover_path = COALESCE(EXCLUDED.ps4_cover_path, games.ps4_cover_path), "
            f"ps5_cover_path = COALESCE(EXCLUDED.ps5_cover_path, games.ps5_cover_path), "
            f"company_id = COALESCE(games.company_id, EXCLUDED.company_id), "
            f"release_date = COALESCE(EXCLUDED.release_date, games.release_date), "
            f"updated_at = NOW();"
        )

        for lang, title_val in (("en", title_en), ("fa", title_fa)):
            sql_lines.append(
                f"INSERT INTO game_translations (game_id, language_code, title, description) "
                f"VALUES ((SELECT id FROM games WHERE slug = {sql_str(slug)}), {sql_str(lang)}, {sql_str(title_val)}, {sql_str(desc_en)}) "
                f"ON CONFLICT (game_id, language_code) DO NOTHING;"
            )

        for code, present in (("ps4", has_ps4), ("ps5", has_ps5)):
            if present:
                sql_lines.append(
                    f"INSERT INTO game_platforms (game_id, platform_id) "
                    f"VALUES ((SELECT id FROM games WHERE slug = {sql_str(slug)}), (SELECT id FROM platforms WHERE code = {sql_str(code)})) "
                    f"ON CONFLICT DO NOTHING;"
                )

        sql_lines.append(
            f"INSERT INTO game_categories (game_id, category_id) "
            f"VALUES ((SELECT id FROM games WHERE slug = {sql_str(slug)}), (SELECT id FROM categories WHERE slug = {sql_str(cat_slug)})) "
            f"ON CONFLICT DO NOTHING;"
        )

        sql_lines.append(
            f"INSERT INTO game_game_modes (game_id, game_mode_id) "
            f"VALUES ((SELECT id FROM games WHERE slug = {sql_str(slug)}), (SELECT id FROM game_modes WHERE code = 'single_player')) "
            f"ON CONFLICT DO NOTHING;"
        )

        # Enable in existing demo stores so they immediately show up in storefront
        sql_lines.append(
            f"INSERT INTO store_games (store_id, game_id, is_available, has_ps4, has_ps5) "
            f"SELECT s.id, g.id, TRUE, {str(has_ps4).upper()}, {str(has_ps5).upper()} "
            f"FROM stores s CROSS JOIN games g WHERE g.slug = {sql_str(slug)} "
            f"ON CONFLICT (store_id, game_id) DO NOTHING;"
        )

        for idx, (srel, stitle) in enumerate(shot_rels):
            sql_lines.append(
                f"INSERT INTO media_items (game_id, media_type, source_type, file_path, title, alt_text, display_order) "
                f"SELECT g.id, 'image', 'uploaded_file', {sql_str(srel)}, {sql_str(stitle)}, {sql_str(title_en)}, {idx + 1} "
                f"FROM games g WHERE g.slug = {sql_str(slug)} "
                f"AND NOT EXISTS (SELECT 1 FROM media_items m WHERE m.game_id = g.id AND m.file_path = {sql_str(srel)});"
            )

        trailer = aparat_find_trailer(title_en)
        if trailer:
            uid, vtitle = trailer
            ext_url = f"https://www.aparat.com/v/{uid}"
            sql_lines.append(
                f"INSERT INTO media_items (game_id, media_type, source_type, external_url, embed_provider, embed_id, title, alt_text, display_order) "
                f"SELECT g.id, 'video', 'external_url', {sql_str(ext_url)}, 'aparat', {sql_str(uid)}, {sql_str(vtitle)}, {sql_str(vtitle)}, 0 "
                f"FROM games g WHERE g.slug = {sql_str(slug)} "
                f"AND NOT EXISTS (SELECT 1 FROM media_items m WHERE m.game_id = g.id AND m.embed_id = {sql_str(uid)});"
            )

        imported += 1
        print(f"  [ok] {imported}: {title_en} -> {cover_rel} ({len(shot_rels)} shots, trailer={'yes' if trailer else 'no'})")

    sql_lines.append("COMMIT;")
    args.sql_out.write_text("\n".join(sql_lines) + "\n", encoding="utf-8")
    print(f"DONE: {imported}/{min(args.limit, len(CATALOG))} games -> {args.sql_out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
