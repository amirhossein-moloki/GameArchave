export type MessengerKey = "telegram" | "whatsapp" | "bale" | "rubika";

export interface MessengerOption {
  key: MessengerKey;
  label: string;
  placeholder: string;
  badgeColor: string;
  supportsPrefill: boolean;
}

export const MESSENGER_OPTIONS: MessengerOption[] = [
  {
    key: "whatsapp",
    label: "واتساپ",
    placeholder: "09123456789 یا 989123456789",
    badgeColor: "#25D366",
    supportsPrefill: true,
  },
  {
    key: "telegram",
    label: "تلگرام",
    placeholder: "@your_store یا 09123456789",
    badgeColor: "#229ED9",
    supportsPrefill: true,
  },
  {
    key: "bale",
    label: "بله",
    placeholder: "your_store یا 09123456789",
    badgeColor: "#00B69E",
    supportsPrefill: false,
  },
  {
    key: "rubika",
    label: "روبیکا",
    placeholder: "@your_store یا 09123456789",
    badgeColor: "#8E44AD",
    supportsPrefill: false,
  },
];

function normalizeIranPhoneDigits(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("09")) {
    return `98${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith("989")) {
    return digits;
  }
  if (digits.length >= 10 && digits.length <= 15 && /^\+?[\d\s\-()]+$/.test(raw.trim())) {
    return digits;
  }
  return null;
}

export function buildMessengerUrl(
  key: MessengerKey,
  rawTarget: string,
  text: string,
): string | null {
  const trimmed = rawTarget.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }

  const encoded = encodeURIComponent(text);
  const phone = normalizeIranPhoneDigits(trimmed);
  const handle = trimmed.replace(/^@+/, "");

  switch (key) {
    case "whatsapp":
      return phone
        ? `https://wa.me/${phone}?text=${encoded}`
        : `https://wa.me/${encodeURIComponent(handle)}?text=${encoded}`;
    case "telegram":
      return phone
        ? `https://t.me/+${phone}?text=${encoded}`
        : `https://t.me/${encodeURIComponent(handle)}?text=${encoded}`;
    case "bale":
      return `https://ble.ir/${encodeURIComponent(phone ?? handle)}`;
    case "rubika":
      return `https://rubika.ir/${encodeURIComponent(handle)}`;
  }
}

export function getEnabledMessengers(
  socialLinks: Record<string, string> | undefined,
): Array<MessengerOption & { value: string }> {
  if (!socialLinks) return [];
  return MESSENGER_OPTIONS.flatMap((opt) => {
    const value = String(socialLinks[opt.key] ?? "").trim();
    const enabledFlag = socialLinks[`${opt.key}_enabled`];
    const isEnabled =
      enabledFlag === undefined ? value.length > 0 : enabledFlag === "true";
    if (!isEnabled || !value) return [];
    return [{ ...opt, value }];
  });
}
