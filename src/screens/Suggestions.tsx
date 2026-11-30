import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator, useWindowDimensions } from 'react-native';
import { P } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import { discoveryFeed } from '../sources/mangadex';
import { proxyUrl } from '../sources/proxy';
import { success, error } from '../haptics';
import { Header, IconBtn, Icon, Cover, CapyEmpty, Snack, Segmented, useAccent, useBg, top } from '../Ui';

export default function Suggestions({ back, open }: any) {
  const a = useAccent();
  const bg = useBg();
  const { width } = useWindowDimensions();
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);
  const [kind, setKind] = useState<'top' | 'latest' | 'random'>('top');
  const [rows, setRows] = useState<any[]>([]);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState('');

  const load = useCallback(async (k: typeof kind) => {
    setBusy(true); setErr('');
    try { setRows(await discoveryFeed(k, 30)); }
    catch (e: any) { setErr(e?.message ?? 'Could not reach MangaDex'); setRows([]); }
    setBusy(false);
  }, []);

  useEffect(() => { load(kind); }, [kind, load]);

  const cols = 3;
  const cw = (width - 32 - (cols - 1) * 10) / cols;

  const tap = async (m: any) => {
    setBusy(true);
    try { await db.importMangaDexManga(m); bump(); success(); open(m.id); }
    catch (e: any) { error(); toast(e?.message ?? 'Import failed'); }
    setBusy(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: top() }}>
      <Header title="Discover" sub={kind === 'top' ? 'Most followed on MangaDex' : kind === 'latest' ? 'Freshly uploaded' : 'Random picks'}
        left={<IconBtn name="chevron-back" onPress={back} />}
        right={<IconBtn name="refresh" onPress={() => load(kind)} />} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <Segmented value={kind} onChange={(v: any) => setKind(v)}
          options={[{ id: 'top', label: 'Top' }, { id: 'latest', label: 'Latest' }, { id: 'random', label: 'Random' }]} />
      </View>
      {busy && rows.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={a} /></View>
      ) : !!err ? (
        <Pressable onPress={() => load(kind)} style={[s.err, { borderColor: P.magenta + '66', backgroundColor: P.magenta + '14' }]}>
          <Icon name="cloud-offline-outline" size={16} color={P.magenta} />
          <Text style={[s.errT, { color: P.magenta }]} numberOfLines={2}>{err} — tap to retry</Text>
        </Pressable>
      ) : rows.length === 0 ? (
        <CapyEmpty title="Nothing to show" hint="MangaDex returned no titles for this feed." />
      ) : (
        <FlatList data={rows} numColumns={cols} keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 110 }} columnWrapperStyle={{ gap: 10 }}
          renderItem={({ item }) => (
            <Pressable onPress={() => tap(item)} disabled={busy} style={{ width: cw }}>
              <Cover uri={proxyUrl(item.cover_url)} w={cw} h={cw * 1.48} radius={12} label={item.title} />
              <Text style={s.t} numberOfLines={2}>{item.title}</Text>
              <Text style={s.m} numberOfLines={1}>{item.author}</Text>
              <Text style={s.meta}>{item.status}</Text>
            </Pressable>
          )} />
      )}
      <Snack />
    </View>
  );
}

const s = StyleSheet.create({
  err: { flexDirection: 'row', alignItems: 'center', gap: 8, margin: 16, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
  errT: { flex: 1, fontSize: 12, fontWeight: '700' },
  t: { color: P.text, fontSize: 12.5, fontWeight: '700', marginTop: 7, lineHeight: 16 },
  m: { color: P.dim, fontSize: 11, marginTop: 3 },
  meta: { color: P.faint, fontSize: 10.5, marginTop: 2 },
});