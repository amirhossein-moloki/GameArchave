"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { formatJalaliDate, formatNumber, formatToman } from "@/lib/format";
import type { StoreBillingResponse, StoreDashboard } from "@/lib/types";

export default function StoreAdminBillingPage() {
  const { data: dash } = useQuery({
    queryKey: ["store-dashboard"],
    queryFn: () => apiFetch<StoreDashboard>("/api/store/dashboard", { csrf: "none" }),
  });

  const { data: billing, isLoading } = useQuery({
    queryKey: ["store-billing"],
    queryFn: () => apiFetch<StoreBillingResponse>("/api/store/billing", { csrf: "none" }),
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
          شفافیت کامل در پرداخت‌ها و تمدیدها
        </h1>
        <p className="mt-1.5 text-sm text-on-surface-variant">
          مشاهده وضعیت دوره اشتراک فعلی، تاریخچه تمدیدها و سوابق پرداخت ثبت‌شده.
        </p>
      </div>

      {/* Current Plan Summary matching Stitch _14 */}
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
              برای تمدید یا تغییر پلن اشتراک با پشتیبانی گیم‌لند هماهنگ کنید.
            </p>
          </div>
          <span className="shrink-0 rounded bg-surface-container border border-outline-variant px-4 py-2 text-xs font-bold text-accent">
            {formatNumber(dash.store.remaining_days)} روز باقی‌مانده
          </span>
        </div>
      ) : null}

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
                  <td colSpan={4} className="py-8 text-center text-xs text-outline">
                    در حال بارگذاری...
                  </td>
                </tr>
              ) : !billing || billing.payments.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-outline">
                    هنوز پرداختی ثبت نشده است.
                  </td>
                </tr>
              ) : (
                billing.payments.map((p) => (
                  <tr key={p.id}>
                    <td dir="ltr" className="py-3 px-4 font-mono text-xs text-on-surface text-right">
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
        <h2 className="text-lg font-extrabold text-on-surface">تاریخچه تمدید اشتراک</h2>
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
                  <td colSpan={4} className="py-8 text-center text-xs text-outline">
                    تاریخچه‌ای ثبت نشده است.
                  </td>
                </tr>
              ) : (
                billing.history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 px-4 text-xs font-bold text-accent">
                      {h.action}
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
