"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, translateApiError } from "@/lib/api";
import type { ForgotPasswordInput, OkMessageResponse } from "@/lib/types";

const forgotSchema = z.object({
  email: z.string().trim().email("ایمیل معتبر وارد کنید."),
});

export default function ForgotPasswordPage() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: "" },
  });

  const forgotMutation = useMutation({
    mutationFn: (data: ForgotPasswordInput) =>
      apiFetch<OkMessageResponse>("/api/auth/forgot-password", {
        method: "POST",
        body: data,
        csrf: "none",
      }),
  });

  return (
    <AuthShell
      title="بازیابی رمز عبور"
      subtitle="ایمیل ثبت‌شده حساب خود را وارد کنید تا کد تأیید ۶ رقمی برایتان ارسال شود."
      footer={
        <Link href="/login" className="text-accent font-semibold hover:underline">
          بازگشت به صفحه ورود
        </Link>
      }
    >
      {forgotMutation.isSuccess ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-2.5 rounded bg-surface-container border border-success/40 px-3.5 py-3 text-xs text-on-surface leading-relaxed">
            <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
            <span>
              اگر حسابی با ایمیل{" "}
              <strong dir="ltr" className="text-accent">
                {getValues("email")}
              </strong>{" "}
              وجود داشته باشد، کد تأیید ۶ رقمی ارسال شده است.
            </span>
          </div>
          <Button
            size="lg"
            className="w-full"
            onClick={() =>
              router.push(
                `/reset-password?email=${encodeURIComponent(getValues("email"))}`,
              )
            }
          >
            ادامه و ثبت کد تأیید
          </Button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit((values) => forgotMutation.mutate(values))}
          className="flex flex-col gap-4"
          noValidate
        >
          {forgotMutation.isError ? (
            <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3 py-2.5 text-xs text-on-error-container">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
              <span>{translateApiError(forgotMutation.error)}</span>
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

          <Button
            type="submit"
            size="lg"
            loading={forgotMutation.isPending}
            className="mt-2 w-full"
          >
            <Mail className="h-4 w-4" />
            ارسال کد تأیید
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
