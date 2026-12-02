import { Platform } from 'react-native';
import * as FSL from 'expo-file-system/legacy';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import * as db from '../db/repo';
import { proxyUrl } from '../sources/proxy';

const FS = FSL as any; // legacy typings disagree with the real 2-arg signatures

// Expo Go can't honor the notifications config plugin; make the shade row inert there instead of
// letting a native call throw and crash the import chain (App.tsx imports this at boot).
const NOTIFY_OK = Platform.OS !== 'web' && (Constants as any).appOwnership !== 'expo';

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

// ---- download notification: post once per real state change, never repost while streaming ----
// expo-notifications can't edit a shown notification in place, so a repost = a new arrival = a
// new heads-up pop. Android also freezes a channel's importance on first creation, so a MIN
// channel can't be retro-fixed. Therefore the shade row appears once per transition and stays
// put during progress; the live % lives on the in-app Downloads screen. Zero re-pops.
const CHANNEL_ID = 'makimono_dl';      // fresh id => OS honors MIN (old 'downloads' was frozen)
const CHANNEL_NAME = 'Downloads';

let channelDone = false;
async function ensureChannelSafe() {
  if (!NOTIFY_OK || Platform.OS !== 'android' || channelDone) return;
  const A = (Notifications as any).AndroidImportance;
  const imp = A?.MIN ?? A?.LOW;                 // never hand undefined to native
  const opts: any = { name: CHANNEL_NAME, vibrationPattern: [0, 0], lightColor: '#b49df9' };
  if (typeof imp === 'number') opts.importance = imp;
  try { await Notifications.setNotificationChannelAsync(CHANNEL_ID, opts); channelDone = true; }
  catch { /* non-fatal; in-app queue still works */ }
}

let postedKey = '';                             // `${chapterId}|${state}` of the row currently shown
const stateWord = (st: DlState) =>
  st === 'running' ? 'Downloading…' : st === 'paused' ? 'Paused' :
  st === 'queued' ? 'Queued' : st === 'error' ? 'Failed' : 'Done';

export async function initDownloads() {
  if (initialised) return; initialised = true;
  // channel is created lazily + safely on first schedule, NOT at boot
  const rows = await db.listDownloadTasks();
  for (const r of rows) {
    if (r.state === 'done') continue;
    const m = await db.getChapter(r.chapter_id).catch(() => null);
    if (!m) { await db.removeDownloadTask(r.chapter_id); continue; }
    const st: DlState = r.state === 'running' ? 'paused' : r.state === 'error' ? 'queued' : (r.state as DlState);
    queue.push(mkTask(m, st, r.bytes_done, r.bytes_total));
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
    const { getPageUrls } = await import('../sources/mangadex');   // raw urls, force fresh
    const live = await getPageUrls(t.chapterId, true);
    if (!live.length) throw new Error('no pages');
    t.total = live.length;
    const dir = dirFor(t.chapterId);
    await FS.makeDirectoryAsync(dir, { intermediates: true });
    let done = 0;
    for (let i = 0; i < live.length; i++) {
      if (t.cancelled) break;
      if (t.paused) { t.state = 'paused'; db.dlUpsert(t.chapterId, 'paused', done, t.total); emit(); syncNotif(); t.busy = false; return; }
      const raw = live[i];                       // { url, saver? }  RAW canonical url
      const dest = `${dir}${i}.jpg`;
      const ex = await FS.getInfoAsync(dest);
      if (!ex.exists) await FS.downloadAsync(proxyUrl(raw.url), dest);   // proxied → backend adds UA
      const pid = await db.upsertPage(t.chapterId, i, raw.url);          // CREATE the row (stable id)
      await db.savePageLocal(pid, dest);                                // now the UPDATE hits a real row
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

export function retryErrors() {
  db.listDownloadTasks().then((rows) => {
    for (const r of rows) {
      if (r.state !== 'error') continue;
      if ([...active, ...queue].some((t) => t.chapterId === r.chapter_id)) continue;
      db.getChapter(r.chapter_id).then((m) => {
        if (!m) return;
        queue.push(mkTask(m, 'queued'));
        db.dlUpsert(r.chapter_id, 'queued', 0, 0);
        emit(); pump();
      });
    }
  });
}


function syncNotif() {
  if (!NOTIFY_OK || Platform.OS !== 'android') return;
  // only ever show the actively-running / paused / failed chapter; ignore pure-queue items so a
  // not-yet-started download doesn't throw a transient pop — it pops once, when it truly begins.
  const cur =
    active.find((t) => t.state === 'running') ||
    active.find((t) => t.state === 'paused')  ||
    active.find((t) => t.state === 'error')   ||
    active[0];
  const key = cur ? `${cur.chapterId}|${cur.state}` : '';
  if (key === postedKey) return;                // same chapter + same state => do NOTHING (no re-pop)
  postedKey = key;
  (async () => {
    await ensureChannelSafe();
    if (notifId) { try { await Notifications.dismissNotificationAsync(notifId); } catch {} notifId = null; }
    if (!cur) return;                           // queue drained => row cleared silently, no new pop
    try {
      notifId = await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Makimono · Downloads',
          body: `${stateWord(cur.state)} · ${cur.mangaTitle} — ${cur.title}`,
          data: { kind: 'dl' },
        },
        trigger: null,
      });
    } catch { notifId = null; }
  })();
}