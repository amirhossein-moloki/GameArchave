const numberFormatter = new Intl.NumberFormat("fa-IR");
const jalaliFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "long",
  day: "numeric",
});

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export function formatToman(amount: number): string {
  if (amount <= 0) return "رایگان / تماس بگیرید";
  return `${numberFormatter.format(amount)} تومان`;
}

export function formatJalaliDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return jalaliFormatter.format(date);
}

export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const trimmed = path.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/media/") ||
    trimmed.startsWith("/")
  ) {
    return trimmed;
  }
  return `/media/${trimmed.replace(/^\/+/, "")}`;
}

export function embedVideoUrl(
  provider: string | null | undefined,
  embedId: string | null | undefined,
): string | null {
  if (!provider || !embedId) return null;
  switch (provider.toLowerCase()) {
    case "youtube":
      return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(embedId)}`;
    case "vimeo":
      return `https://player.vimeo.com/video/${encodeURIComponent(embedId)}`;
    case "aparat":
      return `https://www.aparat.com/video/video/embed/videohash/${encodeURIComponent(embedId)}/vt/frame`;
    default:
      return null;
  }
}

