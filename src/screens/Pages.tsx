import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { P } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import { Header, IconBtn, Icon, Cover, Empty, Row, Toggle, Snack, useAccent, useBg, top, dayLabel } from '../Ui';

const group = (rows: any[], key: string) => {
  const m = new Map<string, any[]>();
  rows.forEach((r) => {
    const k = dayLabel(r[key]);
    m.set(k, [...(m.get(k) ?? []), r]);
  });
  return [...m.entries()].map(([title, data]) => ({ title, data }));
};

function Collection({ type, back, open, read }: any) {
  const a = useAccent();
  const bg = useBg();
  const { width } = useWindowDimensions();
  const rev = useApp((s) => s.rev);
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);
  const settings = useApp((s) => s.settings);
  const [rows, setRows] = useState<any[]>([]);
  const [grid, setGrid] = useState(true);
  const [sel, setSel] = useState<string[]>([]);

  const isDl = type === 'downloads';
  const dateKey = isDl ? 'downloaded_at' : 'created_at';
  const idOf = (r: any) => (isDl ? r.chapter_id : r.id);

  const load = () => (isDl ? db.getDownloaded() : db.getAllBookmarks()).then(setRows);
  useEffect(() => { load(); }, [rev]);

  const sections = useMemo(() => group(rows, dateKey), [rows, dateKey]);
  const cols = Math.max(2, Math.min(6, Math.round((width - 32) / (104 * ((settings.gridScale ?? 100) / 100)))));
  const cw = (width - 32 - (cols - 1) * 12) / cols;
  const selecting = sel.length > 0;
  const toggle = (id: string) => setSel((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const removeOne = async (r: any) => {
    if (isDl) { await db.setDownloaded(r.chapter_id, false); bump(); toast('Removed from offline'); }
    else {
      const snap = r;
      await db.removeBookmark(r.id); bump();
      toast('Bookmark removed', async () => { await db.addBookmark(snap.chapter_id, snap.page_index); bump(); });
    }
    load();
  };
  const removeSel = async () => {
    for (const r of rows.filter((x) => sel.includes(idOf(x)))) {
      if (isDl) await db.setDownloaded(r.chapter_id, false);
      else await db.removeBookmark(r.id);
    }
    bump(); toast(`${sel.length} removed`); setSel([]); load();
  };

  const tile = (r: any) => {
    const id = idOf(r);
    const on = sel.includes(id);
    return (
      <Pressable key={id} style={{ width: cw }}
        onPress={() => (selecting ? toggle(id) : isDl ? open(r.manga_id) : read(r.chapter_id))}
        onLongPress={() => toggle(id)}>
        <View>
          <Cover uri={r.cover_url} w={cw} h={cw * 1.42} radius={12} label={r.manga_title} />
          {on && <View style={[s.selOverlay, { borderColor: a, backgroundColor: a + '33' }]}><Icon name="checkmark-circle" size={26} color={a} /></View>}
        </View>
        <Text style={s.t2} numberOfLines={2}>{r.manga_title}</Text>
        <Text style={s.c} numberOfLines={1}>{r.chapter_title}{isDl ? '' : ` · p${r.page_index + 1}`}</Text>
      </Pressable>
    );
  };

  const listRow = (r: any) => {
    const id = idOf(r);
    const on = sel.includes(id);
    return (
      <Pressable key={id} onPress={() => (selecting ? toggle(id) : isDl ? open(r.manga_id) : read(r.chapter_id))}
        onLongPress={() => toggle(id)}
        style={[s.row, on && { borderColor: a, backgroundColor: a + '14' }]}>
        <Cover uri={r.cover_url} w={46} h={68} radius={9} label={r.manga_title} />
        <View style={{ flex: 1 }}>
          <Text style={s.t} numberOfLines={1}>{r.manga_title}</Text>
          <Text style={s.c} numberOfLines={1}>{r.chapter_title}{isDl ? ' · available offline' : ` · page ${r.page_index + 1}`}</Text>
        </View>
        {on ? <Icon name="checkmark-circle" size={20} color={a} />
          : <IconBtn name="trash-outline" size={18} tint={P.magenta} onPress={() => removeOne(r)} />}
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: top() }}>
      {selecting ? (
        <Header title={`${sel.length} selected`} left={<IconBtn name="close" onPress={() => setSel([])} />}
          right={<IconBtn name="trash-outline" tint={P.magenta} onPress={removeSel} />} />
      ) : (
        <Header title={isDl ? 'Downloads' : 'Bookmarks'} sub={`${rows.length} ${isDl ? 'chapters offline' : 'saved pages'}`}
          left={<IconBtn name="chevron-back" onPress={back} />}
          right={<IconBtn name={grid ? 'list' : 'grid'} onPress={() => setGrid(!grid)} />} />
      )}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 80 }}>
        {rows.length === 0 ? (
          <Empty icon={isDl ? 'cloud-offline-outline' : 'bookmark-outline'}
            title={isDl ? 'Nothing downloaded' : 'No bookmarks yet'}
            hint={isDl ? 'Chapters you cache from any details page appear here, grouped by day.' : 'Open the reader menu (⋮) and choose Add bookmark.'} />
        ) : sections.map((sec) => {
          const chunks: any[][] = [];
          for (let i = 0; i < sec.data.length; i += cols) chunks.push(sec.data.slice(i, i + cols));
          return (
            <View key={sec.title}>
              <Text style={s.section}>{sec.title}</Text>
              {grid ? chunks.map((row, ri) => (
                <View key={ri} style={{ flexDirection: 'row', gap: 12, marginBottom: 16 }}>{row.map(tile)}</View>
              )) : sec.data.map(listRow)}
            </View>
          );
        })}
        {selecting && <Text style={s.hint}>Tap tiles to add them to the selection, then delete in bulk.</Text>}
      </ScrollView>
      <Snack />
    </View>
  );
}

export function DownloadsScreen(props: any) { return <Collection type="downloads" {...props} />; }
export function BookmarksScreen(props: any) { return <Collection type="bookmarks" {...props} />; }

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
  section: { color: P.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1.1, textTransform: 'uppercase', marginTop: 14, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, marginBottom: 8, borderRadius: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.hair },
  t: { color: P.text, fontSize: 13.5, fontWeight: '700' },
  t2: { color: P.text, fontSize: 12.5, fontWeight: '700', marginTop: 7, lineHeight: 16 },
  c: { color: P.dim, fontSize: 11.5, marginTop: 3 },
  selOverlay: { position: 'absolute', inset: 0, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  hint: { color: P.faint, fontSize: 11.5, marginTop: 8 },
  card: { backgroundColor: P.surface, borderRadius: 16, borderWidth: 1, borderColor: P.hair, overflow: 'hidden' },
  sep: { height: 1, backgroundColor: P.hair },
  noteRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 16, paddingHorizontal: 4 },
  note: { flex: 1, color: P.faint, fontSize: 12, lineHeight: 18 },
});