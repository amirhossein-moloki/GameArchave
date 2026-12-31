"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Rocket } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, ApiError, setAdminCsrfToken } from "@/lib/api";
import type { AdminSession } from "@/lib/types";

interface OnboardingResponse {
  id: number;
  slug: string;
  name_fa: string;
  subscription_expires_at: string;
}

export default function StoreSetupPage() {
  const router = useRouter();
  const [storeName, setStoreName] = useState("");
  const [phone, setPhone] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const meQuery = useQuery({
    queryKey: ["admin-me"],
    queryFn: () => apiFetch<AdminSession>("/api/admin/me", { csrf: "none" }),
    retry: false,
  });

  useEffect(() => {
    if (meQuery.isError) {
      router.replace("/login");
      return;
    }
    const session = meQuery.data;
    if (!session) return;
    setAdminCsrfToken(session.csrf_token);
    if (session.role !== "store_owner") {
      router.replace("/admin");
    } else if (session.store_id) {
      router.replace("/store/admin");
    }
  }, [meQuery.data, meQuery.isError, router]);

  const onboardingMutation = useMutation({
    mutationFn: () =>
      apiFetch<OnboardingResponse>("/api/store/onboarding", {
        method: "POST",
        body: {
          store_name: storeName.trim(),
          phone: phone.trim(),
        },
        csrf: "admin",
      }),
    onSuccess: () => {
      router.replace("/store/admin");
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : "ساخت فروشگاه با خطا مواجه شد. لطفاً دوباره تلاش کنید.",
      );
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!storeName.trim()) {
      setErrorMsg("لطفاً نام فروشگاه خود را وارد کنید.");
      return;
    }
    if (phone.replace(/\D/g, "").length < 8) {
      setErrorMsg("لطفاً یک شماره تماس معتبر وارد کنید.");
      return;
    }
    onboardingMutation.mutate();
  }

  const session = meQuery.data;

  return (
    <AuthShell
      title="راه‌اندازی سریع فروشگاه"
      subtitle="۷ روز تست رایگان — فقط نام فروشگاه و شماره تماس را وارد کنید"
    >
      <div className="mb-5 rounded-lg border border-accent/40 bg-accent/10 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-bold text-accent">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          ایمیل تأییدشده حساب شما
        </span>
        <span dir="ltr" className="font-mono text-on-surface truncate">
          {session?.email ?? "در حال بررسی..."}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          id="store-name"
          label="نام فروشگاه یا گیم‌نت"
          placeholder="مثلاً: گیم‌زون تهران"
          value={storeName}
          onChange={(e) => setStoreName(e.target.value)}
          required
          autoFocus
        />

        <Input
          id="store-phone"
          label="شماره تماس"
          type="tel"
          dir="ltr"
          placeholder="09123456789"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="text-left"
          required
        />

        {errorMsg ? (
          <p className="rounded bg-error/15 border border-error/40 px-3 py-2 text-xs text-error">
            {errorMsg}
          </p>
        ) : null}

        <Button
          type="submit"
          size="lg"
          disabled={onboardingMutation.isPending || !session}
          className="w-full mt-1"
        >
          <Rocket className="h-4 w-4" />
          {onboardingMutation.isPending
            ? "در حال ساخت فروشگاه..."
            : "شروع ۷ روز تست رایگان و ورود به پنل"}
        </Button>

        <p className="text-[11px] text-on-surface-variant text-center leading-relaxed">
          ویترین اختصاصی شما بلافاصله ساخته می‌شود و تا ۷ روز بدون نیاز به پرداخت فعال خواهد بود.
        </p>
      </form>
    </AuthShell>
  );
}
