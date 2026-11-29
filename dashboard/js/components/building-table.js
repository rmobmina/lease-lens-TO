// A sortable, filterable table of buildings in a dialog, used for the ward's full list (sections/building.js).
//
//   Every column heading sorts (click again to reverse); each shows ↕ until it is the sort, then ▲ or ▼.
//   An address box filters.
//   Each row has a ☆ Save button for the shortlist, and an inspection older than STALE_YEARS is tagged.
//   Choosing an address closes the dialog and selects the building on the map.
//   Escape closes only the dialog, never what is behind it (main.js skips key events already handled).

import { scoreBand, inspectionAge, ageText, STALE_YEARS } from '../model.js';
import { esc, fmt, titleCase, formatDate } from '../ui.js';
import * as Shortlist from '../shortlist.js';

export const BAND_TEXT = { low10: 'lowest 10% in Toronto', low25: 'lowest 25% in Toronto', other: '' };

export const COLS = [
  { key: 'address', label: 'Address', get: (r) => titleCase(r.address), cmp: (a, b) => a.localeCompare(b) },
  { key: 'score', label: 'Score', get: (r) => r.score, num: true },
  { key: 'date', label: 'Latest inspection', get: (r) => r.date ?? '', cmp: (a, b) => a.localeCompare(b) },
  { key: 'yearBuilt', label: 'Built', get: (r) => r.yearBuilt, num: true },
  { key: 'storeys', label: 'Storeys', get: (r) => r.storeys, num: true },
  { key: 'units', label: 'Units', get: (r) => r.units, num: true },
];

export function sortBuildings(rows, { key, dir }) {
  const col = COLS.find((c) => c.key === key) ?? COLS[1];
  const cmp = col.cmp ?? ((a, b) => a - b);
  return [...rows].sort((a, b) => {
    const va = col.get(a), vb = col.get(b);
    if (va == null || vb == null) return va == null && vb == null ? 0 : va == null ? 1 : -1;   // not recorded: always last
    return dir * cmp(va, vb) || a.address.localeCompare(b.address);
  });
}

// The ☆ / ★ toggle used in tables, the building card and the shortlist. `label` names the building for screen readers.
// In tables it is the star alone (one per row); `{ text: true }` adds the word ("Save" / "Saved"), as on the building
// card, where a bare star next to a bold heading was too easy to miss.
export function saveButton(rsn, label, cls = 'save-btn', { text = false } = {}) {
  const on = Shortlist.has(rsn);
  return `<button type="button" class="${cls}${text ? ' has-text' : ''}" data-save="${rsn}" data-name="${esc(label)}" ${text ? 'data-text="1"' : ''} aria-pressed="${on}" aria-label="${on ? 'Remove' : 'Save'} ${esc(label)} ${on ? 'from' : 'to'} your saved buildings" title="${on ? 'Saved (click to remove)' : 'Save this building'}"><span class="save-star" aria-hidden="true">${on ? '★' : '☆'}</span>${text ? `<span class="save-word" aria-hidden="true">${on ? 'Saved' : 'Save'}</span>` : ''}</button>`;
}
// Keeps every ☆ inside `root` in step with the shortlist; returns a function that stops listening.
export function syncSaveButtons(root, onFull) {
  const refresh = () => root.querySelectorAll('[data-save]').forEach((b) => {
    const tmp = document.createElement('div');
    tmp.innerHTML = saveButton(b.dataset.save, b.dataset.name, b.className.replace(' has-text', ''), { text: !!b.dataset.text });
    b.replaceWith(tmp.firstElementChild);
  });
  const onClick = (e) => {
    const b = e.target.closest('[data-save]');
    if (!b || !root.contains(b)) return;
    e.stopPropagation();
    if (Shortlist.toggle(b.dataset.save) === 'full') onFull?.();
  };
  root.addEventListener('click', onClick);
  document.addEventListener('shortlistchange', refresh);
  return () => { root.removeEventListener('click', onClick); document.removeEventListener('shortlistchange', refresh); };
}

// "Latest inspection" cell: the date, and an "older" tag past the usual re-inspection interval.
export function dateCell(r, M) {
  const { years, stale } = inspectionAge(r, M);
  return `${formatDate(r.date)}${stale ? ` <span class="stale-tag" title="Over ${STALE_YEARS} years before the newest inspection in the data">${ageText(years)} old</span>` : ''}`;
}

// Each dialog remembers its own sort between openings. Default: lowest scores first, like the ward card.
const sorts = new Map();

// opts: { id, kicker, title, caption, M, pm, rows, emptyText, onSelect(rsn), opener }
export function openBuildingDialog(opts) {
  const { id, kicker, title, caption, M, pm, rows: all, onSelect, opener } = opts;
  let sortState = sorts.get(id) ?? { key: 'score', dir: 1 };
  let dlg = document.getElementById(id);
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = id;
    dlg.className = 'bx-dialog ward-dialog';
    dlg.setAttribute('aria-labelledby', `${id}-title`);
    document.body.append(dlg);
  }
  dlg.innerHTML = `
    <div class="bx-dialog-head">
      <div><p class="place-kicker">${esc(kicker)}</p><h2 id="${id}-title">${esc(title)}</h2></div>
      <button type="button" class="popover-close" data-close aria-label="Close the list">×</button>
    </div>
    <div class="ward-table-tools">
      <label class="visually-hidden" for="${id}-q">Filter by address</label>
      <input id="${id}-q" type="search" placeholder="Filter by address" autocomplete="off" spellcheck="false" />
      <p class="ward-table-count" id="${id}-count" aria-live="polite"></p>
    </div>
    <div class="bx-dialog-body ward-table">
      <table>
        <caption class="visually-hidden">${esc(caption)} Column headings sort the table.</caption>
        <thead><tr><th scope="col" class="save-col"><span class="visually-hidden">Save</span></th>${COLS.map((c) => `<th scope="col" data-key="${c.key}" data-col="${c.key}" class="${c.num ? 'is-num' : ''}"><button type="button"><span class="th-label">${c.label}</span><span class="sort-mark" aria-hidden="true"></span></button></th>`).join('')}</tr></thead>
        <tbody></tbody>
      </table>
    </div>`;

  const q = dlg.querySelector(`#${id}-q`);
  const table = dlg.querySelector('table');
  const body = dlg.querySelector('tbody');
  const count = dlg.querySelector(`#${id}-count`);
  let notice = '';
  const draw = () => {
    table.dataset.sort = sortState.key;   // on phones, the sorted column stays visible (building.css)
    const needle = q.value.trim().toLowerCase();
    const rows = sortBuildings(all.filter((r) => !needle || r.address.toLowerCase().includes(needle)), sortState);
    dlg.querySelectorAll('thead th[data-key]').forEach((th) => {
      const on = th.dataset.key === sortState.key;
      th.setAttribute('aria-sort', on ? (sortState.dir > 0 ? 'ascending' : 'descending') : 'none');
      const mark = th.querySelector('.sort-mark');
      mark.textContent = on ? (sortState.dir > 0 ? '▲' : '▼') : '↕';
      mark.classList.toggle('is-on', on);
      th.querySelector('button').setAttribute('aria-label', `${th.querySelector('.th-label').textContent}: ${on ? `sorted ${sortState.dir > 0 ? 'ascending' : 'descending'}, click to reverse` : 'click to sort'}`);
    });
    body.innerHTML = rows.map((r) => {
      const band = scoreBand(r.score, pm);
      const name = titleCase(r.address);
      return `<tr>
        <td class="save-col">${saveButton(r.rsn, name)}</td>
        <th scope="row"><button type="button" class="link-btn" data-rsn="${r.rsn}">${esc(name)}</button></th>
        <td class="is-num"><span class="nl-score ${band}">${r.score}</span>${BAND_TEXT[band] ? `<span class="visually-hidden"> (${BAND_TEXT[band]})</span>` : ''}</td>
        <td data-col="date">${dateCell(r, M)}</td>
        <td class="is-num" data-col="yearBuilt">${r.yearBuilt ?? '<span class="muted">–</span>'}</td>
        <td class="is-num" data-col="storeys">${r.storeys ?? '<span class="muted">–</span>'}</td>
        <td class="is-num" data-col="units">${r.units ?? '<span class="muted">–</span>'}</td>
      </tr>`;
    }).join('') || `<tr><td colspan="${COLS.length + 1}" class="muted">${esc(opts.emptyText ?? 'No building matches these filters.')}</td></tr>`;
    count.textContent = `${rows.length === all.length ? `${fmt.n(all.length)} buildings` : `${fmt.n(rows.length)} of ${fmt.n(all.length)} buildings`}${notice ? ` · ${notice}` : ''}`;
    notice = '';
  };
  dlg.querySelectorAll('thead th[data-key] button').forEach((b) => b.addEventListener('click', () => {
    const key = b.parentElement.dataset.key;
    sortState = sortState.key === key ? { key, dir: -sortState.dir } : { key, dir: key === 'address' || key === 'score' ? 1 : -1 };
    sorts.set(id, sortState);
    draw();
  }));
  q.addEventListener('input', draw);
  const stopSync = syncSaveButtons(body, () => { notice = `You have saved ${Shortlist.MAX} buildings, the most allowed. Remove one to add another.`; draw(); });
  body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rsn]');
    if (!b) return;
    dlg.close();
    onSelect(b.dataset.rsn);
  });
  const close = () => dlg.close();
  dlg.querySelector('[data-close]').addEventListener('click', close);
  dlg.onclick = (e) => { if (e.target === dlg) close(); };
  dlg.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  dlg.onclose = () => { stopSync(); if (opener?.isConnected) opener.focus(); };
  draw();
  dlg.showModal();
  q.focus();
  return { draw };
}
