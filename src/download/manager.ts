import { Platform } from 'react-native';
import * as FSL from 'expo-file-system/legacy';
import * as Notifications from 'expo-notifications';
import * as db from '../db/repo';

const FS = FSL as any; // legacy typings disagree with the real 2-arg signatures

export type DlState = 'queued' | 'running' | 'paused' | 'done' | 'error';
export type Task = {
  chapterId: string; mangaId: string; mangaTitle: string; cover: string;
  number: number; title: string;
  state: DlState; done: number; total: number;
  paused: boolean; cancelled: boolean; busy: boolean;
};

const CONC = 2;
let queue: Task[] = [];
let active: Task[] = [];
const listeners = new Set<() => void>();
let notifId: string | null = null;
let initialised = false;

const emit = () => listeners.forEach((f) => f());
export const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const snapshot = () => [...active, ...queue];

function dirFor(chapterId: string) { return `${FSL.documentDirectory}makimono/${chapterId}/`; }

let channelDone = false;
async function ensureChannelSafe() {
  if (Platform.OS !== 'android' || channelDone) return;
  const imp = (Notifications as any).AndroidImportance?.LOW;
  const opts: any = { name: 'Downloads', vibrationPattern: [0, 0], lightColor: '#b49df9' };
  if (typeof imp === 'number') opts.importance = imp;   // never pass undefined to native
  try {
    await Notifications.setNotificationChannelAsync('downloads', opts);
    channelDone = true;
  } catch {
    /* native NPE on some expo-notifications builds — non-fatal; in-app queue still works */
  }
}

export async function initDownloads() {
  if (initialised) return; initialised = true;
  // channel is created lazily + safely on first schedule, NOT at boot
  const rows = await db.listDownloadTasks();
  for (const r of rows) {
    if (r.state === 'done') continue;
    const m = await db.getChapter(r.chapter_id).catch(() => null);
    if (!m) { await db.removeDownloadTask(r.chapter_id); continue; }
    queue.push(mkTask(m, r.state === 'running' ? 'paused' : (r.state as DlState), r.bytes_done, r.bytes_total));
  }
  emit(); pump();
}


function mkTask(m: any, state: DlState, done = 0, total = 0): Task {
  return {
    chapterId: m.id, mangaId: m.manga_id, mangaTitle: m.manga_title, cover: m.cover_url ?? '',
    number: m.number, title: m.title, state, done, total,
    paused: state === 'paused', cancelled: false, busy: false,
  };
}

export function enqueue(chapterId: string) {
  if ([...active, ...queue].some((t) => t.chapterId === chapterId)) return;
  db.getChapter(chapterId).then((m) => {
    if (!m) return;
    queue.push(mkTask(m, 'queued'));
    db.dlUpsert(chapterId, 'queued', 0, 0);
    emit(); pump();
  });
}
export function enqueueMany(ids: string[]) { ids.forEach(enqueue); }

function pump() {
  while (active.length < CONC && queue.length) {
    const t = queue.shift()!;
    t.state = 'running'; t.paused = false; t.cancelled = false;
    db.dlUpsert(t.chapterId, 'running', t.done, t.total);
    active.push(t); emit(); run(t);
  }
  syncNotif();
}

async function run(t: Task) {
  if (t.busy) return; t.busy = true;
  try {
    const pages = await db.getPages(t.chapterId);
    t.total = pages.length;
    const dir = dirFor(t.chapterId);
    await FS.makeDirectoryAsync(dir, { intermediates: true });
    let done = 0;
    for (let i = 0; i < pages.length; i++) {
      if (t.cancelled) break;
      if (t.paused) { t.state = 'paused'; db.dlUpsert(t.chapterId, 'paused', done, t.total); emit(); syncNotif(); t.busy = false; return; }
      const p = pages[i];
      const dest = `${dir}${i}.jpg`;
      if (p.uri.startsWith('file://')) {
        done = i + 1; t.done = done; continue; // already local
      }
      const ex = await FS.getInfoAsync(dest);
      if (!ex.exists) await FS.downloadAsync(p.uri, dest); // proxied url → backend adds UA
      await db.savePageLocal(p.id, dest);
      done = i + 1; t.done = done;
      db.dlUpsert(t.chapterId, 'running', done, t.total);
      emit(); syncNotif();
    }
    if (t.cancelled) { await wipe(t); return; }
    t.state = 'done'; t.done = t.total;
    await db.setDownloaded(t.chapterId, true);
    await db.removeDownloadTask(t.chapterId);
    active = active.filter((x) => x !== t);
    emit(); syncNotif(); pump();
  } catch {
    t.state = 'error'; db.dlUpsert(t.chapterId, 'error', t.done, t.total);
    active = active.filter((x) => x !== t); emit(); syncNotif(); pump();
  } finally { t.busy = false; }
}

async function wipe(t: Task) {
  const dir = dirFor(t.chapterId);
  const ex = await FS.getInfoAsync(dir);
  if (ex.exists) await FS.deleteAsync(dir, { idempotent: true });
  await db.clearPageLocals(t.chapterId);
  await db.removeDownloadTask(t.chapterId);
  active = active.filter((x) => x !== t);
  queue = queue.filter((x) => x !== t);
  emit(); syncNotif(); pump();
}

export function cancel(chapterId: string) {
  const t = [...active, ...queue].find((x) => x.chapterId === chapterId);
  if (!t) return;
  t.cancelled = true; t.paused = false;
  if (!t.busy) wipe(t);
  else { active = active.filter((x) => x !== t); queue = queue.filter((x) => x !== t); emit(); pump(); }
}
export function cancelAll() {
  [...active, ...queue].forEach((t) => { t.cancelled = true; t.paused = false; });
  if (!active.some((t) => t.busy)) { active = []; queue = []; emit(); syncNotif(); }
}
export function pauseAll() { active.forEach((t) => { t.paused = true; }); emit(); }
export function resumeAll() {
  active.forEach((t) => { if (t.state === 'paused') { t.paused = false; t.state = 'running'; run(t); } });
  queue.forEach((t) => { t.paused = false; });
  emit(); pump();
}

function syncNotif() {
  if (Platform.OS !== 'android') return;
  const cur = active.find((t) => t.state === 'running') || active[0] || queue[0];
  (async () => {
    await ensureChannelSafe();                       // <-- added, guarded
    if (notifId) { try { await Notifications.dismissNotificationAsync(notifId); } catch {} notifId = null; }
    if (!cur) return;
    const pct = Math.round((cur.done / Math.max(1, cur.total)) * 100);
    try {
      notifId = await Notifications.scheduleNotificationAsync({
        content: { title: 'Makimono · Downloads', body: `${cur.mangaTitle} — ${pct}% · ${cur.title}`, sticky: true, data: { kind: 'dl' } },
        trigger: null,
      });
    } catch { notifId = null; }
  })();
}