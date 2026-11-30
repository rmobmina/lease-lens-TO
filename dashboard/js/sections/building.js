// Place panel: the compact, dismissible card beside the map for what is selected.
//   Building → one card: Toronto › ward breadcrumb (filled by main.js), ward, address, the score and its
//              citywide ranking in one panel, the inspection finding, last inspected date and building facts,
//              then one primary action (View inspection details) over two equal ones (Score history, Compare nearby).
//   Ward     → one finding: its share in the citywide lowest 10%, against the city's share. "Explore ward"
//              opens the rest on request: median and rank, one ranked preview of its buildings (lowest scores
//              first, one "Show highest" / "Show lowest" switch; also the keyboard route to individual buildings),
//              the full list, and the two analysis layers that work per ward.
// It replaces the old full-page Building Explorer; the numbers and rules are the same.

import { scoreBand, staleNote, bandLabel } from '../model.js';
import { buildingEvaluations, timelinePoints } from '../xray-model.js';
import { nearby } from '../atlas/logic.js';
import { renderTimeline } from './xray-timeline.js';
import { pct, fmt, esc, titleCase, formatDate } from '../ui.js';
import { reducedMotion } from '../motion.js';
import { openBuildingDialog, sortBuildings, saveButton } from '../components/building-table.js';
import * as Shortlist from '../shortlist.js';
import { openQuestions } from './questions.js';

const BAND_CLS = { low10: 'band-low10', low25: 'band-low25', other: 'band-ok' };

// A distance in metres or kilometres, rounded for reading.
const distance = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

// opts: { tab: 'summary'|'nearby'|'history', onClose, onTab, onInspect(rsn, uid?), onSelect(rsn), onWard(ward), onPeriod(era), onLens(id) }
export function renderPlace(box, ctx, M, opts) {
  const { pm, selected, ward } = ctx;
  if (selected) return renderBuildingCard(box, ctx, M, opts);
  if (ward) return renderWardCard(box, ctx, M, opts);
  box.hidden = true;
  box.innerHTML = '';
}

// ---- building -----------------------------------------------------------------------------------------
function renderBuildingCard(box, ctx, M, opts) {
  const { pm, selected } = ctx;
  const r = pm.latestByRsn.get(selected);
  const otherEra = pm.era === 'cur' ? 'pre' : 'cur';
  const other = !r && M.byPeriod[otherEra].latestByRsn.get(selected);
  const any = r ?? other ?? M.data.byRsn.get(selected)?.at(-1);
  box.hidden = false;
  if (!any) { box.innerHTML = ''; box.hidden = true; return; }

  // the breadcrumb (Toronto › ward › building) is filled by main.js, which owns its navigation
  const head = `<header class="place-head">
      <nav aria-label="You are here" class="place-crumbs"><ol class="crumbs" id="place-crumbs"></ol></nav>
      <button type="button" class="icon-button place-close" data-act="close" aria-label="Close building details" title="Close (Esc)">×</button>
    </header>
    <p class="place-kicker">Ward ${+any.ward} · ${esc(any.wardName)}</p>
    <div class="place-title-row"><h2 id="place-title" tabindex="-1">${esc(titleCase(any.address))}</h2>${saveButton(any.rsn, titleCase(any.address), 'save-btn save-btn-lg', { text: true })}</div>`;

  if (!r) {
    box.innerHTML = `${head}
      <p class="place-note">No evaluation of this building in the ${esc(pm.P.long)}.${other ? ` Its latest evaluation (${formatDate(other.date)}) used the ${esc(M.byPeriod[otherEra].P.long)}.` : ''}</p>
      <div class="place-actions">
        ${other ? `<button type="button" class="btn btn-primary" data-act="period" data-era="${otherEra}">Show the ${esc(M.byPeriod[otherEra].P.label)} system</button>` : ''}
        <button type="button" class="btn" data-act="inspect">View inspection details</button>
      </div>`;
    wire(box, opts, selected);
    return;
  }

  const band = scoreBand(r.score, pm);
  const rated = pm.cats.filter((c) => r.ratings[c] != null);
  const poor = rated.filter((c) => r.ratings[c] <= pm.P.poorMax).length;
  const tab = opts.tab ?? 'summary';
  const facts = [r.yearBuilt ? `Built ${r.yearBuilt}` : 'Year built not recorded', r.storeys ? `${r.storeys} storeys` : null, r.units ? `${r.units} units` : null].filter(Boolean);
  // Summary: the full card. History / nearby: the card condenses to name, score and the actions, and the
  // chosen view takes the room the details used, so nothing in the panel has to scroll.
  box.classList.toggle('is-compact', tab !== 'summary');
  const pressed = (t) => `aria-pressed="${tab === t}"`;
  // the scoring system and its explanation live in Score history (renderHistory)
  box.innerHTML = `${head}
    <div class="place-score">
      <p class="score-line"><span class="score-num">${r.score}</span><span class="score-of">/100</span></p>
      <p class="band ${BAND_CLS[band]}">${bandLabel(band, pm)}</p>
    </div>
    <div class="place-findings">
      <p class="place-context"><b>${poor}</b> of ${rated.length} items rated poorly</p>
      <p class="place-date">Last inspected <b>${formatDate(r.date)}</b></p>
      ${staleNote(r, M) ? `<p class="stale-note"><span aria-hidden="true">⚠</span> ${staleNote(r, M)}</p>` : ''}
      <p class="place-facts">${facts.join(' · ')}</p>
    </div>
    <div class="place-actions" role="group" aria-label="Building actions">
      <button type="button" class="btn btn-primary" data-act="inspect">View inspection details</button>
      <div class="place-sec">
        <button type="button" class="btn place-sec-btn" data-act="tab" data-tab="history" ${pressed('history')} aria-controls="place-more">Score history</button>
        <button type="button" class="btn place-sec-btn" data-act="tab" data-tab="nearby" ${pressed('nearby')} aria-controls="place-more">Compare nearby</button>
      </div>
    </div>
    ${tab === 'summary' ? '<p class="place-link"><button type="button" class="link-btn" data-act="questions" aria-haspopup="dialog">Questions to ask the landlord</button></p>' : ''}
    <div class="place-more" id="place-more" aria-live="polite"></div>`;

  const more = box.querySelector('#place-more');
  if (tab === 'nearby') renderNearby(more, r, ctx, M);
  if (tab === 'history') renderHistory(more, r, ctx, M, opts);
  more.hidden = tab === 'summary';
  wire(box, opts, selected);
  box.querySelector('[data-act="questions"]')?.addEventListener('click', (e) => openQuestions({ rec: r, M, opener: e.currentTarget }));
}

// The Nearby tab: the closest evaluated buildings and how they score.
function renderNearby(el, r, ctx, M) {
  const { pm } = ctx;
  const near = nearby(r, pm.latest, 4, 1500);
  const scores = near.map((x) => x.r.score);
  const typical = scores.length ? d3.median(scores) : null;
  el.innerHTML = `<h3 class="place-h3">Nearest evaluated buildings</h3>
    ${near.length ? `<p class="place-sub">Within 1.5 km, same scoring system. Their median score is <b>${typical}</b>; this building scored <b>${r.score}</b>.</p>
    <ul class="near-list">${near.map(({ r: d, d: m }) => `
      <li><button type="button" data-rsn="${d.rsn}"><span class="nl-name">${esc(titleCase(d.address))}</span>
      <span class="nl-km">${distance(m)}</span><span class="nl-score ${scoreBand(d.score, pm)}">${d.score}</span></button></li>`).join('')}</ul>`
      : '<p class="place-sub">No other evaluated building within 1.5 km.</p>'}
    ${pm.era === 'cur' ? `<p class="place-link"><a href="#/compare/${r.rsn}" data-depth>Compare buildings with the same score&nbsp;→</a></p>` : ''}`;
}

// The History tab: the building's scores over time.
function renderHistory(el, r, ctx, M, opts) {
  const { pm } = ctx;
  const all = buildingEvaluations(M.data.byRsn.get(r.rsn) ?? []);
  el.innerHTML = `<h3 class="place-h3">Score history</h3>
    <p class="place-sys">Latest score uses the ${esc(pm.P.label)} system
      <button type="button" class="info-btn" data-info="score" aria-label="What does this score mean?">i</button></p>
    <div class="place-tl chart"></div>`;
  renderTimeline(el.querySelector('.place-tl'), {
    points: timelinePoints(all), shown: r, era: pm.era, P: pm.P, systemChange: M.byPeriod.cur.dates[0],
    onPick: (uid) => opts.onInspect(r.rsn, uid),
    where: 'inMap',
    height: matchMedia('(max-width: 760px)').matches ? 150 : 170,
    brief: true,
  });
}

// ---- ward ------------------------------------------------------------------------------------------------
// The card leads with one finding. Its details stay open per ward while the reader moves the map.
let wardOpen = null;
// The ranked preview shows one end of the ward's scores: 'low' (lowest first, the default whenever a ward is
// opened) or 'high'. It resets to 'low' when the ward changes.
let wardList = 'low', wardListWard = null;
// `next` names what the reverse-sort button will do (its tooltip and accessible name), never the current state
const RANK = {
  low: { label: 'Lowest scores', next: 'Show highest scores' },
  high: { label: 'Highest scores', next: 'Show lowest scores' },
};
// two vertical arrows pointing opposite ways: reads as "reverse the sort"
const SORT_ICON = `<svg class="ward-sort-icon" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
  <path d="M6.5 16V4M3.5 7l3-3 3 3M13.5 4v12M10.5 13l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// The ward's buildings at one end of the score range: the whole eligible list is sorted first, then the first
// `n` taken (five by default), then a note for any others tied with the last one shown, so a cut-off never
// silently hides buildings with exactly the same score.
export const LIST_N = 5;
const LIST_MIN = 3;   // short screens or large text show fewer rows, never fewer than this
// A ward's lowest- or highest-scoring buildings, with how many more share the edge score.
export function wardExtremes(inWard, which, n = LIST_N) {
  const dir = which === 'high' ? -1 : 1;
  const sorted = [...inWard].sort((a, b) => dir * (a.score - b.score) || a.address.localeCompare(b.address));
  const shown = sorted.slice(0, n);
  const edge = shown.at(-1)?.score;
  const tiedMore = sorted.slice(n).filter((r) => r.score === edge).length;
  return { shown, edge, tiedMore };
}

// The ranked list of a ward's lowest or highest buildings.
function wardListHtml(inWard, pm, n) {
  const { shown, edge, tiedMore } = wardExtremes(inWard, wardList, n);
  return `<ol class="near-list ward-rank">${shown.map((d) => `
      <li><button type="button" data-rsn="${d.rsn}"><span class="nl-name">${esc(titleCase(d.address))}</span>
      <span class="nl-km">${formatDate(d.date)}</span><span class="nl-score ${scoreBand(d.score, pm)}"><span class="visually-hidden">score </span>${d.score}</span></button></li>`).join('')}</ol>
    ${tiedMore ? `<p class="place-note">${fmt.n(tiedMore)} more building${tiedMore === 1 ? '' : 's'} also scored ${edge}.</p>` : ''}`;
}

// The ward card: its share of low scores and its lowest or highest buildings.
function renderWardCard(box, ctx, M, opts) {
  const { pm, ward, ch } = ctx;
  box.classList.remove('is-compact');
  const row = ch?.byWard.get(ward);
  box.hidden = false;
  const name = M.wardName.get(ward) ?? `Ward ${+ward}`;
  const head = `<header class="place-head">
      <div><p class="place-kicker">Ward ${+ward}</p><h2 id="place-title" tabindex="-1">${esc(name)}</h2></div>
      <button type="button" class="icon-button place-close" data-act="close" aria-label="Close ward details" title="Close (Esc)">×</button>
    </header>`;
  if (!row) { box.innerHTML = `${head}<p class="place-note">No evaluated buildings in this ward in the ${esc(pm.P.long)}.</p>`; wire(box, opts); return; }
  const open = wardOpen === ward;
  const inWard = pm.latest.filter((r) => r.ward === ward);
  if (wardListWard !== ward) { wardList = 'low'; wardListWard = ward; }   // a newly opened ward starts at its lowest scores
  const high = row.share > ch.city * 1.15, low = row.share < ch.city * 0.85;
  const max = Math.max(row.share, ch.city) * 1.15 || 1;
  box.innerHTML = `${head}
    <div class="ward-stat">
      <p class="stat-num ${high ? 'is-high' : ''}">${pct(row.share)}</p>
      <p class="stat-cap">of its ${fmt.n(row.n)} evaluated buildings scored ${pm.t10} or below
        <button type="button" class="info-btn" data-info="lowest-10" aria-label="What the low-score groups mean">i</button></p>
      <div class="ward-vs" role="img" aria-label="${esc(name)} ${pct(row.share)}, citywide ${pct(ch.city)}">
        <span class="ward-vs-row"><span class="ward-vs-k">This ward</span><span class="ward-vs-track"><span class="ward-vs-bar ${high ? 'is-high' : low ? 'is-low' : ''}" style="--w:${(row.share / max * 100).toFixed(1)}%"></span></span><b>${pct(row.share)}</b></span>
        <span class="ward-vs-row"><span class="ward-vs-k">Citywide</span><span class="ward-vs-track"><span class="ward-vs-bar is-city" style="--w:${(ch.city / max * 100).toFixed(1)}%"></span></span><b>${pct(ch.city)}</b></span>
      </div>
      ${row.small ? `<p class="place-note">Only ${row.n} evaluated buildings, so a few buildings move this share a lot.</p>` : ''}
    </div>
    <div class="place-actions">
      <button type="button" class="btn btn-primary" data-act="ward-more" aria-expanded="${open}" aria-controls="ward-more">${open ? 'Hide ward details' : 'Explore ward'}</button>
    </div>
    <div class="place-more ward-more" id="ward-more" ${open ? '' : 'hidden'}>
      <p class="place-sub">Median score <b>${row.median}</b> · rank ${row.rank} of ${ch.rows.length} wards by this share</p>
      <div class="ward-rank-head">
        <h3 class="place-h3" id="ward-rank-label">${RANK[wardList].label}</h3>
        <button type="button" class="ward-sort" data-act="ward-flip" aria-controls="ward-list" aria-label="${RANK[wardList].next}" data-tip="${RANK[wardList].next}">${SORT_ICON}</button>
      </div>
      <div class="ward-list" id="ward-list" role="region" aria-labelledby="ward-rank-label" aria-live="polite">${wardListHtml(inWard, pm, LIST_N)}</div>
      <p class="place-link"><button type="button" class="link-btn" data-act="ward-all" aria-haspopup="dialog">See all ${fmt.n(inWard.length)} buildings and scores</button></p>
      <h3 class="place-h3">Analyse this ward</h3>
      <div class="place-lenses">
        <button type="button" class="btn btn-sm" data-act="lens" data-lens="age">Age and score</button>
        <button type="button" class="btn btn-sm" data-act="lens" data-lens="problems">Common problems</button>
      </div>
    </div>`;
  wire(box, opts);
  box.querySelector('[data-act="ward-all"]').addEventListener('click', (e) => openWardTable(inWard, name, pm, M, opts, e.currentTarget));
  // The preview: five rows where they fit; on a short screen or with larger Display text it drops rows (to three)
  // until the card's actions fit without scrolling. If even three don't fit, the card itself scrolls, so every
  // action and the full-list link stay reachable.
  const list = box.querySelector('#ward-list');
  const drawList = () => {
    let n = LIST_N;
    list.innerHTML = wardListHtml(inWard, pm, n);
    while (n > LIST_MIN && !box.hidden && !list.closest('[hidden]') && box.scrollHeight > box.clientHeight + 1) list.innerHTML = wardListHtml(inWard, pm, --n);
    list.querySelectorAll('[data-rsn]').forEach((b) => b.addEventListener('click', () => opts.onSelect(b.dataset.rsn)));
  };
  // One reverse-sort button: it flips the preview between the two ends of the fully sorted list. The heading, the
  // tooltip and the accessible name change together; only they and the rows change, so focus stays on the button.
  box.querySelector('[data-act="ward-flip"]').addEventListener('click', (e) => {
    wardList = wardList === 'low' ? 'high' : 'low';
    box.querySelector('#ward-rank-label').textContent = RANK[wardList].label;
    e.currentTarget.setAttribute('aria-label', RANK[wardList].next);
    e.currentTarget.dataset.tip = RANK[wardList].next;
    drawList();
  });
  if (open) requestAnimationFrame(drawList);   // measured once the card has its real size
  box.querySelector('[data-act="ward-more"]').addEventListener('click', (e) => {
    wardOpen = wardOpen === ward ? null : ward;
    const now = wardOpen === ward;
    const more = box.querySelector('#ward-more');
    e.currentTarget.setAttribute('aria-expanded', String(now));
    e.currentTarget.textContent = now ? 'Hide ward details' : 'Explore ward';
    more.hidden = !now;
    if (now) drawList();
    if (now && !reducedMotion()) more.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
  });
}

// ---- every building in a ward: the shared sortable, filterable table (components/building-table.js) ------------
// The card stays short (the page never scrolls); the full list opens on request.
export const sortWardRows = sortBuildings;   // kept under its old name for the tests

// Open the table of every evaluated building in a ward.
function openWardTable(inWard, name, pm, M, opts, opener) {
  openBuildingDialog({
    id: 'ward-table-dialog', kicker: `${pm.P.label} system`, title: `Every evaluated building in ${name}`,
    caption: `Buildings in ${name}, with their latest score.`, M, pm, rows: inWard,
    emptyText: `No building in ${name} matches that address.`,
    onSelect: opts.onSelect, opener,
  });
}

// Connect the place panel's buttons to their actions.
function wire(box, opts, rsn) {
  box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.act;
    if (a === 'close') opts.onClose();
    if (a === 'inspect') opts.onInspect(rsn);
    if (a === 'tab') opts.onTab(b.getAttribute('aria-pressed') === 'true' ? 'summary' : b.dataset.tab);
    if (a === 'period') opts.onPeriod(b.dataset.era);
    if (a === 'lens') opts.onLens(b.dataset.lens);
  }));
  box.querySelectorAll('[data-rsn]').forEach((b) => b.addEventListener('click', () => opts.onSelect(b.dataset.rsn)));
  // ☆ Save: one delegated listener per card container (the card is redrawn often; this is attached once)
  if (!box.dataset.saveWired) {
    box.dataset.saveWired = '1';
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-save]');
      if (!b || !box.contains(b)) return;
      box.querySelector('.save-full')?.remove();
      if (Shortlist.toggle(b.dataset.save) === 'full') {
        b.closest('.place-title-row')?.insertAdjacentHTML('afterend', `<p class="place-note save-full" role="status">You have saved ${Shortlist.MAX} buildings, the most allowed. Open Saved on the map to remove one.</p>`);
        return;
      }
      const tmp = document.createElement('div');
      tmp.innerHTML = saveButton(b.dataset.save, b.dataset.name, b.className.replace(' has-text', ''), { text: !!b.dataset.text });
      const nb = tmp.firstElementChild;
      b.replaceWith(nb);
      nb.focus();
    });
  }
}
