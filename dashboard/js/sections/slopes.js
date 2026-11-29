// Score changes, building by building: a slope chart of each building's most recent re-inspection, from its
// previous score (left) to its latest (right), within one scoring system.
//
// Direction never depends on colour: buildings that ROSE and buildings that FELL are drawn in two separate panels
// (position), each titled with its count and ▲ / ▼; colour (blue up, red down, the site's one meaning for them)
// only repeats it. Buildings whose score did not change are counted, not drawn (they would be flat lines).
// A heavy line in each panel is the typical (median) change. Hover finds the nearest line; click shows that
// building on the map. Keyboard users get the same buildings, ranked, in "Biggest score changes".

import { tip, pct, fmt, esc, svgIn, cssVar, empty, setFinding, chartHeight, titleCase, formatDate, signed } from '../ui.js';

// One line per building: its most recent pair of consecutive evaluations (tested in tests/renter-tools.test.mjs).
export function latestPairs(pairs) {
  const by = new Map();
  for (const p of pairs) { const q = by.get(p.rsn); if (!q || p.b.time > q.b.time) by.set(p.rsn, p); }
  return [...by.values()];
}

export function slopeSummary(pairs) {
  const lines = latestPairs(pairs);
  const up = lines.filter((p) => p.delta > 0), down = lines.filter((p) => p.delta < 0), same = lines.filter((p) => p.delta === 0);
  const med = (xs, f) => (xs.length ? d3.median(xs, f) : null);
  return {
    n: lines.length, up, down, same,
    upTypical: { a: med(up, (p) => p.a.score), b: med(up, (p) => p.b.score), d: med(up, (p) => p.delta) },
    downTypical: { a: med(down, (p) => p.a.score), b: med(down, (p) => p.b.score), d: med(down, (p) => p.delta) },
    bigDrops: down.filter((p) => p.delta <= -10).length,
  };
}

export function renderSlopes(ctx) {
  const { pairs, pm, ward } = ctx;
  const box = document.getElementById('slope-chart');
  box.innerHTML = '';
  tip.hide();
  const S = slopeSummary(pairs);
  if (!S.n) { empty(box, 'No re-inspections for this selection.'); setFinding('q6-takeaway', null); return; }

  const H = chartHeight(box, { max: 520, fallback: 340 });
  const { svg, width } = svgIn(box, H,
    `Slope chart of ${fmt.n(S.n)} buildings' most recent re-inspection: ${fmt.n(S.up.length)} scored higher, ${fmt.n(S.down.length)} lower, ${fmt.n(S.same.length)} the same.`);
  const m = { top: 40, bottom: 34, left: 34, right: 10 }, gap = 26;
  const pw = (width - m.left - m.right - gap) / 2;
  const all = [...S.up, ...S.down];
  const lo = Math.max(0, Math.floor((d3.min(all, (p) => Math.min(p.a.score, p.b.score)) ?? 50) / 5) * 5);
  const y = d3.scaleLinear().domain([lo, 100]).range([H - m.bottom, m.top]);
  const C = { up: cssVar('--up'), down: cssVar('--down'), ink: cssVar('--ink') };

  // shared score axis on the far left
  svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.left - 4},0)`).call(d3.axisLeft(y).ticks(5).tickSizeOuter(0));
  svg.append('text').attr('class', 'axis-title').attr('x', 0).attr('y', 14).text('Score');

  const panels = [
    { key: 'up', rows: S.up, x0: m.left, title: `▲ Rose · ${fmt.n(S.up.length)} (${pct(S.up.length / S.n)})`, typ: S.upTypical },
    { key: 'down', rows: S.down, x0: m.left + pw + gap, title: `▼ Fell · ${fmt.n(S.down.length)} (${pct(S.down.length / S.n)})`, typ: S.downTypical },
  ];
  // many lines draw lighter, so the overall shape shows rather than a solid block
  const alpha = (n) => Math.max(0.06, Math.min(0.5, 6 / Math.sqrt(Math.max(1, n))));
  const hl = svg.append('g').attr('class', 'slope-hl');

  for (const P of panels) {
    const g = svg.append('g').attr('class', `slope-panel is-${P.key}`);
    const xa = P.x0 + 6, xb = P.x0 + pw - 6;
    g.append('g').attr('class', 'grid').attr('transform', `translate(${P.x0},0)`)
      .call(d3.axisLeft(y).ticks(5).tickSize(-pw).tickFormat(''));
    g.append('line').attr('class', 'slope-rail').attr('x1', xa).attr('x2', xa).attr('y1', m.top).attr('y2', H - m.bottom);
    g.append('line').attr('class', 'slope-rail').attr('x1', xb).attr('x2', xb).attr('y1', m.top).attr('y2', H - m.bottom);
    g.append('text').attr('class', 'slope-title').attr('x', P.x0).attr('y', 18).text(P.title);
    g.append('text').attr('class', 'axis-title').attr('x', xa).attr('y', H - 10).attr('text-anchor', 'start').text('Previous');
    g.append('text').attr('class', 'axis-title').attr('x', xb).attr('y', H - 10).attr('text-anchor', 'end').text('Latest');
    if (!P.rows.length) { g.append('text').attr('class', 'annot-sub').attr('x', P.x0 + pw / 2).attr('y', (m.top + H - m.bottom) / 2).attr('text-anchor', 'middle').text('None'); continue; }
    g.append('path').attr('class', 'slope-lines')
      .attr('d', P.rows.map((p) => `M${xa},${y(p.a.score).toFixed(1)}L${xb},${y(p.b.score).toFixed(1)}`).join(''))
      .attr('stroke', C[P.key]).attr('stroke-opacity', alpha(P.rows.length));
    // the typical change, heavy and labelled
    g.append('line').attr('class', 'slope-typical').attr('x1', xa).attr('x2', xb).attr('y1', y(P.typ.a)).attr('y2', y(P.typ.b)).attr('stroke', C.ink);
    g.append('text').attr('class', 'annot').attr('x', P.x0 + pw / 2).attr('y', 32).attr('text-anchor', 'middle')
      .text(`Typical ${Math.round(P.typ.a)} → ${Math.round(P.typ.b)}`);

    // hover: the nearest line under the pointer; click shows it on the map
    const near = (ev) => {
      const [px, py] = d3.pointer(ev, svg.node());
      const t = Math.max(0, Math.min(1, (px - xa) / (xb - xa)));
      let best = null, bd = Infinity;
      for (const p of P.rows) {
        const d = Math.abs(y(p.a.score) + t * (y(p.b.score) - y(p.a.score)) - py);
        if (d < bd) { bd = d; best = p; }
      }
      return bd <= 8 ? best : null;
    };
    g.append('rect').attr('class', 'slope-hit').attr('x', P.x0).attr('y', m.top - 4).attr('width', pw).attr('height', H - m.top - m.bottom + 8)
      .attr('fill', 'transparent').style('cursor', 'pointer')
      .on('mousemove', (ev) => {
        const p = near(ev);
        hl.selectAll('*').remove();
        if (!p) { tip.hide(); return; }
        hl.append('line').attr('x1', xa).attr('x2', xb).attr('y1', y(p.a.score)).attr('y2', y(p.b.score)).attr('stroke', C[P.key]).attr('class', 'slope-hl-line');
        hl.append('circle').attr('cx', xa).attr('cy', y(p.a.score)).attr('r', 3.5).attr('fill', C[P.key]);
        hl.append('circle').attr('cx', xb).attr('cy', y(p.b.score)).attr('r', 3.5).attr('fill', C[P.key]);
        tip.show(`<div class="tt-title">${esc(titleCase(p.b.address))}</div><div class="tt-sub">${esc(p.b.wardName)}</div>
          <dl><dt>Previous</dt><dd><b>${p.a.score}</b> · ${formatDate(p.a.date)}</dd><dt>Latest</dt><dd><b>${p.b.score}</b> · ${formatDate(p.b.date)}</dd>
          <dt>Change</dt><dd><b>${signed(p.delta)}</b> points</dd></dl><p class="tt-hint">Click to show it on the map</p>`, ev);
      })
      .on('mouseleave', () => { hl.selectAll('*').remove(); tip.hide(); })
      .on('click', (ev) => { const p = near(ev); if (p) { tip.hide(); ctx.select(p.rsn, { from: 'slopes' }); } });
  }

  setFinding('q6-takeaway', {
    value: pct(S.up.length / S.n),
    caption: `of buildings${ward ? ' in this ward' : ''} scored higher at their most recent re-inspection`,
    text: `The typical rise was ${signed(Math.round(S.upTypical.d ?? 0))} points. ${fmt.n(S.down.length)} buildings fell (typically ${signed(Math.round(S.downTypical.d ?? 0))}), and ${fmt.n(S.bigDrops)} of them by 10 points or more. ${S.same.length ? `${fmt.n(S.same.length)} scored the same.` : ''}`,
  });
  document.getElementById('q6-method').innerHTML = `<ul>
    <li>One line per building: its two most recent evaluations within the ${pm.P.long}${ward ? ', in the selected ward' : ''} (${fmt.n(S.n)} buildings). Evaluations across the 2023 scoring change are never paired.</li>
    <li>Buildings that rose and buildings that fell are in separate panels, so direction never depends on colour. Buildings whose score did not change are counted, not drawn.</li>
    <li>The heavy line in each panel joins the median previous score to the median latest score of that group.</li>
    <li>With many buildings, lines are drawn faintly so the overall pattern shows; hover to pick one out. The same buildings, ranked by size of change, are listed in “Biggest score changes”.</li>
  </ul>`;
}
