// HomePage: the public entry layer. The copy and actions are plain HTML (usable immediately);
// the Toronto atlas is lazy: the static SVG fallback paints first, then the canvas version loads
// after the page is idle and replaces it without changing the layout.

import { cssVar } from '../ui.js';
import { reducedMotion } from '../motion.js';

let atlas = null, mounting = false, onPickCb = null;

// The homepage drawing's colours from the current theme.
const colors = () => ({
  bg: cssVar('--atlas-bg'), road: cssVar('--atlas-road'), shore: cssVar('--atlas-shore'),
  line: cssVar('--atlas-line'), fill: cssVar('--atlas-fill'),
  rental: cssVar('--atlas-rental'), rentalFill: cssVar('--atlas-rental-fill'), rentalFillHover: cssVar('--atlas-rental-hover'),
});

// Wire the homepage's links and remember what a picked building should open.
export function initHome({ onPick } = {}) {
  onPickCb = onPick;
  // The header (and its mobile menu) is shared with the map: main.js wires it.
  document.addEventListener('themechange', () => atlas?.restyle());
}

// Mount the homepage's 3D city the first time the homepage shows.
export function showHome() {
  if (atlas || mounting) return;
  mounting = true;
  const host = document.getElementById('atlas-stage');
  const start = async () => {
    try {
      const canvas = document.createElement('canvas');
      if (!canvas.getContext || !canvas.getContext('2d')) throw new Error('no canvas');
      const { mountHeroAtlas } = await import('./hero-atlas.js');
      atlas = await mountHeroAtlas(host, {
        reducedMotion: reducedMotion(),
        colors,
        onPick: (r) => onPickCb?.(r),
        onReady: () => host.classList.add('is-live'),
      });
    } catch (err) {
      // The static drawing stays: same projection, fewer buildings.
      console.warn('Hero atlas unavailable, showing the static drawing.', err);
      host.classList.add('is-static');
    }
  };
  if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 600 }); else setTimeout(start, 120);
}
