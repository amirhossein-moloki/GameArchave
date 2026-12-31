import type { BlogContentBlock } from "@/lib/blog-types";
import { blogMediaUrl } from "@/lib/blog-api";

interface ArticleContentProps {
  content?: string | null;
  blocks?: BlogContentBlock[] | null;
}

function renderMarkdownIfNeeded(raw: string): string {
  // Django ContentNormalizationMixin normalizes stored HTML into Markdown via markdownify
  const hasHtmlBlocks = /<(p|h[1-6]|ul|ol|div|blockquote)\b/i.test(raw);
  if (hasHtmlBlocks) return raw;

  const lines = raw.split(/\r?\n/);
  const out: string[] = [];
  let inList = false;

  const inline = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      continue;
    }
    if (trimmed.startsWith("### ")) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(`<h3>${inline(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith("## ")) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(`<h2>${inline(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith("# ")) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(`<h2>${inline(trimmed.slice(2))}</h2>`);
    } else if (/^[-*]\s+/.test(trimmed)) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inline(trimmed.replace(/^[-*]\s+/, ""))}</li>`);
    } else if (trimmed.startsWith("> ")) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(`<blockquote>${inline(trimmed.slice(2))}</blockquote>`);
    } else {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(`<p>${inline(trimmed)}</p>`);
    }
  }
  if (inList) out.push("</ul>");
  return out.join("\n");
}

function sanitizeBasicHtml(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/\son\w+="[^"]*"/gi, "")
    .replace(/\son\w+='[^']*'/gi, "")
    .replace(/javascript:/gi, "");
}

function extractHeadings(blocks: BlogContentBlock[]): { id: string; text: string; level: number }[] {
  const headings: { id: string; text: string; level: number }[] = [];
  blocks.forEach((b, idx) => {
    if (b.type === "heading" && b.data) {
      const text = String(b.data.text ?? "").trim();
      const level = Number(b.data.level ?? 2);
      if (text && level >= 2 && level <= 3) {
        headings.push({ id: `sec-${idx}`, text, level });
      }
    }
  });
  return headings;
}

export function ArticleContent({ content, blocks }: ArticleContentProps) {
  const visibleBlocks = (blocks ?? []).filter(
    (b) => !(b.meta && b.meta.hidden === true) && !(b.meta && b.meta.deleted === true),
  );
  const headings = extractHeadings(visibleBlocks);

  return (
    <div className="flex flex-col gap-6">
      {headings.length >= 2 ? (
        <nav
          aria-label="فهرست مطالب"
          className="rounded-md bg-surface-low border border-outline-variant p-4 sm:p-5"
        >
          <p className="text-xs font-extrabold text-accent mb-2.5">فهرست مطالب</p>
          <ul className="flex flex-col gap-1.5 text-xs">
            {headings.map((h) => (
              <li key={h.id} className={h.level === 3 ? "pr-4" : ""}>
                <a
                  href={`#${h.id}`}
                  className="text-on-surface-variant hover:text-on-surface transition-colors"
                >
                  • {h.text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {visibleBlocks.length > 0 ? (
        <div className="flex flex-col gap-5 text-[15px] leading-[1.95] text-on-surface/90">
          {visibleBlocks.map((block, idx) => {
            const data = block.data ?? {};
            switch (block.type) {
              case "heading": {
                const level = Number(data.level ?? 2);
                const text = String(data.text ?? "");
                if (level === 3) {
                  return (
                    <h3
                      key={block.id ?? idx}
                      id={`sec-${idx}`}
                      className="text-lg sm:text-xl font-extrabold text-on-surface pt-3 scroll-mt-24"
                    >
                      {text}
                    </h3>
                  );
                }
                return (
                  <h2
                    key={block.id ?? idx}
                    id={`sec-${idx}`}
                    className="text-xl sm:text-2xl font-extrabold text-on-surface pt-4 border-b border-outline-variant/60 pb-2 scroll-mt-24"
                  >
                    {text}
                  </h2>
                );
              }
              case "paragraph": {
                const html = String(data.text ?? data.html ?? "");
                return (
                  <div
                    key={block.id ?? idx}
                    className="[&_a]:text-accent [&_a]:underline [&_strong]:text-on-surface"
                    dangerouslySetInnerHTML={{ __html: sanitizeBasicHtml(html) }}
                  />
                );
              }
              case "quote":
                return (
                  <blockquote
                    key={block.id ?? idx}
                    className="border-r-4 border-accent bg-surface-low rounded-l-md px-5 py-4 text-sm text-on-surface italic"
                  >
                    <p>{String(data.text ?? "")}</p>
                    {data.caption ? (
                      <footer className="mt-2 text-xs text-on-surface-variant not-italic">
                        — {String(data.caption)}
                      </footer>
                    ) : null}
                  </blockquote>
                );
              case "image": {
                const src = blogMediaUrl(
                  (data.url ?? data.src ?? data.image) as string | null | undefined,
                );
                if (!src) return null;
                return (
                  <figure key={block.id ?? idx} className="my-2">
                    <img
                      src={src}
                      alt={String(data.alt ?? data.caption ?? "")}
                      loading="lazy"
                      className="w-full rounded-md border border-outline-variant bg-surface-lowest"
                    />
                    {data.caption ? (
                      <figcaption className="mt-2 text-center text-xs text-on-surface-variant">
                        {String(data.caption)}
                      </figcaption>
                    ) : null}
                  </figure>
                );
              }
              case "list": {
                const items = Array.isArray(data.items) ? data.items : [];
                const ordered = data.style === "ordered";
                const Tag = ordered ? "ol" : "ul";
                return (
                  <Tag
                    key={block.id ?? idx}
                    className={`pr-6 flex flex-col gap-2 ${ordered ? "list-decimal" : "list-disc"}`}
                  >
                    {items.map((item, i) => (
                      <li key={i}>{String(item)}</li>
                    ))}
                  </Tag>
                );
              }
              case "code":
                return (
                  <pre
                    key={block.id ?? idx}
                    dir="ltr"
                    className="overflow-x-auto rounded-md bg-surface-lowest border border-outline-variant p-4 text-xs font-mono text-on-surface"
                  >
                    <code>{String(data.code ?? data.text ?? "")}</code>
                  </pre>
                );
              case "divider":
                return <hr key={block.id ?? idx} className="border-outline-variant my-2" />;
              default:
                return null;
            }
          })}
        </div>
      ) : content ? (
        <div
          className="text-[15px] leading-[1.95] text-on-surface/90 space-y-4 [&_h2]:text-2xl [&_h2]:font-extrabold [&_h2]:text-on-surface [&_h2]:pt-4 [&_h3]:text-xl [&_h3]:font-bold [&_h3]:text-on-surface [&_h3]:pt-3 [&_a]:text-accent [&_a]:underline [&_img]:rounded-md [&_img]:border [&_img]:border-outline-variant [&_img]:my-4 [&_blockquote]:border-r-4 [&_blockquote]:border-accent [&_blockquote]:bg-surface-low [&_blockquote]:px-4 [&_blockquote]:py-3 [&_blockquote]:rounded-l [&_ul]:list-disc [&_ul]:pr-6 [&_ol]:list-decimal [&_ol]:pr-6"
          dangerouslySetInnerHTML={{
            __html: sanitizeBasicHtml(renderMarkdownIfNeeded(content)),
          }}
        />
      ) : (
        <p className="text-sm text-on-surface-variant">
          متن کامل این مقاله هنوز منتشر نشده است.
        </p>
      )}
    </div>
  );
}
