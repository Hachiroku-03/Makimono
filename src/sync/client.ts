import * as db from '../db/repo';

export type LibRow = { id: string; category: string; added_at: number; updated_at: number; deleted?: number };
export type ProgRow = { chapter_id: string; page_index: number; completed: number; updated_at: number };
export type MarkRow = { id: string; chapter_id: string; page_index: number; created_at: number };
export type SetRow = { key: string; value: string; updated_at: number };

const SYNC_KEYS = ['theme', 'black', 'gridScale', 'libraryView', 'readerMode', 'gap', 'dim', 'showUnread', 'showProgress'];

const cfg = async () => {
  const s = await db.readSettings();
  return { url: s.sync_url ?? '', token: s.sync_token ?? '' };
};

export const setCfg = (url: string, token: string) =>
  Promise.all([db.writeSetting('sync_url', url), db.writeSetting('sync_token', token)]);

async function req(url: string, path: string, method: string, body?: any, token?: string) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 10000);
  try {
    const res = await fetch(url.replace(/\/$/, '') + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctl.signal,
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j?.detail ?? `HTTP ${res.status}`);
    }
    return res.json();
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      throw new Error(
        url.includes('10.0.2.2')
          ? 'Timed out. 10.0.2.2 only works in the Android emulator — on a real phone use your PC\'s LAN IP (run ipconfig, use the 192.168.x.x address).'
          : 'Timed out. Is the backend running (python -m uvicorn main:app --host 0.0.0.0 --port 8000) and is the phone on the same Wi-Fi? Windows Firewall may need a rule for port 8000.'
      );
    }
    throw e;
  } finally {
    clearTimeout(t);
  }
}

export const register = (url: string, email: string, password: string) => req(url, '/auth/register', 'POST', { email, password });
export const login = (url: string, email: string, password: string) => req(url, '/auth/login', 'POST', { email, password });

export async function buildPayload() {
  const lib = await db.getLibrary();
  const tombs = await db.getLibraryTombstones();
  const hist = await db.getHistory();
  const marks = await db.getAllBookmarks();
  const settings = await db.readSettings();
  const now = Date.now();
  return {
    library: [
      ...lib.map((l: any) => ({ id: l.id, category: l.category, added_at: l.added_at, updated_at: l.updated_at ?? l.added_at, deleted: 0 })),
      ...tombs.map((t: any) => ({ id: t.id, category: '', added_at: 0, updated_at: t.updated_at, deleted: 1 })),
    ],
    progress: hist.map((h) => ({ chapter_id: h.chapter_id, page_index: h.page_index, completed: h.completed, updated_at: h.updated_at })),
    bookmarks: marks.map((b: any) => ({ id: b.id, chapter_id: b.chapter_id, page_index: b.page_index, created_at: b.created_at })),
    settings: SYNC_KEYS.filter((k) => settings[k] !== undefined).map((k) => ({ key: k, value: String(settings[k]), updated_at: now })),
  };
}

export async function push() {
  const { url, token } = await cfg();
  if (!url || !token) throw new Error('Not signed in');
  return req(url, '/sync', 'PUT', await buildPayload(), token);
}

export async function pull(since = 0) {
  const { url, token } = await cfg();
  if (!url || !token) throw new Error('Not signed in');
  const r = await req(url, `/sync?since=${since}`, 'GET', undefined, token);

  const localLib = await db.getLibrary();
  const libAt = new Map(localLib.map((l: any) => [l.id, l.updated_at ?? l.added_at]));
  for (const row of r.library ?? []) {
    if (row.deleted) { await db.setLibrary(row.id, false); continue; }
    if (!libAt.has(row.id) || row.updated_at > (libAt.get(row.id) ?? 0)) await db.mergeLibraryRow(row);
  }

  const localProg = await db.getHistory();
  const progAt = new Map(localProg.map((h) => [h.chapter_id, h.updated_at]));
  const newer = (r.progress ?? []).filter((x: ProgRow) => !progAt.has(x.chapter_id) || x.updated_at > (progAt.get(x.chapter_id) ?? 0));
  if (newer.length) {
    await db.restoreProgress(newer.map((x: ProgRow) => ({ chapter_id: x.chapter_id, page_index: x.page_index, offset_px: 0, completed: x.completed, updated_at: x.updated_at })));
  }

  for (const row of r.bookmarks ?? []) await db.mergeBookmark(row);
  for (const row of r.settings ?? []) await db.writeSetting(row.key, row.value);
  return r;
}

export const ping = (url: string) => req(url, '/health', 'GET');

export const exportBackup = async () => {
  const { url, token } = await cfg();
  if (!url || !token) throw new Error('Not signed in');
  return req(url, '/backup', 'GET', undefined, token);
};

export const overwriteServer = async () => {
  const { url, token } = await cfg();
  if (!url || !token) throw new Error('Not signed in');
  return req(url, '/backup/restore', 'POST', await buildPayload(), token);
};