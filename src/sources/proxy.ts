let ORIGIN = '';
const MD_HOST = /(^|\.)(mangadex)\.(org|network|cloud)$/;

export function setProxyOrigin(u: string) { ORIGIN = (u || '').trim().replace(/\/$/, ''); }

// Only mangadex CDN hosts get wrapped; picsum/local/file urls pass through untouched.
export function proxyUrl(raw: string | null | undefined): string {
  if (!raw) return '';
  if (!ORIGIN) return raw;
  if (raw.startsWith(`${ORIGIN}/img?url=`)) return raw;
  try {
    const host = new URL(raw).hostname;
    if (!MD_HOST.test(host)) return raw;
  } catch { return raw; }
  return `${ORIGIN}/img?url=${encodeURIComponent(raw)}`;
}