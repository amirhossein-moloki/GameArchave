"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { apiFetch, translateApiError } from "@/lib/api";
import { formatJalaliDate, formatNumber, formatToman } from "@/lib/format";

interface CheckoutOrderResponse {
  order_id: number;
  authority: string;
  store_id: number;
  store_name_fa: string;
  plan_id: number;
  plan_name_fa: string;
  amount_toman: number;
  duration_days: number;
  gateway: string;
  status: "pending" | "paid" | "failed";
  ref_id: string | null;
  current_expires_at: string | null;
  new_expires_at: string;
  checkout_url: string;
}

function PayContent() {
  const params = useSearchParams();
  // Support both internal sandbox (?authority=SBX-...) and Zibal callback (?trackId=...&success=1)
  const zibalTrackId = params.get("trackId") ?? "";
  const zibalSuccess = params.get("success");
  const authority = zibalTrackId || (params.get("authority") ?? "");
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const autoVerifiedRef = useRef(false);

  const { data: order, isLoading } = useQuery({
    queryKey: ["billing-order", authority],
    queryFn: () =>
      apiFetch<CheckoutOrderResponse>(
        `/api/store/billing/orders/${encodeURIComponent(authority)}`,
        { csrf: "none" },
      ),
    enabled: Boolean(authority),
  });

  const verifyMutation = useMutation({
    mutationFn: (action: "pay" | "cancel") =>
      apiFetch<CheckoutOrderResponse>("/api/store/billing/verify", {
        method: "POST",
        body: { authority, action },
        csrf: "admin",
      }),
    onSuccess: (updated) => {
      setErrorMsg(null);
      queryClient.setQueryData(["billing-order", authority], updated);
      void queryClient.invalidateQueries({ queryKey: ["store-dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["store-billing"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  // Automatically verify Zibal callback server-side when returning from gateway.zibal.ir
  useEffect(() => {
    if (
      !zibalTrackId ||
      !order ||
      order.gateway !== "zibal" ||
      order.status !== "pending" ||
      autoVerifiedRef.current
    ) {
      return;
    }
    autoVerifiedRef.current = true;
    verifyMutation.mutate(zibalSuccess === "1" ? "pay" : "cancel");
  }, [zibalTrackId, zibalSuccess, order, verifyMutation]);

  if (!authority) {
    return (
      <div className="rounded-md bg-surface-low border border-outline-variant p-8 text-center flex flex-col items-center gap-3">
        <AlertCircle className="h-7 w-7 text-error" />
        <p className="text-sm text-on-surface">شناسه سفارش پرداخت معتبر نیست.</p>
        <Link href="/store/admin/billing">
          <Button variant="secondary">بازگشت به صورتحساب</Button>
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return <div className="h-80 rounded-md bg-surface-low animate-pulse" />;
  }

  if (!order) {
    return (
      <div className="rounded-md bg-surface-low border border-outline-variant p-8 text-center flex flex-col items-center gap-3">
        <AlertCircle className="h-7 w-7 text-error" />
        <p className="text-sm text-on-surface">سفارش پرداخت پیدا نشد.</p>
        <Link href="/store/admin/billing">
          <Button variant="secondary">بازگشت به صورتحساب</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto flex flex-col gap-5 py-4">
      <Link
        href="/store/admin/billing"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline w-fit"
      >
        <ArrowRight className="h-3.5 w-3.5" />
        بازگشت به صورتحساب و اشتراک
      </Link>

      <div className="rounded-md bg-surface-low border border-outline-variant p-6 sm:p-7 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3 border-b border-outline-variant pb-4">
          <div className="flex items-center gap-2.5">
            <span className="h-10 w-10 rounded bg-primary-container/20 border border-accent/40 flex items-center justify-center text-accent">
              <CreditCard className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-extrabold text-on-surface">
                درگاه پرداخت تمدید اشتراک
              </h1>
              <p dir="ltr" className="text-[11px] font-mono text-outline text-right">
                {order.authority}
              </p>
            </div>
          </div>

          <span className="rounded bg-amber-500/15 border border-amber-500/40 px-2.5 py-1 text-[10px] font-bold text-amber-300">
            {order.gateway === "zibal"
              ? "درگاه امن زیبال (Zibal)"
              : "حالت آزمایشی (Sandbox)"}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded bg-surface-lowest border border-outline-variant p-3">
            <span className="text-on-surface-variant block">فروشگاه</span>
            <span className="mt-1 block font-bold text-on-surface">
              {order.store_name_fa}
            </span>
          </div>
          <div className="rounded bg-surface-lowest border border-outline-variant p-3">
            <span className="text-on-surface-variant block">پلن انتخاب‌شده</span>
            <span className="mt-1 block font-bold text-on-surface">
              {order.plan_name_fa}
            </span>
          </div>
          <div className="rounded bg-surface-lowest border border-outline-variant p-3">
            <span className="text-on-surface-variant block">انقضای فعلی</span>
            <span className="mt-1 block font-semibold text-on-surface-variant">
              {formatJalaliDate(order.current_expires_at)}
            </span>
          </div>
          <div className="rounded bg-surface-lowest border border-accent/40 p-3">
            <span className="text-on-surface-variant block">
              انقضای جدید (+{formatNumber(order.duration_days)} روز)
            </span>
            <span className="mt-1 block font-bold text-accent">
              {formatJalaliDate(order.new_expires_at)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between rounded bg-surface-container border border-outline-variant px-4 py-3">
          <span className="text-sm font-semibold text-on-surface-variant">
            مبلغ قابل پرداخت
          </span>
          <span className="text-xl font-extrabold text-on-surface">
            {formatToman(order.amount_toman)}
          </span>
        </div>

        {errorMsg ? (
          <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3.5 py-2.5 text-xs text-on-error-container">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {order.status === "paid" ? (
          <div className="rounded bg-surface-container border border-success/50 p-4 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-success font-bold text-sm">
              <CheckCircle2 className="h-5 w-5" />
              پرداخت با موفقیت انجام و اشتراک تمدید شد!
            </div>
            <p className="text-xs text-on-surface-variant">
              کد پیگیری:{" "}
              <span dir="ltr" className="font-mono text-on-surface font-bold">
                {order.ref_id}
              </span>
            </p>
            <p className="text-xs text-on-surface-variant">
              تاریخ انقضای جدید:{" "}
              <strong className="text-accent">
                {formatJalaliDate(order.new_expires_at)}
              </strong>
            </p>
            <Link href="/store/admin/billing" className="mt-2">
              <Button className="w-full">مشاهده صورتحساب و سوابق</Button>
            </Link>
          </div>
        ) : order.status === "failed" ? (
          <div className="rounded bg-error-container/40 border border-error/40 p-4 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-error font-bold text-sm">
              <XCircle className="h-5 w-5" />
              این تراکنش لغو شد.
            </div>
            <Link href="/store/admin/billing" className="mt-2">
              <Button variant="secondary" className="w-full">
                بازگشت به انتخاب پلن
              </Button>
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-[11px] text-on-surface-variant leading-relaxed flex items-start gap-1.5">
              <ShieldCheck className="h-4 w-4 text-accent shrink-0 mt-0.5" />
              این صفحه فعلاً در حالت تست (Sandbox) اجرا می‌شود تا جریان جمع شدن خودکار روزهای اشتراک را آزمایش کنید. پس از ثبت `ZIBAL_MERCHANT` در تنظیمات سرور، مستقیماً به درگاه زیبال (`gateway.zibal.ir`) متصل می‌شود.
            </p>
            <Button
              size="lg"
              className="w-full"
              loading={verifyMutation.isPending}
              onClick={() => verifyMutation.mutate("pay")}
            >
              <CheckCircle2 className="h-4 w-4" />
              {order.gateway === "zibal"
                ? "بررسی و تأیید پرداخت از زیبال"
                : "پرداخت موفق و فعال‌سازی آنی"}
            </Button>
            <Button
              variant="secondary"
              className="w-full"
              disabled={verifyMutation.isPending}
              onClick={() => verifyMutation.mutate("cancel")}
            >
              انصراف از پرداخت
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function StoreAdminBillingPayPage() {
  return (
    <Suspense fallback={<div className="h-80 rounded-md bg-surface-low animate-pulse" />}>
      <PayContent />
    </Suspense>
  );
}
