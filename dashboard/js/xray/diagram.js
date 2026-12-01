import { STATUS, zoneByKey } from '../xray-model.js';

// Flat section drawing: the same zones, for browsers without WebGL (or when the 3D module fails).
export function drawDiagram(stage, profile, xs, why, onZone) {
  let wrap = stage.querySelector('.xr-diagram');
  if (!wrap) { wrap = document.createElement('div'); wrap.className = 'xr-diagram'; stage.append(wrap); }
  wrap.innerHTML = `<p class="xr-diagram-note">${why} It is a generic section, not this building's shape.</p><div class="xr-diagram-svg"></div>`;
  const box = wrap.querySelector('.xr-diagram-svg');
  const W = 400, H = 330;
  const z = new Map(profile.zones.map((d) => [d.key, d]));
  // The fill colour for a category's status.
  const fill = (k) => `var(--xr-${z.get(k).status})`;
  const fx = 70, fw = 200, fh = 44, top = 30;
  const shapes = [
    { k: 'systems', x: fx + 70, y: top, w: 80, h: 26 },                 // penthouse
    { k: 'systems', x: fx, y: top + 26, w: fw, h: 14 },                 // roof deck
    ...[0, 1, 2].map((i) => ({ k: 'shared', x: fx, y: top + 40 + i * fh, w: fw, h: fh })),
    { k: 'records', x: fx, y: top + 40 + 3 * fh, w: fw, h: fh },
    { k: 'systems', x: fx + 92, y: top + 40, w: 16, h: 4 * fh },        // elevator core
    { k: 'grounds', x: 10, y: top + 40 + 4 * fh, w: W - 20, h: 6 },      // grade
    { k: 'grounds', x: fx, y: top + 46 + 4 * fh, w: fw, h: 40 },         // parking
  ];
  const svg = d3.select(box).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'xr-diagram-chart')
    .attr('role', 'img').attr('aria-label', `Diagram of the building's inspection categories. ${profile.zones.map((d) => `${zoneByKey.get(d.key).label}: ${STATUS[d.status].label}`).join('. ')}.`);
  const defs = svg.append('defs');
  defs.append('pattern').attr('id', 'xr-hatch').attr('width', 6).attr('height', 6).attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)')
    .append('rect').attr('width', 2).attr('height', 6).attr('fill', 'var(--muted)').attr('opacity', 0.5);
  const g = svg.append('g');
  for (const s of shapes) {
    g.append('rect').attr('class', `xr-d-shape${xs.zone === s.k ? ' is-sel' : ''}`).attr('data-zone', s.k)
      .attr('x', s.x).attr('y', s.y).attr('width', s.w).attr('height', s.h).attr('fill', fill(s.k));
    if (z.get(s.k).status === 'none') g.append('rect').attr('x', s.x).attr('y', s.y).attr('width', s.w).attr('height', s.h).attr('fill', 'url(#xr-hatch)').attr('pointer-events', 'none');
  }
  // façade: an outline around the floors, thick enough to click
  const ext = z.get('exterior');
  g.append('rect').attr('class', `xr-d-shape xr-d-facade${xs.zone === 'exterior' ? ' is-sel' : ''}`).attr('data-zone', 'exterior')
    .attr('x', fx - 4).attr('y', top + 26).attr('width', fw + 8).attr('height', 14 + 4 * fh).attr('fill', 'none')
    .style('stroke', xs.zone === 'exterior' ? 'var(--select)' : `var(--xr-${ext.status})`).style('stroke-width', 7)
    .style('stroke-dasharray', ext.status === 'none' ? '6 4' : null);
  // Draws a category's label beside the diagram.
  const label = (k, y, side = 'right') => {
    const d = z.get(k), x = side === 'right' ? fx + fw + 12 : fx - 12;
    const t = g.append('text').attr('class', 'xr-d-label').attr('x', x).attr('y', y).attr('text-anchor', side === 'right' ? 'start' : 'end');
    t.append('tspan').attr('font-weight', 650).text(zoneByKey.get(k).short);
    t.append('tspan').attr('x', x).attr('dy', 14).attr('class', 'xr-d-sub').text(d.status === 'none' ? 'not evaluated' : `${d.poor} of ${d.applicable} poor`);
  };
  label('systems', top + 18);
  label('shared', top + 40 + 1.5 * fh);
  label('records', top + 40 + 3.5 * fh);
  label('grounds', top + 66 + 4 * fh);
  label('exterior', top + 40 + 1.5 * fh, 'left');
  g.selectAll('[data-zone]').on('click', function () { const k = this.dataset.zone; onZone(xs.zone === k ? null : k); });
}
