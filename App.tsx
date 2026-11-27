import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, BackHandler } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as NavigationBar from 'expo-navigation-bar';
import { P } from './src/theme';
import { useApp } from './src/store';
import { seedIfEmpty } from './src/db/repo';
import { Icon, Screen, Loading, Capybara, useAccent, useBg } from './src/Ui';
import Library from './src/screens/Library';
import { Updates, History } from './src/screens/Activity';
import Browse from './src/screens/Browse';
import More from './src/screens/More';
import Details from './src/screens/Details';
import ReaderScreen from './src/reader/ReaderScreen';
import Appearance from './src/screens/Appearance';
import { DownloadsScreen, BookmarksScreen, SourcesScreen } from './src/screens/Pages';

type Tab = 'library' | 'updates' | 'browse' | 'history' | 'more';
type Route = 
  | { k: 'details'; id: string } 
  | { k: 'reader'; id: string } 
  | { k: 'appearance' }
  | { k: 'downloads' }
  | { k: 'bookmarks' }
  | { k: 'sources' };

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
  const navLabels = useApp((s) => s.settings.navLabels);
  const [tab, setTab] = useState<Tab>('library');
  const [stack, setStack] = useState<Route[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const lastBack = useRef(0);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    (async () => {
      try { await seedIfEmpty(); await boot(); }
      catch (e: any) { setErr(e?.message ?? String(e)); }
    })();
  }, [boot]);

  useEffect(() => {
    // SDK 58 removed the typed nav-bar color APIs (edge-to-edge makes them
    // unnecessary in real builds). Call defensively; no-op where absent.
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
      if (stack.length) { pop(); return true; }
      if (tab !== 'library') { setTab('library'); return true; }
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
          jump={(id: string) => setStack((st) => [...st.slice(0, -1), { k: 'reader', id }])}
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
        <Details id={topRoute.id} back={pop} read={openReader} openManga={openDetails} />
      </>
    );
  }

  const navBg = bg === '#000000' ? '#000000f5' : '#0b0d14f2';

  return (
    <Screen>
      <StatusBar style="light" />
      <View style={{ flex: 1 }}>
        {tab === 'library' && <Library open={openDetails} />}
        {tab === 'updates' && <Updates open={openDetails} />}
        {tab === 'browse' && <Browse open={openDetails} openPage={(p: string) => push({ k: p } as Route)} />}
        {tab === 'history' && <History open={openDetails} resume={openReader} />}
        {tab === 'more' && <More openAppearance={() => push({ k: 'appearance' })} />}
      </View>

      <View style={[s.nav, { backgroundColor: navBg, paddingBottom: 12 + insets.bottom }]}>
        {TABS.map((t) => {
          const on = tab === t.id;
          return (
            <Pressable key={t.id} onPress={() => setTab(t.id)} style={s.tab}>
              <View style={[s.tabIcon, on && { backgroundColor: a + '1f' }]}>
                <Icon name={on ? t.icon : `${t.icon}-outline`} size={19} color={on ? a : P.faint} />
              </View>
              {navLabels && <Text style={[s.tabT, { color: on ? a : P.faint }]}>{t.label}</Text>}
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  nav: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row',
    borderTopWidth: 1, borderColor: P.hair, paddingTop: 8,
  },
  tab: { flex: 1, alignItems: 'center', gap: 4 },
  tabIcon: { width: 46, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tabT: { fontSize: 10.5, fontWeight: '700' },
  err: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 30 },
  errT: { color: P.magenta, fontSize: 13, textAlign: 'center' },
});