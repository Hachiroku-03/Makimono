import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import * as db from '../db/repo';
import { useApp } from '../store';
import { latestChapter } from '../sources/mangadex';

// Expo Go ignores app.json config plugins and trims natives, so every notification call here
// throws (often synchronously, at import) and crash-loops the runtime. Detect that host and make
// the whole service inert instead of fatal. In a dev build / preview APK appOwnership !== 'expo',
// so notifications work normally there.
const NOTIFY_OK =
  Platform.OS !== 'web' && (Constants as any).appOwnership !== 'expo';

if (NOTIFY_OK) {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch { /* native not ready on this host — stay inert, never crash */ }
}

const THROTTLE_MS = 15 * 60 * 1000;
let appState: string = AppState.currentState ?? 'active';
let running = false;

// Map a notification payload to a route. Guarded so an out-of-date store (no setNotifRoute)
// degrades to a console warning instead of throwing and reloading/crashing the app on tap.
function routeResponse(res: any) {
  const d: any = res?.notification?.request?.content?.data ?? {};
  const st = useApp.getState();
  if (typeof (st as any).setNotifRoute !== 'function') {
    console.warn('[notify] store has no setNotifRoute — replace src/store.ts with the updated version');
    return;
  }
  if (d.kind === 'pick' && d.mangaId) st.setNotifRoute({ kind: 'details', id: d.mangaId });
  else if (d.kind === 'dl') st.setNotifRoute({ kind: 'downloads' });
}

let routerRegistered = false;
let sawLiveTap = false; // true once the warm listener fires, so the cold-start read won't replay it
export function registerNotificationRouter() {
  if (!NOTIFY_OK || routerRegistered) return;
  routerRegistered = true;
  try {
    Notifications.addNotificationResponseReceivedListener((res) => { sawLiveTap = true; routeResponse(res); });
  } catch { /* host can't register a listener — skip, no crash */ }
  // App launched FROM the notification (was killed): the tap predates the listener above, so the
  // only way to catch it is the pending-response read. Wrapped so a sync native throw can't crash.
  try {
    const getLast = (Notifications as any).getLastNotificationResponseAsync;
    if (typeof getLast === 'function') {
      getLast()
        .then((res: any) => { if (res && !sawLiveTap) routeResponse(res); })
        .catch(() => {});
    }
  } catch { /* method missing or threw synchronously on this host — ignore */ }
}

async function fire(title: string, body: string, mangaId?: string) {
  if (!NOTIFY_OK) return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: 'default', data: mangaId ? { kind: 'pick', mangaId } : undefined },
      trigger: null,
    });
  } catch { /* can't schedule on this host — skip silently */ }
}

async function checkOnce(force = false): Promise<number> {
  if (running) return 0;

  const settings = await db.readSettings();
  if (settings.notify_enabled === '0' && !force) return 0;

  const last = Number(settings.notify_last_check ?? 0);
  if (!force && Date.now() - last < THROTTLE_MS) return 0;

  running = true;
  try {
    await db.writeSetting('notify_last_check', String(Date.now()));

    const targets = await db.getNotifyTargets();
    let found = 0;

    for (const t of targets) {
      if (t.source_name !== 'MangaDex') continue;

      try {
        const latest = await latestChapter(t.remote_id);
        if (!latest) continue;

        const seenKey = `notify_seen_${t.id}`;
        const seen = Number(settings[seenKey] ?? 0);

        if (latest.published_at > seen) {
          if (seen > 0) {
            found++;
            await fire(t.title, `New: ${latest.title}`, t.id);   // tap → that manga (inert on Expo Go)
          }
          await db.writeSetting(seenKey, String(latest.published_at));
        }
      } catch {
        // skip this manga on network error
      }
    }

    if (found > 0) await db.bumpRev();
    return found;
  } finally {
    running = false;
  }
}

export async function ensurePermission() {
  if (!NOTIFY_OK) return;                 // never poke the native permission flow on a host that can't honor it
  registerNotificationRouter();
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.status !== 'granted') await Notifications.requestPermissionsAsync();
  } catch { /* permission flow unavailable on this build — alerts just won't fire, app still runs */ }
}

export async function checkNow(bump: () => void): Promise<number> {
  const n = await checkOnce(true);
  bump();
  return n;
}

async function maybeRandomPick() {
  const s = await db.readSettings();
  if (s.notify_enabled === '0' || s.suggest_enabled === '0') return;
  const last = Number(s.suggest_notified_at ?? 0);
  if (Date.now() - last < 20 * 3600 * 1000) return;          // ~once a day
  let title = '', mangaId = '';
  const lib = await db.getRandomLibrary();                   // offline-safe: your library first
  if (lib) { title = lib.title; mangaId = lib.id; }
  else if ((s.sync_url ?? '').trim()) {
    try {
      const { discoveryFeed } = await import('../sources/mangadex');
      const r = await discoveryFeed('random', 1);
      if (r[0]) { title = r[0].title; mangaId = r[0].id; }
    } catch { /* no proxy / offline → just skip the live pick */ }
  }
  if (!title || !NOTIFY_OK) return;
  await db.writeSetting('suggest_notified_at', String(Date.now()));
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Makimono · Pick for you', body: `Give “${title}” a shot — tap to open the app.`, data: { kind: 'pick', mangaId } },
      trigger: null,
    });
  } catch { /* can't schedule on this host — skip silently */ }
}

export function startNotifyWatcher(bump: () => void) {
  ensurePermission();
  checkOnce().then(() => bump()).catch(() => {});
  maybeRandomPick().catch(() => {});                          // fire-and-forget, never blocks boot
  const sub = AppState.addEventListener('change', (next) => {
    if (/inactive|background/.test(appState) && next === 'active') {
      checkOnce().then(() => bump()).catch(() => {});
    }
    appState = next;
  });

  return () => sub.remove();
}