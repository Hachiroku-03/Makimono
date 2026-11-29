import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

const on = Platform.OS !== 'web';
const go = (p: Promise<any>) => { if (on) p.catch(() => {}); };

export const tapLight = () => go(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
export const tapMedium = () => go(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
export const tapHeavy = () => go(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
export const select = () => go(Haptics.selectionAsync());
export const success = () => go(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
export const warn = () => go(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
export const error = () => go(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));