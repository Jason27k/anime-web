export function capitalize(s: string) {
  "use client";
  return s.toLowerCase().replace(/\b./g, function (a) {
    return a.toUpperCase();
  });
}
