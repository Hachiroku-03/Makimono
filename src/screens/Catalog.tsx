import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TextInput, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { P } from '../theme';
import { useApp } from '../store';
import { serverCatalog, importServerManga } from '../sources/server';
import { Header, IconBtn, Icon, Cover, Empty, Snack, useAccent, useBg, top } from '../Ui';

export default function Catalog({ back, open }: any) {
  const a = useAccent();
  const bg = useBg();
  const toast = useApp((s) => s.toast);
  const bump = useApp((s) => s.bump);
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = async (query: string) => {
    setBusy(true);
    try {
      setRows(await serverCatalog(query));
      setErr('');
    } catch (e: any) {
      setErr(e?.message ?? 'Could not reach the server');
      setRows([]);
    }
    setBusy(false);
  };
  useEffect(() => { load(''); }, []);

  const tap = async (m: any) => {
    setBusy(true);
    try {
      await importServerManga(m);
      bump();
      toast(`${m.title} added to your device`);
      open(m.id);
    } catch (e: any) {
      toast(e?.message ?? 'Import failed');
    }
    setBusy(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: top() }}>
      <Header title="Online catalog" sub="Makimono Server"
        left={<IconBtn name="chevron-back" onPress={back} />} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <View style={s.search}>
          <Icon name="search" size={16} color={P.faint} />
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => load(q)} returnKeyType="search"
            placeholder="Search the server catalog…" placeholderTextColor={P.faint} style={s.input} selectionColor={a} />
          {!!q && <IconBtn name="close-circle" size={16} onPress={() => { setQ(''); load(''); }} />}
        </View>
      </View>
      {busy && <ActivityIndicator color={a} style={{ marginVertical: 8 }} />}
      <FlatList
        data={rows}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 110 }}
        ListEmptyComponent={
          err ? <Empty icon="cloud-offline-outline" title="Server unreachable" hint={err} />
            : <Empty icon="globe-outline" title="Nothing on the server" hint="Try a different search." />
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => tap(item)} style={s.row}>
            <Cover uri={item.cover_url} w={46} h={68} radius={9} label={item.title} />
            <View style={{ flex: 1 }}>
              <Text style={s.t} numberOfLines={1}>{item.title}</Text>
              <Text style={s.m} numberOfLines={1}>{item.author}</Text>
              <Text style={s.meta}>{item.genre} · {item.status}</Text>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, marginBottom: 8, borderRadius: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.hair },
  t: { color: P.text, fontSize: 13.5, fontWeight: '700' },
  m: { color: P.dim, fontSize: 12, marginTop: 3 },
  meta: { color: P.faint, fontSize: 11, marginTop: 3 },
});