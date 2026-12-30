"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, KeyRound, X } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, translateApiError } from "@/lib/api";

const changePwSchema = z
  .object({
    current_password: z.string().min(1, "رمز عبور فعلی را وارد کنید."),
    new_password: z
      .string()
      .min(10, "رمز عبور جدید باید حداقل ۱۰ کاراکتر باشد.")
      .max(128, "رمز عبور جدید نباید بیشتر از ۱۲۸ کاراکتر باشد."),
    confirm_password: z.string(),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: "تکرار رمز عبور جدید مطابقت ندارد.",
    path: ["confirm_password"],
  });

type FormValues = z.infer<typeof changePwSchema>;

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({ open, onClose }: ChangePasswordModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(changePwSchema),
    defaultValues: { current_password: "", new_password: "", confirm_password: "" },
  });

  const mutation = useMutation({
    mutationFn: (values: FormValues) =>
      apiFetch("/api/admin/change-password", {
        method: "POST",
        body: {
          current_password: values.current_password,
          new_password: values.new_password,
        },
        csrf: "admin",
      }),
    onSuccess: () => {
      reset();
    },
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-[420px] rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4.5 w-4.5 text-accent" />
            <h2 className="text-base font-extrabold text-on-surface">
              تغییر رمز عبور
            </h2>
          </div>
          <button
            type="button"
            aria-label="بستن"
            onClick={() => {
              mutation.reset();
              onClose();
            }}
            className="text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {mutation.isSuccess ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2 rounded bg-surface-container border border-success/40 px-3 py-3 text-xs text-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>رمز عبور با موفقیت تغییر کرد و سایر نشست‌ها بسته شدند.</span>
            </div>
            <Button
              onClick={() => {
                mutation.reset();
                onClose();
              }}
            >
              بستن
            </Button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit((values) => mutation.mutate(values))}
            className="flex flex-col gap-3.5"
            noValidate
          >
            {mutation.isError ? (
              <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3 py-2 text-xs text-on-error-container">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
                <span>{translateApiError(mutation.error)}</span>
              </div>
            ) : null}

            <Input
              label="رمز عبور فعلی"
              htmlFor="cp-cur"
              type="password"
              dir="ltr"
              error={errors.current_password?.message}
              {...register("current_password")}
            />

            <Input
              label="رمز عبور جدید"
              htmlFor="cp-new"
              type="password"
              dir="ltr"
              placeholder="حداقل ۱۰ کاراکتر"
              error={errors.new_password?.message}
              {...register("new_password")}
            />

            <Input
              label="تکرار رمز عبور جدید"
              htmlFor="cp-confirm"
              type="password"
              dir="ltr"
              error={errors.confirm_password?.message}
              {...register("confirm_password")}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={onClose}>
                انصراف
              </Button>
              <Button type="submit" loading={mutation.isPending}>
                ذخیره رمز جدید
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
