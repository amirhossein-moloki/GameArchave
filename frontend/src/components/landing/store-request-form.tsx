"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { apiFetch, translateApiError } from "@/lib/api";
import type { StoreRequest, SubmitStoreRequestInput } from "@/lib/types";

const storeRequestSchema = z.object({
  store_name: z.string().trim().min(2, "نام فروشگاه را وارد کنید."),
  owner_name: z.string().trim().min(2, "نام و نام خانوادگی را وارد کنید."),
  phone: z
    .string()
    .trim()
    .min(8, "شماره تماس معتبر وارد کنید.")
    .max(20, "شماره تماس طولانی است."),
  email: z.string().trim().email("ایمیل معتبر وارد کنید."),
  city: z.string().trim().optional(),
  note: z.string().trim().max(1000, "توضیحات نباید بیشتر از ۱۰۰۰ کاراکتر باشد.").optional(),
});

export function StoreRequestForm() {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SubmitStoreRequestInput>({
    resolver: zodResolver(storeRequestSchema),
    defaultValues: {
      store_name: "",
      owner_name: "",
      phone: "",
      email: "",
      city: "",
      note: "",
    },
  });

  const submitMutation = useMutation({
    mutationFn: (data: SubmitStoreRequestInput) =>
      apiFetch<StoreRequest>("/api/store-requests", {
        method: "POST",
        body: data,
        csrf: "none",
      }),
    onSuccess: () => reset(),
  });

  if (submitMutation.isSuccess) {
    return (
      <div className="rounded-md bg-surface-container border border-success/40 p-6 sm:p-8 text-center">
        <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h3 className="text-lg font-bold text-on-surface">
          درخواست شما با موفقیت ثبت شد
        </h3>
        <p className="mt-2 text-sm text-on-surface-variant max-w-md mx-auto leading-relaxed">
          تیم گیم‌لند درخواست راه‌اندازی فروشگاه شما را بررسی کرده و در کوتاه‌ترین زمان با شما تماس می‌گیرد.
        </p>
        <Button
          variant="secondary"
          className="mt-5"
          onClick={() => submitMutation.reset()}
        >
          ثبت درخواست جدید
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit((values) => submitMutation.mutate(values))}
      className="rounded-md bg-surface-low border border-outline-variant p-6 sm:p-8 flex flex-col gap-4"
      noValidate
    >
      {submitMutation.isError ? (
        <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3 py-2.5 text-xs text-on-error-container">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
          <span>{translateApiError(submitMutation.error)}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="نام فروشگاه *"
          htmlFor="store_name"
          placeholder="مثلاً: گیم‌سنتر آلفا"
          error={errors.store_name?.message}
          {...register("store_name")}
        />
        <Input
          label="نام مدیر فروشگاه *"
          htmlFor="owner_name"
          placeholder="نام و نام خانوادگی"
          error={errors.owner_name?.message}
          {...register("owner_name")}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="شماره تماس *"
          htmlFor="phone"
          type="tel"
          dir="ltr"
          placeholder="09123456789"
          error={errors.phone?.message}
          {...register("phone")}
        />
        <Input
          label="ایمیل *"
          htmlFor="email"
          type="email"
          dir="ltr"
          placeholder="owner@example.com"
          error={errors.email?.message}
          {...register("email")}
        />
      </div>

      <Input
        label="شهر"
        htmlFor="city"
        placeholder="تهران، اصفهان، مشهد..."
        error={errors.city?.message}
        {...register("city")}
      />

      <Textarea
        label="توضیحات تکمیلی"
        htmlFor="note"
        placeholder="تعداد تقریبی بازی‌ها، آدرس صفحه اینستاگرام یا نیازهای خاص فروشگاه..."
        error={errors.note?.message}
        {...register("note")}
      />

      <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-xs text-outline">
          اطلاعات شما فقط برای راه‌اندازی و هماهنگی حساب فروشگاه استفاده می‌شود.
        </p>
        <Button
          type="submit"
          size="lg"
          loading={submitMutation.isPending}
          className="sm:w-auto w-full"
        >
          <Send className="h-4 w-4" />
          ثبت درخواست راه‌اندازی
        </Button>
      </div>
    </form>
  );
}
