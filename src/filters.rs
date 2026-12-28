use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use sqlx::{Postgres, QueryBuilder};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum SortOption {
    #[default]
    Newest,
    Oldest,
    RecentlyAdded,
    Az,
    Za,
    MostLiked,
}

impl SortOption {
    pub fn from_str(s: &str) -> Self {
        match s.trim().to_ascii_lowercase().as_str() {
            "oldest" => Self::Oldest,
            "recently_added" => Self::RecentlyAdded,
            "az" | "title_asc" => Self::Az,
            "za" | "title_desc" => Self::Za,
            "most_liked" => Self::MostLiked,
            _ => Self::Newest,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Newest => "newest",
            Self::Oldest => "oldest",
            Self::RecentlyAdded => "recently_added",
            Self::Az => "az",
            Self::Za => "za",
            Self::MostLiked => "most_liked",
        }
    }
}

/// Extensible filter parameters parsed from URL query parameters.
#[derive(Debug, Clone, Default)]
pub struct GameFilterQuery {
    pub q: Option<String>,
    pub platforms: Vec<String>,
    pub categories: Vec<String>,
    pub companies: Vec<String>,
    pub age_rating: Option<String>,
    pub modes: Vec<String>,
    pub year: Option<i32>,
    pub release_from: Option<NaiveDate>,
    pub release_to: Option<NaiveDate>,
    pub featured: Option<bool>,
    pub sort: SortOption,
    pub page: i64,
    pub per_page: i64,
}

impl GameFilterQuery {
    pub fn from_raw_pairs(pairs: &[(String, String)], default_per_page: i64) -> Self {
        let mut filter = Self {
            page: 1,
            per_page: default_per_page.clamp(1, 60),
            ..Default::default()
        };

        for (k, v) in pairs {
            let val = v.trim();
            if val.is_empty() {
                continue;
            }
            match k.as_str() {
                "q" => {
                    let sanitized: String = val.chars().take(100).collect();
                    if !sanitized.is_empty() {
                        filter.q = Some(sanitized);
                    }
                }
                "platform" => push_csv_codes(&mut filter.platforms, val),
                "category" => push_csv_codes(&mut filter.categories, val),
                "company" => push_csv_codes(&mut filter.companies, val),
                "age_rating" => {
                    if let Some(code) = normalize_code(val) {
                        filter.age_rating = Some(code);
                    }
                }
                "mode" => push_csv_codes(&mut filter.modes, val),
                "year" => {
                    if let Ok(y) = val.parse::<i32>() {
                        if (1990..=2100).contains(&y) {
                            filter.year = Some(y);
                        }
                    }
                }
                "release_from" => {
                    if let Ok(d) = NaiveDate::parse_from_str(val, "%Y-%m-%d") {
                        filter.release_from = Some(d);
                    }
                }
                "release_to" => {
                    if let Ok(d) = NaiveDate::parse_from_str(val, "%Y-%m-%d") {
                        filter.release_to = Some(d);
                    }
                }
                "featured" => {
                    if matches!(val, "1" | "true" | "on") {
                        filter.featured = Some(true);
                    }
                }
                "sort" => filter.sort = SortOption::from_str(val),
                "page" => {
                    if let Ok(p) = val.parse::<i64>() {
                        filter.page = p.max(1);
                    }
                }
                "per_page" => {
                    if let Ok(pp) = val.parse::<i64>() {
                        filter.per_page = pp.clamp(1, 60);
                    }
                }
                _ => {}
            }
        }

        filter
    }

    pub fn to_query_string_without_page(&self) -> String {
        let mut parts: Vec<String> = Vec::new();
        if let Some(q) = &self.q {
            parts.push(format!("q={}", urlencoding_simple(q)));
        }
        if !self.platforms.is_empty() {
            parts.push(format!("platform={}", self.platforms.join(",")));
        }
        if !self.categories.is_empty() {
            parts.push(format!("category={}", self.categories.join(",")));
        }
        if let Some(ar) = &self.age_rating {
            parts.push(format!("age_rating={}", ar));
        }
        if !self.modes.is_empty() {
            parts.push(format!("mode={}", self.modes.join(",")));
        }
        if let Some(y) = self.year {
            parts.push(format!("year={y}"));
        }
        if let Some(rf) = &self.release_from {
            parts.push(format!("release_from={rf}"));
        }
        if let Some(rt) = &self.release_to {
            parts.push(format!("release_to={rt}"));
        }
        if self.featured == Some(true) {
            parts.push("featured=1".to_string());
        }
        if self.sort != SortOption::Newest {
            parts.push(format!("sort={}", self.sort.as_str()));
        }
        parts.join("&")
    }
}

fn push_csv_codes(target: &mut Vec<String>, val: &str) {
    for part in val.split(',') {
        if let Some(code) = normalize_code(part) {
            if !target.contains(&code) {
                target.push(code);
            }
        }
    }
}

fn normalize_code(s: &str) -> Option<String> {
    let trimmed = s.trim().to_ascii_lowercase();
    if !trimmed.is_empty()
        && trimmed.len() <= 64
        && trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        Some(trimmed)
    } else {
        None
    }
}

fn urlencoding_simple(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

/// Appends parameterized WHERE conditions to a PostgreSQL `QueryBuilder` for published games.
/// When `store_id` is `Some(sid)`, restricts to games enabled in `store_games` for that store
/// and filters platforms against `sg.has_ps4` / `sg.has_ps5`.
pub fn apply_published_filters<'a>(
    qb: &mut QueryBuilder<'a, Postgres>,
    filter: &'a GameFilterQuery,
    store_id: Option<i64>,
) {
    qb.push(" WHERE g.status = 'published'");

    if let Some(sid) = store_id {
        qb.push(" AND sg.store_id = ");
        qb.push_bind(sid);
        qb.push(" AND sg.is_available = TRUE");
    }

    if let Some(q) = &filter.q {
        let pattern = format!("%{}%", q.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_"));
        qb.push(" AND (g.slug ILIKE ");
        qb.push_bind(pattern.clone());
        qb.push(" ESCAPE '\\' OR EXISTS (SELECT 1 FROM game_translations gt_s WHERE gt_s.game_id = g.id AND (gt_s.title ILIKE ");
        qb.push_bind(pattern.clone());
        qb.push(" ESCAPE '\\' OR gt_s.description ILIKE ");
        qb.push_bind(pattern);
        qb.push(" ESCAPE '\\')))");
    }

    if !filter.platforms.is_empty() {
        qb.push(" AND EXISTS (SELECT 1 FROM game_platforms gp JOIN platforms p ON p.id = gp.platform_id WHERE gp.game_id = g.id AND p.code IN (");
        let mut sep = qb.separated(", ");
        for p in &filter.platforms {
            sep.push_bind(p.as_str());
        }
        qb.push(")");
        if store_id.is_some() {
            qb.push(" AND ((p.code = 'ps4' AND sg.has_ps4 = TRUE) OR (p.code = 'ps5' AND sg.has_ps5 = TRUE) OR (p.code NOT IN ('ps4', 'ps5')))");
        }
        qb.push(")");
    }

    if !filter.categories.is_empty() {
        qb.push(" AND EXISTS (SELECT 1 FROM game_categories gc JOIN categories c ON c.id = gc.category_id WHERE gc.game_id = g.id AND c.is_active = TRUE AND c.slug IN (");
        let mut sep = qb.separated(", ");
        for c in &filter.categories {
            sep.push_bind(c.as_str());
        }
        qb.push("))");
    }

    if !filter.companies.is_empty() {
        qb.push(" AND EXISTS (SELECT 1 FROM companies comp WHERE comp.id = g.company_id AND comp.is_active = TRUE AND comp.slug IN (");
        let mut sep = qb.separated(", ");
        for comp in &filter.companies {
            sep.push_bind(comp.as_str());
        }
        qb.push("))");
    }

    if let Some(ar) = &filter.age_rating {
        if let Ok(min_age) = ar.parse::<i32>() {
            qb.push(" AND EXISTS (SELECT 1 FROM age_ratings ar WHERE ar.id = g.age_rating_id AND (ar.minimum_age = ");
            qb.push_bind(min_age);
            qb.push(" OR ar.code = ");
            qb.push_bind(format!("pegi-{min_age}"));
            qb.push("))");
        } else {
            qb.push(" AND EXISTS (SELECT 1 FROM age_ratings ar WHERE ar.id = g.age_rating_id AND ar.code = ");
            qb.push_bind(ar.as_str());
            qb.push(")");
        }
    }

    if !filter.modes.is_empty() {
        qb.push(" AND EXISTS (SELECT 1 FROM game_game_modes ggm JOIN game_modes gm ON gm.id = ggm.game_mode_id WHERE ggm.game_id = g.id AND gm.is_active = TRUE AND gm.code IN (");
        let mut sep = qb.separated(", ");
        for m in &filter.modes {
            sep.push_bind(m.as_str());
        }
        qb.push("))");
    }

    if let Some(year) = filter.year {
        qb.push(" AND EXTRACT(YEAR FROM g.release_date)::INTEGER = ");
        qb.push_bind(year);
    }

    if let Some(from) = filter.release_from {
        qb.push(" AND g.release_date >= ");
        qb.push_bind(from);
    }

    if let Some(to) = filter.release_to {
        qb.push(" AND g.release_date <= ");
        qb.push_bind(to);
    }

    if filter.featured == Some(true) {
        qb.push(" AND g.is_featured = TRUE");
    }
}

pub fn apply_sort_clause(qb: &mut QueryBuilder<'_, Postgres>, sort: SortOption) {
    match sort {
        SortOption::Newest => {
            qb.push(" ORDER BY g.release_date DESC NULLS LAST, g.id DESC");
        }
        SortOption::Oldest => {
            qb.push(" ORDER BY g.release_date ASC NULLS LAST, g.id ASC");
        }
        SortOption::RecentlyAdded => {
            qb.push(" ORDER BY g.created_at DESC, g.id DESC");
        }
        SortOption::Az => {
            qb.push(" ORDER BY LOWER(display_title) ASC, g.id ASC");
        }
        SortOption::Za => {
            qb.push(" ORDER BY LOWER(display_title) DESC, g.id DESC");
        }
        SortOption::MostLiked => {
            qb.push(" ORDER BY like_count DESC, g.id DESC");
        }
    }
}
