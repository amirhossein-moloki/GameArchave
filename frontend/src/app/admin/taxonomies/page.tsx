"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Plus } from "lucide-react";
import { useState } from "react";
import { usePanelSession } from "@/components/panel/panel-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, translateApiError } from "@/lib/api";
import type { AgeRating, Category, Company, GameMode, Platform } from "@/lib/types";

type Tab = "categories" | "companies" | "age_ratings" | "game_modes" | "platforms";

export default function AdminTaxonomiesPage() {
  const session = usePanelSession();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("categories");
  const [slug, setSlug] = useState("");
  const [nameFa, setNameFa] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: categories = [] } = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () => apiFetch<Category[]>("/api/admin/categories", { csrf: "none" }),
  });
  const { data: companies = [] } = useQuery({
    queryKey: ["admin-companies"],
    queryFn: () => apiFetch<Company[]>("/api/admin/companies", { csrf: "none" }),
  });
  const { data: ageRatings = [] } = useQuery({
    queryKey: ["admin-age-ratings"],
    queryFn: () => apiFetch<AgeRating[]>("/api/admin/age-ratings", { csrf: "none" }),
  });
  const { data: gameModes = [] } = useQuery({
    queryKey: ["admin-game-modes"],
    queryFn: () => apiFetch<GameMode[]>("/api/admin/game-modes", { csrf: "none" }),
  });
  const { data: platforms = [] } = useQuery({
    queryKey: ["admin-platforms"],
    enabled: Boolean(session?.is_super_admin),
    queryFn: () => apiFetch<Platform[]>("/api/admin/platforms", { csrf: "none" }),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      if (tab === "categories") {
        return apiFetch("/api/admin/categories", {
          method: "POST",
          body: { slug, name_fa: nameFa, name_en: nameEn, is_active: true },
          csrf: "admin",
        });
      }
      if (tab === "companies") {
        return apiFetch("/api/admin/companies", {
          method: "POST",
          body: { slug, name_fa: nameFa, name_en: nameEn },
          csrf: "admin",
        });
      }
      if (tab === "age_ratings") {
        return apiFetch("/api/admin/age-ratings", {
          method: "POST",
          body: { code: slug, label: nameFa, is_active: true },
          csrf: "admin",
        });
      }
      if (tab === "game_modes") {
        return apiFetch("/api/admin/game-modes", {
          method: "POST",
          body: { code: slug, name_fa: nameFa, name_en: nameEn, is_active: true },
          csrf: "admin",
        });
      }
      return apiFetch("/api/admin/platforms", {
        method: "POST",
        body: { code: slug, name: nameFa, is_active: true },
        csrf: "admin",
      });
    },
    onSuccess: () => {
      setSlug("");
      setNameFa("");
      setNameEn("");
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: [`admin-${tab.replace("_", "-")}`] });
      void queryClient.invalidateQueries({ queryKey: ["public-taxonomies"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const toggleItemMutation = useMutation({
    mutationFn: (id: number) => {
      if (tab === "categories") {
        const c = categories.find((x) => x.id === id)!;
        return apiFetch(`/api/admin/categories/${id}`, {
          method: "PUT",
          body: { slug: c.slug, name_fa: c.name_fa, name_en: c.name_en, is_active: !c.is_active },
          csrf: "admin",
        });
      }
      if (tab === "companies") {
        const c = companies.find((x) => x.id === id)!;
        return apiFetch(`/api/admin/companies/${id}`, {
          method: "PUT",
          body: {
            slug: c.slug,
            name_fa: c.name_fa,
            name_en: c.name_en,
            description_fa: c.description_fa,
            description_en: c.description_en,
            display_order: c.display_order,
            is_active: !c.is_active,
          },
          csrf: "admin",
        });
      }
      if (tab === "age_ratings") {
        const a = ageRatings.find((x) => x.id === id)!;
        return apiFetch(`/api/admin/age-ratings/${id}`, {
          method: "PUT",
          body: { code: a.code, label: a.label, minimum_age: a.minimum_age, is_active: !a.is_active },
          csrf: "admin",
        });
      }
      if (tab === "game_modes") {
        const m = gameModes.find((x) => x.id === id)!;
        return apiFetch(`/api/admin/game-modes/${id}`, {
          method: "PUT",
          body: { code: m.code, name_fa: m.name_fa, name_en: m.name_en, is_active: !m.is_active },
          csrf: "admin",
        });
      }
      const p = platforms.find((x) => x.id === id)!;
      return apiFetch(`/api/admin/platforms/${id}`, {
        method: "PUT",
        body: { code: p.code, name: p.name, is_active: !p.is_active },
        csrf: "admin",
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [`admin-${tab.replace("_", "-")}`] });
      void queryClient.invalidateQueries({ queryKey: ["public-taxonomies"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const tabs: Array<[Tab, string]> = [
    ["categories", "دسته‌بندی‌ها"],
    ["companies", "استودیوها / شرکت‌ها"],
    ["age_ratings", "رده‌های سنی"],
    ["game_modes", "حالت‌های بازی"],
    ...(session?.is_super_admin ? ([["platforms", "پلتفرم‌ها"]] as Array<[Tab, string]>) : []),
  ];

  const rows =
    tab === "categories"
      ? categories.map((x) => ({ id: x.id, code: x.slug, label: x.name_fa, sub: x.name_en, active: x.is_active }))
      : tab === "companies"
        ? companies.map((x) => ({ id: x.id, code: x.slug, label: x.name_fa, sub: x.name_en, active: x.is_active }))
        : tab === "age_ratings"
          ? ageRatings.map((x) => ({ id: x.id, code: x.code, label: x.label, sub: x.minimum_age ? `+${x.minimum_age}` : "", active: x.is_active }))
          : tab === "game_modes"
            ? gameModes.map((x) => ({ id: x.id, code: x.code, label: x.name_fa, sub: x.name_en, active: x.is_active }))
            : platforms.map((x) => ({ id: x.id, code: x.code, label: x.name, sub: "", active: x.is_active }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
          مدیریت اطلاعات پایه
        </h1>
        <p className="mt-1.5 text-sm text-on-surface-variant">
          مدیریت ژانرها، استودیوها، رده‌های سنی، حالت‌های بازی و پلتفرم‌ها.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`h-9 px-3.5 rounded text-xs font-bold border cursor-pointer ${
              tab === key
                ? "bg-accent text-on-primary border-accent"
                : "bg-surface-low text-on-surface-variant border-outline-variant hover:text-on-surface"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {errorMsg ? (
        <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3.5 py-2.5 text-xs text-on-error-container">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      <div className="rounded-md bg-surface-low border border-outline-variant p-5 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <Input
          label={tab === "categories" || tab === "companies" ? "نامک (Slug)" : "کد (Code)"}
          htmlFor="tax-slug"
          dir="ltr"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
        />
        <Input
          label={tab === "age_ratings" ? "برچسب" : "نام فارسی / اصلی"}
          htmlFor="tax-fa"
          value={nameFa}
          onChange={(e) => setNameFa(e.target.value)}
        />
        {tab !== "age_ratings" && tab !== "platforms" ? (
          <Input
            label="نام انگلیسی"
            htmlFor="tax-en"
            dir="ltr"
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
          />
        ) : (
          <div />
        )}
        <Button
          loading={createMutation.isPending}
          disabled={!slug.trim() || !nameFa.trim()}
          onClick={() => createMutation.mutate()}
        >
          <Plus className="h-4 w-4" />
          افزودن مورد جدید
        </Button>
      </div>

      <div className="rounded-md bg-surface-low border border-outline-variant overflow-x-auto">
        <table className="w-full text-right text-sm min-w-[520px]">
          <thead className="border-b border-outline-variant bg-surface-container/60 text-xs text-on-surface-variant">
            <tr>
              <th className="py-3 px-4 font-semibold">کد / نامک</th>
              <th className="py-3 px-4 font-semibold">عنوان</th>
              <th className="py-3 px-4 font-semibold">انگلیسی</th>
              <th className="py-3 px-4 font-semibold">وضعیت</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {rows.map((r) => (
              <tr key={r.id}>
                <td dir="ltr" className="py-3 px-4 font-mono text-xs text-accent text-right">
                  {r.code}
                </td>
                <td className="py-3 px-4 text-xs font-bold text-on-surface">{r.label}</td>
                <td dir="ltr" className="py-3 px-4 text-xs text-on-surface-variant text-right">
                  {r.sub || "—"}
                </td>
                <td className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => toggleItemMutation.mutate(r.id)}
                    className={`rounded px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                      r.active
                        ? "bg-primary-container/60 text-white"
                        : "bg-surface-high text-outline"
                    }`}
                  >
                    {r.active ? "فعال" : "غیرفعال"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
