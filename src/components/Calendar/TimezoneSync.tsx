"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { TZ_COOKIE } from "@/utils/timezone";

/**
 * Keeps the `tz` cookie in step with the browser's timezone so the server can
 * render the viewer's days directly on the next request. If the cookie was
 * set but stale (the viewer travelled), the page was rendered for the wrong
 * zone, so refresh it.
 */
export default function TimezoneSync() {
  const router = useRouter();

  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!tz) return;
    const current = document.cookie
      .split("; ")
      .find((c) => c.startsWith(`${TZ_COOKIE}=`))
      ?.slice(TZ_COOKIE.length + 1);
    const decoded = current ? decodeURIComponent(current) : undefined;
    if (decoded === tz) return;

    document.cookie = `${TZ_COOKIE}=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
    if (decoded !== undefined) router.refresh();
  }, [router]);

  return null;
}
