"use client";

import { Check, Share2 } from "lucide-react";
import { useEffect, useState } from "react";

export function ReadingProgressBar() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      if (max <= 0) {
        setProgress(0);
        return;
      }
      setProgress(Math.min(100, Math.max(0, (window.scrollY / max) * 100)));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      aria-hidden
      className="fixed top-16 right-0 left-0 z-30 h-[2.5px] bg-transparent pointer-events-none"
    >
      <div
        className="h-full bg-gradient-to-l from-accent to-primary-container transition-[width] duration-75"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

export function CopyArticleLinkButton() {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable in insecure context
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 h-8 px-3 rounded bg-surface-container border border-outline-variant text-[11px] font-semibold text-on-surface hover:border-accent hover:text-accent transition-colors cursor-pointer"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-success" />
          کپی شد
        </>
      ) : (
        <>
          <Share2 className="h-3.5 w-3.5" />
          کپی لینک
        </>
      )}
    </button>
  );
}
