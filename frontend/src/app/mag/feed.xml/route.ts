import { fetchBlogArticles } from "@/lib/blog-api";

export const dynamic = "force-dynamic";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://gamerack.ir").replace(
  /\/+$/,
  "",
);

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  const data = await fetchBlogArticles({ page_size: 50 });

  const itemsXml = data.results
    .map((article) => {
      const link = `${SITE_URL}/mag/${encodeURIComponent(article.slug)}`;
      const pubDate = article.published_at_iso
        ? new Date(article.published_at_iso).toUTCString()
        : new Date().toUTCString();
      const desc = escapeXml(
        article.excerpt || article.short_description || article.title,
      );
      return [
        "    <item>",
        `      <title>${escapeXml(article.title)}</title>`,
        `      <link>${link}</link>`,
        `      <guid isPermaLink="true">${link}</guid>`,
        `      <description>${desc}</description>`,
        `      <pubDate>${pubDate}</pubDate>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>مجله گیم‌رک</title>
    <link>${SITE_URL}/mag</link>
    <description>آخرین اخبار، بررسی‌های تخصصی و راهنمای بازی‌های PlayStation در مجله گیم‌رک.</description>
    <language>fa</language>
    <atom:link href="${SITE_URL}/mag/feed.xml" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
