"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, KeyRound } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, translateApiError } from "@/lib/api";
import type { OkMessageResponse } from "@/lib/types";

const resetSchema = z
  .object({
    email: z.string().trim().email("ایمیل معتبر وارد کنید."),
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "کد تأیید باید دقیقاً ۶ رقم باشد."),
    new_password: z
      .string()
      .min(10, "رمز عبور جدید باید حداقل ۱۰ کاراکتر باشد.")
      .max(128, "رمز عبور جدید نباید بیشتر از ۱۲۸ کاراکتر باشد."),
    confirm_password: z.string(),
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: "تکرار رمز عبور مطابقت ندارد.",
    path: ["confirm_password"],
  });

type ResetFormValues = z.infer<typeof resetSchema>;

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") ?? "";

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetFormValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: {
      email: initialEmail,
      otp: "",
      new_password: "",
      confirm_password: "",
    },
  });

  const resetMutation = useMutation({
    mutationFn: (values: ResetFormValues) =>
      apiFetch<OkMessageResponse>("/api/auth/reset-password", {
        method: "POST",
        body: {
          email: values.email,
          otp: values.otp,
          new_password: values.new_password,
        },
        csrf: "none",
      }),
  });

  if (resetMutation.isSuccess) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-2.5 rounded bg-surface-container border border-success/40 px-3.5 py-3 text-xs text-on-surface leading-relaxed">
          <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
          <span>رمز عبور شما با موفقیت تغییر کرد. حالا می‌توانید وارد پنل شوید.</span>
        </div>
        <Link href="/login">
          <Button size="lg" className="w-full">
            ورود به پنل مدیریت
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit((values) => resetMutation.mutate(values))}
      className="flex flex-col gap-4"
      noValidate
    >
      {resetMutation.isError ? (
        <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3 py-2.5 text-xs text-on-error-container">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
          <span>{translateApiError(resetMutation.error)}</span>
        </div>
      ) : null}

      <Input
        label="ایمیل حساب کاربری"
        htmlFor="email"
        type="email"
        dir="ltr"
        autoComplete="email"
        placeholder="owner@example.com"
        error={errors.email?.message}
        {...register("email")}
      />

      <Input
        label="کد تأیید ۶ رقمی"
        htmlFor="otp"
        type="text"
        inputMode="numeric"
        maxLength={6}
        dir="ltr"
        placeholder="123456"
        className="tracking-[0.4em] text-center font-semibold"
        error={errors.otp?.message}
        {...register("otp")}
      />

      <Input
        label="رمز عبور جدید"
        htmlFor="new_password"
        type="password"
        dir="ltr"
        autoComplete="new-password"
        placeholder="حداقل ۱۰ کاراکتر"
        error={errors.new_password?.message}
        {...register("new_password")}
      />

      <Input
        label="تکرار رمز عبور جدید"
        htmlFor="confirm_password"
        type="password"
        dir="ltr"
        autoComplete="new-password"
        placeholder="تکرار رمز عبور"
        error={errors.confirm_password?.message}
        {...register("confirm_password")}
      />

      <Button
        type="submit"
        size="lg"
        loading={resetMutation.isPending}
        className="mt-2 w-full"
      >
        <KeyRound className="h-4 w-4" />
        تغییر رمز عبور
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="ثبت کد تأیید و تغییر رمز"
      subtitle="کد ۶ رقمی ارسال‌شده به ایمیل را وارد کرده و رمز عبور جدیدی انتخاب کنید."
      footer={
        <span>
          کد دریافت نکردید؟{" "}
          <Link
            href="/forgot-password"
            className="text-accent font-semibold hover:underline"
          >
            ارسال مجدد
          </Link>
        </span>
      }
    >
      <Suspense
        fallback={
          <div className="h-64 rounded bg-surface-container animate-pulse" />
        }
      >
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
