import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { P } from '../theme';
import { useApp } from '../store';
import { searchManga } from '../sources/mangadex';
import * as db from '../db/repo';
import { proxyUrl } from '../sources/proxy';
import { Icon, Cover, useAccent } from '../Ui';
import { success, error } from '../haptics';

export default function MangaDexResults({ q, open }: { q: string; open: (id: string) => void }) {
  const a = useAccent();
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);
  const [rows, setRows] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!q.trim()) { setRows([]); setErr(''); return; }
    timer.current = setTimeout(() => {
      setBusy(true); setErr('');
      searchManga(q)
        .then((r) => setRows(r))
        .catch((e: any) => { setErr(e?.message ?? 'MangaDex failed'); setRows([]); })
        .finally(() => setBusy(false));
    }, 450);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [q]);

  if (!q.trim()) return null;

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
    <View style={{ marginTop: 18 }}>
      <View style={s.head}>
        <Text style={s.title}>From MangaDex</Text>
        {busy && <ActivityIndicator size="small" color={a} />}
      </View>
      {!!err && (
        <Pressable onPress={() => { setErr(''); setBusy(true); searchManga(q).then(setRows).catch((e: any) => setErr(e?.message)).finally(() => setBusy(false)); }}
          style={[s.err, { borderColor: P.magenta + '66', backgroundColor: P.magenta + '14' }]}>
          <Icon name="cloud-offline-outline" size={15} color={P.magenta} />
          <Text style={[s.errT, { color: P.magenta }]} numberOfLines={2}>{err} — tap to retry</Text>
        </Pressable>
      )}
      {rows.length === 0 && !busy && !err && <Text style={s.none}>No MangaDex matches for "{q}".</Text>}
      {rows.map((m) => (
        <Pressable key={m.id} onPress={() => tap(m)} disabled={busy} style={s.row}>
          <Cover uri={proxyUrl(m.cover_url)} w={44} h={64} radius={8} label={m.title} />
          <View style={{ flex: 1 }}>
            <Text style={s.t} numberOfLines={1}>{m.title}</Text>
            <Text style={s.m} numberOfLines={1}>{m.author}</Text>
            <Text style={s.meta}>MangaDex · {m.status} · tap to import</Text>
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
  err: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1, marginBottom: 8 },
  errT: { flex: 1, fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, marginBottom: 8, borderRadius: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.hair },
  t: { color: P.text, fontSize: 13.5, fontWeight: '700' },
  m: { color: P.dim, fontSize: 12, marginTop: 3 },
  meta: { color: P.faint, fontSize: 11, marginTop: 3 },
});