import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, Alert } from 'react-native';
import { P } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import * as manager from '../download/manager';
import { success, warn } from '../haptics';
import { Header, IconBtn, Icon, Cover, CapyEmpty, Snack, useAccent, useBg, top } from '../Ui';

export default function DownloadsScreen({ back, open }: any) {
  const a = useAccent();
  const bg = useBg();
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);
  const [, tick] = useState(0);
  const [done, setDone] = useState<any[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState(false);

  useEffect(() => manager.subscribe(() => tick((n) => n + 1)), []);
  useEffect(() => { db.getDownloaded().then(setDone); }, []);

  const tasks = manager.snapshot();
  const groups = useMemo(() => {
    const m = new Map<string, manager.Task[]>();
    tasks.forEach((t) => m.set(t.mangaId, [...(m.get(t.mangaId) ?? []), t]));
    return [...m.entries()].map(([mangaId, list]) => ({ mangaId, list }));
  }, [tasks]);

  const aggPct = (list: manager.Task[]) => {
    const d = list.reduce((n, t) => n + t.done, 0);
    const tot = list.reduce((n, t) => n + Math.max(1, t.total), 0);
    return Math.round((d / tot) * 100);
  };
  const anyRunning = tasks.some((t) => t.state === 'running');

  const removeDone = () => Alert.alert('Remove completed?', 'This clears finished chapters from the offline list (files stay until you delete them per title).', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Clear list', onPress: async () => { for (const d of done) await db.setDownloaded(d.chapter_id, false); bump(); setDone([]); warn(); toast('Completed cleared'); } },
  ]);

  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: top() }}>
      <Header title="Downloads" sub={anyRunning ? 'Downloading…' : `${tasks.length} in progress · ${done.length} offline`}
        left={<IconBtn name="chevron-back" onPress={back} />}
        right={<>
          <IconBtn name="play" onPress={() => { manager.resumeAll(); success(); }} />
          <IconBtn name="ellipsis-vertical" onPress={() => setMenu((v) => !v)} />
        </>} />

      {menu && (
        <View style={s.menu}>
          <Pressable style={s.menuItem} onPress={() => { setMenu(false); manager.cancelAll(); warn(); toast('All downloads cancelled'); }}><Text style={s.menuT}>Cancel all</Text></Pressable>
          <Pressable style={s.menuItem} onPress={() => { setMenu(false); removeDone(); }}><Text style={s.menuT}>Remove completed</Text></Pressable>
          <Pressable style={s.menuItem} onPress={() => { setMenu(false); toast('Download settings arrive with the queue prefs pass'); }}><Text style={s.menuT}>Settings</Text></Pressable>
        </View>
      )}

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
        <Text style={s.section}>In progress</Text>
        {groups.length === 0 && <Text style={s.none}>Nothing downloading. Tap the cloud icon on a chapter in any manga.</Text>}
        {groups.map((g) => {
          const head = g.list[0];
          const pct = aggPct(g.list);
          const open2 = expanded[g.mangaId];
          return (
            <View key={g.mangaId} style={s.card}>
              <Pressable onPress={() => setExpanded((e) => ({ ...e, [g.mangaId]: !e[g.mangaId] }))} style={s.headRow}>
                <Cover uri={head.cover} w={48} h={48} radius={8} label={head.mangaTitle} />
                <View style={{ flex: 1 }}>
                  <Text style={s.title} numberOfLines={1}>{head.mangaTitle}</Text>
                  <Text style={s.sub}>{head.state === 'paused' ? 'Paused' : head.state === 'error' ? 'Failed' : head.state === 'queued' ? 'Queued' : 'Downloading'}</Text>
                </View>
                <Text style={s.pct}>{pct}%</Text>
                <Icon name={open2 ? 'chevron-up' : 'chevron-down'} size={16} color={P.faint} />
              </Pressable>
              <View style={s.bar}><View style={[s.fill, { width: `${pct}%`, backgroundColor: a }]} /></View>
              {open2 && g.list.map((t) => (
                <View key={t.chapterId} style={s.chRow}>
                  <View style={[s.badge, { backgroundColor: a + '33' }]}><Text style={[s.badgeT, { color: a }]}>{t.number}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.chT} numberOfLines={1}>{t.title}</Text>
                    <Text style={s.chM}>{Math.round((t.done / Math.max(1, t.total)) * 100)}% · {t.done}/{t.total} pages</Text>
                  </View>
                  {t.state === 'paused' || t.state === 'error'
                    ? <Pressable style={s.act} onPress={() => { manager.enqueue(t.chapterId); success(); }}><Text style={[s.actT, { color: a }]}>Retry</Text></Pressable>
                    : <Pressable style={s.act} onPress={() => { manager.pauseAll(); }}><Text style={s.actT}>Pause</Text></Pressable>}
                  <Pressable style={s.act} onPress={() => { manager.cancel(t.chapterId); warn(); }}><Text style={[s.actT, { color: P.magenta }]}>Cancel</Text></Pressable>
                </View>
              ))}
            </View>
          );
        })}

        <Text style={[s.section, { marginTop: 22 }]}>Completed</Text>
        {done.length === 0
          ? <CapyEmpty title="No offline chapters" hint="Downloaded chapters appear here and read without a connection." />
          : done.map((d) => (
            <Pressable key={d.chapter_id} onPress={() => open(d.manga_id)} style={s.doneRow}>
              <Cover uri={d.cover_url} w={44} h={62} radius={8} label={d.manga_title} />
              <View style={{ flex: 1 }}>
                <Text style={s.title} numberOfLines={1}>{d.manga_title}</Text>
                <Text style={s.sub} numberOfLines={1}>{d.chapter_title}</Text>
              </View>
              <Icon name="checkmark-circle" size={18} color={P.jade} />
            </Pressable>
          ))}
      </ScrollView>
      <Snack />
    </View>
  );
}

const s = StyleSheet.create({
  menu: { position: 'absolute', right: 12, top: (top() as number) + 52, zIndex: 20, backgroundColor: P.surface, borderRadius: 12, borderWidth: 1, borderColor: P.hair, paddingVertical: 6, minWidth: 170, elevation: 12 },
  menuItem: { paddingHorizontal: 16, paddingVertical: 12 },
  menuT: { color: P.text, fontSize: 14, fontWeight: '700' },
  section: { color: P.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 10 },
  none: { color: P.faint, fontSize: 12.5, marginBottom: 8 },
  card: { backgroundColor: P.surface, borderRadius: 16, borderWidth: 1, borderColor: P.hair, padding: 12, marginBottom: 12 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { color: P.text, fontSize: 14, fontWeight: '800' },
  sub: { color: P.faint, fontSize: 11.5, marginTop: 2 },
  pct: { color: P.text, fontSize: 13, fontWeight: '900' },
  bar: { height: 5, borderRadius: 3, backgroundColor: P.line, marginTop: 10, overflow: 'hidden' },
  fill: { height: 5, borderRadius: 3 },
  chRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, backgroundColor: P.raised, borderRadius: 12, padding: 10 },
  badge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  badgeT: { fontSize: 12, fontWeight: '900' },
  chT: { color: P.text, fontSize: 13, fontWeight: '700' },
  chM: { color: P.faint, fontSize: 11, marginTop: 2 },
  act: { paddingHorizontal: 10, paddingVertical: 6 },
  actT: { color: P.dim, fontSize: 12.5, fontWeight: '800' },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, marginBottom: 8, borderRadius: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.hair },
});