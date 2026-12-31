"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Lock, Save, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { MessengerIcon } from "@/components/storefront/messenger-icon";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { apiFetch, translateApiError } from "@/lib/api";
import { mediaUrl } from "@/lib/format";
import { MESSENGER_OPTIONS, type MessengerKey } from "@/lib/messengers";
import type {
  StoreCustomization,
  StoreCustomizationResponse,
  StoreDashboard,
} from "@/lib/types";

export default function StoreAdminCustomizationPage() {
  const queryClient = useQueryClient();
  const [heroTitle, setHeroTitle] = useState("");
  const [heroSubtitle, setHeroSubtitle] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#0068cc");
  const [accentColor, setAccentColor] = useState("#26bbff");
  const [instagram, setInstagram] = useState("");
  const [messengers, setMessengers] = useState<Record<MessengerKey, { value: string; enabled: boolean }>>({
    whatsapp: { value: "", enabled: false },
    telegram: { value: "", enabled: false },
    bale: { value: "", enabled: false },
    rubika: { value: "", enabled: false },
  });
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["store-customization"],
    queryFn: () =>
      apiFetch<StoreCustomizationResponse>("/api/store/customization", {
        csrf: "none",
      }),
  });

  const { data: dashboard } = useQuery({
    queryKey: ["store-dashboard"],
    queryFn: () =>
      apiFetch<StoreDashboard>("/api/store/dashboard", { csrf: "none" }),
  });

  useEffect(() => {
    if (!data) return;
    const c = data.customization;
    setHeroTitle(c.hero_title_fa ?? "");
    setHeroSubtitle(c.hero_subtitle_fa ?? "");
    setPrimaryColor(c.primary_color || "#0068cc");
    setAccentColor(c.accent_color || "#26bbff");
    const links = c.social_links ?? {};
    setInstagram(String(links.instagram ?? ""));
    setMessengers({
      whatsapp: {
        value: String(links.whatsapp ?? ""),
        enabled: links.whatsapp_enabled === "true" || (links.whatsapp_enabled === undefined && Boolean(links.whatsapp)),
      },
      telegram: {
        value: String(links.telegram ?? ""),
        enabled: links.telegram_enabled === "true" || (links.telegram_enabled === undefined && Boolean(links.telegram)),
      },
      bale: {
        value: String(links.bale ?? ""),
        enabled: links.bale_enabled === "true" || (links.bale_enabled === undefined && Boolean(links.bale)),
      },
      rubika: {
        value: String(links.rubika ?? ""),
        enabled: links.rubika_enabled === "true" || (links.rubika_enabled === undefined && Boolean(links.rubika)),
      },
    });
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const social_links: Record<string, string> = { instagram };
      for (const opt of MESSENGER_OPTIONS) {
        social_links[opt.key] = messengers[opt.key].value.trim();
        social_links[`${opt.key}_enabled`] = messengers[opt.key].enabled ? "true" : "false";
      }
      return apiFetch<StoreCustomization>("/api/store/customization", {
        method: "PUT",
        body: {
          hero_title_fa: heroTitle,
          hero_subtitle_fa: heroSubtitle,
          primary_color: data?.entitlements.allow_theme_colors
            ? primaryColor
            : undefined,
          accent_color: data?.entitlements.allow_theme_colors
            ? accentColor
            : undefined,
          social_links,
        },
        csrf: "admin",
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      setSavedNotice("تغییرات ظاهر فروشگاه با موفقیت ذخیره شد.");
      void queryClient.invalidateQueries({ queryKey: ["store-customization"] });
      setTimeout(() => setSavedNotice(null), 3000);
    },
    onError: (err) => {
      setSavedNotice(null);
      setErrorMsg(translateApiError(err));
    },
  });

  const bannerMutation = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return apiFetch<StoreCustomization>("/api/store/customization/banner", {
        method: "POST",
        body: form,
        csrf: "admin",
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      setSavedNotice("بنر اختصاصی با موفقیت بارگذاری شد.");
      void queryClient.invalidateQueries({ queryKey: ["store-customization"] });
      setTimeout(() => setSavedNotice(null), 3000);
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const logoMutation = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return apiFetch<{ logo_path: string }>("/api/store/customization/logo", {
        method: "POST",
        body: form,
        csrf: "admin",
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      setSavedNotice("لوگوی فروشگاه با موفقیت بارگذاری شد.");
      void queryClient.invalidateQueries({ queryKey: ["store-dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["store-customization"] });
      setTimeout(() => setSavedNotice(null), 3000);
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  if (isLoading || !data) {
    return <div className="h-80 rounded-md bg-surface-low animate-pulse" />;
  }

  const { customization, entitlements } = data;
  const bannerSrc = mediaUrl(customization.hero_banner_path);
  const logoSrc = mediaUrl(dashboard?.store.logo_path ?? null);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
            ویترین را با هویت برند خودتان هماهنگ کنید
          </h1>
          <p className="mt-1.5 text-sm text-on-surface-variant">
            رنگ تم، متن و بنر اصلی صفحه و لینک شبکه‌های اجتماعی فروشگاه را تنظیم کنید.
          </p>
        </div>

        <Button
          onClick={() => saveMutation.mutate()}
          loading={saveMutation.isPending}
        >
          <Save className="h-4 w-4" />
          ذخیره تغییرات ظاهر
        </Button>
      </div>

      {errorMsg ? (
        <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3.5 py-2.5 text-xs text-on-error-container">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {savedNotice ? (
        <div className="flex items-center gap-2 rounded bg-surface-container border border-success/40 px-3.5 py-2.5 text-xs text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Right: Main form */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* Store Logo */}
          <div className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
            <h2 className="text-base font-extrabold text-on-surface">
              لوگوی فروشگاه
            </h2>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              {logoSrc ? (
                <img
                  src={logoSrc}
                  alt="لوگوی فعلی فروشگاه"
                  className="h-16 w-16 rounded object-contain border border-outline-variant bg-surface-lowest p-1"
                />
              ) : (
                <div className="h-16 w-16 rounded border border-dashed border-outline-variant bg-surface-lowest flex items-center justify-center text-[10px] text-outline text-center px-1">
                  بدون لوگو
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded text-xs font-bold border transition-colors bg-surface-container text-on-surface border-outline-variant hover:border-accent cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  {logoMutation.isPending ? "در حال آپلود..." : "آپلود لوگوی فروشگاه"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={logoMutation.isPending}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) logoMutation.mutate(file);
                    }}
                  />
                </label>
                <span className="text-[11px] text-on-surface-variant">
                  پیشنهاد: تصویر مربعی (PNG یا JPG شفاف).
                </span>
              </div>
            </div>
          </div>

          {/* Colors */}
          <div className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-on-surface">
                پالت رنگی تم ویترین
              </h2>
              {!entitlements.allow_theme_colors ? (
                <span className="inline-flex items-center gap-1 rounded bg-surface-container border border-outline-variant px-2 py-0.5 text-[11px] font-semibold text-outline">
                  <Lock className="h-3 w-3" />
                  نیاز به ارتقای پلن
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex items-center justify-between rounded bg-surface-lowest border border-outline-variant px-3.5 py-2.5 text-xs">
                <span className="text-on-surface-variant font-semibold">رنگ اصلی</span>
                <input
                  type="color"
                  disabled={!entitlements.allow_theme_colors}
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-7 w-10 rounded cursor-pointer disabled:opacity-40 bg-transparent border-0"
                />
              </label>

              <label className="flex items-center justify-between rounded bg-surface-lowest border border-outline-variant px-3.5 py-2.5 text-xs">
                <span className="text-on-surface-variant font-semibold">رنگ تأکید (Accent)</span>
                <input
                  type="color"
                  disabled={!entitlements.allow_theme_colors}
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-7 w-10 rounded cursor-pointer disabled:opacity-40 bg-transparent border-0"
                />
              </label>
            </div>
          </div>

          {/* Hero Copy & Banner */}
          <div className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
            <h2 className="text-base font-extrabold text-on-surface">
              متن و بنر اصلی صفحه
            </h2>

            <Input
              label="تیتر بنر اصلی"
              htmlFor="hero-title"
              value={heroTitle}
              onChange={(e) => setHeroTitle(e.target.value)}
              placeholder="مثلاً: ویترین بازی‌های PS4 و PS5"
            />

            <Textarea
              label="توضیح کوتاه زیر تیتر"
              htmlFor="hero-subtitle"
              rows={2}
              value={heroSubtitle}
              onChange={(e) => setHeroSubtitle(e.target.value)}
              placeholder="توضیح کوتاه درباره خدمات نصب و موجودی فروشگاه..."
            />

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-4">
              {bannerSrc ? (
                <img
                  src={bannerSrc}
                  alt="بنر فعلی"
                  className="h-20 w-36 rounded object-cover border border-outline-variant bg-surface-lowest"
                />
              ) : (
                <div className="h-20 w-36 rounded border border-dashed border-outline-variant bg-surface-lowest flex items-center justify-center text-[11px] text-outline">
                  بدون بنر اختصاصی
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label
                  className={`inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded text-xs font-bold border transition-colors ${
                    entitlements.allow_custom_banner
                      ? "bg-surface-container text-on-surface border-outline-variant hover:border-accent cursor-pointer"
                      : "bg-surface-container/50 text-outline border-outline-variant cursor-not-allowed"
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {bannerMutation.isPending ? "در حال آپلود..." : "آپلود بنر جدید (۱۶:۹)"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={!entitlements.allow_custom_banner || bannerMutation.isPending}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) bannerMutation.mutate(file);
                    }}
                  />
                </label>
                {!entitlements.allow_custom_banner ? (
                  <span className="text-[11px] text-outline">
                    آپلود بنر اختصاصی در پلن فعلی قفل است.
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Social Links & Order Messengers */}
          <div className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
            <div>
              <h2 className="text-base font-extrabold text-on-surface">
                پیام‌رسان‌های دریافت لیست سفارش مشتری
              </h2>
              <p className="mt-1 text-xs text-on-surface-variant">
                مشخص کنید کدام پیام‌رسان‌ها در صفحه «لیست من» برای مشتریان نمایش داده شوند.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {MESSENGER_OPTIONS.map((opt) => {
                const entry = messengers[opt.key];
                return (
                  <div
                    key={opt.key}
                    className="rounded-lg border border-outline-variant bg-surface-lowest p-3.5 flex flex-col sm:flex-row sm:items-end gap-3"
                  >
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-on-surface shrink-0 sm:pb-2.5 cursor-pointer select-none min-w-28">
                      <input
                        type="checkbox"
                        checked={entry.enabled}
                        onChange={(e) =>
                          setMessengers((prev) => ({
                            ...prev,
                            [opt.key]: { ...prev[opt.key], enabled: e.target.checked },
                          }))
                        }
                        className="h-4 w-4 accent-[#26BBFF]"
                      />
                      <span
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-white shrink-0"
                        style={{ backgroundColor: opt.badgeColor }}
                      >
                        <MessengerIcon messenger={opt.key} className="h-3.5 w-3.5" />
                      </span>
                      <span>{opt.label}</span>
                    </label>

                    <div className="flex-1">
                      <Input
                        label={`شماره یا آیدی ${opt.label}`}
                        htmlFor={`messenger-${opt.key}`}
                        dir="ltr"
                        value={entry.value}
                        disabled={!entry.enabled}
                        onChange={(e) =>
                          setMessengers((prev) => ({
                            ...prev,
                            [opt.key]: { ...prev[opt.key], value: e.target.value },
                          }))
                        }
                        placeholder={opt.placeholder}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-outline-variant">
              <Input
                label="آیدی اینستاگرام"
                htmlFor="social-ig"
                dir="ltr"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="@your_store"
              />
            </div>
          </div>
        </div>

        {/* Left: Plan notice card matching Stitch _13 */}
        <aside className="lg:col-span-5 rounded-md bg-surface-low border border-accent/40 p-6 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-on-surface">
              سطح دسترسی پلن فعلی
            </h2>
            <span className="rounded bg-primary-container px-2 py-0.5 text-[10px] font-bold text-white">
              {entitlements.customization_tier}
            </span>
          </div>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            گزینه‌هایی که قفل هستند با ارتقای پلن اشتراک فروشگاه شما بلافاصله فعال می‌شوند.
          </p>
        </aside>
      </div>
    </div>
  );
}
