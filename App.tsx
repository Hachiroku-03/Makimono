import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, BackHandler, Animated, AppState } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as NavigationBar from 'expo-navigation-bar';
import * as Network from 'expo-network';
import { P } from './src/theme';
import { useApp } from './src/store';
import * as db from './src/db/repo';
import * as manager from './src/download/manager';
import { Icon, Screen, Loading, Capybara, useAccent, useBg } from './src/Ui';
import Library from './src/screens/Library';
import { Updates, History } from './src/screens/Activity';
import Browse from './src/screens/Browse';
import More from './src/screens/More';
import Details from './src/screens/Details';
import ReaderScreen from './src/reader/ReaderScreen';
import Appearance from './src/screens/Appearance';
import SyncScreen from './src/screens/Sync';
import Catalog from './src/screens/Catalog';
import MangaDexSearch from './src/screens/MangaDexSearch';
import Stats from './src/screens/Stats';
import Suggestions from './src/screens/Suggestions';
import { startNotifyWatcher } from './src/notify/service';
import { setProxyOrigin } from './src/sources/proxy';
import DownloadsScreen from './src/screens/Downloads';   // was: { DownloadsScreen } from './src/screens/Pages'
import { initDownloads } from './src/download/manager';
import { BookmarksScreen, SourcesScreen } from './src/screens/Pages';

type Tab = 'library' | 'updates' | 'browse' | 'history' | 'more';

type Route =
  | { k: 'details'; id: string }
  | { k: 'reader'; id: string }
  | { k: 'appearance' }
  | { k: 'downloads' }
  | { k: 'bookmarks' }
  | { k: 'sources' }
  | { k: 'sync' }
  | { k: 'catalog' }
  | { k: 'mangadex' }
  | { k: 'stats' }
  | { k: 'suggestions' };

const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'library', icon: 'library', label: 'Library' },
  { id: 'updates', icon: 'notifications', label: 'Updates' },
  { id: 'browse', icon: 'compass', label: 'Browse' },
  { id: 'history', icon: 'time', label: 'History' },
  { id: 'more', icon: 'ellipsis-horizontal', label: 'More' },
];

function Root() {
  const a = useAccent();
  const bg = useBg();
  const ready = useApp((s) => s.ready);
  const boot = useApp((s) => s.boot);
  const bump = useApp((s) => s.bump);
  const navLabels = useApp((s) => s.settings.navLabels);
  const hideNav = useApp((s) => s.hideNav);
  const notifRoute = useApp((s) => s.notifRoute);
  const setNotifRoute = useApp((s) => s.setNotifRoute);

  const [tab, setTab] = useState<Tab>('library');
  const [stack, setStack] = useState<Route[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const lastBack = useRef(0);
  const insets = useSafeAreaInsets();
  const navAnim = useRef(new Animated.Value(1)).current;
  const tabAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    (async () => {
      try {
        const s = await db.readSettings();      // read BEFORE anything renders
        setProxyOrigin(s.sync_url ?? '');
        await db.pruneMock();
        await boot();
        await initDownloads();                  // restore queue + start pumping
      } catch (e: any) { setErr(e?.message ?? String(e)); }
    })();
  }, [boot]);

  useEffect(() => startNotifyWatcher(bump), [bump]);

  // notification tap → navigate. Gated on `ready` so a cold-start tap can't call the DB before
  // boot() opened it (that race was the reload/crash). Wrapped end-to-end so nothing throws
  // unhandled; consumed once via setNotifRoute(null).
  useEffect(() => {
    if (!ready || !notifRoute) return;
    let cancelled = false;
    (async () => {
      try {
        if (notifRoute.kind === 'downloads') {
          setStack((st) => [...st, { k: 'downloads' }]);
        } else {
          const id = notifRoute.id;
          const exists = await db.getManga(id);
          if (cancelled) return;
          if (exists) {
            setStack((st) => [...st, { k: 'details', id }]);
          } else {
            try {
              const { getMangaDetails } = await import('./src/sources/mangadex');
              const live = await getMangaDetails(id);          // needs proxy/online
              await db.importMangaDexManga(live); bump();
              if (!cancelled) setStack((st) => [...st, { k: 'details', id }]);
            } catch {
              if (!cancelled) useApp.getState().toast('Reconnect to open this pick — it isn’t imported yet.');
            }
          }
        }
      } catch {
        if (!cancelled) useApp.getState().toast('Could not open from notification');
      } finally {
        if (!cancelled) setNotifRoute(null);
      }
    })();
    return () => { cancelled = true; };
  }, [ready, notifRoute]);

  // back online / back to foreground → re-queue any failed downloads (self-heal the silent error state)
  useEffect(() => {
    const retry = () => manager.retryErrors();
    const net = Network.addNetworkStateListener((s) => { if (s.isConnected) retry(); });
    const app = AppState.addEventListener('change', (n) => { if (n === 'active') retry(); });
    return () => { net.remove(); app.remove(); };
  }, []);

  useEffect(() => {
    Animated.timing(navAnim, {
      toValue: hideNav ? 0 : 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [hideNav]);

  useEffect(() => {
    tabAnim.setValue(0);
    Animated.spring(tabAnim, {
      toValue: 1,
      useNativeDriver: true,
      friction: 8,
      tension: 65,
    }).start();
  }, [tab]);

  useEffect(() => {
    const NB = NavigationBar as any;
    NB.setBackgroundColorAsync?.('#000000');
    NB.setButtonStyleAsync?.('light');
  }, []);

  const push = (r: Route) => setStack((s) => [...s, r]);
  const pop = () => setStack((s) => s.slice(0, -1));
  const openDetails = (id: string) => push({ k: 'details', id });
  const openReader = (id: string) => push({ k: 'reader', id });

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length) {
        pop();
        return true;
      }
      if (tab !== 'library') {
        setTab('library');
        return true;
      }
      if (useApp.getState().settings.exitConfirm) {
        const now = Date.now();
        if (now - lastBack.current < 2000) return false;
        lastBack.current = now;
        useApp.getState().toast('Press Back again to exit');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack.length, tab]);

  if (err) {
    return (
      <Screen>
        <View style={s.err}>
          <Capybara size={54} />
          <Text style={s.errT}>{err}</Text>
        </View>
      </Screen>
    );
  }

  if (!ready) return <Loading />;

  const topRoute = stack[stack.length - 1];

  if (topRoute?.k === 'reader') {
    return (
      <>
        <StatusBar style="light" />
        <ReaderScreen
          key={topRoute.id}
          chapterId={topRoute.id}
          back={pop}
          jump={(id: string) =>
            setStack((st) => [...st.slice(0, -1), { k: 'reader', id }])
          }
        />
      </>
    );
  }

  if (topRoute?.k === 'appearance') {
    return (
      <>
        <StatusBar style="light" />
        <Appearance back={pop} />
      </>
    );
  }

  if (topRoute?.k === 'downloads') {
    return (
      <>
        <StatusBar style="light" />
        <DownloadsScreen back={pop} open={openDetails} />
      </>
    );
  }

  if (topRoute?.k === 'bookmarks') {
    return (
      <>
        <StatusBar style="light" />
        <BookmarksScreen back={pop} open={openDetails} read={openReader} />
      </>
    );
  }

  if (topRoute?.k === 'sources') {
    return (
      <>
        <StatusBar style="light" />
        <SourcesScreen back={pop} />
      </>
    );
  }

  if (topRoute?.k === 'details') {
    return (
      <>
        <StatusBar style="light" />
        <Details
          key={topRoute.id}
          id={topRoute.id}
          back={pop}
          read={openReader}
          openManga={openDetails}
        />
      </>
    );
  }

  if (topRoute?.k === 'sync') {
    return (
      <>
        <StatusBar style="light" />
        <SyncScreen back={pop} />
      </>
    );
  }

  if (topRoute?.k === 'catalog') {
    return (
      <>
        <StatusBar style="light" />
        <Catalog back={pop} open={openDetails} />
      </>
    );
  }

  if (topRoute?.k === 'mangadex') {
    return (
      <>
        <StatusBar style="light" />
        <MangaDexSearch back={pop} open={openDetails} />
      </>
    );
  }

  if (topRoute?.k === 'stats') {
    return (
      <>
        <StatusBar style="light" />
        <Stats back={pop} />
      </>
    );
  }

  if (topRoute?.k === 'suggestions') {
    return (
      <>
        <StatusBar style="light" />
        <Suggestions back={pop} open={openDetails} />
      </>
    );
  }

  const navBg = bg === '#000000' ? '#000000f5' : '#0b0d14f2';

  return (
    <Screen>
      <StatusBar style="light" />

      <Animated.View
        style={{
          flex: 1,
          opacity: tabAnim,
          transform: [
            {
              translateY: tabAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [14, 0],
              }),
            },
          ],
        }}
      >
        {tab === 'library' && <Library open={openDetails} resume={openReader} />}
        {tab === 'updates' && <Updates open={openDetails} />}
        {tab === 'browse' && (
          <Browse
            open={openDetails}
            openPage={(p: string) => push({ k: p } as Route)}
          />
        )}
        {tab === 'history' && <History open={openDetails} resume={openReader} />}
        {tab === 'more' && (
          <More
            openAppearance={() => push({ k: 'appearance' })}
            openSync={() => push({ k: 'sync' })}
            openStats={() => push({ k: 'stats' })}
            openSources={() => push({ k: 'sources' })}
            openMangaDex={() => push({ k: 'mangadex' })}
          />
        )}
      </Animated.View>

      <Animated.View
        pointerEvents={hideNav ? 'none' : 'auto'}
        style={[
          s.nav,
          {
            backgroundColor: navBg,
            paddingBottom: 12 + insets.bottom,
            opacity: navAnim,
          },
        ]}
      >
        {TABS.map((t) => {
          const on = tab === t.id;
          return (
            <Pressable key={t.id} onPress={() => setTab(t.id)} style={s.tab}>
              <View style={[s.tabIcon, on && { backgroundColor: a + '1f' }]}>
                <Icon
                  name={on ? t.icon : `${t.icon}-outline`}
                  size={19}
                  color={on ? a : P.faint}
                />
              </View>
              {navLabels && (
                <Text style={[s.tabT, { color: on ? a : P.faint }]}>
                  {t.label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </Animated.View>
    </Screen>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Root />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const s = StyleSheet.create({
  nav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    borderTopWidth: 1,
    borderColor: P.hair,
    paddingTop: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  tabIcon: {
    width: 46,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabT: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  err: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 30,
  },
  errT: {
    color: P.magenta,
    fontSize: 13,
    textAlign: 'center',
  },
});