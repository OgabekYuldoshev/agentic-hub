/** Keeps redirects inside the app: rejects absolute and protocol-relative URLs (open redirect). */
export function getSafeRedirect(path: string | null | undefined, fallback: string): string {
  if (!path?.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return fallback;
  return path;
}
