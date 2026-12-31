"use client";

import { MessageSquare, Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import type { BlogComment } from "@/lib/blog-types";
import { formatJalaliDate, formatNumber } from "@/lib/format";

interface ArticleCommentsProps {
  slug: string;
  initialComments: BlogComment[];
}

export function ArticleComments({ slug, initialComments }: ArticleCommentsProps) {
  const [comments] = useState<BlogComment[]>(initialComments);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) {
      setError("متن نظر را وارد کنید.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/blog/api/articles/${encodeURIComponent(slug)}/comments/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          author_name: name.trim() || "کاربر گیم‌رک",
          body: body.trim(),
          content: body.trim(),
        }),
      });
      if (!res.ok) {
        setError("برای ثبت نظر لطفاً وارد شوید یا لحظاتی دیگر دوباره تلاش کنید.");
      } else {
        setNotice("نظر شما ثبت شد و پس از تأیید تحریریه نمایش داده می‌شود.");
        setName("");
        setBody("");
      }
    } catch {
      setError("ارتباط با سرور وبلاگ برقرار نشد.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="flex flex-col gap-5 pt-8 border-t border-outline-variant">
      <h2 className="text-lg font-extrabold text-on-surface flex items-center gap-2">
        <MessageSquare className="h-5 w-5 text-accent" />
        دیدگاه کاربران ({formatNumber(comments.length)})
      </h2>

      <form
        onSubmit={handleSubmit}
        className="rounded-md bg-surface-low border border-outline-variant p-5 flex flex-col gap-4"
      >
        <Input
          label="نام شما (اختیاری)"
          htmlFor="comment-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="مثلاً: علی رضایی"
        />
        <Textarea
          label="دیدگاه شما"
          htmlFor="comment-body"
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="نظر یا تجربه خود درباره این مقاله را بنویسید..."
        />
        {error ? <p className="text-xs text-error">{error}</p> : null}
        {notice ? <p className="text-xs text-success">{notice}</p> : null}
        <div className="flex justify-end">
          <Button type="submit" loading={submitting}>
            <Send className="h-4 w-4" />
            ارسال دیدگاه
          </Button>
        </div>
      </form>

      {comments.length === 0 ? (
        <p className="text-xs text-on-surface-variant">
          هنوز دیدگاهی ثبت نشده است. اولین نفر باشید!
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {comments.map((c) => (
            <article
              key={c.id}
              className="rounded-md bg-surface-low border border-outline-variant p-4 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-on-surface">
                  {c.author_name || "کاربر گیم‌رک"}
                </span>
                <span className="text-outline">
                  {c.created_at ? formatJalaliDate(c.created_at) : ""}
                </span>
              </div>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                {c.body || c.content || ""}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
