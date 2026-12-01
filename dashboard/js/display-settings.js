// Display settings stored per browser and applied as data-theme, data-text, data-contrast, data-font and data-motion on <html>.

export const KEY = 'lease-lens-display';
const LEGACY_THEME_KEY = 'lease-lens-theme';
export const DEFAULTS = Object.freeze({ theme: 'system', text: '100', contrast: 'standard', font: 'brand', motion: 'system' });
const ALLOWED = {
  theme: ['system', 'light', 'dark'],
  text: ['100', '115', '130'],
  contrast: ['standard', 'high'],
  font: ['brand', 'legible'],
  motion: ['system', 'reduce'],
};
const LEGIBLE_FONT = 'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&display=swap';

// Only known values survive, so a hand-edited or outdated entry can never break the page.
export function clean(raw) {
  const s = { ...DEFAULTS };
  for (const k of Object.keys(ALLOWED)) if (raw && ALLOWED[k].includes(String(raw[k]))) s[k] = String(raw[k]);
  return s;
}

// The saved display settings, or the defaults.
export function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw) return clean(raw);
    const t = localStorage.getItem(LEGACY_THEME_KEY);   // the old light/dark toggle's choice carries over
    return clean({ theme: t });
  } catch { return { ...DEFAULTS }; }
}

// Save the display settings and drop the old theme-only key.
export function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); localStorage.removeItem(LEGACY_THEME_KEY); } catch { /* storage unavailable */ }
}

// Apply display settings to the page's root element.
export function apply(s, root = document.documentElement) {
  // Sets or removes one data attribute on <html>.
  const set = (name, v) => { if (v) root.dataset[name] = v; else delete root.dataset[name]; };
  set('theme', s.theme === 'system' ? null : s.theme);
  set('text', s.text === '100' ? null : s.text);
  set('contrast', s.contrast === 'high' ? 'high' : null);
  set('font', s.font === 'legible' ? 'legible' : null);
  set('motion', s.motion === 'reduce' ? 'reduce' : null);
  if (s.font === 'legible') loadLegibleFont();
}

// Load the legible typeface the first time it is chosen.
function loadLegibleFont() {
  if (document.getElementById('font-legible')) return;
  const l = document.createElement('link');
  l.id = 'font-legible'; l.rel = 'stylesheet'; l.href = LEGIBLE_FONT;
  document.head.append(l);
}

// True when the page is showing its dark theme.
export const isDark = (root = document.documentElement) =>
  (root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
