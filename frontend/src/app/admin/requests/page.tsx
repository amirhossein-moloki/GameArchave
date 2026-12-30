"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { useState } from "react";
import { apiFetch, translateApiError } from "@/lib/api";
import { formatJalaliDate } from "@/lib/format";
import type { CustomDesignRequest, StoreRequest } from "@/lib/types";

export default function AdminRequestsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"store" | "design">("store");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: storeRequests = [] } = useQuery({
    queryKey: ["admin-store-requests"],
    queryFn: () =>
      apiFetch<StoreRequest[]>("/api/admin/store-requests", { csrf: "none" }),
  });

  const { data: designRequests = [] } = useQuery({
    queryKey: ["admin-design-requests"],
    queryFn: () =>
      apiFetch<CustomDesignRequest[]>("/api/admin/design-requests", {
        csrf: "none",
      }),
  });

  const reviewStoreMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      apiFetch(`/api/admin/store-requests/${id}`, {
        method: "PATCH",
        body: { status },
        csrf: "admin",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-store-requests"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const reviewDesignMutation = useMutation({
    mutationFn: ({ id, status, admin_note }: { id: number; status: string; admin_note: string }) =>
      apiFetch(`/api/admin/design-requests/${id}`, {
        method: "PATCH",
        body: { status, admin_note },
        csrf: "admin",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-design-requests"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
          کارتابل درخواست‌ها
        </h1>
        <p className="mt-1.5 text-sm text-on-surface-variant">
          بررسی درخواست‌های راه‌اندازی فروشگاه جدید و سفارش‌های طراحی اختصاصی.
        </p>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("store")}
          className={`h-9 px-4 rounded text-xs font-bold border cursor-pointer ${
            tab === "store"
              ? "bg-accent text-on-primary border-accent"
              : "bg-surface-low text-on-surface-variant border-outline-variant"
          }`}
        >
          درخواست‌های راه‌اندازی فروشگاه ({storeRequests.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("design")}
          className={`h-9 px-4 rounded text-xs font-bold border cursor-pointer ${
            tab === "design"
              ? "bg-accent text-on-primary border-accent"
              : "bg-surface-low text-on-surface-variant border-outline-variant"
          }`}
        >
          درخواست‌های طراحی اختصاصی ({designRequests.length})
        </button>
      </div>

      {errorMsg ? (
        <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3.5 py-2.5 text-xs text-on-error-container">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {tab === "store" ? (
        <div className="flex flex-col gap-3">
          {storeRequests.length === 0 ? (
            <div className="rounded-md bg-surface-low border border-outline-variant p-10 text-center text-xs text-outline">
              درخواست جدیدی ثبت نشده است.
            </div>
          ) : (
            storeRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-md bg-surface-low border border-outline-variant p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-on-surface">{req.store_name}</h3>
                    <span className="text-[11px] text-outline">{formatJalaliDate(req.created_at)}</span>
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    {req.owner_name} • <span dir="ltr">{req.phone}</span> • <span dir="ltr">{req.email}</span>
                    {req.city ? ` • ${req.city}` : ""}
                  </p>
                  {req.note ? <p className="text-xs text-outline mt-1">{req.note}</p> : null}
                </div>

                <select
                  value={req.status}
                  onChange={(e) => reviewStoreMutation.mutate({ id: req.id, status: e.target.value })}
                  className="h-9 rounded bg-surface-container px-3 text-xs font-semibold text-on-surface border border-outline-variant shrink-0"
                >
                  <option value="pending">در انتظار بررسی</option>
                  <option value="contacted">تماس گرفته شده</option>
                  <option value="approved">تأییدشده</option>
                  <option value="rejected">ردشده</option>
                </select>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {designRequests.length === 0 ? (
            <div className="rounded-md bg-surface-low border border-outline-variant p-10 text-center text-xs text-outline">
              درخواست طراحی اختصاصی ثبت نشده است.
            </div>
          ) : (
            designRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-md bg-surface-low border border-outline-variant p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-on-surface">{req.title}</h3>
                    <span className="rounded bg-surface-container px-2 py-0.5 text-[10px] text-accent">
                      {req.store_name_fa ?? req.store_slug}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant leading-relaxed">{req.description}</p>
                </div>

                <select
                  value={req.status}
                  onChange={(e) =>
                    reviewDesignMutation.mutate({
                      id: req.id,
                      status: e.target.value,
                      admin_note: req.admin_note,
                    })
                  }
                  className="h-9 rounded bg-surface-container px-3 text-xs font-semibold text-on-surface border border-outline-variant shrink-0"
                >
                  <option value="pending">در انتظار بررسی</option>
                  <option value="in_progress">در حال طراحی</option>
                  <option value="approved">تأییدشده</option>
                  <option value="completed">تکمیل‌شده</option>
                  <option value="rejected">ردشده</option>
                </select>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
