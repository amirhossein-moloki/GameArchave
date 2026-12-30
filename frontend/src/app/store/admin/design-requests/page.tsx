"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Lock, Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { apiFetch, translateApiError } from "@/lib/api";
import { formatJalaliDate } from "@/lib/format";
import type { CustomDesignRequest, StoreDashboard } from "@/lib/types";

const requestSchema = z.object({
  title: z.string().trim().min(3, "عنوان درخواست را وارد کنید."),
  reference_url: z.string().trim().optional(),
  description: z.string().trim().min(10, "توضیحات کامل‌تری بنویسید."),
});

type RequestForm = z.infer<typeof requestSchema>;

const STATUS_LABELS: Record<string, string> = {
  pending: "در انتظار بررسی",
  in_progress: "در حال طراحی",
  approved: "تأییدشده",
  completed: "تکمیل و منتشرشده",
  rejected: "ردشده",
};

export default function StoreAdminDesignRequestsPage() {
  const queryClient = useQueryClient();

  const { data: dash } = useQuery({
    queryKey: ["store-dashboard"],
    queryFn: () => apiFetch<StoreDashboard>("/api/store/dashboard", { csrf: "none" }),
  });

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["store-design-requests"],
    queryFn: () =>
      apiFetch<CustomDesignRequest[]>("/api/store/design-requests", {
        csrf: "none",
      }),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RequestForm>({
    resolver: zodResolver(requestSchema),
    defaultValues: { title: "", reference_url: "", description: "" },
  });

  const createMutation = useMutation({
    mutationFn: (values: RequestForm) =>
      apiFetch<CustomDesignRequest>("/api/store/design-requests", {
        method: "POST",
        body: {
          title: values.title,
          description: values.description,
          reference_url: values.reference_url || null,
        },
        csrf: "admin",
      }),
    onSuccess: () => {
      reset();
      void queryClient.invalidateQueries({ queryKey: ["store-design-requests"] });
    },
  });

  const allowed = dash?.entitlements.allow_custom_design_request ?? false;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
          ایده‌ای فراتر از قالب‌های آماده دارید؟
        </h1>
        <p className="mt-1.5 text-sm text-on-surface-variant">
          درخواست طراحی بخش‌های جدید، لینک مرجع و تغییرات دلخواه خود را ثبت کنید و وضعیت بررسی آن را دنبال نمایید.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Right: Form matching Stitch _15 */}
        <form
          onSubmit={handleSubmit((values) => createMutation.mutate(values))}
          className="lg:col-span-5 rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-on-surface">
              ثبت درخواست طراحی جدید
            </h2>
            {!allowed ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-outline">
                <Lock className="h-3 w-3" />
                نیاز به پلن ویژه
              </span>
            ) : null}
          </div>

          {createMutation.isError ? (
            <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3 py-2 text-xs text-on-error-container">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
              <span>{translateApiError(createMutation.error)}</span>
            </div>
          ) : null}

          {createMutation.isSuccess ? (
            <div className="flex items-center gap-2 rounded bg-surface-container border border-success/40 px-3 py-2 text-xs text-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>درخواست طراحی با موفقیت ثبت شد.</span>
            </div>
          ) : null}

          <Input
            label="عنوان درخواست"
            htmlFor="dr-title"
            disabled={!allowed}
            placeholder="مثلاً: بخش معرفی پکیج‌های اکانت ظرفیتی"
            error={errors.title?.message}
            {...register("title")}
          />

          <Input
            label="لینک نمونه یا مرجع (اختیاری)"
            htmlFor="dr-url"
            dir="ltr"
            disabled={!allowed}
            placeholder="https://example.com"
            error={errors.reference_url?.message}
            {...register("reference_url")}
          />

          <Textarea
            label="توضیحات کامل"
            htmlFor="dr-desc"
            rows={4}
            disabled={!allowed}
            placeholder="توضیح دهید چه بخشی یا چه تغییری نیاز دارید..."
            error={errors.description?.message}
            {...register("description")}
          />

          <Button
            type="submit"
            size="lg"
            disabled={!allowed}
            loading={createMutation.isPending}
            className="w-full"
          >
            <Send className="h-4 w-4" />
            ارسال درخواست طراحی
          </Button>
        </form>

        {/* Left: Request list matching Stitch _15 */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <h2 className="text-base font-extrabold text-on-surface">
            وضعیت درخواست‌های ثبت‌شده
          </h2>

          {isLoading ? (
            <div className="h-40 rounded-md bg-surface-low animate-pulse" />
          ) : items.length === 0 ? (
            <div className="rounded-md bg-surface-low border border-outline-variant p-10 text-center text-xs text-outline">
              هنوز درخواست طراحی اختصاصی ثبت نشده است.
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="rounded-md bg-surface-low border border-outline-variant p-5 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-outline">
                    #{item.id} • {formatJalaliDate(item.created_at)}
                  </span>
                  <span className="rounded bg-primary-container/80 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    {STATUS_LABELS[item.status] ?? item.status}
                  </span>
                </div>
                <h3 className="text-sm font-extrabold text-on-surface">
                  {item.title}
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  {item.description}
                </p>
                {item.admin_note ? (
                  <div className="mt-2 rounded bg-surface-container border border-outline-variant px-3 py-2 text-xs text-accent">
                    پاسخ تیم فنی: {item.admin_note}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
