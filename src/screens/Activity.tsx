import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, Pressable, TextInput, StyleSheet, RefreshControl, Animated, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Network from 'expo-network';
import { P } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import ServerUpdates from './ServerUpdates';
import { Header, IconBtn, Icon, Empty, CapyEmpty, Cover, Snack, useAccent, useBg, dayLabel, timeLabel } from '../Ui';

const group = (rows: any[], key: string) => {
  const m = new Map<string, any[]>();
  rows.forEach((r) => {
    const k = dayLabel(r[key]);
    m.set(k, [...(m.get(k) ?? []), r]);
  });
  return [...m.entries()].map(([title, data]) => ({ title, data }));
};

export function Updates({ open }: any) {
  const a = useAccent();
  const bg = useBg();
  const rev = useApp((s) => s.rev);
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);
  const [rows, setRows] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  const load = () => db.getUpdates().then(setRows);
  useEffect(() => { load(); }, [rev]);
  const sections = useMemo(() => group(rows, 'published_at'), [rows]);
  const fresh = rows.filter((r) => !r.read).length;

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <Header title="Updates" sub={`${fresh} new chapters`}
        right={<IconBtn name="checkmark-done" onPress={async () => {
          const ids = rows.filter((r) => !r.read).map((r) => r.chapter_id);
          if (!ids.length) return toast('Everything is already read');
          await db.markChapters(ids, true); bump(); toast(`${ids.length} chapters marked read`);
        }} />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 110 }}
        refreshControl={<RefreshControl refreshing={busy} tintColor={a} onRefresh={async () => { setBusy(true); await load(); setBusy(false); }} />}>
        {rows.length === 0 ? (
          <CapyEmpty icon="notifications-outline" title="No updates" hint="New chapters from titles in your library appear here." />
        ) : sections.map((sec) => (
          <View key={sec.title}>
            <Text style={st.section}>{sec.title}</Text>
            {sec.data.map((item: any) => (
              <Pressable key={item.chapter_id} onPress={() => open(item.manga_id)} style={st.row}>
                <Cover uri={item.cover_url} w={46} h={68} radius={9} label={item.manga_title} />
                <View style={{ flex: 1 }}>
                  <Text style={st.t} numberOfLines={1}>{item.manga_title}</Text>
                  <Text style={[st.c, !item.read && { color: a }]} numberOfLines={1}>{item.title}</Text>
                  <Text style={st.time}>{timeLabel(item.published_at)}</Text>
                </View>
                {!item.read && <View style={[st.dot, { backgroundColor: P.salmon }]} />}
                <IconBtn name={item.read ? 'ellipse-outline' : 'checkmark-circle-outline'} size={18}
                  onPress={async () => { await db.markChapters([item.chapter_id], !item.read); bump(); }} />
              </Pressable>
            ))}
          </View>
        ))}
           <ServerUpdates open={open} />
      </ScrollView>
      <Snack />
    </View>
  );
}

export function History({ open, resume }: any) {
  const a = useAccent();
  const bg = useBg();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const rev = useApp((s) => s.rev);
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);
  const settings = useApp((s) => s.settings);
  const setHideNav = useApp((s) => s.setHideNav);
  const [rows, setRows] = useState<any[]>([]);
  const [cont, setCont] = useState<any>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(true);
  const [sb, setSb] = useState({ h: 0, y: 0, on: false });
  const viewH = useRef(0);
  const contentH = useRef(0);
  const offY = useRef(0);
  const collapsedRef = useRef(false);
  const fabW = useRef(new Animated.Value(150)).current;
  const fabLabel = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Network.getNetworkStateAsync().then((s) => setOnline(!!s.isConnected));
    const sub = Network.addNetworkStateListener((s) => setOnline(!!s.isConnected));
    return () => sub.remove();
  }, []);

  const load = async () => {
    setRows(await db.getHistory());
    setCont(await db.getContinue());
  };
  useEffect(() => { load(); }, [rev]);
  useEffect(() => () => setHideNav(false), []);

  const updSb = () => {
    const vh = viewH.current, ch = contentH.current;
    if (ch <= vh + 4) { setSb({ h: 0, y: 0, on: false }); return; }
    const h = Math.max(28, (vh * vh) / ch);
    const y = (offY.current / (ch - vh)) * (vh - h);
    setSb({ h, y, on: true });
  };

  const setCollapsed = (c: boolean) => {
    if (collapsedRef.current === c) return;
    collapsedRef.current = c;
    setHideNav(c);
    Animated.parallel([
      Animated.timing(fabW, { toValue: c ? 52 : 150, duration: 240, useNativeDriver: false }),
      Animated.timing(fabLabel, { toValue: c ? 0 : 1, duration: 180, useNativeDriver: false }),
    ]).start();
  };

  const visible = useMemo(() => {
    let r = online ? rows : rows.filter((x) => x.downloaded);
    if (q.trim()) r = r.filter((x) => (x.manga_title + ' ' + x.title).toLowerCase().includes(q.toLowerCase()));
    return r;
  }, [rows, q, online]);
  const sections = useMemo(() => group(visible, 'updated_at'), [visible]);

  const cols = Math.max(2, Math.min(6, Math.round((width - 32) / (104 * ((settings.gridScale ?? 100) / 100)))));
  const cw = (width - 32 - (cols - 1) * 12) / cols;

  const clear = async () => {
    if (!rows.length) return;
    const snap = await db.removeHistory(rows.map((r) => r.chapter_id));
    bump();
    toast('Reading history cleared', async () => { await db.restoreProgress(snap); bump(); });
  };
  const removeOne = async (item: any) => {
    const snap = await db.removeHistory([item.chapter_id]);
    bump();
    toast('Removed from history', async () => { await db.restoreProgress(snap); bump(); });
  };

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <Header title="History" sub={`${visible.length} chapters${online ? '' : ' · offline'}`}
        right={<IconBtn name="trash-outline" tint={P.magenta} onPress={clear} />} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <View style={st.search}>
          <Icon name="search" size={16} color={P.faint} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search history…" placeholderTextColor={P.faint}
            style={st.input} selectionColor={a} />
          {!!q && <IconBtn name="close-circle" size={16} onPress={() => setQ('')} />}
        </View>
        {!online && (
          <View style={st.offline}>
            <Icon name="cloud-offline-outline" size={14} color={P.amber} />
            <Text style={st.offlineT}>Offline — showing downloaded chapters only</Text>
          </View>
        )}
      </View>

      <View style={{ flex: 1 }}
        onLayout={(e) => { viewH.current = e.nativeEvent.layout.height; updSb(); }}>
        <ScrollView
          scrollEventThrottle={16}
          onScroll={(e) => {
            const y = e.nativeEvent.contentOffset.y;
            offY.current = y; updSb();
            if (y > 80) setCollapsed(true);
            else if (y < 40) setCollapsed(false);
          }}
          onContentSizeChange={(_w, h) => { contentH.current = h; updSb(); }}
          refreshControl={<RefreshControl refreshing={busy} tintColor={a} onRefresh={async () => { setBusy(true); await load(); setBusy(false); }} />}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 130 }}>
          {visible.length === 0 ? (
            <CapyEmpty icon="time-outline" title={q ? 'No matches' : online ? 'No history yet' : 'Nothing available offline'}
              hint={q ? 'Try another title.' : online ? 'Everything you read is tracked here, on this device only.' : 'Download chapters to read them without a connection.'} />
          ) : sections.map((sec) => {
            const chunks: any[][] = [];
            for (let i = 0; i < sec.data.length; i += cols) chunks.push(sec.data.slice(i, i + cols));
            return (
              <View key={sec.title}>
                <Text style={st.section}>{sec.title}</Text>
                {chunks.map((row, ri) => (
                  <View key={ri} style={{ flexDirection: 'row', gap: 12, marginBottom: 16 }}>
                    {row.map((item) => {
                      const pct = Math.round(((item.page_index + 1) / item.page_count) * 100);
                      return (
                        <Pressable key={item.chapter_id} style={{ width: cw }}
                          onPress={() => resume(item.chapter_id)} onLongPress={() => removeOne(item)}>
                          <Cover uri={item.cover_url} w={cw} h={cw * 1.42} radius={12} pct={pct} label={item.manga_title} />
                          <Text style={st.t2} numberOfLines={2}>{item.manga_title}</Text>
                          <Text style={st.c} numberOfLines={1}>{item.title}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            );
          })}
        </ScrollView>
        {sb.on && (
          <View pointerEvents="none" style={{ position: 'absolute', right: 2, top: 0, bottom: 0, width: 3 }}>
            <View style={{ position: 'absolute', top: sb.y, width: 3, height: sb.h, borderRadius: 2, backgroundColor: P.faint }} />
          </View>
        )}
      </View>

      {settings.continueFab && cont && (
        <Animated.View style={[st.fab, { width: fabW, backgroundColor: a, bottom: 84 + insets.bottom }]}>
          <Pressable style={st.fabInner} onPress={() => resume(cont.chapter_id)}>
            <Icon name="book" size={19} color={P.ink} />
            {/* width + leading gap collapse to 0 with the fade, so the icon is the only thing in
                flow when collapsed and therefore centers perfectly (opacity:0 alone wouldn't). */}
            <Animated.View style={[st.fabLabel, {
              width: fabLabel.interpolate({ inputRange: [0, 1], outputRange: [0, 88] }),
              marginLeft: fabLabel.interpolate({ inputRange: [0, 1], outputRange: [0, 8] }),
              opacity: fabLabel,
            }]}>
              <Text style={st.fabT}>Continue</Text>
            </Animated.View>
          </Pressable>
        </Animated.View>
      )}
      <Snack />
    </View>
  );
}

const st = StyleSheet.create({
  section: { color: P.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1.1, textTransform: 'uppercase', marginTop: 14, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, marginBottom: 8, borderRadius: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.hair },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 42, borderRadius: 21, backgroundColor: P.surface, borderWidth: 1, borderColor: P.line },
  input: { flex: 1, color: P.text, fontSize: 14, padding: 0 },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, paddingHorizontal: 12, height: 32, borderRadius: 10, backgroundColor: P.amber + '1a', borderWidth: 1, borderColor: P.amber + '44' },
  offlineT: { color: P.amber, fontSize: 11.5, fontWeight: '700' },
  t: { color: P.text, fontSize: 13.5, fontWeight: '700' },
  t2: { color: P.text, fontSize: 12.5, fontWeight: '700', marginTop: 7, lineHeight: 16 },
  c: { color: P.dim, fontSize: 11.5, marginTop: 3 },
  time: { color: P.faint, fontSize: 11, marginTop: 3 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  fab: { position: 'absolute', right: 16, height: 52, borderRadius: 16, overflow: 'hidden', elevation: 6, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  fabInner: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  fabLabel: { overflow: 'hidden' },
  fabT: { color: P.ink, fontSize: 14, fontWeight: '900' },
});