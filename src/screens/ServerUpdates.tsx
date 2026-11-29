import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { P } from '../theme';
import { useApp } from '../store';
import { serverUpdates, importServerManga } from '../sources/server';
import { Icon, Cover, useAccent, dayLabel } from '../Ui';

export default function ServerUpdates({ open }: { open: (id: string) => void }) {
  const a = useAccent();
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);
  const [rows, setRows] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setBusy(true);
    serverUpdates(Date.now() - 7 * 86400000)
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setBusy(false));
  }, []);

  const tap = async (r: any) => {
    try {
      await importServerManga({
        id: r.manga_id, title: r.manga_title, cover_url: r.cover_url,
        author: '', genre: '', status: '', description: '',
      });
      bump();
      open(r.manga_id);
    } catch (e: any) {
      toast(e?.message ?? 'Import failed');
    }
  };

  if (busy) return <ActivityIndicator color={a} style={{ marginVertical: 14 }} />;
  if (!rows.length) return null;

  return (
    <View style={{ marginTop: 18 }}>
      <Text style={s.title}>New on the server</Text>
      {rows.map((r) => (
        <Pressable key={r.chapter_id} onPress={() => tap(r)} style={s.row}>
          <Cover uri={r.cover_url} w={44} h={64} radius={8} label={r.manga_title} />
          <View style={{ flex: 1 }}>
            <Text style={s.t} numberOfLines={1}>{r.manga_title}</Text>
            <Text style={[s.c, { color: a }]} numberOfLines={1}>{r.title}</Text>
            <Text style={s.meta}>{dayLabel(r.published_at)} · tap to import</Text>
          </View>
          <Icon name="cloud-download-outline" size={18} color={a} />
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  title: { color: P.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, marginBottom: 8, borderRadius: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.hair },
  t: { color: P.text, fontSize: 13.5, fontWeight: '700' },
  c: { fontSize: 12, marginTop: 3 },
  meta: { color: P.faint, fontSize: 11, marginTop: 3 },
});