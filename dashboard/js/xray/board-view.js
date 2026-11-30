// Building X-Ray: the inspection board shown whole inside the viewer, for when the 3D board can't be read in
// place (part of it is behind the building or off the canvas, edge-on, or too small at this zoom). While it
// shows, the 3D board is hidden (scene.js), so only one board is ever on screen. Same header, same tiles in
// the same order, icons, names and rating colours as the 3D board, and a line to where the board stands in
// the scene. Each finding's callout line then ends on its own tile here (tileCentre).
//
// Tiles are buttons: hovering or focusing one names the item and its rating in the caption strip under the
// grid (never over a neighbouring tile); selecting one opens that item in the side panel (onPick).

import { iconSvg, recordIcon } from './record-icons.js';

const SVG = 'http://www.w3.org/2000/svg';

// Create the overlay copy of the inspection board inside the viewer.
export function createBoardView(container, { onPick, onHover } = {}) {
  const layer = document.createElement('div');
  layer.className = 'xr-board-layer';
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'xr-board-leader');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG, 'path');
  const dot = document.createElementNS(SVG, 'circle');
  dot.setAttribute('r', '3.5');
  svg.append(path, dot);
  const card = document.createElement('div');
  card.className = 'xr-board';
  card.hidden = true;
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', 'Inspection board: safety and records');
  layer.append(svg, card);
  container.append(layer);
  const tiles = new Map();
  let caption = null, idle = '', hint = '', hotCol = null;

  // items: [{ col, cls, num, label, text }] in the board's order
  function build(items) {
    hint = 'Hover or focus a tile to name it; select it to open the item.';
    idle = hint;
    card.innerHTML = `<div class="xr-board-head"><b>Safety and records</b><small>Inspection board, shown here: it is hidden from this view</small></div>
      <div class="xr-board-grid">${items.map((t) => {
        const ic = recordIcon(t.col);
        const name = unesc(t.label ?? t.col);
        return `<button type="button" class="xr-board-tile r-${t.cls}" data-col="${escAttr(t.col)}" data-tip="${escAttr(`${name} · ${t.text ?? ''}`)}" aria-label="${escAttr(`${name}: ${t.text ?? ''}`)}">
          ${iconSvg(t.col, 24)}<span class="xr-board-name">${esc(ic.short || name)}</span><span class="xr-board-badge" aria-hidden="true">${t.num ?? '–'}</span></button>`;
      }).join('')}</div>
      <p class="xr-board-caption" aria-live="polite">${hint}</p>`;
    caption = card.querySelector('.xr-board-caption');
    tiles.clear();
    card.querySelectorAll('[data-col]').forEach((el) => {
      tiles.set(el.dataset.col, el);
      const enter = () => { caption.textContent = el.dataset.tip; onHover?.(el.dataset.col); };
      const leave = () => { caption.textContent = idle; onHover?.(null); };
      el.addEventListener('pointerenter', enter);
      el.addEventListener('focus', enter);
      el.addEventListener('pointerleave', leave);
      el.addEventListener('blur', leave);
      el.addEventListener('click', () => onPick?.(el.dataset.col));
    });
  }

  // on: show it; anchor: [x, y] of the board in the canvas (null when it is off-screen); hot: the item chosen
  function show(on, anchor, { hot = null, head = '' } = {}) {
    if (card.hidden === on) {
      // keep keyboard focus out of a hidden board
      if (!on && card.contains(document.activeElement)) document.activeElement.blur();
      card.hidden = !on;
    }
    const h = card.querySelector('.xr-board-head');
    if (h && h.dataset.head !== head) { h.dataset.head = head; h.style.background = head; }   // the category's status, as on the 3D board
    for (const [col, el] of tiles) { el.classList.toggle('is-hot', col === hot); el.setAttribute('aria-pressed', String(col === hot)); }
    // the chosen item is named in the caption (in place of a callout line across the grid)
    if (hot !== hotCol) {
      hotCol = hot;
      const was = caption?.textContent === idle;
      idle = hot && tiles.get(hot) ? `Selected: ${tiles.get(hot).dataset.tip}` : hint;
      if (caption && (was || !card.contains(document.activeElement))) caption.textContent = idle;
    }
    if (!on || !anchor) { svg.style.display = 'none'; return; }
    const c = container.getBoundingClientRect(), r = card.getBoundingClientRect();
    // the line leaves the board's edge nearest the anchor
    const right = anchor[0] > r.right - c.left;
    const x0 = right ? r.right - c.left : r.left - c.left, y0 = Math.min(Math.max(anchor[1], r.top - c.top + 12), r.bottom - c.top - 12);
    const below = !right && anchor[0] >= r.left - c.left && anchor[0] <= r.right - c.left;
    svg.style.display = '';
    svg.setAttribute('width', c.width);
    svg.setAttribute('height', c.height);
    if (below) { const yb = r.bottom - c.top; path.setAttribute('d', `M${anchor[0]},${yb} L${anchor[0]},${anchor[1]}`); }
    else path.setAttribute('d', `M${x0},${y0} L${x0 + (right ? 12 : -12)},${y0} L${anchor[0]},${anchor[1]}`);
    dot.setAttribute('cx', anchor[0]);
    dot.setAttribute('cy', anchor[1]);
  }

  // where a line to an item's tile ends, in the viewer's coordinates (null when the board isn't shown)
  function tileCentre(col) {
    const el = tiles.get(col);
    if (!el || card.hidden) return null;
    const c = container.getBoundingClientRect(), r = el.getBoundingClientRect();
    return [r.right - c.left - 2, r.top - c.top + r.height / 2];     // its right edge, clear of the icon
  }
  // the board's box in the viewer (for keeping callouts clear of it), or null when hidden
  function rect() {
    if (card.hidden) return null;
    const c = container.getBoundingClientRect(), r = card.getBoundingClientRect();
    return { x0: r.left - c.left, y0: r.top - c.top, x1: r.right - c.left, y1: r.bottom - c.top };
  }

  return { build, show, tileCentre, rect, get shown() { return !card.hidden; }, dispose() { layer.remove(); tiles.clear(); } };
}

// Escape text for HTML content.
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
// Escape text for an HTML attribute.
function escAttr(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
// labels arrive HTML-escaped from the section (esc(itemLabel)); undo that before re-escaping
function unesc(s) { return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'); }
