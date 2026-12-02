import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, StatusBar, Share, Modal, Animated, PanResponder, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { P, CATEGORIES } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import * as manager from '../download/manager';
import { select, success, warn } from '../haptics';
import { Icon, IconBtn, Chip, Row, Cover, Snack, Capybara, useAccent, useBg, dayLabel } from '../Ui';

const fmtTime = (pages: number) => {
  const mins = Math.round((pages * 4) / 60);
  const h = Math.floor(mins / 60), m = mins % 60;
  return h ? `${h} h ${m} m` : `${m} m`;
};

function BottomSheet({ open, onClose, title, children }: any) {
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#04050899', justifyContent: 'flex-end' }}>
        <Pressable onPress={onClose} style={{ flex: 1 }} />
        <View style={s.sheet}>
          <View style={s.handle} />
          {!!title && <Text style={s.sheetTitle}>{title}</Text>}
          <ScrollView style={{ maxHeight: 460 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export default function Details({ id, back, read, openManga }: any) {
  const a = useAccent();
  const bg = useBg();
  const insets = useSafeAreaInsets();
  const { width, height: winH } = useWindowDimensions();
  const SHEET_H = Math.round(winH * 0.62);
  const rev = useApp((s) => s.rev);
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);
  const [m, setM] = useState<any>(null);
  const [chs, setChs] = useState<any[]>([]);
  const [rel, setRel] = useState<any[]>([]);
  const [relLoading, setRelLoading] = useState(true);
  const [marks, setMarks] = useState<any[]>([]);
  const [asc, setAsc] = useState(true);
  const [expand, setExpand] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetOpenRef = useRef(false); sheetOpenRef.current = sheetOpen;
  const anim = useRef(new Animated.Value(0)).current;
  const [catOpen, setCatOpen] = useState(false);
  const [panelMode, setPanelMode] = useState<'list' | 'grid' | 'bookmarks'>('list'); // one panel, three modes
  const [moreOpen, setMoreOpen] = useState(false);
  const [sel, setSel] = useState<string[]>([]);

  const openSheet = () => { setSheetOpen(true); Animated.spring(anim, { toValue: 1, useNativeDriver: false, friction: 9, tension: 70 }).start(); };
  const closeSheet = () => { setSheetOpen(false); Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: false }).start(); };

  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6,
    onPanResponderMove: (_, g) => { const v = sheetOpenRef.current ? 1 - g.dy / SHEET_H : -g.dy / 140; anim.setValue(Math.min(1, Math.max(0, v))); },
    onPanResponderRelease: (_, g) => { const v = sheetOpenRef.current ? 1 - g.dy / SHEET_H : -g.dy / 140; if (v > 0.45) openSheet(); else closeSheet(); },
    onPanResponderTerminate: () => { if (sheetOpenRef.current) openSheet(); else closeSheet(); },
  })).current;

  const load = async () => {
    const mm = await db.getManga(id); setM(mm);
    setChs(await db.getChapters(mm.id, asc));
    setMarks(await db.getBookmarks(mm.id));
  };
  useEffect(() => { load(); }, [id, rev, asc]);
  useEffect(() => { let on = true; setRelLoading(true);
  db.getRelated(id).then((r) => { if (on) { setRel(r); setRelLoading(false); } }).catch(() => on && setRelLoading(false));
  return () => { on = false; }; }, [id, rev]);
  useEffect(() => { closeSheet(); setSel([]); setPanelMode('list'); }, [id]);
  if (!m) return <View style={{ flex: 1, backgroundColor: bg }} />;

  const totalPages = chs.reduce((n, c) => n + (c.page_count ?? 0), 0);
  const readCount = chs.filter((c) => c.read).length;
  const pct = chs.length ? Math.round((readCount / chs.length) * 100) : 0;
  const next = chs.find((c) => !c.read) ?? chs[0];

  const downloadNext = () => {
    const targets = chs.filter((c) => !c.downloaded && !c.read).slice(0, 3);
    if (!targets.length) return toast('Nothing left to download');
    manager.enqueueMany(targets.map((c) => c.id)); success(); toast(`${targets.length} added to queue`);
  };
  const removeHist = async () => {
    const ids = chs.filter((c) => c.page_index > 0 || c.completed).map((c) => c.id);
    if (!ids.length) return toast('No reading history for this manga');
    const snap = await db.removeHistory(ids); setMoreOpen(false); bump();
    toast('History removed', async () => { await db.restoreProgress(snap); bump(); });
  };
  const toggleSel = (cid: string) => { select(); setSel((p) => (p.includes(cid) ? p.filter((x) => x !== cid) : [...p, cid])); };
  const downloadSel = () => { manager.enqueueMany(sel); success(); toast(`${sel.length} added to queue`); setSel([]); };
  const deleteSel = async () => { for (const cid of sel) { manager.cancel(cid); await db.setDownloaded(cid, false); } bump(); warn(); toast(`Removed ${sel.length} from offline`); setSel([]); };

  const selBar = sel.length > 0 && (
    <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 10 }}>
      <Pressable style={[s.selBtn, { backgroundColor: a }]} onPress={downloadSel}><Icon name="download" size={15} color={P.ink} /><Text style={[s.selBtnT, { color: P.ink }]}>Download</Text></Pressable>
      <Pressable style={[s.selBtn, { borderColor: P.magenta + '66' }]} onPress={deleteSel}><Icon name="trash-outline" size={15} color={P.magenta} /><Text style={[s.selBtnT, { color: P.magenta }]}>Delete</Text></Pressable>
      <Pressable style={[s.selBtn, { borderColor: P.line }]} onPress={() => setSel([])}><Text style={[s.selBtnT, { color: P.dim }]}>Cancel</Text></Pressable>
    </View>
  );

  const chapterRow = (c: any) => {
    const on = sel.includes(c.id);
    return (
      <Pressable key={c.id} onPress={() => (sel.length ? toggleSel(c.id) : read(c.id))} onLongPress={() => toggleSel(c.id)}
        style={({ pressed }) => [s.ch, on && { backgroundColor: a + '14' }, pressed && !on && { backgroundColor: P.raised }]}>
        {on ? <Icon name="checkmark-circle" size={16} color={a} /> : c.id === next?.id ? <Icon name="play" size={13} color={P.jade} /> : <View style={{ width: 13 }} />}
        <View style={{ flex: 1 }}>
          <Text style={[s.chT, c.read && { color: P.faint }]} numberOfLines={1}>{c.title}</Text>
          <Text style={s.chM}>#{c.number} · {dayLabel(c.published_at)} · {c.page_count}p{c.page_index > 0 && !c.completed ? ` · pg ${c.page_index + 1}` : ''}</Text>
        </View>
        {c.completed ? <Icon name="checkmark-circle" size={16} color={P.jade} /> : null}
        <IconBtn size={17} name={c.downloaded ? 'trash-outline' : 'cloud-download-outline'} tint={c.downloaded ? P.magenta : P.faint}
          onPress={async () => {
            if (c.downloaded) { manager.cancel(c.id); await db.setDownloaded(c.id, false); bump(); warn(); toast(`Removed ${c.title} from offline`); }
            else { manager.enqueue(c.id); success(); toast(`${c.title} added to queue`); }
          }} />
      </Pressable>
    );
  };

  // Kotatsu-style grid, computed from real width, rendered IN the peek panel
  const gridCols = Math.max(4, Math.floor((width - 32) / 60));
  const cellW = (width - 32 - (gridCols - 1) * 8) / gridCols;
  const gridRows: any[][] = [];
  for (let i = 0; i < chs.length; i += gridCols) gridRows.push(chs.slice(i, i + gridCols));
  const gridCell = (c: any) => {
    const on = sel.includes(c.id);
    return (
      <Pressable key={c.id} onPress={() => (sel.length ? toggleSel(c.id) : read(c.id))} onLongPress={() => toggleSel(c.id)}
        style={[s.gridCell, { width: cellW }, on && { backgroundColor: a + '22', borderColor: a }, c.read && !on && { opacity: 0.4 }, c.id === next?.id && !on && { borderColor: a }]}>
        {on ? <Icon name="checkmark-circle" size={14} color={a} /> : c.id === next?.id ? <Icon name="play" size={11} color={P.jade} /> : null}
        <Text style={[s.gridT, { color: c.read && !on ? P.faint : P.text }]} numberOfLines={1}>{c.number}</Text>
        <Text style={s.gridSub}>{c.page_count}p</Text>
      </Pressable>
    );
  };

  const sheetH = anim.interpolate({ inputRange: [0, 1], outputRange: [0, SHEET_H] });

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 130 + insets.bottom }}>
        <View style={{ paddingTop: (StatusBar.currentHeight ?? 24) + 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' }}>
          <IconBtn name="chevron-back" onPress={back} tint={P.text} />
          <View style={{ flex: 1 }} />
          <IconBtn name="share-social" onPress={() => Share.share({ message: `${m.title} — reading on Makimono` })} />
          <IconBtn name="download" onPress={downloadNext} />
          <IconBtn name="ellipsis-vertical" onPress={() => setMoreOpen(true)} />
        </View>

        <View style={s.hero}>
          <Cover uri={m.cover_url} w={112} h={168} radius={14} label={m.title} />
          <View style={{ flex: 1, gap: 8 }}>
            <Text style={s.title}>{m.title}</Text>
            <Pressable onPress={() => (m.inLibrary ? setCatOpen(true) : (async () => { await db.setLibrary(id, true); bump(); success(); await load(); toast('Added to library'); })())}
              style={[s.favBtn, { borderColor: m.inLibrary ? a + '88' : P.line }]}>
              <Icon name={m.inLibrary ? 'heart' : 'heart-outline'} size={15} color={m.inLibrary ? a : P.dim} />
              <Text style={[s.favT, { color: m.inLibrary ? a : P.dim }]}>{m.inLibrary ? m.category : 'Favorite this'}</Text>
              <Icon name="chevron-down" size={13} color={P.faint} />
            </Pressable>
          </View>
        </View>

        <View style={{ padding: 16 }}>
          <View style={[s.card, { backgroundColor: P.surface, borderColor: P.hair }]}>
            <Row icon="albums" label="Source" hint={m.source_name} />
            <View style={s.sep} />
            <Row icon="person-outline" label="Author" hint={m.author} />
            <View style={s.sep} />
            <Row icon="pulse-outline" label="State" hint={m.status} />
            <View style={s.sep} />
            <Row icon="list-outline" label="Chapters" hint={`${readCount} of ${chs.length} read · ${fmtTime(totalPages)}`} />
            <View style={s.sep} />
            <View style={{ padding: 14 }}>
              <View style={s.between}><Text style={s.lab}>Progress</Text><Text style={[s.lab, { color: a }]}>{pct}%</Text></View>
              <View style={s.bar}><View style={[s.fill, { width: `${pct}%`, backgroundColor: a }]} /></View>
            </View>
          </View>

          <Pressable onPress={() => setExpand(!expand)} style={{ marginTop: 16 }}>
            <View style={s.between}><Text style={s.section}>Description</Text><Text style={[s.link, { color: a }]}>{expand ? 'Less' : 'More'}</Text></View>
            <Text style={s.desc} numberOfLines={expand ? undefined : 3}>{m.description}</Text>
          </Pressable>

          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
            {String(m.genre ?? '').split('·').map((g: string) => <Chip key={g} label={g.trim()} />)}
          </View>

          <View style={{ marginTop: 22 }}>
            <Text style={s.section}>More like this</Text>
            {relLoading ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }} contentContainerStyle={{ gap: 12, paddingRight: 16 }}>
                {Array.from({ length: 4 }).map((_, i) => (
                  <View key={i} style={{ width: 96, height: 142, borderRadius: 10, backgroundColor: P.raised }} />
                ))}
              </ScrollView>
            ) : rel.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }} contentContainerStyle={{ gap: 12, paddingRight: 16 }}>
                {rel.map((r) => (
                  <Pressable key={r.id} onPress={() => openManga(r.id)} style={{ width: 96 }}>
                    <Cover uri={r.cover_url} w={96} h={142} radius={10} label={r.title} />
                    <Text style={s.relT} numberOfLines={2}>{r.title}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <Text style={[s.meta, { marginTop: 8 }]}>No similar titles found right now.</Text>
            )}
          </View>
        </View>
      </ScrollView>

      <View style={[s.peek, { backgroundColor: P.overlay, paddingBottom: 10 + insets.bottom }]}>
        <View {...pan.panHandlers}>
          <View style={s.handle} />
          <View style={s.peekRow}>
            <Pressable style={[s.peekBtn, panelMode === 'list' && { backgroundColor: '#00000070' }]}
              onPress={() => { setPanelMode('list'); if (!sheetOpenRef.current) openSheet(); }}>
              <Icon name="list" size={19} color={panelMode === 'list' ? P.text : P.dim} />
            </Pressable>
            <Pressable style={[s.peekBtn, panelMode === 'grid' && { backgroundColor: '#00000070' }]}
              onPress={() => { setPanelMode('grid'); if (!sheetOpenRef.current) openSheet(); }}>
              <Icon name={panelMode === 'grid' ? 'grid' : 'apps-outline'} size={19} color={panelMode === 'grid' ? P.text : P.dim} />
            </Pressable>
            <Pressable style={[s.peekBtn, panelMode === 'bookmarks' && { backgroundColor: '#00000070' }]}
              onPress={async () => { setMarks(await db.getBookmarks(id)); setPanelMode('bookmarks'); if (!sheetOpenRef.current) openSheet(); }}>
              <Icon name="bookmark" size={19} color={panelMode === 'bookmarks' ? P.text : P.dim} />
            </Pressable>
            <View style={{ flex: 1 }} />
            <Pressable onPress={() => next && read(next.id)} style={[s.contBtn, { backgroundColor: a }]}><Text style={[s.contT, { color: P.ink }]}>{readCount ? 'Continue' : 'Start'}</Text></Pressable>
            <Pressable onPress={() => (sheetOpen ? closeSheet() : openSheet())} style={[s.chevBtn, { backgroundColor: a }]}><Icon name={sheetOpen ? 'chevron-up' : 'chevron-down'} size={16} color={P.ink} /></Pressable>
          </View>
        </View>
        <Animated.View style={{ height: sheetH, overflow: 'hidden' }}>
          <ScrollView contentContainerStyle={{ paddingTop: 6, paddingBottom: 20 }}>
            <View style={[s.sheetHead, { borderBottomColor: P.hair }]}>
              <Text style={s.chTitle}>
                {panelMode === 'bookmarks' ? `Bookmarks · ${marks.length}` : sel.length ? `${sel.length} selected` : `${chs.length} chapters`}
              </Text>
              {panelMode !== 'bookmarks' && <IconBtn name="swap-vertical" active={!asc} onPress={() => setAsc(!asc)} />}
            </View>
            {panelMode !== 'bookmarks' && selBar}
            {panelMode === 'bookmarks' ? (
              marks.length === 0 ? (
                <View style={s.bmEmpty}>
                  <Capybara size={64} />
                  <Text style={s.bmEmptyT}>No bookmarks yet</Text>
                  <Text style={s.bmEmptyH}>Long-press any page while reading to drop a marker here, then jump back to it anytime.</Text>
                </View>
              ) : (
                <View style={{ gap: 8, paddingTop: 4 }}>
                  {marks.map((b) => (
                    <View key={b.id} style={[s.bmCard, { backgroundColor: P.surface, borderColor: P.hair }]}>
                      <Pressable style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
                        onPress={() => { closeSheet(); read(b.chapter_id); }}>
                        <View style={[s.bmNum, { backgroundColor: a + '22' }]}>
                          <Text style={[s.bmNumT, { color: a }]} numberOfLines={1}>{b.chapter_number ?? '#'}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={s.bmTitle} numberOfLines={1}>{b.chapter_title}</Text>
                          <Text style={s.bmPage}>Page {b.page_index + 1}</Text>
                        </View>
                        <Icon name="chevron-forward" size={16} color={P.faint} />
                      </Pressable>
                      <Pressable hitSlop={10} onPress={async () => {
                        await db.removeBookmark(b.id);
                        setMarks((p) => p.filter((x) => x.id !== b.id));
                        warn();
                      }}>
                        <Icon name="close-circle-outline" size={20} color={P.faint} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )
            ) : panelMode === 'grid' ? (
              <View style={{ gap: 8, paddingTop: 8 }}>
                {gridRows.map((row, ri) => (
                  <View key={ri} style={{ flexDirection: 'row', gap: 8 }}>
                    {row.map(gridCell)}
                    {Array.from({ length: gridCols - row.length }).map((_, k) => <View key={'e' + k} style={{ width: cellW }} />)}
                  </View>
                ))}
              </View>
            ) : chs.map(chapterRow)}
            <Text style={s.hint}>
              {panelMode === 'bookmarks'
                ? 'Tap a marker to jump straight to that page.'
                : panelMode === 'grid'
                  ? 'Tap a tile to read · long-press to select.'
                  : 'Long-press a chapter to select several for download or delete.'}
            </Text>
          </ScrollView>
        </Animated.View>
      </View>

      <BottomSheet open={catOpen} onClose={() => setCatOpen(false)} title="Category">
        {CATEGORIES.map((c) => (
          <Row key={c} label={c} icon="folder-outline" onPress={async () => { await db.setLibrary(id, true, c); setCatOpen(false); bump(); success(); await load(); toast(`Moved to ${c}`); }}
            right={m.category === c ? <Icon name="checkmark" size={18} color={a} /> : null} />
        ))}
      </BottomSheet>

      <BottomSheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <Row icon="download" label="Download next chapters" hint="Queue up to 3 for offline" onPress={downloadNext} />
        <Row icon="time-outline" label="Remove from history" onPress={removeHist} />
        <Row icon="checkmark-done" label="Mark all as read" onPress={async () => { await db.markAllRead(id); setMoreOpen(false); bump(); success(); toast('All chapters marked read'); }} />
        <Row icon="heart-dislike" label="Remove from library" onPress={async () => { await db.setLibrary(id, false); setMoreOpen(false); bump(); warn(); await load(); toast('Removed from library'); }} />
      </BottomSheet>
      <Snack />
    </View>
  );
}

const s = StyleSheet.create({
  hero: { flexDirection: 'row', gap: 16, paddingHorizontal: 16, paddingTop: 10, alignItems: 'flex-start' },
  title: { color: P.text, fontSize: 21, fontWeight: '900', letterSpacing: -0.4, lineHeight: 26 },
  favBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 14, height: 38, borderRadius: 11, borderWidth: 1, backgroundColor: P.surface },
  favT: { fontSize: 13, fontWeight: '800' },
  card: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  sep: { height: 1, backgroundColor: P.hair },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lab: { color: P.dim, fontSize: 12.5, fontWeight: '700' },
  bar: { height: 5, borderRadius: 3, backgroundColor: P.line, marginTop: 8, overflow: 'hidden' },
  fill: { height: 5, borderRadius: 3 },
  section: { color: P.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  link: { fontSize: 12.5, fontWeight: '800' },
  desc: { color: P.dim, fontSize: 13, lineHeight: 21, marginTop: 8 },
  relT: { color: P.text, fontSize: 11.5, fontWeight: '700', marginTop: 6, lineHeight: 15 },
  peek: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingHorizontal: 12, borderTopWidth: 1, borderColor: P.hair, elevation: 8, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: -2 } },
  handle: { alignSelf: 'center', width: 42, height: 4, borderRadius: 2, backgroundColor: P.line, marginBottom: 10 },
  peekRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  peekBtn: { width: 44, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  contBtn: { height: 42, paddingHorizontal: 22, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  contT: { fontSize: 14, fontWeight: '900' },
  chevBtn: { height: 42, width: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginLeft: 6 },
  sheet: { backgroundColor: P.overlay, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingHorizontal: 16, paddingBottom: 28, borderTopWidth: 1, borderColor: P.hair },
  sheetTitle: { color: P.text, fontSize: 17, fontWeight: '800', marginBottom: 8 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, marginBottom: 4 },
  chTitle: { color: P.text, fontSize: 15, fontWeight: '800' },
  ch: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, borderBottomWidth: 1, borderColor: P.hair },
  chT: { color: P.text, fontSize: 13.5, fontWeight: '600' },
  chM: { color: P.faint, fontSize: 11.5, marginTop: 3 },
  gridCell: { height: 60, borderRadius: 12, borderWidth: 1, borderColor: P.line, alignItems: 'center', justifyContent: 'center', backgroundColor: P.raised, gap: 1 },
  gridT: { fontSize: 14, fontWeight: '900' },
  gridSub: { color: P.faint, fontSize: 9, fontWeight: '700' },
  meta: { color: P.faint, fontSize: 12 },
  selBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1 },
  selBtnT: { fontSize: 12.5, fontWeight: '800' },
  hint: { color: P.faint, fontSize: 11.5, marginTop: 10 },
  bmEmpty: { alignItems: 'center', paddingVertical: 28, gap: 10 },
  bmEmptyT: { color: P.text, fontSize: 15, fontWeight: '800' },
  bmEmptyH: { color: P.faint, fontSize: 12.5, textAlign: 'center', lineHeight: 18, paddingHorizontal: 8 },
  bmCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1 },
  bmNum: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  bmNumT: { fontSize: 13, fontWeight: '900' },
  bmTitle: { color: P.text, fontSize: 13.5, fontWeight: '700' },
  bmPage: { color: P.faint, fontSize: 11.5, marginTop: 2 },
});

// this