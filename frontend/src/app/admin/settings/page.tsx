"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { usePanelSession } from "@/components/panel/panel-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, translateApiError } from "@/lib/api";
import { formatJalaliDate } from "@/lib/format";
import type { AdminActivityLog, AdminUser, WebsiteSettings } from "@/lib/types";

export default function AdminSettingsPage() {
  const session = usePanelSession();
  const queryClient = useQueryClient();
  const [siteNameFa, setSiteNameFa] = useState("");
  const [gamesPerPage, setGamesPerPage] = useState("20");
  const [featuredLimit, setFeaturedLimit] = useState("6");
  const [maintenance, setMaintenance] = useState(false);
  const [newAdminUser, setNewAdminUser] = useState("");
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminPass, setNewAdminPass] = useState("");
  const [newAdminRole, setNewAdminRole] = useState("admin");
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: settings } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => apiFetch<WebsiteSettings>("/api/admin/settings", { csrf: "none" }),
  });

  const { data: admins = [] } = useQuery({
    queryKey: ["admin-users"],
    enabled: Boolean(session?.is_super_admin),
    queryFn: () => apiFetch<AdminUser[]>("/api/admin/admins", { csrf: "none" }),
  });

  const { data: activity } = useQuery({
    queryKey: ["admin-activity"],
    enabled: Boolean(session?.is_super_admin),
    queryFn: () =>
      apiFetch<{ items: AdminActivityLog[]; total: number }>("/api/admin/activity", {
        csrf: "none",
      }),
  });

  useEffect(() => {
    if (!settings) return;
    setSiteNameFa(settings.site_name_fa);
    setGamesPerPage(String(settings.games_per_page));
    setFeaturedLimit(String(settings.featured_limit));
    setMaintenance(settings.maintenance_mode);
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/admin/settings", {
        method: "PUT",
        body: {
          site_name_fa: siteNameFa,
          games_per_page: gamesPerPage,
          featured_limit: featuredLimit,
          maintenance_mode: maintenance ? "true" : "false",
        },
        csrf: "admin",
      }),
    onSuccess: () => {
      setErrorMsg(null);
      setNotice("تنظیمات پلتفرم ذخیره شد.");
      void queryClient.invalidateQueries({ queryKey: ["admin-settings"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const createAdminMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/admin/admins", {
        method: "POST",
        body: {
          username: newAdminUser.trim(),
          email: newAdminEmail.trim() || null,
          password: newAdminPass,
          role: newAdminRole,
          store_id: null,
        },
        csrf: "admin",
      }),
    onSuccess: () => {
      setNewAdminUser("");
      setNewAdminEmail("");
      setNewAdminPass("");
      setErrorMsg(null);
      setNotice("کاربر مدیر جدید اضافه شد.");
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const toggleAdminMutation = useMutation({
    mutationFn: (a: AdminUser) =>
      apiFetch(`/api/admin/admins/${a.id}`, {
        method: "PUT",
        body: {
          role: a.role,
          is_active: !a.is_active,
        },
        csrf: "admin",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
          کاربران مدیر، گزارش فعالیت‌ها و تنظیمات
        </h1>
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

      {/* Platform Settings */}
      <section className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-on-surface">تنظیمات عمومی پلتفرم</h2>
          <Button size="sm" loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            <Save className="h-3.5 w-3.5" />
            ذخیره تنظیمات
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input label="نام پلتفرم" htmlFor="set-name" value={siteNameFa} onChange={(e) => setSiteNameFa(e.target.value)} />
          <Input label="تعداد بازی در هر صفحه" htmlFor="set-gpp" dir="ltr" type="number" value={gamesPerPage} onChange={(e) => setGamesPerPage(e.target.value)} />
          <Input label="تعداد بازی ویژه" htmlFor="set-fl" dir="ltr" type="number" value={featuredLimit} onChange={(e) => setFeaturedLimit(e.target.value)} />
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-on-surface-variant cursor-pointer">
          <input
            type="checkbox"
            checked={maintenance}
            onChange={(e) => setMaintenance(e.target.checked)}
            className="accent-accent"
          />
          حالت تعمیر و نگهداری (Maintenance Mode)
        </label>
      </section>

      {session?.is_super_admin ? (
        <>
          {/* Admin Users */}
          <section className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
            <h2 className="text-lg font-extrabold text-on-surface">کاربران مدیر</h2>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
              <Input label="نام کاربری" htmlFor="ad-u" dir="ltr" value={newAdminUser} onChange={(e) => setNewAdminUser(e.target.value)} />
              <Input label="ایمیل" htmlFor="ad-e" dir="ltr" value={newAdminEmail} onChange={(e) => setNewAdminEmail(e.target.value)} />
              <Input label="رمز عبور (۱۰+)" htmlFor="ad-p" dir="ltr" type="password" value={newAdminPass} onChange={(e) => setNewAdminPass(e.target.value)} />
              <select
                value={newAdminRole}
                onChange={(e) => setNewAdminRole(e.target.value)}
                className="h-11 rounded bg-surface-lowest px-3 text-xs text-on-surface border border-outline-variant"
              >
                <option value="admin">admin</option>
                <option value="super_admin">super_admin</option>
              </select>
              <Button
                loading={createAdminMutation.isPending}
                disabled={!newAdminUser.trim() || newAdminPass.length < 10}
                onClick={() => createAdminMutation.mutate()}
              >
                افزودن مدیر
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm min-w-[520px]">
                <thead className="border-b border-outline-variant text-xs text-on-surface-variant">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">نام کاربری</th>
                    <th className="py-2.5 px-3 font-semibold">ایمیل</th>
                    <th className="py-2.5 px-3 font-semibold">نقش</th>
                    <th className="py-2.5 px-3 font-semibold">وضعیت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {admins.map((a) => (
                    <tr key={a.id}>
                      <td dir="ltr" className="py-2.5 px-3 text-xs font-bold text-on-surface text-right">{a.username}</td>
                      <td dir="ltr" className="py-2.5 px-3 text-xs text-on-surface-variant text-right">{a.email ?? "—"}</td>
                      <td className="py-2.5 px-3 text-xs text-accent">{a.role}</td>
                      <td className="py-2.5 px-3 text-xs">
                        <button
                          type="button"
                          onClick={() => toggleAdminMutation.mutate(a)}
                          className={`rounded px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                            a.is_active ? "bg-primary-container/60 text-white" : "bg-surface-high text-outline"
                          }`}
                        >
                          {a.is_active ? "فعال" : "غیرفعال"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Activity Logs */}
          <section className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-3">
            <h2 className="text-lg font-extrabold text-on-surface">گزارش فعالیت‌ها</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm min-w-[600px]">
                <thead className="border-b border-outline-variant text-xs text-on-surface-variant">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">زمان</th>
                    <th className="py-2.5 px-3 font-semibold">کاربر</th>
                    <th className="py-2.5 px-3 font-semibold">عملیات</th>
                    <th className="py-2.5 px-3 font-semibold">توضیح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {(activity?.items ?? []).map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-3 text-xs text-outline">{formatJalaliDate(log.created_at)}</td>
                      <td dir="ltr" className="py-2.5 px-3 text-xs text-on-surface text-right">{log.administrator_username ?? "system"}</td>
                      <td dir="ltr" className="py-2.5 px-3 text-xs text-accent text-right">{log.action}</td>
                      <td className="py-2.5 px-3 text-xs text-on-surface-variant">{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
