"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, Check, CreditCard, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { apiFetch, translateApiError } from "@/lib/api";
import { formatJalaliDate, formatNumber, formatToman } from "@/lib/format";
import type {
  StoreBillingResponse,
  StoreDashboard,
  SubscriptionPlan,
} from "@/lib/types";

interface CheckoutOrderResponse {
  order_id: number;
  authority: string;
  checkout_url: string;
}

const ACTION_LABELS: Record<string, string> = {
  initial: "فعال‌سازی اولیه",
  renew: "تمدید اشتراک",
  suspend: "تعلیق",
  activate: "فعال‌سازی مجدد",
};

function computePreviewExpiry(
  currentExpiresAt: string | null | undefined,
  isActive: boolean,
  durationDays: number,
): string {
  const now = new Date();
  const current = currentExpiresAt ? new Date(currentExpiresAt) : null;
  const base =
    isActive && current && current.getTime() > now.getTime() ? current : now;
  const next = new Date(base.getTime() + durationDays * 24 * 60 * 60 * 1000);
  return next.toISOString();
}

export default function StoreAdminBillingPage() {
  const router = useRouter();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);

  const { data: dash } = useQuery({
    queryKey: ["store-dashboard"],
    queryFn: () =>
      apiFetch<StoreDashboard>("/api/store/dashboard", { csrf: "none" }),
  });

  const { data: plans = [] } = useQuery({
    queryKey: ["public-plans"],
    queryFn: () => apiFetch<SubscriptionPlan[]>("/api/plans", { csrf: "none" }),
  });

  const { data: billing, isLoading } = useQuery({
    queryKey: ["store-billing"],
    queryFn: () =>
      apiFetch<StoreBillingResponse>("/api/store/billing", { csrf: "none" }),
  });

  const checkoutMutation = useMutation({
    mutationFn: (planId: number) => {
      setSelectedPlanId(planId);
      setErrorMsg(null);
      return apiFetch<CheckoutOrderResponse>("/api/store/billing/checkout", {
        method: "POST",
        body: { plan_id: planId },
        csrf: "admin",
      });
    },
    onSuccess: (order) => {
      if (order.checkout_url.startsWith("http")) {
        window.location.href = order.checkout_url;
      } else {
        router.push(order.checkout_url);
      }
    },
    onError: (err) => {
      setSelectedPlanId(null);
      setErrorMsg(translateApiError(err));
    },
  });

  const isSubActive = dash?.store.subscription_status === "active";
  const currentRemaining = dash?.store.remaining_days ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
          شفافیت کامل در پرداخت‌ها و تمدیدها
        </h1>
        <p className="mt-1.5 text-sm text-on-surface-variant">
          وضعیت دوره فعلی را ببینید، اشتراک خود را به‌صورت آنی تمدید یا ارتقا دهید و سوابق پرداخت را پیگیری کنید.
        </p>
      </div>

      {/* Current Plan Summary */}
      {dash ? (
        <div className="rounded-md bg-surface-low border border-accent/60 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="rounded bg-primary-container px-2.5 py-0.5 text-[11px] font-bold text-white">
                دوره فعلی: {dash.store.plan?.name_fa ?? "تنظیم‌نشده"}
              </span>
              <span className="text-xs text-on-surface-variant">
                انقضا: {formatJalaliDate(dash.store.subscription_expires_at)}
              </span>
            </div>
            <p className="text-xl font-extrabold text-on-surface">
              {formatToman(dash.store.plan?.price_toman ?? 0)}
            </p>
            <p className="mt-1 text-xs text-on-surface-variant">
              با خرید هر پلن جدید، روزهای آن مستقیماً به اعتبار باقی‌مانده فعلی شما اضافه می‌شود.
            </p>
          </div>
          <span className="shrink-0 rounded bg-surface-container border border-outline-variant px-4 py-2 text-xs font-bold text-accent">
            {formatNumber(currentRemaining)} روز باقی‌مانده
          </span>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3.5 py-2.5 text-xs text-on-error-container">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {/* Renew / Upgrade Plans Section */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-on-surface flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" />
            تمدید یا ارتقای اشتراک
          </h2>
          <span className="text-[11px] font-semibold text-on-surface-variant">
            جمع شدن خودکار زمان پلن جدید روی دوره فعلی
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((plan) => {
            const isPopular = plan.code === "pro";
            const newTotalDays = currentRemaining + plan.duration_days;
            const projectedExpiry = computePreviewExpiry(
              dash?.store.subscription_expires_at,
              isSubActive,
              plan.duration_days,
            );
            const busy =
              checkoutMutation.isPending && selectedPlanId === plan.id;

            return (
              <div
                key={plan.id}
                className={`rounded-md bg-surface-low border p-5 flex flex-col gap-4 ${
                  isPopular ? "border-accent" : "border-outline-variant"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-on-surface">
                      {plan.name_fa}
                    </h3>
                    <p className="mt-0.5 text-xs text-on-surface-variant">
                      +{formatNumber(plan.duration_days)} روز اعتبار
                    </p>
                  </div>
                  {isPopular ? (
                    <span className="rounded bg-accent px-2 py-0.5 text-[10px] font-extrabold text-on-primary">
                      پیشنهاد ویژه
                    </span>
                  ) : null}
                </div>

                <div className="border-y border-outline-variant py-3 flex flex-col gap-1.5">
                  <p className="text-xl font-extrabold text-on-surface">
                    {formatToman(plan.price_toman)}
                  </p>
                  <p className="text-[11px] text-accent font-semibold">
                    اعتبار پس از خرید: {formatNumber(newTotalDays)} روز
                    {dash
                      ? ` (تا ${formatJalaliDate(projectedExpiry)})`
                      : ""}
                  </p>
                </div>

                <ul className="flex flex-col gap-2 text-xs text-on-surface-variant flex-1">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-accent shrink-0" />
                    کاتالوگ کامل بازی‌های PS4 و PS5
                  </li>
                  <li className="flex items-center gap-2">
                    <Check
                      className={`h-3.5 w-3.5 shrink-0 ${
                        plan.allow_theme_colors ? "text-accent" : "text-outline"
                      }`}
                    />
                    <span className={plan.allow_theme_colors ? "" : "opacity-60"}>
                      شخصی‌سازی رنگ تم ویترین
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check
                      className={`h-3.5 w-3.5 shrink-0 ${
                        plan.allow_custom_banner ? "text-accent" : "text-outline"
                      }`}
                    />
                    <span className={plan.allow_custom_banner ? "" : "opacity-60"}>
                      بارگذاری بنر اختصاصی
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check
                      className={`h-3.5 w-3.5 shrink-0 ${
                        plan.allow_custom_design_request
                          ? "text-accent"
                          : "text-outline"
                      }`}
                    />
                    <span
                      className={
                        plan.allow_custom_design_request ? "" : "opacity-60"
                      }
                    >
                      درخواست طراحی اختصاصی
                    </span>
                  </li>
                </ul>

                <Button
                  className="w-full mt-1"
                  variant={isPopular ? "primary" : "secondary"}
                  loading={busy}
                  disabled={checkoutMutation.isPending}
                  onClick={() => checkoutMutation.mutate(plan.id)}
                >
                  <CreditCard className="h-4 w-4" />
                  تمدید / پرداخت آنلاین
                </Button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Payments Table */}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold text-on-surface">سوابق پرداخت</h2>
        <div className="rounded-md bg-surface-low border border-outline-variant overflow-x-auto">
          <table className="w-full text-right text-sm min-w-[560px]">
            <thead className="border-b border-outline-variant bg-surface-container/60 text-xs text-on-surface-variant">
              <tr>
                <th className="py-3 px-4 font-semibold">کد پیگیری</th>
                <th className="py-3 px-4 font-semibold">شرح / روش پرداخت</th>
                <th className="py-3 px-4 font-semibold">تاریخ</th>
                <th className="py-3 px-4 font-semibold">مبلغ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={4}
                    className="py-8 text-center text-xs text-outline"
                  >
                    در حال بارگذاری...
                  </td>
                </tr>
              ) : !billing || billing.payments.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="py-8 text-center text-xs text-outline"
                  >
                    هنوز پرداختی ثبت نشده است.
                  </td>
                </tr>
              ) : (
                billing.payments.map((p) => (
                  <tr key={p.id}>
                    <td
                      dir="ltr"
                      className="py-3 px-4 font-mono text-xs text-on-surface text-right"
                    >
                      {p.reference_code || `#${p.id}`}
                    </td>
                    <td className="py-3 px-4 text-xs text-on-surface-variant">
                      {p.note || p.payment_method}
                    </td>
                    <td className="py-3 px-4 text-xs text-on-surface-variant">
                      {formatJalaliDate(p.paid_at)}
                    </td>
                    <td className="py-3 px-4 text-xs font-extrabold text-on-surface">
                      {formatToman(p.amount_toman)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* History Table */}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold text-on-surface">
          تاریخچه تمدید اشتراک
        </h2>
        <div className="rounded-md bg-surface-low border border-outline-variant overflow-x-auto">
          <table className="w-full text-right text-sm min-w-[560px]">
            <thead className="border-b border-outline-variant bg-surface-container/60 text-xs text-on-surface-variant">
              <tr>
                <th className="py-3 px-4 font-semibold">عملیات</th>
                <th className="py-3 px-4 font-semibold">روز اضافه‌شده</th>
                <th className="py-3 px-4 font-semibold">انقضای جدید</th>
                <th className="py-3 px-4 font-semibold">یادداشت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {!billing || billing.history.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="py-8 text-center text-xs text-outline"
                  >
                    تاریخچه‌ای ثبت نشده است.
                  </td>
                </tr>
              ) : (
                billing.history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 px-4 text-xs font-bold text-accent">
                      {ACTION_LABELS[h.action] ?? h.action}
                    </td>
                    <td className="py-3 px-4 text-xs text-on-surface">
                      +{formatNumber(h.days_added)} روز
                    </td>
                    <td className="py-3 px-4 text-xs text-on-surface-variant">
                      {formatJalaliDate(h.new_expires_at)}
                    </td>
                    <td className="py-3 px-4 text-xs text-on-surface-variant">
                      {h.note || "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
