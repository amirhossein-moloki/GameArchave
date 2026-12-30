"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { formatNumber, formatToman } from "@/lib/format";
import type { SubscriptionPlan } from "@/lib/types";

interface PlansSectionProps {
  initialPlans: SubscriptionPlan[];
}

export function PlansSection({ initialPlans }: PlansSectionProps) {
  const { data: plans = initialPlans } = useQuery({
    queryKey: ["public-plans"],
    queryFn: () => apiFetch<SubscriptionPlan[]>("/api/plans", { csrf: "none" }),
    initialData: initialPlans.length > 0 ? initialPlans : undefined,
    retry: 0,
  });

  if (plans.length === 0) {
    return (
      <div className="rounded-md bg-surface-low border border-outline-variant p-8 text-center">
        <p className="text-sm text-on-surface-variant">
          تعرفه‌ها و پلن‌های اشتراک پس از ثبت درخواست از طریق تیم پشتیبانی ارسال می‌شود.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
      {plans.map((plan, idx) => {
        const isFeatured =
          plan.allow_custom_design_request || (plans.length >= 3 && idx === 1);

        const features = [
          "آرشیو کامل و به‌روز بازی‌های PS4 و PS5",
          "صفحه جزئیات بازی با گالری تصویر و تریلر",
          "مدیریت موجودی و لیست علاقه‌مندی مشتری",
          plan.allow_theme_colors
            ? "شخصی‌سازی کامل رنگ‌بندی برند فروشگاه"
            : "قالب استاندارد تیره گیم‌لند",
          plan.allow_custom_banner
            ? "بارگذاری بنر اختصاصی صفحه اصلی"
            : "آدرس اختصاصی برای هر فروشگاه",
        ];

        return (
          <div
            key={plan.id}
            className={`relative flex flex-col rounded-md p-6 border transition-colors ${
              isFeatured
                ? "bg-surface-container border-accent shadow-[0_0_0_1px_rgba(38,187,255,0.2)]"
                : "bg-surface-low border-outline-variant"
            }`}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-lg font-extrabold text-on-surface">
                  {plan.name_fa}
                </h3>
                <p className="mt-1 text-xs text-on-surface-variant">
                  مدت اعتبار: {formatNumber(plan.duration_days)} روز
                </p>
              </div>
              <span
                className={`shrink-0 rounded px-2.5 py-1 text-[10px] font-bold ${
                  isFeatured
                    ? "bg-primary-container text-white"
                    : "bg-surface-high text-on-surface-variant"
                }`}
              >
                {isFeatured ? "پیشنهاد پرفروش" : "شروع منعطف"}
              </span>
            </div>

            <div className="py-4 border-y border-outline-variant">
              <span
                className={`text-2xl sm:text-3xl font-extrabold ${
                  isFeatured ? "text-accent" : "text-on-surface"
                }`}
              >
                {formatToman(plan.price_toman)}
              </span>
            </div>

            <ul className="mt-5 flex-1 flex flex-col gap-3">
              {features.map((label) => (
                <li
                  key={label}
                  className="flex items-center gap-2 text-xs sm:text-sm text-on-surface-variant"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
                  <span>{label}</span>
                </li>
              ))}
            </ul>

            <a href="#request" className="mt-6">
              <Button
                variant={isFeatured ? "primary" : "secondary"}
                className="w-full"
              >
                انتخاب {plan.name_fa}
              </Button>
            </a>
          </div>
        );
      })}
    </div>
  );
}
