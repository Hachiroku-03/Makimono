import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, FlatList, Pressable, TextInput, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { P, CATEGORIES } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import ServerResults from './ServerResults';
import MangaDexResults from './MangaDexResults';
import { select, success, warn } from '../haptics';
import { Cover, Chip, Header, IconBtn, Icon, Empty, CapyEmpty, Sheet, Row, Snack, useAccent, useBg, dayLabel, top } from '../Ui';

const SORTS = [
  { id: 'recent', label: 'Recently read' },
  { id: 'added', label: 'Recently added' },
  { id: 'title', label: 'Title A–Z' },
  { id: 'unread', label: 'Most unread' },
];
const QUICK = [
  { id: 'unread', label: 'Unread' },
  { id: 'finished', label: 'Finished' },
];

export default function Library({ open, resume }: { open: (id: string) => void; resume?: (chapterId: string) => void }) {
  const a = useAccent();
  const bg = useBg();
  const { width } = useWindowDimensions();
  const rev = useApp((s) => s.rev);
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);
  const settings = useApp((s) => s.settings);
  const setS = useApp((s) => s.set);

  const [rows, setRows] = useState<db.LibRow[]>([]);
  const [cont, setCont] = useState<any[]>([]);
  const [history, setHistory] = useState<{ id: string; query: string }[]>([]);
  const [q, setQ] = useState('');
  const [searchMode, setSearchMode] = useState(false);
  const [cat, setCat] = useState('All');
  const [quick, setQuick] = useState<string[]>([]);
  const [sel, setSel] = useState<string[]>([]);
  const [sortOpen, setSortOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [sb, setSb] = useState({ h: 0, y: 0, on: false });
  const scrollRef = useRef<any>(null);
  const offsetRef = useRef(0);
  const viewH = useRef(0);
  const contentH = useRef(1);
  const pendingRatio = useRef<number | null>(null);

  useEffect(() => {
    db.getLibrary().then(setRows);
    db.getContinueReading(6).then(setCont);
    db.getSearchHistory().then(setHistory);
  }, [rev]);

  const updSb = () => {
    const vh = viewH.current, ch = contentH.current;
    if (ch <= vh + 4) { setSb({ h: 0, y: 0, on: false }); return; }
    const h = Math.max(28, (vh * vh) / ch);
    const y = (offsetRef.current / (ch - vh)) * (vh - h);
    setSb({ h, y, on: true });
  };

  const counts = useMemo(() => {
    const m: Record<string, number> = { All: rows.length };
    CATEGORIES.forEach((c) => (m[c] = rows.filter((r) => r.category === c).length));
    return m;
  }, [rows]);

  const list = useMemo(() => {
    let r = rows;
    if (cat !== 'All') r = r.filter((x) => x.category === cat);
    if (quick.includes('unread')) r = r.filter((x) => x.unread > 0);
    if (quick.includes('finished')) r = r.filter((x) => x.unread === 0 && x.total > 0);
    if (q.trim()) r = r.filter((x) => (x.title + x.author).toLowerCase().includes(q.toLowerCase()));
    const so = settings.librarySort;
    return [...r].sort((x, y) =>
      so === 'title' ? x.title.localeCompare(y.title)
        : so === 'unread' ? y.unread - x.unread
          : so === 'added' ? y.added_at - x.added_at
            : (y.last_read ?? 0) - (x.last_read ?? 0));
  }, [rows, cat, quick, q, settings.librarySort]);

  const results = useMemo(() => {
    if (!q.trim()) return [];
    return rows.filter((x) => (x.title + x.author).toLowerCase().includes(q.toLowerCase()));
  }, [q, rows]);

  const grid = settings.libraryView === 'grid';
  const cols = Math.max(2, Math.min(6, Math.round((width - 32) / (104 * ((settings.gridScale ?? 100) / 100)))));
  const cw = (width - 32 - (cols - 1) * 10) / cols;
  const gridRows = useMemo(() => {
    const out: db.LibRow[][] = [];
    for (let i = 0; i < list.length; i += cols) out.push(list.slice(i, i + cols));
    return out;
  }, [list, cols]);

  const selecting = sel.length > 0;
  const toggle = (id: string) => { select(); setSel((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])); };
  const toggleQuick = (id: string) => setQuick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const pctOf = (r: db.LibRow) => db.progressPct(r);
  const submit = (query: string) => db.addSearch(query).then(() => db.getSearchHistory().then(setHistory));

  const removeSel = async () => {
    const ids = [...sel];
    const snap = rows.filter((r) => ids.includes(r.id));
    for (const id of ids) await db.setLibrary(id, false);
    setSel([]); bump(); warn();
    toast(`${ids.length} removed from library`, async () => {
      for (const r of snap) await db.setLibrary(r.id, true, r.category);
      bump();
    });
  };
  const readSel = async () => {
    for (const id of sel) await db.markAllRead(id);
    success(); toast(`${sel.length} marked as read`); setSel([]); bump();
  };

  const tile = (item: db.LibRow) => {
    const on = sel.includes(item.id);
    const badge = settings.showUnread && item.unread ? item.unread : undefined;
    const pct = settings.showProgress ? pctOf(item) : undefined;
    return (
      <Pressable key={item.id} onPress={() => (selecting ? toggle(item.id) : open(item.id))}
        onLongPress={() => toggle(item.id)} style={{ width: cw }}>
        <View>
          <Cover uri={item.cover_url} w={cw} h={cw * 1.48} badge={badge} pct={pct} label={item.title} />
          {on && <View style={[s.selOverlay, { borderColor: a, backgroundColor: a + '33' }]}><Icon name="checkmark-circle" size={26} color={a} /></View>}
        </View>
        <Text style={s.title} numberOfLines={2}>{item.title}</Text>
        <Text style={s.meta} numberOfLines={1}>{item.category}</Text>
      </Pressable>
    );
  };

  const listRow = (item: db.LibRow) => {
    const on = sel.includes(item.id);
    const badge = settings.showUnread && item.unread ? item.unread : undefined;
    const pct = settings.showProgress ? pctOf(item) : undefined;
    return (
      <Pressable key={item.id} onPress={() => (selecting ? toggle(item.id) : open(item.id))}
        onLongPress={() => toggle(item.id)}
        style={[s.listRow, { marginBottom: 8 }, on && { borderColor: a, backgroundColor: a + '14' }]}>
        <Cover uri={item.cover_url} w={52} h={78} radius={9} pct={pct} label={item.title} />
        <View style={{ flex: 1 }}>
          <Text style={s.title} numberOfLines={1}>{item.title}</Text>
          <Text style={s.author} numberOfLines={1}>{item.author}</Text>
          <Text style={s.meta}>{item.category} · {item.last_read ? dayLabel(item.last_read) : 'unread'}</Text>
        </View>
        {badge ? <View style={[s.pill, { backgroundColor: P.salmon }]}><Text style={s.pillT}>{badge}</Text></View> : null}
        {on && <Icon name="checkmark-circle" size={22} color={a} />}
      </Pressable>
    );
  };

  if (searchMode) {
    return (
      <View style={{ flex: 1, backgroundColor: bg, paddingTop: top() }}>
        <View style={s.searchTop}>
          <IconBtn name="chevron-back" onPress={() => { setSearchMode(false); setQ(''); }} />
          <View style={s.searchInput}>
            <Icon name="search" size={16} color={P.faint} />
            <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => submit(q)} returnKeyType="search" autoFocus
              placeholder="Search your library…" placeholderTextColor={P.faint} style={s.input} selectionColor={a} />
            {!!q && <IconBtn name="close-circle" size={16} onPress={() => setQ('')} />}
          </View>
        </View>
        {q.trim() ? (
          <FlatList data={results} keyExtractor={(i) => i.id}
            contentContainerStyle={{ padding: 16, paddingBottom: 110 }}
            ListFooterComponent={
              <>
                <ServerResults q={q} open={open} />
                <MangaDexResults q={q} open={open} />
              </>
            }
            ListEmptyComponent={<Empty icon="search-outline" title={`No matches for "${q}"`} hint="Check the spelling or try a shorter word." />}
            renderItem={({ item }) => listRow(item)} />
        ) : (
          <FlatList data={history} keyExtractor={(i) => i.id}
            contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 110 }}
            ListHeaderComponent={
              history.length > 0 ? (
                <View style={s.histHead}>
                  <Text style={s.section}>Recent searches</Text>
                  <Pressable onPress={async () => { await db.clearSearchHistory(); setHistory([]); }}>
                    <Text style={[s.link, { color: P.magenta }]}>Clear</Text>
                  </Pressable>
                </View>
              ) : (
            <CapyEmpty icon="library-outline" title={q ? `No matches for "${q}"` : 'Nothing here yet'}
              hint={q ? 'Check the spelling or try a shorter word.' : 'Add titles from Browse to build your shelf.'} />
              )
            }
            renderItem={({ item }) => (
              <Pressable onPress={() => setQ(item.query)} style={({ pressed }) => [s.histRow, pressed && { backgroundColor: P.raised }]}>
                <Icon name="time-outline" size={17} color={P.faint} />
                <Text style={s.histT} numberOfLines={1}>{item.query}</Text>
                <View style={{ width: 1, height: 22, backgroundColor: P.hair }} />
                <IconBtn name="arrow-up-left" size={16} onPress={() => setQ(item.query)} />
              </Pressable>
            )} />
        )}
      </View>
    );
  }

  const contW = Math.min(150, (width - 32 - 30) / 3);

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      {selecting ? (
        <Header title={`${sel.length} selected`} left={<IconBtn name="close" onPress={() => setSel([])} />}
          right={<>
            <IconBtn name="checkmark-done-outline" onPress={readSel} />
            <IconBtn name="folder-outline" onPress={() => setCatOpen(true)} />
            <IconBtn name="trash-outline" tint={P.magenta} onPress={removeSel} />
          </>} />
      ) : (
        <Header title="Library" sub={`${rows.length} titles · ${rows.reduce((n, r) => n + r.unread, 0)} unread`}
          right={<>
            <IconBtn name="search" onPress={() => setSearchMode(true)} />
            <IconBtn name={grid ? 'list' : 'grid'} onPress={() => {
              pendingRatio.current = offsetRef.current / Math.max(1, contentH.current);
              setS('libraryView', grid ? 'list' : 'grid');
            }} />
            <IconBtn name="swap-vertical" onPress={() => setSortOpen(true)} />
          </>} />
      )}

      {!selecting && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
            {['All', ...CATEGORIES].map((c) => (
              <Chip key={c} label={c} count={counts[c]} active={cat === c} onPress={() => setCat(c)} />
            ))}
            {settings.quickFilters && (
              <>
                <View style={{ width: 1, height: 20, backgroundColor: P.line, marginHorizontal: 4 }} />
                {QUICK.map((f) => (
                  <Chip key={f.id} label={f.label} active={quick.includes(f.id)} onPress={() => toggleQuick(f.id)} />
                ))}
              </>
            )}
          </ScrollView>
        </View>
      )}

      <View style={{ flex: 1 }}
        onLayout={(e) => { viewH.current = e.nativeEvent.layout.height; updSb(); }}>
        <ScrollView
          ref={scrollRef}
          scrollEventThrottle={16}
          onScroll={(e) => { offsetRef.current = e.nativeEvent.contentOffset.y; updSb(); }}
          onContentSizeChange={(_w, h) => {
            contentH.current = h;
            updSb();
            if (pendingRatio.current != null) {
              const r = pendingRatio.current;
              pendingRatio.current = null;
              scrollRef.current?.scrollTo({ y: r * h, animated: false });
            }
          }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 120 }}>

          {!selecting && cont.length > 0 && (
            <View style={{ marginBottom: 18 }}>
              <Text style={s.section}>Continue reading</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingTop: 10 }}>
                {cont.map((c) => {
                  const pct = Math.round(((c.page_index + 1) / Math.max(1, c.page_count)) * 100);
                  return (
                    <Pressable key={c.chapter_id} onPress={() => (resume ? resume(c.chapter_id) : open(c.id))} style={{ width: contW }}>
                      <Cover uri={c.cover_url} w={contW} h={contW * 1.42} radius={12} pct={pct} label={c.title} />
                      <Text style={s.title} numberOfLines={1}>{c.title}</Text>
                      <Text style={s.meta} numberOfLines={1}>Ch. {c.number} · {pct}%</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {list.length === 0 ? (
            <Empty icon="library-outline" title={q ? `No matches for "${q}"` : 'Nothing here yet'}
              hint={q ? 'Check the spelling or try a shorter word.' : 'Add titles from Browse to build your shelf.'} />
          ) : grid ? (
            <View>
              {gridRows.map((row, ri) => (
                <View key={ri} style={{ flexDirection: 'row', gap: 10, marginBottom: 18 }}>
                  {row.map(tile)}
                </View>
              ))}
            </View>
          ) : (
            <View>{list.map(listRow)}</View>
          )}
        </ScrollView>
        {sb.on && (
          <View pointerEvents="none" style={{ position: 'absolute', right: 2, top: 0, bottom: 0, width: 3 }}>
            <View style={{ position: 'absolute', top: sb.y, width: 3, height: sb.h, borderRadius: 2, backgroundColor: P.faint }} />
          </View>
        )}
      </View>

      <Sheet open={sortOpen} onClose={() => setSortOpen(false)} title="Sort library">
        {SORTS.map((o) => (
          <Row key={o.id} label={o.label} onPress={() => { setS('librarySort', o.id); setSortOpen(false); }}
            right={settings.librarySort === o.id ? <Icon name="checkmark" size={18} color={a} /> : null} />
        ))}
      </Sheet>

      <Sheet open={catOpen} onClose={() => setCatOpen(false)} title="Move to category">
        {CATEGORIES.map((c) => (
          <Row key={c} label={c} icon="folder-outline" onPress={async () => {
            await db.setCategory(sel, c); toast(`Moved ${sel.length} to ${c}`); setSel([]); setCatOpen(false); bump();
          }} />
        ))}
      </Sheet>
      <Snack />
    </View>
  );
}

const s = StyleSheet.create({
  searchTop: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingBottom: 8 },
  searchInput: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 44, borderRadius: 12, backgroundColor: P.surface, borderWidth: 1, borderColor: P.line },
  input: { flex: 1, color: P.text, fontSize: 14, padding: 0 },
  histHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 10 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, paddingVertical: 12, borderRadius: 12 },
  histT: { flex: 1, color: P.dim, fontSize: 14 },
  section: { color: P.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  link: { fontSize: 12.5, fontWeight: '800' },
  title: { color: P.text, fontSize: 13, fontWeight: '700', marginTop: 8, lineHeight: 17 },
  author: { color: P.dim, fontSize: 12, marginTop: 3 },
  meta: { color: P.faint, fontSize: 11, marginTop: 3 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.hair },
  pill: { minWidth: 24, height: 22, paddingHorizontal: 7, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  pillT: { color: '#3d1414', fontSize: 11, fontWeight: '900' },
  selOverlay: { position: 'absolute', inset: 0, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});