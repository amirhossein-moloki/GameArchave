"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, ExternalLink, Plus, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, translateApiError } from "@/lib/api";
import { formatJalaliDate, formatNumber } from "@/lib/format";
import type { StoreRecord, SubscriptionPlan } from "@/lib/types";

export default function AdminStoresPage() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [slug, setSlug] = useState("");
  const [nameFa, setNameFa] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [planId, setPlanId] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [renewTarget, setRenewTarget] = useState<StoreRecord | null>(null);
  const [renewPlanId, setRenewPlanId] = useState("");
  const [renewRef, setRenewRef] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: stores = [], isLoading } = useQuery({
    queryKey: ["admin-stores"],
    queryFn: () => apiFetch<StoreRecord[]>("/api/admin/stores", { csrf: "none" }),
  });

  const { data: plans = [] } = useQuery({
    queryKey: ["public-plans"],
    queryFn: () => apiFetch<SubscriptionPlan[]>("/api/plans", { csrf: "none" }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<StoreRecord>("/api/admin/stores", {
        method: "POST",
        body: {
          slug: slug.trim(),
          name_fa: nameFa.trim(),
          name_en: nameEn.trim(),
          plan_id: Number(planId || plans[0]?.id),
          owner_email: ownerEmail.trim(),
          owner_password: ownerPassword,
        },
        csrf: "admin",
      }),
    onSuccess: () => {
      setShowCreate(false);
      setSlug("");
      setNameFa("");
      setNameEn("");
      setOwnerEmail("");
      setOwnerPassword("");
      setErrorMsg(null);
      setNotice("فروشگاه جدید با موفقیت ایجاد شد.");
      void queryClient.invalidateQueries({ queryKey: ["admin-stores"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const renewMutation = useMutation({
    mutationFn: (store: StoreRecord) =>
      apiFetch<StoreRecord>(`/api/admin/stores/${store.id}/renew`, {
        method: "POST",
        body: {
          plan_id: Number(renewPlanId || store.current_plan_id || plans[0]?.id),
          idempotency_key: `renew-${store.id}-${Date.now()}`,
          reference_code: renewRef.trim(),
          payment_method: "manual",
        },
        csrf: "admin",
      }),
    onSuccess: () => {
      setRenewTarget(null);
      setRenewRef("");
      setErrorMsg(null);
      setNotice("اشتراک فروشگاه با موفقیت تمدید شد.");
      void queryClient.invalidateQueries({ queryKey: ["admin-stores"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, is_active, subscription_status }: { id: number; is_active: boolean; subscription_status: string }) =>
      apiFetch(`/api/admin/stores/${id}/status`, {
        method: "PATCH",
        body: { is_active, subscription_status },
        csrf: "admin",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-stores"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
            مدیریت فروشگاه‌ها و تمدید اشتراک
          </h1>
          <p className="mt-1.5 text-sm text-on-surface-variant">
            ایجاد فروشگاه جدید، فعال/غیرفعال‌سازی و ثبت تمدید اشتراک با `idempotency_key`.
          </p>
        </div>

        <Button onClick={() => setShowCreate((v) => !v)}>
          <Plus className="h-4 w-4" />
          ایجاد فروشگاه جدید
        </Button>
      </div>

      {errorMsg ? (
        <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3.5 py-2.5 text-xs text-on-error-container">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {notice ? (
        <div className="flex items-center gap-2 rounded bg-surface-container border border-success/40 px-3.5 py-2.5 text-xs text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {showCreate ? (
        <div className="rounded-md bg-surface-low border border-accent/50 p-6 flex flex-col gap-4">
          <h2 className="text-base font-extrabold text-on-surface">اطلاعات فروشگاه جدید</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="نام فارسی" htmlFor="st-fa" value={nameFa} onChange={(e) => setNameFa(e.target.value)} />
            <Input label="نام انگلیسی" htmlFor="st-en" dir="ltr" value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
            <Input label="نامک (Slug)" htmlFor="st-slug" dir="ltr" value={slug} onChange={(e) => setSlug(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="ایمیل مدیر فروشگاه" htmlFor="st-em" dir="ltr" type="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} />
            <Input label="رمز عبور اولیه (حداقل ۱۰ کاراکتر)" htmlFor="st-pw" dir="ltr" type="password" value={ownerPassword} onChange={(e) => setOwnerPassword(e.target.value)} />
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-on-surface-variant">پلن اشتراک</label>
              <select
                value={planId || String(plans[0]?.id ?? "")}
                onChange={(e) => setPlanId(e.target.value)}
                className="h-11 rounded bg-surface-lowest px-3 text-xs text-on-surface border border-outline-variant"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name_fa}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowCreate(false)}>
              انصراف
            </Button>
            <Button loading={createMutation.isPending} onClick={() => createMutation.mutate()}>
              ثبت فروشگاه
            </Button>
          </div>
        </div>
      ) : null}

      {renewTarget ? (
        <div className="rounded-md bg-surface-low border border-accent p-5 flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1">
            <p className="text-xs font-bold text-accent mb-2">
              تمدید اشتراک: {renewTarget.name_fa}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={renewPlanId || String(renewTarget.current_plan_id ?? plans[0]?.id ?? "")}
                onChange={(e) => setRenewPlanId(e.target.value)}
                className="h-11 rounded bg-surface-lowest px-3 text-xs text-on-surface border border-outline-variant"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name_fa}
                  </option>
                ))}
              </select>
              <Input
                label="کد پیگیری پرداخت"
                htmlFor="rn-ref"
                dir="ltr"
                value={renewRef}
                onChange={(e) => setRenewRef(e.target.value)}
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setRenewTarget(null)}>
              انصراف
            </Button>
            <Button loading={renewMutation.isPending} onClick={() => renewMutation.mutate(renewTarget)}>
              تأیید تمدید
            </Button>
          </div>
        </div>
      ) : null}

      <div className="rounded-md bg-surface-low border border-outline-variant overflow-x-auto">
        <table className="w-full text-right text-sm min-w-[760px]">
          <thead className="border-b border-outline-variant bg-surface-container/60 text-xs text-on-surface-variant">
            <tr>
              <th className="py-3 px-4 font-semibold">فروشگاه</th>
              <th className="py-3 px-4 font-semibold">پلن</th>
              <th className="py-3 px-4 font-semibold">باقی‌مانده / انقضا</th>
              <th className="py-3 px-4 font-semibold">وضعیت</th>
              <th className="py-3 px-4 font-semibold text-left">عملیات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-xs text-outline">
                  در حال بارگذاری...
                </td>
              </tr>
            ) : (
              stores.map((st) => (
                <tr key={st.id} className="hover:bg-surface-container/35">
                  <td className="py-3 px-4">
                    <p className="text-sm font-bold text-on-surface">{st.name_fa}</p>
                    <p dir="ltr" className="text-[11px] font-mono text-outline text-right">
                      /{st.slug}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-xs text-on-surface-variant">
                    {st.plan?.name_fa ?? "—"}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <p className="font-bold text-accent">
                      {formatNumber(st.remaining_days)} روز
                    </p>
                    <p className="text-[11px] text-outline">
                      {formatJalaliDate(st.subscription_expires_at)}
                    </p>
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() =>
                        statusMutation.mutate({
                          id: st.id,
                          is_active: !st.is_active,
                          subscription_status: !st.is_active ? "active" : "suspended",
                        })
                      }
                      className={`h-7 px-2.5 rounded text-[11px] font-bold border cursor-pointer ${
                        st.is_active
                          ? "bg-primary-container/60 text-white border-accent/40"
                          : "bg-error-container/50 text-error border-error/40"
                      }`}
                    >
                      {st.is_active ? "فعال" : "غیرفعال"}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-left">
                    <div className="inline-flex items-center gap-2">
                      <Link href={`/admin/stores/${st.id}/billing`}>
                        <Button variant="secondary" size="sm">
                          سوابق مالی
                        </Button>
                      </Link>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setRenewTarget(st);
                          setRenewPlanId(String(st.current_plan_id ?? plans[0]?.id ?? ""));
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        تمدید
                      </Button>
                      <Link href={`/${st.slug}`} target="_blank">
                        <Button variant="ghost" size="sm">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
