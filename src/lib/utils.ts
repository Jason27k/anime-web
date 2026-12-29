import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * A Clerk avatar URL resized by Clerk's image CDN to `px` CSS pixels (at 2x
 * for high-DPI screens). The original upload can be over 1000px square.
 */
export function sizedAvatar(
  url: string | undefined,
  px: number,
): string | undefined {
  if (!url) return url;
  const size = String(px * 2);
  try {
    const u = new URL(url);
    u.searchParams.set("width", size);
    u.searchParams.set("height", size);
    u.searchParams.set("fit", "crop");
    u.searchParams.set("quality", "80");
    return u.toString();
  } catch {
    return url;
  }
}
