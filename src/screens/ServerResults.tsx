import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { P } from '../theme';
import { useApp } from '../store';
import { serverCatalog, importServerManga } from '../sources/server';
import { Icon, Cover, useAccent } from '../Ui';

export default function ServerResults({ q, open }: { q: string; open: (id: string) => void }) {
  const a = useAccent();
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);
  const [rows, setRows] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!q.trim()) { setRows([]); return; }
    const t = setTimeout(() => {
      setBusy(true);
      serverCatalog(q)
        .then((r) => setRows(r))
        .catch(() => setRows([]))
        .finally(() => setBusy(false));
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  if (!q.trim()) return null;

  const tap = async (m: any) => {
    try {
      await importServerManga(m);
      bump();
      toast(`${m.title} added to your device`);
      open(m.id);
    } catch (e: any) {
      toast(e?.message ?? 'Import failed');
    }
  };

  return (
    <View style={{ marginTop: 18 }}>
      <View style={s.head}>
        <Text style={s.title}>From the server</Text>
        {busy && <ActivityIndicator size="small" color={a} />}
      </View>
      {rows.length === 0 && !busy && <Text style={s.none}>No server matches for "{q}".</Text>}
      {rows.map((m) => (
        <Pressable key={m.id} onPress={() => tap(m)} style={s.row}>
          <Cover uri={m.cover_url} w={44} h={64} radius={8} label={m.title} />
          <View style={{ flex: 1 }}>
            <Text style={s.t} numberOfLines={1}>{m.title}</Text>
            <Text style={s.m} numberOfLines={1}>{m.author}</Text>
            <Text style={s.meta}>Makimono Server · tap to import</Text>
          </View>
          <Icon name="cloud-download-outline" size={18} color={a} />
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  title: { color: P.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  none: { color: P.faint, fontSize: 12, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, marginBottom: 8, borderRadius: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.hair },
  t: { color: P.text, fontSize: 13.5, fontWeight: '700' },
  m: { color: P.dim, fontSize: 12, marginTop: 3 },
  meta: { color: P.faint, fontSize: 11, marginTop: 3 },
});