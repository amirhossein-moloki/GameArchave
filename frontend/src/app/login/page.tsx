"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, LogIn } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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

export default function LoginPage() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  const loginMutation = useMutation({
    mutationFn: (data: LoginInput) =>
      apiFetch<AdminSession>("/api/admin/login", {
        method: "POST",
        body: data,
        csrf: "none",
      }),
    onSuccess: (session) => {
      setAdminCsrfToken(session.csrf_token);
      if (session.role === "store_owner") {
        router.replace("/store/admin");
      } else {
        router.replace("/admin");
      }
    },
  });

  return (
    <AuthShell
      title="ورود به پنل مدیریت"
      subtitle="صاحبان فروشگاه با ایمیل و مدیران پلتفرم با نام کاربری خود وارد شوند."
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
    </AuthShell>
  );
}
