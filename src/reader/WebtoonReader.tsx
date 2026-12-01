import React, {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Pressable, View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { Image } from 'expo-image';

export type ReaderPage = {
  id: string;
  uri: string;
  width?: number | null;
  height?: number | null;
};

export type ReaderHandle = {
  go: (i: number) => void;
  scrollBy: (dy: number) => void;
};

type Props = {
  pages: ReaderPage[];
  initialIndex?: number;
  gap?: number;
  crop?: boolean;
  onIndex: (i: number) => void;
  onTap: () => void;
  onLongPress?: () => void;
};

const estimateHeight = (width: number, p: ReaderPage, crop: boolean) => {
  if (p.width && p.height) return (width / p.width) * p.height * (crop ? 0.94 : 1);
  return width * 1.45;
};

const PageItem = memo(function PageItem({
  page,
  width,
  gap,
  crop,
  heights,
  onTap,
  onLongPress,
}: {
  page: ReaderPage;
  width: number;
  gap: number;
  crop: boolean;
  heights: Map<string, number>;
  onTap: () => void;
  onLongPress: () => void;
}) {
  const [h, setH] = useState(() => heights.get(page.id) ?? estimateHeight(width, page, crop));
  const settled = useRef(false);
  const [prog, setProg] = useState<number | null>(null);   // 0..1 when known, else null = indeterminate
  const [err, setErr] = useState(false);
  const [tryKey, setTryKey] = useState(0);
  const isNet = page.uri.startsWith('http');

  useEffect(() => {
    const known = heights.get(page.id);
    settled.current = !!known;
    setH(known ?? estimateHeight(width, page, crop));
  }, [page.id, page.width, page.height, width, crop, heights]);

  const onLoad = useCallback(
    (e: any) => {
      setErr(false); setProg(null);
      if (settled.current) return;
      const iw = e?.source?.width, ih = e?.source?.height;
      if (!iw || !ih) return;
      const nh = (width / iw) * ih * (crop ? 0.94 : 1);
      const old = heights.get(page.id);
      if (!old || Math.abs(old - nh) > 2) {
        heights.set(page.id, nh);
        setH(nh);
        settled.current = true;
      }
    },
    [width, crop, heights, page.id]
  );

  const onProgress = useCallback((e: any) => {
    const { loaded, total } = e?.nativeEvent ?? e ?? {};
    if (total > 0) setProg(Math.min(1, loaded / total));
  }, []);

  return (
    <Pressable onPress={onTap} onLongPress={onLongPress} style={{ marginBottom: gap }}>
      <View style={{ width, height: h }}>
        {!err && (
          <Image
            key={tryKey}
            source={{ uri: page.uri }}
            style={StyleSheet.absoluteFill}
            contentFit={crop ? 'cover' : 'contain'}
            cachePolicy="memory-disk"
            recyclingKey={page.id}
            transition={0}
            onLoad={onLoad}
            onProgress={isNet ? onProgress : undefined}
            onError={() => setErr(true)}
          />
        )}
        {!err && isNet && prog === null && !settled.current && <View pointerEvents="none" style={ov.pulse} />}
        {!err && isNet && prog !== null && prog < 1 && (
          <View pointerEvents="none" style={ov.center}>
            <Text style={ov.pct}>{Math.round(prog * 100)}%</Text>
            <View style={ov.track}><View style={[ov.fill, { width: `${Math.round(prog * 100)}%` }]} /></View>
          </View>
        )}
        {err && (
          <Pressable onPress={() => { setErr(false); setProg(null); setTryKey((k) => k + 1); }} style={ov.center}>
            <Text style={ov.errT}>Couldn’t load this page</Text>
            <Text style={ov.errH}>Check your connection / Sync URL, then tap to retry</Text>
          </Pressable>
        )}
      </View>
    </Pressable>
  );
});

export const WebtoonReader = forwardRef<ReaderHandle, Props>(
  function WebtoonReader(
    { pages, initialIndex = 0, gap = 0, crop = false, onIndex, onTap, onLongPress },
    ref
  ) {
    const { width } = useWindowDimensions();
    const list = useRef<FlashListRef<ReaderPage>>(null);
    const offset = useRef(0);
    const heights = useRef(new Map<string, number>()).current;
    const cur = useRef(initialIndex);

    const pagesRef = useRef(pages);
    pagesRef.current = pages;
    const onTapRef = useRef(onTap);
    onTapRef.current = onTap;
    const onLongPressRef = useRef(onLongPress);
    onLongPressRef.current = onLongPress;
    const handleTap = useCallback(() => onTapRef.current(), []);
    const handleLongPress = useCallback(() => onLongPressRef.current?.(), []);

    useImperativeHandle(
      ref,
      () => ({
        go: (i: number) => {
          const v = Math.max(0, Math.min(pages.length - 1, i));
          list.current?.scrollToIndex({ index: v, animated: false });
        },
        scrollBy: (dy: number) => {
          offset.current = Math.max(0, offset.current + dy);
          list.current?.scrollToOffset({ offset: offset.current, animated: false });
        },
      }),
      [pages.length]
    );

    useEffect(() => {
      cur.current = initialIndex;
    }, [initialIndex, pages]);

    useEffect(() => {
      if (initialIndex <= 0) return;
      const t = setTimeout(() => {
        list.current?.scrollToIndex({ index: initialIndex, animated: false });
      }, 120);
      return () => clearTimeout(t);
    }, [initialIndex]);

    const viewCfg = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

    const onView = useRef(({ viewableItems }: any) => {
      if (!viewableItems?.length) return;
      const i = viewableItems[0]?.index ?? 0;
      if (i === cur.current) return;
      cur.current = i;
      onIndex(i);
      const next = pagesRef.current
        .slice(i + 1, i + 3)
        .map((p) => p.uri)
        .filter(Boolean);
      if (next.length) Image.prefetch(next);
    }).current;

    const renderItem = useCallback(
      ({ item }: { item: ReaderPage }) => (
        <PageItem
          page={item}
          width={width}
          gap={gap}
          crop={crop}
          heights={heights}
          onTap={handleTap}
          onLongPress={handleLongPress}
        />
      ),
      [width, gap, crop, heights, handleTap, handleLongPress]
    );

    return (
      <FlashList
        ref={list}
        data={pages}
        renderItem={renderItem}
        keyExtractor={(p) => p.id}
        drawDistance={width * 1.3}
        onViewableItemsChanged={onView}
        viewabilityConfig={viewCfg}
        scrollEventThrottle={32}
        onScroll={(e) => {
          offset.current = e.nativeEvent.contentOffset.y;
        }}
        showsVerticalScrollIndicator={false}
        style={{ backgroundColor: '#000' }}
      />
    );
  }
);

const ov = StyleSheet.create({
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#00000055' },
  pulse: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#ffffff08' },
  pct: { color: '#fff', fontSize: 13, fontWeight: '800' },
  track: { width: 120, height: 4, borderRadius: 2, backgroundColor: '#ffffff22', overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: '#b49df9' },
  errT: { color: '#fff', fontSize: 13, fontWeight: '800' },
  errH: { color: '#ffffffaa', fontSize: 11, textAlign: 'center', paddingHorizontal: 24 },
});