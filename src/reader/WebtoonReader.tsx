import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { View, Pressable, useWindowDimensions } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { Image } from 'expo-image';

export type ReaderPage = { id: string; uri: string; width?: number | null; height?: number | null };
export type ReaderHandle = { go: (i: number) => void; scrollBy: (dy: number) => void };

type Props = {
  pages: ReaderPage[]; initialIndex?: number; gap?: number; crop?: boolean;
  onIndex: (i: number) => void; onTap: () => void; onLongPress?: () => void;
};

export const WebtoonReader = forwardRef<ReaderHandle, Props>(function WebtoonReader(
  { pages, initialIndex = 0, gap = 0, crop = false, onIndex, onTap, onLongPress }, ref) {
  const { width } = useWindowDimensions();
  const list = useRef<FlashListRef<ReaderPage>>(null);
  const offset = useRef(0);
  const [measured, setMeasured] = useState<Record<string, number>>({});
  const cur = useRef(initialIndex);

  useImperativeHandle(ref, () => ({
    go: (i: number) => list.current?.scrollToIndex({ index: Math.max(0, Math.min(pages.length - 1, i)), animated: false }),
    scrollBy: (dy: number) => {
      offset.current = Math.max(0, offset.current + dy);
      list.current?.scrollToOffset({ offset: offset.current, animated: false });
    },
  }), [pages.length]);

  const heightOf = useCallback((p: ReaderPage) => {
    if (measured[p.id]) return measured[p.id];
    if (p.width && p.height) return (width / p.width) * p.height * (crop ? 0.94 : 1);
    return width * 1.5;
  }, [measured, width, crop]);

  const onLoad = useCallback((id: string, w: number, h: number) => {
    const v = (width / w) * h;
    setMeasured((m) => (m[id] === v ? m : { ...m, [id]: v }));
  }, [width]);

  const viewCfg = useRef({ itemVisiblePercentThreshold: 40 }).current;
  const onView = useRef(({ viewableItems }: any) => {
    if (!viewableItems.length) return;
    const i = viewableItems[0].index ?? 0;
    if (i === cur.current) return;
    cur.current = i; onIndex(i);
    const up = pages.slice(i + 1, i + 4).map((p) => p.uri);
    if (up.length) Image.prefetch(up);
  }).current;

  useEffect(() => {
    if (initialIndex <= 0) return;
    const t = setTimeout(() => list.current?.scrollToIndex({ index: initialIndex, animated: false }), 180);
    return () => clearTimeout(t);
  }, [initialIndex]);

  // Tap zones live INSIDE each list item so the FlashList still wins drags:
  // scrolling works everywhere, tap toggles bars, long-press opens options.
  const render = useCallback(({ item }: { item: ReaderPage }) => (
    <Pressable onPress={onTap} onLongPress={onLongPress} style={{ marginBottom: gap, overflow: 'hidden' }}>
      <Image source={{ uri: item.uri }} style={{ width, height: heightOf(item) }}
        contentFit={crop ? 'cover' : 'contain'} cachePolicy="memory-disk" recyclingKey={item.id} transition={120}
        onLoad={(e) => onLoad(item.id, e.source.width, e.source.height)} />
    </Pressable>
  ), [width, gap, crop, heightOf, onLoad, onTap, onLongPress]);

  return (
    <FlashList ref={list} data={pages} renderItem={render} keyExtractor={(p) => p.id}
      drawDistance={width * 2.5} onViewableItemsChanged={onView} viewabilityConfig={viewCfg}
      scrollEventThrottle={16}
      onScroll={(e) => { offset.current = e.nativeEvent.contentOffset.y; }}
      showsVerticalScrollIndicator={false} style={{ backgroundColor: '#000' }} />
  );
});