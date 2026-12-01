import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, FlatList, Pressable, TextInput, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { P } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import ServerResults from './ServerResults';
import MangaDexResults from './MangaDexResults';
import { discoveryFeed } from '../sources/mangadex';
import { proxyUrl } from '../sources/proxy';
import { Header, IconBtn, Icon, Cover, Segmented, Empty, Snack, useAccent, useBg, top } from '../Ui';

const GENRES = ['Action', 'Fantasy', 'Comedy', 'Drama', 'Sports', 'Mystery'];
const shuffle = (arr: any[]) => [...arr].sort(() => Math.random() - 0.5);

export default function Browse({ open, openPage }: { open: (id: string) => void; openPage: (p: string) => void }) {
  const a = useAccent();
  const bg = useBg();
  const { width } = useWindowDimensions();
  const rev = useApp((s) => s.rev);
  const toast = useApp((s) => s.toast);
  const bump = useApp((s) => s.bump);

  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const [genre, setGenre] = useState<string | null>(null);
  const [history, setHistory] = useState<{ id: string; query: string }[]>([]);
  const [all, setAll] = useState<any[]>([]);
  const [sources, setSources] = useState<any[]>([]);
  const [suggest, setSuggest] = useState<any[]>([]);
  const [sugIdx, setSugIdx] = useState(0);
  const [src, setSrc] = useState<any>(null);
  const [srcRows, setSrcRows] = useState<any[]>([]);
  const [srcQ, setSrcQ] = useState('');
  const [tab, setTab] = useState<'popular' | 'latest'>('popular');
  

  useEffect(() => {
    (async () => {
      setSources(await db.getSources());
      setHistory(await db.getSearchHistory());
      const pool = await db.searchAll('');
      setAll(pool);
      const localSug = shuffle(pool).slice(0, 8); // fallback when the live feed can't reach MangaDex
      discoveryFeed('top', 8)
        .then((r) => setSuggest(r.length ? r : localSug))
        .catch(() => setSuggest(localSug));
    })();
  }, [rev]);

  useEffect(() => {
    if (src) db.browse(src.id, srcQ, tab).then(setSrcRows);
  }, [src, srcQ, tab, rev]);

  const results = useMemo(() => {
    if (!q.trim() && !genre) return null;
    let r = q.trim()
      ? all.filter((x) => (x.title + ' ' + x.author).toLowerCase().includes(q.toLowerCase()))
      : all;
    if (genre) r = r.filter((x) => String(x.genre ?? '').includes(genre));
    return r;
  }, [q, genre, all]);

  const submit = (query: string) => {
    setQ(query);
    db.addSearch(query).then(() => db.getSearchHistory().then(setHistory));
  };

    const openSuggestion = async (mm: any) => {
    try {
      const exists = await db.getManga(mm.id);          // null when it's a live-only title
      if (!exists) { await db.importMangaDexManga(mm); bump(); }  // pulls chapters via your proxy
      open(mm.id);
    } catch (e: any) {
      toast(e?.message ?? 'Could not open this title'); // e.g. "set your backend URL" if Sync is empty
    }
  };

  const cw = (width - 32 - 20) / 3;

  if (src) {
    return (
      <View style={{ flex: 1, backgroundColor: bg }}>
        <Header title={src.name.split('·')[0].trim()} sub={`${srcRows.length} titles · ${src.lang}`}
          left={<IconBtn name="chevron-back" onPress={() => { setSrc(null); setSrcQ(''); }} />} />
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          <Pressable style={s.search} onPress={() => setSearching(true)}>
            <Icon name="search" size={16} color={P.faint} />
            <Text style={s.placeholder} numberOfLines={1}>{srcQ || 'Search this source…'}</Text>
          </Pressable>
          <Segmented value={tab} onChange={setTab} options={[{ id: 'popular', label: 'Popular' }, { id: 'latest', label: 'Latest' }]} />
        </View>
        <FlatList data={srcRows} numColumns={3} keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 110 }} columnWrapperStyle={{ gap: 10 }}
          ListEmptyComponent={<Empty icon="search-outline" title="No results" hint="Nothing here matches." />}
          renderItem={({ item }) => (
            <Pressable onPress={() => open(item.id)} style={{ width: cw }}>
              <Cover uri={proxyUrl(item.cover_url)} w={cw} h={cw * 1.48} label={item.title} />
              <Text style={s.t} numberOfLines={2}>{item.title}</Text>
              <Text style={s.meta} numberOfLines={1}>{item.status}</Text>
            </Pressable>
          )} />
      </View>
    );
  }

  if (searching) {
    return (
      <View style={{ flex: 1, backgroundColor: bg, paddingTop: top() }}>
        <View style={s.searchTop}>
          <IconBtn name="chevron-back" onPress={() => { setSearching(false); setQ(''); setGenre(null); }} />
          <View style={s.searchInput}>
            <Icon name="search" size={16} color={P.faint} />
            <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => submit(q)} returnKeyType="search" autoFocus
              placeholder="Enter title, genre or source" placeholderTextColor={P.faint} style={s.input} selectionColor={a} />
            {!!q && <IconBtn name="close-circle" size={16} onPress={() => setQ('')} />}
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 42 }}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: 'center', paddingVertical: 6 }}>
          {GENRES.map((g) => (
            <Pressable key={g} onPress={() => setGenre(genre === g ? null : g)}
              style={[s.gChip, genre === g && { backgroundColor: a, borderColor: a }]}>
              <Text style={[s.gChipT, { color: genre === g ? P.ink : P.dim }]}>{g}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {results ? (
          <FlatList data={results} keyExtractor={(i) => i.id}
            contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 110 }}
            ListFooterComponent={
              <>
                <ServerResults q={q} open={open} />
                <MangaDexResults q={q} open={open} />
              </>
            }
            renderItem={({ item }) => (
              <Pressable onPress={() => { if (q.trim()) submit(q); open(item.id); }} style={s.row}>
                <Cover uri={proxyUrl(item.cover_url)} w={44} h={64} radius={8} label={item.title} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.t, { marginTop: 0 }]} numberOfLines={1}>{item.title}</Text>
                  <Text style={s.m} numberOfLines={1}>{item.author}</Text>
                  <Text style={s.meta}>{item.source_name}</Text>
                </View>
                <Icon name="arrow-up-left" size={16} color={P.faint} />
              </Pressable>
            )} />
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
                <Empty icon="search-outline" title="Search Makimono" hint="Titles, authors and genres across every enabled source." />
              )
            }
            renderItem={({ item }) => (
              <Pressable onPress={() => submit(item.query)} style={({ pressed }) => [s.histRow, pressed && { backgroundColor: P.raised }]}>
                <Icon name="time-outline" size={17} color={P.faint} />
                <Text style={s.histT} numberOfLines={1}>{item.query}</Text>
                <View style={{ width: 1, height: 22, backgroundColor: P.hair }} />
                <IconBtn name="arrow-up-left" size={16} onPress={() => submit(item.query)} />
              </Pressable>
            )} />
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <Header title="Browse" sub="Sources, suggestions and more" />
      <View style={{ paddingHorizontal: 16 }}>
        {/* three-dots icon removed */}
        <Pressable style={s.search} onPress={() => setSearching(true)}>
          <Icon name="search" size={16} color={P.faint} />
          <Text style={s.placeholder} numberOfLines={1}>Search manga</Text>
          <View style={{ flex: 1 }} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
        <View style={s.tiles}>
          <Pressable style={[s.tile, { backgroundColor: P.surface, borderColor: P.hair }]}
            onPress={() => setSrc(db.SOURCES.find((x) => x.id === 'local'))}>
            <Icon name="folder-open" size={20} color={a} /><Text style={s.tileT}>Local storage</Text>
          </Pressable>
          <Pressable style={[s.tile, { backgroundColor: P.surface, borderColor: P.hair }]} onPress={() => { const p = all.length ? all[Math.floor(Math.random() * all.length)] : null; if (p) open(p.id); }}>
            <Icon name="dice" size={20} color={a} /><Text style={s.tileT}>Random</Text>
          </Pressable>
          <Pressable style={[s.tile, { backgroundColor: P.surface, borderColor: P.hair }]} onPress={() => openPage('bookmarks')}>
            <Icon name="bookmark" size={20} color={a} /><Text style={s.tileT}>Bookmarks</Text>
          </Pressable>
          <Pressable style={[s.tile, { backgroundColor: P.surface, borderColor: P.hair }]} onPress={() => openPage('downloads')}>
            <Icon name="download" size={20} color={a} /><Text style={s.tileT}>Downloads</Text>
          </Pressable>
          <Pressable style={[s.tile, { backgroundColor: P.surface, borderColor: P.hair }]} onPress={() => openPage('mangadex')}>
            <Icon name="globe" size={20} color={a} /><Text style={s.tileT}>MangaDex</Text>
          </Pressable>
        </View>

        {/* Suggestions block now ALWAYS renders, with a self-explaining empty state */}
        <View style={{ marginTop: 22 }}>
          <View style={s.between}>
            <Text style={s.section}>Suggestions</Text>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Pressable onPress={() => { setSuggest(shuffle(suggest)); setSugIdx(0); }}>
                <Text style={[s.link, { color: a }]}>Shuffle</Text>
              </Pressable>
              <Pressable onPress={() => openPage('suggestions')}>
                <Text style={[s.link, { color: a }]}>See all</Text>
              </Pressable>
            </View>
          </View>

          {suggest.length === 0 ? (
            <Text style={[s.m, { marginTop: 10 }]}>
              No picks yet. Set your backend URL in More → Sync to load live MangaDex titles, or import one from Browse → MangaDex first.
            </Text>
          ) : (
            <>
              <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}
                onMomentumScrollEnd={(e) => setSugIdx(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width - 32)))}>
                {suggest.map((mm) => (
                  <Pressable key={mm.id} onPress={() => openSuggestion(mm)} style={{ width: width - 32 }}>
                    <View style={[s.sugCard, { backgroundColor: P.surface, borderColor: P.hair }]}>
                      <Cover uri={proxyUrl(mm.cover_url)} w={56} h={56} radius={12} label={mm.title} />
                      <View style={{ flex: 1 }}>
                        <Text style={[s.t, { marginTop: 0 }]} numberOfLines={1}>{mm.title}</Text>
                        <Text style={s.m} numberOfLines={1}>{mm.genre}</Text>
                      </View>
                      <Icon name="chevron-forward" size={16} color={P.faint} />
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
              <View style={s.dots}>
                {suggest.map((_, i) => <View key={i} style={[s.dot, { backgroundColor: i === sugIdx ? a : P.line }]} />)}
              </View>
            </>
          )}
        </View>

        <View style={{ marginTop: 22 }}>
          <View style={s.between}>
            <Text style={s.section}>Manga sources</Text>
            <Pressable onPress={() => openPage('sources')}><Text style={[s.link, { color: a }]}>Manage</Text></Pressable>
          </View>
          <View style={s.srcGrid}>
            {sources.map((so) => (
              <Pressable key={so.id} onPress={() => (so.enabled ? setSrc(so) : openPage('sources'))}
                style={{ width: (width - 32 - 30) / 4, opacity: so.enabled ? 1 : 0.4 }}>
                <View style={[s.srcTile, { backgroundColor: so.tint + '22', borderColor: so.tint + '55' }]}>
                  <Icon name={so.kind === 'local' ? 'folder-open' : so.kind === 'server' ? 'server' : 'albums'} size={22} color={so.tint} />
                </View>
                <Text style={s.srcName} numberOfLines={1}>{so.name.split('·')[0].trim()}</Text>
                <Text style={s.meta}>{so.n} titles</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
      <Snack />
    </View>
  );
}

const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, height: 46, borderRadius: 23, backgroundColor: P.surface, borderWidth: 1, borderColor: P.line },
  placeholder: { color: P.faint, fontSize: 14 },
  searchTop: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingBottom: 8 },
  searchInput: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 44, borderRadius: 12, backgroundColor: P.surface, borderWidth: 1, borderColor: P.line },
  input: { flex: 1, color: P.text, fontSize: 14, padding: 0 },
  gChip: { paddingHorizontal: 13, height: 30, borderRadius: 999, borderWidth: 1, borderColor: P.line, alignItems: 'center', justifyContent: 'center' },
  gChipT: { fontSize: 12.5, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.hair },
  t: { color: P.text, fontSize: 13.5, fontWeight: '700', marginTop: 8, lineHeight: 18 },
  m: { color: P.dim, fontSize: 12, marginTop: 3 },
  meta: { color: P.faint, fontSize: 11, marginTop: 3 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '48%', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, height: 52, borderRadius: 14, borderWidth: 1 },
  tileT: { color: P.text, fontSize: 13, fontWeight: '700' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  section: { color: P.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  link: { fontSize: 12.5, fontWeight: '800' },
  sugCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 12 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  histHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 10 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, paddingVertical: 12, borderRadius: 12 },
  histT: { flex: 1, color: P.dim, fontSize: 14 },
  srcGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  srcTile: { width: '100%', height: 64, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  srcName: { color: P.text, fontSize: 11.5, fontWeight: '700', marginTop: 6, textAlign: 'center' },
});