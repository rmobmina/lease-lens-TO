// The shortlist, compared side by side: one column per saved building (up to Shortlist.MAX), one row per question
// a renter asks. Everything comes from the scoring system currently chosen in Filters; a building with no
// evaluation in that system says so instead of borrowing a score from the other one (the two never mix).
//
//   Score         latest score and its citywide band
//   Change        since the previous inspection in the same system (▲ / ▼ / no change / first inspection)
//   Inspected     latest inspection date, with the "older than usual" warning (model.js inspectionAge)
//   Rated poorly  items rated in the two lowest marks, of the items rated
//   Weakest       the categories with the most items rated poorly (xray-model.js zoneProfile)
//   Building      year built, storeys, units, ward

import { scoreBand, inspectionAge, ageText, STALE_YEARS } from '../model.js';
import { zoneProfile } from '../xray-model.js';
import { esc, fmt, titleCase, formatDate, signed } from '../ui.js';
import * as Shortlist from '../shortlist.js';

const BAND_LABEL = { low10: 'Lowest 10% in Toronto', low25: 'Lowest 25% in Toronto', other: 'Above the lowest 25%' };

// Everything one column shows, as data (tested in tests/renter-tools.test.mjs).
export function shortlistColumn(rsn, M, era) {
  const pm = M.byPeriod[era];
  const evs = (M.data.byRsn.get(rsn) ?? []).filter((r) => r.era === era && r.score != null).sort((a, b) => a.time - b.time);
  const any = M.data.byRsn.get(rsn)?.at(-1);
  const r = pm.latestByRsn.get(rsn);
  if (!r) return { rsn, address: any ? titleCase(any.address) : rsn, ward: any?.wardName ?? null, missing: true };
  const prev = evs.length >= 2 ? evs.at(-2) : null;
  const rated = pm.cats.filter((c) => r.ratings[c] != null);
  const poor = rated.filter((c) => r.ratings[c] <= pm.P.poorMax).length;
  const weakest = zoneProfile(r, pm.cats).zones.filter((z) => z.poor > 0).sort((a, b) => b.poor - a.poor || b.share - a.share).slice(0, 2)
    .map((z) => ({ label: z.label, poor: z.poor, rated: z.applicable }));
  return {
    rsn, address: titleCase(r.address), ward: r.wardName, wardNo: +r.ward,
    score: r.score, band: scoreBand(r.score, pm),
    change: prev ? r.score - prev.score : null, prevDate: prev?.date ?? null,
    date: r.date, age: inspectionAge(r, M),
    poor, rated: rated.length, weakest,
    yearBuilt: r.yearBuilt ?? null, storeys: r.storeys ?? null, units: r.units ?? null,
  };
}

// opts: { M, era, eraLabel, onSelect(rsn), onInspect(rsn), opener }
export function openShortlist(opts) {
  const { M } = opts;
  let dlg = document.getElementById('shortlist-dialog');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'shortlist-dialog';
    dlg.className = 'bx-dialog shortlist-dialog';
    dlg.setAttribute('aria-labelledby', 'shortlist-title');
    document.body.append(dlg);
  }
  const draw = () => {
    const cols = Shortlist.load().map((rsn) => shortlistColumn(rsn, M, opts.era));
    const cell = (c, f) => `<td>${c.missing ? (f === 'score' ? `<span class="muted">No evaluation in the ${esc(opts.eraLabel)} system</span>` : '<span class="muted">–</span>') : f(c)}</td>`;
    const row = (label, f) => `<tr><th scope="row">${label}</th>${cols.map((c) => cell(c, f)).join('')}</tr>`;
    const best = cols.filter((c) => !c.missing).reduce((m, c) => Math.max(m, c.score), -1);
    const body = !cols.length
      ? `<div class="shortlist-empty"><p><b>You have no saved buildings yet.</b></p>
          <p>Select a building on the map and press <span class="save-demo" aria-hidden="true">☆</span> <span class="visually-hidden">the star</span> next to its name to save it, or use the ☆ in any building list. You can save up to ${Shortlist.MAX} buildings and compare them here.</p></div>`
      : `<div class="shortlist-scroll"><table class="shortlist-table">
          <caption class="visually-hidden">Saved buildings side by side, ${esc(opts.eraLabel)} scoring system.</caption>
          <thead><tr><td></td>${cols.map((c) => `<th scope="col">
              <button type="button" class="link-btn sl-name" data-rsn="${c.rsn}">${esc(c.address)}</button>
              ${c.ward ? `<span class="sl-ward">${c.wardNo ? `Ward ${c.wardNo} · ` : ''}${esc(c.ward)}</span>` : ''}
            </th>`).join('')}</tr></thead>
          <tbody>
            ${row('Score', (c) => `<span class="sl-score">${c.score}</span><span class="sl-of">/100</span>${c.score === best && cols.filter((x) => !x.missing).length > 1 ? ' <span class="sl-best">highest here</span>' : ''}<span class="sl-band ${c.band}">${BAND_LABEL[c.band]}</span>`)}
            ${row('Change', (c) => (c.change == null ? '<span class="muted">First inspection in this system</span>'
              : `<span class="sl-change ${c.change > 0 ? 'is-up' : c.change < 0 ? 'is-down' : ''}"><span aria-hidden="true">${c.change > 0 ? '▲' : c.change < 0 ? '▼' : '●'}</span> ${c.change === 0 ? 'No change' : `${signed(c.change)} points`}</span><span class="sl-sub">since ${formatDate(c.prevDate)}</span>`))}
            ${row('Last inspected', (c) => `${formatDate(c.date)}${c.age.stale ? `<span class="stale-tag">${ageText(c.age.years)} old</span><span class="sl-sub">Past the usual ${STALE_YEARS}-year re-inspection: this score may be out of date.</span>` : ''}`)}
            ${row('Rated poorly', (c) => `<b>${c.poor}</b> of ${c.rated} items`)}
            ${row('Weakest areas', (c) => (c.weakest.length ? `<ul class="sl-list">${c.weakest.map((z) => `<li>${esc(z.label)} <span class="sl-sub">${z.poor} of ${z.rated} rated poorly</span></li>`).join('')}</ul>` : '<span class="muted">No item rated poorly</span>'))}
            ${row('Building', (c) => [c.yearBuilt ? `Built ${c.yearBuilt}` : 'Year built not recorded', c.storeys ? `${c.storeys} storeys` : null, c.units ? `${fmt.n(c.units)} units` : null].filter(Boolean).join('<br>'))}
            <tr><th scope="row"><span class="visually-hidden">Actions</span></th>${cols.map((c) => `<td class="sl-actions">
              ${c.missing ? '' : `<button type="button" class="btn btn-sm" data-inspect="${c.rsn}">Inspection details</button>`}
              <button type="button" class="link-btn" data-remove="${c.rsn}" aria-label="Remove ${esc(c.address)} from your saved buildings">Remove</button>
            </td>`).join('')}</tr>
          </tbody></table></div>`;
    dlg.innerHTML = `
      <div class="bx-dialog-head">
        <div><p class="place-kicker">${esc(opts.eraLabel)} system · ${cols.length} of ${Shortlist.MAX} saved</p><h2 id="shortlist-title" tabindex="-1">Saved buildings</h2></div>
        <button type="button" class="popover-close" data-close aria-label="Close saved buildings">×</button>
      </div>
      <div class="bx-dialog-body">${body}
        ${cols.length ? `<p class="sl-foot">Saved in this browser only. ${cols.length > 1 ? '' : 'Save another building to compare them side by side. '}<button type="button" class="link-btn" data-clear>Remove all</button></p>` : ''}
      </div>`;
  };
  dlg.onclick = (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) { dlg.close(); return; }
    const sel = e.target.closest('[data-rsn]');
    if (sel) { dlg.close(); opts.onSelect(sel.dataset.rsn); return; }
    const ins = e.target.closest('[data-inspect]');
    if (ins) { dlg.close(); opts.onInspect(ins.dataset.inspect); return; }
    const rem = e.target.closest('[data-remove]');
    if (rem) { Shortlist.remove(rem.dataset.remove); return; }
    if (e.target.closest('[data-clear]')) Shortlist.clear();
  };
  const onChange = () => { if (dlg.open) { draw(); dlg.querySelector('.bx-dialog-head h2')?.focus?.(); } };
  document.addEventListener('shortlistchange', onChange);
  dlg.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dlg.close(); } };
  dlg.onclose = () => { document.removeEventListener('shortlistchange', onChange); if (opts.opener?.isConnected) opts.opener.focus(); };
  draw();
  dlg.showModal();
  dlg.querySelector('[data-close]').focus();
}
