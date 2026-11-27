export const P = {
  ink: '#07080c', surface: '#0f1119', raised: '#161923', overlay: '#1d2130',
  line: '#262b3a', hair: '#1b1f2b',
  text: '#f6efe2', dim: '#a4abbf', faint: '#69708a',
  red: '#ff4a2b',
  salmon: '#f2a0a0', jade: '#35d6a4', amber: '#ffb020', azure: '#43c6f5',
  magenta: '#ff3d7f', cream: '#f6efe2',
};

export const SP = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const RAD = { sm: 8, md: 12, lg: 16, xl: 26, pill: 999 };
export const TYPE = {
  h1: { fontSize: 24, fontWeight: '800' as const, letterSpacing: -0.5, color: P.text },
  h2: { fontSize: 18, fontWeight: '800' as const, color: P.text },
  section: { fontSize: 11, fontWeight: '800' as const, letterSpacing: 1.2, color: P.faint, textTransform: 'uppercase' as const },
  body: { fontSize: 13.5, fontWeight: '600' as const, color: P.text },
  hint: { fontSize: 11.5, color: P.faint },
};

export type Theme = { id: string; name: string; accent: string; deep: string; bg: string };

export const THEMES: Theme[] = [
  { id: 'makimono', name: 'Makimono', accent: '#b49df9', deep: '#443672', bg: '#221f2e' },
  { id: 'wisteria', name: 'Wisteria', accent: '#9d6bff', deep: '#3c2a66', bg: '#201c2b' },
  { id: 'sakura', name: 'Sakura', accent: '#ff9db8', deep: '#66303f', bg: '#2b2026' },
  { id: 'bamboo', name: 'Bamboo', accent: '#8fd694', deep: '#2f5238', bg: '#1e271f' },
  { id: 'lantern', name: 'Lantern', accent: '#ffc25e', deep: '#66481d', bg: '#292217' },
  { id: 'indigo', name: 'Indigo', accent: '#7fb4ff', deep: '#2a4468', bg: '#1b212c' },
  { id: 'crimson', name: 'Crimson', accent: '#ff5c49', deep: '#66241c', bg: '#291a17' },
  { id: 'frost', name: 'Frost', accent: '#e8ecf4', deep: '#4a4f5a', bg: '#23262c' },
];

export const themeById = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[0];
export const themeAccent = (id: string) => themeById(id).accent;
export const themeDeep = (id: string) => themeById(id).deep;
export const bgFor = (black: boolean) => (black ? '#000000' : P.ink);

export const CATEGORIES = ['Reading', 'Plan to read', 'On hold', 'Completed'];