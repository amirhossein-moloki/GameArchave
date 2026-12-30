"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Store } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { formatJalaliDate, formatNumber, formatToman } from "@/lib/format";
import type { StoreBillingResponse, StoreRecord } from "@/lib/types";

export default function AdminStoreBillingPage() {
  const params = useParams<{ id: string }>();
  const storeId = Number(params.id);

  const { data: stores = [] } = useQuery({
    queryKey: ["admin-stores"],
    queryFn: () => apiFetch<StoreRecord[]>("/api/admin/stores", { csrf: "none" }),
  });

  const { data: billing, isLoading } = useQuery({
    queryKey: ["admin-store-billing", storeId],
    queryFn: () =>
      apiFetch<StoreBillingResponse>(`/api/admin/stores/${storeId}/billing`, {
        csrf: "none",
      }),
    enabled: Number.isFinite(storeId),
  });

  const store = stores.find((s) => s.id === storeId);
  const totalPaid = (billing?.payments ?? []).reduce(
    (sum, p) => sum + p.amount_toman,
    0,
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/admin/stores"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline mb-3"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          بازگشت به فهرست فروشگاه‌ها
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-outline-variant pb-5">
          <div className="flex items-center gap-3.5">
            <span className="h-12 w-12 rounded-md bg-surface-container border border-accent/40 flex items-center justify-center text-accent shrink-0">
              <Store className="h-6 w-6" />
            </span>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl text-on-surface">
                {store?.name_fa ?? `فروشگاه #${storeId}`}
              </h1>
              {store ? (
                <p dir="ltr" className="text-xs font-mono text-outline text-right">
                  /{store.slug}
                </p>
              ) : null}
            </div>
          </div>

          {store ? (
            <span className="rounded bg-surface-container border border-outline-variant px-3 py-1.5 text-xs font-bold text-on-surface">
              انقضای فعلی: {formatJalaliDate(store.subscription_expires_at)}
            </span>
          ) : null}
        </div>
      </div>

      {/* 3 KPI Cards matching Stitch _86 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-md bg-surface-low border border-outline-variant p-5">
          <p className="text-xs text-on-surface-variant">مجموع پرداختی‌های ثبت‌شده</p>
          <p className="mt-2 text-2xl font-extrabold text-accent">
            {formatToman(totalPaid)}
          </p>
        </div>
        <div className="rounded-md bg-surface-low border border-outline-variant p-5">
          <p className="text-xs text-on-surface-variant">تعداد کل تمدیدها</p>
          <p className="mt-2 text-2xl font-extrabold text-on-surface">
            {formatNumber(billing?.history.length ?? 0)} دوره
          </p>
        </div>
        <div className="rounded-md bg-surface-low border border-outline-variant p-5">
          <p className="text-xs text-on-surface-variant">آخرین پلن فعال</p>
          <p className="mt-2 text-xl font-extrabold text-on-surface">
            {store?.plan?.name_fa ?? "—"}
          </p>
        </div>
      </div>

      {/* Payments Table */}
      <section className="rounded-md bg-surface-low border border-outline-variant overflow-x-auto">
        <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between">
          <h2 className="text-base font-extrabold text-on-surface">
            تاریخچه پرداخت‌ها
          </h2>
          <span className="text-xs text-outline">
            {formatNumber(billing?.payments.length ?? 0)} تراکنش ثبت‌شده
          </span>
        </div>

        <table className="w-full text-right text-sm min-w-[600px]">
          <thead className="border-b border-outline-variant bg-surface-container/60 text-xs text-on-surface-variant">
            <tr>
              <th className="py-3 px-4 font-semibold">شناسه</th>
              <th className="py-3 px-4 font-semibold">روش / توضیح</th>
              <th className="py-3 px-4 font-semibold">مبلغ پرداختی</th>
              <th className="py-3 px-4 font-semibold">کد پیگیری</th>
              <th className="py-3 px-4 font-semibold">تاریخ پرداخت</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-xs text-outline">
                  در حال بارگذاری...
                </td>
              </tr>
            ) : !billing || billing.payments.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-xs text-outline">
                  تراکنشی ثبت نشده است.
                </td>
              </tr>
            ) : (
              billing.payments.map((p) => (
                <tr key={p.id}>
                  <td dir="ltr" className="py-3 px-4 font-mono text-xs text-on-surface text-right">
                    #{p.id}
                  </td>
                  <td className="py-3 px-4 text-xs text-on-surface-variant">
                    {p.note || p.payment_method}
                  </td>
                  <td className="py-3 px-4 text-xs font-extrabold text-on-surface">
                    {formatToman(p.amount_toman)}
                  </td>
                  <td dir="ltr" className="py-3 px-4 font-mono text-xs text-accent text-right">
                    {p.reference_code || "—"}
                  </td>
                  <td className="py-3 px-4 text-xs text-on-surface-variant">
                    {formatJalaliDate(p.paid_at)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {/* Renewal History Table */}
      <section className="rounded-md bg-surface-low border border-outline-variant overflow-x-auto">
        <div className="px-5 py-4 border-b border-outline-variant">
          <h2 className="text-base font-extrabold text-on-surface">
            تاریخچه تمدید اشتراک
          </h2>
        </div>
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
                  تاریخچه تمدیدی ثبت نشده است.
                </td>
              </tr>
            ) : (
              billing.history.map((h) => (
                <tr key={h.id}>
                  <td className="py-3 px-4 text-xs font-bold text-accent">{h.action}</td>
                  <td className="py-3 px-4 text-xs text-on-surface">+{formatNumber(h.days_added)} روز</td>
                  <td className="py-3 px-4 text-xs text-on-surface-variant">{formatJalaliDate(h.new_expires_at)}</td>
                  <td className="py-3 px-4 text-xs text-on-surface-variant">{h.note || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
