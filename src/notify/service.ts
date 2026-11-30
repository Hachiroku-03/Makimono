import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as db from '../db/repo';
import { latestChapter } from '../sources/mangadex';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const THROTTLE_MS = 15 * 60 * 1000;
let appState: string = AppState.currentState ?? 'active';
let running = false;

async function fire(title: string, body: string) {
  await Notifications.scheduleNotificationAsync({
    content: { title, body, sound: 'default' },
    trigger: null,
  });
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
            await fire(t.title, `New: ${latest.title}`);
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
  if (Platform.OS === 'web') return;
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

export function startNotifyWatcher(bump: () => void) {
  ensurePermission();
  checkOnce().then(() => bump());

  const sub = AppState.addEventListener('change', (next) => {
    if (/inactive|background/.test(appState) && next === 'active') {
      checkOnce().then(() => bump());
    }
    appState = next;
  });

  return () => sub.remove();
}