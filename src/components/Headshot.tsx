"use client";

import { useState } from "react";

/** A player's photo, or initials when there is none or it fails to load (the PWHL lacks some). */
export function Headshot({ src, name, size = 40, className = "" }: { src: string | null | undefined; name: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} onError={() => setFailed(true)} className={`shrink-0 rounded-full bg-soft object-cover ${className}`} style={{ width: size, height: size }} loading="lazy" />;
  }
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-soft text-xs font-semibold text-muted ${className}`} style={{ width: size, height: size }} aria-hidden>
      {initials}
    </span>
  );
}
