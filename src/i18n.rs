/// Supported UI languages.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Lang {
    Fa,
    En,
}

impl Lang {
    pub fn from_code(code: &str) -> Option<Self> {
        match code.to_lowercase().as_str() {
            "fa" => Some(Self::Fa),
            "en" => Some(Self::En),
            _ => None,
        }
    }

    pub fn code(self) -> &'static str {
        match self {
            Self::Fa => "fa",
            Self::En => "en",
        }
    }

    pub fn dir(self) -> &'static str {
        match self {
            Self::Fa => "rtl",
            Self::En => "ltr",
        }
    }

    pub fn other(self) -> Self {
        match self {
            Self::Fa => Self::En,
            Self::En => Self::Fa,
        }
    }

    pub fn other_label(self) -> &'static str {
        match self {
            Self::Fa => "English",
            Self::En => "فارسی",
        }
    }
}

/// Server-side UI translation lookup.
pub fn t(lang: Lang, key: &str) -> &'static str {
    match (lang, key) {
        // Navigation
        (Lang::Fa, "nav_home") => "خانه",
        (Lang::En, "nav_home") => "Home",
        (Lang::Fa, "nav_games") => "بازی‌ها",
        (Lang::En, "nav_games") => "Games",
        (Lang::Fa, "nav_categories") => "دسته‌بندی‌ها",
        (Lang::En, "nav_categories") => "Categories",
        (Lang::Fa, "nav_favorites") => "علاقه‌مندی‌ها",
        (Lang::En, "nav_favorites") => "Favorites",
        (Lang::Fa, "nav_admin") => "پنل مدیریت",
        (Lang::En, "nav_admin") => "Admin Panel",

        // Home & Catalog
        (Lang::Fa, "featured_games") => "بازی‌های ویژه",
        (Lang::En, "featured_games") => "Featured Games",
        (Lang::Fa, "most_liked_games") => "محبوب‌ترین بازی‌ها",
        (Lang::En, "most_liked_games") => "Most Liked Games",
        (Lang::Fa, "browse_all") => "مشاهده همه بازی‌ها",
        (Lang::En, "browse_all") => "Browse All Games",
        (Lang::Fa, "search_placeholder") => "جستجوی عنوان یا توضیحات بازی...",
        (Lang::En, "search_placeholder") => "Search game title or description...",
        (Lang::Fa, "search_btn") => "جستجو",
        (Lang::En, "search_btn") => "Search",
        (Lang::Fa, "filters") => "فیلترها",
        (Lang::En, "filters") => "Filters",
        (Lang::Fa, "apply_filters") => "اعمال فیلتر",
        (Lang::En, "apply_filters") => "Apply Filters",
        (Lang::Fa, "reset_filters") => "پاک کردن فیلترها",
        (Lang::En, "reset_filters") => "Reset Filters",
        (Lang::Fa, "platform") => "پلتفرم",
        (Lang::En, "platform") => "Platform",
        (Lang::Fa, "categories") => "دسته‌بندی‌ها",
        (Lang::En, "categories") => "Categories",
        (Lang::Fa, "age_rating") => "رده‌بندی سنی",
        (Lang::En, "age_rating") => "Age Rating",
        (Lang::Fa, "game_modes") => "حالت‌های بازی",
        (Lang::En, "game_modes") => "Game Modes",
        (Lang::Fa, "release_year") => "سال انتشار",
        (Lang::En, "release_year") => "Release Year",
        (Lang::Fa, "featured_only") => "فقط بازی‌های ویژه",
        (Lang::En, "featured_only") => "Featured Only",
        (Lang::Fa, "sort_by") => "مرتب‌سازی",
        (Lang::En, "sort_by") => "Sort By",
        (Lang::Fa, "sort_newest") => "جدیدترین انتشار",
        (Lang::En, "sort_newest") => "Newest Releases",
        (Lang::Fa, "sort_oldest") => "قدیمی‌ترین انتشار",
        (Lang::En, "sort_oldest") => "Oldest Releases",
        (Lang::Fa, "sort_recent") => "تازه‌ترین‌ها در سایت",
        (Lang::En, "sort_recent") => "Recently Added",
        (Lang::Fa, "sort_az") => "الفبا (A–Z)",
        (Lang::En, "sort_az") => "Alphabetical (A–Z)",
        (Lang::Fa, "sort_za") => "الفبا (Z–A)",
        (Lang::En, "sort_za") => "Alphabetical (Z–A)",
        (Lang::Fa, "sort_most_liked") => "بیشترین لایک",
        (Lang::En, "sort_most_liked") => "Most Liked",
        (Lang::Fa, "results_count") => "نتیجه یافت شد",
        (Lang::En, "results_count") => "results found",
        (Lang::Fa, "no_games") => "هیچ بازی با این مشخصات یافت نشد.",
        (Lang::En, "no_games") => "No games found matching your criteria.",
        (Lang::Fa, "no_favorites") => "هنوز هیچ بازی را لایک نکرده‌اید.",
        (Lang::En, "no_favorites") => "You haven't liked any games yet.",

        // Game Detail
        (Lang::Fa, "release_date") => "تاریخ انتشار",
        (Lang::En, "release_date") => "Release Date",
        (Lang::Fa, "like") => "لایک",
        (Lang::En, "like") => "Like",
        (Lang::Fa, "liked") => "لایک شده",
        (Lang::En, "liked") => "Liked",
        (Lang::Fa, "image_gallery") => "گالری تصاویر",
        (Lang::En, "image_gallery") => "Image Gallery",
        (Lang::Fa, "video_gallery") => "گالری ویدیوها",
        (Lang::En, "video_gallery") => "Video Gallery",
        (Lang::Fa, "related_games") => "بازی‌های مرتبط",
        (Lang::En, "related_games") => "Related Games",
        (Lang::Fa, "prev") => "قبلی",
        (Lang::En, "prev") => "Previous",
        (Lang::Fa, "next") => "بعدی",
        (Lang::En, "next") => "Next",
        (Lang::Fa, "all") => "همه",
        (Lang::En, "all") => "All",

        _ => "",
    }
}
