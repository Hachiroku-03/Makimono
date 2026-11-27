import React from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { P, THEMES } from '../theme';
import { useApp } from '../store';
import { Header, IconBtn, Icon, Row, Toggle, Slider, useAccent, top } from '../Ui';

export default function Appearance({ back }: { back: () => void }) {
  const a = useAccent();
  const st = useApp((s) => s.settings);
  const set = useApp((s) => s.set);

  return (
    <View style={{ flex: 1, backgroundColor: st.black ? '#000000' : P.ink, paddingTop: top() }}>
      <Header title="Appearance" left={<IconBtn name="chevron-back" onPress={back} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        <Text style={s.section}>Color scheme</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingVertical: 4 }}>
          {THEMES.map((t) => {
            const on = st.theme === t.id;
            return (
              <Pressable key={t.id} onPress={() => set('theme', t.id)} style={{ width: 108 }}>
                <View style={[s.card, { backgroundColor: t.bg, borderColor: on ? t.accent : P.line }]}>
                  {on && (
                    <View style={[s.check, { backgroundColor: t.accent }]}>
                      <Icon name="checkmark" size={13} color="#14121a" />
                    </View>
                  )}
                  <Text style={[s.abc, { color: t.accent + 'cc' }]}>Abc</Text>
                  <View style={{ gap: 6, marginTop: 14 }}>
                    <View style={{ width: 44, height: 7, borderRadius: 4, backgroundColor: t.accent }} />
                    <View style={{ width: 66, height: 7, borderRadius: 4, backgroundColor: t.accent + '99' }} />
                  </View>
                  <View style={{ position: 'absolute', right: 10, bottom: 10, width: 18, height: 18, borderRadius: 6, backgroundColor: t.accent }} />
                </View>
                <Text style={[s.cardName, on && { color: t.accent, fontWeight: '800' }]}>{t.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
          <Row label="Theme" hint="Follow system" />
          <Row label="Black" hint="Uses less power on AMOLED screens"
            right={<Toggle value={st.black} onChange={(v: boolean) => set('black', v)} />} />
          <Row label="Language" hint="Follow system" />
        </View>

        <View style={s.div} />
        <Text style={[s.section, { paddingHorizontal: 16 }]}>Manga list</Text>
        <View style={{ paddingHorizontal: 16, gap: 6 }}>
          <Row label="List mode" hint={st.libraryView === 'grid' ? 'Grid' : 'List'}
            onPress={() => set('libraryView', st.libraryView === 'grid' ? 'list' : 'grid')} />
          <View style={{ paddingVertical: 8 }}>
            <View style={s.between}>
              <Text style={s.lab}>Grid size</Text>
              <Text style={[s.val, { color: a }]}>{st.gridScale}%</Text>
            </View>
            <Slider value={st.gridScale} min={70} max={150} onChange={(v: number) => set('gridScale', Math.round(v))} />
          </View>
          <Row label="Show quick filters" hint="Unread / Finished chips on the shelf"
            right={<Toggle value={st.quickFilters} onChange={(v: boolean) => set('quickFilters', v)} />} />
          <Row label="Show reading progress indicators" hint="Percent ring on covers"
            right={<Toggle value={st.showProgress} onChange={(v: boolean) => set('showProgress', v)} />} />
          <Row label="Badges in lists" hint="Unread counters on covers"
            right={<Toggle value={st.showUnread} onChange={(v: boolean) => set('showUnread', v)} />} />
        </View>

        <View style={s.div} />
        <Text style={[s.section, { paddingHorizontal: 16 }]}>Main screen</Text>
        <View style={{ paddingHorizontal: 16, gap: 6 }}>
          <Row label="Show floating Continue button" hint="One-click resume on History"
            right={<Toggle value={st.continueFab} onChange={(v: boolean) => set('continueFab', v)} />} />
          <Row label="Show labels in navigation bar"
            right={<Toggle value={st.navLabels} onChange={(v: boolean) => set('navLabels', v)} />} />
          <Row label="Exit confirmation" hint="Press Back twice to exit the app"
            right={<Toggle value={st.exitConfirm} onChange={(v: boolean) => set('exitConfirm', v)} />} />
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  section: { color: P.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 10, paddingHorizontal: 4 },
  card: { width: 108, height: 148, borderRadius: 16, borderWidth: 1.5, padding: 12 },
  check: { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  abc: { fontSize: 13, fontWeight: '700' },
  cardName: { color: P.dim, fontSize: 12.5, fontWeight: '600', marginTop: 8, textAlign: 'center' },
  div: { height: 1, backgroundColor: P.hair, marginVertical: 20 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lab: { color: P.dim, fontSize: 13, fontWeight: '600' },
  val: { fontSize: 13, fontWeight: '800' },
});