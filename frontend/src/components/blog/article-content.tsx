import type { BlogContentBlock } from "@/lib/blog-types";
import { blogMediaUrl } from "@/lib/blog-api";

interface ArticleContentProps {
  content?: string | null;
  blocks?: BlogContentBlock[] | null;
}

function extractMarkdownHeadings(
  raw: string,
): { id: string; text: string; level: number }[] {
  const headings: { id: string; text: string; level: number }[] = [];
  let idx = 0;
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith("### ")) {
      headings.push({ id: `md-${idx++}`, text: trimmed.slice(4).trim(), level: 3 });
    } else if (trimmed.startsWith("## ")) {
      headings.push({ id: `md-${idx++}`, text: trimmed.slice(3).trim(), level: 2 });
    }
  }
  return headings;
}

function renderMarkdownIfNeeded(raw: string): string {
  // Django ContentNormalizationMixin normalizes stored HTML into Markdown via markdownify
  const hasHtmlBlocks = /<(p|h[1-6]|ul|ol|div|blockquote|table)\b/i.test(raw);
  if (hasHtmlBlocks) return raw;

  const lines = raw.split(/\r?\n/);
  const out: string[] = [];
  let inList = false;
  let tableRows: string[][] = [];
  let headingIdx = 0;

  const escapeHtml = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const inline = (s: string) =>
    escapeHtml(s)
      .replace(
        /!\[([^\]]*)\]\(((?:https?:\/\/|\/)[^)\s]+)\)/g,
        '<img src="$2" alt="$1" loading="lazy" />',
      )
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(
        /\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s]+)\)/g,
        '<a href="$2">$1</a>',
      );

  const flushList = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  };

  const flushTable = () => {
    if (tableRows.length === 0) return;
    const [head, ...body] = tableRows;
    const thead = `<thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead>`;
    const tbody = body.length
      ? `<tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody>`
      : "";
    out.push(`<div class="overflow-x-auto"><table>${thead}${tbody}</table></div>`);
    tableRows = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushList();
      flushTable();
      continue;
    }

    // Markdown table row
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      flushList();
      const cells = trimmed
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim());
      if (cells.every((c) => /^:?-+:?$/.test(c))) {
        continue; // separator row
      }
      tableRows.push(cells);
      continue;
    }
    flushTable();

    // Standalone image line
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(((?:https?:\/\/|\/)[^)\s]+)\)$/);
    if (imgMatch) {
      flushList();
      const alt = escapeHtml(imgMatch[1]);
      const src = escapeHtml(imgMatch[2]);
      out.push(
        `<figure><img src="${src}" alt="${alt}" loading="lazy" />${
          alt ? `<figcaption>${alt}</figcaption>` : ""
        }</figure>`,
      );
      continue;
    }

    if (trimmed.startsWith("### ")) {
      flushList();
      out.push(`<h3 id="md-${headingIdx++}">${inline(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith("## ")) {
      flushList();
      out.push(`<h2 id="md-${headingIdx++}">${inline(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith("# ")) {
      flushList();
      out.push(`<h2>${inline(trimmed.slice(2))}</h2>`);
    } else if (/^[-*]\s+/.test(trimmed)) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inline(trimmed.replace(/^[-*]\s+/, ""))}</li>`);
    } else if (trimmed.startsWith("> ")) {
      flushList();
      out.push(`<blockquote>${inline(trimmed.slice(2))}</blockquote>`);
    } else {
      flushList();
      out.push(`<p>${inline(trimmed)}</p>`);
    }
  }
  flushList();
  flushTable();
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
  const blockHeadings = extractHeadings(visibleBlocks);
  const mdHeadings =
    visibleBlocks.length === 0 && content ? extractMarkdownHeadings(content) : [];
  const headings = blockHeadings.length > 0 ? blockHeadings : mdHeadings;

  return (
    <div className="flex flex-col gap-6">
      {headings.length >= 2 ? (
        <details
          open
          className="group rounded-xl bg-surface-container/40 border border-outline-variant p-4 md:p-5"
        >
          <summary className="flex items-center justify-between gap-2 cursor-pointer list-none select-none">
            <span className="flex items-center gap-2.5">
              <span className="h-7 w-7 rounded-lg bg-accent/15 border border-accent/30 flex items-center justify-center text-accent text-xs font-extrabold">
                ≡
              </span>
              <span className="text-sm font-extrabold text-on-surface">
                فهرست مطالب
              </span>
            </span>
            <span className="text-xs text-accent transition-transform group-open:rotate-180">
              ⌄
            </span>
          </summary>
          <ol className="mt-3.5 pt-3.5 border-t border-outline-variant flex flex-col gap-2 text-xs md:text-[13px]">
            {headings.map((h, i) => (
              <li key={h.id} className={h.level === 3 ? "pr-5" : ""}>
                <a
                  href={`#${h.id}`}
                  className="inline-flex items-center gap-2 text-on-surface-variant hover:text-accent hover:underline underline-offset-4 transition-colors"
                >
                  <span className="font-bold text-accent/85">
                    {new Intl.NumberFormat("fa-IR").format(i + 1)}.
                  </span>
                  <span>{h.text}</span>
                </a>
              </li>
            ))}
          </ol>
        </details>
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
          className="text-[15px] md:text-[16px] leading-[2.05] text-on-surface/90 space-y-5 [&_h2]:border-r-[3px] [&_h2]:border-accent [&_h2]:pr-3.5 [&_h2]:text-xl [&_h2]:md:text-[23px] [&_h2]:font-extrabold [&_h2]:text-on-surface [&_h2]:pt-1 [&_h2]:scroll-mt-24 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:text-on-surface [&_h3]:pt-2 [&_h3]:scroll-mt-24 [&_a]:text-accent [&_a]:underline [&_a]:decoration-accent/40 [&_a]:underline-offset-4 [&_figure]:my-4 [&_img]:w-full [&_img]:max-h-[560px] [&_img]:object-cover [&_img]:rounded-xl [&_img]:border [&_img]:border-outline-variant [&_figcaption]:mt-2 [&_figcaption]:text-center [&_figcaption]:text-xs [&_figcaption]:text-on-surface-variant [&_blockquote]:rounded-xl [&_blockquote]:border [&_blockquote]:border-outline-variant [&_blockquote]:border-r-[3px] [&_blockquote]:border-r-accent [&_blockquote]:bg-surface-container/60 [&_blockquote]:px-5 [&_blockquote]:py-4 [&_ul]:list-disc [&_ul]:pr-6 [&_ul]:space-y-2 [&_ol]:list-decimal [&_ol]:pr-6 [&_table]:w-full [&_table]:text-right [&_table]:text-xs [&_table]:rounded-xl [&_table]:overflow-hidden [&_table]:border [&_table]:border-outline-variant [&_table]:bg-surface-lowest [&_thead]:bg-surface-container [&_th]:py-3 [&_th]:px-4 [&_th]:font-extrabold [&_th]:text-on-surface [&_th]:border-b [&_th]:border-outline-variant [&_td]:py-3 [&_td]:px-4 [&_td]:text-on-surface-variant [&_td]:border-b [&_td]:border-outline-variant/60"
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
