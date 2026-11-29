import * as db from '../db/repo';

const base = async () => {
  const s = await db.readSettings();
  const u = s.sync_url ?? '';
  if (!u) throw new Error('Set the server URL in More → Sync & account first');
  return u.replace(/\/$/, '');
};

const j = async (u: string) => {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

export const serverCatalog = (q: string) =>
  base().then((b) => j(`${b}/catalog/manga?q=${encodeURIComponent(q)}`));

export async function importServerManga(m: any) {
  const b = await base();
  const chapters = await j(`${b}/catalog/manga/${m.id}/chapters`);
  await db.importServerManga({ manga: m, chapters });
}

export const serverUpdates = (since: number) =>
  base().then((b) => j(`${b}/updates?since=${since}`));

export const serverStats = () => base().then((b) => j(`${b}/stats`));