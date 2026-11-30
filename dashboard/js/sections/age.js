// Q2: Do older buildings tend to receive lower evaluation scores than newer buildings?
// One box per building era (latest evaluation of each building). Most scores sit near the top of the scale, so a
// dot per building piled up there; a box shows each era's middle half and median, and how much eras overlap.

import { pearson, ageGroups } from '../model.js';
import { tip, hash, buildingTip, svgIn, legendKey, cssVar, fmt, empty, setFinding, chartHeight, titleCase, esc } from '../ui.js';

// The building age and score chart.
export function renderAge(ctx) {
  const { latest, ward, selected, pm } = ctx;
  const box = document.getElementById('age-chart');
  box.innerHTML = '';
  const pts = latest.filter((r) => r.yearBuilt != null);
  const missing = latest.length - pts.length;
  if (pts.length < 5) { empty(box, 'Not enough buildings with a recorded year built for this selection.'); return; }

  const groups = ageGroups(pts);
  const drawn = groups.filter((g) => g.n);
  const r = pearson(pts, (d) => d.yearBuilt, (d) => d.score);

  const H = chartHeight(box, { max: 560 });
  const { svg, width } = svgIn(box, H, `Box plots of latest score by when the building was built, ${fmt.n(pts.length)} buildings. ${drawn.map((g) => `${g.long}: median ${g.median}`).join('; ')}.`);
  const m = { top: 24, right: 8, bottom: 52, left: 44 };
  const lowest = d3.min(drawn, (g) => d3.min([g.lo, ...g.outliers.map((d) => d.score)]));
  const y = d3.scaleLinear().domain([Math.max(0, Math.floor(lowest / 10) * 10), 100]).range([H - m.bottom, m.top]);
  const x = d3.scaleBand().domain(drawn.map((g) => g.key)).range([m.left, width - m.right]).paddingInner(0.3).paddingOuter(0.15);
  const bw = Math.min(54, x.bandwidth());
  const cx = (g) => x(g.key) + x.bandwidth() / 2;
  const ink = cssVar('--ink'), surface = cssVar('--surface'), dot = cssVar('--dot');

  svg.append('g').attr('class', 'grid').attr('transform', `translate(${m.left},0)`)
    .call(d3.axisLeft(y).ticks(6).tickSize(-(width - m.left - m.right)).tickFormat(''));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).ticks(6).tickSizeOuter(0));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.bottom})`)
    .call(d3.axisBottom(x).tickSizeOuter(0).tickFormat((k) => drawn.find((g) => g.key === k).label));
  svg.append('text').attr('class', 'axis-title').attr('x', (m.left + width - m.right) / 2).attr('y', H - 8).attr('text-anchor', 'middle').text('Year built');
  svg.append('text').attr('class', 'axis-title').attr('transform', 'rotate(-90)').attr('x', -(m.top + H - m.bottom) / 2).attr('y', 12).attr('text-anchor', 'middle').text('Latest score (out of 100)');

  // unusually low or high scores, drawn one by one (the rest are inside the box and whiskers)
  const jitter = (d) => (hash(d.rsn) - 0.5) * bw * 0.6;
  const singles = drawn.flatMap((g) => g.outliers.map((d) => ({ d, px: cx(g) + jitter(d), py: y(d.score) })));
  svg.append('g').selectAll('circle').data(singles).join('circle')
    .attr('cx', (p) => p.px).attr('cy', (p) => p.py).attr('r', 2.6).attr('fill', dot).attr('fill-opacity', 0.6)
    .style('cursor', 'pointer')
    .on('mouseenter', (ev, p) => tip.show(buildingTip(p.d, '<div class="tt-hint">Click to select this building</div>'), ev))
    .on('mousemove', (ev) => tip.move(ev)).on('mouseleave', () => tip.hide())
    .on('click', (ev, p) => { tip.hide(); ctx.select(p.d.rsn, { from: 'age' }); });

  const tipHtml = (g) => `<div class="tt-title">${g.long}</div><dl><dt>Median score</dt><dd><b>${g.median}</b></dd><dt>Middle half</dt><dd>${g.q1}–${g.q3}</dd><dt>Buildings</dt><dd>${fmt.n(g.n)}</dd></dl>`;
  const gs = svg.append('g').selectAll('g').data(drawn).join('g').attr('tabindex', 0)
    .attr('aria-label', (g) => `${g.long}: median score ${g.median}, middle half ${g.q1} to ${g.q3}, ${g.n} buildings`)
    .on('mouseenter', (ev, g) => tip.show(tipHtml(g), ev))
    .on('mousemove', (ev) => tip.move(ev)).on('mouseleave', () => tip.hide());
  gs.append('line').attr('x1', cx).attr('x2', cx).attr('y1', (g) => y(g.hi)).attr('y2', (g) => y(g.lo)).attr('stroke', ink).attr('stroke-opacity', 0.5);
  gs.append('rect').attr('x', (g) => cx(g) - bw / 2).attr('width', bw).attr('y', (g) => y(g.q3)).attr('height', (g) => Math.max(1, y(g.q1) - y(g.q3)))
    .attr('fill', cssVar('--chart-neutral')).attr('stroke', ink).attr('stroke-opacity', 0.5);
  gs.append('line').attr('x1', (g) => cx(g) - bw / 2).attr('x2', (g) => cx(g) + bw / 2).attr('y1', (g) => y(g.median)).attr('y2', (g) => y(g.median))
    .attr('stroke', ink).attr('stroke-width', 3);
  gs.append('text').attr('class', 'annot').attr('x', cx).attr('y', (g) => y(g.hi) - 6).attr('text-anchor', 'middle').text((g) => g.median);

  const sel = selected && pts.find((d) => d.rsn === selected);
  const own = sel && drawn.find((g) => g.test(sel.yearBuilt));
  if (own) {
    svg.append('circle').attr('cx', cx(own)).attr('cy', y(sel.score)).attr('r', 6).attr('fill', cssVar('--select')).attr('stroke', surface).attr('stroke-width', 2);
  }

  document.getElementById('age-legend').innerHTML = [
    legendKey(ink, 'Median score (number above each box)', 'line'),
    legendKey(cssVar('--chart-neutral'), 'Middle half of buildings'),
    legendKey(dot, 'Unusual scores, one dot each'),
    own ? legendKey(cssVar('--select'), esc(titleCase(sel.address))) : '',
  ].join('');

  // Takeaway: the medians first (they do differ), then how much the eras overlap.
  const old = pts.filter((d) => d.yearBuilt < 1950), neu = pts.filter((d) => d.yearBuilt >= 2000);
  const med = (v) => d3.median(v, (d) => d.score);
  const comparable = old.length >= 5 && neu.length >= 5;
  setFinding('q2-takeaway', comparable ? {
    value: `${med(old)} → ${med(neu)}`,
    caption: 'median score: built before 1950, against built 2000 or later',
    text: `Newer buildings ${med(neu) > med(old) ? 'typically score higher' : 'do not typically score higher'}. There are ${fmt.n(neu.length)} built since 2000, out of ${fmt.n(pts.length)}, and scores within every era vary widely, so age alone doesn’t tell you what a particular building scored. It also can’t show that age <i>causes</i> the difference.`,
  } : {
    value: `${med(pts)}`,
    caption: 'median score of these buildings',
    text: 'Too few older or newer buildings in this selection to compare eras.',
  });
  document.getElementById('q2-method').innerHTML = `<ul>
    <li>One value per building: its most recent evaluation in the ${pm.P.long}${ward ? ', in the selected ward' : ''}.</li>
    <li>Each box spans the middle half of that era’s scores; the heavy line is the median. Lines extend to the furthest score within 1.5 box-heights, and anything beyond is a single dot.</li>
    <li>${fmt.n(missing)} building${missing === 1 ? '' : 's'} with no recorded year built ${missing === 1 ? 'is' : 'are'} not included.</li>
    ${r == null ? '' : `<li>Across individual buildings, the Pearson correlation between year built and score is r = ${r.toFixed(2)} (−1 to 1; near 0 means year built predicts little about one building).</li>`}
  </ul>`;
}
