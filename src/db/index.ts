import * as SQLite from 'expo-sqlite';
import { MIGRATIONS, SCHEMA_VERSION } from './schema';

let _db: SQLite.SQLiteDatabase | null = null;

export async function getDb() {
  if (_db) return _db;
  const db = await SQLite.openDatabaseAsync('makimono.db');
  await db.execAsync('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;

  for (let v = current + 1; v <= SCHEMA_VERSION; v++) {
    const step = MIGRATIONS[v];
    if (!step) continue;
    if (typeof step === 'string') {
      await db.execAsync(step);
    } else {
      for (const sql of step) {
        try { await db.execAsync(sql); } catch { /* column/table already exists */ }
      }
    }
  }
  if (current < SCHEMA_VERSION) await db.execAsync(`PRAGMA user_version=${SCHEMA_VERSION}`);

  _db = db;
  return db;
}