import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { P } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import { Header, Section, Row, Slider, Toggle, Segmented, Capybara, Button, Snack, useAccent } from '../Ui';

export default function More({ openAppearance }: { openAppearance?: () => void }) {
  const a = useAccent();
  const st = useApp((s) => s.settings);
  const set = useApp((s) => s.set);
  const toast = useApp((s) => s.toast);
  const bump = useApp((s) => s.bump);
  const rev = useApp((s) => s.rev);
  const [stat, setStat] = useState<any>({});
  useEffect(() => { db.stats().then(setStat); }, [rev]);

  return (
    <View style={{ flex: 1 }}>
      <Header title="More" sub="Settings, storage and about" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
        {!!openAppearance && (
          <Section title="General">
            <Row icon="color-palette" label="Appearance" hint="Theme, black mode, list mode" onPress={openAppearance} />
          </Section>
        )}

        <Section title="Reader">
          <View style={{ padding: 14, gap: 12 }}>
            <Text style={s.lab}>Default reading mode</Text>
            <Segmented value={st.readerMode} onChange={(v) => set('readerMode', v)}
              options={[{ id: 'webtoon', label: 'Webtoon scroll' }, { id: 'paged', label: 'Paged' }]} />
          </View>
          <View style={s.sep} />
          <View style={{ padding: 14 }}>
            <View style={s.between}><Text style={s.lab}>Page gap</Text><Text style={[s.val, { color: a }]}>{st.gap}px</Text></View>
            <Slider value={st.gap} min={0} max={32} onChange={(v: number) => set('gap', Math.round(v))} />
          </View>
          <View style={{ padding: 14 }}>
            <View style={s.between}><Text style={s.lab}>Screen dim</Text><Text style={[s.val, { color: a }]}>{Math.round(st.dim * 100)}%</Text></View>
            <Slider value={st.dim} min={0} max={0.8} onChange={(v: number) => set('dim', Math.round(v * 100) / 100)} />
          </View>
          <View style={s.sep} />
          <Row label="Right-to-left paging" hint="Japanese tankōbon layout" right={<Toggle value={st.rtl} onChange={(v: boolean) => set('rtl', v)} />} />
          <Row label="Crop white borders" hint="Trim scan margins" right={<Toggle value={st.cropBorders} onChange={(v: boolean) => set('cropBorders', v)} />} />
          <Row label="Keep screen awake" hint="Prevent sleep while reading" right={<Toggle value={st.keepAwake} onChange={(v: boolean) => set('keepAwake', v)} />} />
        </Section>

        <Section title="Storage">
          <View style={s.stats}>
            {([['Titles', stat.titles], ['In library', stat.library], ['Chapters', stat.chapters], ['Pages indexed', stat.pages], ['Available offline', stat.offline], ['Chapters read', stat.read], ['Bookmarks', stat.bookmarks]] as [string, number][]).map(([l, v]) => (
              <View key={l} style={s.stat}>
                <Text style={[s.statV, { color: a }]}>{v ?? 0}</Text>
                <Text style={s.statL}>{l}</Text>
              </View>
            ))}
          </View>
          <View style={s.sep} />
          <View style={{ padding: 14 }}>
            <Button label="Clear image cache" icon="trash-bin-outline" kind="ghost" onPress={async () => {
              await Image.clearDiskCache(); await Image.clearMemoryCache();
              toast('Image cache cleared'); bump();
            }} />
          </View>
        </Section>

        <Section title="About">
          <View style={{ padding: 18, alignItems: 'center', gap: 10 }}>
            <Capybara size={62} />
            <Text style={s.brand}>Makimono</Text>
            <Text style={[s.jp, { color: a }]}>巻き物 · unroll the story</Text>
            <Text style={s.about}>A local-first manga & manhwa reader engine. Webtoon scroll, paged RTL, offline library and pluggable sources. Nothing leaves this device.</Text>
            <Text style={s.ver}>v0.2.0 · theme system</Text>
          </View>
        </Section>
      </ScrollView>
      <Snack />
    </View>
  );
}

const s = StyleSheet.create({
  lab: { color: P.dim, fontSize: 13, fontWeight: '600' },
  val: { fontSize: 13, fontWeight: '800' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sep: { height: 1, backgroundColor: P.hair },
  stats: { flexDirection: 'row', flexWrap: 'wrap', padding: 8 },
  stat: { width: '33.33%', padding: 10 },
  statV: { fontSize: 20, fontWeight: '900' },
  statL: { color: P.faint, fontSize: 11, marginTop: 3 },
  brand: { color: P.text, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  jp: { fontSize: 12, fontWeight: '700' },
  about: { color: P.dim, fontSize: 12.5, textAlign: 'center', lineHeight: 20, marginTop: 4 },
  ver: { color: P.faint, fontSize: 11, marginTop: 6 },
});