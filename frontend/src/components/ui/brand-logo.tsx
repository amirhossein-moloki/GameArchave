interface BrandLogoProps {
  subtitle?: string;
  compact?: boolean;
}

export function BrandLogo({ subtitle, compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <img
        src="/gamerack-logo.jpg"
        alt="GameRack"
        width={compact ? 32 : 36}
        height={compact ? 32 : 36}
        className={`rounded-md object-cover border border-white/10 shrink-0 ${compact ? "h-8 w-8" : "h-9 w-9"}`}
      />
      <span className="flex flex-col leading-none">
        <span
          className={`font-display tracking-normal text-on-surface ${
            compact ? "text-lg" : "text-xl"
          }`}
        >
          گیم‌رک
        </span>
        {subtitle ? (
          <span className="text-[11px] font-medium text-on-surface-variant mt-0.5">
            {subtitle}
          </span>
        ) : (
          <span
            dir="ltr"
            className="text-[10px] font-bold tracking-wider text-accent mt-0.5"
          >
            GameRack
          </span>
        )}
      </span>
    </span>
  );
}
