import * as Display from '../display-settings.js';
import { reducedMotion } from '../motion.js';

const $ = (id) => document.getElementById(id);

// Display settings (theme, text size, contrast, typeface, motion): a small panel under the header's Display
// button. Every change applies at once and is saved per browser (display-settings.js). A theme change keeps
// the circular reveal from the button (View Transitions), or a short colour cross-fade where that isn't
// supported; a second change mid-reveal skips the running one to its end, so rapid changes never queue.
export function setupDisplayPanel({ onRestyle }) {
  const btn = $('display-btn'), panel = $('display-panel'), form = $('display-form');
  const root = document.documentElement;
  let settings = Display.read();
  Display.apply(settings);

  const syncForm = () => {
    for (const [k, v] of Object.entries(settings)) { const r = form.querySelector(`input[name="${k}"][value="${v}"]`); if (r) r.checked = true; }
  };
  syncForm();

  // Charts, the map and the homepage drawing read colours and sizes when they draw, so they redraw after a change.
  const restyle = (layout) => {
    document.dispatchEvent(new CustomEvent('themechange'));
    if (layout) window.dispatchEvent(new Event('resize'));   // text size and typeface change the space labels need
    onRestyle();
  };
  const commit = (next) => {
    const layout = next.text !== settings.text || next.font !== settings.font;
    settings = next;
    Display.save(settings);
    Display.apply(settings);
    syncForm();
    restyle(layout);
  };

  let themeVT = null, fadeTimer = 0;
  const change = (next) => {
    const themeChanges = Display.isDark() !== (next.theme === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : next.theme === 'dark');
    if (!themeChanges || reducedMotion() || next.motion === 'reduce') { commit(next); return; }
    if (!document.startViewTransition) {
      clearTimeout(fadeTimer);
      root.classList.add('theme-fade');
      commit(next);
      fadeTimer = setTimeout(() => root.classList.remove('theme-fade'), 500);
      return;
    }
    themeVT?.skipTransition();
    const b = btn.getBoundingClientRect();
    const x = b.left + b.width / 2, y = b.top + b.height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add('theme-vt');
    const vt = document.startViewTransition(() => commit(next));
    themeVT = vt;
    vt.ready.then(() => {
      root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 450, easing: 'cubic-bezier(0.45, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(() => {});
    vt.finished.finally(() => { if (themeVT === vt) { themeVT = null; root.classList.remove('theme-vt'); } });
  };

  form.addEventListener('change', (e) => { if (e.target.name in settings) change(Display.clean({ ...settings, [e.target.name]: e.target.value })); });
  form.addEventListener('submit', (e) => e.preventDefault());
  $('display-reset').addEventListener('click', () => change({ ...Display.DEFAULTS }));
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (settings.theme === 'system') restyle(false); });

  // Open / close. A non-modal dialog: Escape or a click outside closes it, and focus goes back to the button.
  const open = (on, { focusButton = false } = {}) => {
    panel.hidden = !on;
    btn.setAttribute('aria-expanded', String(on));
    if (on) (form.querySelector('input:checked') ?? form.querySelector('input'))?.focus();
    else if (focusButton) btn.focus();
  };
  btn.addEventListener('click', () => open(panel.hidden));
  $('display-close').addEventListener('click', () => open(false, { focusButton: true }));
  document.addEventListener('click', (e) => { if (!panel.hidden && !e.target.closest('.display')) open(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) { e.preventDefault(); e.stopPropagation(); open(false, { focusButton: true }); }
  }, true);
  panel.addEventListener('focusout', (e) => { if (!panel.hidden && e.relatedTarget && !e.relatedTarget.closest('.display')) open(false); });
}
