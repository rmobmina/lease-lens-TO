// Building X-Ray: where the inspection board (the Safety and records sheet) stands. Pure 2D maths on the
// data-frame footprint (x = east, y = north), no Three.js or DOM, so it runs (and is tested) in Node.
//
// The board stands on the street side of the main wing, its width along the wing. A spot is usable only if
// the WHOLE board is clear of the building by `clearance` (balconies, canopies and bands stand ~1.5 m proud
// of the sourced footprint), clear of neighbouring massing and the paths, on the site base, and open to the
// street: sight lines from every part of the board out to the street, straight and turned up to `fan` (~40°), must
// not cross the building. That last test keeps the board out of a recess between two wings, where a
// projecting wing would hide part of it from any camera in front of it.

import { pointInPoly } from './footprint.js';

// fan: how far the sight lines turn (≈ 40°, a little beyond the Focus camera's turns away from face-on)
export const BOARD = { half: 2.7, clearance: 2.6, sight: 28, fan: 0.7 };

// Eight probe offsets around a point at a distance.
const ring8 = (b) => [[b, 0], [-b, 0], [0, b], [0, -b], [b * 0.7, b * 0.7], [-b * 0.7, b * 0.7], [b * 0.7, -b * 0.7], [-b * 0.7, -b * 0.7]];

// The distance from a point to a line segment.
export function segDist(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / l2)) : 0;
  return Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t));
}

// first point outside every body along (dx, dy) from (cx, cy)
export function exitPoint(bodies, cx, cy, dx, dy) {
  for (let d = 0; d < 300; d += 0.25) {
    const x = cx + dx * d, y = cy + dy * d;
    if (!bodies.some((m) => pointInPoly(x, y, m.rings))) return [x, y];
  }
  return [cx + dx * 30, cy + dy * 30];
}

// The board's footprint points (its width along `along`, a little depth across) at `at`.
export function boardSamples(at, along, half = BOARD.half, step = 0.4) {
  const out = [];
  for (let u = -half; u <= half + 1e-9; u += step) for (const v of [-0.3, 0.3]) out.push([at[0] + along[0] * u - along[1] * v, at[1] + along[1] * u + along[0] * v]);
  return out;
}

// Is the board at `at` usable? (see the header). Returns false or the smallest clearance found.
export function boardFits({ at, along, out, bodies, context = [], avoid = [], onSite = () => true, half = BOARD.half, clearance = BOARD.clearance }) {
  const inBody = (x, y) => bodies.some((m) => pointInPoly(x, y, m.rings));
  const pts = boardSamples(at, along, half);
  for (const [x, y] of pts) {
    if (!onSite(x, y)) return false;
    if (inBody(x, y) || ring8(clearance).some(([dx, dy]) => inBody(x + dx, y + dy))) return false;
    if (context.some((r) => [[0, 0], ...ring8(0.6)].some(([dx, dy]) => pointInPoly(x + dx, y + dy, [r])))) return false;
    if (avoid.some(([x0, y0, x1, y1, r]) => segDist(x, y, x0, y0, x1, y1) < r)) return false;
  }
  // open to the street: straight out and fanned to both sides, from both ends and the middle
  for (const [x, y] of [pts[0], pts[pts.length - 1], pts[Math.floor(pts.length / 2)]]) {
    for (const k of [0, BOARD.fan, -BOARD.fan]) {
      const c = Math.cos(k), s = Math.sin(k);
      const dx = out[0] * c - out[1] * s, dy = out[0] * s + out[1] * c;
      for (let d = 0.5; d <= BOARD.sight; d += 0.5) if (inBody(x + dx * d, y + dy * d)) return false;
    }
  }
  return true;
}

// The board's place: stepping out from the wing's centre line at each offset in turn (`offsets`, metres
// along `along` from `origin`), the nearest distance from the façade where it fits. Falls back to the first
// offset at the first margin (the old placement) if nothing fits. Returns { at, wall, ang, fits }.
export function placeBoard({ origin, along, out, offsets, margins = [2.6, 3.4, 4.5, 6, 8], ...rest }) {
  const ang = Math.atan2(along[1], along[0]);
  for (const du of offsets) {
    const wall = exitPoint(rest.bodies, origin[0] + along[0] * du, origin[1] + along[1] * du, out[0], out[1]);
    for (const m of margins) {
      const at = [wall[0] + out[0] * m, wall[1] + out[1] * m];
      if (boardFits({ at, along, out, ...rest })) return { at, wall, ang, fits: true };
    }
  }
  // Nothing on the street face: every side of the building's convex outline instead (a side of the hull
  // never faces into a recess), preferring sides that face the street and spots near the wall.
  const hit = placeOnHull({ out, margins, ...rest });
  if (hit) return hit;
  const wall = exitPoint(rest.bodies, origin[0] + along[0] * offsets[0], origin[1] + along[1] * offsets[0], out[0], out[1]);
  return { at: [wall[0] + out[0] * margins[0], wall[1] + out[1] * margins[0]], wall, ang, fits: false };
}

// hull: the building's convex outline [[x, y], …] (either winding). Returns the best spot that fits, or null.
export function placeOnHull({ hull = [], out, margins = [2.6, 3.4, 4.5, 6, 8], half = BOARD.half, ...rest }) {
  if (hull.length < 3) return null;
  let a = 0;
  for (let i = 0; i < hull.length; i++) { const p = hull[i], q = hull[(i + 1) % hull.length]; a += p[0] * q[1] - q[0] * p[1]; }
  const sg = a > 0 ? 1 : -1;                    // outward = right of travel on a CCW ring
  let best = null, bestScore = -Infinity;
  for (let i = 0; i < hull.length; i++) {
    const p = hull[i], q = hull[(i + 1) % hull.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 1e-6) continue;
    const dx = (q[0] - p[0]) / len, dy = (q[1] - p[1]) / len, nx = dy * sg, ny = -dx * sg;
    const along = [dx, dy], o = [nx, ny];
    const ts = len > half * 2 + 1 ? [0.5, 0.3, 0.7, 0.15, 0.85] : [0.5];
    for (const t of ts) for (const m of margins) {
      const ex = p[0] + dx * len * t, ey = p[1] + dy * len * t;
      const at = [ex + nx * m, ey + ny * m];
      const base = nx * out[0] + ny * out[1] - m * 0.04 - Math.abs(t - 0.5) * 0.1;
      if (base <= bestScore) continue;
      if (!boardFits({ at, along, out: o, half, ...rest })) continue;
      // the leader line meets the nearest wall straight behind the board (or the outline's edge); a board
      // standing far from any wall (in front of a recess) reads as unrelated, so near walls score higher
      let wall = [ex, ey], gap = 40;
      for (let d = 0; d < 40; d += 0.25) {
        const x = at[0] - nx * d, y = at[1] - ny * d;
        if (rest.bodies.some((b) => pointInPoly(x, y, b.rings))) { wall = [x, y]; gap = d; break; }
      }
      const score = base - gap * 0.03;
      if (score <= bestScore) continue;
      best = { at, wall, ang: Math.atan2(dy, dx), fits: true, hull: true };
      bestScore = score;
    }
  }
  return best;
}
