import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Linking, Alert, Platform } from 'react-native';
import { Image } from 'expo-image';
import Constants from 'expo-constants';
import { P } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import { checkNow } from '../notify/service';
import { success, warn } from '../haptics';
import {
  Header,
  Section,
  Row,
  Slider,
  Toggle,
  Segmented,
  Capybara,
  Button,
  Snack,
  useAccent,
} from '../Ui';

export default function More({
  openAppearance,
  openSync,
  openStats,
  openSources,
  openMangaDex,
}: {
  openAppearance?: () => void;
  openSync?: () => void;
  openStats?: () => void;
  openSources?: () => void;
  openMangaDex?: () => void;
}) {
  const a = useAccent();
  const st = useApp((s) => s.settings);
  const set = useApp((s) => s.set);
  const toast = useApp((s) => s.toast);
  const bump = useApp((s) => s.bump);
  const rev = useApp((s) => s.rev);

  const [stat, setStat] = useState<any>({});
  const [checking, setChecking] = useState(false);
  const [notifyOn, setNotifyOn] = useState(true);
  const [liteOn, setLiteOn] = useState(false);
  const [suggestOn, setSuggestOn] = useState(true);

  useEffect(() => {
    db.stats().then(setStat);
  }, [rev]);

  useEffect(() => {
    db.readSettings().then((s) => {
      setNotifyOn(s.notify_enabled !== '0');
      setLiteOn(s.lite_mode === '1');
      setSuggestOn(s.suggest_enabled !== '0');
    });
  }, []);

  const version =
    (Constants as any)?.expoConfig?.version ??
    (Constants as any)?.manifest?.version ??
    '0.3.0';

  const clearAll = () =>
    Alert.alert(
      'Clear everything?',
      'This deletes all imported manga, chapters, progress and bookmarks on this device. Your theme and settings are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            await db.clearAllData();
            bump();
            warn();
            toast('All data cleared');
          },
        },
      ]
    );

  const clearImageCache = async () => {
    try {
      if (Platform.OS !== 'web') {
        const imgAny = Image as any;
        if (imgAny.clearDiskCache) await imgAny.clearDiskCache();
        if (imgAny.clearMemoryCache) await imgAny.clearMemoryCache();
        success();
        toast('Image cache cleared');
        bump();
      } else {
        toast('Image cache clearing is native-only');
      }
    } catch {
      warn();
      toast('Could not clear image cache');
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Header title="More" sub="Settings, sources and about" />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
        <Section title="General">
          {!!openAppearance && (
            <Row
              icon="color-palette"
              label="Appearance"
              hint="Theme, black mode, list mode"
              onPress={openAppearance}
            />
          )}

          {!!openSync && (
            <Row
              icon="cloud-outline"
              label="Sync & account"
              hint="Cross-device library, progress and the MangaDex proxy"
              onPress={openSync}
            />
          )}

          {!!openStats && (
            <Row
              icon="bar-chart-outline"
              label="Reading stats"
              hint="Chapters, pages, streaks"
              onPress={openStats}
            />
          )}

          {!!openSources && (
            <Row
              icon="albums-outline"
              label="Manage sources"
              hint="Enable or disable catalogs"
              onPress={openSources}
            />
          )}

          {!!openMangaDex && (
            <Row
              icon="globe-outline"
              label="Search MangaDex"
              hint="Community translations"
              onPress={openMangaDex}
            />
          )}
        </Section>

        <Section title="Notifications">
          <Row
            label="New chapter alerts"
            hint="Poll MangaDex when the app comes to the foreground"
            right={
              <Toggle
                value={notifyOn}
                onChange={async (v: boolean) => {
                  setNotifyOn(v);
                  await db.writeSetting('notify_enabled', v ? '1' : '0');
                }}
              />
            }
          />

          <Row
            label="Random pick suggestion"
            hint="A quiet daily “read this next” notification"
            right={
              <Toggle
                value={suggestOn}
                onChange={async (v: boolean) => {
                  setSuggestOn(v);
                  await db.writeSetting('suggest_enabled', v ? '1' : '0');
                }}
              />
            }
          />

          <View style={s.sep} />

          <View style={{ padding: 14 }}>
            <Button
              label={checking ? 'Checking…' : 'Check for updates now'}
              icon="refresh-outline"
              kind="ghost"
              onPress={async () => {
                setChecking(true);
                try {
                  const n = await checkNow(bump);
                  toast(n > 0 ? `${n} new chapter(s) found` : 'No new chapters');
                } catch {
                  toast('Check failed — is your backend running?');
                } finally {
                  setChecking(false);
                }
              }}
            />
          </View>
        </Section>

        <Section title="Reader">
          <View style={{ padding: 14, gap: 12 }}>
            <Text style={s.lab}>Default reading mode</Text>
            <Segmented
              value={st.readerMode}
              onChange={(v) => set('readerMode', v)}
              options={[
                { id: 'webtoon', label: 'Webtoon scroll' },
                { id: 'paged', label: 'Paged' },
              ]}
            />
          </View>

          <View style={s.sep} />

          <View style={{ padding: 14 }}>
            <View style={s.between}>
              <Text style={s.lab}>Page gap</Text>
              <Text style={[s.val, { color: a }]}>{st.gap}px</Text>
            </View>
            <Slider
              value={st.gap}
              min={0}
              max={32}
              onChange={(v: number) => set('gap', Math.round(v))}
            />
          </View>

          <View style={{ padding: 14 }}>
            <View style={s.between}>
              <Text style={s.lab}>Screen dim</Text>
              <Text style={[s.val, { color: a }]}>
                {Math.round(st.dim * 100)}%
              </Text>
            </View>
            <Slider
              value={st.dim}
              min={0}
              max={0.8}
              onChange={(v: number) => set('dim', Math.round(v * 100) / 100)}
            />
          </View>

          <View style={s.sep} />

          <Row
            label="Right-to-left paging"
            hint="Japanese tankōbon layout"
            right={
              <Toggle
                value={st.rtl}
                onChange={(v: boolean) => set('rtl', v)}
              />
            }
          />

          <Row
            label="Crop white borders"
            hint="Trim scan margins"
            right={
              <Toggle
                value={st.cropBorders}
                onChange={(v: boolean) => set('cropBorders', v)}
              />
            }
          />

          <Row
            label="Keep screen awake"
            hint="Prevent sleep while reading"
            right={
              <Toggle
                value={st.keepAwake}
                onChange={(v: boolean) => set('keepAwake', v)}
              />
            }
          />

          <Row
            label="Data saver pages"
            hint="Use MangaDex low-bandwidth images when available"
            right={
              <Toggle
                value={liteOn}
                onChange={async (v: boolean) => {
                  setLiteOn(v);
                  await db.writeSetting('lite_mode', v ? '1' : '0');
                }}
              />
            }
          />
        </Section>

        <Section title="Storage">
          <View style={s.stats}>
            {(
              [
                ['Titles', stat.titles],
                ['In library', stat.library],
                ['Chapters', stat.chapters],
                ['Pages indexed', stat.pages],
                ['Available offline', stat.offline],
                ['Chapters read', stat.read],
                ['Bookmarks', stat.bookmarks],
              ] as [string, number][]
            ).map(([l, v]) => (
              <View key={l} style={s.stat}>
                <Text style={[s.statV, { color: a }]}>{v ?? 0}</Text>
                <Text style={s.statL}>{l}</Text>
              </View>
            ))}
          </View>

          <View style={s.sep} />

          <View style={{ padding: 14, gap: 10 }}>
            <Button
              label="Clear image cache"
              icon="trash-bin-outline"
              kind="ghost"
              onPress={clearImageCache}
            />

            <Button
              label="Clear all data"
              icon="alert-circle-outline"
              kind="ghost"
              onPress={clearAll}
            />
          </View>
        </Section>

        <Section title="About">
          <View style={{ padding: 18, alignItems: 'center', gap: 10 }}>
            <Capybara size={62} />
            <Text style={s.brand}>Makimono</Text>
            <Text style={[s.jp, { color: a }]}>巻き物 · unroll the story</Text>
            <Text style={s.about}>
              A local-first manga &amp; manhwa reader. Webtoon scroll, paged RTL,
              offline library and pluggable sources. Manga metadata and pages are
              read from MangaDex through your own backend proxy; your library can
              sync across devices you control.
            </Text>
            <Text style={s.ver}>v{version}</Text>
          </View>

          <View style={s.sep} />

          <Row
            icon="globe"
            label="Powered by MangaDex"
            hint="MangaDex.org · community scans"
            onPress={() => Linking.openURL('https://mangadex.org')}
          />

          <Text style={s.credit}>
            MangaDex and the contributing scanlation groups are credited per the
            MangaDex API Acceptable Usage Policy. This app is non-commercial and
            ad-free.
          </Text>
        </Section>
      </ScrollView>

      <Snack />
    </View>
  );
}

const s = StyleSheet.create({
  lab: { color: P.dim, fontSize: 13, fontWeight: '600' },
  val: { fontSize: 13, fontWeight: '800' },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sep: { height: 1, backgroundColor: P.hair },
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 8,
  },
  stat: {
    width: '33.33%',
    padding: 10,
  },
  statV: {
    fontSize: 20,
    fontWeight: '900',
  },
  statL: {
    color: P.faint,
    fontSize: 11,
    marginTop: 3,
  },
  brand: {
    color: P.text,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  jp: {
    fontSize: 12,
    fontWeight: '700',
  },
  about: {
    color: P.dim,
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 4,
  },
  ver: {
    color: P.faint,
    fontSize: 11,
    marginTop: 6,
  },
  credit: {
    color: P.faint,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 17,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
});