"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, KeyRound, LogIn, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, setAdminCsrfToken, translateApiError } from "@/lib/api";
import type { AdminSession, LoginInput } from "@/lib/types";

const loginSchema = z.object({
  username: z.string().trim().min(1, "نام کاربری یا ایمیل را وارد کنید."),
  password: z.string().min(1, "رمز عبور را وارد کنید."),
});

type AuthMode = "otp" | "password";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("otp");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpStep, setOtpStep] = useState<"email" | "code">("email");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  function redirectAfterLogin(session: AdminSession) {
    setAdminCsrfToken(session.csrf_token);
    if (session.role === "store_owner") {
      if (session.store_id) {
        router.replace("/store/admin");
      } else {
        router.replace("/store/setup");
      }
    } else {
      router.replace("/admin");
    }
  }

  const loginMutation = useMutation({
    mutationFn: (data: LoginInput) =>
      apiFetch<AdminSession>("/api/admin/login", {
        method: "POST",
        body: data,
        csrf: "none",
      }),
    onSuccess: redirectAfterLogin,
  });

  const requestOtpMutation = useMutation({
    mutationFn: (targetEmail: string) =>
      apiFetch<{ ok: boolean; message: string }>("/api/auth/email-otp/request", {
        method: "POST",
        body: { email: targetEmail },
        csrf: "none",
      }),
    onSuccess: () => {
      setOtpError(null);
      setOtpStep("code");
      setOtpNotice("کد ۶ رقمی تأیید به ایمیل شما ارسال شد.");
    },
    onError: (err) => {
      setOtpNotice(null);
      setOtpError(translateApiError(err));
    },
  });

  const verifyOtpMutation = useMutation({
    mutationFn: () =>
      apiFetch<AdminSession>("/api/auth/email-otp/verify", {
        method: "POST",
        body: { email: email.trim(), otp: otp.trim() },
        csrf: "none",
      }),
    onSuccess: redirectAfterLogin,
    onError: (err) => {
      setOtpNotice(null);
      setOtpError(translateApiError(err));
    },
  });

  function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = email.trim();
    if (!cleaned || !cleaned.includes("@") || !cleaned.includes(".")) {
      setOtpError("یک آدرس ایمیل (جیمیل) معتبر وارد کنید.");
      return;
    }
    setOtpError(null);
    requestOtpMutation.mutate(cleaned);
  }

  function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    const cleanedOtp = otp.trim();
    if (cleanedOtp !== "0" && !/^\d{6}$/.test(cleanedOtp)) {
      setOtpError("کد تأیید باید ۶ رقم عددی باشد.");
      return;
    }
    setOtpError(null);
    verifyOtpMutation.mutate();
  }

  return (
    <AuthShell
      title={mode === "otp" ? "ورود یا ثبت‌نام با جیمیل" : "ورود به پنل مدیریت"}
      subtitle={
        mode === "otp"
          ? "اگر قبلاً حساب دارید وارد می‌شوید؛ در غیر این صورت حساب فروشگاه شما خودکار ساخته می‌شود."
          : "صاحبان فروشگاه با ایمیل و مدیران پلتفرم با نام کاربری خود وارد شوند."
      }
      footer={
        <span>
          رمز عبور خود را فراموش کرده‌اید؟{" "}
          <Link
            href="/forgot-password"
            className="text-accent font-semibold hover:underline"
          >
            بازیابی دسترسی
          </Link>
        </span>
      }
    >
      {/* Mode toggle */}
      <div className="mb-5 grid grid-cols-2 gap-1.5 rounded bg-surface-lowest border border-outline-variant p-1">
        <button
          type="button"
          onClick={() => {
            setMode("otp");
            setOtpError(null);
          }}
          className={`flex items-center justify-center gap-1.5 rounded py-2 text-xs font-bold transition-colors cursor-pointer ${
            mode === "otp"
              ? "bg-primary-container text-white"
              : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <Mail className="h-3.5 w-3.5" />
          کد جیمیل (OTP)
        </button>
        <button
          type="button"
          onClick={() => setMode("password")}
          className={`flex items-center justify-center gap-1.5 rounded py-2 text-xs font-bold transition-colors cursor-pointer ${
            mode === "password"
              ? "bg-primary-container text-white"
              : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" />
          رمز عبور
        </button>
      </div>

      {mode === "otp" ? (
        otpStep === "email" ? (
          <form onSubmit={handleSendOtp} className="flex flex-col gap-4" noValidate>
            {otpError ? (
              <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3 py-2.5 text-xs text-on-error-container">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
                <span>{otpError}</span>
              </div>
            ) : null}

            <Input
              label="آدرس جیمیل / ایمیل"
              htmlFor="otp-email"
              type="email"
              dir="ltr"
              autoComplete="email"
              placeholder="you@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <Button
              type="submit"
              size="lg"
              loading={requestOtpMutation.isPending}
              className="mt-2 w-full"
            >
              <Mail className="h-4 w-4" />
              ارسال کد تأیید
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="flex flex-col gap-4" noValidate>
            {otpError ? (
              <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3 py-2.5 text-xs text-on-error-container">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
                <span>{otpError}</span>
              </div>
            ) : null}

            {otpNotice ? (
              <div className="flex items-start gap-2 rounded bg-surface-container border border-success/40 px-3 py-2.5 text-xs text-success">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{otpNotice}</span>
              </div>
            ) : null}

            <div className="flex items-center justify-between text-xs text-on-surface-variant">
              <span dir="ltr" className="font-mono text-on-surface truncate">
                {email}
              </span>
              <button
                type="button"
                onClick={() => {
                  setOtpStep("email");
                  setOtp("");
                  setOtpError(null);
                  setOtpNotice(null);
                }}
                className="text-accent font-semibold hover:underline shrink-0 cursor-pointer"
              >
                تغییر ایمیل
              </button>
            </div>

            <Input
              label="کد ۶ رقمی تأیید"
              htmlFor="otp-code"
              type="text"
              inputMode="numeric"
              dir="ltr"
              maxLength={6}
              autoComplete="one-time-code"
              placeholder="123456"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="text-center text-lg font-bold tracking-[0.4em]"
            />

            <Button
              type="submit"
              size="lg"
              loading={verifyOtpMutation.isPending}
              className="mt-2 w-full"
            >
              <LogIn className="h-4 w-4" />
              تأیید و ورود
            </Button>

            <button
              type="button"
              disabled={requestOtpMutation.isPending}
              onClick={() => requestOtpMutation.mutate(email.trim())}
              className="text-center text-xs font-semibold text-on-surface-variant hover:text-accent cursor-pointer disabled:opacity-50"
            >
              {requestOtpMutation.isPending ? "در حال ارسال..." : "ارسال مجدد کد"}
            </button>
          </form>
        )
      ) : (
        <form
          onSubmit={handleSubmit((values) => loginMutation.mutate(values))}
          className="flex flex-col gap-4"
          noValidate
        >
          {loginMutation.isError ? (
            <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3 py-2.5 text-xs text-on-error-container">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
              <span>{translateApiError(loginMutation.error)}</span>
            </div>
          ) : null}

          <Input
            label="نام کاربری یا ایمیل"
            htmlFor="username"
            type="text"
            dir="ltr"
            autoComplete="username"
            placeholder="owner@example.com"
            error={errors.username?.message}
            {...register("username")}
          />

          <Input
            label="رمز عبور"
            htmlFor="password"
            type="password"
            dir="ltr"
            autoComplete="current-password"
            placeholder="••••••••••"
            error={errors.password?.message}
            {...register("password")}
          />

          <Button
            type="submit"
            size="lg"
            loading={loginMutation.isPending}
            className="mt-2 w-full"
          >
            <LogIn className="h-4 w-4" />
            ورود به حساب
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
