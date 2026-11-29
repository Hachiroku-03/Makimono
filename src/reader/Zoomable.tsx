import React, { useCallback, useEffect, useState } from 'react';
import { View, Modal } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, runOnJS, clamp } from 'react-native-reanimated';

function useZoomGestures(width: number, height: number, zoomed: boolean, setZoom: (z: boolean) => void, onTap: () => void, onLongPress?: () => void) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTy = useSharedValue(0);
  const baseScale = useSharedValue(1);
  const baseTx = useSharedValue(0);
  const baseTy = useSharedValue(0);

  const zoomIn = () => {
    'worklet';
    scale.value = withSpring(2.5); savedScale.value = 2.5;
    tx.value = withSpring(0); savedTx.value = 0;
    ty.value = withSpring(0); savedTy.value = 0;
    runOnJS(setZoom)(true);
  };
  const zoomOut = () => {
    'worklet';
    scale.value = withSpring(1); savedScale.value = 1;
    tx.value = withSpring(0); ty.value = withSpring(0);
    savedTx.value = 0; savedTy.value = 0;
    runOnJS(setZoom)(false);
  };

  const pinch = Gesture.Pinch()
    .onBegin(() => {
      baseScale.value = savedScale.value;
      baseTx.value = savedTx.value;
      baseTy.value = savedTy.value;
    })
    .onUpdate((e) => {
      'worklet';
      const ns = clamp(baseScale.value * e.scale, 1, 5);
      scale.value = ns;
      const ratio = ns / baseScale.value;
      const fx = e.focalX - width / 2;
      const fy = e.focalY - height / 2;
      const mx = ((ns - 1) * width) / 2;
      const my = ((ns - 1) * height) / 2;
      tx.value = clamp(fx - (fx - baseTx.value) * ratio, -mx, mx);
      ty.value = clamp(fy - (fy - baseTy.value) * ratio, -my, my);
    })
    .onEnd(() => {
      'worklet';
      savedScale.value = scale.value;
      savedTx.value = tx.value;
      savedTy.value = ty.value;
      if (scale.value <= 1.05) zoomOut();
      else runOnJS(setZoom)(true);
    });

  const pan = Gesture.Pan()
    .enabled(zoomed)
    .onUpdate((e) => {
      'worklet';
      if (savedScale.value <= 1) return;
      const mx = ((savedScale.value - 1) * width) / 2;
      const my = ((savedScale.value - 1) * height) / 2;
      tx.value = clamp(savedTx.value + e.translationX, -mx, mx);
      ty.value = clamp(savedTy.value + e.translationY, -my, my);
    })
    .onEnd(() => {
      'worklet';
      savedTx.value = tx.value;
      savedTy.value = ty.value;
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2).maxDuration(250).maxDistance(12)
    .onEnd(() => {
      'worklet';
      if (savedScale.value > 1) zoomOut(); else zoomIn();
    });

  const singleTap = Gesture.Tap()
    .numberOfTaps(1).maxDuration(250).maxDistance(12)
    .onEnd(() => {
      'worklet';
      runOnJS(onTap)();
    });

  const longPress = Gesture.LongPress()
    .minDuration(500).maxDistance(12)
    .onStart(() => {
      'worklet';
      if (onLongPress) runOnJS(onLongPress)();
    });

  const composed = Gesture.Simultaneous(
    pinch,
    pan,
    longPress,
    Gesture.Exclusive(doubleTap, singleTap),
  );

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  return { composed, style };
}

export function PageZoom({ width, height, onTap, onLongPress, onZoomChange, children }: any) {
  const [zoomed, setZoomed] = useState(false);
  const setZoom = useCallback((z: boolean) => { setZoomed(z); onZoomChange?.(z); }, [onZoomChange]);
  useEffect(() => () => { onZoomChange?.(false); }, []);
  const { composed, style } = useZoomGestures(width, height, zoomed, setZoom, onTap, onLongPress);

  return (
    <GestureDetector gesture={composed}>
      <View style={{ width, height, overflow: 'hidden' }}>
        <Animated.View style={[{ width, height }, style]}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

export function ZoomViewer({ onClose }: any) {
  return <Modal visible={false} transparent onRequestClose={onClose}><View /></Modal>;
}