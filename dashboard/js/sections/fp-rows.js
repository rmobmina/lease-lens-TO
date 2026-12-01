// The item rows shared by Every item and By category: a numbered cell per rating, red when low, and words for missing ratings.

import { esc, titleCase, pct, tip, anchorEvent } from '../ui.js';
import { SCALES } from '../fingerprint-model.js';

const MISSING = { na: 'N/A', blank: 'No rating recorded', absent: 'Not in this scoring system' };
const MISSING_LONG = { na: 'N/A: doesn’t apply here, not counted', blank: 'No rating recorded', absent: 'Not in this building’s scoring system' };

// the colour step of a rating on its own system's scale: lowest, other low, below the top, top
const step = (v, S) => (v <= S.lowMax ? (v === S.min ? 'r-lowest' : 'r-low') : v === S.max ? 'r-top' : 'r-mid');

// `name`: the building's address, shown beside the rating on phones (where the column headers are hidden)
export function ratingCell(c, S, slot, name = '') {
  const who = `<span class="fp-r-who is-${slot}" aria-hidden="true">${esc(name)}</span>`;
  if (c.status !== 'rated') return `${who}<span class="fp-r-miss is-${c.status}">${MISSING[c.status]}</span>`;
  return `${who}<span class="fp-r-num ${step(c.rating, S)}">${c.rating}</span><span class="visually-hidden"> of ${S.max}${c.low ? ', rated low' : ''}</span>`;
}

// Rows for one area. `P` = { a, b } profiles; `rows` = pairRows(…)[i].rows (already filtered by the caller).
export function rowsHtml(rows, P) {
  const twoSystems = P.a.era !== P.b.era;
  return rows.map((r) => `<tr class="fp-m-row${r.low ? ' has-low' : ''}${r.diff ? ' is-diff' : ''}" data-col="${esc(r.col)}">
      <th scope="row" class="fp-m-item"><button type="button" class="fp-item" data-col="${esc(r.col)}">${esc(r.label)}</button>${twoSystems && r.system !== 'both' ? `<span class="fp-sys">${SCALES[r.system].system} item</span>` : ''}</th>
      <td class="fp-r" data-slot="a">${ratingCell(r.a, P.a.scale, 'a', titleCase(P.a.rec.address))}</td>
      <td class="fp-r" data-slot="b">${ratingCell(r.b, P.b.scale, 'b', titleCase(P.b.rec.address))}</td>
    </tr>`).join('');
}

// The column header: which building each rating column is, its score, and its scale.
export function colHead(P, slot) {
  const p = P[slot];
  return `<span class="fp-h-name">${esc(titleCase(p.rec.address))}</span><span class="fp-h-sub">${p.rec.score}/100${P.a.era !== P.b.era ? ` · rated ${p.scale.range}` : ''}</span>`;
}

// Shows an item's details on hover, focus or tap: its City name, both ratings and how often Toronto rated it low.
export function bindItemTips(root, groups, P, live) {
  const byCol = new Map(groups.flatMap((g) => g.rows).map((r) => [r.col, r]));
  // Highlights every row for one item.
  const hot = (col) => root.querySelectorAll('.fp-m-row').forEach((tr) => tr.classList.toggle('is-hot', tr.dataset.col === col));
  root.querySelectorAll('.fp-item').forEach((btn) => {
    const r = byCol.get(btn.dataset.col);
    if (!r) return;
    // One building's rating as HTML.
    const val = (c, S) => (c.status === 'rated' ? `<b>${c.rating}</b> of ${S.max}${c.low ? ' (low)' : ''}` : MISSING_LONG[c.status]);
    const html = `<div class="tt-title">${esc(r.label)}</div>
      <div class="tt-sub">${esc(r.stat.groupLabel)} · City item name: ${esc(r.stat.official)}</div>
      <dl><dt>${esc(titleCase(P.a.rec.address))}</dt><dd>${val(r.a, P.a.scale)}</dd>
        <dt>${esc(titleCase(P.b.rec.address))}</dt><dd>${val(r.b, P.b.scale)}</dd>
        ${r.stat.rated ? `<dt>Toronto</dt><dd>${pct(r.stat.lowShare, 1)} of buildings rated it 0 or 1</dd>` : ''}</dl>`;
    // The row's ratings as a sentence, for screen readers.
    const spoken = () => `${r.label}: ${titleCase(P.a.rec.address)} ${r.a.status === 'rated' ? `${r.a.rating} of ${P.a.scale.max}` : MISSING[r.a.status]}; ${titleCase(P.b.rec.address)} ${r.b.status === 'rated' ? `${r.b.rating} of ${P.b.scale.max}` : MISSING[r.b.status]}.`;
    // Highlights the row and shows its tooltip.
    const show = () => { hot(r.col); tip.show(html, anchorEvent(btn)); if (live) live.textContent = spoken(); };
    // Clears the highlight and hides the tooltip.
    const hide = () => { hot(null); tip.hide(); };
    const tr = btn.closest('tr');
    tr.addEventListener('mouseenter', (e) => { hot(r.col); tip.show(html, e); if (live) live.textContent = spoken(); });
    tr.addEventListener('mousemove', (e) => tip.move(e));
    tr.addEventListener('mouseleave', hide);
    btn.addEventListener('focus', show);
    btn.addEventListener('blur', hide);
    btn.addEventListener('click', show);   // touch
  });
}
