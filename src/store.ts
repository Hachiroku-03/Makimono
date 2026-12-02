import { create } from 'zustand';
import { readSettings, writeSetting } from './db/repo';

export type Settings = {
  theme: string; black: boolean;
  readerMode: 'webtoon' | 'paged'; gap: number; dim: number;
  keepAwake: boolean; cropBorders: boolean; rtl: boolean;
  gridScale: number; libraryView: 'grid' | 'list'; librarySort: string;
  showUnread: boolean; showProgress: boolean; quickFilters: boolean;
  continueFab: boolean; navLabels: boolean; exitConfirm: boolean;
};

const DEFAULTS: Settings = {
  theme: 'makimono', black: true,
  readerMode: 'webtoon', gap: 0, dim: 0,
  keepAwake: true, cropBorders: false, rtl: false,
  gridScale: 100, libraryView: 'grid', librarySort: 'recent',
  showUnread: true, showProgress: true, quickFilters: true,
  continueFab: true, navLabels: true, exitConfirm: false,
};

type Snack = { id: number; msg: string; undo?: () => void } | null;

// Where a tapped notification wants to land. Transient — never persisted, cleared after use.
type NotifRoute = { kind: 'downloads' } | { kind: 'details'; id: string } | null;

type AppStore = {
  ready: boolean; rev: number; settings: Settings; snack: Snack; hideNav: boolean;
  notifRoute: NotifRoute;
  boot: () => Promise<void>;
  bump: () => void;
  set: <K extends keyof Settings>(k: K, v: Settings[K]) => void;
  setHideNav: (v: boolean) => void;
  toast: (msg: string, undo?: () => void) => void;
  dismiss: () => void;
  setNotifRoute: (r: NotifRoute) => void;
};

export const useApp = create<AppStore>((set, get) => ({
  ready: false, rev: 0, settings: DEFAULTS, snack: null, hideNav: false,
  notifRoute: null,
  boot: async () => {
    const raw = await readSettings();
    const s: any = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS)) {
      if (raw[k] === undefined) continue;
      const d = (DEFAULTS as any)[k];
      s[k] = typeof d === 'boolean' ? raw[k] === '1'
        : typeof d === 'number' ? Number(raw[k]) : raw[k];
    }
    set({ settings: s, ready: true });
  },
  bump: () => set({ rev: get().rev + 1 }),
  set: (k, v) => {
    set({ settings: { ...get().settings, [k]: v } });
    writeSetting(k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
  },
  setHideNav: (v) => { if (get().hideNav !== v) set({ hideNav: v }); },
  toast: (msg, undo) => {
    const id = Date.now();
    set({ snack: { id, msg, undo } });
    setTimeout(() => { if (get().snack?.id === id) set({ snack: null }); }, 5000);
  },
  dismiss: () => set({ snack: null }),
  setNotifRoute: (r) => set({ notifRoute: r }),
}));