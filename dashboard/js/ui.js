// Small presentation helpers shared by the views.

export const { fmt, hash } = LLC;

// Tooltips for marks inside the analysis panel sit beside the panel, so they never cover the chart.
const baseTip = LLC.tip;
// Keep the tooltip clear of the open analysis layer on wide screens.
function besidePanel(ev) {
  const el = baseTip.el;
  if (!el || el.hidden || window.innerWidth <= 760) return;
  const panel = document.querySelector('.rail .lens:not([hidden])');
  if (!panel) return;
  const p = panel.getBoundingClientRect();
  if (ev.clientX < p.left || ev.clientX > p.right || ev.clientY < p.top || ev.clientY > p.bottom) return;
  const w = el.offsetWidth, h = el.offsetHeight;
  if (p.left - w - 12 < 8) return;            // no room beside it: keep the pointer placement
  el.style.left = `${p.left - w - 12}px`;
  el.style.top = `${Math.max(8, Math.min(ev.clientY - h / 2, window.innerHeight - h - 8))}px`;
}
export const tip = {
  get el() { return baseTip.el; },
  show(html, ev) { baseTip.show(html, ev); besidePanel(ev); },
  move(ev) { baseTip.move(ev); besidePanel(ev); },
  hide() { baseTip.hide(); },
};
// A share as a percentage, or a dash when it is missing.
export const pct = (v, digits = 0) => (v == null || !isFinite(v) ? '–' : `${(v * 100).toFixed(digits)}%`);
// A number with an explicit sign, using a true minus.
export const signed = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : '0');
// Escape text for use in HTML.
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Capitalise the first letter of each word.
export const titleCase = (s) => String(s ?? '').toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
// An ISO date as a short Canadian date, or a dash.
export const formatDate = (iso) => (iso ? new Date(iso + 'T12:00:00').toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' }) : '–');

// Tooltip that works for mouse and keyboard: on focus it anchors to the element's box.
export function bindTooltip(selection, html) {
  selection
    .on('mouseenter.tt', (ev, d) => tip.show(html(d), ev))
    .on('mousemove.tt', (ev) => tip.move(ev))
    .on('mouseleave.tt', () => tip.hide())
    .on('focus.tt', function (ev, d) { tip.show(html(d), anchorEvent(this)); })
    .on('blur.tt', () => tip.hide());
}
// A synthetic pointer position beside an element, for keyboard-opened tooltips.
export function anchorEvent(node) {
  const b = node.getBoundingClientRect();
  return { clientX: b.left + Math.min(b.width, 240), clientY: b.top + b.height / 2 };
}

// Building tooltip: address, score, ward, evaluation date, year built.
export function buildingTip(r, extra = '') {
  const rows = [
    ['Score', `<b>${r.score}</b> / 100`],
    ['Ward', `${r.ward} · ${esc(r.wardName)}`],
    ['Evaluated', formatDate(r.date)],
    ['Built', r.yearBuilt ?? 'not recorded'],
    ['Size', `${r.storeys ?? '–'} storeys · ${r.units ?? '–'} units`],
  ];
  return `<div class="tt-title">${esc(titleCase(r.address))}</div>
    <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${extra}`;
}

// Responsive SVG: width follows the container, drawn in CSS pixels.
export function svgIn(container, height, label) {
  const width = Math.max(260, container.clientWidth - (parseFloat(getComputedStyle(container).paddingLeft) || 0) * 2);
  const svg = d3.select(container).append('svg')
    .attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height)
    .attr('role', 'img').attr('aria-label', label);
  return { svg, width, height };
}

// A chart's height is its box's height, capped at `max`, or `fallback` when the box has no height.
export const chartHeight = (box, { max = 600, fallback = 300 } = {}) => (box.clientHeight > 40 ? Math.min(max, box.clientHeight) : fallback);

// A legend key: a colour swatch and a label.
export const legendKey = (color, label, kind = '') => `<span class="key"><span class="swatch ${kind}" style="background:${color}"></span>${label}</span>`;
// The current value of a CSS custom property.
export const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Shows an analysis layer's one finding: the number and what it measures.
export function setFinding(id, f) {
  const node = document.getElementById(id);
  if (!node) return;
  node.innerHTML = f ? `<p class="finding-value">${f.value}</p><p class="finding-caption">${f.caption}</p>` : '';
  const scope = node.closest('.lens-view, section');
  // the analysis panel: the sentence opens its "How to read this" popover
  const link = scope?.querySelector('.lens-method .info-link');
  if (link) { if (f?.text) link.dataset.infoLead = f.text.replace(/\s+/g, ' ').trim(); else delete link.dataset.infoLead; }
  const det = scope?.querySelector('details.method');
  if (!det) return;
  let lead = det.querySelector('.method-lead');
  if (!lead) { lead = document.createElement('p'); lead.className = 'method-lead'; det.querySelector('summary').after(lead); }
  lead.innerHTML = f?.text ?? '';
  lead.hidden = !f?.text;
}

// Replace a container's content with an empty-state message.
export function empty(container, msg) {
  container.innerHTML = `<p class="empty">${msg}</p>`;
}
