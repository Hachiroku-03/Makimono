import * as db from '../db/repo';

const DIRECT = 'https://api.mangadex.org';
const UA = 'Makimono/1.0 (offline-first manga reader)';

type Params = Record<string, string | string[]>;

function qs(params?: Params) {
  if (!params) return '';
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) (Array.isArray(v) ? v : [v]).forEach((x) => usp.append(k, x));
  const s = usp.toString();
  return s ? `?${s}` : '';
}

async function origin(): Promise<{ json: string; proxied: boolean }> {
  const s = await db.readSettings();
  const u = (s.sync_url ?? '').trim().replace(/\/$/, '');
  return u ? { json: `${u}/mangadex`, proxied: true } : { json: DIRECT, proxied: false };
}

async function api(path: string, params?: Params): Promise<any> {
  const { json, proxied } = await origin();
  let res: Response;
  try {
    res = await fetch(`${json}${path}${qs(params)}`, proxied ? {} : { headers: { 'User-Agent': UA, Accept: 'application/json' } });
} catch (e: any) {
  const msg = String(e?.message ?? e ?? '');
  const tls = /ssl|handshake|certificate|cert_path|pkix|tls/i.test(msg);
  throw new Error(
    proxied
      ? 'Cannot reach your sync backend. Is it running, and is the URL correct in More → Sync?'
      : tls
        ? 'Your phone cannot reach MangaDex directly (TLS/CDN block). Set your backend URL in More → Sync and tap “Test & use” — the app will route through it.'
        : `Network error reaching MangaDex: ${msg}. Set a backend URL in More → Sync to route around CORS/CDN blocks.`
  );
}
  const text = await res.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch { /* non-JSON */ }
  if (res.status === 429) throw new Error('MangaDex rate limit — wait a minute and retry');
  if (!res.ok || data?.response === 'error') {
    const detail = data?.errors?.[0]?.detail;
    throw new Error(detail ? `MangaDex: ${detail}` : `MangaDex: HTTP ${res.status}`);
  }
  return data;
}

// NOTE: all URLs returned here are RAW canonical mangadex URLs.
// The proxy wrapper is applied at render/read time (src/sources/proxy.ts),
// so changing your backend IP never invalidates stored data.
function mapManga(m: any) {
  const cover = (m.relationships ?? []).find((r: any) => r.type === 'cover_art');
  const cover_url = cover?.attributes?.fileName
    ? `https://uploads.mangadex.org/covers/${m.id}/${cover.attributes.fileName}.256.jpg`
    : null;
  const people = (m.relationships ?? [])
    .filter((r: any) => r.type === 'author' || r.type === 'artist')
    .map((r: any) => r.attributes?.name).filter(Boolean);
  const tags = (m.attributes?.tags ?? [])
    .filter((t: any) => t.attributes?.group === 'theme')
    .map((t: any) => t.attributes?.name?.en).filter(Boolean).slice(0, 6);
  const tag_ids = (m.relationships ?? []).filter((r: any) => r.type === 'tag').map((r: any) => r.id);

  return {
    id: `md-${m.id}`, remote_id: m.id,
    title: m.attributes?.title?.en ?? Object.values(m.attributes?.title ?? {})[0] ?? 'Untitled',
    author: people.join(', ') || 'Unknown', cover_url,
    status: m.attributes?.status === 'ongoing' ? 'Ongoing' : m.attributes?.status === 'completed' ? 'Completed' : 'Hiatus',
    description: m.attributes?.description?.en ?? Object.values(m.attributes?.description ?? {})[0] ?? '',
    genre: tags.join(' · '), source: 'mangadex', tag_ids,
  };
}

export async function searchManga(query: string, limit = 24) {
  if (!query.trim()) return [];
  const data = await api('/manga', {
    title: query.trim(),
    'includes[]': ['cover_art', 'author', 'artist', 'tag'],
    'availableTranslatedLanguage[]': ['en'],
    limit: String(limit), 'order[relevance]': 'desc',
  });
  return (data.data ?? []).map(mapManga);
}

export async function getMangaDetails(mangaId: string) {
  const data = await api(`/manga/${mangaId.replace('md-', '')}`, { 'includes[]': ['cover_art', 'author', 'artist', 'tag'] });
  return mapManga(data.data);
}

export async function getChapters(mangaId: string) {
  const mdId = mangaId.replace('md-', '');
  const out: any[] = [];
  let offset = 0;

  for (;;) {
    const data = await api(`/manga/${mdId}/feed`, {
      'translatedLanguage[]': ['en'],
      'includes[]': ['scanlation_group'],
      'order[volume]': 'asc',
      'order[chapter]': 'asc',
      limit: '500',
      offset: String(offset),
    });

    const batch = data.data ?? [];

    batch.forEach((ch: any, i: number) => {
      const group = (ch.relationships ?? [])
        .find((r: any) => r.type === 'scanlation_group')
        ?.attributes?.name;

      const num = ch.attributes.chapter;
      const base = num ? `Ch. ${num}` : 'Chapter';
      const titled = ch.attributes.title ? `${base} — ${ch.attributes.title}` : base;
      const title = group ? `${titled} · ${group}` : titled;

      out.push({
        id: `md-ch-${ch.id}`,
        manga_id: mangaId,
        number: parseFloat(num) || offset + i + 1,
        title,
        page_count: ch.attributes.pages ?? 0,
        published_at: new Date(ch.attributes.publishAt).getTime(),
      });
    });

    offset += batch.length;
    if (batch.length < 500 || offset >= (data.total ?? offset)) break;
  }

  return out;
}

// at-home URLs EXPIRE within hours — never trust a stored one. Fetch live, cache in memory 30 min.
const pageCache = new Map<string, { at: number; urls: { url: string; width: number; height: number }[] }>();
const PAGE_TTL = 30 * 60 * 1000;

export async function getPageUrls(
  chapterId: string,
  force = false
): Promise<{ url: string; saver?: string; width: number; height: number }[]> {
  const hit = pageCache.get(chapterId);
  if (!force && hit && Date.now() - hit.at < PAGE_TTL) return hit.urls;

  const data = await api(`/at-home/server/${chapterId.replace('md-ch-', '')}`);
  const base = data.baseUrl;
  const hash = data.chapter?.hash;
  const files: string[] = data.chapter?.data ?? [];
  const saverFiles: string[] = data.chapter?.dataSaver ?? [];

  const urls = files.map((f, i) => ({
    url: `${base}/data/${hash}/${f}`,
    saver: saverFiles[i] ? `${base}/data-saver/${hash}/${saverFiles[i]}` : undefined,
    width: 0,
    height: 0,
  }));

  pageCache.set(chapterId, { at: Date.now(), urls });
  return urls;
}

export async function latestChapter(mdId: string): Promise<{ title: string; published_at: number } | null> {
  const data = await api(`/manga/${mdId.replace('md-', '')}/feed`, {
    'translatedLanguage[]': ['en'], 'order[chapter]': 'desc', limit: '1',
  });
  const ch = data.data?.[0];
  if (!ch) return null;
  return { title: ch.attributes.title || `Chapter ${ch.attributes.chapter}`, published_at: new Date(ch.attributes.publishAt).getTime() };
}

// Valid /manga order keys (camelCase): title, followedCount, latestUploadedChapter,
// relevance, createdAt, updatedAt, rating. Anything else → 400 "not defined".
export async function discoveryFeed(kind: 'top' | 'latest' | 'random', limit = 24) {
  const base: Params = {
    'availableTranslatedLanguage[]': ['en'],
    'hasAvailableChapters': 'true',
    limit: String(limit),
    'includes[]': ['cover_art', 'author', 'artist', 'tag'],
  };
  if (kind === 'top') Object.assign(base, { 'order[followedCount]': 'desc' });
  else if (kind === 'latest') Object.assign(base, { 'order[latestUploadedChapter]': 'desc' });
  else Object.assign(base, { 'order[createdAt]': 'desc', offset: String(Math.floor(Math.random() * 400)) });
  const data = await api('/manga', base);
  return (data.data ?? []).map(mapManga);
}

export async function relatedFromTags(tagIds: string[], excludeRemote: string, limit = 8) {
  if (!tagIds.length) return [];
  const data = await api('/manga', {
    'includedTags[]': tagIds,
    'availableTranslatedLanguage[]': ['en'],
    'hasAvailableChapters': 'true',
    limit: String(limit + 4),
    'includes[]': ['cover_art', 'author', 'artist', 'tag'],
    'order[followedCount]': 'desc',
  });
  return (data.data ?? []).map(mapManga).filter((x: any) => x.remote_id !== excludeRemote).slice(0, limit);
}