// The circular reveal between the map and a deeper level: it opens out of a point on the map and closes back into it.

const $ = (id) => document.getElementById(id);

export const REVEAL = { open: 520, close: 340, ease: 'cubic-bezier(0.22, 0.8, 0.24, 1)', easeIn: 'cubic-bezier(0.45, 0, 0.7, 0.4)' };

// The small and large clip circles centred on a client point, and the map's matching transform origin.
function circleAt(pt) {
  const r = $('depth').getBoundingClientRect();
  const x = Math.round(pt.x - r.left), y = Math.round(pt.y - r.top);
  const R = Math.ceil(Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)));
  return { small: `circle(14px at ${x}px ${y}px)`, big: `circle(${R}px at ${x}px ${y}px)`, origin: `${pt.x - $('map-wrap').getBoundingClientRect().left}px ${pt.y - $('map-wrap').getBoundingClientRect().top}px` };
}

// Cancel any running reveal or close animation on the stage and the map.
export function stopReveal() {
  for (const el of [$('depth'), $('map-wrap'), ...$('depth-body').querySelectorAll('.view')]) el.getAnimations().forEach((a) => { if (a.id === 'reveal') a.cancel(); });
}

// Open the stage out of a client point while the map eases in behind it.
export function revealDepth(pt, duration = REVEAL.open) {
  const d = $('depth'), c = circleAt(pt);
  d.style.visibility = '';
  d.animate([{ clipPath: c.small, opacity: 0.35 }, { clipPath: c.big, opacity: 1 }], { duration, easing: REVEAL.ease, id: 'reveal' });
  const m = $('map-wrap');
  m.style.transformOrigin = c.origin;
  m.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)', opacity: 0.6 }], { duration, easing: REVEAL.ease, id: 'reveal' });
}

// Close the stage back into a client point while the map eases out; resolves when it has finished.
export function closeInto(pt) {
  const d = $('depth'), c = circleAt(pt);
  const m = $('map-wrap');
  m.style.transformOrigin = c.origin;
  m.animate([{ transform: 'scale(1.08)', opacity: 0.6 }, { transform: 'scale(1)', opacity: 1 }], { duration: REVEAL.close, easing: REVEAL.ease, id: 'reveal' });
  return d.animate([{ clipPath: c.big, opacity: 1 }, { clipPath: c.small, opacity: 0 }], { duration: REVEAL.close, easing: REVEAL.easeIn, id: 'reveal' }).finished;
}
