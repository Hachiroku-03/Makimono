import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { P } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import { Header, IconBtn, Icon, Cover, Empty, Row, Toggle, Snack, useAccent, useBg, top } from '../Ui';

function useGrid() {
  const { width } = useWindowDimensions();
  const gridScale = useApp((s) => s.settings.gridScale);
  const cols = Math.max(2, Math.min(6, Math.floor((width - 32) / (104 * ((gridScale ?? 100) / 100)))));
  return { cols, cw: (width - 32 - (cols - 1) * 10) / cols };
}

export function DownloadsScreen({ back, open }: any) {
  const a = useAccent();
  const bg = useBg();
  const { cols, cw } = useGrid();
  const rev = useApp((s) => s.rev);
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);
  const [rows, setRows] = useState<any[]>([]);
  const [view, setView] = useState<'list' | 'grid'>('list');
  useEffect(() => { db.getDownloaded().then(setRows); }, [rev]);

  const remove = async (d: any) => {
    await db.setDownloaded(d.chapter_id, false); bump(); toast('Removed from offline');
  };

  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: top() }}>
      <Header title="Downloads" sub={`${rows.length} chapters available offline`}
        left={<IconBtn name="chevron-back" onPress={back} />}
        right={<IconBtn name={view === 'grid' ? 'list' : 'grid'} onPress={() => setView(view === 'grid' ? 'list' : 'grid')} />} />
      {rows.length === 0 ? (
        <Empty icon="cloud-offline-outline" title="Nothing downloaded" hint="Chapters you cache from any details page appear here." />
      ) : view === 'list' ? (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
          {rows.map((d) => (
            <View key={d.chapter_id} style={s.row}>
              <Pressable style={{ flexDirection: 'row', gap: 12, flex: 1 }} onPress={() => open(d.manga_id)}>
                <Cover uri={d.cover_url} w={46} h={68} radius={9} label={d.manga_title} />
                <View style={{ flex: 1 }}>
                  <Text style={s.t} numberOfLines={1}>{d.manga_title}</Text>
                  <Text style={s.m} numberOfLines={1}>{d.chapter_title}</Text>
                  <Text style={s.meta}>Available offline</Text>
                </View>
              </Pressable>
              <IconBtn name="trash-outline" size={18} tint={P.magenta} onPress={() => remove(d)} />
            </View>
          ))}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 18 }}>
            {rows.map((d) => (
              <Pressable key={d.chapter_id} onPress={() => open(d.manga_id)} onLongPress={() => remove(d)} style={{ width: cw }}>
                <Cover uri={d.cover_url} w={cw} h={cw * 1.42} radius={12} label={d.manga_title} />
                <Text style={s.t2} numberOfLines={2}>{d.manga_title}</Text>
                <Text style={s.meta} numberOfLines={1}>{d.chapter_title}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.hint}>Long-press a cover to remove it from offline.</Text>
        </ScrollView>
      )}
      <Snack />
    </View>
  );
}

export function BookmarksScreen({ back, open, read }: any) {
  const a = useAccent();
  const bg = useBg();
  const { cols, cw } = useGrid();
  const rev = useApp((s) => s.rev);
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);
  const [rows, setRows] = useState<any[]>([]);
  const [view, setView] = useState<'list' | 'grid'>('list');
  useEffect(() => { db.getAllBookmarks().then(setRows); }, [rev]);

  const remove = async (b: any) => {
    const snap = b;
    await db.removeBookmark(b.id); bump();
    toast('Bookmark removed', async () => { await db.addBookmark(snap.chapter_id, snap.page_index); bump(); });
  };

  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: top() }}>
      <Header title="Bookmarks" sub={`${rows.length} saved pages`}
        left={<IconBtn name="chevron-back" onPress={back} />}
        right={<IconBtn name={view === 'grid' ? 'list' : 'grid'} onPress={() => setView(view === 'grid' ? 'list' : 'grid')} />} />
      {rows.length === 0 ? (
        <Empty icon="bookmark-outline" title="No bookmarks yet" hint="Open the reader menu (⋮) and choose Add bookmark." />
      ) : view === 'list' ? (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
          {rows.map((b) => (
            <View key={b.id} style={s.row}>
              <Pressable style={{ flexDirection: 'row', gap: 12, flex: 1 }} onPress={() => read(b.chapter_id)}>
                <Cover uri={b.cover_url} w={46} h={68} radius={9} label={b.manga_title} />
                <View style={{ flex: 1 }}>
                  <Text style={s.t} numberOfLines={1}>{b.manga_title}</Text>
                  <Text style={s.m} numberOfLines={1}>{b.chapter_title}</Text>
                  <Text style={s.meta}>Page {b.page_index + 1}</Text>
                </View>
              </Pressable>
              <IconBtn name="play" size={16} tint={a} onPress={() => read(b.chapter_id)} />
              <IconBtn name="trash-outline" size={18} tint={P.magenta} onPress={() => remove(b)} />
            </View>
          ))}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 18 }}>
            {rows.map((b) => (
              <Pressable key={b.id} onPress={() => read(b.chapter_id)} onLongPress={() => remove(b)} style={{ width: cw }}>
                <Cover uri={b.cover_url} w={cw} h={cw * 1.42} radius={12} label={b.manga_title} />
                <Text style={s.t2} numberOfLines={2}>{b.manga_title}</Text>
                <Text style={s.meta} numberOfLines={1}>{b.chapter_title} · p{b.page_index + 1}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.hint}>Tap a cover to jump to the page. Long-press to remove.</Text>
        </ScrollView>
      )}
      <Snack />
    </View>
  );
}

export function SourcesScreen({ back }: any) {
  const bg = useBg();
  const rev = useApp((s) => s.rev);
  const bump = useApp((s) => s.bump);
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { db.getSources().then(setRows); }, [rev]);

  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: top() }}>
      <Header title="Manga sources" sub={`${rows.filter((r) => r.enabled).length} of ${rows.length} on`}
        left={<IconBtn name="chevron-back" onPress={back} />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
        <View style={s.card}>
          {rows.map((so, i) => (
            <View key={so.id}>
              {i > 0 && <View style={s.sep} />}
              <Row icon={so.kind === 'local' ? 'folder-open' : so.kind === 'server' ? 'server' : 'albums'}
                label={so.name} hint={`${so.n} titles · ${so.lang}${so.enabled ? '' : ' · disabled'}`}
                right={<Toggle value={!!so.enabled} onChange={async (v: boolean) => {
                  await db.setSourceEnabled(so.id, v); bump(); setRows(await db.getSources());
                }} />} />
            </View>
          ))}
        </View>
        <View style={s.noteRow}>
          <Icon name="information-circle-outline" size={16} color={P.faint} />
          <Text style={s.note}>Disabled sources hide from Browse and never appear in search results.</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, marginBottom: 8, borderRadius: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.hair },
  t: { color: P.text, fontSize: 13.5, fontWeight: '700' },
  t2: { color: P.text, fontSize: 12.5, fontWeight: '700', marginTop: 7, lineHeight: 16 },
  m: { color: P.dim, fontSize: 12, marginTop: 3 },
  meta: { color: P.faint, fontSize: 11, marginTop: 3 },
  hint: { color: P.faint, fontSize: 11.5, marginTop: 14, textAlign: 'center' },
  card: { backgroundColor: P.surface, borderRadius: 16, borderWidth: 1, borderColor: P.hair, overflow: 'hidden' },
  sep: { height: 1, backgroundColor: P.hair },
  noteRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 16, paddingHorizontal: 4 },
  note: { flex: 1, color: P.faint, fontSize: 12, lineHeight: 18 },
});