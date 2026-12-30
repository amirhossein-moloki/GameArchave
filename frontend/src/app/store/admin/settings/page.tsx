"use client";

import { KeyRound } from "lucide-react";
import { useState } from "react";
import { ChangePasswordModal } from "@/components/panel/change-password-modal";
import { usePanelSession } from "@/components/panel/panel-shell";
import { Button } from "@/components/ui/button";

export default function StoreAdminSettingsPage() {
  const session = usePanelSession();
  const [pwOpen, setPwOpen] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
          تنظیمات حساب و امنیت
        </h1>
        <p className="mt-1.5 text-sm text-on-surface-variant">
          اطلاعات حساب مدیر فروشگاه و تغییر رمز عبور.
        </p>
      </div>

      <div className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-bold text-on-surface">
            حساب کاربری: {session?.username}
          </p>
          <p dir="ltr" className="text-xs text-outline text-right">
            {session?.email ?? "—"}
          </p>
        </div>

        <Button onClick={() => setPwOpen(true)}>
          <KeyRound className="h-4 w-4" />
          تغییر رمز عبور
        </Button>
      </div>

      <ChangePasswordModal open={pwOpen} onClose={() => setPwOpen(false)} />
    </div>
  );
}
