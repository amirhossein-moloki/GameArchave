import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/seo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${BRAND.nameFa} — ${BRAND.nameEn}`,
    short_name: BRAND.nameEn,
    description: BRAND.defaultDescription,
    start_url: "/",
    display: "standalone",
    background_color: "#0B0E11",
    theme_color: "#0B0E11",
    lang: "fa",
    dir: "rtl",
    icons: [
      {
        src: "/icon.png",
        sizes: "128x128",
        type: "image/png",
      },
      {
        src: "/gamerack-logo.jpg",
        sizes: "1024x1024",
        type: "image/jpeg",
      },
    ],
  };
}
