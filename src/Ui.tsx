import React, { useState, useRef, useEffect } from 'react';
import { View, Text, Pressable, StyleSheet, Modal, StatusBar, Switch, ActivityIndicator, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { P, RAD, themeAccent, themeDeep, bgFor } from './theme';
import { useApp } from './store';

export const useAccent = () => themeAccent(useApp((s) => s.settings.theme));
export const useDeep = () => themeDeep(useApp((s) => s.settings.theme));
export const useBg = () => bgFor(useApp((s) => s.settings.black));
export const top = () => (StatusBar.currentHeight ?? 24);

export function Icon({ name, size = 20, color }: { name: string; size?: number; color?: string }) {
  return <Ionicons name={name as any} size={size} color={color ?? P.dim} />;
}

export function Capybara({ size = 34, mood = 'happy' }: { size?: number; mood?: 'happy' | 'sleep' | 'peek' | 'read' }) {
  const a = useAccent();
  const line = a;                       // stroke follows the theme accent; swap to P.cream for fixed white-on-black
  const s = size;
  const bw = Math.max(1.5, s * 0.05);   // stroke weight scales with size
  const out = (style: any) => [{ position: 'absolute', borderColor: line, borderWidth: bw, backgroundColor: 'transparent' }, style];
  const bar = (style: any) => [{ position: 'absolute', backgroundColor: line }, style];
  const dot = (x: number, y: number, d: number) => (
    <View style={{ position: 'absolute', left: x, top: y, width: d, height: d, borderRadius: d / 2, backgroundColor: line }} />
  );

  const peekH = s * 0.66;
  const H = mood === 'peek' ? peekH : s;

  return (
    <View style={{ width: s, height: H, overflow: mood === 'peek' ? 'hidden' : 'visible' }}>
      {/* ears */}
      <View style={out({ top: s * 0.06, left: s * 0.20, width: s * 0.18, height: s * 0.18, borderRadius: s * 0.09 })} />
      <View style={out({ top: s * 0.06, right: s * 0.20, width: s * 0.18, height: s * 0.18, borderRadius: s * 0.09 })} />

      {/* head / body outline */}
      <View style={out({ top: s * 0.14, left: s * 0.09, width: s * 0.82, height: s * 0.70, borderRadius: s * 0.32 })} />

      {/* eyes */}
      {mood === 'sleep' ? (
        <>
          <View style={bar({ top: s * 0.36, left: s * 0.27, width: s * 0.13, height: bw, borderRadius: bw })} />
          <View style={bar({ top: s * 0.36, right: s * 0.27, width: s * 0.13, height: bw, borderRadius: bw })} />
          <Text style={{ position: 'absolute', top: 0, right: 0, color: line, fontSize: s * 0.18, fontWeight: '800' }}>z z</Text>
        </>
      ) : (
        <>
          <View style={out({ top: s * 0.30, left: s * 0.27, width: s * 0.14, height: s * 0.14, borderRadius: s * 0.07, alignItems: 'center', justifyContent: 'center' })}>
            <View style={{ width: s * 0.05, height: s * 0.05, borderRadius: s * 0.025, backgroundColor: line }} />
          </View>
          <View style={out({ top: s * 0.30, right: s * 0.27, width: s * 0.14, height: s * 0.14, borderRadius: s * 0.07, alignItems: 'center', justifyContent: 'center' })}>
            <View style={{ width: s * 0.05, height: s * 0.05, borderRadius: s * 0.025, backgroundColor: line }} />
          </View>
        </>
      )}

      {/* cheek ticks */}
      {mood !== 'peek' && (
        <>
          <View style={bar({ top: s * 0.45, left: s * 0.72, width: bw, height: s * 0.09, transform: [{ rotate: '25deg' }] })} />
          <View style={bar({ top: s * 0.48, left: s * 0.76, width: bw, height: s * 0.09, transform: [{ rotate: '25deg' }] })} />
        </>
      )}

      {/* snout */}
      <View style={out({ top: s * 0.52, left: s * 0.29, width: s * 0.42, height: s * 0.22, borderRadius: s * 0.10 })} />
      {dot(s * 0.40, s * 0.57, s * 0.05)}
      {dot(s * 0.55, s * 0.57, s * 0.05)}
      <View style={bar({ top: s * 0.66, left: s * 0.43, width: s * 0.14, height: bw, borderRadius: bw })} />

      {/* feet */}
      {mood !== 'read' && mood !== 'peek' && (
        <>
          <View style={bar({ top: s * 0.84, left: s * 0.30, width: bw, height: s * 0.10 })} />
          <View style={bar({ top: s * 0.84, left: s * 0.49, width: bw, height: s * 0.10 })} />
          <View style={bar({ top: s * 0.84, left: s * 0.68, width: bw, height: s * 0.10 })} />
        </>
      )}

      {/* book (read mood) */}
      {mood === 'read' && (
        <>
          <View style={out({ top: s * 0.74, left: s * 0.24, width: s * 0.52, height: s * 0.20, borderRadius: s * 0.04 })} />
          <View style={bar({ top: s * 0.74, left: s * 0.49, width: bw, height: s * 0.20 })} />
          <View style={bar({ top: s * 0.80, left: s * 0.29, width: s * 0.16, height: bw })} />
          <View style={bar({ top: s * 0.80, left: s * 0.55, width: s * 0.16, height: bw })} />
        </>
      )}

      {/* ledge (peek mood) */}
      {mood === 'peek' && <View style={bar({ bottom: 0, left: 0, width: s, height: bw })} />}
    </View>
  );
}

export function Screen({ children, style }: any) {
  const bg = useBg();
  return <View style={[{ flex: 1, backgroundColor: bg, paddingTop: top() }, style]}>{children}</View>;
}

export function Header({ title, sub, right, left }: any) {
  return (
    <View style={s.header}>
      {left}
      <View style={{ flex: 1 }}>
        <Text style={s.h1}>{title}</Text>
        {!!sub && <Text style={s.sub}>{sub}</Text>}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{right}</View>
    </View>
  );
}

export function IconBtn({ name, onPress, tint, active, size = 20 }: any) {
  const a = useAccent();
  return (
    <Pressable onPress={onPress} hitSlop={8}
      style={({ pressed }) => [s.iconBtn, { backgroundColor: active ? a + '22' : pressed ? P.raised : 'transparent', borderColor: active ? a + '55' : 'transparent' }]}>
      <Icon name={name} size={size} color={tint ?? (active ? a : P.dim)} />
    </Pressable>
  );
}

export function Chip({ label, active, onPress, count }: any) {
  const a = useAccent();
  return (
    <Pressable onPress={onPress}
      style={[s.chip, { backgroundColor: active ? a : P.raised, borderColor: active ? a : P.line }]}>
      <Text style={[s.chipT, { color: active ? P.ink : P.dim }]}>{label}</Text>
      {count !== undefined && <Text style={[s.chipC, { color: active ? P.ink + 'cc' : P.faint }]}>{count}</Text>}
    </Pressable>
  );
}

export function CapyEmpty({ title, hint, size = 88 }: { title: string; hint?: string; icon?: string; size?: number }) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 52, paddingHorizontal: 32, gap: 14 }}>
      <Capybara size={size} />
      <Text style={{ color: P.text, fontSize: 16, fontWeight: '800', textAlign: 'center' }}>{title}</Text>
      {!!hint && <Text style={{ color: P.faint, fontSize: 13, textAlign: 'center', lineHeight: 19 }}>{hint}</Text>}
    </View>
  );
}

const hueOf = (str: string) => {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
  return h;
};

const hexToHue = (hex: string) => {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  if (!d) return 260;
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = Math.round(h * 60);
  return h < 0 ? h + 360 : h;
};

export function Cover({ uri, w, h, badge, pct, radius = 12, label }: any) {
  const a = useAccent();
  const deep = useDeep();
  const hue = (hexToHue(a) + ((hueOf(label ?? 'makimono') % 56) - 28) + 360) % 360;
  const showLabel = !!label && w >= 110;
  const ringS = Math.round(Math.max(24, Math.min(34, w * 0.34)));
  const badgeH = Math.round(Math.max(16, Math.min(20, w * 0.24)));
  return (
    <View style={{ width: w, height: h }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: w, height: h, borderRadius: radius, backgroundColor: P.raised }} contentFit="cover" cachePolicy="memory-disk" transition={180} />
      ) : (
        <View style={{ width: w, height: h, borderRadius: radius, overflow: 'hidden', backgroundColor: `hsl(${hue}, 32%, 12%)` }}>
          <View style={{ position: 'absolute', top: -h * 0.16, right: -w * 0.22, width: w * 0.95, height: w * 0.95, borderRadius: w * 0.5, backgroundColor: `hsl(${hue}, 44%, 21%)` }} />
          <View style={{ position: 'absolute', bottom: -h * 0.1, left: -w * 0.18, width: w * 0.7, height: w * 0.7, borderRadius: w * 0.35, backgroundColor: `hsl(${(hue + 40) % 360}, 40%, 17%)` }} />
          <View style={{ position: 'absolute', top: h * 0.06, left: w * 0.07 }}>
            <Text style={{ color: `hsl(${hue}, 62%, 76%)`, fontSize: Math.max(9, w * 0.13), fontWeight: '700' }}>巻き物</Text>
          </View>
          {showLabel && (
            <View style={{ position: 'absolute', left: w * 0.08, right: w * 0.32, bottom: h * 0.05 }}>
              <Text style={{ color: P.text, fontSize: Math.max(11, w * 0.105), fontWeight: '800', lineHeight: Math.max(14, w * 0.14) }} numberOfLines={2}>{label}</Text>
            </View>
          )}
        </View>
      )}
      <View pointerEvents="none" style={{ position: 'absolute', inset: 0, borderRadius: radius, borderWidth: 1, borderColor: '#ffffff14' }} />
      {!!badge && (
        <View style={[s.badge, { backgroundColor: P.salmon, height: badgeH, minWidth: badgeH + 4, borderRadius: badgeH / 2 }]}>
          <Text style={[s.badgeT, { fontSize: badgeH * 0.55 }]}>{badge}</Text>
        </View>
      )}
      {pct != null && pct > 0 && (
        <View style={[s.ring, { backgroundColor: a, borderColor: deep, width: ringS, height: ringS, borderRadius: ringS / 2, borderWidth: Math.max(2, ringS * 0.09) }]}>
          <Text style={[s.ringT, { fontSize: ringS * 0.3 }]}>{pct}%</Text>
        </View>
      )}
    </View>
  );
}

export function Segmented({ options, value, onChange }: { options: { id: string; label: string }[]; value: string; onChange: (v: any) => void }) {
  const a = useAccent();
  return (
    <View style={s.seg}>
      {options.map((o) => (
        <Pressable key={o.id} onPress={() => onChange(o.id)}
          style={[s.segItem, value === o.id && { backgroundColor: a }]}>
          <Text style={[s.segT, { color: value === o.id ? P.ink : P.dim }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Slider({ value, min = 0, max = 1, onChange }: any) {
  const a = useAccent();
  const [w, setW] = useState(0);
  const pct = Math.min(1, Math.max(0, (value - min) / (max - min || 1)));
  const move = (x: number) => onChange(min + Math.min(1, Math.max(0, x / (w || 1))) * (max - min));
  return (
    <View style={{ height: 34, justifyContent: 'center' }}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => move(e.nativeEvent.locationX)}
      onResponderMove={(e) => move(e.nativeEvent.locationX)}>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: P.line }}>
        <View style={{ width: `${pct * 100}%`, height: 6, borderRadius: 3, backgroundColor: a }} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: `${pct * 100}%`, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: P.cream, borderWidth: 3, borderColor: a }} />
    </View>
  );
}

export function Toggle({ value, onChange }: any) {
  const a = useAccent();
  const deep = useDeep();
  return <Switch value={value} onValueChange={onChange} trackColor={{ false: P.line, true: a }} thumbColor={value ? deep : P.faint} />;
}

export function Row({ label, hint, right, onPress, icon }: any) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: P.raised }]}>
      {!!icon && <Icon name={icon} size={18} color={P.faint} />}
      <View style={{ flex: 1 }}>
        <Text style={s.rowL}>{label}</Text>
        {!!hint && <Text style={s.rowH}>{hint}</Text>}
      </View>
      {right}
    </Pressable>
  );
}

export function Section({ title, children }: any) {
  return (
    <View style={{ marginBottom: 22 }}>
      <Text style={s.section}>{title}</Text>
      <View style={s.card}>{children}</View>
    </View>
  );
}

export function Sheet({ open, onClose, title, children }: any) {
  return (
        <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}
      statusBarTranslucent navigationBarTranslucent>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: '#04050899' }} />
      <View style={s.sheet}>
        <View style={s.grab} />
        <Text style={s.sheetT}>{title}</Text>
        {children}
      </View>
    </Modal>
  );
}

export function Empty({ icon, title, hint }: any) {
  const mood = String(icon ?? '').includes('time') ? 'sleep'
    : String(icon ?? '').includes('bookmark') || String(icon ?? '').includes('cloud') ? 'read'
      : String(icon ?? '').includes('search') ? 'peek' : 'happy';
  return (
    <View style={s.empty}>
      <Capybara size={84} mood={mood as any} />
      <Text style={s.emptyT}>{title}</Text>
      <Text style={s.emptyH}>{hint}</Text>
    </View>
  );
}

export function Button({ label, onPress, kind = 'solid', icon, flex }: any) {
  const a = useAccent();
  const solid = kind === 'solid';
  return (
    <Pressable onPress={onPress}
      style={({ pressed }) => [s.btn, { flex: flex ? 1 : undefined, backgroundColor: solid ? a : 'transparent', borderColor: solid ? a : P.line, opacity: pressed ? 0.75 : 1 }]}>
      {!!icon && <Icon name={icon} size={16} color={solid ? P.ink : P.dim} />}
      <Text style={[s.btnT, { color: solid ? P.ink : P.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Fab({ label, icon, onPress, collapsed, bottom }: any) {
  const a = useAccent();
  return (
    <Pressable onPress={onPress}
      style={[s.fab, { backgroundColor: a, bottom: bottom ?? 96 }, collapsed && { width: 52, paddingHorizontal: 0, borderRadius: 16, justifyContent: 'center' }]}>
      <Icon name={icon} size={collapsed ? 21 : 18} color={P.ink} />
      {!collapsed && <Text style={s.fabT}>{label}</Text>}
    </Pressable>
  );
}

export function Snack() {
  const snack = useApp((s) => s.snack);
  const dismiss = useApp((s) => s.dismiss);
  const a = useAccent();
  const y = useRef(new Animated.Value(-40)).current;
  useEffect(() => {
    if (snack) { y.setValue(-40); Animated.spring(y, { toValue: 0, useNativeDriver: true, friction: 8, tension: 90 }).start(); }
  }, [snack, y]);
  if (!snack) return null;
  return (
    <Animated.View style={[s.snack, { borderColor: a + '44', transform: [{ translateY: y }] }]}>
      <Text style={s.snackT} numberOfLines={2}>{snack.msg}</Text>
      {snack.undo && (
        <Pressable onPress={() => { snack.undo!(); dismiss(); }} hitSlop={8}>
          <Text style={[s.snackU, { color: a }]}>UNDO</Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

export function Loading() {
  const a = useAccent();
  const bg = useBg();
  return (
    <View style={{ flex: 1, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
      <Capybara size={64} /><ActivityIndicator color={a} />
    </View>
  );
}

export const dayLabel = (t: number) => {
  const d = new Date(t); const now = new Date();
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};
export const timeLabel = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  h1: { color: P.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  sub: { color: P.faint, fontSize: 12, marginTop: 2 },
  iconBtn: { width: 38, height: 38, borderRadius: RAD.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, height: 32, borderRadius: RAD.pill, borderWidth: 1 },
  chipT: { fontSize: 13, fontWeight: '700' },
  chipC: { fontSize: 11, fontWeight: '700' },
  badge: { position: 'absolute', top: 6, right: 6, minWidth: 22, height: 20, paddingHorizontal: 6, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  badgeT: { color: '#3d1414', fontSize: 11, fontWeight: '900' },
  ring: { position: 'absolute', bottom: 6, right: 6, minWidth: 34, height: 34, borderRadius: 17, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  ringT: { color: P.ink, fontSize: 10, fontWeight: '900' },
  seg: { flexDirection: 'row', backgroundColor: P.raised, borderRadius: RAD.md, padding: 3, borderWidth: 1, borderColor: P.line },
  segItem: { flex: 1, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segT: { fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13 },
  rowL: { color: P.text, fontSize: 14, fontWeight: '600' },
  rowH: { color: P.faint, fontSize: 11.5, marginTop: 3 },
  section: { color: P.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 8, paddingHorizontal: 4 },
  card: { backgroundColor: P.surface, borderRadius: RAD.lg, borderWidth: 1, borderColor: P.hair, overflow: 'hidden' },
  sheet: { backgroundColor: P.surface, borderTopLeftRadius: RAD.xl, borderTopRightRadius: RAD.xl, padding: 20, paddingBottom: 34, borderTopWidth: 1, borderColor: P.line },
  grab: { alignSelf: 'center', width: 42, height: 4, borderRadius: 2, backgroundColor: P.line, marginBottom: 16 },
  sheetT: { color: P.text, fontSize: 18, fontWeight: '800', marginBottom: 14 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 70, gap: 8, paddingHorizontal: 40 },
  emptyT: { color: P.dim, fontSize: 16, fontWeight: '700', marginTop: 6 },
  emptyH: { color: P.faint, fontSize: 12.5, textAlign: 'center', lineHeight: 19 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, height: 44, paddingHorizontal: 18, borderRadius: 13, borderWidth: 1 },
  btnT: { fontSize: 14, fontWeight: '800' },
  fab: { position: 'absolute', right: 16, flexDirection: 'row', alignItems: 'center', gap: 8, height: 52, paddingHorizontal: 18, borderRadius: 16, elevation: 5, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  fabT: { color: P.ink, fontSize: 14, fontWeight: '900' },
  snack: { position: 'absolute', left: 14, right: 14, top: top() + 10, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: P.overlay, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 14, elevation: 14, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  snackT: { flex: 1, color: P.text, fontSize: 13 },
  snackU: { fontSize: 12.5, fontWeight: '900', letterSpacing: 0.6 },
});