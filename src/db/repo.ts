import * as Crypto from 'expo-crypto';
import { getDb } from './index';

const DAY = 86400000;
const uid = () => Crypto.randomUUID();
const rng = (s: number) => () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

export const SOURCES = [
  { id: 'demo', name: 'Makimono Demo Catalog', lang: 'EN', kind: 'catalog', tint: '#b49df9' },
  { id: 'komga', name: 'Komga · Home Server', lang: 'EN', kind: 'server', tint: '#43c6f5' },
  { id: 'opds', name: 'OPDS · Archive Feed', lang: 'MULTI', kind: 'server', tint: '#9d6bff' },
  { id: 'local', name: 'Local Files · CBZ / CBR', lang: 'DEVICE', kind: 'local', tint: '#35d6a4' },
];

const SEED = [
  ['Solo Leveling', 'Chugong · DUBU (REDICE)', 'demo', 'Action · Fantasy', 'Ongoing', 'The weakest hunter of all mankind wakes with a system only he can see. Gates, ranks, and a shadow army that answers to one name.', 24],
  ['Chainsaw Man', 'Tatsuki Fujimoto', 'demo', 'Action · Horror', 'Ongoing', 'Denji merges with his chainsaw devil dog and takes a job hunting devils for people who never intend to let him live a normal life.', 18],
  ['Vinland Saga', 'Makoto Yukimura', 'demo', 'Historical · Drama', 'Completed', 'A boy raised on revenge follows his father\'s killer across the North Sea, learning what a true warrior owes the world.', 16],
  ['Frieren: Beyond Journey\'s End', 'Kanehito Yamada · Tsukasa Abe', 'demo', 'Fantasy · Slice of Life', 'Ongoing', 'The hero party already won. An elf who outlives them all walks the same road again, trying to understand a decade she barely noticed.', 20],
  ['Oshi no Ko', 'Aka Akasaka · Mengo Yokoyari', 'demo', 'Drama · Mystery', 'Completed', 'Idols, lies, and a reincarnation nobody asked for. The entertainment industry smiles with its teeth.', 15],
  ['Dungeon Meshi', 'Ryoko Kui', 'demo', 'Fantasy · Comedy', 'Completed', 'A party descends into a dungeon with no provisions and one very serious plan: eat the monsters before they eat you.', 14],
  ['Tower of God', 'SIU', 'komga', 'Fantasy · Adventure', 'Ongoing', 'Bam enters the Tower chasing the only person he has ever known. Every floor demands a betrayal.', 22],
  ['Omniscient Reader\'s Viewpoint', 'singNsong · Sleepy-C', 'komga', 'Fantasy · Action', 'Ongoing', 'The web novel he read alone for ten years becomes the world. He is the only reader who knows how it ends.', 19],
  ['The Beginning After the End', 'TurtleMe · Fuyuki23', 'komga', 'Fantasy · Isekai', 'Ongoing', 'A king reborn into a world of magic keeps his memories and none of his mercy.', 17],
  ['Spy x Family', 'Tatsuya Endo', 'opds', 'Comedy · Action', 'Ongoing', 'A spy, an assassin, and a telepath fake a family. None of them know the other two are lying.', 13],
  ['Blue Lock', 'Muneyuki Kaneshiro · Yusuke Nomura', 'opds', 'Sports · Thriller', 'Ongoing', 'Three hundred strikers locked in a facility built to manufacture the most selfish forward on earth.', 21],
  ['Jujutsu Kaisen', 'Gege Akutami', 'local', 'Action · Supernatural', 'Completed', 'A student swallows a cursed finger to save his friends and inherits a curse that never stops talking.', 16],
] as const;

const HEIGHTS = [1200, 1700, 2100, 2400, 1500, 2600, 1900];
const pageUrl = (i: number, c: number, p: number, h: number) =>
  `https://picsum.photos/seed/mk-${i}-c${c}-p${p}/800/${h}`;

export async function seedIfEmpty() {
  const db = await getDb();
  const n = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM manga');
  if ((n?.n ?? 0) > 0) return;
  const now = Date.now();
  const rand = rng(7);

  await db.withTransactionAsync(async () => {
    for (const s of SOURCES) {
      await db.runAsync('INSERT OR IGNORE INTO source_state (source_id, enabled) VALUES (?,1)', [s.id]);
    }
    for (let i = 0; i < SEED.length; i++) {
      const [title, author, source, genre, status, desc, chCount] = SEED[i];
      const mid = uid();
      const srcName = SOURCES.find((s) => s.id === source)!.name;
      await db.runAsync(
        `INSERT INTO manga (id,source_id,remote_id,title,cover_url,author,description,status,genre,source_name,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [mid, source, `s${i}`, title, null, author, desc, status, genre, srcName, now - Math.floor(rand() * 6) * DAY]
      );
      for (let c = 1; c <= chCount; c++) {
        const cid = uid();
        const pub = now - (chCount - c) * 2 * DAY - Math.floor(rand() * DAY);
        await db.runAsync(
          `INSERT INTO chapter (id,manga_id,remote_id,title,number,page_count,published_at,updated_at,read,downloaded)
           VALUES (?,?,?,?,?,?,?,?,?,?)`,
          [cid, mid, `c${c}`, `Chapter ${c}`, c, 14 + Math.floor(rand() * 12), pub, pub, c <= chCount - 6 ? 1 : 0, rand() > 0.85 ? 1 : 0]
        );
      }
      if (i % 3 !== 2) {
        const cat = ['Reading', 'Reading', 'Plan to read', 'On hold', 'Completed'][i % 5];
        await db.runAsync(
          `INSERT INTO library_entry (manga_id,added_at,updated_at,category) VALUES (?,?,?,?)`,
          [mid, now - i * DAY, now - i * DAY, cat]
        );
        const chs = await db.getAllAsync<{ id: string }>(
          `SELECT id FROM chapter WHERE manga_id=? ORDER BY number`, [mid]);
        const target = chs[Math.max(0, chCount - 7)];
        if (target) {
          await db.runAsync(
            `INSERT INTO progress (chapter_id,page_index,offset_px,completed,updated_at) VALUES (?,?,?,0,?)`,
            [target.id, 3 + Math.floor(rand() * 6), 0, now - i * 3600000 - Math.floor(rand() * DAY)]
          );
        }
      }
    }
  });
}

export async function ensurePages(chapterId: string) {
  const db = await getDb();
  const has = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM page WHERE chapter_id=?', [chapterId]);
  if ((has?.n ?? 0) > 0) return;
  const row = await db.getFirstAsync<{ manga_id: string; page_count: number; number: number }>(
    `SELECT manga_id,page_count,number FROM chapter WHERE id=?`, [chapterId]);
  if (!row) return;
  const m = await db.getFirstAsync<{ remote_id: string }>('SELECT remote_id FROM manga WHERE id=?', [row.manga_id]);
  const si = parseInt((m?.remote_id ?? 's0').slice(1), 10);
  await db.withTransactionAsync(async () => {
    for (let p = 0; p < row.page_count; p++) {
      const h = HEIGHTS[(p + row.number) % HEIGHTS.length];
      await db.runAsync(
        `INSERT INTO page (id,chapter_id,idx,url,width,height) VALUES (?,?,?,?,?,?)`,
        [uid(), chapterId, p, pageUrl(si, row.number, p, h), 800, h]
      );
    }
  });
}

export type LibRow = {
  id: string; title: string; cover_url: string | null; author: string; category: string;
  unread: number; total: number; read_ch: number; added_at: number; last_read: number | null;
};
export type LibraryRow = LibRow;

export async function getLibrary(): Promise<LibRow[]> {
  const db = await getDb();
  return db.getAllAsync<LibRow>(`
    SELECT m.id,m.title,m.cover_url,m.author,le.category,le.added_at,
      (SELECT COUNT(*) FROM chapter c WHERE c.manga_id=m.id AND c.read=0) AS unread,
      (SELECT COUNT(*) FROM chapter c WHERE c.manga_id=m.id) AS total,
      (SELECT COUNT(*) FROM chapter c WHERE c.manga_id=m.id AND c.read=1) AS read_ch,
      (SELECT MAX(p.updated_at) FROM progress p JOIN chapter c ON c.id=p.chapter_id WHERE c.manga_id=m.id) AS last_read
    FROM library_entry le JOIN manga m ON m.id=le.manga_id
    WHERE le.deleted_at IS NULL`);
}

export const progressPct = (r: { read_ch: number; total: number }) =>
  r.total ? Math.round((r.read_ch / r.total) * 100) : 0;

export async function getManga(id: string) {
  const db = await getDb();
  const m = await db.getFirstAsync<any>('SELECT * FROM manga WHERE id=?', [id]);
  const le = await db.getFirstAsync<any>('SELECT * FROM library_entry WHERE manga_id=? AND deleted_at IS NULL', [id]);
  return { ...m, inLibrary: !!le, category: le?.category ?? 'Reading' };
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
  await ensurePages(chapterId);
  const db = await getDb();
  const rows = await db.getAllAsync<any>(
    'SELECT id,url,local_path,width,height FROM page WHERE chapter_id=? ORDER BY idx', [chapterId]);
  return rows.map((r) => ({ id: r.id, uri: r.local_path ?? r.url, width: r.width, height: r.height }));
}

export async function getChapter(chapterId: string) {
  const db = await getDb();
  return db.getFirstAsync<any>(
    `SELECT c.*, m.title AS manga_title, m.cover_url, m.reader_mode
     FROM chapter c JOIN manga m ON m.id=c.manga_id WHERE c.id=?`, [chapterId]);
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
  return db.getFirstAsync<any>(`
    SELECT p.page_index, c.id AS chapter_id, c.title AS chapter_title, c.page_count,
           m.id AS manga_id, m.title AS manga_title, m.cover_url
    FROM progress p JOIN chapter c ON c.id=p.chapter_id JOIN manga m ON m.id=c.manga_id
    WHERE p.completed=0 ORDER BY p.updated_at DESC LIMIT 1`);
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
}

export async function getUpdates() {
  const db = await getDb();
  return db.getAllAsync<any>(`
    SELECT c.id AS chapter_id,c.title,c.number,c.published_at,c.read,m.id AS manga_id,m.title AS manga_title,m.cover_url
    FROM chapter c JOIN manga m ON m.id=c.manga_id
    JOIN library_entry le ON le.manga_id=m.id AND le.deleted_at IS NULL
    ORDER BY c.published_at DESC LIMIT 80`);
}

export async function getHistory() {
  const db = await getDb();
  return db.getAllAsync<any>(`
    SELECT p.updated_at,p.page_index,p.completed,c.id AS chapter_id,c.title,c.number,c.page_count,
           m.id AS manga_id,m.title AS manga_title,m.cover_url
    FROM progress p JOIN chapter c ON c.id=p.chapter_id JOIN manga m ON m.id=c.manga_id
    ORDER BY p.updated_at DESC LIMIT 100`);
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
  return db.getAllAsync<any>(`
    SELECT b.id, b.page_index, b.created_at, c.id AS chapter_id, c.title AS chapter_title,
           m.id AS manga_id, m.title AS manga_title, m.cover_url
    FROM bookmark b JOIN chapter c ON c.id=b.chapter_id JOIN manga m ON m.id=c.manga_id
    ORDER BY b.created_at DESC LIMIT 100`);
}

export async function removeBookmark(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM bookmark WHERE id=?', [id]);
}

export async function getDownloaded() {
  const db = await getDb();
  return db.getAllAsync<any>(`
    SELECT c.id AS chapter_id, c.title AS chapter_title, m.id AS manga_id, m.title AS manga_title, m.cover_url
    FROM chapter c JOIN manga m ON m.id=c.manga_id
    WHERE c.downloaded=1 ORDER BY c.updated_at DESC LIMIT 100`);
}

export async function getRelated(mangaId: string) {
  const db = await getDb();
  const m = await db.getFirstAsync<{ genre: string }>('SELECT genre FROM manga WHERE id=?', [mangaId]);
  const first = String(m?.genre ?? '').split('·')[0]?.trim();
  if (!first) return [];
  return db.getAllAsync<any>('SELECT id,title,cover_url,status FROM manga WHERE id!=? AND genre LIKE ? LIMIT 8', [mangaId, `%${first}%`]);
}

export async function browse(sourceId: string, q: string, tab: 'popular' | 'latest') {
  const db = await getDb();
  const rows = await db.getAllAsync<any>('SELECT * FROM manga WHERE source_id=?', [sourceId]);
  const f = q.trim()
    ? rows.filter((r) => (r.title + ' ' + r.author + ' ' + (r.genre ?? '')).toLowerCase().includes(q.toLowerCase()))
    : rows;
  return f.sort((a, b) => tab === 'latest' ? b.updated_at - a.updated_at : a.title.localeCompare(b.title));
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
  return db.getAllAsync<any>('SELECT * FROM manga WHERE title LIKE ? OR author LIKE ? LIMIT 40', [`%${q}%`, `%${q}%`]);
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