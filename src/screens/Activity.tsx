import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, SectionList, ScrollView, Pressable, StyleSheet, RefreshControl, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { P } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import { Header, IconBtn, Icon, Empty, Fab, Cover, Snack, useAccent, useBg, dayLabel, timeLabel } from '../Ui';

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
      <SectionList
        sections={sections}
        keyExtractor={(i) => i.chapter_id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 110 }}
        refreshControl={<RefreshControl refreshing={busy} tintColor={a} onRefresh={async () => { setBusy(true); await load(); setBusy(false); }} />}
        ListEmptyComponent={<Empty icon="notifications-outline" title="No updates" hint="New chapters from titles in your library appear here." />}
        renderSectionHeader={({ section }) => <Text style={st.section}>{section.title}</Text>}
        renderItem={({ item }) => (
          <Pressable onPress={() => open(item.manga_id)} style={st.row}>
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
        )}
      />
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
  const [rows, setRows] = useState<any[]>([]);
  const [cont, setCont] = useState<any>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    db.getHistory().then(setRows);
    db.getContinue().then(setCont);
  }, [rev]);
  const sections = useMemo(() => group(rows, 'updated_at'), [rows]);

  const cols = Math.max(2, Math.min(6, Math.floor((width - 32) / (104 * ((settings.gridScale ?? 100) / 100)))));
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
      <Header title="History" sub={`${rows.length} chapters opened`} right={<IconBtn name="trash-outline" tint={P.magenta} onPress={clear} />} />
      {rows.length === 0 ? (
        <Empty icon="time-outline" title="No history yet" hint="Everything you read is tracked here, on this device only." />
      ) : (
        <ScrollView
          scrollEventThrottle={160}
          onScroll={(e) => setCollapsed(e.nativeEvent.contentOffset.y > 60)}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 130 }}>
          {sections.map((sec) => (
            <View key={sec.title}>
              <Text style={st.section}>{sec.title}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {sec.data.map((item) => {
                  const pct = Math.round(((item.page_index + 1) / item.page_count) * 100);
                  return (
                    <Pressable key={item.chapter_id}
                      onPress={() => resume(item.chapter_id)}
                      onLongPress={() => removeOne(item)}
                      style={{ width: cw }}>
                      <Cover uri={item.cover_url} w={cw} h={cw * 1.42} radius={12} pct={pct} label={item.manga_title} />
                      <Text style={st.t2} numberOfLines={2}>{item.manga_title}</Text>
                      <Text style={st.c} numberOfLines={1}>{item.title}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
        </ScrollView>
      )}
      {settings.continueFab && cont && (
        <Fab label="Continue" icon="book" collapsed={collapsed} bottom={84 + insets.bottom}
          onPress={() => resume(cont.chapter_id)} />
      )}
      <Snack />
    </View>
  );
}

const st = StyleSheet.create({
  section: { color: P.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1.1, textTransform: 'uppercase', marginTop: 16, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, marginBottom: 8, borderRadius: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.hair },
  t: { color: P.text, fontSize: 13.5, fontWeight: '700' },
  t2: { color: P.text, fontSize: 12.5, fontWeight: '700', marginTop: 7, lineHeight: 16 },
  c: { color: P.dim, fontSize: 11.5, marginTop: 3 },
  time: { color: P.faint, fontSize: 11, marginTop: 3 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});