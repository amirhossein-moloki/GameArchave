import { RefreshCw, ShieldCheck, Store, User } from "lucide-react";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";

interface StoreUnavailableProps {
  status?: number;
  storeSlug?: string;
}

export function StoreUnavailable({ status, storeSlug }: StoreUnavailableProps) {
  const isNotFound = status === 404;

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      <header className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between border-b border-outline-variant/60">
        <Link href="/">
          <BrandLogo subtitle="ویترین آنلاین فروشگاه‌های بازی" compact />
        </Link>
        <Link
          href="/"
          className="text-xs font-semibold text-accent hover:underline"
        >
          درباره پلتفرم گیم‌لند
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[560px] rounded-md bg-surface-low border border-outline-variant p-7 sm:p-10 text-center">
          <div className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-md bg-surface-container border border-outline-variant text-accent">
            <Store className="h-6 w-6" />
          </div>

          <div>
            <span className="inline-block rounded bg-surface-container border border-outline-variant px-2.5 py-1 text-[11px] font-bold text-accent">
              وضعیت ویترین فروشگاه
            </span>
          </div>

          <h1 className="mt-4 font-display text-3xl sm:text-4xl text-on-surface leading-tight">
            {isNotFound
              ? "فروشگاه موردنظر پیدا نشد"
              : "این فروشگاه موقتاً در دسترس نیست"}
          </h1>

          <p className="mt-3 text-sm text-on-surface-variant leading-relaxed">
            {isNotFound
              ? "آدرس واردشده متعلق به هیچ فروشگاه فعالی در گیم‌لند نیست. لطفاً نشانی فروشگاه را بررسی کنید."
              : "اشتراک ویترین آنلاین این فروشگاه در حال حاضر به پایان رسیده یا صفحه آن به‌صورت موقت توسط مدیریت غیرفعال شده است."}
          </p>

          {storeSlug ? (
            <p
              dir="ltr"
              className="mt-3 inline-block rounded bg-surface-lowest border border-outline-variant px-3 py-1 text-[11px] font-mono text-outline"
            >
              /{storeSlug}
            </p>
          ) : null}

          <div className="mt-6 rounded-md bg-surface-container/60 border border-outline-variant divide-y divide-outline-variant text-right">
            <div className="flex items-start gap-3 p-4">
              <User className="h-4.5 w-4.5 text-accent shrink-0 mt-0.5" />
              <div>
                <h2 className="text-xs font-extrabold text-on-surface">
                  مشتری گرامی
                </h2>
                <p className="mt-1 text-xs text-on-surface-variant leading-relaxed">
                  برای اطلاع از موجودی بازی‌های PS4 و PS5 می‌توانید به‌صورت حضوری یا از طریق تماس با فروشگاه در ارتباط باشید.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-4">
              <ShieldCheck className="h-4.5 w-4.5 text-accent shrink-0 mt-0.5" />
              <div>
                <h2 className="text-xs font-extrabold text-on-surface">
                  صاحب فروشگاه هستید؟
                </h2>
                <p className="mt-1 text-xs text-on-surface-variant leading-relaxed">
                  با ورود به پنل مدیریت و تمدید اشتراک، ویترین فروشگاه شما بلافاصله و بدون تغییر در اطلاعات بازی‌ها دوباره فعال می‌شود.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/login" className="w-full sm:w-auto">
              <Button size="lg" className="w-full">
                <RefreshCw className="h-4 w-4" />
                ورود و تمدید اشتراک فروشگاه
              </Button>
            </Link>
            <Link href="/" className="w-full sm:w-auto">
              <Button variant="secondary" size="lg" className="w-full">
                بازگشت به صفحه اصلی گیم‌لند
              </Button>
            </Link>
          </div>
        </div>
      </main>

      <footer className="py-5 border-t border-outline-variant/60 text-center text-xs text-outline">
        گیم‌لند — پلتفرم ویترین دیجیتال فروشگاه‌های بازی
      </footer>
    </div>
  );
}
