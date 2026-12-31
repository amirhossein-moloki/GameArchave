import { Image as ImageIcon } from "lucide-react";
import type { Metadata } from "next";
import { blogMediaUrl, fetchGalleryItems } from "@/lib/blog-api";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "گالری تصاویر",
  description: "گالری تصاویر، اسکرین‌شات‌ها و آرت‌ورک‌های منتخب بازی‌های PlayStation در مجله گیم‌رک.",
};

export default async function MagGalleryPage() {
  const items = await fetchGalleryItems();

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-2 border-b border-outline-variant pb-5">
        <h1 className="font-display text-3xl sm:text-4xl text-on-surface flex items-center gap-2.5">
          <ImageIcon className="h-7 w-7 text-accent" />
          گالری تصاویر مجله
        </h1>
        <p className="text-sm text-on-surface-variant">
          تصاویر برگزیده، رویدادها و آرت‌ورک‌های دنیای بازی.
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-10 text-center text-sm text-on-surface-variant">
          هنوز تصویری در گالری ثبت نشده است.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => {
            const src = blogMediaUrl(item.image);
            if (!src) return null;
            const figure = (
              <figure className="group rounded-md overflow-hidden bg-surface-low border border-outline-variant hover:border-accent/60 transition-colors">
                <div className="aspect-[16/10] bg-surface-lowest overflow-hidden">
                  <img
                    src={src}
                    alt={item.caption ?? "تصویر گالری گیم‌رک"}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                {item.caption ? (
                  <figcaption className="p-3 text-xs text-on-surface-variant">
                    {item.caption}
                  </figcaption>
                ) : null}
              </figure>
            );
            return item.link ? (
              <a key={item.id} href={item.link} target="_blank" rel="noreferrer">
                {figure}
              </a>
            ) : (
              <div key={item.id}>{figure}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
