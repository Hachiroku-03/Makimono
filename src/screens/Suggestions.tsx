import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { P } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import { Header, IconBtn, Icon, Cover, Empty, Snack, useAccent, useBg, top } from '../Ui';

export default function Suggestions({ back, open }: any) {
  const a = useAccent();
  const bg = useBg();
  const { width } = useWindowDimensions();
  const rev = useApp((s) => s.rev);
  const [rows, setRows] = useState<any[]>([]);
  const [seed, setSeed] = useState(0);

  useEffect(() => {
    db.searchAll('').then((r) => setRows([...r].sort(() => Math.random() - 0.5)));
  }, [rev, seed]);

  const cols = 3;
  const cw = (width - 32 - (cols - 1) * 10) / cols;

  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: top() }}>
      <Header title="Suggestions" sub={`${rows.length} titles to discover`}
        left={<IconBtn name="chevron-back" onPress={back} />}
        right={<IconBtn name="shuffle" onPress={() => setSeed((s) => s + 1)} />} />
      <FlatList data={rows} numColumns={cols} keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 110 }}
        columnWrapperStyle={{ gap: 10 }}
        ListEmptyComponent={<Empty icon="sparkles-outline" title="Nothing to suggest" hint="Import some manga first from Browse." />}
        renderItem={({ item }) => (
          <Pressable onPress={() => open(item.id)} style={{ width: cw }}>
            <Cover uri={item.cover_url} w={cw} h={cw * 1.48} radius={12} label={item.title} />
            <Text style={s.t} numberOfLines={2}>{item.title}</Text>
            <Text style={s.m} numberOfLines={1}>{item.author}</Text>
            <Text style={s.meta}>{item.status} · {item.source_name}</Text>
          </Pressable>
        )} />
      <Snack />
    </View>
  );
}

const s = StyleSheet.create({
  t: { color: P.text, fontSize: 12.5, fontWeight: '700', marginTop: 7, lineHeight: 16 },
  m: { color: P.dim, fontSize: 11, marginTop: 3 },
  meta: { color: P.faint, fontSize: 10.5, marginTop: 2 },
});