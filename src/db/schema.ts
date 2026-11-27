export const V1 = `
CREATE TABLE IF NOT EXISTS manga (
  id TEXT PRIMARY KEY, source_id TEXT NOT NULL, remote_id TEXT NOT NULL,
  title TEXT NOT NULL, cover_url TEXT, author TEXT, description TEXT, status TEXT,
  updated_at INTEGER NOT NULL, deleted_at INTEGER, UNIQUE(source_id, remote_id)
);
CREATE TABLE IF NOT EXISTS chapter (
  id TEXT PRIMARY KEY, manga_id TEXT NOT NULL REFERENCES manga(id) ON DELETE CASCADE,
  remote_id TEXT NOT NULL, title TEXT, number REAL, page_count INTEGER DEFAULT 0,
  published_at INTEGER, updated_at INTEGER NOT NULL, deleted_at INTEGER,
  UNIQUE(manga_id, remote_id)
);
CREATE TABLE IF NOT EXISTS page (
  id TEXT PRIMARY KEY, chapter_id TEXT NOT NULL REFERENCES chapter(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL, url TEXT, local_path TEXT, width INTEGER, height INTEGER,
  UNIQUE(chapter_id, idx)
);
CREATE TABLE IF NOT EXISTS library_entry (
  manga_id TEXT PRIMARY KEY REFERENCES manga(id) ON DELETE CASCADE,
  added_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
);
CREATE TABLE IF NOT EXISTS progress (
  chapter_id TEXT PRIMARY KEY REFERENCES chapter(id) ON DELETE CASCADE,
  page_index INTEGER NOT NULL DEFAULT 0, offset_px INTEGER NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS download_task (
  id TEXT PRIMARY KEY, chapter_id TEXT NOT NULL REFERENCES chapter(id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'queued', bytes_done INTEGER DEFAULT 0,
  bytes_total INTEGER DEFAULT 0, error TEXT, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chapter_manga ON chapter(manga_id);
CREATE INDEX IF NOT EXISTS idx_page_chapter ON page(chapter_id);
CREATE INDEX IF NOT EXISTS idx_progress_time ON progress(updated_at);
`;

export const V2 = [
  `ALTER TABLE library_entry ADD COLUMN category TEXT NOT NULL DEFAULT 'Reading'`,
  `ALTER TABLE chapter ADD COLUMN read INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE chapter ADD COLUMN downloaded INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE manga ADD COLUMN genre TEXT`,
  `ALTER TABLE manga ADD COLUMN source_name TEXT`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
];

export const V3 = [
  `ALTER TABLE manga ADD COLUMN reader_mode TEXT`,
  `CREATE TABLE IF NOT EXISTS bookmark (
    id TEXT PRIMARY KEY, chapter_id TEXT NOT NULL REFERENCES chapter(id) ON DELETE CASCADE,
    page_index INTEGER NOT NULL, note TEXT, created_at INTEGER NOT NULL,
    UNIQUE(chapter_id, page_index)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_bookmark_chapter ON bookmark(chapter_id)`,
  `CREATE TABLE IF NOT EXISTS search_history (
    id TEXT PRIMARY KEY, query TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_search_time ON search_history(created_at)`,
  `CREATE TABLE IF NOT EXISTS source_state (
    source_id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1,
    last_error TEXT, last_check INTEGER, slowdown INTEGER NOT NULL DEFAULT 0
  )`,
];


export const V4 = [`UPDATE manga SET cover_url=NULL`];
export const SCHEMA_VERSION = 4;
export const MIGRATIONS: Record<number, string | string[]> = { 1: V1, 2: V2, 3: V3, 4: V4 };