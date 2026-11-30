// Compare buildings: the pair at a glance, beside "By category".
//
//   Where the scores sit   every evaluated building's score as a histogram (grey), with the pair's scores marked
//                          (navy first, blue second, each named by address underneath), so "83" reads as low,
//                          typical or high. Equal scores share one marker. Only current-system buildings are placed.
//   How items were rated   one 100% bar per building: its rated items split by mark (top, middle, low, lowest), in
//                          the item-rating colours, with the counts. N/A and missing ratings are left out.
//
// Both are drawn to the space the column has, and redrawn when it changes.

import { esc, titleCase, fmt, pct, cssVar, tip, anchorEvent, signed, formatDate } from '../ui.js';
import { lastChange } from '../model.js';
import { stepCounts } from '../fingerprint-model.js';

const STEPS = [
  { key: 'top', cur: '3', pre: '5', color: '--fp-3' },
  { key: 'mid', cur: '2', pre: '3–4', color: '--fp-2' },
  { key: 'low', cur: '1', pre: '2', color: '--fp-1' },
  { key: 'lowest', cur: '0', pre: '1', color: '--fp-0' },
];
// How many of a building's rated items fall on each step of the scale.
export function ratingMix(p) {
  return stepCounts(p.groups.flatMap((g) => g.items), p.scale);
}

// The at-a-glance row: both scores and both rating mixes.
export function renderGlance(root, pa, pb, { scores, era }) {
  if (!root) return;
  if (!pa || !pb) { root.hidden = true; return; }
  root.hidden = false;
  drawScores(root.querySelector('#fp-g-scores'), pa, pb, scores, era);
  drawMix(root.querySelector('#fp-g-mix'), pa, pb);
}

// The two buildings' scores on the citywide distribution.
function drawScores(box, pa, pb, scores, era) {
  if (!box) return;
  box.innerHTML = '';
  const W = Math.max(200, box.clientWidth), H = Math.max(96, Math.min(280, box.clientHeight || 140));
  const m = { t: 26, r: 10, b: 20, l: 10 };
  const sorted = scores.slice().sort(d3.ascending);
  const lo = Math.max(0, Math.floor(Math.min(d3.quantileSorted(sorted, 0.005), pa.rec.score, pb.rec.score) / 5) * 5);
  const x = d3.scaleLinear([lo, 100], [m.l, W - m.r]);
  const bins = d3.bin().domain([lo, 101]).thresholds(d3.range(lo, 101, 2))(sorted.filter((s) => s >= lo));
  const y = d3.scaleLinear([0, d3.max(bins, (b) => b.length)], [H - m.b, m.t]);
  const q1 = d3.quantileSorted(sorted, 0.25), q3 = d3.quantileSorted(sorted, 0.75);
  const on = [['a', pa], ['b', pb]].filter(([, p]) => p.era === era);
  const svg = d3.select(box).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img');
  const hit = new Map(on.map(([s, p]) => [s, p]));
  const binOf = (s) => bins.find((b) => s >= b.x0 && s < b.x1);
  svg.append('g').selectAll('rect').data(bins).join('rect')
    .attr('class', (b) => `fp-g-bin${[...hit].filter(([, p]) => binOf(p.rec.score) === b).map(([k]) => ` is-${k}`).join('')}`)
    .attr('x', (b) => x(b.x0) + 1).attr('width', (b) => Math.max(1, x(b.x1) - x(b.x0) - 2))
    .attr('y', (b) => y(b.length)).attr('height', (b) => Math.max(0, y(0) - y(b.length)))
    .attr('rx', 1.5);
  // hover: a full-height target per bin, so thin bars are easy to hit
  const binTip = (b) => {
    const who = [...hit].filter(([, p]) => binOf(p.rec.score) === b).map(([, p]) => `<dt>${esc(titleCase(p.rec.address))}</dt><dd><b>${p.rec.score}</b></dd>`).join('');
    return `<div class="tt-title">Score ${b.x0}${b.x1 - b.x0 > 1 ? `–${Math.min(100, b.x1 - 1)}` : ''}</div><dl><dt>Buildings</dt><dd><b>${fmt.n(b.length)}</b> (${pct(b.length / sorted.length, 1)})</dd>${who}</dl>`;
  };
  svg.append('g').attr('class', 'fp-g-hits').selectAll('rect').data(bins).join('rect')
    .attr('x', (b) => x(b.x0)).attr('width', (b) => Math.max(1, x(b.x1) - x(b.x0))).attr('y', m.t - 6).attr('height', H - m.b - m.t + 6)
    .attr('fill', 'transparent')
    .on('mouseenter', function (ev, b) { d3.select(this).classed('is-hot', true); tip.show(binTip(b), ev); })
    .on('mousemove', (ev) => tip.move(ev))
    .on('mouseleave', function () { d3.select(this).classed('is-hot', false); tip.hide(); });
  svg.append('line').attr('class', 'fp-g-base').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0) + 0.5).attr('y2', y(0) + 0.5);
  for (const t of [lo, ...d3.range(Math.ceil(lo / 10) * 10, 101, 10)].filter((t, i, a) => a.indexOf(t) === i && (t === lo || t - lo >= 6))) {
    svg.append('text').attr('class', 'fp-g-tick').attr('x', x(t)).attr('y', H - 5).attr('text-anchor', t === 100 ? 'end' : t === lo ? 'start' : 'middle').text(t);
  }
  // The pair: a line down to the axis and its score in a chip at the top (navy for the first building, blue for the
  // second). Chips that would touch are nudged apart. Two equal scores share ONE marker and one caption.
  const name = (p) => esc(titleCase(p.rec.address));
  const better = (sc) => pct(d3.bisectLeft(sorted, sc) / sorted.length);
  const same = on.length === 2 && pa.rec.score === pb.rec.score;
  const marks = (same ? [{ s: 'same', score: pa.rec.score, ps: [pa, pb] }] : on.map(([s, p]) => ({ s, score: p.rec.score, ps: [p] })))
    .map((d) => ({ ...d, x: x(d.score + 0.5), w: 14 + String(d.score).length * 8 })).sort((u, v) => u.x - v.x);
  marks.forEach((d) => { d.cx = Math.max(m.l + d.w / 2, Math.min(W - m.r - d.w / 2, d.x)); });
  if (marks.length === 2) {
    const need = (marks[0].w + marks[1].w) / 2 + 4;
    if (marks[1].cx - marks[0].cx < need) {
      const mid = (marks[0].cx + marks[1].cx) / 2;
      marks[0].cx = mid - need / 2; marks[1].cx = mid + need / 2;
      if (marks[0].cx < m.l + marks[0].w / 2) { marks[0].cx = m.l + marks[0].w / 2; marks[1].cx = marks[0].cx + need; }
      if (marks[1].cx > W - m.r - marks[1].w / 2) { marks[1].cx = W - m.r - marks[1].w / 2; marks[0].cx = marks[1].cx - need; }
    }
  }
  for (const d of marks) {
    const g = svg.append('g').attr('class', `fp-g-mark is-${d.s}`)
      .on('mouseenter', (ev) => tip.show(`<div class="tt-title">Score ${d.score}</div><dl>${d.ps.map((p) => `<dt>${name(p)}</dt><dd><b>${d.score}</b>/100</dd>`).join('')}<dt>Higher than</dt><dd>${better(d.score)} of Toronto buildings</dd></dl>`, ev))
      .on('mousemove', (ev) => tip.move(ev))
      .on('mouseleave', () => tip.hide());
    g.append('title').text(d.ps.map((p) => `${titleCase(p.rec.address)}: ${d.score}`).join('; '));
    g.append('line').attr('x1', d.x).attr('x2', d.x).attr('y1', 20).attr('y2', y(0));
    g.append('rect').attr('x', d.cx - d.w / 2).attr('y', 2).attr('width', d.w).attr('height', 18).attr('rx', 9);
    g.append('text').attr('x', d.cx).attr('y', 15).attr('text-anchor', 'middle').text(d.score);
  }
  const note = box.parentElement.querySelector('.fp-g-note');
  if (note) {
    const who = (s, p) => `<span class="fp-g-who is-${s}"><i aria-hidden="true"></i>${name(p)}</span>`;
    const off = [['a', pa], ['b', pb]].filter(([, p]) => p.era !== era);
    note.innerHTML = same
      ? `<span class="fp-g-line">Both scored <b>${pa.rec.score}</b>, higher than <b>${better(pa.rec.score)}</b> of Toronto buildings.</span>`
      : [...on.map(([s, p]) => `<span class="fp-g-line">${who(s, p)} <b>${p.rec.score}</b>, higher than <b>${better(p.rec.score)}</b></span>`),
        ...off.map(([, p]) => `<span class="fp-g-line">${name(p)} was scored under the older system, so it isn’t placed here.</span>`)].join('');
  }
  svg.attr('aria-label', `Scores of Toronto’s ${fmt.n(sorted.length)} evaluated buildings. Half score between ${q1} and ${q3}. ${same ? `Both buildings scored ${pa.rec.score}, higher than ${better(pa.rec.score)} of buildings.` : on.map(([, p]) => `${titleCase(p.rec.address)} scored ${p.rec.score}, higher than ${better(p.rec.score)} of buildings.`).join(' ')}`);
}

// How their scores changed: each building's previous score (left) to its latest (right), within its own scoring
// system. The line is blue if it rose and red if it fell (grey if unchanged), the site's one meaning for those colours;
// ▲ / ▼ and the signed change in the note say the same without colour. The end dots carry the building's own colour.
export function renderChange(box, note, pa, pb, M) {
  if (!box) return;
  box.innerHTML = '';
  if (!pa || !pb) { if (note) note.innerHTML = ''; return; }
  const rows = [['a', pa], ['b', pb]].map(([s, p]) => ({ s, p, c: lastChange(M.byPeriod[p.era].recs, p.rec.rsn) })).filter((d) => d.c);
  const W = Math.max(260, box.clientWidth), H = Math.max(200, Math.min(520, box.clientHeight || 300));
  const nameW = Math.min(240, W * 0.3);
  const m = { t: 16, r: 46 + nameW, b: 26, l: 60 };
  const xb0 = Math.min(W - m.r, m.l + 520);   // the right rail (a slope wider than this flattens); names sit beyond it
  const vals = rows.flatMap((d) => [d.c.latest.score, d.c.prev?.score]).filter((v) => v != null);
  const lo = Math.max(0, Math.floor((Math.min(...vals) - 3) / 5) * 5), hi = Math.min(100, Math.ceil((Math.max(...vals) + 3) / 5) * 5);
  const y = d3.scaleLinear([lo, hi], [H - m.b, m.t]);
  const xa = m.l, xb = xb0;
  const svg = d3.select(box).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img');
  for (const [x, label] of [[xa, 'Previous'], [xb, 'Latest']]) {
    svg.append('line').attr('class', 'fp-c-rail').attr('x1', x).attr('x2', x).attr('y1', m.t).attr('y2', H - m.b);
    svg.append('text').attr('class', 'fp-g-tick').attr('x', x).attr('y', H - 6).attr('text-anchor', 'middle').text(`${label} score`);
  }
  // a light score grid, so a gap of a few points reads as a few points
  for (const t of y.ticks(5)) {
    svg.append('line').attr('class', 'fp-c-rail').attr('x1', xa).attr('x2', xb).attr('y1', y(t)).attr('y2', y(t)).attr('stroke-opacity', 0.35);
    svg.append('text').attr('class', 'fp-c-date').attr('x', 4).attr('y', y(t)).attr('dy', '0.35em').text(t);
  }
  const dir = (d) => (d.c.delta > 0 ? 'up' : d.c.delta < 0 ? 'down' : 'same');
  // the two buildings' numbers would overlap when their scores are close: nudge the second label away
  const ends = { a: [], b: [] };
  const place = (side, v) => { let py = y(v); for (const q of ends[side]) if (Math.abs(q - py) < 12) py = q + (py >= q ? 12 : -12); ends[side].push(py); return py; };
  const tipHtml = (d) => `<div class="tt-title">${esc(titleCase(d.p.rec.address))}</div><dl>${d.c.prev ? `<dt>Previous</dt><dd><b>${d.c.prev.score}</b> · ${formatDate(d.c.prev.date)}</dd>` : ''}<dt>Latest</dt><dd><b>${d.c.latest.score}</b> · ${formatDate(d.c.latest.date)}</dd>${d.c.prev ? `<dt>Change</dt><dd><b>${signed(d.c.delta)}</b> points</dd>` : ''}</dl>`;
  for (const d of rows) {
    const g = svg.append('g').attr('class', `fp-c is-${d.s}`)
      .on('mouseenter', (ev) => tip.show(tipHtml(d), ev)).on('mousemove', (ev) => tip.move(ev)).on('mouseleave', () => tip.hide());
    if (d.c.prev) {
      g.append('line').attr('class', `fp-c-line is-${dir(d)}`).attr('x1', xa).attr('x2', xb).attr('y1', y(d.c.prev.score)).attr('y2', y(d.c.latest.score));
      g.append('line').attr('x1', xa).attr('x2', xb).attr('y1', y(d.c.prev.score)).attr('y2', y(d.c.latest.score)).attr('stroke', 'transparent').attr('stroke-width', 14);
      g.append('circle').attr('class', `fp-c-dot is-${d.s}`).attr('cx', xa).attr('cy', y(d.c.prev.score)).attr('r', 5);
      g.append('text').attr('class', 'fp-c-num').attr('x', xa - 9).attr('y', place('a', d.c.prev.score)).attr('dy', '0.35em').attr('text-anchor', 'end').text(d.c.prev.score);
    }
    g.append('circle').attr('class', `fp-c-dot is-${d.s}`).attr('cx', xb).attr('cy', y(d.c.latest.score)).attr('r', 5);
    const ly = place('b', d.c.latest.score);
    g.append('text').attr('class', 'fp-c-num').attr('x', xb + 9).attr('y', ly).attr('dy', '0.35em').attr('text-anchor', 'start').text(d.c.latest.score);
    const label = titleCase(d.p.rec.address);
    g.append('text').attr('class', 'fp-c-name').attr('x', xb + 36).attr('y', ly).attr('dy', '0.35em')
      .text(label.length * 7.5 > nameW - 36 ? `${label.slice(0, Math.max(6, Math.floor((nameW - 36) / 7.5) - 1))}…` : label);
  }
  const name = (p) => esc(titleCase(p.rec.address));
  const who = (s, p) => `<span class="fp-g-who is-${s}"><i aria-hidden="true"></i>${name(p)}</span>`;
  const sentence = (d) => (d.c.prev
    ? `${d.c.delta > 0 ? '▲' : d.c.delta < 0 ? '▼' : '='} <b>${d.c.prev.score} → ${d.c.latest.score}</b> (${d.c.delta ? `${signed(d.c.delta)}` : 'no change'}), ${formatDate(d.c.prev.date)} to ${formatDate(d.c.latest.date)}`
    : `only one evaluation${d.p.era === 'pre' ? ' in the 2017 – 2023 system' : ''} so far: <b>${d.c.latest.score}</b>`);
  if (!rows.length) { box.innerHTML = ''; }
  if (note) note.innerHTML = rows.map((d) => `<span class="fp-g-line">${who(d.s, d.p)} ${sentence(d)}</span>`).join('')
    + (pa.era !== pb.era ? '<span class="fp-g-line">Each change is within its own scoring system.</span>' : '');
  svg.attr('aria-label', rows.map((d) => `${titleCase(d.p.rec.address)}: ${d.c.prev ? `${d.c.prev.score} to ${d.c.latest.score}, ${d.c.delta > 0 ? 'up' : d.c.delta < 0 ? 'down' : 'no change'} ${Math.abs(d.c.delta)} points` : `one evaluation, ${d.c.latest.score}`}.`).join(' '));
}

// Each building's ratings as one stacked bar by step of the scale.
function drawMix(box, pa, pb) {
  if (!box) return;
  const rows = [['a', pa], ['b', pb]].map(([s, p]) => {
    const n = ratingMix(p), total = n.top + n.mid + n.low + n.lowest;
    const segs = STEPS.filter((st) => n[st.key]).map((st) => {
      const w = (n[st.key] / total) * 100;
      const range = p.scale.max === 3 ? st.cur : st.pre;
      return `<span class="fp-mix-seg is-${st.key}" style="flex-grow:${n[st.key]}; background:${cssVar(st.color)}" data-tip="${esc(`Rated ${range} of ${p.scale.max}: ${n[st.key]} of ${total} items, ${pct(n[st.key] / total)}`)}">${w >= 9 ? `<span>${n[st.key]}</span>` : ''}</span>`;
    }).join('');
    const low = n.low + n.lowest;
    return `<div class="fp-mix-row" data-slot="${s}">
      <div class="fp-mix-head"><span class="fp-g-who is-${s}"><i aria-hidden="true"></i>${esc(titleCase(p.rec.address))}</span><span class="fp-mix-val"><b>${low}</b> rated low</span></div>
      <div class="fp-mix-bar" role="img" aria-label="${esc(titleCase(p.rec.address))}: ${STEPS.map((st) => `${n[st.key]} rated ${p.scale.max === 3 ? st.cur : st.pre}`).join(', ')}, of ${total} rated items">${total ? segs : '<span class="fp-mix-none">No rated items</span>'}</div>
    </div>`;
  }).join('');
  const scaleNote = pa.era !== pb.era ? '<span class="fp-mix-sys">Each on its own system’s scale.</span>' : '';
  box.innerHTML = `${rows}<div class="fp-mix-key" aria-hidden="true"><span>Rated, highest to lowest:</span>${STEPS.map((st) => `<span><i style="background:${cssVar(st.color)}"></i>${pa.era === 'cur' || pb.era === 'cur' ? st.cur : st.pre}${pa.era !== pb.era ? ` / ${st.pre}` : ''}</span>`).join('')}</div>${scaleNote}`;
  box.querySelectorAll('.fp-mix-seg').forEach((el) => {
    el.addEventListener('mouseenter', (e) => tip.show(`<div class="tt-title">${el.dataset.tip}</div>`, e));
    el.addEventListener('mousemove', (e) => tip.move(e));
    el.addEventListener('mouseleave', () => tip.hide());
    el.addEventListener('click', () => tip.show(`<div class="tt-title">${el.dataset.tip}</div>`, anchorEvent(el)));
  });
}
