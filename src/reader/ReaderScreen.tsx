import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  FlatList,
  ScrollView,
  StyleSheet,
  StatusBar,
  Modal,
  PanResponder,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as Battery from 'expo-battery';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as MediaLibrary from 'expo-media-library';
import * as FSL from 'expo-file-system/legacy';
import { P } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import { Icon, IconBtn, Slider, Toggle, useAccent, useBg, dayLabel } from '../Ui';
import { success, error } from '../haptics';
import { WebtoonReader, type ReaderHandle, type ReaderPage } from './WebtoonReader';

const UA = 'Makimono/1.0 (offline-first manga reader)';

const MODES = [
  { id: 'standard', label: 'Standard', icon: 'chevron-forward-circle-outline' },
  { id: 'rtl', label: 'Right-to-left', icon: 'chevron-back-circle-outline' },
  { id: 'vertical', label: 'Vertical', icon: 'swap-vertical' },
  { id: 'webtoon', label: 'Webtoon', icon: 'document-text-outline' },
];

function ReaderSlider({ idx, total, onChange }: any) {
  const a = useAccent();
  const [w, setW] = useState(0);
  const pct = total > 1 ? idx / (total - 1) : 0;

  const move = (x: number) =>
    onChange(Math.round(Math.min(1, Math.max(0, x / (w || 1))) * (total - 1)));

  return (
    <View
      style={{ flex: 1, height: 34, justifyContent: 'center' }}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => move(e.nativeEvent.locationX)}
      onResponderMove={(e) => move(e.nativeEvent.locationX)}
    >
      {total <= 60 ? (
        <View
          pointerEvents="none"
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingHorizontal: 2,
          }}
        >
          {Array.from({ length: total }).map((_, i) => (
            <View
              key={i}
              style={{
                width: 4,
                height: 4,
                borderRadius: 2,
                backgroundColor: i <= idx ? a : P.faint,
              }}
            />
          ))}
        </View>
      ) : (
        <View
          pointerEvents="none"
          style={{ height: 4, borderRadius: 2, backgroundColor: P.line }}
        />
      )}

      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: Math.max(0, Math.min(w - 6, pct * (w - 6))),
          width: 6,
          height: 24,
          borderRadius: 3,
          backgroundColor: a,
        }}
      />
    </View>
  );
}

function ModeSeg({ mode, onChange }: any) {
  const a = useAccent();
  return (
    <View style={s.seg}>
      {MODES.map((m, i) => (
        <Pressable
          key={m.id}
          onPress={() => onChange(m.id)}
          style={[
            s.segCell,
            i < MODES.length - 1 && {
              borderRightWidth: 1,
              borderRightColor: P.line,
            },
            mode === m.id && { backgroundColor: a + '2e' },
          ]}
        >
          <Icon name={m.icon} size={20} color={mode === m.id ? a : P.dim} />
          <Text
            style={[s.segT, { color: mode === m.id ? a : P.dim }]}
            numberOfLines={1}
          >
            {m.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function RSheet({ open, onClose, children }: any) {
  return (
    <Modal
      visible={open}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View
        style={{
          flex: 1,
          backgroundColor: '#04050899',
          justifyContent: 'flex-end',
        }}
      >
        <Pressable onPress={onClose} style={{ flex: 1 }} />
        <View style={s.sheet}>{children}</View>
      </View>
    </Modal>
  );
}

function ORow({ icon, label, hint, right, onPress }: any) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.oRow, pressed && { backgroundColor: P.raised }]}
    >
      <Icon name={icon} size={19} color={P.dim} />
      <View style={{ flex: 1 }}>
        <Text style={s.oRowT}>{label}</Text>
        {!!hint && <Text style={s.oRowH}>{hint}</Text>}
      </View>
      {right}
    </Pressable>
  );
}

export default function ReaderScreen({ chapterId, back, jump }: any) {
  const a = useAccent();
  const bg = useBg();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const st = useApp((s) => s.settings);
  const setS = useApp((s) => s.set);
  const bump = useApp((s) => s.bump);
  const toast = useApp((s) => s.toast);

  const [pages, setPages] = useState<ReaderPage[]>([]);
  const [meta, setMeta] = useState<any>(null);
  const [sibs, setSibs] = useState<any[]>([]);
  const [chs, setChs] = useState<any[]>([]);
  const [idx, setIdx] = useState(0);
  const [start, setStart] = useState(0);
  const [bars, setBars] = useState(false);
  const [mode, setMode] = useState<string>('webtoon');
  const [ready, setReady] = useState(false);
  const [loadErr, setLoadErr] = useState('');

  const [chOpen, setChOpen] = useState(false);
  const [optOpen, setOptOpen] = useState(false);
  const [ccOpen, setCcOpen] = useState(false);

  const [auto, setAuto] = useState(false);
  const [land, setLand] = useState(false);
  const [blue, setBlue] = useState(false);
  const [pull, setPull] = useState(true);

  const [clock, setClock] = useState(() => new Date());
  const [batt, setBatt] = useState<number | null>(null);

  const web = useRef<ReaderHandle>(null);
  const paged = useRef<FlatList<ReaderPage>>(null);
  const saveT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoT = useRef<ReturnType<typeof setInterval> | null>(null);
  const completedRef = useRef(false);

  const pagesLen = useRef(0);
  pagesLen.current = pages.length;

  const pullRef = useRef(pull);
  pullRef.current = pull;

  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    Battery.getBatteryLevelAsync().then(setBatt);
    const sub = Battery.addBatteryLevelListener(({ batteryLevel }) =>
      setBatt(batteryLevel)
    );
    return () => sub.remove();
  }, []);

  const stopAuto = () => {
    if (autoT.current) {
      clearInterval(autoT.current);
      autoT.current = null;
    }
    setAuto(false);
  };

  const toggleAuto = () => {
    if (mode !== 'webtoon') return toast('Automatic scroll works in Webtoon mode');
    if (autoT.current) {
      stopAuto();
      return;
    }
    setAuto(true);
    autoT.current = setInterval(() => web.current?.scrollBy(2), 16);
  };

  useEffect(() => () => stopAuto(), [chapterId]);
  useEffect(() => () => stopAuto(), []);

  const rotate = async () => {
    const next = !land;
    setLand(next);
    await ScreenOrientation.lockAsync(
      next
        ? ScreenOrientation.OrientationLock.LANDSCAPE_LEFT
        : ScreenOrientation.OrientationLock.PORTRAIT
    );
  };

  useEffect(() => {
    ScreenOrientation.unlockAsync();
    return () => {
      ScreenOrientation.unlockAsync();
    };
  }, []);

  const commit = (i: number) => {
    setIdx(i);

    if (
      pagesLen.current > 0 &&
      i >= pagesLen.current - 1 &&
      !completedRef.current
    ) {
      completedRef.current = true;
      success();
    }

    if (saveT.current) clearTimeout(saveT.current);
    saveT.current = setTimeout(() => {
      db.saveProgress(chapterId, i, pagesLen.current).then(bump);
    }, 600);
  };

  const commitRef = useRef(commit);
  commitRef.current = commit;

  const viewCfg = useRef({ itemVisiblePercentThreshold: 60 }).current;
  const onPagedView = useRef(({ viewableItems }: any) => {
    const i = viewableItems[0]?.index;
    if (i != null) commitRef.current(i);
  }).current;

  const loadChapter = async () => {
    setReady(false);
    setLoadErr('');

    try {
      const m = await db.getChapter(chapterId);
      const p = await db.getPages(chapterId);
      const s = await db.siblingChapters(m.manga_id);
      const c = await db.getChapters(m.manga_id, true);
      const i = await db.getProgress(chapterId);

      setMeta(m);
      setSibs(s);
      setChs(c);
      setPages(p);
      setStart(i);
      setIdx(i);
      setMode(
        m.reader_mode ?? (st.readerMode === 'webtoon' ? 'webtoon' : 'standard')
      );
    } catch (e: any) {
      setLoadErr(e?.message ?? 'Could not load chapter');
      setPages([]);
    }

    setReady(true);
    completedRef.current = false;
  };

  useEffect(() => {
    loadChapter();
  }, [chapterId]);

  useEffect(() => {
    if (st.keepAwake) activateKeepAwakeAsync('reader');
    else deactivateKeepAwake('reader');
    return () => {
      deactivateKeepAwake('reader');
    };
  }, [st.keepAwake]);

  useEffect(() => {
    return () => {
      if (saveT.current) clearTimeout(saveT.current);
    };
  }, []);

  const pos = useMemo(
    () => sibs.findIndex((x) => x.id === chapterId),
    [sibs, chapterId]
  );

  const goChapter = (d: number) => {
    stopAuto();
    const t = sibs[pos + d];
    if (!t) {
      return toast(
        d > 0 ? 'You are on the latest chapter' : 'This is the first chapter'
      );
    }

    db.saveProgress(chapterId, idx, pagesLen.current).then(bump);
    jump(t.id);
  };

  const goChapterRef = useRef(goChapter);
  goChapterRef.current = goChapter;

  const pullPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) =>
        pullRef.current &&
        modeRef.current === 'webtoon' &&
        Math.abs(g.dx) > 36 &&
        Math.abs(g.dx) > Math.abs(g.dy) * 2.2,
      onPanResponderTerminationRequest: () => true,
      onPanResponderRelease: (_, g) => {
        if (g.dx > 75) goChapterRef.current(-1);
        else if (g.dx < -75) goChapterRef.current(1);
      },
    })
  ).current;

  const go = (i: number) => {
    const v = Math.max(0, Math.min(pagesLen.current - 1, i));
    commit(v);
    if (mode === 'webtoon') web.current?.go(v);
    else paged.current?.scrollToIndex({ index: v, animated: false });
  };

  const changeMode = (m: string) => {
    stopAuto();
    setMode(m);
    if (meta) db.setReaderMode(meta.manga_id, m);
    setTimeout(() => go(idx), 80);
  };

  const savePage = async () => {
    const p = pages[idx];
    if (!p) return;
    try {
      const perm = await MediaLibrary.requestPermissionsAsync();
      if (!perm.granted) return toast('Storage permission denied');

      let assetUri = p.uri;
      if (!p.uri.startsWith('file://')) {
        const dest = FSL.cacheDirectory + `makimono-${Date.now()}.jpg`;
        await FSL.downloadAsync(p.uri, dest); // 2-arg form your typings accept
        assetUri = dest;
      }
      await MediaLibrary.createAssetAsync(assetUri); // accepts file:// directly

      setOptOpen(false);
      success();
      toast('Page saved to gallery');
    } catch {
      error();
      toast('Could not save this page');
    }
  };

  if (!ready || !meta) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#000',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: P.text, fontSize: 16 }}>Loading…</Text>
      </View>
    );
  }

  if (pages.length === 0) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#000',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          gap: 14,
        }}
      >
        <Text style={{ color: P.text, fontSize: 16, textAlign: 'center' }}>
          {loadErr || 'No pages available for this chapter.'}
        </Text>
        <Text style={{ color: P.faint, fontSize: 12, textAlign: 'center' }}>
          If this is MangaDex, make sure your backend URL is set in More → Sync
          and the backend is running.
        </Text>
        <Pressable
          onPress={loadChapter}
          style={{
            paddingHorizontal: 22,
            height: 42,
            borderRadius: 16,
            backgroundColor: a,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: P.ink, fontWeight: '900' }}>Retry</Text>
        </Pressable>
        <Pressable onPress={back} style={{ padding: 8 }}>
          <Text style={{ color: P.faint }}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const pct = pages.length
    ? Math.round(((idx + 1) / pages.length) * 100)
    : 0;

  const pw = (width - 48 - 24) / 2;

  const pagedPage = ({ item }: { item: ReaderPage }) => (
    <Pressable
      onPress={() => setBars((b) => !b)}
      onLongPress={() => setOptOpen(true)}
      style={{ width, height }}
    >
      <Image
        source={{ uri: item.uri }}
        style={{ width, height }}
        contentFit="contain"
        cachePolicy="memory-disk"
      />
    </Pressable>
  );

  return (
    <View
      style={{ flex: 1, backgroundColor: '#000' }}
      {...(mode === 'webtoon' ? pullPan.panHandlers : {})}
    >
      <StatusBar hidden={!bars} />

      {mode === 'webtoon' && (
        <WebtoonReader
          ref={web}
          pages={pages}
          initialIndex={start}
          gap={st.gap}
          crop={st.cropBorders}
          onIndex={commit}
          onTap={() => {
            stopAuto();
            setBars((b) => !b);
          }}
          onLongPress={() => setOptOpen(true)}
        />
      )}

      {mode === 'vertical' && (
        <FlatList
          ref={paged}
          data={pages}
          pagingEnabled
          keyExtractor={(p) => p.id}
          initialScrollIndex={start > 0 ? start : undefined}
          getItemLayout={(_, i) => ({
            length: height,
            offset: height * i,
            index: i,
          })}
          showsVerticalScrollIndicator={false}
          onViewableItemsChanged={onPagedView}
          viewabilityConfig={viewCfg}
          renderItem={pagedPage}
        />
      )}

      {(mode === 'standard' || mode === 'rtl') && (
        <FlatList
          ref={paged}
          data={pages}
          horizontal
          pagingEnabled
          inverted={mode === 'rtl'}
          keyExtractor={(p) => p.id}
          initialScrollIndex={start > 0 ? start : undefined}
          getItemLayout={(_, i) => ({
            length: width,
            offset: width * i,
            index: i,
          })}
          showsHorizontalScrollIndicator={false}
          onViewableItemsChanged={onPagedView}
          viewabilityConfig={viewCfg}
          renderItem={pagedPage}
        />
      )}

      {blue && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: '#f5c86a', opacity: 0.16 },
          ]}
        />
      )}

      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: '#000', opacity: st.dim },
        ]}
      />

      {!bars && (
        <View
          pointerEvents="none"
          style={[
            s.statusRow,
            { paddingTop: (StatusBar.currentHeight ?? 24) + 4 },
          ]}
        >
          <Text style={s.statusT}>
            Ch. {pos + 1}/{sibs.length} · Pg. {idx + 1}/{pages.length} · {pct}%
          </Text>
          <Text style={s.statusT}>
            {batt != null ? `${Math.round(batt * 100)}% · ` : ''}
            {clock.toLocaleTimeString(undefined, {
              hour: 'numeric',
              minute: '2-digit',
            })}
          </Text>
        </View>
      )}

      {bars && (
        <>
          <View
            style={[
              s.top,
              { paddingTop: (StatusBar.currentHeight ?? 24) + 6 },
            ]}
          >
            <IconBtn name="chevron-back" tint={P.text} onPress={back} />
            <View style={{ flex: 1 }}>
              <Text style={s.tt} numberOfLines={1}>
                {meta.manga_title}
              </Text>
              <Text style={s.ts} numberOfLines={1}>
                {meta.title}
              </Text>
            </View>
          </View>

          <View style={[s.bottom, { paddingBottom: 12 + insets.bottom }]}>
            <View style={s.sliderRow}>
              <IconBtn
                name="play-skip-back-outline"
                size={18}
                onPress={() => goChapter(-1)}
              />
              <ReaderSlider idx={idx} total={pages.length} onChange={go} />
              <IconBtn
                name="play-skip-forward-outline"
                size={18}
                onPress={() => goChapter(1)}
              />
              <IconBtn name="grid" onPress={() => setChOpen(true)} />
              <IconBtn name="ellipsis-vertical" onPress={() => setOptOpen(true)} />
            </View>
          </View>
        </>
      )}

      <RSheet open={chOpen} onClose={() => setChOpen(false)}>
        <View style={s.sheetBar}>
          <View style={[s.pill, { backgroundColor: '#00000070' }]}>
            <Icon name="list" size={18} color={P.text} />
          </View>
          <View style={{ flex: 1 }} />
          <IconBtn
            name="swap-vertical"
            onPress={() => setChs([...chs].reverse())}
          />
        </View>

        <ScrollView style={{ maxHeight: height * 0.6 }}>
          {chs.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => {
                setChOpen(false);
                if (c.id !== chapterId) jump(c.id);
              }}
              style={s.chRow}
            >
              {c.id === chapterId ? (
                <Icon name="play" size={14} color={P.jade} />
              ) : (
                <View style={{ width: 14 }} />
              )}
              <View style={{ flex: 1 }}>
                <Text
                  style={[s.chT, c.read && { color: P.faint }]}
                  numberOfLines={1}
                >
                  {c.title}
                </Text>
                <Text style={s.chM}>
                  #{c.number} · {dayLabel(c.published_at)}
                </Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      </RSheet>

      <RSheet open={optOpen} onClose={() => setOptOpen(false)}>
        <ScrollView style={{ maxHeight: height * 0.72 }}>
          <ORow icon="save-outline" label="Save page" onPress={savePage} />

          <ORow
            icon="bookmark-outline"
            label="Add bookmark"
            onPress={async () => {
              await db.addBookmark(chapterId, idx);
              setOptOpen(false);
              bump();
              success();
              toast('Bookmark added');
            }}
          />

          <Text style={s.lab}>Read mode</Text>
          <ModeSeg mode={mode} onChange={changeMode} />
          <Text style={s.note}>
            The chosen configuration will be remembered for this manga
          </Text>

          <ORow
            icon="expand-outline"
            label="Enable pull gesture"
            hint="Swipe sideways to hop chapters"
            right={
              <Toggle
                value={pull}
                onChange={(v: boolean) => setPull(v)}
              />
            }
          />

          <ORow
            icon="phone-landscape-outline"
            label="Rotate screen"
            onPress={rotate}
          />

          <ORow
            icon="timer-outline"
            label="Automatic scroll"
            onPress={toggleAuto}
          />

          <ORow
            icon="color-filter-outline"
            label="Color correction"
            onPress={() => {
              setOptOpen(false);
              setCcOpen(true);
            }}
          />

          <ORow
            icon="options-outline"
            label="Gaps in webtoon mode"
            right={
              <Toggle
                value={st.gap > 0}
                onChange={(v: boolean) => setS('gap', v ? 12 : 0)}
              />
            }
          />

          <ORow
            icon="crop-outline"
            label="Crop white borders"
            right={
              <Toggle
                value={st.cropBorders}
                onChange={(v: boolean) => setS('cropBorders', v)}
              />
            }
          />

          <ORow
            icon="cafe-outline"
            label="Keep screen awake"
            right={
              <Toggle
                value={st.keepAwake}
                onChange={(v: boolean) => setS('keepAwake', v)}
              />
            }
          />
        </ScrollView>
      </RSheet>

      <RSheet open={ccOpen} onClose={() => setCcOpen(false)}>
        <View style={s.sheetBar}>
          <Text style={s.ccTitle}>Color correction</Text>
          <View style={{ flex: 1 }} />
          <Pressable
            style={[s.doneBtn, { backgroundColor: a }]}
            onPress={() => setCcOpen(false)}
          >
            <Text style={[s.doneT, { color: P.ink }]}>Done</Text>
          </Pressable>
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            marginBottom: 16,
          }}
        >
          <Image
            source={{ uri: pages[idx]?.uri }}
            style={{ width: pw, height: pw * 1.4, borderRadius: 10 }}
            contentFit="cover"
          />
          <Icon name="arrow-forward" size={18} color={P.dim} />
          <View
            style={{
              width: pw,
              height: pw * 1.4,
              borderRadius: 10,
              overflow: 'hidden',
            }}
          >
            <Image
              source={{ uri: pages[idx]?.uri }}
              style={{ width: pw, height: pw * 1.4 }}
              contentFit="cover"
            />
            {blue && (
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundColor: '#f5c86a', opacity: 0.16 },
                ]}
              />
            )}
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: '#000', opacity: st.dim },
              ]}
            />
          </View>
        </View>

        <ORow
          icon="sunny-outline"
          label="Yellowish background (blue filter)"
          right={
            <Toggle
              value={blue}
              onChange={(v: boolean) => setBlue(v)}
            />
          }
        />

        <View style={{ paddingVertical: 6 }}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
            }}
          >
            <Text style={s.lab}>Brightness</Text>
            <Text style={[s.lab, { color: a }]}>
              {Math.round((1 - st.dim) * 100)}%
            </Text>
          </View>
          <Slider
            value={1 - st.dim}
            min={0.2}
            max={1}
            onChange={(v: number) =>
              setS('dim', Math.round((1 - v) * 100) / 100)
            }
          />
        </View>

        <Text style={s.note}>
          Invert, grayscale and contrast arrive with the image pipeline
          (online-sources phase).
        </Text>

        <View style={{ alignItems: 'flex-end', marginTop: 12 }}>
          <Pressable
            style={s.resetBtn}
            onPress={() => {
              setBlue(false);
              setS('dim', 0);
            }}
          >
            <Text style={s.resetT}>Reset</Text>
          </Pressable>
        </View>
      </RSheet>
    </View>
  );
}

const s = StyleSheet.create({
  statusRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 6,
  },
  statusT: {
    color: '#ffffffd0',
    fontSize: 11,
    fontWeight: '800',
    textShadowColor: '#000000',
    textShadowRadius: 4,
    textShadowOffset: { width: 0, height: 1 },
  },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingBottom: 10,
    backgroundColor: '#000000e6',
    borderBottomWidth: 1,
    borderColor: P.hair,
  },
  tt: {
    color: P.text,
    fontSize: 15,
    fontWeight: '800',
  },
  ts: {
    color: P.faint,
    fontSize: 12,
    marginTop: 2,
  },
  bottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#000000f2',
    borderTopWidth: 1,
    borderColor: P.hair,
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  sliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sheet: {
    backgroundColor: P.overlay,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: 16,
    paddingBottom: 28,
    borderTopWidth: 1,
    borderColor: P.hair,
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: P.line,
    marginBottom: 12,
  },
  sheetBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  pill: {
    width: 44,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  oRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 13,
  },
  oRowT: {
    color: P.text,
    fontSize: 14.5,
    fontWeight: '600',
  },
  oRowH: {
    color: P.faint,
    fontSize: 11.5,
    marginTop: 2,
  },
  lab: {
    color: P.dim,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 8,
  },
  seg: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: P.line,
    borderRadius: 12,
    overflow: 'hidden',
  },
  segCell: {
    flex: 1,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segT: {
    fontSize: 11,
    fontWeight: '700',
  },
  note: {
    color: P.faint,
    fontSize: 12,
    marginTop: 10,
    lineHeight: 17,
  },
  chRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: P.hair,
  },
  chT: {
    color: P.text,
    fontSize: 14,
    fontWeight: '700',
  },
  chM: {
    color: P.faint,
    fontSize: 11.5,
    marginTop: 3,
  },
  ccTitle: {
    color: P.text,
    fontSize: 17,
    fontWeight: '800',
  },
  doneBtn: {
    paddingHorizontal: 20,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneT: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  resetBtn: {
    paddingHorizontal: 22,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: P.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetT: {
    color: P.text,
    fontSize: 13.5,
    fontWeight: '700',
  },
});