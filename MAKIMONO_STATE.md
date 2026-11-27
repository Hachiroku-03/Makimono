# Makimono (巻き物) — project state
Manga/manhwa reader, Kotatsu-inspired but local-first. Expo SDK 58 + RN 0.88 + TS.
Stack: expo-sqlite (schema v4), expo-image, flash-list v2, zustand, safe-area-context,
expo-navigation-bar, expo-screen-orientation, @expo/vector-icons (Ionicons).
Files: App.tsx (SafeAreaProvider > Root, tab nav + route stack), src/theme.ts (P palette,
8 named THEMES, lavender default), src/store.ts (settings), src/Ui.tsx (component kit,
file is capital-U Ui.tsx on purpose), src/db/{schema,index,repo}.ts, src/screens/
{Library,Activity,Browse,More,Details,Appearance,Pages}.tsx, src/reader/{ReaderScreen,
WebtoonReader}.tsx.
Done: library grid/list + scroll-preserving swap, full-screen search w/ recents, updates,
history (date-grouped tile grid + collapsing Continue FAB), browse (sources/suggestions/
search), details (peek bar + drag-up chapter sheet + multi-select download/delete),
reader (4 modes, per-manga memory, dotted slider, chapter sheet, status readout),
appearance (theme cards, AMOLED black, grid scale), downloads/bookmarks/sources pages.
Pending: touch gestures (this pass), color correction (needs Skia), capybara empty states,
Reanimated motion, app icon assets, CBZ import + real sources, sync backend, stats, APK.