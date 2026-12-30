"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, translateApiError } from "@/lib/api";
import { formatNumber, formatToman } from "@/lib/format";
import type { SubscriptionPlan } from "@/lib/types";

export default function AdminPlansPage() {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [nameFa, setNameFa] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [days, setDays] = useState("30");
  const [price, setPrice] = useState("500000");
  const [tier, setTier] = useState("standard");
  const [allowColors, setAllowColors] = useState(true);
  const [allowBanner, setAllowBanner] = useState(false);
  const [allowLayout, setAllowLayout] = useState(false);
  const [allowDesign, setAllowDesign] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data: plans = [], isLoading } = useQuery({
    queryKey: ["admin-plans"],
    queryFn: () => apiFetch<SubscriptionPlan[]>("/api/admin/plans", { csrf: "none" }),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch(editingId ? `/api/admin/plans/${editingId}` : "/api/admin/plans", {
        method: editingId ? "PUT" : "POST",
        body: {
          code: code.trim(),
          name_fa: nameFa.trim(),
          name_en: nameEn.trim(),
          duration_days: Number(days),
          price_toman: Number(price),
          is_active: true,
          customization_tier: tier,
          allow_theme_colors: allowColors,
          allow_custom_banner: allowBanner,
          allow_section_layout: allowLayout,
          allow_custom_design_request: allowDesign,
        },
        csrf: "admin",
      }),
    onSuccess: () => {
      const wasEdit = Boolean(editingId);
      setEditingId(null);
      setCode("");
      setNameFa("");
      setNameEn("");
      setErrorMsg(null);
      setNotice(wasEdit ? "پلن اشتراک با موفقیت ویرایش شد." : "پلن اشتراک جدید ثبت شد.");
      void queryClient.invalidateQueries({ queryKey: ["admin-plans"] });
      void queryClient.invalidateQueries({ queryKey: ["public-plans"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  function startEdit(p: SubscriptionPlan) {
    setEditingId(p.id);
    setCode(p.code);
    setNameFa(p.name_fa);
    setNameEn(p.name_en);
    setDays(String(p.duration_days));
    setPrice(String(p.price_toman));
    setTier(p.customization_tier);
    setAllowColors(p.allow_theme_colors);
    setAllowBanner(p.allow_custom_banner);
    setAllowLayout(p.allow_section_layout);
    setAllowDesign(p.allow_custom_design_request);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
          مدیریت پلن‌های اشتراک
        </h1>
        <p className="mt-1.5 text-sm text-on-surface-variant">
          تعریف تعرفه‌ها، مدت اعتبار و سطح دسترسی شخصی‌سازی هر پلن (ویژه مدیر ارشد).
        </p>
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

      <div className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-on-surface">
            {editingId ? `ویرایش پلن #${editingId}` : "افزودن پلن جدید"}
          </h2>
          {editingId ? (
            <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>
              انصراف از ویرایش
            </Button>
          ) : null}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input label="کد پلن" htmlFor="pl-code" dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} />
          <Input label="نام فارسی" htmlFor="pl-fa" value={nameFa} onChange={(e) => setNameFa(e.target.value)} />
          <Input label="نام انگلیسی" htmlFor="pl-en" dir="ltr" value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input label="مدت (روز)" htmlFor="pl-days" dir="ltr" type="number" value={days} onChange={(e) => setDays(e.target.value)} />
          <Input label="قیمت (تومان)" htmlFor="pl-price" dir="ltr" type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-on-surface-variant">سطح</label>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value)}
              className="h-11 rounded bg-surface-lowest px-3 text-xs text-on-surface border border-outline-variant"
            >
              <option value="basic">basic</option>
              <option value="standard">standard</option>
              <option value="pro">pro</option>
              <option value="enterprise">enterprise</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-5 text-xs text-on-surface-variant">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={allowColors} onChange={(e) => setAllowColors(e.target.checked)} className="accent-accent" />
            رنگ‌بندی اختصاصی
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={allowBanner} onChange={(e) => setAllowBanner(e.target.checked)} className="accent-accent" />
            بنر اختصاصی
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={allowLayout} onChange={(e) => setAllowLayout(e.target.checked)} className="accent-accent" />
            چیدمان بخش‌ها
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={allowDesign} onChange={(e) => setAllowDesign(e.target.checked)} className="accent-accent" />
            درخواست طراحی اختصاصی
          </label>
        </div>
        <div className="flex justify-end">
          <Button
            loading={saveMutation.isPending}
            disabled={!code.trim() || !nameFa.trim()}
            onClick={() => saveMutation.mutate()}
          >
            <Plus className="h-4 w-4" />
            {editingId ? "ذخیره تغییرات پلن" : "ثبت پلن"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {isLoading ? (
          <div className="h-40 rounded-md bg-surface-low animate-pulse" />
        ) : (
          plans.map((p) => (
            <div
              key={p.id}
              className="rounded-md bg-surface-low border border-outline-variant p-5 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-on-surface">{p.name_fa}</h3>
                <span className="rounded bg-surface-container border border-outline-variant px-2 py-0.5 text-[10px] font-mono text-accent">
                  {p.code}
                </span>
              </div>
              <p className="text-lg font-extrabold text-accent">{formatToman(p.price_toman)}</p>
              <p className="text-xs text-outline">{formatNumber(p.duration_days)} روز • سطح {p.customization_tier}</p>
              <div className="pt-2">
                <Button variant="secondary" size="sm" onClick={() => startEdit(p)}>
                  ویرایش پلن
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
