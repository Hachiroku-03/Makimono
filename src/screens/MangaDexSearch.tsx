import React, { useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, Pressable, TextInput, StyleSheet, ActivityIndicator } from 'react-native';
import { P } from '../theme';
import { useApp } from '../store';
import { searchManga } from '../sources/mangadex';
import * as db from '../db/repo';
import { proxyUrl } from '../sources/proxy';
import { success, error } from '../haptics';
import { Header, IconBtn, Icon, Cover, Empty, Snack, useAccent, useBg, top } from '../Ui';

export default function MangaDexSearch({ back, open }: any) {
  const a = useAccent();
  const bg = useBg();
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const run = async (query: string) => {
    if (!query.trim()) { setRows([]); setErr(''); return; }
    setBusy(true); setErr('');
    try {
      setRows(await searchManga(query));
    } catch (e: any) {
      setErr(e?.message ?? 'Search failed');
      setRows([]);
    }
    setBusy(false);
  };

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => run(q), 400);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [q]);

  const tap = async (m: any) => {
    setBusy(true);
    try {
      await db.importMangaDexManga(m);
      bump(); success();
      open(m.id);
    } catch (e: any) {
      error(); toast(e?.message ?? 'Import failed');
    }
    setBusy(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: top() }}>
      <Header title="Search MangaDex" sub="Community translations · EN"
        left={<IconBtn name="chevron-back" onPress={back} />} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <View style={s.search}>
          <Icon name="search" size={16} color={P.faint} />
          <TextInput value={q} onChangeText={setQ} returnKeyType="search" autoFocus
            placeholder="Type to search…" placeholderTextColor={P.faint} style={s.input} selectionColor={a} />
          {!!q && <IconBtn name="close-circle" size={16} onPress={() => setQ('')} />}
          {busy && <ActivityIndicator size="small" color={a} />}
        </View>
      </View>

      {!!err && (
        <Pressable onPress={() => run(q)} style={[s.errBox, { borderColor: P.magenta + '66', backgroundColor: P.magenta + '14' }]}>
          <Icon name="cloud-offline-outline" size={16} color={P.magenta} />
          <Text style={[s.errT, { color: P.magenta }]} numberOfLines={2}>{err} — tap to retry</Text>
        </Pressable>
      )}

      <FlatList
        data={rows}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 110 }}
        ListEmptyComponent={
          !busy && !err
            ? <Empty icon="globe-outline" title={q ? `No results for "${q}"` : 'Search MangaDex'}
                hint={q ? 'Try a different spelling or a shorter title.' : 'Results appear as you type.'} />
            : <></>
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => tap(item)} disabled={busy} style={s.row}>
            <Cover uri={proxyUrl(item.cover_url)} w={46} h={68} radius={9} label={item.title} />
            <View style={{ flex: 1 }}>
              <Text style={s.t} numberOfLines={1}>{item.title}</Text>
              <Text style={s.m} numberOfLines={1}>{item.author}</Text>
              {!!item.genre && <Text style={s.meta} numberOfLines={1}>{item.genre}</Text>}
              <Text style={s.meta}>{item.status} · tap to import</Text>
            </View>
            <Icon name="cloud-download-outline" size={18} color={a} />
          </Pressable>
        )}
      />
      <Snack />
    </View>
  );
}

const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 42, borderRadius: 21, backgroundColor: P.surface, borderWidth: 1, borderColor: P.line },
  input: { flex: 1, color: P.text, fontSize: 14, padding: 0 },
  errBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 4, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
  errT: { flex: 1, fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, marginBottom: 8, borderRadius: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.hair },
  t: { color: P.text, fontSize: 13.5, fontWeight: '700' },
  m: { color: P.dim, fontSize: 12, marginTop: 3 },
  meta: { color: P.faint, fontSize: 11, marginTop: 3 },
});