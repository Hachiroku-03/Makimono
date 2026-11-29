import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { P } from '../theme';
import * as db from '../db/repo';
import { Header, IconBtn, useAccent, useBg, top } from '../Ui';

export default function Stats({ back }: any) {
  const a = useAccent();
  const bg = useBg();
  const [s, setS] = useState<any>(null);
  useEffect(() => { db.getStats().then(setS); }, []);

  const cards = s ? [
    { label: 'Chapters read', value: s.chaptersRead, icon: 'book-outline' },
    { label: 'Pages turned', value: s.pagesTurned, icon: 'documents-outline' },
    { label: 'In library', value: s.librarySize, icon: 'library-outline' },
    { label: 'Bookmarks', value: s.bookmarks, icon: 'bookmark-outline' },
    { label: 'Active days', value: s.activeDays, icon: 'calendar-outline' },
    { label: 'Day streak', value: s.streak, icon: 'flame-outline' },
  ] : [];

  const maxBar = 1;

  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: top() }}>
      <Header title="Reading stats" sub={s ? `${s.streak} day streak` : 'Loading…'}
        left={<IconBtn name="chevron-back" onPress={back} />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 80 }}>
        <View style={s2.grid}>
          {cards.map((c) => (
            <View key={c.label} style={s2.card}>
              <Text style={s2.val}>{c.value}</Text>
              <Text style={s2.lab}>{c.label}</Text>
            </View>
          ))}
        </View>

        {s && (
          <View style={[s2.card, { marginTop: 14, flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 120, justifyContent: 'space-between' }]}>
            {s.last7.map((d: any) => (
              <View key={d.day} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                <View style={{ width: '100%', height: 70, justifyContent: 'flex-end', borderRadius: 6, overflow: 'hidden', backgroundColor: P.line }}>
                  <View style={{ width: '100%', height: d.on ? 70 * maxBar : 6, backgroundColor: d.on ? a : P.faint + '55', borderRadius: 6 }} />
                </View>
                <Text style={s2.day}>{d.day}</Text>
              </View>
            ))}
          </View>
        )}

        <Text style={s2.note}>Stats are computed from your local reading history on this device.</Text>
      </ScrollView>
    </View>
  );
}

const s2 = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { width: '48%', flexGrow: 1, backgroundColor: P.surface, borderRadius: 16, borderWidth: 1, borderColor: P.hair, padding: 14, minHeight: 84, justifyContent: 'center' },
  val: { color: P.text, fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  lab: { color: P.faint, fontSize: 11.5, fontWeight: '700', marginTop: 4 },
  day: { color: P.faint, fontSize: 10, fontWeight: '700' },
  note: { color: P.faint, fontSize: 11.5, marginTop: 16, lineHeight: 17 },
});