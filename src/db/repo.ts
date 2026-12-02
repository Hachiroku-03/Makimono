import * as Crypto from 'expo-crypto';
import { getDb } from './index';
import { proxyUrl } from '../sources/proxy';

const DAY = 86400000;
const uid = () => Crypto.randomUUID();
// const rng = (s: number) => () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

// Resolve a stored cover_url through the backend proxy at read time.
// Null/empty covers are returned untouched so placeholders still show.
const px = <T extends { cover_url?: string | null }>(r: T): T =>
  r.cover_url ? { ...r, cover_url: proxyUrl(r.cover_url) } : r;

export const SOURCES = [
  { id: 'server', name: 'Your Server · Catalog', lang: 'MULTI', kind: 'server', tint: '#43c6f5' },
  { id: 'local', name: 'Local Files · CBZ', lang: 'DEVICE', kind: 'local', tint: '#35d6a4' },
];

const MOCK_SOURCE_IDS = ['demo', 'komga', 'opds'];

export async function pruneMock() {
  const db = await getDb();
  const ph = MOCK_SOURCE_IDS.map(() => '?').join(',');
  const sub = `SELECT id FROM manga WHERE source_id IN (${ph})`;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `DELETE FROM page WHERE chapter_id IN (SELECT id FROM chapter WHERE manga_id IN (${sub}))`,
      MOCK_SOURCE_IDS
    );
    await db.runAsync(
      `DELETE FROM progress WHERE chapter_id IN (SELECT id FROM chapter WHERE manga_id IN (${sub}))`,
      MOCK_SOURCE_IDS
    );
    await db.runAsync(
      `DELETE FROM bookmark WHERE chapter_id IN (SELECT id FROM chapter WHERE manga_id IN (${sub}))`,
      MOCK_SOURCE_IDS
    );
    await db.runAsync(
      `DELETE FROM download_task WHERE id IN (SELECT id FROM chapter WHERE manga_id IN (${sub}))`,
      MOCK_SOURCE_IDS
    );
    await db.runAsync(
      `DELETE FROM chapter WHERE manga_id IN (${sub})`,
      MOCK_SOURCE_IDS
    );
    await db.runAsync(
      `DELETE FROM library_entry WHERE manga_id IN (${sub})`,
      MOCK_SOURCE_IDS
    );
    await db.runAsync(
      `DELETE FROM manga WHERE source_id IN (${ph})`,
      MOCK_SOURCE_IDS
    );
  });
}

export async function clearAllData() {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    const tables = [
      'page',
      'progress',
      'bookmark',
      'download_task',
      'chapter',
      'library_entry',
      'manga',
      'search_history',
    ];
    for (const t of tables) {
      await db.runAsync(`DELETE FROM ${t}`);
    }
  });
}

export async function seedIfEmpty() {
  // Legacy safe no-op. Mock data is gone.
  await pruneMock();
}

export async function ensurePages(_chapterId: string) {
  // No synthetic pages. Real sources must insert real page rows.
}

export type LibRow = {
  id: string; title: string; cover_url: string | null; author: string; category: string;
  unread: number; total: number; read_ch: number; added_at: number; last_read: number | null;
};
export type LibraryRow = LibRow;

export async function getLibrary(): Promise<LibRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<LibRow>(`
    SELECT m.id,m.title,m.cover_url,m.author,le.category,le.added_at,
      (SELECT COUNT(*) FROM chapter c WHERE c.manga_id=m.id AND c.read=0) AS unread,
      (SELECT COUNT(*) FROM chapter c WHERE c.manga_id=m.id) AS total,
      (SELECT COUNT(*) FROM chapter c WHERE c.manga_id=m.id AND c.read=1) AS read_ch,
      (SELECT MAX(p.updated_at) FROM progress p JOIN chapter c ON c.id=p.chapter_id WHERE c.manga_id=m.id) AS last_read
    FROM library_entry le JOIN manga m ON m.id=le.manga_id
    WHERE le.deleted_at IS NULL`);
  return rows.map(px);
}

export const progressPct = (r: { read_ch: number; total: number }) =>
  r.total ? Math.round((r.read_ch / r.total) * 100) : 0;

export async function getManga(id: string) {
  const db = await getDb();
  const m = await db.getFirstAsync<any>('SELECT * FROM manga WHERE id=?', [id]);
  if (!m) return m;
  const le = await db.getFirstAsync<any>('SELECT * FROM library_entry WHERE manga_id=? AND deleted_at IS NULL', [id]);
  return { ...px(m), inLibrary: !!le, category: le?.category ?? 'Reading' };
}

export async function setReaderMode(mangaId: string, mode: string | null) {
  const db = await getDb();
  await db.runAsync('UPDATE manga SET reader_mode=? WHERE id=?', [mode, mangaId]);
}

export async function getChapters(mangaId: string, asc: boolean) {
  const db = await getDb();
  return db.getAllAsync<any>(
    `SELECT c.*, COALESCE(p.page_index,0) AS page_index, COALESCE(p.completed,0) AS completed
     FROM chapter c LEFT JOIN progress p ON p.chapter_id=c.id
     WHERE c.manga_id=? ORDER BY c.number ${asc ? 'ASC' : 'DESC'}`, [mangaId]);
}

export async function getPages(chapterId: string) {
  const db = await getDb();
  const src = await db.getFirstAsync<{ source_id: string }>(
    `SELECT m.source_id
     FROM chapter c
     JOIN manga m ON m.id = c.manga_id
     WHERE c.id = ?`,
    [chapterId]
  );

  const settings = await readSettings();
  const useSaver = settings.lite_mode === '1';

  if (src?.source_id === 'mangadex') {
    const rows = await db.getAllAsync<{ id: string; local_path: string | null; idx: number }>(
      'SELECT id, local_path, idx FROM page WHERE chapter_id = ? ORDER BY idx',
      [chapterId]
    );
    const byIdx = new Map(rows.map((r) => [r.idx, r]));

    let live: { url: string; saver?: string }[] = [];
    try {
      const { getPageUrls } = await import('../sources/mangadex');
      live = await getPageUrls(chapterId);
    } catch {
      live = [];
    }

    const n = Math.max(live.length, rows.length);
    const out: { id: string; uri: string; width: number; height: number }[] = [];

    for (let i = 0; i < n; i++) {
      const r = byIdx.get(i);
      const lp = live[i];
      const raw = useSaver && lp?.saver ? lp.saver : lp?.url;
      const uri = r?.local_path ?? proxyUrl(raw ?? '');
      if (uri) {
        out.push({
          id: r?.id ?? `md-live-${chapterId}-${i}`,
          uri,
          width: 0,
          height: 0,
        });
      }
    }

    return out;
  }

  const rows = await db.getAllAsync<any>(
    'SELECT id, url, local_path, width, height FROM page WHERE chapter_id = ? ORDER BY idx',
    [chapterId]
  );

  return rows.map((r) => ({
    id: r.id,
    uri: proxyUrl(r.local_path ?? r.url),
    width: r.width,
    height: r.height,
  }));
}


export async function getChapter(chapterId: string) {
  const db = await getDb();
  const r = await db.getFirstAsync<any>(
    `SELECT c.*, m.title AS manga_title, m.cover_url, m.reader_mode, m.source_name, m.source_id
     FROM chapter c JOIN manga m ON m.id=c.manga_id WHERE c.id=?`, [chapterId]);
  return r ? px(r) : r;
}

export async function siblingChapters(mangaId: string) {
  const db = await getDb();
  return db.getAllAsync<{ id: string; number: number }>(
    'SELECT id,number FROM chapter WHERE manga_id=? ORDER BY number', [mangaId]);
}

export async function getProgress(chapterId: string) {
  const db = await getDb();
  const r = await db.getFirstAsync<{ page_index: number }>('SELECT page_index FROM progress WHERE chapter_id=?', [chapterId]);
  return r?.page_index ?? 0;
}

export async function saveProgress(chapterId: string, index: number, total: number) {
  const db = await getDb();
  const done = index >= total - 1 ? 1 : 0;
  await db.runAsync(
    `INSERT INTO progress (chapter_id,page_index,offset_px,completed,updated_at) VALUES (?,?,0,?,?)
     ON CONFLICT(chapter_id) DO UPDATE SET page_index=excluded.page_index,completed=excluded.completed,updated_at=excluded.updated_at`,
    [chapterId, index, done, Date.now()]);
  if (done) await db.runAsync('UPDATE chapter SET read=1 WHERE id=?', [chapterId]);
}

export async function getContinue() {
  const db = await getDb();
  const r = await db.getFirstAsync<any>(`
    SELECT p.page_index, c.id AS chapter_id, c.title AS chapter_title, c.page_count,
           m.id AS manga_id, m.title AS manga_title, m.cover_url
    FROM progress p JOIN chapter c ON c.id=p.chapter_id JOIN manga m ON m.id=c.manga_id
    WHERE p.completed=0 ORDER BY p.updated_at DESC LIMIT 1`);
  return r ? px(r) : r;
}

export async function setLibrary(mangaId: string, on: boolean, category = 'Reading') {
  const db = await getDb();
  const now = Date.now();
  if (on) {
    await db.runAsync(
      `INSERT INTO library_entry (manga_id,added_at,updated_at,category,deleted_at) VALUES (?,?,?,?,NULL)
       ON CONFLICT(manga_id) DO UPDATE SET deleted_at=NULL,category=excluded.category,updated_at=excluded.updated_at`,
      [mangaId, now, now, category]);
  } else {
    await db.runAsync('UPDATE library_entry SET deleted_at=?,updated_at=? WHERE manga_id=?', [now, now, mangaId]);
  }
}

export async function setCategory(ids: string[], category: string) {
  const db = await getDb();
  for (const id of ids) await db.runAsync('UPDATE library_entry SET category=?,updated_at=? WHERE manga_id=?', [category, Date.now(), id]);
}

export async function markChapters(ids: string[], read: boolean) {
  const db = await getDb();
  for (const id of ids) {
    await db.runAsync('UPDATE chapter SET read=? WHERE id=?', [read ? 1 : 0, id]);
    if (!read) await db.runAsync('DELETE FROM progress WHERE chapter_id=?', [id]);
  }
}

export async function markAllRead(mangaId: string) {
  const db = await getDb();
  await db.runAsync('UPDATE chapter SET read=1 WHERE manga_id=?', [mangaId]);
}

export async function setDownloaded(chapterId: string, v: boolean) {
  const db = await getDb();
  await db.runAsync('UPDATE chapter SET downloaded=? WHERE id=?', [v ? 1 : 0, chapterId]);
  if (v) {
    await db.runAsync(
      `INSERT OR REPLACE INTO download_task (id, chapter_id, state, bytes_done, bytes_total, updated_at)
       VALUES (?,?, 'done', 0, 0, ?)`, [chapterId, chapterId, Date.now()]);
  } else {
    await db.runAsync('DELETE FROM download_task WHERE id=?', [chapterId]);
  }
}

export async function getUpdates() {
  const db = await getDb();
  const rows = await db.getAllAsync<any>(`
    SELECT c.id AS chapter_id,c.title,c.number,c.published_at,c.read,m.id AS manga_id,m.title AS manga_title,m.cover_url
    FROM chapter c JOIN manga m ON m.id=c.manga_id
    JOIN library_entry le ON le.manga_id=m.id AND le.deleted_at IS NULL
    ORDER BY c.published_at DESC LIMIT 80`);
  return rows.map(px);
}

export async function getHistory() {
  const db = await getDb();
  const rows = await db.getAllAsync<any>(`
    SELECT p.updated_at,p.page_index,p.completed,c.id AS chapter_id,c.title,c.number,c.page_count,c.downloaded,
           m.id AS manga_id,m.title AS manga_title,m.cover_url
    FROM progress p JOIN chapter c ON c.id=p.chapter_id JOIN manga m ON m.id=c.manga_id
    ORDER BY p.updated_at DESC LIMIT 100`);
  return rows.map(px);
}

export async function removeHistory(chapterIds: string[]) {
  const db = await getDb();
  const snap = await db.getAllAsync<any>(
    `SELECT * FROM progress WHERE chapter_id IN (${chapterIds.map(() => '?').join(',')})`, chapterIds);
  for (const id of chapterIds) await db.runAsync('DELETE FROM progress WHERE chapter_id=?', [id]);
  return snap;
}

export async function restoreProgress(rows: any[]) {
  const db = await getDb();
  for (const r of rows) {
    await db.runAsync(
      `INSERT OR REPLACE INTO progress (chapter_id,page_index,offset_px,completed,updated_at) VALUES (?,?,?,?,?)`,
      [r.chapter_id, r.page_index, r.offset_px, r.completed, r.updated_at]);
  }
}

export async function addSearch(query: string) {
  const q = query.trim();
  if (!q) return;
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO search_history (id,query,created_at) VALUES (?,?,?)
     ON CONFLICT(query) DO UPDATE SET created_at=excluded.created_at`,
    [uid(), q, Date.now()]);
}

export async function getSearchHistory(limit = 20) {
  const db = await getDb();
  return db.getAllAsync<{ id: string; query: string }>(
    'SELECT id,query FROM search_history ORDER BY created_at DESC LIMIT ?', [limit]);
}

export async function removeSearch(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM search_history WHERE id=?', [id]);
}

export async function clearSearchHistory() {
  const db = await getDb();
  await db.runAsync('DELETE FROM search_history');
}

export async function addBookmark(chapterId: string, pageIndex: number, note = '') {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR IGNORE INTO bookmark (id,chapter_id,page_index,note,created_at) VALUES (?,?,?,?,?)`,
    [uid(), chapterId, pageIndex, note, Date.now()]);
}

export async function getBookmarks(mangaId: string) {
  const db = await getDb();
  return db.getAllAsync<any>(`
    SELECT b.*, c.title AS chapter_title, c.number AS chapter_number
    FROM bookmark b JOIN chapter c ON c.id=b.chapter_id
    WHERE c.manga_id=? ORDER BY b.created_at DESC`, [mangaId]);
}

export async function getAllBookmarks() {
  const db = await getDb();
  const rows = await db.getAllAsync<any>(`
    SELECT b.id, b.page_index, b.created_at, c.id AS chapter_id, c.title AS chapter_title,
           m.id AS manga_id, m.title AS manga_title, m.cover_url
    FROM bookmark b JOIN chapter c ON c.id=b.chapter_id JOIN manga m ON m.id=c.manga_id
    ORDER BY b.created_at DESC LIMIT 100`);
  return rows.map(px);
}

export async function removeBookmark(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM bookmark WHERE id=?', [id]);
}

export async function getDownloaded() {
  const db = await getDb();
  const rows = await db.getAllAsync<any>(`
    SELECT c.id AS chapter_id, c.title AS chapter_title, m.id AS manga_id, m.title AS manga_title, m.cover_url,
           COALESCE(dt.updated_at, c.updated_at) AS downloaded_at
    FROM chapter c JOIN manga m ON m.id=c.manga_id
    LEFT JOIN download_task dt ON dt.id=c.id
    WHERE c.downloaded=1 ORDER BY downloaded_at DESC LIMIT 200`);
  return rows.map(px);
}

async function migrateTags(db: any) {
  try { await db.runAsync('ALTER TABLE manga ADD COLUMN md_tags TEXT'); } catch {}
}

export async function getRelated(mangaId: string) {
  const db = await getDb(); await migrateTags(db);
  const row = await db.getFirstAsync<any>('SELECT source_id, remote_id, md_tags, genre FROM manga WHERE id=?', [mangaId]);
  if (!row) return [];
  // live tag-match when it's a MangaDex title with stored tags and a proxy is configured
  if (row.source_id === 'mangadex' && row.md_tags) {
    const s = await readSettings();
    if ((s.sync_url ?? '').trim()) {
      try {
        const { relatedFromTags } = await import('../sources/mangadex');
        const live = await relatedFromTags(JSON.parse(row.md_tags), row.remote_id, 8);
        if (live.length) return live.map(px);
      } catch { /* fall through to library match */ }
    }
  }
  const first = String(row.genre ?? '').split('·')[0]?.trim();      // offline / non-md fallback
  if (!first) return [];
  const rows = await db.getAllAsync<any>('SELECT id,title,cover_url,status FROM manga WHERE id!=? AND genre LIKE ? LIMIT 8', [mangaId, `%${first}%`]);
  return rows.map(px);
}

export async function getRandomLibrary() {
  const db = await getDb();
  const r = await db.getFirstAsync<any>(
    `SELECT m.id, m.title, m.cover_url FROM manga m JOIN library_entry le ON le.manga_id=m.id
     WHERE le.deleted_at IS NULL ORDER BY RANDOM() LIMIT 1`);
  return r ? px(r) : null;
}

export async function browse(sourceId: string, q: string, tab: 'popular' | 'latest') {
  const db = await getDb();
  const rows = await db.getAllAsync<any>('SELECT * FROM manga WHERE source_id=?', [sourceId]);
  const f = q.trim()
    ? rows.filter((r) => (r.title + ' ' + r.author + ' ' + (r.genre ?? '')).toLowerCase().includes(q.toLowerCase()))
    : rows;
  return f.sort((a, b) => tab === 'latest' ? b.updated_at - a.updated_at : a.title.localeCompare(b.title)).map(px);
}

export async function sourceCounts() {
  const db = await getDb();
  const rows = await db.getAllAsync<{ source_id: string; n: number }>('SELECT source_id,COUNT(*) AS n FROM manga GROUP BY source_id');
  return Object.fromEntries(rows.map((r) => [r.source_id, r.n]));
}

export async function getSources() {
  const db = await getDb();
  const counts = await sourceCounts();
  const states = await db.getAllAsync<any>('SELECT * FROM source_state');
  const byId = Object.fromEntries(states.map((s) => [s.source_id, s]));
  return SOURCES.map((s) => ({
    ...s,
    n: counts[s.id] ?? 0,
    enabled: byId[s.id]?.enabled ?? 1,
    lastError: byId[s.id]?.last_error ?? null,
  }));
}

export async function setSourceEnabled(sourceId: string, enabled: boolean) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO source_state (source_id,enabled) VALUES (?,?)
     ON CONFLICT(source_id) DO UPDATE SET enabled=excluded.enabled`,
    [sourceId, enabled ? 1 : 0]);
}

export async function searchAll(q: string) {
  const db = await getDb();
  const rows = await db.getAllAsync<any>('SELECT * FROM manga WHERE title LIKE ? OR author LIKE ? LIMIT 40', [`%${q}%`, `%${q}%`]);
  return rows.map(px);
}

export async function readSettings() {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT * FROM settings');
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function writeSetting(key: string, value: string) {
  const db = await getDb();
  await db.runAsync('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [key, value]);
}

export async function stats() {
  const db = await getDb();
  const q = async (s: string) => (await db.getFirstAsync<{ n: number }>(s))?.n ?? 0;
  return {
    titles: await q('SELECT COUNT(*) AS n FROM manga'),
    library: await q('SELECT COUNT(*) AS n FROM library_entry WHERE deleted_at IS NULL'),
    chapters: await q('SELECT COUNT(*) AS n FROM chapter'),
    pages: await q('SELECT COUNT(*) AS n FROM page'),
    offline: await q('SELECT COUNT(*) AS n FROM chapter WHERE downloaded=1'),
    read: await q('SELECT COUNT(*) AS n FROM chapter WHERE read=1'),
    bookmarks: await q('SELECT COUNT(*) AS n FROM bookmark'),
  };
}

export async function mergeLibraryRow(r: { id: string; category: string; added_at: number; updated_at: number }) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO library_entry (manga_id, added_at, updated_at, category, deleted_at) VALUES (?,?,?,?,NULL)
     ON CONFLICT(manga_id) DO UPDATE SET category=excluded.category, added_at=excluded.added_at,
     updated_at=excluded.updated_at, deleted_at=NULL`,
    [r.id, r.added_at, r.updated_at, r.category]);
}

export async function mergeBookmark(r: { id: string; chapter_id: string; page_index: number; created_at: number }) {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR IGNORE INTO bookmark (id, chapter_id, page_index, note, created_at) VALUES (?,?,?,'',?)`,
    [r.id, r.chapter_id, r.page_index, r.created_at]);
}

export async function importServerManga(p: { manga: any; chapters: any[] }) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT OR IGNORE INTO manga (id, source_id, remote_id, title, cover_url, author, description, status, genre, source_name, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [p.manga.id, 'server', p.manga.id, p.manga.title, p.manga.cover_url, p.manga.author,
       p.manga.description, p.manga.status, p.manga.genre, 'Makimono Server', Date.now()]);
    for (const c of p.chapters) {
      await db.runAsync(
        `INSERT OR IGNORE INTO chapter (id, manga_id, remote_id, title, number, page_count, published_at, updated_at, read, downloaded)
         VALUES (?,?,?,?,?,?,?,?,0,0)`,
        [c.id, p.manga.id, c.id, c.title, c.number, c.page_count, c.published_at, c.published_at]);
      for (const pg of c.pages ?? []) {
        await db.runAsync(
          `INSERT OR IGNORE INTO page (id, chapter_id, idx, url, width, height) VALUES (?,?,?,?,?,?)`,
          [pg.id, c.id, pg.idx, pg.url, pg.width, pg.height]);
      }
    }
  });
}

export async function getLibraryTombstones() {
  const db = await getDb();
  return db.getAllAsync<{ id: string; updated_at: number }>(
    'SELECT manga_id AS id, updated_at FROM library_entry WHERE deleted_at IS NOT NULL');
}

export async function importMangaDexManga(manga: any) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    // store the RAW canonical cover url; proxyUrl() wraps it at read time so changing
    // your backend IP never invalidates saved data. md_tags powers tag-based "more like this".
    await migrateTags(db);
    await db.runAsync(
      `INSERT OR REPLACE INTO manga (id, source_id, remote_id, title, cover_url, author, description, status, genre, source_name, md_tags, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [manga.id, 'mangadex', manga.id, manga.title, manga.cover_url, manga.author,
       manga.description, manga.status, manga.genre, 'MangaDex', JSON.stringify(manga.tag_ids ?? []), Date.now()]);

    const chapters = await (await import('../sources/mangadex')).getChapters(manga.id);
    for (const c of chapters) {
      await db.runAsync(
        `INSERT OR IGNORE INTO chapter (id, manga_id, remote_id, title, number, page_count, published_at, updated_at, read, downloaded)
         VALUES (?,?,?,?,?,?,?,?,0,0)`,
        [c.id, manga.id, c.id, c.title, c.number, c.page_count, c.published_at, c.published_at]);
    }
  });
}

export async function upsertPage(chapterId: string, idx: number, rawUrl: string): Promise<string> {
  const db = await getDb();
  const existing = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM page WHERE chapter_id=? AND idx=?', [chapterId, idx]);
  if (existing) return existing.id;
  const id = `md-pg-${chapterId}-${idx}`;
  await db.runAsync(
    'INSERT OR IGNORE INTO page (id, chapter_id, idx, url, width, height) VALUES (?,?,?,?,?,?)',
    [id, chapterId, idx, rawUrl, 0, 0]);
  return id;
}

export async function importMangaDexPages(chapterId: string, urls: { url: string; width: number; height: number }[]) {
  const conn = await getDb();
  await conn.withTransactionAsync(async () => {
    for (let i = 0; i < urls.length; i++) {
      await conn.runAsync(
        'INSERT OR IGNORE INTO page (id, chapter_id, idx, url, width, height) VALUES (?,?,?,?,?,?)',
        [`md-pg-${chapterId}-${i}`, chapterId, i, urls[i].url, urls[i].width, urls[i].height]);
    }
  });
}

export async function getNotifyTargets() {
  const db = await getDb();
  return db.getAllAsync<{ id: string; title: string; remote_id: string; source_name: string }>(
    `SELECT m.id, m.title, m.remote_id, m.source_name
     FROM manga m JOIN library_entry le ON le.manga_id = m.id
     WHERE le.deleted_at IS NULL AND m.source_name = 'MangaDex'`);
}

export async function bumpRev() {
  const { useApp } = await import('../store');
  useApp.getState().bump();
}

export async function getContinueReading(limit = 6) {
  const db = await getDb();
  const rows = await db.getAllAsync<any>(`
    SELECT m.id, m.title, m.cover_url, m.genre,
           c.id AS chapter_id, c.title AS chapter_title, c.number,
           p.page_index, p.completed, c.page_count,
           (SELECT COUNT(*) FROM chapter x WHERE x.manga_id = m.id AND x.read = 0) AS unread
    FROM progress p
    JOIN chapter c ON c.id = p.chapter_id
    JOIN manga m ON m.id = c.manga_id
    JOIN library_entry le ON le.manga_id = m.id AND le.deleted_at IS NULL
    WHERE p.completed = 0
    ORDER BY p.updated_at DESC LIMIT ?`, [limit]);
  return rows.map(px);
}

export async function getStats() {
  const db = await getDb();
  const one = async (sql: string) => (await db.getFirstAsync<{ n: number }>(sql))?.n ?? 0;
  const chaptersRead = await one('SELECT COUNT(*) AS n FROM chapter WHERE read = 1');
  const pagesTurned = await one('SELECT COALESCE(SUM(page_index + 1), 0) AS n FROM progress');
  const librarySize = await one('SELECT COUNT(*) AS n FROM library_entry WHERE deleted_at IS NULL');
  const bookmarks = await one('SELECT COUNT(*) AS n FROM bookmark');
  const days = await db.getAllAsync<{ d: string }>(
    `SELECT DISTINCT date(updated_at / 1000, 'unixepoch') AS d FROM progress ORDER BY d DESC LIMIT 90`);
  const daySet = new Set(days.map((x) => x.d));

  const fmt = (offset: number) => {
    const t = new Date(); t.setDate(t.getDate() - offset);
    return t.toISOString().slice(0, 10);
  };
  let streak = 0;
  for (let i = 0; i < 365; i++) { if (daySet.has(fmt(i))) streak++; else break; }
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = fmt(6 - i);
    return { day: d.slice(5), on: daySet.has(d) };
  });

  return { chaptersRead, pagesTurned, librarySize, bookmarks, activeDays: daySet.size, streak, last7 };
}


export async function savePageLocal(pageId: string, localPath: string) {
  const db = await getDb();
  await db.runAsync('UPDATE page SET local_path=? WHERE id=?', [localPath, pageId]);
}

export async function clearPageLocals(chapterId: string) {
  const db = await getDb();
  await db.runAsync('UPDATE page SET local_path=NULL WHERE chapter_id=?', [chapterId]);
}

export async function dlUpsert(chapterId: string, state: string, done: number, total: number) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO download_task (id, chapter_id, state, bytes_done, bytes_total, updated_at)
     VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state, bytes_done=excluded.bytes_done, bytes_total=excluded.bytes_total, updated_at=excluded.updated_at`,
    [chapterId, chapterId, state, done, total, Date.now()]);
}
export async function listDownloadTasks() {
  const db = await getDb();
  return db.getAllAsync<{ chapter_id: string; state: string; bytes_done: number; bytes_total: number }>(
    `SELECT chapter_id, state, bytes_done, bytes_total FROM download_task WHERE state != 'done' ORDER BY updated_at DESC`);
}
export async function removeDownloadTask(chapterId: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM download_task WHERE id=?', [chapterId]);
}