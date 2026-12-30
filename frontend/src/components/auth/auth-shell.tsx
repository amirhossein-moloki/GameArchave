import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ArrowRight, Lock } from "lucide-react";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between border-b border-outline-variant/60">
        <Link href="/" className="hover:opacity-90 transition-opacity">
          <BrandLogo subtitle="پنل فروشگاه و مدیران" compact />
        </Link>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-on-surface transition-colors"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          بازگشت به معرفی پلتفرم
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[440px] rounded-md bg-surface-low border border-outline-variant p-7 sm:p-9">
          <div className="mb-7 text-center flex flex-col items-center">
            <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-md bg-surface-container border border-outline-variant text-accent">
              <Lock className="h-5 w-5" />
            </span>
            <h1 className="font-display text-2xl sm:text-[30px] leading-snug text-on-surface">
              {title}
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-on-surface-variant leading-relaxed max-w-xs">
              {subtitle}
            </p>
          </div>

          {children}

          {footer ? (
            <div className="mt-6 pt-5 border-t border-outline-variant text-center text-xs text-on-surface-variant">
              {footer}
            </div>
          ) : null}
        </div>
      </main>

      <footer className="py-5 border-t border-outline-variant/60 text-center text-xs text-outline">
        © گیم‌لند — پلتفرم ویترین بازی‌های PS4 و PS5
      </footer>
    </div>
  );
}
