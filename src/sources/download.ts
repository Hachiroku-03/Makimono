import * as FSL from 'expo-file-system/legacy';
import * as db from '../db/repo';
import { proxyUrl } from './proxy';

const UA = 'Makimono/1.0 (offline-first manga reader)';

export async function downloadChapter(chapterId: string, onProgress?: (done: number, total: number) => void) {
  const { getPageUrls } = await import('./mangadex');
  const live = await getPageUrls(chapterId, true); // force fresh — at-home links expire
  if (!live.length) throw new Error('No pages to download');
  const dir = `${FSL.documentDirectory}makimono/${chapterId}/`;
  await FSL.makeDirectoryAsync(dir, { intermediates: true });
  for (let i = 0; i < live.length; i++) {
    const dest = `${dir}${i}.jpg`;
    const ex = await FSL.getInfoAsync(dest);
    if (!ex.exists) await FSL.downloadAsync(proxyUrl(live[i].url), dest, { headers: { 'User-Agent': UA } });
    const pid = await db.upsertPage(chapterId, i, live[i].url); // raw url persisted; local_path sticks to it
    await db.savePageLocal(pid, dest);
    onProgress?.(i + 1, live.length);
  }
  await db.setDownloaded(chapterId, true);
}

export async function deleteChapterLocal(chapterId: string) {
  const dir = `${FSL.documentDirectory}makimono/${chapterId}/`;
  const ex = await FSL.getInfoAsync(dir);
  if (ex.exists) await FSL.deleteAsync(dir, { idempotent: true });
  await db.clearPageLocals(chapterId);
  await db.setDownloaded(chapterId, false);
}