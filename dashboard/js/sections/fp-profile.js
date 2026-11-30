// By category: the comparison at a glance, as mirrored 100% bars.
//
// One row per inspection category (the same five as the Building X-Ray). The first building's bar runs LEFT from the
// centre, the second's RIGHT, with the category named between them. Each bar is that category's rated items split by
// mark, worst at the centre: 0, 1, 2, 3 (on the older system 1, 2, 3–4, 5). So the low marks line up for comparison,
// and the items rated just under the top mark show where a building with no low mark lost its points. Counts sit in
// the segments and beside each bar; N/A and missing ratings are never counted, and a category with nothing rated says
// "No rated items" instead of drawing an empty scale.
//
// Selecting a category opens its items in "Every item" (onArea). The rows are fitted to the panel by the caller
// (fp-fit.js) and paged if they don't fit.

import { esc, titleCase, tip, anchorEvent } from '../ui.js';
import { pairedProfile, RATING_STEPS } from '../fingerprint-model.js';

const FILL = { lowest: '--fp-0', low: '--fp-1', mid: '--fp-2', top: '--fp-3' };
const MARK = { cur: { lowest: '0', low: '1', mid: '2', top: '3' }, pre: { lowest: '1', low: '2', mid: '3–4', top: '5' } };

// The two buildings' category profiles side by side.
export function renderProfile(box, pa, pb, { onArea } = {}) {
  if (!pa || !pb) { box.innerHTML = ''; box.hidden = true; return []; }
  box.hidden = false;
  const { rows } = pairedProfile(pa, pb);
  const twoSystems = pa.era !== pb.era;

  const name = (p) => esc(titleCase(p.rec.address));
  const spoken = (g, p) => (g.rated ? RATING_STEPS.filter((k) => g.mix[k]).map((k) => `${g.mix[k]} rated ${MARK[p.era][k]}`).join(', ') : 'no rated items');
  const cell = (r, slot) => {
    const g = r[slot], p = slot === 'a' ? pa : pb;
    const segs = g.rated ? RATING_STEPS.filter((k) => g.mix[k]).map((k) =>
      `<span class="pf-seg is-${k}" style="flex-grow:${g.mix[k]};background:var(${FILL[k]})">${g.mix[k] / g.rated >= 0.09 ? g.mix[k] : ''}</span>`).join('') : '';
    return `<td class="pf-cell${g.rated ? '' : ' is-none'}" data-slot="${slot}">
        <span class="pf-who" aria-hidden="true">${name(p)}</span>
        <span class="pf-track" aria-hidden="true">${segs}</span>
        <span class="pf-val">${g.rated ? `<b>${g.low}</b> of ${g.rated} low<small>${g.mix.mid} rated ${MARK[p.era].mid}</small>` : 'No rated items'}</span>
      </td>`;
  };

  box.innerHTML = `<table class="pf"><colgroup><col /><col class="pf-col-area" /><col /></colgroup>
    <caption class="pf-cap visually-hidden">Each bar is a category’s rated items by mark, worst at the centre (${twoSystems ? 'each building on its own system’s scale' : '0, 1, 2, then 3, the highest'}). N/A and missing ratings are left out. Select a category for its items.</caption>
    <thead><tr>
      <th scope="col" class="pf-h" data-slot="a"><span class="pf-key">${name(pa)}</span></th>
      <th scope="col" class="pf-h-area">Inspection category</th>
      <th scope="col" class="pf-h" data-slot="b"><span class="pf-key">${name(pb)}</span></th>
    </tr></thead>
    <tbody>${rows.map((r) => `
      <tr class="pf-row" data-key="${r.key}">
        ${cell(r, 'a')}
        <th scope="row" class="pf-area"><button type="button" class="pf-row-btn" data-key="${r.key}"
          aria-label="${esc(r.label)}: ${name(pa)} ${spoken(r.a, pa)}; ${name(pb)} ${spoken(r.b, pb)}. Show its items."><span class="pf-label">${esc(r.label)}</span></button></th>
        ${cell(r, 'b')}
      </tr>`).join('')}</tbody></table>`;

  const table = box.querySelector('table');
  table.addEventListener('click', (e) => {
    const btn = e.target.closest('.pf-row-btn');
    if (btn) onArea?.(btn.dataset.key);
  });
  // hover anywhere on a row (or focus its category button) for both buildings' numbers
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const line = (p, g) => `<dt>${name(p)}</dt><dd>${spoken(g, p)}</dd>`;
  const tipHtml = (r) => `<div class="tt-title">${esc(r.label)}</div><dl>${line(pa, r.a)}${line(pb, r.b)}</dl><div class="tt-sub">Select to see its items</div>`;
  table.querySelectorAll('.pf-row').forEach((tr) => {
    const r = byKey.get(tr.dataset.key), btn = tr.querySelector('.pf-row-btn');
    tr.addEventListener('mouseenter', (e) => tip.show(tipHtml(r), e));
    tr.addEventListener('mousemove', (e) => tip.move(e));
    tr.addEventListener('mouseleave', () => tip.hide());
    btn.addEventListener('focus', () => tip.show(tipHtml(r), anchorEvent(btn)));
    btn.addEventListener('blur', () => tip.hide());
  });
  return [...table.querySelectorAll('.pf-row')];
}
