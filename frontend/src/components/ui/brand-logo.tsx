import { Gamepad2 } from "lucide-react";

interface BrandLogoProps {
  subtitle?: string;
  compact?: boolean;
}

export function BrandLogo({ subtitle, compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`inline-flex items-center justify-center rounded-md bg-primary-container text-white border border-accent/40 shrink-0 ${
          compact ? "h-8 w-8" : "h-9 w-9"
        }`}
      >
        <Gamepad2 className={compact ? "h-4.5 w-4.5" : "h-5 w-5"} strokeWidth={2.2} />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={`font-display tracking-normal text-on-surface ${
            compact ? "text-lg" : "text-xl"
          }`}
        >
          گیم‌لند
        </span>
        {subtitle ? (
          <span className="text-[11px] font-medium text-on-surface-variant mt-0.5">
            {subtitle}
          </span>
        ) : null}
      </span>
    </span>
  );
}
