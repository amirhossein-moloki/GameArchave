"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, CheckCircle2, Save, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { apiFetch, translateApiError } from "@/lib/api";
import { mediaUrl } from "@/lib/format";
import type { GameDetail, PublicTaxonomies } from "@/lib/types";

interface GameEditorProps {
  gameId?: number;
}

export function GameEditor({ gameId }: GameEditorProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isEdit = Boolean(gameId);

  const [slug, setSlug] = useState("");
  const [titleFa, setTitleFa] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [descFa, setDescFa] = useState("");
  const [descEn, setDescEn] = useState("");
  const [ps4Cover, setPs4Cover] = useState("");
  const [ps5Cover, setPs5Cover] = useState("");
  const [releaseDate, setReleaseDate] = useState("");
  const [status, setStatus] = useState("published");
  const [isFeatured, setIsFeatured] = useState(false);
  const [companyId, setCompanyId] = useState<string>("");
  const [ageRatingId, setAgeRatingId] = useState<string>("");
  const [platformIds, setPlatformIds] = useState<number[]>([]);
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [modeIds, setModeIds] = useState<number[]>([]);
  const [mediaUrlInput, setMediaUrlInput] = useState("");
  const [mediaTitle, setMediaTitle] = useState("");
  const [mediaType, setMediaType] = useState<"image" | "video">("image");
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: taxonomies } = useQuery({
    queryKey: ["public-taxonomies"],
    queryFn: () => apiFetch<PublicTaxonomies>("/api/taxonomies", { csrf: "none" }),
  });

  const { data: detail, isLoading } = useQuery({
    queryKey: ["admin-game", gameId],
    enabled: isEdit,
    queryFn: () => apiFetch<GameDetail>(`/api/admin/games/${gameId}`, { csrf: "none" }),
  });

  useEffect(() => {
    if (!detail) return;
    setSlug(detail.summary.slug);
    setTitleFa(detail.title_fa);
    setTitleEn(detail.title_en);
    setDescFa(detail.description_fa);
    setDescEn(detail.description_en);
    setPs4Cover(detail.summary.ps4_cover_path ?? "");
    setPs5Cover(detail.summary.ps5_cover_path ?? "");
    setReleaseDate(detail.summary.release_date ?? "");
    setStatus(detail.summary.status);
    setIsFeatured(detail.summary.is_featured);
    setCompanyId(detail.summary.company_id ? String(detail.summary.company_id) : "");
    setAgeRatingId(detail.age_rating_id ? String(detail.age_rating_id) : "");
    setPlatformIds(detail.summary.platforms.map((p) => p.id));
    setCategoryIds(detail.categories.map((c) => c.id));
    setModeIds(detail.game_modes.map((m) => m.id));
  }, [detail]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        slug: slug.trim() || undefined,
        title_fa: titleFa.trim(),
        title_en: titleEn.trim(),
        description_fa: descFa.trim(),
        description_en: descEn.trim(),
        ps4_cover_path: ps4Cover.trim() || null,
        ps5_cover_path: ps5Cover.trim() || null,
        release_date: releaseDate.trim() || null,
        status,
        is_featured: isFeatured,
        company_id: companyId ? Number(companyId) : null,
        age_rating_id: ageRatingId ? Number(ageRatingId) : null,
        platform_ids: platformIds,
        category_ids: categoryIds,
        game_mode_ids: modeIds,
      };
      if (isEdit) {
        return apiFetch(`/api/admin/games/${gameId}`, {
          method: "PUT",
          body: payload,
          csrf: "admin",
        });
      }
      return apiFetch<{ id: number }>("/api/admin/games", {
        method: "POST",
        body: payload,
        csrf: "admin",
      });
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      setNotice("اطلاعات بازی با موفقیت ذخیره شد.");
      void queryClient.invalidateQueries({ queryKey: ["admin-games"] });
      if (!isEdit && res && typeof res === "object" && "id" in res) {
        router.replace(`/admin/games/${(res as { id: number }).id}`);
      } else {
        void queryClient.invalidateQueries({ queryKey: ["admin-game", gameId] });
      }
    },
    onError: (err) => {
      setNotice(null);
      setErrorMsg(translateApiError(err));
    },
  });

  const addMediaUrlMutation = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.append("media_type", mediaType);
      form.append("external_url", mediaUrlInput.trim());
      form.append("title", mediaTitle.trim());
      return apiFetch(`/api/admin/games/${gameId}/media`, {
        method: "POST",
        body: form,
        csrf: "admin",
      });
    },
    onSuccess: () => {
      setMediaUrlInput("");
      setMediaTitle("");
      void queryClient.invalidateQueries({ queryKey: ["admin-game", gameId] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const uploadMediaFileMutation = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("media_type", "image");
      form.append("title", mediaTitle.trim() || file.name);
      form.append("file", file);
      return apiFetch(`/api/admin/games/${gameId}/media`, {
        method: "POST",
        body: form,
        csrf: "admin",
      });
    },
    onSuccess: () => {
      setMediaTitle("");
      void queryClient.invalidateQueries({ queryKey: ["admin-game", gameId] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const deleteMediaMutation = useMutation({
    mutationFn: (mediaId: number) =>
      apiFetch(`/api/admin/media/${mediaId}`, { method: "DELETE", csrf: "admin" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-game", gameId] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const reorderMediaMutation = useMutation({
    mutationFn: (orderedIds: number[]) =>
      apiFetch(`/api/admin/games/${gameId}/media/reorder`, {
        method: "PATCH",
        body: { ordered_ids: orderedIds },
        csrf: "admin",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-game", gameId] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  function moveMedia(index: number, delta: -1 | 1) {
    if (!detail) return;
    const all = [...detail.images, ...detail.videos];
    const target = index + delta;
    if (target < 0 || target >= all.length) return;
    const next = [...all];
    [next[index], next[target]] = [next[target], next[index]];
    reorderMediaMutation.mutate(next.map((m) => m.id));
  }

  function toggleId(list: number[], id: number, setter: (v: number[]) => void) {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  if (isEdit && isLoading) {
    return <div className="h-96 rounded-md bg-surface-low animate-pulse" />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <Link
            href="/admin/games"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-on-surface mb-2"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            بازگشت به آرشیو بازی‌ها
          </Link>
          <h1 className="font-display text-3xl text-on-surface">
            {isEdit ? "ویرایش بازی و گالری مدیا" : "افزودن بازی جدید"}
          </h1>
        </div>
        <Button loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
          <Save className="h-4 w-4" />
          ذخیره بازی
        </Button>
      </div>

      {errorMsg ? (
        <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3.5 py-2.5 text-xs text-on-error-container">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {notice ? (
        <div className="flex items-center gap-2 rounded bg-surface-container border border-success/40 px-3.5 py-2.5 text-xs text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="عنوان فارسی *"
              htmlFor="g-title-fa"
              value={titleFa}
              onChange={(e) => setTitleFa(e.target.value)}
            />
            <Input
              label="عنوان انگلیسی *"
              htmlFor="g-title-en"
              dir="ltr"
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="نامک (Slug)"
              htmlFor="g-slug"
              dir="ltr"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="god-of-war-ragnarok"
            />
            <Input
              label="تاریخ انتشار (YYYY-MM-DD)"
              htmlFor="g-date"
              dir="ltr"
              type="date"
              value={releaseDate}
              onChange={(e) => setReleaseDate(e.target.value)}
            />
          </div>

          <Textarea
            label="توضیحات فارسی"
            htmlFor="g-desc-fa"
            rows={4}
            value={descFa}
            onChange={(e) => setDescFa(e.target.value)}
          />

          <Textarea
            label="توضیحات انگلیسی"
            htmlFor="g-desc-en"
            dir="ltr"
            rows={3}
            value={descEn}
            onChange={(e) => setDescEn(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="مسیر کاور PS5"
              htmlFor="g-ps5"
              dir="ltr"
              value={ps5Cover}
              onChange={(e) => setPs5Cover(e.target.value)}
              placeholder="covers/example.jpg"
            />
            <Input
              label="مسیر کاور PS4"
              htmlFor="g-ps4"
              dir="ltr"
              value={ps4Cover}
              onChange={(e) => setPs4Cover(e.target.value)}
              placeholder="covers/example-ps4.jpg"
            />
          </div>
        </div>

        <aside className="lg:col-span-4 rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-on-surface-variant">وضعیت</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-10 rounded bg-surface-lowest px-3 text-xs text-on-surface border border-outline-variant"
            >
              <option value="published">منتشرشده</option>
              <option value="draft">پیش‌نویس</option>
              <option value="archived">آرشیو</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="accent-accent"
            />
            نمایش به‌عنوان بازی ویژه
          </label>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-on-surface-variant">استودیو</label>
            <select
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              className="h-10 rounded bg-surface-lowest px-3 text-xs text-on-surface border border-outline-variant"
            >
              <option value="">انتخاب نشده</option>
              {taxonomies?.companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_fa}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-on-surface-variant">رده سنی</label>
            <select
              value={ageRatingId}
              onChange={(e) => setAgeRatingId(e.target.value)}
              className="h-10 rounded bg-surface-lowest px-3 text-xs text-on-surface border border-outline-variant"
            >
              <option value="">انتخاب نشده</option>
              {taxonomies?.age_ratings.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <p className="text-xs font-semibold text-on-surface-variant mb-2">پلتفرم‌ها</p>
            <div className="flex flex-wrap gap-2">
              {taxonomies?.platforms.map((p) => {
                const active = platformIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleId(platformIds, p.id, setPlatformIds)}
                    className={`h-8 px-3 rounded text-xs font-bold border cursor-pointer ${
                      active
                        ? "bg-accent text-on-primary border-accent"
                        : "bg-surface-container text-on-surface-variant border-outline-variant"
                    }`}
                  >
                    {p.code.toUpperCase()}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-on-surface-variant mb-2">ژانرها</p>
            <div className="flex flex-wrap gap-1.5">
              {taxonomies?.categories.map((c) => {
                const active = categoryIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleId(categoryIds, c.id, setCategoryIds)}
                    className={`h-7 px-2.5 rounded text-[11px] font-semibold border cursor-pointer ${
                      active
                        ? "bg-primary-container text-white border-primary-container"
                        : "bg-surface-container text-on-surface-variant border-outline-variant"
                    }`}
                  >
                    {c.name_fa}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-on-surface-variant mb-2">حالت‌های بازی</p>
            <div className="flex flex-wrap gap-1.5">
              {taxonomies?.game_modes.map((m) => {
                const active = modeIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleId(modeIds, m.id, setModeIds)}
                    className={`h-7 px-2.5 rounded text-[11px] font-semibold border cursor-pointer ${
                      active
                        ? "bg-secondary-container text-on-secondary-container border-accent/50"
                        : "bg-surface-container text-on-surface-variant border-outline-variant"
                    }`}
                  >
                    {m.name_fa}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* Media Gallery (edit mode only) */}
      {isEdit && detail ? (
        <section className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-5">
          <h2 className="text-lg font-extrabold text-on-surface">
            گالری تصاویر و ویدیوهای بازی
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <Input
              label="عنوان مدیا"
              htmlFor="m-title"
              value={mediaTitle}
              onChange={(e) => setMediaTitle(e.target.value)}
            />
            <Input
              label="لینک خارجی (تصویر / آپارات / یوتیوب)"
              htmlFor="m-url"
              dir="ltr"
              value={mediaUrlInput}
              onChange={(e) => setMediaUrlInput(e.target.value)}
            />
            <select
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value as "image" | "video")}
              className="h-11 rounded bg-surface-lowest px-3 text-xs text-on-surface border border-outline-variant"
            >
              <option value="image">تصویر</option>
              <option value="video">ویدیو</option>
            </select>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                disabled={!mediaUrlInput.trim()}
                loading={addMediaUrlMutation.isPending}
                onClick={() => addMediaUrlMutation.mutate()}
              >
                افزودن لینک
              </Button>
              <label className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded bg-surface-container border border-outline-variant text-xs font-semibold hover:border-accent cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                آپلود
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) uploadMediaFileMutation.mutate(file);
                  }}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {[...detail.images, ...detail.videos].map((m, idx, arr) => {
              const thumb = mediaUrl(m.thumbnail_path ?? m.file_path ?? m.external_url);
              return (
                <div
                  key={m.id}
                  className="rounded bg-surface-container border border-outline-variant overflow-hidden flex flex-col"
                >
                  <div className="aspect-video bg-surface-lowest">
                    {thumb ? (
                      <img src={thumb} alt={m.title} className="w-full h-full object-cover" />
                    ) : null}
                  </div>
                  <div className="p-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-on-surface-variant truncate">
                      {m.title || m.media_type}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0 || reorderMediaMutation.isPending}
                        onClick={() => moveMedia(idx, -1)}
                        className="px-1.5 py-0.5 text-[10px] rounded border border-outline-variant text-on-surface-variant hover:text-on-surface disabled:opacity-30 cursor-pointer"
                        title="جلوتر"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        disabled={idx === arr.length - 1 || reorderMediaMutation.isPending}
                        onClick={() => moveMedia(idx, 1)}
                        className="px-1.5 py-0.5 text-[10px] rounded border border-outline-variant text-on-surface-variant hover:text-on-surface disabled:opacity-30 cursor-pointer"
                        title="عقب‌تر"
                      >
                        →
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMediaMutation.mutate(m.id)}
                        className="text-error hover:opacity-80 cursor-pointer mr-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
